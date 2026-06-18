const MAX_OUTPUT_RESOLUTION = 14400;
const RESERVOIR_BASE_URL = "https://api.reservoir.tools";

const walletInput = document.getElementById("walletInput");
const loadWalletsButton = document.getElementById("loadWalletsButton");
const walletStatus = document.getElementById("walletStatus");
const gridWidthInput = document.getElementById("gridWidthInput");
const gridHeightInput = document.getElementById("gridHeightInput");
const outputWidthInput = document.getElementById("outputWidthInput");
const outputHeightInput = document.getElementById("outputHeightInput");
const nftSearchInput = document.getElementById("nftSearchInput");
const nftGallery = document.getElementById("nftGallery");
const selectAllNftsButton = document.getElementById("selectAllNftsButton");
const clearNftSelectionButton = document.getElementById("clearNftSelectionButton");
const nftSummary = document.getElementById("nftSummary");
const tileAssignments = document.getElementById("tileAssignments");
const autofillTilesButton = document.getElementById("autofillTilesButton");
const clearTilesButton = document.getElementById("clearTilesButton");
const fitAllWidthButton = document.getElementById("fitAllWidthButton");
const fitAllHeightButton = document.getElementById("fitAllHeightButton");
const assignmentSummary = document.getElementById("assignmentSummary");
const renderButton = document.getElementById("renderButton");
const mobileRenderButton = document.getElementById("mobileRenderButton");
const downloadButton = document.getElementById("downloadButton");
const mobileDownloadButton = document.getElementById("mobileDownloadButton");
const renderStatus = document.getElementById("renderStatus");
const previewCanvas = document.getElementById("previewCanvas");
const previewContext = previewCanvas.getContext("2d");

const state = {
  allNfts: [],
  selectedNftIds: new Set(),
  assignments: [],
  imageCache: new Map(),
  galleryQuery: "",
};

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function parseInteger(input, fallbackValue, min, max) {
  const parsed = Number.parseInt(input.value, 10);
  const normalized = Number.isFinite(parsed) ? parsed : fallbackValue;
  const clamped = clamp(normalized, min, max);
  input.value = String(clamped);
  return clamped;
}

function normalizeImageUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string") {
    return "";
  }

  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return "";
  }

  if (trimmed.startsWith("ipfs://")) {
    return `https://ipfs.io/ipfs/${trimmed.replace("ipfs://", "").replace(/^ipfs\//, "")}`;
  }

  if (trimmed.startsWith("ar://")) {
    return `https://arweave.net/${trimmed.replace("ar://", "")}`;
  }

  if (trimmed.startsWith("//")) {
    return `https:${trimmed}`;
  }

  return trimmed;
}

function proxiedImageUrl(url) {
  if (!url) {
    return "";
  }

  if (url.includes("images.weserv.nl")) {
    return url;
  }

  const withoutProtocol = url.replace(/^https?:\/\//i, "");
  return `https://images.weserv.nl/?url=${encodeURIComponent(withoutProtocol)}&n=-1`;
}

function formatNftLabel(nft) {
  const name = nft.name || `Token ${nft.tokenId || ""}`.trim();
  return `${name} (${nft.collection || "Unknown collection"})`;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function parseWallets(inputText) {
  const possibleWallets = inputText
    .split(/[\s,]+/)
    .map((value) => value.trim())
    .filter(Boolean);

  const uniqueWallets = [];
  const seen = new Set();

  for (const wallet of possibleWallets) {
    const normalized = wallet.toLowerCase();
    if (!/^0x[a-f0-9]{40}$/.test(normalized)) {
      continue;
    }
    if (!seen.has(normalized)) {
      seen.add(normalized);
      uniqueWallets.push(normalized);
    }
  }

  return uniqueWallets;
}

function getGridSettings() {
  const gridWidth = parseInteger(gridWidthInput, 6, 1, 200);
  const gridHeight = parseInteger(gridHeightInput, 6, 1, 200);
  const outputWidth = parseInteger(outputWidthInput, 3000, 1, MAX_OUTPUT_RESOLUTION);
  const outputHeight = parseInteger(outputHeightInput, 3000, 1, MAX_OUTPUT_RESOLUTION);

  return { gridWidth, gridHeight, outputWidth, outputHeight };
}

function getSelectedNfts() {
  return state.allNfts.filter((nft) => state.selectedNftIds.has(nft.id));
}

function getFilteredNfts() {
  const query = state.galleryQuery.trim().toLowerCase();
  if (!query) {
    return state.allNfts;
  }

  return state.allNfts.filter((nft) => {
    return (
      nft.name.toLowerCase().includes(query) ||
      nft.collection.toLowerCase().includes(query) ||
      nft.tokenId.toLowerCase().includes(query) ||
      nft.wallet.toLowerCase().includes(query)
    );
  });
}

function ensureAssignmentCount() {
  const { gridWidth, gridHeight } = getGridSettings();
  const requiredCount = gridWidth * gridHeight;
  const existing = state.assignments;
  const nextAssignments = [];

  for (let index = 0; index < requiredCount; index += 1) {
    const previous = existing[index];
    if (previous) {
      nextAssignments.push({
        nftId: previous.nftId || "",
        fitMode: previous.fitMode === "height" ? "height" : "width",
      });
      continue;
    }

    nextAssignments.push({ nftId: "", fitMode: "width" });
  }

  state.assignments = nextAssignments;
}

function reconcileAssignments() {
  ensureAssignmentCount();
  const selectedNfts = getSelectedNfts();
  const selectedIds = new Set(selectedNfts.map((nft) => nft.id));
  const used = new Set();

  for (const assignment of state.assignments) {
    if (!assignment.nftId || !selectedIds.has(assignment.nftId)) {
      assignment.nftId = "";
      continue;
    }
    used.add(assignment.nftId);
  }

  const availableIds = selectedNfts
    .map((nft) => nft.id)
    .filter((id) => !used.has(id));

  let pointer = 0;
  for (const assignment of state.assignments) {
    if (!assignment.nftId && pointer < availableIds.length) {
      assignment.nftId = availableIds[pointer];
      pointer += 1;
    }
  }
}

function renderGallery() {
  nftGallery.innerHTML = "";
  const galleryItems = getFilteredNfts();

  if (state.allNfts.length === 0) {
    nftGallery.innerHTML = `<p class="muted">No NFTs loaded yet.</p>`;
    return;
  }

  if (galleryItems.length === 0) {
    nftGallery.innerHTML = `<p class="muted">No NFTs match your search.</p>`;
    return;
  }

  const fragment = document.createDocumentFragment();

  for (const nft of galleryItems) {
    const card = document.createElement("article");
    card.className = "nft-card";
    if (state.selectedNftIds.has(nft.id)) {
      card.classList.add("selected");
    }

    card.innerHTML = `
      <label>
        <input type="checkbox" data-nft-id="${nft.id}" ${state.selectedNftIds.has(nft.id) ? "checked" : ""} />
        Include in tile options
      </label>
      <img class="nft-thumb" alt="${escapeHtml(formatNftLabel(nft))}" src="${escapeHtml(nft.thumbImage || nft.image)}" loading="lazy" />
      <p class="nft-title">${escapeHtml(nft.name || `Token ${nft.tokenId || "Unknown"}`)}</p>
      <p class="nft-meta">${escapeHtml(nft.collection || "Unknown collection")}</p>
      <p class="nft-meta">${escapeHtml(nft.wallet)}</p>
    `;

    fragment.append(card);
  }

  nftGallery.append(fragment);
}

function renderAssignments() {
  tileAssignments.innerHTML = "";
  const selectedNfts = getSelectedNfts();

  if (state.assignments.length === 0) {
    tileAssignments.innerHTML = `<p class="muted">No grid tiles available.</p>`;
    return;
  }

  const optionsHtml = selectedNfts
    .map(
      (nft) =>
        `<option value="${escapeHtml(nft.id)}">${escapeHtml(formatNftLabel(nft))}</option>`
    )
    .join("");

  const fragment = document.createDocumentFragment();

  state.assignments.forEach((assignment, index) => {
    const row = document.createElement("div");
    row.className = "tile-row";
    row.innerHTML = `
      <p class="tile-title">Tile ${index + 1}</p>
      <label class="tile-field">
        NFT
        <select class="tile-nft-select" data-assignment-index="${index}">
          <option value="">-- Empty --</option>
          ${optionsHtml}
        </select>
      </label>
      <label class="tile-field">
        Fit
        <select class="tile-fit-select" data-assignment-index="${index}">
          <option value="width">Fit by width</option>
          <option value="height">Fit by height</option>
        </select>
      </label>
    `;

    const nftSelect = row.querySelector(".tile-nft-select");
    const fitSelect = row.querySelector(".tile-fit-select");
    nftSelect.value = assignment.nftId || "";
    fitSelect.value = assignment.fitMode;
    fragment.append(row);
  });

  tileAssignments.append(fragment);
}

async function fetchWalletNfts(walletAddress) {
  const tokens = [];
  let continuation = "";
  const maxPages = 4;

  for (let page = 0; page < maxPages; page += 1) {
    const params = new URLSearchParams({
      limit: "100",
      sort_by: "acquiredAt",
    });

    if (continuation) {
      params.set("continuation", continuation);
    }

    const response = await fetch(
      `${RESERVOIR_BASE_URL}/users/${walletAddress}/tokens/v10?${params.toString()}`
    );

    if (!response.ok) {
      throw new Error(`Failed to load wallet ${walletAddress} (HTTP ${response.status})`);
    }

    const payload = await response.json();
    const incomingTokens = Array.isArray(payload.tokens) ? payload.tokens : [];

    for (const entry of incomingTokens) {
      const token = entry.token || {};
      const contract = (token.contract || "").toLowerCase();
      const tokenId = token.tokenId || "";
      const image = normalizeImageUrl(token.image || token.imageSmall || "");
      const id = `${contract}:${tokenId}`;

      if (!contract || !tokenId || !image) {
        continue;
      }

      tokens.push({
        id,
        wallet: walletAddress,
        contract,
        tokenId,
        collection: token.collection?.name || "Unknown collection",
        name: token.name || `Token #${tokenId}`,
        image,
        thumbImage: proxiedImageUrl(image),
      });
    }

    continuation = payload.continuation || "";
    if (!continuation) {
      break;
    }
  }

  return tokens;
}

function uniqueNfts(nfts) {
  const byId = new Map();

  for (const nft of nfts) {
    if (!byId.has(nft.id)) {
      byId.set(nft.id, nft);
    }
  }

  return [...byId.values()];
}

function setRenderButtonsDisabled(isDisabled) {
  renderButton.disabled = isDisabled;
  mobileRenderButton.disabled = isDisabled;
}

function setDownloadButtonsDisabled(isDisabled) {
  downloadButton.disabled = isDisabled;
  mobileDownloadButton.disabled = isDisabled;
}

function updateRenderButtonState() {
  setRenderButtonsDisabled(state.assignments.length === 0);
}

function updateNftSummary() {
  const selected = state.selectedNftIds.size;
  const total = state.allNfts.length;
  nftSummary.textContent = `${selected} selected / ${total} loaded`;
}

function updateAssignmentSummary() {
  const filledCount = state.assignments.filter((assignment) => Boolean(assignment.nftId)).length;
  assignmentSummary.textContent = `${filledCount} filled / ${state.assignments.length} tiles`;
}

function setWalletStatus(message) {
  walletStatus.textContent = message;
}

function setRenderStatus(message) {
  renderStatus.textContent = message;
}

async function loadImage(url) {
  if (!url) {
    throw new Error("Image URL missing");
  }

  if (state.imageCache.has(url)) {
    return state.imageCache.get(url);
  }

  const promise = new Promise((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.referrerPolicy = "no-referrer";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`Could not load image: ${url}`));
    image.src = url;
  });

  state.imageCache.set(url, promise);
  return promise;
}

function drawImageToSquare(ctx, image, x, y, size, fitMode) {
  let drawWidth = size;
  let drawHeight = size;
  let drawX = x;
  let drawY = y;

  if (fitMode === "height") {
    const ratio = size / image.height;
    drawHeight = size;
    drawWidth = image.width * ratio;
    drawX = x + (size - drawWidth) / 2;
  } else {
    const ratio = size / image.width;
    drawWidth = size;
    drawHeight = image.height * ratio;
    drawY = y + (size - drawHeight) / 2;
  }

  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, size, size);
  ctx.clip();
  ctx.drawImage(image, drawX, drawY, drawWidth, drawHeight);
  ctx.restore();
}

async function renderGridImage() {
  const { gridWidth, gridHeight, outputWidth, outputHeight } = getGridSettings();
  reconcileAssignments();

  const nftById = new Map(state.allNfts.map((nft) => [nft.id, nft]));
  previewCanvas.width = outputWidth;
  previewCanvas.height = outputHeight;

  previewContext.clearRect(0, 0, outputWidth, outputHeight);
  previewContext.fillStyle = "#0f151d";
  previewContext.fillRect(0, 0, outputWidth, outputHeight);

  const cellWidth = outputWidth / gridWidth;
  const cellHeight = outputHeight / gridHeight;
  const squareSize = Math.min(cellWidth, cellHeight);

  for (let index = 0; index < state.assignments.length; index += 1) {
    const row = Math.floor(index / gridWidth);
    const col = index % gridWidth;
    const cellX = col * cellWidth;
    const cellY = row * cellHeight;
    const squareX = cellX + (cellWidth - squareSize) / 2;
    const squareY = cellY + (cellHeight - squareSize) / 2;

    previewContext.fillStyle = "#182331";
    previewContext.fillRect(squareX, squareY, squareSize, squareSize);
    previewContext.strokeStyle = "#25384d";
    previewContext.strokeRect(squareX, squareY, squareSize, squareSize);

    const assignment = state.assignments[index];
    if (!assignment?.nftId) {
      continue;
    }

    const nft = nftById.get(assignment.nftId);
    if (!nft) {
      continue;
    }

    try {
      const image = await loadImage(nft.thumbImage);
      drawImageToSquare(
        previewContext,
        image,
        squareX,
        squareY,
        squareSize,
        assignment.fitMode
      );
    } catch {
      try {
        const fallbackImage = await loadImage(nft.image);
        drawImageToSquare(
          previewContext,
          fallbackImage,
          squareX,
          squareY,
          squareSize,
          assignment.fitMode
        );
      } catch {
        previewContext.fillStyle = "#31465e";
        previewContext.fillRect(squareX, squareY, squareSize, squareSize);
      }
    }
  }

  downloadButton.disabled = false;
  setRenderStatus(`Rendered ${gridWidth} x ${gridHeight} grid at ${outputWidth} x ${outputHeight}px.`);
  setDownloadButtonsDisabled(false);
}

function handleGallerySelection(event) {
  const target = event.target;
  if (!(target instanceof HTMLInputElement)) {
    return;
  }
  if (target.type !== "checkbox" || !target.dataset.nftId) {
    return;
  }

  const nftId = target.dataset.nftId;
  if (target.checked) {
    state.selectedNftIds.add(nftId);
  } else {
    state.selectedNftIds.delete(nftId);
  }

  reconcileAssignments();
  renderGallery();
  renderAssignments();
  updateNftSummary();
  updateAssignmentSummary();
  setDownloadButtonsDisabled(true);
}

function handleAssignmentChange(event) {
  const target = event.target;
  if (!(target instanceof HTMLSelectElement)) {
    return;
  }

  const index = Number.parseInt(target.dataset.assignmentIndex || "", 10);
  if (!Number.isFinite(index) || !state.assignments[index]) {
    return;
  }

  if (target.classList.contains("tile-nft-select")) {
    state.assignments[index].nftId = target.value;
  } else if (target.classList.contains("tile-fit-select")) {
    state.assignments[index].fitMode = target.value === "height" ? "height" : "width";
  }

  updateAssignmentSummary();
  setDownloadButtonsDisabled(true);
}

async function handleLoadWallets() {
  const wallets = parseWallets(walletInput.value);
  if (wallets.length === 0) {
    setWalletStatus("No valid wallet addresses detected.");
    return;
  }

  loadWalletsButton.disabled = true;
  setWalletStatus(`Loading NFTs from ${wallets.length} wallet(s)...`);

  try {
    const loaded = [];
    for (const wallet of wallets) {
      setWalletStatus(`Loading wallet ${wallet}...`);
      const walletNfts = await fetchWalletNfts(wallet);
      loaded.push(...walletNfts);
    }

    state.allNfts = uniqueNfts(loaded);
    state.selectedNftIds = new Set();
    state.imageCache.clear();
    reconcileAssignments();
    renderGallery();
    renderAssignments();
    updateRenderButtonState();
    updateNftSummary();
    updateAssignmentSummary();
    setDownloadButtonsDisabled(true);
    setWalletStatus(`Loaded ${state.allNfts.length} unique NFTs.`);
  } catch (error) {
    setWalletStatus(error instanceof Error ? error.message : "Could not load NFTs.");
  } finally {
    loadWalletsButton.disabled = false;
  }
}

async function handleRender() {
  setRenderButtonsDisabled(true);
  setRenderStatus("Rendering...");

  try {
    await renderGridImage();
  } catch (error) {
    setRenderStatus(error instanceof Error ? error.message : "Rendering failed.");
  } finally {
    updateRenderButtonState();
  }
}

function handleDownload() {
  try {
    const dataUrl = previewCanvas.toDataURL("image/png");
    const link = document.createElement("a");
    link.href = dataUrl;
    link.download = "nft-grid.png";
    link.click();
  } catch {
    setRenderStatus("Download failed. Some sources blocked CORS; try rendering with different NFTs.");
  }
}

function handleGridInputChange() {
  reconcileAssignments();
  renderAssignments();
  updateRenderButtonState();
  updateAssignmentSummary();
  setDownloadButtonsDisabled(true);
}

function handleSelectAllNfts() {
  state.selectedNftIds = new Set(state.allNfts.map((nft) => nft.id));
  reconcileAssignments();
  renderGallery();
  renderAssignments();
  updateNftSummary();
  updateAssignmentSummary();
  setDownloadButtonsDisabled(true);
}

function handleClearNftSelection() {
  state.selectedNftIds = new Set();
  reconcileAssignments();
  renderGallery();
  renderAssignments();
  updateNftSummary();
  updateAssignmentSummary();
  setDownloadButtonsDisabled(true);
}

function handleNftSearchInput() {
  state.galleryQuery = nftSearchInput.value || "";
  renderGallery();
}

function handleAutoFillTiles() {
  const selectedNfts = getSelectedNfts();
  if (selectedNfts.length === 0) {
    setRenderStatus("Select at least 1 NFT before auto-fill.");
    return;
  }

  for (let index = 0; index < state.assignments.length; index += 1) {
    const nft = selectedNfts[index % selectedNfts.length];
    state.assignments[index].nftId = nft.id;
  }

  renderAssignments();
  updateAssignmentSummary();
  setRenderStatus("Tiles auto-filled from selected NFTs.");
  setDownloadButtonsDisabled(true);
}

function handleClearTiles() {
  for (const assignment of state.assignments) {
    assignment.nftId = "";
  }

  renderAssignments();
  updateAssignmentSummary();
  setRenderStatus("Tile assignments cleared.");
  setDownloadButtonsDisabled(true);
}

function applyFitModeToAll(fitMode) {
  for (const assignment of state.assignments) {
    assignment.fitMode = fitMode;
  }

  renderAssignments();
  setRenderStatus(`Set fit mode for all tiles: ${fitMode}.`);
  setDownloadButtonsDisabled(true);
}

loadWalletsButton.addEventListener("click", handleLoadWallets);
renderButton.addEventListener("click", handleRender);
mobileRenderButton.addEventListener("click", handleRender);
downloadButton.addEventListener("click", handleDownload);
mobileDownloadButton.addEventListener("click", handleDownload);
nftGallery.addEventListener("change", handleGallerySelection);
tileAssignments.addEventListener("change", handleAssignmentChange);
selectAllNftsButton.addEventListener("click", handleSelectAllNfts);
clearNftSelectionButton.addEventListener("click", handleClearNftSelection);
autofillTilesButton.addEventListener("click", handleAutoFillTiles);
clearTilesButton.addEventListener("click", handleClearTiles);
fitAllWidthButton.addEventListener("click", () => applyFitModeToAll("width"));
fitAllHeightButton.addEventListener("click", () => applyFitModeToAll("height"));
nftSearchInput.addEventListener("input", handleNftSearchInput);

[gridWidthInput, gridHeightInput, outputWidthInput, outputHeightInput].forEach((input) => {
  input.addEventListener("change", handleGridInputChange);
});

reconcileAssignments();
renderGallery();
renderAssignments();
updateRenderButtonState();
updateNftSummary();
updateAssignmentSummary();
setDownloadButtonsDisabled(true);
setWalletStatus("Ready.");
setRenderStatus("Ready to render.");
