import {
  nativeNetworks,
  fetchNative,
  solanaProviders,
} from "./native-core.mjs";
import { displayJSON, pageItems, pollDelay } from "./safety.mjs";
import { addressOverview } from "./address-view.mjs";
import { lookupNativeAddress, nativeAddressValid } from "./address-core.mjs";
import {
  nativeExplorerLink,
  parseNativeExplorerLink,
} from "./explorer-links.mjs";
import { publicHttps } from "./network-config.mjs";
const $ = (s) => document.querySelector(s),
  escape = (s) =>
    String(s).replace(
      /[&<>"']/g,
      (m) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[m],
    );
let result = null,
  serial = 0,
  timer = null,
  busy = false,
  lastQuery = null,
  itemPage = 1;
const current = () =>
  nativeNetworks.find((n) => n.id === $("#nativeNetwork").value);
function stop() {
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
}
function start() {
  if (!timer && lastQuery && !$("#native").hidden) {
    timer = setTimeout(
      () => {
        timer = null;
        if (document.hidden) {
          start();
          return;
        }
        run(lastQuery, true);
      },
      pollDelay(result?.type, result?.status),
    );
  }
}
function getEndpoint(n) {
  if (n.family !== "Solana") return n.endpoint;
  const val = $("#solanaProvider").value;
  if (val === "custom") {
    const u = publicHttps($("#solanaCustomRPC").value.trim());
    if (!u)
      throw Error(
        "Enter a public HTTPS URL without credentials, query or API key.",
      );
    return u;
  }
  return solanaProviders[n.id].find((x) => x.url === val)?.url ?? n.endpoint;
}
function updateNativeExplorer() {
  const n = current(),
    key = $("#nativeHash").value.trim(),
    base = nativeExplorerLink(n),
    tx = nativeExplorerLink(n, key);
  $("#nativeOpenExplorer").href = base;
  $("#nativeOpenExplorer").textContent = "Open " + n.name + " explorer";
  $("#nativeCheckExplorer").hidden = !tx || tx === base;
  if (tx && tx !== base) {
    $("#nativeCheckExplorer").href = tx;
    $("#nativeCheckExplorer").textContent = nativeAddressValid(n, key)
      ? "View address history in explorer"
      : "View transaction in explorer";
  } else $("#nativeCheckExplorer").removeAttribute("href");
}
function updateProvider() {
  const n = current(),
    custom = n.family === "Solana" && $("#solanaProvider").value === "custom";
  $("#solanaCustomField").hidden = !custom;
  let url;
  try {
    url = getEndpoint(n);
  } catch {
    url = "Enter a valid custom HTTPS endpoint.";
  }
  $("#nativeProvider").textContent =
    "Selected read-only endpoint: " +
    url +
    " · Active live lookups share the identifier and IP address with this provider. No automatic provider switching.";
  stop();
  lastQuery = null;
  $("#nativeResult").hidden = true;
  $("#nativeRefreshPanel").hidden = true;
  serial++;
  busy = false;
  $("#nativeSubmit").disabled = false;
  $("#nativeSubmit").textContent = "Search";
  $("#nativeStatus").textContent = "";
  updateNativeExplorer();
}
function change() {
  const n = current();
  $("#nativeLabel").textContent =
    n.family === "Solana"
      ? "Wallet address or signature"
      : "Bitcoin address or transaction ID";
  $("#nativeHash").placeholder =
    n.family === "Solana"
      ? "Address, signature or explorer link…"
      : "Address, TXID or explorer link…";
  $("#solanaOptions").hidden = n.family !== "Solana";
  if (n.family === "Solana")
    $("#solanaProvider").innerHTML =
      solanaProviders[n.id]
        .map(
          (x) =>
            '<option value="' +
            escape(x.url) +
            '">' +
            escape(x.name) +
            "</option>",
        )
        .join("") + '<option value="custom">Custom public HTTPS RPC</option>';
  updateProvider();
}
$("#nativeNetwork").innerHTML = ["Solana", "Bitcoin"]
  .map(
    (group) =>
      '<optgroup label="' +
      group +
      '">' +
      nativeNetworks
        .filter((n) => n.family === group)
        .map(
          (n) => '<option value="' + n.id + '">' + escape(n.name) + "</option>",
        )
        .join("") +
      "</optgroup>",
  )
  .join("");
$("#nativeNetwork").addEventListener("change", change);
$("#solanaProvider").addEventListener("change", updateProvider);
$("#solanaCustomRPC").addEventListener("input", updateProvider);
$("#nativeHash").addEventListener("input", () => {
  $("#nativeStatus").textContent = "";
  const parsed = parseNativeExplorerLink($("#nativeHash").value.trim());
  if (parsed) {
    if (current().id !== parsed.network.id) {
      $("#nativeNetwork").value = parsed.network.id;
      change();
    }
    $("#nativeHash").value = parsed.key;
  }
  updateNativeExplorer();
  stop();
  lastQuery = null;
  $("#nativeResult").hidden = true;
  $("#nativeRefreshPanel").hidden = true;
  serial++;
  busy = false;
  $("#nativeSubmit").disabled = false;
  $("#nativeSubmit").textContent = "Search";
});
async function run(query, poll = false) {
  if (busy || (poll && (document.hidden || $("#native").hidden))) return;
  const request = ++serial;
  busy = true;
  $("#nativeSubmit").disabled = true;
  $("#nativeRefresh").disabled = true;
  $("#nativeSubmit").textContent = "Reading endpoint…";
  $("#nativeStatus").textContent = poll
    ? ""
    : query.kind === "address"
      ? "Looking up public address data…"
      : "Looking up public transaction data…";
  try {
    if (query.kind === "address") {
      const c = await lookupNativeAddress(
        query.id,
        query.hash,
        fetch,
        query.endpoint,
      );
      if (request !== serial) return;
      const n = current(),
        link = nativeExplorerLink(n, c.address);
      result = null;
      lastQuery = null;
      $("#nativeResult").innerHTML = addressOverview(c, link);
      $("#nativeResult").hidden = false;
      $("#nativeStatus").textContent = "";
      $("#nativeRefreshPanel").hidden = true;
      return;
    }
    const c = await fetchNative(query.id, query.hash, fetch, query.endpoint);
    if (request !== serial) return;
    result = { ...c, checkedAt: new Date().toISOString() };
    lastQuery = query;
    render(result);
    $("#nativeStatus").textContent = "";
    $("#nativeRefreshPanel").hidden = false;
    start();
    $("#nativeLastChecked").textContent =
      "Last successful check: " +
      new Date(result.checkedAt).toLocaleString() +
      " · " +
      c.source;
  } catch (e) {
    if (request === serial) {
      stop();
      $("#nativeStatus").textContent =
        String(e.message || e) +
        " No new evidence loaded. Check your network and transaction ID, or choose another provider if needed.";
    }
  } finally {
    if (request === serial) {
      busy = false;
      $("#nativeSubmit").disabled = false;
      $("#nativeRefresh").disabled = false;
      $("#nativeSubmit").textContent = "Search";
    }
  }
}
$("#nativeLookup").addEventListener("submit", (e) => {
  e.preventDefault();
  stop();
  itemPage = 1;
  try {
    const linked = parseNativeExplorerLink($("#nativeHash").value.trim());
    if (linked) {
      if (current().id !== linked.network.id) {
        $("#nativeNetwork").value = linked.network.id;
        change();
      }
      $("#nativeHash").value = linked.key;
      updateNativeExplorer();
    }
    const n = current();
    run({
      id: n.id,
      hash: $("#nativeHash").value.trim(),
      endpoint: getEndpoint(n),
      kind: nativeAddressValid(n, $("#nativeHash").value.trim())
        ? "address"
        : "transaction",
    });
  } catch (e) {
    $("#nativeStatus").textContent = String(e.message || e);
  }
});
$("#nativeRefresh").addEventListener("click", () => {
  if (lastQuery) run(lastQuery);
});
document.addEventListener("detective:page", (e) => {
  if (e.detail !== "native") {
    $("#nativeStatus").textContent = "";
    stop();
    lastQuery = null;
    $("#nativeResult").hidden = true;
    $("#nativeRefreshPanel").hidden = true;
    serial++;
    busy = false;
    $("#nativeSubmit").disabled = false;
    $("#nativeRefresh").disabled = false;
    $("#nativeSubmit").textContent = "Search";
  }
});
function render(c) {
  const paged = pageItems(c.items, itemPage);
  itemPage = paged.page;
  const rawPreview = displayJSON(c.raw);
  $("#nativeResult").hidden = false;
  $("#nativeResult").innerHTML =
    '<div class="casehead"><div><span class="eyebrow">' +
    escape(c.network) +
    "</span><h2>" +
    escape(c.type) +
    ' transaction evidence</h2></div><span class="badge ' +
    (/failed|revert/i.test(c.status)
      ? "red"
      : /pending|unconfirmed|unknown/i.test(c.status)
        ? "gold"
        : "green") +
    '">' +
    escape(c.status) +
    '</span></div><p class="sub">Source ' +
    escape(c.source) +
    " · Checked " +
    escape(new Date(c.checkedAt).toLocaleString()) +
    '</p><p class="mono">' +
    escape(c.key) +
    '</p><div class="metrics">' +
    c.metrics
      .map(
        ([k, v]) =>
          '<div class="metric"><label>' +
          escape(k) +
          "</label><b>" +
          escape(v) +
          "</b></div>",
      )
      .join("") +
    '</div><div class="details">' +
    c.detail
      .map(
        ([k, v]) =>
          '<div class="detail"><strong>' +
          escape(k) +
          "</strong><span>" +
          escape(v) +
          "</span><span></span></div>",
      )
      .join("") +
    (c.genesisHash
      ? '<div class="detail"><strong>Cluster check</strong><span>Genesis hash matched selected cluster</span><span></span></div>'
      : "") +
    '</div><p><a href="' +
    escape(c.explorer) +
    '" target="_blank" rel="noopener noreferrer">View in explorer</a> · <button class="secondary" id="nativeExport">Export JSON</button></p><div class="warning">' +
    c.notes.map(escape).join(" ") +
    '</div><h3 class="mt-18">Evidence items (' +
    (c.itemCount ?? c.items.length) +
    ')</h3><p class="sub">Showing ' +
    paged.start +
    "–" +
    paged.end +
    " of " +
    c.items.length +
    ' displayed items.</p><div class="native-items">' +
    paged.items
      .map(
        (x) =>
          '<article class="log-card"><h3>' +
          escape(x.title) +
          "</h3>" +
          x.fields
            .map(
              ([k, v]) =>
                '<div class="detail"><strong>' +
                escape(k) +
                "</strong><span>" +
                escape(String(v).slice(0, 4000)) +
                "</span><span></span></div>",
            )
            .join("") +
          "</article>",
      )
      .join("") +
    "</div>" +
    (paged.pages > 1
      ? '<div class="page-controls"><button class="secondary" data-native-page="-1" ' +
        (paged.page === 1 ? "disabled" : "") +
        ">Previous items</button><span>" +
        paged.page +
        " / " +
        paged.pages +
        '</span><button class="secondary" data-native-page="1" ' +
        (paged.page === paged.pages ? "disabled" : "") +
        ">Next items</button></div>"
      : "") +
    "<details><summary>Raw endpoint response</summary><pre>" +
    escape(rawPreview.text) +
    "</pre>" +
    (rawPreview.truncated
      ? '<p class="sub">Raw preview capped. Export JSON for full bounded evidence.</p>'
      : "") +
    "</details>";
  $("#nativeExport").addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(c, null, 2)], {
        type: "application/json",
      }),
      u = URL.createObjectURL(blob),
      a = document.createElement("a");
    a.href = u;
    a.download = "timtamz-native-" + c.type.toLowerCase() + ".json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(u), 1000);
  });
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("button[data-native-page]");
  if (b && result) {
    itemPage += Number(b.dataset.nativePage);
    render(result);
  }
});
change();
