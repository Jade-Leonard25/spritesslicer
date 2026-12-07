<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Box,
  Bug,
  CircleHelp,
  Code2,
  Download,
  FilePlus2,
  FileText,
  FolderOpen,
  Gamepad2,
  Grid2X2,
  Image,
  ImagePlus,
  Layers,
  MessageSquare,
  MoreHorizontal,
  Move,
  PanelLeft,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  RefreshCw,
  Save,
  ScanEye,
  Search,
  Settings,
  ShieldCheck,
  Star,
  Trash2,
  Upload,
  Users,
  X,
  ZoomIn,
  ZoomOut,
} from "@lucide/vue";
import GameViewport from "../components/GameViewport.vue";
import ContextMenu from "../components/ContextMenu.vue";
import SpriteCutDialog from "../components/gameEngine/SpriteCutDialog.vue";
import SpriteNodeDock from "../components/workspaces/sprite/SpriteNodeDock.vue";
import {
  deleteProjectAsset,
  getPersistentStorageStatus,
  getProjectAsset,
  listProjectAssets,
  requestPersistentStorage,
  saveProjectAsset,
  subscribeToAssetChanges,
  type AssetMetadata,
} from "../engine/io/AssetLibrary";
import PanelResizeHandle from "../components/layout/PanelResizeHandle.vue";
import { NODE_CATALOG, NODE_COMPONENTS, NODE_DEFINITIONS } from "./nodeCatalog.js";
import type { SpriteFrameSettings } from "../engine/spriteFrames";

type NodeType = string;

interface EditorNode {
  id: number;
  name: string;
  type: NodeType;
  parentId: number | null;
  depth: number;
  x: number;
  y: number;
  rotation: number;
  scale: number;
  assetId?: string;
  visible?: boolean;
  columns?: number;
  rows?: number;
  frame?: number;
  marginLeft?: number;
  marginTop?: number;
  marginRight?: number;
  marginBottom?: number;
  spacingX?: number;
  spacingY?: number;
  animationFps?: number;
  animationPlaying?: boolean;
}

function getSpriteFrameSettings(node: EditorNode, frame = node.frame ?? 0): SpriteFrameSettings {
  return {
    columns: node.columns ?? 1,
    rows: node.rows ?? 1,
    frame,
    marginLeft: node.marginLeft ?? 0,
    marginTop: node.marginTop ?? 0,
    marginRight: node.marginRight ?? 0,
    marginBottom: node.marginBottom ?? 0,
    spacingX: node.spacingX ?? 0,
    spacingY: node.spacingY ?? 0,
  };
}

const pendingNodeRegistrations = new Map<number, Promise<boolean>>();

function registerEditorNode(node: EditorNode): Promise<boolean> {
  const pending = pendingNodeRegistrations.get(node.id);
  if (pending) return pending;
  const viewport = gameViewport.value;
  if (!viewport) {
    assetError.value = "The 2D viewport is not ready to create this node.";
    return Promise.resolve(false);
  }
  const registration = viewport.addEditorNode(
    String(node.id),
    node.type,
    node.x,
    node.y,
    node.parentId === null ? null : String(node.parentId),
  ).then(() => {
    viewport.setNodeTransform(String(node.id), {
      rotation: node.rotation,
      scale: node.scale,
    });
    viewport.setNodeVisible(String(node.id), node.visible ?? true);
    return true;
  }).catch((error: unknown) => {
    const message = error instanceof Error ? error.message : "Could not create the 2D node.";
    assetError.value = message;
    log(`Could not create ${node.name}: ${message}`);
    return false;
  }).finally(() => {
    pendingNodeRegistrations.delete(node.id);
  });
  pendingNodeRegistrations.set(node.id, registration);
  return registration;
}

async function ensureNodeRegistered(node: EditorNode): Promise<boolean> {
  if (node.parentId !== null) {
    const parent = nodes.value.find((candidate) => candidate.id === node.parentId);
    if (!parent) {
      assetError.value = "The parent node is no longer in the scene.";
      return false;
    }
    if (!(await ensureNodeRegistered(parent))) return false;
  }
  return registerEditorNode(node);
}

interface EditorViewport {
  addEditorNode(id: string, type: string, x: number, y: number, parentId: string | null): Promise<void>;
  addImageAsset(id: string, blob: Blob): Promise<void>;
  clearImageAssets(): Promise<void>;
  clearEditorNodes(): Promise<void>;
  setNodeTransform(
    id: string,
    transform: { x?: number; y?: number; rotation?: number; scale?: number },
  ): void;
  setImageFrame(id: string, settings: SpriteFrameSettings): void;
  setImageAnimation(id: string, settings: { playing: boolean; fps: number }): void;
  setNodeVisible(id: string, visible: boolean): void;
  clearImageAsset(id: string): void;
  removeEditorNode(id: string): void;
  reparentEditorNode(id: string, parentId: string): void;
  screenToWorld(clientX: number, clientY: number): { x: number; y: number };
  worldToNodeLocal(id: string, worldX: number, worldY: number): { x: number; y: number };
}

interface FileDropPayload {
  files: File[];
  clientX: number;
  clientY: number;
}

interface EditorDropPayload {
  sourceId: string;
  sourceType: "node" | "asset";
  targetId: string;
  clientX: number;
  clientY: number;
}

const nodes = ref<EditorNode[]>([]);
const emit = defineEmits(["feedback"]);
const gameViewport = ref<EditorViewport | null>(null);
const assetPicker = ref<HTMLInputElement | null>(null);
const spritePicker = ref<HTMLInputElement | null>(null);
const assets = ref<AssetMetadata[]>([]);
const assetFilter = ref("");
const assetError = ref("");
const persistentStorage = ref<boolean | null>(null);
const storageStatusLoaded = ref(false);
const requestingPersistence = ref(false);
const leftDockWidth = ref(230);
const rightDockWidth = ref(245);
const bottomDockHeight = ref(210);
const selectedNodeId = ref<number | null>(null);
const spriteCutDialogOpen = ref(false);
const sceneTab = ref<"scene" | "import">("scene");
const projectTab = ref<"files" | "history">("files");
const rightTab = ref<"inspector" | "settings">("inspector");
const bottomTab = ref<"output" | "debugger" | "audio" | "spritesheet" | "animation">("output");
const activeMenu = ref<string | null>(null);
const contextMenu = ref<{ x: number; y: number; targetId: number | null } | null>(null);
const nodePickerScope = ref<"root" | "child" | null>(null);
const nodeSearch = ref("");
const nodeFilter = ref("");
const gridVisible = ref(false);
const gridSize = ref(32);
const viewportZoom = ref(1);
const maxFPS = ref(60);
const isPlaying = ref(false);
const output = ref(["2D editor ready. Create a root node to begin."]);
const history = ref<string[]>([]);
let nextNodeId = 1;

const selectedNode = computed(
  () => nodes.value.find((node) => node.id === selectedNodeId.value) ?? null,
);
const selectedNodeDefinition = computed(
  () => selectedNode.value ? NODE_DEFINITIONS[selectedNode.value.type] : null,
);
const selectedAsset = computed(
  () => assets.value.find((asset) => asset.id === selectedNode.value?.assetId) ?? null,
);
const selectedNodeIsSprite = computed(
  () => selectedNode.value?.type === "Sprite2D" || selectedNode.value?.type === "AnimatedSprite2D",
);
const selectedSpriteFrameSettings = computed<SpriteFrameSettings>(() => ({
  columns: selectedNode.value?.columns ?? 1,
  rows: selectedNode.value?.rows ?? 1,
  frame: selectedNode.value?.frame ?? 0,
  marginLeft: selectedNode.value?.marginLeft ?? 0,
  marginTop: selectedNode.value?.marginTop ?? 0,
  marginRight: selectedNode.value?.marginRight ?? 0,
  marginBottom: selectedNode.value?.marginBottom ?? 0,
  spacingX: selectedNode.value?.spacingX ?? 0,
  spacingY: selectedNode.value?.spacingY ?? 0,
}));
const contextMenuItems = computed(() => {
  const targetId = contextMenu.value?.targetId;
  if (targetId === null || targetId === undefined) {
    return [
      { label: "Create 2D Scene", action: "create-2d-root", icon: Grid2X2 },
      { label: "Create UI Root", action: "create-ui-root", icon: PanelLeft },
      { separator: true as const },
      { label: "Other Node…", action: "create-other-root", icon: Plus },
    ];
  }
  const node = nodes.value.find((item) => item.id === targetId);
  const methods = node ? NODE_DEFINITIONS[node.type]?.methods ?? [] : [];
  return [
    { label: "Add Child Node…", action: "add-child", icon: Plus, disabled: !methods.includes("addChild") },
    { label: "Duplicate", action: "duplicate", icon: FilePlus2, disabled: !methods.includes("duplicate") },
    { separator: true as const },
    { label: "Delete Node", action: "delete", icon: Trash2, danger: true, disabled: !methods.includes("queueFree") },
  ];
});
const spriteAnimationPreviewing = computed(
  () => nodes.value.some((node) => node.type === "AnimatedSprite2D" && node.animationPlaying),
);
const sceneLabel = computed(() => selectedNode.value?.depth === 0 ? selectedNode.value.name : "New2DScene");
const menuIcons = {
  File: FileText,
  Edit: Pencil,
  Scene: Layers,
  Project: FolderOpen,
  Debug: Bug,
  Editor: Settings,
  Help: CircleHelp,
};
const filteredNodeTypes = computed(() => {
  const search = nodeSearch.value.trim().toLowerCase();
  return NODE_CATALOG.filter((node) =>
    `${node.type} ${node.category}`.toLowerCase().includes(search),
  );
});
const visibleAssets = computed(() => {
  const search = assetFilter.value.trim().toLowerCase();
  return assets.value.filter((asset) =>
    `${asset.name} ${asset.kind} ${asset.details.source ?? ""}`.toLowerCase().includes(search),
  );
});
const visibleNodes = computed(() => {
  const search = nodeFilter.value.trim().toLowerCase();
  return nodes.value.filter((node) => `${node.name} ${node.type}`.toLowerCase().includes(search));
});

function sortSceneTree(): void {
  const originalOrder = new Map(nodes.value.map((node, index) => [node.id, index]));
  const childrenByParent = new Map<number | null, EditorNode[]>();
  for (const node of nodes.value) {
    const siblings = childrenByParent.get(node.parentId) ?? [];
    siblings.push(node);
    childrenByParent.set(node.parentId, siblings);
  }
  const ordered: EditorNode[] = [];
  const visit = (parentId: number | null): void => {
    const children = childrenByParent.get(parentId) ?? [];
    children.sort((a, b) => (originalOrder.get(a.id) ?? 0) - (originalOrder.get(b.id) ?? 0));
    for (const child of children) {
      ordered.push(child);
      visit(child.id);
    }
  };
  visit(null);
  if (ordered.length === nodes.value.length) nodes.value = ordered;
}

function log(message: string): void {
  output.value = [...output.value.slice(-39), message];
}

async function refreshAssets(): Promise<void> {
  try {
    assets.value = await listProjectAssets();
    assetError.value = "";
  } catch (error) {
    assetError.value = error instanceof Error ? error.message : "Could not load the asset library.";
  }
}

async function deleteAsset(asset: AssetMetadata): Promise<void> {
  try {
    await deleteProjectAsset(asset.id);
    for (const node of nodes.value) {
      if (node.assetId !== asset.id) continue;
      gameViewport.value?.clearImageAsset(String(node.id));
      node.assetId = undefined;
      node.columns = 1;
      node.rows = 1;
      node.frame = 0;
      node.marginLeft = 0;
      node.marginTop = 0;
      node.marginRight = 0;
      node.marginBottom = 0;
      node.spacingX = 0;
      node.spacingY = 0;
      node.animationPlaying = false;
    }
    await refreshAssets();
    recordHistory(`Deleted ${asset.name} from project assets`);
    log(`${asset.name} deleted from project assets.`);
    assetError.value = "";
  } catch (error) {
    assetError.value = error instanceof Error ? error.message : "Could not delete this project asset.";
    log(`Asset deletion failed: ${assetError.value}`);
  }
}

async function importAsset(event: Event): Promise<void> {
  const input = event.target;
  if (!(input instanceof HTMLInputElement)) return;
  const file = input.files?.[0];
  input.value = "";
  if (!file) return;
  try {
    const asset = await storeImageFile(file, "Game Engine import");
    await refreshAssets();
    if (selectedNodeIsSprite.value && selectedNode.value) {
      await assignImageToNode(selectedNode.value, asset);
    } else {
      log(`Imported ${asset.name} into the shared asset library.`);
    }
  } catch (error) {
    assetError.value = error instanceof Error ? error.message : "Could not import this asset.";
    log(`Asset import failed: ${assetError.value}`);
  }
}

function isImageFile(file: File): boolean {
  return file.type.startsWith("image/") || /\.(png|jpe?g|webp|gif|bmp|svg)$/i.test(file.name);
}

async function storeImageFile(file: File, source: string): Promise<AssetMetadata> {
  if (!isImageFile(file)) throw new Error(`${file.name} is not a supported image file.`);
  return saveProjectAsset({
    blob: file,
    name: file.name,
    kind: "image",
    details: { source },
  });
}

async function importDroppedFiles(payload: FileDropPayload): Promise<void> {
  if (!payload.files.length) return;
  try {
    for (const file of payload.files) {
      if (!isImageFile(file)) throw new Error(`${file.name} is not a supported image file.`);
    }
    for (const file of payload.files) {
      await storeImageFile(file, "Game Engine file drop");
    }
    await refreshAssets();
    log(`${payload.files.length} image${payload.files.length === 1 ? "" : "s"} added to the project assets.`);
    assetError.value = "";
  } catch (error) {
    assetError.value = error instanceof Error ? error.message : "Could not import the dropped files.";
    log(`File drop failed: ${assetError.value}`);
  }
}

async function importDroppedSprite(payload: FileDropPayload): Promise<void> {
  const node = selectedNode.value;
  if (!node || !selectedNodeIsSprite.value) {
    assetError.value = "Select a Sprite2D or AnimatedSprite2D before dropping an image here.";
    return;
  }
  if (payload.files.length !== 1) {
    assetError.value = "Drop one sprite sheet at a time.";
    return;
  }
  try {
    const asset = await storeImageFile(payload.files[0], "2D Sprite file drop");
    await refreshAssets();
    await assignImageToNode(node, asset);
  } catch (error) {
    assetError.value = error instanceof Error ? error.message : "Could not assign the dropped image.";
    log(`Sprite file drop failed: ${assetError.value}`);
  }
}

async function placeAssetAtWorldPosition(
  asset: AssetMetadata,
  worldX: number,
  worldY: number,
): Promise<void> {
  if (!nodes.value.length) await createRoot("Node2D");
  const root = nodes.value.find((node) => node.parentId === null);
  const viewport = gameViewport.value;
  if (!root || !viewport) throw new Error("Create a scene and wait for the viewport before dropping an image.");
  if (!(await ensureNodeRegistered(root))) {
    throw new Error(assetError.value || "The scene root could not be added to the 2D viewport.");
  }
  const position = viewport.worldToNodeLocal(String(root.id), worldX, worldY);
  const node: EditorNode = {
    id: nextNodeId++,
    name: asset.name.replace(/\.[^.]+$/, "") || "Sprite2D",
    type: "Sprite2D",
    parentId: root.id,
    depth: root.depth + 1,
    x: position.x,
    y: position.y,
    rotation: 0,
    scale: 1,
    visible: true,
  };
  await assignImageToNode(node, asset);
  nodes.value.push(node);
  selectedNodeId.value = node.id;
}

async function placeDroppedFiles(payload: FileDropPayload): Promise<void> {
  const viewport = gameViewport.value;
  if (!viewport) {
    assetError.value = "The 2D viewport is not ready to receive files.";
    return;
  }
  try {
    for (const file of payload.files) {
      if (!isImageFile(file)) throw new Error(`${file.name} is not a supported image file.`);
    }
    const worldPosition = viewport.screenToWorld(payload.clientX, payload.clientY);
    for (const [index, file] of payload.files.entries()) {
      const asset = await storeImageFile(file, "2D Viewport file drop");
      await placeAssetAtWorldPosition(asset, worldPosition.x + index * 24, worldPosition.y + index * 24);
    }
    await refreshAssets();
    assetError.value = "";
  } catch (error) {
    assetError.value = error instanceof Error ? error.message : "Could not place the dropped image.";
    log(`Viewport file drop failed: ${assetError.value}`);
  }
}

async function placeDroppedAsset(payload: EditorDropPayload): Promise<void> {
  if (payload.sourceType !== "asset") return;
  const asset = assets.value.find((item) => item.id === payload.sourceId);
  const viewport = gameViewport.value;
  if (!asset || !viewport) {
    assetError.value = asset ? "The 2D viewport is not ready." : "This project asset is no longer available.";
    return;
  }
  try {
    const worldPosition = viewport.screenToWorld(payload.clientX, payload.clientY);
    await placeAssetAtWorldPosition(asset, worldPosition.x, worldPosition.y);
    assetError.value = "";
  } catch (error) {
    assetError.value = error instanceof Error ? error.message : "Could not place this project asset.";
    log(`Asset placement failed: ${assetError.value}`);
  }
}

async function assignDroppedAssetToNode(payload: EditorDropPayload): Promise<void> {
  const targetId = Number(payload.targetId);
  const target = nodes.value.find((node) => node.id === targetId);
  const asset = assets.value.find((item) => item.id === payload.sourceId);
  if (!target || !asset) {
    assetError.value = "The target node or project asset is no longer available.";
    return;
  }
  if (target.type === "Sprite2D" || target.type === "AnimatedSprite2D") {
    try {
      await assignImageToNode(target, asset);
      assetError.value = "";
      recordHistory(`Assigned ${asset.name} to ${target.name}`);
      return;
    } catch (error) {
      assetError.value = error instanceof Error ? error.message : "Could not assign this image.";
      return;
    }
  }
  const child: EditorNode = {
    id: nextNodeId++,
    name: asset.name.replace(/\.[^.]+$/, "") || "Sprite2D",
    type: "Sprite2D",
    parentId: target.id,
    depth: target.depth + 1,
    x: 0,
    y: 0,
    rotation: 0,
    scale: 1,
    visible: true,
  };
  try {
    await assignImageToNode(child, asset);
    nodes.value.push(child);
    selectedNodeId.value = child.id;
  } catch (error) {
    assetError.value = error instanceof Error ? error.message : "Could not place this image under the node.";
    log(`Asset drop failed: ${assetError.value}`);
  }
}

async function assignDroppedAssetToSelectedSprite(payload: EditorDropPayload): Promise<void> {
  if (payload.sourceType !== "asset") return;
  const node = selectedNode.value;
  const asset = assets.value.find((item) => item.id === payload.sourceId);
  if (!node || !selectedNodeIsSprite.value || !asset) {
    assetError.value = "Select a Sprite2D node and choose an image asset to assign.";
    return;
  }
  try {
    await assignImageToNode(node, asset);
  } catch (error) {
    assetError.value = error instanceof Error ? error.message : "Could not assign this image.";
  }
}

async function addAssetToScene(asset: AssetMetadata): Promise<void> {
  if (!asset.mimeType.startsWith("image/")) {
    log(`${asset.name} is stored in the library but is not an image that can be placed in the viewport.`);
    return;
  }
  try {
    if (selectedNodeIsSprite.value && selectedNode.value) {
      await assignImageToNode(selectedNode.value, asset);
      return;
    }
    if (!nodes.value.length) await createRoot("Node2D");
    const parent = selectedNode.value ?? nodes.value[0];
    if (!parent) throw new Error(assetError.value || "Create a scene root before adding an image.");
    const node: EditorNode = {
      id: nextNodeId++,
      name: asset.name.replace(/\.[^.]+$/, "") || "Sprite2D",
      type: "Sprite2D",
      parentId: parent.id,
      depth: parent.depth + 1,
      x: 0,
      y: 0,
      rotation: 0,
      scale: 1,
      visible: true,
    };
    await assignImageToNode(node, asset);
    nodes.value.push(node);
    selectedNodeId.value = node.id;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not add this asset to the scene.";
    assetError.value = message;
    log(`Could not add ${asset.name}: ${message}`);
  }
}

async function assignImageToNode(node: EditorNode, asset: AssetMetadata): Promise<void> {
  if (!asset.mimeType.startsWith("image/")) throw new Error("Choose an image asset.");
  const storedAsset = await getProjectAsset(asset.id);
  if (!storedAsset) throw new Error("This asset is no longer available in the library.");
  if (!storedAsset.mimeType.startsWith("image/")) {
    throw new Error("This library entry does not contain a supported image.");
  }
  const viewport = gameViewport.value;
  if (!viewport) throw new Error("The 2D viewport is not ready yet.");
  const nodeIsInScene = nodes.value.some((current) => current.id === node.id);
  if (!(await ensureNodeRegistered(node))) {
    throw new Error(assetError.value || "The node or its parent could not be added to the 2D viewport.");
  }
  node.columns = 1;
  node.rows = 1;
  node.frame = 0;
  node.marginLeft = 0;
  node.marginTop = 0;
  node.marginRight = 0;
  node.marginBottom = 0;
  node.spacingX = 0;
  node.spacingY = 0;
  node.animationFps ??= 8;
  node.animationPlaying = false;
  try {
    await viewport.addImageAsset(String(node.id), storedAsset.blob);
    node.assetId = asset.id;
    viewport.setNodeTransform(String(node.id), {
      x: node.x,
      y: node.y,
      rotation: node.rotation,
      scale: node.scale,
    });
    viewport.setNodeVisible(String(node.id), node.visible ?? true);
    viewport.setImageFrame(String(node.id), getSpriteFrameSettings(node));
    viewport.setImageAnimation(String(node.id), {
      playing: node.type === "AnimatedSprite2D" && node.animationPlaying === true,
      fps: node.animationFps,
    });
  } catch (error) {
    if (!nodeIsInScene) viewport.removeEditorNode(String(node.id));
    throw error;
  }
  recordHistory(`Assigned ${asset.name} to ${node.name}`);
  assetError.value = "";
  log(`Assigned ${asset.name} to ${node.name}.`);
}

async function importImageForSelectedNode(event: Event): Promise<void> {
  const input = event.target;
  if (!(input instanceof HTMLInputElement)) return;
  const file = input.files?.[0];
  input.value = "";
  const node = selectedNode.value;
  if (!file || !node || !selectedNodeIsSprite.value) return;
  try {
    const asset = await storeImageFile(file, "2D Sprite node");
    await refreshAssets();
    await assignImageToNode(node, asset);
  } catch (error) {
    assetError.value = error instanceof Error ? error.message : "Could not import this image.";
    log(`Image import failed: ${assetError.value}`);
  }
}

async function assignSelectedAsset(event: Event): Promise<void> {
  const input = event.target;
  const node = selectedNode.value;
  if (!(input instanceof HTMLSelectElement) || !node || !input.value) return;
  const asset = assets.value.find((item) => item.id === input.value);
  if (!asset) {
    assetError.value = "This image is no longer available in the asset library.";
    return;
  }
  try {
    await assignImageToNode(node, asset);
  } catch (error) {
    assetError.value = error instanceof Error ? error.message : "Could not assign this image.";
    log(`Image assignment failed: ${assetError.value}`);
  }
}

function applySpriteCutSettings(settings: SpriteFrameSettings): void {
  const node = selectedNode.value;
  if (!node?.assetId) return;
  const previous = getSpriteFrameSettings(node);
  Object.assign(node, settings);
  try {
    gameViewport.value?.setImageFrame(String(node.id), settings);
    assetError.value = "";
    recordHistory(`Cut ${node.name} sprite sheet into ${settings.columns} × ${settings.rows} frames`);
    log(`${node.name} sprite sheet cut into ${settings.columns} columns and ${settings.rows} rows.`);
  } catch (error) {
    Object.assign(node, previous);
    assetError.value = error instanceof Error ? error.message : "Could not cut this sprite sheet.";
    log(`Sprite sheet cut failed: ${assetError.value}`);
  }
}

function openSpriteCutDialog(): void {
  if (!selectedNode.value?.assetId || !selectedNodeIsSprite.value) return;
  spriteCutDialogOpen.value = true;
}

function updateAnimationFps(event: Event): void {
  const input = event.target;
  const node = selectedNode.value;
  if (!(input instanceof HTMLInputElement) || !node) return;
  const fps = Number(input.value);
  if (!Number.isInteger(fps) || fps < 1 || fps > 60) {
    input.value = String(node.animationFps ?? 8);
    return;
  }
  const previousFps = node.animationFps ?? 8;
  node.animationFps = fps;
  try {
    gameViewport.value?.setImageAnimation(String(node.id), {
      playing: node.animationPlaying === true,
      fps,
    });
    assetError.value = "";
  } catch (error) {
    node.animationFps = previousFps;
    input.value = String(previousFps);
    assetError.value = error instanceof Error ? error.message : "Could not update sprite animation.";
  }
}

function updateAnimationPlaying(event: Event): void {
  const input = event.target;
  const node = selectedNode.value;
  if (!(input instanceof HTMLInputElement) || !node) return;
  node.animationPlaying = input.checked;
  gameViewport.value?.setImageAnimation(String(node.id), {
    playing: node.animationPlaying,
    fps: node.animationFps ?? 8,
  });
}

async function requestStoragePersistence(): Promise<void> {
  if (requestingPersistence.value) return;
  requestingPersistence.value = true;
  try {
    persistentStorage.value = await requestPersistentStorage();
    log(
      persistentStorage.value === null
        ? "Persistent browser storage is not supported."
        : persistentStorage.value
          ? "Persistent storage was granted."
          : "Persistent storage was not granted; browser cleanup may remove local assets.",
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "The storage request failed.";
    assetError.value = message;
    log(`Storage request failed: ${message}`);
  } finally {
    requestingPersistence.value = false;
  }
}

function recordHistory(message: string): void {
  history.value = [message, ...history.value].slice(0, 30);
}

async function createRoot(type: NodeType): Promise<boolean> {
  if (nodes.value.length) return false;
  const node: EditorNode = {
    id: nextNodeId++,
    name: type,
    type,
    parentId: null,
    depth: 0,
    x: 0,
    y: 0,
    rotation: 0,
    scale: 1,
    visible: true,
  };
  nodes.value = [node];
  selectedNodeId.value = node.id;
  nodePickerScope.value = null;
  nodeFilter.value = "";
  if (!(await registerEditorNode(node))) {
    nodes.value = [];
    selectedNodeId.value = null;
    return false;
  }
  recordHistory(`Created ${type} root`);
  log(type === "Node2D" ? "Node2D root created. No Camera2D node was added." : `${type} root created.`);
  return true;
}

async function addNode(type: NodeType): Promise<void> {
  if (!nodes.value.length) {
    await createRoot(type);
    return;
  }
  const parent = selectedNode.value ?? nodes.value[0];
  if (!(await ensureNodeRegistered(parent))) return;
  const node: EditorNode = {
    id: nextNodeId++,
    name: type,
    type,
    parentId: parent.id,
    depth: parent.depth + 1,
    x: 0,
    y: 0,
    rotation: 0,
    scale: 1,
    visible: true,
  };
  if (!(await registerEditorNode(node))) return;
  nodes.value.push(node);
  selectedNodeId.value = node.id;
  nodePickerScope.value = null;
  nodeFilter.value = "";
  recordHistory(`Added ${type} to ${parent.name}`);
  log(`${type} added to ${parent.name}.`);
}

function newScene(): void {
  void gameViewport.value?.clearEditorNodes().catch((error: unknown) => {
    log(`Could not clear scene nodes: ${error instanceof Error ? error.message : "unknown error"}`);
  });
  nodes.value = [];
  selectedNodeId.value = null;
  nodePickerScope.value = null;
  isPlaying.value = false;
  recordHistory("Created an empty scene");
  log("New empty scene created.");
}

function openNodePicker(scope: "root" | "child"): void {
  nodePickerScope.value = nodePickerScope.value === scope ? null : scope;
  nodeSearch.value = "";
}

function openSceneContextMenu(event: MouseEvent): void {
  event.preventDefault();
  const selectedId = nodes.value.find((node) => node.id === selectedNodeId.value)?.id;
  contextMenu.value = {
    x: event.clientX,
    y: event.clientY,
    targetId: selectedId ?? nodes.value[0]?.id ?? null,
  };
}

function openNodeContextMenu(nodeId: number, event: MouseEvent): void {
  event.preventDefault();
  selectedNodeId.value = nodeId;
  contextMenu.value = { x: event.clientX, y: event.clientY, targetId: nodeId };
}

function handleSceneContextAction(action: string): void {
  const targetId = contextMenu.value?.targetId;
  if (targetId !== null && targetId !== undefined && nodes.value.some((node) => node.id === targetId)) {
    selectedNodeId.value = targetId;
  }
  contextMenu.value = null;
  if (action === "add-child") openNodePicker("child");
  else if (action === "duplicate") void duplicateSelectedNode();
  else if (action === "delete") deleteSelectedNode();
  else if (action === "create-2d-root") createRoot("Node2D");
  else if (action === "create-ui-root") createRoot("Control");
  else if (action === "create-other-root") openNodePicker("root");
}

function chooseNodeType(type: string): void {
  if (nodePickerScope.value === "child" && nodes.value.length) void addNode(type);
  else void createRoot(type);
}

function updateSelected(field: "name" | "x" | "y" | "rotation" | "scale", value: string | number): void {
  if (!selectedNode.value) return;
  if (field === "name") {
    selectedNode.value.name = String(value).trim() || selectedNode.value.type;
    return;
  }
  const nextValue = Number(value);
  if (!Number.isFinite(nextValue)) return;
  selectedNode.value[field] = nextValue;
  gameViewport.value?.setNodeTransform(String(selectedNode.value.id), {
    x: selectedNode.value.x,
    y: selectedNode.value.y,
    rotation: selectedNode.value.rotation,
    scale: selectedNode.value.scale,
  });
}

function selectEditorNode(id: string): void {
  const node = nodes.value.find((item) => String(item.id) === id);
  if (node) selectedNodeId.value = node.id;
}

function updateNodePosition(position: { id: string; x: number; y: number }): void {
  const node = nodes.value.find((item) => String(item.id) === position.id);
  if (!node) return;
  node.x = position.x;
  node.y = position.y;
}

function reparentNode(payload: EditorDropPayload): void {
  if (payload.sourceType === "asset") {
    void assignDroppedAssetToNode(payload);
    return;
  }
  const sourceId = Number(payload.sourceId);
  const targetId = Number(payload.targetId);
  const source = nodes.value.find((node) => node.id === sourceId);
  const target = nodes.value.find((node) => node.id === targetId);
  if (!source || !target || source.id === target.id) return;
  if (source.parentId === null) {
    assetError.value = "The root node cannot be moved beneath another node.";
    return;
  }
  if (source.parentId === target.id) return;

  const subtree = new Set([source.id]);
  let added = true;
  while (added) {
    added = false;
    for (const node of nodes.value) {
      if (node.parentId !== null && subtree.has(node.parentId) && !subtree.has(node.id)) {
        subtree.add(node.id);
        added = true;
      }
    }
  }
  if (subtree.has(target.id)) {
    assetError.value = "A node cannot be moved beneath itself or one of its children.";
    return;
  }

  const viewport = gameViewport.value;
  if (!viewport) {
    assetError.value = "The 2D viewport is not ready to move this node.";
    return;
  }
  try {
    viewport.reparentEditorNode(String(source.id), String(target.id));
    source.parentId = target.id;
    const updateDepth = (node: EditorNode, depth: number): void => {
      node.depth = depth;
      for (const child of nodes.value) {
        if (child.parentId === node.id) updateDepth(child, depth + 1);
      }
    };
    updateDepth(source, target.depth + 1);
    sortSceneTree();
    assetError.value = "";
    recordHistory(`Moved ${source.name} under ${target.name}`);
    log(`${source.name} moved under ${target.name}.`);
  } catch (error) {
    assetError.value = error instanceof Error ? error.message : "Could not move this node.";
    log(`Node move failed: ${assetError.value}`);
  }
}

function updateNodeVisibility(event: Event): void {
  const input = event.target;
  const node = selectedNode.value;
  if (!(input instanceof HTMLInputElement) || !node) return;
  node.visible = input.checked;
  gameViewport.value?.setNodeVisible(String(node.id), node.visible);
}

function removeImageFromSelectedNode(): void {
  const node = selectedNode.value;
  if (!node?.assetId) return;
  gameViewport.value?.clearImageAsset(String(node.id));
  node.assetId = undefined;
  node.columns = 1;
  node.rows = 1;
  node.frame = 0;
  node.marginLeft = 0;
  node.marginTop = 0;
  node.marginRight = 0;
  node.marginBottom = 0;
  node.spacingX = 0;
  node.spacingY = 0;
  node.animationPlaying = false;
  recordHistory(`Removed image from ${node.name}`);
  assetError.value = "";
  log(`Image removed from ${node.name}; the project asset was kept.`);
}

async function duplicateSelectedNode(): Promise<void> {
  const source = selectedNode.value;
  if (!source) return;
  const duplicate: EditorNode = {
    ...source,
    id: nextNodeId++,
    name: `${source.name} Copy`,
    x: source.x + 24,
    y: source.y + 24,
    visible: source.visible ?? true,
    animationPlaying: false,
  };
  try {
    if (source.assetId) {
      const asset = assets.value.find((item) => item.id === source.assetId);
      if (!asset) throw new Error("The source node's image is no longer available.");
      await assignImageToNode(duplicate, asset);
      duplicate.columns = source.columns ?? 1;
      duplicate.rows = source.rows ?? 1;
      duplicate.frame = source.frame ?? 0;
      duplicate.marginLeft = source.marginLeft ?? 0;
      duplicate.marginTop = source.marginTop ?? 0;
      duplicate.marginRight = source.marginRight ?? 0;
      duplicate.marginBottom = source.marginBottom ?? 0;
      duplicate.spacingX = source.spacingX ?? 0;
      duplicate.spacingY = source.spacingY ?? 0;
      duplicate.animationFps = source.animationFps ?? 8;
      duplicate.animationPlaying = source.animationPlaying ?? false;
      gameViewport.value?.setImageFrame(String(duplicate.id), getSpriteFrameSettings(duplicate));
      gameViewport.value?.setImageAnimation(String(duplicate.id), {
        playing: duplicate.type === "AnimatedSprite2D" && duplicate.animationPlaying,
        fps: duplicate.animationFps,
      });
      gameViewport.value?.setNodeVisible(String(duplicate.id), duplicate.visible ?? true);
    }
    if (!source.assetId) {
      if (!(await ensureNodeRegistered(duplicate))) return;
    }
    nodes.value.push(duplicate);
    selectedNodeId.value = duplicate.id;
    recordHistory(`Duplicated ${source.name}`);
    log(`${source.name} duplicated.`);
  } catch (error) {
    assetError.value = error instanceof Error ? error.message : "Could not duplicate this node.";
    log(`Node duplication failed: ${assetError.value}`);
  }
}

function deleteSelectedNode(): void {
  const selected = selectedNode.value;
  if (!selected) return;
  const removedIds = new Set([selected.id]);
  let addedDescendant = true;
  while (addedDescendant) {
    addedDescendant = false;
    for (const node of nodes.value) {
      if (node.parentId !== null && removedIds.has(node.parentId) && !removedIds.has(node.id)) {
        removedIds.add(node.id);
        addedDescendant = true;
      }
    }
  }
  const removedNodes = nodes.value.filter((node) => removedIds.has(node.id));
  const getDepth = (node: EditorNode): number => {
    let depth = 0;
    let parentId = node.parentId;
    while (parentId !== null) {
      depth += 1;
      parentId = nodes.value.find((candidate) => candidate.id === parentId)?.parentId ?? null;
    }
    return depth;
  };
  removedNodes.sort((a, b) => getDepth(b) - getDepth(a));
  for (const node of removedNodes) gameViewport.value?.removeEditorNode(String(node.id));
  nodes.value = nodes.value.filter((node) => !removedIds.has(node.id));
  selectedNodeId.value = nodes.value.some((node) => node.id === selected.parentId)
    ? selected.parentId
    : nodes.value[0]?.id ?? null;
  recordHistory(`Deleted ${selected.name} and its children`);
  log(`${selected.name} and its children removed from the scene.`);
}

function selectSpriteFrame(frame: number): void {
  const node = selectedNode.value;
  if (!node?.assetId || !Number.isInteger(frame) || frame < 0) return;
  try {
    gameViewport.value?.setImageFrame(String(node.id), getSpriteFrameSettings(node, frame));
    node.frame = frame;
    assetError.value = "";
  } catch (error) {
    assetError.value = error instanceof Error ? error.message : "Could not select this sprite frame.";
  }
}

function updateSelectedFromInput(
  field: "name" | "x" | "y" | "rotation" | "scale",
  event: Event,
): void {
  if (event.target instanceof HTMLInputElement) {
    updateSelected(field, event.target.value);
  }
}

function updateGridSize(event: Event): void {
  const input = event.target as HTMLInputElement;
  const size = Number(input.value);
  if (!Number.isFinite(size)) return;
  gridSize.value = Math.max(8, Math.min(256, Math.round(size)));
}

function updateMaxFPS(event: Event): void {
  const input = event.target as HTMLInputElement;
  const fps = Number(input.value);
  if (!Number.isFinite(fps)) return;
  maxFPS.value = Math.max(1, Math.min(240, Math.round(fps)));
}

function togglePlay(): void {
  isPlaying.value = !isPlaying.value;
  log(isPlaying.value ? "Scene started." : "Scene paused.");
}

async function saveScene(): Promise<void> {
  const sceneData = {
    format: "frameslice-2d-scene",
    version: 1,
    nodes: nodes.value,
  };
  const content = JSON.stringify(sceneData, null, 2);
  const blob = new Blob([content], { type: "application/json" });
  try {
    await saveProjectAsset({
      blob,
      name: `${sceneLabel.value || "empty-scene"}.scene.json`,
      kind: "scene",
      details: { source: "Game Engine", nodeCount: nodes.value.length },
    });
    await refreshAssets();
  } catch (error) {
    assetError.value = error instanceof Error ? error.message : "Could not save the scene to the asset library.";
    log(`Scene download is available, but library save failed: ${assetError.value}`);
  }
  const url = URL.createObjectURL(blob);
  const download = document.createElement("a");
  download.href = url;
  download.download = `${sceneLabel.value || "empty-scene"}.scene.json`;
  download.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
  log("Scene downloaded as JSON.");
}

function toggleMenu(menu: string): void {
  activeMenu.value = activeMenu.value === menu ? null : menu;
}

function runMenuAction(action: string): void {
  activeMenu.value = null;
  if (action === "new-scene") newScene();
  else if (action === "save-scene") saveScene();
  else if (action === "add-node") openNodePicker(nodes.value.length ? "child" : "root");
  else if (action === "run") togglePlay();
  else if (action === "settings") rightTab.value = "settings";
  else if (action === "inspector") rightTab.value = "inspector";
  else if (action === "grid") gridVisible.value = !gridVisible.value;
  else if (action === "reset-zoom") viewportZoom.value = 1;
  else if (action === "output") bottomTab.value = "output";
  else if (action === "debugger") bottomTab.value = "debugger";
  else if (action === "audio") bottomTab.value = "audio";
}

watch(gridVisible, (visible) => {
  log(`Grid ${visible ? "enabled" : "hidden"}.`);
});

let unsubscribeAssets: (() => void) | null = null;
onMounted(() => {
  void refreshAssets();
  void getPersistentStorageStatus().then((status) => {
    persistentStorage.value = status;
    storageStatusLoaded.value = true;
  }).catch((error: unknown) => {
    assetError.value = error instanceof Error ? error.message : "Could not read storage status.";
    storageStatusLoaded.value = true;
  });
  unsubscribeAssets = subscribeToAssetChanges(() => {
    void refreshAssets();
  });
});

onUnmounted(() => {
  unsubscribeAssets?.();
  unsubscribeAssets = null;
});
</script>

<template>
  <main class="engine-editor" aria-label="2D game editor" @click="activeMenu = null">
    <input ref="spritePicker" class="asset-picker" type="file" accept="image/*" @change="importImageForSelectedNode" />
    <header class="godot-header">
      <nav class="godot-menus" aria-label="Editor menus">
        <div v-for="menu in ['File', 'Edit', 'Scene', 'Project', 'Debug', 'Editor', 'Help']" :key="menu" class="godot-menu-wrap">
          <button type="button" class="godot-menu-button" :aria-expanded="activeMenu === menu" @click.stop="toggleMenu(menu)">
            <component :is="menuIcons[menu]" :size="13" aria-hidden="true" />{{ menu }}
          </button>
          <div v-if="activeMenu === menu" class="godot-menu-popover" @click.stop>
            <template v-if="menu === 'File'">
              <button type="button" @click="runMenuAction('new-scene')"><FilePlus2 :size="14" aria-hidden="true" />New Scene</button>
              <button type="button" @click="runMenuAction('save-scene')"><Save :size="14" aria-hidden="true" />Download Scene JSON…</button>
            </template>
            <template v-else-if="menu === 'Edit'">
              <button type="button" @click="runMenuAction('grid')"><Grid2X2 :size="14" aria-hidden="true" />{{ gridVisible ? "Hide Grid" : "Show Grid" }}</button>
              <button type="button" @click="runMenuAction('reset-zoom')"><RotateCcw :size="14" aria-hidden="true" />Reset View Zoom</button>
            </template>
            <template v-else-if="menu === 'Scene'">
              <button type="button" @click="runMenuAction('new-scene')"><FilePlus2 :size="14" aria-hidden="true" />New Scene</button>
              <button type="button" @click="runMenuAction('add-node')"><Plus :size="14" aria-hidden="true" />Add Node…</button>
              <button type="button" :disabled="!nodes.length" @click="runMenuAction('run')"><component :is="isPlaying ? Pause : Play" :size="14" aria-hidden="true" />{{ isPlaying ? "Stop Scene" : "Run Scene" }}</button>
            </template>
            <template v-else-if="menu === 'Project'">
              <button type="button" @click="runMenuAction('settings')"><Settings :size="14" aria-hidden="true" />Engine Settings</button>
              <button type="button" @click="runMenuAction('new-scene')"><FilePlus2 :size="14" aria-hidden="true" />New Scene</button>
            </template>
            <template v-else-if="menu === 'Debug'">
              <button type="button" @click="runMenuAction('output')"><MessageSquare :size="14" aria-hidden="true" />Output</button>
              <button type="button" @click="runMenuAction('debugger')"><Bug :size="14" aria-hidden="true" />Debugger</button>
              <button type="button" @click="runMenuAction('audio')"><Activity :size="14" aria-hidden="true" />Audio</button>
            </template>
            <template v-else-if="menu === 'Editor'">
              <button type="button" @click="runMenuAction('settings')"><Settings :size="14" aria-hidden="true" />Engine Settings</button>
              <button type="button" @click="runMenuAction('grid')"><Grid2X2 :size="14" aria-hidden="true" />{{ gridVisible ? "Hide Grid" : "Show Grid" }}</button>
              <button type="button" @click="runMenuAction('reset-zoom')"><RotateCcw :size="14" aria-hidden="true" />Reset View Zoom</button>
            </template>
            <template v-else>
              <a href="https://docs.godotengine.org/en/stable/classes/class_node2d.html" target="_blank" rel="noreferrer"><CircleHelp :size="14" aria-hidden="true" />Godot 2D Node Reference</a>
              <a href="https://pixijs.com/8.x/guides" target="_blank" rel="noreferrer"><CircleHelp :size="14" aria-hidden="true" />PixiJS 8 Documentation</a>
            </template>
          </div>
        </div>
      </nav>
      <nav class="editor-modes" aria-label="Editor mode">
        <button type="button" class="mode-button active"><Grid2X2 :size="13" aria-hidden="true" />2D</button>
        <button type="button" class="mode-button" disabled title="3D editing is not supported"><Box :size="13" aria-hidden="true" />3D</button>
        <button type="button" class="mode-button" disabled title="Script editing is not available yet"><Code2 :size="13" aria-hidden="true" />Script</button>
        <button type="button" class="mode-button" @click="togglePlay"><Gamepad2 :size="13" aria-hidden="true" />Game</button>
        <button type="button" class="mode-button" disabled title="Asset Store integration is not available yet"><Download :size="13" aria-hidden="true" />Asset Store</button>
      </nav>
      <div class="run-controls">
        <button type="button" class="feedback-button" @click.stop="emit('feedback')"><MessageSquare :size="13" aria-hidden="true" />Feedback</button>
        <button type="button" class="run-button" :class="{ running: isPlaying }" :aria-label="isPlaying ? 'Pause scene' : 'Run scene'" @click="togglePlay">
          <component :is="isPlaying ? Pause : Play" :size="14" aria-hidden="true" />
        </button>
        <span class="run-state"><i :class="{ running: isPlaying }"></i>{{ isPlaying ? "Running" : "Stopped" }}</span>
      </div>
    </header>

    <div
      class="editor-layout"
      :style="{
        '--editor-left-width': `${leftDockWidth}px`,
        '--editor-right-width': `${rightDockWidth}px`,
      }"
    >
      <aside class="editor-left">
        <section class="dock-panel scene-panel">
          <header class="panel-tabs">
            <button type="button" :class="{ active: sceneTab === 'scene' }" @click="sceneTab = 'scene'"><Layers :size="13" aria-hidden="true" />Scene</button>
            <button type="button" :class="{ active: sceneTab === 'import' }" @click="sceneTab = 'import'"><Upload :size="13" aria-hidden="true" />Import</button>
            <span class="panel-spacer"></span>
            <button v-if="sceneTab === 'scene' && nodes.length" type="button" title="Add child node" aria-label="Add child node" @click="openNodePicker('child')"><Plus :size="14" aria-hidden="true" /></button>
            <button type="button" title="Scene options" aria-label="Scene options"><MoreHorizontal :size="14" aria-hidden="true" /></button>
          </header>
          <div
            v-if="sceneTab === 'scene'"
            class="scene-panel-content"
            @contextmenu="openSceneContextMenu"
          >
            <div class="scene-tools">
              <button type="button" title="Add a child node" aria-label="Add a child node" :disabled="!nodes.length" @click="openNodePicker('child')"><Plus :size="14" aria-hidden="true" /></button>
              <button type="button" title="Instance a scene" aria-label="Instance a scene" disabled><FilePlus2 :size="14" aria-hidden="true" /></button>
              <input v-model="nodeFilter" aria-label="Filter nodes" placeholder="Filter Nodes" />
              <button type="button" title="Search nodes" aria-label="Search nodes"><Search :size="14" aria-hidden="true" /></button>
            </div>

            <template v-if="!nodes.length">
              <div class="create-root-title"><strong>Create Root Node:</strong><button type="button" title="Favorite root types" aria-label="Favorite root types"><Star :size="14" aria-hidden="true" /></button></div>
              <button type="button" class="root-choice" @click="createRoot('Node2D')"><Grid2X2 :size="14" aria-hidden="true" />2D Scene</button>
              <button type="button" class="root-choice" @click="createRoot('Control')"><PanelLeft :size="14" aria-hidden="true" />User Interface</button>
              <button type="button" class="root-choice" @click="openNodePicker('root')"><Plus :size="14" aria-hidden="true" />Other Node</button>
              <div v-if="nodePickerScope === 'root'" class="node-picker root-node-picker" role="dialog" aria-label="Create root node">
                <strong>Create Root Node</strong>
                <input v-model="nodeSearch" aria-label="Search node types" placeholder="Search 2D nodes..." />
                <button v-for="node in filteredNodeTypes" :key="node.type" type="button" @click="chooseNodeType(node.type)">
                  <span>{{ node.type }}</span><small>{{ node.category }}</small>
                </button>
                <p v-if="!filteredNodeTypes.length">No matching 2D nodes.</p>
              </div>
              <p class="camera-note">A 2D scene starts without a Camera2D. Add one with Other Node if needed.</p>
            </template>
            <div v-else class="scene-tree" role="tree" aria-label="Scene tree">
              <div v-if="nodePickerScope === 'child'" class="node-picker child-node-picker" role="dialog" aria-label="Add child node">
                <strong>Add Child Node</strong>
                <input v-model="nodeSearch" aria-label="Search node types" placeholder="Search 2D nodes..." />
                <button v-for="node in filteredNodeTypes" :key="node.type" type="button" @click="chooseNodeType(node.type)">
                  <span>{{ node.type }}</span><small>{{ node.category }}</small>
                </button>
                <p v-if="!filteredNodeTypes.length">No matching 2D nodes.</p>
              </div>
              <Drag
                v-for="node in visibleNodes"
                :key="node.id"
                :drag-id="node.id"
                :disabled="node.parentId === null"
                :accept-drag-types="['node', 'asset']"
                @drop="reparentNode"
              >
                <component
                  :is="NODE_COMPONENTS[node.type] ?? NODE_COMPONENTS.Node2D"
                  :node="node"
                  :selected="selectedNodeId === node.id"
                  @select="selectedNodeId = $event"
                  @contextmenu="openNodeContextMenu"
                />
              </Drag>
            </div>
          </div>
          <div v-else class="import-view">
            <strong>Import</strong>
            <p>Select a Sprite2D or AnimatedSprite2D node to import an image and edit its sprite frames in the Inspector.</p>
          </div>
        </section>

        <section class="dock-panel filesystem-panel">
          <header class="panel-tabs">
            <button type="button" :class="{ active: projectTab === 'files' }" @click="projectTab = 'files'"><FolderOpen :size="13" aria-hidden="true" />FileSystem</button>
            <button type="button" :class="{ active: projectTab === 'history' }" @click="projectTab = 'history'"><RotateCcw :size="13" aria-hidden="true" />History</button>
            <span class="panel-spacer"></span>
            <button type="button" title="Refresh shared assets" aria-label="Refresh shared assets" @click="refreshAssets"><RefreshCw :size="14" aria-hidden="true" /></button>
          </header>
          <Drag
            v-if="projectTab === 'files'"
            class="filesystem-drop-target"
            drag-id="project-assets"
            :disabled="true"
            accept-files
            drop-label="Drop image files to add them to the project"
            @files="importDroppedFiles"
          >
            <div class="filesystem-content">
              <div class="project-path"><span><ArrowLeft :size="12" aria-hidden="true" /></span><span><ArrowRight :size="12" aria-hidden="true" /></span><strong>res://</strong></div>
              <div class="file-filter"><input v-model="assetFilter" aria-label="Filter files" placeholder="Filter Files" /><Search :size="13" aria-hidden="true" /></div>
              <div class="project-folder"><Star :size="13" aria-hidden="true" /> Favorites</div>
              <div class="project-folder active"><FolderOpen :size="13" aria-hidden="true" /> Shared project assets</div>
              <div class="asset-library-actions">
                <button type="button" @click="assetPicker?.click()"><ImagePlus :size="13" aria-hidden="true" />Import image…</button>
                <button
                  type="button"
                  :disabled="requestingPersistence || persistentStorage === true"
                  :title="persistentStorage === true ? 'Persistent storage is already enabled' : 'Request persistent storage for this browser project'"
                  @click="requestStoragePersistence"
                >
                  <ShieldCheck :size="13" aria-hidden="true" />
                  {{ requestingPersistence ? "Requesting…" : persistentStorage === true ? "Storage protected" : storageStatusLoaded ? "Protect storage" : "Checking storage…" }}
                </button>
                <input ref="assetPicker" class="asset-picker" type="file" accept="image/*" @change="importAsset" />
              </div>
              <p v-if="assetError" class="asset-error" role="alert">{{ assetError }}</p>
              <Drag
                v-for="asset in visibleAssets"
                :key="asset.id"
                class="asset-drag-source"
                :drag-id="asset.id"
                drag-type="asset"
              >
                <div class="asset-entry">
                  <button
                    type="button"
                    class="asset-entry-main"
                    :title="`${asset.name} · ${asset.kind} · ${asset.details.source ?? 'Shared project asset'}`"
                    @click="addAssetToScene(asset)"
                  >
                    <span class="asset-icon">
                      <FileText v-if="asset.kind === 'scene'" :size="14" aria-hidden="true" />
                      <Grid2X2 v-else-if="asset.kind === 'map' || asset.kind === 'tileset'" :size="14" aria-hidden="true" />
                      <Image v-else :size="14" aria-hidden="true" />
                    </span>
                    <span class="asset-entry-copy"><strong>{{ asset.name }}</strong><small>{{ asset.kind }} · {{ Math.max(1, Math.round(asset.size / 1024)) }} KB</small></span>
                    <span v-if="asset.mimeType.startsWith('image/')" class="asset-add-action"><Plus :size="13" aria-hidden="true" /></span>
                  </button>
                  <button
                    v-if="asset.mimeType.startsWith('image/')"
                    type="button"
                    class="asset-delete-button"
                    :aria-label="`Delete ${asset.name} from project assets`"
                    :title="`Delete ${asset.name}`"
                    @click.stop="deleteAsset(asset)"
                  >
                    <Trash2 :size="13" aria-hidden="true" />
                  </button>
                </div>
              </Drag>
              <p v-if="!visibleAssets.length && !assetError" class="empty-files">
                {{ assets.length ? "No files match this filter." : "Drop images here or import them into the project." }}
              </p>
            </div>
          </Drag>
          <div v-else class="history-list">
            <p v-if="!history.length" class="empty-files">No scene changes yet</p>
            <button v-for="(item, index) in history" :key="`${index}-${item}`" type="button">{{ item }}</button>
          </div>
        </section>
      </aside>

      <PanelResizeHandle
        class="editor-dock-resizer"
        side="left"
        label="scene and FileSystem dock"
        :width="leftDockWidth"
        :min="170"
        :max="360"
        @update:width="leftDockWidth = $event"
      />

      <section class="editor-center">
        <div class="scene-tabbar">
          <span class="open-scene-tab"><FileText :size="13" aria-hidden="true" />{{ nodes.length ? sceneLabel : "[empty]" }} <button type="button" title="Close scene" aria-label="Close scene" @click="newScene"><X :size="12" aria-hidden="true" /></button></span>
          <button type="button" class="new-scene-tab" title="New scene" aria-label="New scene" @click="newScene"><FilePlus2 :size="14" aria-hidden="true" /></button>
          <span class="tabbar-spacer"></span>
          <button type="button" class="editor-icon" title="Viewport options" aria-label="Viewport options"><MoreHorizontal :size="14" aria-hidden="true" /></button>
        </div>
        <div class="viewport-toolbar">
          <button type="button" class="tool-button selected" title="Select" aria-label="Select"><ScanEye :size="14" aria-hidden="true" /></button>
          <button type="button" class="tool-button" title="Move tool" aria-label="Move tool" disabled><Move :size="14" aria-hidden="true" /></button>
          <button type="button" class="tool-button" title="Rotate tool" aria-label="Rotate tool" disabled><RotateCcw :size="14" aria-hidden="true" /></button>
          <span class="toolbar-divider"></span>
          <button type="button" class="tool-button" title="Toggle grid" aria-label="Toggle grid" :class="{ selected: gridVisible }" @click="gridVisible = !gridVisible"><Grid2X2 :size="14" aria-hidden="true" /></button>
          <label class="zoom-control"><span>Zoom</span><input v-model.number="viewportZoom" type="range" min="0.5" max="2.5" step="0.1" /><output>{{ Math.round(viewportZoom * 100) }}%</output></label>
          <button type="button" class="tool-button" title="Reset zoom" aria-label="Reset zoom" @click="viewportZoom = 1"><ScanEye :size="14" aria-hidden="true" /></button>
          <span class="toolbar-divider"></span>
          <span class="drag-help">Drag to pan · Wheel to zoom</span>
        </div>
        <div class="viewport-frame">
          <Drag
            class="viewport-file-drop-zone"
            drag-id="scene-viewport"
            :disabled="true"
            accept-files
            :accept-drag-types="['asset']"
            drop-label="Drop an image to place it in the scene"
            @files="placeDroppedFiles"
            @drop="placeDroppedAsset"
          >
            <GameViewport
              ref="gameViewport"
              scene-type="empty"
              :show-toolbar="false"
              :paused="!isPlaying && !spriteAnimationPreviewing"
              :grid-visible="gridVisible"
              :grid-size="gridSize"
              :max-f-p-s="maxFPS"
              :zoom="viewportZoom"
              @update:zoom="viewportZoom = $event"
              @node-select="selectEditorNode"
              @node-move="updateNodePosition"
            />
          </Drag>
        </div>
        <PanelResizeHandle
          class="bottom-dock-resize-handle"
          side="top"
          orientation="horizontal"
          label="bottom dock"
          :height="bottomDockHeight"
          :min="100"
          :max="500"
          @update:height="bottomDockHeight = $event"
        />
        <section class="bottom-dock" :style="{ height: `${bottomDockHeight}px` }">
          <header class="bottom-tabs">
            <button type="button" :class="{ active: bottomTab === 'output' }" @click="bottomTab = 'output'"><MessageSquare :size="13" aria-hidden="true" />Output</button>
            <button type="button" :class="{ active: bottomTab === 'debugger' }" @click="bottomTab = 'debugger'"><Bug :size="13" aria-hidden="true" />Debugger</button>
            <button type="button" :class="{ active: bottomTab === 'audio' }" @click="bottomTab = 'audio'"><Activity :size="13" aria-hidden="true" />Audio</button>
            <button type="button" :class="{ active: bottomTab === 'spritesheet' }" @click="bottomTab = 'spritesheet'"><Grid2X2 :size="13" aria-hidden="true" />Sprite Sheet</button>
            <button type="button" :class="{ active: bottomTab === 'animation' }" @click="bottomTab = 'animation'"><Play :size="13" aria-hidden="true" />Animation</button>
            <span class="panel-spacer"></span>
            <button v-if="bottomTab === 'output'" type="button" class="clear-output" @click="output = []"><Trash2 :size="13" aria-hidden="true" />Clear</button>
          </header>
          <div v-if="bottomTab === 'output'" class="output-lines" aria-live="polite">
            <p v-for="(line, index) in output" :key="`${index}-${line}`"><span>{{ String(index + 1).padStart(2, "0") }}</span>{{ line }}</p>
            <p v-if="!output.length" class="empty-files">Output is clear.</p>
          </div>
          <div v-else-if="bottomTab === 'debugger'" class="bottom-empty">Run the scene to inspect runtime state.</div>
          <div v-else-if="bottomTab === 'audio'" class="bottom-empty">No audio buses are configured.</div>
          <Drag
            v-else
            class="sprite-file-drop-zone"
            drag-id="sprite-sheet"
            :disabled="true"
            accept-files
            :accept-drag-types="['asset']"
            drop-label="Drop one image to assign it to the selected sprite"
            @files="importDroppedSprite"
            @drop="assignDroppedAssetToSelectedSprite"
          >
            <SpriteNodeDock
            class="sprite-workspace-dock"
            :asset="selectedAsset"
            :node="selectedNode"
            :mode="bottomTab"
            @select-frame="selectSpriteFrame"
            />
          </Drag>
        </section>
      </section>

      <PanelResizeHandle
        class="editor-dock-resizer editor-right-resizer"
        side="right"
        label="Inspector dock"
        :width="rightDockWidth"
        :min="180"
        :max="380"
        @update:width="rightDockWidth = $event"
      />

      <aside class="dock-panel right-dock">
        <header class="panel-tabs right-tabs">
          <button type="button" :class="{ active: rightTab === 'inspector' }" @click="rightTab = 'inspector'"><PanelLeft :size="13" aria-hidden="true" />Inspector</button>
          <button type="button" :class="{ active: rightTab === 'settings' }" @click="rightTab = 'settings'"><Settings :size="13" aria-hidden="true" />Engine Settings</button>
          <span class="panel-spacer"></span>
          <button type="button" title="Panel options" aria-label="Panel options"><MoreHorizontal :size="14" aria-hidden="true" /></button>
        </header>

        <template v-if="rightTab === 'inspector'">
          <div v-if="selectedNode" class="inspector-content">
            <div class="selected-node-heading"><span class="selected-node-icon">{{ selectedNode.type === "Camera2D" ? "◉" : "◇" }}</span><div><strong>{{ selectedNode.name }}</strong><small>{{ selectedNode.type }}</small></div></div>
            <section class="property-section">
              <h3>Node</h3>
              <label class="property-row"><span>Name</span><input :value="selectedNode.name" @input="updateSelectedFromInput('name', $event)" /></label>
              <div class="property-row"><span>Type</span><output>{{ selectedNode.type }}</output></div>
              <div v-if="selectedNode.assetId" class="property-row"><span>Texture</span><output>{{ selectedAsset?.name ?? "Missing asset" }}</output></div>
              <label class="node-visibility"><input type="checkbox" :checked="selectedNode.visible ?? true" @change="updateNodeVisibility" />Visible</label>
              <div class="node-actions">
                <button v-if="selectedNodeDefinition?.methods.includes('addChild')" type="button" @click="openNodePicker('child')"><Plus :size="12" aria-hidden="true" />Add Child</button>
                <button v-if="selectedNodeDefinition?.methods.includes('duplicate')" type="button" @click="duplicateSelectedNode"><FilePlus2 :size="12" aria-hidden="true" />Duplicate</button>
                <button v-if="selectedNodeDefinition?.methods.includes('queueFree')" type="button" class="danger" @click="deleteSelectedNode"><Trash2 :size="12" aria-hidden="true" />Delete</button>
              </div>
            </section>
            <section class="property-section">
              <h3>Transform</h3>
              <label class="property-row"><span>Position X</span><input type="number" :value="selectedNode.x" @change="updateSelectedFromInput('x', $event)" /></label>
              <label class="property-row"><span>Position Y</span><input type="number" :value="selectedNode.y" @change="updateSelectedFromInput('y', $event)" /></label>
              <label class="property-row"><span>Rotation</span><input type="number" :value="selectedNode.rotation" @change="updateSelectedFromInput('rotation', $event)" /></label>
              <label class="property-row"><span>Scale</span><input type="number" min="0.01" step="0.1" :value="selectedNode.scale" @change="updateSelectedFromInput('scale', $event)" /></label>
            </section>
            <Drag
              v-if="selectedNodeIsSprite"
              class="sprite-inspector-drop-zone"
              drag-id="sprite-inspector"
              :disabled="true"
              accept-files
              :accept-drag-types="['asset']"
              drop-label="Drop an image to assign it to this sprite"
              @files="importDroppedSprite"
              @drop="assignDroppedAssetToSelectedSprite"
            >
              <section class="property-section">
              <h3>Sprite</h3>
              <div class="sprite-image-actions">
                <button type="button" class="sprite-import-button" @click="spritePicker?.click()"><ImagePlus :size="13" aria-hidden="true" />Import image</button>
                <button
                  type="button"
                  class="sprite-remove-button"
                  :disabled="!selectedNode.assetId"
                  title="Remove this image from the node and keep the project asset"
                  @click="removeImageFromSelectedNode"
                >
                  <Trash2 :size="13" aria-hidden="true" />Remove image
                </button>
              </div>
              <label class="property-row"><span>Texture</span>
                <select :value="selectedNode.assetId ?? ''" @change="assignSelectedAsset">
                  <option value="">Choose image…</option>
                  <option v-for="asset in imageAssets" :key="asset.id" :value="asset.id">{{ asset.name }}</option>
                </select>
              </label>
              <p class="sprite-section-help">Set the frame grid, trim margins on each side, and choose spacing between frames.</p>
              <button type="button" class="sprite-cut-open-button" :disabled="!selectedNode.assetId" @click="openSpriteCutDialog">
                <Grid2X2 :size="13" aria-hidden="true" />Cut Sprite Sheet…
              </button>
              <p v-if="selectedNode.assetId" class="sprite-cut-summary">
                {{ selectedNode.columns ?? 1 }} columns × {{ selectedNode.rows ?? 1 }} rows · frame {{ (selectedNode.frame ?? 0) + 1 }}
              </p>
              <template v-if="selectedNode.type === 'AnimatedSprite2D'">
                <label class="property-row"><span>Animation FPS</span><input type="number" min="1" max="60" :value="selectedNode.animationFps ?? 8" :disabled="!selectedNode.assetId" @change="updateAnimationFps" /></label>
                <label class="sprite-play-row"><input type="checkbox" :checked="selectedNode.animationPlaying ?? false" :disabled="!selectedNode.assetId || (selectedNode.columns ?? 1) * (selectedNode.rows ?? 1) < 2" @change="updateAnimationPlaying" />Preview animation in viewport</label>
              </template>
              <p v-if="assetError" class="asset-error" role="alert">{{ assetError }}</p>
              </section>
            </Drag>
          </div>
          <div v-else class="inspector-empty">
            <div class="empty-inspector-icon">◇</div>
            <strong>No node selected</strong>
            <p>Create a 2D Scene root or choose a node to inspect its properties.</p>
          </div>
        </template>

        <div v-else class="settings-content">
          <section class="settings-section">
            <h3>Rendering</h3>
            <div class="setting-row"><span>Renderer</span><output>PixiJS 8</output></div>
            <div class="setting-row"><span>Antialiasing</span><output>Off · Pixel crisp</output></div>
            <label class="setting-row"><span>Max FPS</span><input type="number" min="1" max="240" :value="maxFPS" @change="updateMaxFPS" /></label>
          </section>
          <section class="settings-section">
            <h3>2D Viewport</h3>
            <label class="setting-row"><span>Show Grid</span><input v-model="gridVisible" type="checkbox" /></label>
            <label class="setting-row"><span>Grid Size</span><span class="setting-unit"><input type="number" min="8" max="256" step="8" :value="gridSize" @change="updateGridSize" /> px</span></label>
            <label class="setting-row"><span>Zoom</span><output>{{ Math.round(viewportZoom * 100) }}%</output></label>
            <p class="setting-note">The editor camera is a viewport controller. It does not add a Camera2D node to the scene.</p>
          </section>
          <section class="settings-section">
            <h3>Input</h3>
            <div class="setting-row"><span>Pan</span><output>Left-drag</output></div>
            <div class="setting-row"><span>Zoom</span><output>Mouse wheel</output></div>
            <div class="setting-row"><span>Scene camera</span><output>Not added</output></div>
          </section>
        </div>
      </aside>
    </div>
    <ContextMenu
      v-if="contextMenu"
      :x="contextMenu.x"
      :y="contextMenu.y"
      :items="contextMenuItems"
      @close="contextMenu = null"
      @select="handleSceneContextAction"
    />
    <SpriteCutDialog
      :open="spriteCutDialogOpen"
      :asset="selectedAsset"
      :settings="selectedSpriteFrameSettings"
      @close="spriteCutDialogOpen = false"
      @apply="applySpriteCutSettings"
    />
  </main>
</template>

<style scoped>
.engine-editor {
  display: flex;
  min-width: 0;
  min-height: 0;
  flex: 1;
  flex-direction: column;
  overflow: hidden;
  color: #d7d8df;
  font-size: 11px;
}

.engine-editor button,
.engine-editor input {
  font: inherit;
}

.engine-editor button {
  color: inherit;
  cursor: pointer;
}

.godot-header,
.editor-modes,
.run-controls,
.godot-menus,
.panel-tabs,
.scene-tools,
.scene-tabbar,
.viewport-toolbar,
.bottom-tabs {
  display: flex;
  align-items: center;
}

.godot-header {
  position: relative;
  z-index: 5;
  display: flex;
  min-height: 34px;
  justify-content: space-between;
  gap: 8px;
  padding: 0 7px;
  border: 1px solid #2b2c34;
  background: #17181e;
}

.godot-menus {
  height: 33px;
  gap: 1px;
}

.godot-menu-wrap {
  position: relative;
  height: 100%;
}

.godot-menu-button {
  height: 100%;
  padding: 0 8px;
  border: 0;
  border-radius: 3px;
  background: transparent;
  color: #c5c6ce !important;
}

.godot-menu-button:hover,
.godot-menu-button[aria-expanded="true"] {
  background: #2b2c34;
}

.godot-menu-popover {
  position: absolute;
  z-index: 10;
  top: calc(100% + 2px);
  left: 0;
  display: flex;
  min-width: 190px;
  flex-direction: column;
  padding: 4px;
  border: 1px solid #454650;
  border-radius: 5px;
  background: #24252d;
  box-shadow: 0 8px 20px #0009;
}

.godot-menu-popover button,
.godot-menu-popover a {
  display: flex;
  min-height: 28px;
  align-items: center;
  padding: 0 9px;
  border: 0;
  border-radius: 3px;
  background: transparent;
  color: #d7d8df;
  font: inherit;
  text-align: left;
  text-decoration: none;
  white-space: nowrap;
}

.godot-menu-popover button:hover,
.godot-menu-popover a:hover {
  background: #3a3b46;
}

.godot-menu-popover button:disabled {
  color: #737580;
  cursor: default;
}

.editor-modes {
  height: 31px;
  gap: 5px;
  margin: 0 auto;
}

.mode-button {
  height: 26px;
  padding: 0 9px;
  border: 1px solid transparent;
  border-radius: 4px;
  background: transparent;
  color: #aeb0bb !important;
}

.mode-button.active {
  color: #83b9ff !important;
  font-weight: 650;
}

.mode-button:not(:disabled):hover,
.tool-button:hover,
.editor-icon:hover {
  background: #30313b;
}

.mode-button:disabled {
  cursor: not-allowed;
  opacity: 0.45;
}

.run-controls {
  gap: 8px;
}

.feedback-button {
  min-height: 24px;
  padding: 0 9px;
  border: 1px solid #454650;
  border-radius: 4px;
  background: transparent;
  color: #d7d8df !important;
}

.feedback-button:hover {
  background: #30313b;
}

.run-button {
  width: 25px;
  height: 24px;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: #bec0cb !important;
}

.run-button.running {
  color: #8bd19f !important;
}

.run-state {
  display: flex;
  align-items: center;
  gap: 5px;
  color: #9799a5;
  font-size: 9px;
}

.run-state i,
.bottom-tabs i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #787a86;
}

.run-state i.running,
.bottom-tabs i {
  background: #d55d56;
}

.editor-layout {
  display: grid;
  min-height: 0;
  flex: 1;
  grid-template-columns:
    minmax(170px, var(--editor-left-width, 230px))
    12px
    minmax(0, 1fr)
    12px
    minmax(180px, var(--editor-right-width, 245px));
  gap: 4px;
  border: 1px solid #2b2c34;
  background: #111217;
}

.editor-dock-resizer {
  z-index: 2;
  border-right: 1px solid #191a23;
  border-left: 1px solid #191a23;
  background: #17181e;
}

.editor-left {
  display: flex;
  min-height: 0;
  flex-direction: column;
  gap: 4px;
}

.dock-panel,
.editor-center {
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  background: #202127;
}

.scene-panel {
  position: relative;
  display: flex;
  min-height: 270px;
  flex: 1.2;
  flex-direction: column;
  border: 1px solid #30313a;
  border-radius: 4px;
}

.filesystem-panel {
  display: flex;
  min-height: 175px;
  flex: 1;
  flex-direction: column;
  border: 1px solid #30313a;
  border-radius: 4px;
}

.panel-tabs {
  min-height: 31px;
  gap: 2px;
  padding: 0 6px;
  border-bottom: 1px solid #30313a;
  background: #1b1c22;
}

.panel-tabs button {
  align-self: stretch;
  padding: 0 8px;
  border: 0;
  border-bottom: 2px solid transparent;
  background: transparent;
  color: #999ba6;
}

.panel-tabs button.active {
  border-bottom-color: #9c9eaa;
  color: #e0e1e7;
}

.panel-tabs .panel-spacer,
.tabbar-spacer {
  flex: 1;
}

.panel-tabs button:disabled {
  cursor: default;
}

.scene-panel-content,
.filesystem-content,
.history-list,
.import-view {
  position: relative;
  min-height: 0;
  flex: 1;
  overflow: auto;
}

.scene-tools {
  height: 32px;
  gap: 3px;
  padding: 3px 6px;
}

.scene-tools button,
.scene-tabbar > button,
.editor-icon,
.tool-button {
  min-width: 25px;
  height: 25px;
  border: 0;
  border-radius: 3px;
  background: transparent;
  color: #aeb0bb;
  font-size: 14px;
}

.scene-tools button:disabled {
  opacity: 0.35;
}

.scene-tools input,
.file-filter input {
  min-width: 0;
  height: 23px;
  flex: 1;
  padding: 0 7px;
  border: 1px solid #393a43;
  border-radius: 4px;
  outline: 0;
  background: #18191f;
  color: #dddde4;
  font-size: 10px;
}

.create-root-title {
  display: flex;
  min-height: 29px;
  align-items: center;
  justify-content: space-between;
  padding: 0 8px;
  color: #cacbd2;
}

.create-root-title button {
  border: 0;
  background: transparent;
  color: #b4b6c0;
}

.root-choice {
  display: flex;
  width: calc(100% - 8px);
  height: 33px;
  align-items: center;
  gap: 8px;
  margin: 3px 4px;
  padding: 0 9px;
  border: 1px solid #4a4b53;
  border-radius: 5px;
  background: #3a3b41;
  color: #e0e0e5;
}

.root-choice:hover:not(:disabled) {
  border-color: #7d7e87;
  background: #46474e;
}

.root-dot {
  width: 10px;
  height: 10px;
  border: 2px solid #75a8fa;
  border-radius: 50%;
}

.root-ui {
  border-color: #69d186;
}

.other-node-icon {
  color: #d3d4dc;
  font-size: 16px;
}

.camera-note {
  margin: 10px 9px;
  color: #90929e;
  font-size: 9px;
  line-height: 1.4;
}

.node-picker {
  position: absolute;
  z-index: 4;
  top: 31px;
  left: 30px;
  display: flex;
  width: min(250px, calc(100% - 24px));
  max-height: 360px;
  flex-direction: column;
  overflow: auto;
  padding: 5px;
  border: 1px solid #484a55;
  border-radius: 4px;
  background: #25262e;
  box-shadow: 0 8px 20px #0008;
}

.root-node-picker {
  top: 150px;
  left: 20px;
}

.node-picker strong {
  position: sticky;
  top: -5px;
  padding: 5px 6px;
  background: #25262e;
  color: #aeb0bb;
  font-size: 9px;
}

.node-picker input {
  min-height: 27px;
  margin: 3px 4px 5px;
  padding: 0 6px;
  border: 1px solid #444651;
  border-radius: 3px;
  outline: 0;
  background: #191a20;
  color: #e0e1e7;
  font-size: 10px;
}

.node-picker button {
  display: flex;
  min-height: 25px;
  align-items: center;
  justify-content: space-between;
  gap: 7px;
  padding: 0 7px;
  border: 0;
  border-radius: 3px;
  background: transparent;
  text-align: left;
}

.node-picker button small {
  color: #90929e;
  font-size: 8px;
}

.node-picker button:hover {
  background: #3b3c48;
}

.scene-tree {
  padding: 3px 0;
}

:deep(.tree-row) {
  display: flex;
  width: 100%;
  height: 25px;
  align-items: center;
  gap: 6px;
  border: 0;
  background: transparent;
  text-align: left;
}

:deep(.tree-row:hover) {
  background: #2a2b33;
}

:deep(.tree-row.selected) {
  background: #403553;
  color: #f0eafa;
}

:deep(.tree-branch) {
  width: 11px;
  color: #81838f;
}

:deep(.tree-node-icon) {
  color: #b4a1f3;
}

:deep(.tree-node-icon.camera) {
  color: #73b5e8;
}

:deep(.tree-node-label) {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.import-view {
  padding: 13px;
  color: #c9cad2;
}

.import-view p,
.empty-files {
  color: #8f919d;
  font-size: 10px;
  line-height: 1.45;
}

.filesystem-content {
  padding: 5px;
}

.filesystem-drop-target {
  display: flex;
  min-height: 0;
  flex: 1;
  overflow: hidden;
}

.filesystem-drop-target :deep(.filesystem-content) {
  min-height: 0;
  flex: 1;
  overflow-y: auto;
}

.asset-drag-source {
  width: 100%;
}

.asset-drag-source :deep(.asset-entry) {
  cursor: grab;
}

.asset-drag-source :deep(.asset-entry:active) {
  cursor: grabbing;
}

.project-path,
.file-filter {
  display: flex;
  min-height: 27px;
  align-items: center;
  gap: 7px;
  padding: 0 4px;
  color: #aeb0bb;
}

.project-path strong {
  flex: 1;
  padding: 4px 6px;
  border: 1px solid #353640;
  border-radius: 3px;
  background: #1a1b21;
  color: #d4d5dd;
  font-weight: 500;
}

.file-filter input {
  height: 25px;
}

.project-folder {
  display: flex;
  height: 23px;
  align-items: center;
  gap: 6px;
  padding: 0 7px;
  color: #bfc0c9;
}

.project-folder.active {
  border-radius: 3px;
  background: #393a42;
}

.project-folder span {
  color: #9eacbf;
}

.asset-library-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  padding: 6px 3px;
}

.asset-library-actions button {
  min-height: 23px;
  padding: 0 7px;
  border: 1px solid #444651;
  border-radius: 4px;
  background: #292a33;
  color: #d3d4dc;
  font-size: 9px;
}

.asset-library-actions button:disabled {
  cursor: default;
  opacity: 0.62;
}

.asset-picker {
  display: none;
}

.asset-entry {
  display: flex;
  width: 100%;
  min-height: 34px;
  align-items: center;
  gap: 7px;
  padding: 4px 6px;
  border: 0;
  border-radius: 3px;
  background: transparent;
  text-align: left;
}

.asset-entry:hover {
  background: #30313b;
}

.asset-entry-main {
  display: flex;
  min-width: 0;
  flex: 1;
  align-items: center;
  gap: 7px;
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
  text-align: left;
}

.asset-delete-button {
  display: grid;
  width: 24px;
  height: 24px;
  flex: 0 0 24px;
  place-items: center;
  border: 0;
  border-radius: 3px;
  background: transparent;
  color: #a0a2ad;
}

.asset-delete-button:hover {
  background: #512e36;
  color: #ff9a9a;
}

.asset-icon {
  width: 16px;
  color: #9ca8bd;
  font-size: 14px;
  text-align: center;
}

.asset-entry-copy {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
  gap: 2px;
}

.asset-entry-copy strong {
  overflow: hidden;
  color: #d3d4dc;
  font-size: 10px;
  font-weight: 500;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.asset-entry-copy small {
  color: #898b97;
  font-size: 9px;
}

.asset-add-action {
  color: #b7a4f5;
  font-size: 14px;
}

.asset-error {
  margin: 4px 6px;
  color: #ff9a9a;
  font-size: 9px;
  line-height: 1.4;
  overflow-wrap: anywhere;
}

.empty-files {
  margin: 8px 9px;
}

.history-list {
  padding: 5px;
}

.history-list button {
  display: block;
  width: 100%;
  min-height: 24px;
  border: 0;
  background: transparent;
  color: #bfc0ca;
  text-align: left;
  font-size: 10px;
}

.editor-center {
  display: flex;
  flex-direction: column;
  background: #4c4c4c;
}

.scene-tabbar {
  min-height: 32px;
  padding: 0 5px;
  border-bottom: 1px solid #34353c;
  background: #22232a;
}

.open-scene-tab {
  display: flex;
  height: 31px;
  align-items: center;
  gap: 7px;
  padding: 0 8px;
  border-bottom: 2px solid #858793;
  color: #e0e0e5;
}

.open-scene-tab > span {
  color: #a897e1;
}

.open-scene-tab button {
  margin-left: 4px;
  border: 0;
  background: transparent;
  color: #aaa;
  font-size: 16px;
}

.viewport-toolbar {
  min-height: 37px;
  gap: 4px;
  padding: 0 6px;
  border-bottom: 1px solid #34353c;
  background: #292a31;
}

.tool-button.selected {
  background: #3a526f;
  color: #8bc5ff;
}

.tool-button:disabled {
  opacity: 0.4;
  cursor: default;
}

.toolbar-divider {
  height: 18px;
  margin: 0 3px;
  border-left: 1px solid #484952;
}

.zoom-control {
  display: flex;
  align-items: center;
  gap: 7px;
  margin-left: 5px;
  color: #c1c2cb;
  font-size: 9px;
}

.zoom-control input {
  width: 75px;
  accent-color: #83b7fa;
}

.zoom-control output {
  min-width: 34px;
  color: #e1e1e6;
}

.drag-help {
  overflow: hidden;
  color: #a6a8b2;
  font-size: 9px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.viewport-frame {
  display: flex;
  min-height: 100px;
  flex: 1;
  overflow: hidden;
  background: #4c4c4c;
}

.bottom-dock-resize-handle {
  z-index: 1;
  flex: 0 0 8px;
  border-top: 1px solid #34353e;
  border-bottom: 1px solid #34353e;
  background: #17181e;
}

.viewport-file-drop-zone {
  display: flex;
  min-width: 0;
  min-height: 0;
  flex: 1;
  overflow: hidden;
}

.viewport-file-drop-zone :deep(.game-viewport) {
  width: 100%;
  height: 100%;
}

.sprite-file-drop-zone {
  display: flex;
  min-width: 0;
  min-height: 0;
  flex: 1;
}

.sprite-file-drop-zone :deep(.sprite-workspace-dock) {
  width: 100%;
  height: 100%;
}

.bottom-dock {
  display: flex;
  min-height: 100px;
  flex: 0 0 auto;
  flex-direction: column;
  border-top: 1px solid #383941;
  background: #202127;
}

.bottom-tabs {
  min-height: 30px;
  gap: 9px;
  padding: 0 9px;
  border-bottom: 1px solid #34353e;
  overflow-x: auto;
}

.bottom-tabs button {
  display: inline-flex;
  height: 29px;
  flex: 0 0 auto;
  align-items: center;
  gap: 6px;
  padding: 0 3px;
  border: 0;
  border-bottom: 2px solid transparent;
  background: transparent;
  color: #aeb0bb;
}

.bottom-tabs button.active {
  border-bottom-color: #aaaab2;
  color: #e0e1e6;
}

.bottom-tabs .clear-output {
  height: 21px;
  margin-left: auto;
  padding: 0 7px;
  border: 1px solid #40414b;
  border-radius: 3px;
  font-size: 9px;
}

.output-lines {
  min-height: 0;
  flex: 1;
  overflow: auto;
  padding: 4px 9px;
  color: #c0c1ca;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 9px;
}

.output-lines p {
  margin: 0;
  line-height: 17px;
}

.output-lines p span {
  margin-right: 9px;
  color: #777984;
}

.bottom-empty {
  padding: 12px 10px;
  color: #92949f;
  font-size: 10px;
}

.sprite-workspace-dock {
  min-height: 0;
  flex: 1;
}

.right-dock {
  display: flex;
  flex-direction: column;
  border: 1px solid #30313a;
  border-radius: 4px;
}

.right-tabs {
  gap: 0;
}

.right-tabs button {
  padding: 0 7px;
  font-size: 10px;
}

.inspector-content,
.settings-content {
  min-height: 0;
  flex: 1;
  overflow: auto;
}

.selected-node-heading {
  display: flex;
  min-height: 58px;
  align-items: center;
  gap: 9px;
  padding: 0 10px;
  border-bottom: 1px solid #34353e;
}

.selected-node-heading strong,
.selected-node-heading small {
  display: block;
}

.selected-node-heading small {
  margin-top: 3px;
  color: #9597a3;
  font-size: 9px;
}

.selected-node-icon {
  display: grid;
  width: 29px;
  height: 29px;
  place-items: center;
  border: 1px solid #45464f;
  border-radius: 4px;
  background: #303139;
  color: #c0acf4;
}

.property-section,
.settings-section {
  padding: 9px 9px 10px;
  border-bottom: 1px solid #34353e;
}

.sprite-inspector-drop-zone {
  width: 100%;
  min-width: 0;
}

.property-section h3,
.settings-section h3 {
  margin: 0 0 8px;
  color: #bfc0c9;
  font-size: 9px;
  font-weight: 650;
  letter-spacing: 0.55px;
  text-transform: uppercase;
}

.property-row,
.setting-row {
  display: flex;
  min-height: 27px;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  color: #a0a2ad;
  font-size: 9px;
}

.property-row input,
.property-row output,
.property-row select,
.setting-row input[type="number"],
.setting-row output {
  width: 55%;
  min-width: 0;
  padding: 4px 6px;
  border: 1px solid #3c3d47;
  border-radius: 3px;
  outline: 0;
  background: #292a32;
  color: #dcdce2;
  text-align: right;
}

.property-row select {
  text-align: left;
}

.node-visibility {
  display: flex;
  min-height: 27px;
  align-items: center;
  gap: 7px;
  color: #a0a2ad;
  font-size: 9px;
}

.node-visibility input {
  accent-color: #9a84e6;
}

.node-actions {
  display: flex;
  gap: 4px;
  margin-top: 6px;
}

.node-actions button {
  display: inline-flex;
  min-height: 25px;
  flex: 1;
  align-items: center;
  justify-content: center;
  gap: 4px;
  padding: 0 4px;
  border: 1px solid #3c3d47;
  border-radius: 4px;
  background: #292a32;
  color: #dcdce2;
  font-size: 8px;
}

.node-actions button.danger {
  color: #ff9a9a;
}

.property-row input:disabled {
  opacity: 0.5;
}

.sprite-image-actions {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 5px;
  margin-bottom: 7px;
}

.sprite-import-button {
  display: flex;
  width: 100%;
  min-height: 28px;
  align-items: center;
  justify-content: center;
  gap: 6px;
  margin-bottom: 0;
  border: 1px solid #474252;
  border-radius: 4px;
  background: #302d3b;
  color: #e2dbf4;
  font-size: 9px;
}

.sprite-remove-button {
  display: flex;
  min-width: 0;
  min-height: 28px;
  align-items: center;
  justify-content: center;
  gap: 5px;
  padding: 0 4px;
  border: 1px solid #554047;
  border-radius: 4px;
  background: #382b31;
  color: #ffaaaa;
  font-size: 9px;
}

.sprite-remove-button:disabled {
  cursor: not-allowed;
  opacity: 0.45;
}

.sprite-section-help {
  margin: 4px 0 7px;
  color: #90929e;
  font-size: 8px;
  line-height: 1.4;
}

.sprite-cut-open-button {
  display: flex;
  width: 100%;
  min-height: 28px;
  align-items: center;
  justify-content: center;
  gap: 6px;
  margin-bottom: 5px;
  border: 1px solid #474252;
  border-radius: 4px;
  background: #302d3b;
  color: #e2dbf4;
  font-size: 9px;
}

.sprite-cut-open-button:disabled {
  cursor: not-allowed;
  opacity: 0.45;
}

.sprite-cut-summary {
  margin: 3px 0 7px;
  color: #a0a2ad;
  font-size: 8px;
}

.sprite-play-row {
  display: flex;
  min-height: 28px;
  align-items: center;
  gap: 7px;
  color: #a0a2ad;
  font-size: 9px;
}

.sprite-play-row input {
  accent-color: #9a84e6;
}

.setting-row input[type="checkbox"] {
  accent-color: #9a84e6;
}

.inspector-empty {
  display: flex;
  min-height: 170px;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 20px;
  color: #c4c5ce;
  text-align: center;
}

.empty-inspector-icon {
  margin-bottom: 9px;
  color: #9b8bc4;
  font-size: 23px;
}

.inspector-empty p,
.setting-note {
  color: #90929e;
  font-size: 9px;
  line-height: 1.5;
}

.setting-row output {
  width: auto;
  border: 0;
  background: transparent;
  color: #d0d1d9;
}

.setting-row input[type="number"] {
  width: 75px;
}

.setting-unit {
  display: flex;
  align-items: center;
  gap: 5px;
}

.setting-unit input {
  width: 60px;
  padding: 4px 5px;
  border: 1px solid #3c3d47;
  border-radius: 3px;
  background: #292a32;
  color: #d8d9df;
  text-align: right;
}

.setting-note {
  margin: 8px 0 0;
}

@media (max-width: 1050px) {
  .editor-layout {
    grid-template-columns:
      minmax(150px, var(--editor-left-width, 210px))
      12px
      minmax(0, 1fr)
      12px
      minmax(165px, var(--editor-right-width, 205px));
  }

  .drag-help {
    display: none;
  }
}

@media (max-width: 780px) {
  .editor-layout {
    grid-template-columns: minmax(150px, var(--editor-left-width, 180px)) 12px minmax(0, 1fr);
  }

  .right-dock {
    display: none;
  }

  .editor-right-resizer {
    display: none;
  }

  .editor-modes {
    gap: 0;
  }

  .godot-menus {
    gap: 0;
  }

  .godot-menu-button {
    padding: 0 5px;
    font-size: 10px !important;
  }

  .mode-button {
    padding: 0 5px;
  }
}

@media (max-width: 560px) {
  .editor-layout {
    grid-template-columns: minmax(0, 1fr);
  }

  .editor-left,
  .editor-dock-resizer {
    display: none;
  }

  .run-state {
    display: none;
  }

  .godot-header {
    flex-wrap: wrap;
    gap: 0;
  }

  .godot-menus {
    width: 100%;
    height: 28px;
  }

  .godot-header > .editor-modes {
    margin-left: 0;
  }
}
</style>
