# Design and backend concepts

## API behavior
| Operation | Working contract | Purpose |
|---|---|---|
| Create | `POST /links`, destination URL and idempotency key | Save a new link or resolve a retry |
| Open | `GET /{code}` | Decode code, resolve destination, redirect |
| Creation success | `201 Created` for a new resource | Return complete short URL |
| Redirect | `302 Found` with `Location` | Browser requests the original destination |
| Missing record | `404 Not Found` | Successful lookup found nothing |
| Temporary inability to serve | `503 Service Unavailable` where appropriate | Cannot currently complete the operation |

Accept complete HTTP/HTTPS destination URLs for the starting exercise. Full error schemas, key transport, maximum input lengths, authentication, reserved paths, malformed code behavior, and redirect cache-control remain unspecified. A 302 is not an unconditional guarantee that no browser or intermediary caches it; explicit cache controls must match future requirements. Creation and redirection are different operations: the redirect belongs to opening a link, not creating it.

## Storage model and ID generation
Conceptual fields: database-generated numeric `id`, `destination_url`, and an idempotency identity with enough information to verify the request and recover its saved result. The exact schema is not implemented.

Our first proposal generated random codes and let a UNIQUE constraint reject collisions, followed by bounded retries. Minh asked how to avoid that back-and-forth. We switched to a database sequence/identity allocator and Base62 encoding. A fixed, reversible Base62 encoding maps distinct numeric IDs to distinct codes. Opening a link decodes its code and looks up the numeric primary key.

Do not use `MAX(id) + 1` as an unprotected allocator. A database allocator handles concurrent allocation; gaps are acceptable. IDs must not be reused in ways that change existing links. Multiple independent allocators require coordination. Sequential codes are predictable, and short codes are not access-control credentials.

Unlike the earlier random-code proposal, the current primary key is the numeric ID; a separate stored random-code column is not required. PostgreSQL primary keys enforce uniqueness and provide an index for lookup.

## Idempotency versus deduplication
Idempotency means repeating an operation has the same intended effect as performing it once. Responses need not be identical: repeating a deletion may return not-found while leaving the same final state.

For creation, reuse the same key on a retry and return the saved link. New intentional operation, new key, new row, new short link—even if the destination matches. Detect reuse of a key with a different payload and reject it. The idempotency scope and retention window still need definition; “request ID” here means the key for one operation, not a tracing identifier that changes on each attempt.

Store the link and its idempotency identity atomically. Protect the key with a unique constraint and handle concurrent conflicts transactionally. Durable shared records allow retries to reach any API instance. This avoids duplicate effects within the design's guarantees; it does not imply networks deliver requests exactly once.

Destination deduplication is a different feature: intentionally reuse one mapping for repeated destination values. Minh chose not to add it.

The payment analogy motivated a separate future problem. A charge can succeed while its response is lost. Provider-level idempotency must protect the actual external charge; our local key alone is insufficient. See the payment problem folder.

## Caching
The cached object is a short-code/ID-to-destination mapping, not a copy of the destination page. One repeatedly requested link still uses one entry.

Use cache-aside: API checks cache; on miss, reads RDS and caches a successful result. We do not require a link to receive two requests before caching. Request-frequency admission policies are optional later optimizations.

RDS contains the full durable record set. The cache is a changing subset limited by memory, access history, and expiration. It could contain all mappings if the workload and capacity permit, but need not mirror RDS.

TTL is an expiration interval set by the application. Ordinary reads do not reset it. Five minutes was an illustrative value, not a selected setting. Cache TTL and actual link expiration are distinct concepts.

Eviction makes room under memory pressure. LRU means least recently used, not earliest inserted. A link inserted yesterday and accessed constantly may remain while a newer unused entry is removed. With Valkey/Redis OSS, `allkeys-lru` considers all keys and `volatile-lru` only keys with TTLs. These LRU implementations are approximate. We discussed TTL plus LRU as a starting approach, not a finalized engine configuration. Expired or evicted mappings can be read from RDS again.

A hit is typically faster than a database lookup; a miss adds the cache lookup before the database call. Measure actual benefit. Update/delete invalidation, cache outages, and stampede handling have not been designed.

## Scaling and AWS vocabulary
| Responsibility | AWS example | Meaning |
|---|---|---|
| Run API code | EC2, Elastic Compute Cloud | Virtual machines running our backend |
| Route requests | Application Load Balancer | Chooses an API target |
| Adjust API instance count | EC2 Auto Scaling group and policies | Adds/removes instances under configured policies |
| Durable relational data | RDS, Relational Database Service, for PostgreSQL | Managed database instance separate from API instances |
| Shared fast mappings | ElastiCache | Managed cache, with engine/deployment choice still open |

Horizontal scaling adds instances. Vertical scaling gives one instance more CPU/memory. Caching reduces downstream work and is not itself synonymous with either scaling direction.

Capacity and availability differ. Distributing API instances across Availability Zones and choosing suitable RDS failover improve availability. A traditional RDS Multi-AZ DB instance's standby is for failover, not read scaling; other RDS deployment types have different capabilities. No HA configuration has been finalized.

The EC2 application and RDS database are separate provisioned resources communicating over a network. A database also uses compute. One could run Node.js and PostgreSQL on one EC2 machine, but then manage the database and shared resources directly. Physical host placement is abstracted by AWS.

## Traffic calculations and metrics
All numbers below are practice assumptions, not observed performance or final requirements.

At 10,000 redirect requests/second and 90% cache hits:
- API tier handles all 10,000 requests/second.
- Cache receives approximately 10,000 lookup attempts/second, plus fills on misses.
- 9,000 requests/second resolve through hits.
- 1,000 requests/second require database lookups, plus separate creation/idempotency work.

Database redirect reads ≈ redirect rate × (1 − hit rate). This simplified estimate assumes one database lookup per miss and excludes retries or extra queries.

Metrics: latency (response time), successful throughput, error/timeout rates, CPU and memory pressure, database connections/load, cache hit rate and evictions, and total cost. Averages alone hide slow requests; percentile latency can be a future lesson. Reducing work can reduce queueing and leave capacity for new-link writes. An indexed single-row lookup and a large multi-row update are not equivalent units of work.

## Cost: storage is not request capacity
One terabyte describes storage quantity, not CPU, memory, or supported request throughput. Traditional provisioned RDS PostgreSQL is not billed per SQL request. Instance capacity over time, storage, provisioned performance, deployment topology, and applicable extras determine cost. Higher query rates alone do not necessarily change base provisioned charges, but can overload the same resources or require an upgrade. Usage-related transfer or burstable CPU credits can affect bills.

EC2 also has time/capacity charges and additional costs. Less work does not automatically lower a bill for unchanged resources. Savings may come from fewer/smaller instances or postponed upgrades. Compare cache + database cost against the uncached design. No dollar estimates were made.

## Concurrency and SQL foundations
CRUD means create, read, update, delete; common SQL verbs are INSERT, SELECT, UPDATE, DELETE. PostgreSQL is the database engine; SQL is the language used to ask it to operate on data. Detailed SQL syntax is a next lesson, not something already practiced.

Requests/second measures a rate. Concurrency measures operations in progress together. In a stable workload, average operations in flight ≈ rate × average elapsed time, using the same measurement boundary.

Examples: 100 queries/second × 0.01 seconds = about 1 in progress on average. At 0.1 seconds each, about 10 are in progress. These calculations assume the system keeps up; they do not promise capacity.

API applications commonly reuse a pool of database connections. Multiple connections allow concurrent database sessions. A handler awaiting a query does not stop every other handler. CPU, memory, disk, pool size, and contention still limit progress; concurrency does not mean unlimited simultaneous CPU execution.

Minh's office analogy: database is an office, records are papers in cabinets. People updating different papers can usually proceed concurrently. Two updates of the same row generally serialize through row locks until the first transaction finishes; stronger isolation can instead require retries. Other locks and shared resources can still cause contention. A transaction groups operations into one unit. Row locks do not mean the whole database is locked. Read behavior and MVCC have not yet been taught.
