import {
  readBoundedJSON,
  browserGate,
  RPC_MAX_BYTES,
  MAX_DECODED_ITEMS,
} from "./safety.mjs";
import { publicHttps } from "./network-config.mjs";
// Public EVM RPC: read-only methods, no wallet, no signing, no API keys.
export const HASH = /^0x[0-9a-f]{64}$/i;
export const ADDRESS = /^0x[0-9a-f]{40}$/i;
const HEX = /^0x[0-9a-f]+$/i;
const DATA = /^0x(?:[0-9a-f]{2})*$/i;
const TOPIC = {
  transfer:
    "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef",
  approval:
    "0x8c5be1e5ebec7d5bd14f71427d1e84f3dd0314c0f7b2291e5b200ac8c7c3b925",
  all: "0x17307eab39ab6107e8899845ad3d59bd9653f200f220920489ca2b5937696c31",
  single: "0xc3d58168c5ae7397731d063d5bbf3d657854427343f4c083240f7aacaa2d0f62",
};
export const METHODS = {
  "0xa9059cbb": "transfer(address,uint256)",
  "0x095ea7b3": "approve(address,uint256)",
  "0x23b872dd": "transferFrom(address,address,uint256)",
  "0xa22cb465": "setApprovalForAll(address,bool)",
  "0x42842e0e": "safeTransferFrom(address,address,uint256)",
  "0xb88d4fde": "safeTransferFrom(address,address,uint256,bytes)",
};
const MAX = (1n << 256n) - 1n;
export function q(v) {
  if (typeof v !== "string" || !HEX.test(v) || v.length > 66) return null;
  return BigInt(v);
}
export const decimal = (v) => q(v)?.toString() ?? "Unavailable";
export function units(v, d = 18) {
  if (v === null) return "Unavailable";
  const a = v.toString().padStart(d + 1, "0");
  return d
    ? (a.slice(0, -d) + "." + a.slice(-d)).replace(/0+$/, "").replace(/\.$/, "")
    : a;
}
const topicAddress = (t) =>
  typeof t === "string" && /^0x0{24}[0-9a-f]{40}$/i.test(t)
    ? "0x" + t.slice(-40)
    : null;
const words = (d) =>
  typeof d === "string" && /^0x(?:[0-9a-f]{64})*$/i.test(d)
    ? d.slice(2).match(/.{64}/g) || []
    : null;
const numword = (w) =>
  w && /^[0-9a-f]{64}$/i.test(w) ? BigInt("0x" + w) : null;
const aWord = (w) => (w ? topicAddress("0x" + w) : null);
export function decodeLog(log, index = 0) {
  const topics = Array.isArray(log?.topics) ? log.topics : [],
    signature = String(topics[0] || "").toLowerCase(),
    a = topicAddress(topics[1]),
    b = topicAddress(topics[2]),
    w = words(log?.data);
  const common = {
    contract: ADDRESS.test(log?.address || "") ? log.address : "Unavailable",
    index: String(log?.logIndex ?? index),
  };
  if (
    (signature === TOPIC.transfer || signature === TOPIC.approval) &&
    a &&
    b
  ) {
    const transfer = signature === TOPIC.transfer;
    if (topics.length === 4 && HASH.test(topics[3]) && log.data === "0x")
      return {
        name: transfer
          ? "Transfer · ERC-721-shaped"
          : "Approval · ERC-721-shaped",
        ...common,
        [transfer ? "from" : "owner"]: a,
        [transfer ? "to" : "approved"]: b,
        tokenId: BigInt(topics[3]).toString(),
      };
    if (topics.length === 3 && w?.length === 1) {
      const amount = numword(w[0]);
      return {
        name: transfer
          ? "Transfer · ERC-20-shaped"
          : "Approval · ERC-20-shaped",
        ...common,
        [transfer ? "from" : "owner"]: a,
        [transfer ? "to" : "spender"]: b,
        [transfer ? "rawAmount" : "rawAllowance"]: amount.toString(),
        ...(!transfer && amount === MAX
          ? { observation: "Maximum uint256 allowance value" }
          : {}),
      };
    }
  }
  if (
    signature === TOPIC.all &&
    a &&
    b &&
    topics.length === 3 &&
    w?.length === 1 &&
    [0n, 1n].includes(numword(w[0]))
  )
    return {
      name: "ApprovalForAll · NFT-shaped",
      ...common,
      owner: a,
      operator: b,
      approved: numword(w[0]) === 1n ? "true" : "false",
    };
  const c = topicAddress(topics[3]);
  if (
    signature === TOPIC.single &&
    a &&
    b &&
    c &&
    topics.length === 4 &&
    w?.length === 2
  )
    return {
      name: "TransferSingle · ERC-1155-shaped",
      ...common,
      operator: a,
      from: b,
      to: c,
      tokenId: numword(w[0]).toString(),
      rawAmount: numword(w[1]).toString(),
    };
  return {
    name: "Unrecognized event",
    ...common,
    signature: signature || "No topic 0",
    topics: JSON.stringify(topics),
    data: String(log?.data ?? "Unavailable"),
  };
}
export function decodeInput(input, to) {
  if (!to)
    return { name: "Contract creation", selector: "Not applicable", args: [] };
  if (input === "0x")
    return { name: "Empty calldata", selector: "0x", args: [] };
  if (typeof input !== "string" || !DATA.test(input) || input.length < 10)
    return {
      name: "Malformed or unknown calldata",
      selector: "Unavailable",
      args: [],
    };
  const selector = input.slice(0, 10).toLowerCase(),
    method = METHODS[selector],
    w = words("0x" + input.slice(10)) || [];
  if (!method) return { name: "Unrecognized selector", selector, args: [] };
  const args = [];
  if (
    ["0xa9059cbb", "0x095ea7b3", "0xa22cb465"].includes(selector) &&
    w.length >= 2 &&
    aWord(w[0])
  ) {
    args.push([
      selector === "0x095ea7b3"
        ? "Spender"
        : selector === "0xa22cb465"
          ? "Operator"
          : "Recipient",
      aWord(w[0]),
    ]);
    const val = numword(w[1]);
    if (val !== null)
      args.push([
        selector === "0xa22cb465"
          ? "Approval flag (raw)"
          : selector === "0x095ea7b3"
            ? "Allowance or token ID (raw)"
            : "Amount (raw)",
        val.toString(),
      ]);
  } else if (w.length >= 3 && aWord(w[0]) && aWord(w[1]))
    args.push(
      ["From", aWord(w[0])],
      ["To", aWord(w[1])],
      ["Amount or token ID (raw)", numword(w[2]).toString()],
    );
  return { name: method + " (selector match)", selector, args };
}
const allowed = new Set([
  "eth_chainId",
  "eth_getTransactionByHash",
  "eth_getTransactionReceipt",
  "eth_blockNumber",
  "eth_getBalance",
  "eth_getCode",
  "eth_getTransactionCount",
]);
export async function rpc(url, method, params = [], fetcher = fetch) {
  if (!allowed.has(method)) throw Error("Method not allowed");
  if (!publicHttps(url))
    throw Error("Use a public HTTPS endpoint without credentials.");
  const txMethod = [
      "eth_getTransactionByHash",
      "eth_getTransactionReceipt",
    ].includes(method),
    addressMethod = [
      "eth_getBalance",
      "eth_getCode",
      "eth_getTransactionCount",
    ].includes(method);
  if (
    !Array.isArray(params) ||
    (txMethod
      ? params.length !== 1 || !HASH.test(params[0])
      : addressMethod
        ? params.length !== 2 ||
          !ADDRESS.test(params[0]) ||
          params[1] !== "latest"
        : params.length !== 0)
  )
    throw Error("Invalid read-only RPC parameters.");
  const scope = new URL(url).origin,
    key = JSON.stringify([url, method, params]);
  const query = () => rpcImpl(url, method, params, fetcher);
  return fetcher === globalThis.fetch
    ? browserGate.run(scope, key, query, {
        ttl:
          method === "eth_chainId"
            ? 300000
            : method === "eth_blockNumber"
              ? 3000
              : 0,
      })
    : query();
}
async function rpcImpl(url, method, params, fetcher) {
  const body = JSON.stringify({ jsonrpc: "2.0", id: 1, method, params });
  const ac = new AbortController(),
    timer = setTimeout(() => ac.abort(), 9000);
  try {
    const r = await fetcher(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      signal: ac.signal,
      credentials: "omit",
      redirect: "error",
    });
    if (!r.ok) throw Error("Endpoint returned HTTP " + r.status + ".");
    const payload = await readBoundedJSON(r, RPC_MAX_BYTES);
    if (
      payload?.jsonrpc !== "2.0" ||
      payload.id !== 1 ||
      payload.error ||
      !Object.hasOwn(payload, "result")
    )
      throw Error("Endpoint returned a JSON-RPC error or invalid reply.");
    return payload.result;
  } catch (e) {
    if (e.name === "AbortError") throw Error("RPC request timed out.");
    if (e instanceof TypeError)
      throw Error(
        "Endpoint unavailable: browser CORS, rate limit or connection failure.",
      );
    throw e;
  } finally {
    clearTimeout(timer);
  }
}
export async function lookupTransaction(network, hash, fetcher = fetch) {
  if (!HASH.test(hash)) throw Error("Invalid transaction hash.");
  if (
    q(await rpc(network.rpc, "eth_chainId", [], fetcher)) !== BigInt(network.id)
  )
    throw Error("Endpoint chain ID mismatch. No transaction lookup performed.");
  const [tx, receipt] = await Promise.all([
    rpc(network.rpc, "eth_getTransactionByHash", [hash], fetcher),
    rpc(network.rpc, "eth_getTransactionReceipt", [hash], fetcher),
  ]);
  if (tx === null && receipt === null)
    throw Error(
      "Transaction not found on this endpoint. Check the chain and hash; an absent record is not proof that it never existed.",
    );
  if (
    !tx ||
    String(tx.hash).toLowerCase() !== hash.toLowerCase() ||
    !ADDRESS.test(tx.from || "") ||
    (tx.to !== null && !ADDRESS.test(tx.to || "")) ||
    q(tx.value) === null ||
    !DATA.test(tx.input || "")
  )
    throw Error("Transaction response is missing or malformed.");
  if (tx.chainId != null && q(tx.chainId) !== BigInt(network.id))
    throw Error("Transaction chain ID mismatch.");
  if (
    receipt !== null &&
    (!receipt ||
      String(receipt.transactionHash).toLowerCase() !== hash.toLowerCase() ||
      !Array.isArray(receipt.logs))
  )
    throw Error("Receipt response is malformed or does not match the hash.");
  if (
    receipt &&
    tx.blockHash &&
    receipt.blockHash &&
    String(tx.blockHash).toLowerCase() !==
      String(receipt.blockHash).toLowerCase()
  )
    throw Error(
      "Transaction and receipt block hashes do not match. Try again later.",
    );
  let head = null;
  if (receipt) {
    try {
      head = q(await rpc(network.rpc, "eth_blockNumber", [], fetcher));
    } catch {}
  }
  return { tx, receipt, head };
}
export async function refreshEvmHead(network, fetcher = fetch) {
  if (
    q(await rpc(network.rpc, "eth_chainId", [], fetcher)) !== BigInt(network.id)
  )
    throw Error("Endpoint chain ID mismatch.");
  const head = q(await rpc(network.rpc, "eth_blockNumber", [], fetcher));
  if (head === null) throw Error("Block number unavailable.");
  return head;
}
export function analyze(network, tx, receipt, head = null) {
  const state =
    receipt === null
      ? "Pending"
      : q(receipt.status) === 1n
        ? "Success"
        : q(receipt.status) === 0n
          ? "Reverted"
          : "Unknown";
  const logs = Array.isArray(receipt?.logs) ? receipt.logs : [],
    eventCount = logs.length,
    events = logs.slice(0, MAX_DECODED_ITEMS).map(decodeLog),
    method = decodeInput(tx.input, tx.to);
  const used = q(receipt?.gasUsed),
    cap = q(tx.gas),
    price =
      q(receipt?.effectiveGasPrice) ??
      (q(tx.type) === 0n || q(tx.type) === 1n || tx.type == null
        ? q(tx.gasPrice)
        : null);
  const execution = used !== null && price !== null ? used * price : null,
    value = q(tx.value);
  const block = q(receipt?.blockNumber ?? tx.blockNumber),
    confirmations =
      block !== null && head !== null && head >= block
        ? head - block + 1n
        : null;
  const notes = [];
  if (eventCount > events.length)
    notes.push({
      level: "caution",
      text:
        "Only the first " +
        MAX_DECODED_ITEMS +
        " of " +
        eventCount +
        " logs are decoded for performance. Other observations are limited to the decoded subset; export raw evidence for the full bounded receipt.",
    });
  notes.push({
    level: state === "Success" ? "info" : "caution",
    text:
      state === "Success"
        ? "Receipt status reports successful execution; this is not proof of safety."
        : state === "Pending"
          ? "Receipt is not available yet; inclusion, finality and fees are not established."
          : state === "Reverted"
            ? "Execution reverted; gas may still be charged."
            : "Receipt status is unknown.",
  });
  if (events.some((e) => e.name.startsWith("Approval")))
    notes.push({
      level: "caution",
      text: "An approval-shaped event was emitted. Review the contract, spender and scope independently.",
    });
  if (events.some((e) => e.observation))
    notes.push({
      level: "caution",
      text: "A maximum uint256 allowance was observed. It may permit broad future spending depending on contract behavior.",
    });
  if (
    events.some(
      (e) => e.name.startsWith("ApprovalForAll") && e.approved === "true",
    )
  )
    notes.push({
      level: "caution",
      text: "An operator approval flag is true. Verify the operator before trusting it.",
    });
  if (method.name.startsWith("Unrecognized"))
    notes.push({
      level: "caution",
      text: "Calldata selector was not recognized. No intent or contract safety claim can be made.",
    });
  if (!tx.to)
    notes.push({
      level: "info",
      text: "Top-level transaction requested contract creation.",
    });
  if (events.some((e) => e.name === "Unrecognized event"))
    notes.push({
      level: "info",
      text: "Some logs could not be decoded by the built-in signature dictionary.",
    });
  notes.push({
    level: "info",
    text: "No address reputation, verified ABI, internal trace, token metadata or finality proof was fetched.",
  });
  const summary =
    state === "Pending"
      ? "The endpoint returned a transaction but no receipt. Its execution outcome is not known."
      : state === "Reverted"
        ? "The receipt reports a revert. The transaction did not execute successfully, but gas may have been charged."
        : state === "Success"
          ? "The endpoint reports successful execution. Inspect calldata, top-level value and emitted logs separately."
          : "The endpoint returned a receipt with no recognized status.";
  const feeCurrency =
    typeof tx.feeCurrency === "string" &&
    ADDRESS.test(tx.feeCurrency) &&
    !/^0x0{40}$/i.test(tx.feeCurrency)
      ? tx.feeCurrency
      : null;
  if (feeCurrency)
    notes.push({
      level: "caution",
      text: "The transaction specifies a fee currency other than the native asset. Fee amounts are shown in raw fee-currency base units; token metadata was not fetched.",
    });
  const decimals =
    Number.isInteger(network.decimals) &&
    network.decimals >= 0 &&
    network.decimals <= 36
      ? network.decimals
      : 18;
  const feeUnits = (v) =>
    feeCurrency
      ? v === null
        ? "Unavailable"
        : v.toString()
      : units(v, decimals);
  const gas = {
    used: used?.toString() ?? "Unavailable",
    limit: cap?.toString() ?? "Unavailable",
    effectivePrice: units(price, 9),
    execution: feeUnits(execution),
    utilization:
      used !== null && cap !== null && cap > 0n
        ? Number((used * 10000n) / cap) / 100
        : null,
    l1Fee: feeCurrency ? "Unavailable" : units(q(receipt?.l1Fee), decimals),
    blobFee:
      q(receipt?.blobGasUsed) !== null && q(receipt?.blobGasPrice) !== null
        ? units(q(receipt.blobGasUsed) * q(receipt.blobGasPrice), decimals)
        : "Unavailable",
    maxFee: units(q(tx.maxFeePerGas), 9),
    priorityFee: units(q(tx.maxPriorityFeePerGas), 9),
  };
  return {
    id: "live:" + network.id + ":" + tx.hash.toLowerCase(),
    kind: "live",
    live: true,
    n: "RPC",
    title:
      state === "Pending"
        ? "Pending transaction"
        : state === "Reverted"
          ? "Reverted transaction"
          : "Transaction evidence",
    type: method.name,
    network: network.name,
    chain: network.id,
    netType: network.type,
    asset: network.asset,
    feeAsset: feeCurrency ? "fee-currency base units" : network.asset,
    feeCurrency,
    decimals,
    hash: tx.hash.toLowerCase(),
    status: state,
    value: units(value, decimals) + " " + network.asset,
    from: tx.from,
    to: tx.to ?? "Contract creation",
    method: method.name,
    decoded: method,
    block: block?.toString() ?? "Not included",
    blockHash: String(receipt?.blockHash ?? tx.blockHash ?? "Unavailable"),
    nonce: decimal(tx.nonce),
    txType: decimal(tx.type),
    confirmations: confirmations?.toString() ?? "Unavailable",
    eventCount,
    events,
    checks: notes.map((n) => n.text),
    observations: notes,
    summary,
    caution:
      "This is an endpoint response, not an audit. Logs and selector matches can be misleading; internal calls and token metadata are not included.",
    gasDetails: gas,
    rawData: {
      transaction: tx,
      receipt,
      latestBlock: head?.toString() ?? null,
    },
    rpc: network.rpc,
    explorer: network.scan,
  };
}
