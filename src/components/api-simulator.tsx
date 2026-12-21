"use client";

// API Design simulator: a real tappable phone UI wired to a fake
// in-browser backend (src/lib/api-design/simulator.ts).
//
// Every tap fires a fake network call with a visible lifecycle —
// request line, in-flight spinner, status + JSON — and the fake DB
// panel shows exactly which rows changed. That state change is the
// lesson: GETs only read; the POST creates a booking row, flips the
// ticket, and charges once; a retry with the same Idempotency-Key
// replays instead of charging again.
//
// Structure for future concept simulators (rate limit, pagination):
// PhonePanel / WirePanel / DbPanel / LessonPanel are separate
// components over the shared SimRequest/SimResponse shapes, so the
// next simulator swaps the phone screens + seed, not the chrome.

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  chargeCount,
  formatCents,
  handleRequest,
  seedDb,
  type SimBooking,
  type SimDb,
  type SimEvent,
  type SimRequest,
  type SimResponse,
  type SimTicket,
  type SimVenue,
} from "@/lib/api-design/simulator";

const LATENCY_MS = 550;

type Screen = "events" | "detail" | "venue" | "seats" | "confirmation";

type LogEntry = {
  id: number;
  request: SimRequest;
  state: "pending" | "done";
  response?: SimResponse;
};

type Lesson = {
  title: string;
  why: string;
  what: string;
  how: string;
  tip: string;
  bad: string;
  good: string;
  badWhy: string;
};

const LESSONS: Record<Screen, Lesson> = {
  events: {
    title: "Home screen = GET the collection",
    why: "The phone needs the list before it can draw anything.",
    what: "GET /events returns every event as JSON. Plural noun, no verb in the URL.",
    how: "Tap an event — the next screen asks for just that one resource.",
    tip: "“The URL names the thing; the method is the verb.”",
    bad: "GET /getAllEvents",
    good: "GET /events",
    badWhy: "The verb is already in GET. /getAllEvents repeats it and breaks the pattern every other endpoint follows.",
  },
  detail: {
    title: "Detail screen = GET one resource",
    why: "The list was a summary; the detail screen needs the full record.",
    what: "GET /events/123 returns one event — including venue_id, the pointer to the next resource.",
    how: "Follow the pointer: View venue fires GET /venues/9. The API graph is walked one id at a time.",
    tip: "“Ids in responses are how clients discover the next URL.”",
    bad: "GET /getEvent?id=123",
    good: "GET /events/123",
    badWhy: "Identity belongs in the path (/events/123 is an address); query strings are for filtering and options.",
  },
  venue: {
    title: "Related resource, own address",
    why: "Many events share one venue; copying its name into every event would go stale.",
    what: "GET /venues/9 reads the venue row directly. One source of truth.",
    how: "Back uses the cached event — no call. Notice the wire log does not grow.",
    tip: "“Normalize resources like tables; link with ids, don't duplicate.”",
    bad: "GET /events/123/venueName",
    good: "GET /venues/9",
    badWhy: "A field is not a resource. The venue has its own id and lifecycle, so it gets its own URL.",
  },
  seats: {
    title: "Children live under their parent",
    why: "Tickets only make sense inside one event.",
    what: "GET /events/123/tickets lists that event's seats. A3 is already booked — tap it and watch the 409.",
    how: "Pick an available seat, then Buy. The POST creates a booking under the event.",
    tip: "“Read the path as a place: /events/123/tickets is a shelf inside event 123.”",
    bad: "GET /getTicketsForEvent?event=123",
    good: "GET /events/123/tickets",
    badWhy: "Nesting shows ownership in the URL itself, and the same shape works for POST creating a child.",
  },
  confirmation: {
    title: "POST created it; the key protects the retry",
    why: "Networks drop responses. If the phone retries a purchase blindly, you get charged twice.",
    what: "POST /events/123/bookings returned 201 + booking 789. Retry with the same Idempotency-Key replays the stored result — charges stay 1.",
    how: "Try both retries and watch the bookings table and charge count. New key = new purchase = second charge.",
    tip: "“One key per purchase attempt, generated on tap — retries reuse it, new purchases mint a new one.”",
    bad: "POST /bookTicket",
    good: "POST /events/123/bookings",
    badWhy: "bookTicket is an action, not a thing. POST /bookings creates a resource you can GET, retry, and reference by id.",
  },
};

function statusColor(status: number): string {
  if (status < 300) return "#66bb6a";
  if (status < 500) return "#ffb74d";
  return "#e57373";
}

const panelClass =
  "rounded-2xl border border-white/10 bg-white/[0.03] p-4 min-w-0";
const panelTitleClass =
  "font-mono text-[12px] font-semibold tracking-[0.18em] text-violet-300 uppercase";
const primaryBtn =
  "flex min-h-11 w-full items-center justify-center rounded-xl bg-violet-600 px-4 py-2.5 text-[15px] font-semibold text-white transition-colors hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-violet-300";
const ghostBtn =
  "flex min-h-11 w-full items-center justify-center rounded-xl border border-white/15 bg-white/[0.04] px-4 py-2.5 text-[15px] font-medium text-zinc-100 transition-colors hover:border-violet-400/50 hover:bg-violet-500/10 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-violet-300";

// ── Wire panel ──────────────────────────────────────────────────────
function WirePanel({
  log,
  expandedId,
  onToggle,
}: {
  log: LogEntry[];
  expandedId: number | null;
  onToggle: (id: number) => void;
}) {
  return (
    <section className={panelClass} aria-label="Network wire log">
      <h2 className={panelTitleClass}>🌐 Wire — fake network calls</h2>
      <p className="mt-1 text-[13px] text-zinc-400">
        Every tap on the phone is one call here. Latest is expanded.
      </p>
      <ol className="mt-3 space-y-2">
        {log.map((entry) => {
          const expanded = entry.id === expandedId;
          const { request, response } = entry;
          return (
            <li
              key={entry.id}
              className="overflow-hidden rounded-xl border border-white/10 bg-black/40"
            >
              <button
                type="button"
                onClick={() => onToggle(entry.id)}
                aria-expanded={expanded}
                className="flex min-h-11 w-full items-center gap-2 px-3 py-2 text-left focus-visible:outline-2 focus-visible:outline-violet-300"
              >
                <span
                  className="shrink-0 rounded-md px-1.5 py-0.5 font-mono text-[12px] font-bold"
                  style={{
                    color: request.method === "GET" ? "#64a0e8" : "#66bb6a",
                    background: "rgba(255,255,255,0.07)",
                  }}
                >
                  {request.method}
                </span>
                <span className="min-w-0 flex-1 truncate font-mono text-[13px] text-zinc-100">
                  {request.path}
                </span>
                {entry.state === "pending" ? (
                  <span className="flex shrink-0 items-center gap-1.5 text-[12px] text-amber-300">
                    <span
                      aria-hidden
                      className="inline-block size-3.5 animate-spin rounded-full border-2 border-amber-300/30 border-t-amber-300"
                    />
                    in flight…
                  </span>
                ) : (
                  <span
                    className="shrink-0 font-mono text-[13px] font-bold"
                    style={{ color: statusColor(response?.status ?? 0) }}
                  >
                    {response?.status}
                  </span>
                )}
              </button>
              {expanded && (
                <div className="border-t border-white/10 px-3 py-2.5">
                  <p className="font-mono text-[12px] break-all text-zinc-400">
                    → {request.method} {request.path}
                    {request.headers?.["Idempotency-Key"]
                      ? `\n  Idempotency-Key: ${request.headers["Idempotency-Key"]}`
                      : ""}
                    {request.body
                      ? `\n  body: ${JSON.stringify(request.body)}`
                      : ""}
                  </p>
                  {entry.state === "pending" ? (
                    <p className="mt-2 text-[13px] text-amber-300">
                      Waiting ~{LATENCY_MS}ms for the fake server… the phone
                      is disabled so a double-tap cannot fire twice.
                    </p>
                  ) : (
                    <>
                      <pre className="mt-2 overflow-x-auto rounded-lg bg-white/[0.04] p-2.5 font-mono text-[12px] leading-relaxed text-zinc-100">
                        {`← ${response?.status}\n${JSON.stringify(response?.body, null, 2)}`}
                      </pre>
                      <p className="mt-2 text-[13px] leading-relaxed text-zinc-300">
                        {response?.note}
                      </p>
                    </>
                  )}
                </div>
              )}
            </li>
          );
        })}
        {log.length === 0 && (
          <li className="rounded-xl border border-dashed border-white/15 px-3 py-4 text-center text-[13px] text-zinc-400">
            No calls yet — tap something on the phone.
          </li>
        )}
      </ol>
    </section>
  );
}

// ── DB panel ────────────────────────────────────────────────────────
function DbTable({
  name,
  children,
}: {
  name: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-w-0">
      <h3 className="font-mono text-[12px] font-bold tracking-wide text-zinc-300 uppercase">
        {name}
      </h3>
      <div className="mt-1 space-y-1">{children}</div>
    </div>
  );
}

function DbRow({
  highlighted,
  children,
}: {
  highlighted?: boolean;
  children: React.ReactNode;
}) {
  return (
    <p
      className="rounded-lg px-2 py-1.5 font-mono text-[12px] leading-relaxed break-all"
      style={{
        background: highlighted ? "rgba(102,187,106,0.18)" : "rgba(255,255,255,0.04)",
        border: highlighted
          ? "1px solid rgba(102,187,106,0.7)"
          : "1px solid rgba(255,255,255,0.06)",
        color: "#e4e4e7",
      }}
    >
      {children}
    </p>
  );
}

function DbPanel({
  db,
  highlightBookingId,
  highlightTicketId,
}: {
  db: SimDb;
  highlightBookingId: number | null;
  highlightTicketId: string | null;
}) {
  const charges = chargeCount(db);
  return (
    <section className={panelClass} aria-label="Fake database">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className={panelTitleClass}>🗄️ Fake DB — server truth</h2>
        <p
          className="rounded-lg px-2 py-1 font-mono text-[13px] font-bold"
          style={{
            background: charges > 1 ? "rgba(229,115,115,0.2)" : "rgba(102,187,106,0.15)",
            color: charges > 1 ? "#e57373" : "#66bb6a",
          }}
          aria-label={`Charges so far: ${charges}`}
        >
          charges: {charges}
        </p>
      </div>
      <p className="mt-1 text-[13px] text-zinc-400">
        GETs never touch these rows. Watch bookings + tickets when you buy.
      </p>
      <div className="mt-3 grid gap-4 sm:grid-cols-2 xl:grid-cols-1">
        <DbTable name="events">
          {db.events.map((row) => (
            <DbRow key={row.id}>
              {row.id} · {row.name} · venue_id {row.venue_id}
            </DbRow>
          ))}
        </DbTable>
        <DbTable name="venues">
          {db.venues.map((row) => (
            <DbRow key={row.id}>
              {row.id} · {row.name} · {row.city}
            </DbRow>
          ))}
        </DbTable>
        <DbTable name="tickets">
          {db.tickets.map((row) => (
            <DbRow key={row.id} highlighted={row.id === highlightTicketId}>
              {row.id} · event {row.event_id} · seat {row.seat} ·{" "}
              <span style={{ color: row.status === "booked" ? "#ffb74d" : "#66bb6a" }}>
                {row.status}
              </span>{" "}
              · {formatCents(row.price_cents)}
            </DbRow>
          ))}
        </DbTable>
        <DbTable name="bookings">
          {db.bookings.length === 0 && (
            <DbRow>
              <span className="text-zinc-400">no rows yet — buy a seat</span>
            </DbRow>
          )}
          {db.bookings.map((row) => (
            <DbRow key={row.id} highlighted={row.id === highlightBookingId}>
              {row.id} · seat {row.seat} · {formatCents(row.total_cents)} ·{" "}
              {row.status} · key {row.idempotency_key || "(none)"}
            </DbRow>
          ))}
        </DbTable>
      </div>
    </section>
  );
}

// ── Lesson panel ────────────────────────────────────────────────────
function LessonPanel({ screen }: { screen: Screen }) {
  const lesson = LESSONS[screen];
  const [showBad, setShowBad] = useState(false);
  return (
    <section className={panelClass} aria-label="Lesson for this step">
      <h2 className={panelTitleClass}>🎓 This step</h2>
      <h3 className="mt-1.5 text-[17px] font-bold text-zinc-50">{lesson.title}</h3>
      <dl className="mt-2 space-y-1.5 text-[14px] leading-relaxed">
        <div>
          <dt className="inline font-bold text-sky-300">Why </dt>
          <dd className="inline text-zinc-200">{lesson.why}</dd>
        </div>
        <div>
          <dt className="inline font-bold text-emerald-300">What </dt>
          <dd className="inline text-zinc-200">{lesson.what}</dd>
        </div>
        <div>
          <dt className="inline font-bold text-amber-300">How </dt>
          <dd className="inline text-zinc-200">{lesson.how}</dd>
        </div>
      </dl>
      <p className="mt-3 rounded-xl border border-violet-400/30 bg-violet-500/10 px-3 py-2 text-[14px] text-violet-100">
        <span className="font-bold">Interview tip: </span>
        {lesson.tip}
      </p>
      <div className="mt-3">
        <div className="flex gap-2" role="group" aria-label="Bad versus good endpoint">
          <button
            type="button"
            aria-pressed={showBad}
            onClick={() => setShowBad(true)}
            className="min-h-11 flex-1 rounded-xl border px-3 text-[14px] font-semibold focus-visible:outline-2 focus-visible:outline-violet-300"
            style={{
              borderColor: showBad ? "#e57373" : "rgba(255,255,255,0.15)",
              background: showBad ? "rgba(229,115,115,0.15)" : "transparent",
              color: showBad ? "#e57373" : "#a1a1aa",
            }}
          >
            ✗ Bad
          </button>
          <button
            type="button"
            aria-pressed={!showBad}
            onClick={() => setShowBad(false)}
            className="min-h-11 flex-1 rounded-xl border px-3 text-[14px] font-semibold focus-visible:outline-2 focus-visible:outline-violet-300"
            style={{
              borderColor: !showBad ? "#66bb6a" : "rgba(255,255,255,0.15)",
              background: !showBad ? "rgba(102,187,106,0.15)" : "transparent",
              color: !showBad ? "#66bb6a" : "#a1a1aa",
            }}
          >
            ✓ Good
          </button>
        </div>
        <p className="mt-2 overflow-x-auto rounded-lg bg-black/40 px-3 py-2.5 font-mono text-[13px] whitespace-nowrap text-zinc-100">
          {showBad ? lesson.bad : lesson.good}
        </p>
        {showBad && (
          <p className="mt-2 text-[13px] leading-relaxed text-zinc-300">{lesson.badWhy}</p>
        )}
      </div>
    </section>
  );
}

// ── Simulator ───────────────────────────────────────────────────────
export function ApiSimulator() {
  const [db, setDb] = useState<SimDb>(() => seedDb());
  const dbRef = useRef(db);
  const [screen, setScreen] = useState<Screen>("events");
  const [log, setLog] = useState<LogEntry[]>([]);
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [eventsList, setEventsList] = useState<SimEvent[]>([]);
  const [event, setEvent] = useState<SimEvent | null>(null);
  const [venue, setVenue] = useState<SimVenue | null>(null);
  const [tickets, setTickets] = useState<SimTicket[]>([]);
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [booking, setBooking] = useState<SimBooking | null>(null);
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [highlightBookingId, setHighlightBookingId] = useState<number | null>(null);
  const [highlightTicketId, setHighlightTicketId] = useState<string | null>(null);

  const logIdRef = useRef(0);
  const [nextKeyNumber, setNextKeyNumber] = useState(1);
  const lastPurchaseRef = useRef<{ key: string; ticketId: string; eventId: number } | null>(
    null,
  );
  const timersRef = useRef<number[]>([]);
  const startedRef = useRef(false);

  const call = useCallback(
    (
      request: SimRequest,
      onDone?: (response: SimResponse, nextDb: SimDb) => void,
      dbOverride?: SimDb,
    ) => {
      logIdRef.current += 1;
      const id = logIdRef.current;
      setBusy(true);
      setPhoneError(null);
      setLog((prev) => [{ id, request, state: "pending" as const }, ...prev]);
      setExpandedId(id);
      const timer = window.setTimeout(() => {
        const { db: nextDb, response } = handleRequest(dbOverride ?? dbRef.current, request);
        dbRef.current = nextDb;
        setDb(nextDb);
        setLog((prev) =>
          prev.map((entry) =>
            entry.id === id ? { ...entry, state: "done" as const, response } : entry,
          ),
        );
        setBusy(false);
        onDone?.(response, nextDb);
      }, LATENCY_MS);
      timersRef.current.push(timer);
    },
    [],
  );

  const loadEvents = useCallback(
    (dbOverride?: SimDb) => {
      call(
        { method: "GET", path: "/events" },
        (response) => {
          setEventsList((response.body.events as SimEvent[]) ?? []);
          setScreen("events");
        },
        dbOverride,
      );
    },
    [call],
  );

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    loadEvents();
    const timers = timersRef.current;
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [loadEvents]);

  function reset() {
    timersRef.current.forEach((timer) => window.clearTimeout(timer));
    timersRef.current = [];
    const fresh = seedDb();
    dbRef.current = fresh;
    setDb(fresh);
    setLog([]);
    setExpandedId(null);
    setEvent(null);
    setVenue(null);
    setTickets([]);
    setSelectedTicketId(null);
    setBooking(null);
    setPhoneError(null);
    setHighlightBookingId(null);
    setHighlightTicketId(null);
    setNextKeyNumber(1);
    lastPurchaseRef.current = null;
    loadEvents(fresh);
  }

  function openEvent(eventId: number) {
    call({ method: "GET", path: `/events/${eventId}` }, (response) => {
      if (response.status === 200) {
        setEvent(response.body as unknown as SimEvent);
        setScreen("detail");
      }
    });
  }

  function openVenue() {
    if (!event) return;
    call({ method: "GET", path: `/venues/${event.venue_id}` }, (response) => {
      if (response.status === 200) {
        setVenue(response.body as unknown as SimVenue);
        setScreen("venue");
      }
    });
  }

  function openSeats() {
    if (!event) return;
    call({ method: "GET", path: `/events/${event.id}/tickets` }, (response) => {
      if (response.status === 200) {
        setTickets((response.body.tickets as SimTicket[]) ?? []);
        setSelectedTicketId(null);
        setScreen("seats");
      }
    });
  }

  function applyBookingResponse(response: SimResponse, nextDb: SimDb) {
    if (response.status === 201 || response.status === 200) {
      const created = nextDb.bookings.find((row) => row.id === response.body.id);
      if (created) {
        setBooking(created);
        setHighlightBookingId(created.id);
        setHighlightTicketId(created.ticket_id);
      }
      setScreen("confirmation");
    } else {
      const error = response.body.error as { message?: string } | undefined;
      setPhoneError(error?.message ?? `Request failed (${response.status})`);
      // Refresh the seat snapshot from server truth after a conflict.
      if (event) {
        setTickets(nextDb.tickets.filter((row) => row.event_id === event.id));
      }
    }
  }

  function buy(ticketId: string, key: string) {
    if (!event) return;
    lastPurchaseRef.current = { key, ticketId, eventId: event.id };
    call(
      {
        method: "POST",
        path: `/events/${event.id}/bookings`,
        headers: { "Idempotency-Key": key },
        body: { ticket_id: ticketId },
      },
      applyBookingResponse,
    );
  }

  function buySelected() {
    if (!selectedTicketId) return;
    setNextKeyNumber((n) => n + 1);
    buy(selectedTicketId, `buy-${nextKeyNumber}`);
  }

  function tapBookedSeat(ticket: SimTicket) {
    // Deliberate error moment: try to buy a sold-out seat.
    setNextKeyNumber((n) => n + 1);
    buy(ticket.id, `buy-${nextKeyNumber}`);
  }

  function retrySameKey() {
    const last = lastPurchaseRef.current;
    if (!last) return;
    buy(last.ticketId, last.key);
  }

  function retryNewKey() {
    const last = lastPurchaseRef.current;
    if (!last || !event) return;
    // A new key is a new purchase: it books the next available seat
    // (or clashes with 409 if none is left).
    const nextAvailable = dbRef.current.tickets.find(
      (row) => row.event_id === event.id && row.status === "available",
    );
    setNextKeyNumber((n) => n + 1);
    buy(nextAvailable?.id ?? last.ticketId, `buy-${nextKeyNumber}`);
  }

  function verifyBooking() {
    if (!booking) return;
    call({ method: "GET", path: `/bookings/${booking.id}` }, (response) => {
      if (response.status !== 200) {
        const error = response.body.error as { message?: string } | undefined;
        setPhoneError(error?.message ?? `Request failed (${response.status})`);
      }
    });
  }

  const selectedTicket = tickets.find((row) => row.id === selectedTicketId) ?? null;

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">
      <p className="font-mono text-[12px] tracking-[0.18em] text-violet-300 uppercase">
        System Design · API simulator
      </p>
      <h1 className="mt-1 text-[28px] font-extrabold tracking-tight text-zinc-50">
        Tap the phone. Watch the wire. See the DB change.
      </h1>
      <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-zinc-300">
        A fake ticket app wired to a fake backend in your browser. Each tap
        fires one API call — request, latency, status, JSON — and the
        database panel shows exactly which rows changed. Start by tapping
        an event.
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={reset}
          className="min-h-11 rounded-xl border border-white/15 bg-white/[0.04] px-4 text-[15px] font-semibold text-zinc-100 transition-colors hover:border-violet-400/50 hover:bg-violet-500/10 focus-visible:outline-2 focus-visible:outline-violet-300"
        >
          ↺ Reset simulator
        </button>
        <Link
          href="/system-design/api-design"
          className="flex min-h-11 items-center rounded-xl border border-white/15 bg-white/[0.04] px-4 text-[15px] font-semibold text-zinc-100 transition-colors hover:border-violet-400/50 hover:bg-violet-500/10 focus-visible:outline-2 focus-visible:outline-violet-300"
        >
          ← API Design study notes
        </Link>
      </div>

      <div className="mt-6 grid items-start gap-4 lg:grid-cols-[340px_minmax(0,1fr)] xl:grid-cols-[340px_minmax(0,1fr)_minmax(0,1fr)]">
        {/* ── Phone ── */}
        <section
          aria-label="Phone app"
          className="mx-auto w-full max-w-[340px] rounded-[28px] border border-white/20 bg-[#101014] p-3 shadow-[0_18px_50px_rgba(0,0,0,0.55)] lg:sticky lg:top-20"
        >
          <div className="rounded-[20px] border border-white/10 bg-[#17171d] px-4 py-4">
            <div className="flex items-center justify-between">
              <p className="font-mono text-[12px] tracking-[0.14em] text-zinc-400 uppercase">
                📱 TicketApp
              </p>
              <p className="font-mono text-[12px] text-zinc-400" aria-live="polite">
                {busy ? "⏳ calling API…" : "● ready"}
              </p>
            </div>

            {phoneError && (
              <p
                role="alert"
                className="mt-3 rounded-xl border border-amber-400/40 bg-amber-500/10 px-3 py-2 text-[14px] font-medium text-amber-200"
              >
                ⚠️ {phoneError}
              </p>
            )}

            {screen === "events" && (
              <div className="mt-3">
                <h2 className="text-[20px] font-bold text-zinc-50">Events</h2>
                <p className="mt-0.5 font-mono text-[12px] text-zinc-400">
                  screen ← GET /events
                </p>
                <div className="mt-3 space-y-2">
                  {eventsList.map((row) => (
                    <button
                      key={row.id}
                      type="button"
                      disabled={busy}
                      onClick={() => openEvent(row.id)}
                      className="min-h-11 w-full rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3 text-left transition-colors hover:border-violet-400/50 hover:bg-violet-500/10 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-violet-300"
                    >
                      <span className="block text-[16px] font-semibold text-zinc-50">
                        {row.name}
                      </span>
                      <span className="mt-0.5 block text-[13px] text-zinc-400">
                        {row.date} · from {formatCents(row.price_cents)} · id{" "}
                        {row.id}
                      </span>
                    </button>
                  ))}
                  {eventsList.length === 0 && (
                    <p className="py-6 text-center text-[14px] text-zinc-400">
                      Loading events…
                    </p>
                  )}
                </div>
              </div>
            )}

            {screen === "detail" && event && (
              <div className="mt-3">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setScreen("events")}
                  className="min-h-11 text-[14px] font-medium text-violet-300 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-violet-300"
                >
                  ← Events (cached, no call)
                </button>
                <h2 className="text-[20px] font-bold text-zinc-50">{event.name}</h2>
                <p className="mt-0.5 font-mono text-[12px] text-zinc-400">
                  screen ← GET /events/{event.id}
                </p>
                <dl className="mt-3 space-y-1.5 text-[15px] text-zinc-200">
                  <div className="flex justify-between">
                    <dt className="text-zinc-400">Date</dt>
                    <dd>{event.date}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-zinc-400">From</dt>
                    <dd>{formatCents(event.price_cents)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-zinc-400">venue_id</dt>
                    <dd className="font-mono">{event.venue_id}</dd>
                  </div>
                </dl>
                <div className="mt-4 space-y-2">
                  <button type="button" disabled={busy} onClick={openVenue} className={ghostBtn}>
                    View venue → GET /venues/{event.venue_id}
                  </button>
                  <button type="button" disabled={busy} onClick={openSeats} className={primaryBtn}>
                    See seats → GET /events/{event.id}/tickets
                  </button>
                </div>
              </div>
            )}

            {screen === "venue" && venue && event && (
              <div className="mt-3">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setScreen("detail")}
                  className="min-h-11 text-[14px] font-medium text-violet-300 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-violet-300"
                >
                  ← Event (cached, no call)
                </button>
                <h2 className="text-[20px] font-bold text-zinc-50">{venue.name}</h2>
                <p className="mt-0.5 font-mono text-[12px] text-zinc-400">
                  screen ← GET /venues/{venue.id}
                </p>
                <dl className="mt-3 space-y-1.5 text-[15px] text-zinc-200">
                  <div className="flex justify-between">
                    <dt className="text-zinc-400">City</dt>
                    <dd>{venue.city}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-zinc-400">Capacity</dt>
                    <dd>{venue.capacity.toLocaleString()}</dd>
                  </div>
                </dl>
                <div className="mt-4">
                  <button type="button" disabled={busy} onClick={openSeats} className={primaryBtn}>
                    See seats → GET /events/{event.id}/tickets
                  </button>
                </div>
              </div>
            )}

            {screen === "seats" && event && (
              <div className="mt-3">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setScreen("detail")}
                  className="min-h-11 text-[14px] font-medium text-violet-300 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-violet-300"
                >
                  ← Event (cached, no call)
                </button>
                <h2 className="text-[20px] font-bold text-zinc-50">Pick a seat</h2>
                <p className="mt-0.5 font-mono text-[12px] text-zinc-400">
                  screen ← GET /events/{event.id}/tickets
                </p>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  {tickets.map((ticket) => {
                    const booked = ticket.status === "booked";
                    const selected = ticket.id === selectedTicketId;
                    return (
                      <button
                        key={ticket.id}
                        type="button"
                        disabled={busy}
                        aria-pressed={selected}
                        onClick={() =>
                          booked ? tapBookedSeat(ticket) : setSelectedTicketId(ticket.id)
                        }
                        className="min-h-11 rounded-2xl border px-3 py-2.5 text-left transition-colors disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-violet-300"
                        style={{
                          borderColor: selected
                            ? "#a78bfa"
                            : booked
                              ? "rgba(255,183,77,0.45)"
                              : "rgba(255,255,255,0.12)",
                          background: selected
                            ? "rgba(167,139,250,0.18)"
                            : booked
                              ? "rgba(255,183,77,0.07)"
                              : "rgba(255,255,255,0.04)",
                        }}
                      >
                        <span className="block text-[16px] font-bold text-zinc-50">
                          Seat {ticket.seat}
                        </span>
                        <span
                          className="block text-[13px]"
                          style={{ color: booked ? "#ffb74d" : "#66bb6a" }}
                        >
                          {booked
                            ? "booked — tap to try anyway"
                            : `${formatCents(ticket.price_cents)} · available`}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <div className="mt-4">
                  <button
                    type="button"
                    disabled={busy || !selectedTicket}
                    onClick={buySelected}
                    className={primaryBtn}
                  >
                    {selectedTicket
                      ? `Buy seat ${selectedTicket.seat} · ${formatCents(selectedTicket.price_cents)}`
                      : "Select a seat to buy"}
                  </button>
                  <p className="mt-2 text-center font-mono text-[12px] break-all text-zinc-400">
                    POST /events/{event.id}/bookings
                    <br />
                    Idempotency-Key: buy-{nextKeyNumber}
                  </p>
                </div>
              </div>
            )}

            {screen === "confirmation" && booking && (
              <div className="mt-3">
                <p className="text-[28px]" aria-hidden>
                  ✅
                </p>
                <h2 className="text-[20px] font-bold text-zinc-50">
                  Booking {booking.id} confirmed
                </h2>
                <p className="mt-0.5 font-mono text-[12px] text-zinc-400">
                  created by POST /events/{booking.event_id}/bookings
                </p>
                <dl className="mt-3 space-y-1.5 text-[15px] text-zinc-200">
                  <div className="flex justify-between">
                    <dt className="text-zinc-400">Seat</dt>
                    <dd>{booking.seat}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-zinc-400">Charged</dt>
                    <dd>{formatCents(booking.total_cents)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-zinc-400">Charges total</dt>
                    <dd className="font-bold">{chargeCount(db)}</dd>
                  </div>
                </dl>
                <div className="mt-4 space-y-2">
                  <button type="button" disabled={busy} onClick={verifyBooking} className={ghostBtn}>
                    Verify → GET /bookings/{booking.id}
                  </button>
                  <button type="button" disabled={busy} onClick={retrySameKey} className={primaryBtn}>
                    Retry — same Idempotency-Key
                  </button>
                  <p className="-mt-1 text-center text-[13px] text-zinc-400">
                    Simulates the response getting lost. Same key = stored
                    result, no second charge.
                  </p>
                  <button type="button" disabled={busy} onClick={retryNewKey} className={ghostBtn}>
                    Retry — NEW key (new purchase)
                  </button>
                  <p className="-mt-1 text-center text-[13px] text-zinc-400">
                    Books the next available seat and charges again. Watch
                    charges climb.
                  </p>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setScreen("events")}
                    className="min-h-11 w-full text-[14px] font-medium text-violet-300 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-violet-300"
                  >
                    ← Back to events (cached, no call)
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* ── Wire + lesson ── */}
        <div className="grid min-w-0 gap-4">
          <WirePanel
            log={log}
            expandedId={expandedId}
            onToggle={(id) => setExpandedId((prev) => (prev === id ? null : id))}
          />
          <LessonPanel key={screen} screen={screen} />
        </div>

        {/* ── DB ── */}
        <div className="min-w-0 lg:col-span-2 xl:col-span-1">
          <DbPanel
            db={db}
            highlightBookingId={highlightBookingId}
            highlightTicketId={highlightTicketId}
          />
        </div>
      </div>
    </div>
  );
}
