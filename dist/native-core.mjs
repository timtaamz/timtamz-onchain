import { publicHttps } from "./network-config.mjs";
import {
  readBoundedJSON,
  browserGate,
  RPC_MAX_BYTES,
  MAX_DECODED_ITEMS,
} from "./safety.mjs";
export const nativeNetworks = [
  {
    id: "solana-mainnet",
    name: "Solana Mainnet",
    family: "Solana",
    type: "Mainnet",
    endpoint: "https://api.mainnet.solana.com",
    explorer: "https://explorer.solana.com/tx/",
    suffix: "",
    source: "https://solana.com/developers/docs/references/clusters",
  },
  {
    id: "solana-devnet",
    name: "Solana Devnet",
    family: "Solana",
    type: "Testnet",
    endpoint: "https://api.devnet.solana.com",
    explorer: "https://explorer.solana.com/tx/",
    suffix: "?cluster=devnet",
    source: "https://solana.com/developers/docs/references/clusters",
  },
  {
    id: "solana-testnet",
    name: "Solana Testnet",
    family: "Solana",
    type: "Testnet",
    endpoint: "https://api.testnet.solana.com",
    explorer: "https://explorer.solana.com/tx/",
    suffix: "?cluster=testnet",
    source: "https://solana.com/developers/docs/references/clusters",
  },
  {
    id: "bitcoin-mainnet",
    name: "Bitcoin Mainnet",
    family: "Bitcoin",
    type: "Mainnet",
    endpoint: "https://mempool.space/api",
    explorer: "https://mempool.space/tx/",
    suffix: "",
    source: "https://mempool.space/docs/api/rest",
  },
  {
    id: "bitcoin-testnet3",
    name: "Bitcoin Testnet3",
    family: "Bitcoin",
    type: "Testnet",
    endpoint: "https://mempool.space/testnet/api",
    explorer: "https://mempool.space/testnet/tx/",
    suffix: "",
    source: "https://mempool.space/testnet/docs/api/rest",
  },
  {
    id: "bitcoin-testnet4",
    name: "Bitcoin Testnet4",
    family: "Bitcoin",
    type: "Testnet",
    endpoint: "https://mempool.space/testnet4/api",
    explorer: "https://mempool.space/testnet4/tx/",
    suffix: "",
    source: "https://mempool.space/testnet4/docs/api/rest",
  },
  {
    id: "bitcoin-signet",
    name: "Bitcoin Signet",
    family: "Bitcoin",
    type: "Testnet",
    endpoint: "https://mempool.space/signet/api",
    explorer: "https://mempool.space/signet/tx/",
    suffix: "",
    source: "https://mempool.space/signet/docs/api/rest",
  },
];
export const solanaProviders = {
  "solana-mainnet": [
    { name: "Solana shared", url: "https://api.mainnet.solana.com" },
    { name: "PublicNode shared", url: "https://solana-rpc.publicnode.com" },
  ],
  "solana-devnet": [
    { name: "Solana shared", url: "https://api.devnet.solana.com" },
  ],
  "solana-testnet": [
    { name: "Solana shared", url: "https://api.testnet.solana.com" },
    {
      name: "PublicNode shared",
      url: "https://solana-testnet-rpc.publicnode.com",
    },
  ],
};
export const solanaGenesis = {
  "solana-mainnet": "5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d",
  "solana-devnet": "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG",
  "solana-testnet": "4uhcVJyU9pJkvQyS88uRDiswHXSCkY3zQawwpjk2NsNY",
};
const SIG = /^[1-9A-HJ-NP-Za-km-z]{64,88}$/;
function validBase58Bytes(v, bytesExpected) {
  if (
    typeof v !== "string" ||
    v.length > 88 ||
    !/^[1-9A-HJ-NP-Za-km-z]+$/.test(v)
  )
    return false;
  const chars = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
  let x = 0n;
  for (const c of v) x = x * 58n + BigInt(chars.indexOf(c));
  const zeros = v.match(/^1*/)[0].length;
  const bytes = x === 0n ? 0 : Math.ceil(x.toString(16).length / 2);
  return zeros + bytes === bytesExpected;
}
export const validSolanaSignature = (v) =>
  SIG.test(v) && validBase58Bytes(v, 64);
export const validSolanaAddress = (v) =>
  typeof v === "string" &&
  v.length >= 32 &&
  v.length <= 44 &&
  validBase58Bytes(v, 32);
const TXID = /^[0-9a-f]{64}$/i;
const int = (x) => (Number.isSafeInteger(x) && x >= 0 ? BigInt(x) : null);
function amount(x, d) {
  if (x === null) return "Unavailable";
  const s = x.toString().padStart(d + 1, "0");
  return (s.slice(0, -d) + "." + s.slice(-d))
    .replace(/0+$/, "")
    .replace(/\.$/, "");
}
export async function fetchNative(
  id,
  key,
  fetcher = fetch,
  endpointOverride = null,
) {
  const base = nativeNetworks.find((x) => x.id === id);
  const n = base ? { ...base } : null;
  if (!n) throw Error("Unsupported native network.");
  if (endpointOverride && n.family === "Solana") {
    const url = publicHttps(endpointOverride);
    if (!url) throw Error("Invalid or credential-bearing custom HTTPS RPC.");
    n.endpoint = url;
  }
  key = String(key).trim();
  if (n.family === "Solana" ? !validSolanaSignature(key) : !TXID.test(key))
    throw Error(
      n.family === "Solana"
        ? "Enter a valid 64-byte base58 Solana transaction signature."
        : "Enter a 64-character Bitcoin transaction ID without 0x.",
    );
  const ac = new AbortController(),
    timer = setTimeout(() => ac.abort(), 18000);
  try {
    let r;
    if (n.family === "Solana") {
      const call = async (method, params = []) => {
        if (!["getGenesisHash", "getTransaction"].includes(method))
          throw Error("Method not allowed.");
        const task = async () => {
          const r = await fetcher(n.endpoint, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
            signal: ac.signal,
            credentials: "omit",
            redirect: "error",
          });
          if (!r.ok) throw Error("Solana RPC HTTP " + r.status);
          const json = await readBoundedJSON(r, RPC_MAX_BYTES);
          if (
            json?.jsonrpc !== "2.0" ||
            json.id !== 1 ||
            json.error ||
            !Object.hasOwn(json, "result")
          )
            throw Error("Solana RPC returned an error.");
          return json.result;
        };
        return fetcher === globalThis.fetch
          ? browserGate.run(
              new URL(n.endpoint).origin,
              JSON.stringify([n.endpoint, method, params]),
              task,
              { ttl: method === "getGenesisHash" ? 300000 : 0 },
            )
          : task();
      };
      const genesis = await call("getGenesisHash");
      if (genesis !== solanaGenesis[id])
        throw Error(
          "Solana genesis hash does not match the selected cluster. No transaction request was sent.",
        );
      const data = await call("getTransaction", [
        key,
        {
          encoding: "jsonParsed",
          commitment: "confirmed",
          maxSupportedTransactionVersion: 1,
        },
      ]);
      if (!data)
        throw Error(
          "No transaction returned at confirmed commitment. Check cluster and signature; public history may be limited.",
        );
      const c = analyzeSolana(n, key, data);
      c.genesisHash = genesis;
      return c;
    }
    const task = async () => {
      r = await fetcher(n.endpoint + "/tx/" + key.toLowerCase(), {
        method: "GET",
        signal: ac.signal,
        credentials: "omit",
        redirect: "error",
      });
      if (!r.ok) throw Error("Bitcoin explorer API HTTP " + r.status);
      return readBoundedJSON(r, RPC_MAX_BYTES);
    };
    const raw =
      fetcher === globalThis.fetch
        ? await browserGate.run(
            new URL(n.endpoint).origin,
            JSON.stringify([n.endpoint, key]),
            task,
          )
        : await task();
    return analyzeBitcoin(n, key, raw);
  } catch (e) {
    if (e.name === "AbortError") throw Error("Request timed out.");
    if (e instanceof TypeError)
      throw Error(
        "Endpoint unavailable: CORS, rate limit or connection failure.",
      );
    throw e;
  } finally {
    clearTimeout(timer);
  }
}
export function analyzeSolana(n, key, tx) {
  if (
    !tx ||
    !Array.isArray(tx.transaction?.signatures) ||
    tx.transaction.signatures[0] !== key ||
    !Array.isArray(tx.transaction?.message?.instructions)
  )
    throw Error("Malformed or mismatched Solana transaction.");
  const meta = tx.meta,
    fee = int(meta?.fee),
    instructions = tx.transaction.message.instructions,
    accounts = tx.transaction.message.accountKeys || [];
  return {
    network: n.name,
    type: n.family,
    key,
    status:
      meta == null || !Object.hasOwn(meta, "err")
        ? "Unknown"
        : meta.err === null
          ? "Confirmed · successful"
          : "Confirmed · failed",
    metrics: [
      ["Slot", String(tx.slot ?? "Unavailable")],
      ["Fee", fee === null ? "Unavailable" : amount(fee, 9) + " SOL"],
      ["Instructions", String(instructions.length)],
      ["Compute units", String(meta?.computeUnitsConsumed ?? "Unavailable")],
    ],
    detail: [
      ["Version", String(tx.version ?? "legacy or unspecified")],
      [
        "Block time",
        Number.isSafeInteger(tx.blockTime)
          ? new Date(tx.blockTime * 1000).toISOString()
          : "Unavailable",
      ],
      [
        "Fee payer / first key",
        String(accounts[0]?.pubkey ?? accounts[0] ?? "Unavailable"),
      ],
    ],
    itemCount: instructions.length,
    items: instructions.slice(0, MAX_DECODED_ITEMS).map((x, i) => ({
      title: "Instruction " + (i + 1),
      fields: [
        ["Program", String(x.program ?? x.programId ?? "Unknown")],
        ["Parsed type", String(x.parsed?.type ?? "Unparsed")],
        ["Information", JSON.stringify(x.parsed?.info ?? x.data ?? x)],
      ],
    })),
    notes: [
      ...(instructions.length > MAX_DECODED_ITEMS
        ? [
            "Only the first " +
              MAX_DECODED_ITEMS +
              " instructions are displayed; export bounded raw evidence for remaining instructions.",
          ]
        : []),
      "Solana uses signatures and instructions, not EVM calldata or logs.",
      "Program-parsed instructions and metadata are not an audit; inner instructions and token balances are preserved in raw evidence.",
      "Confirmed commitment is not a finalized guarantee.",
    ],
    source: n.endpoint,
    explorer: n.explorer + key + n.suffix,
    raw: tx,
  };
}
export function analyzeBitcoin(n, key, tx) {
  if (
    !tx ||
    String(tx.txid).toLowerCase() !== key.toLowerCase() ||
    !Array.isArray(tx.vin) ||
    !Array.isArray(tx.vout)
  )
    throw Error("Malformed or mismatched Bitcoin transaction.");
  const fee = int(tx.fee),
    values = tx.vout.map((x) => int(x.value)),
    total = values.every((v) => v !== null)
      ? values.reduce((a, b) => a + b, 0n)
      : null;
  return {
    network: n.name,
    type: n.family,
    key: key.toLowerCase(),
    status:
      tx.status?.confirmed === true
        ? "Confirmed"
        : tx.status?.confirmed === false
          ? "Unconfirmed"
          : "Unknown",
    metrics: [
      [
        "Output total",
        total === null ? "Unavailable" : amount(total, 8) + " BTC",
      ],
      ["Fee", fee === null ? "Unavailable" : amount(fee, 8) + " BTC"],
      ["Inputs", String(tx.vin.length)],
      ["Outputs", String(tx.vout.length)],
    ],
    detail: [
      ["Block height", String(tx.status?.block_height ?? "Not included")],
      [
        "Virtual size",
        Number.isSafeInteger(tx.weight)
          ? Math.ceil(tx.weight / 4) + " vB"
          : "Unavailable",
      ],
      ["Version", String(tx.version ?? "Unavailable")],
    ],
    itemCount: tx.vin.length + tx.vout.length,
    items: [
      ...tx.vin.slice(0, MAX_DECODED_ITEMS).map((x, i) => ({
        title: "Input " + (i + 1),
        fields: [
          ["Previous txid", String(x.txid ?? "Coinbase / unknown")],
          ["Previous output", String(x.vout ?? "Unavailable")],
          ["Address", String(x.prevout?.scriptpubkey_address ?? "Unavailable")],
          [
            "Value",
            int(x.prevout?.value) === null
              ? "Unavailable"
              : amount(int(x.prevout.value), 8) + " BTC",
          ],
        ],
      })),
      ...tx.vout
        .slice(0, Math.max(0, MAX_DECODED_ITEMS - tx.vin.length))
        .map((x, i) => ({
          title: "Output " + (i + 1),
          fields: [
            ["Address", String(x.scriptpubkey_address ?? "Unavailable")],
            ["Script type", String(x.scriptpubkey_type ?? "Unavailable")],
            [
              "Value",
              int(x.value) === null
                ? "Unavailable"
                : amount(int(x.value), 8) + " BTC",
            ],
          ],
        })),
    ],
    notes: [
      ...(tx.vin.length + tx.vout.length > MAX_DECODED_ITEMS
        ? [
            "Only the first " +
              MAX_DECODED_ITEMS +
              " evidence items are displayed; export bounded raw evidence for the rest.",
          ]
        : []),
      "Bitcoin uses UTXOs, not EVM accounts. Output total includes change, so it is not necessarily the amount paid to a recipient.",
      "Inputs and outputs do not establish real-world ownership or identity.",
      "Unconfirmed transactions can be replaced or dropped.",
    ],
    source: n.endpoint,
    explorer: n.explorer + key.toLowerCase(),
    raw: tx,
  };
}
