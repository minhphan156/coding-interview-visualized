"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { motion } from "motion/react";
import {
  SHARD_KEY_VERDICTS,
  distributeUsers,
  hash32,
  hotSpotLoads,
  type ShardKey,
} from "@/lib/sharding/simulator";

const spring = { type: "spring", stiffness: 320, damping: 30 } as const;

const GREEN = "#66bb6a";
const RED = "#e57373";
const ORANGE = "#ffb74d";
const BLUE = "#64a0e8";
const PURPLE = "#a78bfa";

/* ── Shared chrome ─────────────────────────────────────────────── */

function Card({ children, accent = BLUE }: { children: ReactNode; accent?: string }) {
  return (
    <div style={{
      marginTop: 14, border: `1.5px solid ${accent}55`, background: "#141414",
      borderRadius: 12, padding: "12px 12px 10px", minWidth: 0,
    }}>
      {children}
    </div>
  );
}

function Title({ children }: { children: ReactNode }) {
  return (
    <div style={{ fontFamily: "monospace", fontSize: 12, fontWeight: 800, letterSpacing: "0.08em", textTransform: "uppercase", color: "#cccccc", marginBottom: 10 }}>
      ▶ Animated walkthrough — {children}
    </div>
  );
}

/** Stepper per visual-explainer motion guidance: opens on the last (complete)
 *  step, Play replays from step 1, never autoplays. */
function Stepper({ title, captions, render, accent = BLUE }: {
  title: string;
  captions: string[];
  render: (step: number) => ReactNode;
  accent?: string;
}) {
  const [step, setStep] = useState(captions.length - 1);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!playing) return;
    if (step >= captions.length - 1) return;
    const t = setTimeout(() => {
      setStep(step + 1);
      if (step + 1 >= captions.length - 1) setPlaying(false);
    }, 1700);
    return () => clearTimeout(t);
  }, [playing, step, captions.length]);

  const go = (next: number) => { setPlaying(false); setStep(Math.max(0, Math.min(next, captions.length - 1))); };

  return (
    <Card accent={accent}>
      <Title>{title}</Title>
      <div aria-live="polite">{render(step)}</div>
      <p style={{ fontSize: 14, lineHeight: 1.5, color: "#eeeeee", margin: "12px 0 10px", minHeight: 42 }}>
        <strong style={{ color: accent }}>Step {step + 1} of {captions.length}.</strong> {captions[step]}
      </p>
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <button type="button" onClick={() => go(step - 1)} disabled={step === 0}
          style={btn(step === 0)}>← Prev</button>
        <button type="button" onClick={() => { setStep(0); setPlaying(true); }}
          style={btn(false)}>{playing ? "⏸ Replaying…" : "▶ Replay"}</button>
        <button type="button" onClick={() => go(step + 1)} disabled={step >= captions.length - 1}
          style={btn(step >= captions.length - 1)}>Next →</button>
        <span style={{ display: "inline-flex", gap: 6, marginLeft: "auto" }} aria-hidden>
          {captions.map((_, i) => (
            <button key={i} type="button" aria-label={`Go to step ${i + 1}`}
              onClick={() => go(i)} style={{
                width: 22, height: 22, borderRadius: "50%", border: "1px solid #444",
                background: i === step ? accent : "transparent", padding: 0, cursor: "pointer",
              }} />
          ))}
        </span>
      </div>
    </Card>
  );
}

function btn(disabled: boolean): React.CSSProperties {
  return {
    minHeight: 40, padding: "8px 14px", borderRadius: 8, cursor: disabled ? "default" : "pointer",
    border: "1.5px solid #555", background: disabled ? "#222" : "#2a2a2a",
    color: disabled ? "#777" : "#f0f0f0", fontSize: 14, fontWeight: 700,
  };
}

function LoadBar({ load, color, label }: { load: number; color: string; label?: string }) {
  return (
    <div>
      <div aria-hidden style={{ height: 9, borderRadius: 4, background: "#2a2a2a", overflow: "hidden" }}>
        <motion.div animate={{ width: `${Math.max(2, Math.min(100, load))}%` }} transition={spring}
          style={{ height: "100%", background: color, borderRadius: 4 }} />
      </div>
      {label && <div style={{ fontSize: 11, color: "#888", textAlign: "center", marginTop: 3 }}>{label}</div>}
    </div>
  );
}

function Shard({ label, sub, load, hot = false, dim = false, color }: {
  label: string; sub: string; load: number; hot?: boolean; dim?: boolean; color?: string;
}) {
  const c = color ?? (hot ? RED : GREEN);
  return (
    <motion.div animate={{ opacity: dim ? 0.35 : 1 }} transition={spring}
      style={{
        flex: "1 1 0", minWidth: 0, border: `1.5px solid ${c}`,
        background: hot ? "#2a1515" : "#0f2a14", borderRadius: 10, padding: "8px 8px 10px",
      }}>
      <div style={{ fontFamily: "monospace", fontSize: 13, fontWeight: 800, color: c, textAlign: "center" }}>{label}</div>
      <div style={{ fontSize: 12, color: "#aaaaaa", textAlign: "center", lineHeight: 1.35, margin: "2px 0 8px" }}>{sub}</div>
      <LoadBar load={load} color={c} label={`load ${load}%`} />
    </motion.div>
  );
}

function Row({ children }: { children: ReactNode }) {
  return <div style={{ display: "flex", gap: 8, width: "100%", minWidth: 0 }}>{children}</div>;
}

function Box({ label, sub, color, dim = false }: { label: string; sub?: string; color: string; dim?: boolean }) {
  return (
    <motion.div animate={{ opacity: dim ? 0.35 : 1, scale: dim ? 0.97 : 1 }} transition={spring}
      style={{
        border: `1.5px solid ${color}`, background: "#141414", borderRadius: 10,
        padding: "10px 12px", textAlign: "center", fontFamily: "monospace", fontSize: 13,
        fontWeight: 800, color: "#f0f0f0", margin: "6px 0",
      }}>
      {label}
      {sub && <div style={{ fontSize: 12, fontWeight: 400, color: "#aaaaaa", marginTop: 2 }}>{sub}</div>}
    </motion.div>
  );
}

function Arrow({ label }: { label: string }) {
  return <div style={{ textAlign: "center", color: "#888", fontSize: 12, padding: "2px 0" }}>↓ {label}</div>;
}

/* ── 00 · The ceiling ──────────────────────────────────────────── */

export function CeilingAnimation() {
  return (
    <Stepper title="Ceiling → scale up → shard" accent={ORANGE}
      captions={[
        "Traffic grows: more users, more rows. One database is doing fine — for now.",
        "First move: scale up — bigger instance, more CPU and RAM. It buys time, not infinity.",
        "The ceiling: storage, writes, or reads saturate. Even big cloud databases top out.",
        "Only now does sharding earn its complexity: split the data across several machines.",
      ]}
      render={(step) => (
        <>
          {step === 0 && <>
            <Box label="App growing" sub="more users · more rows" color={BLUE} />
            <Arrow label="load 30%" />
            <Box label="One database" sub="comfortable" color={GREEN} />
            <LoadBar load={30} color={GREEN} label="30% load" />
          </>}
          {step === 1 && <>
            <Box label="Scale up" sub="bigger instance · more CPU · more RAM" color={BLUE} />
            <Arrow label="load 70%" />
            <Box label="One database, scaled up" sub="holding on" color={ORANGE} />
            <LoadBar load={70} color={ORANGE} label="70% load" />
          </>}
          {step === 2 && <>
            <Box label="One database, scaled up" sub="storage · writes · reads saturate" color={RED} />
            <LoadBar load={100} color={RED} label="100% — ceiling" />
            <p style={{ fontSize: 13, color: "#cccccc", marginTop: 8 }}>Aurora tops out ≈ 256 TiB. The box itself is full — math first.</p>
          </>}
          {step === 3 && <>
            <Box label="Shard the data" sub="split across several machines" color={BLUE} />
            <Row>
              <Shard label="Shard A" sub="slice 1" load={35} />
              <Shard label="Shard B" sub="slice 2" load={33} />
              <Shard label="Shard C" sub="slice 3" load={36} />
            </Row>
            <p style={{ fontSize: 13, color: "#cccccc", marginTop: 8 }}>Each shard is a full database — total capacity and throughput now add up.</p>
          </>}
        </>
      )} />
  );
}

/* ── 01 · Partitioning vs sharding ─────────────────────────────── */

export function PartitionAnimation() {
  return (
    <Stepper title="Partition pruning, then across machines" accent={BLUE}
      captions={[
        "One orders table: 500M rows, 2 TB. “Last month's orders” scans everything.",
        "Horizontal partitioning splits rows inside one instance — a monthly query prunes to one partition.",
        "Vertical partitioning splits columns instead: hot columns here, big rarely-read blobs there. Same rows, fewer columns.",
        "Sharding is the horizontal idea carried across machines: partitions become shards on separate boxes.",
      ]}
      render={(step) => {
        if (step === 0) return <>
          <Box label="orders — 500M rows · 2 TB" sub="one table, one instance" color={RED} />
          <p style={{ fontSize: 13, color: "#cccccc" }}>Query: “last month’s orders” → scans the whole 2 TB.</p>
        </>;
        if (step === 1) return <>
          <Row>
            <Shard label="2026_10" sub="partition" load={40} color={BLUE} />
            <Shard label="2026_11" sub="partition" load={40} color={BLUE} />
            <motion.div animate={{ boxShadow: `0 0 0 3px ${GREEN}` }} transition={spring}
              style={{ flex: "1 1 0", minWidth: 0 }}><Shard label="2026_12" sub="◀ query hits only this" load={40} /></motion.div>
          </Row>
          <p style={{ fontSize: 13, color: "#cccccc", marginTop: 8 }}>Partition pruning: one piece touched. Maintenance shrinks to one partition at a time.</p>
        </>;
        if (step === 2) return <>
          <Row>
            <Shard label="Hot columns" sub="id · status · total" load={55} color={ORANGE} />
            <Shard label="Cold columns" sub="notes · attachments (blobs)" load={20} color={PURPLE} />
          </Row>
          <p style={{ fontSize: 13, color: "#cccccc", marginTop: 8 }}>Vertical: same rows, split by column heat — still one instance.</p>
        </>;
        return <>
          <Row>
            <Shard label="Shard A" sub="on machine 1" load={45} />
            <Shard label="Shard B" sub="on machine 2" load={48} />
            <Shard label="Shard C" sub="on machine 3" load={44} />
          </Row>
          <p style={{ fontSize: 13, color: "#cccccc", marginTop: 8 }}>Horizontal, across machines: now capacity and write throughput actually grow.</p>
        </>;
      }} />
  );
}

/* ── 02 · Adding a shard ───────────────────────────────────────── */

export function AddShardAnimation() {
  return (
    <Stepper title="Growth becomes “add a box”" accent={GREEN}
      captions={[
        "Three shards carry the orders. Load is even — for now.",
        "Growth pushes every shard toward 80%. One giant machine would be the old answer.",
        "Add a 4th shard and move a slice of ids onto it: capacity rises without a bigger box.",
        "Scale-out: each new shard adds its own CPU, memory, and storage to the total.",
      ]}
      render={(step) => {
        if (step === 0) return <Row>
          <Shard label="Shard A" sub="orders 1–1M" load={45} />
          <Shard label="Shard B" sub="orders 1M–2M" load={50} />
          <Shard label="Shard C" sub="orders 2M–3M" load={42} />
        </Row>;
        if (step === 1) return <Row>
          <Shard label="Shard A" sub="orders 1–1M" load={82} hot />
          <Shard label="Shard B" sub="orders 1M–2M" load={86} hot />
          <Shard label="Shard C" sub="orders 2M–3M" load={80} hot />
        </Row>;
        if (step === 2) return <Row>
          <Shard label="Shard A" sub="orders 1–750K" load={45} />
          <Shard label="Shard B" sub="750K–1.5M" load={48} />
          <Shard label="Shard C" sub="1.5M–2.25M" load={44} />
          <motion.div initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={spring}>
            <Shard label="Shard D ◀ new" sub="2.25M–3M" load={46} />
          </motion.div>
        </Row>;
        return <>
          <Row>
            <Shard label="Shard A" sub="own CPU · RAM · disk" load={45} />
            <Shard label="Shard B" sub="own CPU · RAM · disk" load={48} />
            <Shard label="Shard C" sub="own CPU · RAM · disk" load={44} />
            <Shard label="Shard D" sub="own CPU · RAM · disk" load={46} />
          </Row>
          <p style={{ fontSize: 13, color: "#cccccc", marginTop: 8 }}>Total storage and throughput ≈ 4× a single shard. That horizontal growth is what you’re paying for.</p>
        </>;
      }} />
  );
}

/* ── 03 · Shard-key distribution (live figure) ─────────────────── */

export function ShardKeyAnimation() {
  const keys: ShardKey[] = ["user_id", "is_premium", "country", "created_at"];
  const [key, setKey] = useState<ShardKey>("user_id");
  const counts = useMemo(() => distributeUsers(key, 1000, 4), [key]);
  const max = Math.max(...counts);
  return (
    <Card accent={BLUE}>
      <Title>1,000 users, 4 shards — pick the key</Title>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }} role="group" aria-label="Shard key">
        {keys.map((k) => (
          <button key={k} type="button" onClick={() => setKey(k)} aria-pressed={key === k}
            style={{
              minHeight: 40, padding: "8px 12px", borderRadius: 8, cursor: "pointer",
              border: `1.5px solid ${key === k ? BLUE : "#555"}`,
              background: key === k ? "#1c2f4a" : "#222", color: "#f0f0f0",
              fontFamily: "monospace", fontSize: 13, fontWeight: 700,
            }}>{k}</button>
        ))}
      </div>
      <div style={{ display: "flex", gap: 8, width: "100%", minWidth: 0, alignItems: "flex-end" }}>
        {counts.map((c, i) => {
          const hot = c > max * 0.6 && c > 400;
          return (
            <motion.div key={i} style={{ flex: "1 1 0", minWidth: 0 }}>
              <div style={{ fontFamily: "monospace", fontSize: 13, fontWeight: 800, textAlign: "center", color: hot ? RED : GREEN }}>
                Shard {i}
              </div>
              <motion.div animate={{ height: Math.max(4, (c / 1000) * 110) }} transition={spring}
                style={{ marginTop: 6, minHeight: 4,
                  background: hot ? "#7a2a2a" : "#1d3a20", border: `1.5px solid ${hot ? RED : GREEN}`, borderRadius: 6 }} />
              <div style={{ textAlign: "center", fontFamily: "monospace", fontSize: 13, color: "#f0f0f0", marginTop: 4 }}>{c}</div>
            </motion.div>
          );
        })}
      </div>
      <p aria-live="polite" style={{ fontSize: 14, lineHeight: 1.5, color: "#eeeeee", margin: "12px 0 0" }}>{SHARD_KEY_VERDICTS[key]}</p>
    </Card>
  );
}

/* ── 04 · Range-based ──────────────────────────────────────────── */

export function RangeAnimation() {
  return (
    <Stepper title="Range scan hits one shard — new signups heat the last" accent={BLUE}
      captions={[
        "Ranges of user_id: shard 1 = 1–1M, shard 2 = 1M–2M, shard 3 = 2M–3M. Routing is a range check.",
        "Scan users 500K–600K: the whole range lives in shard 1. One shard answers, no scatter.",
        "New signups always land in the last range — shard 3 runs hot while old shards idle.",
        "Fix the heat, not the idea: split the last range as it grows, or hash when ranges aren't queried.",
      ]}
      render={(step) => {
        if (step === 0) return <Row>
          <Shard label="Shard 1" sub="users 1–1M" load={40} />
          <Shard label="Shard 2" sub="users 1M–2M" load={55} />
          <Shard label="Shard 3" sub="users 2M–3M" load={45} />
        </Row>;
        if (step === 1) return <>
          <Row>
            <motion.div animate={{ boxShadow: `0 0 0 3px ${GREEN}` }} transition={spring}><Shard label="Shard 1" sub="500K–600K lives here ✓" load={60} /></motion.div>
            <Shard label="Shard 2" sub="untouched" load={55} dim />
            <Shard label="Shard 3" sub="untouched" load={45} dim />
          </Row>
          <p style={{ fontSize: 13, color: "#cccccc", marginTop: 8 }}>Neighbors in key space are neighbors on the same shard — range scans stay cheap.</p>
        </>;
        if (step === 2) return <Row>
          <Shard label="Shard 1" sub="archive — idle" load={25} />
          <Shard label="Shard 2" sub="archive — idle" load={30} />
          <Shard label="Shard 3 🔥" sub="every new signup" load={98} hot />
        </Row>;
        return <Row>
          <Shard label="Shard 1" sub="users 1–1M" load={40} />
          <Shard label="Shard 2" sub="users 1M–2M" load={55} />
          <Shard label="Shard 3a" sub="users 2M–2.5M" load={50} />
          <Shard label="Shard 3b" sub="users 2.5M–3M" load={48} />
        </Row>;
      }} />
  );
}

/* ── 05 · Hash-based ───────────────────────────────────────────── */

export function HashAnimation() {
  const sample = useMemo(() => [1, 2, 3, 7, 42, 58, 913, 1000], []);
  const stats = useMemo(() => {
    let moved = 0;
    for (let id = 1; id <= 1000; id++) {
      if (hash32(`user:${id}`) % 4 !== hash32(`user:${id}`) % 5) moved++;
    }
    return { moved, pct: Math.round((moved / 1000) * 100) };
  }, []);
  const captions = [
    "hash(user_id) % 4 decides the shard — the same user lands on the same shard, every time.",
    "user 7 → hash → shard 3. user 58 → shard 0. user 913 → shard 2. Id neighbors scatter; load evens out.",
    `Grow 4 → 5 shards with plain modulo: ${stats.pct}% of 1,000 sampled users remap — almost every row moves.`,
    "Consistent hashing fixes growth: a new shard claims only a slice of the key space, so about 1 in 5 keys move.",
  ];
  return (
    <Stepper title="Modulo routing — and the growth trap" accent={PURPLE}
      captions={captions}
      render={(step) => {
        if (step === 0) return <>
          <Box label="user_id 42 → hash → bucket" sub="same user, same shard, every time" color={BLUE} />
          <Arrow label="hash % 4" />
          <Row>
            <Shard label="Shard 0" sub="hash % 4 = 0" load={48} />
            <Shard label="Shard 1" sub="hash % 4 = 1" load={52} />
            <Shard label="Shard 2" sub="hash % 4 = 2" load={46} />
            <Shard label="Shard 3" sub="hash % 4 = 3" load={50} />
          </Row>
        </>;
        if (step === 1) return <Row>
          {sample.slice(0, 3).map((id) => {
            const s = hash32(`user:${id}`) % 4;
            return (
              <motion.div key={id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={spring}
                style={{ flex: "1 1 0", minWidth: 0, textAlign: "center", border: `1.5px solid ${PURPLE}`, borderRadius: 10, padding: 10, background: "#1c1633" }}>
                <div style={{ fontFamily: "monospace", fontWeight: 800, color: "#f0f0f0" }}>user {id}</div>
                <div style={{ fontSize: 12, color: "#aaaaaa", margin: "4px 0" }}>hash % 4 = {s}</div>
                <div style={{ fontFamily: "monospace", fontWeight: 800, color: PURPLE }}>→ Shard {s}</div>
              </motion.div>
            );
          })}
        </Row>;
        if (step === 2) return <>
          <Row>
            {sample.map((id) => (
              <motion.div key={id} style={{ flex: "1 1 0", minWidth: 0, textAlign: "center", padding: 8,
                border: "1.5px dashed #555", borderRadius: 8 }}>
                <div style={{ fontFamily: "monospace", fontSize: 12, color: "#cccccc" }}>user {id}</div>
                <div style={{ fontSize: 12, color: "#888" }}>%4 → {hash32(`user:${id}`) % 4}</div>
                <div style={{ fontSize: 12, color: RED, fontWeight: 800 }}>%5 → {hash32(`user:${id}`) % 5} ✗</div>
              </motion.div>
            ))}
          </Row>
          <p style={{ fontSize: 13, color: "#cccccc", marginTop: 8 }}>The modulo result changes for almost every key — a giant, risky migration under load.</p>
        </>;
        return <>
          <div style={{ border: `1.5px solid ${PURPLE}`, borderRadius: 999, height: 92, position: "relative", overflow: "hidden", background: "#1c1633" }}>
            {["Shard 0", "Shard 1", "Shard 2", "Shard 3", "Shard 4 ◀ new"].map((s, i) => (
              <div key={s} style={{ position: "absolute", top: 0, bottom: 0, left: `${i * 20}%`, width: "20%",
                borderLeft: i ? "1px dashed #555" : undefined, display: "flex", alignItems: "center", justifyContent: "center",
                fontFamily: "monospace", fontSize: 11, fontWeight: 800, color: i === 4 ? ORANGE : "#cccccc" }}>{s}</div>
            ))}
          </div>
          <p style={{ fontSize: 13, color: "#cccccc", marginTop: 8 }}>Only keys in the new shard’s slice move — roughly 1 in 5, not almost all.</p>
        </>;
      }} />
  );
}

/* ── 06 · Directory-based ──────────────────────────────────────── */

export function DirectoryAnimation() {
  return (
    <Stepper title="Ask the directory first" accent={ORANGE}
      captions={[
        "Request for user 64 arrives. No formula decides — the directory does.",
        "Step 1: look up user_to_shard. user 64 → shard 0.",
        "Step 2: query shard 0 for the actual data. Two hops, every request.",
        "Moving a user is one mapping flip: point user 64 at shard 3 and the next request goes there. No rehashing the world.",
      ]}
      render={(step) => {
        if (step === 0) return <Box label="Request for user 64" color={BLUE} />;
        if (step === 1) return <>
          <Box label="Request for user 64" color={BLUE} />
          <Arrow label="1 · look up" />
          <motion.div animate={{ boxShadow: `0 0 0 3px ${ORANGE}` }} transition={spring}>
            <Box label="Directory: user_to_shard" sub="user 64 → shard 0" color={ORANGE} />
          </motion.div>
        </>;
        if (step === 2) return <>
          <Box label="Directory: user_to_shard" sub="user 64 → shard 0" color={ORANGE} />
          <Arrow label="2 · then query" />
          <Box label="Shard 0" sub="the actual data" color={GREEN} />
          <p style={{ fontSize: 13, color: "#cccccc" }}>Every request pays this lookup — and if the directory is down, healthy shards go unreachable.</p>
        </>;
        return <>
          <Box label="Directory: user_to_shard" sub="user 64 → shard 3 ◀ flipped" color={ORANGE} />
          <Arrow label="next request" />
          <Box label="Shard 3" sub="data moved once, mapping edited once" color={GREEN} />
          <p style={{ fontSize: 13, color: "#cccccc" }}>Total placement control — at the cost of the extra hop, forever.</p>
        </>;
      }} />
  );
}

/* ── 07 · Hot spots ────────────────────────────────────────────── */

export function HotSpotAnimation() {
  const modes: Array<{ label: string; loads: number[]; note: string; hotIdx: number | null }> = [
    { label: "Normal — ordinary users", loads: hotSpotLoads("normal"), note: "≈100 requests/min per shard. Hashing spread the keys evenly.", hotIdx: null },
    { label: "Celebrity arrives", loads: hotSpotLoads("celebrity"), note: "One account draws 1000× normal traffic — and every request shares one key, so hashing can't split it.", hotIdx: 1 },
    { label: "Isolate the hot key", loads: hotSpotLoads("isolated"), note: "A dedicated 5th shard carries the celebrity alone (directory-style move).", hotIdx: 4 },
    { label: "Salt the key instead", loads: hotSpotLoads("compound"), note: "hash(user_id + bucket) spreads today's traffic across all shards right now.", hotIdx: null },
  ];
  return (
    <Stepper title="One shard drowns while others idle" accent={RED}
      captions={modes.map((m) => `${m.label} — ${m.note}`)}
      render={(step) => {
        const m = modes[step];
        const maxLog = Math.log10(100_100 + 1);
        return <>
          <div style={{ display: "flex", gap: 10, alignItems: "stretch", height: 150 }}>
            {m.loads.map((load, i) => {
              const barPx = Math.max(6, Math.round((Math.log10(load + 1) / maxLog) * 130));
              const hot = i === m.hotIdx;
              return (
                <div key={i} style={{ flex: "1 1 0", minWidth: 0, height: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "flex-end" }}>
                  <span style={{ fontFamily: "monospace", fontSize: 11, color: hot ? RED : "#cccccc", marginBottom: 4 }}>
                    {load.toLocaleString()}/min
                  </span>
                  <motion.div animate={{ height: barPx }} transition={spring}
                    style={{ width: "100%", minHeight: 6, borderRadius: 6, background: hot ? "#7a2a2a" : "#1d3a20", border: `1.5px solid ${hot ? RED : GREEN}` }} />
                  <span style={{ fontFamily: "monospace", fontSize: 11, color: "#888", marginTop: 4 }}>
                    {i === 4 ? "Dedicated" : `Shard ${String.fromCharCode(65 + i)}`}
                  </span>
                </div>
              );
            })}
          </div>
          <p style={{ fontSize: 13, color: "#cccccc", marginTop: 8 }}>Bars use a log scale — a linear chart would hide the ordinary shards entirely.</p>
        </>;
      }} />
  );
}

/* ── 08 · Cross-shard scatter-gather ───────────────────────────── */

export function ScatterAnimation() {
  const visible = ["Shard 1", "Shard 2", "Shard 3", "Shard 4", "Shard 5", "Shard 6", "Shard 7", "Shard 8"];
  return (
    <Stepper title="Scatter, wait, merge — or don't" accent={ORANGE}
      captions={[
        "Aligned query: getProfile(user 12345) matches the shard key — 1 shard, fast.",
        "Global question: “top 10 posts” lives on every user shard. Scatter to all 64 shards and wait.",
        "Gather: merge and re-rank. You wait for the slowest of 64 shards — 64× the calls.",
        "Fix it: precompute trending with a background job and cache it. No scatter on the request path.",
      ]}
      render={(step) => {
        if (step === 0) return <>
          <Box label="getProfile(user 12345)" color={BLUE} />
          <Arrow label="matches shard key" />
          <Box label="1 shard ✓" sub="fast, simple" color={GREEN} />
        </>;
        if (step === 1) return <>
          <Box label="“Top 10 posts globally”" color={ORANGE} />
          <Arrow label="scatter: query all 64 shards" />
          <Row>
            {visible.map((s) => (
              <motion.div key={s} initial={{ opacity: 0.3 }} animate={{ opacity: 1, boxShadow: `0 0 0 2px ${ORANGE}` }} transition={spring}
                style={{ flex: "1 1 0", minWidth: 0, border: `1.5px solid ${ORANGE}`, borderRadius: 8, padding: 8, textAlign: "center", fontFamily: "monospace", fontSize: 11, color: "#f0f0f0" }}>{s}</motion.div>
            ))}
          </Row>
          <p style={{ fontSize: 13, color: "#cccccc", marginTop: 8 }}>… plus 56 more, each returning its own top 10.</p>
        </>;
        if (step === 2) return <>
          <Row>
            {visible.slice(0, 4).map((s) => <Shard key={s} label={s} sub="its top 10" load={62} color={ORANGE} />)}
          </Row>
          <Arrow label="gather: wait for all, merge, re-rank" />
          <Box label="Global top 10" sub="slowest shard sets latency" color={RED} />
          <p style={{ fontSize: 13, color: "#cccccc" }}>64× the calls, tail latency included — on every single request.</p>
        </>;
        return <>
          <Box label="Background job (precompute)" sub="scatters once, off the request path" color={PURPLE} />
          <Arrow label="cache trending for a few minutes" />
          <Box label="Cache → serve in 1 hop" sub="reads tolerate slight staleness" color={GREEN} />
        </>;
      }} />
  );
}

/* ── 09 · Saga ─────────────────────────────────────────────────── */

export function SagaAnimation() {
  const captions = [
    "Transfer A → B is a saga: steps with compensating actions, not one distributed transaction.",
    "Step 1: deduct $100 from A (shard 1). Balance A: 900. Success.",
    "Step 2 fails: adding to B (shard 2) errors. A is down $100, B never received it.",
    "Compensate: refund A (shard 1). Final state: A 1,000, B 500 — consistent again, eventually.",
  ];
  const render = (step: number) => {
    const a = step >= 1 ? (step === 3 ? 1000 : 900) : 1000;
    const b = 500;
    const status = step === 0 ? "ready" : step === 1 ? "A deducted ✓" : step === 2 ? "B failed ✗ — compensating…" : "refunded ✓ consistent";
    return <>
      <Row>
        <motion.div animate={{ scale: step === 1 || step === 3 ? 1.03 : 1 }} transition={spring}
          style={{ flex: "1 1 0", border: `1.5px solid ${step === 2 ? RED : GREEN}`, borderRadius: 10, padding: 12, textAlign: "center", background: "#0f2a14" }}>
          <div style={{ fontFamily: "monospace", fontWeight: 800, color: "#f0f0f0" }}>Account A · shard 1</div>
          <motion.div key={a} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={spring}
            style={{ fontFamily: "monospace", fontSize: 22, fontWeight: 800, color: step === 2 ? RED : GREEN }}>${a}</motion.div>
        </motion.div>
        <motion.div style={{ flex: "1 1 0", border: `1.5px solid ${step >= 2 ? RED : BLUE}`, borderRadius: 10, padding: 12, textAlign: "center", background: "#141414" }}>
          <div style={{ fontFamily: "monospace", fontWeight: 800, color: "#f0f0f0" }}>Account B · shard 2</div>
          <div style={{ fontFamily: "monospace", fontSize: 22, fontWeight: 800, color: "#cccccc" }}>${b}</div>
        </motion.div>
      </Row>
      <p style={{ fontSize: 13, color: "#cccccc", marginTop: 8, textAlign: "center" }}>Transfer $100 A → B · {status}</p>
    </>;
  };
  return <Stepper title="A saga with a refund compensation" accent={GREEN} captions={captions} render={render} />;
}
