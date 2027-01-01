import assert from "node:assert/strict";
import test from "node:test";
import {
  rpc,
  lookupTransaction,
  analyze,
  decodeLog,
  decodeInput,
  units,
} from "../dist/detective-core.mjs";
const network = {
  id: 84532,
  name: "Base Sepolia",
  type: "Testnet",
  asset: "ETH",
  rpc: "https://sepolia.base.org",
  scan: "https://sepolia.basescan.org",
};
const h = "0x" + "a".repeat(64),
  a = "0x" + "1".repeat(40),
  b = "0x" + "2".repeat(40),
  topic = (x) => "0x" + "0".repeat(24) + x.slice(2),
  word = (x) => x.toString(16).padStart(64, "0");
const transfer =
    "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef",
  approval =
    "0x8c5be1e5ebec7d5bd14f71427d1e84f3dd0314c0f7b2291e5b200ac8c7c3b925";
const tx = {
  hash: h,
  from: a,
  to: b,
  value: "0x0",
  input: "0xa9059cbb" + topic(b).slice(2) + word(50n),
  chainId: "0x14a34",
  nonce: "0x1",
  type: "0x2",
  gas: "0x10000",
  blockNumber: "0x12",
  blockHash: h,
};
const receipt = {
  transactionHash: h,
  status: "0x1",
  gasUsed: "0x5208",
  effectiveGasPrice: "0x3b9aca00",
  blockNumber: "0x12",
  blockHash: h,
  logs: [
    {
      address: b,
      topics: [transfer, topic(a), topic(b)],
      data: "0x" + word(50n),
    },
  ],
};
function mock(overrides = {}) {
  const calls = [];
  const fetcher = async (url, init) => {
    const { id, method, params } = JSON.parse(init.body);
    calls.push({ method, params });
    assert.equal(init.credentials, "omit");
    let responses = {
      eth_chainId: "0x14a34",
      eth_getTransactionByHash: tx,
      eth_getTransactionReceipt: receipt,
      eth_blockNumber: "0x15",
      ...overrides,
    };
    return {
      ok: true,
      json: async () => ({ jsonrpc: "2.0", id, result: responses[method] }),
    };
  };
  return { fetcher, calls };
}
test("read-only RPC and successful receipt accurately render fee and raw token amount", async () => {
  const { fetcher, calls } = mock();
  const r = await lookupTransaction(network, h, fetcher);
  const c = analyze(network, r.tx, r.receipt, r.head);
  assert.equal(c.status, "Success");
  assert.equal(c.gasDetails.execution, "0.000021");
  assert.equal(c.confirmations, "4");
  assert.equal(c.events[0].rawAmount, "50");
  assert.equal(c.decoded.selector, "0xa9059cbb");
  assert.deepEqual(
    calls.map((x) => x.method),
    [
      "eth_chainId",
      "eth_getTransactionByHash",
      "eth_getTransactionReceipt",
      "eth_blockNumber",
    ],
  );
});
test("wrong chain stops before transaction lookup", async () => {
  const m = mock({ eth_chainId: "0x1" });
  await assert.rejects(lookupTransaction(network, h, m.fetcher), /mismatch/);
  assert.equal(m.calls.length, 1);
});
test("missing receipt is pending not success", async () => {
  const m = mock({ eth_getTransactionReceipt: null });
  const r = await lookupTransaction(network, h, m.fetcher);
  const c = analyze(network, r.tx, r.receipt, r.head);
  assert.equal(c.status, "Pending");
  assert.equal(c.gasDetails.execution, "Unavailable");
  assert.equal(c.confirmations, "Unavailable");
});
test("not found and wrong hash", async () => {
  let m = mock({
    eth_getTransactionReceipt: null,
    eth_getTransactionByHash: null,
  });
  await assert.rejects(lookupTransaction(network, h, m.fetcher), /not found/);
  m = mock({
    eth_getTransactionReceipt: {
      ...receipt,
      transactionHash: "0x" + "b".repeat(64),
    },
  });
  await assert.rejects(lookupTransaction(network, h, m.fetcher), /malformed/);
});
test("reverted receipt and maximum uint256 approval", () => {
  const e = decodeLog({
    address: b,
    topics: [approval, topic(a), topic(b)],
    data: "0x" + "f".repeat(64),
  });
  assert.equal(e.rawAllowance, ((1n << 256n) - 1n).toString());
  assert.match(e.observation, /Maximum/);
  const c = analyze(network, tx, { ...receipt, status: "0x0", logs: [] });
  assert.equal(c.status, "Reverted");
  assert.equal(c.gasDetails.execution, "0.000021");
});
test("unknown event and selector remain raw; ERC721-shaped event", () => {
  assert.equal(
    decodeLog({ topics: ["0x" + "b".repeat(64)], data: "0x" }).name,
    "Unrecognized event",
  );
  assert.equal(decodeInput("0x12345678", a).name, "Unrecognized selector");
  const e = decodeLog({
    address: b,
    topics: [transfer, topic(a), topic(b), "0x" + word(900n)],
    data: "0x",
  });
  assert.equal(e.tokenId, "900");
});
test("refuses signing methods, reports endpoint errors, and precise units", async () => {
  await assert.rejects(
    rpc(network.rpc, "eth_sendRawTransaction", [], () => {}),
    /not allowed/,
  );
  await assert.rejects(
    rpc(network.rpc, "eth_chainId", [], async () => {
      throw new TypeError("network");
    }),
    /CORS/,
  );
  assert.equal(units(1n), "0.000000000000000001");
  assert.equal(units(0n), "0");
});
