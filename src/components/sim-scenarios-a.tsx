"use client";

// Group A API-design simulators: API types, gRPC, GraphQL, real-time.
// All numbers come from the pure lib in @/lib/api-design/scenarios-a;
// this file only renders the phone and fires calls through useWire.

import { useState } from "react";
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
} from "@/components/sim-chrome";
import {
  GRAPHQL_FIELDS,
  INITIAL_SEATS,
  NEEDED_FIELDS,
  SCREEN,
  applySaleToClient,
  checkProtoCompat,
  clientProtoFields,
  graphqlFieldResponse,
  graphqlQuery,
  isStale,
  planApiTypes,
  planEventVenues,
  planStreams,
  pollSeats,
  protoSnippet,
  sellSeat,
  SERVER_PROTO_FIELDS,
  type ApiStyle,
  type RealtimeMode,
  type SeatState,
  type StreamPlan,
} from "@/lib/api-design/scenarios-a";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function Label({ children }: { children: string }) {
  return (
    <p className="font-mono text-[12px] font-semibold tracking-[0.14em] text-zinc-400 uppercase">
      {children}
    </p>
  );
}

// ------------------------------------------------------------------ A1
const STYLE_LABEL: Record<ApiStyle, string> = {
  rest: "REST",
  rpc: "RPC",
  graphql: "GraphQL",
};

function ApiTypesScenario() {
  const wire = useWire();
  const [running, setRunning] = useState<ApiStyle | null>(null);
  const [shown, setShown] = useState(false);
  const [results, setResults] = useState<
    Partial<Record<ApiStyle, { calls: number; bytes: number; over: number }>>
  >({});

  async function run(style: ApiStyle) {
    if (running) return;
    setRunning(style);
    const plan = planApiTypes(style);
    for (const call of plan.calls) {
      await wire.fire(
        { method: call.method, path: call.path, ...(call.requestBody !== undefined ? { body: call.requestBody } : {}) },
        { status: call.status, body: call.responseBody, note: call.note },
      );
    }
    setResults((prev) => ({
      ...prev,
      [style]: {
        calls: plan.calls.length,
        bytes: plan.totalBytes,
        over: plan.overFetchFields.length,
      },
    }));
    setShown(true);
    setRunning(null);
  }

  const row = (style: ApiStyle) => {
    const r = results[style];
    return {
      label: STYLE_LABEL[style],
      value: r
        ? `${r.calls} call${r.calls > 1 ? "s" : ""} · ${r.bytes} bytes · ${r.over} over-fetched fields`
        : "not run yet",
      tone: r ? (r.over > 0 ? ("warn" as const) : ("good" as const)) : undefined,
    };
  };

  return (
    <ScenarioShell
      phoneTitle="Event screen"
      wire={wire}
      onReset={() => {
        setResults({});
        setShown(false);
        setRunning(null);
        wire.resetLog();
      }}
      lesson={{
        title: "Same screen, three API styles",
        why: "A screen rarely maps 1:1 to one resource. The style decides who does the joining — client, server procedure, or query engine — and how much unused data crosses the wire.",
        what: "REST: resources + verbs, client stitches calls together. RPC: call a named procedure shaped for the use case. GraphQL: client declares exact fields in one query.",
        how: "Run all three above and compare calls, bytes, over-fetched fields. REST wins on caching/standard HTTP; RPC on tight internal contracts; GraphQL when many clients need different shapes of the same graph.",
        tip: "Don't say 'GraphQL is better than REST.' Say what varies: number of clients, shape variety, caching needs, team ownership — then pick.",
        bad: "GET /events/123 → /venues/9 → /me/bookings (waterfall)",
        good: "POST /graphql { event { name venue { name } } }",
        badWhy: "Three sequential round trips, each waiting on the last, plus fields nobody renders. On mobile latency, the waterfall is the cost.",
      }}
      state={
        <StatePanel
          caption="Measured from the actual fake payloads — run each style to fill its row."
          badge={{
            label: `${Object.keys(results).length}/3 styles run`,
            tone: Object.keys(results).length === 3 ? "good" : "warn",
          }}
          rows={[
            { label: "screen needs", value: NEEDED_FIELDS.join(", ") },
            row("rest"),
            row("rpc"),
            row("graphql"),
          ]}
        />
      }
      phone={
        <>
          <p className="text-[14px] leading-relaxed text-zinc-300">
            One action: <strong className="text-zinc-50">show event + venue + my
            booking status</strong>. Try it three ways and watch the wire.
          </p>
          <Predict
            question="Which style makes the fewest calls for this screen?"
            options={[
              "REST — one resource per call",
              "RPC — one procedure call",
              "GraphQL — one query",
              "RPC and GraphQL tie at 1 call",
            ]}
            answerIndex={3}
            explain="Both collapse the screen into a single round trip. They differ in who defines the shape: RPC's server-side procedure vs GraphQL's client-side field selection."
          />
          {(Object.keys(STYLE_LABEL) as ApiStyle[]).map((style) => (
            <button
              key={style}
              type="button"
              disabled={running !== null}
              onClick={() => run(style)}
              className={style === "rest" ? primaryBtn : ghostBtn}
            >
              {running === style
                ? `Running ${STYLE_LABEL[style]}…`
                : style === "rpc"
                  ? "Run as RPC — getEventScreen()"
                  : `Run as ${STYLE_LABEL[style]}`}
            </button>
          ))}
          {shown && (
            <div className="rounded-xl border border-white/10 bg-black/40 p-3">
              <p className="text-[16px] font-bold text-zinc-50">{SCREEN.eventName}</p>
              <p className="mt-1 text-[14px] text-zinc-300">
                {SCREEN.eventDate} · {SCREEN.venueName}
              </p>
              <p className="mt-1 text-[14px] text-emerald-300">
                ✓ Booking {SCREEN.bookingStatus}
              </p>
              <p className="mt-2 text-[13px] text-zinc-400">
                Same screen every time — only the calls and bytes behind it change.
              </p>
            </div>
          )}
        </>
      }
    />
  );
}

// ------------------------------------------------------------------ A2
function GrpcScenario() {
  const wire = useWire();
  const [mismatch, setMismatch] = useState(false);
  const [lastCall, setLastCall] = useState<string>("not called yet");
  const [transport, setTransport] = useState<StreamPlan | null>(null);
  const [running, setRunning] = useState(false);

  async function callGrpc() {
    if (running) return;
    setRunning(true);
    const compat = checkProtoCompat(clientProtoFields(mismatch), SERVER_PROTO_FIELDS);
    await wire.fire(
      {
        method: "RPC",
        path: "EventService/GetEventScreen",
        headers: { "content-type": "application/grpc" },
        body: mismatch
          ? { eventId: 123, user_id: 42 }
          : { event_id: 123, user_id: 42 },
      },
      compat.ok
        ? {
            status: 200,
            body: {
              event_name: SCREEN.eventName,
              venue_name: SCREEN.venueName,
              booking_status: SCREEN.bookingStatus,
            },
            note: "Client and server share the same .proto contract — generated stubs agree on every field, so the call just works.",
          }
        : {
            status: compat.status,
            body: { error: compat.error, code: "INVALID_ARGUMENT" },
            note: "The client renamed event_id to eventId; the strict gateway rejects the unknown field name. (Binary protobuf keys on field numbers, so a pure rename is wire-safe there — renumbering/retyping is the real break.)",
          },
    );
    setLastCall(compat.ok ? "200 OK" : `400 — ${compat.error}`);
    setRunning(false);
  }

  async function runTransport(kind: "http1" | "http2") {
    if (running) return;
    setRunning(true);
    const plan = planStreams(kind);
    if (kind === "http1") {
      for (const s of plan.streams) {
        await wire.fire(
          { method: "GET", path: s.path, headers: { protocol: "HTTP/1.1" } },
          {
            status: 200,
            body: { path: s.path, finish_ms: s.finishMs },
            note: `HTTP/1.1 sequential: this request waited for the previous one. Done at ${s.finishMs}ms simulated.`,
          },
        );
      }
    } else {
      for (const s of plan.streams) {
        await sleep(160);
        wire.push(
          {
            method: "GET",
            path: `${s.path} · stream ${s.id}`,
            headers: { protocol: "HTTP/2", connection: "1 (multiplexed)" },
          },
          {
            status: 200,
            body: { stream: s.id, finish_ms: s.finishMs },
            note: `Stream ${s.id} shared the ONE connection — frames from all 4 streams interleave, so they finish together (~${s.finishMs}ms).`,
          },
        );
      }
    }
    setTransport(plan);
    setRunning(false);
  }

  return (
    <ScenarioShell
      phoneTitle="gRPC client"
      wire={wire}
      onReset={() => {
        setMismatch(false);
        setLastCall("not called yet");
        setTransport(null);
        setRunning(false);
        wire.resetLog();
      }}
      lesson={{
        title: "gRPC = .proto contract + HTTP/2",
        why: "Service-to-service calls need a contract both sides compile against, and many small calls shouldn't pay a connection + handshake each.",
        what: ".proto defines services/messages; codegen makes typed stubs. HTTP/2 multiplexes many streams over one connection with header compression.",
        how: "Break the contract above, then race 4 requests both ways. Caveat: HTTP/2 still rides one TCP connection — one lost packet stalls ALL streams (TCP head-of-line blocking). HTTP/3/QUIC moves streams onto UDP to fix that.",
        tip: "Name the caveat unprompted: 'multiplexing removes HTTP-level head-of-line blocking, not TCP-level — that's what QUIC addresses.'",
        bad: "rename field 1 on client only, ship it",
        good: "add new field = 3; keep old numbers forever",
        badWhy: "Contracts evolve by adding fields with new numbers. Renaming/renumbering breaks peers that still speak the old schema.",
      }}
      state={
        <StatePanel
          caption="Contract state + last transport race (simulated times)."
          badge={{
            label: transport
              ? `${transport.transport === "http2" ? "HTTP/2" : "HTTP/1.1"} · ${transport.totalMs}ms`
              : "no race yet",
            tone: transport?.transport === "http2" ? "good" : "warn",
          }}
          rows={[
            {
              label: "client field 1",
              value: mismatch ? "eventId (renamed)" : "event_id",
              tone: mismatch ? "bad" : "good",
            },
            { label: "server field 1", value: "event_id" },
            {
              label: "last RPC",
              value: lastCall,
              tone: lastCall.startsWith("200") ? "good" : lastCall.startsWith("400") ? "bad" : undefined,
            },
            {
              label: "transport",
              value: transport
                ? `${transport.transport === "http2" ? "HTTP/2 multiplexed" : "HTTP/1.1 sequential"} · ${transport.connections} connection · ${transport.handshakes} handshake · ${transport.totalMs}ms total`
                : "not run yet",
            },
            {
              label: "streams",
              value: transport
                ? transport.streams.map((s) => `#${s.id}@${s.finishMs}ms`).join("  ")
                : "—",
            },
          ]}
        />
      }
      phone={
        <>
          <Label>The contract (.proto)</Label>
          <pre className="overflow-x-auto rounded-xl bg-black/40 p-3 font-mono text-[12px] leading-relaxed whitespace-pre-wrap break-all text-zinc-100">
            {protoSnippet(mismatch)}
          </pre>
          <div className="grid grid-cols-2 gap-2" role="group" aria-label="Proto version">
            <button
              type="button"
              aria-pressed={!mismatch}
              onClick={() => setMismatch(false)}
              className={chipBtn}
              style={chipStyle(!mismatch)}
            >
              Client matches
            </button>
            <button
              type="button"
              aria-pressed={mismatch}
              onClick={() => setMismatch(true)}
              className={chipBtn}
              style={chipStyle(mismatch)}
            >
              Client renamed field
            </button>
          </div>
          <button type="button" disabled={running} onClick={callGrpc} className={primaryBtn}>
            Call GetEventScreen()
          </button>
          <Label>4 requests: sequential vs multiplexed</Label>
          <button
            type="button"
            disabled={running}
            onClick={() => runTransport("http1")}
            className={ghostBtn}
          >
            HTTP/1.1 — 4 sequential requests
          </button>
          <button
            type="button"
            disabled={running}
            onClick={() => runTransport("http2")}
            className={ghostBtn}
          >
            HTTP/2 — 4 streams, 1 connection
          </button>
        </>
      }
    />
  );
}

// ------------------------------------------------------------------ A3
function GraphqlScenario() {
  const wire = useWire();
  const [picked, setPicked] = useState<string[]>(["name", "date", "venue"]);
  const [lastBytes, setLastBytes] = useState<{ bytes: number; full: number } | null>(null);
  const [shownFields, setShownFields] = useState<string[]>([]);
  const [dataLoader, setDataLoader] = useState(false);
  const [rows, setRows] = useState<{ event: string; venue: string }[]>([]);
  const [listCalls, setListCalls] = useState<number | null>(null);
  const [running, setRunning] = useState(false);

  function toggleField(field: string) {
    setPicked((prev) =>
      prev.includes(field) ? prev.filter((f) => f !== field) : [...prev, field],
    );
  }

  async function runQuery() {
    if (running || picked.length === 0) return;
    setRunning(true);
    const res = graphqlFieldResponse(picked);
    await wire.fire(
      { method: "POST", path: "/graphql", body: { query: res.query } },
      {
        status: 200,
        body: res.body,
        note: `Response carries ONLY the ${picked.length} picked field(s): ${res.bytes} bytes on the wire vs ${res.fullBytes} for the full record. Unpick fields and watch it shrink.`,
      },
    );
    setLastBytes({ bytes: res.bytes, full: res.fullBytes });
    setShownFields(GRAPHQL_FIELDS.filter((f) => picked.includes(f)));
    setRunning(false);
  }

  async function loadEvents() {
    if (running) return;
    setRunning(true);
    const plan = planEventVenues(dataLoader);
    for (const call of plan.calls) {
      await wire.fire(
        { method: call.method, path: call.path, ...(call.requestBody !== undefined ? { body: call.requestBody } : {}) },
        { status: call.status, body: call.responseBody, note: call.note },
      );
    }
    setRows(plan.rows);
    setListCalls(plan.totalCalls);
    setRunning(false);
  }

  return (
    <ScenarioShell
      phoneTitle="GraphQL explorer"
      wire={wire}
      onReset={() => {
        setPicked(["name", "date", "venue"]);
        setLastBytes(null);
        setShownFields([]);
        setDataLoader(false);
        setRows([]);
        setListCalls(null);
        setRunning(false);
        wire.resetLog();
      }}
      lesson={{
        title: "GraphQL: pick fields, then batch resolvers",
        why: "Clients know what they render; servers shouldn't guess. But per-item resolvers quietly turn one query into N+1 backend calls.",
        what: "Field selection kills over-fetching. DataLoader collects resolver keys within a tick, dedupes, and batches them into one lookup.",
        how: "Pick fields and run; then load the 5-event list with DataLoader off (count the wire calls) and on. Same rows, 6 calls vs 2.",
        tip: "Say 'N+1' and 'DataLoader batching + caching per request' in the same breath — naming the fix is the senior signal.",
        bad: "events.map(e => db.venue(e.venue_id)) // 5 queries",
        good: "loader.loadMany(ids) // 1 batched query",
        badWhy: "Each resolver firing its own query multiplies load by list size — invisible in the schema, brutal in production.",
      }}
      state={
        <StatePanel
          caption="Query cost + the N+1 counter."
          badge={{
            label:
              listCalls === null
                ? "list not loaded"
                : `${listCalls} calls${listCalls > 2 ? " — N+1!" : " — batched"}`,
            tone: listCalls === null ? "warn" : listCalls > 2 ? "bad" : "good",
          }}
          rows={[
            { label: "picked fields", value: picked.length ? picked.join(", ") : "(none)" },
            {
              label: "last query",
              value: lastBytes
                ? `${lastBytes.bytes} bytes (full record ${lastBytes.full})`
                : "not run yet",
              tone: lastBytes ? "good" : undefined,
            },
            { label: "DataLoader", value: dataLoader ? "on — batch + dedupe" : "off — naive resolvers" },
            {
              label: "list load",
              value:
                listCalls === null
                  ? "not run yet"
                  : `1 events query + ${listCalls - 1} venue call(s) = ${listCalls}`,
              tone: listCalls === null ? undefined : listCalls > 2 ? "bad" : "good",
            },
          ]}
        />
      }
      phone={
        <>
          <Label>Pick fields for one event</Label>
          <div className="grid grid-cols-2 gap-2">
            {GRAPHQL_FIELDS.map((field) => (
              <label
                key={field}
                className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 font-mono text-[14px] text-zinc-100"
              >
                <input
                  type="checkbox"
                  checked={picked.includes(field)}
                  onChange={() => toggleField(field)}
                  className="size-5 shrink-0 accent-violet-500"
                />
                <span className="min-w-0 truncate">{field}</span>
              </label>
            ))}
          </div>
          <pre className="overflow-x-auto rounded-xl bg-black/40 p-3 font-mono text-[12px] whitespace-pre-wrap break-all text-zinc-100">
            {picked.length ? graphqlQuery(picked) : "{ event(id: 123) { …pick a field } }"}
          </pre>
          <button
            type="button"
            disabled={running || picked.length === 0}
            onClick={runQuery}
            className={primaryBtn}
          >
            Run query (1 call)
          </button>
          {shownFields.length > 0 && (
            <p className="text-[13px] text-zinc-300">
              Response fields:{" "}
              <span className="font-mono break-all text-emerald-300">
                {shownFields.join(", ")}
              </span>
            </p>
          )}
          <Label>Now list 5 events + venue names</Label>
          <Predict
            question="DataLoader off: how many backend calls to list 5 events with venues?"
            options={["1 — it's one GraphQL query", "5 — one per event", "6 — 1 + 5 venue lookups", "10 — two per event"]}
            answerIndex={2}
            explain="One query for the events, then each event's venue resolver fires its own lookup: 1 + N. That's the N+1 problem."
          />
          <div className="grid grid-cols-2 gap-2" role="group" aria-label="DataLoader">
            <button
              type="button"
              aria-pressed={!dataLoader}
              onClick={() => setDataLoader(false)}
              className={chipBtn}
              style={chipStyle(!dataLoader)}
            >
              DataLoader off
            </button>
            <button
              type="button"
              aria-pressed={dataLoader}
              onClick={() => setDataLoader(true)}
              className={chipBtn}
              style={chipStyle(dataLoader)}
            >
              DataLoader on
            </button>
          </div>
          <button type="button" disabled={running} onClick={loadEvents} className={ghostBtn}>
            Load 5 events + venues
          </button>
          {rows.length > 0 && (
            <ul className="space-y-1.5">
              {rows.map((r) => (
                <li
                  key={r.event}
                  className="rounded-lg bg-white/[0.04] px-3 py-2 text-[14px] text-zinc-100"
                >
                  {r.event} <span className="text-zinc-400">→ {r.venue}</span>
                </li>
              ))}
            </ul>
          )}
        </>
      }
    />
  );
}

// ------------------------------------------------------------------ A4
const MODE_LABEL: Record<RealtimeMode, string> = {
  polling: "Polling",
  sse: "SSE",
  websocket: "WebSocket",
};

function RealtimeScenario() {
  const wire = useWire();
  const [mode, setMode] = useState<RealtimeMode>("polling");
  const [server, setServer] = useState<SeatState>({ ...INITIAL_SEATS });
  const [client, setClient] = useState<SeatState>({ ...INITIAL_SEATS });
  const [calls, setCalls] = useState(0);
  const [wasted, setWasted] = useState(0);
  const [pushes, setPushes] = useState(0);
  const [held, setHeld] = useState(0);
  const stale = isStale(client, server);

  function switchMode(next: RealtimeMode) {
    if (next === mode) return;
    setMode(next);
    if (next === "sse") {
      wire.push(
        { method: "GET", path: "/events/123/seats/stream", headers: { accept: "text/event-stream" } },
        {
          status: 200,
          body: { snapshot: { ...server } },
          note: "One long-lived GET. Server sends a snapshot, then pushes an event whenever a seat sells. Client can't send on this channel.",
        },
      );
      setCalls((c) => c + 1);
      setClient({ ...server });
    } else if (next === "websocket") {
      wire.push(
        { method: "WS", path: "/ws?event=123", headers: { upgrade: "websocket" } },
        {
          status: 200,
          body: { snapshot: { ...server } },
          note: "Upgrade handshake done — now one full-duplex connection: server pushes sales, client can send messages back on the same socket.",
        },
      );
      setCalls((c) => c + 1);
      setClient({ ...server });
    }
  }

  function buySeat() {
    if (server.available <= 0) return;
    const next = sellSeat(server);
    setServer(next);
    const applied = applySaleToClient(mode, client, next);
    if (applied.pushed) {
      wire.push(
        mode === "sse"
          ? { method: "SSE", path: "/events/123/seats/stream", body: `event: seat_sold\ndata: ${JSON.stringify(next)}` }
          : { method: "WS", path: "← seat_sold message", body: { type: "seat_sold", ...next } },
        {
          status: 200,
          body: { available: next.available, version: next.version },
          note: "Server pushed the sale the instant it happened — phone updated with no request from the client.",
        },
      );
      setPushes((p) => p + 1);
      setClient(applied.client);
    }
    // Polling: nothing on the wire, phone silently goes stale.
  }

  async function pollNow() {
    if (mode !== "polling" || wire.busy) return;
    const result = pollSeats(server, client);
    await wire.fire(
      { method: "GET", path: "/events/123/seats" },
      {
        status: 200,
        body: { available: server.available, version: server.version, changed: result.changed },
        note: result.changed
          ? "Poll found a change — phone finally catches up to server truth."
          : "Poll learned nothing: same version as last time. That wasted call is polling's steady-state cost.",
      },
    );
    setClient(result.client);
    setCalls((c) => c + 1);
    if (result.wasted) setWasted((w) => w + 1);
  }

  function holdSeat() {
    if (mode !== "websocket") return;
    wire.push(
      { method: "WS", path: "→ hold_seat message", body: { type: "hold_seat", seat: "A12" } },
      {
        status: 200,
        body: { held: true, seat: "A12", expires_in_s: 120 },
        note: "Client→server on the SAME socket, ack came back on it too. SSE can't do this — it would need a separate POST.",
      },
    );
    setCalls((c) => c + 1);
    setHeld((h) => h + 1);
  }

  return (
    <ScenarioShell
      phoneTitle="Live seats"
      wire={wire}
      onReset={() => {
        setMode("polling");
        setServer({ ...INITIAL_SEATS });
        setClient({ ...INITIAL_SEATS });
        setCalls(0);
        setWasted(0);
        setPushes(0);
        setHeld(0);
        wire.resetLog();
      }}
      lesson={{
        title: "Polling vs SSE vs WebSocket",
        why: "Seat maps go stale. How fresh must the phone be, and who pays for that freshness — client requests, or a held-open connection?",
        what: "Polling: client asks on a timer, most answers are 'no change'. SSE: one GET stream, server→client pushes only. WebSocket: full-duplex, both sides send anytime.",
        how: "Sell seats in polling mode and watch the stale badge; then switch to SSE/WebSocket and sell again. Need client→server messages too (hold seat, chat, typing)? WebSocket. One-way feed? SSE is simpler and auto-reconnects.",
        tip: "Frame it as direction + freshness + connection cost. 'Real-time' alone doesn't justify WebSockets.",
        bad: "setInterval(fetchSeats, 1000) for every viewer",
        good: "GET /seats/stream (SSE) + POST /holds",
        badWhy: "A thousand viewers polling every second is a thousand mostly-wasted requests per second — you built your own DDoS.",
      }}
      state={
        <StatePanel
          caption="Server truth vs what the phone believes."
          badge={{
            label: stale ? `STALE — ${server.version - client.version} version(s) behind` : "phone is fresh",
            tone: stale ? "bad" : "good",
          }}
          rows={[
            { label: "mode", value: MODE_LABEL[mode] },
            { label: "server", value: `${server.available} available · version ${server.version}` },
            {
              label: "phone",
              value: `${client.available} available · version ${client.version}`,
              tone: stale ? "bad" : "good",
              highlight: stale,
            },
            { label: "client calls/messages", value: String(calls) },
            {
              label: "wasted polls",
              value: String(wasted),
              tone: wasted > 0 ? "warn" : undefined,
            },
            { label: "server pushes received", value: String(pushes) },
            { label: "seats held via WS", value: String(held) },
          ]}
        />
      }
      phone={
        <>
          <div className="grid grid-cols-3 gap-2" role="group" aria-label="Real-time mode">
            {(Object.keys(MODE_LABEL) as RealtimeMode[]).map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={mode === m}
                onClick={() => switchMode(m)}
                className={chipBtn}
                style={chipStyle(mode === m)}
              >
                {MODE_LABEL[m]}
              </button>
            ))}
          </div>
          <div className="rounded-xl border border-white/10 bg-black/40 p-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="text-[16px] font-bold text-zinc-50">
                {client.available} seats left
              </p>
              {stale ? (
                <p className="rounded-lg bg-red-500/15 px-2 py-1 font-mono text-[12px] font-bold text-red-300">
                  STALE — server has {server.available}
                </p>
              ) : (
                <p className="rounded-lg bg-emerald-500/15 px-2 py-1 font-mono text-[12px] font-bold text-emerald-300">
                  LIVE
                </p>
              )}
            </div>
            <div className="mt-3 grid grid-cols-6 gap-1.5" aria-hidden>
              {Array.from({ length: INITIAL_SEATS.available }, (_, i) => (
                <div
                  key={i}
                  className="flex h-9 items-center justify-center rounded-lg font-mono text-[12px] font-semibold"
                  style={{
                    background:
                      i < client.available
                        ? "rgba(139,92,246,0.35)"
                        : "rgba(255,255,255,0.06)",
                    color: i < client.available ? "#ede9fe" : "#71717a",
                  }}
                >
                  {i < client.available ? `A${i + 1}` : "✕"}
                </div>
              ))}
            </div>
          </div>
          <button
            type="button"
            disabled={server.available <= 0}
            onClick={buySeat}
            className={primaryBtn}
          >
            {server.available <= 0 ? "Sold out on the server" : "Someone buys a seat"}
          </button>
          <button
            type="button"
            disabled={mode !== "polling" || wire.busy}
            onClick={pollNow}
            className={ghostBtn}
          >
            {mode === "polling" ? "Poll now (GET seats)" : "Poll now — polling mode only"}
          </button>
          <button
            type="button"
            disabled={mode !== "websocket"}
            onClick={holdSeat}
            className={ghostBtn}
          >
            {mode === "websocket"
              ? "Hold seat A12 (send WS message)"
              : "Hold seat — WebSocket mode only"}
          </button>
          <p className="text-[13px] leading-relaxed text-zinc-400">
            Try: sell 2 seats while polling (phone goes stale), poll to catch up,
            poll again (wasted), then switch to SSE or WebSocket and sell more.
          </p>
        </>
      }
    />
  );
}

export const scenariosA: ScenarioDef[] = [
  {
    id: "api-types",
    title: "API types: REST vs RPC vs GraphQL",
    section: "00 · API Types",
    blurb: "One screen, three styles — count the calls, bytes, and over-fetched fields.",
    Component: ApiTypesScenario,
  },
  {
    id: "grpc",
    title: "gRPC: .proto contract + HTTP/2",
    section: "01-03 · RPC vs REST, .proto, HTTP/2",
    blurb: "Break the .proto contract, then race sequential HTTP/1.1 against multiplexed streams.",
    Component: GrpcScenario,
  },
  {
    id: "graphql",
    title: "GraphQL: fields + N+1",
    section: "06 · GraphQL",
    blurb: "Pick exact fields to shrink the payload, then watch N+1 explode — and DataLoader fix it.",
    Component: GraphqlScenario,
  },
  {
    id: "realtime",
    title: "Real-time: polling vs SSE vs WebSocket",
    section: "15 · Real-time updates",
    blurb: "Sell seats under each mode and watch staleness, wasted polls, and instant pushes.",
    Component: RealtimeScenario,
  },
];
