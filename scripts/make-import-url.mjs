#!/usr/bin/env node
/**
 * Build a one-time data-import URL for your deployed site.
 *
 * Reads your file-based data (the layout used before the move to
 * localStorage, and still handy as a backup format):
 *
 *   <data-dir>/
 *     progress.json        { "<slug>": "<ISO date>" | <ms since epoch>, ... }
 *     planning.json        [ <planning entry>, ... ]
 *     notes/<slug>.md      one Markdown file per problem
 *
 * and prints a URL like:
 *
 *   https://<owner>.github.io/<repo>/#import=<base64url JSON>
 *
 * Opening that URL in the browser where you use the site writes the data
 * into that browser's localStorage (see src/components/data-import.tsx),
 * strips the fragment, and reloads. The fragment (#...) is never sent to
 * a server — but the URL itself contains your notes, so treat it like a
 * private file: don't post it, share it, or commit it.
 *
 * Usage:
 *   node scripts/make-import-url.mjs --site https://you.github.io/your-repo/ [--data .]
 *
 * --site   Base URL of your deployed site (required).
 * --data   Directory holding progress.json / planning.json / notes/.
 *          Defaults to the current directory. Missing files are skipped.
 */
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

const args = process.argv.slice(2);
function arg(name) {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
}

const site = arg("site");
if (!site) {
  console.error("Usage: node scripts/make-import-url.mjs --site https://you.github.io/your-repo/ [--data .]");
  process.exit(1);
}
const dataDir = path.resolve(arg("data") ?? ".");

async function readJson(file) {
  try {
    return JSON.parse(await readFile(path.join(dataDir, file), "utf8"));
  } catch {
    return undefined;
  }
}

const payload = {};

// progress.json: ISO strings (or ms numbers) -> ms numbers, the format
// the app stores in localStorage.
const progress = await readJson("progress.json");
if (progress && typeof progress === "object" && !Array.isArray(progress)) {
  const done = {};
  for (const [slug, at] of Object.entries(progress)) {
    const ms = typeof at === "number" ? at : Date.parse(at);
    if (Number.isFinite(ms)) done[slug] = ms;
  }
  if (Object.keys(done).length > 0) payload.done = done;
}

const planning = await readJson("planning.json");
if (Array.isArray(planning) && planning.length > 0) payload.planning = planning;

// notes/*.md -> { slug: content }
try {
  const notes = {};
  for (const file of await readdir(path.join(dataDir, "notes"))) {
    if (file.endsWith(".md")) {
      notes[file.slice(0, -".md".length)] = await readFile(path.join(dataDir, "notes", file), "utf8");
    }
  }
  if (Object.keys(notes).length > 0) payload.notes = notes;
} catch {
  // No notes folder — fine, skip it.
}

if (Object.keys(payload).length === 0) {
  console.error(`No importable data found in ${dataDir} (looked for progress.json, planning.json, notes/*.md).`);
  process.exit(1);
}

const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
const base = site.endsWith("/") ? site : `${site}/`;
console.log(`${base}#import=${encoded}`);
console.error(
  `Included: ${payload.done ? `${Object.keys(payload.done).length} done` : "0 done"}, ` +
    `${payload.planning ? `${payload.planning.length} planning` : "0 planning"}, ` +
    `${payload.notes ? `${Object.keys(payload.notes).length} notes` : "0 notes"}. ` +
    "Treat this URL as private — it contains your data.",
);
