# Resume checkpoint — November 29, 2026

## Current activity
URL-shortener API/system design study for senior SWE interview preparation. Minh asked to save all progress, diagrams, and context to GitHub. This is an interim checkpoint, not a declaration that the design is finished.

## Read first
[Study guide](README.md), [design notes](design.md), [diagrams](diagrams.md), [questions and answers](questions.md), and [workspace playbook](../AGENTS.md).

## Current working choices
Database-generated numeric IDs with Base62 short codes; shared PostgreSQL records and transactional idempotency; no destination deduplication. AWS example: ALB → EC2 API group, with shared ElastiCache and RDS PostgreSQL. Cache-aside with TTL plus a proposed LRU policy; exact settings unselected. Distinguish the initial random-code proposal from the current ID approach.

## Last point discussed
Database rate versus concurrency. Minh pictured an office of paper records and asked whether updates to different papers can overlap. We explained that different-row updates usually proceed concurrently, same-row updates generally wait for transaction-held row locks, and shared hardware still limits capacity.

## Resume next
Do not repeat the full lesson. Briefly orient to the current diagram. A useful next lesson is minimal PostgreSQL CRUD: one illustrative link row and how INSERT/RETURNING and SELECT by primary key implement the existing arrows. Offer this as the next teaching step, not completed work. Follow Minh's preference if he instead wants more scaling depth. Explain unfamiliar syntax, stay slow, and avoid introducing a collection of new edge cases without a reason.

## Still open
Exact schema and SQL, idempotency key scope/retention and conflict handling, numerical requirements and load testing, cache capacity/TTL configuration, authentication and abuse controls, redirect cache controls, optional link expiration and aliases, and deeper database scaling. None should be silently treated as completed requirements.

## Future topic
[Payment API](../payment-api/README.md) is queued separately, using the duplicate-charge analogy. Do not switch to it without Minh's direction.

## Saving preference
Checkpoint after a completed concept/flow or before a long topic change. Write self-contained study notes plus a short resumption record before relying on chat context. GitHub publication status must be confirmed by the assistant performing the push, not inferred from this file.
