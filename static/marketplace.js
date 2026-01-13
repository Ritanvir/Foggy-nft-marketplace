(() => {
  /* =========================
     Helpers
  ========================= */
  const $ = (id) => document.getElementById(id);
  const eth = () => window.ethereum || null;

  function setStatus(msg, bad = false) {
    const el = $("statusText");
    if (!el) return;
    el.textContent = msg || "—";
    el.classList.toggle("bad", bad);
  }

  function setPill(text) {
    const el = $("netPill");
    if (el) el.textContent = text;
  }

  function ipfsToHttp(url) {
    if (!url) return "";
    if (url.startsWith("ipfs://")) {
      return "https://ipfs.filebase.io/ipfs/" + url.replace("ipfs://", "");
    }
    return url;
  }

  async function fetchJSON(url) {
    try {
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  }

  /* =========================
     Config (from Flask)
  ========================= */
  const CFG = window.APP_CONFIG || {};
  const NFT_ADDR = (CFG.FOGGY_NFT || "").trim();
  const MARKET_ADDR = (CFG.MARKETPLACE || "").trim();
  const EXPECTED_CHAIN = Number(CFG.CHAIN_ID || 11155111);
  const NATIVE_SYMBOL = "ETH";

  /* =========================
     ABIs
  ========================= */
  const NFT_ABI = [
    "function totalMinted() view returns (uint256)",
    "function tokenURI(uint256 tokenId) view returns (string)",
    "function ownerOf(uint256 tokenId) view returns (address)",
    "function approve(address to, uint256 tokenId)",
  ];

  const MARKET_ABI = [
    "function createListingERC721(address nft, uint256 tokenId, uint256 price)",
    "function buy(uint256 listingId) payable",
  ];

  /* =========================
     State
  ========================= */
  let provider, signer, userAddr, chainId;

  /* =========================
     Wallet
  ========================= */
  async function connect() {
    if (!eth()) throw new Error("MetaMask not found");

    provider = new ethers.BrowserProvider(eth());
    await eth().request({ method: "eth_requestAccounts" });

    signer = await provider.getSigner();
    userAddr = await signer.getAddress();

    const net = await provider.getNetwork();
    chainId = Number(net.chainId);

    $("walletAddr").textContent = userAddr;
    $("currentChainId").textContent = chainId;

    const bal = await provider.getBalance(userAddr);
    $("nativeBal").textContent = ethers.formatEther(bal);
    $("nativeSymbol").textContent = NATIVE_SYMBOL;

    if (chainId !== EXPECTED_CHAIN) {
      setStatus("Wrong network ❌", true);
      setPill("Wrong Network");
    } else {
      setStatus("Connected ✅");
      setPill("Connected");
      await loadMintedNFTs();
    }
  }

  async function switchNetwork() {
    await eth().request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: "0xaa36a7" }], // Sepolia
    });
    await connect();
  }

  /* =========================
     Contracts
  ========================= */
  function nftRead() {
    return new ethers.Contract(NFT_ADDR, NFT_ABI, provider);
  }

  function nftWrite() {
    return new ethers.Contract(NFT_ADDR, NFT_ABI, signer);
  }

  function marketWrite() {
    return new ethers.Contract(MARKET_ADDR, MARKET_ABI, signer);
  }

  /* =========================
     Seller
  ========================= */
  async function approveNFT() {
    try {
      const tokenId = BigInt($("sellTokenId").value);
      setStatus("Approving NFT…");
      const tx = await nftWrite().approve(MARKET_ADDR, tokenId);
      await tx.wait();
      setStatus("NFT approved ✅");
    } catch (e) {
      setStatus(e.message || "Approve failed ❌", true);
    }
  }

  async function createListing() {
    try {
      const tokenId = BigInt($("sellTokenId").value);
      const priceWei = ethers.parseEther($("sellPriceEth").value);

      setStatus("Creating listing…");
      const tx = await marketWrite().createListingERC721(
        NFT_ADDR,
        tokenId,
        priceWei
      );
      await tx.wait();
      setStatus("Listing created ✅");
    } catch (e) {
      setStatus(e.shortMessage || e.message || "Create listing failed ❌", true);
    }
  }

  /* =========================
     Buyer
  ========================= */
  async function buyListing() {
    try {
      const listingId = BigInt($("buyListingId").value);
      const valueWei = ethers.parseEther($("buyPayEth").value);

      setStatus("Buying…");
      const tx = await marketWrite().buy(listingId, { value: valueWei });
      await tx.wait();
      setStatus("NFT bought ✅");
    } catch (e) {
      setStatus(e.shortMessage || e.message || "Buy failed ❌", true);
    }
  }

  /* =========================
     LOAD MINTED NFTS ✅ FIX
  ========================= */
  async function loadMintedNFTs() {
    const grid = $("nftGrid");
    if (!grid) return;

    grid.innerHTML = "";
    setStatus("Loading minted NFTs…");

    try {
      const nft = nftRead();
      const total = Number(await nft.totalMinted());

      if (total === 0) {
        grid.innerHTML = `<div class="muted">No NFTs minted yet.</div>`;
        setStatus("No NFTs found");
        return;
      }

      const start = Math.max(1, total - 49);
      const items = [];

      for (let i = start; i <= total; i++) {
        try {
          const uri = await nft.tokenURI(i);
          const metaUrl = ipfsToHttp(uri);
          const meta = await fetchJSON(metaUrl);
          const img = meta?.image ? ipfsToHttp(meta.image) : "";

          items.push({
            tokenId: i,
            name: meta?.name || `Token #${i}`,
            desc: meta?.description || "",
            img,
          });
        } catch {}
      }

      grid.innerHTML = items.reverse().map((it) => `
        <div class="nft-card">
          ${
            it.img
              ? `<img src="${it.img}" class="nft-img" />`
              : `<div class="nft-img empty">No image</div>`
          }
          <div class="nft-body">
            <div class="nft-title">${it.name}</div>
            <div class="muted">Token ID: ${it.tokenId}</div>
            <div class="nft-desc">${it.desc}</div>
          </div>
        </div>
      `).join("");

      setStatus(`Loaded ${items.length} NFT(s) ✅`);
    } catch (e) {
      console.error(e);
      setStatus("Failed to load NFTs ❌", true);
    }
  }

  /* =========================
     Bind UI
  ========================= */
  function bind() {
    $("btnConnect")?.addEventListener("click", connect);
    $("btnSwitch")?.addEventListener("click", switchNetwork);
    $("btnApproveNft")?.addEventListener("click", approveNFT);
    $("btnCreateListing")?.addEventListener("click", createListing);
    $("btnBuy")?.addEventListener("click", buyListing);
    $("btnReloadNfts")?.addEventListener("click", loadMintedNFTs);
  }

  /* =========================
     Boot
  ========================= */
  window.addEventListener("load", () => {
    if (!NFT_ADDR) {
      setStatus("Missing NFT address in env ❌", true);
      return;
    }
    bind();
    setStatus("Ready. Connect wallet ✅");
  });
})();
