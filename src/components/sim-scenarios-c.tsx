"use client";

// Group C scenarios: rate limiting · auth · actionable errors · status codes.
// Pure decisions live in "@/lib/api-design/scenarios-c"; this file is only
// phone controls + wiring each tap through the shared fake network.

import { useEffect, useState } from "react";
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
  type StateRow,
} from "@/components/sim-chrome";
import {
  AUTH_ACTIONS,
  BASE_IP,
  ERROR_SPECS,
  IDENTITIES,
  LOGIN_USER,
  RATE_LIMIT,
  RATE_WINDOW_SECONDS,
  actionById,
  attemptLogin,
  buildError,
  clientActionFor,
  createBooking,
  createJob,
  createRateState,
  decideAuth,
  distinctIpCount,
  identityById,
  ipForAttempt,
  maxIpCount,
  pollJob,
  type ActionId,
  type ClientAction,
  type ErrorKind,
  type IdentityId,
  type Job,
  type RateState,
} from "@/lib/api-design/scenarios-c";

function Banner({
  tone,
  children,
}: {
  tone: "good" | "bad" | "warn" | "info";
  children: React.ReactNode;
}) {
  const colors = {
    good: ["#66bb6a", "rgba(102,187,106,0.12)"],
    bad: ["#e57373", "rgba(229,115,115,0.12)"],
    warn: ["#ffb74d", "rgba(255,183,77,0.12)"],
    info: ["#a78bfa", "rgba(139,92,246,0.12)"],
  }[tone];
  return (
    <p
      className="rounded-xl border px-3 py-2.5 text-[14px] leading-relaxed break-words text-zinc-100"
      style={{ borderColor: colors[0], background: colors[1] }}
      role="status"
    >
      {children}
    </p>
  );
}

function Hint({ children }: { children: React.ReactNode }) {
  return <p className="text-[13px] leading-relaxed text-zinc-400">{children}</p>;
}

// ---------------------------------------------------------------------------
// C1 · Rate limiting
// ---------------------------------------------------------------------------

const rateLimitLesson: Lesson = {
  title: "Rate limiting: cap the IP and the account",
  why: "A login endpoint with no cap is a password-guessing machine: an attacker tries millions of passwords until one works. Limits turn that into a trickle.",
  what: "Two counters over a sliding window (here 5 attempts per simulated minute): per-IP stops one noisy machine; per-user stops guessing against one account from anywhere. Over the cap → 429 Too Many Requests + Retry-After.",
  how: "Check both counters before the password check, count only attempts that reached it (blocked retries must not extend the lockout), and tell the client exactly when to come back via Retry-After so honest clients back off instead of hammering.",
  tip: "Name both keys: per-IP alone fails against a botnet (many IPs, one victim); per-user alone lets one IP spray many accounts. Production adds per-IP+user, exponential lockouts, and CAPTCHA after N failures.",
  bad: "if (attempts > 1000) return 200 // 'slow down' in body",
  good: "429 + Retry-After: 42  { error: { code: 'rate_limited' } }",
  badWhy:
    "A 200 with a plea in the body is invisible to clients, proxies, and monitoring. 429 is the contract: status says stop, Retry-After says for how long.",
};

function RateLimitScenario() {
  const wire = useWire();
  const [distributed, setDistributed] = useState(false);
  const [rate, setRate] = useState<RateState>(() => createRateState());
  const [attemptSeq, setAttemptSeq] = useState(0);
  const [simNow, setSimNow] = useState(0);
  const [blockedUntil, setBlockedUntil] = useState<number | null>(null);
  const [blockedBy, setBlockedBy] = useState<string[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [resetKey, setResetKey] = useState(0);

  const remaining = blockedUntil === null ? 0 : Math.max(0, blockedUntil - simNow);
  const blocked = blockedUntil !== null && remaining > 0;

  // Accelerated simulated clock: 2 simulated seconds every 200ms (10×),
  // only while locked out, so the Retry-After countdown is watchable.
  useEffect(() => {
    if (blockedUntil === null) return;
    const timer = setInterval(() => {
      setSimNow((now) => {
        const next = Math.min(blockedUntil, now + 2);
        if (next >= blockedUntil) {
          setBlockedUntil(null);
          setBlockedBy([]);
          setMessage(
            "Window slid past the counted attempts — unlocked. Try logging in again: the counter restarts at 1/5.",
          );
        }
        return next;
      });
    }, 200);
    return () => clearInterval(timer);
  }, [blockedUntil]);

  function reset(nextDistributed: boolean) {
    setDistributed(nextDistributed);
    setRate(createRateState());
    setAttemptSeq(0);
    setSimNow(0);
    setBlockedUntil(null);
    setBlockedBy([]);
    setMessage(null);
    setResetKey((k) => k + 1);
    wire.resetLog();
  }

  async function login() {
    const seq = attemptSeq + 1;
    const ip = ipForAttempt(distributed, seq);
    const decision = attemptLogin(rate, { ip, user: LOGIN_USER, now: simNow });
    const attemptsLeft = Math.max(
      0,
      RATE_LIMIT - Math.max(decision.ipCount, decision.userCount),
    );
    await wire.fire(
      {
        method: "POST",
        path: "/login",
        headers: { "X-Forwarded-For": ip },
        body: { email: LOGIN_USER, password: "•••••• (wrong)" },
      },
      decision.allowed
        ? {
            status: 401,
            body: {
              error: { code: "invalid_credentials", message: "Wrong password" },
              attempts_left_in_window: attemptsLeft,
            },
            note: `401 — the attempt reached the password check and failed. Counters now: this IP ${decision.ipCount}/${RATE_LIMIT}, this account ${decision.userCount}/${RATE_LIMIT}. ${attemptsLeft} more before the cap.`,
          }
        : {
            status: 429,
            body: {
              error: { code: "rate_limited", message: "Too many login attempts" },
              headers: { "Retry-After": decision.retryAfterSeconds },
              blocked_by: decision.blockedBy,
            },
            note: `429 — capped by ${decision.blockedBy.join(" + ")} before the password was even checked. Retry-After: ${decision.retryAfterSeconds} simulated seconds (countdown runs 10× fast). Blocked retries are not counted, so they cannot extend the lockout.`,
          },
    );
    setRate(decision.state);
    setAttemptSeq(seq);
    if (decision.allowed) {
      setMessage(
        `Wrong password (401). Account counter ${decision.userCount}/${RATE_LIMIT} — keep spamming.`,
      );
    } else {
      setBlockedUntil(simNow + decision.retryAfterSeconds);
      setBlockedBy(decision.blockedBy);
      setMessage(
        `429 Too Many Requests — blocked by ${decision.blockedBy.join(" + ")}. Button locked until the countdown ends.`,
      );
    }
  }

  const inWindow = (hits: number[] | undefined) =>
    (hits ?? []).filter((t) => t > simNow - RATE_WINDOW_SECONDS).length;
  const userCount = inWindow(rate.byUser[LOGIN_USER]);
  const rows: StateRow[] = [
    {
      label: "attack mode:",
      value: distributed
        ? "distributed — every attempt from a fresh IP"
        : `one IP — all attempts from ${BASE_IP}`,
    },
    {
      label: "window:",
      value: `${RATE_LIMIT} attempts / ${RATE_WINDOW_SECONDS} simulated seconds (sliding)`,
    },
    {
      label: "per-user counter:",
      value: `${LOGIN_USER} → ${userCount}/${RATE_LIMIT}`,
      tone: userCount >= RATE_LIMIT ? "bad" : undefined,
      highlight: userCount >= RATE_LIMIT,
    },
    distributed
      ? {
          label: "per-IP counters:",
          value: `${distinctIpCount(rate)} IPs seen · max per IP ${maxIpCount(rate, simNow)}/${RATE_LIMIT} (never trips)`,
        }
      : {
          label: "per-IP counter:",
          value: `${BASE_IP} → ${inWindow(rate.byIp[BASE_IP])}/${RATE_LIMIT}`,
          tone: inWindow(rate.byIp[BASE_IP]) >= RATE_LIMIT ? "bad" : undefined,
          highlight: inWindow(rate.byIp[BASE_IP]) >= RATE_LIMIT,
        },
    {
      label: "blocked until:",
      value: blocked
        ? `t+${blockedUntil}s simulated · ${remaining}s left · by ${blockedBy.join(" + ")}`
        : "not blocked",
      tone: blocked ? "warn" : "good",
    },
    { label: "simulated clock:", value: `t+${simNow}s · ${attemptSeq} attempts sent` },
  ];

  return (
    <ScenarioShell
      phoneTitle="login form under attack"
      wire={wire}
      lesson={rateLimitLesson}
      onReset={() => reset(distributed)}
      state={
        <StatePanel
          caption="The server counts attempts per IP and per account — watch which counter reaches 5/5 in each mode."
          rows={rows}
          badge={{
            label: blocked ? `429 · retry in ${remaining}s` : `${userCount}/${RATE_LIMIT} attempts`,
            tone: blocked ? "bad" : userCount >= RATE_LIMIT - 1 ? "warn" : "good",
          }}
        />
      }
      phone={
        <>
          <div className="space-y-2">
            <label className="block text-[13px] font-semibold text-zinc-300">
              Email
              <input
                readOnly
                value={LOGIN_USER}
                className="mt-1 min-h-11 w-full rounded-xl border border-white/15 bg-black/40 px-3 text-[15px] text-zinc-100"
              />
            </label>
            <label className="block text-[13px] font-semibold text-zinc-300">
              Password (the attacker is guessing — always wrong)
              <input
                readOnly
                type="password"
                value="hunter2-guess"
                className="mt-1 min-h-11 w-full rounded-xl border border-white/15 bg-black/40 px-3 text-[15px] text-zinc-100"
              />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-2" role="group" aria-label="Attack mode">
            <button
              type="button"
              aria-pressed={!distributed}
              disabled={wire.busy}
              onClick={() => reset(false)}
              className={chipBtn}
              style={chipStyle(!distributed)}
            >
              One IP attacks
            </button>
            <button
              type="button"
              aria-pressed={distributed}
              disabled={wire.busy}
              onClick={() => reset(true)}
              className={chipBtn}
              style={chipStyle(distributed)}
            >
              Distributed IPs
            </button>
          </div>
          <Hint>
            {distributed
              ? "Botnet mode: each attempt comes from a new IP, so every per-IP counter sits at 1/5. Switching modes resets the counters."
              : "Single-machine mode: every attempt shares one IP, so both counters climb together. Switching modes resets the counters."}
          </Hint>
          <button
            type="button"
            disabled={wire.busy || blocked}
            onClick={login}
            className={primaryBtn}
          >
            {blocked
              ? `Locked — retry in ${remaining}s (simulated)`
              : "Log in (wrong password) — spam me"}
          </button>
          {message && (
            <Banner tone={blocked ? "bad" : "warn"}>{message}</Banner>
          )}
          <Predict
            key={resetKey}
            question="In distributed mode, which cap stops the attack?"
            options={[
              "Per-IP — 5 attempts from one address",
              "Per-user — 5 attempts against Minh's account, from anywhere",
              "Neither — distributed attacks cannot be rate limited",
            ]}
            answerIndex={1}
            explain="Each bot IP only tries once, so per-IP never trips. The per-user counter sees all attempts against the account regardless of source — that is the cap that fires. Try it above."
          />
        </>
      }
    />
  );
}

// ---------------------------------------------------------------------------
// C2 · Auth
// ---------------------------------------------------------------------------

const authLesson: Lesson = {
  title: "401 = who are you? 403 = not you, not this",
  why: "Every protected route answers two different questions. Mixing them up leaks information and breaks clients: a logged-in user told '401' will re-login forever instead of accepting they lack permission.",
  what: "Authentication (authn): prove who you are — no/invalid credentials → 401. Authorization (authz): given who you are, may you do this — wrong owner, missing role, wrong credential kind → 403. RBAC checks the role claim; ownership checks the specific object.",
  how: "API keys identify a calling service (partner integrations, server-to-server, easy to revoke per partner, no user session). JWTs carry a signed user identity + role claims the server verifies without a DB lookup — right for logged-in users, short-lived, never a shared secret baked into a mobile app.",
  tip: "Say the order out loud: authn first (401), then authz (403), then existence (404). And note the nuance: some APIs return 404 instead of 403 for other people's resources so attackers cannot enumerate valid ids.",
  bad: "if (!isOwner) return 401 // 'unauthorized'",
  good: "if (!user) 401; else if (!isOwner && role!=='admin') 403",
  badWhy:
    "401 means 'authenticate first' — the client will retry with fresh credentials and loop. The user IS authenticated; the honest answer is 403 forbidden.",
};

function AuthScenario() {
  const wire = useWire();
  const [identityId, setIdentityId] = useState<IdentityId>("none");
  const [eventExists, setEventExists] = useState(true);
  const [last, setLast] = useState<{ status: number; reason: string } | null>(null);
  const [resetKey, setResetKey] = useState(0);
  const identity = identityById(identityId);

  function reset() {
    setIdentityId("none");
    setEventExists(true);
    setLast(null);
    setResetKey((k) => k + 1);
    wire.resetLog();
  }

  async function act(actionId: ActionId) {
    const action = actionById(actionId);
    const decision = decideAuth(identityId, actionId, eventExists);
    const headers: Record<string, string> = {};
    if (identity.authHeader) {
      const splitAt = identity.authHeader.indexOf(": ");
      headers[identity.authHeader.slice(0, splitAt)] =
        identity.authHeader.slice(splitAt + 2);
    } else {
      headers.Authorization = "— not sent —";
    }
    await wire.fire(
      { method: action.method, path: action.path, headers },
      { status: decision.status, body: decision.body, note: decision.reason },
    );
    setLast({ status: decision.status, reason: decision.reason });
    if (actionId === "delete-event" && decision.status === 200) {
      setEventExists(false);
    }
  }

  const rows: StateRow[] = [
    { label: "identity:", value: `${identity.label} → ${identity.principal}` },
    {
      label: "credential / role:",
      value: `${identity.kind} · role=${identity.role}`,
    },
    { label: "booking 789 owner:", value: "Minh (user_42)" },
    { label: "booking 790 owner:", value: "Linh (user_77)" },
    {
      label: "event 123:",
      value: eventExists ? "exists" : "deleted (admin delete again → 404)",
      tone: eventExists ? undefined : "warn",
    },
    ...AUTH_ACTIONS.map((a) => ({
      label: `${a.method} ${a.path} allows:`,
      value: a.rule,
    })),
  ];

  return (
    <ScenarioShell
      phoneTitle="who is calling?"
      wire={wire}
      lesson={authLesson}
      onReset={reset}
      state={
        <StatePanel
          caption="Pick an identity, then try every route. Same route, different caller, different status."
          rows={rows}
          badge={
            last
              ? {
                  label: `last: ${last.status}`,
                  tone: last.status === 200 ? "good" : last.status === 401 ? "warn" : "bad",
                }
              : { label: "no calls yet", tone: "warn" }
          }
        />
      }
      phone={
        <>
          <Hint>1 · Choose the identity the phone sends:</Hint>
          <div className="grid grid-cols-2 gap-2" role="group" aria-label="Identity">
            {IDENTITIES.map((i) => (
              <button
                key={i.id}
                type="button"
                aria-pressed={identityId === i.id}
                disabled={wire.busy}
                onClick={() => setIdentityId(i.id)}
                className={chipBtn}
                style={chipStyle(identityId === i.id)}
              >
                {i.label}
              </button>
            ))}
          </div>
          <p className="rounded-xl bg-black/40 px-3 py-2 font-mono text-[12px] break-all text-zinc-300">
            {identity.authHeader ?? "(no auth header sent)"}
          </p>
          <Hint>2 · Try a route as that identity:</Hint>
          <div className="space-y-2">
            {AUTH_ACTIONS.map((a) => (
              <button
                key={a.id}
                type="button"
                disabled={wire.busy}
                onClick={() => act(a.id)}
                className={ghostBtn}
              >
                {a.label}
              </button>
            ))}
          </div>
          {last && (
            <Banner tone={last.status === 200 ? "good" : last.status === 401 ? "warn" : "bad"}>
              {last.reason}
            </Banner>
          )}
          <Predict
            key={resetKey}
            question="Minh (valid JWT) opens Linh's booking 790. 401 or 403?"
            options={[
              "401 — he is not authorized for that booking",
              "403 — he is authenticated, just not allowed this object",
              "404 — always, for everything",
            ]}
            answerIndex={1}
            explain="His JWT proves who he is, so authn passed. Ownership fails, and that is authorization: 403. (Returning 404 to hide existence is a deliberate variant some APIs choose — but 401 is simply wrong.)"
          />
        </>
      }
    />
  );
}

// ---------------------------------------------------------------------------
// C3 · Actionable errors
// ---------------------------------------------------------------------------

const errorsLesson: Lesson = {
  title: "Errors are part of the API contract",
  why: "Clients cannot read your mind — or your server logs. If every failure says 'failed', the app cannot tell 'fix the form' from 'retry in 30 seconds', so users get a generic shrug and support gets no request_id to look up.",
  what: "One envelope for every error: { error: { code, message, retryable, request_id, details? } }. code is stable and machine-readable (clients switch on it, never on message text); details carries field-level facts; retryable says whether the same request could ever succeed.",
  how: "400 validation → fix input. 404/409 → do not retry as-is (409 seat taken: refresh, pick another). 429/500 → retry with backoff + jitter, honoring Retry-After; writes need an idempotency key so a retry cannot double-charge.",
  tip: "Pair each status with its client behavior when you answer: '409 is not retryable as-is; 500 is, with backoff.' That sentence is what interviewers are listening for.",
  bad: '500 { "error": "failed" }  // for everything',
  good: '409 { error: { code: "seat_taken", retryable: false, request_id: "req_0042" } }',
  badWhy:
    "Same body for a typo and a server crash forces the client to guess — and guessing means retrying validation errors forever or giving up on transient 500s.",
};

type LastError = {
  kind: ErrorKind;
  status: number;
  specCode: string;
  specRetryable: boolean;
  requestSeq: number;
  vague: boolean;
  client: ClientAction;
};

function ErrorsScenario() {
  const wire = useWire();
  const [vague, setVague] = useState(false);
  const [seq, setSeq] = useState(0);
  const [last, setLast] = useState<LastError | null>(null);
  const [resetKey, setResetKey] = useState(0);

  function reset() {
    setVague(false);
    setSeq(0);
    setLast(null);
    setResetKey((k) => k + 1);
    wire.resetLog();
  }

  async function trigger(kind: ErrorKind) {
    const spec = ERROR_SPECS.find((s) => s.kind === kind) ?? ERROR_SPECS[0];
    const requestSeq = seq + 1;
    const built = buildError(kind, requestSeq, vague);
    const client = clientActionFor(built.body);
    await wire.fire(
      {
        method: spec.method,
        path: spec.path,
        body: spec.requestBody ?? undefined,
      },
      {
        status: built.status,
        body: built.body,
        note: vague
          ? `${built.status} with { error: "failed" } — the status survives, everything actionable is gone. The phone cannot tell whether to fix input, wait, or give up.`
          : `${built.status} envelope: code=${spec.code}, retryable=${spec.retryable}. The client switches on code, shows a specific message, and knows its next move. request_id req_${String(requestSeq).padStart(4, "0")} is what support would look up.`,
      },
    );
    setSeq(requestSeq);
    setLast({
      kind,
      status: built.status,
      specCode: spec.code,
      specRetryable: spec.retryable,
      requestSeq,
      vague,
      client,
    });
  }

  const rows: StateRow[] = last
    ? [
        { label: "mode:", value: last.vague ? "vague errors" : "detailed envelope" },
        {
          label: "last error (server truth):",
          value: `${last.status} ${last.specCode} · retryable=${last.specRetryable}`,
          tone: last.status >= 500 ? "bad" : "warn",
        },
        {
          label: "client knows retryable?",
          value:
            last.client.retryable === null
              ? "unknown — envelope did not say"
              : String(last.client.retryable),
          tone: last.client.retryable === null ? "bad" : "good",
        },
        {
          label: "what client should do:",
          value: last.client.label,
          highlight: !last.vague,
          tone: last.vague ? "bad" : undefined,
        },
        {
          label: "request_id:",
          value: last.vague
            ? "none sent — support cannot find this in logs"
            : `req_${String(last.requestSeq).padStart(4, "0")}`,
        },
      ]
    : [
        { label: "mode:", value: vague ? "vague errors" : "detailed envelope" },
        { label: "last error:", value: "none yet — trigger one on the phone" },
      ];

  return (
    <ScenarioShell
      phoneTitle="things going wrong"
      wire={wire}
      lesson={errorsLesson}
      onReset={reset}
      state={
        <StatePanel
          caption="Server truth vs what the client can actually know from the response body."
          rows={rows}
          badge={
            last
              ? {
                  label: last.vague
                    ? `${last.status} · client: unknown`
                    : `${last.status} · retryable=${last.specRetryable}`,
                  tone: last.vague ? "bad" : last.specRetryable ? "warn" : "good",
                }
              : { label: "no errors yet", tone: "warn" }
          }
        />
      }
      phone={
        <>
          <div className="grid grid-cols-2 gap-2" role="group" aria-label="Error mode">
            <button
              type="button"
              aria-pressed={!vague}
              disabled={wire.busy}
              onClick={() => {
                setVague(false);
                setLast(null);
              }}
              className={chipBtn}
              style={chipStyle(!vague)}
            >
              Detailed envelope
            </button>
            <button
              type="button"
              aria-pressed={vague}
              disabled={wire.busy}
              onClick={() => {
                setVague(true);
                setLast(null);
              }}
              className={chipBtn}
              style={chipStyle(vague)}
            >
              Vague errors
            </button>
          </div>
          <Hint>
            {vague
              ? 'Vague mode: every failure returns { error: "failed" }. Trigger the same failures and watch what the phone can show.'
              : "Detailed mode: every failure returns the full envelope. Trigger each one, then flip to vague and compare."}
          </Hint>
          <div className="space-y-2">
            {ERROR_SPECS.map((spec) => (
              <button
                key={spec.kind}
                type="button"
                disabled={wire.busy}
                onClick={() => trigger(spec.kind)}
                className={ghostBtn}
              >
                {spec.triggerLabel}
              </button>
            ))}
          </div>
          {last ? (
            <Banner tone={last.vague ? "bad" : "warn"}>
              <span className="font-semibold">Phone shows: </span>
              “{last.client.phoneMessage}”
              {last.vague
                ? " — generic, because the envelope gave it nothing else."
                : " — derived from code + message + details in the envelope."}
            </Banner>
          ) : (
            <Hint>The phone&apos;s user-facing message will appear here, derived only from the response envelope.</Hint>
          )}
          <Predict
            key={resetKey}
            question="Which of these is retryable as-is?"
            options={[
              "409 seat taken — retry until the seat frees up",
              "500 server bug — retry with backoff; 409 needs a different seat",
              "Both — always retry everything",
            ]}
            answerIndex={1}
            explain="Retrying the same seat just conflicts again (retryable=false: refresh and pick another). A 500 is transient, so retryable=true — with exponential backoff, and an idempotency key if the request writes."
          />
        </>
      }
    />
  );
}

// ---------------------------------------------------------------------------
// C4 · Status codes
// ---------------------------------------------------------------------------

const statusLesson: Lesson = {
  title: "200 read it · 201 made it · 202 working on it · 204 done, nothing to show",
  why: "The status code is the first thing every client, proxy, and monitor reads. '200 for everything' forces clients to parse bodies to learn whether anything was created, queued, or deleted.",
  what: "GET success → 200 with the resource. POST that creates → 201 Created + Location header pointing at the new resource. POST that starts async work → 202 Accepted + a job id to poll. DELETE success with nothing to return → 204 No Content, empty body.",
  how: "202 is a promise of acceptance, not completion: return a status URL (GET /jobs/{id}) and let the client poll with backoff — or skip polling entirely with a webhook the server calls when the job finishes. Polling is simpler; webhooks are kinder at scale.",
  tip: "Distinguish 201 vs 202 by asking 'does the resource exist yet?' Created → 201 + Location. Merely queued → 202 + job. That one question answers most status-code follow-ups.",
  bad: "POST /reports/export → 200 { ok: true } // done? queued?",
  good: "POST /reports/export → 202 { job_id, poll: '/jobs/job_1' }",
  badWhy:
    "200 claims the request fully succeeded. If the export takes 40 seconds, the client has no job handle, nothing to poll, and no way to know when the file exists.",
};

function StatusCodesScenario() {
  const wire = useWire();
  const [bookingSeq, setBookingSeq] = useState(0);
  const [created, setCreated] = useState<{ id: number; location: string }[]>([]);
  const [jobSeq, setJobSeq] = useState(0);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [seedBookingExists, setSeedBookingExists] = useState(true);
  const [message, setMessage] = useState<string | null>(null);

  const activeJob = [...jobs].reverse().find((j) => j.status !== "done");
  const latestJob = jobs[jobs.length - 1];

  function reset() {
    setBookingSeq(0);
    setCreated([]);
    setJobSeq(0);
    setJobs([]);
    setSeedBookingExists(true);
    setMessage(null);
    wire.resetLog();
  }

  async function getEvent() {
    await wire.fire(
      { method: "GET", path: "/events/123" },
      {
        status: 200,
        body: { event_id: 123, title: "Concert", seats_left: 42 },
        note: "200 OK — a plain read: the resource exists and comes back in the body. Nothing was created.",
      },
    );
    setMessage("200 — event loaded. Reads that succeed are 200.");
  }

  async function postBooking() {
    const seq = bookingSeq + 1;
    const result = createBooking(seq);
    await wire.fire(
      {
        method: "POST",
        path: "/bookings",
        body: { event_id: 123, seat: "A12", qty: 1 },
      },
      {
        status: result.status,
        body: result.body,
        note: `201 Created — a new resource exists now, and the Location header (${result.location}) says where. The client can GET it, share it, or DELETE it without guessing the id.`,
      },
    );
    setBookingSeq(seq);
    setCreated((prev) => [...prev, { id: 900 + seq, location: result.location }]);
    setMessage(`201 — booking created at ${result.location} (see Location header).`);
  }

  async function postExport() {
    const seq = jobSeq + 1;
    const job = createJob(seq);
    await wire.fire(
      { method: "POST", path: "/reports/export", body: { format: "csv" } },
      {
        status: 202,
        body: {
          job_id: job.id,
          status: "queued",
          headers: { Location: `/jobs/${job.id}` },
          poll: `GET /jobs/${job.id}`,
        },
        note: "202 Accepted — the export is queued, NOT done. The server hands back a job id + status URL instead of holding the request open for 40 seconds.",
      },
    );
    setJobSeq(seq);
    setJobs((prev) => [...prev, job]);
    setMessage(`202 — export accepted as ${job.id}. Now poll the job until it is done.`);
  }

  async function poll() {
    if (!activeJob) return;
    const result = pollJob(activeJob);
    await wire.fire(
      { method: "GET", path: `/jobs/${activeJob.id}` },
      { status: result.status, body: result.body, note: result.note },
    );
    setJobs((prev) => prev.map((j) => (j.id === result.job.id ? result.job : j)));
    setMessage(
      result.job.status === "done"
        ? `Job done after ${result.job.pollCount} polls — download: ${result.job.downloadUrl}`
        : `Still processing (poll ${result.job.pollCount}). Poll again — in production, back off between polls or use a webhook.`,
    );
  }

  async function deleteSeedBooking() {
    if (seedBookingExists) {
      await wire.fire(
        { method: "DELETE", path: "/bookings/789" },
        {
          status: 204,
          body: {},
          note: "204 No Content — deleted, and there is nothing meaningful to return, so the body is empty. Not 200 with { ok: true }.",
        },
      );
      setSeedBookingExists(false);
      setMessage("204 — booking 789 deleted, empty body. Delete it again to see the follow-up.");
    } else {
      await wire.fire(
        { method: "DELETE", path: "/bookings/789" },
        {
          status: 404,
          body: { error: { code: "not_found", message: "Booking 789 not found" } },
          note: "404 — it is already gone. (Some APIs keep DELETE idempotent and answer 204 again; either is defensible if documented — silently succeeding is the friendlier contract.)",
        },
      );
      setMessage("404 — booking 789 was already deleted. Reset to restore it.");
    }
  }

  const rows: StateRow[] = [
    {
      label: "booking 789:",
      value: seedBookingExists ? "exists" : "deleted (204)",
      tone: seedBookingExists ? undefined : "warn",
    },
    {
      label: "created bookings:",
      value:
        created.length === 0
          ? "none yet — POST /bookings creates one (201)"
          : created.map((b) => `${b.id} @ ${b.location}`).join(" · "),
    },
    ...(jobs.length === 0
      ? [{ label: "jobs:", value: "none yet — POST /reports/export queues one (202)" }]
      : jobs.map((j) => ({
          label: `${j.id}:`,
          value:
            j.status === "done"
              ? `done · polls=${j.pollCount} · ${j.downloadUrl}`
              : `${j.status} · polls=${j.pollCount}`,
          tone: j.status === "done" ? ("good" as const) : ("warn" as const),
          highlight: j.status === "done",
        }))),
  ];

  return (
    <ScenarioShell
      phoneTitle="four ways to succeed"
      wire={wire}
      lesson={statusLesson}
      onReset={reset}
      state={
        <StatePanel
          caption="Jobs table: watch status walk queued → processing → done as you poll."
          rows={rows}
          badge={{
            label: latestJob
              ? `${latestJob.id}: ${latestJob.status} · polls ${latestJob.pollCount}`
              : "no jobs yet",
            tone: latestJob?.status === "done" ? "good" : "warn",
          }}
        />
      }
      phone={
        <>
          <div className="space-y-2">
            <button type="button" disabled={wire.busy} onClick={getEvent} className={ghostBtn}>
              GET /events/123 → 200
            </button>
            <button type="button" disabled={wire.busy} onClick={postBooking} className={ghostBtn}>
              POST /bookings → 201 + Location
            </button>
            <button type="button" disabled={wire.busy} onClick={postExport} className={ghostBtn}>
              POST /reports/export → 202 + job
            </button>
            <button
              type="button"
              disabled={wire.busy || !activeJob}
              onClick={poll}
              className={primaryBtn}
            >
              {activeJob
                ? `Poll ${activeJob.id} (${activeJob.status}, ${activeJob.pollCount} polls so far)`
                : latestJob
                  ? "Poll job — latest is done, export again for a new one"
                  : "Poll job — start an export first"}
            </button>
            <button
              type="button"
              disabled={wire.busy}
              onClick={deleteSeedBooking}
              className={ghostBtn}
            >
              {seedBookingExists
                ? "DELETE /bookings/789 → 204 (no body)"
                : "DELETE /bookings/789 again → ?"}
            </button>
          </div>
          {message && (
            <Banner tone={latestJob?.status === "done" ? "good" : "info"}>
              {message}
            </Banner>
          )}
          <Hint>
            The export needs 3 polls (processing → processing → done). A webhook would flip
            this around: the server calls you when it finishes, no polling loop.
          </Hint>
        </>
      }
    />
  );
}

// ---------------------------------------------------------------------------

export const scenariosC: ScenarioDef[] = [
  {
    id: "rate-limit",
    title: "Rate limiting: 429 + Retry-After",
    section: "14 · Rate limiting",
    blurb:
      "Spam a login form from one IP, then from a botnet of fresh IPs — and see which counter (per-IP vs per-user) actually stops each attack.",
    Component: RateLimitScenario,
  },
  {
    id: "auth",
    title: "Auth: 401 vs 403, keys vs JWT, RBAC",
    section: "13 · Auth",
    blurb:
      "Swap identities — anonymous, partner API key, JWT user, JWT admin — and try the same four routes to feel where 401 ends and 403 begins.",
    Component: AuthScenario,
  },
  {
    id: "errors",
    title: "Actionable errors",
    section: "12 · Errors",
    blurb:
      "Trigger 400/404/409/429/500 with a proper error envelope, then flip to vague { error: \"failed\" } and watch the client lose its next move.",
    Component: ErrorsScenario,
  },
  {
    id: "status-codes",
    title: "Status codes: 200 / 201 / 202",
    section: "12 · Errors and versioning",
    blurb:
      "Read (200), create (201 + Location), queue an export (202) and poll the job to done, then delete (204, no body).",
    Component: StatusCodesScenario,
  },
];
