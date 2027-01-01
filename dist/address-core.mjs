import { ADDRESS, q, units, rpc } from "./detective-core.mjs";
import {
  nativeNetworks,
  validSolanaAddress,
  solanaGenesis,
} from "./native-core.mjs";
import { publicHttps } from "./network-config.mjs";
import { browserGate, readBoundedJSON, RPC_MAX_BYTES } from "./safety.mjs";
export const validBitcoinAddress = (v) =>
  typeof v === "string" &&
  (/^[123mn2][1-9A-HJ-NP-Za-km-z]{25,61}$/.test(v) ||
    /^(?:bc1|tb1)[ac-hj-np-z02-9]{11,87}$/.test(v) ||
    /^(?:BC1|TB1)[AC-HJ-NP-Z02-9]{11,87}$/.test(v));
export function nativeAddressValid(n, key) {
  return n?.family === "Solana"
    ? validSolanaAddress(key)
    : n?.family === "Bitcoin"
      ? validBitcoinAddress(key)
      : false;
}
export async function lookupEvmAddress(network, address, fetcher = fetch) {
  if (!ADDRESS.test(address))
    throw Error(
      "Enter a valid public EVM address (0x and 40 hexadecimal characters).",
    );
  if (
    q(await rpc(network.rpc, "eth_chainId", [], fetcher)) !== BigInt(network.id)
  )
    throw Error("Endpoint chain ID mismatch. No address lookup performed.");
  const read = (method) =>
    rpc(network.rpc, method, [address, "latest"], fetcher);
  const [bal, nonce, code] = await Promise.allSettled([
    read("eth_getBalance"),
    read("eth_getTransactionCount"),
    read("eth_getCode"),
  ]);
  const value = (x) => (x.status === "fulfilled" ? x.value : null),
    balance = q(value(bal)),
    count = q(value(nonce)),
    bytecode = value(code);
  if (
    balance === null &&
    count === null &&
    !(typeof bytecode === "string" && /^0x(?:[0-9a-f]{2})*$/i.test(bytecode))
  )
    throw Error("Address data unavailable on this endpoint.");
  const codeValid =
    typeof bytecode === "string" && /^0x(?:[0-9a-f]{2})*$/i.test(bytecode);
  return {
    network: network.name,
    type: "EVM",
    address,
    metrics: [
      [
        "Native balance",
        balance === null
          ? "Unavailable"
          : units(balance, network.decimals) + " " + network.asset,
      ],
      ["Account nonce", count === null ? "Unavailable" : count.toString()],
      [
        "Address code",
        codeValid
          ? bytecode === "0x"
            ? "No bytecode returned"
            : "Contract or delegated code present"
          : "Unavailable",
      ],
    ],
    detail: [
      ["Chain ID", String(network.id)],
      ["Network type", network.type],
      ["Data provider", network.rpc],
    ],
    notes:
      "Balance is the native asset only. Nonce is not a full transaction count; code does not establish ownership or safety. For token holdings and transaction history, open the network explorer.",
    checkedAt: new Date().toISOString(),
  };
}
export async function lookupNativeAddress(
  id,
  address,
  fetcher = fetch,
  endpointOverride = null,
) {
  const n = nativeNetworks.find((x) => x.id === id);
  if (!nativeAddressValid(n, address))
    throw Error("Enter a valid public address for the selected network.");
  const endpoint = endpointOverride || n.endpoint;
  if (!publicHttps(endpoint)) throw Error("Invalid public HTTPS endpoint.");
  const ac = new AbortController(),
    timeout = setTimeout(() => ac.abort(), 18000);
  const safeNum = (x) => (Number.isSafeInteger(x) && x >= 0 ? BigInt(x) : null);
  const withGate = (key, task, ttl = 0) =>
    fetcher === globalThis.fetch
      ? browserGate.run(new URL(endpoint).origin, key, task, { ttl })
      : task();
  try {
    if (n.family === "Solana") {
      const call = (method, params = [], ttl = 0) =>
        withGate(
          JSON.stringify([endpoint, method, params]),
          async () => {
            const r = await fetcher(endpoint, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
              credentials: "omit",
              redirect: "error",
              signal: ac.signal,
            });
            if (!r.ok) throw Error("Solana RPC HTTP " + r.status);
            const p = await readBoundedJSON(r, RPC_MAX_BYTES);
            if (
              p?.jsonrpc !== "2.0" ||
              p.id !== 1 ||
              p.error ||
              !Object.hasOwn(p, "result")
            )
              throw Error("Invalid Solana RPC response.");
            return p.result;
          },
          ttl,
        );
      if ((await call("getGenesisHash", [], 300000)) !== solanaGenesis[id])
        throw Error("Solana cluster mismatch. No address lookup performed.");
      const b = await call("getBalance", [
          address,
          { commitment: "confirmed" },
        ]),
        lamports = safeNum(b?.value);
      if (lamports === null) throw Error("Balance unavailable.");
      return {
        network: n.name,
        type: n.family,
        address,
        metrics: [
          ["Native balance", units(lamports, 9) + " SOL"],
          ["Commitment", "Confirmed"],
        ],
        detail: [
          ["Slot", String(b?.context?.slot ?? "Unavailable")],
          ["Data provider", endpoint],
        ],
        notes:
          "Only native SOL balance is shown. Token holdings, program ownership and address history require further data; use the explorer.",
        checkedAt: new Date().toISOString(),
      };
    }
    // Esplora-compatible address summary. Syntax is screened locally; the API validates the address/checksum and network.
    const raw = await withGate(
      JSON.stringify([endpoint, "address", address]),
      async () => {
        const r = await fetcher(
          endpoint + "/address/" + encodeURIComponent(address),
          {
            method: "GET",
            credentials: "omit",
            redirect: "error",
            signal: ac.signal,
          },
        );
        if (!r.ok)
          throw Error(
            "Bitcoin explorer API HTTP " +
              r.status +
              "; check the address and network.",
          );
        return readBoundedJSON(r, RPC_MAX_BYTES);
      },
    );
    const bech32 = /^(bc1|tb1)/i.test(address);
    if (
      typeof raw?.address !== "string" ||
      (bech32
        ? raw.address.toLowerCase() !== address.toLowerCase()
        : raw.address !== address)
    )
      throw Error("Address response mismatch.");
    const stats = raw.chain_stats,
      mem = raw.mempool_stats;
    const f = safeNum(stats?.funded_txo_sum),
      spent = safeNum(stats?.spent_txo_sum),
      tx = safeNum(stats?.tx_count),
      mf = safeNum(mem?.funded_txo_sum),
      ms = safeNum(mem?.spent_txo_sum);
    if (f === null || spent === null || f < spent || tx === null)
      throw Error("Invalid Bitcoin address summary.");
    const delta = mf !== null && ms !== null ? mf - ms : null;
    return {
      network: n.name,
      type: n.family,
      address,
      metrics: [
        ["Confirmed balance", units(f - spent, 8) + " BTC"],
        ["Confirmed transactions", tx.toString()],
        [
          "Unconfirmed net change",
          delta === null
            ? "Unavailable"
            : (delta < 0n ? "-" : "") +
              units(delta < 0n ? -delta : delta, 8) +
              " BTC",
        ],
      ],
      detail: [
        ["Network type", n.type],
        ["Data provider", endpoint],
      ],
      notes:
        "Bitcoin address balance is based on reported unspent outputs; an address is not necessarily a whole wallet. Open the explorer for transaction history.",
      checkedAt: new Date().toISOString(),
    };
  } catch (e) {
    if (e.name === "AbortError") throw Error("Address lookup timed out.");
    if (e instanceof TypeError)
      throw Error(
        "Endpoint unavailable (CORS, rate limit or connection failure).",
      );
    throw e;
  } finally {
    clearTimeout(timeout);
  }
}
