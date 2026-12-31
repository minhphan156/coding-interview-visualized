#!/usr/bin/env node
import Database from "better-sqlite3";
import { copyFileSync, mkdtempSync, mkdirSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, resolve } from "node:path";

const source = resolve(process.env.CIV_DB_PATH ?? "data/progress.db");
const backupDir = resolve(process.env.CIV_BACKUP_DIR ?? "data/backups");
mkdirSync(backupDir, { recursive: true });
const filename = `civ-${new Date().toISOString().replace(/[:.]/g, "-")}.db`;
const target = resolve(backupDir, filename);
if (dirname(target) !== backupDir) throw new Error("Invalid backup path.");
const db = new Database(source, { readonly: true, fileMustExist: true });
try {
  db.pragma("foreign_keys = ON");
  db.exec(`VACUUM INTO '${target.replaceAll("'", "''")}'`);
} finally { db.close(); }

const restoreDir = mkdtempSync(resolve(tmpdir(), "civ-backup-restore-"));
const restoredPath = resolve(restoreDir, "restored.db");
try {
  copyFileSync(target, restoredPath);
  const restored = new Database(restoredPath);
  try {
    restored.pragma("foreign_keys = ON");
    const integrity = restored.pragma("integrity_check", { simple: true });
    const foreignKeys = restored.pragma("foreign_key_check");
    if (integrity !== "ok" || foreignKeys.length) throw new Error("Restored backup failed SQLite integrity checks.");
  } finally { restored.close(); }
  const proof = new Database(restoredPath, { readonly: true });
  try {
    const version = proof.prepare("SELECT value FROM meta WHERE key = 'schema_version'").get()?.value ?? "unknown";
    process.stdout.write(JSON.stringify({ ok: true, backup: filename, bytes: statSync(target).size, schemaVersion: version,
      restoreIntegrity: "ok", foreignKeyViolations: 0 }, null, 2) + "\n");
  } finally { proof.close(); }
} finally { rmSync(restoreDir, { recursive: true, force: true }); }
