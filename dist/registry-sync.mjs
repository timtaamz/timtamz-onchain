import { readBoundedJSON, REGISTRY_MAX_BYTES } from "./safety.mjs";
import { publicHttps } from "./network-config.mjs";
export const REGISTRY_URL = "https://chainid.network/chains.json";
export const SYNC_INTERVAL = 15 * 60 * 1000;
const text = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const kind = (n) => {
  const t = text(n.name, 150) + " " + text(n.shortName, 50);
  return /testnet|test net|devnet|dev net|sepolia|goerli|rinkeby|ropsten|kovan|holesky|hoodi|amoy|chiado|fuji|bepolia|alfajores|mumbai|canary|sandbox|\btest\b|\bdev\b/i.test(
    t,
  )
    ? "Testnet"
    : /mainnet|main net|\bmain\b/i.test(t)
      ? "Mainnet"
      : "Unclassified";
};
export function normalizeRegistry(data, minCount = 1) {
  if (!Array.isArray(data) || data.length > 20000)
    throw Error("Unexpected registry format.");
  const seen = new Set(),
    out = [];
  for (const n of data) {
    if (
      !n ||
      !Number.isSafeInteger(n.chainId) ||
      n.chainId <= 0 ||
      seen.has(n.chainId) ||
      !text(n.name, 150)
    )
      continue;
    seen.add(n.chainId);
    const native = n.nativeCurrency ?? {},
      candidates = Array.isArray(n.rpc)
        ? [
            ...new Set(
              n.rpc
                .filter((v) => typeof v === "string" && !/[{}$<>\s]/.test(v))
                .map(publicHttps)
                .filter(Boolean),
            ),
          ].slice(0, 5)
        : [];
    out.push({
      id: n.chainId,
      name: text(n.name, 150),
      type: kind(n),
      asset: text(native.symbol, 25) || "Unknown",
      ecosystem: text(n.chain, 50),
      decimals:
        Number.isInteger(native.decimals) &&
        native.decimals >= 0 &&
        native.decimals <= 36
          ? native.decimals
          : null,
      status: ["active", "incubating", "deprecated"].includes(n.status)
        ? n.status
        : n.status == null
          ? "active"
          : "unclassified",
      tier: "registry",
      rpcCandidates: candidates,
      source: "https://chainid.network/chain/" + n.chainId + "/",
    });
  }
  if (out.length < minCount)
    throw Error(
      "Registry response is unexpectedly small; retaining last-known data.",
    );
  return out;
}
export async function getRegistry(fetcher = fetch) {
  const ac = new AbortController(),
    timer = setTimeout(() => ac.abort(), 12000);
  try {
    const r = await fetcher(REGISTRY_URL, {
      method: "GET",
      cache: "no-cache",
      credentials: "omit",
      redirect: "error",
      signal: ac.signal,
    });
    if (!r.ok) throw Error("Registry HTTP " + r.status);
    return normalizeRegistry(await readBoundedJSON(r, REGISTRY_MAX_BYTES), 500);
  } finally {
    clearTimeout(timer);
  }
}
export const CACHE_KEY = "timtamz-network-registry-v1";
export function readRegistryCache(storage) {
  try {
    const x = JSON.parse(storage.getItem(CACHE_KEY) || "null");
    if (
      !x ||
      !Array.isArray(x.records) ||
      x.records.length < 500 ||
      !Number.isFinite(x.checkedAt)
    )
      return null;
    const records = normalizeRegistry(
      x.records.map((n) => ({
        chainId: n.id,
        name: n.name,
        chain: n.ecosystem,
        nativeCurrency: { symbol: n.asset, decimals: n.decimals },
        rpc: n.rpcCandidates,
        status: n.status,
        shortName:
          n.type === "Testnet"
            ? "testnet"
            : n.type === "Mainnet"
              ? "mainnet"
              : "",
      })),
      500,
    );
    return { records, checkedAt: x.checkedAt };
  } catch {
    return null;
  }
}
export function writeRegistryCache(storage, records, checkedAt) {
  try {
    storage.setItem(CACHE_KEY, JSON.stringify({ records, checkedAt }));
    return true;
  } catch {
    return false;
  }
}
