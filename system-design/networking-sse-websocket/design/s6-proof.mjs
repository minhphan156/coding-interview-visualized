// S6 mobile proof via Chromium headless CDP (no playwright dependency).
// Uses the already-running headless chrome on PORT (started by caller) or spawns one.
import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";

const PROOF = "system-design/networking-sse-websocket/design/proof";
const BASE = "http://localhost:4317/system-design/networking";
const PORT = 9223;

const spawned = process.env.CHROME_PORT ? null : spawn("/snap/bin/chromium", [
  "--headless=new", "--no-sandbox", "--disable-gpu",
  `--remote-debugging-port=${PORT}`,
  "about:blank",
], { stdio: "ignore" });

for (let i = 0; i < 30; i++) {
  try { await fetch(`http://127.0.0.1:${PORT}/json/version`); break; }
  catch { await new Promise((r) => setTimeout(r, 250)); }
}

// Create a target and get its ws url.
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

// 1) Question screen.
await evaluate(`(() => {
  const cards = document.querySelectorAll(".net-lesson-card");
  if (cards[0]) cards[0].click();
  return "clicked";
})()`);
await new Promise((r) => setTimeout(r, 800));
for (let i = 0; i < 6; i++) {
  const done = await evaluate(`(() => {
    const btns = [...document.querySelectorAll(".net-btn")];
    const b = btns.find(x => x.textContent.includes("Got it — continue"));
    if (b) { b.click(); return "adv"; }
    return "stop";
  })()`);
  if (done === "stop") break;
  await new Promise((r) => setTimeout(r, 300));
}
await shot("s6-question-390.png");

// 2) Feedback screen.
await evaluate(`(() => {
  const a = document.querySelector(".net-answer-card");
  if (a) a.click();
  return "sel";
})()`);
await new Promise((r) => setTimeout(r, 300));
await evaluate(`(() => {
  const b = [...document.querySelectorAll(".net-btn")].find(x => x.textContent.trim() === "Check");
  if (b) b.click();
  return "chk";
})()`);
await new Promise((r) => setTimeout(r, 400));
await shot("s6-feedback-390.png");

// 3) Matching screen.
for (let i = 0; i < 8; i++) {
  await evaluate(`(() => {
    const c = [...document.querySelectorAll(".net-btn")].find(x => x.textContent.trim() === "Continue");
    if (c) c.click();
    return "c";
  })()`);
  await new Promise((r) => setTimeout(r, 300));
  const hasMatch = await evaluate(`document.querySelectorAll(".net-match-grid").length > 0`);
  if (hasMatch) break;
}
await shot("s6-matching-390.png");

// 4) 393x852 sanity.
await send("Emulation.setDeviceMetricsOverride", {
  width: 393, height: 852, deviceScaleFactor: 2, mobile: true,
});
await shot("s6-question-393.png");

ws.close();
if (spawned) spawned.kill();
console.log("done");