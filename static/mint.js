(() => {
  const { ethers } = window;

  let provider, signer, userAddress;
  const cfg = window.APP_CONFIG || {};

  // ---------- DOM ----------
  const btnConnect = document.getElementById("btnConnect");
  const btnSwitch = document.getElementById("btnSwitch");
  const btnRefresh = document.getElementById("btnRefresh");
  const btnUpload = document.getElementById("btnUploadMeta");
  const btnClear = document.getElementById("btnClear");

  const walletAddrEl = document.getElementById("walletAddr");
  const chainIdEl = document.getElementById("currentChainId");
  const wrongNetEl = document.getElementById("wrongNet");
  const nativeBalEl = document.getElementById("nativeBal");
  const nativeSymbolEl = document.getElementById("nativeSymbol");
  const netPillEl = document.getElementById("netPill");

  const statusText = document.getElementById("statusText");
  const miniLog = document.getElementById("miniLog");

  const imageInput = document.getElementById("imageInput");
  const nftNameEl = document.getElementById("nftName");
  const nftDescEl = document.getElementById("nftDesc");
  const imagePreview = document.getElementById("imagePreview");
  const previewEmpty = document.getElementById("previewEmpty");
  const previewName = document.getElementById("previewName");
  const previewDesc = document.getElementById("previewDesc");

  // ---------- ABIs ----------
  const NFT_ABI = [
    "function mintWithURI(string tokenURI)",
    "function mintPrice() view returns(uint256)",
  ];

  const ERC20_ABI = [
    "function approve(address spender, uint256 amount) returns (bool)",
    "function allowance(address owner, address spender) view returns(uint256)",
    "function decimals() view returns(uint8)",
    "function symbol() view returns(string)",
  ];

  // ---------- helpers ----------
  function setStatus(t, isBad = false) {
    if (!statusText) return;
    statusText.textContent = t || "—";
    statusText.classList.toggle("bad", !!isBad);
  }
  function logLine(t) {
    if (!miniLog) return;
    const ts = new Date().toLocaleTimeString();
    miniLog.textContent = `[${ts}] ${t}`;
  }
  function eth() {
    return window.ethereum || null;
  }
  function hexChainId(n) {
    return "0x" + Number(n).toString(16);
  }

  // Read response safely (prevents "<!doctype" JSON crash)
  async function fetchJson(url, options) {
    const res = await fetch(url, options);
    const txt = await res.text();

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}: ${txt.slice(0, 200)}`);
    }
    try {
      return JSON.parse(txt);
    } catch {
      throw new Error(`Response is not JSON. First 200 chars: ${txt.slice(0, 200)}`);
    }
  }

  // Accepts "data:image/png;base64,...." OR raw base64; returns only base64 bytes
  function stripDataUrl(dataUrlOrB64) {
    const s = String(dataUrlOrB64 || "");
    const idx = s.indexOf("base64,");
    if (idx !== -1) return s.slice(idx + 7);
    return s;
  }

  function fileToDataURL(file) {
    return new Promise((res, rej) => {
      const reader = new FileReader();
      reader.onload = () => res(reader.result);
      reader.onerror = rej;
      reader.readAsDataURL(file);
    });
  }

  async function refreshUI() {
    try {
      if (!provider) return;

      const net = await provider.getNetwork();
      const cid = Number(net.chainId);
      if (chainIdEl) chainIdEl.textContent = String(cid);

      const expected = Number(cfg.CHAIN_ID || 11155111);
      const wrong = cid !== expected;
      if (wrongNetEl) wrongNetEl.style.display = wrong ? "inline" : "none";

      if (nativeSymbolEl) nativeSymbolEl.textContent = "ETH";

      if (userAddress) {
        const balWei = await provider.getBalance(userAddress);
        const bal = ethers.formatEther(balWei);
        if (nativeBalEl) nativeBalEl.textContent = bal;
      } else {
        if (nativeBalEl) nativeBalEl.textContent = "0";
      }

      if (netPillEl) netPillEl.textContent = wrong ? "Wrong network" : "Connected";
    } catch (e) {
      console.error(e);
    }
  }

  // ---------- preview handlers ----------
  if (imageInput) {
    imageInput.addEventListener("change", async () => {
      const file = imageInput.files?.[0];
      if (!file) {
        if (imagePreview) imagePreview.style.display = "none";
        if (previewEmpty) previewEmpty.style.display = "block";
        return;
      }
      const url = URL.createObjectURL(file);
      if (imagePreview) {
        imagePreview.src = url;
        imagePreview.style.display = "block";
      }
      if (previewEmpty) previewEmpty.style.display = "none";
      logLine("Image selected.");
    });
  }

  if (nftNameEl) nftNameEl.addEventListener("input", () => (previewName.textContent = nftNameEl.value || "—"));
  if (nftDescEl) nftDescEl.addEventListener("input", () => (previewDesc.textContent = nftDescEl.value || "—"));

  // ---------- CONNECT ----------
  btnConnect?.addEventListener("click", async () => {
    try {
      if (!eth()) throw new Error("MetaMask not found");
      setStatus("Connecting...");
      provider = new ethers.BrowserProvider(eth());
      await provider.send("eth_requestAccounts", []);
      signer = await provider.getSigner();
      userAddress = await signer.getAddress();

      if (walletAddrEl) walletAddrEl.textContent = userAddress;
      setStatus("Connected ✅");
      logLine("Wallet connected.");

      // listen changes
      eth().removeListener?.("accountsChanged", onAccountsChanged);
      eth().removeListener?.("chainChanged", onChainChanged);
      eth().on?.("accountsChanged", onAccountsChanged);
      eth().on?.("chainChanged", onChainChanged);

      await refreshUI();
    } catch (e) {
      console.error(e);
      setStatus(e?.message || "Connect failed ❌", true);
      logLine(e?.message || "Connect failed");
    }
  });

  function onAccountsChanged(accs) {
    userAddress = accs?.[0] || "";
    if (walletAddrEl) walletAddrEl.textContent = userAddress || "Not connected";
    refreshUI();
  }
  function onChainChanged() {
    // provider must be recreated after chain switch
    provider = new ethers.BrowserProvider(eth());
    signer = null;
    refreshUI();
  }

  // ---------- SWITCH NETWORK ----------
  btnSwitch?.addEventListener("click", async () => {
    try {
      if (!eth()) throw new Error("MetaMask not found");
      const expected = Number(cfg.CHAIN_ID || 11155111);

      setStatus("Switching network...");
      await eth().request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: hexChainId(expected) }],
      });

      provider = new ethers.BrowserProvider(eth());
      signer = await provider.getSigner();
      userAddress = await signer.getAddress();
      if (walletAddrEl) walletAddrEl.textContent = userAddress;

      setStatus("Switched ✅");
      logLine("Network switched.");
      await refreshUI();
    } catch (e) {
      console.error(e);
      setStatus(e?.message || "Switch failed ❌", true);
      logLine(e?.message || "Switch failed");
    }
  });

  // ---------- REFRESH ----------
  btnRefresh?.addEventListener("click", async () => {
    await refreshUI();
    setStatus("Refreshed ✅");
    logLine("Refreshed.");
  });

  // ---------- CLEAR ----------
  btnClear?.addEventListener("click", () => {
    if (imageInput) imageInput.value = "";
    if (nftNameEl) nftNameEl.value = "";
    if (nftDescEl) nftDescEl.value = "";
    if (imagePreview) imagePreview.style.display = "none";
    if (previewEmpty) previewEmpty.style.display = "block";
    if (previewName) previewName.textContent = "—";
    if (previewDesc) previewDesc.textContent = "—";
    setStatus("Cleared.");
    logLine("Cleared form.");
  });

  // ---------- UPLOAD + MINT ----------
  btnUpload?.addEventListener("click", async () => {
    try {
      if (!signer || !provider) throw new Error("Connect wallet first");
      if (!cfg.FOGGY_NFT) throw new Error("Missing NFT address in APP_CONFIG (FOGGY_NFT)");
      if (!cfg.FOGGY_TOKEN) throw new Error("Missing token address in APP_CONFIG (FOGGY_TOKEN)");

      // check network
      const expected = Number(cfg.CHAIN_ID || 11155111);
      const net = await provider.getNetwork();
      const cid = Number(net.chainId);
      if (cid !== expected) throw new Error(`Wrong network. Current ${cid}, expected ${expected}. Click "Switch Network".`);

      const file = imageInput?.files?.[0];
      if (!file) throw new Error("No image selected");

      const name = (nftNameEl?.value || "").trim() || "Foggy NFT";
      const desc = (nftDescEl?.value || "").trim() || "";

      setStatus("Uploading image to IPFS...");
      logLine("Uploading image...");

      // 1) image upload -> /api/filebase/uploadBase64
      const dataUrl = await fileToDataURL(file);
      const base64 = stripDataUrl(dataUrl);

      const imgResp = await fetchJson("/api/filebase/uploadBase64", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filename: file.name,
          base64: base64,
          contentType: file.type || "application/octet-stream",
        }),
      });

      if (!imgResp?.ok) throw new Error(imgResp?.error || "Image upload failed");
      const imageIpfs = imgResp.ipfs; // ipfs://...
      logLine(`Image uploaded: ${imageIpfs}`);

      // 2) metadata upload -> /api/filebase/uploadJSON
      setStatus("Uploading metadata to IPFS...");
      logLine("Uploading metadata...");

      const meta = {
        name,
        description: desc,
        image: imageIpfs,
        attributes: [],
      };

      const metaResp = await fetchJson("/api/filebase/uploadJSON", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filename: "meta.json",
          json: meta,
        }),
      });

      if (!metaResp?.ok) throw new Error(metaResp?.error || "Metadata upload failed");
      const tokenURI = metaResp.ipfs; // ipfs://...
      logLine(`Metadata uploaded: ${tokenURI}`);

      // 3) approve token if needed
      setStatus("Checking mint price & approval...");
      logLine("Checking approval...");

      const foggy = new ethers.Contract(cfg.FOGGY_TOKEN, ERC20_ABI, signer);
      const nft = new ethers.Contract(cfg.FOGGY_NFT, NFT_ABI, signer);

      const price = await nft.mintPrice();
      const allowance = await foggy.allowance(userAddress, cfg.FOGGY_NFT);

      if (allowance < price) {
        setStatus("Approving token for mint...");
        const txA = await foggy.approve(cfg.FOGGY_NFT, price);
        logLine(`Approve tx: ${txA.hash}`);
        await txA.wait();
        logLine("Approve confirmed ✅");
      } else {
        logLine("Already approved ✅");
      }

      // 4) mint
      setStatus("Minting NFT...");
      const tx = await nft.mintWithURI(tokenURI);
      logLine(`Mint tx: ${tx.hash}`);

      await tx.wait();
      setStatus("Minted ✅");
      logLine("Mint confirmed ✅");

      await refreshUI();
    } catch (e) {
      console.error(e);
      setStatus(`Mint failed ❌ ${e?.message || ""}`, true);
      logLine(e?.message || "Mint failed");
    }
  });
})();
