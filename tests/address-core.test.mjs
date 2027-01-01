import { test } from "node:test";
import assert from "node:assert/strict";
import {
  lookupEvmAddress,
  lookupNativeAddress,
  validBitcoinAddress,
} from "../dist/address-core.mjs";
import { rpc } from "../dist/detective-core.mjs";
import { validSolanaAddress } from "../dist/native-core.mjs";
import {
  parseEvmExplorerLink,
  parseNativeExplorerLink,
  evmExplorerLink,
} from "../dist/explorer-links.mjs";
const address = "0x" + "1".repeat(40),
  network = {
    id: 1,
    name: "Ethereum Mainnet",
    type: "Mainnet",
    asset: "ETH",
    decimals: 18,
    rpc: "https://example.org",
    scan: "https://etherscan.io",
  },
  btc = "1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa",
  sol = "1".repeat(32);
const res = (x) =>
  new Response(JSON.stringify(x), {
    headers: { "Content-Type": "application/json" },
  });
test("EVM address lookup uses a chain check and only three read-only methods", async () => {
  let calls = [];
  const fetcher = async (_, o) => {
    const { method } = JSON.parse(o.body);
    calls.push(method);
    return res({
      jsonrpc: "2.0",
      id: 1,
      result: {
        eth_chainId: "0x1",
        eth_getBalance: "0xde0b6b3a7640000",
        eth_getTransactionCount: "0x2",
        eth_getCode: "0x",
      }[method],
    });
  };
  const r = await lookupEvmAddress(network, address, fetcher);
  assert.equal(r.metrics[0][1], "1 ETH");
  assert.equal(r.metrics[1][1], "2");
  assert.equal(r.metrics[2][1], "No bytecode returned");
  assert.deepEqual(calls, [
    "eth_chainId",
    "eth_getBalance",
    "eth_getTransactionCount",
    "eth_getCode",
  ]);
  await assert.rejects(
    rpc(network.rpc, "eth_getBalance", [address, "pending"], fetcher),
    /Invalid/,
  );
  await assert.rejects(
    lookupEvmAddress({ ...network, id: 2 }, address, fetcher),
    /chain ID mismatch/,
  );
});
test("Address link detection and native address formats are exact", () => {
  assert.equal(
    parseEvmExplorerLink("https://etherscan.io/address/" + address, [network])
      .kind,
    "address",
  );
  assert.equal(
    evmExplorerLink(network, address),
    "https://etherscan.io/address/" + address,
  );
  assert.equal(
    parseNativeExplorerLink(
      "https://explorer.solana.com/address/" + sol + "?cluster=devnet",
    ).network.id,
    "solana-devnet",
  );
  assert.equal(
    parseNativeExplorerLink("https://mempool.space/address/" + btc).kind,
    "address",
  );
  assert(validSolanaAddress(sol));
  assert(!validSolanaAddress("1".repeat(64)));
  assert(validBitcoinAddress(btc));
  assert(!validBitcoinAddress("https://bad.example/"));
});
test("Bitcoin summary and Solana cluster check validate response balances", async () => {
  const b = await lookupNativeAddress("bitcoin-mainnet", btc, async () =>
    res({
      address: btc,
      chain_stats: { funded_txo_sum: 100000000, spent_txo_sum: 0, tx_count: 1 },
      mempool_stats: { funded_txo_sum: 0, spent_txo_sum: 0 },
    }),
  );
  assert.equal(b.metrics[0][1], "1 BTC");
  const s = await lookupNativeAddress("solana-mainnet", sol, async (_, o) =>
    res({
      jsonrpc: "2.0",
      id: 1,
      result:
        JSON.parse(o.body).method === "getGenesisHash"
          ? "5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d"
          : { value: 1000000000, context: { slot: 1 } },
    }),
  );
  assert.equal(s.metrics[0][1], "1 SOL");
  await assert.rejects(
    lookupNativeAddress("bitcoin-mainnet", btc, async () =>
      res({ address: "wrong" }),
    ),
    /mismatch/,
  );
});
