# Automatic capture and reliable webhook delivery

Checkpoint: December 1, 2026, America/Los_Angeles. This extends the [initial authorization lesson](README.md). It records discussion, not a complete production design.

Later completion: [solution.md](solution.md) addresses the open design items recorded here. This lesson is preserved as the teaching checkpoint, not the final reference.

## What and why

We are designing a Stripe-like payment platform for interview preparation. The merchant wants to accept an ordinary online card payment, learn the result, and fulfill the order once. Payment and notification requests can time out or be delivered again.

Four boxes were a teaching starting point, not a complete interview solution. We now have five conceptual boxes: merchant backend, our payment API, our database, external payment processing, and a webhook delivery worker. Add components only when a requirement or failure motivates them. Frontend and merchant-owned storage exist outside our platform boundary even when omitted from an internal sketch.

## Why a merchant might use Stripe

A merchant can integrate with a bank's payment-acceptance service or another processor directly; Stripe is optional. A restaurant backend cannot simply write to arbitrary customer bank balances. A direct integration still needs approved payment relationships and appropriate processing infrastructure.

Stripe bundles payment connectivity, secure checkout/card collection, payment state management, API retry support, notifications, fraud tools, dispute tools, and transaction/deposit reports. Some features are separate products or cost extra. Other providers may supply many of the same capabilities; direct integration does not mean building everything from scratch. The merchant still owns order logic, fulfillment, secure integration, and correct notification handling.

References: [Stripe processing overview](https://stripe.com/resources/more/how-payment-transaction-processing-works), [features](https://stripe.com/payments/features), [security responsibilities](https://docs.stripe.com/security/guide).

## Authorization versus capture: a revision of the teaching example

Authorization approves and typically reserves an amount. Capture requests collection of that authorized payment. Settlement and payout happen later; capture is not proof that the merchant's bank account has received money.

Separate manual capture is useful when a merchant wants to reserve funds before deciding to collect. Our example: reserve $30 for dinner, then collect after the kitchen accepts the order; cancel the authorization if it cannot fulfill. Hotels are another use case.

Minh asked why an ordinary purchase needs a second merchant call. Correction: it need not. We had introduced an optional manual-capture flow without motivating the business requirement.

Current teaching choice: an ordinary online card checkout with automatic capture. The merchant does not send a separate capture-now request. Our platform coordinates the underlying stages. Exact provider status names are not the same as our conceptual labels.

Reference: [Stripe separate authorization and capture](https://docs.stripe.com/payments/place-a-hold-on-a-payment-method).

### Everyday Checkout example

1. Store backend creates a Checkout Session for its trusted order amount.
2. Stripe returns a hosted payment-page URL.
3. Browser visits that page; card details are entered into Stripe's form.
4. Customer submits payment; Stripe coordinates authorization and automatic capture.
5. Stripe sends a payment event to the merchant backend. The merchant verifies the event and payment status, maps it to the order, and records the order as paid when appropriate.
6. Merchant starts fulfillment. Money becoming available and payout to its bank account are later concerns.

The initial create-session response is not a payment-success confirmation. A checkout completion event is not universally proof of paid funds for every payment method: delayed methods require the appropriate later success outcome. Our current example is an ordinary card purchase.

A browser success page is not sufficient for reliable fulfillment: the browser can disconnect after payment. The merchant needs server-side notification handling and/or appropriate verification, not trust in a redirect.

Sources: [Checkout lifecycle](https://docs.stripe.com/payments/checkout/how-checkout-works?payment-ui=stripe-hosted), [fulfillment](https://docs.stripe.com/checkout/fulfillment?ui=full-page).

## Current five-box platform view

This diagram is a conceptual platform view, not a complete hosted-checkout sequence. It intentionally omits browser UI and merchant-owned database internals.

```mermaid
flowchart TD
    M["Merchant backend"] -->|"Create checkout or payment with K1"| P["Our payment API"]
    P -->|"Payment record and operation IDs"| D[("Our database")]
    P -->|"Process payment under partner contract"| E["External payment processing"]
    E -->|"Confirmed result"| P
    P -->|"Save success and waiting event together"| D
    W["Webhook delivery worker"] -->|"Claim and read due events"| D
    W -->|"Signed event E1 with payment ID and outcome"| M
    M -->|"Acknowledge accepted event"| W
    W -->|"Save delivered status or retry schedule"| D
```

The platform payment result and merchant order state are different records, owned by different systems. The worker delivers a notification, not a new payment instruction.

## Webhook: a separate server-to-server request

A webhook is a new HTTP request from our platform to a merchant-provided endpoint. It is separate from the response to the original merchant API call.

Conceptual payload: stable event ID E1, payment ID payment-456, and confirmed outcome. The merchant uses its saved payment/order mapping to locate the order. The signature helps the merchant authenticate the message and detect tampering when verified correctly.

Our conceptual status meanings:
- Pending or unresolved: no confirmed successful outcome stored. Do not ship solely because a request was accepted or timed out.
- Authorized: approval obtained; automatic capture may still need to finish.
- Paid: our merchant-facing teaching label for a confirmed successful collected card payment. It does not promise settlement, payout, or immunity from later disputes.
- Failed/declined: requires suitable evidence; a timeout alone does not establish this.

Order fulfillment is a merchant policy. We are teaching a simple ship-after-confirmed-payment policy, not a universal rule.

## Save the payment result and notification together

When our platform learns payment succeeded, save the successful state and E1 marked waiting for delivery in one database transaction. The changes either both commit or neither commits.

Why: otherwise a crash could leave payment recorded as successful with no notification to send. The saved event is often called an outbox record; the term is an explanatory label for what we discussed, not a new queue service.

This local transaction does not include the external financial system. Recovery when the external action succeeds before we save its result remains open.

## Worker: background notification delivery

The worker is a separate program inside our platform. It reads saved due events and sends them to merchants, allowing notification delivery to continue without keeping the payment API waiting for a slow merchant.

1. Find a due waiting event.
2. Claim it temporarily in the database.
3. Send its signed notification.
4. On a successful acknowledgment, save delivered.
5. On timeout or retryable failure, persist a later attempt time and reuse the same event ID.

Do not assume retries continue forever or guarantee eventual delivery to an unavailable endpoint. Backoff, retry limits, terminal failures, monitoring and redelivery tools are not yet designed.

## Lost acknowledgment and duplicate handling

Example: the merchant receives E1, saves its ID, and marks the order paid. Its acknowledgment gets lost. Our worker retries E1.

On the duplicate, the merchant recognizes E1, leaves the order unchanged, and acknowledges again, for example with HTTP 200. When our worker receives that acknowledgment, it marks E1 delivered.

```mermaid
sequenceDiagram
    participant D as Platform database
    participant W as Delivery worker
    participant M as Merchant backend
    participant S as Merchant database
    W->>D: Claim waiting event E1
    D-->>W: Claim granted
    W->>M: Signed E1, payment-456 succeeded
    M->>S: Atomically save E1 and mark order paid
    S-->>M: Committed
    M--xW: Acknowledgment lost
    W->>D: Schedule retry of E1
    W->>M: Send same E1 again
    M->>S: Check saved event and order state
    S-->>M: Already processed
    M-->>W: Acknowledge without repeating action
    W->>D: Mark E1 delivered
```

Saving the merchant's processed event ID and order update together prevents a crash gap. A database uniqueness rule and transaction must enforce concurrent duplicate handling, rather than a plain check followed by an unrelated write.

Different events can refer to the same payment/order. Event-ID deduplication alone does not ensure single fulfillment. The merchant also needs an order-level rule or durable fulfillment record. An order update transaction does not atomically include a shipping provider call; actual fulfillment reliability remains a separate design concern. Do not claim this alone guarantees exactly-once shipping.

Reference: [Stripe webhook handling](https://docs.stripe.com/webhooks), [fulfillment and repeated/concurrent calls](https://docs.stripe.com/checkout/fulfillment?ui=full-page).

## Worker crashes and temporary claims

If a worker crashes, saved events remain available. With multiple workers, two could both read E1 as waiting. Use an atomic database claim so only one holds the current unexpired claim.

Worker A claims E1 until a deadline. Worker B cannot claim it while that claim is valid. If A crashes, the claim expires and B can later claim and attempt delivery.

```mermaid
sequenceDiagram
    participant A as Worker A
    participant D as Platform database
    participant B as Worker B
    participant M as Merchant backend
    A->>D: Atomically claim E1 until deadline
    D-->>A: Granted
    B->>D: Try to claim E1
    D-->>B: Unexpired claim exists
    A->>M: Send E1
    Note over A: Crashes before saving delivery outcome
    Note over D: Claim deadline passes
    B->>D: Claim expired E1
    D-->>B: Granted
    B->>M: Retry E1
    M-->>B: Acknowledge, deduplicating if needed
    B->>D: Mark delivered under current claim
```

The claim is a lease: temporary ownership, not permanent locking. A stalled original worker can outlive its deadline, so leases do not eliminate overlapping sends. Merchant duplicate handling is still required. Claim-owner validation for database updates and lease-renewal details have not been taught yet.

## Interview framing and learning evidence

The starting four boxes are not the final answer to Hello Interview. Clarify requirements, trace a minimal flow, then add components because of concrete failure, scale or security needs. The fifth box was motivated by reliable asynchronous delivery. No queue, AWS service, or complete 10,000-TPS architecture has been selected.

Minh independently recalled pending before external processing, the platform-to-external arrow, and changing pending to an approval state afterward. We refined the label to authorized. He also paraphrased the merchant-to-platform-to-financial-system path. These are concrete learning observations, not evidence that all payment design is mastered.

He asked why Stripe is needed, requested its feature responsibilities, challenged an unnecessary manual-capture call, and asked for an everyday-realistic integration. He requested direct explanation when unsure about duplicate webhook handling. Do not turn each next step into a quiz or repeatedly ask permission to continue.

## Exact stopping point and next step

Stopped after worker claims/crash recovery and the distinction between pending, authorized and paid.

Next proposed lesson: give the merchant a way to retrieve payment status when a webhook is delayed. Begin with one read arrow from merchant backend to our payment API, then the database read. Explain stable payment IDs and merchant authorization before HTTP details. This next lesson has not been taught.

Unresolved: recovery of uncertain external payment outcomes; capture/settlement/payout details; finite webhook retries and backoff; event ordering; secure webhook verification; fulfillment reliability; concrete API contracts; data model; AWS deployment and scaling.
