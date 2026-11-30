# Whiteboard diagrams and walkthroughs

## 1. Creation with database-assigned IDs
```mermaid
sequenceDiagram
    participant B as Browser
    participant S as API server
    participant D as PostgreSQL
    B->>S: 1. POST /links with destination and idempotency key
    S->>D: 2. Atomically resolve key or create record with generated ID
    D-->>S: 3. Existing or newly committed record
    S-->>B: 4. Short URL derived from record ID
```
The API validates the input. PostgreSQL assigns a numeric ID to a new record. The server encodes it using a fixed Base62 alphabet and constructs the short URL. The server waits for commit confirmation before reporting success. A retry with the same key and payload reuses the committed result. The diagram summarizes atomic behavior, not a complete SQL implementation.

## 2. Open a short link
```mermaid
sequenceDiagram
    participant B as Browser
    participant S as API server
    participant D as PostgreSQL
    participant W as Destination website
    B->>S: 1. GET /code
    S->>S: 2. Decode Base62 code to numeric ID
    S->>D: 3. Find record by ID
    alt Record exists
        D-->>S: Destination URL
        S-->>B: 4. HTTP 302 and Location header
        B->>W: 5. Request destination page
        W-->>B: 6. Return page
    else Record absent
        D-->>S: No matching row
        S-->>B: 404 Not Found
    end
```
Our server tells the browser where to go. The browser retrieves the destination page itself. A database failure is not evidence that the record is missing: a temporary inability to serve can produce 503 rather than 404.

## 3. Scaling the AWS example
```mermaid
flowchart TD
    B["Browser"] --> L["Application Load Balancer"]
    L --> A["EC2 API instances in an Auto Scaling group"]
    A -->|"Check mapping"| C["Shared ElastiCache"]
    C -->|"Hit: destination"| A
    A -->|"Miss: query by ID"| D["RDS for PostgreSQL"]
    D -->|"Saved mapping"| A
    A -->|"Fill cache after miss"| C
```
The load balancer routes to an available API instance. Auto Scaling adjusts instance count; it is not an extra request-processing hop. All API instances use shared durable idempotency records and the same database ID allocator.

The API, not the cache, queries RDS on a miss. It then fills the cache. Responses return through the load balancer to the browser, which follows the redirect. Those response arrows and the destination website are omitted here to keep the scaling diagram focused.

## 4. Lost response and safe retry
```mermaid
sequenceDiagram
    participant B as Browser
    participant S as API server
    participant D as PostgreSQL
    B->>S: Create destination with key request-42
    S->>D: Save link and idempotency identity atomically
    D-->>S: Committed record
    Note over B,S: Success response is lost in transit
    B->>S: Retry same key and payload
    S->>D: Resolve previously completed operation
    D-->>S: Same saved record
    S-->>B: Same short link, no additional record
```
A unique constraint plus transactional handling must protect concurrent attempts too. A simple unprotected check-then-insert is insufficient.
