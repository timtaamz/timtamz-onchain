export const RPC_MAX_BYTES = 2 * 1024 * 1024;
export const REGISTRY_MAX_BYTES = 8 * 1024 * 1024;
export const MAX_DECODED_ITEMS = 1000;
export const EVIDENCE_PAGE_SIZE = 25;
export const RAW_PREVIEW_CHARS = 65000;
export function browserStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}
export function storageRead(key, fallback = null) {
  try {
    return browserStorage()?.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}
export function storageWrite(key, value) {
  try {
    const s = browserStorage();
    if (!s) return false;
    s.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}
export async function readBoundedJSON(response, maxBytes = RPC_MAX_BYTES) {
  const declared = Number(response.headers?.get?.("content-length") || 0);
  if (Number.isFinite(declared) && declared > maxBytes)
    throw Error(
      "Response exceeds the " +
        Math.floor(maxBytes / 1024) +
        " KB safety limit. Use the configured explorer for the full record.",
    );
  if (response.body?.getReader) {
    const reader = response.body.getReader(),
      decoder = new TextDecoder(),
      parts = [];
    let size = 0;
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > maxBytes) {
          await reader.cancel();
          throw Error(
            "Response exceeds the " +
              Math.floor(maxBytes / 1024) +
              " KB safety limit. Use the configured explorer for the full record.",
          );
        }
        parts.push(decoder.decode(value, { stream: true }));
      }
      parts.push(decoder.decode());
      return JSON.parse(parts.join(""));
    } finally {
      reader.releaseLock();
    }
  }
  // This fallback supports ordinary Response substitutes and test mocks.
  if (typeof response.text === "function") {
    const value = await response.text();
    if (new TextEncoder().encode(value).byteLength > maxBytes)
      throw Error("Response exceeds safety limit.");
    return JSON.parse(value);
  }
  const value = await response.json();
  if (new TextEncoder().encode(JSON.stringify(value)).byteLength > maxBytes)
    throw Error("Response exceeds safety limit.");
  return value;
}
export function displayJSON(value, limit = RAW_PREVIEW_CHARS) {
  const raw = JSON.stringify(value, null, 2);
  return raw.length > limit
    ? { text: raw.slice(0, limit) + "\n…", truncated: true, total: raw.length }
    : { text: raw, truncated: false, total: raw.length };
}
export function pageItems(items, page = 1, size = EVIDENCE_PAGE_SIZE) {
  const pages = Math.max(1, Math.ceil(items.length / size));
  page = Math.min(Math.max(1, Number.isInteger(page) ? page : 1), pages);
  return {
    items: items.slice((page - 1) * size, page * size),
    page,
    pages,
    start: items.length ? (page - 1) * size + 1 : 0,
    end: Math.min(page * size, items.length),
  };
}
export function pollDelay(family, status, confirmations) {
  if (family === "EVM") {
    if (status === "Pending" || status === "Unknown") return 30000;
    return Number(confirmations) >= 12 ? 120000 : 60000;
  }
  if (family === "Solana") return status === "Unknown" ? 60000 : 90000;
  return status === "Confirmed" ? 120000 : 30000;
}
export class RequestGate {
  constructor({
    limit = 36,
    windowMs = 60000,
    maxConcurrent = 3,
    clock = Date.now,
    maxEntries = 128,
  } = {}) {
    this.limit = limit;
    this.windowMs = windowMs;
    this.maxConcurrent = maxConcurrent;
    this.clock = clock;
    this.maxEntries = maxEntries;
    this.cache = new Map();
    this.inflight = new Map();
    this.scopes = new Map();
  }
  async run(scope, key, fn, { ttl = 0 } = {}) {
    const now = this.clock(),
      id = scope + "|" + key;
    for (const [k, v] of this.cache) if (v.until <= now) this.cache.delete(k);
    for (const [k, v] of this.scopes)
      if (!v.active && !v.times.some((t) => now - t < this.windowMs))
        this.scopes.delete(k);
    const cached = this.cache.get(id);
    if (cached) return cached.value;
    if (this.inflight.has(id)) return this.inflight.get(id);
    const gate = this.scopes.get(scope) || { times: [], active: 0 };
    gate.times = gate.times.filter((t) => now - t < this.windowMs);
    if (gate.times.length >= this.limit || gate.active >= this.maxConcurrent)
      throw Error("Local request budget reached. Wait before trying again.");
    gate.times.push(now);
    gate.active++;
    this.scopes.set(scope, gate);
    const p = Promise.resolve()
      .then(fn)
      .then((value) => {
        if (ttl > 0) {
          while (this.cache.size >= this.maxEntries)
            this.cache.delete(this.cache.keys().next().value);
          this.cache.set(id, { value, until: this.clock() + ttl });
        }
        return value;
      })
      .finally(() => {
        gate.active--;
        this.inflight.delete(id);
      });
    this.inflight.set(id, p);
    return p;
  }
}
// Isolated per browser tab, never a server-wide quota guarantee.
export const browserGate = new RequestGate();
