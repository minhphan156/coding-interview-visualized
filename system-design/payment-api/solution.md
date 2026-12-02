# Payment platform: complete interview reference design

Reviewed December 1, 2026. This is a documentation design, not implemented software or a measured capacity claim. New material completes the requested reference; it does not claim Minh has already studied or mastered it. Earlier lessons remain historical checkpoints.

## What, why, and scope

Build a merchant-facing card payment platform: initiate a payment, collect a card payment, and retrieve its outcome. A restaurant requests $30 USD for order 123. The platform tracks collection so the restaurant can decide when to fulfill. Authorization reserves funds; capture requests collection; settlement and merchant payout are later processes. `succeeded` means confirmed capture under our processor contract, not bank payout or immunity from a dispute.

[Hello Interview](https://www.hellointerview.com/learn/system-design/problem-breakdowns/payment-system) supplies the exercise scope. Its public requirements and headings are accessible; the detailed premium solution is not. The architecture below is our own proposal. See [coverage review](coverage.md) for requirement mapping and limitations.

Source exclusions remain excluded: refunds, subscriptions, saved methods, alternative methods, merchant payouts, merchant reporting/history products. Internal audit records and reconciliation are still necessary. Manual capture is an extension, not required for ordinary checkout. Peak requirement is about 10,000 payment transactions/s; read traffic and latency targets below are explicit planning assumptions.

## 1. Boundary and whiteboard

We operate the API, payment state, secure collection integration, processing adapter, durable records, and notification workers. We do not replace card networks or issuing banks. An acquiring/processing partner supplies contracted network access. A Stripe integration is a concrete example of that boundary, not an assertion that wrapping Stripe reproduces all of Stripe.

```mermaid
flowchart TD
    M[Merchant backend] -->|1. Create or read payment| A[Payment API]
    A -->|2. Atomic payment and task write| D[(Sharded payment database)]
    D -->|3. Committed outbox tasks via relay| Q[Work queue]
    Q -->|4. Payment IDs| W[Processing workers]
    W -->|5. Stable operation ID| P[Processing partner]
    P -->|6. Result or verified event| W
    W -->|7. Atomic state and audit and event write| D
    D -->|8. Notification outbox via relay| N[Delivery workers]
    N -->|9. Signed status event| M
    W -->|Read current state and claim work| D
```

The queue carries identifiers, never card numbers. Database outbox rows remain the source of recoverable work; the relay publishes before marking dispatched, so duplicates are possible. No database transaction spans our database and the provider.

Card collection is a separate customer journey. The merchant backend creates a payment with a publishable checkout reference. The browser opens a hosted collection page or isolated processor-hosted fields. Card details go directly to the PCI-compliant collection provider. The returned token/session is scoped to the payment and merchant. Submission/authentication completion schedules processing through a verified callback. No payment can succeed merely because the browser redirected to a success page.

```mermaid
sequenceDiagram
    participant M as Merchant backend
    participant A as Payment API
    participant B as Customer browser
    participant P as Hosted collection partner
    M->>A: 1. Create $30 payment with K1
    A-->>M: 2. Payment ID and scoped checkout URL
    M-->>B: 3. Open checkout
    B->>P: 4. Enter card and complete issuer authentication
    P->>A: 5. Verified session or payment event
    Note over A: Persist inbox; process and save confirmed state
    M->>A: 6. GET payment with merchant credentials
    A-->>M: 7. Committed payment status
```

The hosted checkout handler associates the collection session with our existing payment before collection begins. Trusted provider metadata carries its routing reference; callback handling validates account and object bindings against the saved mapping. Unknown objects are quarantined, not mapped using untrusted merchant claims. Payment processing uses the saved session/object: it does not charge a second time after a provider already completed automatic capture. `GET /checkout/{scoped_token}` resolves the payment and redirects to the bound collection session; it is not a merchant-wide read credential.

For the interview, delegate raw-card collection to an approved partner. Building our own card vault would expand security scope substantially. Tokenization reduces sensitive-data exposure but does not automatically establish compliance.

## 2. API contracts

These are proposed platform contracts, not copies of a provider's API. Merchant credentials identify the tenant; never trust a request's merchant ID as authority. Use versioned HTTPS APIs.

| Operation | Request and response |
| --- | --- |
| `POST /v1/payments` | Required `Idempotency-Key`; body `{order_reference, amount_minor:3000, currency:"USD"}`. Return `201`, `Location: /v1/payments/{id}`, payment ID, status `requires_payment_method`, and short-lived hosted `checkout_url`. |
| `GET /v1/payments/{id}` | Return `200` with ID, order reference, integer amount, currency, status, version, timestamps, a scoped `next_action` checkout reference when customer authentication is needed, and a sanitized decline code when relevant. `Cache-Control: no-store`. |
| Checkout submission | Partner-hosted collection supplies a scoped token/session through a verified integration. A worker confirms automatic capture using the saved external operation identity. The merchant never submits raw card details to this API. |
| Merchant webhook configuration | Authenticated onboarding/configuration stores a verified HTTPS endpoint and secret; not an arbitrary URL supplied on each charge. |

Creation returns after durable local commit, not after charging the card. A short-lived checkout reference can resolve the durable payment ID without a partner call during creation; the hosted handler creates/retrieves the provider session under its own stable operation ID. Expired sessions may be refreshed only after checking the payment's current state; refreshing must not create another collection operation for a completed or unresolved payment.

A same-key, same-normalized-payload replay returns `200` with the original payment ID and its current state; it does not create another payment. Document this as effect idempotency rather than byte-identical response replay. Compare order, amount, currency and capture mode. Same key with different payload: `409 idempotency_conflict`. Concurrent reservation uses a database unique constraint, not check-then-insert.

Validate a positive integer amount in the currency's minor units, supported currency, allowed limits, bounded references and key length. No floating-point money. Errors: `400` malformed request, `422` unsupported/invalid semantic values, `401` invalid credential, tenant-filtered `404` for unavailable/foreign payment, `429` with `Retry-After`, `503` for unavailable durable storage. A known card decline is a payment outcome, not a generic server failure. On uncertain commit or lost response, the caller retries the same key.

Keep merchant idempotency mappings for the payment record's financial retention period; archive without freeing keys for reuse. This is a design policy, not a provider guarantee. Different keys can intentionally represent different payments; merchant order-level controls must prevent accidental second purchases. A merchant must not generate a fresh key merely because the first call timed out.

## 3. Data and invariants

Route each payment ID and its merchant/key lookup to the same logical shard. Use a fixed set of virtual buckets from merchant ID plus idempotency key, mapped to physical database shards; payment IDs contain an authenticated routing hint. Thus a high-volume merchant can span buckets. Persist routing versions and coordinate migrations so one bucket never has two active writers. Cross-shard reporting is offline and not on the payment path.

| Record | Important fields and constraints |
| --- | --- |
| Payment | ID, merchant, order reference, amount_minor, currency, status, version; merchant ownership immutable. |
| Idempotency mapping | Unique `(merchant_id, key)` within its deterministic shard; normalized request hash, payment ID. Written atomically with payment. |
| External operation | Unique `(payment_id, operation_type, attempt_number)`; stable provider key, provider object ID, request hash, outcome, lease generation, next check time. |
| Work outbox | Task ID, payment ID, type, available_at, dispatch state; written with the state change motivating it. |
| Provider inbox | Unique `(provider_account, event_id)`, verified payload reference, processing state. Persist before acknowledging. |
| Payment audit | Append-only versioned transitions, operation and evidence references, actor, timestamp; unique payment/version. |
| Collection journal | Balanced debit/credit entries for confirmed collected amount and currency, keyed uniquely to the confirmed capture. |
| Merchant event/delivery | Stable event ID, payment version, payload, endpoint version, next_attempt_at, attempts, lease generation, acknowledgment/dead-letter state. |

Create payment, key mapping, initial audit, and any ready work together. When capture is confirmed, update payment, append audit and balanced journal entries, and create merchant event together in one shard transaction. Journal entries are a simplified gross collection record: debit processor receivable, credit merchant payable for equal amounts in the same currency. Actual settlement, fees, refunds, disputes and payouts would require additional accounts and flows beyond this exercise. Corrections append compensating entries; never silently edit financial history.

Worker state changes use a conditional update against payment version and current claim generation. A stale worker cannot overwrite a newer result. A lease alone cannot prevent a delayed external call: stable provider identities and a single reusable provider payment object supply the external duplicate protection.

## 4. States and uncertain results

```mermaid
stateDiagram-v2
    [*] --> requires_payment_method
    requires_payment_method --> processing: Card submitted
    processing --> requires_action: Issuer authentication needed
    requires_action --> processing: Verified authentication completed
    processing --> succeeded: Confirmed capture
    processing --> failed: Definitive rejection
    processing --> processing: Timeout or unknown result
```

`pending` from earlier lessons corresponds to nonfinal processing; `authorized` alone cannot become `succeeded`. Internal operation state can track authorization and capture separately. Automatic capture avoids requiring a merchant capture-now call. When more customer authentication is required, return a scoped action/checkout reference, then wait for verified provider state. A confirmed decline ends this payment attempt; collecting again creates a deliberate new payment/key after a definitive prior outcome. Do not start another attempt while the old operation is unresolved.

Before sending, persist the exact external operation key and payload. On timeout, retain `processing` with an internal unknown marker. Recovery worker looks up the saved provider object, consumes verified provider events, or retries the same operation only within the provider's documented safe retry contract. Never switch providers or generate a fresh key for an uncertain charge. Session creation and collection are different operations with different stable keys.

Provider support for stable identities, lookup and bounded idempotent retries is an integration requirement. Pin API version, account scope, retention window, matching rules and retryable errors in a provider adapter contract. The cited Stripe API documentation is an example, not a guarantee that every partner behaves identically. After the verified safe window expires, use status lookup, reconciliation and manual investigation rather than resubmitting a charge. A replayed server error may itself remain inconclusive.

Run a sweeper for overdue operations and undispatched tasks, independent of queue messages. A process that crashes after capture but before local commit is recovered from provider evidence; replay the same unique capture transaction locally. Reconciliation also compares provider transaction/settlement reports with local operations and journal totals by provider ID, amount and currency. Missing or conflicting records enter an investigated exception queue, not an automatic replacement charge. Reports are checkpointed and reprocessable.

Provider events can duplicate or arrive out of order. Authenticate them, durably store the inbox entry, acknowledge, then process asynchronously. Deduplicate event ID and the underlying capture/transition; different event IDs can describe one effect. Use provider object state/evidence to resolve out-of-order notifications. Do not regress succeeded to processing or convert it to failed on a stale event. Conflicting authoritative evidence triggers reconciliation.

## 5. Status retrieval and merchant notifications

`GET` authenticates merchant, routes by payment ID, and reads the owning shard's primary. Response reflects committed local knowledge; it may be processing while external success is still unknown. Do not use a lagging read replica or cache to decide whether to charge again. Poll with capped exponential backoff and jitter; quotas prevent a merchant polling loop overwhelming payment admission. Notifications reduce polling but never replace the read API.

Webhooks are the optional extension. Send event ID, type, payment ID, payment version and outcome, signed over timestamp plus exact raw body using an endpoint-specific secret. Merchant verifies signature and replay age and transactionally deduplicates event ID with its order update. Fulfillment needs a separate order-level unique job and safe shipping integration; a webhook does not guarantee one shipment.

Proposed delivery policy: persist exponential retries with jitter, starting around one second and capped at one hour, with a 72-hour delivery window. Respect a bounded `Retry-After` for `429`; retry timeouts and `5xx`. Configuration/authentication errors alert the merchant and enter suspended/dead-letter handling. A `2xx` acknowledges receipt; workers use bounded HTTP deadlines. Manual redelivery preserves the event ID. No guarantee of delivery to a permanently unavailable merchant. Store attempt history; expose operational redelivery controls. Unordered delivery is allowed: merchants compare payment versions or fetch current status.

## 6. Security

Scope server API keys to a merchant and permissions; hash stored credentials, rotate and revoke them, and never put secret keys in browser code. Short-lived customer checkout tokens grant access only to their payment session, not arbitrary merchant operations. Verify token ownership and provider-account binding. Rate limit creation, tokenization and polling separately; apply abuse controls without confusing payment declines with attacks.

Use TLS, encryption at rest, least-privilege AWS Identity and Access Management roles, private database subnets, managed secrets and restricted operator access. Keep raw card numbers, security codes, secrets and full sensitive provider payloads out of logs, queues and analytics. Limit and redact audit evidence access. No raw-card storage or production compliance certification is claimed by this design.

Validate configured webhook destinations against server-side request forgery: HTTPS only, deny private/link-local/metadata destinations, recheck DNS at connection, constrain egress and block redirects. Verify provider signatures over the raw body with the correct account's secret, replay checks and rotation support before trusting any event. Amount/currency/provider object must match our payment before recording capture.

## 7. AWS deployment and 10,000-TPS capacity reasoning

Example deployment: Application Load Balancer (ALB) routes to stateless API containers in Amazon Elastic Container Service (ECS) across Availability Zones. ECS Service Auto Scaling changes API/worker task counts. Amazon SQS (Simple Queue Service) standard queues buffer identifier-only work; workers tolerate duplicates and reordering. Separate queues/pools for collection, recovery, and merchant delivery prevent slow callbacks starving payment processing. Amazon RDS for PostgreSQL physical shards provide transactional storage, with synchronous Multi-AZ standbys for zone-level failover. Multi-AZ is redundancy, not write sharding. Authoritative reads use primaries.

Choose SQS instead of Kafka here because work delivery is sufficient; outbox/audit history provides durable replay sources. Kafka would fit a broader ordered event-stream/analytics requirement but would not remove duplicate handling or provider idempotency. Shard outbox relays and due-task indexes; do not run a global full-table scan.

Explicit planning example, requiring benchmarks:

| Calculation | Consequence |
| --- | --- |
| 10,000 new payments/s peak | 32 physical shards would average about 313 payments/s/shard under balanced distribution; benchmark skew, hot indexes and failure headroom. This is a sizing hypothesis. |
| 2 local write transactions per payment minimum | About 20,000 transactions/s system-wide before actions, retries, inbox and delivery bookkeeping; load tests must include those extras. |
| 3 KB durable data per payment assumed | About 30 MB/s at peak, or 2.59 TB/day if that peak persisted all day, before replication, indexes and backups. Peak is not assumed daily average. |
| 500-ms provider operation assumed | Little's Law gives roughly 5,000 outstanding external calls at 10,000/s; provision sockets, workers, quotas and connection pools accordingly. |
| 50% headroom planning margin | Exercise at 15,000/s including fault/skew cases; bounded provider concurrency and circuit breakers protect upstreams. |

Bound polling, database connections, pending work and tenant quotas. Keep locks short and never hold database transactions open during provider HTTP calls. Auto scale using oldest-task age, active calls, latency, CPU and database saturation, not queue depth alone. Provider quotas may constrain throughput even if local workers scale. Apply backpressure with `429`/`503` before durable admission when capacity is exhausted; preserve already accepted work.

When a provider is unavailable, accept bounded durable pending work or temporarily stop admission; do not invent successful outcomes. Queue messages may expire, so outbox/sweeper state must reconstruct unfinished tasks. A poison task enters a dead-letter queue and alerts; it remains unresolved rather than disappearing or being labeled declined.

## 8. Durability and operations

A successful creation response requires durable transactional commit; no response claiming success from memory alone. State, audit, journal and outbox commit together. Multi-AZ protects against designated instance/zone failures, not every regional disaster or logical deletion. Use backups, point-in-time restore, restricted append-only financial writes, separately protected audit exports and restore drills. Regional disaster recovery needs an explicitly agreed recovery point/time objective; asynchronous cross-region copies cannot honestly promise zero loss. Fence the old region before promoting another writer and reconcile external actions before resuming charges.

Monitor pending age, unknown outcomes, capture/journal mismatches, duplicate suppression, outbox lag, dead-letter volume, delivery success, database saturation and provider error rates. Trace by merchant/payment/operation/event IDs without card data. Alert on stuck paid-but-unpublished events and reconciliation discrepancies. Runbooks cover provider outage, shard failover, replay, compromised merchant credentials and recovery after disaster.

## 9. Failure review and validation plan

| Scenario | Required outcome |
| --- | --- |
| Concurrent identical create requests | One mapping/payment, same returned ID. |
| Same key with different amount | Conflict, no extra provider operation. |
| Crash after local creation commit, before queue send | Outbox relay/sweeper recovers work. |
| Provider captured, reply lost, worker dies | Pending until evidence; same provider identity, one local journal posting. |
| Old worker resumes after lease expiry | Conditional state write rejected; provider idempotency protects the external call. |
| Reordered/duplicate provider events | No state regression or duplicate financial entry. |
| Capture success transaction rolls back | Provider lookup replays the whole local state/audit/journal/event transaction. |
| Merchant processes webhook, acknowledgment lost | Same event redelivered; merchant deduplicates and does not fulfill again. |
| Foreign merchant reads payment | Tenant-filtered not-found, no sensitive data. |
| Primary unavailable or provider quota exhausted | Backpressure/processing, never false payment success or unsafe failover charge. |

Before production: exercise these crash boundaries and concurrent requests, verify the chosen partner's contract in its sandbox, run sustained/skewed 10k/s load and failover tests, and test restore and reconciliation. These checks are specified, not executed: this repository contains study documentation. Documentation completeness is not proof of production correctness, compliance or measured throughput.

## Official technical references

- [AWS: transactional outbox](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html)
- [AWS: SQS standard delivery semantics](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/standard-queues.html)
- [AWS: RDS Multi-AZ instance deployments](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/Concepts.MultiAZSingleStandby.html)
- [AWS: ECS service auto scaling](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/service-auto-scaling.html)
- [AWS: Application Load Balancer](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/introduction.html)
- [Stripe: idempotent requests](https://docs.stripe.com/api/idempotent_requests)
- [Stripe: payment lifecycle](https://docs.stripe.com/payments/payment-intents)
- [Stripe: provider webhooks](https://docs.stripe.com/webhooks)

Resume teaching from status retrieval in the earlier checkpoint, using this document as a reference rather than presenting all of it at once.
