export type SyncEntry = { value: unknown; updatedAt: number };
export type ProgressSnapshot = Record<string, SyncEntry>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

export function mergeDoneMaps(local: unknown, imported: unknown): Record<string, number> {
  const current = isRecord(local) ? local : {};
  const incoming = isRecord(imported) ? imported : {};
  const merged: Record<string, number> = {};
  for (const slug of new Set([...Object.keys(current), ...Object.keys(incoming)])) {
    const a = current[slug];
    const b = incoming[slug];
    if (typeof a === "number" && typeof b === "number") merged[slug] = Math.max(a, b);
    else if (typeof a === "number") merged[slug] = a;
    else if (typeof b === "number") merged[slug] = b;
  }
  return merged;
}

export function setObjectEntry(value: unknown, key: string, nextValue: unknown): Record<string, unknown> {
  return { ...(isRecord(value) ? value : {}), [key]: nextValue };
}

function mergeNested(local: unknown, remote: unknown, preferRemote: boolean, hasTimestamps: boolean): unknown {
  if (isRecord(local) && isRecord(remote)) {
    const merged: Record<string, unknown> = { ...remote };
    for (const [key, value] of Object.entries(local)) {
      merged[key] = key in remote ? mergeNested(value, remote[key], preferRemote, hasTimestamps) : value;
    }
    return merged;
  }
  if (Array.isArray(local) && Array.isArray(remote)) {
    if (hasTimestamps) return preferRemote ? remote : local;
    if (local.length !== remote.length) return local.length > remote.length ? local : remote;
    return local;
  }
  if (typeof local === "string" && typeof remote === "string") {
    if (hasTimestamps) return preferRemote ? remote : local;
    return local.length >= remote.length ? local : remote;
  }
  if (local === undefined || local === null || local === "") return remote;
  if (remote === undefined || remote === null || remote === "") return local;
  return hasTimestamps ? (preferRemote ? remote : local) : local;
}

export function mergeProgressValue(
  key: string,
  local: unknown,
  remote: unknown,
  preferRemote = false,
  hasTimestamps = false,
): unknown {
  if (key === "coding-interview-visualized:done" && isRecord(local) && isRecord(remote)) {
    return mergeDoneMaps(local, remote);
  }
  return mergeNested(local, remote, preferRemote, hasTimestamps);
}

export function mergeProgressSnapshots(
  local: ProgressSnapshot,
  remote: ProgressSnapshot,
): ProgressSnapshot {
  const merged: ProgressSnapshot = {};
  for (const key of new Set([...Object.keys(local), ...Object.keys(remote)])) {
    const browser = local[key];
    const backend = remote[key];
    if (!browser) {
      merged[key] = backend;
      continue;
    }
    if (!backend) {
      merged[key] = browser;
      continue;
    }
    const hasTimestamps = browser.updatedAt > 0 && backend.updatedAt > 0;
    const preferRemote = hasTimestamps && backend.updatedAt > browser.updatedAt;
    const value = mergeProgressValue(key, browser.value, backend.value, preferRemote, hasTimestamps);
    merged[key] = {
      value,
      updatedAt: Math.max(browser.updatedAt, backend.updatedAt),
    };
  }
  const doneKey = "coding-interview-visualized:done";
  const tombstoneKey = "coding-interview-visualized:done-tombstones:v1";
  const done = merged[doneKey];
  const tombstones = merged[tombstoneKey];
  if (done && tombstones && isRecord(done.value) && isRecord(tombstones.value)) {
    const active = { ...done.value };
    for (const [slug, deletedAt] of Object.entries(tombstones.value)) {
      if (typeof deletedAt === "number" && typeof active[slug] === "number" && deletedAt >= active[slug]) {
        delete active[slug];
      }
    }
    done.value = active;
  }
  return merged;
}
