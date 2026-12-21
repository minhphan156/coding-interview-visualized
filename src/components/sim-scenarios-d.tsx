"use client";

// Group D simulators: versioning, statelessness + stale reads, the
// 9-principles checklist, and the 5-minute interview script.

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
  type Lesson,
  type ScenarioDef,
} from "@/components/sim-chrome";
import {
  DEFAULT_CHOICES,
  INTERVIEW_STEPS,
  PRINCIPLES,
  TOTAL_BUDGET_SECONDS,
  bookingResponse,
  buildBookingRequest,
  checkAuth,
  elapsedSeconds,
  isBreaking,
  isComplete,
  loggedOut,
  login,
  outcomeFor,
  readPrice,
  replicate,
  restartServers,
  scorePrinciples,
  scriptFor,
  shuffledStepIds,
  validateStep,
  writePrice,
  type AppVersion,
  type AuthState,
  type PrincipleChoices,
  type ReplicaState,
  type ServerChange,
  type ServerId,
} from "@/lib/api-design/scenarios-d";

function ChipRow<T extends string>({
  label,
  value,
  options,
  onPick,
  disabled,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onPick: (v: T) => void;
  disabled?: boolean;
}) {
  return (
    <div>
      <p className="mb-1.5 text-[13px] font-semibold text-zinc-300">{label}</p>
      <div className="flex flex-wrap gap-2" role="group" aria-label={label}>
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            disabled={disabled}
            aria-pressed={value === o.value}
            onClick={() => onPick(o.value)}
            className={`${chipBtn} min-w-0 flex-1`}
            style={chipStyle(value === o.value)}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function Note({ children, tone }: { children: string; tone?: "bad" | "good" }) {
  return (
    <p
      className="rounded-xl border px-3 py-2.5 text-[14px] leading-relaxed break-words"
      style={{
        borderColor:
          tone === "bad"
            ? "rgba(229,115,115,0.5)"
            : tone === "good"
              ? "rgba(102,187,106,0.5)"
              : "rgba(255,255,255,0.12)",
        background:
          tone === "bad"
            ? "rgba(229,115,115,0.1)"
            : tone === "good"
              ? "rgba(102,187,106,0.1)"
              : "rgba(255,255,255,0.04)",
        color: "#e4e4e7",
      }}
      aria-live="polite"
    >
      {children}
    </p>
  );
}

// ------------------------------------------------------------------ D1 --

const versioningLesson: Lesson = {
  title: "Additive changes don't break shipped clients",
  why: "Old app versions live on phones for months. You cannot force-upgrade them, so the API must keep speaking their language.",
  what: "Renaming or removing a field is breaking. Adding a new field beside the old one — or a whole /v2 — is not.",
  how: "Keep `price`, add `price_cents`, let new apps migrate, deprecate the old field only when old traffic is ~zero.",
  tip: "Say “additive-only within a version; breaking changes get a new version” — that's the whole principle in one sentence.",
  bad: "GET /v1/events/123 → { price_cents: 10000 }  // renamed in place",
  good: "GET /v1/events/123 → { price: 100, price_cents: 10000 }",
  badWhy: "Every shipped v1.0 app reads `price`, gets undefined, and renders $NaN — a server deploy just broke clients you don't control.",
};

function Versioning() {
  const wire = useWire();
  const [app, setApp] = useState<AppVersion>("old");
  const [change, setChange] = useState<ServerChange>("baseline");
  const current = outcomeFor(change, app);
  const oldRender = outcomeFor(change, "old").render;
  const newRender = outcomeFor(change, "new").render;

  async function applyChange(next: ServerChange) {
    const outcome = outcomeFor(next, app);
    await wire.fire(
      { method: "GET", path: outcome.path },
      {
        status: 200,
        body: outcome.body,
        note:
          next === "rename"
            ? "Server renamed price → price_cents in place. Watch what the old app renders."
            : next === "additive"
              ? "Both fields sent. Old app reads price, new app reads price_cents — nobody breaks."
              : next === "remove"
                ? "Field removed entirely. Every app that read it breaks."
                : next === "v2"
                  ? app === "old"
                    ? "Old app still calls /v1 and is untouched; new app opts into /v2."
                    : "New app calls /v2 with price_cents; /v1 clients never notice."
                  : "Baseline schema the shipped app was built against.",
      },
    );
    setChange(next);
  }

  const changes: { value: ServerChange; label: string }[] = [
    { value: "rename", label: "Rename price → price_cents" },
    { value: "additive", label: "Additive: keep price + add price_cents" },
    { value: "remove", label: "Remove the price field" },
    { value: "v2", label: "Ship a /v2 endpoint" },
    { value: "baseline", label: "Back to baseline schema" },
  ];

  return (
    <ScenarioShell
      phoneTitle="Event app"
      wire={wire}
      lesson={versioningLesson}
      onReset={() => {
        setApp("old");
        setChange("baseline");
        wire.resetLog();
      }}
      phone={
        <>
          <ChipRow
            label="App version on this phone"
            value={app}
            disabled={wire.busy}
            onPick={setApp}
            options={[
              { value: "old", label: "Old app v1.0 (reads price)" },
              { value: "new", label: "New app (reads price_cents)" },
            ]}
          />
          <div
            className="rounded-2xl border p-4 text-center"
            style={{
              borderColor: current.render.broken
                ? "#e57373"
                : "rgba(255,255,255,0.12)",
              background: current.render.broken
                ? "rgba(229,115,115,0.12)"
                : "rgba(255,255,255,0.04)",
            }}
            aria-live="polite"
          >
            <p className="text-[13px] text-zinc-400">Neon Skyline Live</p>
            <p
              className="mt-1 text-[34px] font-bold"
              style={{ color: current.render.broken ? "#e57373" : "#fafafa" }}
            >
              {current.render.display}
            </p>
            <p className="font-mono text-[12px] break-all text-zinc-400">
              rendered from {current.render.sourceField}
              {current.render.broken ? " — BROKEN 💥" : ""}
            </p>
          </div>
          <Predict
            question="Server renames price → price_cents. What does the old v1.0 app show?"
            options={["$100, it adapts", "$NaN — it reads a field that's gone", "$10000"]}
            answerIndex={1}
            explain="Shipped code reads exactly `price`. Undefined formats as $NaN. Renames are breaking changes."
          />
          <p className="text-[13px] font-semibold text-zinc-300">
            Server change (deploys instantly, old apps don&apos;t):
          </p>
          {changes.map((c) => (
            <button
              key={c.value}
              type="button"
              disabled={wire.busy}
              onClick={() => applyChange(c.value)}
              className={change === c.value ? primaryBtn : ghostBtn}
            >
              {c.label}
            </button>
          ))}
        </>
      }
      state={
        <StatePanel
          caption="What each shipped app renders against the current server schema."
          badge={{
            label: isBreaking(change) ? "BREAKING for old app" : "safe for old app",
            tone: isBreaking(change) ? "bad" : "good",
          }}
          rows={[
            { label: "schema:", value: current.schemaFields.join(", ") },
            {
              label: "old v1.0 renders:",
              value: `${oldRender.display} (from ${oldRender.sourceField})`,
              tone: oldRender.broken ? "bad" : "good",
              highlight: oldRender.broken,
            },
            {
              label: "new app renders:",
              value: `${newRender.display} (from ${newRender.sourceField})`,
              tone: newRender.broken ? "bad" : "good",
              highlight: newRender.broken,
            },
          ]}
        />
      }
    />
  );
}

// ------------------------------------------------------------------ D2 --

const statelessLesson: Lesson = {
  title: "Stateless: any server can answer any request",
  why: "Load balancers spread requests across servers and servers restart. If login state lives on one box, the next request may land where you're a stranger.",
  what: "A JWT carries the proof on the phone; any server verifies the signature. A server session pins you to the box that created it. Separately, replicas lag the primary — reads can be stale (eventual consistency).",
  how: "Prefer stateless tokens for APIs; read from the primary when freshness matters, replicas when scale matters and staleness is tolerable.",
  tip: "Name the trade-off: “stateless scales horizontally; the cost is revocation is harder and reads may be eventually consistent.”",
  bad: "session row only on Server A → LB sends you to B → 401",
  good: "Authorization: Bearer <JWT> → A, B, or a restarted box all verify it",
  badWhy: "Sticky sessions and shared session stores are workarounds; the state still couples requests to infrastructure.",
};

function Stateless() {
  const wire = useWire();
  const [auth, setAuth] = useState<AuthState>(loggedOut());
  const [server, setServer] = useState<ServerId>("A");
  const [replica, setReplica] = useState<ReplicaState>({ primary: 100, replica: 100 });
  const [readSource, setReadSource] = useState<"primary" | "replica">("replica");
  const [lastRead, setLastRead] = useState<string | null>(null);

  async function doLogin(mode: "session" | "jwt") {
    await wire.fire(
      { method: "POST", path: "/v1/login", body: { user: "minh" } },
      {
        status: 200,
        body:
          mode === "session"
            ? { setCookie: "session=sess_abc (stored on Server A)" }
            : { token: "eyJhbGciOi… (JWT, stored on phone)" },
        note:
          mode === "session"
            ? "Server A created a session row and set a cookie. Only A knows you."
            : "Server signed a JWT and forgot you. The phone carries the proof.",
      },
    );
    setAuth(login(mode));
  }

  async function sendRequest() {
    const check = checkAuth(auth, server);
    await wire.fire(
      {
        method: "GET",
        path: `/v1/me  (load balancer → Server ${server})`,
        headers:
          auth.mode === "jwt"
            ? { Authorization: "Bearer eyJhbGciOi…" }
            : auth.mode === "session"
              ? { Cookie: "session=sess_abc" }
              : undefined,
      },
      {
        status: check.status,
        body: check.ok ? { user: "minh" } : { error: { code: "unauthorized" } },
        note: check.reason,
      },
    );
  }

  async function restart() {
    await wire.fire(
      { method: "POST", path: "/admin/restart-servers" },
      {
        status: 200,
        body: { restarted: ["A", "B"] },
        note:
          auth.mode === "jwt"
            ? "Servers rebooted with empty memory — but your JWT is on the phone, so you're still logged in."
            : "Servers rebooted; in-memory sessions are gone. Session users are logged out.",
      },
    );
    setAuth((prev) => restartServers(prev));
  }

  async function write() {
    await wire.fire(
      { method: "PUT", path: "/v1/events/123/price", body: { price: 120 } },
      {
        status: 200,
        body: { price: 120, writtenTo: "primary" },
        note: "Write landed on the primary. The replica has not caught up yet.",
      },
    );
    setReplica((prev) => writePrice(prev, 120));
    setLastRead(null);
  }

  async function read() {
    const result = readPrice(replica, readSource);
    await wire.fire(
      { method: "GET", path: `/v1/events/123/price  (from ${readSource})` },
      { status: 200, body: { price: result.value }, note: result.note },
    );
    setLastRead(
      `Read $${result.value} from the ${readSource}${result.stale ? " — STALE (primary has $120)" : " — fresh"}`,
    );
  }

  async function syncReplica() {
    await wire.fire(
      { method: "POST", path: "/admin/wait-for-replication" },
      {
        status: 200,
        body: { replicaPrice: replica.primary },
        note: "Replication caught up. Replica and primary agree again — eventual consistency converged.",
      },
    );
    setReplica((prev) => replicate(prev));
  }

  return (
    <ScenarioShell
      phoneTitle="Login + price"
      wire={wire}
      lesson={statelessLesson}
      onReset={() => {
        setAuth(loggedOut());
        setServer("A");
        setReplica({ primary: 100, replica: 100 });
        setReadSource("replica");
        setLastRead(null);
        wire.resetLog();
      }}
      phone={
        <>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" disabled={wire.busy} onClick={() => doLogin("session")} className={ghostBtn}>
              Login: server session
            </button>
            <button type="button" disabled={wire.busy} onClick={() => doLogin("jwt")} className={ghostBtn}>
              Login: JWT token
            </button>
          </div>
          <ChipRow
            label="Load balancer sends next request to"
            value={server}
            disabled={wire.busy}
            onPick={setServer}
            options={[
              { value: "A", label: "Server A" },
              { value: "B", label: "Server B" },
            ]}
          />
          <button type="button" disabled={wire.busy} onClick={sendRequest} className={primaryBtn}>
            Send GET /me to Server {server}
          </button>
          <Predict
            question="Both servers restart. Who is still logged in?"
            options={["Both", "Only the JWT user", "Only the session user"]}
            answerIndex={1}
            explain="The session lived in server memory and died with it. The JWT lives on the phone; a fresh server just verifies the signature."
          />
          <button type="button" disabled={wire.busy} onClick={restart} className={ghostBtn}>
            🔁 Restart both servers
          </button>
          <p className="pt-1 text-[13px] font-semibold text-zinc-300">
            Consistency: price lives on a primary + replica
          </p>
          <button type="button" disabled={wire.busy} onClick={write} className={ghostBtn}>
            Write price = $120 (to primary)
          </button>
          <ChipRow
            label="Read from"
            value={readSource}
            disabled={wire.busy}
            onPick={setReadSource}
            options={[
              { value: "primary", label: "Primary (fresh)" },
              { value: "replica", label: "Replica (fast, may lag)" },
            ]}
          />
          <button type="button" disabled={wire.busy} onClick={read} className={primaryBtn}>
            Read price from {readSource}
          </button>
          <button type="button" disabled={wire.busy} onClick={syncReplica} className={ghostBtn}>
            ⏳ Wait / replicate to catch up
          </button>
          {lastRead && (
            <Note tone={lastRead.includes("STALE") ? "bad" : "good"}>{lastRead}</Note>
          )}
        </>
      }
      state={
        <StatePanel
          caption="Where login state lives, and whether the replica has caught up."
          badge={{
            label:
              auth.mode === "none"
                ? "logged out"
                : auth.mode === "jwt"
                  ? "JWT on phone"
                  : "session on Server A only",
            tone: auth.mode === "jwt" ? "good" : auth.mode === "session" ? "warn" : "bad",
          }}
          rows={[
            {
              label: "Server A sessions:",
              value: auth.sessions.A ? "sess_abc → minh" : "(empty)",
              highlight: auth.sessions.A,
            },
            {
              label: "Server B sessions:",
              value: auth.sessions.B ? "sess_abc → minh" : "(empty — never saw you)",
            },
            {
              label: "phone token:",
              value: auth.hasToken ? "JWT eyJhbGciOi…" : "(none)",
              highlight: auth.hasToken,
            },
            { label: "primary price:", value: `$${replica.primary}` },
            {
              label: "replica price:",
              value: `$${replica.replica}${replica.replica !== replica.primary ? "  ← stale" : "  ← in sync"}`,
              tone: replica.replica !== replica.primary ? "warn" : "good",
              highlight: replica.replica !== replica.primary,
            },
          ]}
        />
      }
    />
  );
}

// ------------------------------------------------------------------ D3 --

const principlesLesson: Lesson = {
  title: "The 9 principles, as one request",
  why: "Each principle prevents a concrete failure: double-bookings, 401s nobody can debug, unbounded lists, breaking shipped clients.",
  what: "Noun URLs, consistent naming, idempotency, auth, pagination, error envelope, versioning, statelessness, least-surprise status codes.",
  how: "Flip every toggle to its good side and send — the wire shows the request your choices actually produce.",
  tip: "In an interview, walk this checklist out loud against your endpoints table; it reads as senior-level completeness.",
  bad: "POST /createBooking {event_id, seatId} → 200 \"oops\"",
  good: "POST /v1/bookings + Idempotency-Key → 201 {id:42}",
  badWhy: "Action URL, mixed naming, no version, vague errors, wrong status — five small surprises that compound for every client.",
};

function Principles() {
  const wire = useWire();
  const [choices, setChoices] = useState<PrincipleChoices>(DEFAULT_CHOICES);
  const [sent, setSent] = useState<PrincipleChoices | null>(null);
  const scored = sent ? scorePrinciples(sent) : null;

  async function send() {
    const req = buildBookingRequest(choices);
    const res = bookingResponse(choices);
    await wire.fire(req, res);
    setSent(choices);
  }

  return (
    <ScenarioShell
      phoneTitle="Booking request builder"
      wire={wire}
      lesson={principlesLesson}
      onReset={() => {
        setChoices(DEFAULT_CHOICES);
        setSent(null);
        wire.resetLog();
      }}
      phone={
        <>
          <Note>
            Tap each row to flip it between its bad and good form. Goal: send a
            request that scores 9/9.
          </Note>
          <Predict
            question="You send with the auth header OFF. What comes back?"
            options={["201 Created anyway", "401 Unauthorized", "500 Server Error"]}
            answerIndex={1}
            explain="No credentials, no booking — 401. Whether the body helps you fix it depends on the error-envelope toggle."
          />
          {PRINCIPLES.map((p) => {
            const on = choices[p.id];
            return (
              <button
                key={p.id}
                type="button"
                disabled={wire.busy}
                aria-pressed={on}
                onClick={() =>
                  setChoices((prev) => ({ ...prev, [p.id]: !prev[p.id] }))
                }
                className="flex min-h-11 w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left focus-visible:outline-2 focus-visible:outline-violet-300 disabled:opacity-50"
                style={{
                  borderColor: on ? "rgba(102,187,106,0.6)" : "rgba(229,115,115,0.45)",
                  background: on ? "rgba(102,187,106,0.1)" : "rgba(229,115,115,0.07)",
                }}
              >
                <span
                  aria-hidden
                  className="shrink-0 text-[16px] font-bold"
                  style={{ color: on ? "#66bb6a" : "#e57373" }}
                >
                  {on ? "✓" : "✗"}
                </span>
                <span className="min-w-0">
                  <span className="block text-[14px] font-semibold text-zinc-50">
                    {p.label}
                  </span>
                  <span className="block font-mono text-[12px] break-all text-zinc-300">
                    {on ? p.good : p.bad}
                  </span>
                </span>
              </button>
            );
          })}
          <button type="button" disabled={wire.busy} onClick={send} className={primaryBtn}>
            Send booking request
          </button>
          {scored && (
            <Note tone={scored.score === 9 ? "good" : undefined}>
              {scored.score === 9
                ? "🏆 9/9 — every principle green. This is the request you'd defend in an interview."
                : `Scored ${scored.score}/9. Flip the red rows in the state panel and send again.`}
            </Note>
          )}
        </>
      }
      state={
        <StatePanel
          title="✅ Principles scorecard"
          caption={
            sent
              ? "Scored from the request you just sent."
              : "Not sent yet — build the request, then send it to score."
          }
          badge={
            scored
              ? {
                  label: `${scored.score} / 9`,
                  tone: scored.score === 9 ? "good" : scored.score >= 6 ? "warn" : "bad",
                }
              : { label: "— / 9", tone: "warn" }
          }
          rows={
            scored
              ? scored.results.map((r) => ({
                  label: `${r.pass ? "✓" : "✗"} ${r.label}:`,
                  value: r.detail,
                  tone: r.pass ? ("good" as const) : ("bad" as const),
                  highlight: !r.pass,
                }))
              : PRINCIPLES.map((p) => ({
                  label: `· ${p.label}:`,
                  value: "awaiting first send",
                }))
          }
        />
      }
    />
  );
}

// ------------------------------------------------------------------ D4 --

const interviewLesson: Lesson = {
  title: "Spend ~5 minutes on the API, then go deep",
  why: "Interviewers grade the hard part (contention, scaling, consistency). Burning 25 minutes on endpoints starves the part that differentiates you.",
  what: "A fixed order: clarify → resources → endpoints → auth/rate-limit → idempotency → pagination → errors/versioning → deep-dive.",
  how: "Rehearse the say-this lines until the sequence is automatic; budget each step and announce the transition to the deep-dive.",
  tip: "Literally say: “That covers the API surface in about five minutes — now let me go deep on the hard part.” Interviewers love the signal.",
  bad: "25 min perfecting endpoint names, 5 min left for seat contention",
  good: "5 min API checklist → 35 min on the hard problem",
  badWhy: "The API is table stakes; depth on the hard part is where the hire/no-hire signal lives.",
};

function Interview() {
  const wire = useWire();
  const [seed, setSeed] = useState(7);
  const [board, setBoard] = useState<string[]>(() => shuffledStepIds(7));
  const [selected, setSelected] = useState<string[]>([]);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [mistakes, setMistakes] = useState(0);
  const done = isComplete(selected);
  const elapsed = elapsedSeconds(selected);
  const script = scriptFor(selected);

  function shuffle(nextSeed: number) {
    setSeed(nextSeed);
    setBoard(shuffledStepIds(nextSeed));
    setSelected([]);
    setFeedback(null);
    setMistakes(0);
    wire.resetLog();
  }

  function tap(id: string) {
    if (selected.includes(id) || done) return;
    const verdict = validateStep(selected, id);
    if (!verdict.correct) {
      setMistakes((m) => m + 1);
      setFeedback(verdict.feedback);
      return;
    }
    const step = INTERVIEW_STEPS[selected.length];
    const next = [...selected, id];
    setSelected(next);
    setFeedback(
      next.length === INTERVIEW_STEPS.length
        ? `🏁 Script complete in ${TOTAL_BUDGET_SECONDS / 60} minutes of budget${mistakes ? ` (${mistakes} wrong tap${mistakes > 1 ? "s" : ""} along the way)` : ", zero wrong taps"}. Now go deep on the hard part.`
        : `✓ ${step.whyHere}`,
    );
    wire.push(
      { method: "SAY", path: `${next.length}. ${step.label} (~${step.seconds}s)` },
      {
        status: 200,
        body: { say: step.say },
        note: step.whyHere,
      },
    );
  }

  return (
    <ScenarioShell
      phoneTitle="Order the script"
      wire={wire}
      lesson={interviewLesson}
      onReset={() => shuffle(seed + 1)}
      phone={
        <>
          <Note>
            Tap the step cards in the order you&apos;d say them in a system-design
            interview. Correct taps build your script and spend the 5-minute
            budget.
          </Note>
          <div>
            <div className="flex items-baseline justify-between gap-2">
              <p className="text-[13px] font-semibold text-zinc-300">
                API budget: {elapsed}s / {TOTAL_BUDGET_SECONDS}s
              </p>
              <p className="font-mono text-[12px] text-zinc-400">
                step {Math.min(selected.length + 1, 8)} of 8
              </p>
            </div>
            <div
              className="mt-1.5 h-3 overflow-hidden rounded-full bg-white/10"
              role="progressbar"
              aria-valuenow={elapsed}
              aria-valuemin={0}
              aria-valuemax={TOTAL_BUDGET_SECONDS}
              aria-label="API-design time budget used"
            >
              <div
                className="h-full rounded-full transition-all"
                style={{
                  width: `${(elapsed / TOTAL_BUDGET_SECONDS) * 100}%`,
                  background: done ? "#66bb6a" : "#8b5cf6",
                }}
              />
            </div>
          </div>
          {board.map((id) => {
            const step = INTERVIEW_STEPS.find((s) => s.id === id);
            if (!step) return null;
            const position = selected.indexOf(id);
            const picked = position >= 0;
            return (
              <button
                key={id}
                type="button"
                disabled={picked}
                aria-pressed={picked}
                onClick={() => tap(id)}
                className="flex min-h-11 w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left focus-visible:outline-2 focus-visible:outline-violet-300 disabled:cursor-default"
                style={{
                  borderColor: picked
                    ? "rgba(102,187,106,0.6)"
                    : "rgba(255,255,255,0.15)",
                  background: picked
                    ? "rgba(102,187,106,0.12)"
                    : "rgba(255,255,255,0.04)",
                  opacity: picked ? 0.85 : 1,
                }}
              >
                <span
                  aria-hidden
                  className="flex size-7 shrink-0 items-center justify-center rounded-full font-mono text-[13px] font-bold"
                  style={{
                    background: picked ? "#66bb6a" : "rgba(255,255,255,0.1)",
                    color: picked ? "#052e12" : "#a1a1aa",
                  }}
                >
                  {picked ? position + 1 : "?"}
                </span>
                <span className="min-w-0 flex-1 text-[15px] font-semibold break-words text-zinc-50">
                  {step.label}
                </span>
                <span className="shrink-0 font-mono text-[12px] text-zinc-400">
                  ~{step.seconds}s
                </span>
              </button>
            );
          })}
          {feedback && (
            <Note tone={done ? "good" : feedback.startsWith("✓") ? "good" : "bad"}>
              {feedback}
            </Note>
          )}
          <button
            type="button"
            onClick={() => shuffle(seed + 1)}
            className={done ? primaryBtn : ghostBtn}
          >
            🔀 Shuffle and play again
          </button>
        </>
      }
      state={
        <StatePanel
          title="🎤 Your 5-minute script"
          caption="Each correct step adds its say-this line here (and a SAY entry on the wire)."
          badge={{
            label: done ? "complete · 5:00" : `${elapsed}s / ${TOTAL_BUDGET_SECONDS}s`,
            tone: done ? "good" : "warn",
          }}
          rows={
            script.length
              ? script.map((s, i) => ({
                  label: `${i + 1}. ${s.label} (~${s.seconds}s):`,
                  value: s.say,
                  highlight: i === script.length - 1 && !done,
                  tone: done ? ("good" as const) : undefined,
                }))
              : [{ label: "script:", value: "(empty — tap the first step)" }]
          }
        />
      }
    />
  );
}

export const scenariosD: ScenarioDef[] = [
  {
    id: "versioning",
    title: "Evolve without breaking clients",
    section: "09 · Principle 8",
    blurb:
      "Rename a field and watch the shipped old app render $NaN — then fix it additively or with /v2.",
    Component: Versioning,
  },
  {
    id: "stateless",
    title: "Statelessness + stale reads",
    section: "08 · Principle 4",
    blurb:
      "Session vs JWT across a load balancer and a restart, plus a replica that lags the primary.",
    Component: Stateless,
  },
  {
    id: "principles",
    title: "9 principles checklist",
    section: "08 · All 9 principles",
    blurb:
      "Build one booking request from nine toggles and score it /9 against every principle.",
    Component: Principles,
  },
  {
    id: "interview",
    title: "Interview takeaway: 5-minute API script",
    section: "15 · Interview takeaway",
    blurb:
      "Order the eight steps, spend the 5-minute budget, and leave with a say-this script.",
    Component: Interview,
  },
];
