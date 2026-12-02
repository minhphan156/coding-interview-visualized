# Requirements coverage and completion review

Reviewed December 1, 2026 against [Hello Interview's payment problem](https://www.hellointerview.com/learn/system-design/problem-breakdowns/payment-system). This maps its publicly visible scope and deep-dive headings, not the inaccessible premium solution. All descriptions here are paraphrases.

## Verdict

The previous notes were an intentionally partial lesson. [solution.md](solution.md) now supplies a complete proposed interview reference for the visible scope. It covers APIs, ownership, card collection, asynchronous processing, status reads, money records, failure recovery, security, and capacity reasoning. Completion refers to documentation coverage, not an implementation, demonstrated learner mastery, guaranteed throughput or production certification.

| Source area | Prior gap | Reference coverage |
| --- | --- | --- |
| Merchant requests a charge | No concrete API | Section 2: versioned creation, validation, tenant credentials, key replay and errors. |
| Card payment collection | Authorization-only starting sketch | Sections 1–4: hosted collection, authentication, automatic capture, confirmed outcomes. |
| Merchant sees status | Read journey not taught | Sections 2 and 5: authenticated primary read, ID ownership, pending and final states. |
| Security | General discussion | Sections 1 and 6: card isolation, token scoping, credentials, tenant controls, event verification and safe webhook egress. |
| Durable, auditable records | Incomplete schema/recovery | Sections 3, 4 and 8: transactional journal/audit/outbox, replay, reconciliation, backups and explicit disaster limits. |
| Financial correctness | Uncertain outcomes open | Sections 3–4: local constraints, stable external operations, unknown-state recovery and no blind recharges. |
| Approximate 10,000-TPS peak | No capacity design | Section 7: API/worker scaling, database sharding, quantitative assumptions, provider quotas and bottlenecks. |
| Optional merchant callbacks | Retry policy and security open | Section 5: signatures, stable event IDs, bounded retries, ordering and dead-letter handling. |

## Scope and boundary corrections

The existing authorization walkthrough and hosted Stripe example were useful teaching steps. They are not the complete platform. The final proposal keeps processor connectivity external while owning merchant-facing orchestration, records, API behavior and recovery. A processing partner must be selected and its safe retry/lookup contract verified before implementation. We do not claim direct arbitrary bank access.

Saved cards, refunds, history/reporting features, additional payment methods, subscriptions and merchant payouts remain outside the source's initial scope. They are not missing requirements. Internal audit/reconciliation still exist for correctness. Authorization is not capture; capture is not settlement or payout. Core status retrieval works even if optional webhook delivery is unavailable.

## Residual limits that must remain explicit

- Detailed Hello Interview premium content was not inspected; this is an independently reasoned design for its accessible requirements.
- A 10,000-TPS design needs realistic load/failover measurement. Arithmetic and shard counts are sizing hypotheses, not benchmark results.
- No distributed design can establish unconditional zero data loss from a diagram. The reference protects acknowledged state against specified local failures; regional disaster recovery requires a chosen fault model and recovery objectives. Asynchronous regional copies do not supply a zero-loss guarantee.
- Partner guarantees, provider limits, merchant policies, security review, retention obligations and operational service targets must be fixed before building a real service.
- Earlier lessons accurately record what Minh studied. New reference material was requested for completion and must not be backfilled as a fictitious teaching transcript.

## Review performed

Compared the latest published repository with the source; preserved the prior lesson files; reviewed failure boundaries, state transitions, tenant isolation, idempotency routing, local atomicity and capacity arithmetic. Checked relative Markdown links, code fences and Git whitespace. See the final assistant report for actual commit/publication results. Software/load/fault-injection checks remain a future implementation validation plan.
