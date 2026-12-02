# Payment system interview study guide

Session: December 1, 2026 (America/Los_Angeles). Status: complete proposed interview reference added; teaching remains in progress.

## Complete reference and requirement review

Start with [the complete proposed solution](solution.md) and [requirement coverage review](coverage.md). These finish the documentation against Hello Interview’s publicly visible scope. They are new reference material, not a claim that the entire design has already been taught or implemented. The earlier sections below preserve the learning sequence; their open items are addressed in the reference unless explicitly identified there as implementation limits.

## Latest teaching checkpoint

Continue with [Automatic capture and reliable webhook delivery](automatic-capture-and-webhooks.md), which adds the current five-box diagram, everyday Checkout example, notification retries and worker crash recovery. [RESUME.md](RESUME.md) is the current resumption point. The authorization-only sections below preserve our earlier learning sequence, rather than the full current checkout flow.

## Goal and teaching approach

Prepare Minh for system design technical interviews for his next software engineering job. Teach reasoning, not a memorized architecture. Start with the real interview source, explain WHAT and WHY, then develop HOW one node and one arrow at a time. Do not assume backend knowledge. Continue without repeatedly asking whether the explanation is clear; Minh will explicitly interrupt when something needs clarification. This replaces the earlier habit of asking understanding checks after each small step. Ask a focused question only when a substantive design decision or missing requirement needs Minh's input.

## Original source and scope

Source: [Hello Interview - Design a Payment System like Stripe](https://www.hellointerview.com/learn/system-design/problem-breakdowns/payment-system).

Exact title: "Design a Payment System like Stripe."

Permitted short excerpt, not the full statement: "Merchants should be able to initiate payment requests (charge a customer for a specific amount)."

Remaining core requirements, summarized: accept credit/debit card payments and allow merchants to check payment status. The source describes a peak-load example of about 10,000 transactions per second. The later reference includes a capacity plan for that peak; it has not been load-tested.

The source sets aside saved payment methods, refunds, reporting/history, alternative payment methods, subscriptions, and merchant payouts. The historical lesson below covers authorization and retries. The complete reference adds collection, API contracts, recovery, security and scaling; detailed teaching of those additions remains ahead. Settlement and payout are distinguished from capture, and a payout subsystem is outside the source scope.

The earlier saved exercise about collecting money through an external provider was our own exercise. It is superseded as the main prompt by the Hello Interview problem. Using a processing partner is our integration proposal, not source wording. The complete reference makes its required guarantees explicit; a production partner has not been selected.

## WHAT, WHY, HOW

WHAT: Build a platform that helps a business request a card payment and learn its status. Example: a restaurant asks us to process a $30 dinner payment.

WHY: A React Pay button does not by itself reliably move money. Networks disconnect, servers restart, duplicate requests arrive, and replies can disappear after an external action has already happened.

HOW: Start with a successful authorization request. Then examine a lost reply to the restaurant, concurrent retries, and a lost reply from external processing. Add state and duplicate protection where each failure motivates them. Add AWS deployment examples only when their responsibilities become relevant; none have been chosen yet.

## Whiteboard participants

| Participant | Responsibility |
| --- | --- |
| Customer and restaurant frontend | Customer reviews an order and presses Pay. Context for the flow, not the platform being designed. |
| Restaurant backend | Server behind the restaurant app. Identifies the order and determines its trusted amount; sends the payment request. Do not trust a browser-supplied price alone. |
| Our payment platform | The system we are designing. Records requests, coordinates processing, tracks outcomes, and answers the merchant. |
| Our database | Durable storage for payment records and operation identifiers. Receiving an external reply does not update it automatically. |
| External payment processing | An intentionally grouped box for external processing partners, card networks, and financial institutions. The exact integration is still open. |

### External entity example

Visa and Mastercard are examples of card networks. If a customer uses a Visa card issued by Chase, Visa routes messages while Chase is the issuing bank that normally decides whether to approve. A processor/acquiring partner may sit between our platform and the network. Do not assume our platform can call any bank or network directly.

References: [Visa - accepting payments and participant roles](https://www.visa.ca/en_CA/run-your-business/accept-visa-payments.html) and [VisaNet Connect - access for eligible clients](https://developer.visa.com/docs/visanet-connect-acceptance).

The original whiteboard label "External Payment Network" grouped several distinct participants. We revised it to "External payment processing." Opening that box into its individual participants remains a later topic.

## 1. Build the successful authorization flow

The restaurant is the merchant: the business asking our platform to collect money. Our platform is the system under design.

1. The restaurant backend sends the order reference and a request for $30 USD. This is a request, not proof of payment.
2. Our platform saves a payment record marked pending. We now have a durable reference, but not a confirmed outcome.
3. After the save succeeds, our platform asks external processing to authorize the card payment.
4. External processing returns an approved authorization result.
5. Our platform explicitly updates the stored payment to authorized.
6. After the update is saved, our platform returns the payment ID and authorized status to the restaurant.

```mermaid
sequenceDiagram
    participant R as Restaurant backend
    participant P as Our payment platform
    participant D as Our database
    participant E as External processing
    R->>P: 1. Request $30 USD for order 123
    P->>D: 2. Save payment as pending
    D-->>P: Record saved
    P->>E: 3. Request authorization
    E-->>P: 4. Authorization approved
    P->>D: 5. Save authorized status
    D-->>P: Update saved
    P-->>R: 6. Payment ID and authorized status
```

### What the statuses mean

- Pending: recorded or in progress; no confirmed final outcome is stored. It must not be interpreted as a confirmed decline.
- Authorized: approval has been obtained, typically reserving the amount. This does not establish that money reached the restaurant's bank account.
- Unknown outcome: an external operation may have happened, but we lack confirmation. It may still appear as pending in our current simplified model. Whether to add a separate status is open.
- Declined/failed: requires suitable evidence; a timeout by itself is insufficient.

Correction preserved: the first sketch called approval "successful." We refined that to "authorized" because authorization, capture, and settlement are different stages. This lesson has not yet designed the latter stages.

## 2. Failure case A: our final reply to the restaurant is lost

Our database already says authorized, but the restaurant never receives our response. Its timeout means only "no answer arrived in time." It does not mean authorization failed.

The restaurant retries. Without a way to recognize the same operation, our platform might request another authorization.

### Restaurant idempotency key K1

The restaurant creates K1 before its first request and reuses K1 for retries of the same intended operation. A distinct intended payment uses a new key, even if the customer and amount happen to match.

Idempotency means repeated requests have the same intended effect as one request. It does not universally require identical response text.

```mermaid
sequenceDiagram
    participant R as Restaurant backend
    participant P as Our payment platform
    participant D as Our database
    R->>P: Request $30 using K1
    Note over P,D: Authorization already completed
    P->>D: Save authorized result for K1
    P--xR: Response lost
    Note over R: Timeout; outcome unknown to restaurant
    R->>P: Retry same payment using K1
    P->>D: Find restaurant and K1
    D-->>P: Existing authorized payment
    P-->>R: Existing payment ID and status
```

No additional external authorization is needed for this already-recorded result.

### Payment ID versus idempotency key

| Identifier | Created by / purpose | Example |
| --- | --- | --- |
| Payment ID | Our platform's reference for its payment record; useful for later status retrieval. | payment-456 |
| Restaurant idempotency key | Restaurant's identifier for one intended operation, available before it receives our payment ID. | K1 |
| External operation identifier | Stable reference saved before the external request; reused for retries of that same authorization under the partner's supported contract. | A1 |

Earlier spoken example: "dinner-123-attempt-1." The word attempt must not imply changing the key for each network retry. All transport retries of that intended operation reuse K1. Use an opaque stable value in real contracts; its format is not decided.

## 3. Concurrent retries: reserve the key in the database

Conceptual payment record discussed:

| Field | Example / role |
| --- | --- |
| Restaurant identity | Identifies the merchant; key uniqueness is scoped to this identity. |
| Merchant idempotency key | K1 |
| Order reference | order-123 |
| Amount and currency | $30 USD; integer minor-unit representation remains to be defined. |
| Payment ID | payment-456 |
| Status | pending, then authorized if approval is confirmed |
| External operation ID | A1, saved before the external authorization |

Proposed database constraint: UNIQUE(restaurant_id, idempotency_key). Two restaurants may choose the same key without referring to the same operation.

A plain "check whether K1 exists, then insert" is unsafe by itself. Two requests can both check before either inserts. Let the database enforce the reservation atomically. Only one request can create the record. The other reads the existing record.

```mermaid
flowchart TD
    Q["Request: restaurant, K1, $30 USD"] --> I["Attempt atomic insert with unique restaurant and key"]
    I -->|"New record created"| W["Owner continues processing"]
    I -->|"Key already exists"| L["Read existing payment"]
    L --> M{"Same operation details?"}
    M -->|"No"| X["Reject conflicting key reuse"]
    M -->|"Yes"| S{"Stored status?"}
    S -->|"Authorized"| A["Return stored payment result"]
    S -->|"Pending"| P["Report processing or unresolved"]
```

The duplicate does not independently start another authorization. Compare the payment-defining request details: changing the amount, currency, order, or other relevant operation fields under the same key must not silently create a different payment. Exact comparison rules and error codes are not yet designed.

Analogy: one reserved parking space. Two requests can arrive together, but the database allows only one to claim that restaurant/key pair.

Limitation: this constraint does not solve worker crashes, abandoned pending records, or scheduling recovery. Those remain open; duplicate prevention is not the same as guaranteed completion.

## 4. Failure case B: the external reply is lost

Our platform sends an authorization request. External processing approves it, but the response never reaches us. Our database still says pending.

A unique payment record does not, by itself, prevent repeated external effects. If we blindly send a new operation, the outside system might authorize twice.

### External operation A1

Proposed integration requirement: use a processing partner with documented idempotency support or an equivalent duplicate-recognition/recovery mechanism. Save a stable external authorization identifier A1 before the first send. Reuse A1, with the same relevant payload, for retries of that authorization.

```mermaid
sequenceDiagram
    participant P as Our payment platform
    participant D as Our database
    participant E as External processing
    P->>D: Save pending payment and operation A1
    D-->>P: Saved
    P->>E: Authorize $30 using A1
    Note over E: Authorization approved
    E--xP: Reply lost
    Note over P,D: Stored result remains unresolved
    P->>E: Query status or retry A1 per partner rules
    E-->>P: Existing authorization result
    P->>D: Save confirmed authorized status
```

The replay behavior in this diagram is conditional on the partner's actual contract; it is not a universal capability of banks or card networks. Queries and retries are alternative recovery routes, depending on the integration.

Keep the payment unresolved until suitable evidence arrives. Do not mark it failed merely because of a timeout. If the partner cannot safely recognize retries, do not assume that sending A1 as an arbitrary field makes the operation safe.

Specific partner behavior, key scope and retention, retry eligibility, payload matching, status-query support, and webhook/reconciliation options need verification before implementation. A distinct external operation such as capture would need its own operation identity; this is a clarification, not a capture design completed in this session.

Reference for later verification: [Stripe - idempotent requests](https://docs.stripe.com/api/idempotent_requests). This is an example of a provider-specific API contract, not proof that all downstream payment systems behave identically.

## 5. What each protection covers

| Protection | What it addresses | What it does not establish |
| --- | --- | --- |
| Restaurant key K1 | Restaurant retries refer to the same intended operation. | External processing cannot duplicate effects. |
| Database uniqueness | Concurrent requests cannot create two records for the same restaurant/key pair. | A pending record will eventually complete after a crash. |
| External operation A1 and partner guarantees | Safe recognition/recovery of repeated external authorization attempts, when supported. | Unlimited retry safety or completed settlement. |
| Saved status | Known outcomes can be returned after a lost merchant reply. | An unresolved timeout is a decline. |

Interview reasoning: follow the action across each boundary. Receiving a request, writing a row, obtaining authorization, and transferring money are separate facts. Explain what we know durably, what remains uncertain, and how retries avoid a new financial effect.

## 6. Questions, corrections, and learning evidence

- Minh asked for the original problem verbatim. We retrieved Hello Interview, distinguished its exact title and short excerpt from our summaries, and corrected the earlier invented-exercise framing.
- Minh clarified that interview readiness for a new engineering job is the goal, rather than choosing an easier unrelated exercise.
- Minh requested slow node-by-node and arrow-by-arrow teaching without assumptions about backend knowledge.
- Minh explicitly asked us to stop repeatedly asking whether he was clear; continue until he interrupts.
- Minh asked for a concrete example of the external entity. We explained the Visa network versus a Chase-issued card and clarified that the whiteboard box grouped multiple outside participants.
- Minh requested the guide with diagrams and then explicitly requested a GitHub push.
- Demonstrated evidence: Minh said the initial two boxes and their responsibilities were clear. No independent design exercise or explanation of idempotency/concurrency has been assessed. Do not mark these topics mastered based on "keep going."

## 7. Resume here

The current stopping point, learning evidence and next lesson are in [RESUME.md](RESUME.md). See the [latest lesson](automatic-capture-and-webhooks.md) for automatic capture, webhook duplicate handling and worker recovery. The initial authorization flow above is a historical teaching step, not a finished interview solution.

## Glossary

| Term | Meaning |
| --- | --- |
| Merchant | The business accepting the customer's payment; the restaurant in our example. |
| Backend | Server-side application behind the frontend. |
| Authorization | Approval to proceed with a payment, typically reserving an amount. |
| Capture | A later step to collect an authorized payment; detailed flow not yet taught. |
| Settlement | Financial transfer/accounting between participants; detailed flow not yet taught. |
| Timeout | No response arrived within a waiting period; outcome may remain unknown. |
| Retry | Another delivery attempt for an operation. |
| Idempotency | Repeating an operation preserves the intended effect of performing it once. |
| Unique constraint | Database-enforced rule preventing duplicate values for a specified key. |
| Durable state | Stored information intended to survive process restarts, subject to the storage system's guarantees. |
| Reconciliation | Comparing our records with external records to investigate and resolve discrepancies; not yet designed. |
