Features
 NFT Minting

Upload image

Store image & metadata on IPFS (Filebase)

Mint NFT using mintWithURI(tokenURI)

View minted NFTs with image, name & description

🛒 Marketplace

Approve NFT to marketplace

Create listing with price (ETH)

Buy listed NFT using ETH

View all minted NFTs directly from NFT contract

 Wallet & Network

MetaMask connect

Auto-detect network

One-click switch to Sepolia

 Tech Stack

Frontend: HTML, CSS, Vanilla JS

Web3: Ethers.js v6

Backend: Flask (Python)

Smart Contracts: Solidity (ERC721 + Marketplace)

Storage: IPFS via Filebase (S3-compatible)

Network: Sepolia Testnet

 Project Structure
foggy-nft-marketplace/
│
├── app.py
├── .env
├── requirements.txt
│
├── contracts/
│   └── FoggyAll.sol
│
├── scripts/
│   └── deploy.js
│
├── artifacts/
│   └── contracts/
│       └── FoggyAll.sol/
│           ├── FoggyNFT.json
│           ├── FoggyToken.json
│           └── HB_Marketplace.json
│
├── templates/
│   ├── base.html
│   ├── mint.html
│   ├── marketplace.html
│   └── walletbot.html
│
├── static/
│   ├── style.css
│   ├── mint.js
│   └── marketplace.js
│
└── README.md

 Environment Setup
1️ Create .env file
# Network
NEXT_PUBLIC_CHAIN_ID=11155111

# Contracts (Sepolia)
NEXT_PUBLIC_FOGGY_TOKEN=0xYourTokenAddress
NEXT_PUBLIC_FOGGY_NFT=0xYourNFTAddress
NEXT_PUBLIC_MARKETPLACE=0xYourMarketplaceAddress

# RPC
SEPOLIA_RPC_URL=https://eth-sepolia.g.alchemy.com/v2/YOUR_KEY
PRIVATE_KEY=YOUR_DEPLOYER_PRIVATE_KEY

# Filebase (IPFS)
FILEBASE_ACCESS_KEY=YOUR_ACCESS_KEY
FILEBASE_SECRET_KEY=YOUR_SECRET_KEY
FILEBASE_BUCKET=your-bucket-name
FILEBASE_ENDPOINT=https://s3.filebase.com
FILEBASE_REGION=us-east-1


 Never commit .env to GitHub

 Python Backend Setup
python -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt

Run Flask server
python app.py


Open browser:

http://127.0.0.1:5000

📜 Smart Contract Deployment
Install dependencies
npm install

Deploy contracts
npx hardhat run scripts/deploy.js --network sepolia


Copy deployed addresses → paste into .env

🧠 How Marketplace Works
Seller

Mint NFT

Approve NFT → Marketplace

Create listing (price in ETH)

Buyer

Enter listing ID

Pay ETH

NFT transfers automatically

🖼 Minted NFT Display Logic

Marketplace page loads NFTs using:

totalMinted()

tokenURI(tokenId)

Fetch metadata JSON from IPFS

Render image + name + description

Shows last 50 NFTs for performance

 Common Issues & Fixes
 "missing revert data"

NFT not approved to marketplace

Wrong tokenId

Wrong marketplace address

Price = 0

Wrong network


NFTs not showing in marketplace

tokenURI() must return valid IPFS URL

Metadata must include:

{
  "name": "...",
  "description": "...",
  "image": "ipfs://CID"
}
