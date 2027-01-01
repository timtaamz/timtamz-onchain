import {
  HASH,
  ADDRESS,
  lookupTransaction,
  refreshEvmHead,
  analyze,
  decodeInput,
  rpc,
} from "./detective-core.mjs";
import {
  browserStorage,
  displayJSON,
  pageItems,
  pollDelay,
  MAX_DECODED_ITEMS,
} from "./safety.mjs";
const REGISTRY_DATE = "2027-01-01";
import { addressOverview } from "./address-view.mjs";
import { lookupEvmAddress, validBitcoinAddress } from "./address-core.mjs";
import { validSolanaAddress } from "./native-core.mjs";
import {
  evmExplorerLink,
  parseEvmExplorerLink,
  parseNativeExplorerLink,
} from "./explorer-links.mjs";
import { normalizeCustom, publicHttps } from "./network-config.mjs";
import {
  getRegistry,
  readRegistryCache,
  writeRegistryCache,
  SYNC_INTERVAL,
} from "./registry-sync.mjs";
const $ = (s) => document.querySelector(s),
  $$ = (s) => [...document.querySelectorAll(s)];
const address = (n) => "0x" + n.repeat(40),
  hash = (n) => "0x" + n.repeat(64);
const fixtures = {
  transfer: {
    id: "transfer",
    n: "01",
    title: "A simple ETH transfer",
    type: "Native transfer",
    network: "Base Sepolia",
    chain: 84532,
    hash: hash("a"),
    status: "Success",
    asset: "ETH",
    value: "0.025 ETH",
    gas: 21000,
    price: 0.002,
    from: address("1"),
    to: address("2"),
    method: "Native value transfer",
    block: "Simulated block 1024001",
    summary:
      "The sender transferred 0.025 test ETH to a recipient. The transaction also paid an execution fee in ETH.",
    events: [],
    checks: [
      "Receipt reports successful execution.",
      "Native value and gas fee are different amounts.",
      "Verify the recipient independently before any real transfer.",
    ],
    caution: "This sample does not include any Layer 1 data fee.",
  },
  token: {
    id: "token",
    n: "02",
    title: "An ERC-20 token transfer",
    type: "Token transfer",
    network: "Ethereum Sepolia",
    chain: 11155111,
    hash: hash("b"),
    status: "Success",
    asset: "ETH",
    value: "0 ETH",
    gas: 56000,
    price: 1.5,
    from: address("3"),
    to: address("4"),
    method: "transfer(address,uint256)",
    block: "Simulated block 1024002",
    summary:
      "The sender called a fictional ERC-20 contract to transfer 50 TEST to a recipient. The native transaction value remains zero.",
    events: [
      {
        name: "Transfer",
        from: address("3"),
        to: address("5"),
        amount: "50 TEST",
        contract: address("4"),
      },
    ],
    checks: [
      "A Transfer event records the example token movement.",
      "Zero native value does not mean zero token transfer.",
      "Verify the token contract and decimals independently.",
    ],
    caution: "TEST is a fictional token label, not a real asset.",
  },
  approval: {
    id: "approval",
    n: "03",
    title: "A token allowance approval",
    type: "Contract approval",
    network: "Arbitrum Sepolia",
    chain: 421614,
    hash: hash("c"),
    status: "Success",
    asset: "ETH",
    value: "0 ETH",
    gas: 48000,
    price: 0.02,
    from: address("6"),
    to: address("7"),
    method: "approve(address,uint256)",
    block: "Simulated block 1024003",
    summary:
      "The sender allowed a fictional spender to use up to 10,000 TEST tokens. No tokens were transferred by the approval itself.",
    events: [
      {
        name: "Approval",
        owner: address("6"),
        spender: address("8"),
        allowance: "10,000 TEST",
        contract: address("7"),
      },
    ],
    checks: [
      "An Approval event changes the spender allowance.",
      "No token transfer is shown in this receipt.",
      "Review spender identity and allowance before approving.",
    ],
    caution:
      "A high allowance can permit future transfers. A successful approval is not a safety signal.",
  },
  failed: {
    id: "failed",
    n: "04",
    title: "A reverted contract call",
    type: "Failed transaction",
    network: "Polygon Amoy",
    chain: 80002,
    hash: hash("d"),
    status: "Reverted",
    asset: "POL",
    value: "0 POL",
    gas: 35000,
    price: 25,
    from: address("9"),
    to: address("e"),
    method: "mint(uint256)",
    block: "Simulated block 1024004",
    summary:
      "The example contract call reverted. No successful mint is recorded, but the transaction consumed gas.",
    events: [],
    checks: [
      "Receipt status indicates a revert.",
      "No persisted token transfer or mint log is shown.",
      "Gas was still consumed; a real revert reason may be unavailable.",
    ],
    caution:
      "A revert does not reveal the exact cause by itself. Do not assume the contract is safe.",
  },
};
const documentedNetworks = [
  {
    id: 1,
    name: "Ethereum Mainnet",
    type: "Mainnet",
    asset: "ETH",
    ecosystem: "Ethereum",
    rpc: "https://ethereum-rpc.publicnode.com",
    scan: "https://etherscan.io",
    source: "https://ethereum.org/developers/docs/networks/",
    verified: "2027-01-01",
    tier: "documented",
    status: "active",
    decimals: 18,
  },
  {
    id: 11155111,
    name: "Ethereum Sepolia",
    type: "Testnet",
    asset: "ETH",
    ecosystem: "Ethereum",
    rpc: "https://ethereum-sepolia-rpc.publicnode.com",
    scan: "https://sepolia.etherscan.io",
    source: "https://ethereum.org/developers/docs/networks/",
    verified: "2027-01-01",
    tier: "documented",
    status: "active",
    decimals: 18,
  },
  {
    id: 8453,
    name: "Base Mainnet",
    type: "Mainnet",
    asset: "ETH",
    ecosystem: "Base",
    rpc: "https://mainnet.base.org",
    scan: "https://basescan.org",
    source: "https://docs.base.org/get-started/connect-to-base",
    verified: "2027-01-01",
    tier: "documented",
    status: "active",
    decimals: 18,
  },
  {
    id: 84532,
    name: "Base Sepolia",
    type: "Testnet",
    asset: "ETH",
    ecosystem: "Base",
    rpc: "https://sepolia.base.org",
    scan: "https://sepolia.basescan.org",
    source: "https://docs.base.org/get-started/connect-to-base",
    verified: "2027-01-01",
    tier: "documented",
    status: "active",
    decimals: 18,
  },
  {
    id: 42161,
    name: "Arbitrum One",
    type: "Mainnet",
    asset: "ETH",
    ecosystem: "Arbitrum",
    rpc: "https://arb1.arbitrum.io/rpc",
    scan: "https://arbiscan.io",
    source:
      "https://docs.arbitrum.io/arbitrum-essentials/reference/node-providers",
    verified: "2027-01-01",
    tier: "documented",
    status: "active",
    decimals: 18,
  },
  {
    id: 421614,
    name: "Arbitrum Sepolia",
    type: "Testnet",
    asset: "ETH",
    ecosystem: "Arbitrum",
    rpc: "https://sepolia-rollup.arbitrum.io/rpc",
    scan: "https://sepolia.arbiscan.io",
    source:
      "https://docs.arbitrum.io/arbitrum-essentials/reference/node-providers",
    verified: "2027-01-01",
    tier: "documented",
    status: "active",
    decimals: 18,
  },
  {
    id: 10,
    name: "OP Mainnet",
    type: "Mainnet",
    asset: "ETH",
    ecosystem: "Optimism",
    rpc: "https://mainnet.optimism.io",
    scan: "https://explorer.optimism.io",
    source:
      "https://docs.optimism.io/op-mainnet/network-information/connecting-to-op",
    verified: "2027-01-01",
    tier: "documented",
    status: "active",
    decimals: 18,
  },
  {
    id: 11155420,
    name: "OP Sepolia",
    type: "Testnet",
    asset: "ETH",
    ecosystem: "Optimism",
    rpc: "https://sepolia.optimism.io",
    scan: "https://testnet-explorer.optimism.io",
    source:
      "https://docs.optimism.io/op-mainnet/network-information/connecting-to-op",
    verified: "2027-01-01",
    tier: "documented",
    status: "active",
    decimals: 18,
  },
  {
    id: 137,
    name: "Polygon PoS",
    type: "Mainnet",
    asset: "POL",
    ecosystem: "Polygon",
    rpc: "https://polygon.drpc.org",
    scan: "https://polygonscan.com",
    source:
      "https://docs.polygon.technology/pos/reference/rpc-endpoints?h=amoy",
    verified: "2027-01-01",
    tier: "documented",
    status: "active",
    decimals: 18,
  },
  {
    id: 80002,
    name: "Polygon Amoy",
    type: "Testnet",
    asset: "POL",
    ecosystem: "Polygon",
    rpc: "https://polygon-amoy.drpc.org",
    scan: "https://amoy.polygonscan.com",
    source:
      "https://docs.polygon.technology/pos/reference/rpc-endpoints?h=amoy",
    verified: "2027-01-01",
    tier: "documented",
    status: "active",
    decimals: 18,
  },
  {
    id: 56,
    name: "BNB Smart Chain",
    type: "Mainnet",
    asset: "BNB",
    ecosystem: "BNB Chain",
    rpc: "https://bsc-dataseed.bnbchain.org",
    scan: "https://bscscan.com",
    source:
      "https://docs.bnbchain.org/bnb-smart-chain/developers/wallet-configuration/",
    verified: "2027-01-01",
    tier: "documented",
    status: "active",
    decimals: 18,
  },
  {
    id: 97,
    name: "BNB Chain Testnet",
    type: "Testnet",
    asset: "tBNB",
    ecosystem: "BNB Chain",
    rpc: "https://data-seed-prebsc-1-s1.bnbchain.org:8545",
    scan: "https://testnet.bscscan.com",
    source:
      "https://docs.bnbchain.org/bnb-smart-chain/developers/wallet-configuration/",
    verified: "2027-01-01",
    tier: "documented",
    status: "active",
    decimals: 18,
  },
  {
    id: 43114,
    name: "Avalanche C-Chain",
    type: "Mainnet",
    asset: "AVAX",
    ecosystem: "Avalanche",
    rpc: "https://api.avax.network/ext/bc/C/rpc",
    scan: "https://explorer.avax.network/c-chain",
    source: "https://build.avax.network/docs/primary-network",
    verified: "2027-01-01",
    tier: "documented",
    status: "active",
    decimals: 18,
  },
  {
    id: 43113,
    name: "Avalanche Fuji",
    type: "Testnet",
    asset: "AVAX",
    ecosystem: "Avalanche",
    rpc: "https://api.avax-test.network/ext/bc/C/rpc",
    scan: "https://explorer-test.avax.network/c-chain",
    source: "https://build.avax.network/docs/primary-network",
    verified: "2027-01-01",
    tier: "documented",
    status: "active",
    decimals: 18,
  },
  {
    id: 59144,
    name: "Linea",
    type: "Mainnet",
    asset: "ETH",
    ecosystem: "Linea",
    rpc: "https://rpc.linea.build",
    scan: "https://lineascan.build",
    source: "https://docs.linea.build/network/build/connect",
    verified: "2027-01-01",
    tier: "documented",
    status: "active",
    decimals: 18,
  },
  {
    id: 59141,
    name: "Linea Sepolia",
    type: "Testnet",
    asset: "ETH",
    ecosystem: "Linea",
    rpc: "https://rpc.sepolia.linea.build",
    scan: "https://sepolia.lineascan.build",
    source: "https://docs.linea.build/network/build/connect",
    verified: "2027-01-01",
    tier: "documented",
    status: "active",
    decimals: 18,
  },
  {
    id: 91342,
    name: "GIWA Sepolia",
    type: "Testnet",
    asset: "ETH",
    ecosystem: "GIWA",
    rpc: "https://sepolia-rpc.giwa.io",
    scan: "https://sepolia-explorer.giwa.io",
    source: "https://docs.giwa.io/giwa-chain/en/get-started/connect-to-giwa",
    verified: "2027-01-01",
    tier: "documented",
    status: "active",
    decimals: 18,
  },
  {
    id: 130,
    name: "Unichain Mainnet",
    type: "Mainnet",
    asset: "ETH",
    ecosystem: "Unichain",
    rpc: "https://mainnet.unichain.org",
    scan: "https://uniscan.xyz",
    source:
      "https://developers.uniswap.org/docs/unichain/technical-information/network-information",
    verified: "2027-01-01",
    tier: "documented",
    status: "active",
    decimals: 18,
  },
  {
    id: 1301,
    name: "Unichain Sepolia",
    type: "Testnet",
    asset: "ETH",
    ecosystem: "Unichain",
    rpc: "https://sepolia.unichain.org",
    scan: "https://sepolia.uniscan.xyz",
    source:
      "https://developers.uniswap.org/docs/unichain/technical-information/network-information",
    verified: "2027-01-01",
    tier: "documented",
    status: "active",
    decimals: 18,
  },
  {
    id: 57073,
    name: "Ink Mainnet",
    type: "Mainnet",
    asset: "ETH",
    ecosystem: "Ink",
    rpc: "https://rpc-gel.inkonchain.com",
    scan: "https://explorer.inkonchain.com",
    source: "https://docs.inkonchain.com/general/network-information",
    verified: "2027-01-01",
    tier: "documented",
    status: "active",
    decimals: 18,
  },
  {
    id: 763373,
    name: "Ink Sepolia",
    type: "Testnet",
    asset: "ETH",
    ecosystem: "Ink",
    rpc: "https://rpc-gel-sepolia.inkonchain.com",
    scan: "https://explorer-sepolia.inkonchain.com",
    source: "https://docs.inkonchain.com/general/network-information",
    verified: "2027-01-01",
    tier: "documented",
    status: "active",
    decimals: 18,
  },
  {
    id: 1868,
    name: "Soneium Mainnet",
    type: "Mainnet",
    asset: "ETH",
    ecosystem: "Soneium",
    rpc: "https://rpc.soneium.org",
    scan: "https://soneium.blockscout.com",
    source: "https://docs.soneium.org/docs/users/wallets",
    verified: "2027-01-01",
    tier: "documented",
    status: "active",
    decimals: 18,
  },
  {
    id: 1946,
    name: "Soneium Minato",
    type: "Testnet",
    asset: "ETH",
    ecosystem: "Soneium",
    rpc: "https://rpc.minato.soneium.org",
    scan: "https://soneium-minato.blockscout.com",
    source: "https://docs.soneium.org/docs/users/wallets",
    verified: "2027-01-01",
    tier: "documented",
    status: "active",
    decimals: 18,
  },
  {
    id: 100,
    name: "Gnosis Mainnet",
    type: "Mainnet",
    asset: "xDAI",
    ecosystem: "Gnosis",
    rpc: "https://rpc.gnosischain.com",
    scan: "https://gnosisscan.io",
    source: "https://docs.gnosis.io/about/networks/",
    verified: "2027-01-01",
    tier: "documented",
    status: "active",
    decimals: 18,
  },
  {
    id: 10200,
    name: "Gnosis Chiado",
    type: "Testnet",
    asset: "xDAI",
    ecosystem: "Gnosis",
    rpc: "https://rpc.chiadochain.net",
    scan: "https://gnosis-chiado.blockscout.com",
    source: "https://docs.gnosis.io/about/networks/",
    verified: "2027-01-01",
    tier: "documented",
    status: "active",
    decimals: 18,
  },
  {
    id: 42220,
    name: "Celo Mainnet",
    type: "Mainnet",
    asset: "CELO",
    ecosystem: "Celo",
    rpc: "https://forno.celo.org",
    scan: "https://celo.blockscout.com",
    source: "https://docs.celo.org/learn/network/overview",
    verified: "2027-01-01",
    tier: "documented",
    status: "active",
    decimals: 18,
  },
  {
    id: 11142220,
    name: "Celo Sepolia",
    type: "Testnet",
    asset: "CELO",
    ecosystem: "Celo",
    rpc: "https://forno.celo-sepolia.celo-testnet.org",
    scan: "https://celo-sepolia.blockscout.com",
    source: "https://docs.celo.org/learn/network/overview",
    verified: "2027-01-01",
    tier: "documented",
    status: "active",
    decimals: 18,
  },
  {
    id: 80094,
    name: "Berachain Mainnet",
    type: "Mainnet",
    asset: "BERA",
    ecosystem: "Berachain",
    rpc: "https://rpc.berachain.com",
    scan: "https://berascan.com",
    source:
      "https://docs.berachain.com/general/introduction/connect-to-berachain",
    verified: "2027-01-01",
    tier: "documented",
    status: "active",
    decimals: 18,
  },
  {
    id: 80069,
    name: "Berachain Bepolia",
    type: "Testnet",
    asset: "BERA",
    ecosystem: "Berachain",
    rpc: "https://bepolia.rpc.berachain.com",
    scan: "https://testnet.berascan.com",
    source:
      "https://docs.berachain.com/general/introduction/connect-to-berachain",
    verified: "2027-01-01",
    tier: "documented",
    status: "active",
    decimals: 18,
  },
  {
    id: 146,
    name: "Sonic Mainnet",
    type: "Mainnet",
    asset: "S",
    ecosystem: "Sonic",
    rpc: "https://rpc.soniclabs.com",
    scan: "https://sonicscan.org",
    source: "https://docs.soniclabs.com/sonic/build-on-sonic/getting-started",
    verified: "2027-01-01",
    tier: "documented",
    status: "active",
    decimals: 18,
  },
  {
    id: 14601,
    name: "Sonic Testnet",
    type: "Testnet",
    asset: "S",
    ecosystem: "Sonic",
    rpc: "https://rpc.testnet.soniclabs.com",
    scan: "https://testnet.sonicscan.org",
    source: "https://docs.soniclabs.com/sonic/build-on-sonic/getting-started",
    verified: "2027-01-01",
    tier: "documented",
    status: "active",
    decimals: 18,
  },
  {
    id: 1329,
    name: "Sei Mainnet",
    type: "Mainnet",
    asset: "SEI",
    ecosystem: "Sei",
    rpc: "https://evm-rpc.sei-apis.com",
    scan: "https://seiscan.io",
    source: "https://docs.sei.io/learn/dev-chains",
    verified: "2027-01-01",
    tier: "documented",
    status: "active",
    decimals: 18,
  },
  {
    id: 1328,
    name: "Sei Testnet",
    type: "Testnet",
    asset: "SEI",
    ecosystem: "Sei",
    rpc: "https://evm-rpc-testnet.sei-apis.com",
    scan: "https://testnet.seiscan.io",
    source: "https://docs.sei.io/learn/dev-chains",
    verified: "2027-01-01",
    tier: "documented",
    status: "active",
    decimals: 18,
  },
  {
    id: 2741,
    name: "Abstract Mainnet",
    type: "Mainnet",
    asset: "ETH",
    ecosystem: "Abstract",
    rpc: "https://api.mainnet.abs.xyz",
    scan: "https://abscan.org",
    source:
      "https://github.com/Abstract-Foundation/abstract-docs/blob/main/connect-to-abstract.mdx",
    verified: "2027-01-01",
    tier: "documented",
    status: "active",
    decimals: 18,
  },
  {
    id: 11124,
    name: "Abstract Testnet",
    type: "Testnet",
    asset: "ETH",
    ecosystem: "Abstract",
    rpc: "https://api.testnet.abs.xyz",
    scan: "https://sepolia.abscan.org",
    source:
      "https://github.com/Abstract-Foundation/abstract-docs/blob/main/connect-to-abstract.mdx",
    verified: "2027-01-01",
    tier: "documented",
    status: "active",
    decimals: 18,
  },
  {
    id: 143,
    name: "Monad Mainnet",
    type: "Mainnet",
    asset: "MON",
    ecosystem: "Monad",
    rpc: "https://rpc1.monad.xyz",
    scan: "https://monadvision.com",
    source:
      "https://docs.metamask.com/embedded-wallets/connect-blockchain/evm/monad/",
    verified: "2027-01-01",
    tier: "documented",
    status: "active",
    decimals: 18,
  },
  {
    id: 10143,
    name: "Monad Testnet",
    type: "Testnet",
    asset: "MON",
    ecosystem: "Monad",
    rpc: "https://testnet-rpc.monad.xyz",
    scan: "https://testnet.monadvision.com",
    source:
      "https://docs.metamask.com/embedded-wallets/connect-blockchain/evm/monad/",
    verified: "2027-01-01",
    tier: "documented",
    status: "active",
    decimals: 18,
  },
];
const networks = [...documentedNetworks];
const storage = browserStorage();
let customNetworks = [];
try {
  const list = JSON.parse(storage?.getItem("timtamz-custom-networks") || "[]");
  if (Array.isArray(list))
    for (const x of list) {
      try {
        const n = normalizeCustom(x);
        if (!networks.some((y) => y.id === n.id)) {
          customNetworks.push(n);
          networks.push(n);
        }
      } catch {}
    }
} catch {}
const cachedRegistry = readRegistryCache(storage);
let registry = cachedRegistry?.records || [],
  registryChecked = cachedRegistry?.checkedAt || null,
  registryState = cachedRegistry
    ? "Cached community registry"
    : "Loading registry",
  registryBusy = false,
  lastRegistryAttempt = registryChecked || 0;
let registryById = new Map(registry.map((n) => [n.id, n]));
const fullCatalog = () => {
  const ids = new Set(networks.map((x) => x.id));
  return [...networks, ...registry.filter((n) => !ids.has(n.id))];
};
function localTime(ms) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "medium",
  }).format(ms);
}
function updateCoverage() {
  const total = registry.length
    ? fullCatalog().length.toLocaleString("en-US")
    : "…";
  $("#registryCount").textContent = total;
  $("#heroRegistryCount").textContent = total;
  $("#registryTotalText").textContent = total;
  $("#registryBrowseCount").textContent = total;
  $("#configuredCount").textContent = networks.length;
  $("#demoCount").textContent = networks.length * 4;
  $("#mainCount").textContent = networks.filter(
    (n) => n.type === "Mainnet",
  ).length;
  $("#testCount").textContent = networks.filter(
    (n) => n.type === "Testnet",
  ).length;
  const checked = registryChecked
    ? "Last successful sync: " + localTime(registryChecked)
    : "Bundled snapshot: " + REGISTRY_DATE;
  const msg = registryState + " · " + checked;
  $("#registrySyncStatus").textContent = msg;
  $("#registryHeroStatus").textContent = msg;
  $(".data-freshness").dataset.state = registryState.startsWith(
    "Registry synced",
  )
    ? "current"
    : registryBusy
      ? "syncing"
      : "fallback";
  $("#registryRefresh").disabled = registryBusy;
  $("#registryRefresh").textContent = registryBusy
    ? "Syncing…"
    : "Refresh registry";
}
async function syncRegistry(force = false) {
  if (registryBusy) return;
  const now = Date.now();
  if (!force && registryChecked && now - registryChecked < SYNC_INTERVAL)
    return;
  registryBusy = true;
  lastRegistryAttempt = Date.now();
  if (!registryChecked) registryState = "Loading registry";
  updateCoverage();
  try {
    const data = await getRegistry();
    registry = data;
    registryById = new Map(data.map((n) => [n.id, n]));
    registryChecked = Date.now();
    const savedOk = writeRegistryCache(storage, data, registryChecked);
    registryState = savedOk
      ? "Registry synced"
      : "Registry synced · session only";
  } catch (e) {
    if (!registry.length) {
      try {
        const mod = await import("./chain-catalog.mjs");
        registry = mod.registry;
        registryById = new Map(registry.map((n) => [n.id, n]));
      } catch {}
    }
    registryState = registry.length
      ? "Catalog update failed · using " +
        (registryChecked ? "last successful cache" : "bundled snapshot")
      : "Catalog update failed · configured networks only, tap Refresh registry to retry";
  } finally {
    registryBusy = false;
    updateCoverage();
    if (!$("#networks").hidden) renderNetworks();
  }
}
const legacy = Object.fromEntries(
  Object.values(fixtures).map((x) => [x.id, x.chain + ":" + x.id]),
);
const templates = { ...fixtures };
Object.keys(fixtures).forEach((k) => delete fixtures[k]);
function makeFixtures(n) {
  for (const base of Object.values(templates)) {
    const kind = base.id,
      id = n.id + ":" + kind,
      old = n.id === base.chain;
    const caseHash = old
      ? base.hash
      : n.id <= 0xffffffff
        ? "0x" +
          n.id.toString(16).padStart(8, "0") +
          base.n.padStart(2, "0") +
          base.hash.slice(2, 56)
        : "0x" +
          n.id.toString(16).padStart(14, "0") +
          base.n.padStart(2, "0") +
          base.hash.slice(2, 50);
    const asset = n.asset;
    const value = kind === "transfer" ? "0.025 " + asset : "0 " + asset;
    const summary =
      kind === "transfer"
        ? "The sender transferred 0.025 " +
          (n.type === "Testnet" ? "test " : "") +
          asset +
          " to a recipient in this fictional case. The execution fee is also denominated in " +
          asset +
          "."
        : base.summary;
    const title =
      kind === "transfer" ? "A simple " + asset + " transfer" : base.title;
    fixtures[id] = {
      ...base,
      id,
      kind,
      network: n.name,
      chain: n.id,
      netType: n.type,
      asset,
      value,
      hash: caseHash,
      title,
      summary,
      caution:
        kind === "transfer"
          ? "Additional rollup data fees, if applicable, are excluded from this illustrative execution fee."
          : base.caution,
    };
  }
}
networks.forEach(makeFixtures);
let active = "84532:transfer",
  tab = "overview",
  saved = {},
  eventPage = 1,
  toastTimer,
  networkFilter = "All",
  scopeFilter = "All",
  catalogPage = 1,
  mode = "demo",
  requestToken = 0,
  receiptTimer = null,
  refreshingReceipt = false;
let addressSnapshot = null;
let liveSnapshots = {};
let savedBundle = null;
try {
  savedBundle = JSON.parse(
    storage?.getItem("timtamz-detective-state-v2") || "null",
  );
} catch {}
try {
  const snapshots =
    savedBundle?.snapshots ||
    JSON.parse(storage?.getItem("timtamz-detective-live") || "{}");
  for (const [id, r] of Object.entries(snapshots)) {
    const n = networks.find((n) => n.id === r?.chain);
    if (
      !n ||
      !HASH.test(r?.rawData?.transaction?.hash || "") ||
      id !== "live:" + n.id + ":" + r.rawData.transaction.hash.toLowerCase()
    )
      continue;
    try {
      const c = analyze(
        n,
        r.rawData.transaction,
        r.rawData.receipt,
        r.rawData.latestBlock === null ? null : BigInt(r.rawData.latestBlock),
      );
      c.checkedAt = r.checkedAt || "Unknown";
      c.snapshot = true;
      fixtures[id] = c;
      liveSnapshots[id] = {
        chain: n.id,
        rawData: c.rawData,
        checkedAt: c.checkedAt,
      };
    } catch {}
  }
} catch {}
try {
  const data =
    savedBundle?.notes ||
    JSON.parse(storage?.getItem("timtamz-detective-cases") || "{}");
  if (data && typeof data === "object")
    saved = Object.fromEntries(
      Object.entries(data)
        .map(([k, v]) => [legacy[k] || k, v])
        .filter(([k, v]) => fixtures[k] && typeof v === "string"),
    );
} catch {}
const fee = (c) =>
  c.live
    ? c.gasDetails.execution
    : ((c.gas * c.price) / 1e9)
        .toFixed(12)
        .replace(/0+$/, "")
        .replace(/\.$/, "");
const escape = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (m) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        m
      ],
  );
function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), 2100);
}
function selectPage(id) {
  if (id !== "investigate") {
    stopReceiptRefresh();
    requestToken++;
    setBusy(false);
  }
  $$(".page").forEach((p) => (p.hidden = p.id !== id));
  $$("[data-page]").forEach((b) => {
    b.classList.toggle("active", b.dataset.page === id);
    b.setAttribute("aria-current", b.dataset.page === id ? "page" : "false");
  });
  if (id === "notebook") renderSaved();
  if (id === "networks") renderNetworks();
  window.scrollTo({ top: 0, behavior: "smooth" });
}
function selectCase(id) {
  addressSnapshot = null;
  stopReceiptRefresh();
  $("#receiptRefreshStatus").textContent = "";
  if (!fixtures[id]) id = fixtures[$("#network").value + ":" + id]?.id;
  if (!fixtures[id]) return;
  requestToken++;
  setBusy(false);
  active = id;
  tab = "overview";
  eventPage = 1;
  let c = fixtures[id];
  $("#network").value = String(c.chain);
  setMode(c.live ? "live" : "demo", false);
  $("#hash").value = c.hash;
  $("#message").textContent = "";
  $("#notes").value = saved[id] || "";
  $("#savedStatus").textContent =
    saved[id] !== undefined
      ? "Saved locally."
      : "Stored locally in this browser.";
  render();
}
function row(k, v, copy = false) {
  return (
    '<div class="detail"><strong>' +
    escape(k) +
    '</strong><span class="' +
    (copy ? "mono" : "") +
    '">' +
    escape(v) +
    "</span>" +
    (copy
      ? '<button class="tiny" data-copy="' + escape(v) + '">Copy</button>'
      : "<span></span>") +
    "</div>"
  );
}
function raw(c) {
  if (c.live)
    return {
      demo: false,
      chainId: c.chain,
      networkType: c.netType,
      checkedAt: c.checkedAt,
      headCheckedAt: c.headCheckedAt ?? null,
      source: c.rpc,
      ...c.rawData,
    };
  return {
    demo: true,
    networkType: c.netType,
    chainId: c.chain,
    transactionHash: c.hash,
    status: c.status === "Success" ? "0x1" : "0x0",
    gasUsed: "0x" + c.gas.toString(16),
    effectiveGasPrice: "0x" + Math.round(c.price * 1e9).toString(16),
    from: c.from,
    to: c.to,
    events: c.events,
  };
}
function setBusy(on) {
  $("#lookup button[type=submit]").disabled = on || mode !== "live";
  $("#lookup button[type=submit]").textContent = on
    ? "Checking blockchain…"
    : "Search";
  $("#lookup").setAttribute("aria-busy", String(on));
}
function setMode(newMode, reset = true) {
  mode = newMode;
  $$("[data-mode]").forEach((b) =>
    b.setAttribute("aria-pressed", String(b.dataset.mode === mode)),
  );
  $("#modeBadge").textContent =
    mode === "live" ? "Live lookup" : "Practice mode";
  const live = mode === "live";
  $("#modeHint").textContent = live
    ? ""
    : "Learn with made-up transactions. Select a network and example.";
  $("#modeHint").hidden = live;
  $("#practiceStep").hidden = live;
  $("#liveHashStep").hidden = !live;
  $("#hash").disabled = !live;
  $("#lookup button[type=submit]").disabled = !live;
  $("#livePrivacy").hidden = !live;
  $("#liveProvider").textContent = live
    ? "Data provider: " +
      (networks.find((n) => String(n.id) === $("#network").value)?.rpc ||
        "the selected public provider") +
      ". Custom providers are not verified."
    : "";
  $("#lookupNotice").innerHTML = live
    ? '<span class="badge gold">PUBLIC DATA</span> You are checking public blockchain data. This tool cannot send funds, and it cannot guarantee that a transaction is safe.'
    : '<span class="badge green">PRACTICE ONLY</span> You’re viewing a made-up example. No real funds are involved, and the amount and fees are just for learning.';
  if (reset) {
    addressSnapshot = null;
    stopReceiptRefresh();
    requestToken++;
    setBusy(false);
    $("#message").textContent = "";
    if (live)
      $("#hash").value = fixtures[active].live ? fixtures[active].hash : "";
    else selectCase($("#network").value + ":transfer");
  }
  updateCaseVisibility();
  updateExplorerLinks();
}
function displayGas(c) {
  return c.live
    ? c.gasDetails
    : {
        used: c.gas.toLocaleString("en-US"),
        limit: "Not included in sample",
        effectivePrice: String(c.price),
        execution: fee(c),
        utilization: null,
        l1Fee: "Not included",
        blobFee: "Not included",
        maxFee: "Not included",
        priorityFee: "Not included",
      };
}
function eventRows(c) {
  const paged = pageItems(c.events, eventPage);
  eventPage = paged.page;
  const count = c.eventCount ?? c.events.length;
  return count
    ? '<p class="sub">Showing ' +
        paged.start +
        "–" +
        paged.end +
        " of " +
        c.events.length +
        " decoded logs" +
        (count > c.events.length
          ? " (" + count + " total; decoded subset limited)"
          : "") +
        ".</p>" +
        paged.items
          .map(
            (e, i) =>
              '<article class="log-card"><div class="log-title"><span class="badge">LOG ' +
              (paged.start + i) +
              "</span><b>" +
              escape(e.name) +
              "</b></div>" +
              Object.entries(e)
                .filter(([k]) => k !== "name")
                .map(([k, v]) =>
                  row(
                    k,
                    String(v).slice(0, 4000),
                    typeof v === "string" &&
                      v.startsWith("0x") &&
                      v.length <= 4000,
                  ),
                )
                .join("") +
              "</article>",
          )
          .join("") +
        (paged.pages > 1
          ? '<div class="page-controls"><button class="secondary" data-event-page="-1" ' +
            (paged.page === 1 ? "disabled" : "") +
            ">Previous logs</button><span>" +
            paged.page +
            " / " +
            paged.pages +
            '</span><button class="secondary" data-event-page="1" ' +
            (paged.page === paged.pages ? "disabled" : "") +
            ">Next logs</button></div>"
          : "")
    : '<p class="empty">' +
        (c.status === "Pending"
          ? "No receipt is available."
          : "No event logs are present in this case.") +
        "</p>";
}
function render() {
  const c = fixtures[active],
    g = displayGas(c);
  $("#caseList").innerHTML = Object.values(fixtures)
    .filter((x) => x.chain === c.chain && !x.live)
    .map(
      (x) =>
        '<button class="case-btn ' +
        (x.id === active ? "selected" : "") +
        '" data-case="' +
        escape(x.id) +
        '"><span class="num">' +
        escape(x.n) +
        "</span><span><strong>" +
        escape(x.type) +
        "</strong><small>" +
        escape(x.network) +
        "</small></span></button>",
    )
    .join("");
  $$(".examples .chip").forEach((b) =>
    b.classList.toggle("selected", b.dataset.case === c.kind),
  );
  const networkTag = c.live
    ? "Endpoint response" + (c.snapshot ? " · Saved snapshot" : "")
    : "Fictional " + c.netType + " simulation · no real funds";
  $("#result").innerHTML =
    '<div class="casehead"><div><div class="eyebrow">' +
    escape(c.live ? "Live case" : "Case " + c.n) +
    " / " +
    escape(c.network) +
    "</div><h2>" +
    escape(c.title) +
    '</h2><span class="sub">Chain ID ' +
    c.chain +
    " · " +
    escape(networkTag) +
    '</span></div><span class="badge ' +
    (c.status === "Success"
      ? "green"
      : c.status === "Reverted"
        ? "red"
        : "gold") +
    '">' +
    escape(c.status) +
    '</span></div><div class="metrics"><div class="metric"><label>Type</label><b>' +
    escape(c.type) +
    '</b></div><div class="metric"><label>Native value</label><b>' +
    escape(c.value) +
    '</b></div><div class="metric"><label>Execution fee</label><b>' +
    escape(
      g.execution === "Unavailable"
        ? g.execution
        : g.execution + " " + (c.feeAsset || c.asset),
    ) +
    '</b></div><div class="metric"><label>Gas used</label><b>' +
    escape(g.used) +
    '</b></div></div><div class="evidence-stats"><div><span>Receipt status</span><b>' +
    escape(c.status) +
    "</b></div><div><span>Event logs</span><b>" +
    (c.eventCount ?? c.events.length) +
    "</b></div><div><span>Confirmations</span><b>" +
    escape(c.live ? c.confirmations : "Simulated") +
    "</b></div><div><span>Evidence source</span><b>" +
    escape(c.live ? "Public RPC" : "Practice fixture") +
    '</b></div></div><div class="callout"><strong>What happened?</strong><p>' +
    escape(c.summary) +
    "</p></div>";
  $("#checks").innerHTML = (
    c.live
      ? c.observations
      : c.checks.map((text, i) => ({
          level: i === 2 ? "caution" : "info",
          text,
        }))
  )
    .map(
      (o) =>
        '<li class="' +
        (o.level === "caution" ? "caution" : "") +
        '">' +
        escape(o.text) +
        "</li>",
    )
    .join("");
  renderEvidence();
  renderSaved();
  updateReceiptControls();
  $("#result").classList.remove("case-reveal");
  void $("#result").offsetWidth;
  $("#result").classList.add("case-reveal");
}
function short(v) {
  return v.startsWith("0x") ? v.slice(0, 8) + "…" + v.slice(-4) : v;
}
function renderEvidence() {
  const c = fixtures[active],
    g = displayGas(c),
    n = networks.find((n) => n.id === c.chain);
  $$("[data-tab]").forEach((b) => {
    b.classList.toggle("active", b.dataset.tab === tab);
    b.setAttribute("aria-pressed", b.dataset.tab === tab ? "true" : "false");
  });
  let html = "";
  if (tab === "overview") {
    html =
      '<div class="flow"><div class="node"><b>Sender</b><span class="mono">' +
      escape(short(c.from)) +
      '</span></div><div class="arr">→</div><div class="node"><b>' +
      escape(c.kind === "transfer" ? "Recipient" : "Destination") +
      '</b><span class="mono">' +
      escape(short(c.to)) +
      '</span></div></div><div class="details">' +
      row("Transaction hash", c.hash, true) +
      row("From", c.from, true) +
      row("To", c.to, true) +
      row("Method", c.method) +
      row("Block", c.block) +
      (c.live
        ? row("Block hash", c.blockHash, true) +
          row("Nonce", c.nonce) +
          row("Transaction type", c.txType) +
          row("Confirmations", c.confirmations) +
          row("Checked", c.checkedAt || "Unknown")
        : row("Nonce", "Not included in practice fixture")) +
      "</div>" +
      (c.live
        ? '<p class="source-line">' +
          (n.scan
            ? '<a href="' +
              escape(n.scan.replace(/\/$/, "") + "/tx/" + c.hash) +
              '" target="_blank" rel="noopener noreferrer">View transaction in explorer</a> '
            : "No configured explorer. ") +
          (n.source
            ? ' · <a href="' +
              escape(n.source) +
              '" target="_blank" rel="noopener noreferrer">' +
              (n.tier === "documented"
                ? "Network documentation"
                : "Registry listing") +
              "</a>"
            : "") +
          "</p>"
        : "") +
      '<div class="warning">' +
      escape(c.caution) +
      "</div>";
  }
  if (tab === "trace") {
    let stages = [
      [
        "Submission",
        "Transaction or fixture identifies sender, destination and calldata.",
      ],
      [
        "Execution",
        c.status === "Pending"
          ? "Awaiting receipt."
          : c.status === "Reverted"
            ? "Receipt indicates execution reverted."
            : c.status === "Success"
              ? "Receipt indicates execution completed."
              : "Execution status unknown.",
      ],
      [
        "Emitted logs",
        (c.eventCount ?? c.events.length) +
          " " +
          (c.live ? "observed" : "simulated") +
          " log(s).",
      ],
      [
        "Fee accounting",
        g.execution === "Unavailable"
          ? "Execution fee unavailable."
          : g.execution + " " + (c.feeAsset || c.asset) + " execution fee.",
      ],
    ];
    html =
      '<h3>Evidence trail</h3><p class="sub">A top-level receipt timeline, not an internal transaction trace or call tree.</p><ol class="timeline">' +
      stages
        .map(
          ([label, text]) =>
            '<li><span class="timeline-dot"></span><b>' +
            escape(label) +
            "</b><p>" +
            escape(text) +
            "</p></li>",
        )
        .join("") +
      '</ol><div class="warning">Internal transfers, nested calls, reverted subcalls, MEV and full balance deltas require specialized tracing or indexing. They are not inferred here.</div>';
  }
  if (tab === "method") {
    const m = c.live
      ? c.decoded
      : {
          name: c.method,
          selector:
            c.kind === "token"
              ? "0xa9059cbb"
              : c.kind === "approval"
                ? "0x095ea7b3"
                : c.kind === "transfer"
                  ? "0x"
                  : "Illustrative method",
          args:
            c.kind === "token"
              ? [
                  ["Recipient", c.events[0].to],
                  ["Amount (illustrative)", "50 TEST"],
                ]
              : c.kind === "approval"
                ? [
                    ["Spender", c.events[0].spender],
                    ["Allowance (illustrative)", "10,000 TEST"],
                  ]
                : [],
        };
    html =
      '<h3>Calldata interpretation</h3><p class="sub">Known selectors are hints, not proof of a verified contract ABI. Unknown calldata is never guessed.</p>' +
      row("Method", m.name) +
      row("Selector", m.selector, true) +
      m.args.map(([k, v]) => row(k, v, true)).join("") +
      (c.live
        ? '<h3 class="mt-18">Raw calldata</h3><p class="sub">Long calldata is preview-capped; export JSON for the bounded full response.</p><pre>' +
          escape(c.rawData.transaction.input.slice(0, 65000)) +
          "</pre>"
        : '<p class="warning">This sample does not contain complete raw calldata bytes.</p>');
  }
  if (tab === "events")
    html =
      '<h3>Receipt event logs</h3><p class="sub">' +
      (c.live
        ? "Shape-matched signatures for ERC-20, ERC-721 and ERC-1155; unknown events are shown raw. Amounts are integer base units unless metadata is verified (not fetched)."
        : "Structured, fictional decoded events. Real log decoding needs verified ABIs and contract context.") +
      " Long fields are preview-capped; export JSON for the bounded full response.</p>" +
      eventRows(c);
  if (tab === "gas") {
    html =
      "<h3>Fee breakdown</h3>" +
      row("Gas used", g.used) +
      row("Gas limit", g.limit) +
      row(
        "Effective gas price",
        g.effectivePrice === "Unavailable"
          ? g.effectivePrice
          : g.effectivePrice + " × 10⁹ base units/gas",
      ) +
      row(
        "Execution fee",
        g.execution === "Unavailable"
          ? g.execution
          : g.execution + " " + (c.feeAsset || c.asset),
      ) +
      row(
        "Max fee / gas",
        g.maxFee === "Unavailable" || g.maxFee === "Not included"
          ? g.maxFee
          : g.maxFee + " × 10⁹ base units/gas",
      ) +
      row(
        "Priority fee cap",
        g.priorityFee === "Unavailable" || g.priorityFee === "Not included"
          ? g.priorityFee
          : g.priorityFee + " × 10⁹ base units/gas",
      ) +
      row(
        "Reported L1 data fee",
        g.l1Fee === "Unavailable" || g.l1Fee === "Not included"
          ? g.l1Fee
          : g.l1Fee + " " + c.asset,
      ) +
      row(
        "Reported blob fee",
        g.blobFee === "Unavailable" || g.blobFee === "Not included"
          ? g.blobFee
          : g.blobFee + " " + c.asset,
      ) +
      (g.utilization !== null
        ? '<div class="gas-meter"><span>Gas limit used · ' +
          escape(g.utilization) +
          '%</span><progress max="100" value="' +
          Math.min(100, Math.max(0, g.utilization)) +
          '"></progress></div>'
        : "") +
      '<div class="callout"><strong>Fee calculation</strong><p>Execution fee = gas used × effective gas price. Reported data and blob fees are shown separately; an absent fee field does not establish a zero fee or a total transaction cost.</p></div>';
  }
  if (tab === "risk")
    html =
      '<h3>Evidence observations</h3><p class="sub">No numerical trust score or safety verdict. Each point is scoped to the evidence shown.</p><div class="obs-list">' +
      (c.live
        ? c.observations
        : c.checks.map((text, i) => ({
            level: i === 2 ? "caution" : "info",
            text,
          }))
      )
        .map(
          (o) =>
            '<div class="observation ' +
            (o.level === "caution" ? "caution" : "") +
            '"><span class="badge ' +
            (o.level === "caution" ? "gold" : "") +
            '">' +
            (o.level === "caution" ? "REVIEW" : "CONTEXT") +
            "</span><p>" +
            escape(o.text) +
            "</p></div>",
        )
        .join("") +
      '</div><div class="warning">' +
      escape(c.caution) +
      "</div>";
  if (tab === "raw") {
    const preview = displayJSON(raw(c));
    html =
      "<h3>" +
      (c.live ? "RPC response snapshot" : "Illustrative raw evidence") +
      '</h3><p class="sub">' +
      (c.live
        ? "The actual response received by this browser, as of the receipt check time."
        : "Demo JSON, not a response from a live RPC provider.") +
      "</p><pre>" +
      escape(preview.text) +
      "</pre>" +
      (preview.truncated
        ? '<p class="sub">Preview capped. Export JSON for the complete bounded response.</p>'
        : "");
  }
  $("#evidence").innerHTML = html;
}
const PAGE_SIZE = 36;
function refreshNetworkOptions(selected) {
  const old = selected || $("#network").value || "84532";
  $("#network").innerHTML =
    '<option value="auto">Auto-detect network</option>' +
    ["Mainnet", "Testnet", "Unclassified"]
    .map((type) => {
      const list = networks.filter((n) => n.type === type);
      return list.length
        ? '<optgroup label="' +
            type +
            '">' +
            list
              .map(
                (n) =>
                  '<option value="' +
                  n.id +
                  '">' +
                  escape(n.name) +
                  " · " +
                  n.id +
                  (n.tier === "custom" ? " (custom)" : "") +
                  "</option>",
              )
              .join("") +
            "</optgroup>"
        : "";
    })
    .join("");
  $("#network").value = String(old);
  if (!$("#network").value) $("#network").value = "84532";
  updateCoverage();
}
function renderNetworks() {
  const q = $("#networkSearch").value.trim().toLowerCase();
  const found = fullCatalog().filter(
    (n) =>
      (scopeFilter === "All" || scopeFilter === n.tier) &&
      (networkFilter === "All" || networkFilter === "Deprecated"
        ? networkFilter === "All" || n.status === "deprecated"
        : n.type === networkFilter && n.status !== "deprecated") &&
      [n.name, n.ecosystem, n.id, n.asset].join(" ").toLowerCase().includes(q),
  );
  const pages = Math.max(1, Math.ceil(found.length / PAGE_SIZE));
  catalogPage = Math.min(catalogPage, pages);
  const view = found.slice(
    (catalogPage - 1) * PAGE_SIZE,
    catalogPage * PAGE_SIZE,
  );
  $("#networkCount").textContent =
    found.length.toLocaleString("en-US") +
    " matching records · showing " +
    (found.length ? (catalogPage - 1) * PAGE_SIZE + 1 : 0) +
    "–" +
    Math.min(catalogPage * PAGE_SIZE, found.length) +
    " · " +
    (registryChecked
      ? "synced " + localTime(registryChecked)
      : "snapshot " + REGISTRY_DATE);
  $("#networkGrid").innerHTML = view.length
    ? view
        .map((n) => {
          const documented = n.tier === "documented",
            custom = n.tier === "custom",
            retired = n.status === "deprecated";
          let action = retired
            ? "Archived record"
            : documented || custom
              ? "Open case"
              : n.rpcCandidates.length
                ? "Configure RPC"
                : "Configure manually";
          return (
            '<article class="network-card ' +
            (retired ? "retired-card" : "") +
            '"><div class="network-card-top"><span class="badge ' +
            (n.type === "Testnet"
              ? "gold"
              : n.type === "Mainnet"
                ? "green"
                : "") +
            '">' +
            escape(n.type.toUpperCase()) +
            '</span><span class="network-id">ID ' +
            n.id +
            "</span></div><h3>" +
            escape(n.name) +
            '</h3><div class="network-card-bottom"><span>' +
            escape(n.asset) +
            " · " +
            escape(n.ecosystem) +
            '</span><span class="badge ' +
            (documented ? "green" : retired ? "red" : "gold") +
            '">' +
            (documented
              ? "Docs reviewed"
              : custom
                ? "Custom"
                : retired
                  ? "Deprecated"
                  : n.status === "incubating"
                    ? "Incubating"
                    : "Registry only") +
            "</span></div>" +
            (n.tier === "registry"
              ? '<p class="sub">' +
                (n.type === "Unclassified"
                  ? "Network type not identified. "
                  : "Name-based type; verify independently. ") +
                n.rpcCandidates.length +
                " public HTTPS candidate(s), not health-checked.</p>"
              : '<p class="sub">' + escape(n.rpc) + "</p>") +
            '<div class="network-actions">' +
            (retired
              ? '<span class="sub">No built-in lookup</span>'
              : '<button type="button" class="secondary" data-network="' +
                n.id +
                '">' +
                action +
                "</button>") +
            (n.source
              ? '<a href="' +
                escape(n.source) +
                '" target="_blank" rel="noopener noreferrer">' +
                (n.tier === "documented"
                  ? "Official source"
                  : "Registry entry") +
                "</a>"
              : "") +
            "</div></article>"
          );
        })
        .join("")
    : '<p class="empty">No matching networks. Try a different name or chain ID, or add a custom network.</p>';
  $("#pageInfo").textContent = "Page " + catalogPage + " of " + pages;
  $("#prevPage").disabled = catalogPage <= 1;
  $("#nextPage").disabled = catalogPage >= pages;
  $$("[data-filter]").forEach((b) => {
    b.classList.toggle("selected", b.dataset.filter === networkFilter);
    b.setAttribute("aria-pressed", String(b.dataset.filter === networkFilter));
  });
  $$("[data-scope]").forEach((b) => {
    b.classList.toggle("selected", b.dataset.scope === scopeFilter);
    b.setAttribute("aria-pressed", String(b.dataset.scope === scopeFilter));
  });
}
let registrySelection = null;
function openCustom(n = null) {
  registrySelection = n;
  $("#customNetwork").hidden = false;
  $("#customName").value = n?.name || "";
  $("#customId").value = n?.id ?? "";
  $("#customType").value = ["Mainnet", "Testnet"].includes(n?.type)
    ? n.type
    : "Unclassified";
  $("#customAsset").value = n?.asset === "Unknown" ? "" : n?.asset || "";
  $("#customDecimals").value = Number.isInteger(n?.decimals) ? n.decimals : "";
  $("#customRPC").value = n?.rpcCandidates?.[0] || "";
  $("#customExplorer").value = "";
  const candidates = n?.rpcCandidates || [];
  $("#candidateList").innerHTML = candidates
    .map(
      (v, i) =>
        '<button type="button" class="chip" data-candidate="' +
        i +
        '">' +
        escape(v) +
        "</button>",
    )
    .join("");
  $("#customNote").textContent = n
    ? "Registry metadata and endpoint candidates are community-submitted, not verified. Inspect the URL and confirm the values before saving."
    : "Enter network details copied from its official documentation. No request is sent until you choose to test or investigate.";
  $("#customNetwork").scrollIntoView({ behavior: "smooth", block: "start" });
  $("#customName").focus({ preventScroll: true });
}
function readCustom() {
  return normalizeCustom({
    id: $("#customId").value,
    name: $("#customName").value,
    type: $("#customType").value,
    asset: $("#customAsset").value,
    decimals: $("#customDecimals").value,
    rpc: $("#customRPC").value,
    scan: $("#customExplorer").value,
    source: registrySelection?.source,
    ecosystem: registrySelection?.ecosystem,
  });
}
function persistCustom(n) {
  if (networks.some((x) => x.id === n.id))
    throw Error(
      "This chain ID is already configured. Open its existing record instead.",
    );
  if (customNetworks.length >= 100)
    throw Error("Maximum 100 custom networks per browser.");
  customNetworks.push(n);
  networks.push(n);
  makeFixtures(n);
  try {
    if (!storage) throw Error("Storage unavailable");
    storage.setItem("timtamz-custom-networks", JSON.stringify(customNetworks));
  } catch {
    toast("Browser storage unavailable; network works for this session only.");
  }
  refreshNetworkOptions(n.id);
  $("#customNetwork").hidden = true;
  renderNetworks();
  selectCase(n.id + ":transfer");
  selectPage("investigate");
  setMode("live");
  toast("Custom network added");
}
function persist() {
  if (!storage) throw Error("Storage unavailable");
  const data = JSON.stringify({ notes: saved, snapshots: liveSnapshots });
  if (new TextEncoder().encode(data).byteLength > 2.5 * 1024 * 1024)
    throw Error(
      "Casebook storage limit reached. Export or remove saved cases.",
    );
  storage.setItem("timtamz-detective-state-v2", data);
}
function stopReceiptRefresh() {
  if (receiptTimer) {
    clearTimeout(receiptTimer);
    receiptTimer = null;
  }
}
function startReceiptRefresh() {
  const c = fixtures[active];
  if (!receiptTimer && matchingReceipt(c) && !$("#investigate").hidden)
    receiptTimer = setTimeout(
      () => {
        receiptTimer = null;
        if (document.hidden) {
          startReceiptRefresh();
          return;
        }
        refreshReceipt(false);
      },
      pollDelay("EVM", c.status, c.confirmations),
    );
}
function matchingReceipt(c) {
  return (
    c.live &&
    mode === "live" &&
    String(c.chain) === $("#network").value &&
    c.hash.toLowerCase() === $("#hash").value.trim().toLowerCase()
  );
}
function updateExplorerLinks() {
  const n = networks.find((x) => String(x.id) === $("#network").value),
    input = $("#hash").value.trim(),
    parsed = parseEvmExplorerLink(input, networks),
    hash =
      HASH.test(input) || ADDRESS.test(input)
        ? input
        : parsed?.network.id === n?.id
          ? parsed.hash
          : "";
  const base = evmExplorerLink(n),
    tx = hash ? evmExplorerLink(n, hash) : null;
  const open = $("#openExplorer"),
    check = $("#checkExplorer");
  open.hidden = !base;
  check.hidden = !tx;
  if (base) {
    open.href = base;
    open.textContent = "Open " + n.name + " explorer";
  } else open.removeAttribute("href");
  if (tx) {
    check.href = tx;
    check.textContent = ADDRESS.test(hash)
      ? "View address history in explorer"
      : "View transaction in explorer";
  } else check.removeAttribute("href");
  $("#explorerHint").textContent = base
    ? n.tier === "custom"
      ? "User-configured explorer"
      : ""
    : "No explorer configured for this network.";
}
function normalizeSearchInput() {
  const input = $("#hash").value.trim();
  const linked = parseEvmExplorerLink(input, networks);
  if (linked) {
    $("#network").value = String(linked.network.id);
    $("#hash").value = linked.hash;
    setMode("live", false);
    updateExplorerLinks();
    return linked.hash;
  }
  if (HASH.test(input) || ADDRESS.test(input)) return input.toLowerCase();
  if (/^https?:/i.test(input))
    throw Error(
      "Unsupported explorer link. Copy the transaction hash from that explorer and select its network manually.",
    );
  if (validSolanaAddress(input) || validBitcoinAddress(input))
    throw Error(
      "For a Solana or Bitcoin address, select Solana or Bitcoin first.",
    );
  throw Error(
    "Paste a public address, transaction hash or supported explorer link.",
  );
}
function updateCaseVisibility() {
  const c = fixtures[active],
    isAddress =
      mode === "live" &&
      addressSnapshot &&
      addressSnapshot.chain === Number($("#network").value) &&
      addressSnapshot.address.toLowerCase() ===
        $("#hash").value.trim().toLowerCase(),
    waiting = mode === "live" && !matchingReceipt(c) && !isAddress;
  $("#caseLayout").hidden = waiting || !!isAddress;
  $("#caseLayout").classList.toggle("live-result", mode === "live");
  $("#resultsIntro").hidden = waiting || !!isAddress;
  $("#addressResult").hidden = !isAddress;
  $("#awaitingCase").hidden = !waiting;
  $("#investigate .hero").hidden = !waiting;
}
function renderAddress(c, n) {
  $("#addressResult").innerHTML = addressOverview(
    c,
    evmExplorerLink(n, c.address),
  );
}

function updateReceiptControls() {
  updateCaseVisibility();
  updateExplorerLinks();
  const c = fixtures[active];
  $("#receiptControls").hidden = !matchingReceipt(c);
  $("#refreshReceipt").disabled = refreshingReceipt;
  $("#receiptChecked").textContent = c.live
    ? "Receipt checked: " +
      (c.checkedAt ? localTime(Date.parse(c.checkedAt)) : "Unknown") +
      (c.headCheckedAt
        ? " · Head checked: " + localTime(Date.parse(c.headCheckedAt))
        : "") +
      (c.snapshot ? " · saved snapshot" : "")
    : "";
}
async function refreshReceipt(manual = false) {
  const c = fixtures[active];
  if (
    !matchingReceipt(c) ||
    refreshingReceipt ||
    $("#lookup").getAttribute("aria-busy") === "true" ||
    mode !== "live" ||
    $("#investigate").hidden ||
    document.hidden
  )
    return;
  const n = networks.find((n) => n.id === c.chain);
  if (!n) return;
  if (manual) stopReceiptRefresh();
  const token = ++requestToken;
  refreshingReceipt = true;
  $("#refreshReceipt").disabled = true;
  $("#receiptRefreshStatus").textContent = "";
  try {
    const now = Date.now(),
      oldHead = Number(c.rawData?.latestBlock),
      confirmed = c.status === "Success" || c.status === "Reverted",
      canHeadOnly =
        !manual &&
        confirmed &&
        !c.snapshot &&
        Date.now() - Date.parse(c.checkedAt) < 5 * 60000;
    let fresh;
    if (canHeadOnly) {
      const head = await refreshEvmHead(n);
      if (Number.isFinite(oldHead) && head < BigInt(oldHead))
        throw Error(
          "Reported head moved backwards. Refresh the receipt manually for a new snapshot.",
        );
      fresh = analyze(n, c.rawData.transaction, c.rawData.receipt, head);
      fresh.checkedAt = c.checkedAt;
      fresh.headCheckedAt = new Date().toISOString();
    } else {
      const { tx, receipt, head } = await lookupTransaction(n, c.hash);
      fresh = analyze(n, tx, receipt, head);
      fresh.checkedAt = new Date().toISOString();
      fresh.headCheckedAt = head === null ? null : fresh.checkedAt;
    }
    if (token !== requestToken || active !== c.id) return;
    fixtures[c.id] = fresh;
    render();
    startReceiptRefresh();
    $("#receiptRefreshStatus").textContent = "";
  } catch (e) {
    if (token === requestToken) {
      stopReceiptRefresh();
      $("#receiptRefreshStatus").textContent =
        String(e.message || e) + " Previous evidence retained.";
    }
  } finally {
    refreshingReceipt = false;
    updateReceiptControls();
    if (token === requestToken && !receiptTimer && document.hidden)
      startReceiptRefresh();
  }
}
function renderSaved() {
  $("#count").textContent = Object.keys(saved).length;
  $("#savedList").innerHTML = Object.keys(saved).length
    ? Object.keys(saved)
        .filter((id) => fixtures[id])
        .map((id) => {
          const c = fixtures[id];
          return (
            '<div class="saved-row"><button data-open="' +
            escape(id) +
            '"><span class="badge ' +
            (c.live ? "gold" : "") +
            '">' +
            (c.live ? "RPC SNAPSHOT" : "DEMO") +
            "</span> " +
            escape(c.type) +
            " · " +
            escape(c.network) +
            '<span class="saved-note">' +
            escape(saved[id] || "No notes") +
            '</span></button><button class="tiny danger" data-remove="' +
            escape(id) +
            '" aria-label="Remove saved case">Remove</button></div>'
          );
        })
        .join("")
    : '<p class="empty">No saved cases yet. Open an investigation, add notes, and select Save case.</p>';
}
document.addEventListener("click", async (e) => {
  let b = e.target.closest("button");
  if (!b) return;
  if (b.dataset.page) selectPage(b.dataset.page);
  if (b.dataset.mode) setMode(b.dataset.mode);
  if (b.dataset.case) selectCase(b.dataset.case);
  if (b.dataset.network) {
    const n = networks.find((x) => x.id === Number(b.dataset.network));
    if (n) {
      selectCase(n.id + ":transfer");
      selectPage("investigate");
      setMode("live");
    } else openCustom(registryById.get(Number(b.dataset.network)));
  }
  if (b.dataset.filter) {
    networkFilter = b.dataset.filter;
    catalogPage = 1;
    renderNetworks();
  }
  if (b.dataset.scope) {
    scopeFilter = b.dataset.scope;
    catalogPage = 1;
    renderNetworks();
  }
  if (b.dataset.pageStep) {
    catalogPage += Number(b.dataset.pageStep);
    renderNetworks();
  }
  if (b.dataset.candidate !== undefined && registrySelection) {
    $("#customRPC").value =
      registrySelection.rpcCandidates[Number(b.dataset.candidate)] || "";
  }
  if (b.dataset.tab) {
    tab = b.dataset.tab;
    eventPage = 1;
    renderEvidence();
  }
  if (b.dataset.eventPage) {
    eventPage += Number(b.dataset.eventPage);
    renderEvidence();
  }
  if (b.dataset.open) {
    selectCase(b.dataset.open);
    selectPage("investigate");
  }
  if (b.dataset.remove) {
    delete saved[b.dataset.remove];
    delete liveSnapshots[b.dataset.remove];
    try {
      persist();
      renderSaved();
      toast("Saved case removed");
    } catch {
      toast("Storage unavailable");
    }
  }
  if (b.dataset.copy) {
    try {
      await navigator.clipboard.writeText(b.dataset.copy);
      toast("Copied to clipboard");
    } catch {
      toast("Clipboard unavailable. Select the text to copy.");
    }
  }
});

const HISTORY_KEY = "timtamz-detective-history";
function readHistory() {
  try {
    const x = JSON.parse(storage?.getItem(HISTORY_KEY) || "[]");
    return Array.isArray(x) ? x.filter((v) => typeof v === "string").slice(0, 5) : [];
  } catch { return []; }
}
function renderHistory() {
  const box = $("#searchHistory"), items = readHistory();
  box.hidden = !items.length;
  box.innerHTML = items.length
    ? '<span class="sub">Recent:</span>' + items.map((v) =>
        '<button type="button" class="chip" data-history="' + escape(v) + '">' +
        escape(v.length > 18 ? v.slice(0, 10) + "…" + v.slice(-6) : v) + "</button>").join("")
    : "";
  box.querySelectorAll("[data-history]").forEach((b) =>
    b.addEventListener("click", () => { $("#hash").value = b.dataset.history; $("#lookup").requestSubmit(); }));
}
function pushHistory(v) {
  try {
    const items = [v, ...readHistory().filter((x) => x !== v)].slice(0, 5);
    storage?.setItem(HISTORY_KEY, JSON.stringify(items));
  } catch {}
  renderHistory();
}
$$("[data-example]").forEach((b) =>
  b.addEventListener("click", () => {
    setMode("live", false);
    $("#network").value = "auto";
    $("#hash").value = b.dataset.example;
    $("#lookup").requestSubmit();
  }));
renderHistory();
$("#lookup").addEventListener("submit", async (e) => {
  e.preventDefault();
  stopReceiptRefresh();
  const native =
    mode === "live" ? parseNativeExplorerLink($("#hash").value.trim()) : null;
  if (native) {
    selectPage("native");
    $("#nativeNetwork").value = native.network.id;
    $("#nativeNetwork").dispatchEvent(new Event("change"));
    $("#nativeHash").value = native.key;
    $("#nativeHash").dispatchEvent(new Event("input"));
    $("#nativeLookup").requestSubmit();
    return;
  }
  const rawInput = $("#hash").value.trim();
  if (mode === "live" && (validSolanaAddress(rawInput) || validBitcoinAddress(rawInput))) {
    selectPage("native");
    $("#nativeNetwork").value = validBitcoinAddress(rawInput) ? "bitcoin-mainnet" : "solana-mainnet";
    $("#nativeNetwork").dispatchEvent(new Event("change"));
    $("#nativeHash").value = rawInput;
    $("#nativeHash").dispatchEvent(new Event("input"));
    pushHistory(rawInput);
    $("#nativeLookup").requestSubmit();
    return;
  }
  let val;
  try {
    val = normalizeSearchInput();
  } catch (error) {
    $("#message").textContent = error.message;
    return;
  }
  let n = networks.find((n) => String(n.id) === $("#network").value);
  if (mode === "live" && !n) {
    if (ADDRESS.test(val)) {
      n = networks.find((x) => x.id === 1) || networks[0];
      $("#network").value = String(n.id);
      $("#message").textContent = "Address detected. Showing Ethereum Mainnet; pick another network to check the same address there.";
    } else if (HASH.test(val)) {
      const serial = ++requestToken;
      setBusy(true);
      $("#message").textContent = "Auto-detecting network across mainnets…";
      try {
        const found = await Promise.any(
          networks.filter((x) => x.type === "Mainnet").map(async (x) => ({
            network: x, result: await lookupTransaction(x, val),
          })));
        if (serial !== requestToken) return;
        n = found.network;
        $("#network").value = String(n.id);
        const c = analyze(n, found.result.tx, found.result.receipt, found.result.head);
        c.checkedAt = new Date().toISOString();
        fixtures[c.id] = c;
        pushHistory(val);
        selectCase(c.id);
        startReceiptRefresh();
        toast("Network detected: " + n.name);
      } catch {
        if (serial === requestToken)
          $("#message").textContent = "Transaction not found on the mainnets checked. Pick its network manually (testnets included) and search again.";
      } finally {
        if (serial === requestToken) setBusy(false);
      }
      return;
    }
  }
  if (!n) n = networks[0];
  if (mode === "live" && ADDRESS.test(val)) {
    const request = ++requestToken;
    setBusy(true);
    addressSnapshot = null;
    updateCaseVisibility();
    $("#message").textContent = "Reading public address data…";
    try {
      const c = await lookupEvmAddress(n, val);
      if (request !== requestToken) return;
      $("#hash").value = val;
      addressSnapshot = { ...c, chain: n.id };
      pushHistory(val);
      renderAddress(c, n);
      $("#message").textContent = "";
      updateReceiptControls();
      toast("Address loaded");
    } catch (error) {
      if (request === requestToken)
        $("#message").textContent = String(error.message || error);
    } finally {
      if (request === requestToken) setBusy(false);
    }
    return;
  }
  if (mode === "demo") {
    const c = Object.values(fixtures).find((x) => !x.live && x.hash === val);
    if (!c) {
      $("#message").textContent =
        "No matching fictional hash. Select a sample or choose Inspect real transaction.";
      return;
    }
    if (c.chain !== n.id) {
      $("#message").textContent =
        "This sample belongs to " +
        c.network +
        ". Select that network or use the example button.";
      return;
    }
    selectCase(c.id);
    toast("Sample case opened");
    return;
  }
  if (Object.values(fixtures).some((x) => !x.live && x.hash === val)) {
    $("#message").textContent =
      "This is a known fictional sample hash. Choose Practice cases to inspect it.";
    return;
  }
  const serial = ++requestToken;
  setBusy(true);
  $("#message").textContent =
    "Checking the selected network and looking up your transaction…";
  try {
    const { tx, receipt, head } = await lookupTransaction(n, val);
    if (serial !== requestToken) return;
    const c = analyze(n, tx, receipt, head);
    c.checkedAt = new Date().toISOString();
    fixtures[c.id] = c;
    pushHistory(val);
    selectCase(c.id);
    startReceiptRefresh();
    toast("RPC evidence loaded");
  } catch (error) {
    if (serial === requestToken) {
      $("#message").textContent =
        String(error.message || error) +
        " No new result was loaded. Check the network and hash, or try your block explorer.";
      setBusy(false);
    }
  } finally {
    if (serial === requestToken) setBusy(false);
  }
});
$("#save").addEventListener("click", () => {
  const c = fixtures[active];
  saved[active] = $("#notes").value.slice(0, 8000);
  if (c.live)
    liveSnapshots[active] = {
      chain: c.chain,
      rawData: c.rawData,
      checkedAt: c.checkedAt,
    };
  try {
    persist();
    $("#savedStatus").textContent = "Saved locally.";
    renderSaved();
    toast("Case saved to your notebook");
  } catch {
    $("#savedStatus").textContent =
      "Case was not saved to storage. Export it or remove older cases.";
  }
});
function download(text, type, name) {
  let b = new Blob([text], { type }),
    u = URL.createObjectURL(b),
    a = document.createElement("a");
  a.href = u;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(u), 1000);
  toast("Case exported");
}
$("#export").addEventListener("click", () => {
  const c = fixtures[active];
  download(
    JSON.stringify(
      {
        ...raw(c),
        network: c.network,
        notes: $("#notes").value,
        illustrative: !c.live,
      },
      null,
      2,
    ),
    "application/json",
    "timtamz-case-" + c.chain + "-" + c.kind + ".json",
  );
});
$("#report").addEventListener("click", () => {
  const c = fixtures[active],
    g = displayGas(c);
  const lines = [
    "# Timtamz Onchain Detective",
    "",
    c.live
      ? "Public RPC snapshot (not an audit)"
      : "Fictional demo (not a live transaction)",
    "",
    c.title,
    "Network: " + c.network + " · " + c.netType,
    "Chain ID: " + c.chain,
    "Hash: " + c.hash,
    "Status: " + c.status,
    "From: " + c.from,
    "To: " + c.to,
    "Value: " + c.value,
    "Block: " + c.block,
    "Method: " + c.method,
    "Execution fee: " + g.execution + " " + (c.feeAsset || c.asset),
    "Gas used: " + g.used,
    "Event logs: " + (c.eventCount ?? c.events.length),
    ...(c.live
      ? [
          "Checked: " + c.checkedAt,
          "Source: " + c.rpc,
          "Confirmations at check: " + c.confirmations,
        ]
      : []),
    "",
    c.summary,
    "",
    "## Event details",
    ...(c.events.length
      ? c.events.flatMap((x, i) => [
          "### Log " + (i + 1) + " — " + x.name,
          ...Object.entries(x)
            .filter(([k]) => k !== "name")
            .map(([k, v]) => "- " + k + ": " + v),
          "",
        ])
      : ["No recorded event logs."]),
    "",
    "## Fee breakdown",
    ...Object.entries(g).map(
      ([k, v]) => "- " + k + ": " + (v ?? "Unavailable"),
    ),
    "",
    "## Observations",
    ...c.checks.map((x) => "- " + x),
    "",
    "## Notes",
    $("#notes").value || "No notes.",
    "",
    "## Limits",
    c.caution,
  ];
  download(
    lines.join("\n"),
    "text/markdown",
    "timtamz-report-" + c.chain + "-" + c.kind + ".md",
  );
});
refreshNetworkOptions("auto");
$("#addCustom").addEventListener("click", () => openCustom());
$("#closeCustom").addEventListener("click", () => {
  $("#customNetwork").hidden = true;
});
$("#testCustom").addEventListener("click", async () => {
  const button = $("#testCustom");
  try {
    const n = readCustom();
    button.disabled = true;
    $("#customMessage").textContent =
      "Sending eth_chainId to the selected endpoint…";
    const chain = await rpc(n.rpc, "eth_chainId");
    if (BigInt(chain) !== BigInt(n.id))
      throw Error("Endpoint chain ID does not match the proposed chain ID.");
    $("#customMessage").textContent =
      "Endpoint returned matching chain ID " +
      n.id +
      ". This does not verify the network’s overall uptime or trustworthiness.";
  } catch (e) {
    $("#customMessage").textContent = String(e.message || e);
  } finally {
    button.disabled = false;
  }
});
$("#customForm").addEventListener("submit", (e) => {
  e.preventDefault();
  try {
    persistCustom(readCustom());
  } catch (e) {
    $("#customMessage").textContent = String(e.message || e);
  }
});
$("#network").addEventListener("change", () => {
  addressSnapshot = null;
  stopReceiptRefresh();
  requestToken++;
  setBusy(false);
  $("#message").textContent = "";
  if (mode === "demo")
    selectCase(
      $("#network").value +
        ":" +
        (fixtures[active].live ? "transfer" : fixtures[active].kind),
    );
  else {
    setMode("live", false);
    updateReceiptControls();
  }
});
$("#networkSearch").addEventListener("input", () => {
  catalogPage = 1;
  renderNetworks();
});
$("#registryRefresh").addEventListener("click", () => syncRegistry(true));
$("#refreshReceipt").addEventListener("click", () => refreshReceipt(true));
$("#hash").addEventListener("input", () => {
  addressSnapshot = null;
  stopReceiptRefresh();
  requestToken++;
  setBusy(false);
  $("#message").textContent = "";
  const linked = parseEvmExplorerLink($("#hash").value.trim(), networks);
  if (linked && mode === "live") {
    $("#network").value = String(linked.network.id);
    setMode("live", false);
    $("#message").textContent =
      "Network detected: " +
      linked.network.name +
      ". Select Search to continue.";
  }
  updateReceiptControls();
});
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && Date.now() - lastRegistryAttempt >= SYNC_INTERVAL)
    syncRegistry();
});
window.addEventListener("storage", (e) => {
  if (e.key === "timtamz-network-registry-v1") {
    const cached = readRegistryCache(storage);
    if (cached && cached.checkedAt > (registryChecked || 0)) {
      registry = cached.records;
      registryById = new Map(registry.map((n) => [n.id, n]));
      registryChecked = cached.checkedAt;
      lastRegistryAttempt = cached.checkedAt;
      registryState = "Registry synced";
      updateCoverage();
      if (!$("#networks").hidden) renderNetworks();
    }
  }
});
setInterval(() => {
  if (!document.hidden) syncRegistry();
}, SYNC_INTERVAL);
selectCase("1:transfer");
setMode("live");
$("#network").value = "auto";
updateExplorerLinks();
if ("requestIdleCallback" in window)
  requestIdleCallback(() => syncRegistry(), { timeout: 1500 });
else setTimeout(() => syncRegistry(), 0);
