<script setup>
import { computed, nextTick, onMounted, onUnmounted, reactive, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { isTauri } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { join } from "@tauri-apps/api/path";
import { open as openDialog, save as saveDialog } from "@tauri-apps/plugin-dialog";
import { readFile, readTextFile, writeFile, writeTextFile } from "@tauri-apps/plugin-fs";
import AuthScreen from "./components/auth/AuthScreen.vue";
import Button from "./components/ui/Button.vue";
import Dialog from "./components/ui/Dialog.vue";
import Input from "./components/ui/Input.vue";
import PanelResizeHandle from "./components/layout/PanelResizeHandle.vue";
import WorkspaceSidebar from "./components/layout/WorkspaceSidebar.vue";
import BackgroundSettings from "./components/workspaces/background/BackgroundSettings.vue";
import MapAtlasDock from "./components/workspaces/map/MapAtlasDock.vue";
import MapSizePanel from "./components/workspaces/map/MapSizePanel.vue";
import MapTilesetSidebar from "./components/workspaces/map/MapTilesetSidebar.vue";
import SlicePreviewPanel from "./components/workspaces/slicer/SlicePreviewPanel.vue";
import SpriteAnimationWorkspace from "./components/workspaces/sprite/SpriteAnimationWorkspace.vue";
import SpriteToolsPanel from "./components/workspaces/sprite/SpriteToolsPanel.vue";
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
} from "./engine.js";

const workspaces = [
  { id: "slicer", label: "Image slicer", icon: "SL" },
  { id: "sprite", label: "Sprite creator", icon: "SP" },
  { id: "animation", label: "Sprite animator", icon: "SA" },
  { id: "map", label: "Map creator", icon: "MP" },
  { id: "background", label: "Background remover", icon: "BG" },
];
function readSession() {
  try {
    const session = JSON.parse(localStorage.getItem("frameslice.session") || "null");
    return typeof session?.email === "string" && typeof session?.name === "string" ? session : null;
  } catch {
    localStorage.removeItem("frameslice.session");
    return null;
  }
}

const route = useRoute();
const router = useRouter();
const user = ref(readSession());
const authMode = computed(() => route.name === "register" ? "register" : "login");
const authName = ref("");
const authEmail = ref("");
const authPassword = ref("");
const authError = ref("");
const profileDialogOpen = ref(false);
const settingsDialogOpen = ref(false);
const profileName = ref("");
const profileEmail = ref("");
const profileError = ref("");
const workspace = computed(() => typeof route.params.workspace === "string" ? route.params.workspace : "slicer");
const sidebarCollapsed = ref(false);
const activeMenu = ref("");
const canvasPan = ref(null);
const statusMessage = ref("Ready · local workspace");
const toast = ref("");
const project = reactive(createProject());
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

function notify(message) {
  statusMessage.value = message;
  toast.value = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.value = "";
  }, 3200);
}

function closeMenu() {
  activeMenu.value = "";
}

function toggleMenu(name) {
  activeMenu.value = activeMenu.value === name ? "" : name;
}

function toggleSidebar() {
  sidebarCollapsed.value = !sidebarCollapsed.value;
}

function switchWorkspace(name) {
  closeMenu();
  if (name === "animation") {
    animationSourceImage.value = sourceImage.value?.src ?? "";
    animationSlices.value = getAnimationSlices();
  }
  router.push({ name: "studio", params: { workspace: name } });
}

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

function zoomCanvas(event, editor) {
  if (!event.deltaY) return;
  if (event.shiftKey) {
    const viewport = event.currentTarget.closest(".canvas-viewport, .canvas-frame, .map-projection-stage");
    if (viewport) {
      viewport.scrollLeft += event.deltaY;
      viewport.scrollTop += event.deltaX;
    }
    return;
  }
  const delta = event.deltaY < 0 ? 10 : -10;
  const zoom = editor === "slicer"
    ? project.zoom
    : editor === "sprite"
      ? spriteZoom.value
      : editor === "map"
        ? mapZoom.value
        : editor === "map-preview"
          ? mapProjectionZoom.value
          : bgZoom.value;
  const maxZoom = editor === "slicer" ? 200 : 400;
  const nextZoom = Math.max(25, Math.min(maxZoom, zoom + delta));
  if (editor === "slicer") project.zoom = nextZoom;
  else if (editor === "sprite") spriteZoom.value = nextZoom;
  else if (editor === "map") mapZoom.value = nextZoom;
  else if (editor === "map-preview") mapProjectionZoom.value = nextZoom;
  else bgZoom.value = nextZoom;
}

function startCanvasPan(event) {
  if (event.button !== 1) return;
  const frame = event.currentTarget;
  const viewport = event.target.closest(".canvas-viewport, .canvas-frame, .map-projection-stage");
  if (!viewport) return;
  canvasPan.value = {
    frame,
    viewport,
    pointerId: event.pointerId,
    x: event.clientX,
    y: event.clientY,
    left: viewport.scrollLeft,
    top: viewport.scrollTop,
  };
  frame.setPointerCapture(event.pointerId);
  frame.classList.add("panning");
  event.preventDefault();
}

function moveCanvasPan(event) {
  const pan = canvasPan.value;
  if (!pan || pan.pointerId !== event.pointerId) return;
  pan.viewport.scrollLeft = pan.left - (event.clientX - pan.x);
  pan.viewport.scrollTop = pan.top - (event.clientY - pan.y);
}

function endCanvasPan(event) {
  const pan = canvasPan.value;
  if (!pan || pan.pointerId !== event.pointerId) return;
  pan.frame.classList.remove("panning");
  if (pan.frame.hasPointerCapture(event.pointerId)) pan.frame.releasePointerCapture(event.pointerId);
  canvasPan.value = null;
}

function base64FromBytes(bytes) {
  let binary = "";
  const chunkSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize));
  }
  return btoa(binary);
}

function bytesToDataUrl(bytes, name) {
  const extension = name.split(".").at(-1)?.toLowerCase();
  const mime = {
    png: "image/png",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    webp: "image/webp",
    gif: "image/gif",
    bmp: "image/bmp",
  }[extension] ?? "application/octet-stream";
  return `data:${mime};base64,${base64FromBytes(bytes)}`;
}

function fileNameFromPath(path) {
  return path.split(/[\\/]/).at(-1) || "image";
}

async function browserPick(inputRef) {
  return new Promise((resolve) => {
    const input = inputRef.value;
    if (!input) {
      resolve(null);
      return;
    }
    input.value = "";
    input.onchange = () => resolve(input.files?.[0] ?? null);
    input.click();
  });
}

async function pickFile(kind) {
  const filters = {
    image: [{ name: "Images", extensions: ["png", "jpg", "jpeg", "webp", "bmp"] }],
    project: [{ name: "FrameSlice project", extensions: ["slc"] }],
    map: [{ name: "FrameSlice map", extensions: ["slcmap"] }],
  }[kind];
  if (isTauri()) {
    const path = await openDialog({ multiple: false, filters });
    if (!path) return null;
    return {
      name: fileNameFromPath(path),
      bytes: await readFile(path),
      path,
    };
  }
  const input = kind === "project" ? projectPicker : kind === "map" ? mapPicker : imagePicker;
  const file = await browserPick(input);
  if (!file) return null;
  return { name: file.name, bytes: new Uint8Array(await file.arrayBuffer()), file };
}

function loadImage(source) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("The selected image could not be decoded."));
    image.src = source;
  });
}

async function chooseImage() {
  try {
    const picked = await pickFile("image");
    if (!picked) return;
    if (picked.bytes.byteLength > 64 * 1024 * 1024) throw new Error("Images must be smaller than 64 MB.");
    const dataUrl = bytesToDataUrl(picked.bytes, picked.name);
    const image = await loadImage(dataUrl);
    if (image.width > 4096 || image.height > 4096 || image.width * image.height > 16_777_216) {
      throw new Error("Image dimensions must be at most 4096 × 4096 pixels.");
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
    await saveImageFile(
      await canvasBlob(canvas, "image/png"),
      `${safeName(project.name)}-r${slice.row + 1}-c${slice.column + 1}-transparent.png`,
      "png",
    );
    notify(`Exported transparent row ${slice.row + 1}, column ${slice.column + 1}.`);
  } catch (error) {
    notify(`Couldn't export this transparent slice: ${error.message}`);
  }
}

function safeName(value) {
  return (value || "frameslice").trim().replace(/[^a-z0-9._-]+/gi, "-").replace(/^[.-]+|[.-]+$/g, "") || "frameslice";
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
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
    let directory = null;
    if (isTauri()) {
      directory = await openDialog({ directory: true, multiple: false, title: "Choose an export folder" });
      if (!directory) return;
    }
    for (const slice of slices) {
      const canvas = createSliceCanvas(slice);
      const mime = format === "jpg" ? "image/jpeg" : "image/png";
      const blob = await canvasBlob(canvas, mime);
      const filename = `${safeName(project.name)}-r${slice.row + 1}-c${slice.column + 1}.${format}`;
      if (directory) {
        await writeFile(await join(directory, filename), new Uint8Array(await blob.arrayBuffer()));
      } else {
        downloadBlob(blob, filename);
      }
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

async function saveTextFile(content, defaultName, extension, existingPath = "") {
  if (isTauri()) {
    const path = existingPath || await saveDialog({
      defaultPath: defaultName,
      filters: [{ name: extension.toUpperCase(), extensions: [extension] }],
    });
    if (!path) return "";
    await writeTextFile(path, content);
    return path;
  }
  downloadBlob(new Blob([content], { type: "application/json" }), defaultName);
  return defaultName;
}

async function saveProject(asNew = false) {
  try {
    const content = JSON.stringify(projectSnapshot(), null, 2);
    projectPath.value = await saveTextFile(
      content,
      `${safeName(project.name)}.slc`,
      "slc",
      asNew ? "" : projectPath.value,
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

function saveSpriteDraft() {
  localStorage.setItem("frameslice.spriteDraft", JSON.stringify({
    size: spriteSize.value,
    pixels: spritePixels.value,
  }));
  notify("Sprite draft saved on this device.");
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
  if (!user.value) return;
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

async function addMapTileset(file = null) {
  try {
    const picked = file
      ? { name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) }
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
    const tileset = {
      id: crypto.randomUUID(),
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

async function saveMap(asNew = false) {
  try {
    const content = JSON.stringify(mapDoc.value, null, 2);
    const path = await saveTextFile(content, "map.slcmap", "slcmap", asNew ? "" : projectPath.value);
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

async function chooseBackgroundImage() {
  try {
    const picked = await pickFile("image");
    if (!picked) return;
    bgImage.value = await loadImage(bytesToDataUrl(picked.bytes, picked.name));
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
    if (isTauri()) {
      const path = await saveDialog({
        defaultPath: `sprite-${spriteSize.value}x${spriteSize.value}.png`,
        filters: [{ name: "PNG image", extensions: ["png"] }],
      });
      if (path) await writeFile(path, new Uint8Array(await blob.arrayBuffer()));
    } else {
      downloadBlob(blob, `sprite-${spriteSize.value}x${spriteSize.value}.png`);
    }
    notify("Sprite exported as PNG.");
  } catch (error) {
    notify(`Couldn't export sprite: ${error.message}`);
  }
}

async function exportBackground() {
  if (!bgCanvas.value) return;
  try {
    const blob = await canvasBlob(bgCanvas.value, "image/png");
    if (isTauri()) {
      const path = await saveDialog({
        defaultPath: `${safeName(bgImageName.value).replace(/\.[^.]+$/, "")}-transparent.png`,
        filters: [{ name: "PNG image", extensions: ["png"] }],
      });
      if (path) await writeFile(path, new Uint8Array(await blob.arrayBuffer()));
    } else {
      downloadBlob(blob, `${safeName(bgImageName.value)}-transparent.png`);
    }
    notify("Transparent PNG exported.");
  } catch (error) {
    notify(`Couldn't export PNG: ${error.message}`);
  }
}

async function authenticate() {
  authError.value = "";
  const email = authEmail.value.trim().toLowerCase();
  const name = authName.value.trim();
  const password = authPassword.value;
  if (!email || !password || (authMode.value === "register" && !name)) {
    authError.value = "Complete all required fields.";
    return;
  }
  try {
    const accounts = JSON.parse(localStorage.getItem("frameslice.accounts") || "{}");
    if (authMode.value === "register") {
      if (password.length < 8) {
        authError.value = "Use a password with at least 8 characters.";
        return;
      }
      if (accounts[email]) {
        authError.value = "An account with that email already exists.";
        return;
      }
      const salt = crypto.getRandomValues(new Uint8Array(16));
      accounts[email] = {
        name,
        salt: base64FromBytes(salt),
        hash: await hashPassword(password, salt),
      };
      localStorage.setItem("frameslice.accounts", JSON.stringify(accounts));
      user.value = { email, name };
    } else {
      const account = accounts[email];
      if (!account || (await hashPassword(password, Uint8Array.from(atob(account.salt), (char) => char.charCodeAt(0)))) !== account.hash) {
        authError.value = "That email and password don't match.";
        return;
      }
      user.value = { email, name: account.name };
    }
    localStorage.setItem("frameslice.session", JSON.stringify(user.value));
    await router.push({ name: "studio", params: { workspace: "slicer" } });
    notify(`Welcome, ${user.value.name}.`);
  } catch (error) {
    authError.value = `Local sign-in failed: ${error.message}`;
  }
}

async function hashPassword(password, salt) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations: 120_000, hash: "SHA-256" },
    key,
    256,
  );
  return [...new Uint8Array(bits)].map((value) => value.toString(16).padStart(2, "0")).join("");
}

function signOut() {
  localStorage.removeItem("frameslice.session");
  user.value = null;
  authPassword.value = "";
  router.push({ name: "login" });
}

function openProfileEditor() {
  if (!user.value) return;
  settingsDialogOpen.value = false;
  profileName.value = user.value.name;
  profileEmail.value = user.value.email;
  profileError.value = "";
  profileDialogOpen.value = true;
}

function closeProfileEditor() {
  profileDialogOpen.value = false;
  profileError.value = "";
}

function closeSettingsDialog() {
  settingsDialogOpen.value = false;
}

function saveProfile() {
  if (!user.value) return;
  const name = profileName.value.trim();
  const email = profileEmail.value.trim().toLowerCase();
  if (!name || !email) {
    profileError.value = "Enter a display name and email address.";
    return;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    profileError.value = "Enter a valid email address.";
    return;
  }

  try {
    const accounts = JSON.parse(localStorage.getItem("frameslice.accounts") || "{}");
    const oldEmail = user.value.email;
    const account = accounts[oldEmail];
    if (!account) throw new Error("The local account record could not be found.");
    if (email !== oldEmail && accounts[email]) {
      profileError.value = "An account with that email already exists.";
      return;
    }

    const updatedUser = { name, email };
    const updatedAccounts = { ...accounts };
    delete updatedAccounts[oldEmail];
    updatedAccounts[email] = { ...account, name };
    localStorage.setItem("frameslice.accounts", JSON.stringify(updatedAccounts));
    localStorage.setItem("frameslice.session", JSON.stringify(updatedUser));
    user.value = updatedUser;
    closeProfileEditor();
    notify("Profile updated.");
  } catch (error) {
    profileError.value = `Couldn't update profile: ${error.message}`;
  }
}

function showAppSettings() {
  settingsDialogOpen.value = true;
}

function toggleAuthMode() {
  authError.value = "";
  router.push({ name: authMode.value === "login" ? "register" : "login" });
}

async function saveImageFile(blob, defaultName, extension) {
  if (isTauri()) {
    const path = await saveDialog({
      defaultPath: defaultName,
      filters: [{ name: extension.toUpperCase(), extensions: [extension] }],
    });
    if (!path) return;
    await writeFile(path, new Uint8Array(await blob.arrayBuffer()));
  } else {
    downloadBlob(blob, defaultName);
  }
}

async function saveCurrent() {
  closeMenu();
  if (workspace.value === "map") return saveMap(false);
  return saveProject(false);
}

async function saveAs() {
  closeMenu();
  if (workspace.value === "map") return saveMap(true);
  return saveProject(true);
}

async function exportCurrent(format) {
  closeMenu();
  if (workspace.value === "slicer") return exportSlices(format);
  if (workspace.value === "sprite") return exportSprite();
  if (workspace.value === "map") {
    await nextTick(drawMapPreview);
    if (mapCanvas.value) {
      const blob = await canvasBlob(mapCanvas.value, "image/png");
      await saveImageFile(blob, "map.png", "png");
    }
    return;
  }
  if (workspace.value === "background") return exportBackground();
}

async function exitApp() {
  closeMenu();
  if (isTauri()) await getCurrentWindow().close();
  else window.close();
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
  } else if (action === "exit") exitApp();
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

onMounted(() => {
  window.addEventListener("keydown", handleMapEscape);
  window.addEventListener("keydown", handleEditorUndo);
  window.addEventListener("contextmenu", disableNativeContextMenu, true);
  loadSpriteDraft();
  nextTick(renderActiveWorkspace);
});

onUnmounted(() => {
  window.removeEventListener("keydown", handleMapEscape);
  window.removeEventListener("keydown", handleEditorUndo);
  window.removeEventListener("contextmenu", disableNativeContextMenu, true);
});
</script>

<template>
  <AuthScreen
    v-if="!user"
    v-model:name="authName"
    v-model:email="authEmail"
    v-model:password="authPassword"
    :mode="authMode"
    :error="authError"
    @submit="authenticate"
    @toggle-mode="toggleAuthMode"
  />

  <div v-else class="app-shell" @click.self="closeMenu">
    <input ref="imagePicker" class="hidden-input" type="file" accept="image/png,image/jpeg,image/webp,image/bmp" />
    <input ref="projectPicker" class="hidden-input" type="file" accept=".slc,application/json" />
    <input ref="mapPicker" class="hidden-input" type="file" accept=".slcmap,application/json" />

    <WorkspaceSidebar
      :collapsed="sidebarCollapsed"
      :workspaces="workspaces"
      :workspace="workspace"
      :user="user"
      @switch="switchWorkspace"
      @new-project="newProject"
      @open-project="openProject"
      @sign-out="signOut"
      @settings="showAppSettings"
      @change-profile="openProfileEditor"
    />

    <div class="main-shell">
      <header class="topbar">
        <Button class="icon-button sidebar-trigger" :title="sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'" @click="toggleSidebar">≡</Button>
        <div class="menu-wrap">
          <Button class="menu-trigger" :class="{ selected: activeMenu === 'file' }" @click.stop="toggleMenu('file')">File <span>⌄</span></Button>
          <div v-if="activeMenu === 'file'" class="menu-popover">
            <Button unstyled @click="runMenuAction('new')">New project <kbd>Ctrl+N</kbd></Button>
            <Button unstyled @click="runMenuAction('open')">Open project <kbd>Ctrl+O</kbd></Button>
            <div class="menu-separator"></div>
            <Button unstyled @click="runMenuAction('save')">Save <kbd>Ctrl+S</kbd></Button>
            <Button unstyled @click="runMenuAction('save-as')">Save as…</Button>
            <div class="menu-separator"></div>
            <Button unstyled @click="runMenuAction('png')">Export PNG</Button>
            <Button v-if="workspace === 'slicer'" unstyled @click="runMenuAction('jpg')">Export JPG</Button>
            <div class="menu-separator"></div>
            <Button unstyled @click="runMenuAction('exit')">Exit FrameSlice</Button>
          </div>
        </div>
        <div class="menu-wrap">
          <Button class="menu-trigger" :class="{ selected: activeMenu === 'edit' }" @click.stop="toggleMenu('edit')">Edit <span>⌄</span></Button>
          <div v-if="activeMenu === 'edit'" class="menu-popover">
            <Button unstyled @click="runMenuAction('zoom-in')">Zoom in <kbd>Ctrl++</kbd></Button>
            <Button unstyled @click="runMenuAction('zoom-out')">Zoom out <kbd>Ctrl+-</kbd></Button>
          </div>
        </div>
        <div class="workspace-title"><small>WORKSPACE</small><strong>{{ workspaceName }}</strong></div>
        <div class="topbar-spacer"></div>
        <div class="project-chip"><span>Project</span><input v-model="project.name" aria-label="Project name" /></div>
        <Button class="btn primary top-save" @click="saveCurrent">Save</Button>
        <Button class="btn top-save-as" @click="saveAs">Save as</Button>
        <Button class="icon-button" title="Exit FrameSlice" @click="exitApp">×</Button>
      </header>

      <section v-if="workspace === 'slicer'" class="workspace">
        <div class="slicer-document-bar">
          <strong>{{ project.imageName || "No sprite sheet loaded" }}</strong>
          <span v-if="sourceImage" class="muted">{{ sourceImage.naturalWidth }} × {{ sourceImage.naturalHeight }} px</span>
        </div>
        <div class="slicer-toolbar">
          <div class="toolbar-group">
            <Button class="btn" @click="chooseImage">Open image</Button>
          </div>
          <div class="toolbar-group">
            <Button class="btn" title="Add a column immediately" :disabled="project.columns >= guideCountLimit('vertical')" @click="setGuideCount('vertical', 1)">Add vertical</Button>
            <Button class="btn" title="Add a row immediately" :disabled="project.rows >= guideCountLimit('horizontal')" @click="setGuideCount('horizontal', 1)">Add horizontal</Button>
          </div>
          <div class="toolbar-group guide-counts">
            <div class="count-control">
              <span>Rows</span>
              <Button class="btn compact" aria-label="Remove row" :disabled="project.rows <= 1" @click="setGuideCount('horizontal', -1)">−</Button>
              <input class="guide-count-input" type="number" min="1" :max="guideCountLimit('horizontal')" :value="project.rows" aria-label="Number of rows" @change="setGuideCountValue('horizontal', $event)" />
              <Button class="btn compact" aria-label="Add row" :disabled="project.rows >= guideCountLimit('horizontal')" @click="setGuideCount('horizontal', 1)">+</Button>
            </div>
            <div class="count-control">
              <span>Cols</span>
              <Button class="btn compact" aria-label="Remove column" :disabled="project.columns <= 1" @click="setGuideCount('vertical', -1)">−</Button>
              <input class="guide-count-input" type="number" min="1" :max="guideCountLimit('vertical')" :value="project.columns" aria-label="Number of columns" @change="setGuideCountValue('vertical', $event)" />
              <Button class="btn compact" aria-label="Add column" :disabled="project.columns >= guideCountLimit('vertical')" @click="setGuideCount('vertical', 1)">+</Button>
            </div>
          </div>
          <div class="toolbar-group zoom-controls">
            <Button class="btn compact" aria-label="Zoom out" @click="project.zoom = Math.max(25, project.zoom - 10)">−</Button>
            <span class="zoom-value">{{ project.zoom }}%</span>
            <Button class="btn compact" aria-label="Zoom in" @click="project.zoom = Math.min(200, project.zoom + 10)">+</Button>
            <Button class="btn compact" @click="project.zoom = 100">Fit</Button>
            <span class="zoom-hint">Wheel: zoom · middle-drag: pan</span>
          </div>
          <div class="toolbar-group export-controls">
            <Button class="btn" :disabled="!sourceImage" @click="exportSlices('png')">Export PNG</Button>
            <Button class="btn" :disabled="!sourceImage" @click="exportSlices('jpg')">Export JPG</Button>
            <Button class="btn" @click="switchWorkspace('animation')">Sprite animator</Button>
          </div>
        </div>
        <div class="slicer-layout" :style="{ '--slicer-panel-width': `${slicerPanelWidth}px` }">
          <section class="canvas-frame slicer-frame" @pointerdown="startCanvasPan" @pointermove="moveCanvasPan" @pointerup="endCanvasPan" @pointercancel="endCanvasPan">
            <div v-if="!sourceImage" class="empty-state">
              <span class="empty-icon">Sheet</span>
              <h2>Slice a sprite sheet</h2>
              <p>Open a sheet, add rows or columns, then drag guides to adjust the slices.</p>
              <Button class="btn primary" @click="chooseImage">Choose sprite sheet</Button>
            </div>
            <div v-else class="canvas-viewport">
              <div class="ruler-top"><span>0 px</span><span>{{ sourceImage.naturalWidth }} px</span></div>
              <div class="slicer-canvas-row">
                <div class="ruler-side"><span v-for="line in project.horizontalLines" :key="line">{{ Math.round(line * sourceImage.naturalHeight / 100) }}</span></div>
                <canvas
                  ref="slicerCanvas"
                  class="slicer-canvas"
                  :style="{ transform: `scale(${project.zoom / 100})` }"
                  title="Scroll to zoom"
                  @wheel.prevent="zoomCanvas($event, 'slicer')"
                  @pointerdown="startGuideDrag"
                  @pointermove="moveGuideDrag"
                  @pointerup="endGuideDrag"
                  @pointercancel="endGuideDrag"
                ></canvas>
              </div>
              <p class="canvas-help">Drag guides to adjust · Row and column changes update the slice previews</p>
            </div>
          </section>
          <PanelResizeHandle side="right" label="slice preview" :width="slicerPanelWidth" :min="180" :max="480" @update:width="slicerPanelWidth = $event" />
          <SlicePreviewPanel
            :slices="slicePreviews"
            :total="totalSlices"
            :excluded-count="excludedAnimationCount"
            :page="slicerPreviewPage"
            :page-count="Math.max(1, Math.ceil(totalSlices / 48))"
            @change-page="changeSlicerPage"
            @remove-background="removeSliceBackground"
            @export-background="exportSliceBackground"
            @toggle-animation="toggleAnimationSlice"
          />
        </div>
      </section>

      <section v-else-if="workspace === 'sprite'" class="workspace">
        <div class="action-row">
          <Button class="btn" :disabled="!spriteUndo.length" @click="undoSprite">Undo</Button>
          <Button class="btn" :disabled="!spriteRedo.length" @click="redoSprite">Redo</Button>
          <Button class="btn" @click="newSprite">＋ New</Button>
          <Button class="btn" @click="saveSpriteDraft">Save draft</Button>
          <Button class="btn primary" @click="exportSprite">Export PNG</Button>
          <span class="count-label">{{ spriteZoom }}% · wheel: zoom · middle-drag: pan</span>
        </div>
        <div class="sprite-layout" :style="{ '--sprite-tools-width': `${spriteToolsWidth}px`, '--sprite-inspector-width': `${spriteInspectorWidth}px` }">
          <SpriteToolsPanel
            :tool="spriteTool"
            :color="spriteColor"
            :mirror-x="spriteMirrorX"
            :mirror-y="spriteMirrorY"
            :size="spriteSize"
            @update:tool="spriteTool = $event"
            @update:color="spriteColor = $event"
            @update:mirror-x="spriteMirrorX = $event"
            @update:mirror-y="spriteMirrorY = $event"
            @resize="resizeSprite"
          />
          <PanelResizeHandle side="left" label="sprite tools" :width="spriteToolsWidth" :min="160" :max="340" @update:width="spriteToolsWidth = $event" />
          <section class="canvas-frame sprite-frame" @pointerdown="startCanvasPan" @pointermove="moveCanvasPan" @pointerup="endCanvasPan" @pointercancel="endCanvasPan">
            <canvas ref="spriteCanvas" class="sprite-canvas" :style="{ transform: `scale(${spriteZoom / 100})` }" title="Scroll to zoom" @wheel.prevent="zoomCanvas($event, 'sprite')" @pointerdown="startSpriteStroke" @pointermove="moveSpriteStroke" @pointerup="endSpriteStroke" @pointercancel="endSpriteStroke" @pointerleave="endSpriteStroke"></canvas>
          </section>
          <PanelResizeHandle class="sprite-inspector-resizer" side="right" label="sprite inspector" :width="spriteInspectorWidth" :min="190" :max="420" @update:width="spriteInspectorWidth = $event" />
          <aside class="side-panel inspector">
            <div class="panel-heading"><strong>Inspector</strong></div>
            <div class="sprite-preview">
              <div class="preview-heading">
                <span>Preview</span>
                <small>{{ spriteSize }} × {{ spriteSize }}</small>
              </div>
              <canvas ref="spritePreviewCanvas" class="sprite-preview-canvas" aria-label="Live sprite preview"></canvas>
            </div>
            <div class="inspector-stat"><span>Canvas</span><strong>{{ spriteSize }} × {{ spriteSize }} px</strong></div>
            <div class="inspector-stat"><span>Filled pixels</span><strong>{{ filledSpritePixels }}</strong></div>
            <div class="inspector-stat"><span>Output</span><strong>Transparent PNG</strong></div>
            <div class="hint-card">Drag to draw. Use fill for connected regions and eyedropper to sample a painted pixel.</div>
          </aside>
        </div>
      </section>

      <section v-else-if="workspace === 'animation'" class="workspace">
        <SpriteAnimationWorkspace
          :slices="animationSlices"
          :source-image="animationSourceImage"
          :source-name="project.imageName"
          @open-slicer="switchWorkspace('slicer')"
        />
      </section>

      <section v-else-if="workspace === 'map'" class="workspace map-workspace">
        <div class="toolbar-wrap">
          <Button class="btn" :disabled="mapView !== 'top'" @click="newMap">＋ New map</Button>
          <Button class="btn" @click="chooseMapView('iso')">3D preview</Button>
          <Button class="btn" @click="saveMap(true)">Save map</Button>
          <Button class="btn primary" @click="exportCurrent('png')">Export PNG</Button>
          <span class="toolbar-separator"></span>
          <Button v-for="tool in ['pencil', 'eraser', 'fill', 'eyedropper']" :key="tool" class="btn compact" :class="{ selected: mapTool === tool }" :disabled="mapView !== 'top'" @click="mapTool = tool">{{ tool[0].toUpperCase() + tool.slice(1) }}</Button>
          <label class="check-row grid-toggle"><input v-model="mapGridVisible" type="checkbox" :disabled="mapView !== 'top'" @change="drawMapPreview" /> Grid</label>
          <div class="map-toolbar-zoom">
            <Button class="btn compact" aria-label="Zoom out" @click="mapZoom = Math.max(25, mapZoom - 10)">−</Button>
            <span>{{ mapZoom }}%</span>
            <Button class="btn compact" aria-label="Zoom in" @click="mapZoom = Math.min(400, mapZoom + 10)">+</Button>
            <Button class="btn compact" @click="mapZoom = 100">Fit</Button>
          </div>
          <span class="count-label">{{ mapZoom }}% · wheel: zoom · middle-drag: pan · {{ mapViewLabel }}</span>
        </div>
        <div class="map-main" :style="{ '--map-inspector-width': `${mapInspectorWidth}px` }">
          <section class="canvas-frame map-frame" @pointerdown="startCanvasPan" @pointermove="moveCanvasPan" @pointerup="endCanvasPan" @pointercancel="endCanvasPan" @contextmenu.prevent="openMapContextMenu" @click="closeMapContextMenu">
            <div class="canvas-viewport">
              <canvas ref="mapCanvas" class="map-canvas" :style="{ transform: `scale(${mapZoom / 100})` }" title="Scroll to zoom" @wheel.prevent="zoomCanvas($event, 'map')" @pointerdown="startMapStroke" @pointermove="moveMapStroke" @pointerup="endMapStroke" @pointercancel="endMapStroke" @pointerleave="mapHovered = null; drawMapPreview()"></canvas>
            </div>
            <div v-if="!mapHasPaintedTiles" class="map-empty-prompt">
              <span v-if="mapDoc.tilesets.length">Choose a tile from the atlas below, then click or drag on the map to place it.</span>
              <span v-else>Import a tileset image, then choose a tile from the atlas below.</span>
            </div>
            <div
              v-if="mapContextMenu.open"
              class="map-view-menu"
              :style="{ left: `${mapContextMenu.x}px`, top: `${mapContextMenu.y}px` }"
              role="menu"
              @click.stop
            >
              <div class="map-menu-title">MAP VIEW</div>
              <Button unstyled role="menuitem" @click="chooseMapView('top')">Top-down editor</Button>
              <Button unstyled role="menuitem" @click="chooseMapView('iso')">Open 3D preview</Button>
            </div>
          </section>
          <PanelResizeHandle side="right" label="map inspector" :width="mapInspectorWidth" :min="190" :max="440" @update:width="mapInspectorWidth = $event" />
          <aside class="side-panel map-inspector" :class="{ 'read-only-view': mapView !== 'top' }" :inert="mapView !== 'top'">
            <MapSizePanel
              :width="mapWidthInput"
              :height="mapHeightInput"
              @update:width="mapWidthInput = $event"
              @update:height="mapHeightInput = $event"
              @apply="resizeMap"
            />
            <div class="panel-label layer-heading">LAYERS <Button class="icon-button" title="Add layer" @click="addMapLayer">＋</Button></div>
            <div class="layer-list">
              <div v-for="(layer, index) in mapDoc.layers" :key="layer.id" class="layer-row" :class="{ active: mapLayer === index }">
                <Button class="layer-name" @click="mapLayer = index">{{ layer.name }}</Button>
                <Button class="icon-button layer-action" :title="layer.visible ? 'Hide layer' : 'Show layer'" @click="toggleMapLayerVisibility(layer)">{{ layer.visible ? "◉" : "○" }}</Button>
                <Button class="icon-button layer-action" :disabled="mapDoc.layers.length === 1" title="Delete layer" @click="deleteMapLayer(index)">×</Button>
              </div>
            </div>
            <MapTilesetSidebar
              :tilesets="mapDoc.tilesets"
              :selected-tileset-id="selectedTilesetId"
              :tile-width="mapSourceTileWidth"
              :tile-height="mapSourceTileHeight"
              @import="addMapTileset()"
              @drop-file="addMapTileset"
              @select-tileset="selectMapTileset"
              @remove-tileset="removeMapTileset"
              @update:tile-width="mapSourceTileWidth = $event"
              @update:tile-height="mapSourceTileHeight = $event"
            />
          </aside>
        </div>
        <MapAtlasDock
          :tileset="selectedTileset"
          :tiles="activeMapTiles"
          :selection="mapBrushRegion"
          @select-area="selectMapRegion"
        />
        <Dialog
          :open="mapView !== 'top'"
          :label="mapViewLabel"
          panel-class="map-view-dialog"
          backdrop-class="map-dialog-backdrop"
          @close="closeMapViewDialog"
        >
          <header class="map-view-dialog-header">
            <div><strong>Top-down 3D preview</strong><small>Isometric projection · read-only</small></div>
            <div class="map-view-zoom">
              <Button class="btn compact" aria-label="Zoom out" @click="mapProjectionZoom = Math.max(25, mapProjectionZoom - 10)">−</Button>
              <span>{{ mapProjectionZoom }}%</span>
              <Button class="btn compact" aria-label="Zoom in" @click="mapProjectionZoom = Math.min(400, mapProjectionZoom + 10)">+</Button>
              <Button class="btn compact" @click="mapProjectionZoom = 100">Fit</Button>
            </div>
            <Button class="icon-button" aria-label="Close view" title="Close view" @click="closeMapViewDialog">×</Button>
          </header>
          <div class="map-projection-stage" @pointerdown="startCanvasPan" @pointermove="moveCanvasPan" @pointerup="endCanvasPan" @pointercancel="endCanvasPan">
            <canvas
              ref="mapProjectionCanvas"
              class="map-projection-canvas"
              :style="{ transform: `scale(${mapProjectionZoom / 100})` }"
              title="Scroll to zoom"
              @wheel.prevent="zoomCanvas($event, 'map-preview')"
            ></canvas>
            <div v-if="!mapHasPaintedTiles" class="map-preview-empty">Paint tiles in the top-down editor to see them here.</div>
          </div>
          <footer class="map-view-dialog-footer">
            <span class="muted">Map data is unchanged · middle-drag to pan</span>
            <Button class="btn" @click="closeMapViewDialog">Back to top-down editing</Button>
          </footer>
        </Dialog>
      </section>

      <section v-else class="workspace bg-workspace">
        <div class="toolbar-wrap">
          <Button class="btn" @click="chooseBackgroundImage">Choose image</Button>
          <Button class="btn primary" :disabled="!bgImage" @click="processBackground">Remove background</Button>
          <Button class="btn" :disabled="!bgProcessed" @click="exportBackground">Export PNG</Button>
          <span class="muted">{{ bgImageName || "Edge-connected color removal · hard alpha threshold" }}</span>
          <span class="count-label">{{ bgZoom }}% · wheel: zoom · middle-drag: pan</span>
        </div>
        <div class="bg-layout" :style="{ '--background-settings-width': `${backgroundSettingsWidth}px` }">
          <section class="canvas-frame bg-frame" @pointerdown="startCanvasPan" @pointermove="moveCanvasPan" @pointerup="endCanvasPan" @pointercancel="endCanvasPan">
            <div v-if="!bgImage" class="empty-state">
              <span class="empty-icon">BG</span><h2>Remove a flat background</h2><p>Sample edge-connected pixels and export a transparent PNG.</p>
              <Button class="btn primary" @click="chooseBackgroundImage">Choose image</Button>
            </div>
            <div v-else class="canvas-viewport"><canvas ref="bgCanvas" class="bg-canvas" :style="{ transform: `scale(${bgZoom / 100})` }" title="Scroll to zoom" @wheel.prevent="zoomCanvas($event, 'background')"></canvas></div>
          </section>
          <PanelResizeHandle side="right" label="background settings" :width="backgroundSettingsWidth" :min="180" :max="420" @update:width="backgroundSettingsWidth = $event" />
          <BackgroundSettings
            :tolerance="bgTolerance"
            :alpha-cutoff="bgAlphaCutoff"
            :trim-fringe="bgTrimFringe"
            @update:tolerance="updateBackgroundSetting('tolerance', $event)"
            @update:alpha-cutoff="updateBackgroundSetting('alphaCutoff', $event)"
            @update:trim-fringe="updateBackgroundSetting('trimFringe', $event)"
          />
        </div>
      </section>

      <footer class="statusbar"><span class="status-led"></span><span>{{ statusMessage }}</span><span class="status-spacer"></span><span>FRAMESLICE DESKTOP</span></footer>
    </div>
    <Dialog
      :open="settingsDialogOpen"
      label="Account settings"
      size="sm"
      panel-class="map-view-dialog account-settings-dialog"
      backdrop-class="map-dialog-backdrop account-dialog-backdrop"
      @close="closeSettingsDialog"
    >
        <header class="map-view-dialog-header">
          <div><strong>Account settings</strong><small>Manage your local account.</small></div>
          <Button variant="ghost" size="icon" aria-label="Close dialog" @click="closeSettingsDialog">×</Button>
        </header>
        <div class="account-settings-details">
          <div><span>Display name</span><strong>{{ user?.name }}</strong></div>
          <div><span>Email address</span><strong>{{ user?.email }}</strong></div>
          <p class="muted">Your profile and projects are stored on this device.</p>
        </div>
        <footer class="map-view-dialog-footer">
          <Button variant="outline" @click="openProfileEditor">Change profile</Button>
          <Button variant="primary" @click="closeSettingsDialog">Done</Button>
        </footer>
    </Dialog>
    <Dialog
      :open="profileDialogOpen"
      label="Change profile"
      size="sm"
      panel-class="map-view-dialog account-profile-dialog"
      backdrop-class="map-dialog-backdrop account-dialog-backdrop"
      @close="closeProfileEditor"
    >
      <form class="account-profile-form" @submit.prevent="saveProfile">
        <header class="map-view-dialog-header">
          <div><strong>Change profile</strong><small>Update your local account details.</small></div>
          <Button variant="ghost" size="icon" type="button" aria-label="Close dialog" @click="closeProfileEditor">×</Button>
        </header>
        <label class="field-label">Display name
          <Input v-model="profileName" autocomplete="name" required />
        </label>
        <label class="field-label">Email address
          <Input v-model="profileEmail" type="email" autocomplete="email" required />
        </label>
        <p v-if="profileError" class="error-text">{{ profileError }}</p>
        <footer class="map-view-dialog-footer account-dialog-actions">
          <Button variant="outline" type="button" @click="closeProfileEditor">Cancel</Button>
          <Button variant="primary" type="submit">Save changes</Button>
        </footer>
      </form>
    </Dialog>
    <div v-if="toast" class="toast">{{ toast }}</div>
  </div>
</template>

<style>
:root {
  color-scheme: dark;
  font-family: Inter, "Segoe UI Variable", ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  font-synthesis: none;
  text-rendering: optimizeLegibility;
  -webkit-font-smoothing: antialiased;
  --bg: #0f1015;
  --panel: #14151c;
  --raised: #1c1e28;
  --border: #232530;
  --border-strong: #323648;
  --text: #f4f4f5;
  --muted: #8e92a4;
  --accent: #a78bfa;
  --accent-bg: #231d38;
  color: var(--text);
  background: var(--bg);
}
* { box-sizing: border-box; }
body { margin: 0; min-width: 760px; min-height: 100vh; background: var(--bg); font-size: 12px; }
button, input, select { font: inherit; }
button { color: inherit; }
button:focus-visible, input:focus-visible, select:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.hidden-input { display: none; }
.app-shell { display: flex; width: 100vw; height: 100vh; min-height: 600px; overflow: hidden; background: var(--bg); }
.sidebar { flex: 0 0 204px; width: 204px; display: flex; flex-direction: column; gap: 6px; padding: 10px 9px; background: var(--panel); border-right: 1px solid var(--border); transition: width .18s ease, flex-basis .18s ease; }
.sidebar.collapsed { flex-basis: 54px; width: 54px; align-items: center; padding: 7px 5px; }
.sidebar-brand { display: flex; min-height: 36px; align-items: center; gap: 10px; padding: 0 2px 6px; }
.sidebar-brand strong { display: block; font-size: 16px; font-weight: 650; letter-spacing: -.3px; }
.sidebar-brand small, .brand-lockup small { display: block; color: var(--muted); font-size: 8px; font-weight: 700; letter-spacing: .8px; }
.brand-mark { display: block; width: 36px; height: 36px; flex: 0 0 36px; border-radius: 10px; object-fit: contain; }
.section-label, .panel-label { display: flex; align-items: center; justify-content: space-between; color: #71717a; font-size: 9px; font-weight: 700; letter-spacing: 1px; }
.nav-item { display: flex; width: 100%; height: 32px; flex: 0 0 32px; align-items: center; gap: 8px; padding: 0 7px; border: 1px solid transparent; border-radius: 6px; background: transparent; color: var(--muted); font-size: 11px; font-weight: 500; text-align: left; cursor: pointer; transition: background .12s, color .12s, border-color .12s; }
.nav-item:hover { border-color: #343944; background: #1b1d27; color: var(--text); }
.nav-item.active { border-color: #4c3d7a; background: var(--accent-bg); box-shadow: inset 3px 0 0 var(--accent); color: var(--text); font-weight: 650; }
.nav-icon { display: grid; width: 24px; height: 24px; flex: 0 0 24px; place-items: center; border-radius: 5px; background: var(--raised); color: var(--muted); font-size: 14px; }
.nav-item.active .nav-icon { background: #3a3055; color: var(--accent); }
.nav-dot { width: 5px; height: 5px; margin-left: auto; border-radius: 50%; background: var(--accent); }
.sidebar-divider, .menu-separator { height: 1px; margin: 7px 0; background: var(--border); }
.btn { display: inline-flex; height: 28px; flex: 0 0 auto; align-items: center; justify-content: center; gap: 6px; padding: 0 9px; border: 1px solid var(--border-strong); border-radius: 6px; background: var(--raised); color: var(--text); font-size: 11px; font-weight: 550; white-space: nowrap; cursor: pointer; transition: background .12s, border-color .12s, transform .12s; }
.btn:hover:not(:disabled) { border-color: #4b5062; background: #252836; }
.btn:active:not(:disabled) { transform: translateY(1px); }
.btn:disabled { opacity: .42; cursor: default; }
.btn.primary { border-color: var(--accent); background: var(--accent); color: #0f1015; font-weight: 650; }
.btn.primary:hover:not(:disabled) { background: #b6a1ff; }
.btn.compact { height: 26px; padding: 0 8px; }
.btn.wide { width: 100%; height: 38px; }
.sidebar-action { width: 100%; justify-content: flex-start; }
.collapsed-actions { display: flex; flex-direction: column; align-items: center; gap: 2px; }
.sidebar-spacer, .topbar-spacer { flex: 1; }
.offline-card { display: flex; align-items: center; gap: 9px; padding: 9px; border-radius: 8px; background: #19271f; }
.offline-card > span { color: #55d6a5; font-size: 10px; }
.offline-card strong, .offline-card small, .account-copy strong, .account-copy small { display: block; }
.offline-card strong, .account-copy strong { font-size: 10px; font-weight: 600; }
.offline-card small, .account-copy small { margin-top: 2px; color: var(--muted); font-size: 9px; }
.account-menu-wrap { position: relative; width: 100%; flex: 0 0 auto; }
.account-row { display: flex; width: 100%; min-width: 0; min-height: 34px; align-items: center; gap: 8px; border-top: 1px solid var(--border); padding: 9px 0 0; }
.account-trigger { border-right: 0; border-bottom: 0; border-left: 0; background: transparent; color: var(--text); text-align: left; cursor: pointer; }
.account-trigger:hover, .account-trigger.selected { background: #191a23; }
.account-trigger > svg { flex: 0 0 auto; color: var(--muted); }
.account-row.compact { flex-direction: column; }
.account-menu { position: absolute; z-index: 45; bottom: calc(100% + 7px); left: 0; width: 230px; padding: 6px; border: 1px solid var(--border-strong); border-radius: 9px; background: #181a23; box-shadow: 0 12px 30px #0008; }
.account-menu-details { display: flex; min-width: 0; flex-direction: column; gap: 3px; padding: 8px; border-bottom: 1px solid var(--border); }
.account-menu-details strong, .account-menu-details small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.account-menu-details strong { font-size: 11px; }
.account-menu-details small { color: var(--muted); font-size: 9px; }
.account-menu-action { display: flex; width: 100%; height: 30px; align-items: center; gap: 8px; padding: 0 8px; border: 0; border-radius: 5px; background: transparent; color: var(--text); font-size: 10px; text-align: left; cursor: pointer; }
.account-menu-action:hover { background: #292b38; }
.account-menu-action svg { color: var(--muted); }
.account-menu-divider { height: 1px; margin: 4px 3px; background: var(--border); }
.signout-action, .signout-action svg { color: #ff9a9a; }
.avatar { display: grid; width: 30px; height: 30px; flex: 0 0 30px; place-items: center; border-radius: 50%; background: #352c4d; color: #d7caff; font-weight: 650; }
.account-copy { min-width: 0; flex: 1; overflow: hidden; }
.account-copy strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.icon-button { display: inline-grid; width: 28px; height: 28px; flex: 0 0 28px; place-items: center; border: 1px solid transparent; border-radius: 6px; background: transparent; color: var(--muted); font-size: 15px; cursor: pointer; }
.icon-button:hover:not(:disabled) { border-color: var(--border); background: var(--raised); color: var(--text); }
.icon-button:disabled { opacity: .35; cursor: default; }
.main-shell { display: flex; min-width: 0; flex: 1; flex-direction: column; }
.topbar { display: flex; height: 48px; flex: 0 0 48px; align-items: center; gap: 6px; padding: 5px 10px; border-bottom: 1px solid #191a23; background: var(--bg); }
.workspace-title { min-width: 150px; }
.workspace-title small { display: block; color: var(--muted); font-size: 9px; font-weight: 700; letter-spacing: 1px; }
.workspace-title strong { display: block; margin-top: 1px; font-size: 14px; font-weight: 650; }
.sidebar-trigger { margin-right: 2px; color: #c6b7ed; }
.menu-wrap { position: relative; }
.menu-trigger { height: 27px; padding: 0 8px; border: 1px solid transparent; border-radius: 5px; background: transparent; color: #c9cbd5; font-size: 11px; cursor: pointer; }
.menu-trigger span { margin-left: 5px; color: var(--muted); }
.menu-trigger:hover, .menu-trigger.selected { border-color: var(--border); background: var(--panel); }
.menu-popover { position: absolute; z-index: 20; top: 36px; left: 0; width: 205px; padding: 5px; border: 1px solid var(--border-strong); border-radius: 9px; background: #181a23; box-shadow: 0 12px 30px #0008; }
.menu-popover button { display: flex; width: 100%; height: 29px; align-items: center; justify-content: space-between; padding: 0 8px; border: 0; border-radius: 4px; background: transparent; color: var(--text); font-size: 11px; text-align: left; cursor: pointer; }
.menu-popover button:hover { background: #292b38; }
.menu-popover kbd { color: var(--muted); font-size: 10px; }
.menu-separator { margin: 4px 3px; }
.project-chip { display: flex; height: 28px; min-width: 145px; align-items: center; gap: 6px; padding: 0 8px; border: 1px solid var(--border); border-radius: 6px; background: var(--panel); color: var(--accent); }
.project-chip input { width: 120px; min-width: 0; border: 0; outline: 0; background: transparent; color: var(--muted); font-size: 10px; }
.top-save { margin-left: 2px; }
.top-save-as { margin-right: 2px; }
.workspace { display: flex; min-height: 0; flex: 1; flex-direction: column; gap: 8px; padding: 10px 12px 8px; overflow: hidden; }
.file-row { display: flex; min-height: 27px; align-items: center; gap: 9px; }
.file-row strong { overflow: hidden; font-size: 12px; font-weight: 600; text-overflow: ellipsis; white-space: nowrap; }
.file-row .btn { margin-left: auto; }
.muted { color: var(--muted); font-size: 11px; }
.toolbar-wrap { display: flex; min-height: 34px; flex: 0 0 auto; flex-wrap: wrap; align-items: center; gap: 5px; }
.toolbar-separator { width: 1px; height: 19px; margin: 0 3px; background: var(--border-strong); }
.count-label { padding: 0 3px; color: var(--muted); font-size: 11px; white-space: nowrap; }
.slicer-layout { display: grid; min-height: 0; flex: 1; grid-template-columns: minmax(0, 1fr) 12px var(--slicer-panel-width, 260px); gap: 10px; }
.canvas-frame, .side-panel { min-width: 0; min-height: 0; border: 1px solid var(--border); border-radius: 10px; background: var(--panel); }
.canvas-frame { display: flex; align-items: center; justify-content: center; overflow: auto; }
.slicer-frame { background: #0b0c10; padding: 10px; }
.canvas-viewport { display: flex; max-width: 100%; max-height: 100%; flex-direction: column; align-items: center; justify-content: center; overflow: auto; }
.ruler-top { display: flex; width: 100%; justify-content: space-between; margin-bottom: 5px; color: var(--muted); font-size: 9px; }
.slicer-canvas-row { display: flex; max-width: 100%; align-items: center; gap: 5px; }
.ruler-side { display: flex; height: 100%; flex-direction: column; justify-content: space-between; color: var(--muted); font-size: 9px; }
.slicer-canvas { display: block; max-width: calc(100vw - 530px); max-height: calc(100vh - 250px); height: auto; image-rendering: pixelated; touch-action: none; transform-origin: center; cursor: crosshair; }
.canvas-help { margin: 6px 0 0; color: var(--muted); font-size: 10px; text-align: center; }
.side-panel { display: flex; flex-direction: column; gap: 10px; padding: 11px; overflow: hidden; }
.panel-heading { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.panel-heading strong { font-size: 12px; font-weight: 650; }
.panel-heading small { display: block; margin-top: 2px; color: var(--muted); font-size: 10px; }
.pager { display: flex; align-items: center; gap: 3px; color: var(--muted); font-size: 10px; }
.pager .icon-button { width: 26px; height: 26px; flex-basis: 26px; }
.slice-list { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); align-content: start; gap: 7px; overflow: auto; }
.slice-card { min-width: 0; padding: 5px; border: 1px solid var(--border); border-radius: 7px; background: var(--raised); text-align: center; }
.slice-card img { display: block; width: 100%; height: 52px; border-radius: 4px; background-color: #34313d; object-fit: contain; image-rendering: pixelated; }
.slice-card small { display: block; margin-top: 4px; color: var(--muted); font-size: 9px; }
.small-note { grid-column: 1 / -1; line-height: 1.5; }
.empty-state { display: flex; max-width: 360px; flex-direction: column; align-items: center; padding: 25px; text-align: center; }
.empty-icon { display: grid; width: 48px; height: 48px; place-items: center; border: 1px solid #4c3d7a; border-radius: 12px; background: var(--accent-bg); color: var(--accent); font-size: 25px; }
.empty-state h2 { margin: 14px 0 3px; font-size: 16px; font-weight: 650; }
.empty-state p { margin: 0 0 15px; color: var(--muted); font-size: 12px; line-height: 1.5; }
.action-row { display: flex; min-height: 34px; flex: 0 0 auto; gap: 6px; }
.sprite-layout { display: grid; min-height: 0; flex: 1; grid-template-columns: var(--sprite-tools-width, 180px) 12px minmax(0, 1fr) 12px var(--sprite-inspector-width, 210px); gap: 10px; }
.sprite-tools { gap: 7px; overflow-y: auto; }
.panel-label { min-height: 17px; }
.tool-button { width: 100%; height: 27px; justify-content: center; }
.tool-button.selected, .btn.selected { border-color: #69559e; background: var(--accent-bg); color: #d8ccff; }
.tool-button svg { flex: 0 0 auto; }
.color-label { margin-top: 4px; }
.color-input { display: flex; height: 34px; align-items: center; justify-content: space-between; padding: 4px 8px; border: 1px solid var(--border-strong); border-radius: 8px; background: var(--raised); }
.color-input span { width: 18px; height: 18px; border: 1px solid #ffffff3b; border-radius: 4px; }
.color-input input { width: 40px; height: 26px; padding: 0; border: 0; background: transparent; cursor: pointer; }
.palette { display: grid; grid-template-columns: repeat(6, 18px); gap: 5px; }
.palette button { width: 18px; height: 18px; padding: 0; border: 1px solid #ffffff1a; border-radius: 4px; cursor: pointer; }
.check-row { display: flex; align-items: center; gap: 7px; color: #c5c6cf; font-size: 11px; }
.check-row input { accent-color: var(--accent); }
.field-label { display: flex; flex-direction: column; gap: 5px; color: var(--muted); font-size: 10px; }
.field-label select, .dimension-fields input { width: 100%; height: 32px; padding: 0 8px; border: 1px solid var(--border-strong); border-radius: 7px; outline: 0; background: var(--raised); color: var(--text); font-size: 12px; }
.sprite-frame { background: #0b0c10; padding: 12px; }
.sprite-canvas { display: block; width: min(100%, 64vh, 620px); height: auto; aspect-ratio: 1; border: 1px solid var(--border-strong); border-radius: 4px; image-rendering: pixelated; touch-action: none; cursor: crosshair; }
.inspector { gap: 13px; }
.sprite-preview { display: flex; flex-direction: column; gap: 7px; }
.preview-heading { display: flex; align-items: center; justify-content: space-between; color: var(--muted); font-size: 10px; }
.preview-heading small { color: var(--text); font-size: 9px; }
.sprite-preview-canvas { display: block; width: 100%; aspect-ratio: 1; border: 1px solid var(--border-strong); border-radius: 5px; image-rendering: pixelated; }
.inspector-stat { display: flex; flex-direction: column; gap: 4px; color: var(--muted); font-size: 10px; }
.inspector-stat strong { color: var(--text); font-size: 12px; font-weight: 550; }
.hint-card { padding: 9px; border: 1px solid var(--border); border-radius: 7px; background: #191b24; color: var(--muted); font-size: 10px; line-height: 1.5; }
.map-workspace { gap: 8px; }
.map-main { display: grid; min-height: 0; flex: 1; grid-template-columns: minmax(0, 1fr) 12px var(--map-inspector-width, 245px); gap: 10px; }
.map-frame { background: #0b0c10; padding: 12px; }
.map-frame .canvas-viewport { width: 100%; height: 100%; max-width: none; max-height: none; }
.map-canvas { display: block; max-width: 100%; max-height: 100%; height: auto; image-rendering: pixelated; touch-action: none; cursor: crosshair; }
.map-inspector { gap: 7px; overflow-y: auto; }
.dimension-fields { display: grid; grid-template-columns: 1fr 1fr; gap: 7px; }
.dimension-fields label { display: flex; flex-direction: column; gap: 4px; color: var(--muted); font-size: 10px; }
.dimension-fields input { height: 30px; }
.full-width { width: 100%; }
.layer-heading { margin-top: 8px; }
.layer-list { display: flex; max-height: 160px; flex-direction: column; gap: 4px; overflow: auto; }
.layer-row { display: flex; align-items: center; gap: 3px; padding: 2px; border: 1px solid transparent; border-radius: 6px; }
.layer-row.active { border-color: #4c3d7a; background: var(--accent-bg); box-shadow: inset 2px 0 0 var(--accent); }
.layer-name { min-width: 0; flex: 1; overflow: hidden; border: 0; background: transparent; color: var(--text); font-size: 11px; text-align: left; text-overflow: ellipsis; white-space: nowrap; cursor: pointer; }
.layer-action { width: 25px; height: 25px; flex-basis: 25px; font-size: 14px; }
.grid-toggle { margin-left: 4px; }
.bg-layout { display: grid; min-height: 0; flex: 1; grid-template-columns: minmax(0, 1fr) 12px var(--background-settings-width, 240px); gap: 10px; }
.bg-frame { background: #0b0c10; padding: 12px; }
.bg-canvas { display: block; max-width: 100%; max-height: calc(100vh - 190px); height: auto; object-fit: contain; image-rendering: pixelated; }
.bg-settings { gap: 16px; }
.field-label strong { align-self: flex-end; color: var(--text); font-size: 11px; }
.field-label input[type="range"] { width: 100%; accent-color: var(--accent); }
.statusbar { display: flex; height: 26px; flex: 0 0 26px; align-items: center; gap: 8px; padding: 0 12px; border-top: 1px solid var(--border); background: var(--panel); color: var(--muted); font-size: 10px; }
.status-led { width: 6px; height: 6px; border-radius: 50%; background: #55d6a5; }
.status-spacer { flex: 1; }
.toast { position: fixed; z-index: 40; right: 18px; bottom: 40px; max-width: min(420px, 80vw); padding: 10px 13px; border: 1px solid var(--border-strong); border-radius: 8px; background: #22242e; box-shadow: 0 8px 24px #0007; font-size: 12px; }
.map-dialog-backdrop.account-dialog-backdrop { z-index: 45; }
.map-view-dialog.account-settings-dialog, .map-view-dialog.account-profile-dialog { width: min(420px, calc(100vw - 32px)); height: auto; max-height: calc(100vh - 32px); }
.account-settings-details { display: flex; flex-direction: column; gap: 12px; }
.account-settings-details > div { display: flex; flex-direction: column; gap: 4px; }
.account-settings-details span { color: var(--muted); font-size: 10px; }
.account-settings-details strong { overflow-wrap: anywhere; font-size: 12px; font-weight: 550; }
.account-settings-details p { margin: 0; line-height: 1.5; }
.account-profile-form { display: flex; width: 100%; flex-direction: column; gap: 13px; }
.account-profile-form .field-label input { width: 100%; height: 32px; padding: 0 8px; border: 1px solid var(--border-strong); border-radius: 6px; outline: 0; background: var(--raised); color: var(--text); font-size: 11px; }
.account-profile-form .field-label input:focus { border-color: var(--accent); }
.account-dialog-actions { justify-content: flex-end; }
.auth-screen { display: grid; min-height: 100vh; place-items: center; padding: 24px; background: radial-gradient(ellipse at 18% 10%, #221b36 0, transparent 38%), var(--bg); }
.auth-card { display: grid; width: min(920px, 100%); min-height: 560px; grid-template-columns: 1.05fr .95fr; overflow: hidden; border: 1px solid var(--border); border-radius: 14px; background: var(--panel); box-shadow: 0 24px 70px #0005; }
.auth-art { display: flex; flex-direction: column; padding: 28px; background: linear-gradient(145deg, #211b32, #151720 75%); }
.brand-lockup { display: flex; align-items: center; gap: 10px; }
.brand-lockup strong { display: block; font-size: 16px; }
.brand-lockup small { margin-top: 2px; }
.auth-hero { margin: auto 0 10px; }
.eyebrow { color: #a9a0bb; font-size: 9px; font-weight: 700; letter-spacing: 1.2px; }
.eyebrow.purple { color: var(--accent); }
.auth-hero h1 { margin: 9px 0; font-size: 28px; letter-spacing: -.8px; }
.auth-hero p, .auth-form > p { color: var(--muted); font-size: 12px; line-height: 1.55; }
.pixel-art { display: grid; width: 100%; height: 180px; grid-template-columns: repeat(5, 1fr); grid-template-rows: repeat(5, 1fr); gap: 4px; margin: 15px 0; padding: 16px; border: 1px solid #ffffff12; border-radius: 9px; background-color: #11131c; background-image: linear-gradient(#ffffff08 1px, transparent 1px), linear-gradient(90deg, #ffffff08 1px, transparent 1px); background-size: 20px 20px; }
.pixel { width: 100%; height: 100%; border-radius: 2px; background: transparent; }
.p1,.p2,.p3,.p6,.p7,.p8,.p9,.p10,.p11,.p12,.p13,.p14,.p15,.p17,.p18,.p19,.p20,.p22,.p23,.p24 { background: #8b74e8; }
.p8,.p12,.p14,.p18,.p19 { background: #c4b5fd; }
.p13 { background: #fff; }
.local-note { margin-top: auto; color: #aaa6b5; font-size: 10px; }
.auth-form { display: flex; flex-direction: column; justify-content: center; gap: 13px; padding: 36px; }
.auth-form h2 { margin: 0; font-size: 21px; font-weight: 650; }
.auth-form > p { margin: -7px 0 6px; }
.auth-form label { display: flex; flex-direction: column; gap: 6px; color: #c7c7d0; font-size: 11px; }
.auth-form input { width: 100%; height: 38px; padding: 0 11px; border: 1px solid var(--border-strong); border-radius: 7px; outline: 0; background: var(--raised); color: var(--text); }
.auth-form input:focus, .dimension-fields input:focus { border-color: var(--accent); }
.link-button { border: 0; background: transparent; color: #c6b7ed; font-size: 11px; cursor: pointer; }
.privacy-note { margin-top: 6px; color: var(--muted); font-size: 9px; line-height: 1.4; text-align: center; }
.error-text { margin: 0 !important; color: #ff8e9b !important; }
@media (max-width: 1050px) {
  .sidebar { flex-basis: 54px; width: 54px; align-items: center; padding: 7px 5px; }
  .sidebar-brand > div, .sidebar .section-label, .sidebar .sidebar-divider, .sidebar .sidebar-action, .sidebar .offline-card, .sidebar .account-copy { display: none; }
  .nav-item { justify-content: center; padding: 0; }
  .nav-item > span:not(.nav-icon), .nav-dot { display: none; }
  .slicer-layout { grid-template-columns: minmax(0, 1fr) 12px var(--slicer-panel-width, 220px); }
  .sprite-layout { grid-template-columns: var(--sprite-tools-width, 180px) 12px minmax(0, 1fr); }
  .inspector { display: none; }
  .sprite-inspector-resizer { display: none; }
}
@media (max-width: 820px) {
  body { min-width: 680px; }
  .slicer-layout, .map-main, .bg-layout { grid-template-columns: minmax(0, 1fr); }
  .slice-panel, .map-inspector, .bg-settings { display: none; }
  .slicer-layout > .panel-resize-handle, .map-main > .panel-resize-handle, .bg-layout > .panel-resize-handle { display: none; }
  .project-chip { display: none; }
}
/* Keep the application chrome dense without scaling any editor canvas content. */
body { font-size: 11px; }
.sidebar { gap: 4px; padding: 8px 7px; }
.sidebar-brand { min-height: 31px; gap: 8px; padding-bottom: 4px; }
.sidebar-brand strong { font-size: 14px; }
.brand-mark { width: 30px; height: 30px; flex-basis: 30px; border-radius: 8px; }
.nav-item { height: 27px; flex-basis: 27px; gap: 6px; padding: 0 6px; font-size: 10px; }
.nav-icon { width: 21px; height: 21px; flex-basis: 21px; font-size: 12px; }
.section-label, .panel-label { font-size: 8px; letter-spacing: .8px; }
.sidebar-divider { margin: 4px 0; }
.btn { height: 25px; gap: 5px; padding: 0 7px; border-radius: 5px; font-size: 10px; }
.btn.compact { height: 23px; padding: 0 6px; }
.btn.wide { height: 31px; }
.icon-button { width: 24px; height: 24px; flex-basis: 24px; font-size: 13px; }
.topbar { height: 40px; flex-basis: 40px; gap: 5px; padding: 4px 8px; }
.workspace-title { min-width: 130px; }
.workspace-title strong { font-size: 12px; }
.menu-trigger { height: 24px; padding: 0 6px; font-size: 10px; }
.menu-popover { top: 31px; width: 190px; padding: 4px; border-radius: 7px; }
.menu-popover button { height: 25px; padding: 0 7px; font-size: 10px; }
.menu-popover kbd { font-size: 9px; }
.project-chip { height: 25px; min-width: 130px; padding: 0 6px; }
.project-chip input { width: 110px; font-size: 10px; }
.workspace { gap: 6px; padding: 8px 9px 6px; }
.file-row { min-height: 24px; gap: 7px; }
.file-row strong { font-size: 11px; }
.muted, .count-label { font-size: 10px; }
.toolbar-wrap, .action-row { min-height: 29px; gap: 4px; }
.toolbar-separator { height: 16px; }
.slicer-layout, .sprite-layout, .map-main, .bg-layout { gap: 8px; }
.side-panel { gap: 7px; padding: 8px; }
.map-size-controls { display: flex; flex-direction: column; gap: 7px; }
.panel-heading strong { font-size: 11px; }
.pager .icon-button { width: 22px; height: 22px; flex-basis: 22px; }
.slice-list { gap: 5px; }
.slice-card { padding: 4px; }
.slice-card img { height: 46px; }
.empty-state h2 { margin-top: 10px; font-size: 14px; }
.empty-state p { margin-bottom: 11px; font-size: 11px; }
.check-row { gap: 5px; font-size: 10px; }
.field-label { gap: 4px; font-size: 9px; }
.field-label select, .dimension-fields input { height: 27px; font-size: 11px; }
.layer-list { gap: 2px; }
.layer-name { font-size: 10px; }
.layer-action { width: 22px; height: 22px; flex-basis: 22px; }
.statusbar { height: 23px; flex-basis: 23px; gap: 6px; padding: 0 9px; font-size: 9px; }
.toast { right: 14px; bottom: 34px; padding: 8px 10px; font-size: 11px; }
.auth-card { width: min(840px, 100%); min-height: 500px; }
.auth-art { padding: 22px; }
.auth-form { gap: 10px; padding: 28px; }
.auth-form h2 { font-size: 18px; }
.auth-form > p, .auth-hero p { font-size: 11px; }
.auth-form label, .link-button { font-size: 10px; }
.auth-form input { height: 32px; padding: 0 9px; font-size: 11px; }
.auth-hero h1 { font-size: 24px; }
.pixel-art { height: 150px; margin: 12px 0; }
.sprite-canvas, .map-canvas, .bg-canvas { transform-origin: center; }
.map-view-menu { position: absolute; z-index: 15; display: flex; width: 168px; flex-direction: column; gap: 2px; padding: 4px; border: 1px solid var(--border-strong); border-radius: 6px; background: #181a23; box-shadow: 0 8px 20px #0008; }
.map-frame { position: relative; }
.map-empty-prompt { position: absolute; right: 10px; bottom: 8px; left: 10px; display: flex; justify-content: center; pointer-events: none; }
.map-empty-prompt span, .map-preview-empty { padding: 5px 8px; border: 1px solid var(--border); border-radius: 5px; background: #14151ce8; color: var(--muted); font-size: 9px; text-align: center; }
.map-view-menu { width: 190px; padding: 5px; border-color: #41404f; background: #191a23; }
.map-menu-title { padding: 4px 7px 5px; border-bottom: 1px solid var(--border); color: var(--muted); font-size: 8px; font-weight: 700; letter-spacing: .8px; }
.map-view-menu button { height: 29px; padding: 0 7px; border: 0; border-radius: 4px; background: transparent; color: var(--text); font-size: 10px; text-align: left; cursor: pointer; }
.map-view-menu button:hover { background: var(--accent-bg); color: #d8ccff; }
.map-inspector.read-only-view { pointer-events: none; opacity: .48; }
.slice-actions { display: flex; flex-wrap: wrap; justify-content: center; gap: 3px; margin-top: 5px; }
.slice-actions .btn { height: auto; min-height: 21px; padding: 3px 5px; font-size: 9px; line-height: 1.2; white-space: normal; }
.slicer-document-bar { display: flex; min-height: 24px; align-items: center; gap: 8px; overflow: hidden; }
.slicer-document-bar strong { overflow: hidden; font-size: 11px; font-weight: 600; text-overflow: ellipsis; white-space: nowrap; }
.slicer-toolbar { display: flex; min-width: 0; flex: 0 0 auto; flex-wrap: wrap; align-items: center; gap: 5px; }
.slicer-toolbar .toolbar-group { display: flex; min-height: 30px; align-items: center; gap: 4px; padding: 3px 5px; border: 1px solid var(--border); border-radius: 6px; background: var(--panel); }
.count-control { display: flex; align-items: center; gap: 4px; color: var(--muted); font-size: 10px; white-space: nowrap; }
.count-control strong { min-width: 15px; color: var(--text); font-size: 10px; text-align: center; }
.guide-count-input { width: 38px; height: 23px; padding: 0 3px; border: 1px solid var(--border); border-radius: 4px; background: var(--raised); color: var(--text); font: inherit; text-align: center; }
.guide-count-input:focus { border-color: var(--accent); outline: 1px solid var(--accent); }
.zoom-value { min-width: 34px; color: var(--muted); font-size: 10px; text-align: center; }
.zoom-hint { color: var(--muted); font-size: 9px; white-space: nowrap; }
.slicer-layout { grid-template-columns: minmax(0, 1fr) 12px var(--slicer-panel-width, 260px); gap: 12px; }
.slicer-frame { overflow: hidden; padding: 8px; }
.slicer-frame .canvas-viewport { width: 100%; height: 100%; max-width: none; max-height: none; overflow: auto; }
.slicer-canvas { max-width: min(calc(100vw - 530px), 100%); max-height: calc(100vh - 260px); }
.side-panel.slice-panel { gap: 9px; padding: 10px; }
.slice-list { gap: 8px; }
.slice-card { padding: 5px; }
.slice-card img { height: 62px; }
.slice-card small { margin-top: 5px; font-size: 9px; }
.slice-actions { flex-direction: column; align-items: stretch; }
.slice-actions .btn { width: 100%; }
.empty-icon { width: auto; min-width: 48px; padding: 0 8px; font-size: 13px; font-weight: 700; }
.nav-icon { font-size: 9px; font-weight: 700; letter-spacing: -.3px; }
.map-dialog-backdrop { position: fixed; z-index: 35; inset: 0; display: grid; place-items: center; background: #0009; }
.map-view-dialog { display: flex; width: 600px; height: 400px; max-width: calc(100vw - 32px); max-height: calc(100vh - 32px); flex-direction: column; gap: 8px; padding: 10px; border: 1px solid var(--border-strong); border-radius: 8px; background: var(--panel); box-shadow: 0 18px 50px #0009; }
.map-view-dialog-header, .map-view-dialog-footer { display: flex; min-height: 26px; align-items: center; justify-content: space-between; gap: 8px; }
.map-view-dialog-header strong, .map-view-dialog-header small { display: block; }
.map-view-dialog-header strong { font-size: 12px; }
.map-view-dialog-header small { margin-top: 2px; color: var(--muted); font-size: 9px; }
.map-view-zoom { display: flex; align-items: center; gap: 4px; color: var(--muted); font-size: 9px; }
.map-view-zoom > span { min-width: 32px; text-align: center; }
.map-projection-stage { position: relative; display: grid; min-height: 0; flex: 1; place-items: center; overflow: auto; border: 1px solid var(--border); border-radius: 5px; background: #0b0c10; }
.map-preview-empty { position: absolute; right: 10px; bottom: 10px; left: 10px; pointer-events: none; }
.map-projection-canvas { display: block; max-width: 100%; max-height: 100%; image-rendering: pixelated; transform-origin: center; }
.map-view-dialog-footer { justify-content: flex-end; border-top: 1px solid var(--border); padding-top: 6px; }
.map-view-dialog-footer .muted { margin-right: auto; font-size: 9px; }
.map-toolbar-zoom { display: flex; align-items: center; gap: 4px; color: var(--muted); font-size: 9px; }
.map-toolbar-zoom > span { min-width: 31px; text-align: center; }
.canvas-frame, .canvas-viewport, .map-projection-stage { scrollbar-width: none; overscroll-behavior: contain; }
.canvas-frame::-webkit-scrollbar, .canvas-viewport::-webkit-scrollbar, .map-projection-stage::-webkit-scrollbar { display: none; }
.canvas-frame.panning, .canvas-frame.panning *, .map-projection-stage.panning, .map-projection-stage.panning * { cursor: grabbing !important; }
@media (max-width: 1050px) {
  .slicer-layout { grid-template-columns: minmax(0, 1fr) 12px var(--slicer-panel-width, 220px); }
}
</style>
