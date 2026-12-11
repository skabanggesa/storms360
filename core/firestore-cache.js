// STORMS360 session cache: short-lived, memory-only Firestore read cache.
// Query reads are deliberately bypassed; only stable document/collection paths are cached.
import { getDoc, getDocs } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js";

const DEFAULT_TTL_MS = 15000;
const entries = new Map();
const inflight = new Map();

function isQuery(ref) {
  return !!(ref && (ref._query || ref.type === "query"));
}
function keyFor(ref, kind) {
  return `${kind}:${ref?.path || ""}`;
}
function clone(value) {
  // Keep cached snapshots private from callers mutating derived arrays/data.
  return value;
}

export async function getCachedDoc(ref, options = {}) {
  const key = keyFor(ref, "doc");
  const ttl = options.ttlMs ?? DEFAULT_TTL_MS;
  const cached = entries.get(key);
  if (!options.force && cached && cached.expiresAt > Date.now()) return clone(cached.value);
  if (!options.force && inflight.has(key)) return inflight.get(key);
  const request = getDoc(ref).then(snapshot => {
    entries.set(key, { value: snapshot, expiresAt: Date.now() + ttl });
    return snapshot;
  }).finally(() => inflight.delete(key));
  inflight.set(key, request);
  return request;
}

export async function getCachedDocs(ref, options = {}) {
  if (isQuery(ref)) return getDocs(ref);
  const key = keyFor(ref, "collection");
  const ttl = options.ttlMs ?? DEFAULT_TTL_MS;
  const cached = entries.get(key);
  if (!options.force && cached && cached.expiresAt > Date.now()) return clone(cached.value);
  if (!options.force && inflight.has(key)) return inflight.get(key);
  const request = getDocs(ref).then(snapshot => {
    entries.set(key, { value: snapshot, expiresAt: Date.now() + ttl });
    return snapshot;
  }).finally(() => inflight.delete(key));
  inflight.set(key, request);
  return request;
}

export function invalidateFirestoreCache(...paths) {
  const targets = paths.filter(Boolean).map(String);
  if (!targets.length) { entries.clear(); inflight.clear(); return; }
  for (const key of entries.keys()) {
    const path = key.slice(key.indexOf(":") + 1);
    if (targets.some(target => path === target || path.startsWith(`${target}/`) || target.startsWith(`${path}/`))) entries.delete(key);
  }
  // In-flight requests are not cancelled; deleting their keys prevents reuse after invalidation.
  for (const key of inflight.keys()) {
    const path = key.slice(key.indexOf(":") + 1);
    if (targets.some(target => path === target || path.startsWith(`${target}/`) || target.startsWith(`${path}/`))) inflight.delete(key);
  }
}

export function clearFirestoreSessionCache() { invalidateFirestoreCache(); }
