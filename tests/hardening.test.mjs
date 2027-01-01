import test from "node:test";
import assert from "node:assert/strict";
import {
  readBoundedJSON,
  RequestGate,
  displayJSON,
  pageItems,
  pollDelay,
  MAX_DECODED_ITEMS,
  browserStorage,
} from "../dist/safety.mjs";
import {
  analyze,
  lookupTransaction,
  refreshEvmHead,
  rpc,
} from "../dist/detective-core.mjs";
import {
  nativeNetworks,
  analyzeSolana,
  analyzeBitcoin,
} from "../dist/native-core.mjs";
import { publicHttps } from "../dist/network-config.mjs";
import { readFile } from "node:fs/promises";
test("bounded streaming reader accepts good JSON and rejects oversize before parsing", async () => {
  assert.deepEqual(await readBoundedJSON(new Response('{"ok":true}'), 30), {
    ok: true,
  });
  await assert.rejects(
    readBoundedJSON(new Response('{"x":"' + "a".repeat(2000) + '"}'), 128),
    /safety limit/,
  );
  await assert.rejects(
    readBoundedJSON(
      new Response("{}", { headers: { "content-length": "9999999" } }),
      128,
    ),
    /safety limit/,
  );
});
test("rendering limits: 25/page and capped raw JSON", () => {
  const p = pageItems(
    Array.from({ length: 1000 }, (_, i) => i),
    3,
  );
  assert.equal(p.items.length, 25);
  assert.equal(p.start, 51);
  assert.equal(p.end, 75);
  assert.equal(p.pages, 40);
  const preview = displayJSON({ payload: "a".repeat(100000) });
  assert.equal(preview.truncated, true);
  assert.ok(preview.text.length <= 65002);
});
test("large mocked receipt retains event total but limits decoder and adds scope warning", () => {
  const addr = "0x" + "1".repeat(40),
    h = "0x" + "a".repeat(64),
    tx = {
      hash: h,
      from: addr,
      to: addr,
      value: "0x0",
      input: "0x",
      gas: "0x5208",
    };
  const receipt = {
    status: "0x1",
    gasUsed: "0x1",
    effectiveGasPrice: "0x1",
    logs: Array.from({ length: 15000 }, () => ({
      address: addr,
      topics: [],
      data: "0x",
    })),
  };
  const c = analyze(
    { id: 1, name: "Ethereum", type: "Mainnet", asset: "ETH" },
    tx,
    receipt,
    1n,
  );
  assert.equal(c.eventCount, 15000);
  assert.equal(c.events.length, MAX_DECODED_ITEMS);
  assert.match(c.observations[0].text, /first 1000 of 15000/);
});
test("malformed Solana metadata never reports success; native evidence cap", () => {
  const sig = "1".repeat(64),
    tx = {
      slot: 1,
      transaction: {
        signatures: [sig],
        message: { instructions: [], accountKeys: [] },
      },
      meta: {},
    };
  assert.equal(analyzeSolana(nativeNetworks[0], sig, tx).status, "Unknown");
  assert.equal(
    analyzeSolana(nativeNetworks[0], sig, { ...tx, meta: { err: null } })
      .status,
    "Confirmed · successful",
  );
  const txid = "a".repeat(64),
    raw = {
      txid,
      vin: [],
      vout: Array.from({ length: 1400 }, () => ({ value: 1 })),
      status: { confirmed: true },
    };
  const c = analyzeBitcoin(nativeNetworks[3], txid, raw);
  assert.equal(c.itemCount, 1400);
  assert.equal(c.items.length, 1000);
});
test("gate deduplicates 1000 concurrent local identical requests and uses bounded cache", async () => {
  let hits = 0;
  let now = 1;
  const g = new RequestGate({ clock: () => now });
  const task = () => {
    hits++;
    return Promise.resolve("response");
  };
  let values = await Promise.all(
    Array.from({ length: 1000 }, () =>
      g.run("rpc.example", "head", task, { ttl: 1000 }),
    ),
  );
  assert.equal(hits, 1);
  assert.equal(
    values.every((x) => x === "response"),
    true,
  );
  assert.equal(
    await g.run("rpc.example", "head", task, { ttl: 1000 }),
    "response",
  );
  assert.equal(hits, 1);
  now = 1002;
  await g.run("rpc.example", "head", task, { ttl: 1000 });
  assert.equal(hits, 2);
});
test("local request budget and concurrency apply without external traffic", async () => {
  const g = new RequestGate({
    limit: 3,
    maxConcurrent: 1,
    windowMs: 60000,
    clock: () => 1,
  });
  let release;
  const one = g.run(
    "rpc.example",
    "first",
    () => new Promise((r) => (release = r)),
  );
  await Promise.resolve();
  await assert.rejects(
    g.run("rpc.example", "second", () => 1),
    /budget/,
  );
  release(1);
  await one;
  await g.run("rpc.example", "two", () => 2);
  await g.run("rpc.example", "three", () => 3);
  await assert.rejects(
    g.run("rpc.example", "four", () => 4),
    /budget/,
  );
});
test("adaptive refresh policy slows confirmed receipts without claiming finality", () => {
  assert.equal(pollDelay("EVM", "Pending", "0"), 30000);
  assert.equal(pollDelay("EVM", "Success", "1"), 60000);
  assert.equal(pollDelay("EVM", "Success", "12"), 120000);
  assert.equal(pollDelay("Solana", "Confirmed · successful"), 90000);
  assert.equal(pollDelay("Bitcoin", "Confirmed"), 120000);
});
test("opaque credential path and denied storage are handled", () => {
  assert.equal(
    publicHttps("https://rpc.example.com/v3/ThisLooksLikeAnApiKey1234567890"),
    null,
  );
  const d = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    get() {
      throw new Error("blocked");
    },
  });
  try {
    assert.equal(browserStorage(), null);
  } finally {
    if (d) Object.defineProperty(globalThis, "localStorage", d);
    else delete globalThis.localStorage;
  }
});
test("public RPC rejects unsafe params and supports verified head-only lookup", async () => {
  await assert.rejects(
    rpc(
      "https://rpc.example.com",
      "eth_getTransactionReceipt",
      ["wrong"],
      () => {},
    ),
    /parameters/,
  );
  const methods = [];
  const head = await refreshEvmHead(
    { rpc: "https://rpc.example.com", id: 1 },
    async (url, req) => {
      const body = JSON.parse(req.body);
      methods.push(body.method);
      return {
        ok: true,
        json: async () => ({
          jsonrpc: "2.0",
          id: 1,
          result: body.method === "eth_chainId" ? "0x1" : "0x64",
        }),
      };
    },
  );
  assert.equal(head, 100n);
  assert.deepEqual(methods, ["eth_chainId", "eth_blockNumber"]);
});
test("CSP is declared and static CSS separated from HTML", async () => {
  const html = await readFile(
    new URL("../dist/index.html", import.meta.url),
    "utf8",
  );
  assert.match(html, /Content-Security-Policy/);
  assert.match(html, /script-src 'self'/);
  assert.match(html, /style-src 'self'/);
  assert.doesNotMatch(html, /<style>/);
  assert.doesNotMatch(html, /unsafe-inline/);
  assert.match(html, /name="referrer" content="no-referrer"/);
});
