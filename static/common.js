// static/common.js
// Requires: window.ethers (ethers v6 UMD) + window.APP_CONFIG injected from Flask template

const ZERO_ADDR = "0x0000000000000000000000000000000000000000";

function mustConfig() {
  if (!window.APP_CONFIG) throw new Error("APP_CONFIG missing. Inject cfg in template.");
  return window.APP_CONFIG;
}

// --- helper: fetch artifact json and return abi ---
async function loadAbiFromArtifact(artifactPath) {
  // artifactPath examples:
  // /artifacts/contracts/FoggyAll.sol/FoggyNFT.json
  // /artifacts/contracts/FoggyAll.sol/FoggyToken.json
  // /artifacts/contracts/FoggyAll.sol/HB_Marketplace.json
  const res = await fetch(artifactPath, { cache: "no-store" });
  if (!res.ok) throw new Error(`ABI fetch failed ${res.status} for ${artifactPath}`);
  const j = await res.json();
  if (!j.abi) throw new Error("Invalid artifact JSON: missing abi");
  return j.abi;
}

// --- MetaMask provider/signer ---
function getEth() {
  return window.ethereum || null;
}

async function connectWallet() {
  const eth = getEth();
  if (!eth) throw new Error("MetaMask not found");
  // IMPORTANT: use eth_requestAccounts (NOT wallet_requestPermissions)
  const accounts = await eth.request({ method: "eth_requestAccounts" });
  const address = accounts?.[0];
  if (!address) throw new Error("No account selected");

  const provider = new ethers.BrowserProvider(eth);
  const signer = await provider.getSigner();
  const net = await provider.getNetwork();
  return { provider, signer, address, chainId: Number(net.chainId) };
}

// --- switch/add chain ---
async function ensureChain(chainId) {
  const eth = getEth();
  if (!eth) throw new Error("MetaMask not found");

  // define supported chains here
  const CHAINS = {
    11155111: {
      chainIdHex: "0xaa36a7",
      chainName: "Sepolia",
      nativeCurrency: { name: "SepoliaETH", symbol: "ETH", decimals: 18 },
      rpcUrls: ["https://rpc.sepolia.org"],
      blockExplorerUrls: ["https://sepolia.etherscan.io"],
    },
    300: {
      // zkSync Sepolia chainId = 300 (0x12c)
      chainIdHex: "0x12c",
      chainName: "zkSync Sepolia",
      nativeCurrency: { name: "ETH", symbol: "ETH", decimals: 18 },
      // zkSync testnet RPC (you may adjust if you use a different RPC)
      rpcUrls: ["https://sepolia.era.zksync.dev"],
      blockExplorerUrls: ["https://sepolia.explorer.zksync.io/"],
    },
  };

  const cfg = CHAINS[chainId];
  if (!cfg) throw new Error(`ChainId not supported in UI: ${chainId}`);

  try {
    await eth.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: cfg.chainIdHex }],
    });
  } catch (e) {
    // 4902 = chain not added
    if (e && e.code === 4902) {
      await eth.request({
        method: "wallet_addEthereumChain",
        params: [
          {
            chainId: cfg.chainIdHex,
            chainName: cfg.chainName,
            nativeCurrency: cfg.nativeCurrency,
            rpcUrls: cfg.rpcUrls,
            blockExplorerUrls: cfg.blockExplorerUrls,
          },
        ],
      });
      return;
    }
    throw e;
  }
}

// --- Contract factory: loads ABI once, then returns Contract instance ---
const _abiCache = new Map();

async function getContract(name, signerOrProvider) {
  const cfg = mustConfig();

  // you set these paths in APP_CONFIG in Flask
  // cfg.artifacts = { nft: ".../FoggyNFT.json", token: ".../FoggyToken.json", market: ".../HB_Marketplace.json" }
  // cfg.addresses  = { nft: "0x..", token: "0x..", market: "0x.." }
  const artifactPath = cfg.artifacts?.[name];
  const address = cfg.addresses?.[name];

  if (!artifactPath) throw new Error(`Missing artifact path for "${name}" in APP_CONFIG.artifacts`);
  if (!address || address === ZERO_ADDR) throw new Error(`Missing contract address for "${name}" in APP_CONFIG.addresses`);

  let abi = _abiCache.get(artifactPath);
  if (!abi) {
    abi = await loadAbiFromArtifact(artifactPath);
    _abiCache.set(artifactPath, abi);
  }

  return new ethers.Contract(address, abi, signerOrProvider);
}

// --- Simple "API calls" to contracts (read/write examples) ---
async function readMintPrice(provider) {
  const nft = await getContract("nft", provider);
  return await nft.mintPrice();
}

async function approveFoggy(signer, spender, amountWei) {
  const token = await getContract("token", signer);
  const tx = await token.approve(spender, amountWei);
  return await tx.wait();
}

async function mintWithURI(signer, tokenURI) {
  const nft = await getContract("nft", signer);
  const tx = await nft.mintWithURI(tokenURI);
  return await tx.wait();
}

// Marketplace examples
async function createListing(signer, tokenId, priceWei) {
  const cfg = mustConfig();
  const market = await getContract("market", signer);
  const tx = await market.createListingERC721(cfg.addresses.nft, tokenId, priceWei, { value: 0 });
  return await tx.wait();
}

async function buyListing(signer, listingId, expectedPriceWei, valueWei) {
  const market = await getContract("market", signer);
  const tx = await market.buy(listingId, expectedPriceWei, { value: valueWei });
  return await tx.wait();
}

// expose globally (optional)
window.HB = {
  connectWallet,
  ensureChain,
  getContract,
  readMintPrice,
  approveFoggy,
  mintWithURI,
  createListing,
  buyListing,
};
