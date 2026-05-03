const dropZone = document.getElementById("dropZone");
const fileInput = document.getElementById("fileInput");
const fileStatus = document.getElementById("fileStatus");
const modelNameEl = document.getElementById("modelName");
const modelDimsEl = document.getElementById("modelDims");
const modelTrianglesEl = document.getElementById("modelTriangles");
const supportStatusEl = document.getElementById("supportStatus");
const riskScoreEl = document.getElementById("riskScore");
const riskPraiseEl = document.getElementById("riskPraise");
const overhangWarningEl = document.getElementById("overhangWarning");
const floatingWarningEl = document.getElementById("floatingWarning");

const qualityEl = document.getElementById("quality");
const infillEl = document.getElementById("infill");
const infillValueEl = document.getElementById("infillValue");
const infillCanvasEl = document.getElementById("infillCanvas");
const infillHintEl = document.getElementById("infillHint");
const quantityEl = document.getElementById("quantity");
const manualComplexityEl = document.getElementById("manualComplexity");
const printWithSupportEl = document.getElementById("printWithSupport");
const resetPresetEl = document.getElementById("resetPreset");
const manualReviewModalEl = document.getElementById("manualReviewModal");
const manualReviewOkBtnEl = document.getElementById("manualReviewOkBtn");

const estMaterialUseEl = document.getElementById("estMaterialUse");
const estPrintTimeEl = document.getElementById("estPrintTime");
const estMaterialCostEl = document.getElementById("estMaterialCost");
const estHandlingFeeEl = document.getElementById("estHandlingFee");
const estSupportAddonEl = document.getElementById("estSupportAddon");
const estSubtotalEl = document.getElementById("estSubtotal");
const clientNameEl = document.getElementById("clientName");
const clientContactEl = document.getElementById("clientContact");
const exportPdfBtnEl = document.getElementById("exportPdfBtn");

const viewer = document.getElementById("viewer");
const viewerWrap = document.getElementById("viewerWrap");
const loadingOverlay = document.getElementById("loadingOverlay");
const modelStage = document.getElementById("modelStage");
const autoOrientBtnEl = document.getElementById("autoOrientBtn");
const autoOrientBadgeEl = document.getElementById("autoOrientBadge");
const pageDropOverlayEl = document.getElementById("pageDropOverlay");
const clearFileBtnEl = document.getElementById("clearFileBtn");
const heatmapToggleEl = document.getElementById("heatmapToggle");
const dimensionToggleEl = document.getElementById("dimensionToggle");
const loadedPaneEl = document.getElementById("loadedPane");
const loadedPaneNameEl = document.getElementById("loadedPaneName");

const materialProfile = {
  // PETG density (g/cm^3) and fixed user-facing pricing formula.
  densityGramPerCm3: 1.27,
  pricePerGramTHB: 4.5
};

const qualityProfiles = {
  // Bambu Lab A1 PETG estimate profile (nozzle 0.4mm).
  DRAFT: { layerHeightMm: 0.24, volumetricFlowMm3PerSec: 11.5 },
  STANDARD: { layerHeightMm: 0.2, volumetricFlowMm3PerSec: 9.5 },
  FINE: { layerHeightMm: 0.16, volumetricFlowMm3PerSec: 7.8 }
};

const a1MachineProfile = {
  warmupMinutes: 6,
  layerChangeSeconds: 0.33,
  purgeAndPrimeGrams: 2.4
};

let currentMetrics = null;

let THREE = null;
let OrbitControls = null;
let STLLoader = null;
let OBJLoader = null;
let scene = null;
let camera = null;
let renderer = null;
let controls = null;
let stlLoader = null;
let objLoader = null;
let currentModelGroup = null;
let currentSupportPreview = null;
let threeReady = false;
let slicerEstimate = null;
let JSZipLib = null;
let JsPdfLib = null;
let currentSupportInfo = null;
let currentBoundsHelper = null;
let currentDimensionHelper = null;
const buildPlateSizeMm = 256;
let hasShownLargeModelModal = false;

function syncViewerSize() {
  if (!threeReady || !renderer || !camera) {
    return;
  }

  const width = viewer.clientWidth;
  const height = viewer.clientHeight;
  if (width <= 0 || height <= 0) {
    return;
  }

  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height);
}

function setStatus(text, isError = false) {
  fileStatus.textContent = text;
  fileStatus.style.color = isError ? "#c1272d" : "#1a1a1a";
}

function setLoadingState(isLoading) {
  loadingOverlay.classList.toggle("is-hidden", !isLoading);
}

function setManualReviewModalVisible(isVisible) {
  manualReviewModalEl.classList.toggle("is-hidden", !isVisible);
}

function checkAndTriggerLargeModelManualReview(metrics) {
  if (!metrics || !metrics.dimsMm || hasShownLargeModelModal) {
    return;
  }
  const maxDim = Math.max(metrics.dimsMm.x || 0, metrics.dimsMm.y || 0, metrics.dimsMm.z || 0);
  if (maxDim < 250) {
    return;
  }
  hasShownLargeModelModal = true;
  manualComplexityEl.checked = true;
  updateEstimate();
  setManualReviewModalVisible(true);
}

function nextFrame() {
  return new Promise((resolve) => {
    requestAnimationFrame(() => resolve());
  });
}

function showDropZone() {
  dropZone.classList.remove("is-hidden");
  viewerWrap.classList.add("is-hidden");
  loadedPaneEl.classList.add("is-hidden");
}

function showLoadedPane(filename) {
  loadedPaneNameEl.textContent = filename || "";
  loadedPaneEl.classList.remove("is-hidden");
  dropZone.classList.add("is-hidden");
  viewerWrap.classList.add("is-hidden");
}

function setPreviewVisible(isVisible) {
  if (isVisible) {
    viewerWrap.classList.remove("is-hidden");
    dropZone.classList.add("is-hidden");
    loadedPaneEl.classList.add("is-hidden");
    requestAnimationFrame(() => {
      syncViewerSize();
      renderer.render(scene, camera);
    });
  } else {
    viewerWrap.classList.add("is-hidden");
  }
}

function syncHeatmapVisibility() {
  if (!currentSupportPreview) {
    return;
  }
  currentSupportPreview.visible = !!heatmapToggleEl.checked;
}

function syncBoundsVisibility() {
  if (!currentBoundsHelper) {
    return;
  }
  currentBoundsHelper.visible = !!dimensionToggleEl.checked;
}

function syncDimensionVisibility() {
  if (!currentDimensionHelper) {
    syncBoundsVisibility();
    return;
  }
  currentDimensionHelper.visible = !!dimensionToggleEl.checked;
  syncBoundsVisibility();
}

function disposeSupportPreview(previewGroup) {
  if (!previewGroup) {
    return;
  }
  previewGroup.traverse((obj) => {
    if (obj.geometry) {
      obj.geometry.dispose();
    }
    if (obj.material) {
      if (Array.isArray(obj.material)) {
        obj.material.forEach((m) => m.dispose());
      } else {
        obj.material.dispose();
      }
    }
  });
}

function clearSupportPreview() {
  if (!currentSupportPreview) {
    return;
  }
  scene.remove(currentSupportPreview);
  disposeSupportPreview(currentSupportPreview);
  currentSupportPreview = null;
}

function clearBoundsHelper() {
  if (!currentBoundsHelper) {
    return;
  }
  scene.remove(currentBoundsHelper);
  if (currentBoundsHelper.material) {
    currentBoundsHelper.material.dispose();
  }
  currentBoundsHelper = null;
}

function createDimensionLabelSprite(text) {
  const canvas = document.createElement("canvas");
  canvas.width = 320;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#c1272d";
  ctx.font = "900 30px Inter, Segoe UI";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, canvas.width / 2, canvas.height / 2);

  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: false,
    depthWrite: false
  });
  const sprite = new THREE.Sprite(material);
  sprite.renderOrder = 7;
  return sprite;
}

function clearDimensionHelper() {
  if (!currentDimensionHelper) {
    return;
  }
  scene.remove(currentDimensionHelper);
  currentDimensionHelper.traverse((obj) => {
    if (obj.geometry) {
      obj.geometry.dispose();
    }
    if (obj.material) {
      if (Array.isArray(obj.material)) {
        obj.material.forEach((m) => {
          if (m.map) {
            m.map.dispose();
          }
          m.dispose();
        });
      } else {
        if (obj.material.map) {
          obj.material.map.dispose();
        }
        obj.material.dispose();
      }
    }
  });
  currentDimensionHelper = null;
}

function addDimensionAxisLine(group, start, end, text, lineColor, labelScale, tickDirection, labelOffset) {
  const lineGeom = new THREE.BufferGeometry().setFromPoints([start, end]);
  const lineMat = new THREE.LineBasicMaterial({
    color: lineColor,
    transparent: true,
    opacity: 0.95,
    depthTest: false
  });
  const line = new THREE.Line(lineGeom, lineMat);
  line.renderOrder = 6;
  group.add(line);

  const tickSize = Math.max(1.8, labelScale * 0.14);
  const tickOffset = tickDirection.clone().normalize().multiplyScalar(tickSize);
  const startTickGeom = new THREE.BufferGeometry().setFromPoints([start.clone().sub(tickOffset), start.clone().add(tickOffset)]);
  const endTickGeom = new THREE.BufferGeometry().setFromPoints([end.clone().sub(tickOffset), end.clone().add(tickOffset)]);
  const tickMat = new THREE.LineBasicMaterial({
    color: lineColor,
    transparent: true,
    opacity: 0.95,
    depthTest: false
  });
  const startTick = new THREE.Line(startTickGeom, tickMat);
  const endTick = new THREE.Line(endTickGeom, tickMat.clone());
  startTick.renderOrder = 6;
  endTick.renderOrder = 6;
  group.add(startTick);
  group.add(endTick);

  const labelSprite = createDimensionLabelSprite(text);
  const labelPos = start.clone().add(end).multiplyScalar(0.5).add(labelOffset);
  labelSprite.position.copy(labelPos);
  labelSprite.scale.set(labelScale * 2.0, labelScale * 0.42, 1);
  group.add(labelSprite);
}

function updateDimensionHelper() {
  if (!threeReady || !currentModelGroup) {
    clearDimensionHelper();
    return;
  }

  clearDimensionHelper();
  const box = new THREE.Box3().setFromObject(currentModelGroup);
  const size = box.getSize(new THREE.Vector3());
  const min = box.min.clone();
  const max = box.max.clone();
  const helperGroup = new THREE.Group();

  const maxDim = Math.max(size.x, size.y, size.z, 1);
  const offset = Math.max(6, maxDim * 0.1);
  const labelScale = Math.max(8, Math.min(20, maxDim * 0.12));

  addDimensionAxisLine(helperGroup,
    new THREE.Vector3(min.x, min.y - offset, min.z),
    new THREE.Vector3(max.x, min.y - offset, min.z),
    size.x.toFixed(1) + " mm",
    0xc1272d,
    labelScale,
    new THREE.Vector3(0, 1, 0),
    new THREE.Vector3(0, -offset * 0.24, 0)
  );

  addDimensionAxisLine(helperGroup,
    new THREE.Vector3(max.x + offset, min.y, min.z),
    new THREE.Vector3(max.x + offset, max.y, min.z),
    size.y.toFixed(1) + " mm",
    0xc1272d,
    labelScale,
    new THREE.Vector3(1, 0, 0),
    new THREE.Vector3(offset * 0.24, 0, 0)
  );

  addDimensionAxisLine(helperGroup,
    new THREE.Vector3(max.x + offset, min.y - offset, min.z),
    new THREE.Vector3(max.x + offset, min.y - offset, max.z),
    size.z.toFixed(1) + " mm",
    0xc1272d,
    labelScale,
    new THREE.Vector3(0, 1, 0),
    new THREE.Vector3(0, -offset * 0.2, 0)
  );

  currentDimensionHelper = helperGroup;
  scene.add(currentDimensionHelper);
  syncDimensionVisibility();
}

function updateBoundsHelper() {
  if (!threeReady || !currentModelGroup) {
    clearBoundsHelper();
    return;
  }
  clearBoundsHelper();
  const box = new THREE.Box3().setFromObject(currentModelGroup);
  currentBoundsHelper = new THREE.Box3Helper(box, 0x1a1a1a);
  currentBoundsHelper.renderOrder = 3;
  scene.add(currentBoundsHelper);
  syncBoundsVisibility();
}

function formatCurrency(value) {
  return new Intl.NumberFormat("th-TH", {
    style: "currency",
    currency: "THB",
    maximumFractionDigits: 2
  }).format(value);
}

function formatCurrencyPdf(value) {
  return "THB " + new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(value);
}

function formatDuration(hours) {
  if (hours < 1) {
    return Math.ceil(hours * 60) + " mins";
  }
  const h = Math.floor(hours);
  const m = Math.round((hours - h) * 60);
  return m === 0 ? h + " hr" : h + " hr " + m + " min";
}

function drawInfillPreview() {
  if (!infillCanvasEl) {
    return;
  }

  const ctx = infillCanvasEl.getContext("2d");
  const w = infillCanvasEl.width;
  const h = infillCanvasEl.height;
  const infillPercent = Number(infillEl.value);

  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#f0efef";
  ctx.fillRect(0, 0, w, h);

  // Box cutaway geometry (quad top), not triangular.
  const p0 = { x: w * 0.08, y: h * 0.35 };
  const ex = { x: w * 0.54, y: h * 0.30 };
  const ey = { x: w * 0.28, y: -h * 0.18 };
  const wallH = h * 0.86;

  const p1 = { x: p0.x + ex.x, y: p0.y + ex.y };
  const p3 = { x: p0.x + ey.x, y: p0.y + ey.y };
  const p2 = { x: p1.x + ey.x, y: p1.y + ey.y };
  const p0d = { x: p0.x, y: p0.y + wallH };
  const p1d = { x: p1.x, y: p1.y + wallH };
  const p2d = { x: p2.x, y: p2.y + wallH };

  const frontWall = new Path2D();
  frontWall.moveTo(p0.x, p0.y);
  frontWall.lineTo(p1.x, p1.y);
  frontWall.lineTo(p1d.x, p1d.y);
  frontWall.lineTo(p0d.x, p0d.y);
  frontWall.closePath();

  const sideWall = new Path2D();
  sideWall.moveTo(p1.x, p1.y);
  sideWall.lineTo(p2.x, p2.y);
  sideWall.lineTo(p2d.x, p2d.y);
  sideWall.lineTo(p1d.x, p1d.y);
  sideWall.closePath();

  const topFace = new Path2D();
  topFace.moveTo(p0.x, p0.y);
  topFace.lineTo(p1.x, p1.y);
  topFace.lineTo(p2.x, p2.y);
  topFace.lineTo(p3.x, p3.y);
  topFace.closePath();

  ctx.fillStyle = "#3a3a3a";
  ctx.fill(frontWall);
  ctx.fillStyle = "#1a1a1a";
  ctx.fill(sideWall);
  ctx.fillStyle = "#6a6a6a";
  ctx.fill(topFace);

  const shellPx = 7;
  const exLen = Math.hypot(ex.x, ex.y) || 1;
  const eyLen = Math.hypot(ey.x, ey.y) || 1;
  const exUnit = { x: ex.x / exLen, y: ex.y / exLen };
  const eyUnit = { x: ey.x / eyLen, y: ey.y / eyLen };

  // Inset with vectors parallel to top-face edges, so inner boundary stays aligned.
  const pI0 = {
    x: p0.x + exUnit.x * shellPx + eyUnit.x * shellPx,
    y: p0.y + exUnit.y * shellPx + eyUnit.y * shellPx
  };
  const pI1 = {
    x: p1.x - exUnit.x * shellPx + eyUnit.x * shellPx,
    y: p1.y - exUnit.y * shellPx + eyUnit.y * shellPx
  };
  const pI2 = {
    x: p2.x - exUnit.x * shellPx - eyUnit.x * shellPx,
    y: p2.y - exUnit.y * shellPx - eyUnit.y * shellPx
  };
  const pI3 = {
    x: p3.x + exUnit.x * shellPx - eyUnit.x * shellPx,
    y: p3.y + exUnit.y * shellPx - eyUnit.y * shellPx
  };
  const innerTop = new Path2D();
  innerTop.moveTo(pI0.x, pI0.y);
  innerTop.lineTo(pI1.x, pI1.y);
  innerTop.lineTo(pI2.x, pI2.y);
  innerTop.lineTo(pI3.x, pI3.y);
  innerTop.closePath();

  ctx.fillStyle = "#ffffff";
  ctx.fill(innerTop);

  if (infillPercent >= 100) {
    ctx.fillStyle = "rgba(193, 39, 45, 0.95)";
    ctx.fill(innerTop);
  } else if (infillPercent > 0) {
    const gridCount = Math.max(2, Math.round(2 + infillPercent / 10));
    const lineW = 1 + infillPercent / 85;
    ctx.save();
    ctx.clip(innerTop);
    ctx.strokeStyle = "rgba(193, 39, 45, 0.95)";
    ctx.lineWidth = lineW;

    // Grid family A (parallel to top-face X edge)
    for (let i = 0; i <= gridCount; i += 1) {
      const t = i / gridCount;
      const ax = pI0.x + (pI1.x - pI0.x) * t;
      const ay = pI0.y + (pI1.y - pI0.y) * t;
      const bx = pI3.x + (pI2.x - pI3.x) * t;
      const by = pI3.y + (pI2.y - pI3.y) * t;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();
    }

    // Grid family B (parallel to top-face Y edge)
    for (let i = 0; i <= gridCount; i += 1) {
      const t = i / gridCount;
      const ax = pI0.x + (pI3.x - pI0.x) * t;
      const ay = pI0.y + (pI3.y - pI0.y) * t;
      const bx = pI1.x + (pI2.x - pI1.x) * t;
      const by = pI1.y + (pI2.y - pI1.y) * t;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Intentionally no stroke: fill-only preview for cleaner visualization.
}

function updateInfillGuidance() {
  const value = Number(infillEl.value);
  drawInfillPreview();

  if (value === 0) {
    infillHintEl.textContent = "0% infill: shell-only print (outer walls/top/bottom only). Fastest and lowest cost.";
    return;
  }

  if (value <= 20) {
    infillHintEl.textContent = "Light-duty parts and prototypes. Lowest cost and fastest printing.";
    return;
  }

  if (value <= 40) {
    infillHintEl.textContent = "General-use parts. Good balance between strength, time, and price.";
    return;
  }

  if (value <= 65) {
    infillHintEl.textContent = "Functional parts under regular load. Stronger but costs more.";
    return;
  }

  if (value <= 85) {
    infillHintEl.textContent = "High-strength use case. Consider only if needed to avoid overpaying.";
    return;
  }

  infillHintEl.textContent = "Near-solid print. Very strong, but usually expensive and slower than necessary.";
}

function updateEstimate() {
  if (!currentMetrics) {
    estMaterialUseEl.textContent = "-";
    estPrintTimeEl.textContent = "-";
    estMaterialCostEl.textContent = "-";
    estHandlingFeeEl.textContent = "-";
    estSupportAddonEl.textContent = "-";
    estSubtotalEl.textContent = "-";
    return;
  }

  const material = materialProfile;
  const quality = qualityProfiles[qualityEl.value];
  const infillRatio = Number(infillEl.value) / 100;
  const quantity = Math.max(1, Number(quantityEl.value) || 1);
  const manualReview = manualComplexityEl.checked;
  const printWithSupport = printWithSupportEl.checked;
  let materialUseGramPerPiece = 0;
  let printHoursPerPiece = 0;

  if (slicerEstimate) {
    materialUseGramPerPiece = slicerEstimate.materialGrams;
    printHoursPerPiece = slicerEstimate.printHours;
  } else {
    // PETG deposition estimate:
    // walls/top/bottom + infill share, then machine-limited by A1 volumetric flow.
    const shellFactor = 0.2;
    const infillFactor = 0.75 * infillRatio;
    const printableVolumeMm3 = currentMetrics.volumeMm3 * (shellFactor + infillFactor);

    // Complexity and layer count reduce effective throughput.
    const complexityPenalty = Math.min(0.28, currentMetrics.triangles / 320000);
    const baseUtilization = 0.63 - complexityPenalty;
    const throughputMm3PerHour = quality.volumetricFlowMm3PerSec * 3600 * Math.max(0.28, baseUtilization);

    const layerCount = Math.max(1, currentMetrics.dimsMm.z / quality.layerHeightMm);
    const layerChangeHours = (layerCount * a1MachineProfile.layerChangeSeconds) / 3600;
    const warmupHours = a1MachineProfile.warmupMinutes / 60;
    printHoursPerPiece = printableVolumeMm3 / throughputMm3PerHour + layerChangeHours + warmupHours;

    const materialUseCm3PerPiece = printableVolumeMm3 / 1000;
    materialUseGramPerPiece = materialUseCm3PerPiece * material.densityGramPerCm3 + a1MachineProfile.purgeAndPrimeGrams;
  }

  const materialCostPerPiece = materialUseGramPerPiece * material.pricePerGramTHB;
  const handlingFee = manualReview ? 500 : 200;
  const supportNeeded = !!currentSupportInfo && (currentSupportInfo.level === "MEDIUM" || currentSupportInfo.level === "HIGH");
  const supportAddOn = currentSupportInfo && printWithSupport ? currentSupportInfo.supportCostTHB : 0;

  const pieceSubtotal = materialCostPerPiece;
  const bulkDiscount = quantity >= 6 ? 0.94 : 1;
  const subtotal = pieceSubtotal * quantity * bulkDiscount + handlingFee + supportAddOn;
  const totalHours = printHoursPerPiece * quantity;

  estMaterialUseEl.textContent = slicerEstimate
    ? materialUseGramPerPiece.toFixed(1) + " g / piece (from slicer)"
    : materialUseGramPerPiece.toFixed(1) + " g / piece";
  estPrintTimeEl.textContent = slicerEstimate
    ? formatDuration(totalHours) + " total (from slicer)"
    : formatDuration(totalHours) + " total";
  estMaterialCostEl.textContent = formatCurrency(materialCostPerPiece * quantity * bulkDiscount);
  estHandlingFeeEl.textContent = manualReview
    ? formatCurrency(handlingFee) + "+ (consultation required)"
    : formatCurrency(handlingFee);
  if (!currentSupportInfo && slicerEstimate) {
    estSupportAddonEl.textContent = "TBD (upload STL/OBJ to analyze)";
  } else {
    if (supportNeeded && !printWithSupport) {
      estSupportAddonEl.textContent = "Disabled by client (high risk)";
    } else {
      estSupportAddonEl.textContent =
        supportAddOn > 0 ? "+" + formatCurrency(supportAddOn) + " (overhang support estimate)" : "Not needed";
    }
  }
  estSubtotalEl.textContent = manualReview ? formatCurrency(subtotal) + "+" : formatCurrency(subtotal);

  if (supportNeeded && !printWithSupport) {
    overhangWarningEl.textContent =
      "Warning: Overhang detected and support is OFF. Print may fail or have severe surface defects. Turn supports ON for safer printing.";
    overhangWarningEl.classList.remove("is-hidden");
  } else if (supportNeeded) {
    overhangWarningEl.textContent =
      "Warning: This model has notable overhang areas. Support is strongly recommended to reduce print-failure risk.";
    overhangWarningEl.classList.remove("is-hidden");
  } else {
    updateSupportUi(currentSupportInfo);
  }
}

function resetModel() {
  if (!threeReady) {
    return;
  }
  if (currentModelGroup) {
    scene.remove(currentModelGroup);
    currentModelGroup.traverse((obj) => {
      if (obj.geometry) {
        obj.geometry.dispose();
      }
      if (obj.material) {
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    });
  }

  clearSupportPreview();
  clearBoundsHelper();
  clearDimensionHelper();

  currentModelGroup = null;
  currentSupportInfo = null;
  supportStatusEl.textContent = "-";
  overhangWarningEl.classList.add("is-hidden");
  floatingWarningEl.classList.add("is-hidden");
  drawInfillPreview();
}

function setupModelInScene(group) {
  resetModel();
  currentModelGroup = group;
  scene.add(group);

  recenterCurrentGroupOnBed(group);
  fitCameraToGroup(group);
  updateBoundsHelper();
  updateDimensionHelper();
  drawInfillPreview();
}

function recenterCurrentGroupOnBed(group) {
  const box = new THREE.Box3().setFromObject(group);
  const center = box.getCenter(new THREE.Vector3());

  // Keep model centered in preview while sitting on build plate.
  group.position.x -= center.x;
  group.position.y -= center.y;

  const recenteredBox = new THREE.Box3().setFromObject(group);
  group.position.z -= recenteredBox.min.z;
  group.updateMatrixWorld(true);
}

function fitCameraToGroup(group) {
  const box = new THREE.Box3().setFromObject(group);
  const size = box.getSize(new THREE.Vector3());
  const maxDim = Math.max(size.x, size.y, size.z);
  const distance = Math.max(maxDim * 1.6, 65);
  camera.position.set(distance, -distance * 0.9, distance * 0.65);
  controls.target.set(0, 0, size.z * 0.22);
  controls.update();
}

function extractUniqueFaceNormals(group, maxNormals) {
  const normals = [];
  const threshold = 0.97;
  group.updateMatrixWorld(true);
  const p1 = new THREE.Vector3();
  const p2 = new THREE.Vector3();
  const p3 = new THREE.Vector3();
  const edge1 = new THREE.Vector3();
  const edge2 = new THREE.Vector3();
  const faceNormal = new THREE.Vector3();

  group.traverse((child) => {
    if (!child.isMesh || !child.geometry || normals.length >= maxNormals) {
      return;
    }
    const geom = child.geometry.index ? child.geometry.toNonIndexed() : child.geometry;
    const pos = geom.getAttribute("position");
    const normalMatrix = new THREE.Matrix3().getNormalMatrix(child.matrixWorld);

    for (let i = 0; i < pos.count && normals.length < maxNormals; i += 3) {
      p1.set(pos.getX(i), pos.getY(i), pos.getZ(i));
      p2.set(pos.getX(i + 1), pos.getY(i + 1), pos.getZ(i + 1));
      p3.set(pos.getX(i + 2), pos.getY(i + 2), pos.getZ(i + 2));
      edge1.subVectors(p2, p1);
      edge2.subVectors(p3, p1);
      faceNormal.crossVectors(edge1, edge2);
      if (faceNormal.lengthSq() < 1e-10) {
        continue;
      }
      faceNormal.applyMatrix3(normalMatrix).normalize();
      const isDuplicate = normals.some((n) => Math.abs(n.dot(faceNormal)) > threshold);
      if (!isDuplicate) {
        normals.push(faceNormal.clone());
      }
    }
  });

  return normals;
}

function detectFloatingRegions(group) {
  const bbox = new THREE.Box3().setFromObject(group);
  const floorZ = bbox.min.z;
  const bedThreshold = floorZ + 2.0;

  let totalArea = 0;
  let floatingArea = 0;
  let totalFloatingComponents = 0;
  const childTriangleFloating = new Map();

  group.updateMatrixWorld(true);
  const p1 = new THREE.Vector3();
  const p2 = new THREE.Vector3();
  const p3 = new THREE.Vector3();
  const edge1 = new THREE.Vector3();
  const edge2 = new THREE.Vector3();
  const cross = new THREE.Vector3();
  const wpos = new THREE.Vector3();

  group.traverse((child) => {
    if (!child.isMesh || !child.geometry) {
      return;
    }
    const geom = child.geometry;
    const pos = geom.getAttribute("position");
    const idx = geom.index;
    const n = pos.count;
    const triCount = idx ? idx.count / 3 : n / 3;
    const mw = child.matrixWorld;
    const WELD = 0.05;

    // Weld vertices by world position so non-indexed STL geometry connects correctly.
    const weld = new Int32Array(n);
    const posHash = new Map();
    for (let i = 0; i < n; i++) {
      wpos.set(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(mw);
      const key = Math.round(wpos.x / WELD) + "," + Math.round(wpos.y / WELD) + "," + Math.round(wpos.z / WELD);
      if (posHash.has(key)) {
        weld[i] = posHash.get(key);
      } else {
        posHash.set(key, i);
        weld[i] = i;
      }
    }

    // Union-Find on welded indices.
    const uf = new Int32Array(n);
    for (let i = 0; i < n; i++) {
      uf[i] = i;
    }
    const find = (x) => {
      while (uf[x] !== x) {
        uf[x] = uf[uf[x]];
        x = uf[x];
      }
      return x;
    };
    const unite = (a, b) => {
      a = find(a);
      b = find(b);
      if (a !== b) {
        uf[a] = b;
      }
    };
    for (let t = 0; t < triCount; t++) {
      const a = weld[idx ? idx.getX(t * 3)     : t * 3];
      const b = weld[idx ? idx.getX(t * 3 + 1) : t * 3 + 1];
      const c = weld[idx ? idx.getX(t * 3 + 2) : t * 3 + 2];
      unite(a, b);
      unite(b, c);
    }

    // Mark component roots that touch the bed.
    const nearBed = new Set();
    for (let i = 0; i < n; i++) {
      wpos.set(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(mw);
      if (wpos.z <= bedThreshold) {
        nearBed.add(find(weld[i]));
      }
    }

    // Build per-triangle floating flag and count floating components.
    const triFloating = new Uint8Array(triCount);
    const seenFloating = new Set();
    for (let t = 0; t < triCount; t++) {
      const a = weld[idx ? idx.getX(t * 3) : t * 3];
      const root = find(a);
      if (!nearBed.has(root)) {
        triFloating[t] = 1;
        seenFloating.add(root);
      }
    }
    childTriangleFloating.set(child.uuid, triFloating);
    totalFloatingComponents += seenFloating.size;

    // Accumulate areas.
    for (let t = 0; t < triCount; t++) {
      const ai = idx ? idx.getX(t * 3)     : t * 3;
      const bi = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
      const ci = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
      p1.set(pos.getX(ai), pos.getY(ai), pos.getZ(ai)).applyMatrix4(mw);
      p2.set(pos.getX(bi), pos.getY(bi), pos.getZ(bi)).applyMatrix4(mw);
      p3.set(pos.getX(ci), pos.getY(ci), pos.getZ(ci)).applyMatrix4(mw);
      edge1.subVectors(p2, p1);
      edge2.subVectors(p3, p1);
      cross.crossVectors(edge1, edge2);
      const area = cross.length() * 0.5;
      if (area <= 0.0001) {
        continue;
      }
      totalArea += area;
      if (triFloating[t]) {
        floatingArea += area;
      }
    }
  });

  return {
    floatingRatio: totalArea > 0 ? floatingArea / totalArea : 0,
    floatingComponentCount: totalFloatingComponents,
    hasFloating: totalFloatingComponents > 0,
    childTriangleFloating
  };
}

function estimateBedContactArea(group) {
  const bedEpsilon = 0.35;
  let contactArea = 0;
  const p1 = new THREE.Vector3();
  const p2 = new THREE.Vector3();
  const p3 = new THREE.Vector3();
  const edge1 = new THREE.Vector3();
  const edge2 = new THREE.Vector3();
  const cross = new THREE.Vector3();

  group.updateMatrixWorld(true);
  group.traverse((child) => {
    if (!child.isMesh || !child.geometry) {
      return;
    }
    const geom = child.geometry;
    const pos = geom.getAttribute("position");
    const idx = geom.index;
    const triCount = idx ? idx.count / 3 : pos.count / 3;
    for (let t = 0; t < triCount; t++) {
      const a = idx ? idx.getX(t * 3)     : t * 3;
      const b = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
      const c = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
      p1.set(pos.getX(a), pos.getY(a), pos.getZ(a)).applyMatrix4(child.matrixWorld);
      p2.set(pos.getX(b), pos.getY(b), pos.getZ(b)).applyMatrix4(child.matrixWorld);
      p3.set(pos.getX(c), pos.getY(c), pos.getZ(c)).applyMatrix4(child.matrixWorld);

      if (Math.max(p1.z, p2.z, p3.z) > bedEpsilon) {
        continue;
      }

      edge1.subVectors(p2, p1);
      edge2.subVectors(p3, p1);
      cross.crossVectors(edge1, edge2);
      const triArea = cross.length() * 0.5;
      if (triArea <= 0.0001) {
        continue;
      }

      const len = cross.length();
      if (cross.z / len > -0.4) {
        continue;
      }

      contactArea += triArea * Math.abs(cross.z / len);
    }
  });

  return contactArea;
}

function computeOverhangScore(group) {
  const bbox = new THREE.Box3().setFromObject(group);
  const floorZ = bbox.min.z;
  const modelHeight = Math.max(8, bbox.max.z - bbox.min.z);
  const baseSupportZ = floorZ + (qualityProfiles[qualityEl.value]?.layerHeightMm || 0.2) * 2.2;

  let totalArea = 0;
  let overhangArea = 0;
  let mediumArea = 0;
  let highArea = 0;

  group.updateMatrixWorld(true);
  const p1 = new THREE.Vector3();
  const p2 = new THREE.Vector3();
  const p3 = new THREE.Vector3();
  const edge1 = new THREE.Vector3();
  const edge2 = new THREE.Vector3();
  const cross = new THREE.Vector3();

  group.traverse((child) => {
    if (!child.isMesh || !child.geometry) {
      return;
    }
    const geom = child.geometry;
    const pos = geom.getAttribute("position");
    const idx = geom.index;
    const triCount = idx ? idx.count / 3 : pos.count / 3;

    for (let t = 0; t < triCount; t++) {
      const a = idx ? idx.getX(t * 3)     : t * 3;
      const b = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
      const c = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
      p1.set(pos.getX(a), pos.getY(a), pos.getZ(a)).applyMatrix4(child.matrixWorld);
      p2.set(pos.getX(b), pos.getY(b), pos.getZ(b)).applyMatrix4(child.matrixWorld);
      p3.set(pos.getX(c), pos.getY(c), pos.getZ(c)).applyMatrix4(child.matrixWorld);

      edge1.subVectors(p2, p1);
      edge2.subVectors(p3, p1);
      cross.crossVectors(edge1, edge2);
      const area = cross.length() * 0.5;
      if (area <= 0.0001) {
        continue;
      }
      totalArea += area;

      const normalZ = cross.z / (cross.length() || 1);
      const cz = (p1.z + p2.z + p3.z) / 3;
      const heightNorm = Math.max(0, Math.min(1, (cz - floorZ) / modelHeight));

      let risk = 0;
      if (cz > baseSupportZ) {
        const angleRisk = Math.max(0, Math.min(1, (-normalZ - 0.50) / 0.50));
        risk = angleRisk * (0.3 + heightNorm * 0.7);
      }

      if (risk > 0.1 && cz > floorZ + 1.2) {
        overhangArea += area * risk;
      }
      if (cz > floorZ + 1.2) {
        if (risk >= 0.7) {
          highArea += area;
        } else if (risk >= 0.45) {
          mediumArea += area;
        }
      }
    }
  });

  return {
    overhangRatio: totalArea > 0 ? overhangArea / totalArea : 0,
    mediumRatio:   totalArea > 0 ? mediumArea   / totalArea : 0,
    highRatio:     totalArea > 0 ? highArea     / totalArea : 0,
  };
}

function alignModelToZAxis(group) {
  group.rotation.set(0, 0, 0);
  group.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(group);
  const size = box.getSize(new THREE.Vector3());

  if (size.x >= size.y && size.x >= size.z) {
    group.rotateY(Math.PI / 2);
  } else if (size.y >= size.x && size.y >= size.z) {
    group.rotateX(-Math.PI / 2);
  }

  group.updateMatrixWorld(true);
}

function updateSupportUi(info) {
  if (!info || info.level === "LOW") {
    supportStatusEl.textContent = "Low / minimal supports";
    overhangWarningEl.classList.add("is-hidden");
  floatingWarningEl.classList.add("is-hidden");
    floatingWarningEl.classList.add("is-hidden");
    riskScoreEl.textContent = "0 / 100";
    riskPraiseEl.classList.remove("is-hidden");
    return;
  }

  if (info.level === "NONE_BY_SLICER") {
    supportStatusEl.textContent = "No support required (from slicer)";
    overhangWarningEl.classList.add("is-hidden");
  floatingWarningEl.classList.add("is-hidden");
    floatingWarningEl.classList.add("is-hidden");
    riskScoreEl.textContent = "0 / 100";
    riskPraiseEl.classList.remove("is-hidden");
    return;
  }

  if (info.level === "MEDIUM") {
    supportStatusEl.textContent = "Medium support likely";
  } else {
    supportStatusEl.textContent = "High support likely";
  }

  if (Number.isFinite(info.mediumRatio) || Number.isFinite(info.highRatio)) {
    const medPct = Math.round((info.mediumRatio || 0) * 100);
    const highPct = Math.round((info.highRatio || 0) * 100);
    overhangWarningEl.textContent =
      "Warning: Overhang risk detected (medium " +
      medPct +
      "%, high " +
      highPct +
      "%). Support is strongly recommended to reduce print-failure risk.";
    overhangWarningEl.classList.remove("is-hidden");
  } else {
    overhangWarningEl.classList.add("is-hidden");
  floatingWarningEl.classList.add("is-hidden");
  }

  if (info.hasFloating && info.floatingComponentCount > 0) {
    const count = info.floatingComponentCount;
    floatingWarningEl.textContent =
      "Warning: " + count + " floating region" + (count > 1 ? "s" : "") +
      " detected (shown in purple). These are fully disconnected from the bed and require support columns from the build plate up.";
    floatingWarningEl.classList.remove("is-hidden");
  } else {
    floatingWarningEl.classList.add("is-hidden");
  }

  const numericScore = Number.isFinite(info.riskScore) ? info.riskScore : 35;
  riskScoreEl.textContent = Math.round(numericScore) + " / 100";
  if (numericScore <= 2) {
    riskPraiseEl.classList.remove("is-hidden");
  } else {
    riskPraiseEl.classList.add("is-hidden");
  }
}

function riskToColor(risk) {
  // Bright brutalist ramp: light-grey -> soft pink -> light red -> signal red.
  // Light values let the lit shading show surface depth; red still flags risk.
  const none = new THREE.Color(0xe6e6e6);
  const low = new THREE.Color(0xf3b9bc);
  const med = new THREE.Color(0xe26b71);
  const high = new THREE.Color(0xc1272d);
  const mixed = new THREE.Color();
  if (risk <= 0.001) {
    return none;
  }
  if (risk < 0.5) {
    mixed.copy(low).lerp(med, risk * 2);
  } else {
    mixed.copy(med).lerp(high, (risk - 0.5) * 2);
  }
  return mixed;
}

// Floating triangles: bright caution yellow so they read distinctly against the red/black risk ramp.
const floatingColor = { r: 0xf5 / 255, g: 0xc5 / 255, b: 0x18 / 255 };

function createOverhangHeatmap(group, floatingData) {
  const overlayGroup = new THREE.Group();
  const bbox = new THREE.Box3().setFromObject(group);
  const floorZ = bbox.min.z;
  const modelHeight = Math.max(8, bbox.max.z - bbox.min.z);
  const baseSupportZ = floorZ + (qualityProfiles[qualityEl.value]?.layerHeightMm || 0.2) * 2.2;

  let totalArea = 0;
  let overhangArea = 0;
  let weightedHeight = 0;
  let weightedRisk = 0;
  let mediumArea = 0;
  let highArea = 0;

  group.updateMatrixWorld(true);

  group.traverse((child) => {
    if (!child.isMesh || !child.geometry) {
      return;
    }

    const geom = child.geometry.index ? child.geometry.toNonIndexed() : child.geometry.clone();
    const pos = geom.getAttribute("position");
    const colors = new Float32Array(pos.count * 3);
    const triFloating = floatingData ? floatingData.childTriangleFloating.get(child.uuid) : null;

    const p1 = new THREE.Vector3();
    const p2 = new THREE.Vector3();
    const p3 = new THREE.Vector3();
    const edge1 = new THREE.Vector3();
    const edge2 = new THREE.Vector3();
    const cross = new THREE.Vector3();

    for (let i = 0; i < pos.count; i += 3) {
      const t = i / 3;
      p1.set(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(child.matrixWorld);
      p2.set(pos.getX(i + 1), pos.getY(i + 1), pos.getZ(i + 1)).applyMatrix4(child.matrixWorld);
      p3.set(pos.getX(i + 2), pos.getY(i + 2), pos.getZ(i + 2)).applyMatrix4(child.matrixWorld);

      edge1.subVectors(p2, p1);
      edge2.subVectors(p3, p1);
      cross.crossVectors(edge1, edge2);
      const area = cross.length() * 0.5;
      if (area <= 0.0001) {
        continue;
      }
      totalArea += area;

      const normal = cross.clone().normalize();
      const centroid = new THREE.Vector3().add(p1).add(p2).add(p3).multiplyScalar(1 / 3);
      const heightNorm = Math.max(0, Math.min(1, (centroid.z - floorZ) / modelHeight));

      let risk = 0;
      if (centroid.z > baseSupportZ) {
        const angleRisk = Math.max(0, Math.min(1, (-normal.z - 0.50) / 0.50));
        risk = angleRisk * (0.3 + heightNorm * 0.7);
      }

      // Floating triangles count as full risk for stats regardless of angle.
      const isFloating = triFloating ? triFloating[t] === 1 : false;
      const effectiveRisk = isFloating ? Math.max(risk, 1.0) : risk;

      if (effectiveRisk > 0.1 && centroid.z > floorZ + 1.2) {
        overhangArea += area * effectiveRisk;
        weightedHeight += centroid.z * area * effectiveRisk;
        weightedRisk += effectiveRisk * area;
      }

      if (centroid.z > floorZ + 1.2) {
        if (effectiveRisk >= 0.7) {
          highArea += area;
        } else if (effectiveRisk >= 0.45) {
          mediumArea += area;
        }
      }

      // Floating triangles get a distinct purple color; others use the normal risk gradient.
      const color = isFloating ? floatingColor : riskToColor(risk);
      for (let v = 0; v < 3; v += 1) {
        const vi = (i + v) * 3;
        colors[vi]     = color.r;
        colors[vi + 1] = color.g;
        colors[vi + 2] = color.b;
      }
    }

    geom.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    const overlayMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.78,
      metalness: 0.02,
      roughness: 0.7,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1
    });
    const overlayMesh = new THREE.Mesh(geom, overlayMat);
    overlayMesh.matrixAutoUpdate = false;
    overlayMesh.matrix.copy(child.matrixWorld);
    overlayMesh.renderOrder = 4;
    overlayGroup.add(overlayMesh);
  });

  const avgRisk = overhangArea > 0 ? weightedRisk / overhangArea : 0;
  const avgHeight = overhangArea > 0 ? weightedHeight / overhangArea : 0;
  const rawSupportVolumeMm3 = overhangArea * avgHeight * (0.07 + avgRisk * 0.08);
  const printableSupportVolumeMm3 = rawSupportVolumeMm3 * 0.3;
  const supportGrams = (printableSupportVolumeMm3 / 1000) * materialProfile.densityGramPerCm3;
  const ratio = totalArea > 0 ? overhangArea / totalArea : 0;
  const mediumRatio = totalArea > 0 ? mediumArea / totalArea : 0;
  const highRatio = totalArea > 0 ? highArea / totalArea : 0;

  return {
    preview: overlayGroup.children.length > 0 ? overlayGroup : null,
    overhangAreaRatio: ratio,
    supportGrams,
    mediumRatio,
    highRatio
  };
}

function analyzeSupportNeed(group) {
  const floating = detectFloatingRegions(group);
  const heatmap = createOverhangHeatmap(group, floating);
  const ratio = heatmap.overhangAreaRatio;
  const supportGrams = heatmap.supportGrams;
  const mediumRatio = heatmap.mediumRatio || 0;
  const highRatio = heatmap.highRatio || 0;

  let level = "LOW";
  const needsSupportByRisk = highRatio >= 0.01 || mediumRatio >= 0.03;

  if (needsSupportByRisk || ratio > 0.11 || supportGrams > 4.5 || floating.hasFloating) {
    level = "MEDIUM";
  }
  if (highRatio >= 0.03 || ratio > 0.2 || supportGrams > 9 || floating.floatingRatio > 0.05 || floating.floatingComponentCount >= 2) {
    level = "HIGH";
  }

  const floatingPenalty = floating.floatingRatio * 100 * 3.5 + floating.floatingComponentCount * 5;
  const riskScore = Math.min(
    100,
    Math.round(
      highRatio * 100 * 2.8 +
      mediumRatio * 100 * 1.2 +
      ratio * 100 * 0.8 +
      floatingPenalty
    )
  );

  const supportCostTHB = level === "LOW" ? 0 : supportGrams * materialProfile.pricePerGramTHB + (level === "HIGH" ? 45 : 25);

  return {
    level,
    supportCostTHB,
    supportGrams,
    overhangRatio: ratio,
    preview: heatmap.preview,
    mediumRatio,
    highRatio,
    riskScore,
    floatingComponentCount: floating.floatingComponentCount,
    hasFloating: floating.hasFloating
  };
}

function computeGeometryMetrics(geometry) {
  const geom = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  geom.computeBoundingBox();
  const bbox = geom.boundingBox;
  const dims = {
    x: bbox.max.x - bbox.min.x,
    y: bbox.max.y - bbox.min.y,
    z: bbox.max.z - bbox.min.z
  };

  const pos = geom.getAttribute("position");
  let volume = 0;
  for (let i = 0; i < pos.count; i += 3) {
    const p1 = new THREE.Vector3(pos.getX(i), pos.getY(i), pos.getZ(i));
    const p2 = new THREE.Vector3(pos.getX(i + 1), pos.getY(i + 1), pos.getZ(i + 1));
    const p3 = new THREE.Vector3(pos.getX(i + 2), pos.getY(i + 2), pos.getZ(i + 2));
    volume += p1.dot(p2.cross(p3)) / 6;
  }

  geom.dispose();
  return {
    triangles: Math.floor(pos.count / 3),
    volumeMm3: Math.abs(volume),
    dimsMm: dims
  };
}

function mergeMetrics(metricList) {
  if (metricList.length === 0) {
    return null;
  }
  return metricList.reduce(
    (acc, item) => ({
      triangles: acc.triangles + item.triangles,
      volumeMm3: acc.volumeMm3 + item.volumeMm3,
      dimsMm: {
        x: Math.max(acc.dimsMm.x, item.dimsMm.x),
        y: Math.max(acc.dimsMm.y, item.dimsMm.y),
        z: Math.max(acc.dimsMm.z, item.dimsMm.z)
      }
    }),
    { triangles: 0, volumeMm3: 0, dimsMm: { x: 0, y: 0, z: 0 } }
  );
}

function updateMetricsUI(fileName, metrics) {
  modelNameEl.textContent = fileName;
  modelTrianglesEl.textContent = metrics.triangles.toLocaleString();
  modelDimsEl.textContent =
    metrics.dimsMm.x.toFixed(1) + " x " + metrics.dimsMm.y.toFixed(1) + " x " + metrics.dimsMm.z.toFixed(1) + " mm";
  checkAndTriggerLargeModelManualReview(metrics);
}

function updateDisplayedDimsFromCurrentModel() {
  if (!currentModelGroup) {
    return;
  }
  const box = new THREE.Box3().setFromObject(currentModelGroup);
  const size = box.getSize(new THREE.Vector3());
  modelDimsEl.textContent = size.x.toFixed(1) + " x " + size.y.toFixed(1) + " x " + size.z.toFixed(1) + " mm";
  updateBoundsHelper();
  updateDimensionHelper();
  drawInfillPreview();
}

function applySupportInfoToScene(group) {
  clearSupportPreview();
  currentSupportInfo = analyzeSupportNeed(group);
  updateSupportUi(currentSupportInfo);
  if (currentSupportInfo.preview) {
    currentSupportPreview = currentSupportInfo.preview;
    scene.add(currentSupportPreview);
    syncHeatmapVisibility();
  }
}

async function autoOrientCurrentModelFlat() {
  if (!threeReady || !currentModelGroup) {
    setStatus("Upload STL/OBJ before using auto orient.", true);
    return;
  }
  if (slicerEstimate) {
    setStatus("Auto orient is available for STL/OBJ preview models only.", true);
    return;
  }

  const baseQuaternion = currentModelGroup.quaternion.clone();
  const basePosition = currentModelGroup.position.clone();
  const worldUp = new THREE.Vector3(0, 0, 1);
  const upCandidates = [
    new THREE.Vector3(0, 0, 1),
    new THREE.Vector3(0, 0, -1),
    new THREE.Vector3(1, 0, 0),
    new THREE.Vector3(-1, 0, 0),
    new THREE.Vector3(0, 1, 0),
    new THREE.Vector3(0, -1, 0)
  ];

  // Extend with face-normal-derived candidates to catch non-axis-aligned flat faces.
  // For a face with world-space outward normal N, placing it on the bed requires
  // rotating the model so N points down — equivalent to "up = -N".
  const faceNormals = extractUniqueFaceNormals(currentModelGroup, 60);
  faceNormals.forEach((n) => {
    const up = n.clone().negate();
    const alreadyCovered = upCandidates.some((existing) => Math.abs(existing.dot(up)) > 0.98);
    if (!alreadyCovered) {
      upCandidates.push(up);
    }
  });

  const candidateQuaternions = [];
  upCandidates.forEach((up) => {
    const qUp = new THREE.Quaternion().setFromUnitVectors(worldUp, up);
    for (let i = 0; i < 4; i += 1) {
      const qYaw = new THREE.Quaternion().setFromAxisAngle(up, i * (Math.PI / 2));
      const q = qYaw.clone().multiply(qUp);
      const duplicate = candidateQuaternions.some((existing) => Math.abs(existing.dot(q)) > 0.9999);
      if (!duplicate) {
        candidateQuaternions.push(q);
      }
    }
  });

  const evaluatedCandidates = [];

  setLoadingState(true);
  setStatus("Auto orient in progress: analyzing flat faces...");
  autoOrientBtnEl.disabled = true;

  try {
    for (let idx = 0; idx < candidateQuaternions.length; idx += 1) {
      const candidateQ = candidateQuaternions[idx];
      currentModelGroup.quaternion.copy(baseQuaternion).multiply(candidateQ);
      currentModelGroup.position.copy(basePosition);
      currentModelGroup.updateMatrixWorld(true);

      recenterCurrentGroupOnBed(currentModelGroup);
      const box = new THREE.Box3().setFromObject(currentModelGroup);
      const size = box.getSize(new THREE.Vector3());
      const contactArea = estimateBedContactArea(currentModelGroup);
      const overhang = computeOverhangScore(currentModelGroup);

      const riskScore = (overhang.highRatio || 0) * 2.2 + (overhang.mediumRatio || 0) * 1.15 + (overhang.overhangRatio || 0) * 0.4;
      const heightPenalty = size.z;

      evaluatedCandidates.push({
        contactArea,
        riskScore,
        heightPenalty,
        quaternion: currentModelGroup.quaternion.clone(),
        position: currentModelGroup.position.clone()
      });

      if (idx === 0 || (idx + 1) % 4 === 0 || idx === candidateQuaternions.length - 1) {
        const percent = Math.round(((idx + 1) / candidateQuaternions.length) * 100);
        setStatus("Auto orient in progress: checking stable flat positions (" + percent + "%)");
        await nextFrame();
      }
    }
  } finally {
    setLoadingState(false);
    autoOrientBtnEl.disabled = false;
  }

  let bestCandidate = null;
  if (evaluatedCandidates.length > 0) {
    const bestContactArea = Math.max(...evaluatedCandidates.map((c) => c.contactArea));
    const maxRisk = Math.max(...evaluatedCandidates.map((c) => c.riskScore), 0.0001);
    const maxHeight = Math.max(...evaluatedCandidates.map((c) => c.heightPenalty), 0.0001);

    // Keep stable prints: allow only poses that retain most bed contact.
    const stablePool = evaluatedCandidates.filter((c) => c.contactArea >= bestContactArea * 0.82);
    const scoringPool = stablePool.length > 0 ? stablePool : evaluatedCandidates;

    let bestUtility = Number.NEGATIVE_INFINITY;
    scoringPool.forEach((candidate) => {
      const contactNorm = Math.max(0, Math.min(1, candidate.contactArea / Math.max(bestContactArea, 0.0001)));
      const riskNorm = Math.max(0, Math.min(1, candidate.riskScore / maxRisk));
      const heightNorm = Math.max(0, Math.min(1, candidate.heightPenalty / maxHeight));

      // Multi-objective score:
      // 1) keep high bed contact, 2) reduce overhang risk, 3) prefer shorter (more stable) Z when close.
      const utility = contactNorm * 0.55 + (1 - riskNorm) * 0.35 + (1 - heightNorm) * 0.1;

      if (utility > bestUtility) {
        bestUtility = utility;
        bestCandidate = candidate;
      }
    });
  }

  if (!bestCandidate) {
    currentModelGroup.quaternion.copy(baseQuaternion);
    currentModelGroup.position.copy(basePosition);
    currentModelGroup.updateMatrixWorld(true);
    setStatus("Auto orient could not determine a better flat pose.", true);
    return;
  }

  currentModelGroup.quaternion.copy(bestCandidate.quaternion);
  currentModelGroup.position.copy(bestCandidate.position);
  currentModelGroup.updateMatrixWorld(true);
  recenterCurrentGroupOnBed(currentModelGroup);
  fitCameraToGroup(currentModelGroup);

  applySupportInfoToScene(currentModelGroup);
  updateDisplayedDimsFromCurrentModel();
  updateEstimate();
  autoOrientBadgeEl.classList.remove("is-hidden");
  setStatus("Auto oriented for stable bed contact with lower overhang risk.");
}

function clearCurrentFile() {
  if (threeReady) {
    resetModel();
  } else {
    currentSupportInfo = null;
    supportStatusEl.textContent = "-";
    overhangWarningEl.classList.add("is-hidden");
  floatingWarningEl.classList.add("is-hidden");
    drawInfillPreview();
  }

  currentMetrics = null;
  slicerEstimate = null;
  modelNameEl.textContent = "-";
  modelDimsEl.textContent = "-";
  modelTrianglesEl.textContent = "-";
  riskScoreEl.textContent = "-";
  riskPraiseEl.classList.add("is-hidden");
  hasShownLargeModelModal = false;
  autoOrientBadgeEl.classList.add("is-hidden");
  setManualReviewModalVisible(false);
  fileInput.value = "";
  setLoadingState(false);
  showDropZone();
  setStatus("No file selected yet.");
  updateEstimate();
}

function tryParseJson(text) {
  try {
    return JSON.parse(text);
  } catch (_error) {
    return null;
  }
}

function pickClosestQualityByLayer(layerHeightMm) {
  if (!Number.isFinite(layerHeightMm)) {
    return;
  }

  const candidates = [
    { id: "DRAFT", layer: 0.24 },
    { id: "STANDARD", layer: 0.2 },
    { id: "FINE", layer: 0.16 }
  ];

  candidates.sort((a, b) => Math.abs(a.layer - layerHeightMm) - Math.abs(b.layer - layerHeightMm));
  qualityEl.value = candidates[0].id;
}

function applySlicerContext(context) {
  if (!context) {
    return;
  }

  if (Number.isFinite(context.layerHeightMm)) {
    pickClosestQualityByLayer(context.layerHeightMm);
  }

  if (Number.isFinite(context.infillPercent)) {
    const clampedInfill = Math.max(0, Math.min(100, Math.round(context.infillPercent / 5) * 5));
    infillEl.value = String(clampedInfill);
    infillValueEl.textContent = clampedInfill + "%";
    updateInfillGuidance();
  }
}

async function ensureJsZipLoaded() {
  if (JSZipLib) {
    return JSZipLib;
  }

  const jszipModule = await import("https://esm.sh/jszip@3.10.1");
  JSZipLib = jszipModule.default || jszipModule;
  return JSZipLib;
}

async function ensureJsPdfLoaded() {
  if (JsPdfLib) {
    return JsPdfLib;
  }
  const jspdfModule = await import("https://esm.sh/jspdf@2.5.1");
  JsPdfLib = jspdfModule;
  return JsPdfLib;
}

function getEstimateRowValues() {
  return {
    materialUse: estMaterialUseEl.textContent || "-",
    printTime: estPrintTimeEl.textContent || "-",
    materialCost: estMaterialCostEl.textContent || "-",
    handlingFee: estHandlingFeeEl.textContent || "-",
    subtotal: estSubtotalEl.textContent || "-"
  };
}

async function exportEstimatePdf() {
  if (!currentMetrics && !slicerEstimate) {
    setStatus("Upload a model first before exporting estimate PDF.", true);
    return;
  }

  try {
    const jsPdfModule = await ensureJsPdfLoaded();
    const JsPDF = jsPdfModule.jsPDF;
    const doc = new JsPDF({ unit: "mm", format: "a4" });

    const now = new Date();
    const estimate = getEstimateRowValues();
    const thb = (str) => String(str || "-").replace(/฿/g, "THB ");

    // ── Brutalist palette (RGB) ─────────────────────────────────────
    const INK = [26, 26, 26];
    const RED = [193, 39, 45];
    const RED_DARK = [158, 4, 24];
    const WHITE = [255, 255, 255];
    const SURFACE = [249, 249, 249];
    const TINT = [240, 239, 239];
    const SOFT = [90, 90, 90];

    const setFill = (rgb) => doc.setFillColor(rgb[0], rgb[1], rgb[2]);
    const setText = (rgb) => doc.setTextColor(rgb[0], rgb[1], rgb[2]);
    const setDraw = (rgb) => doc.setDrawColor(rgb[0], rgb[1], rgb[2]);
    const setFont = (family, style) => doc.setFont(family, style);

    const M = 14;          // left margin
    const PW = 210;        // page width
    const PH = 297;        // page height
    const RW = PW - M - M; // usable width
    const VCOL = 78;       // x where values start (wider label gutter)
    const STEP = 7;        // row height

    // ── Page background (off-white) ─────────────────────────────────
    setFill(SURFACE);
    doc.rect(0, 0, PW, PH, "F");

    // ── Top app bar (ink) with signal-red accent stripe ─────────────
    setFill(INK);
    doc.rect(0, 0, PW, 22, "F");
    setFill(RED);
    doc.rect(0, 22, PW, 1.6, "F");

    setFont("helvetica", "bold");
    setText(RED);
    doc.setFontSize(18);
    doc.text("BHEESHUT", M, 13);
    setText(WHITE);
    doc.text("_STUDIO", M + doc.getTextWidth("BHEESHUT"), 13);

    setText(WHITE);
    doc.setFontSize(8);
    doc.text("// 3D PRICE CHECK  //  THB", M, 19);

    setText(WHITE);
    doc.setFontSize(8);
    doc.text(now.toLocaleDateString().toUpperCase(), PW - M, 13, { align: "right" });
    setText(RED);
    doc.setFontSize(7.5);
    doc.text("INITIAL_ESTIMATE // NOT_FINAL", PW - M, 19, { align: "right" });

    // ── Brutalist hard-shadow block (drawn behind a white card) ─────
    const hardBlock = (x, y, w, h, fill) => {
      setFill(INK);
      doc.rect(x + 1.4, y + 1.4, w, h, "F"); // shadow
      setFill(fill || WHITE);
      doc.rect(x, y, w, h, "F");
      setDraw(INK);
      doc.setLineWidth(0.7);
      doc.rect(x, y, w, h);
    };

    // ── Section header bar (black with white uppercase title) ───────
    const sectionBar = (title, y, w) => {
      const width = w || RW;
      setFill(INK);
      doc.rect(M, y, width, 7, "F");
      setFill(RED);
      doc.rect(M, y, 2.5, 7, "F");
      setFont("helvetica", "bold");
      setText(WHITE);
      doc.setFontSize(9);
      doc.text(title, M + 5, y + 4.7);
      return y + 7 + 5; // 5mm clearance so first row text doesn't touch the bar
    };

    // ── Model snapshot (right side, hard-shadow framed) ─────────────
    const IMG_X = 132;
    const IMG_Y = 30;
    const IMG_W = 64;
    const IMG_H = 52;
    let hasSnapshot = false;

    hardBlock(IMG_X, IMG_Y, IMG_W, IMG_H, WHITE);

    if (threeReady && currentModelGroup && renderer) {
      try {
        renderer.render(scene, camera);
        const dataUrl = renderer.domElement.toDataURL("image/jpeg", 0.9);
        doc.addImage(dataUrl, "JPEG", IMG_X + 1, IMG_Y + 1, IMG_W - 2, IMG_H - 2);
        hasSnapshot = true;
      } catch (_e) { /* snapshot unavailable */ }
    }

    if (!hasSnapshot) {
      setFill(TINT);
      doc.rect(IMG_X + 1, IMG_Y + 1, IMG_W - 2, IMG_H - 2, "F");
      setText(SOFT);
      setFont("helvetica", "bold");
      doc.setFontSize(9);
      doc.text("NO_3D_PREVIEW", IMG_X + IMG_W / 2, IMG_Y + IMG_H / 2 - 2, { align: "center" });
      doc.setFontSize(7.5);
      doc.text("(G-CODE / 3MF INPUT)", IMG_X + IMG_W / 2, IMG_Y + IMG_H / 2 + 4, { align: "center" });
    }

    setText(INK);
    setFont("helvetica", "bold");
    doc.setFontSize(6.5);
    doc.text("// ORIENTATION_AT_EXPORT", IMG_X + IMG_W, IMG_Y + IMG_H + 4.5, { align: "right" });

    // ── Row helpers (uppercase brutalist) ───────────────────────────
    // Label and value sit on separate baselines so the larger value font
    // can never visually clash with the smaller label.
    const rowNarrow = (label, value, y) => {
      setFont("helvetica", "bold");
      setText(SOFT);
      doc.setFontSize(7);
      doc.text(String(label).toUpperCase(), M + 2, y - 1);
      setFont("helvetica", "bold");
      setText(INK);
      doc.setFontSize(9);
      const maxW = IMG_X - VCOL - 4;
      const lines = doc.splitTextToSize(String(value || "-"), maxW);
      doc.text(lines[0], VCOL, y);
      setDraw(INK);
      doc.setLineWidth(0.15);
      doc.line(M + 2, y + 2, IMG_X - 4, y + 2);
    };

    const rowFull = (label, value, y, accent = false) => {
      setFont("helvetica", "bold");
      setText(SOFT);
      doc.setFontSize(7);
      doc.text(String(label).toUpperCase(), M + 2, y - 1);
      setFont("helvetica", "bold");
      setText(accent ? RED_DARK : INK);
      doc.setFontSize(9);
      const lines = doc.splitTextToSize(String(value || "-"), PW - VCOL - M - 2);
      doc.text(lines[0], VCOL, y);
      setDraw(INK);
      doc.setLineWidth(0.15);
      doc.line(M + 2, y + 2, PW - M - 2, y + 2);
    };

    // ── CLIENT section ───────────────────────────────────────────────
    let y = 30;
    y = sectionBar("CLIENT_INFO", y, IMG_X - M - 4);
    rowNarrow("Client Name", clientNameEl.value.trim() || "-", y);  y += STEP;
    rowNarrow("Contact",     clientContactEl.value.trim() || "-", y); y += STEP;

    y += 2;
    y = sectionBar("MODEL_DETAILS", y, IMG_X - M - 4);
    rowNarrow("File",          modelNameEl.textContent || "-", y);       y += STEP;
    rowNarrow("Dimensions",    modelDimsEl.textContent || "-", y);       y += STEP;
    rowNarrow("Triangles",     modelTrianglesEl.textContent || "-", y);  y += STEP;
    const oriented = !autoOrientBadgeEl.classList.contains("is-hidden");
    rowNarrow("Auto-Oriented", oriented ? "YES" : "NO", y);              y += STEP;
    rowNarrow("Risk Score",    riskScoreEl.textContent || "-", y);       y += STEP;
    rowNarrow("Support Check", supportStatusEl.textContent || "-", y);   y += STEP;

    const floatingVisible = !floatingWarningEl.classList.contains("is-hidden");
    if (floatingVisible) {
      rowNarrow("Floating Regions", floatingWarningEl.textContent.replace("Warning: ", ""), y);
      y += STEP;
    }

    // ── Below the image: full-width sections ────────────────────────
    y = Math.max(y + 8, IMG_Y + IMG_H + 18);

    y = sectionBar("PRINT_SETTINGS", y);
    rowFull("Material",           "PETG (Shop Standard)", y);                              y += STEP;
    rowFull("Print Quality",      qualityEl.options[qualityEl.selectedIndex].text, y);     y += STEP;
    rowFull("Infill",             infillEl.value + "%", y);                                y += STEP;
    rowFull("Quantity",           quantityEl.value || "1", y);                             y += STEP;
    rowFull("Manual Review",      manualComplexityEl.checked ? "YES — CONSULTATION REQUIRED" : "NO", y); y += STEP;
    rowFull("Support Structures", printWithSupportEl.checked ? "ON (TREE SUPPORT)" : "OFF (CLIENT REQUESTED)", y); y += STEP;

    y += 6;

    y = sectionBar("PRICING_ESTIMATE", y);
    rowFull("Estimated Material Use", estimate.materialUse, y);                  y += STEP;
    rowFull("Estimated Print Time",   estimate.printTime, y);                    y += STEP;
    rowFull("Material Cost",          thb(estimate.materialCost), y, true);      y += STEP;
    rowFull("File Handling Fee",      thb(estimate.handlingFee), y, true);       y += STEP;
    rowFull("Support Add-on",         thb(estSupportAddonEl.textContent), y, true); y += STEP;

    // ── Subtotal: solid black bar with white uppercase ──────────────
    // Taller bar (16mm) so the larger value font cannot collide with the label.
    y += 4;
    const SUB_H = 16;
    setFill(INK);
    doc.rect(M + 1.6, y + 1.6, RW, SUB_H, "F"); // hard shadow
    setFill(INK);
    doc.rect(M, y, RW, SUB_H, "F");
    setFill(RED);
    doc.rect(M, y, 4, SUB_H, "F");
    setFont("helvetica", "bold");
    setText(WHITE);
    doc.setFontSize(10);
    doc.text("ESTIMATED_SUBTOTAL", M + 8, y + 10);
    doc.setFontSize(14);
    doc.text(thb(estimate.subtotal).toUpperCase(), PW - M - 5, y + 10.5, { align: "right" });
    y += SUB_H + 6;

    // ── Disclaimer block (red left bar + uppercase title + body) ────
    const DISC_H = 22;
    setFill(TINT);
    doc.rect(M, y, RW, DISC_H, "F");
    setFill(RED);
    doc.rect(M, y, 2, DISC_H, "F");
    setDraw(INK);
    doc.setLineWidth(0.4);
    doc.rect(M, y, RW, DISC_H);
    setFont("helvetica", "bold");
    setText(INK);
    doc.setFontSize(7);
    doc.text("// DISCLAIMER", M + 5, y + 5);
    setFont("helvetica", "normal");
    setText(SOFT);
    doc.setFontSize(7.5);
    const disclaimer =
      "This is an automatic estimate for planning purposes only. Final pricing may change after model " +
      "validation, print orientation, support requirements, post-processing, and production queue review.";
    let dy = y + 10;
    doc.splitTextToSize(disclaimer, RW - 10).forEach((line) => {
      doc.text(line, M + 5, dy);
      dy += 3.8;
    });
    y += DISC_H + 4;

    // ── Combined SEND + CONTACT block (anchored above footer) ───────
    // Pinned to bottom so it can never collide with flowing content.
    const BLOCK_H = 30;
    const BLOCK_Y = PH - 12 - BLOCK_H - 2; // 2mm gap above footer

    // Hard shadow
    setFill(INK);
    doc.rect(M + 1.4, BLOCK_Y + 1.4, RW, BLOCK_H, "F");

    // Top half — red SEND callout
    const SEND_H = 14;
    setFill(RED);
    doc.rect(M, BLOCK_Y, RW, SEND_H, "F");
    setFont("helvetica", "bold");
    setText(WHITE);
    doc.setFontSize(10.5);
    doc.text("// SEND THIS PDF VIA INSTAGRAM_DM", M + 5, BLOCK_Y + 6);
    doc.setFontSize(12);
    doc.text("@BHEESHUT", PW - M - 5, BLOCK_Y + 6.5, { align: "right" });
    setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.text("Open Instagram, search @bheeshut, attach this PDF in DM to receive your final quote.",
      M + 5, BLOCK_Y + 11);

    // Bottom half — white contact strip
    const CONTACT_Y = BLOCK_Y + SEND_H;
    const CONTACT_H = BLOCK_H - SEND_H;
    setFill(WHITE);
    doc.rect(M, CONTACT_Y, RW, CONTACT_H, "F");
    setFill(INK);
    doc.rect(M, CONTACT_Y, 26, CONTACT_H, "F");
    setFont("helvetica", "bold");
    setText(WHITE);
    doc.setFontSize(8);
    doc.text("CONTACT_//", M + 3, CONTACT_Y + 9.5);

    setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    const cx = M + 30;
    const cy1 = CONTACT_Y + 6;
    const cy2 = CONTACT_Y + 12.5;

    setText(RED); doc.text("IG:", cx, cy1);
    setText(INK); doc.textWithLink(" @bheeshut", cx + 5, cy1,
      { url: "https://www.instagram.com/bheeshut" });

    setText(RED); doc.text("YT:", cx + 50, cy1);
    setText(INK); doc.textWithLink(" @Bheeshutstudio", cx + 55, cy1,
      { url: "https://www.youtube.com/@Bheeshutstudio" });

    setText(RED); doc.text("MW:", cx, cy2);
    setText(INK); doc.textWithLink(" makerworld.com/en/@bheeshut_studio", cx + 6, cy2,
      { url: "https://makerworld.com/en/@bheeshut_studio" });

    // Outer border on the whole block
    setDraw(INK);
    doc.setLineWidth(0.7);
    doc.rect(M, BLOCK_Y, RW, BLOCK_H);

    // ── Footer bar ──────────────────────────────────────────────────
    setFill(INK);
    doc.rect(0, PH - 12, PW, 12, "F");
    setFill(RED);
    doc.rect(0, PH - 12, PW, 1.2, "F");
    setFont("helvetica", "bold");
    setText(WHITE);
    doc.setFontSize(7.5);
    doc.text("BHEESHUT_STUDIO  //  SEND_PDF_VIA_IG_DM_@BHEESHUT", M, PH - 5);
    doc.text("PAGE_01 // " + now.getFullYear(), PW - M, PH - 5, { align: "right" });

    const safeFileName = (modelNameEl.textContent || "estimate")
      .replace(/[^\w\-]+/g, "_")
      .replace(/^_+|_+$/g, "");
    doc.save("Bheetshut_Estimate_" + safeFileName + ".pdf");
    setStatus("Estimate PDF exported successfully.");
  } catch (error) {
    console.error(error);
    setStatus("Failed to export PDF. Please try again.", true);
  }
}

async function parse3mfMetadataFromBuffer(buffer) {
  const JSZip = await ensureJsZipLoaded();
  const zip = await JSZip.loadAsync(buffer);
  const context = {};

  const readTextIfExists = async (path) => {
    const file = zip.file(path);
    return file ? file.async("text") : null;
  };

  const sliceInfoText = await readTextIfExists("Metadata/slice_info.config");
  const projectSettingsText = await readTextIfExists("Metadata/project_settings.config");
  const plateJsonText = await readTextIfExists("Metadata/plate_1.json");

  let predictionSeconds = null;
  let usedGrams = null;

  if (sliceInfoText) {
    const xml = new DOMParser().parseFromString(sliceInfoText, "text/xml");
    xml.querySelectorAll("metadata").forEach((node) => {
      const key = node.getAttribute("key");
      const value = node.getAttribute("value");
      if (!value) {
        return;
      }
      if (key === "prediction") {
        predictionSeconds = Number(value);
      }
      if (key === "weight") {
        usedGrams = Number(value);
      }
      if (key === "support_used") {
        context.supportUsed = String(value).toLowerCase() === "true";
      }
    });

    if (!Number.isFinite(usedGrams)) {
      const filamentNode = xml.querySelector("filament[used_g]");
      if (filamentNode) {
        usedGrams = Number(filamentNode.getAttribute("used_g"));
      }
    }
  }

  if (projectSettingsText) {
    const settings = tryParseJson(projectSettingsText);
    if (settings) {
      if (settings.printer_model) {
        context.printerModel = String(settings.printer_model);
      }
      if (settings.layer_height) {
        context.layerHeightMm = Number(settings.layer_height);
      }
      if (settings.sparse_infill_density) {
        context.infillPercent = Number(String(settings.sparse_infill_density).replace("%", ""));
      }
    }
  }

  if (plateJsonText) {
    const plate = tryParseJson(plateJsonText);
    if (plate && Array.isArray(plate.bbox_objects) && plate.bbox_objects.length > 0) {
      const layerFromPlate = Number(plate.bbox_objects[0].layer_height);
      if (Number.isFinite(layerFromPlate) && !Number.isFinite(context.layerHeightMm)) {
        context.layerHeightMm = layerFromPlate;
      }
    }
  }

  if (Number.isFinite(predictionSeconds) && Number.isFinite(usedGrams)) {
    return {
      estimate: {
        printHours: predictionSeconds / 3600,
        materialGrams: usedGrams
      },
      context
    };
  }

  return { estimate: null, context };
}

function applyFallbackEstimateFromFile(file) {
  slicerEstimate = null;
  currentSupportInfo = null;
  supportStatusEl.textContent = "Unknown until mesh analysis";
  overhangWarningEl.classList.add("is-hidden");
  floatingWarningEl.classList.add("is-hidden");
  const fallbackVolume = Math.max(1200, file.size * 1.9);
  const fallbackTriangles = Math.max(800, Math.floor(file.size / 42));
  const dimensionHint = Math.max(20, Math.min(240, Math.cbrt(fallbackVolume) * 1.8));

  currentMetrics = {
    triangles: fallbackTriangles,
    volumeMm3: fallbackVolume,
    dimsMm: { x: dimensionHint, y: dimensionHint, z: dimensionHint }
  };

  updateMetricsUI(file.name, currentMetrics);
  updateEstimate();
  showLoadedPane(file.name);
}

function handleStlFile(file, buffer) {
  slicerEstimate = null;
  const geometry = stlLoader.parse(buffer);
  geometry.computeVertexNormals();

  const mesh = new THREE.Mesh(
    geometry,
    new THREE.MeshStandardMaterial({ color: 0xb8b8b8, metalness: 0.05, roughness: 0.65 })
  );
  const group = new THREE.Group();
  group.add(mesh);
  alignModelToZAxis(group);
  setupModelInScene(group);
  applySupportInfoToScene(group);

  currentMetrics = computeGeometryMetrics(geometry);
  updateMetricsUI(file.name, currentMetrics);
  updateEstimate();
  return true;
}

function handleObjFile(file, text) {
  slicerEstimate = null;
  const obj = objLoader.parse(text);
  const metrics = [];

  obj.traverse((child) => {
    if (child.isMesh && child.geometry) {
      child.material = new THREE.MeshStandardMaterial({ color: 0xb8b8b8, metalness: 0.05, roughness: 0.65 });
      metrics.push(computeGeometryMetrics(child.geometry));
    }
  });

  alignModelToZAxis(obj);
  setupModelInScene(obj);
  applySupportInfoToScene(obj);
  currentMetrics = mergeMetrics(metrics);
  if (!currentMetrics) {
    setStatus("OBJ loaded but no mesh was detected.", true);
    return false;
  }

  updateMetricsUI(file.name, currentMetrics);
  updateEstimate();
  return true;
}

function parseSlicerEstimateFromGcode(text) {
  let seconds = null;
  let grams = null;

  const timeHms = text.match(/estimated printing time.*?=\s*(\d+)\s*h\s*(\d+)\s*m(?:\s*(\d+)\s*s)?/i);
  if (timeHms) {
    seconds = Number(timeHms[1]) * 3600 + Number(timeHms[2]) * 60 + Number(timeHms[3] || 0);
  }

  if (seconds === null) {
    const timeMs = text.match(/estimated printing time.*?=\s*(\d+)\s*m(?:\s*(\d+)\s*s)?/i);
    if (timeMs) {
      seconds = Number(timeMs[1]) * 60 + Number(timeMs[2] || 0);
    }
  }

  if (seconds === null) {
    const timeSec = text.match(/;TIME:(\d+)/i);
    if (timeSec) {
      seconds = Number(timeSec[1]);
    }
  }

  const gramsMatch = text.match(/filament used\s*\[g\]\s*=\s*([\d.]+)/i);
  if (gramsMatch) {
    grams = Number(gramsMatch[1]);
  }

  if (grams === null) {
    const mmMatch = text.match(/filament used\s*\[mm\]\s*=\s*([\d.]+)/i);
    if (mmMatch) {
      const lengthMm = Number(mmMatch[1]);
      const radiusMm = 1.75 / 2;
      const volumeMm3 = Math.PI * radiusMm * radiusMm * lengthMm;
      grams = (volumeMm3 / 1000) * materialProfile.densityGramPerCm3;
    }
  }

  if (!seconds || !grams) {
    return null;
  }

  return {
    printHours: seconds / 3600,
    materialGrams: grams
  };
}

function handleGcodeFile(file, text) {
  const parsed = parseSlicerEstimateFromGcode(text);
  if (!parsed) {
    applyFallbackEstimateFromFile(file);
    setStatus("G-code loaded, but slicer time/material metadata was not found. Showing fallback estimate.", true);
    return false;
  }

  if (threeReady) {
    resetModel();
  }
  slicerEstimate = parsed;
  currentSupportInfo = null;
  supportStatusEl.textContent = "Unknown (slicer stats only)";
  overhangWarningEl.classList.add("is-hidden");
  floatingWarningEl.classList.add("is-hidden");
  const estimatedVolumeMm3 = (parsed.materialGrams / materialProfile.densityGramPerCm3) * 1000;
  const syntheticDim = Math.max(25, Math.min(220, Math.cbrt(estimatedVolumeMm3) * 1.7));
  currentMetrics = {
    triangles: 0,
    volumeMm3: estimatedVolumeMm3,
    dimsMm: { x: syntheticDim, y: syntheticDim, z: syntheticDim }
  };

  updateMetricsUI(file.name, currentMetrics);
  updateEstimate();
  showLoadedPane(file.name);
  return true;
}

async function handle3mfFile(file, buffer) {
  const parsed3mf = await parse3mfMetadataFromBuffer(buffer);
  applySlicerContext(parsed3mf.context);

  if (!parsed3mf.estimate) {
    applyFallbackEstimateFromFile(file);
    setStatus("3MF loaded, but no sliced time/material data found. Showing fallback estimate.", true);
    return false;
  }

  if (threeReady) {
    resetModel();
  }
  slicerEstimate = parsed3mf.estimate;
  if (parsed3mf.context && parsed3mf.context.supportUsed === false) {
    currentSupportInfo = { level: "NONE_BY_SLICER", supportCostTHB: 0 };
  } else {
    currentSupportInfo = null;
  }
  updateSupportUi(currentSupportInfo);
  const estimatedVolumeMm3 = (parsed3mf.estimate.materialGrams / materialProfile.densityGramPerCm3) * 1000;
  const syntheticDim = Math.max(25, Math.min(220, Math.cbrt(estimatedVolumeMm3) * 1.7));
  currentMetrics = {
    triangles: 0,
    volumeMm3: estimatedVolumeMm3,
    dimsMm: { x: syntheticDim, y: syntheticDim, z: syntheticDim }
  };

  updateMetricsUI(file.name, currentMetrics);
  updateEstimate();
  showLoadedPane(file.name);
  return true;
}

function handleFile(file) {
  if (!file) {
    return;
  }
  hasShownLargeModelModal = false;
  autoOrientBadgeEl.classList.add("is-hidden");
  setManualReviewModalVisible(false);
  const ext = file.name.split(".").pop().toLowerCase();
  if (ext !== "stl" && ext !== "obj" && ext !== "gcode" && ext !== "3mf") {
    setStatus("Unsupported file type. Please upload .stl, .obj, .gcode, or .3mf.", true);
    return;
  }

  setStatus("Loading " + file.name + "...");
  setLoadingState(true);
  if (!threeReady && ext !== "gcode" && ext !== "3mf") {
    applyFallbackEstimateFromFile(file);
    setLoadingState(false);
    setStatus("Preview engine unavailable. Showing estimate only for " + file.name + ".", true);
    return;
  }

  if (ext !== "gcode" && ext !== "3mf") {
    setPreviewVisible(true);
  } else {
    setPreviewVisible(false);
  }

  const reader = new FileReader();
  reader.onload = async () => {
    try {
      let parsed = false;
      if (ext === "stl") {
        parsed = handleStlFile(file, reader.result);
      } else if (ext === "obj") {
        parsed = handleObjFile(file, reader.result);
      } else if (ext === "gcode") {
        parsed = handleGcodeFile(file, reader.result);
      } else {
        parsed = await handle3mfFile(file, reader.result);
      }
      if (parsed) {
        if (ext === "gcode" || ext === "3mf") {
          setStatus("Loaded slicer estimate: " + file.name);
        } else {
          setStatus("Loaded: " + file.name);
        }
      } else {
        showLoadedPane(file.name);
      }
      setLoadingState(false);
    } catch (error) {
      console.error(error);
      applyFallbackEstimateFromFile(file);
      setLoadingState(false);
      setStatus("Could not preview model. Showing estimate only for " + file.name + ".", true);
    }
  };

  if (ext === "stl") {
    reader.readAsArrayBuffer(file);
  } else if (ext === "obj" || ext === "gcode") {
    reader.readAsText(file);
  } else {
    reader.readAsArrayBuffer(file);
  }
}

function bindUploadEvents() {
  // Page-wide drag-and-drop: use a counter to handle dragenter/dragleave
  // firing on child elements without false hide triggers.
  let dragDepth = 0;

  document.addEventListener("dragenter", (event) => {
    event.preventDefault();
    dragDepth += 1;
    pageDropOverlayEl.classList.remove("is-hidden");
  });

  document.addEventListener("dragleave", () => {
    dragDepth -= 1;
    if (dragDepth <= 0) {
      dragDepth = 0;
      pageDropOverlayEl.classList.add("is-hidden");
    }
  });

  document.addEventListener("dragover", (event) => {
    event.preventDefault();
  });

  document.addEventListener("drop", (event) => {
    event.preventDefault();
    dragDepth = 0;
    pageDropOverlayEl.classList.add("is-hidden");
    const file = event.dataTransfer.files[0];
    handleFile(file);
  });

  dropZone.addEventListener("click", (event) => {
    if (event.target.closest(".browse-btn")) {
      return;
    }
    fileInput.value = "";
    fileInput.click();
  });

  dropZone.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      fileInput.value = "";
      fileInput.click();
    }
  });

  fileInput.addEventListener("change", () => {
    const file = fileInput.files[0];
    handleFile(file);
    fileInput.value = "";
  });

  clearFileBtnEl.addEventListener("click", clearCurrentFile);
  autoOrientBtnEl.addEventListener("click", autoOrientCurrentModelFlat);
}

async function initThree() {
  try {
    const threeModule = await import("https://esm.sh/three@0.164.1");
    const orbitModule = await import("https://esm.sh/three@0.164.1/examples/jsm/controls/OrbitControls.js");
    const stlModule = await import("https://esm.sh/three@0.164.1/examples/jsm/loaders/STLLoader.js");
    const objModule = await import("https://esm.sh/three@0.164.1/examples/jsm/loaders/OBJLoader.js");

    THREE = threeModule;
    OrbitControls = orbitModule.OrbitControls;
    STLLoader = stlModule.STLLoader;
    OBJLoader = objModule.OBJLoader;

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf0efef);
    scene.up.set(0, 0, 1);

    camera = new THREE.PerspectiveCamera(55, viewer.clientWidth / viewer.clientHeight, 0.1, 5000);
    camera.up.set(0, 0, 1);
    camera.position.set(110, -95, 75);

    renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(viewer.clientWidth, viewer.clientHeight);
    viewer.appendChild(renderer.domElement);

    controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.target.set(0, 0, 20);

    scene.add(new THREE.AmbientLight(0xffffff, 0.85));
    const keyLight = new THREE.DirectionalLight(0xffffff, 0.9);
    keyLight.position.set(120, 170, 120);
    scene.add(keyLight);
    const fillLight = new THREE.DirectionalLight(0xffffff, 0.45);
    fillLight.position.set(-80, 80, -80);
    scene.add(fillLight);

    const bedPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(buildPlateSizeMm, buildPlateSizeMm),
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 1,
        metalness: 0,
        transparent: true,
        opacity: 0.92
      })
    );
    bedPlane.position.z = -0.05;
    scene.add(bedPlane);

    const grid = new THREE.GridHelper(buildPlateSizeMm, 16, 0x1a1a1a, 0xcfcfcf);
    grid.rotateX(Math.PI / 2);
    scene.add(grid);

    const axes = new THREE.AxesHelper(35);
    axes.position.set(-buildPlateSizeMm / 2 + 14, -buildPlateSizeMm / 2 + 14, 0);
    scene.add(axes);

    stlLoader = new STLLoader();
    objLoader = new OBJLoader();
    threeReady = true;

    function animate() {
      requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    }
    animate();

    window.addEventListener("resize", syncViewerSize);
    syncViewerSize();
  } catch (error) {
    console.error("3D preview init failed", error);
    setStatus("3D preview engine could not load. Upload still works for estimate.", true);
  }
}

function bindEstimateEvents() {
  infillEl.addEventListener("input", () => {
    infillValueEl.textContent = infillEl.value + "%";
    updateInfillGuidance();
    updateEstimate();
  });

  [qualityEl, quantityEl].forEach((el) => {
    el.addEventListener("input", updateEstimate);
    el.addEventListener("change", updateEstimate);
  });

  manualComplexityEl.addEventListener("change", updateEstimate);
  printWithSupportEl.addEventListener("change", updateEstimate);
  heatmapToggleEl.addEventListener("change", syncHeatmapVisibility);
  dimensionToggleEl.addEventListener("change", syncDimensionVisibility);
  exportPdfBtnEl.addEventListener("click", exportEstimatePdf);

  resetPresetEl.addEventListener("click", () => {
    qualityEl.value = "STANDARD";
    infillEl.value = "20";
    infillValueEl.textContent = "20%";
    quantityEl.value = "1";
    updateInfillGuidance();
    updateEstimate();
  });

  manualReviewOkBtnEl.addEventListener("click", () => {
    setManualReviewModalVisible(false);
  });
}

bindUploadEvents();
bindEstimateEvents();
updateInfillGuidance();
updateEstimate();
initThree();
setPreviewVisible(false);
