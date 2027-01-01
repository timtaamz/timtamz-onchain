import { HASH, ADDRESS } from "./detective-core.mjs";
import { publicHttps } from "./network-config.mjs";
import {
  nativeNetworks,
  validSolanaSignature,
  validSolanaAddress,
} from "./native-core.mjs";
import { validBitcoinAddress } from "./address-core.mjs";
const cleanBase = (value) => {
  const parsed = publicHttps(value);
  return parsed ? parsed.replace(/\/$/, "") : null;
};
const parseLink = (value) => {
  try {
    const u = new URL(value);
    return u.protocol === "https:" &&
      !u.username &&
      !u.password &&
      value.length <= 2048
      ? u
      : null;
  } catch {
    return null;
  }
};
export function evmExplorerLink(network, hash = "") {
  const base = cleanBase(network?.scan);
  if (!base) return null;
  return HASH.test(hash)
    ? base + "/tx/" + hash.toLowerCase()
    : ADDRESS.test(hash)
      ? base + "/address/" + hash
      : base;
}
export function parseEvmExplorerLink(value, networks) {
  const u = parseLink(String(value).trim());
  if (!u) return null;
  const matches = [];
  for (const network of networks) {
    const base = cleanBase(network.scan);
    if (!base) continue;
    const b = new URL(base),
      prefix = b.pathname.replace(/\/$/, "");
    if (u.origin !== b.origin) continue;
    for (const [path, re] of [
      ["/tx/", HASH],
      ["/address/", ADDRESS],
    ]) {
      if (!u.pathname.startsWith(prefix + path)) continue;
      const hash = u.pathname.slice((prefix + path).length).replace(/\/$/, "");
      if (re.test(hash))
        matches.push({
          network,
          hash: hash.toLowerCase(),
          kind: path === "/address/" ? "address" : "transaction",
        });
    }
  }
  return matches.length === 1 ? matches[0] : null;
}
export function nativeExplorerLink(network, key = "") {
  if (!network) return null;
  const valid =
    network.family === "Solana"
      ? validSolanaSignature(key)
      : /^[0-9a-f]{64}$/i.test(key);
  const isAddress =
    network.family === "Solana"
      ? validSolanaAddress(key)
      : validBitcoinAddress(key);
  return valid
    ? network.explorer + key + network.suffix
    : isAddress
      ? network.explorer.replace(/\/tx\/$/, "/address/") + key + network.suffix
      : network.explorer.replace(/\/tx\/$/, "/") + network.suffix;
}
export function parseNativeExplorerLink(value) {
  const u = parseLink(String(value).trim());
  if (!u) return null;
  for (const network of nativeNetworks) {
    const b = new URL(network.explorer);
    const addressPath = b.pathname.replace(/\/tx\/$/, "/address/"),
      kind = u.pathname.startsWith(b.pathname)
        ? "transaction"
        : u.pathname.startsWith(addressPath)
          ? "address"
          : null;
    if (u.origin !== b.origin || !kind) continue;
    const key = u.pathname
      .slice((kind === "address" ? addressPath : b.pathname).length)
      .replace(/\/$/, "");
    if (network.family === "Solana") {
      const cluster = u.searchParams.get("cluster") || "mainnet-beta";
      if (
        network.id !==
          {
            "mainnet-beta": "solana-mainnet",
            mainnet: "solana-mainnet",
            devnet: "solana-devnet",
            testnet: "solana-testnet",
          }[cluster] ||
        (kind === "address"
          ? !validSolanaAddress(key)
          : !validSolanaSignature(key))
      )
        continue;
    } else if (
      kind === "address"
        ? !validBitcoinAddress(key)
        : !/^[0-9a-f]{64}$/i.test(key)
    )
      continue;
    return { network, key, kind };
  }
  return null;
}
