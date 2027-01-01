import { test } from "node:test";
import assert from "node:assert/strict";
import { addressOverview } from "../dist/address-view.mjs";
test("address result escapes endpoint text, copy attributes and blocks unsafe links", () => {
  const c = {
    network: "<script>x</script>",
    address: '" onload="alert(1)',
    metrics: [["<img>", "<script>"]],
    detail: [["RPC", "<svg>"]],
    notes: "<b>unsafe</b>",
    checkedAt: 0,
  };
  const html = addressOverview(c, "javascript:alert(1)");
  assert(!html.includes("<script>"));
  assert(!html.includes("<img>"));
  assert(!html.includes('href="javascript:'));
  assert(html.includes("&quot; onload=&quot;"));
  assert(html.includes("Network &amp; source"));
  assert(html.includes("&lt;b&gt;unsafe&lt;/b&gt;"));
});
