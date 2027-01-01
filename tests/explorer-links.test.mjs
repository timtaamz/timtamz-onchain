import { test } from "node:test";
import assert from "node:assert/strict";
import {
  evmExplorerLink,
  parseEvmExplorerLink,
  nativeExplorerLink,
  parseNativeExplorerLink,
} from "../dist/explorer-links.mjs";
import { nativeNetworks } from "../dist/native-core.mjs";
const networks = [
    { id: 1, scan: "https://etherscan.io" },
    { id: 11155111, scan: "https://sepolia.etherscan.io" },
    { id: 43114, scan: "https://explorer.avax.network/c-chain" },
  ],
  hash = "0x" + "a".repeat(64);
test("known explorer URL detects exact network and extracts hash", () => {
  assert.equal(
    parseEvmExplorerLink(
      "https://sepolia.etherscan.io/tx/" + hash + "?tab=logs",
      networks,
    ).network.id,
    11155111,
  );
  assert.equal(
    parseEvmExplorerLink(
      "https://explorer.avax.network/c-chain/tx/" + hash,
      networks,
    ).network.id,
    43114,
  );
  assert.equal(
    evmExplorerLink(networks[0], hash),
    "https://etherscan.io/tx/" + hash,
  );
});
test("never trusts arbitrary, credential-bearing, ambiguous or address URLs", () => {
  for (const u of [
    "https://sepolia.etherscan.io.evil.com/tx/" + hash,
    "https://user@etherscan.io/tx/" + hash,
    "javascript:alert(1)",
    "https://etherscan.io/address/" + hash,
  ])
    assert.equal(parseEvmExplorerLink(u, networks), null);
  assert.equal(evmExplorerLink({ scan: "javascript:alert(1)" }, hash), null);
  assert.equal(
    parseEvmExplorerLink("https://etherscan.io/tx/" + hash, [
      ...networks,
      { id: 123, scan: "https://etherscan.io" },
    ]),
    null,
  );
});
test("native explorer links keep cluster and network distinct", () => {
  const sig =
      "2eqRHdqfXqEmfQ3iSHGxaNkyDJQ7PaWtZPWyUjeiPRNePuKFfH6dMwVADmRakeFKCXy7i2JVv2yDgDYj7VbyV1qC",
    txid = "a".repeat(64);
  assert.equal(
    parseNativeExplorerLink(
      "https://explorer.solana.com/tx/" + sig + "?cluster=devnet",
    ).network.id,
    "solana-devnet",
  );
  assert.equal(
    parseNativeExplorerLink("https://mempool.space/testnet4/tx/" + txid).network
      .id,
    "bitcoin-testnet4",
  );
  assert.equal(
    parseNativeExplorerLink(
      "https://explorer.solana.com/tx/" + sig + "?cluster=custom",
    ),
    null,
  );
  assert.equal(
    nativeExplorerLink(nativeNetworks[1], sig),
    "https://explorer.solana.com/tx/" + sig + "?cluster=devnet",
  );
});
