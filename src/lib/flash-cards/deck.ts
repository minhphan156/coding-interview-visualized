export type FlashCard = { id: string; prompt: string; correct: string; distractors: string[]; hints: string[]; worked: string };
export type FlashRound = { round: number; reviewOnly: boolean; title?: string; unit?: string; items: FlashCard[] };

export const flashRounds: FlashRound[] = [
  {
    "round": 1,
    "reviewOnly": false,
    "items": [
      {
        "id": "url-302-redirect",
        "prompt": "In this short-link design, how does the shortener respond when a browser opens a link?",
        "correct": "It responds with a 302 redirect",
        "distractors": [
          "It streams the destination page itself",
          "It returns the destination as JSON",
          "It proxies all the destination traffic"
        ],
        "hints": [
          "The browser fetches the destination itself.",
          "Pick the status that says 'go there'."
        ],
        "worked": "The shortener returns a 302 redirect with the destination. The browser can then request that destination directly, so the shortener does not proxy the destination response."
      },
      {
        "id": "url-404-vs-503",
        "prompt": "In this shortener’s contract, a temporary database outage prevents a lookup. Which status fits?",
        "correct": "503, temporarily unable to serve",
        "distractors": [
          "404, the record is missing",
          "500, an unexpected server bug",
          "200, with an empty mapping"
        ],
        "hints": [
          "Only a successful lookup proves absence.",
          "A down database is temporary, not proof."
        ],
        "worked": "In this design, a temporary database outage prevents the service from checking the code, so 503 communicates temporary unavailability. A 404 is used for a successful lookup that finds no mapping."
      },
      {
        "id": "url-idempotency-retry",
        "prompt": "In this shortener design, a create request times out within the idempotency window. What should its retry send?",
        "correct": "The same idempotency key as before",
        "distractors": [
          "A brand new unique key",
          "No key, just the payload",
          "A key derived from the code"
        ],
        "hints": [
          "Repeating should have the same effect once.",
          "The saved link comes back, not a new row."
        ],
        "worked": "This design identifies a retry with the same idempotency key and request parameters, returning the existing link rather than creating a second one. A new intentional creation uses a new key."
      },
      {
        "id": "url-cache-ttl",
        "prompt": "A mapping has a fixed TTL. Do ordinary cache reads reset it?",
        "correct": "No, ordinary reads leave the TTL unchanged",
        "distractors": [
          "Yes, every ordinary read restarts it",
          "Yes, but only when the key is missing",
          "No, the database resets it on each read"
        ],
        "hints": [
          "Expiration was set separately from ordinary reads.",
          "A read is not an explicit TTL refresh."
        ],
        "worked": "With a fixed TTL, an ordinary read does not restart the expiration timer. The application can explicitly change the timeout; eviction may also remove the entry before it expires."
      },
      {
        "id": "rtc-signaling-role",
        "prompt": "In this call design, what does the signaling server carry?",
        "correct": "Setup messages rather than the media stream",
        "distractors": [
          "All the video and audio",
          "The media for both peers",
          "Nothing; peers connect alone"
        ],
        "hints": [
          "It introduces peers and passes offer and answer.",
          "Media flows browser to browser."
        ],
        "worked": "In this design, signaling carries SDP and ICE information between peers. Media uses the established peer connection, which can be direct or relayed."
      },
      {
        "id": "rtc-stun-discovers",
        "prompt": "Why might a client behind a NAT send a STUN Binding request?",
        "correct": "To learn its externally observed address and port",
        "distractors": [
          "STUN relays media between peers",
          "The router blocks all UDP traffic",
          "Signaling cannot pass ICE candidates"
        ],
        "hints": [
          "The NAT may translate the client’s address and port.",
          "A STUN server reports the source transport address it sees."
        ],
        "worked": "A STUN Binding response can report the address and port observed by the server. ICE can use this server-reflexive address as a candidate; the Binding response does not relay media."
      },
      {
        "id": "rtc-turn-fallback",
        "prompt": "A firewall blocks the direct connection, but a TURN relay is reachable. What can the peers use?",
        "correct": "TURN relays media as a fallback",
        "distractors": [
          "STUN relays the media instead",
          "Signaling forwards the video frames",
          "The peers give up and retry"
        ],
        "hints": [
          "One server reflects, one server carries media.",
          "Relaying costs all the media bandwidth."
        ],
        "worked": "A TURN server can relay media between peers when a direct path is unavailable. Relaying uses server bandwidth and still depends on the relay path being reachable."
      },
      {
        "id": "pay-auth-vs-capture",
        "prompt": "A payment has been authorized but not captured. What has happened?",
        "correct": "Funds are held, but capture has not happened",
        "distractors": [
          "The money has settled already",
          "The payout reached the merchant",
          "The charge is final and captured"
        ],
        "hints": [
          "Authorization and capture are separate steps.",
          "A hold reserves funds for a later capture."
        ],
        "worked": "An authorization can hold funds on an eligible payment method for a later capture. Until captured, that capture has not taken place."
      },
      {
        "id": "pay-unknown-outcome",
        "prompt": "A charge response is lost and the payment object is known. What is a safe way to investigate?",
        "correct": "Retrieve the payment status from the provider",
        "distractors": [
          "Charge the customer a second time",
          "Mark the payment as failed",
          "Start a new refund flow"
        ],
        "hints": [
          "The charge may have succeeded despite the missing response.",
          "Resolve the existing operation before creating another."
        ],
        "worked": "Retrieve the payment or otherwise reconcile its outcome before creating a new charge. For Stripe API v1, a same-key, same-parameter retry within the documented window is another option."
      },
      {
        "id": "pay-webhook-independence",
        "prompt": "Webhook delivery stops working. Can you still track statuses?",
        "correct": "Yes, core reads work without them",
        "distractors": [
          "No, webhooks are the only source",
          "Only after replaying every event",
          "Only once events are signed"
        ],
        "hints": [
          "Webhooks are merchant callbacks, not the record.",
          "Status reads must stand on their own."
        ],
        "worked": "Webhooks need signatures, stable event IDs and bounded retries, and delivery can fail, so core status reads must work even when webhooks are unavailable."
      }
    ]
  },
  {
    "round": 2,
    "reviewOnly": false,
    "items": [
      {
        "id": "url-cache-ttl",
        "prompt": "An app explicitly sets a fixed TTL on a cached mapping. What happens on ordinary reads?",
        "correct": "The reads do not reset the TTL",
        "distractors": [
          "Every read automatically restarts the TTL",
          "The database changes the TTL on each read",
          "The browser sets the cache TTL on each request"
        ],
        "hints": [
          "The expiration was set explicitly by the application.",
          "Ordinary reads are not TTL updates."
        ],
        "worked": "When the application sets a fixed TTL, ordinary reads leave it unchanged. An explicit timeout update can change it, and an eviction policy can remove the entry earlier."
      },
      {
        "id": "rtc-turn-fallback",
        "prompt": "Why might a design prefer a direct path before using a TURN relay?",
        "correct": "It avoids using relay-server bandwidth",
        "distractors": [
          "It fails behind strict firewalls",
          "It needs both peers to be public",
          "It cannot relay audio and video"
        ],
        "hints": [
          "One server reflects; one carries the media.",
          "Cost is the reason to avoid it."
        ],
        "worked": "A TURN relay carries traffic between the peers, using relay-server bandwidth. A direct path can avoid that relay bandwidth when connectivity permits it."
      },
      {
        "id": "url-shortcode-generation",
        "prompt": "How can a shortener produce distinct codes without random-collision retries?",
        "correct": "Apply a one-to-one Base62 encoding to enforced-unique IDs",
        "distractors": [
          "Generate random codes and retry on clashes",
          "Take MAX(id) and add one to it",
          "Hash the destination and use its prefix"
        ],
        "hints": [
          "The database must enforce ID uniqueness.",
          "A one-to-one encoding preserves distinct values."
        ],
        "worked": "Assign an ID protected by a primary key or unique constraint, then encode it one-to-one in Base62. A generated identity alone does not guarantee uniqueness if values can be reset or supplied manually."
      },
      {
        "id": "url-cache-aside-flow",
        "prompt": "In this shortener’s cache-aside design, what does the API cache after a successful database lookup?",
        "correct": "The code-to-destination mapping from the database",
        "distractors": [
          "A copy of the destination page itself",
          "Nothing; the first visit cannot be cached",
          "The list of every code issued so far"
        ],
        "hints": [
          "Cache-aside reads through to the database.",
          "Only the mapping is stored, never the page."
        ],
        "worked": "After a miss, the API reads the database and caches the successful code-to-destination mapping. This design caches the mapping, not the destination page."
      },
      {
        "id": "url-lru-eviction",
        "prompt": "Under an ideal least-recently-used eviction policy, which entry is chosen?",
        "correct": "The one used least recently",
        "distractors": [
          "The one inserted earliest",
          "The one with the shortest TTL",
          "The one holding the biggest value"
        ],
        "hints": [
          "Think about last use, not age.",
          "A hot old entry can survive."
        ],
        "worked": "An ideal LRU policy chooses the least recently used entry. TTL expiration is separate, and real implementations such as Redis can approximate LRU."
      },
      {
        "id": "url-horizontal-vs-vertical",
        "prompt": "You swap one big server for five smaller ones. What is it?",
        "correct": "Horizontal scaling; the load spreads out",
        "distractors": [
          "Vertical scaling; each box gets bigger",
          "Vertical scaling; memory joins one box",
          "Nothing; instance counts do not matter"
        ],
        "hints": [
          "More machines, not one stronger machine.",
          "A bigger single box would be vertical."
        ],
        "worked": "Horizontal scaling adds instances, while vertical scaling gives one instance more CPU or memory. Spreading those instances across Availability Zones also improves availability."
      },
      {
        "id": "url-rate-vs-concurrency",
        "prompt": "Is 500 requests per second the same as concurrency?",
        "correct": "No; concurrency is work in progress",
        "distractors": [
          "Yes; both count requests per second",
          "No; concurrency counts finished requests",
          "Yes; they are always the same number"
        ],
        "hints": [
          "Rate counts arrivals; concurrency counts in-flight work.",
          "In flight is about rate times elapsed time."
        ],
        "worked": "Requests per second is an arrival rate; concurrency is the number of operations in progress. In a stable workload, average concurrency is approximately the average rate multiplied by the average duration."
      },
      {
        "id": "rtc-setup-order",
        "prompt": "What can a client use STUN for while gathering ICE candidates?",
        "correct": "Discover a server-reflexive address",
        "distractors": [
          "Relay all media through the signaling server",
          "Choose the application media codecs",
          "Guarantee that every candidate pair works"
        ],
        "hints": [
          "NAT can make a client appear under a different address.",
          "The reflected address can be an ICE candidate."
        ],
        "worked": "A STUN server can reveal the public-facing address and port observed for a client. ICE can use that server-reflexive address as a candidate alongside other available candidates."
      },
      {
        "id": "url-row-concurrency",
        "prompt": "In PostgreSQL, one transaction holds a row lock. What does a conflicting update do while that lock is held?",
        "correct": "It waits for the first transaction’s row lock",
        "distractors": [
          "Both conflicting row locks are held simultaneously",
          "One update is silently lost without a lock",
          "The database must reject the second update immediately"
        ],
        "hints": [
          "Conflicting row-level locks cannot be held by different transactions at once.",
          "Row locks normally remain until transaction end."
        ],
        "worked": "PostgreSQL row-level locks block conflicting writers to the same row until the lock is released, normally at transaction end. Errors or deadlocks can change the outcome."
      },
      {
        "id": "pay-money-stages-order",
        "prompt": "In a simplified card-payment flow, what is the typical order of these stages?",
        "correct": "Authorize, capture, settle, then pay out",
        "distractors": [
          "Capture, authorize, pay out, then settle",
          "Authorize, settle, capture, then pay out",
          "Capture, settle, authorize, then pay out"
        ],
        "hints": [
          "Reserve funds before actually taking them.",
          "The merchant's bank arrives last."
        ],
        "worked": "A simplified flow distinguishes authorization, capture, settlement and payout. Providers can batch or schedule these steps differently, and a payout may include funds from multiple transactions."
      }
    ]
  },
  {
    "round": 3,
    "reviewOnly": false,
    "items": [
      {
        "id": "url-cache-ttl",
        "prompt": "Without eviction or an update, when does a frequently read fixed-TTL mapping expire?",
        "correct": "When its app-set TTL expires",
        "distractors": [
          "Whenever it is read again",
          "Only when the cache runs out of space",
          "Only when its database row is updated"
        ],
        "hints": [
          "Ordinary reads do not restart a fixed TTL.",
          "Eviction is a separate reason an entry can disappear earlier."
        ],
        "worked": "With a fixed TTL, ordinary reads do not extend expiration. Eviction can remove an entry earlier, so TTL is not a guarantee that the entry stays until its deadline."
      },
      {
        "id": "rtc-turn-fallback",
        "prompt": "A direct connection fails, but a TURN relay is reachable. How can media reach the peer?",
        "correct": "It relays through the TURN server",
        "distractors": [
          "It reflects through the STUN server",
          "It passes through the signaling server",
          "It fails until the firewall relaxes"
        ],
        "hints": [
          "STUN only reflects addresses.",
          "TURN sits between the two peers."
        ],
        "worked": "A TURN server can relay media between peers when no direct candidate pair works. Relaying uses server bandwidth and still requires a reachable relay path."
      },
      {
        "id": "pay-unknown-outcome",
        "prompt": "A customer's charge shows as unknown. Why not charge again?",
        "correct": "The first attempt may have succeeded",
        "distractors": [
          "The second attempt would be slower",
          "The customer must use another card",
          "The provider would refuse a repeat"
        ],
        "hints": [
          "A lost response does not determine whether the charge succeeded.",
          "Reconcile the original operation before making a new one."
        ],
        "worked": "A charge can succeed while its response is lost, so a new independent charge risks a duplicate. Retrieve the original outcome or use the provider’s documented idempotent retry procedure."
      },
      {
        "id": "pay-provider-idempotency",
        "prompt": "When retrying a provider charge after a lost response, what can prevent a duplicate provider operation?",
        "correct": "Use the provider’s documented idempotency mechanism",
        "distractors": [
          "Use a new provider key for every attempt",
          "Rely only on a browser session key",
          "Assume a timeout cancels the original charge"
        ],
        "hints": [
          "The external operation occurs at the provider.",
          "Reuse the appropriate provider key within its documented window."
        ],
        "worked": "A local idempotency record does not by itself make an external provider call idempotent. For a provider that supports idempotency keys, follow its retry and retention rules."
      },
      {
        "id": "pay-idempotency-key-misuse",
        "prompt": "You resend the same key with a different payload. What should happen?",
        "correct": "The request must be rejected",
        "distractors": [
          "It creates a second operation",
          "It overwrites the first result",
          "It returns the first result quietly"
        ],
        "hints": [
          "The key names one operation.",
          "A different payload is a different operation."
        ],
        "worked": "An idempotency key identifies one operation, so reusing it with a different payload must be rejected. It is not a tracing id that changes per attempt."
      },
      {
        "id": "pay-webhook-safety",
        "prompt": "How should a Stripe webhook receiver check authenticity and handle duplicate deliveries?",
        "correct": "Verify the signature and track processed event IDs",
        "distractors": [
          "Trust the URL and process every delivery",
          "Skip signature verification if the event has an ID",
          "Treat each retry as a distinct payment"
        ],
        "hints": [
          "Verify that the payload came from Stripe and was not modified.",
          "Track event IDs that have already been processed."
        ],
        "worked": "Stripe recommends verifying the webhook signature and tracking processed event IDs to handle duplicate deliveries. Signature verification and deduplication address different risks; separate events can also describe duplicate outcomes."
      },
      {
        "id": "url-request-path-order",
        "prompt": "In this cache-aside shortener design, where does the API check the cache?",
        "correct": "At the API, before the database",
        "distractors": [
          "At the load balancer, before the API",
          "In the browser, before the load balancer",
          "Inside the cache, before the API"
        ],
        "hints": [
          "The load balancer routes requests to the API.",
          "On a miss, the API queries the database."
        ],
        "worked": "In this design, the load balancer routes the request to an API instance. The API checks the cache and queries the database on a miss; the cache-aside pattern leaves that lookup to the application."
      },
      {
        "id": "url-sizing-db-reads",
        "prompt": "How do you estimate database lookups per second?",
        "correct": "Redirect rate times one minus hit rate",
        "distractors": [
          "Redirect rate times the hit rate",
          "Redirect rate divided by the hit rate",
          "Hit rate times the cache size"
        ],
        "hints": [
          "Only misses reach the database.",
          "One lookup happens per miss."
        ],
        "worked": "Assuming one lookup per miss, database reads per second equal the redirect rate times one minus the hit rate. Hits are served without touching the database."
      },
      {
        "id": "url-storage-vs-capacity",
        "prompt": "What can a database storage size alone tell you about its compute and throughput?",
        "correct": "It does not by itself determine them",
        "distractors": [
          "It fixes the CPU and memory for every database",
          "It guarantees a particular query rate",
          "It directly specifies the duration of every query"
        ],
        "hints": [
          "Storage capacity and compute capacity are different properties.",
          "Storage throughput can also depend on storage configuration."
        ],
        "worked": "Storage size describes capacity, not the complete compute or throughput configuration. For example, an RDS instance class determines compute and memory, while storage performance has its own settings and limits."
      },
      {
        "id": "url-load-balancer-role",
        "prompt": "In this API design, what does the load balancer do with incoming requests?",
        "correct": "It picks which API instance gets each request",
        "distractors": [
          "It adds instances when traffic grows",
          "It caches responses for the API",
          "It rewrites requests before the API"
        ],
        "hints": [
          "Auto Scaling can add or remove instances separately.",
          "The balancer distributes traffic among targets."
        ],
        "worked": "A load balancer distributes incoming requests among targets and can monitor their health. Auto Scaling is a separate service that can add or remove instances according to scaling policies."
      }
    ]
  },
  {
    "round": 4,
    "reviewOnly": false,
    "items": [
      {
        "id": "url-302-redirect",
        "prompt": "Why doesn't the shortener carry the destination's traffic?",
        "correct": "The browser fetches the destination itself",
        "distractors": [
          "The shortener streams the whole page",
          "The shortener proxies every response",
          "The shortener returns the page as JSON"
        ],
        "hints": [
          "A 302 only tells the client where to go.",
          "Who then requests the destination?"
        ],
        "worked": "The 302 only points the browser at the destination, so the browser makes that request and the shortener never carries the destination's traffic."
      },
      {
        "id": "url-horizontal-vs-vertical",
        "prompt": "A single bigger database box is which kind of scaling?",
        "correct": "Vertical; one instance gets stronger",
        "distractors": [
          "Horizontal; extra instances share the load",
          "Horizontal; zones spread the requests",
          "Neither; bigger boxes change nothing"
        ],
        "hints": [
          "One machine grows, or machines are added?",
          "Adding instances would be the other kind."
        ],
        "worked": "Vertical scaling makes one instance bigger with more CPU or memory, while adding instances to spread load is horizontal."
      },
      {
        "id": "pay-provider-idempotency",
        "prompt": "Why is a local idempotency key alone insufficient to make an external retry idempotent?",
        "correct": "The provider must also recognize the retry",
        "distractors": [
          "The browser can cancel a charge after timeout",
          "A new key makes every retry the same operation",
          "The local key automatically changes provider behavior"
        ],
        "hints": [
          "The external charge occurs at a different service.",
          "The provider’s retry contract governs that call."
        ],
        "worked": "A local key guards the local operation. An external retry also needs the provider’s own idempotency mechanism or another safe reconciliation strategy."
      },
      {
        "id": "pay-amount-minor-units",
        "prompt": "For a Stripe PaymentIntent charge, how is the amount represented?",
        "correct": "As a positive integer in the currency’s smallest unit",
        "distractors": [
          "As a binary floating-point number of major units",
          "As a formatted price string with a currency symbol",
          "As an integer count of dollars for every currency"
        ],
        "hints": [
          "The API expects an integer amount.",
          "For USD, cents are the smallest unit."
        ],
        "worked": "Stripe expects a positive integer in the currency’s smallest unit. For example, 100 represents one US dollar; currencies can use different minor-unit conventions."
      },
      {
        "id": "pay-hosted-card-collection",
        "prompt": "In this Stripe-hosted checkout design, where does the customer enter card details?",
        "correct": "On the provider-hosted payment page",
        "distractors": [
          "Through your API and database",
          "Into your server's request logs",
          "Inside the queued task payload"
        ],
        "hints": [
          "Your API must never see raw cards.",
          "The browser is redirected to the provider."
        ],
        "worked": "In a Stripe-hosted Checkout flow, the customer enters payment details on the provider-hosted page. The merchant remains responsible for applicable compliance requirements."
      },
      {
        "id": "pay-outbox-duplicate-tasks",
        "prompt": "Why can an outbox relay publish a task twice?",
        "correct": "It publishes before marking it dispatched",
        "distractors": [
          "It marks dispatched before publishing",
          "It deletes tasks after publishing",
          "It reuses one id per task"
        ],
        "hints": [
          "Think about the order of two writes.",
          "The mark comes after the publish."
        ],
        "worked": "Because the relay publishes before marking the task dispatched, a failure in between can republish it, so workers must tolerate duplicates."
      },
      {
        "id": "rtc-p2p-saves-bandwidth",
        "prompt": "Compared with relaying the same media, what can a direct peer-to-peer path avoid?",
        "correct": "The relay server carrying that media bandwidth",
        "distractors": [
          "The peers sending any media packets",
          "All signaling traffic before setup",
          "Every possible network failure"
        ],
        "hints": [
          "A relay forwards traffic between peers.",
          "A direct path does not use that media relay."
        ],
        "worked": "When peers communicate directly, their media need not pass through a relay server. Direct connectivity is not always available, and a TURN relay may still be needed."
      },
      {
        "id": "rtc-ice-tests-candidate-pairs",
        "prompt": "What does ICE do with candidate addresses?",
        "correct": "Gathers candidates and tests pairs until one works",
        "distractors": [
          "Encrypts the media before it is sent",
          "Assigns each peer a public address",
          "Relays media between the two peers"
        ],
        "hints": [
          "STUN and TURN supply some candidates.",
          "It tries combinations."
        ],
        "worked": "ICE is the framework that gathers candidate addresses, including local, STUN-discovered, and TURN relay candidates. It then tests pairs of those candidates until one works, which is why the answer is 'gathers and tests pairs until one works'."
      },
      {
        "id": "url-multi-az-failover",
        "prompt": "What is the main purpose of an Amazon RDS Multi-AZ DB instance standby?",
        "correct": "Failover, not extra read capacity",
        "distractors": [
          "Serving extra reads from the standby",
          "Replacing the load balancer for API requests",
          "Caching lookups near each user"
        ],
        "hints": [
          "The standby waits until the primary fails.",
          "Availability is not the same as capacity."
        ],
        "worked": "An RDS Multi-AZ DB instance standby supports failover and cannot serve read traffic. Read replicas or Multi-AZ DB clusters are separate options for read-only workloads."
      },
      {
        "id": "url-percentile-latency",
        "prompt": "Why is average latency a weak signal?",
        "correct": "It hides the slow tail",
        "distractors": [
          "It counts only failed requests",
          "It includes the cache hit rate",
          "It measures storage used"
        ],
        "hints": [
          "Some requests take far longer.",
          "Percentiles show the slow end."
        ],
        "worked": "Averages hide slow requests, so percentile latency is used to see the slow tail that users actually feel."
      }
    ]
  },
  {
    "round": 5,
    "reviewOnly": false,
    "items": [
      {
        "id": "url-302-redirect",
        "prompt": "After the redirect, who asks the destination for the page?",
        "correct": "The browser requests the destination itself",
        "distractors": [
          "The shortener fetches the page first",
          "The load balancer proxies the page",
          "The cache stores the destination page"
        ],
        "hints": [
          "The status only says where to go.",
          "Who then makes that second request?"
        ],
        "worked": "The 302 only points the browser at the destination, so the browser makes that request and the shortener never carries the destination's traffic."
      },
      {
        "id": "pay-auth-vs-capture",
        "prompt": "A charge is authorized but never captured. Has money moved?",
        "correct": "No, funds are only reserved",
        "distractors": [
          "Yes, the money has settled",
          "Yes, payout reached the merchant",
          "Yes, the capture already happened"
        ],
        "hints": [
          "Authorization only holds the funds.",
          "Capture is the step that takes them."
        ],
        "worked": "In an authorization-and-capture flow, authorization places a hold on the eligible payment method. Capture is a separate later step; an authorization that is never captured has not been captured."
      },
      {
        "id": "rtc-ice-tests-candidate-pairs",
        "prompt": "Both peers have candidate addresses. How does ICE find a usable path?",
        "correct": "It prioritizes candidate pairs and checks connectivity",
        "distractors": [
          "It always uses the first candidate without checking",
          "Signaling chooses the single best pair",
          "STUN ranks candidate pairs by speed"
        ],
        "hints": [
          "STUN and TURN can provide candidates.",
          "Pair priority orders the checklist; checks establish connectivity."
        ],
        "worked": "ICE assigns priorities to candidate pairs and orders its checklists by pair priority. Connectivity checks establish which pairs work; a valid pair is nominated for use."
      },
      {
        "id": "pay-queue-payload",
        "prompt": "In this hosted-payment design, what does the work queue carry?",
        "correct": "Payment identifiers, never any card numbers",
        "distractors": [
          "Card numbers with their expiry dates",
          "The customer's password and session token",
          "A scan of the payment card"
        ],
        "hints": [
          "Workers only need to find the payment.",
          "Raw card details go to the provider."
        ],
        "worked": "This design sends payment identifiers through the work queue rather than raw card numbers. The hosted payment provider collects the card data directly."
      },
      {
        "id": "pay-decline-vs-503",
        "prompt": "The card is declined by the bank. What is that?",
        "correct": "A payment outcome, not a server error",
        "distractors": [
          "A server failure, so return 503",
          "An unknown result, so ask the provider",
          "A duplicate charge, so retry it"
        ],
        "hints": [
          "The bank answered clearly: no.",
          "503 means the service cannot act now."
        ],
        "worked": "A known decline is a real payment outcome you record, while 503 means the service cannot complete the operation right now, so they are different situations."
      },
      {
        "id": "pay-create-timing",
        "prompt": "In this asynchronous payment design, when can creation acknowledge the request?",
        "correct": "After the durable local commit",
        "distractors": [
          "After the card is charged",
          "After settlement reaches the merchant",
          "After the webhook is signed"
        ],
        "hints": [
          "The card charge may still be pending.",
          "Your own write must be safe first."
        ],
        "worked": "This design acknowledges creation after the payment record and recoverable work are durably committed locally. The later provider charge can still be pending."
      },
      {
        "id": "rtc-sdp-description",
        "prompt": "What kind of information can an SDP session description convey?",
        "correct": "Media formats and transport addresses",
        "distractors": [
          "A guarantee that every network path works",
          "The result of every future connectivity check",
          "The billing history of the relay provider"
        ],
        "hints": [
          "SDP describes multimedia sessions.",
          "It can include media and transport information."
        ],
        "worked": "SDP is a format for describing multimedia sessions. A description can convey media details and transport addresses; connectivity still needs to be established separately."
      },
      {
        "id": "rtc-central-server-cases",
        "prompt": "For a multi-party RTP call, what can a selective forwarding middlebox do?",
        "correct": "Select media sources to forward to each endpoint",
        "distractors": [
          "Make all peers share one physical network interface",
          "Eliminate the need for any network bandwidth",
          "Guarantee that no peer-to-peer mesh can exist"
        ],
        "hints": [
          "A middlebox can forward selected streams.",
          "A mesh is another possible multi-party topology."
        ],
        "worked": "A selective forwarding middlebox can choose which media sources to send to each endpoint. Multi-party mesh connections are also possible, with different bandwidth and architecture tradeoffs."
      },
      {
        "id": "url-shortcode-not-credential",
        "prompt": "Should this shortener use a predictable short code as its only access-control check?",
        "correct": "No, check the requester’s authorization separately",
        "distractors": [
          "Yes, every short code is unguessable",
          "Yes, encoding a number is an authorization check",
          "Yes, a public identifier always proves permission"
        ],
        "hints": [
          "Predictable identifiers can be guessed.",
          "Check access to the referenced resource."
        ],
        "worked": "A predictable short code identifies a link but does not establish permission. Apply an authorization check when the link is private; even complex identifiers do not replace access control."
      },
      {
        "id": "url-undesigned-cache-concerns",
        "prompt": "What additional problem can occur when many clients miss the same cache key together?",
        "correct": "A cache stampede can send many queries to the database",
        "distractors": [
          "The database is automatically bypassed by every miss",
          "The cache guarantees only one client makes a query",
          "Every miss restarts a cached entry’s fixed TTL"
        ],
        "hints": [
          "Several requests can miss before a value is cached.",
          "Each request may query the underlying database."
        ],
        "worked": "Concurrent misses for one key can send many queries to the database at once. This thundering herd needs separate mitigation, such as prewarming or request coordination."
      }
    ]
  },
  {
    "round": 6,
    "reviewOnly": false,
    "items": [
      {
        "id": "url-404-vs-503",
        "prompt": "In this shortener’s contract, a lookup succeeds and finds no such code. Which status?",
        "correct": "404, the lookup found no code",
        "distractors": [
          "503, the database is unreachable",
          "302, point the browser elsewhere",
          "200, with an empty mapping"
        ],
        "hints": [
          "Absence must be proven by a working lookup.",
          "A down database is not the same as absence."
        ],
        "worked": "In this design, a successful lookup with no matching code returns 404. A temporary database outage is handled separately as service unavailability."
      },
      {
        "id": "pay-provider-idempotency",
        "prompt": "A local key is saved before a provider call. How can a retry avoid repeating the provider operation?",
        "correct": "Follow the provider’s idempotency contract",
        "distractors": [
          "Assume the local key automatically protects the provider",
          "Send a new provider key on every retry",
          "Skip checking the provider’s retry window"
        ],
        "hints": [
          "A local record does not change the remote service.",
          "Use the provider’s documented key and retention rules."
        ],
        "worked": "The local key guards the local request; the external call needs the provider’s retry mechanism or reconciliation. Provider idempotency keys have specific retention and parameter rules."
      },
      {
        "id": "rtc-ice-tests-candidate-pairs",
        "prompt": "How does ICE order its candidate-pair checklist?",
        "correct": "By decreasing candidate-pair priority",
        "distractors": [
          "By the time signaling chose each pair",
          "By STUN measurements of connection speed",
          "By a random order that ignores priority"
        ],
        "hints": [
          "Candidate pairs have computed priorities.",
          "Higher-priority pairs appear earlier in the checklist."
        ],
        "worked": "ICE computes a priority for each candidate pair and sorts each checklist in decreasing pair-priority order. Connectivity checks then determine whether pairs work."
      },
      {
        "id": "pay-auto-capture-safety",
        "prompt": "The provider reports that this payment was already captured. What should this worker do?",
        "correct": "Confirm the capture, never charge again",
        "distractors": [
          "Charge again using a new key",
          "Authorize a second charge and capture",
          "Refund the charge, then start over"
        ],
        "hints": [
          "Automatic capture already completed at the provider.",
          "Use the saved external operation identity."
        ],
        "worked": "The worker records or confirms the existing capture rather than creating a new independent charge. When the outcome is unclear, reconcile the provider operation before repeating it."
      },
      {
        "id": "pay-tenant-trust",
        "prompt": "In this tenant-filtered API, an authenticated caller requests another tenant’s payment. What does the API return?",
        "correct": "A tenant-filtered 404, without the payment details",
        "distractors": [
          "Return that tenant's payment details",
          "Trust the ID in the request",
          "Return a 503 server error"
        ],
        "hints": [
          "Use the authenticated tenant context to scope access.",
          "This design conceals unauthorized payment existence."
        ],
        "worked": "This design scopes payment reads to the authenticated tenant and returns 404 for another tenant’s payment. HTTP permits 404 when a server is unwilling to disclose a resource exists."
      },
      {
        "id": "pay-tokenization-not-compliance",
        "prompt": "Card data is tokenized. Is the system compliant now?",
        "correct": "No, tokenization alone does not establish compliance",
        "distractors": [
          "Yes, tokens remove the card risk",
          "Yes, once tokens are stored safely",
          "No, tokens still need card storage"
        ],
        "hints": [
          "Tokenization can reduce exposure to raw card data.",
          "Compliance depends on the whole applicable integration."
        ],
        "worked": "Tokenization can reduce sensitive-data exposure, but it does not automatically establish PCI compliance; applicable requirements still need to be met."
      },
      {
        "id": "pay-no-cross-transaction",
        "prompt": "A payment provider API does not participate in your database transaction. Can one local transaction atomically commit both?",
        "correct": "No, the provider and database commit separately",
        "distractors": [
          "Yes, with a distributed transaction lock",
          "Yes, if both calls are retried",
          "Yes, once the webhook arrives first"
        ],
        "hints": [
          "The provider call is outside the local transaction.",
          "The design needs a recovery or reconciliation strategy."
        ],
        "worked": "A local database transaction cannot atomically commit an external provider operation that does not participate in it. The system needs recovery and reconciliation for partial outcomes."
      },
      {
        "id": "url-idempotency-atomicity",
        "prompt": "How is an idempotency key kept from being used twice?",
        "correct": "A unique constraint, saved in one transaction",
        "distractors": [
          "A cache entry with a short TTL",
          "A lock held by the load balancer",
          "A counter kept in the session"
        ],
        "hints": [
          "The link and the key are written together.",
          "Two racing writers must collide."
        ],
        "worked": "The link and its idempotency identity are stored atomically, and a unique constraint on the key makes concurrent conflicts fail transactionally instead of creating two links."
      },
      {
        "id": "url-cache-benefit-measured",
        "prompt": "Does the cache always speed up a lookup?",
        "correct": "No; a miss adds an extra lookup",
        "distractors": [
          "Yes; hits and misses both speed up",
          "Yes; the database is always slower",
          "No; cache hits cost more too"
        ],
        "hints": [
          "Only hits skip the database.",
          "A miss pays for the cache check first."
        ],
        "worked": "A hit is typically faster than a database lookup, but a miss adds a cache lookup before the database call, so the benefit is measured, not assumed."
      },
      {
        "id": "rtc-nat-keepalive",
        "prompt": "Why can an ICE connection need keepalive traffic during a quiet period?",
        "correct": "To help keep NAT bindings from expiring",
        "distractors": [
          "To renegotiate codecs on every packet",
          "To guarantee the peer’s firewall never changes",
          "To replace all connectivity checks permanently"
        ],
        "hints": [
          "A NAT binding can time out when traffic stops.",
          "Media packets may normally keep it active."
        ],
        "worked": "ICE keepalives can help maintain NAT bindings when media packets are infrequent or a stream is on hold. A network change may require separate recovery."
      }
    ]
  },
  {
    "round": 7,
    "reviewOnly": false,
    "items": [
      {
        "id": "pay-unknown-outcome",
        "prompt": "A charge request times out. Why is its outcome unknown?",
        "correct": "The charge may have succeeded anyway",
        "distractors": [
          "The provider always rolls back timeouts",
          "The card is always declined then",
          "The server logs the failure clearly"
        ],
        "hints": [
          "A lost reply does not cancel the charge.",
          "Ask the provider what happened."
        ],
        "worked": "A charge can succeed even if its response is lost. Reconcile the original outcome or follow the provider’s documented idempotent retry procedure rather than creating a new independent charge."
      },
      {
        "id": "url-idempotency-atomicity",
        "prompt": "Why is a short-lived cache entry insufficient for a longer idempotency window?",
        "correct": "It can expire while retries still need protection",
        "distractors": [
          "It is always slower than an index lookup",
          "It cannot store an idempotency key",
          "It can never be shared between servers"
        ],
        "hints": [
          "TTL entries vanish on schedule.",
          "The guard must cover the promised retry window."
        ],
        "worked": "If a cache entry expires before the promised retry window ends, a later retry may appear new. A retained database record with a unique constraint can enforce uniqueness while it remains stored."
      },
      {
        "id": "http-stateless-meaning",
        "prompt": "What does HTTP statelessness mean for request semantics?",
        "correct": "Each request can be understood in isolation",
        "distractors": [
          "A server is forbidden to store session data",
          "All requests must use a new TCP connection",
          "A server must remember every earlier request"
        ],
        "hints": [
          "Think about interpreting each request.",
          "An application may still maintain a session using cookies."
        ],
        "worked": "HTTP request semantics are understood independently of earlier messages. Applications can still maintain server-side session state, for example by using a cookie to identify a session."
      },
      {
        "id": "http-tcp-stateful-contrast",
        "prompt": "Which layer maintains connection state such as sequence numbers?",
        "correct": "TCP maintains transport connection state",
        "distractors": [
          "HTTP requires sequence numbers for each session",
          "Neither layer can support application sessions",
          "TCP stores every HTTP application session"
        ],
        "hints": [
          "One layer resends lost bytes.",
          "Application sessions are separate from transport state."
        ],
        "worked": "TCP maintains transport connection state such as sequence and acknowledgement numbers. HTTP request semantics are stateless, while applications may separately maintain session state."
      },
      {
        "id": "http-scaling-why",
        "prompt": "Why can a stateless application be easier to scale across servers?",
        "correct": "Any suitably configured server can handle a request",
        "distractors": [
          "Every request must return to one server",
          "Only the first server may reply",
          "TCP automatically copies session data to every server"
        ],
        "hints": [
          "Avoid depending on state held only in one server’s memory.",
          "Shared state needs a location the servers can access."
        ],
        "worked": "When requests do not depend on state held only by one server, a load balancer can route them to another suitably configured server. Applications that use server-side sessions need a shared store or another routing strategy."
      },
      {
        "id": "http-state-where",
        "prompt": "Where does application state live in a stateless API?",
        "correct": "On the client or in shared storage",
        "distractors": [
          "Inside the memory of one server",
          "Inside the TCP connection status fields",
          "Nowhere; the state is simply lost"
        ],
        "hints": [
          "The request carries a token or id.",
          "Shared storage is keyed by that id."
        ],
        "worked": "A stateless application can carry state on the client or keep it in shared storage keyed by an identifier. Server-side sessions are also possible, but state kept only on one instance requires appropriate routing or sharing."
      },
      {
        "id": "pay-idempotency-same-effect",
        "prompt": "A delete is repeated. Must both responses be identical?",
        "correct": "No, the intended effect stays the same",
        "distractors": [
          "Yes, both bodies must match exactly",
          "Yes, or the retry is unsafe",
          "No, because deletes are never repeated"
        ],
        "hints": [
          "The second delete may find nothing.",
          "Judge the intended effect, not the text."
        ],
        "worked": "An idempotent method has the same intended effect when repeated. The response can differ: for example, a repeated deletion may return not-found."
      },
      {
        "id": "url-rate-limit-contract",
        "prompt": "In this API’s contract, what response tells a caller to slow down and when to retry?",
        "correct": "429 with a Retry-After header",
        "distractors": [
          "404 with an empty body",
          "503 with a fresh socket",
          "200 with a queued receipt"
        ],
        "hints": [
          "The limit is part of the contract.",
          "One header tells the client when to return."
        ],
        "worked": "This design uses 429 and a Retry-After header for rate limiting. HTTP permits Retry-After on a 429 response but does not require it for every 429."
      },
      {
        "id": "pay-sharding-routing-hint",
        "prompt": "In a sharded payment design, why might an ID include a routing hint?",
        "correct": "To help direct a lookup to the right shard",
        "distractors": [
          "To eliminate every authorization check",
          "To guarantee that the record is already cached",
          "To make database failures impossible"
        ],
        "hints": [
          "Records are distributed among shards.",
          "A routing value can narrow where to look."
        ],
        "worked": "A routing hint can help select the shard containing the record. Another design might instead use a separate lookup table or search multiple shards."
      },
      {
        "id": "url-no-dedup-distinct-codes",
        "prompt": "In a design that creates a fresh unique code for every intentional request, what happens when two people shorten the same destination?",
        "correct": "Two different codes, one per creation",
        "distractors": [
          "One shared code for that destination",
          "One code picked by the destination",
          "One code if both happen together"
        ],
        "hints": [
          "This design does not deduplicate destinations.",
          "Each creation allocates its own unique code."
        ],
        "worked": "In this design, destination deduplication is not used, so two intentional creations allocate distinct codes. Other shorteners could choose a different policy."
      }
    ]
  },
  {
    "round": 8,
    "reviewOnly": false,
    "items": [
      {
        "id": "url-302-redirect",
        "prompt": "After a redirect in this short-link design, how is the destination page fetched?",
        "correct": "The browser requests it directly from the destination",
        "distractors": [
          "The shortener proxies the page for each visitor",
          "The shortener’s load balancer serves the page",
          "The mapping cache serves the destination page"
        ],
        "hints": [
          "The redirect points the browser to another address.",
          "The client can make a separate request there."
        ],
        "worked": "The shortener returns a redirect pointing to the destination. The browser then requests the destination directly rather than having the shortener proxy the page."
      },
      {
        "id": "pay-amount-minor-units",
        "prompt": "Why represent a fixed USD charge as an integer number of cents?",
        "correct": "The cent count is exact as an integer",
        "distractors": [
          "It makes every currency conversion exact without rounding",
          "It removes the need to know the currency",
          "It guarantees all payment calculations avoid rounding"
        ],
        "hints": [
          "Binary floating-point cannot represent every decimal fraction exactly.",
          "A whole-cent amount can be stored as an integer."
        ],
        "worked": "A whole-cent amount can be represented exactly as an integer. Calculations and currency conversion can still require an explicit rounding policy."
      },
      {
        "id": "http-stateful-bug",
        "prompt": "Why can a session stored only in one server’s memory be risky in a fleet?",
        "correct": "A later request may reach another server without that session",
        "distractors": [
          "HTTP prohibits servers from storing session data",
          "TCP automatically replicates the session",
          "Every user necessarily shares one memory slot"
        ],
        "hints": [
          "A load balancer may choose a different instance.",
          "Other instances cannot automatically see local memory."
        ],
        "worked": "A session stored only in one server’s memory is unavailable on other instances unless the application shares it or routes requests accordingly. Keeping separate sessions in memory does not itself make users overwrite one another."
      },
      {
        "id": "http-amnesiac-waiter",
        "prompt": "What can a request carry to identify an existing server-side session?",
        "correct": "A session identifier, such as a cookie",
        "distractors": [
          "Only the previous TCP sequence number",
          "A guarantee that no session data exists",
          "The complete contents of every other user’s session"
        ],
        "hints": [
          "HTTP request semantics are independent.",
          "Applications can use cookies to associate requests with sessions."
        ],
        "worked": "HTTP does not forbid server-side sessions. A request can carry a cookie containing a session identifier, allowing the application to find the corresponding state."
      },
      {
        "id": "url-302-cache-controls",
        "prompt": "Does a 302 guarantee that nothing caches the redirect?",
        "correct": "No, cache controls must be explicit",
        "distractors": [
          "Yes, a 302 is never cached",
          "Yes, no browser ever stores them",
          "No, but only browsers cache them"
        ],
        "hints": [
          "Intermediaries can store responses too.",
          "State the caching rule yourself."
        ],
        "worked": "A 302 is not an unconditional guarantee that no browser or intermediary caches it, so explicit cache controls must match the requirements."
      },
      {
        "id": "url-create-vs-open-operations",
        "prompt": "Which operations does this shortener design expose?",
        "correct": "POST /links to create, GET /{code} to open",
        "distractors": [
          "GET /links to create, POST /{code} to open",
          "POST /links to open, GET /{code} to create",
          "GET /{code} to create, POST /links to open"
        ],
        "hints": [
          "Creating changes state; opening only reads.",
          "The redirect belongs to opening."
        ],
        "worked": "This design uses POST /links to create a link and GET /{code} to open it. The redirect belongs to opening a link, not to creating it."
      },
      {
        "id": "url-ec2-rds-separate",
        "prompt": "In the AWS design, how do the API and database run?",
        "correct": "Separate resources talking over a network",
        "distractors": [
          "Both running on one machine",
          "One process sharing one memory space",
          "The database inside the API process"
        ],
        "hints": [
          "Each is provisioned on its own.",
          "They still have to reach each other."
        ],
        "worked": "The API app on EC2 and the database on RDS are separate provisioned resources that communicate over a network. Both could run on one machine, with different operational tradeoffs."
      },
      {
        "id": "pay-manual-capture-optional",
        "prompt": "In Stripe, is manual capture required for every payment?",
        "correct": "No, automatic capture is also available",
        "distractors": [
          "Yes, every charge needs it first",
          "Yes, capture must precede authorization",
          "Yes, or settlement can never finish"
        ],
        "hints": [
          "A payment can use automatic capture.",
          "Manual capture separates authorization from capture."
        ],
        "worked": "Stripe supports automatic capture as well as manual capture. Manual capture is useful when a business needs to authorize now and capture later."
      },
      {
        "id": "pay-audit-reconciliation",
        "prompt": "Why might a payment service retain records for reconciliation even without a merchant reporting product?",
        "correct": "To compare financial records and investigate discrepancies",
        "distractors": [
          "To guarantee no payment can ever fail",
          "To replace all records held by the provider",
          "To eliminate the need to check payment outcomes"
        ],
        "hints": [
          "A reporting product and internal operational records are different.",
          "Reconciliation compares records."
        ],
        "worked": "Internal records can support reconciliation and investigation of discrepancies. This is distinct from offering merchants a reporting product, and records alone do not guarantee correctness."
      },
      {
        "id": "pay-peak-assumption",
        "prompt": "A design exercise assumes a peak of 10,000 payments per second without testing. What is the figure?",
        "correct": "A planning assumption, not a measured result",
        "distractors": [
          "A measured result from production traffic",
          "A benchmark the running system passed",
          "A hard limit the system enforces"
        ],
        "hints": [
          "The number was chosen before a test.",
          "A load test is needed to measure actual behavior."
        ],
        "worked": "An untested peak figure is a sizing assumption, not a benchmark result. Load testing can measure behavior and reveal whether the system meets the intended workload."
      }
    ]
  },
  {
    "round": 9,
    "reviewOnly": false,
    "items": [
      {
        "id": "http-scaling-why",
        "prompt": "Why can requests reach different servers in a stateless application?",
        "correct": "The application avoids dependence on one server’s local state",
        "distractors": [
          "TCP automatically shares each user session",
          "HTTP prohibits servers from storing any data",
          "Each server must use the same TCP connection"
        ],
        "hints": [
          "Consider what happens when a server holds unique local session state.",
          "Shared storage can make session data available to multiple servers."
        ],
        "worked": "Requests can reach different suitably configured servers when the application avoids dependence on a single server’s local state. If it uses server-side sessions, it can share session state or use an appropriate routing strategy."
      },
      {
        "id": "pay-sharding-routing-hint",
        "prompt": "Without a routing hint or separate lookup, what might a sharded payment lookup need to do?",
        "correct": "Search more than one shard",
        "distractors": [
          "Decode a card number from the payment ID",
          "Skip every database lookup",
          "Assume the record belongs to any shard"
        ],
        "hints": [
          "Records can be stored on different shards.",
          "A routing value narrows the search."
        ],
        "worked": "If the lookup lacks both a routing hint and another way to locate the record, it may need to search multiple shards. A partition key or routing table can avoid that fan-out."
      },
      {
        "id": "net-layer7-meaning",
        "prompt": "At which layer does HTTP operate in the common network-layer model?",
        "correct": "Layer 7, the application layer",
        "distractors": [
          "Layer 4, the transport layer",
          "Layer 3, the network layer",
          "Layer 2, the link layer"
        ],
        "hints": [
          "HTTP defines application-level request and response semantics.",
          "TCP and IP provide lower-layer services."
        ],
        "worked": "HTTP is an application-layer request/response protocol. TCP provides transport services, and IP provides network-layer delivery."
      },
      {
        "id": "net-layer4-reliability-choice",
        "prompt": "An application accepts lost or reordered datagrams and wants minimal transport machinery. Which transport fits?",
        "correct": "UDP, rather than TCP",
        "distractors": [
          "Layer 7: choose WebSockets instead",
          "Layer 3: reroute around the losses",
          "Layer 4: choose TCP instead"
        ],
        "hints": [
          "One transport provides reliable ordered byte delivery.",
          "The other does not guarantee delivery or duplicate protection."
        ],
        "worked": "UDP provides a minimal datagram service without guaranteed delivery or duplicate protection. TCP provides a reliable, ordered byte stream; UDP is not automatically faster in every situation."
      },
      {
        "id": "net-layer3-best-effort",
        "prompt": "What does IP guarantee about packet delivery order?",
        "correct": "It does not guarantee that every packet arrives in order",
        "distractors": [
          "Every packet arrives, in order",
          "Missing packets are resent for you",
          "Each packet takes the fastest road"
        ],
        "hints": [
          "IP only stamps the destination address.",
          "Who resends what went missing?"
        ],
        "worked": "IP provides best-effort delivery; packets can be lost or reordered. A higher-layer protocol such as TCP can provide a reliable ordered byte stream."
      },
      {
        "id": "http-tcp-resend-from-gap",
        "prompt": "Some bytes are lost during a TCP transfer. How does TCP recover?",
        "correct": "It retransmits lost data",
        "distractors": [
          "It resends the whole transfer",
          "The application must restart it",
          "It skips them and keeps order"
        ],
        "hints": [
          "Sequence numbers identify bytes in the stream.",
          "Acknowledgements help identify what was received."
        ],
        "worked": "TCP uses sequence numbers and acknowledgements to detect loss and retransmits data as needed. It provides the application a reliable, in-order byte stream."
      },
      {
        "id": "rtc-signaling-removed",
        "prompt": "In a design where new peers depend on one signaling server, what happens if it is unavailable during setup?",
        "correct": "New peers cannot exchange setup information through it",
        "distractors": [
          "They cannot learn public addresses",
          "Media loses its relay route",
          "The media fails to encrypt"
        ],
        "hints": [
          "The server exchanges the information needed for this design’s setup.",
          "Existing connections and alternative signaling paths are separate cases."
        ],
        "worked": "When this design relies exclusively on one signaling server for new call setup, its unavailability prevents peers from exchanging setup information through that server. Existing connections or alternative signaling paths are separate cases."
      },
      {
        "id": "url-cache-pressure-metrics",
        "prompt": "Which pair of metrics can signal that a cache needs investigation?",
        "correct": "Low hit rate and many evictions",
        "distractors": [
          "Low latency and few errors",
          "High storage and few rows",
          "Steady cost and steady traffic"
        ],
        "hints": [
          "Only misses reach the database.",
          "Evictions drop entries before they are reused."
        ],
        "worked": "A low hit rate can send more lookups to the database, while frequent evictions can indicate that cache capacity or strategy needs investigation. Interpret both in the context of the workload."
      },
      {
        "id": "pay-cross-shard-reporting",
        "prompt": "Why might a payment design run expensive cross-shard analytics asynchronously?",
        "correct": "To avoid making each payment wait for the report",
        "distractors": [
          "To guarantee that analytics consume no resources",
          "To make all payment failures impossible",
          "To make access control unnecessary"
        ],
        "hints": [
          "The payment request and analytics have different workloads.",
          "A report can run separately from a payment request."
        ],
        "worked": "Running reporting outside the synchronous payment path can avoid making each payment wait for a report. The analytics still need resources and suitable access controls."
      },
      {
        "id": "pay-outbox-recoverable-work",
        "prompt": "Where is recoverable payment work recorded?",
        "correct": "In the database outbox rows",
        "distractors": [
          "In the provider's webhook log",
          "In the worker's in-memory queue",
          "In the payment ID's routing hint"
        ],
        "hints": [
          "The rows are durable, written with the payment.",
          "A relay picks them up afterwards."
        ],
        "worked": "Outbox rows are the source of recoverable work: they are durable, so a relay can keep publishing tasks even when later steps fail."
      }
    ]
  },
  {
    "round": 10,
    "reviewOnly": false,
    "items": [
      {
        "id": "pay-amount-minor-units",
        "prompt": "What is an advantage of storing a fixed USD charge in integer cents?",
        "correct": "The whole-cent amount is represented exactly",
        "distractors": [
          "Decimals print more neatly in reports",
          "Text prices compare faster in queries",
          "Floats are indexed faster by databases"
        ],
        "hints": [
          "Binary floating-point does not exactly represent every decimal fraction.",
          "An integer count represents whole cents exactly."
        ],
        "worked": "A fixed whole-cent amount can be represented exactly as an integer. Intermediate calculations or conversions can still require rounding."
      },
      {
        "id": "rtc-turn-fallback",
        "prompt": "A direct connection fails, but a TURN relay is reachable. Which server can carry the media?",
        "correct": "TURN, sitting between the two peers",
        "distractors": [
          "STUN, reflecting the public addresses",
          "Signaling, forwarding the video frames",
          "Neither; the call simply restarts"
        ],
        "hints": [
          "A STUN Binding response discovers an observed address; it does not relay media.",
          "A relay carries traffic through the server."
        ],
        "worked": "A TURN relay can carry media between peers when a direct connection cannot be used. The relay consumes server bandwidth and must itself be reachable."
      },
      {
        "id": "pay-key-replay",
        "prompt": "In this payment API design, what does a same-key, same-payload replay return?",
        "correct": "The original payment id and its state",
        "distractors": [
          "A brand new payment id and state",
          "A guarantee that every replay is byte-identical",
          "An error saying the key was reused"
        ],
        "hints": [
          "Idempotency is about effect, not identical text.",
          "The saved payment is returned with current status."
        ],
        "worked": "This design returns the original payment ID and its current state for a same-key, same-payload replay. Other providers can instead return the original response; follow the actual API contract and retention window."
      },
      {
        "id": "pay-quarantine-unknown",
        "prompt": "In this payment design, a verified callback names an object with no saved binding. What should the handler do?",
        "correct": "Quarantine it, do not map it",
        "distractors": [
          "Map it using the merchant's claim",
          "Trust it and update the mapping",
          "Reject it and delete the callback"
        ],
        "hints": [
          "Validate against the saved mapping, not claims.",
          "Unknown bindings wait aside for review."
        ],
        "worked": "This design quarantines unknown account or object bindings for investigation rather than trusting an unverified mapping. Signature verification and tenant or object binding checks address different concerns."
      },
      {
        "id": "pay-expired-session-refresh",
        "prompt": "In this payment design, what should happen before refreshing an expired checkout session?",
        "correct": "Check the payment's current state first",
        "distractors": [
          "Start a new collection without checking",
          "Assume the original payment failed",
          "Refresh without considering the existing payment"
        ],
        "hints": [
          "A completed payment must not collect again.",
          "Check state before starting any collection."
        ],
        "worked": "This design checks the payment state before refreshing collection. A completed or unresolved payment should not silently cause a new independent collection attempt."
      },
      {
        "id": "pay-error-semantics",
        "prompt": "Which HTTP status can describe syntactically valid content that the server cannot process?",
        "correct": "422 Unprocessable Content",
        "distractors": [
          "401 Unauthorized, for missing valid authentication",
          "503 Service Unavailable, for temporary unavailability",
          "302 Found, for a redirect"
        ],
        "hints": [
          "The server understands the content type and syntax.",
          "The problem is in the instructions contained in the request."
        ],
        "worked": "HTTP 422 can indicate that the server understands the content type and syntax but cannot process the instructions. HTTP 400 is a broader client-error status and is not limited to malformed syntax."
      },
      {
        "id": "net-tcp-window-size",
        "prompt": "What does the TCP window size tell the sender?",
        "correct": "How much more data the receiver accepts",
        "distractors": [
          "How many hops the packets must cross",
          "How long the connection may stay open",
          "How many requests the receiver will serve"
        ],
        "hints": [
          "This is TCP flow control.",
          "It protects a slow receiver from overload."
        ],
        "worked": "The window size is TCP flow control: it says how much more data the receiver can accept before being overwhelmed, so the sender slows down instead of flooding it."
      },
      {
        "id": "http-layers-distinct",
        "prompt": "TCP, HTTP, and REST: how many separate ideas are they?",
        "correct": "Three; each one has its own job",
        "distractors": [
          "One; REST is only another name for TCP",
          "Two; HTTP and REST are the same thing",
          "Four; every hop adds a new protocol"
        ],
        "hints": [
          "TCP provides a reliable ordered byte stream.",
          "REST is an architectural style, not a transport protocol."
        ],
        "worked": "TCP provides a reliable ordered byte stream, HTTP is an application-level request/response protocol, and REST is an architectural style for distributed hypermedia systems."
      },
      {
        "id": "url-random-codes-unique",
        "prompt": "In a random short-code design, what can prevent duplicate codes?",
        "correct": "A unique constraint plus bounded collision retries",
        "distractors": [
          "A cache that remembered old codes",
          "A lock held by the load balancer",
          "A counter shared by all servers"
        ],
        "hints": [
          "The database rejects a duplicate code.",
          "The application caps retries after a collision."
        ],
        "worked": "A unique constraint rejects a duplicate code; the application can retry a bounded number of times. An injective encoding of enforced-unique IDs is an alternative allocation design."
      },
      {
        "id": "rtc-signaling-not-standard",
        "prompt": "Does WebRTC specify a single signaling transport for every app?",
        "correct": "No, applications can choose how to exchange signaling data",
        "distractors": [
          "Yes, browsers provide one mandatory signaling server",
          "Yes, signaling must always use TURN",
          "No, so peers never exchange connection information"
        ],
        "hints": [
          "Signaling exchanges setup information between peers.",
          "An application can use different transport mechanisms."
        ],
        "worked": "WebRTC does not prescribe a signaling transport. Applications can choose how to exchange signaling information, including SDP and ICE candidates, between peers."
      }
    ]
  },
  {
    "round": 11,
    "reviewOnly": true,
    "items": [
      {
        "id": "url-302-cache-controls",
        "prompt": "You want a redirect never cached. What must you do?",
        "correct": "Set cache controls explicitly on the response",
        "distractors": [
          "Rely on 302 to block caching",
          "Add a unique constraint on the code",
          "Send a longer TTL to the browser"
        ],
        "hints": [
          "A 302 alone does not stop caching.",
          "Caching behaviour is spelled out in response controls."
        ],
        "worked": "A 302 response can be cached when applicable caching rules permit it. To prevent storage, the application should set an appropriate explicit cache directive such as no-store."
      },
      {
        "id": "url-cache-pressure-metrics",
        "prompt": "At a fixed request rate, what can a falling cache hit rate do to database lookups?",
        "correct": "Increase them as more requests miss",
        "distractors": [
          "They fall, because the cache retries",
          "They stay flat, hits do not matter",
          "They stop, until the cache refills"
        ],
        "hints": [
          "Every miss sends a lookup to the database.",
          "Fewer hits means more of those reads."
        ],
        "worked": "In a cache-aside design where each miss causes a database lookup, a lower hit rate at a fixed request rate increases database lookups."
      },
      {
        "id": "url-multi-az-failover",
        "prompt": "Can the standby in an RDS Multi-AZ DB instance deployment serve slow reads?",
        "correct": "No, the standby is there for failover",
        "distractors": [
          "Yes, it splits all the reads",
          "Yes, but only during traffic peaks",
          "No, only a bigger instance helps"
        ],
        "hints": [
          "The standby copies data; it does not serve reads.",
          "Its job is to take over after a failure."
        ],
        "worked": "An RDS Multi-AZ DB instance standby supports failover and does not serve read traffic. A read replica or Multi-AZ DB cluster is a separate option for read-only traffic."
      },
      {
        "id": "url-request-path-order",
        "prompt": "Why check the cache before touching the database?",
        "correct": "A hit skips the database read",
        "distractors": [
          "So the database can update the cache",
          "Because the database checks the cache first",
          "To keep the redirect status code correct"
        ],
        "hints": [
          "Think about what a hit saves you.",
          "A miss still falls through to the database."
        ],
        "worked": "The cache sits at the API in front of the database, so a hit answers without a database read. A miss simply continues on to the database."
      },
      {
        "id": "rtc-setup-order",
        "prompt": "Why might ICE gather a server-reflexive candidate with STUN?",
        "correct": "To discover an address as seen beyond the NAT",
        "distractors": [
          "To ensure every call bypasses TURN",
          "To switch off signaling permanently",
          "To choose the media codecs"
        ],
        "hints": [
          "NAT can hide the address visible to a peer.",
          "STUN can reveal the externally observed mapping."
        ],
        "worked": "STUN can reveal the address and port observed beyond a NAT. ICE may use that server-reflexive candidate in addition to other available candidates; it is not required for every connection."
      },
      {
        "id": "rtc-ice-tests-candidate-pairs",
        "prompt": "Why does ICE test candidate pairs after prioritizing them?",
        "correct": "Only connectivity checks show which path works",
        "distractors": [
          "Ranking by candidate-pair priority is forbidden",
          "The checklist never uses candidate priorities",
          "STUN guarantees that every address pair works"
        ],
        "hints": [
          "NATs and firewalls can block a path.",
          "Priority orders pairs; connectivity checks test them."
        ],
        "worked": "ICE orders candidate pairs by priority, but an address pair can still fail behind a NAT or firewall. Connectivity checks establish which pairs work."
      },
      {
        "id": "pay-no-cross-transaction",
        "prompt": "A provider API and a database commit separately. What can happen if a failure occurs between them?",
        "correct": "One side may hold a committed change",
        "distractors": [
          "Both sides always roll back together",
          "The provider waits for your commit",
          "Your database rolls back the provider's charge"
        ],
        "hints": [
          "There is no shared transaction across the two.",
          "So a failure can leave one side changed."
        ],
        "worked": "When the provider operation and local database transaction commit independently, a failure between them can leave one side changed and the other unchanged. The design must recover or reconcile the result."
      },
      {
        "id": "pay-amount-minor-units",
        "prompt": "What amount value represents a USD 19.99 charge in Stripe’s API?",
        "correct": "1999, as an integer number of cents",
        "distractors": [
          "19.99, kept as a decimal number",
          "19.99, kept as a text string",
          "19, because the cents get dropped"
        ],
        "hints": [
          "Stripe expects the amount in the currency’s smallest unit.",
          "For USD, one dollar is 100 cents."
        ],
        "worked": "Stripe represents USD charges as integer cents, so USD 19.99 is sent as 1999. Other currencies can have different minor-unit conventions."
      },
      {
        "id": "http-stateful-bug",
        "prompt": "You add more servers. Why does in-memory state break?",
        "correct": "Requests may land on a server without it",
        "distractors": [
          "Because HTTP forbids storing anything at all",
          "Because memory state is always encrypted",
          "Because the load balancer deletes it"
        ],
        "hints": [
          "Any server may receive the next request.",
          "Memory on one box is invisible to the others."
        ],
        "worked": "If session state lives only in one server’s memory, other servers cannot see it automatically. A shared store or suitable routing strategy can make server-side sessions work across a fleet."
      },
      {
        "id": "net-layer3-best-effort",
        "prompt": "In a TCP connection, what can recover data lost in transit?",
        "correct": "TCP retransmission, not an IP delivery guarantee",
        "distractors": [
          "The routers turn around and resend it",
          "Layer 3 resends it automatically",
          "Nobody resends it; the app gives up"
        ],
        "hints": [
          "IP forwarding does not guarantee delivery.",
          "TCP adds reliable ordered byte delivery."
        ],
        "worked": "IP does not guarantee packet delivery. TCP detects loss and retransmits data to provide a reliable, ordered byte stream."
      }
    ]
  },
  {
    "round": 12,
    "reviewOnly": true,
    "items": [
      {
        "id": "url-302-redirect",
        "prompt": "What does the shortener provide in the redirect response?",
        "correct": "A Location pointing to the destination",
        "distractors": [
          "The destination page proxied through the shortener",
          "A previously saved copy of the destination page",
          "A database error instead of a destination"
        ],
        "hints": [
          "The browser can follow the Location value.",
          "The shortener tells the client where to go."
        ],
        "worked": "The redirect response provides a Location pointing to the destination. It may also include a short response body; the browser can follow the Location to fetch the destination directly."
      },
      {
        "id": "url-sizing-db-reads",
        "prompt": "At a fixed redirect rate, what happens to database lookups when the hit rate rises?",
        "correct": "Fewer lookups reach the database",
        "distractors": [
          "More lookups reach the database",
          "The database load stays the same",
          "Every redirect adds one lookup"
        ],
        "hints": [
          "A hit is served without touching the database.",
          "Only misses become database lookups."
        ],
        "worked": "If each miss triggers one database lookup and the redirect rate stays fixed, lookups per second equal redirect rate times one minus hit rate. More hits therefore mean fewer lookups."
      },
      {
        "id": "url-404-vs-503",
        "prompt": "In this shortener’s contract, the database is unreachable. Why not claim that the code is missing?",
        "correct": "The code may exist; the lookup could not check",
        "distractors": [
          "Because 404 means the server is busy",
          "Because the code was never created",
          "Because 404 is reserved for redirects"
        ],
        "hints": [
          "This design uses 404 for a confirmed missing mapping.",
          "An unavailable database cannot confirm absence."
        ],
        "worked": "In this design, a 404 is returned for a successful lookup with no mapping. An unavailable database cannot establish that the mapping is absent, so temporary service unavailability is handled separately."
      },
      {
        "id": "url-undesigned-cache-concerns",
        "prompt": "A hot code is missed by many requests at once. What then?",
        "correct": "A stampede reaches the database",
        "distractors": [
          "The cache serves two values",
          "The TTL restarts on every miss",
          "The database row updates twice"
        ],
        "hints": [
          "Everyone misses at the same moment.",
          "Where do they all go next?"
        ],
        "worked": "If many requests miss the same entry together, they can all query the database at once. This is a cache stampede or thundering herd."
      },
      {
        "id": "rtc-signaling-role",
        "prompt": "In this call design, does the signaling server carry the audio stream?",
        "correct": "No, it carries setup messages rather than media",
        "distractors": [
          "Yes, whenever the messages are small",
          "Yes, but only during setup",
          "Only after TURN refuses the call"
        ],
        "hints": [
          "Signaling just introduces the two peers.",
          "Media takes a separate path."
        ],
        "worked": "The signaling server in this design exchanges setup messages. Media uses the established peer connection, directly or through a relay."
      },
      {
        "id": "rtc-stun-discovers",
        "prompt": "A STUN Binding response reports an observed address. Does that establish a peer connection?",
        "correct": "No, it reports an address; ICE still checks connectivity",
        "distractors": [
          "Yes, it also relays the media",
          "Yes, once both peers call it",
          "Yes, if the firewall is strict"
        ],
        "hints": [
          "The Binding response reports the transport address seen by the server.",
          "Candidate exchange and connectivity checks are still needed."
        ],
        "worked": "A STUN Binding response can reveal the address and port observed by the server. Peers still need to exchange candidates and check connectivity to establish a usable path."
      },
      {
        "id": "pay-money-stages-order",
        "prompt": "Which step sends available provider funds to the merchant’s bank account?",
        "correct": "A payout",
        "distractors": [
          "The capture stage, after authorization",
          "The authorize stage, before shipping",
          "The webhook stage, after the callback"
        ],
        "hints": [
          "Capture and payout are separate concepts.",
          "The provider can send available balance to a bank account."
        ],
        "worked": "A payout transfers available provider balance to a merchant’s bank account. Its timing can differ from the settlement timing of an individual transaction."
      },
      {
        "id": "pay-queue-payload",
        "prompt": "Why does this hosted-payment design avoid card numbers in its work queue?",
        "correct": "Fewer systems ever see card data",
        "distractors": [
          "So the queue stays small",
          "Because queues reject large fields",
          "So the provider can retry faster"
        ],
        "hints": [
          "Reducing systems that handle card data reduces exposure.",
          "The provider collects the payment details directly in this design."
        ],
        "worked": "The queue passes payment identifiers instead of raw card numbers, so the queue and its consumers need not handle that sensitive data. In this design, payment details go directly to the hosted provider."
      },
      {
        "id": "http-state-where",
        "prompt": "Two API servers must share one user's session. Where does it go?",
        "correct": "Shared storage both servers can read",
        "distractors": [
          "In only one server’s unshared memory",
          "In the load balancer’s request queue",
          "In one open TCP connection"
        ],
        "hints": [
          "Memory on one server is not shared.",
          "Pick a place both instances can reach."
        ],
        "worked": "Two API servers can use a shared store for server-side session state. HTTP request semantics are stateless, but applications may maintain sessions using an identifier such as a cookie."
      },
      {
        "id": "net-layer4-reliability-choice",
        "prompt": "At which layer do you choose UDP or TCP?",
        "correct": "Layer 4, the transport layer",
        "distractors": [
          "Layer 3, where routers forward",
          "Layer 7, where requests are read",
          "Layer 2, on the local link"
        ],
        "hints": [
          "Routers and paths sit one layer below.",
          "Reliability choices happen above routing."
        ],
        "worked": "Choosing UDP or TCP is a Layer 4 decision; Layer 3 only moves packets best-effort, and Layer 7 works out what a request means."
      }
    ]
  },
  {
    "round": 13,
    "reviewOnly": false,
    "items": [
      {
        "id": "net-layer3-ip-packets",
        "prompt": "Layer 3 is the network layer. What does IP do there?",
        "correct": "Routes packets best-effort toward the destination IP address",
        "distractors": [
          "Guarantees every packet arrives in order",
          "Opens a reliable connection before sending",
          "Defines what an HTTP request means"
        ],
        "hints": [
          "Best-effort means no delivery promise.",
          "Routers forward packets hop by hop."
        ],
        "worked": "IP at Layer 3 (network) carries data as packets addressed to a destination IP, and routers forward them best-effort: packets can be lost, duplicated, or arrive out of order. Reliability, if needed, comes from a higher layer such as TCP."
      },
      {
        "id": "net-layer4-tcp-vs-udp",
        "prompt": "Layer 4 is the transport layer. How do TCP and UDP differ there?",
        "correct": "TCP is reliable and ordered; UDP is leaner but unreliable",
        "distractors": [
          "TCP is unreliable; UDP guarantees order",
          "Both guarantee delivery; UDP is just newer",
          "TCP routes packets; UDP defines HTTP"
        ],
        "hints": [
          "One resends and reorders for you.",
          "The other sends datagrams and moves on."
        ],
        "worked": "TCP provides a reliable, ordered byte stream using acknowledgements and retransmission, which adds overhead and can add delay. UDP sends datagrams with no delivery or ordering guarantee, so it usually has lower latency, at the cost of handling loss yourself. UDP is not automatically faster in every situation."
      },
      {
        "id": "net-layer7-protocol-transports",
        "prompt": "At Layer 7, which transport do DNS, HTTP, WebSocket, and WebRTC normally use?",
        "correct": "DNS and WebRTC over UDP; HTTP and WebSocket over TCP",
        "distractors": [
          "All four over TCP",
          "All four over UDP",
          "DNS and HTTP over UDP; WebSocket and WebRTC over TCP"
        ],
        "hints": [
          "Small lookups and live media favor low latency.",
          "Web pages and sockets want every byte in order."
        ],
        "worked": "DNS normally uses UDP port 53, with TCP as the fallback for large or truncated answers. HTTP/1.1, HTTP/2, and WebSocket run over TCP; HTTP/3 is the exception, running over QUIC on UDP. WebRTC media normally runs over UDP for low latency, with a TCP/TURN relay as a fallback."
      },
      {
        "id": "net-http2-multiplexed-streams",
        "prompt": "Order Service opens one TCP + HTTP/2 connection, sends ReserveItems on Stream 1 and GetStock on Stream 3, and GetStock answers first. What made that possible?",
        "correct": "HTTP/2 multiplexing: independent streams share one connection",
        "distractors": [
          "HTTP/2 opened a second TCP connection",
          "UDP reordered the two responses",
          "GetStock was cached at Layer 3"
        ],
        "hints": [
          "Stream IDs keep the two calls apart.",
          "Responses need not return in request order."
        ],
        "worked": "HTTP/2 multiplexes many independent streams over one TCP connection. ReserveItems (Stream 1) and GetStock (Stream 3) are in flight at the same time, their frames interleave, and the faster call can finish first instead of waiting for the slow one. Client-initiated streams use odd IDs, which is why they are 1 and 3. One limit remains: all streams share TCP, so a lost packet can stall every stream until retransmission, the problem HTTP/3 over QUIC later addresses."
      },
      {
        "id": "net-http11-keepalive-sequential",
        "prompt": "The same two calls reuse one TCP connection, but GetStock is only sent after ReserveItems returns. What is this pattern, and its cost?",
        "correct": "Keep-alive reuse, but requests run one at a time",
        "distractors": [
          "HTTP/2 multiplexing on two streams",
          "A new handshake before each request",
          "UDP datagrams with no connection"
        ],
        "hints": [
          "The connection survives between calls.",
          "Nothing overlaps: call two waits for call one."
        ],
        "worked": "This is HTTP/1.1-style keep-alive: one TCP connection is reused, saving repeated handshakes, but requests on it complete in order, so a slow ReserveItems blocks GetStock behind it. That is head-of-line blocking at the HTTP layer; browsers work around it by opening several parallel connections."
      },
      {
        "id": "net-connection-per-request-cost",
        "prompt": "Each call does its own TCP handshake, sends one request, then closes the connection. What does that cost versus reusing a connection?",
        "correct": "A handshake, and TLS if used, paid on every call",
        "distractors": [
          "Nothing; handshakes are free after the first",
          "Responses can return out of order",
          "The server must cache every response"
        ],
        "hints": [
          "Count the round trips before any data moves.",
          "TCP slow start also resets each time."
        ],
        "worked": "Connection-per-request, the HTTP/1.0 default, pays a full TCP handshake, plus a TLS handshake for HTTPS, before each call, and TCP slow start restarts each time, so small calls spend most of their time on setup. Reusing a connection with keep-alive, or multiplexing streams with HTTP/2, amortizes that cost across many calls."
      }
    ]
  },
  {
    "round": 14,
    "reviewOnly": false,
    "title": "API Design",
    "unit": "Unit · API Design",
    "items": [
      {
        "id": "api-resources-not-actions",
        "prompt": "Bad: POST /bookTicket. Good: POST /events/123/bookings. Why is the second better REST?",
        "correct": "The URL names the thing; the method is the verb",
        "distractors": [
          "POST is faster than other methods",
          "URLs should contain the action name",
          "It hides the event ID from clients"
        ],
        "hints": [
          "Things in the URL, actions in the method.",
          "Bookings is a noun; POST creates one."
        ],
        "worked": "REST models resources (events, bookings) as plural nouns and lets the HTTP method express the action. POST /events/123/bookings reads as: create a booking under event 123. Interview line: design around resources, not actions."
      },
      {
        "id": "api-visualize-endpoints",
        "prompt": "How do you visualize GET /events, GET /events/123/tickets, POST /events/123/bookings, GET /bookings/789?",
        "correct": "A screen journey: home list, seat picker, Buy, confirmation",
        "distractors": [
          "Four unrelated database tables",
          "One request repeated four times",
          "A gRPC stream between services"
        ],
        "hints": [
          "Every URL is a screen.",
          "Read the path as a place, the method as what you do there."
        ],
        "worked": "Map endpoints to screens: GET /events is the home list, GET /events/123/tickets is the seat picker, POST /events/123/bookings is the Buy button, GET /bookings/789 is the confirmation. Nested paths mean the child belongs to the parent."
      },
      {
        "id": "api-path-query-body",
        "prompt": "Booking VIP tickets for event 123 with a notify option: where does each input go?",
        "correct": "123 in the path, notify in the query, tickets in the body",
        "distractors": [
          "Everything in the query string",
          "123 in the body, tickets in the path",
          "notify in the path, 123 in the query"
        ],
        "hints": [
          "Path identifies, query modifies, body is the payload.",
          "Required identity vs optional filter vs data."
        ],
        "worked": "Path parameters identify the required resource (/events/123), query parameters are optional modifiers (?notify=true, filters, pagination), and the request body carries the complex data being created (the tickets)."
      },
      {
        "id": "api-naturally-idempotent",
        "prompt": "Which methods are naturally idempotent — repeating them leaves the same final state?",
        "correct": "GET, PUT, and DELETE",
        "distractors": [
          "POST, PATCH, and GET",
          "Only GET",
          "All methods, if you retry carefully"
        ],
        "hints": [
          "Read, replace, remove: same result twice.",
          "Create is the odd one out."
        ],
        "worked": "GET changes nothing, PUT replaces with the same data, DELETE leaves the resource deleted — all idempotent. POST creates a new resource each time and PATCH depends on implementation, so retries there need protection like idempotency keys."
      },
      {
        "id": "api-rest-vs-rpc-boundary",
        "prompt": "Ticketmaster: phone app plus booking, inventory, and payment services. Cleanest API split?",
        "correct": "REST for the public API, gRPC between internal services",
        "distractors": [
          "gRPC everywhere, including the phone",
          "REST everywhere, JSON between services",
          "GraphQL between internal services"
        ],
        "hints": [
          "Public edge vs internal calls.",
          "Browsers love REST; services love typed binary."
        ],
        "worked": "Interview sentence: REST for the public API phones and browsers consume; gRPC for internal service-to-service calls like reserveTickets() and chargeCard(), where performance and type safety matter and resource semantics do not."
      },
      {
        "id": "api-proto-contract",
        "prompt": "Booking service calls ticket service over gRPC. How do both sides agree on the payload?",
        "correct": "A shared .proto contract generates typed code for both",
        "distractors": [
          "They parse each other's JSON field names",
          "The caller sends a SQL schema first",
          "They negotiate the format per request"
        ],
        "hints": [
          "Contract first, code generated from it.",
          "Mismatches caught at build time."
        ],
        "worked": "The .proto file defines methods and message types once; gRPC generates client and server code in each language. Both sides share the contract before deployment, so a renamed field breaks the build, not production."
      },
      {
        "id": "api-grpc-efficient",
        "prompt": "Why is gRPC usually lighter than JSON-over-HTTP REST between services?",
        "correct": "Protobuf binary plus HTTP/2 multiplexing on one connection",
        "distractors": [
          "It skips the network entirely",
          "JSON is encrypted, protobuf is not",
          "It caches every response forever"
        ],
        "hints": [
          "Binary field numbers, not text field names.",
          "Many streams, one connection."
        ],
        "worked": "Protobuf sends compact binary with field numbers instead of JSON text keys, and HTTP/2 multiplexes many streams over one connection so calls overlap. Limit: streams share TCP, so one lost packet can stall them all — HTTP/3/QUIC addresses that."
      },
      {
        "id": "api-graphql-when",
        "prompt": "Mobile app needs name+date; web dashboard needs venue, tickets, analytics. REST returns everything to both. Signal for what?",
        "correct": "GraphQL — each client asks for exactly the fields it needs",
        "distractors": [
          "gRPC streaming to the phone",
          "More REST endpoints per screen",
          "WebSockets for the dashboard"
        ],
        "hints": [
          "Over-fetching is the tell.",
          "One endpoint, client-shaped responses."
        ],
        "worked": "GraphQL fits diverse clients with different data needs: one endpoint, the client specifies the response shape, avoiding over-fetching and under-fetching. Default to REST unless that flexibility problem is real — GraphQL adds schema, caching, and authorization complexity."
      },
      {
        "id": "api-graphql-n-plus-1",
        "prompt": "GraphQL query: 100 events, each with its venue. Server runs 101 database queries. Name and fix?",
        "correct": "N+1 problem — batch venue loads with a DataLoader",
        "distractors": [
          "Cache stampede — add a TTL",
          "Head-of-line blocking — use HTTP/2",
          "Split brain — add a quorum"
        ],
        "hints": [
          "One query for events, then one per venue.",
          "Group the child loads into one batch."
        ],
        "worked": "The N+1 problem: 1 query for events plus N queries for their venues. DataLoader batches all venue IDs requested in a tick into a single query. Mentioning N+1 unprompted is a strong GraphQL interview signal."
      },
      {
        "id": "api-pagination-cursor",
        "prompt": "A bookings list grows to millions and new rows arrive while paging. Offset or cursor?",
        "correct": "Cursor — stable pointer to the last record seen",
        "distractors": [
          "Offset — page numbers never shift",
          "Neither; return everything at once",
          "Offset with a bigger limit"
        ],
        "hints": [
          "Offset counts rows; inserts shift the count.",
          "Cursor points at a record, not a position."
        ],
        "worked": "Offset pagination (offset=20&limit=10) duplicates or skips rows when data changes mid-scroll and gets slow deep in the list. Cursor pagination points at the last record seen, so it stays stable and fast — at the cost of no jump-to-page-5. Always cap page size."
      },
      {
        "id": "api-idempotency-double-charge",
        "prompt": "User taps Buy ($200). Server books and charges, response is lost, phone retries. What prevents a double charge?",
        "correct": "Same idempotency key — server returns the stored booking",
        "distractors": [
          "Disabling the Buy button in the app",
          "Retrying with a brand new key",
          "Making POST return 200 faster"
        ],
        "hints": [
          "Same key, same result.",
          "The retry is the same logical purchase."
        ],
        "worked": "The client generates one idempotency key per purchase attempt and reuses it on retry. The server stores key -> result; a repeat returns the stored booking without charging again. This is how Stripe handles payment retries, and interviewers love hearing it for bookings/payments."
      },
      {
        "id": "api-idempotency-key-scope",
        "prompt": "Server logic: if store.has(key) return store.get(key). When does the client generate a new key?",
        "correct": "Once per new purchase attempt — not per retry",
        "distractors": [
          "On every HTTP request, including retries",
          "Once per user, forever",
          "Once per event, shared by all buyers"
        ],
        "hints": [
          "Key = one logical operation.",
          "A genuinely new purchase is a new operation."
        ],
        "worked": "The key identifies one logical operation: retries of the same tap reuse it, a new purchase gets a fresh key. Scope keys per user/endpoint and expire them after a window, so one user's key can never replay another's result."
      },
      {
        "id": "api-rate-limit-429",
        "prompt": "Attacker tries 1,000 passwords/minute against one account. Correct API response after the limit?",
        "correct": "429 Too Many Requests with a Retry-After header",
        "distractors": [
          "404 so they think the account is gone",
          "500 until they stop",
          "200 with an empty body"
        ],
        "hints": [
          "Count attempts per IP and per user ID.",
          "Tell the client when to come back."
        ],
        "worked": "Rate limit per IP (stops one machine hammering) and per user ID (stops a distributed attack on one account). Over the limit: 429 plus Retry-After. Secure by default means auth and limits on every endpoint, not opt-in."
      },
      {
        "id": "api-401-vs-403",
        "prompt": "Request has no token vs request has a valid token but tries to cancel someone else's booking. Statuses?",
        "correct": "401 unauthenticated, then 403 authenticated but not allowed",
        "distractors": [
          "403 first, then 401",
          "404 for both, always",
          "400 for both"
        ],
        "hints": [
          "Who are you? vs You may not do that.",
          "Authentication before authorization."
        ],
        "worked": "401 means authentication is missing or invalid — we don't know who you are. 403 means we know who you are but you're not authorized for this resource. Authorization checks the specific resource: John can cancel his bookings, not everyone's."
      },
      {
        "id": "api-keys-vs-jwt",
        "prompt": "Partner server-to-server integration vs logged-in user sessions in a mobile app. Typical credential split?",
        "correct": "API keys for partners, JWT/session tokens for users",
        "distractors": [
          "JWTs for partners, API keys per user",
          "Passwords sent with every request",
          "No credentials inside the network"
        ],
        "hints": [
          "Keys identify an application; tokens carry a user.",
          "Stateless tokens scale across servers."
        ],
        "worked": "API keys identify a calling application and suit server-to-server partners. User sessions use tokens like JWTs carrying identity and expiry, which keep APIs stateless — any server can verify the token without remembering the session, so horizontal scaling stays simple."
      },
      {
        "id": "api-versioning-additive",
        "prompt": "Live ticket app, old versions still installed. API returns price: 100. Bad vs good change?",
        "correct": "Bad: rename to price_cents. Good: keep price, add price_cents",
        "distractors": [
          "Bad: add a field. Good: rename in place",
          "Force every user to update first",
          "Change the meaning of price silently"
        ],
        "hints": [
          "You don't control when clients update.",
          "Additive changes don't break old apps."
        ],
        "worked": "Renaming price to price_cents breaks every old app reading price — it gets undefined and checkout dies. Additive changes (keep price, add price_cents, deprecate later) evolve the API without breaking clients. Breaking changes need a version, e.g. /v2."
      },
      {
        "id": "api-error-envelope",
        "prompt": "VIP section has 1 seat left but user asked for 2. What should the error response contain?",
        "correct": "4xx status plus a machine-readable code and human message",
        "distractors": [
          "200 with success: false in the body",
          "A stack trace for debugging",
          "Just the status code, no body"
        ],
        "hints": [
          "Clients branch on the code, humans read the message.",
          "Same envelope shape on every endpoint."
        ],
        "worked": "Actionable errors: right status class (4xx client, 5xx server) plus a consistent envelope — code: SEAT_UNAVAILABLE for client logic, message for humans. One shape everywhere means consumers write error handling once."
      },
      {
        "id": "api-stateless",
        "prompt": "Why keep the API stateless — every request carrying its token and parameters?",
        "correct": "Any server can handle any request, so scaling is just adding servers",
        "distractors": [
          "It makes responses cacheable forever",
          "It removes the need for a database",
          "Sessions are banned by HTTP"
        ],
        "hints": [
          "No server memory of previous requests.",
          "Load balancer problem, not app problem."
        ],
        "worked": "Stateless requests carry everything needed (auth token, params, payload), so no server must remember prior requests. Any instance can serve any request behind a load balancer — that is what makes horizontal scaling easy, and a big reason JWTs are popular."
      },
      {
        "id": "api-status-201",
        "prompt": "POST /events/123/bookings succeeds and creates booking 789. Best status and body?",
        "correct": "201 Created with the new booking, including its ID",
        "distractors": [
          "200 with an empty body",
          "204 No Content",
          "302 redirect to the event"
        ],
        "hints": [
          "Created a resource? Say so.",
          "Client needs the ID for confirmation."
        ],
        "worked": "201 Created signals a new resource exists; returning the booking with its ID lets the client show confirmation and later GET /bookings/789. Use HTTP the way everyone expects — least surprise is an API design principle."
      },
      {
        "id": "api-consistency",
        "prompt": "Events filter with ?status=paid but bookings filter with ?state=paid. Which principle is broken?",
        "correct": "Consistency — same names and shapes everywhere",
        "distractors": [
          "Statelessness",
          "Idempotency",
          "Pagination"
        ],
        "hints": [
          "Predictable APIs are boring on purpose.",
          "See one endpoint, guess the rest."
        ],
        "worked": "Consistency: same parameter names, naming conventions, and response shapes across endpoints. If consumers must memorize exceptions, every endpoint taxes them forever. Boring and predictable is the compliment."
      }
    ]
  }
];
