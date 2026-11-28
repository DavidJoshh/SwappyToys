const formatXLM = (amount) => `${Number(amount).toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} XLM`;
let products = [];
let selectedProduct = null;
let estimatedValue = 0;
let stellarPublicKey = null;
let bonusCredit = Number(localStorage.getItem("swappyCredit") || 0);
let paymentAttemptId = null;
let paymentMode = null;
let pendingWalletMessage = "";

const toyList = document.querySelector("#toyList");
const estimateButton = document.querySelector("#estimateButton");
const photoUploadInput = document.querySelector("#toyPhotoUpload");
const photoCameraInput = document.querySelector("#toyPhotoCamera");
const veloWallet = document.querySelector("#stellar-wallet");

async function loadProducts(category = "All") {
  const response = await fetch(`/api/products${category === "All" ? "" : `?category=${encodeURIComponent(category)}`}`);
  products = await response.json();
  document.querySelector("#productCount").textContent = `${products.length} toys`;
  renderToys();
}

function renderToys() {
  toyList.innerHTML = products.map((product) => `
    <button class="toy-option premium-card ${selectedProduct?.id === product.id ? "selected" : ""}" data-product="${product.id}" style="--toy-accent:${product.accent}">
      <span class="rarity-badge">${product.rarity}</span>
      <img src="${product.image}" alt="${product.name}" />
      <span class="toy-card-copy"><strong>${product.name}</strong><small>${product.category} · Age ${product.age}</small><em>★ ${product.rating}</em></span>
      <span class="toy-card-price"><b>${formatXLM(product.price)}</b><i class="radio"></i></span>
    </button>`).join("");
}

document.querySelector("#categoryTabs").addEventListener("click", (event) => {
  const button = event.target.closest("[data-category]");
  if (!button) return;
  document.querySelectorAll("#categoryTabs button").forEach((item) => item.classList.remove("active"));
  button.classList.add("active");
  loadProducts(button.dataset.category);
});

toyList.addEventListener("click", (event) => {
  const button = event.target.closest("[data-product]");
  if (!button) return;
  selectedProduct = products.find((product) => product.id === Number(button.dataset.product));
  renderToys();
  document.querySelector("#progressTwo").classList.add("active");
  updateEstimateAvailability();
  resetResult();
});

function previewSelectedPhoto(input) {
  const file = input.files[0];
  if (!file) return;
  if (file.size > 10 * 1024 * 1024) {
    showToast("Please choose an image smaller than 10 MB.");
    input.value = "";
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    document.querySelector("#photoPreview").src = reader.result;
    document.querySelector("#photoDrop").classList.add("has-image");
  };
  reader.readAsDataURL(file);
  updateEstimateAvailability();
}

photoUploadInput.addEventListener("change", () => previewSelectedPhoto(photoUploadInput));
photoCameraInput.addEventListener("change", () => previewSelectedPhoto(photoCameraInput));
document.querySelector("#uploadPhotoButton").addEventListener("click", () => photoUploadInput.click());
document.querySelector("#cameraPhotoButton").addEventListener("click", () => photoCameraInput.click());

document.querySelector("#yourToyName").addEventListener("input", updateEstimateAvailability);
document.querySelectorAll("input[name='condition']").forEach((radio) => radio.addEventListener("change", updateEstimateAvailability));

document.querySelector("#conditionRange").addEventListener("input", (event) => {
  document.querySelector("#conditionValue").textContent = `${event.target.value}% good`;
});

function updateEstimateAvailability() {
  const hasPhoto = document.querySelector("#photoDrop").classList.contains("has-image");
  const hasName = document.querySelector("#yourToyName").value.trim().length > 1;
  estimateButton.disabled = !(selectedProduct && hasName && hasPhoto);
  document.querySelector("#stepStatus").textContent = hasPhoto ? "Photo added" : "Photo required";
}

estimateButton.addEventListener("click", async () => {
  if (!selectedProduct) return;
  const name = document.querySelector("#yourToyName").value.trim();
  const condition = document.querySelector("input[name='condition']:checked").value;
  const quality = Number(document.querySelector("#conditionRange").value);
  const response = await fetch("/api/estimate", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ toyName: name, condition, quality, selectedProductId: selectedProduct.id })
  });
  const result = await response.json();
  if (!response.ok) {
    showToast(result.error || "Could not estimate this toy.");
    return;
  }
  estimatedValue = result.estimate;
  showSwapResult();
});

function showSwapResult() {
  const difference = selectedProduct.price - estimatedValue;
  document.querySelector("#emptyResult").hidden = true;
  document.querySelector("#swapResult").hidden = false;
  document.querySelector("#progressThree").classList.add("active");
  document.querySelector("#yourValue").textContent = formatXLM(estimatedValue);
  document.querySelector("#differenceValue").textContent = formatXLM(Math.abs(difference));
  document.querySelector("#selectedImage").src = selectedProduct.image;
  document.querySelector("#selectedName").textContent = selectedProduct.name;
  document.querySelector("#selectedPrice").textContent = formatXLM(selectedProduct.price);

  const box = document.querySelector("#outcomeBox");
  if (difference > 0) {
    box.style.background = "#fff4df";
    box.innerHTML = `<small>Stellar payment needed</small><strong>Add ${formatXLM(difference)}</strong><span>Pay the fair value difference securely on Stellar Testnet.</span>`;
  } else if (difference < 0) {
    const credit = Math.abs(difference);
    box.style.background = "#eef8f4";
    box.innerHTML = `<small>Bonus credit unlocked</small><strong>+${formatXLM(credit)}</strong><span>This value will be saved to your Swappy bonus wallet.</span>`;
  } else {
    box.style.background = "#eef8f4";
    box.innerHTML = `<small>Perfect match</small><strong>Equal value</strong><span>Your toy can be swapped with no extra payment.</span>`;
  }
  document.querySelector("#confirmButton").disabled = false;
}

function resetResult() {
  document.querySelector("#emptyResult").hidden = false;
  document.querySelector("#swapResult").hidden = true;
  document.querySelector("#progressThree").classList.remove("active");
}

function walletErrorMessage(error) {
  if (["CONNECTION_REJECTED", "SIGNING_REJECTED"].includes(error?.code)) {
    return error.code === "SIGNING_REJECTED"
      ? "Message signing was rejected. No signature was stored or submitted."
      : "Wallet connection was cancelled. You can try again.";
  }
  if (/cancel|reject|denied|close.{0,20}modal/i.test(error?.message || "")) {
    return "Wallet request was cancelled. Nothing was signed or submitted.";
  }
  if (error?.code === "WALLET_UNAVAILABLE") return "That wallet is unavailable. Choose an available wallet and retry.";
  if (error?.code === "NETWORK_MISMATCH") return "This swap uses Stellar Testnet. Switch your wallet to Testnet and reconnect.";
  if (error?.code === "WALLET_METHOD_UNSUPPORTED") return "This wallet does not support message signing.";
  return error?.message || "The wallet request failed. Please try again.";
}

function updateWalletAddress(address, status) {
  const previousAddress = stellarPublicKey;
  stellarPublicKey = typeof address === "string" && status === "connected" ? address : null;
  const controlButton = document.querySelector("#walletControlButton");
  const controlLabel = document.querySelector("#walletControlLabel");
  const controlMeta = document.querySelector("#walletControlMeta");
  const isPending = status === "connecting" || status === "loading";
  controlLabel.textContent = stellarPublicKey
    ? `${stellarPublicKey.slice(0, 6)}…${stellarPublicKey.slice(-4)}`
    : isPending
      ? "Connecting…"
      : status === "error"
        ? "Retry connection"
        : "Connect wallet";
  controlMeta.textContent = stellarPublicKey
    ? "Connected · Testnet"
    : status === "error"
      ? "Check wallet and network"
      : "Stellar Testnet";
  controlButton.disabled = isPending;
  controlButton.title = stellarPublicKey ? "Disconnect wallet" : "";
  controlButton.setAttribute("aria-label", stellarPublicKey ? `Disconnect wallet ${stellarPublicKey}` : controlButton.textContent);
  document.querySelector("#walletCopyButton").hidden = !stellarPublicKey;
  document.querySelector("#stellarButtonText").textContent = stellarPublicKey ? "Sign a safe message" : "Connect Stellar wallet";
  if (stellarPublicKey && stellarPublicKey !== previousAddress) showToast("Connected to Stellar Testnet.");
  if (!stellarPublicKey && previousAddress && status === "disconnected") showToast("Stellar wallet disconnected.");
}

async function connectWallet() {
  if (stellarPublicKey) return stellarPublicKey;
  try {
    if (!veloWallet) throw new Error("The Velo wallet component is unavailable. Reload the page and try again.");
    const address = await veloWallet.connect();
    updateWalletAddress(address, "connected");
    return address;
  } catch (error) {
    showToast(walletErrorMessage(error));
    return null;
  }
}

document.addEventListener("velo:wallet-connected", (event) => {
  updateWalletAddress(event.detail?.address, "connected");
});
document.addEventListener("velo:wallet-disconnected", () => updateWalletAddress(null, "disconnected"));
document.addEventListener("velo:wallet-changed", (event) => {
  const state = event.detail?.state;
  if (!state) return;
  if (state.error?.code === "NETWORK_MISMATCH") showToast(walletErrorMessage(state.error));
  updateWalletAddress(state.address, state.status === "connected" && state.network === "testnet" ? "connected" : state.status);
});
document.addEventListener("velo:wallet-error", (event) => showToast(walletErrorMessage(event.detail?.error)));

document.querySelector("#walletControlButton").addEventListener("click", async () => {
  if (!stellarPublicKey) {
    await connectWallet();
    return;
  }
  try {
    await veloWallet.disconnect();
  } catch (error) {
    showToast(walletErrorMessage(error));
  }
});

document.querySelector("#walletCopyButton").addEventListener("click", async () => {
  if (!stellarPublicKey) return;
  try {
    await navigator.clipboard.writeText(stellarPublicKey);
    showToast("Wallet address copied.");
  } catch {
    showToast("Clipboard access is unavailable in this browser.");
  }
});

document.querySelector("#stellarButton").addEventListener("click", async () => {
  if (!stellarPublicKey) {
    await connectWallet();
    return;
  }

  pendingWalletMessage = [
    "Swappy Testnet wallet ownership check",
    `Origin: ${window.location.origin}`,
    "Purpose: Confirm that this connected wallet can sign a message.",
    "This is not a transaction and moves no funds.",
    `Nonce: ${crypto.randomUUID()}`
  ].join("\n");
  document.querySelector("#messageSigningPrompt").textContent = pendingWalletMessage;
  document.querySelector("#messageSigningStatus").textContent = "Review the message before requesting a signature.";
  document.querySelector("#messageDialog").showModal();
});

document.querySelector("#requestMessageSignature").addEventListener("click", async (event) => {
  const button = event.currentTarget;
  const status = document.querySelector("#messageSigningStatus");
  if (!stellarPublicKey || !pendingWalletMessage) {
    status.textContent = "Connect a wallet and review a new message before signing.";
    return;
  }

  button.disabled = true;
  status.textContent = "Approve or reject the message in your wallet. No transaction will be sent.";
  try {
    await veloWallet.signMessage(pendingWalletMessage);
    status.textContent = "Message signature approved. It was not stored, sent, or verified.";
  } catch (error) {
    status.textContent = walletErrorMessage(error);
  } finally {
    button.disabled = false;
  }
});

document.querySelector("#messageDialogClose").addEventListener("click", () => {
  document.querySelector("#messageDialog").close();
});

async function recordBonusCredit(creditAmount, attemptId = paymentAttemptId) {
  const response = await fetch("/api/swap/bonus-credit", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      attemptId,
      credit: creditAmount,
      selectedProductId: selectedProduct.id,
      toyName: document.querySelector("#yourToyName").value,
      condition: document.querySelector("input[name='condition']:checked").value,
      quality: Number(document.querySelector("#conditionRange").value)
    })
  });
  const result = await response.json();
  if (!response.ok) {
    showToast(result.error || "Could not record bonus credit.");
    return null;
  }

  paymentAttemptId = result.attemptId;
  paymentMode = "credit";
  const appliedCredit = Number(result.credit);
  bonusCredit += appliedCredit;
  localStorage.setItem("swappyCredit", bonusCredit);
  updateCredit();
  document.querySelector("#confirmContent").innerHTML = `<div style="text-align:center"><div style="font-size:70px">★</div><h2>Bonus credit added</h2><p><strong>${formatXLM(appliedCredit)}</strong> is ready in your Swappy wallet.</p><strong style="word-break:break-all">${result.attemptId}</strong></div>`;
  return result;
}

document.querySelector("#confirmButton").addEventListener("click", async () => {
  // Velo hosts wallet interaction. A browser wallet is not required before creating checkout.
  const difference = selectedProduct.price - estimatedValue;
  const credit = difference < 0 ? Math.abs(difference) : 0;

  const dialog = document.querySelector("#confirmDialog");
  document.querySelector("#confirmContent").innerHTML = `
    <p class="kicker"><span></span> Final review</p><h2>Confirm your swap</h2>
    <div class="confirm-summary">
      <div><span>Your toy</span><strong>${document.querySelector("#yourToyName").value}</strong></div>
      <div><span>Estimated value</span><strong>${formatXLM(estimatedValue)}</strong></div>
      <div><span>New toy</span><strong>${selectedProduct.name}</strong></div>
      <div><span>${credit ? "Bonus credit" : "Stellar amount due"}</span><strong>${formatXLM(credit || difference)}</strong></div>
      <div><span>Payment asset</span><strong>Native XLM · Stellar Testnet</strong></div>
    </div>
    <button class="primary" id="finalConfirm">Pay safely with Velo hosted checkout <span>→</span></button>`;
  dialog.showModal();

  document.querySelector("#finalConfirm").addEventListener("click", async () => {
    if (difference < 0) {
      await recordBonusCredit(credit);
      return;
    }

    if (difference === 0) {
      document.querySelector("#confirmContent").innerHTML = `<div style="text-align:center"><div style="font-size:70px">↔</div><h2>Perfect match</h2><p>No payment or credit is needed for this equal-value swap.</p></div>`;
      return;
    }

    const response = await fetch("/api/swap/payment-attempt", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        attemptId: paymentAttemptId,
        toyName: document.querySelector("#yourToyName").value,
        condition: document.querySelector("input[name='condition']:checked").value,
        quality: Number(document.querySelector("#conditionRange").value),
        selectedProductId: selectedProduct.id
      })
    });
    const result = await response.json();
    if (!response.ok) return showToast(result.error || "Could not create payment checkout.");
    if (result.mode === "credit") {
      await recordBonusCredit(Number(result.credit), null);
      return;
    }
    paymentAttemptId = result.attemptId;
    paymentMode = "payment";

    if (!result.checkoutUrl) {
      const status = result.status || "unavailable";
      const reference = result.paymentIntentId || result.attemptId || "No payment reference was returned.";
      document.querySelector("#confirmContent").innerHTML = `<div style="text-align:center"><div style="font-size:70px">↗</div><h2>Hosted checkout is unavailable</h2><p>Status: ${status}. Velo did not provide a checkout link. No payment was submitted; check the Testnet payment configuration and retry.</p><strong>${reference}</strong></div>`;
      return;
    }
    window.location.assign(result.checkoutUrl);
  });
});

function updateCredit() { document.querySelector("#headerCredit").textContent = formatXLM(bonusCredit); }
function showToast(message) { const toast = document.querySelector("#toast"); toast.textContent = message; toast.classList.add("show"); setTimeout(() => toast.classList.remove("show"), 3500); }

document.querySelector("#dialogClose").addEventListener("click", () => document.querySelector("#confirmDialog").close());
document.querySelector("#announceClose").addEventListener("click", (event) => event.target.parentElement.remove());

updateCredit();
loadProducts();
