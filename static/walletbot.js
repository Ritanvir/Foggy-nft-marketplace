/* global ethers */

(() => {
  const CHAINS = window.CHAINS;

  const el = (id) => document.getElementById(id);

  const networkSelect = el("networkSelect");
  const btnConnect = el("btnConnect");
  const btnSwitch = el("btnSwitch");
  const btnRefresh = el("btnRefresh");

  const walletAddr = el("walletAddr");
  const currentChainId = el("currentChainId");
  const wrongNet = el("wrongNet");
  const nativeBal = el("nativeBal");
  const nativeSymbol = el("nativeSymbol");
  const statusText = el("statusText");

  const chatBox = el("chatBox");
  const chatInput = el("chatInput");
  const btnChatSend = el("btnChatSend");

  const historyBox = el("historyBox");
  const btnClearHistory = el("btnClearHistory");

  let selectedChainId = window.DAPP_CONFIG.EXPECTED_CHAIN_ID || CHAINS.sepolia.chainId;

  let provider = null;
  let signer = null;
  let address = "";
  let chainId = 0;
  let connectInFlight = false;

  function cfg() {
    return selectedChainId === CHAINS.sepolia.chainId ? CHAINS.sepolia : CHAINS.zksyncSepolia;
  }

  function setStatus(text, type = "muted") {
    statusText.className = type;
    statusText.textContent = text || "—";
  }

  function pushChat(role, text) {
    const div = document.createElement("div");
    div.className = `msg ${role}`;

    const who = document.createElement("div");
    who.className = "who";
    who.textContent = role === "user" ? "You:" : "Bot:";

    const body = document.createElement("div");
    body.className = "text";
    body.textContent = text;

    div.appendChild(who);
    div.appendChild(body);
    chatBox.appendChild(div);
    chatBox.scrollTop = chatBox.scrollHeight;
  }

  function isAddress(a) {
    try { return ethers.isAddress(a); } catch { return false; }
  }

  function shortAddr(a) {
    if (!a) return "";
    return a.slice(0, 6) + "..." + a.slice(-4);
  }

  function historyKey() {
    const a = (address || "noaddr").toLowerCase();
    return `txhist_${selectedChainId}_${a}`;
  }

  function loadHistory() {
    try {
      const raw = localStorage.getItem(historyKey());
      if (!raw) return [];
      return JSON.parse(raw);
    } catch { return []; }
  }

  function saveHistory(list) {
    localStorage.setItem(historyKey(), JSON.stringify(list));
  }

  function renderHistory() {
    const list = loadHistory();
    if (!list.length) {
      historyBox.innerHTML = `<div class="muted">No transactions yet.</div>`;
      return;
    }
    const c = cfg();
    historyBox.innerHTML = list.map((tx) => {
      const link = `${c.explorer}/tx/${tx.hash}`;
      return `
        <div class="tx">
          <div class="line"><b>To:</b> ${tx.to}</div>
          <div class="line"><b>Amount:</b> ${tx.amount} ${c.nativeSymbol}</div>
          <div class="line"><b>Time:</b> ${new Date(tx.time).toLocaleString()}</div>
          <div class="line"><b>Hash:</b> <a href="${link}" target="_blank" rel="noreferrer">${tx.hash}</a></div>
        </div>
      `;
    }).join("");
  }

  async function updateUI() {
    currentChainId.textContent = String(chainId || 0);
    nativeSymbol.textContent = cfg().nativeSymbol;

    const mismatch = chainId && chainId !== selectedChainId;
    wrongNet.style.display = mismatch ? "inline" : "none";

    walletAddr.textContent = address ? address : "Not connected";
    walletAddr.className = address ? "" : "muted";
  }

  async function refreshBalance() {
    try {
      if (!provider || !address) return;
      const balWei = await provider.getBalance(address);
      nativeBal.textContent = ethers.formatEther(balWei);
    } catch (e) {
      console.error(e);
      setStatus(e?.message || "Refresh failed ❌", "bad");
    }
  }

  async function connectWallet() {
    const eth = window.getEth();
    if (!eth) {
      setStatus("MetaMask not found. Install MetaMask first.", "bad");
      return;
    }
    if (connectInFlight) {
      setStatus("A MetaMask request is already pending. Open MetaMask and finish it.", "bad");
      return;
    }

    try {
      connectInFlight = true;
      setStatus("Connecting…", "muted");

      const accounts = await eth.request({ method: "eth_requestAccounts" });
      address = accounts?.[0] || "";
      if (!address) throw new Error("No account selected");

      provider = new ethers.BrowserProvider(eth);
      signer = await provider.getSigner();

      const net = await provider.getNetwork();
      chainId = Number(net.chainId);

      setStatus("Connected ✅", "good");
      await updateUI();
      await refreshBalance();
      renderHistory();

      pushChat("bot", "Connected ✅ Type: balance  OR  <address> <amount>");
    } catch (e) {
      console.error(e);
      setStatus(e?.message || "Connect failed ❌", "bad");
    } finally {
      connectInFlight = false;
    }
  }

  async function ensureChain(targetChainId) {
    const eth = window.getEth();
    if (!eth) throw new Error("MetaMask not found");

    const c = targetChainId === CHAINS.sepolia.chainId ? CHAINS.sepolia : CHAINS.zksyncSepolia;

    try {
      await eth.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: c.hex }],
      });
    } catch (e) {
      if (e?.code === 4902) {
        await eth.request({
          method: "wallet_addEthereumChain",
          params: [{
            chainId: c.hex,
            chainName: c.name,
            nativeCurrency: { name: c.nativeSymbol, symbol: c.nativeSymbol, decimals: 18 },
            rpcUrls: c.rpcUrls,
            blockExplorerUrls: [c.explorer],
          }],
        });
      } else {
        throw e;
      }
    }
  }

  async function switchNetwork() {
    try {
      setStatus(`Switching to ${cfg().name}…`, "muted");
      await ensureChain(selectedChainId);

      const eth = window.getEth();
      provider = new ethers.BrowserProvider(eth);
      signer = address ? await provider.getSigner() : null;

      const net = await provider.getNetwork();
      chainId = Number(net.chainId);

      setStatus("Switched ✅", "good");
      await updateUI();
      await refreshBalance();
      renderHistory();
      pushChat("bot", `Network switched ✅ ${cfg().name}`);
    } catch (e) {
      console.error(e);
      setStatus(e?.message || "Switch failed ❌", "bad");
    }
  }

  async function sendNative(to, amountEth) {
    try {
      if (!signer || !provider || !address) {
        pushChat("bot", "Please connect MetaMask first.");
        return;
      }
      if (chainId !== selectedChainId) {
        pushChat("bot", `Wrong network. Click Switch Network to ${cfg().name}.`);
        return;
      }

      setStatus("Sending transaction…", "muted");
      pushChat("bot", `Sending ${amountEth} ${cfg().nativeSymbol} → ${shortAddr(to)}…`);

      const tx = await signer.sendTransaction({
        to,
        value: ethers.parseEther(String(amountEth)),
      });

      pushChat("bot", `Submitted ✅ Hash: ${tx.hash}`);
      await tx.wait();

      pushChat("bot", "Confirmed ✅");
      setStatus("Confirmed ✅", "good");

      const list = loadHistory();
      list.unshift({ hash: tx.hash, to, amount: String(amountEth), time: Date.now() });
      saveHistory(list.slice(0, 25));
      renderHistory();
      await refreshBalance();
    } catch (e) {
      console.error(e);
      const msg = e?.shortMessage || e?.message || "Send failed ❌";
      pushChat("bot", `Failed ❌ ${msg}`);
      setStatus(msg, "bad");
    }
  }

  async function handleText(text) {
    const t = (text || "").trim();
    if (!t) return;

    pushChat("user", t);

    if (t.toLowerCase() === "balance") {
      if (!provider || !address) {
        pushChat("bot", "Please connect MetaMask first.");
        return;
      }
      await refreshBalance();
      pushChat("bot", `Balance: ${nativeBal.textContent} ${cfg().nativeSymbol}`);
      return;
    }

    if (t.toLowerCase().startsWith("/network")) {
      const p = t.split(/\s+/);
      const v = (p[1] || "").toLowerCase();
      if (v === "sepolia") selectedChainId = CHAINS.sepolia.chainId;
      else if (v === "zksync" || v === "zksyncsepolia") selectedChainId = CHAINS.zksyncSepolia.chainId;
      else {
        pushChat("bot", "Use: /network sepolia OR /network zksync");
        return;
      }
      networkSelect.value = String(selectedChainId);
      pushChat("bot", "Network selected. Now click Switch Network and confirm in MetaMask.");
      await updateUI();
      renderHistory();
      return;
    }

    const parts = t.split(/\s+/).filter(Boolean);
    if (parts.length === 2 && isAddress(parts[0])) {
      const to = parts[0];
      const amt = parts[1];

      if (!amt || Number(amt) <= 0 || !Number.isFinite(Number(amt))) {
        pushChat("bot", "Invalid amount. Example: 0.01");
        return;
      }
      await sendNative(to, amt);
      return;
    }

    pushChat("bot", "Type: balance  OR  <address> <amount> (Example: 0xabc... 0.01)");
  }

  function initNetworkSelect() {
    networkSelect.innerHTML = `
      <option value="${CHAINS.sepolia.chainId}">Sepolia (chainId ${CHAINS.sepolia.chainId})</option>
      <option value="${CHAINS.zksyncSepolia.chainId}">zkSync Sepolia (chainId ${CHAINS.zksyncSepolia.chainId})</option>
    `;
    networkSelect.value = String(selectedChainId);

    networkSelect.addEventListener("change", () => {
      selectedChainId = Number(networkSelect.value);
      setStatus("Network selected. Click Switch Network.", "muted");
      updateUI();
      renderHistory();
    });
  }

  function bindEvents() {
    btnConnect.addEventListener("click", connectWallet);
    btnSwitch.addEventListener("click", switchNetwork);
    btnRefresh.addEventListener("click", async () => {
      await refreshBalance();
      renderHistory();
      setStatus("Refreshed ✅", "good");
    });

    btnChatSend.addEventListener("click", async () => {
      const text = chatInput.value;
      chatInput.value = "";
      await handleText(text);
    });

    chatInput.addEventListener("keydown", async (e) => {
      if (e.key === "Enter") {
        const text = chatInput.value;
        chatInput.value = "";
        await handleText(text);
      }
    });

    btnClearHistory.addEventListener("click", () => {
      localStorage.removeItem(historyKey());
      renderHistory();
      pushChat("bot", "History cleared ✅");
    });

    const eth = window.getEth();
    if (eth?.on) {
      eth.on("chainChanged", (hexId) => {
        chainId = parseInt(hexId, 16);
        updateUI();
        refreshBalance();
        renderHistory();
      });

      eth.on("accountsChanged", (accs) => {
        address = accs?.[0] || "";
        if (!address) {
          signer = null; provider = null;
          setStatus("Disconnected.", "muted");
        } else if (window.getEth()) {
          provider = new ethers.BrowserProvider(window.getEth());
          provider.getSigner().then((s) => { signer = s; });
        }
        updateUI();
        refreshBalance();
        renderHistory();
      });
    }
  }

  function boot() {
    initNetworkSelect();
    bindEvents();
    renderHistory();
    updateUI();
    pushChat("bot", "Type: balance  OR  <address> <amount> (Example: 0xabc... 0.01)");
  }

  boot();
})();
