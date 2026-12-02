# Payment system resumption checkpoint

Session: December 1, 2026, America/Los_Angeles. Complete proposed reference added by request; teaching remains in progress.

- Source: https://www.hellointerview.com/learn/system-design/problem-breakdowns/payment-system
- Complete proposed reference: [solution.md](solution.md)
- Requirements coverage and limitations: [coverage.md](coverage.md)
- Initial study guide: [README.md](README.md)
- Latest lesson and diagrams: [automatic-capture-and-webhooks.md](automatic-capture-and-webhooks.md)

## Teach this way

Prepare Minh for system design interviews for his next engineering job. Teacher first, clear short explanations, one node/arrow at a time. Do not assume backend knowledge. Continue without repeated clarity/permission checks or surprise quizzes; Minh will interrupt or request practice.

## Latest teaching checkpoint (historical five-box view)

Five conceptual boxes: merchant backend, payment API, platform database, external payment processing, webhook delivery worker. Frontend and merchant-owned storage may be shown when needed, but are outside our platform boundary.

Ordinary card checkout uses automatic capture; no separate merchant capture-now call in this example. Hosted Checkout creates a session and collects card details directly. Session creation is not payment success. Authorization is not yet confirmed collection or payout.

Existing retry protections remain: K1 for one intended merchant operation, unique merchant/key record, stable A1 for an external authorization under a verified partner contract. Different external operations need appropriate separate identities. Timeouts are unresolved, not automatically failure.

On confirmed payment success, persist successful state plus waiting event E1 together. Worker atomically claims a due event, sends a signed webhook, marks delivered on acknowledgment, and persists a retry schedule otherwise. Same event ID is reused on delivery retries.

Merchant saves event ID and paid order update transactionally, recognizes duplicates, and acknowledges them. Order-level fulfillment protection is also needed; event deduplication alone does not guarantee one shipment.

Claims expire after a deadline so another worker can recover after a crash. Expired claims do not prevent stale workers from still sending. Merchant duplicate handling remains necessary.

## Understanding evidence

Minh recalled the main request path, pending before the external request, and updating approval afterward. The precise label was corrected to authorized. He questioned the need for Stripe and manual capture, prompting the ordinary automatic-capture example. He requested explanation of duplicate event handling rather than being quizzed. No mastery claim.

## Exact next step

Introduce payment status retrieval when a webhook is delayed: one merchant-to-payment-API read arrow, then a database lookup. Explain the payment ID and merchant ownership check. This is a proposed next lesson, not already taught.

## Reference completion versus learning progress

Minh requested that the repository contain a complete solution satisfying Hello Interview’s problem. The new solution.md addresses the earlier open API, recovery, schema, security, webhook and scaling areas. It proposes AWS deployment and sharding with explicit capacity assumptions. The core uses automatic capture; settlement is distinguished and payout remains out of scope. See coverage.md for fault-model, provider and load-validation limits.

Do not restart or treat this document as proof of mastery. Continue the next teaching step above slowly, using the reference as needed. New reference content has not yet been taught. No software implementation or load tests were requested or performed.
