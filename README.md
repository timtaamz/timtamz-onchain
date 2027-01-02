<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="./assets/timtamz-onchain.png">
  <img src="./assets/timtamz-onchain-lite.webp" width="100%" alt="Timtamz">
</picture>

# Timtamz Onchain Detective

**Every transaction tells a story. Find out what really happened.**

Why did a transaction fail? Where did the assets move? What does a token approval actually mean?

Timtamz Onchain Detective is a read-only blockchain investigation notebook for exploring public transactions and addresses. Inspect real blockchain data, try a fictional case, and keep your observations in a personal casebook. No account, wallet connection, signature, approval, or transfer is required.

[**Open Timtamz Onchain Detective**](https://timtamz-onchain.vercel.app) · [2. Start investigating](#2-start-investigating) · [3. Features](#3-features) · [4. Network coverage](#4-network-coverage) · [6. Privacy](#6-privacy-and-safety) · [9. Maintenance](#9-maintenance)

## 1. At a glance

| | |
| --- | --- |
| Purpose | Understand a public address or transaction before trusting it |
| Access | Read-only public data; no wallet connection or signing |
| EVM presets | 37 configured networks: 18 mainnets and 19 testnets |
| EVM registry | 2,994 bundled community chain-ID records |
| Native chains | Solana and Bitcoin across seven network environments |
| Practice | 148 fictional cases: four examples per initial EVM preset |
| My Casebook | EVM transaction notes saved in the browser, with JSON and Markdown exports |
| Field Guide | Short explanations of transaction evidence, fees, approvals and verification |

## 2. Start investigating

1. Open [Timtamz Onchain Detective](https://timtamz-onchain.vercel.app) and choose the network you want to search.
2. Paste a **public wallet or contract address**, transaction hash, or supported explorer link. Recognized explorer URLs select the corresponding configured network automatically; otherwise, choose the network yourself.
3. Select **Search**. The notebook displays the address overview or transaction evidence returned by the selected public endpoint.
4. Use the explorer link to cross-check the record, review the evidence, and save your observations to My Casebook for an EVM transaction.

Live search is the opening view. If you are learning rather than checking a real transaction, select **Try practice cases**, choose a network, then open one of the clearly marked fictional examples. Raw Solana and Bitcoin identifiers have their own **Native chains** view; supported native explorer URLs also work from the main search.

## 3. Features

### Address overview

| Network family | What the address overview displays |
| --- | --- |
| EVM | Native asset balance, account nonce, whether bytecode is present, chain ID, network type and data provider |
| Solana | Confirmed native SOL balance, slot and data provider |
| Bitcoin | Confirmed address balance, confirmed transaction count, unconfirmed net change and data provider, as reported by the explorer API |

Copy the public address, see when the data was checked, or open its history in the configured explorer. An account nonce is not a complete transaction count. Bytecode presence does not prove ownership or safety. Token portfolios, NFT holdings and complete indexed address histories are not reconstructed by the notebook.

### EVM transaction evidence

| View | What to look for |
| --- | --- |
| Overview | Transaction status, sender and destination, value, block and confirmation context |
| Evidence trail | Top-level receipt timeline, from submission to execution, emitted logs and fee accounting |
| Calldata | Recognized function selector hints and selected arguments |
| Event logs | ERC-20, ERC-721 and ERC-1155-shaped transfers and approvals; unknown events remain raw |
| Gas & fees | Gas used, limit, price, execution fee and separately reported additional fee fields |
| Observations | Evidence-based points to review, not a trust score or safety verdict |
| Raw evidence | Bounded response preview and JSON export |

A successful status confirms reported execution, not that a contract or recipient is trustworthy. The evidence trail is derived from the top-level receipt; it is not a trace of internal calls. Token amounts may be raw base units, and selectors or event signatures alone do not establish a verified ABI.

### Native transactions

- **Solana:** Inspect a transaction signature, slot, reported fee, instructions and available response metadata.
- **Bitcoin:** Inspect a TXID, reported confirmation status, inputs, outputs and fee. Output totals may include change and do not necessarily equal the amount paid to another party.

Both views provide a direct explorer link and a JSON export of bounded transaction evidence. Solana checks the selected cluster before lookup; public providers may limit older transaction history.

### Practice cases

Each of the 37 initial EVM presets includes four fictional cases, for a total of 148 examples:

| Case | Lesson |
| --- | --- |
| Send coins | Separate native value from the execution fee |
| Send a token | A token transfer can appear in an event even when native value is zero |
| Approve a token | An allowance may permit future spending without transferring tokens immediately |
| Failed transaction | A reverted call may still consume gas |

Practice data is clearly marked, does not query a transaction, and is not a record of actual funds or activity.

### My Casebook and Field Guide

Save EVM transaction observations and evidence snapshots in My Casebook, reopen or remove saved cases, and export a case as JSON or a Markdown report. Notes remain in your browser rather than a shared account.

The Field Guide explains receipt status, native value and token events, approvals, gas fees, and why evidence must be verified in context. It complements the beginner lessons and simulations in [Timtamz Network Guide](https://timtamz-network.vercel.app).

## 4. Network coverage

### Configured EVM presets

The initial directory contains 37 ready-to-select presets with network information, public RPC endpoints and explorer references. Mainnet and testnet are kept distinct.

| Ecosystem | Mainnet | Testnet |
| --- | --- | --- |
| Ethereum | Ethereum Mainnet | Ethereum Sepolia |
| Base | Base Mainnet | Base Sepolia |
| Arbitrum | Arbitrum One | Arbitrum Sepolia |
| OP | OP Mainnet | OP Sepolia |
| Polygon | Polygon PoS | Polygon Amoy |
| BNB Chain | BNB Smart Chain | BNB Chain Testnet |
| Avalanche | Avalanche C-Chain | Avalanche Fuji |
| Linea | Linea | Linea Sepolia |
| GIWA | None configured | GIWA Sepolia |
| Unichain | Unichain Mainnet | Unichain Sepolia |
| Ink | Ink Mainnet | Ink Sepolia |
| Soneium | Soneium Mainnet | Soneium Minato |
| Gnosis | Gnosis Mainnet | Gnosis Chiado |
| Celo | Celo Mainnet | Celo Sepolia |
| Berachain | Berachain Mainnet | Berachain Bepolia |
| Sonic | Sonic Mainnet | Sonic Testnet |
| Sei | Sei Mainnet | Sei Testnet |
| Abstract | Abstract Mainnet | Abstract Testnet |
| Monad | Monad Mainnet | Monad Testnet |

### Community registry

The bundled snapshot contains **2,994 chain-ID records** from [Ethereum Lists](https://github.com/ethereum-lists/chains). The directory supports search by name or chain ID, filtering by network type and configuration source, and user-configured public HTTPS RPC endpoints. The [community feed](https://chainid.network/chains.json) refreshes when available, with cached and bundled fallback.

A registry record is not a verified, ready-to-use RPC. Community entries may be retired, unclassified or unreachable. Deprecated records are reference-only. The configured preset count and live registry count are separate because locally added networks and refreshed community data may change them.

### Native networks

| Family | Configured environments |
| --- | --- |
| Solana | Mainnet, Devnet, Testnet |
| Bitcoin | Mainnet, Testnet3, Testnet4, Signet |

These are distinct adapters rather than EVM networks. Other non-EVM families are outside the current coverage.

## 5. Page guide

| Page | Purpose |
| --- | --- |
| Investigate | Search a public address, transaction hash or supported explorer link; switch to fictional practice cases when learning |
| Networks | Browse configured EVM presets and the community catalog; search, filter or configure a network |
| Native chains | Inspect Solana addresses and signatures or Bitcoin addresses and TXIDs |
| My Casebook | Revisit locally saved EVM transaction observations |
| Field Guide | Learn what the evidence does and does not tell you |

## 6. Privacy and safety

- **Read-only.** The RPC allowlists permit public data reads, not signing, approvals, fund transfers or wallet connection. No API key, password or recovery phrase is requested. Never paste a private key, even if it looks like a transaction hash.
- **Provider visibility.** During a live lookup the selected public RPC or explorer API receives the public identifier and may see your IP address. Public endpoints may rate-limit, block browser requests or return incomplete historical data.
- **Network verification.** EVM chain-ID and Solana genesis-hash checks verify the endpoint's reported network before lookup. A custom RPC or explorer is user-selected and not an independent endorsement.
- **Browser storage.** Casebook notes, saved snapshots, custom networks and registry cache are stored locally. Clearing browser storage may remove them; export important evidence first.
- **Performance safeguards.** Per-tab request budgets limit each provider origin to 36 requests per minute and three concurrent requests. Response sizes are bounded, evidence is paginated, cache requests are deduplicated, and receipt refresh intervals adapt to the case. These are not shared cross-user capacity guarantees.
- **Evidence, not an audit.** A reported balance, status, event or selector is a point-in-time provider response. None proves real-world identity, ownership, legitimacy or contract safety.

## 7. Verification

The repository includes dependency-free Node regression tests for the registry, EVM and native reads, address lookups, explorer links, rendering safety, request bounds and cache behavior. See the [audit notes](./docs/AUDIT.md) for the recorded checks and their limitations.

## 8. Repository guide

| Path | Responsibility |
| --- | --- |
| [dist/index.html](./dist/index.html) | Notebook page structure, navigation, search and practice controls |
| [dist/detective.css](./dist/detective.css) | Responsive cream-and-blue notebook styles, animations and reduced motion |
| [dist/detective-app.mjs](./dist/detective-app.mjs) | EVM interface, 37 network presets, fictional cases, registry and casebook |
| [dist/detective-core.mjs](./dist/detective-core.mjs) | Read-only EVM RPC allowlist, receipt analysis and decoding |
| [dist/address-core.mjs](./dist/address-core.mjs) · [dist/address-view.mjs](./dist/address-view.mjs) | Public address adapters and shared address overview |
| [dist/native-core.mjs](./dist/native-core.mjs) · [dist/native-ui.mjs](./dist/native-ui.mjs) | Solana and Bitcoin adapters and native investigation view |
| [dist/explorer-links.mjs](./dist/explorer-links.mjs) | Network-aware transaction and address URL validation |
| [dist/network-config.mjs](./dist/network-config.mjs) | Custom network and public HTTPS endpoint validation |
| [dist/registry-sync.mjs](./dist/registry-sync.mjs) · [dist/chain-catalog.mjs](./dist/chain-catalog.mjs) · `dist/chain-catalog-0.mjs` through `dist/chain-catalog-9.mjs` | Registry refresh, cache, bundled snapshot loader and ten data parts |
| [dist/safety.mjs](./dist/safety.mjs) | Request gating, bounded responses, pagination and refresh policies |
| [assets/notebook.svg](./assets/notebook.svg) · [dist/tim.webp](./dist/tim.webp) · [dist/favicon.png](./dist/favicon.png) | Animated README hero, original character and favicon |
| [tests/](./tests/) · [scripts/verify.mjs](./scripts/verify.mjs) | Regression tests and static asset/reference verification |
| [docs/AUDIT.md](./docs/AUDIT.md) | Recorded audit findings and release limitations |

## 9. Maintenance

- **Update a preset.** Check official network documentation before editing `dist/detective-app.mjs`. Preserve the chain ID, network type, public endpoint, explorer, currency, source and review date.
- **Refresh the catalog.** Keep the bundled snapshot and its ten parts consistent with the community registry. Preserve the original MIT notice and treat deprecated or unsupported records as reference-only.
- **Change transaction or address handling.** Keep the read-only method allowlists, input validation, chain or cluster checks and bounded responses. Add a focused regression test and check the affected browser flow.
- **Update practice or education.** Keep examples fictional, label them clearly, and do not infer missing onchain data or imply audit results.
- **Review changes.** Check search, network selection, casebook persistence, error states and narrow/wide layout. Report reproducible issues with public or fictional sample data, never a private key.

## 10. More from Timtamz

[Website](https://timtamz.vercel.app) · [Journal](https://timtamz-journal.vercel.app) · [Network Guide](https://timtamz-network.vercel.app) · [DevTools](https://timtaamz-devtools.vercel.app/) · [Mint Notes](https://timtamz-mint.vercel.app) · [GitHub profile](https://github.com/timtaamz)

## 11. Artwork and credits

Original Timtamz character artwork and branding belong to their owner. The animated notebook hero is part of the Timtamz project identity.

- The bundled [Ethereum Lists registry](https://github.com/ethereum-lists/chains) retains its [MIT notice](./dist/CHAIN-REGISTRY-LICENSE.txt).
- [Nunito](./dist/Nunito-LICENSE.txt) and [Caveat](./dist/Caveat-LICENSE.txt) are included under their respective SIL Open Font License notices.

This project is licensed under the [Timtamz License](LICENSE). Third-party notices above still apply.
