import { test } from "node:test";
import assert from "node:assert/strict";
import {
  normalizeRegistry,
  getRegistry,
  readRegistryCache,
  writeRegistryCache,
  REGISTRY_URL,
} from "../dist/registry-sync.mjs";
import {
  fetchNative,
  solanaGenesis,
  validSolanaSignature,
} from "../dist/native-core.mjs";
const n = (i) => ({
  name: i === 1 ? "Example Mainnet" : "Example Testnet " + i,
  chainId: i,
  nativeCurrency: { symbol: "EX", decimals: 18 },
  rpc: [
    "https://rpc.example.com",
    "https://rpc.example.com?key=secret",
    "http://127.0.0.1",
    "https://rpc.example.com/${KEY}",
  ],
  status: "active",
});
test("registry refresh normalizes source metadata and rejects credential URLs and duplicates", () => {
  const data = normalizeRegistry([
    n(1),
    n(2),
    n(1),
    { chainId: -1, name: "bad" },
  ]);
  assert.equal(data.length, 2);
  assert.equal(data[0].type, "Mainnet");
  assert.equal(data[1].type, "Testnet");
  assert.deepEqual(data[0].rpcCandidates, ["https://rpc.example.com/"]);
  assert.equal(data[0].source, "https://chainid.network/chain/1/");
  assert.throws(() => normalizeRegistry([n(1)], 500), /small/);
});
test("registry allows a successful current feed and refuses errors/partial responses", async () => {
  const raw = Array.from({ length: 501 }, (_, i) => n(i + 1));
  const records = await getRegistry(async (url, opts) => {
    assert.equal(url, REGISTRY_URL);
    assert.equal(opts.credentials, "omit");
    assert.equal(opts.method, "GET");
    return { ok: true, json: async () => raw };
  });
  assert.equal(records.length, 501);
  await assert.rejects(
    getRegistry(async () => ({ ok: false, status: 503 })),
    /503/,
  );
  await assert.rejects(
    getRegistry(async () => ({ ok: true, json: async () => [n(1)] })),
    /small/,
  );
});
test("last known registry cache survives refresh failure", () => {
  let value = null;
  const store = {
    getItem: () => value,
    setItem: (_, v) => {
      value = v;
    },
  };
  const records = normalizeRegistry(
    Array.from({ length: 501 }, (_, i) => n(i + 1)),
  );
  assert.equal(writeRegistryCache(store, records, 12345), true);
  assert.equal(readRegistryCache(store).checkedAt, 12345);
  assert.equal(readRegistryCache(store).records.length, 501);
  value = "broken";
  assert.equal(readRegistryCache(store), null);
});
test("Solana wrong genesis stops before transaction request and alternate public RPC is explicitly selected", async () => {
  let calls = [];
  const sig = "1".repeat(64);
  await assert.rejects(
    fetchNative(
      "solana-mainnet",
      sig,
      async (url, opt) => {
        const method = JSON.parse(opt.body).method;
        calls.push(method);
        return {
          ok: true,
          json: async () => ({
            jsonrpc: "2.0",
            id: 1,
            result: solanaGenesis["solana-devnet"],
          }),
        };
      },
      "https://solana-rpc.publicnode.com",
    ),
    /genesis hash/,
  );
  assert.deepEqual(calls, ["getGenesisHash"]);
  await assert.rejects(
    fetchNative(
      "solana-mainnet",
      sig,
      async () => {},
      "https://example.com?key=secret",
    ),
    /Invalid/,
  );
});

test("Solana signature must decode to exactly 64 bytes", () => {
  assert.equal(
    validSolanaSignature(
      "2eqRHdqfXqEmfQ3iSHGxaNkyDJQ7PaWtZPWyUjeiPRNePuKFfH6dMwVADmRakeFKCXy7i2JVv2yDgDYj7VbyV1qC",
    ),
    true,
  );
  assert.equal(
    validSolanaSignature(
      "2eqRHdqfXqEmfQ3iSHGxaNkyDJQ7PaWtZPWyUjeiPRNeKFfH6dMwVADmRakeFKCXy7i2JVv2yDgDYj7VbyV1qC",
    ),
    false,
  );
});
