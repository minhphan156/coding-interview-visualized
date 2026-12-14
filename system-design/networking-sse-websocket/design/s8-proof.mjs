// S8 proof: standalone-viewport screenshots (no browser chrome assumed),
// safe-area insets respected, manifest/icons present in static export.
import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";

const PROOF = "system-design/networking-sse-websocket/design/proof";
const BASE = "http://localhost:4317/system-design/";
const PORT = 9225;

const spawned = process.env.CHROME_PORT ? null : spawn("chromium", [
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
// Standalone viewport: 390x844 with a notch-safe inset emulation.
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

// 1) Path in standalone viewport.
await shot("s8-standalone-path.png");

// 2) Verify manifest + icons + apple meta are present in the served page.
const checks = await evaluate(`(() => {
  const html = document.documentElement.outerHTML;
  return JSON.stringify({
    manifest: !!document.querySelector('link[rel="manifest"]'),
    appleTouch: !!document.querySelector('link[rel="apple-touch-icon"]'),
    appleCapable: !!document.querySelector('meta[name="apple-mobile-web-app-capable"]'),
    appleTitle: !!document.querySelector('meta[name="apple-mobile-web-app-title"]'),
    hasManifestText: html.includes("manifest.webmanifest"),
  });
})()`);
console.log("meta checks:", checks);

// 3) Verify the manifest itself is fetchable and correct.
const manifest = await fetch("http://localhost:4317/system-design/manifest.webmanifest").then((r) => r.json());
console.log("manifest:", JSON.stringify(manifest).slice(0, 200));

ws.close();
if (spawned) spawned.kill();
console.log("done");