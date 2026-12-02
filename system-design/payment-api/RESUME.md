# Payment system resumption checkpoint

Session: December 1, 2026, America/Los_Angeles.
Source: https://www.hellointerview.com/learn/system-design/problem-breakdowns/payment-system
Study document: [README.md](README.md)
Status: active partial design; save/push explicitly requested, not a claim of lesson completion.

## Teaching preferences
Interview preparation for the next engineering job. Teacher first. Explain one node and arrow at a time. Do not assume backend knowledge. Continue without repeatedly asking whether Minh is clear; he will interrupt. Ask only for substantive missing information or decisions.

## Current design
Restaurant backend sends $30 USD authorization request with merchant key K1. Platform reserves UNIQUE(restaurant_id, idempotency_key) in durable storage, records pending, saves stable external authorization identifier A1 before sending, coordinates external processing, stores authorized when confirmed, then returns payment ID/status.

Merchant retries reuse K1 and read the existing result. Concurrent duplicates do not independently process. Changed payment details under the same key are rejected. External retries reuse A1 only under a verified partner contract. Timeouts alone are not failure. Authorized is not captured or settled.

## Evidence and unresolved work
Minh confirmed the first two boxes were clear. No independent explanation of concurrency/idempotency has been assessed. Partner, API contracts, recovery mechanism, capture/settlement, security, AWS services and scaling are undecided.

## Exact next step
Return to the lost external reply diagram. Slowly motivate how to recover a pending payment when no restaurant retry arrives. Explain one recovery actor/arrow at a time, rather than introducing a full worker/webhook/reconciliation design.

## Save status
This checkpoint was prepared for the explicitly requested GitHub push. Verify the actual branch update before reporting success.
