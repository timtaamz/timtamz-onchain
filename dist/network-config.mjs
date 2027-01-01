export function publicHttps(value) {
  try {
    if (
      typeof value !== "string" ||
      value.length > 250 ||
      /[\s{}<>$]/.test(value)
    )
      return null;
    const u = new URL(value);
    const host = u.hostname.toLowerCase();
    if (
      u.protocol !== "https:" ||
      u.username ||
      u.password ||
      u.search ||
      u.hash ||
      !host.includes(".") ||
      /^[\d.]+$/.test(host) ||
      host.includes(":") ||
      host.endsWith(".local") ||
      host.endsWith(".internal") ||
      host.endsWith(".localhost") ||
      host.endsWith(".home") ||
      host.endsWith(".lan") ||
      host === "localhost" ||
      /\/[A-Za-z0-9_-]{24,}(\/|$)/.test(u.pathname)
    )
      return null;
    return u.href;
  } catch {
    return null;
  }
}
export function normalizeCustom(v) {
  const id = Number(v.id),
    decimals = Number(v.decimals),
    name = String(v.name ?? "").trim(),
    asset = String(v.asset ?? "").trim(),
    rpc = publicHttps(v.rpc),
    scan = v.scan ? publicHttps(v.scan) : "";
  if (!Number.isSafeInteger(id) || id <= 0)
    throw Error("Chain ID must be a positive safe integer.");
  if (!name || name.length > 100 || !asset || asset.length > 20)
    throw Error("Enter a network name and native asset symbol.");
  if (
    !Number.isInteger(decimals) ||
    decimals < 0 ||
    decimals > 36 ||
    String(v.decimals).trim() === ""
  )
    throw Error(
      "Enter native asset decimals (0–36). Verify this value with the chain documentation.",
    );
  if (!["Mainnet", "Testnet", "Unclassified"].includes(v.type))
    throw Error("Choose the network type.");
  if (!rpc)
    throw Error(
      "Enter a public HTTPS RPC URL without an API key, credentials, IP address, or query string.",
    );
  if (v.scan && !scan)
    throw Error(
      "Explorer URL must be public HTTPS without credentials or query parameters.",
    );
  const source =
    typeof v.source === "string" &&
    /^https:\/\/chainid\.network\/chain\/\d+\/$/.test(v.source)
      ? v.source
      : "";
  return {
    id,
    name,
    asset,
    decimals,
    rpc,
    scan,
    source,
    type: v.type,
    tier: "custom",
    status: "user-configured",
    ecosystem: v.ecosystem ? String(v.ecosystem).slice(0, 100) : "Custom",
  };
}
