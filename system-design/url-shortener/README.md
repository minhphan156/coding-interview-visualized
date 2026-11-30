# URL shortener — study guide

Checkpoint: November 29, 2026. This is a study-in-progress record, not a finished production design.

## What are we building?
A service that accepts a destination web address and creates a compact shareable link. Opening the short link takes the visitor to the original destination through an HTTP redirect.

## Why does it exist?
Short links are convenient in text messages, printed material, and marketing campaigns. An API lets other software create them automatically. A company can use a third-party service or operate its own internal service. The destination website does not need to integrate with the shortener. A shorter address does not inherently make the destination page faster.

## How to study these notes
1. Read [the diagrams and request walkthroughs](diagrams.md).
2. Read [the design and backend concepts](design.md).
3. Review [our questions and answers](questions.md).
4. Use [the session checkpoint](session.md) to resume with an assistant.

## Current design
- Create links through `POST /links`; open them through `GET /{code}`.
- Use a database-assigned numeric ID, encoded as Base62 for the short code. This replaced our initial random-code proposal to avoid random-code collision retries.
- Different intentional creation operations produce different links, even for the same destination. Minh explicitly chose to keep this simple, without destination deduplication.
- Retries of one creation operation reuse an idempotency key and retrieve its saved result.
- The durable store is PostgreSQL; our example AWS deployment uses RDS for PostgreSQL.
- The scaling example uses an Application Load Balancer, EC2 instances managed by an Auto Scaling group, and a shared ElastiCache cache.

The HTTP details and AWS choices were taught as a working design, not independently implemented or load-tested. Exact capacity, security scope, timeout values, and retention policies remain open.

## Source and scope
Original exercise: [Hello Interview: Bitly](https://www.hellointerview.com/learn/system-design/problem-breakdowns/bitly), by Evan King, accessed November 29, 2026. Our brief is paraphrased; these notes record our own teaching discussion rather than copying the article's solution.

The source includes optional aliases and link expiration and excludes accounts and analytics from its initial exercise. Its illustrative scale and availability targets have not been adopted as our requirements. Optional features remain deferred. Our 10,000-requests-per-second and 90-percent-hit-rate calculations are practice assumptions, not measurements.

[Official references](sources.md) · [Teaching playbook](../AGENTS.md) · [Future payment API problem](../payment-api/README.md)
