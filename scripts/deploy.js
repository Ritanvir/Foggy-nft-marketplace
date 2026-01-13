const hre = require("hardhat");

async function main() {
  const [deployer] = await hre.ethers.getSigners();

  console.log("🚀 Deploying contracts with:");
  console.log("   Deployer:", deployer.address);
  console.log(
    "   Balance:",
    hre.ethers.formatEther(await deployer.provider.getBalance(deployer.address)),
    "ETH"
  );

  /* ============================
     Deploy FoggyToken
  ============================ */
  console.log("\n📦 Deploying FoggyToken ...");
  const FoggyToken = await hre.ethers.getContractFactory("FoggyToken");
  const foggyToken = await FoggyToken.deploy();
  await foggyToken.waitForDeployment();
  const foggyTokenAddr = await foggyToken.getAddress();
  console.log("✅ FoggyToken deployed at:", foggyTokenAddr);

  /* ============================
     Deploy FoggyNFT
  ============================ */
  console.log("\n📦 Deploying FoggyNFT ...");
  const FoggyNFT = await hre.ethers.getContractFactory("FoggyNFT");
  const foggyNFT = await FoggyNFT.deploy(foggyTokenAddr);
  await foggyNFT.waitForDeployment();
  const foggyNFTAddr = await foggyNFT.getAddress();
  console.log("✅ FoggyNFT deployed at:", foggyNFTAddr);

  /* ============================
     Deploy HB_Marketplace
  ============================ */
  console.log("\n📦 Deploying HB_Marketplace ...");
  const HB_Marketplace = await hre.ethers.getContractFactory("HB_Marketplace");
  const marketplace = await HB_Marketplace.deploy();
  await marketplace.waitForDeployment();
  const marketplaceAddr = await marketplace.getAddress();
  console.log("✅ HB_Marketplace deployed at:", marketplaceAddr);

  console.log("\n📄 Deployed contract addresses:");
  console.log("FOGGY TOKEN     :", foggyTokenAddr);
  console.log("FOGGY NFT       :", foggyNFTAddr);
  console.log("MARKETPLACE     :", marketplaceAddr);

  /* ============================
     Summary for .env
  ============================ */
  console.log("\n🔑 Copy into your .env:");
  console.log(`NEXT_PUBLIC_FOGGY_TOKEN=${foggyTokenAddr}`);
  console.log(`NEXT_PUBLIC_FOGGY_NFT=${foggyNFTAddr}`);
  console.log(`NEXT_PUBLIC_MARKETPLACE=${marketplaceAddr}`);
  console.log(`NEXT_PUBLIC_CHAIN_ID=11155111`);
}

main().catch((error) => {
  console.error("❌ Deployment failed:");
  console.error(error);
  process.exitCode = 1;
});
