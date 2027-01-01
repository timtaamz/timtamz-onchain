import { test } from "node:test";
import assert from "node:assert/strict";
import { registry } from "../dist/chain-catalog.mjs";
import { normalizeCustom, publicHttps } from "../dist/network-config.mjs";
import {
  nativeNetworks,
  fetchNative,
  analyzeBitcoin,
  analyzeSolana,
  solanaGenesis,
} from "../dist/native-core.mjs";
test("registry has 2994 unique safe chain IDs and no claim of endpoint verification", () => {
  assert.equal(registry.length, 2994);
  assert.equal(new Set(registry.map((n) => n.id)).size, 2994);
  assert.ok(
    registry.every((n) => Number.isSafeInteger(n.id) && n.tier === "registry"),
  );
  assert.equal(registry.filter((n) => n.status === "deprecated").length, 144);
  assert.ok(
    registry.every((n) => n.rpcCandidates.every((u) => publicHttps(u))),
  );
});
test("custom config prevents duplicate/private/credential endpoints at format layer", () => {
  for (const u of [
    "http://example.com",
    "https://127.0.0.1",
    "https://user:pass@rpc.example.com",
    "https://rpc.example.com?key=secret",
    "https://local.internal",
    "https://rpc.example.com/v1/123456789012345678901234567890",
    "https://rpc.example.com/\$\{KEY\}",
  ])
    assert.equal(publicHttps(u), null);
  const n = normalizeCustom({
    id: 143,
    name: "Monad",
    type: "Mainnet",
    asset: "MON",
    decimals: 18,
    rpc: "https://rpc.monad.xyz",
  });
  assert.equal(n.id, 143);
  assert.equal(n.tier, "custom");
  assert.throws(() => normalizeCustom({ ...n, decimals: "" }));
  assert.throws(() => normalizeCustom({ ...n, id: 1.1 }));
});
const sol = nativeNetworks[1],
  btc = nativeNetworks[3],
  sig = "1".repeat(64),
  txid = "a".repeat(64);
test("Solana adapter reads getTransaction only and renders instructions and exact fee", async () => {
  const mocked = {
    slot: 123,
    transaction: {
      signatures: [sig],
      message: {
        instructions: [
          {
            program: "system",
            parsed: { type: "transfer", info: { lamports: 100 } },
          },
        ],
        accountKeys: [{ pubkey: "test" }],
      },
    },
    meta: { fee: 5000, err: null, computeUnitsConsumed: 200 },
  };
  const c = await fetchNative(sol.id, sig, async (url, r) => {
    const body = JSON.parse(r.body);
    assert.ok(["getGenesisHash", "getTransaction"].includes(body.method));
    assert.equal(r.credentials, "omit");
    return {
      ok: true,
      json: async () => ({
        jsonrpc: "2.0",
        id: 1,
        result:
          body.method === "getGenesisHash" ? solanaGenesis[sol.id] : mocked,
      }),
    };
  });
  assert.equal(c.status, "Confirmed · successful");
  assert.equal(c.metrics[1][1], "0.000005 SOL");
  assert.equal(c.items.length, 1);
  assert.throws(() => analyzeSolana(sol, "2".repeat(64), mocked));
});
test("Bitcoin adapter reads public tx only and shows output sum + fee without ownership inference", async () => {
  const raw = {
    txid,
    vin: [{ txid: "b".repeat(64), prevout: { value: 10000 } }],
    vout: [{ value: 3000 }, { value: 6000 }],
    fee: 1000,
    status: { confirmed: true, block_height: 100 },
    weight: 401,
    version: 2,
  };
  const c = await fetchNative(btc.id, txid, async (url, r) => {
    assert.equal(url, "https://mempool.space/api/tx/" + txid);
    assert.equal(r.method, "GET");
    return { ok: true, json: async () => raw };
  });
  assert.equal(c.metrics[0][1], "0.00009 BTC");
  assert.equal(c.metrics[1][1], "0.00001 BTC");
  assert.equal(c.detail[1][1], "101 vB");
  assert.equal(c.items.length, 3);
  assert.throws(() => analyzeBitcoin(btc, "c".repeat(64), raw));
});
