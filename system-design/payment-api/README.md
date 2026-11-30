# Payment API design

Status: queued for a future teacher-led session; not a finalized design. Current active lesson remains the URL shortener.

## Original study prompt

Design a backend API for collecting a payment through an external payment provider. Explain how callers can retry after communication failures without unintentionally charging a customer twice. This is our own exercise, prompted by Minh's question during the URL-shortener lesson.

## Why this problem

A charge can succeed even when its response is lost. A caller must distinguish retrying one intended payment from initiating a new purchase. Correctness matters because unintended duplicate effects can cost customers money.

## Discussion captured

- Minh connected idempotency to preventing duplicate charges and requested a separate payment API problem.
- Idempotency means repeating an operation has the same intended effect as performing it once; identical response text is not the general definition.
- Reuse an idempotency key for retries of one operation; use a new key for a distinct purchase, even when the customer and amount match.
- Protection must extend to the provider performing the charge. A key stored only in our database does not by itself prevent duplicate external charges.
- The provider's actual guarantees, key retention, and retry behavior must be verified when choosing an integration.

## Future scope to agree

Start with one payment for one order. Decide what success means and how to represent pending, successful, failed, and unknown outcomes. Explore concurrent retries, key/payload mismatches, provider timeouts, durable state, webhook delivery and reconciliation as relevant. Refunds, currencies, authentication, and broader checkout behavior remain to be scoped.

## Reference

[Stripe API: Idempotent requests](https://docs.stripe.com/api/idempotent_requests). Provider-specific reference, not a universal payment API contract or the source of our original exercise.

## Resume here

Follow ../AGENTS.md: introduce the prompt, explain what/why/how, then start a whiteboard with client, our server, database, and payment provider. Trace one successful payment before adding the lost-response branch. No architecture has been agreed and no understanding beyond the payment/idempotency analogy has been assessed.
