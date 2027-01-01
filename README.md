<img src="assets/notebook.svg?v=2" alt="Timtamz Onchain" width="100%">

# Timtamz Onchain Detective

A read-only blockchain investigation notebook, designed to help people understand public transactions and addresses without connecting a wallet, signing anything, or moving funds.

**v1.1.0 · January 1, 2027 · Live**

- [Timtamz Onchain](https://timtamz-onchain.vercel.app/)
- [Timtamz Website](https://timtamz.vercel.app/)
- [Network Guide](https://timtamz-network.vercel.app/)
- [Devtools](https://timtamz-devtools.vercel.app/)
- [Journal](https://timtamz-journal.vercel.app/)

## At a glance

| | |
| --- | --- |
| Purpose | Understand a public address or transaction before trusting it |
| Mode | Read-only. No wallet connection, no signing, no approvals, no transfers |
| EVM coverage | 37 ready-to-select presets, 2,994 registry records |
| Native chains | Solana and Bitcoin, mainnet and test networks |
| Practice | 148 clearly marked fictional cases |
| Casebook | Notes saved locally in the browser, exportable as JSON and Markdown |
| Privacy | No account, no API key, no seed phrase ever asked |

Every transaction tells a story. This notebook is for finding out what really happened, from the evidence: status, sender and receiver, value, gas and fees, event logs, and the observations that should make you slow down.

## Start investigating

1. Choose the network where you want to search.
2. Enter a public wallet or contract address, transaction hash, or supported explorer URL.
3. Select **Search**. A recognized explorer URL selects its configured network automatically.
4. Read the address overview or transaction evidence. Use **View in explorer** for the full external record and indexed history.

The initial view is live search. **Try practice cases** opens clearly marked fictional examples with no transaction query. Native chains have a dedicated view for raw Solana and Bitcoin identifiers; supported native explorer URLs also work from the main search.

### Address overview

- Native balance and source timestamp.
- EVM account nonce and whether bytecode is present; these do not establish ownership, contract safety or complete transaction counts.
- Solana confirmed native SOL balance; Bitcoin confirmed address balance, transaction count and unconfirmed net change as reported by the explorer API.
- Copy address, network and provider information, direct explorer history link.
- Token portfolios, NFT holdings and complete indexed address histories are **not** reconstructed by this app. The external explorer provides those views when available.

### Transaction evidence

Overview, evidence trail (top-level receipt only), calldata selector hints, event logs, gas & fees, observations and bounded raw evidence. A successful status does not establish trust. Internal traces, complete balance deltas, token metadata, verified ABIs and audit verdicts are outside the current scope.

### Other notebook pages

| Page | Purpose |
| --- | --- |
| Investigate | Live address or transaction search; optional clearly marked practice cases |
| Networks | Search, filter and configure EVM networks by chain ID |
| Native chains | Solana signatures and accounts, Bitcoin TXIDs and addresses |
| My Casebook | Save EVM transaction notes locally; export JSON and Markdown |
| Field Guide | Learn status, token events, approvals, gas and verification |

## Coverage

The bundled Ethereum Lists community catalog contains **2,994** chain-ID records. The live feed is refreshed when available, with cached/bundled fallback. Registry membership is not proof that a chain is active, supported by a live working RPC, or safe. Deprecated records are reference-only.

The initial configuration contains **37** EVM presets (18 mainnet and 19 testnet) and **148** fictional examples, with additional locally configured networks possible. Presets use public endpoint URLs and network documentation references. Each endpoint can fail or rate-limit; custom endpoints are user-configured, not independently verified.

| Native family | Environments |
| --- | --- |
| Solana | Mainnet, Devnet, Testnet |
| Bitcoin | Mainnet, Testnet3, Testnet4, Signet |

Other non-EVM families are not implemented by this version. A raw address cannot reliably identify its blockchain; choose the network manually. Supported explorer URLs are matched against configured HTTPS host and path, never used as arbitrary RPC destinations.

## Safety boundaries

- A successful transaction status does not establish trust. Read the evidence, not just the badge.
- An address overview shows a point-in-time provider response: balance, nonce, bytecode presence. It does not prove ownership, contract safety, or a complete history.
- Public endpoints receive the identifier you search and may see your IP address. Never paste a private key or seed phrase, including strings that resemble a transaction hash.
- A custom RPC or explorer is user-selected. Configuring one is not a trust endorsement.
- Registry membership is not proof that a chain is active, reachable, or safe.

## Verification

This release was checked before publishing: 33 of 33 automated tests passing, the static asset check passing, desktop and mobile layouts rendered and inspected, and the live site answering with its security headers in place. The audit notes live in `docs/AUDIT.md`.

## Repository guide

```
dist/
  index.html              Notebook structure and controls
  detective.css           Full-width responsive notebook design
  detective-app.mjs        EVM UI, registry, casebook and search
  detective-core.mjs       Strict read-only RPC, receipts and decoding
  address-core.mjs         EVM, Solana and Bitcoin address adapters
  address-view.mjs         Shared escaped address overview renderer
  explorer-links.mjs       Network-aware transaction/address link parser
  native-core.mjs          Solana and Bitcoin transaction adapters
  native-ui.mjs            Native investigation interface
  network-config.mjs       Public HTTPS and custom configuration validation
  registry-sync.mjs        Community registry sync, cache and fallback
  chain-catalog.mjs        Bundled registry snapshot loader
  chain-catalog-*.mjs      Registry snapshot, split into 10 parts
  safety.mjs               Request budgets, caching and response limits
  *.woff2 / *.webp / *.png Local fonts, character and favicon
  *-LICENSE.txt            Third-party notices
assets/
  notebook.svg             Animated Timtamz Onchain README hero
scripts/
  verify.mjs               Static asset/reference checks
  serve.mjs                Local-only static server
tests/                     Dependency-free Node test suites
docs/
  AUDIT.md                 Verified findings and remaining release gates
package.json               Local commands and release metadata
vercel.json                Static output and response headers
```

## Privacy and safety

- Read-only RPC allowlists; requests never sign, transfer, approve or ask for seed phrases.
- Public endpoints receive the query identifier and may see the visitor's IP address. Never paste private keys or secrets, including strings that resemble transaction hashes.
- Chain ID or Solana genesis checks precede lookups. A result is a point-in-time provider response, not an independent security audit.
- Casebook and custom network settings remain in browser storage; saved cases can be removed or exported.
- Per-tab request gating, bounded payloads, paginated evidence, caching and background refresh limits reduce client and provider load. No global cross-user quota is enforced by this static build.
- Static CSP is present in HTML, and the live site serves stricter response headers on top of it.

## Maintenance

Update network presets in `dist/detective-app.mjs` only after checking official documentation; retain source and review date. The community catalog source is [Ethereum Lists](https://github.com/ethereum-lists/chains) and the feed is [chainid.network](https://chainid.network/chains.json). Preserve its MIT notice when updating the bundled snapshot. Run all tests and verify the actual affected browser flow before sharing a release.

## Attribution

Original Timtamz character artwork and branding belong to their owner. The included Nunito and Caveat fonts retain their SIL Open Font License notices; the community catalog retains its original MIT notice. No project-wide open-source license is asserted.
