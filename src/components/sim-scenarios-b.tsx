"use client";

// API-design simulators, group B: resources-not-actions rewrite game,
// path vs query vs body, offset vs cursor pagination, and naturally
// idempotent methods. All server behaviour lives in the pure lib
// (@/lib/api-design/scenarios-b, unit-tested); these components only
// render phone controls, fire the wire, then apply the returned state.

import { useState, type ReactNode } from "react";
import {
  Predict,
  ScenarioShell,
  StatePanel,
  chipBtn,
  chipStyle,
  ghostBtn,
  primaryBtn,
  useWire,
  type ScenarioDef,
  type StateRow,
} from "@/components/sim-chrome";
import {
  BOOKING_ID,
  DEFAULT_PARTS_CONFIG,
  FILTER_CITY,
  IDEMPOTENCY_KEY_VALUE,
  PAGE_SIZE,
  PAYMENT_AMOUNT_CENTS,
  PAYMENT_KEY,
  REWRITE_CHALLENGES,
  applyIdempotentAction,
  applyRewritePick,
  bookingHash,
  buildPartsRequest,
  chargesWithKey,
  chargesWithoutKey,
  duplicateIds,
  echoPartsRequest,
  filterEvents,
  handlePartsConfig,
  insertEventAtTop,
  pageByCursor,
  pageByOffset,
  rewriteMaxScore,
  seedIdempotentState,
  seedPageEvents,
  seedRewriteGame,
  type IdempotentAction,
  type PageEvent,
  type RequestPartsConfig,
} from "@/lib/api-design/scenarios-b";

function Label({ children }: { children: ReactNode }) {
  return (
    <p className="font-mono text-[12px] font-semibold tracking-[0.14em] text-zinc-400 uppercase">
      {children}
    </p>
  );
}

function Hint({ children }: { children: ReactNode }) {
  return <p className="text-[13px] leading-relaxed text-zinc-400">{children}</p>;
}

function ChipRow({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      <div className="flex flex-wrap gap-2">{children}</div>
      {hint && <Hint>{hint}</Hint>}
    </div>
  );
}

function ToggleRow({
  active,
  disabled,
  onClick,
  children,
}: {
  active: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      className="flex min-h-11 w-full items-center gap-2 rounded-xl border px-3 py-2 text-left text-[14px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-violet-300 disabled:cursor-not-allowed disabled:opacity-50"
      style={chipStyle(active)}
    >
      <span aria-hidden className="shrink-0 font-mono text-[15px]">
        {active ? "☑" : "☐"}
      </span>
      <span className="min-w-0 break-words">{children}</span>
    </button>
  );
}

// ---------------------------------------------------------------- B1 ---

function ResourcesScenario() {
  const wire = useWire();
  const [game, setGame] = useState(seedRewriteGame);
  const totalAttempts = Object.values(game.attempts).reduce(
    (sum, n) => sum + n,
    0,
  );
  const allSolved = game.solved.length === REWRITE_CHALLENGES.length;

  async function pick(challengeId: string, choiceId: string) {
    const result = applyRewritePick(game, challengeId, choiceId);
    await wire.fire(
      { method: result.choice.method, path: result.choice.path },
      result.response,
    );
    setGame(result.state);
  }

  function reset() {
    setGame(seedRewriteGame());
    wire.resetLog();
  }

  const rows: StateRow[] = [
    {
      label: "score",
      value: `${game.score} / ${rewriteMaxScore()}  (100 first-try, 50 after a wrong pick)`,
      highlight: allSolved,
    },
    {
      label: "solved",
      value: `${game.solved.length}/${REWRITE_CHALLENGES.length} · attempts ${totalAttempts}`,
    },
    ...REWRITE_CHALLENGES.map((challenge) => {
      const solved = game.solved.includes(challenge.id);
      const good = challenge.choices.find((c) => c.correct);
      return {
        label: `${challenge.badMethod} ${challenge.badPath}`,
        value: solved
          ? `✓ → ${good?.method} ${good?.path}`
          : `… not solved yet (${game.attempts[challenge.id] ?? 0} tries)`,
        tone: solved ? ("good" as const) : undefined,
      };
    }),
  ];

  return (
    <ScenarioShell
      phoneTitle="Rewrite the endpoint"
      wire={wire}
      onReset={reset}
      lesson={{
        title: "Resources, not actions",
        why: "Verb URLs (/bookTicket, /cancelBooking, /processPayment) invent a new shape for every operation, so clients cannot guess anything and nothing composes.",
        what: "The URL names a noun — the resource (/bookings, /payments). The HTTP method is the verb: POST creates in a collection, GET reads, DELETE removes, PATCH updates part of it.",
        how: "Ask 'what thing exists after this call?' A booking, a payment. That thing is the resource; POST to its collection creates it, and /bookings/789 addresses one of them.",
        tip: "In an interview, design the resource list first (events, bookings, payments), then map each operation to method + path. Reach for an action endpoint (/bookings/789/cancel) only when no resource verb fits — and say why.",
        bad: "POST /bookTicket   POST /cancelBooking   POST /processPayment",
        good: "POST /bookings   DELETE /bookings/789   POST /payments",
        badWhy:
          "Every operation becomes its own bespoke URL: no shared status-code meaning, no caching, no way to GET the thing you just created. The method already carries the verb — the path repeating it is noise that hides the resource.",
      }}
      state={
        <StatePanel
          title="🏆 Scoreboard"
          caption="Wrong picks still hit the fake router — watch the 404/405 teaching responses on the wire."
          rows={rows}
          badge={{
            label: `${game.score} pts`,
            tone: allSolved ? "good" : "warn",
          }}
        />
      }
      phone={
        <>
          <Hint>
            Each red endpoint hides a verb in its path. Pick the rewrite that
            names a <strong className="text-zinc-200">resource</strong> and
            lets the method be the verb. Every pick is a real wire call.
          </Hint>
          {allSolved && (
            <p className="rounded-xl border border-emerald-400/40 bg-emerald-500/10 px-3 py-2.5 text-[14px] font-semibold text-emerald-100">
              🎉 All four rewritten — {game.score}/
              {rewriteMaxScore()} points. Reset to chase a perfect first-try
              run.
            </p>
          )}
          {REWRITE_CHALLENGES.map((challenge) => {
            const solved = game.solved.includes(challenge.id);
            const wrong = game.wrongPicks[challenge.id] ?? [];
            return (
              <div
                key={challenge.id}
                className="space-y-2 rounded-2xl border border-white/10 bg-black/30 p-3"
              >
                <p className="font-mono text-[14px] break-all">
                  <span className="rounded-md bg-red-500/15 px-1.5 py-0.5 font-bold text-red-300">
                    ✗ {challenge.badMethod} {challenge.badPath}
                  </span>
                </p>
                <Hint>
                  {challenge.intent}. Rewrite it as resource + method:
                </Hint>
                <div className="grid gap-2">
                  {challenge.choices.map((choice) => {
                    const isSolvedPick = solved && choice.correct;
                    const isWrongPick = wrong.includes(choice.id);
                    return (
                      <button
                        key={choice.id}
                        type="button"
                        disabled={wire.busy}
                        onClick={() => pick(challenge.id, choice.id)}
                        className="flex min-h-11 w-full items-center gap-2 rounded-xl border px-3 py-2 text-left font-mono text-[14px] break-all transition-colors focus-visible:outline-2 focus-visible:outline-violet-300 disabled:cursor-not-allowed disabled:opacity-50"
                        style={{
                          borderColor: isSolvedPick
                            ? "#66bb6a"
                            : isWrongPick
                              ? "#e57373"
                              : "rgba(255,255,255,0.15)",
                          background: isSolvedPick
                            ? "rgba(102,187,106,0.15)"
                            : isWrongPick
                              ? "rgba(229,115,115,0.12)"
                              : "rgba(255,255,255,0.04)",
                          color: "#e4e4e7",
                        }}
                      >
                        <span className="min-w-0 flex-1">
                          <strong>{choice.method}</strong> {choice.path}
                        </span>
                        {isSolvedPick && <span aria-hidden>✓</span>}
                        {isWrongPick && !solved && <span aria-hidden>✗</span>}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </>
      }
    />
  );
}

// ---------------------------------------------------------------- B2 ---

function RequestPartsScenario() {
  const wire = useWire();
  const [config, setConfig] = useState<RequestPartsConfig>(
    DEFAULT_PARTS_CONFIG,
  );
  const [lastSent, setLastSent] = useState<{
    status: number;
    path: string;
  } | null>(null);

  const built = buildPartsRequest(config);
  const preview = handlePartsConfig(config);
  const isGet = config.method === "GET";

  function update(patch: Partial<RequestPartsConfig>) {
    setConfig((prev) => ({ ...prev, ...patch }));
  }

  async function send() {
    const request = buildPartsRequest(config);
    const echo = echoPartsRequest(request);
    await wire.fire(
      {
        method: request.method,
        path: request.path,
        headers:
          Object.keys(request.headers).length > 0
            ? request.headers
            : undefined,
        body: request.body ?? undefined,
      },
      echo.response,
    );
    setLastSent({ status: echo.status, path: request.path });
  }

  function reset() {
    setConfig(DEFAULT_PARTS_CONFIG);
    setLastSent(null);
    wire.resetLog();
  }

  const parsed = preview.parsed;
  const rows: StateRow[] = [
    {
      label: "path_params",
      value: JSON.stringify(parsed.path_params),
      tone:
        Object.keys(parsed.path_params).length === 0 ? "bad" : undefined,
      highlight: Object.keys(parsed.path_params).length > 0,
    },
    { label: "query", value: JSON.stringify(parsed.query) },
    {
      label: "body",
      value:
        parsed.body === null
          ? preview.ignored.body
            ? `null  (ignored: ${JSON.stringify(preview.ignored.body)})`
            : "null"
          : JSON.stringify(parsed.body),
      tone: preview.ignored.body ? "warn" : undefined,
    },
    { label: "headers", value: JSON.stringify(parsed.headers) },
    {
      label: "mistakes",
      value:
        preview.mistakes.length > 0 ? preview.mistakes.join(", ") : "none ✓",
      tone: preview.mistakes.length > 0 ? "warn" : "good",
    },
    {
      label: "last sent",
      value: lastSent
        ? `${lastSent.status} · ${lastSent.path}`
        : "not sent yet — preview only",
    },
  ];

  return (
    <ScenarioShell
      phoneTitle="Build a request"
      wire={wire}
      onReset={reset}
      lesson={{
        title: "Path vs query vs body vs headers",
        why: "Each part of a request has one job. Putting data in the wrong part is a classic bug: ids in the query don't route, filters in a GET body get dropped, secrets in URLs get logged.",
        what: "Path = which resource (identity). Query = how to read a collection (filter, sort, limit). Body = the data to create/update. Headers = metadata about the request (Idempotency-Key, auth, content type).",
        how: "Ask of each field: does it identify the thing (path), shape a list (query), become stored data (body), or describe the request itself (header)? Then place it there — and only there.",
        tip: "Say it as a checklist in interviews: 'identity in the path, filtering/sorting/pagination in the query, payload in the body, idempotency and auth in headers.' Then name what breaks when each is misplaced.",
        bad: "GET /events/bookings?event_id=123   +   body {city: 'San Jose'}",
        good: "GET /events/123/bookings?city=San%20Jose&sort=price&limit=2",
        badWhy:
          "The router matches the path shape /events/{event_id}/bookings, so an id in the query 404s; and GET bodies are ignored or dropped by many servers and proxies, so the filter silently never applies.",
      }}
      state={
        <StatePanel
          title="🧩 Parsed parts — how the server reads it"
          caption="Live preview as you tap the pickers. Send to confirm the same parse on the wire."
          rows={rows}
          badge={{
            label: `→ ${preview.status}`,
            tone:
              preview.status >= 400
                ? "bad"
                : preview.mistakes.length > 0
                  ? "warn"
                  : "good",
          }}
        />
      }
      phone={
        <>
          <ChipRow
            label="1 · Method"
            hint={
              isGet
                ? "Reading a list: query shapes it, no body, no idempotency key needed."
                : "Creating a booking: body carries the data, header carries the retry key."
            }
          >
            {(["GET", "POST"] as const).map((method) => (
              <button
                key={method}
                type="button"
                aria-pressed={config.method === method}
                disabled={wire.busy}
                onClick={() =>
                  update({
                    method,
                    filterInBody:
                      method === "POST" ? false : config.filterInBody,
                  })
                }
                className={chipBtn}
                style={chipStyle(config.method === method)}
              >
                {method} {method === "GET" ? "· list bookings" : "· create booking"}
              </button>
            ))}
          </ChipRow>

          <ChipRow
            label="2 · Path — which event?"
            hint="Identity lives in the path: /events/{event_id}/bookings."
          >
            {[
              { id: "123", name: "Neon Skyline" },
              { id: "124", name: "Harbor Lights" },
            ].map((event) => (
              <button
                key={event.id}
                type="button"
                aria-pressed={config.eventId === event.id}
                disabled={wire.busy}
                onClick={() => update({ eventId: event.id })}
                className={chipBtn}
                style={chipStyle(config.eventId === event.id)}
              >
                /events/{event.id}/…
              </button>
            ))}
          </ChipRow>
          <ToggleRow
            active={config.idInQuery}
            disabled={wire.busy}
            onClick={() => update({ idInQuery: !config.idInQuery })}
          >
            ⚠ Mistake: put the id in the query (?event_id={config.eventId})
            instead of the path
          </ToggleRow>

          <ChipRow
            label="3 · Query — shape the list (GET)"
            hint={
              isGet
                ? `Filter ?city=${FILTER_CITY} is always on; sort and limit ride along.`
                : "Greyed out on POST: creating one booking has no list to sort or limit."
            }
          >
            {(["price", "date"] as const).map((sort) => (
              <button
                key={sort}
                type="button"
                aria-pressed={config.sort === sort}
                disabled={wire.busy || !isGet}
                onClick={() => update({ sort })}
                className={chipBtn}
                style={chipStyle(isGet && config.sort === sort)}
              >
                sort={sort}
              </button>
            ))}
            {[2, 10].map((limit) => (
              <button
                key={limit}
                type="button"
                aria-pressed={config.limit === limit}
                disabled={wire.busy || !isGet}
                onClick={() => update({ limit })}
                className={chipBtn}
                style={chipStyle(isGet && config.limit === limit)}
              >
                limit={limit}
              </button>
            ))}
          </ChipRow>
          <ToggleRow
            active={config.filterInBody}
            disabled={wire.busy || !isGet}
            onClick={() => update({ filterInBody: !config.filterInBody })}
          >
            ⚠ Mistake: move the city filter into a GET body{" "}
            {isGet ? "" : "(switch to GET first)"}
          </ToggleRow>

          <ChipRow
            label="4 · Body — the new booking (POST)"
            hint={
              isGet
                ? "Greyed out on GET: reads carry no body."
                : "Stored data goes in the body, as JSON."
            }
          >
            {["T-1", "T-2"].map((ticketId) => (
              <button
                key={ticketId}
                type="button"
                aria-pressed={config.ticketId === ticketId}
                disabled={wire.busy || isGet}
                onClick={() => update({ ticketId })}
                className={chipBtn}
                style={chipStyle(!isGet && config.ticketId === ticketId)}
              >
                ticket_id={ticketId}
              </button>
            ))}
            {[1, 2, 4].map((qty) => (
              <button
                key={qty}
                type="button"
                aria-pressed={config.qty === qty}
                disabled={wire.busy || isGet}
                onClick={() => update({ qty })}
                className={chipBtn}
                style={chipStyle(!isGet && config.qty === qty)}
              >
                qty={qty}
              </button>
            ))}
          </ChipRow>

          <div className="space-y-1.5">
            <Label>5 · Header — request metadata (POST)</Label>
            <ToggleRow
              active={!isGet && config.includeIdempotencyKey}
              disabled={wire.busy || isGet}
              onClick={() =>
                update({
                  includeIdempotencyKey: !config.includeIdempotencyKey,
                })
              }
            >
              Idempotency-Key: {IDEMPOTENCY_KEY_VALUE}
              {isGet ? " (not needed for a safe GET)" : ""}
            </ToggleRow>
          </div>

          <div className="space-y-1.5">
            <Label>Live preview</Label>
            <p className="rounded-xl bg-black/40 px-3 py-2.5 font-mono text-[13px] leading-relaxed break-all whitespace-pre-wrap text-zinc-100">
              {built.method} {built.path}
              {Object.entries(built.headers)
                .map(([key, value]) => `\n${key}: ${value}`)
                .join("")}
              {built.body ? `\nbody: ${JSON.stringify(built.body)}` : ""}
            </p>
          </div>

          <button
            type="button"
            disabled={wire.busy}
            onClick={send}
            className={primaryBtn}
          >
            Send request →
          </button>
          <Hint>
            Try both mistakes one at a time and watch the parsed-parts panel:
            one 404s, the other silently returns the wrong list.
          </Hint>
        </>
      }
    />
  );
}

// ---------------------------------------------------------------- B3 ---

type PaginationMode = "offset" | "cursor";

function PaginationScenario() {
  const wire = useWire();
  const [mode, setMode] = useState<PaginationMode>("offset");
  const [cityFilter, setCityFilter] = useState(false);
  const [events, setEvents] = useState<PageEvent[]>(seedPageEvents);
  const [seen, setSeen] = useState<PageEvent[]>([]);
  const [nextOffset, setNextOffset] = useState(0);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(true);
  const [started, setStarted] = useState(false);
  const [inserts, setInserts] = useState(0);
  const [note, setNote] = useState<string | null>(null);
  const [resetKey, setResetKey] = useState(0);

  const city = cityFilter ? FILTER_CITY : null;
  const seenIds = seen.map((e) => e.id);
  const dupes = duplicateIds(seenIds);
  const totalMatching = filterEvents(events, city).length;

  function resetList(nextMode: PaginationMode, nextCityFilter: boolean) {
    setMode(nextMode);
    setCityFilter(nextCityFilter);
    setEvents(seedPageEvents());
    setSeen([]);
    setNextOffset(0);
    setNextCursor(null);
    setHasMore(true);
    setStarted(false);
    setInserts(0);
    setNote(
      "List reset to the seed data — a fair A/B needs the same starting list.",
    );
  }

  function reset() {
    resetList(mode, cityFilter);
    setNote(null);
    setResetKey((k) => k + 1);
    wire.resetLog();
  }

  async function loadMore() {
    const cityQuery = city ? `&city=${encodeURIComponent(city)}` : "";
    if (mode === "offset") {
      const page = pageByOffset(events, {
        offset: nextOffset,
        limit: PAGE_SIZE,
        city,
      });
      await wire.fire(
        {
          method: "GET",
          path: `/events?limit=${PAGE_SIZE}&offset=${nextOffset}${cityQuery}`,
        },
        {
          status: 200,
          body: {
            data: page.items.map((e) => ({ id: e.id, name: e.name })),
            next_offset: page.nextOffset,
            has_more: page.hasMore,
          },
          note:
            inserts > 0
              ? `Offset = "skip ${nextOffset}". The insert shifted every position by one, so the boundary item can be served twice — check the list for a duplicate.`
              : `Offset = "skip ${nextOffset}, take ${PAGE_SIZE}". Simple, and fine while the list stands still.`,
        },
      );
      setSeen((prev) => [...prev, ...page.items]);
      setNextOffset(page.nextOffset);
      setHasMore(page.hasMore);
    } else {
      const page = pageByCursor(events, {
        cursor: nextCursor,
        limit: PAGE_SIZE,
        city,
      });
      const cursorQuery = nextCursor ? `&cursor=${nextCursor}` : "";
      await wire.fire(
        {
          method: "GET",
          path: `/events?limit=${PAGE_SIZE}${cursorQuery}${cityQuery}`,
        },
        {
          status: 200,
          body: {
            data: page.items.map((e) => ({ id: e.id, name: e.name })),
            next_cursor: page.nextCursor,
            has_more: page.hasMore,
          },
          note:
            inserts > 0
              ? "Cursor = \"after the last item I saw\". The new event landed above the anchor, so nothing repeats and nothing is skipped."
              : `Cursor = "after this item" — the server hands back next_cursor=${page.nextCursor} to anchor the next page.`,
        },
      );
      setSeen((prev) => [...prev, ...page.items]);
      setNextCursor(page.nextCursor);
      setHasMore(page.hasMore);
    }
    setStarted(true);
    setNote(null);
  }

  async function insertAtTop() {
    const { events: nextEvents, inserted } = insertEventAtTop(
      events,
      inserts + 1,
    );
    await wire.fire(
      {
        method: "POST",
        path: "/events",
        body: { name: inserted.name, city: inserted.city },
      },
      {
        status: 201,
        body: { id: inserted.id, name: inserted.name, city: inserted.city },
        note: `Someone else just added event ${inserted.id} at the top of the list. Now tap Load more in ${mode} mode and watch the boundary.`,
      },
    );
    setEvents(nextEvents);
    setInserts((n) => n + 1);
    setNote(
      `⚡ Event ${inserted.id} inserted at the top. Your seen list did not change — Load more is where ${mode} mode shows its character.`,
    );
  }

  const rows: StateRow[] = [
    { label: "mode", value: mode },
    {
      label: "filter",
      value: city ? `?city=${encodeURIComponent(city)}` : "none (all cities)",
    },
    {
      label: "seen ids",
      value: seenIds.length > 0 ? seenIds.join(", ") : "(nothing loaded)",
    },
    {
      label: "duplicates",
      value:
        dupes.length > 0
          ? `${dupes.length} duplicated id(s): ${dupes.join(", ")}`
          : "0 ✓",
      tone: dupes.length > 0 ? "bad" : "good",
      highlight: dupes.length > 0,
    },
    mode === "offset"
      ? { label: "next_offset", value: String(nextOffset) }
      : {
          label: "next_cursor",
          value: nextCursor ?? "(none yet — first page)",
        },
    {
      label: "server list",
      value: `${totalMatching} matching · head id ${events[0]?.id ?? "—"} · inserts ${inserts}`,
    },
  ];

  // Mark only the repeat occurrences in the phone list.
  const seenCount = new Map<number, number>();
  const repeatFlags = seen.map((event) => {
    const count = (seenCount.get(event.id) ?? 0) + 1;
    seenCount.set(event.id, count);
    return count > 1;
  });

  return (
    <ScenarioShell
      phoneTitle="Event list"
      wire={wire}
      onReset={reset}
      lesson={{
        title: "Pagination: offset vs cursor",
        why: "Lists change while people scroll them. Offset pagination addresses a position ('skip 3'), and positions move when items are inserted — so users see duplicates or miss items entirely.",
        what: "Offset: ?limit=3&offset=3 — simple, supports jump-to-page-N, breaks under inserts. Cursor: ?limit=3&cursor=cur_7 — 'after item 7', an anchor that does not move; no duplicates, no skips, but no random page access.",
        how: "Default to cursor for feeds and infinite scroll (newest-first, append-heavy). Keep offset for admin tables and search results where page numbers matter and the data is fairly static.",
        tip: "Name the failure precisely: 'offset duplicates the boundary item when a row is inserted before the current position; cursor anchors on the last seen id, so inserts above it are invisible until refresh.' Then mention the trade-off: no jump-to-page with cursors.",
        bad: "GET /events?limit=3&offset=3   ← after an insert, serves id 7 twice",
        good: "GET /events?limit=3&cursor=cur_7   ← after id 7, insert or not",
        badWhy:
          "Offset counts from a moving start line. One insert at the top shifts every position by one, so 'skip 3' lands on an item the reader already saw. The cursor names an item, not a position, so the start line cannot move.",
      }}
      state={
        <StatePanel
          title="🗄️ Pagination state"
          caption="Seen ids are what the phone has rendered, in order. Duplicates are counted live."
          rows={rows}
          badge={{
            label:
              dupes.length > 0
                ? `${dupes.length} duplicate!`
                : `${seen.length} seen · 0 dup`,
            tone: dupes.length > 0 ? "bad" : "good",
          }}
        />
      }
      phone={
        <>
          <Predict
            key={resetKey}
            question="In OFFSET mode you load page 1, a new event is inserted at the top, then you Load more. What happens?"
            options={[
              "The last item of page 1 appears again on page 2",
              "The new event appears at the top of page 2",
              "Nothing changes — pages are snapshots",
            ]}
            answerIndex={0}
            explain="Offset means 'skip 3'. The insert shifts every position down one, so skipping 3 lands on the item you already saw last. Try it below, then switch to Cursor and repeat."
          />

          <ChipRow
            label="Mode (switching resets the list)"
            hint="Same seed data both ways, so the insert experiment is a fair A/B."
          >
            {(["offset", "cursor"] as const).map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={mode === m}
                disabled={wire.busy}
                onClick={() => resetList(m, cityFilter)}
                className={chipBtn}
                style={chipStyle(mode === m)}
              >
                {m === "offset" ? "Offset ?offset=N" : "Cursor ?cursor=…"}
              </button>
            ))}
            <button
              type="button"
              aria-pressed={cityFilter}
              disabled={wire.busy}
              onClick={() => resetList(mode, !cityFilter)}
              className={chipBtn}
              style={chipStyle(cityFilter)}
            >
              ?city={FILTER_CITY}
            </button>
          </ChipRow>

          <div className="space-y-1.5">
            <Label>
              Seen so far ({seen.length}
              {city ? ` · ${FILTER_CITY} only` : ""})
            </Label>
            {seen.length === 0 ? (
              <p className="rounded-xl border border-dashed border-white/15 px-3 py-4 text-center text-[13px] text-zinc-400">
                Nothing loaded yet — tap Load first page.
              </p>
            ) : (
              <ol className="space-y-1.5">
                {seen.map((event, index) => (
                  <li
                    key={`${event.id}-${index}`}
                    className="flex min-h-11 items-center gap-2 rounded-xl border px-3 py-2"
                    style={{
                      borderColor: repeatFlags[index]
                        ? "#e57373"
                        : "rgba(255,255,255,0.1)",
                      background: repeatFlags[index]
                        ? "rgba(229,115,115,0.14)"
                        : "rgba(255,255,255,0.04)",
                    }}
                  >
                    <span className="shrink-0 rounded-md bg-white/[0.07] px-1.5 py-0.5 font-mono text-[12px] font-bold text-zinc-200">
                      #{event.id}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-medium text-zinc-100">
                        {event.name}
                      </span>
                      <span className="block text-[12px] text-zinc-400">
                        {event.city}
                      </span>
                    </span>
                    {repeatFlags[index] && (
                      <span className="shrink-0 rounded-md bg-red-500/20 px-1.5 py-0.5 text-[12px] font-bold text-red-200">
                        duplicate!
                      </span>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </div>

          {note && (
            <p className="rounded-xl border border-amber-400/30 bg-amber-500/[0.08] px-3 py-2 text-[13px] leading-relaxed text-amber-100">
              {note}
            </p>
          )}

          <button
            type="button"
            disabled={wire.busy || (started && !hasMore)}
            onClick={loadMore}
            className={primaryBtn}
          >
            {!started
              ? `Load first page (${PAGE_SIZE})`
              : hasMore
                ? `Load more (${PAGE_SIZE} at a time)`
                : "No more events — end of list"}
          </button>
          <button
            type="button"
            disabled={wire.busy || !started}
            onClick={insertAtTop}
            className={ghostBtn}
          >
            ⚡ Someone inserts a new event at the top
          </button>
          <Hint>
            {started
              ? "Experiment: insert at the top, then Load more. Offset repeats the boundary item; cursor does not. Switch mode (list resets) and run the identical steps."
              : "Load the first page first — the insert has to land mid-scroll to break offset paging."}
          </Hint>
        </>
      }
    />
  );
}

// ---------------------------------------------------------------- B4 ---

function IdempotentMethodsScenario() {
  const wire = useWire();
  const [state, setState] = useState(seedIdempotentState);
  const [lastNote, setLastNote] = useState<string | null>(null);
  const [resetKey, setResetKey] = useState(0);

  async function act(
    action: IdempotentAction,
    request: {
      method: string;
      path: string;
      headers?: Record<string, string>;
      body?: Record<string, unknown>;
    },
  ) {
    const result = applyIdempotentAction(state, action);
    await wire.fire(request, result.response);
    setState(result.state);
    setLastNote(result.response.note);
  }

  function reset() {
    setState(seedIdempotentState());
    setLastNote(null);
    setResetKey((k) => k + 1);
    wire.resetLog();
  }

  const hash = bookingHash(state);
  const totalCharges = state.charges.length;
  const rows: StateRow[] = [
    {
      label: `booking ${state.booking.id}`,
      value: `seat=${state.booking.seat} status=${state.booking.status}`,
      tone: state.booking.status === "deleted" ? "warn" : undefined,
    },
    {
      label: "booking state_hash",
      value: `${hash}  (booking only — repeats of GET/PUT/DELETE land here)`,
      highlight: true,
    },
    {
      label: "calls",
      value: `GET ×${state.counts.GET} · PUT ×${state.counts.PUT} · DELETE ×${state.counts.DELETE}`,
    },
    {
      label: "POST /payments",
      value: `no key ×${state.counts.POST_NO_KEY} → ${chargesWithoutKey(state)} charge(s) · with key ×${state.counts.POST_WITH_KEY} → ${chargesWithKey(state)} charge(s)`,
      tone: chargesWithoutKey(state) > 1 ? "bad" : undefined,
    },
    {
      label: "charges total",
      value: `${totalCharges} × $${(PAYMENT_AMOUNT_CENTS / 100).toFixed(2)}`,
      tone: totalCharges > 1 ? "warn" : "good",
    },
  ];

  return (
    <ScenarioShell
      phoneTitle={`Booking ${BOOKING_ID}`}
      wire={wire}
      onReset={reset}
      lesson={{
        title: "Naturally idempotent: GET / PUT / DELETE",
        why: "Networks retry. If a request times out, the client cannot tell whether the server did it — so repeating a call must be safe, or every retry is a gamble.",
        what: "Idempotent = repeating the call lands on the same final state. GET (read), PUT (set full state), and DELETE (make it gone) are naturally idempotent. POST (create/charge) is not — each repeat is a new thing.",
        how: "Design writes as PUT/DELETE where you can. Where POST is unavoidable (payments), add an Idempotency-Key header so the server can recognise a retry and replay the first result.",
        tip: "The DELETE-twice nuance wins points: 'the second DELETE returns 404, but idempotency is about final state, not identical responses — the booking is gone either way.'",
        bad: "POST /payments  (retry after timeout → charged twice)",
        good: "POST /payments + Idempotency-Key: pay-789-1  (retry → replay, 1 charge)",
        badWhy:
          "Without a key the server cannot distinguish a retry from a second purchase, so it must treat both as new charges. GET/PUT/DELETE need no key because their effect converges to one final state no matter how often they run.",
      }}
      state={
        <StatePanel
          caption="Watch state_hash: GET, PUT and DELETE repeats keep landing on the same hash. POST moves the charge count instead."
          rows={rows}
          badge={{
            label: `${totalCharges} charge${totalCharges === 1 ? "" : "s"}`,
            tone: totalCharges > 1 ? "warn" : "good",
          }}
        />
      }
      phone={
        <>
          <Predict
            key={resetKey}
            question="You DELETE the booking, then DELETE it again. What does the second call do?"
            options={[
              "200 again, and the booking is deleted twice",
              "404 — but the booking is still gone, same final state",
              "It resurrects the booking so it can be deleted",
            ]}
            answerIndex={1}
            explain="Idempotent means same final state, not same status code. First DELETE: 200, gone. Second: 404, still gone. Try it in step 4 — then compare POST in step 3."
          />

          <Hint>
            Work top to bottom, tapping each button more than once. The
            counters and the state hash tell the story.
          </Hint>

          <div className="space-y-2">
            <Label>1 · Read it — safe to repeat</Label>
            <button
              type="button"
              disabled={wire.busy}
              onClick={() =>
                act(
                  { kind: "GET" },
                  { method: "GET", path: `/bookings/${BOOKING_ID}` },
                )
              }
              className={ghostBtn}
            >
              GET /bookings/{BOOKING_ID} · tapped ×{state.counts.GET}
            </button>
            <Hint>Tap 3 times: state hash never moves.</Hint>
          </div>

          <div className="space-y-2">
            <Label>2 · Set the seat — converges</Label>
            <button
              type="button"
              disabled={wire.busy}
              onClick={() =>
                act(
                  { kind: "PUT", seat: "A2" },
                  {
                    method: "PUT",
                    path: `/bookings/${BOOKING_ID}`,
                    body: { seat: "A2" },
                  },
                )
              }
              className={ghostBtn}
            >
              PUT /bookings/{BOOKING_ID} {"{seat: 'A2'}"} · tapped ×
              {state.counts.PUT}
            </button>
            <Hint>
              First tap moves A1 → A2. Every repeat sets A2 again: same final
              state, same hash.
            </Hint>
          </div>

          <div className="space-y-2">
            <Label>3 · Charge it — POST needs a key</Label>
            <button
              type="button"
              disabled={wire.busy}
              onClick={() =>
                act(
                  { kind: "POST_PAYMENT", withKey: false },
                  {
                    method: "POST",
                    path: "/payments",
                    body: {
                      booking_id: BOOKING_ID,
                      amount_cents: PAYMENT_AMOUNT_CENTS,
                    },
                  },
                )
              }
              className={ghostBtn}
            >
              POST /payments (no key) · tapped ×{state.counts.POST_NO_KEY} →{" "}
              {chargesWithoutKey(state)} charge(s)
            </button>
            <button
              type="button"
              disabled={wire.busy}
              onClick={() =>
                act(
                  { kind: "POST_PAYMENT", withKey: true },
                  {
                    method: "POST",
                    path: "/payments",
                    headers: { "Idempotency-Key": PAYMENT_KEY },
                    body: {
                      booking_id: BOOKING_ID,
                      amount_cents: PAYMENT_AMOUNT_CENTS,
                    },
                  },
                )
              }
              className={primaryBtn}
            >
              POST /payments + Idempotency-Key · tapped ×
              {state.counts.POST_WITH_KEY} → {chargesWithKey(state)} charge(s)
            </button>
            <Hint>
              Tap each twice: no key = 2 charges, with key = 1 charge and a
              replay. Do this before DELETE — a deleted booking cannot be
              paid for (409).
            </Hint>
          </div>

          <div className="space-y-2">
            <Label>4 · Delete it — gone stays gone</Label>
            <button
              type="button"
              disabled={wire.busy}
              onClick={() =>
                act(
                  { kind: "DELETE" },
                  { method: "DELETE", path: `/bookings/${BOOKING_ID}` },
                )
              }
              className={ghostBtn}
            >
              DELETE /bookings/{BOOKING_ID} · tapped ×{state.counts.DELETE}
            </button>
            <Hint>
              First tap 200, second 404 — but the hash after both is
              identical. Reset to run it again.
            </Hint>
          </div>

          {lastNote && (
            <p className="rounded-xl border border-violet-400/30 bg-violet-500/10 px-3 py-2 text-[13px] leading-relaxed text-violet-100">
              {lastNote}
            </p>
          )}
        </>
      }
    />
  );
}

// ------------------------------------------------------------ export ---

export const scenariosB: ScenarioDef[] = [
  {
    id: "resources",
    title: "Resources, not actions",
    section: "07 · Principle 1",
    blurb:
      "Rewrite four verb endpoints (/bookTicket, /processPayment…) as resource + method, against a router that 404s and 405s the traps.",
    Component: ResourcesScenario,
  },
  {
    id: "request-parts",
    title: "Path vs query vs body",
    section: "04 · REST resources",
    blurb:
      "Build a request part by part — path, query, body, headers — then break it two ways and watch how the server parses each mistake.",
    Component: RequestPartsScenario,
  },
  {
    id: "pagination",
    title: "Pagination: offset vs cursor",
    section: "11 · Pagination",
    blurb:
      "Scroll an event list, insert a new event at the top mid-scroll, and see offset duplicate the boundary item while cursor stays stable.",
    Component: PaginationScenario,
  },
  {
    id: "idempotent-methods",
    title: "Naturally idempotent: GET/PUT/DELETE",
    section: "10 · Principle 5",
    blurb:
      "Repeat GET, PUT and DELETE against one booking and watch the state hash converge — then see why POST payments need an Idempotency-Key.",
    Component: IdempotentMethodsScenario,
  },
];
