/** Shared address overview for EVM, Solana and Bitcoin; all endpoint text is escaped. */
const escape = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (ch) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        ch
      ],
  );
function safeLink(value) {
  try {
    const u = new URL(value);
    return u.protocol === "https:" && !u.username && !u.password
      ? u.href
      : null;
  } catch {
    return null;
  }
}
export function addressOverview(c, explorer) {
  const link = safeLink(explorer);
  const metrics = c.metrics
    .map(
      ([label, value]) =>
        '<div class="metric"><label>' +
        escape(label) +
        "</label><b>" +
        escape(value) +
        "</b></div>",
    )
    .join("");
  const details = c.detail
    .map(
      ([label, value]) =>
        '<div class="detail"><strong>' +
        escape(label) +
        "</strong><span>" +
        escape(value) +
        "</span></div>",
    )
    .join("");
  return (
    '<div class="address-heading"><div><span class="eyebrow">' +
    escape(c.network) +
    ' / PUBLIC ADDRESS</span><h2>Address overview</h2><div class="address-identity"><code>' +
    escape(c.address) +
    '</code><button type="button" class="tiny" data-copy="' +
    escape(c.address) +
    '">Copy address</button></div></div><span class="badge green">READ-ONLY</span></div>' +
    '<div class="metrics address-metrics">' +
    metrics +
    "</div>" +
    '<div class="address-detail-grid"><section class="address-sheet"><h3>Network &amp; source</h3><div class="details">' +
    details +
    '</div><p class="sub">Last checked: ' +
    escape(new Date(c.checkedAt).toLocaleString()) +
    "</p></section>" +
    '<section class="address-sheet address-history"><h3>Transaction history &amp; holdings</h3><p>' +
    escape(c.notes) +
    "</p>" +
    (link
      ? '<a class="action explorer-button" href="' +
        escape(link) +
        '" target="_blank" rel="noopener noreferrer">View full history in explorer</a>'
      : '<p class="sub">No explorer is configured for this network.</p>') +
    "</section></div>"
  );
}
