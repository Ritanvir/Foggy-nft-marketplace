window.DAPP_CONFIG = {
  expectedChainId: 11155111, // Sepolia
  chains: {
    sepolia: {
      name: "Sepolia",
      chainId: 11155111,
      chainIdHex: "0xaa36a7",
      nativeSymbol: "ETH",
      rpcUrls: ["https://rpc.sepolia.org"],
      blockExplorerUrls: ["https://sepolia.etherscan.io"],
    },
    zksyncSepolia: {
      name: "zkSync Sepolia",
      chainId: 300,
      chainIdHex: "0x12c",
      nativeSymbol: "ETH",
      rpcUrls: ["https://sepolia.era.zksync.dev"],
      blockExplorerUrls: ["https://sepolia.explorer.zksync.io"],
    },
  },

  // ✅ your deployed addresses (Sepolia)
  contracts: {
    FOGGY_TOKEN: "0x81b7eaF6979fda3e1A09280c2Ef55aE186FC026B",
    FOGGY_NFT: "0xD11f100fd6eC3D453018E297C6F9fC676Db5C030",
    MARKETPLACE: "0xF98f19A0EBcDB6dB97cff2B8F70f5ec5a5F10F04",
  },

  // Gateways
  ipfsGateway: "https://ipfs.filebase.io/ipfs/",
};
