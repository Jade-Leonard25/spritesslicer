import { computed, nextTick, onMounted, onUnmounted, reactive, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useAccount } from "./useAccount.js";
import { getDashboardSession } from "../lib/dashboardSession.js";
import { useStudioFiles } from "./useStudioFiles.js";
import { useStudioCanvas } from "./useStudioCanvas.js";
import { useStudioShell } from "./useStudioShell.js";
import {
  getProjectAsset,
  listProjectAssets,
  saveProjectAsset,
  subscribeToAssetChanges,
} from "../engine/io/AssetLibrary";
import {
  canvasBlob,
  createMap,
  createProject,
  drawMap,
  evenGuides,
  GRID_LIMIT,
  removeEdgeBackground,
  sliceRects,
  validateMap,
  validateProject,
} from "../engine.js";

export function useStudio() {
const workspaces = [
  { id: "slicer", label: "Image slicer", icon: "SL" },
  { id: "sprite", label: "Sprite creator", icon: "SP" },
  { id: "animation", label: "Sprite animator", icon: "SA" },
  { id: "map", label: "Map creator", icon: "MP" },
  { id: "background", label: "Background remover", icon: "BG" },
  { id: "game-engine", label: "2D Game Engine", icon: "2D" },
];
const route = useRoute();
const router = useRouter();
const user = ref(null);
const sessionReady = ref(false);
const profileDialogOpen = ref(false);
const settingsDialogOpen = ref(false);
const profileName = ref("");
const profileEmail = ref("");
const profileError = ref("");
const workspace = computed(() => typeof route.params.workspace === "string" ? route.params.workspace : "slicer");
const sidebarCollapsed = ref(false);
const workspaceSidebarWidth = ref(204);
const activeMenu = ref("");
const canvasPan = ref(null);
const statusMessage = ref("Ready · local workspace");
const toast = ref("");
const project = reactive(createProject());
const projectAssets = ref([]);
const imageAssets = computed(() => projectAssets.value.filter((asset) => asset.mimeType.startsWith("image/")));
const projectPath = ref("");
const sourceImage = ref(null);
const imagePicker = ref(null);
const projectPicker = ref(null);
const mapPicker = ref(null);
const workspaceName = computed(() => workspaces.find((item) => item.id === workspace.value)?.label ?? "FrameSlice");
const slicerPanelWidth = ref(260);
const spriteToolsWidth = ref(180);
const spriteInspectorWidth = ref(210);
const mapInspectorWidth = ref(245);
const backgroundSettingsWidth = ref(240);

const slicerCanvas = ref(null);
const slicerDrag = ref(null);
const slicerPreviewPage = ref(0);
const slicePreviews = ref([]);
const sliceBackgroundResults = reactive(new Map());
const excludedAnimationSliceIds = ref(new Set());
const slicerUndo = ref([]);

const spriteCanvas = ref(null);
const spritePreviewCanvas = ref(null);
const spriteSize = ref(32);
const spriteZoom = ref(100);
const spritePixels = ref(Array(32 * 32).fill(null));
const spriteColor = ref("#a78bfa");
const spriteTool = ref("pencil");
const spriteMirrorX = ref(false);
const spriteMirrorY = ref(false);
const spriteUndo = ref([]);
const spriteRedo = ref([]);
const spriteStroke = ref(false);
const animationSlices = ref([]);
const animationSourceImage = ref("");
const excludedAnimationCount = computed(() => excludedAnimationSliceIds.value.size);

const mapCanvas = ref(null);
const mapProjectionCanvas = ref(null);
const mapZoom = ref(100);
const mapProjectionZoom = ref(100);
const mapView = ref("top");
const mapContextMenu = ref({ open: false, x: 0, y: 0 });
const mapDoc = ref(createMap());
const mapImages = reactive(new Map());
const mapLayer = ref(0);
const mapSelectedTile = ref(-1);
const mapActiveTilesetId = ref("");
const mapBrushRegion = ref({ tilesetId: "", x: 0, y: 0, width: 1, height: 1 });
const mapTool = ref("pencil");
const mapGridVisible = ref(true);
const mapUndo = ref([]);
const mapRedo = ref([]);
const mapPointerDown = ref(false);
const mapHovered = ref(null);
const mapWidthInput = ref(30);
const mapHeightInput = ref(20);
const mapSourceTileWidth = ref(32);
const mapSourceTileHeight = ref(32);

const bgCanvas = ref(null);
const bgZoom = ref(100);
const bgImage = ref(null);
const bgImageName = ref("");
const bgProcessed = ref(false);
const bgTolerance = ref(40);
const bgAlphaCutoff = ref(180);
const bgTrimFringe = ref(false);
const bgSettingsUndo = ref([]);

let toastTimer;
let mapStrokePointerId = null;
let mapStrokeLastPoint = null;
let mapStrokeTool = "pencil";

const mapTileEntries = computed(() => {
  const entries = [];
  let offset = 0;
  for (const tileset of mapDoc.value.tilesets) {
    const count = tileset.columns * tileset.rows;
    for (let local = 0; local < count; local += 1) {
      entries.push({
        index: offset + local,
        local,
        tileset,
        column: local % tileset.columns,
        row: Math.floor(local / tileset.columns),
      });
    }
    offset += count;
  }
  return entries;
});
const mapViewLabel = computed(() => mapView.value === "iso" ? "3D map preview · isometric" : "Top-down map");
const selectedTilesetId = computed(() => mapActiveTilesetId.value || mapDoc.value.tilesets[0]?.id || "");
const selectedTileset = computed(() => mapDoc.value.tilesets.find((item) => item.id === selectedTilesetId.value) ?? null);
const activeMapTiles = computed(() => mapTileEntries.value.filter((tile) => tile.tileset.id === selectedTilesetId.value));
const mapHasPaintedTiles = computed(() => mapDoc.value.layers.some((layer) => layer.data.some((tile) => tile >= 0)));
const filledSpritePixels = computed(() => spritePixels.value.filter(Boolean).length);
const totalSlices = computed(() => project.rows * project.columns);

function getMapTilesetInfo(tilesetId) {
  let offset = 0;
  for (const tileset of mapDoc.value.tilesets) {
    if (tileset.id === tilesetId) return { tileset, offset };
    offset += tileset.columns * tileset.rows;
  }
  return null;
}



const {
  notify,
  closeMenu,
  toggleMenu,
  toggleSidebar,
  switchWorkspace,
} = useStudioShell({
  activeMenu,
  sidebarCollapsed,
  statusMessage,
  toast,
  sourceImage,
  animationSourceImage,
  animationSlices,
  getAnimationSlices,
  workspace,
  router,
  renderActiveWorkspace,
});

const {
  zoomCanvas,
  startCanvasPan,
  moveCanvasPan,
  endCanvasPan,
} = useStudioCanvas({ canvasPan, project, spriteZoom, mapZoom, mapProjectionZoom, bgZoom });

const {
  bytesToDataUrl,
  downloadBlob,
  safeName,
  pickFile,
  loadImage,
  saveTextFile,
  saveImageFile,
} = useStudioFiles({
  imagePicker,
  projectPicker,
  mapPicker,
});

const {
  signIn,
  signOut,
  openProfileEditor,
  closeProfileEditor,
  closeSettingsDialog,
  saveProfile,
  showAppSettings,
} = useAccount({
  profileName,
  profileEmail,
  profileError,
  profileDialogOpen,
  settingsDialogOpen,
  user,
  router,
  notify,
});









function renderActiveWorkspace() {
  if (workspace.value === "slicer") drawSlicer();
  if (workspace.value === "sprite") drawSprite();
  if (workspace.value === "map") drawMapPreview();
  if (workspace.value === "background") drawBackground();
}

function getAnimationSlices() {
  if (!sourceImage.value) return [];
  const slices = sliceRects(
    sourceImage.value.naturalWidth,
    sourceImage.value.naturalHeight,
    project.verticalLines,
    project.horizontalLines,
  );
  const includedSlices = slices.filter((slice) => !excludedAnimationSliceIds.value.has(sliceKey(slice)));
  if (includedSlices.length > 120) notify("Sprite Animator can animate up to 120 slices; using the first 120 included slices.");
  try {
    return includedSlices.slice(0, 120).map((slice) => {
      const canvas = document.createElement("canvas");
      canvas.width = slice.width;
      canvas.height = slice.height;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Canvas rendering is unavailable.");
      const id = sliceKey(slice);
      context.drawImage(
        sourceImage.value,
        slice.x,
        slice.y,
        slice.width,
        slice.height,
        0,
        0,
        slice.width,
        slice.height,
      );
      return {
        ...slice,
        id,
        src: canvas.toDataURL("image/png"),
        processedSrc: sliceBackgroundResults.get(id) ?? "",
      };
    });
  } catch (error) {
    notify(`Couldn't prepare animation frames: ${error.message}`);
    return [];
  }
}









async function chooseImage(file = null, libraryAssetId = null) {
  try {
    const picked = file
      ? { name: file.name, bytes: new Uint8Array(await file.arrayBuffer()), file }
      : await pickFile("image");
    if (!picked) return;
    if (picked.bytes.byteLength > 64 * 1024 * 1024) throw new Error("Images must be smaller than 64 MB.");
    const dataUrl = bytesToDataUrl(picked.bytes, picked.name);
    const image = await loadImage(dataUrl);
    if (image.width > 4096 || image.height > 4096 || image.width * image.height > 16_777_216) {
      throw new Error("Image dimensions must be at most 4096 × 4096 pixels.");
    }
    if (!libraryAssetId) {
      await saveProjectAsset({
        blob: picked.file ?? new Blob([picked.bytes], { type: picked.file?.type || "image/png" }),
        name: picked.name,
        kind: "image",
        details: { source: "Image slicer", width: image.width, height: image.height },
      });
    }
    sliceBackgroundResults.clear();
    excludedAnimationSliceIds.value = new Set();
    slicerUndo.value = [];
    sourceImage.value = image;
    project.zoom = 100;
    project.imageName = picked.name;
    project.imageData = dataUrl;
    project.rows = Math.min(project.rows, image.naturalHeight, GRID_LIMIT);
    project.columns = Math.min(project.columns, image.naturalWidth, GRID_LIMIT);
    project.verticalLines = evenGuides(project.columns);
    project.horizontalLines = evenGuides(project.rows);
    slicerPreviewPage.value = 0;
    notify(`Loaded ${picked.name} · ${image.width} × ${image.height}px`);
    await nextTick();
    drawSlicer();
    refreshSlicePreviews();
  } catch (error) {
    notify(`Couldn't open image: ${error.message}`);
  }
}

async function getAssetFile(assetId) {
  const asset = await getProjectAsset(assetId);
  if (!asset) throw new Error("That asset is no longer available in the shared library.");
  if (!asset.mimeType.startsWith("image/")) throw new Error("Choose an image asset.");
  return new File([asset.blob], asset.name, { type: asset.mimeType });
}

async function chooseImageFromLibrary(assetId) {
  try {
    await chooseImage(await getAssetFile(assetId), assetId);
  } catch (error) {
    notify(`Couldn't open shared image: ${error.message}`);
  }
}

async function refreshProjectAssets() {
  try {
    projectAssets.value = await listProjectAssets();
  } catch (error) {
    notify(`Couldn't load the shared asset library: ${error.message}`);
  }
}

function drawSlicer() {
  const canvas = slicerCanvas.value;
  const image = sourceImage.value;
  if (!canvas || !image) return;
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const context = canvas.getContext("2d");
  context.imageSmoothingEnabled = false;
  const cell = Math.max(8, Math.floor(Math.min(canvas.width, canvas.height) / 24));
  for (let y = 0; y < canvas.height; y += cell) {
    for (let x = 0; x < canvas.width; x += cell) {
      if ((Math.floor(x / cell) + Math.floor(y / cell)) % 2) {
        context.fillStyle = "#34313d";
        context.fillRect(x, y, cell, cell);
      }
    }
  }
  context.drawImage(image, 0, 0);
  context.lineWidth = Math.max(1, canvas.width / 700);
  for (const line of project.verticalLines.slice(1, -1)) {
    const x = Math.round((line * canvas.width) / 100);
    context.strokeStyle = "#171322";
    context.beginPath();
    context.moveTo(x, 0);
    context.lineTo(x, canvas.height);
    context.stroke();
    context.lineWidth = Math.max(1, canvas.width / 1100);
    context.strokeStyle = "#c4b5fd";
    context.beginPath();
    context.moveTo(x, 0);
    context.lineTo(x, canvas.height);
    context.stroke();
    context.lineWidth = Math.max(1, canvas.width / 700);
  }
  for (const line of project.horizontalLines.slice(1, -1)) {
    const y = Math.round((line * canvas.height) / 100);
    context.strokeStyle = "#171322";
    context.beginPath();
    context.moveTo(0, y);
    context.lineTo(canvas.width, y);
    context.stroke();
    context.lineWidth = Math.max(1, canvas.height / 1100);
    context.strokeStyle = "#c4b5fd";
    context.beginPath();
    context.moveTo(0, y);
    context.lineTo(canvas.width, y);
    context.stroke();
    context.lineWidth = Math.max(1, canvas.width / 700);
  }
}

function refreshSlicePreviews() {
  if (!sourceImage.value) {
    slicePreviews.value = [];
    return;
  }
  const slices = sliceRects(
    sourceImage.value.naturalWidth,
    sourceImage.value.naturalHeight,
    project.verticalLines,
    project.horizontalLines,
  );
  const currentIds = new Set(slices.map(sliceKey));
  excludedAnimationSliceIds.value = new Set(
    [...excludedAnimationSliceIds.value].filter((id) => currentIds.has(id)),
  );
  const start = slicerPreviewPage.value * 48;
  slicePreviews.value = slices.slice(start, start + 48).map((slice) => {
    const canvas = document.createElement("canvas");
    canvas.width = slice.width;
    canvas.height = slice.height;
    canvas.getContext("2d").drawImage(
      sourceImage.value,
      slice.x,
      slice.y,
      slice.width,
      slice.height,
      0,
      0,
      slice.width,
      slice.height,
    );
    const id = sliceKey(slice);
    return {
      ...slice,
      id,
      src: canvas.toDataURL("image/png"),
      processedSrc: sliceBackgroundResults.get(id) ?? "",
      excludedFromAnimation: excludedAnimationSliceIds.value.has(id),
    };
  });
  nextTick(drawSlicer);
}

function saveSlicerHistory() {
  slicerUndo.value.push({
    rows: project.rows,
    columns: project.columns,
    verticalLines: [...project.verticalLines],
    horizontalLines: [...project.horizontalLines],
    excludedAnimationSliceIds: new Set(excludedAnimationSliceIds.value),
  });
  if (slicerUndo.value.length > 60) slicerUndo.value.shift();
}

function undoSlicer() {
  const previous = slicerUndo.value.pop();
  if (!previous) return false;
  project.rows = previous.rows;
  project.columns = previous.columns;
  project.verticalLines = previous.verticalLines;
  project.horizontalLines = previous.horizontalLines;
  excludedAnimationSliceIds.value = previous.excludedAnimationSliceIds;
  slicerPreviewPage.value = 0;
  refreshSlicePreviews();
  return true;
}

function toggleAnimationSlice(slice) {
  saveSlicerHistory();
  const excluded = new Set(excludedAnimationSliceIds.value);
  if (excluded.has(slice.id)) {
    excluded.delete(slice.id);
    notify(`Row ${slice.row + 1}, column ${slice.column + 1} will be included in the animation.`);
  } else {
    excluded.add(slice.id);
    notify(`Row ${slice.row + 1}, column ${slice.column + 1} excluded from the animation.`);
  }
  excludedAnimationSliceIds.value = excluded;
  slicePreviews.value = slicePreviews.value.map((item) =>
    item.id === slice.id ? { ...item, excludedFromAnimation: excluded.has(slice.id) } : item,
  );
}

function sliceKey(slice) {
  return `${slice.x}:${slice.y}:${slice.width}:${slice.height}`;
}

function setGuideCount(axis, delta) {
  const isColumns = axis === "vertical";
  const count = (isColumns ? project.columns : project.rows) + delta;
  const limit = guideCountLimit(axis);
  if (count < 1 || count > limit) {
    notify(`This image supports at most ${limit} ${isColumns ? "columns" : "rows"}.`);
    return;
  }
  saveSlicerHistory();
  if (isColumns) {
    project.columns = count;
    project.verticalLines = evenGuides(count);
  } else {
    project.rows = count;
    project.horizontalLines = evenGuides(count);
  }
  slicerPreviewPage.value = 0;
  refreshSlicePreviews();
}

function setGuideCountValue(axis, event) {
  const isColumns = axis === "vertical";
  const input = event.currentTarget;
  const count = Number(input.value);
  const limit = guideCountLimit(axis);
  if (!Number.isInteger(count) || count < 1 || count > limit) {
    input.value = isColumns ? project.columns : project.rows;
    notify(`Enter a value from 1 to ${limit}.`);
    return;
  }
  if (count === (isColumns ? project.columns : project.rows)) return;
  saveSlicerHistory();
  if (isColumns) {
    project.columns = count;
    project.verticalLines = evenGuides(count);
  } else {
    project.rows = count;
    project.horizontalLines = evenGuides(count);
  }
  slicerPreviewPage.value = 0;
  refreshSlicePreviews();
}

function guideCountLimit(axis) {
  if (!sourceImage.value) return GRID_LIMIT;
  const dimension = axis === "vertical" ? sourceImage.value.naturalWidth : sourceImage.value.naturalHeight;
  return Math.min(GRID_LIMIT, dimension);
}

function startGuideDrag(event) {
  if (event.button !== 0) return;
  const canvas = slicerCanvas.value;
  if (!canvas || !sourceImage.value) return;
  const rect = canvas.getBoundingClientRect();
  const x = ((event.clientX - rect.left) / rect.width) * 100;
  const y = ((event.clientY - rect.top) / rect.height) * 100;
  const nearest = (lines, value, axis) => {
    let best = null;
    lines.slice(1, -1).forEach((line, index) => {
      const distance = Math.abs(line - value) * (axis === "vertical" ? rect.width : rect.height) / 100;
      if (distance <= 20 && (!best || distance < best.distance)) best = { axis, index: index + 1, distance };
    });
    return best;
  };
  const vertical = nearest(project.verticalLines, x, "vertical");
  const horizontal = nearest(project.horizontalLines, y, "horizontal");
  slicerDrag.value = !vertical ? horizontal : !horizontal || vertical.distance <= horizontal.distance ? vertical : horizontal;
  if (slicerDrag.value) {
    slicerDrag.value.pointerId = event.pointerId;
    slicerDrag.value.historySaved = false;
    event.preventDefault();
    canvas.setPointerCapture(event.pointerId);
  }
}

function moveGuideDrag(event) {
  const canvas = slicerCanvas.value;
  const drag = slicerDrag.value;
  if (!canvas || !drag || drag.pointerId !== event.pointerId) return;
  const rect = canvas.getBoundingClientRect();
  const value = drag.axis === "vertical"
    ? ((event.clientX - rect.left) / rect.width) * 100
    : ((event.clientY - rect.top) / rect.height) * 100;
  if (!drag.historySaved) {
    saveSlicerHistory();
    drag.historySaved = true;
  }
  const lines = drag.axis === "vertical" ? project.verticalLines : project.horizontalLines;
  const minimumGap = 100 / (drag.axis === "vertical" ? canvas.width : canvas.height);
  lines[drag.index] = Math.max(
    lines[drag.index - 1] + minimumGap,
    Math.min(lines[drag.index + 1] - minimumGap, value),
  );
  drawSlicer();
}

function endGuideDrag(event) {
  const drag = slicerDrag.value;
  const canvas = slicerCanvas.value;
  if (!drag || drag.pointerId !== event.pointerId) return;
  if (canvas?.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
  slicerDrag.value = null;
  refreshSlicePreviews();
}

function createSliceCanvas(slice) {
  const canvas = document.createElement("canvas");
  canvas.width = slice.width;
  canvas.height = slice.height;
  canvas.getContext("2d").drawImage(
    sourceImage.value,
    slice.x,
    slice.y,
    slice.width,
    slice.height,
    0,
    0,
    slice.width,
    slice.height,
  );
  return canvas;
}

function removeSliceBackground(slice) {
  try {
    const canvas = createSliceCanvas(slice);
    const context = canvas.getContext("2d", { willReadFrequently: true });
    const result = removeEdgeBackground(
      context.getImageData(0, 0, canvas.width, canvas.height),
      bgTolerance.value,
      bgAlphaCutoff.value,
      bgTrimFringe.value,
    );
    context.putImageData(result.imageData, 0, 0);
    const processedSrc = canvas.toDataURL("image/png");
    sliceBackgroundResults.set(slice.id, processedSrc);
    slicePreviews.value = slicePreviews.value.map((item) => item.id === slice.id ? { ...item, processedSrc } : item);
    notify(`Removed background from row ${slice.row + 1}, column ${slice.column + 1}.`);
  } catch (error) {
    notify(`Couldn't remove this slice background: ${error.message}`);
  }
}

async function exportSliceBackground(slice) {
  const processedSrc = sliceBackgroundResults.get(slice.id);
  if (!processedSrc) return;
  try {
    const image = await loadImage(processedSrc);
    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    canvas.getContext("2d").drawImage(image, 0, 0);
    const blob = await canvasBlob(canvas, "image/png");
    const filename = `${safeName(project.name)}-r${slice.row + 1}-c${slice.column + 1}-transparent.png`;
    await saveProjectAsset({
      blob,
      name: filename,
      kind: "slice",
      details: { row: slice.row, column: slice.column, source: "Image slicer" },
    });
    await saveImageFile(blob, filename);
    notify(`Exported transparent row ${slice.row + 1}, column ${slice.column + 1}.`);
  } catch (error) {
    notify(`Couldn't export this transparent slice: ${error.message}`);
  }
}

async function exportSlices(format) {
  if (!sourceImage.value) {
    notify("Open a sprite sheet before exporting.");
    return;
  }
  try {
    const slices = sliceRects(
      sourceImage.value.naturalWidth,
      sourceImage.value.naturalHeight,
      project.verticalLines,
      project.horizontalLines,
    );
    for (const slice of slices) {
      const canvas = createSliceCanvas(slice);
      const mime = format === "jpg" ? "image/jpeg" : "image/png";
      const blob = await canvasBlob(canvas, mime);
      const filename = `${safeName(project.name)}-r${slice.row + 1}-c${slice.column + 1}.${format}`;
      await saveProjectAsset({
        blob,
        name: filename,
        kind: "slice",
        details: { row: slice.row, column: slice.column, source: "Image slicer" },
      });
      downloadBlob(blob, filename);
    }
    notify(`Exported ${slices.length} ${format.toUpperCase()} slices.`);
  } catch (error) {
    notify(`Couldn't export slices: ${error.message}`);
  }
}

function applyProject(value, path = "") {
  const validated = validateProject(value);
  sliceBackgroundResults.clear();
  excludedAnimationSliceIds.value = new Set();
  slicerUndo.value = [];
  Object.assign(project, validated);
  projectPath.value = path;
  sourceImage.value = null;
  if (project.imageData) {
    loadImage(project.imageData).then((image) => {
      sourceImage.value = image;
      nextTick(() => {
        drawSlicer();
        refreshSlicePreviews();
      });
    }).catch((error) => notify(`Couldn't decode the project image: ${error.message}`));
  }
}

function projectSnapshot() {
  return {
    ...project,
    name: project.name.trim() || "Untitled project",
  };
}

async function openProject() {
  try {
    if (workspace.value === "map") {
      await openMap();
      return;
    }
    const picked = await pickFile("project");
    if (!picked) return;
    const data = JSON.parse(new TextDecoder().decode(picked.bytes));
    applyProject(data, picked.path ?? "");
    switchWorkspace("slicer");
    notify(`Opened ${picked.name}.`);
  } catch (error) {
    notify(`Couldn't open project: ${error.message}`);
  }
}

async function saveProject() {
  try {
    const content = JSON.stringify(projectSnapshot(), null, 2);
    projectPath.value = await saveTextFile(
      content,
      `${safeName(project.name)}.slc`,
    );
    if (projectPath.value) notify(`Saved project to ${projectPath.value}.`);
  } catch (error) {
    notify(`Couldn't save project: ${error.message}`);
  }
}

function newProject() {
  applyProject(createProject());
  projectPath.value = "";
  sourceImage.value = null;
  switchWorkspace("slicer");
  slicerPreviewPage.value = 0;
  notify("Created a new FrameSlice project.");
}

function resizeSprite(size) {
  if (![16, 32, 64].includes(Number(size))) return;
  if (Number(size) === spriteSize.value) return;
  saveSpriteHistory();
  spriteSize.value = Number(size);
  spritePixels.value = Array(spriteSize.value * spriteSize.value).fill(null);
  nextTick(drawSprite);
}

function drawSprite() {
  const canvas = spriteCanvas.value;
  if (!canvas) return;
  const scale = 16;
  canvas.width = spriteSize.value * scale;
  canvas.height = spriteSize.value * scale;
  const context = canvas.getContext("2d");
  context.clearRect(0, 0, canvas.width, canvas.height);
  for (let y = 0; y < spriteSize.value; y += 1) {
    for (let x = 0; x < spriteSize.value; x += 1) {
      context.fillStyle = (x + y) % 2 ? "#46424f" : "#34313d";
      context.fillRect(x * scale, y * scale, scale, scale);
      const color = spritePixels.value[y * spriteSize.value + x];
      if (color) {
        context.fillStyle = color;
        context.fillRect(x * scale, y * scale, scale, scale);
      }
    }
  }
  context.strokeStyle = "rgba(181, 174, 197, .42)";
  context.lineWidth = 1;
  for (let index = 0; index <= spriteSize.value; index += 1) {
    const position = index * scale + 0.5;
    context.beginPath();
    context.moveTo(position, 0);
    context.lineTo(position, canvas.height);
    context.stroke();
    context.beginPath();
    context.moveTo(0, position);
    context.lineTo(canvas.width, position);
    context.stroke();
  }
  drawSpritePreview();
}

function drawSpritePreview() {
  const canvas = spritePreviewCanvas.value;
  if (!canvas) return;
  const previewSize = 128;
  canvas.width = previewSize;
  canvas.height = previewSize;
  const context = canvas.getContext("2d");
  context.clearRect(0, 0, previewSize, previewSize);

  const checkerSize = 8;
  for (let y = 0; y < previewSize; y += checkerSize) {
    for (let x = 0; x < previewSize; x += checkerSize) {
      context.fillStyle = ((x / checkerSize + y / checkerSize) % 2) ? "#46424f" : "#34313d";
      context.fillRect(x, y, checkerSize, checkerSize);
    }
  }

  context.imageSmoothingEnabled = false;
  const pixelSize = previewSize / spriteSize.value;
  for (let y = 0; y < spriteSize.value; y += 1) {
    for (let x = 0; x < spriteSize.value; x += 1) {
      const color = spritePixels.value[y * spriteSize.value + x];
      if (!color) continue;
      context.fillStyle = color;
      context.fillRect(x * pixelSize, y * pixelSize, pixelSize, pixelSize);
    }
  }
}

function spritePoint(event) {
  const rect = spriteCanvas.value.getBoundingClientRect();
  return {
    x: Math.max(0, Math.min(spriteSize.value - 1, Math.floor(((event.clientX - rect.left) / rect.width) * spriteSize.value))),
    y: Math.max(0, Math.min(spriteSize.value - 1, Math.floor(((event.clientY - rect.top) / rect.height) * spriteSize.value))),
  };
}

function saveSpriteHistory() {
  spriteUndo.value.push({ size: spriteSize.value, pixels: [...spritePixels.value] });
  if (spriteUndo.value.length > 100) spriteUndo.value.shift();
  spriteRedo.value = [];
}

function spriteFill(startIndex, replacement) {
  const target = spritePixels.value[startIndex];
  if (target === replacement) return;
  const queue = [startIndex];
  const visited = new Uint8Array(spritePixels.value.length);
  while (queue.length) {
    const index = queue.pop();
    if (visited[index] || spritePixels.value[index] !== target) continue;
    visited[index] = 1;
    spritePixels.value[index] = replacement;
    const x = index % spriteSize.value;
    const y = Math.floor(index / spriteSize.value);
    if (x > 0) queue.push(index - 1);
    if (x + 1 < spriteSize.value) queue.push(index + 1);
    if (y > 0) queue.push(index - spriteSize.value);
    if (y + 1 < spriteSize.value) queue.push(index + spriteSize.value);
  }
}

function applySpritePoint(point) {
  const index = point.y * spriteSize.value + point.x;
  if (spriteTool.value === "eyedropper") {
    if (spritePixels.value[index]) spriteColor.value = spritePixels.value[index];
    spriteTool.value = "pencil";
    return;
  }
  if (spriteTool.value === "fill") {
    spriteFill(index, spriteColor.value);
    return;
  }
  const color = spriteTool.value === "eraser" ? null : spriteColor.value;
  const cells = [[point.x, point.y]];
  if (spriteMirrorX.value) cells.push([spriteSize.value - 1 - point.x, point.y]);
  if (spriteMirrorY.value) cells.push([point.x, spriteSize.value - 1 - point.y]);
  if (spriteMirrorX.value && spriteMirrorY.value) cells.push([spriteSize.value - 1 - point.x, spriteSize.value - 1 - point.y]);
  for (const [x, y] of cells) spritePixels.value[y * spriteSize.value + x] = color;
}

function startSpriteStroke(event) {
  if (event.button !== 0) return;
  if (spriteTool.value !== "eyedropper") saveSpriteHistory();
  spriteStroke.value = true;
  event.currentTarget.setPointerCapture(event.pointerId);
  applySpritePoint(spritePoint(event));
  drawSprite();
}

function moveSpriteStroke(event) {
  if (!spriteStroke.value) return;
  applySpritePoint(spritePoint(event));
  drawSprite();
}

function endSpriteStroke() {
  spriteStroke.value = false;
}

function undoSprite() {
  if (!spriteUndo.value.length) return false;
  spriteRedo.value.push({ size: spriteSize.value, pixels: [...spritePixels.value] });
  const previous = spriteUndo.value.pop();
  spriteSize.value = previous.size;
  spritePixels.value = [...previous.pixels];
  drawSprite();
  return true;
}

function redoSprite() {
  if (!spriteRedo.value.length) return false;
  spriteUndo.value.push({ size: spriteSize.value, pixels: [...spritePixels.value] });
  const next = spriteRedo.value.pop();
  spriteSize.value = next.size;
  spritePixels.value = [...next.pixels];
  drawSprite();
  return true;
}

function newSprite() {
  if (!spritePixels.value.some(Boolean)) return;
  saveSpriteHistory();
  spritePixels.value = Array(spriteSize.value * spriteSize.value).fill(null);
  drawSprite();
}

async function saveSpriteDraft() {
  localStorage.setItem("frameslice.spriteDraft", JSON.stringify({
    size: spriteSize.value,
    pixels: spritePixels.value,
  }));
  try {
    if (spriteCanvas.value) {
      await saveProjectAsset({
        blob: await canvasBlob(spriteCanvas.value, "image/png"),
        name: `sprite-${spriteSize.value}x${spriteSize.value}.png`,
        kind: "sprite",
        details: { source: "Sprite creator", width: spriteSize.value, height: spriteSize.value },
      });
    }
    notify("Sprite draft saved on this device and added to the shared asset library.");
  } catch (error) {
    notify(`Couldn't add the sprite draft to the shared asset library: ${error.message}`);
  }
}

function loadSpriteDraft() {
  const raw = localStorage.getItem("frameslice.spriteDraft");
  if (!raw) return;
  try {
    const saved = JSON.parse(raw);
    if ([16, 32, 64].includes(saved.size) && saved.pixels?.length === saved.size * saved.size) {
      spriteSize.value = saved.size;
      spritePixels.value = saved.pixels;
    }
  } catch {
    localStorage.removeItem("frameslice.spriteDraft");
  }
}

const mapCellCount = computed(() => mapDoc.value.width * mapDoc.value.height);

function drawMapPreview() {
  const canvas = mapCanvas.value;
  if (!canvas) return;
  const context = canvas.getContext("2d");
  drawMap(context, mapDoc.value, mapImages);
  if (mapGridVisible.value) {
    context.strokeStyle = "rgba(150, 145, 165, .62)";
    context.lineWidth = Math.max(1, mapDoc.value.tileW / 32);
    for (let x = 0; x <= canvas.width; x += mapDoc.value.tileW) {
      context.beginPath();
      context.moveTo(x, 0);
      context.lineTo(x, canvas.height);
      context.stroke();
    }
    for (let y = 0; y <= canvas.height; y += mapDoc.value.tileH) {
      context.beginPath();
      context.moveTo(0, y);
      context.lineTo(canvas.width, y);
      context.stroke();
    }
  }
  if (mapHovered.value) {
    context.strokeStyle = "#c4b5fd";
    context.lineWidth = Math.max(2, mapDoc.value.tileW / 16);
    context.strokeRect(
      mapHovered.value.x * mapDoc.value.tileW + 1,
      mapHovered.value.y * mapDoc.value.tileH + 1,
      mapDoc.value.tileW - 2,
      mapDoc.value.tileH - 2,
    );
  }
}

function drawMapProjection() {
  const canvas = mapProjectionCanvas.value;
  if (!canvas || mapView.value !== "iso") return;
  const context = canvas.getContext("2d");
  drawIsometricMap(context);
}

function drawMapTile(context, tile, x, y, width = mapDoc.value.tileW, height = mapDoc.value.tileH) {
  const entry = mapTileEntries.value[tile];
  if (!entry) return false;
  const image = mapImages.get(entry.tileset.id);
  if (!image?.complete || !image.naturalWidth) return false;
  context.drawImage(
    image,
    entry.column * (entry.tileset.tileW || mapDoc.value.tileW),
    entry.row * (entry.tileset.tileH || mapDoc.value.tileH),
    entry.tileset.tileW || mapDoc.value.tileW,
    entry.tileset.tileH || mapDoc.value.tileH,
    x,
    y,
    width,
    height,
  );
  return true;
}

function drawIsometricMap(context) {
  const { width, height, tileW, tileH } = mapDoc.value;
  const halfHeight = tileH / 2;
  const depth = tileH / 4;
  const canvas = context.canvas;
  canvas.width = Math.max(1, Math.ceil((width + height) * tileW / 2));
  canvas.height = Math.max(1, Math.ceil((width + height) * tileH / 4 + tileH / 2));
  context.clearRect(0, 0, canvas.width, canvas.height);

  for (let diagonal = 0; diagonal < width + height - 1; diagonal += 1) {
    const minX = Math.max(0, diagonal - height + 1);
    const maxX = Math.min(width - 1, diagonal);
    for (let x = minX; x <= maxX; x += 1) {
      const y = diagonal - x;
      const left = (x - y + height - 1) * tileW / 2;
      const top = (x + y) * halfHeight / 2 + depth;
      const center = left + tileW / 2;
      const bottom = top + halfHeight;
      const cell = y * width + x;
      for (const layer of mapDoc.value.layers) {
        const tile = layer.visible ? layer.data[cell] : -1;
        if (tile < 0) continue;

        context.fillStyle = "rgba(0, 0, 0, .35)";
        context.beginPath();
        context.moveTo(left, top + halfHeight / 2);
        context.lineTo(center, bottom);
        context.lineTo(center, bottom + depth);
        context.lineTo(left, top + halfHeight / 2 + depth);
        context.closePath();
        context.fill();
        context.beginPath();
        context.moveTo(center, bottom);
        context.lineTo(left + tileW, top + halfHeight / 2);
        context.lineTo(left + tileW, top + halfHeight / 2 + depth);
        context.lineTo(center, bottom + depth);
        context.closePath();
        context.fill();

        context.save();
        context.beginPath();
        context.moveTo(center, top);
        context.lineTo(left + tileW, top + halfHeight / 2);
        context.lineTo(center, bottom);
        context.lineTo(left, top + halfHeight / 2);
        context.closePath();
        context.clip();
        drawMapTile(context, tile, left, top, tileW, tileH);
        context.restore();
      }
    }
  }
}

function openMapContextMenu(event) {
  const rect = event.currentTarget.getBoundingClientRect();
  mapContextMenu.value = {
    open: true,
    x: Math.max(4, Math.min(event.clientX - rect.left, rect.width - 190)),
    y: Math.max(4, Math.min(event.clientY - rect.top, rect.height - 88)),
  };
}

function chooseMapView(view) {
  mapHovered.value = null;
  mapContextMenu.value.open = false;
  if (view === "top") {
    closeMapViewDialog();
    return;
  }
  mapView.value = "iso";
  mapProjectionZoom.value = 100;
  nextTick(drawMapProjection);
}

function closeMapViewDialog() {
  mapView.value = "top";
  mapHovered.value = null;
  drawMapPreview();
}

function closeMapContextMenu() {
  mapContextMenu.value.open = false;
}

function handleMapEscape(event) {
  if (event.key !== "Escape") return;
  if (mapView.value !== "top") closeMapViewDialog();
  else closeMapContextMenu();
}

function handleEditorUndo(event) {
  if ((!event.ctrlKey && !event.metaKey) || event.key.toLowerCase() !== "z" || event.shiftKey || event.defaultPrevented) return;
  if (event.target instanceof HTMLElement && event.target.closest("input:not([type='range']):not([type='checkbox']), textarea, select, [contenteditable='true']")) return;
  const undo = {
    slicer: undoSlicer,
    sprite: undoSprite,
    animation: null,
    map: undoMap,
    background: undoBackground,
  }[workspace.value];
  if (undo?.()) event.preventDefault();
}

function disableNativeContextMenu(event) {
  event.preventDefault();
}

function saveMapHistory() {
  mapUndo.value.push({
    width: mapDoc.value.width,
    height: mapDoc.value.height,
    layers: mapDoc.value.layers.map((layer) => ({ ...layer, data: [...layer.data] })),
  });
  if (mapUndo.value.length > 60) mapUndo.value.shift();
  mapRedo.value = [];
}

function mapPoint(event) {
  const rect = mapCanvas.value.getBoundingClientRect();
  return {
    x: Math.floor(((event.clientX - rect.left) / rect.width) * mapDoc.value.width),
    y: Math.floor(((event.clientY - rect.top) / rect.height) * mapDoc.value.height),
  };
}

function floodMap(layer, start, replacement) {
  const target = layer.data[start];
  if (target === replacement) return;
  const width = mapDoc.value.width;
  const height = mapDoc.value.height;
  const queue = [start];
  const seen = new Uint8Array(width * height);
  while (queue.length) {
    const index = queue.pop();
    if (seen[index] || layer.data[index] !== target) continue;
    seen[index] = 1;
    layer.data[index] = replacement;
    const x = index % width;
    const y = Math.floor(index / width);
    if (x > 0) queue.push(index - 1);
    if (x + 1 < width) queue.push(index + 1);
    if (y > 0) queue.push(index - width);
    if (y + 1 < height) queue.push(index + width);
  }
}

function applyMapPoint(point, redraw = true) {
  if (point.x < 0 || point.y < 0 || point.x >= mapDoc.value.width || point.y >= mapDoc.value.height) return;
  if (!mapDoc.value.tilesets.length && mapTool.value !== "eraser") {
    notify("Add a tileset before painting the map.");
    return;
  }
  const layer = mapDoc.value.layers[mapLayer.value];
  const index = point.y * mapDoc.value.width + point.x;
  if (mapTool.value === "eyedropper") {
    if (layer.data[index] >= 0) selectMapTile(layer.data[index]);
    else mapTool.value = "pencil";
  } else if (mapTool.value === "fill") {
    floodMap(layer, index, mapSelectedTile.value);
  } else if (mapTool.value === "eraser") {
    layer.data[index] = -1;
  } else {
    paintMapRegion(layer, point);
  }
  if (redraw) drawMapPreview();
}

function paintMapRegion(layer, origin) {
  const region = mapBrushRegion.value;
  const tilesetInfo = getMapTilesetInfo(region.tilesetId);
  if (!tilesetInfo) return;
  const { tileset, offset } = tilesetInfo;
  for (let row = 0; row < region.height; row += 1) {
    for (let column = 0; column < region.width; column += 1) {
      const mapX = origin.x + column;
      const mapY = origin.y + row;
      const atlasX = region.x + column;
      const atlasY = region.y + row;
      if (
        mapX >= mapDoc.value.width ||
        mapY >= mapDoc.value.height ||
        atlasX >= tileset.columns ||
        atlasY >= tileset.rows
      ) continue;
      layer.data[mapY * mapDoc.value.width + mapX] =
        offset + atlasY * tileset.columns + atlasX;
    }
  }
}

function startMapStroke(event) {
  if (mapView.value !== "top" || event.button !== 0) return;
  if (mapTool.value !== "eyedropper") saveMapHistory();
  mapPointerDown.value = true;
  mapStrokePointerId = event.pointerId;
  mapStrokeTool = mapTool.value;
  mapStrokeLastPoint = mapPoint(event);
  event.currentTarget.setPointerCapture(event.pointerId);
  applyMapPoint(mapStrokeLastPoint);
}

function sameMapPoint(left, right) {
  return left?.x === right?.x && left?.y === right?.y;
}

function paintMapLine(start, end) {
  let x = start.x;
  let y = start.y;
  const dx = Math.abs(end.x - start.x);
  const sx = start.x < end.x ? 1 : -1;
  const dy = -Math.abs(end.y - start.y);
  const sy = start.y < end.y ? 1 : -1;
  let error = dx + dy;

  while (x !== end.x || y !== end.y) {
    const doubledError = 2 * error;
    if (doubledError >= dy) {
      error += dy;
      x += sx;
    }
    if (doubledError <= dx) {
      error += dx;
      y += sy;
    }
    applyMapPoint({ x, y }, false);
  }
  drawMapPreview();
}

function moveMapStroke(event) {
  if (mapView.value !== "top") return;
  const point = mapPoint(event);
  const previousHover = mapHovered.value;
  mapHovered.value = point;
  if (mapPointerDown.value && mapStrokePointerId === event.pointerId) {
    if (mapStrokeTool !== "fill" && mapStrokeTool !== "eyedropper" && !sameMapPoint(mapStrokeLastPoint, point)) {
      if (mapDoc.value.tilesets.length || mapStrokeTool === "eraser") {
        paintMapLine(mapStrokeLastPoint, point);
      }
      mapStrokeLastPoint = point;
    } else if (!sameMapPoint(previousHover, point)) {
      drawMapPreview();
    }
    return;
  }
  if (!sameMapPoint(previousHover, point)) drawMapPreview();
}

function endMapStroke(event) {
  if (mapStrokePointerId !== event.pointerId) return;
  mapPointerDown.value = false;
  mapStrokePointerId = null;
  mapStrokeLastPoint = null;
}

function selectMapTile(index) {
  mapSelectedTile.value = index;
  const entry = mapTileEntries.value[index];
  if (entry) {
    mapActiveTilesetId.value = entry.tileset.id;
    mapBrushRegion.value = {
      tilesetId: entry.tileset.id,
      x: entry.column,
      y: entry.row,
      width: 1,
      height: 1,
    };
    statusMessage.value = `Selected tile ${entry.local + 1} · click or drag on the map to place it.`;
  }
  mapTool.value = "pencil";
}

function selectMapRegion(region) {
  mapBrushRegion.value = { ...region, tilesetId: selectedTilesetId.value };
  const tilesetInfo = getMapTilesetInfo(selectedTilesetId.value);
  if (tilesetInfo && region.x < tilesetInfo.tileset.columns && region.y < tilesetInfo.tileset.rows) {
    mapSelectedTile.value =
      tilesetInfo.offset + region.y * tilesetInfo.tileset.columns + region.x;
    statusMessage.value = `Selected ${region.width} × ${region.height} tile area · click or drag on the map to stamp it.`;
  }
  mapTool.value = "pencil";
}

function selectMapTileset(tilesetId) {
  mapActiveTilesetId.value = tilesetId;
  const tilesetInfo = getMapTilesetInfo(tilesetId);
  if (tilesetInfo) selectMapTile(tilesetInfo.offset);
}

function undoMap() {
  if (!mapUndo.value.length) return false;
  mapRedo.value.push({
    width: mapDoc.value.width,
    height: mapDoc.value.height,
    layers: mapDoc.value.layers.map((layer) => ({ ...layer, data: [...layer.data] })),
  });
  const previous = mapUndo.value.pop();
  mapDoc.value.width = previous.width;
  mapDoc.value.height = previous.height;
  mapDoc.value.layers = previous.layers.map((layer) => ({ ...layer, data: [...layer.data] }));
  mapLayer.value = Math.min(mapLayer.value, mapDoc.value.layers.length - 1);
  mapWidthInput.value = mapDoc.value.width;
  mapHeightInput.value = mapDoc.value.height;
  drawMapPreview();
  return true;
}

function redoMap() {
  if (!mapRedo.value.length) return;
  mapUndo.value.push({
    width: mapDoc.value.width,
    height: mapDoc.value.height,
    layers: mapDoc.value.layers.map((layer) => ({ ...layer, data: [...layer.data] })),
  });
  const next = mapRedo.value.pop();
  mapDoc.value.width = next.width;
  mapDoc.value.height = next.height;
  mapDoc.value.layers = next.layers.map((layer) => ({ ...layer, data: [...layer.data] }));
  mapLayer.value = Math.min(mapLayer.value, mapDoc.value.layers.length - 1);
  mapWidthInput.value = mapDoc.value.width;
  mapHeightInput.value = mapDoc.value.height;
  drawMapPreview();
}

async function addMapTileset(file = null, libraryAssetId = null) {
  try {
    const picked = file
      ? { name: file.name, bytes: new Uint8Array(await file.arrayBuffer()), file }
      : await pickFile("image");
    if (!picked) return;
    if (picked.bytes.byteLength > 64 * 1024 * 1024) {
      throw new Error("Tileset images must be smaller than 64 MB.");
    }
    if (
      !Number.isInteger(mapSourceTileWidth.value) ||
      !Number.isInteger(mapSourceTileHeight.value) ||
      mapSourceTileWidth.value < 1 ||
      mapSourceTileHeight.value < 1 ||
      mapSourceTileWidth.value > 512 ||
      mapSourceTileHeight.value > 512
    ) {
      throw new Error("Tile source width and height must be between 1 and 512 pixels.");
    }
    const src = bytesToDataUrl(picked.bytes, picked.name);
    const image = await loadImage(src);
    if (image.naturalWidth > 4096 || image.naturalHeight > 4096 || image.naturalWidth * image.naturalHeight > 16_777_216) {
      throw new Error("Tileset dimensions must be at most 4096 × 4096 pixels.");
    }
    const columns = Math.floor(image.naturalWidth / mapSourceTileWidth.value);
    const rows = Math.floor(image.naturalHeight / mapSourceTileHeight.value);
    if (!columns || !rows) {
      throw new Error(
        `This image is ${image.naturalWidth} × ${image.naturalHeight}px, smaller than one ${mapSourceTileWidth.value} × ${mapSourceTileHeight.value}px tile.`,
      );
    }
    const tilesetId = crypto.randomUUID();
    if (!libraryAssetId) {
      await saveProjectAsset({
        id: tilesetId,
        blob: picked.file ?? new Blob([picked.bytes], { type: picked.file?.type || "image/png" }),
        name: picked.name,
        kind: "tileset",
        details: {
          source: "Map creator",
          tileWidth: mapSourceTileWidth.value,
          tileHeight: mapSourceTileHeight.value,
          columns,
          rows,
        },
      });
    }
    const tileset = {
      id: tilesetId,
      name: picked.name,
      src,
      tileW: mapSourceTileWidth.value,
      tileH: mapSourceTileHeight.value,
      columns,
      rows,
    };
    mapDoc.value.tilesets.push(tileset);
    mapImages.set(tileset.id, image);
    mapActiveTilesetId.value = tileset.id;
    mapSelectedTile.value = mapTileEntries.value.find((tile) => tile.tileset.id === tileset.id)?.index ?? -1;
    mapBrushRegion.value = { tilesetId: tileset.id, x: 0, y: 0, width: 1, height: 1 };
    await nextTick();
    drawMapPreview();
    notify(`Added ${picked.name} · ${columns * rows} tiles. Select a tile, then click or drag on the map.`);
  } catch (error) {
    notify(`Couldn't add tileset: ${error.message}`);
  }
}

async function addMapTilesetFromLibrary(assetId) {
  try {
    await addMapTileset(await getAssetFile(assetId), assetId);
  } catch (error) {
    notify(`Couldn't use shared image as a tileset: ${error.message}`);
  }
}

function removeMapTileset(tilesetId) {
  const index = mapDoc.value.tilesets.findIndex((tileset) => tileset.id === tilesetId);
  if (index < 0) return;
  const tileset = mapDoc.value.tilesets[index];
  const offset = mapDoc.value.tilesets
    .slice(0, index)
    .reduce((total, item) => total + item.columns * item.rows, 0);
  const tileCount = tileset.columns * tileset.rows;
  let clearedPlacedTiles = false;

  mapDoc.value.layers.forEach((layer) => {
    layer.data = layer.data.map((tile) => {
      if (tile >= offset && tile < offset + tileCount) {
        clearedPlacedTiles = true;
        return -1;
      }
      return tile >= offset + tileCount ? tile - tileCount : tile;
    });
  });
  mapDoc.value.tilesets.splice(index, 1);
  mapImages.delete(tilesetId);
  mapUndo.value = [];
  mapRedo.value = [];

  const activeTileset = mapDoc.value.tilesets.find((item) => item.id === mapActiveTilesetId.value);
  const fallback = activeTileset ?? mapDoc.value.tilesets[Math.min(index, mapDoc.value.tilesets.length - 1)];
  if (fallback) {
    selectMapTileset(fallback.id);
  } else {
    mapActiveTilesetId.value = "";
    mapSelectedTile.value = -1;
    mapBrushRegion.value = { tilesetId: "", x: 0, y: 0, width: 1, height: 1 };
  }

  notify(clearedPlacedTiles ? `Removed ${tileset.name}; map cells using it were cleared.` : `Removed ${tileset.name}.`);
  nextTick(() => {
    drawMapPreview();
    drawMapProjection();
  });
}

function resizeMap() {
  const width = Number(mapWidthInput.value);
  const height = Number(mapHeightInput.value);
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || width > 500 || height > 500) {
    notify("Map dimensions must be between 1 and 500 tiles.");
    return;
  }
  saveMapHistory();
  for (const layer of mapDoc.value.layers) {
    const data = Array(width * height).fill(-1);
    for (let y = 0; y < Math.min(height, mapDoc.value.height); y += 1) {
      for (let x = 0; x < Math.min(width, mapDoc.value.width); x += 1) {
        data[y * width + x] = layer.data[y * mapDoc.value.width + x];
      }
    }
    layer.data = data;
  }
  mapDoc.value.width = width;
  mapDoc.value.height = height;
  drawMapPreview();
}

function addMapLayer() {
  if (mapDoc.value.layers.length >= 64) return;
  saveMapHistory();
  mapDoc.value.layers.push({
    id: crypto.randomUUID(),
    name: `Layer ${mapDoc.value.layers.length + 1}`,
    visible: true,
    data: Array(mapCellCount.value).fill(-1),
  });
  mapLayer.value = mapDoc.value.layers.length - 1;
}

function deleteMapLayer(index) {
  if (mapDoc.value.layers.length <= 1) return;
  saveMapHistory();
  mapDoc.value.layers.splice(index, 1);
  mapLayer.value = Math.min(mapLayer.value, mapDoc.value.layers.length - 1);
  drawMapPreview();
}

function toggleMapLayerVisibility(layer) {
  saveMapHistory();
  layer.visible = !layer.visible;
  drawMapPreview();
}

function newMap() {
  mapDoc.value = createMap();
  mapImages.clear();
  mapLayer.value = 0;
  mapSelectedTile.value = -1;
  mapActiveTilesetId.value = "";
  mapBrushRegion.value = { tilesetId: "", x: 0, y: 0, width: 1, height: 1 };
  mapUndo.value = [];
  mapRedo.value = [];
  mapWidthInput.value = mapDoc.value.width;
  mapHeightInput.value = mapDoc.value.height;
  mapSourceTileWidth.value = mapDoc.value.tileW;
  mapSourceTileHeight.value = mapDoc.value.tileH;
  nextTick(drawMapPreview);
}

async function saveMap() {
  try {
    const content = JSON.stringify(mapDoc.value, null, 2);
    await saveProjectAsset({
      blob: new Blob([content], { type: "application/json" }),
      name: "map.slcmap",
      kind: "map",
      details: { source: "Map creator", width: mapDoc.value.width, height: mapDoc.value.height },
    });
    const path = await saveTextFile(content, "map.slcmap");
    if (path) {
      projectPath.value = path;
      notify(`Saved map to ${path}.`);
    }
  } catch (error) {
    notify(`Couldn't save map: ${error.message}`);
  }
}

async function openMap() {
  try {
    const picked = await pickFile("map");
    if (!picked) return;
    const parsed = validateMap(JSON.parse(new TextDecoder().decode(picked.bytes)));
    mapDoc.value = parsed;
    mapUndo.value = [];
    mapRedo.value = [];
    mapImages.clear();
    for (const tileset of parsed.tilesets) mapImages.set(tileset.id, await loadImage(tileset.src));
    mapLayer.value = 0;
    mapSelectedTile.value = parsed.tilesets.length ? 0 : -1;
    mapActiveTilesetId.value = parsed.tilesets[0]?.id ?? "";
    mapBrushRegion.value = parsed.tilesets[0]
      ? { tilesetId: parsed.tilesets[0].id, x: 0, y: 0, width: 1, height: 1 }
      : { tilesetId: "", x: 0, y: 0, width: 1, height: 1 };
    mapWidthInput.value = parsed.width;
    mapHeightInput.value = parsed.height;
    mapSourceTileWidth.value = parsed.tilesets[0]?.tileW || parsed.tileW;
    mapSourceTileHeight.value = parsed.tilesets[0]?.tileH || parsed.tileH;
    await router.push({ name: "studio", params: { workspace: "map" } });
    await nextTick();
    drawMapPreview();
    notify(`Opened ${picked.name}.`);
  } catch (error) {
    notify(`Couldn't open map: ${error.message}`);
  }
}

async function chooseBackgroundImage(file = null, libraryAssetId = null) {
  try {
    const picked = file
      ? { name: file.name, bytes: new Uint8Array(await file.arrayBuffer()), file }
      : await pickFile("image");
    if (!picked) return;
    const image = await loadImage(bytesToDataUrl(picked.bytes, picked.name));
    if (!libraryAssetId) {
      await saveProjectAsset({
        blob: picked.file ?? new Blob([picked.bytes], { type: picked.file?.type || "image/png" }),
        name: picked.name,
        kind: "image",
        details: { source: "Background remover", width: image.width, height: image.height },
      });
    }
    bgImage.value = image;
    bgImageName.value = picked.name;
    bgProcessed.value = false;
    bgSettingsUndo.value = [];
    await router.push({ name: "studio", params: { workspace: "background" } });
    await nextTick();
    drawBackground();
  } catch (error) {
    notify(`Couldn't open background image: ${error.message}`);
  }
}

async function chooseBackgroundFromLibrary(assetId) {
  try {
    await chooseBackgroundImage(await getAssetFile(assetId), assetId);
  } catch (error) {
    notify(`Couldn't use shared image in the background remover: ${error.message}`);
  }
}

async function importSpriteFromLibrary(assetId) {
  let imageUrl = "";
  try {
    const asset = await getProjectAsset(assetId);
    if (!asset) throw new Error("That asset is no longer available in the shared library.");
    if (!asset.mimeType.startsWith("image/")) throw new Error("Choose an image asset.");
    imageUrl = URL.createObjectURL(asset.blob);
    const image = await loadImage(imageUrl);
    saveSpriteHistory();
    const size = image.naturalWidth > 32 || image.naturalHeight > 32 ? 64
      : image.naturalWidth > 16 || image.naturalHeight > 16 ? 32
        : 16;
    spriteSize.value = size;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) throw new Error("Canvas rendering is unavailable.");
    context.imageSmoothingEnabled = false;
    const scale = Math.min(size / image.naturalWidth, size / image.naturalHeight);
    const width = Math.max(1, Math.round(image.naturalWidth * scale));
    const height = Math.max(1, Math.round(image.naturalHeight * scale));
    context.drawImage(image, Math.floor((size - width) / 2), Math.floor((size - height) / 2), width, height);
    const { data } = context.getImageData(0, 0, size, size);
    spritePixels.value = Array.from({ length: size * size }, (_, index) => {
      const offset = index * 4;
      if (data[offset + 3] < 128) return null;
      return `#${[data[offset], data[offset + 1], data[offset + 2]]
        .map((channel) => channel.toString(16).padStart(2, "0"))
        .join("")}`;
    });
    await nextTick(drawSprite);
    notify(`Loaded ${asset.name} into the sprite creator.`);
  } catch (error) {
    notify(`Couldn't import shared image into the sprite creator: ${error.message}`);
  } finally {
    if (imageUrl) URL.revokeObjectURL(imageUrl);
  }
}

async function saveAnimationAsset({ blob, name, frameCount, frameDuration }) {
  try {
    await saveProjectAsset({
      blob,
      name,
      kind: "animation",
      details: { source: "Sprite animator", frameCount, frameDuration },
    });
    await refreshProjectAssets();
    notify(`${name} added to the shared asset library.`);
  } catch (error) {
    notify(`Couldn't save animation to the shared asset library: ${error.message}`);
  }
}

function drawBackground() {
  const canvas = bgCanvas.value;
  if (!canvas || !bgImage.value) return;
  canvas.width = bgImage.value.naturalWidth;
  canvas.height = bgImage.value.naturalHeight;
  const context = canvas.getContext("2d");
  context.clearRect(0, 0, canvas.width, canvas.height);
  const cell = 16;
  for (let y = 0; y < canvas.height; y += cell) {
    for (let x = 0; x < canvas.width; x += cell) {
      context.fillStyle = ((x / cell + y / cell) % 2) ? "#46424f" : "#34313d";
      context.fillRect(x, y, cell, cell);
    }
  }
  context.drawImage(bgImage.value, 0, 0);
}

function processBackground() {
  if (!bgCanvas.value || !bgImage.value) return;
  const canvas = bgCanvas.value;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  const imageData = context.getImageData(0, 0, canvas.width, canvas.height);
  try {
    const result = removeEdgeBackground(imageData, bgTolerance.value, bgAlphaCutoff.value, bgTrimFringe.value);
    context.putImageData(result.imageData, 0, 0);
    bgProcessed.value = true;
    notify(`Removed ${result.removed.toLocaleString()} pixels matching ${result.sampledColor}.`);
  } catch (error) {
    notify(`Couldn't remove background: ${error.message}`);
  }
}

function undoBackground() {
  if (bgProcessed.value && bgImage.value) {
    bgProcessed.value = false;
    drawBackground();
    return true;
  }
  const previous = bgSettingsUndo.value.pop();
  if (!previous) return false;
  bgTolerance.value = previous.tolerance;
  bgAlphaCutoff.value = previous.alphaCutoff;
  bgTrimFringe.value = previous.trimFringe;
  return true;
}

function updateBackgroundSetting(setting, value) {
  const previous = {
    tolerance: bgTolerance.value,
    alphaCutoff: bgAlphaCutoff.value,
    trimFringe: bgTrimFringe.value,
  };
  if (previous[setting] === value) return;
  bgSettingsUndo.value.push(previous);
  if (bgSettingsUndo.value.length > 60) bgSettingsUndo.value.shift();
  if (setting === "tolerance") bgTolerance.value = value;
  else if (setting === "alphaCutoff") bgAlphaCutoff.value = value;
  else bgTrimFringe.value = value;
}

function downloadCanvas(canvas, filename, type = "image/png") {
  return canvasBlob(canvas, type).then((blob) => downloadBlob(blob, filename));
}

async function exportSprite() {
  if (!spriteCanvas.value) return;
  try {
    const blob = await canvasBlob(spriteCanvas.value, "image/png");
    const filename = `sprite-${spriteSize.value}x${spriteSize.value}.png`;
    await saveProjectAsset({
      blob,
      name: filename,
      kind: "sprite",
      details: { source: "Sprite creator", width: spriteSize.value, height: spriteSize.value },
    });
    downloadBlob(blob, filename);
    notify("Sprite exported as PNG.");
  } catch (error) {
    notify(`Couldn't export sprite or add it to the shared asset library: ${error.message}`);
  }
}

async function exportBackground() {
  if (!bgCanvas.value) return;
  try {
    const blob = await canvasBlob(bgCanvas.value, "image/png");
    const filename = `${safeName(bgImageName.value)}-transparent.png`;
    await saveProjectAsset({
      blob,
      name: filename,
      kind: "background",
      details: { source: "Background remover", transparent: true },
    });
    downloadBlob(blob, filename);
    notify("Transparent PNG exported and added to the shared asset library.");
  } catch (error) {
    notify(`Couldn't export PNG or add it to the shared asset library: ${error.message}`);
  }
}


async function saveCurrent() {
  closeMenu();
  if (workspace.value === "map") return saveMap();
  return saveProject();
}

async function saveAs() {
  closeMenu();
  if (workspace.value === "map") return saveMap();
  return saveProject();
}

async function exportCurrent(format) {
  closeMenu();
  if (workspace.value === "slicer") return exportSlices(format);
  if (workspace.value === "sprite") return exportSprite();
  if (workspace.value === "map") {
    await nextTick(drawMapPreview);
    if (mapCanvas.value) {
      const blob = await canvasBlob(mapCanvas.value, "image/png");
      await saveProjectAsset({
        blob,
        name: "map.png",
        kind: "map",
        details: { source: "Map creator", format: "PNG" },
      });
      await saveImageFile(blob, "map.png");
    }
    return;
  }
  if (workspace.value === "background") return exportBackground();
}

function runMenuAction(action) {
  closeMenu();
  if (action === "new") newProject();
  else if (action === "open") openProject();
  else if (action === "save") saveCurrent();
  else if (action === "save-as") saveAs();
  else if (action === "png") exportCurrent("png");
  else if (action === "jpg") exportCurrent("jpg");
  else if (action === "zoom-in") {
    project.zoom = Math.min(200, project.zoom + 10);
    drawSlicer();
  } else if (action === "zoom-out") {
    project.zoom = Math.max(25, project.zoom - 10);
    drawSlicer();
  }
}

function changeSlicerPage(delta) {
  const pageCount = Math.max(1, Math.ceil(totalSlices.value / 48));
  slicerPreviewPage.value = Math.max(0, Math.min(pageCount - 1, slicerPreviewPage.value + delta));
  refreshSlicePreviews();
}

watch(
  () => workspace.value,
  () => nextTick(renderActiveWorkspace),
);
watch(
  () => [bgTolerance.value, bgAlphaCutoff.value, bgTrimFringe.value],
  () => {
    if (bgProcessed.value) {
      bgProcessed.value = false;
      nextTick(drawBackground);
    }
  },
);

let unsubscribeAssetLibrary = null;
onMounted(() => {
  void getDashboardSession()
    .then((session) => {
      if (!session) return;
      let displayName = session.name;
      try {
        const profiles = JSON.parse(localStorage.getItem("frameslice.profiles") || "{}");
        if (typeof profiles[session.id]?.name === "string") displayName = profiles[session.id].name;
      } catch {
        localStorage.removeItem("frameslice.profiles");
        notify("Couldn't read local profile preferences; using the account display name.");
      }
      user.value = {
        ...session,
        name: displayName,
      };
      void refreshProjectAssets();
      unsubscribeAssetLibrary = subscribeToAssetChanges(() => {
        void refreshProjectAssets();
      });
    })
    .catch((error) => notify(`Couldn't verify dashboard session: ${error.message}`))
    .finally(() => {
      sessionReady.value = true;
      nextTick(renderActiveWorkspace);
    });
  window.addEventListener("keydown", handleMapEscape);
  window.addEventListener("keydown", handleEditorUndo);
  window.addEventListener("contextmenu", disableNativeContextMenu, true);
  loadSpriteDraft();
  nextTick(renderActiveWorkspace);
});

onUnmounted(() => {
  unsubscribeAssetLibrary?.();
  unsubscribeAssetLibrary = null;
  window.removeEventListener("keydown", handleMapEscape);
  window.removeEventListener("keydown", handleEditorUndo);
  window.removeEventListener("contextmenu", disableNativeContextMenu, true);
});

  return {
    activeMapTiles,
    activeMenu,
    addMapLayer,
    addMapTileset,
    addMapTilesetFromLibrary,
    animationSlices,
    animationSourceImage,
    backgroundSettingsWidth,
    bgAlphaCutoff,
    bgCanvas,
    bgImage,
    bgImageName,
    bgProcessed,
    bgTolerance,
    bgTrimFringe,
    bgZoom,
    changeSlicerPage,
    chooseBackgroundImage,
    chooseBackgroundFromLibrary,
    chooseImage,
    chooseImageFromLibrary,
    chooseMapView,
    closeMapContextMenu,
    closeMapViewDialog,
    closeMenu,
    closeProfileEditor,
    closeSettingsDialog,
    deleteMapLayer,
    drawMapPreview,
    endCanvasPan,
    endGuideDrag,
    endMapStroke,
    endSpriteStroke,
    excludedAnimationCount,
    exportBackground,
    exportCurrent,
    exportSliceBackground,
    exportSlices,
    exportSprite,
    filledSpritePixels,
    guideCountLimit,
    imagePicker,
    imageAssets,
    importSpriteFromLibrary,
    mapBrushRegion,
    mapCanvas,
    mapContextMenu,
    mapDoc,
    mapGridVisible,
    mapHasPaintedTiles,
    mapHeightInput,
    mapHovered,
    mapInspectorWidth,
    mapLayer,
    mapPicker,
    mapProjectionCanvas,
    mapProjectionZoom,
    mapSourceTileHeight,
    mapSourceTileWidth,
    mapTool,
    mapView,
    mapViewLabel,
    mapWidthInput,
    mapZoom,
    moveCanvasPan,
    moveGuideDrag,
    moveMapStroke,
    moveSpriteStroke,
    newMap,
    newProject,
    newSprite,
    openMapContextMenu,
    openProfileEditor,
    openProject,
    processBackground,
    profileDialogOpen,
    profileEmail,
    profileError,
    profileName,
    project,
    projectAssets,
    projectPicker,
    redoSprite,
    removeMapTileset,
    removeSliceBackground,
    resizeMap,
    resizeSprite,
    runMenuAction,
    saveAs,
    saveCurrent,
    saveAnimationAsset,
    saveMap,
    saveProfile,
    saveSpriteDraft,
    selectMapRegion,
    selectMapTileset,
    selectedTileset,
    selectedTilesetId,
    setGuideCount,
    setGuideCountValue,
    settingsDialogOpen,
    showAppSettings,
    sidebarCollapsed,
    signIn,
    signOut,
    slicePreviews,
    slicerCanvas,
    slicerPanelWidth,
    slicerPreviewPage,
    sourceImage,
    spriteCanvas,
    spriteColor,
    spriteInspectorWidth,
    spriteMirrorX,
    spriteMirrorY,
    spritePreviewCanvas,
    spriteRedo,
    spriteSize,
    spriteTool,
    spriteToolsWidth,
    spriteUndo,
    spriteZoom,
    startCanvasPan,
    startGuideDrag,
    startMapStroke,
    startSpriteStroke,
    statusMessage,
    switchWorkspace,
    toast,
    toggleAnimationSlice,
    toggleMapLayerVisibility,
    toggleMenu,
    toggleSidebar,
    totalSlices,
    undoSprite,
    updateBackgroundSetting,
    user,
    sessionReady,
    workspace,
    workspaceSidebarWidth,
    workspaceName,
    workspaces,
    zoomCanvas,
  };
}
