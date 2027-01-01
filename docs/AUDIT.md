# Timtamz Onchain Detective · Final release-candidate audit

**January 1, 2027 | v1.1.0**

## What changed

- Search and explorer actions at the top. Live search is the default, practice is explicitly separate.
- EVM and native address overview now share the same component: copyable identifier, readable balances, network/source details beside history guidance, external explorer action.
- Live transaction evidence occupies the large column; practice sidebar appears only for fictional cases.
- Compact responsive search, two-row mobile navigation, wrapping long IDs, balance values and URLs; desktop remains full width.
- Original blue-shirt character artwork, local fonts, cream-blue notebook theme, subtle animation and reduced-motion support preserved.
- Formatted human-readable code, source map, local commands and third-party license notices.

## Verification

| Check | Result |
| --- | --- |
| Node unit/regression suites | 33 passed, 0 failed |
| BNB Smart Chain public address | Actual provider response; balance, nonce, bytecode status, chain ID, explorer link |
| Ethereum Sepolia public transaction URL | Actual receipt, ERC-20-shaped log, gas, correct chain selection |
| Bitcoin mainnet address URL | Actual explorer API response, shared address layout |
| Ethereum mainnet address and Solana mainnet address | Real responses verified during v1.0; Solana used explicitly selected alternate public provider |
| Bitcoin mainnet transaction | Actual record verified during v0.9 |
| Practice case | Fictional approval opens; genuine transaction result and practice sidebar remain separate |
| Registry search | Chain ID 84532 returns Base Sepolia; community catalog count remains dynamic |
| Desktop browser | Document client width, main width and scroll width all 1,348 CSS px; no horizontal overflow |
| Mobile | Responsive styles reviewed; physical/mobile viewport browser testing not performed in this environment |
| Active request bounds | Mock tests for allowlist, invalid parameters, chain mismatch, bounded streams, 1,000-item decoding cap, cache and per-tab quota |
| Injection handling | Renderer test verifies escape of malicious HTML and unsafe link rejection |
| Fonts and registry | Local original font notices; bundled Ethereum Lists MIT notice matches upstream |
| Local portable server | HTTP 200 HTML and JS with appropriate MIME types, CSP, frame denial, no-referrer, nosniff and permissions headers; private path returned 404 |
| Production | Not deployed to Vercel or GitHub; no real multi-user load test or production header verification |

## Security boundaries

Read-only lookup does not certify a wallet or transaction as safe. Public addresses, hashes, and IP addresses can be visible to the selected provider. No credentials are required. A pasted private key may resemble a hash: do not paste it.

RPC responses are capped at 2 MiB, registry responses at 8 MiB, decoded evidence at 1,000 items and displayed 25 per page. Request limits are 36 per minute per provider origin, maximum three concurrent requests per browser tab. They are not global load protection. Data is cached and refreshed adaptively; address overviews are checked on demand.

A custom RPC/explorer is user-selected and not an authorization or trust endorsement. The static browser model has no backend proxy that forwards arbitrary URLs. The HTML CSP and optional Vercel response headers restrict resource types while allowing public HTTPS RPC requests. No wallet, signing, approval, broadcasting or transfer methods are implemented.

## Before public release

1. Run the mobile browser matrix (390px and small phones) and verify keyboard/focus behavior.
2. Deploy an approved **preview** only; verify actual HTTP headers and static MIME types with the host. Check the optional configuration against [Vercel project configuration](https://vercel.com/docs/project-configuration/vercel-json).
3. Run an authorized capacity test against owned/mocked infrastructure, not shared public RPCs. Provide shared throttling/cache or dedicated providers if expected traffic requires it.
4. Review network endpoint availability and explorer URLs. Registry records are not verified active networks.
5. Keep app-wide licensing separate from the included third-party notices.

**Verdict:** functional read-only release candidate, suitable for review and controlled beta. Not a guarantee of production security or scalability.
