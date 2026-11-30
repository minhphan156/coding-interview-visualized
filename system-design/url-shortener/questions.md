# Questions and explanations from our session

These are faithful summaries, not a verbatim transcript.

| Minh's question | Explanation |
|---|---|
| Is URL shortening public or internal? | Either: a third-party service or company-owned tool. Destination sites need no integration. |
| Is it like a TypeScript Map? | Yes: code identifies a destination. The server looks up the value and sends a redirect; the map itself does not navigate the browser. |
| How does opening the link work? | Browser contacts our domain, server resolves code, browser receives redirect and requests destination directly. |
| Why POST? | Creation asks the backend to create a new resource. Opening uses GET. |
| What if the record is missing versus the database unavailable? | Missing after a successful lookup supports 404. Unable to check is a temporary service failure, not proof of absence. |
| What if a response disappears after save? | Retry with the same idempotency key and recover the existing result without creating another row. |
| Does idempotency mean identical responses? | Same intended effect, not necessarily identical response. Repeated deletion illustrates this distinction. |
| Why is idempotency a backend concern? | Networks, service calls, and jobs can fail after effects occur, leading to retries. |
| Is preventing double payment the same idea? | Yes. Protect the charge at the payment provider too. Saved as a separate future problem. |
| Can random-code collisions require server/database retries? | Yes: try a code, insert under a unique constraint, retry on collision with a limit. |
| Can we avoid those collision retries? | Use a database-generated numeric ID and reversible Base62 representation. Tradeoff: predictability and allocator coordination if distributed. |
| Same destination on two days: same code? | Different intentional operations get different IDs/codes. Same-operation retries reuse the saved result. Minh chose no destination deduplication. |
| Is adding EC2 servers horizontal or vertical? | Horizontal means more instances; vertical means a larger instance. |
| What is RDS? | Relational Database Service, AWS's managed relational database offering; PostgreSQL is the engine. |
| Which node comes before which? | Browser → ALB → API. API checks cache; on miss API queries RDS. Cache does not forward to RDS. Auto Scaling is not a traffic hop. |
| Cache only after two requests? | Not required: start by caching the first successful database lookup. |
| Does cache contain as many rows as RDS? | Not necessarily: it is a bounded changing subset; repeated hits reuse the same entry. |
| What happens when cache fills? | Configured eviction, such as LRU, makes space. TTL expiration is a separate mechanism. |
| Does LRU remove the earliest inserted entry? | No: it favors removing entries not accessed recently. It is common, not established here as universally most used. |
| Why reduce database reads? | Less resource use and queueing, more room for writes, potential to postpone upgrades. Cache has its own cost. |
| Does cache reduce EC2 request count? | Not in our design: API still receives all redirects; cache reduces database lookups. |
| Are API and RDS on the same computer or one bill? | Separate provisioned services in this design. They could be self-hosted together on EC2, with different operational tradeoffs. |
| Does 10× requests cost 10× if storage stays 1 TB? | No automatic per-query multiplier for provisioned RDS PostgreSQL. Compute and storage performance are separate from stored bytes; upgrades and usage extras can change cost. |
| Are requests synchronous or parallel? | Rate differs from concurrency. Multiple database sessions overlap; awaiting one result does not serialize all users. |
| Can people edit different papers concurrently? | Usually yes; same-row updates generally wait on a row lock, while other shared resources still limit capacity. |

## Understanding demonstrated
Minh independently explained the Map analogy, replay of one operation using the same key, and why reducing database reads leaves room for creation writes and can defer upgrades. He proposed the office/paper analogy to reason about row concurrency. These explain-backs demonstrate progress, not a complete interview-readiness assessment.

## Important teaching corrections
- Teacher first; interview expectations guide explanations, not constant testing.
- Read the available original wording within permitted limits, then paraphrase and explain what/why/how.
- Begin solution discussions with nodes and directional arrows before details.
- Speak slowly; introduce one concept at a time. Continue without repeated permission questions.
- Explain AWS and SQL terminology because these are new areas for Minh.
- Save readable checkpoints at natural boundaries so context is not lost.
