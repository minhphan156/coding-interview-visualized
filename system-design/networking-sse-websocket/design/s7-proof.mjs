// S7 proof: consolidated /system-design/ session — path with units,
// networking question, flash-card question, complete screen. Mobile 390x844.
import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";

const PROOF = "system-design/networking-sse-websocket/design/proof";
const BASE = "http://localhost:4317/system-design/";
const PORT = 9224;

const spawned = process.env.CHROME_PORT ? null : spawn("/snap/bin/chromium", [
  "--headless=new", "--no-sandbox", "--disable-gpu",
  `--remote-debugging-port=${PORT}`,
  "about:blank",
], { stdio: "ignore" });

for (let i = 0; i < 30; i++) {
  try { await fetch(`http://127.0.0.1:${PORT}/json/version`); break; }
  catch { await new Promise((r) => setTimeout(r, 250)); }
}

const res = await fetch(`http://127.0.0.1:${PORT}/json/new`, { method: "PUT" });
const target = await res.json();
const { WebSocket } = globalThis;
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  ws.addEventListener("open", resolve, { once: true });
  ws.addEventListener("error", reject, { once: true });
});

let id = 0;
const pending = new Map();
ws.addEventListener("message", (msg) => {
  const data = JSON.parse(msg.data);
  if (data.id && pending.has(data.id)) {
    pending.get(data.id)(data);
    pending.delete(data.id);
  }
});
const send = (method, params = {}) => new Promise((resolve) => {
  const myId = ++id;
  pending.set(myId, resolve);
  ws.send(JSON.stringify({ id: myId, method, params }));
});

await send("Page.enable");
await send("Emulation.setDeviceMetricsOverride", {
  width: 390, height: 844, deviceScaleFactor: 2, mobile: true,
});
await send("Page.navigate", { url: BASE });
await new Promise((r) => setTimeout(r, 2500));

async function evaluate(expression) {
  const r = await send("Runtime.evaluate", { expression, returnByValue: true });
  return r.result?.result?.value;
}
async function shot(name) {
  const r = await send("Page.captureScreenshot", { format: "png" });
  writeFileSync(`${PROOF}/${name}`, Buffer.from(r.result.data, "base64"));
  console.log("saved", name);
}

// 1) Path with units: networking lessons + flash-card rounds.
await shot("s7-path-mobile.png");

// 2) Networking question: click first lesson, advance past teach steps.
await evaluate(`document.querySelectorAll(".net-lesson-card")[0].click()`);
await new Promise((r) => setTimeout(r, 600));
for (let i = 0; i < 6; i++) {
  const done = await evaluate(`(() => {
    const b = [...document.querySelectorAll(".net-btn")].find(x => x.textContent.includes("Got it — continue"));
    if (b) { b.click(); return "adv"; }
    return "stop";
  })()`);
  if (done === "stop") break;
  await new Promise((r) => setTimeout(r, 250));
}
await shot("s7-networking-question-mobile.png");

// 3) Flash-card question: seed localStorage so flash rounds are unlocked,
// reload, then click a flash-card round lesson.
await evaluate(`(() => {
  const key = "coding-interview-visualized:networking-study:v1";
  const cur = JSON.parse(window.localStorage.getItem(key) || "{}");
  const completed = cur.completed || {};
  for (const id of ["direction","why-not-always-websocket","handshake","https-tls-wss","tcp-underneath","layers-and-heartbeat"]) {
    completed[id] = { xp: 10, accuracy: 100 };
  }
  window.localStorage.setItem(key, JSON.stringify({ ...cur, completed }));
  return "seeded";
})()`);
await send("Page.navigate", { url: BASE });
await new Promise((r) => setTimeout(r, 2000));
const fcClicked = await evaluate(`(() => {
  const cards = [...document.querySelectorAll(".net-lesson-card")];
  const fc = cards.find(c => c.textContent.includes("Round 1"));
  if (fc) { fc.click(); return "ok"; }
  return "miss:" + cards.length;
})()`);
console.log("flash lesson click:", fcClicked);
await new Promise((r) => setTimeout(r, 600));
await shot("s7-flashcard-question-mobile.png");

// 4) Complete screen: answer through the flash-card round (10 questions).
// Separate evaluates per action so React state settles between clicks.
for (let i = 0; i < 40; i++) {
  await evaluate(`(() => { const a = document.querySelector(".net-answer-card"); if (a) a.click(); })()`);
  await new Promise((r) => setTimeout(r, 150));
  await evaluate(`(() => { const b = [...document.querySelectorAll(".net-btn")].find(x => x.textContent.trim() === "Check"); if (b && !b.disabled) b.click(); })()`);
  await new Promise((r) => setTimeout(r, 250));
  const done = await evaluate(`(() => { const c = [...document.querySelectorAll(".net-btn")].find(x => x.textContent.trim() === "Continue"); if (c) { c.click(); return "c"; } return "s"; })()`);
  await new Promise((r) => setTimeout(r, 250));
  if (done === "s") break;
}
// Verify we are on the complete screen before shooting.
const onComplete = await evaluate(`document.querySelectorAll(".net-complete-headline").length > 0`);
console.log("complete screen:", onComplete);
if (!onComplete) {
  const state = await evaluate(`(() => {
    const h = document.querySelector(".net-review-headline, .net-question-headline, .net-complete-headline");
    return h ? h.textContent.slice(0, 80) : "none";
  })()`);
  console.log("current headline:", state);
}
await shot("s7-complete-mobile.png");

ws.close();
if (spawned) spawned.kill();
console.log("done");