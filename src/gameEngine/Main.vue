<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Box,
  Bug,
  CircleHelp,
  ClipboardPaste,
  Code2,
  Copy,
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
  Scissors,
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
import ScriptEditorDialog, { type ScriptAnimationTarget } from "../components/gameEngine/ScriptEditorDialog.vue";
import NodePickerDialog from "../components/gameEngine/NodePickerDialog.vue";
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
import { NODE_DESCRIPTIONS } from "./nodeDocumentation.js";
import type { SpriteFrameSettings } from "../engine/spriteFrames";
import type { MovementControllerConfig, ViewportTool } from "../engine/scenes/EmptyEditorScene";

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
  movementSpeed?: number;
  moveUp?: string;
  moveDown?: string;
  moveLeft?: string;
  moveRight?: string;
  scriptAssetId?: string;
  scriptSource?: string;
  animationConnections?: number[];
}

interface EditorSceneTab {
  id: number;
  name: string;
  nodes: EditorNode[];
  selectedNodeId: number | null;
}

interface NodeBranchClipboard {
  nodes: EditorNode[];
  parentId: number | null;
}

type MovementKeyField = "moveUp" | "moveDown" | "moveLeft" | "moveRight";

const movementKeyBindings: { field: MovementKeyField; label: string }[] = [
  { field: "moveUp", label: "Move Up" },
  { field: "moveDown", label: "Move Down" },
  { field: "moveLeft", label: "Move Left" },
  { field: "moveRight", label: "Move Right" },
];

interface EmbeddedSceneAsset {
  id: string;
  name: string;
  mimeType: string;
  base64: string;
}

interface ParsedSceneFile {
  version: 1 | 2 | 3;
  nodes: EditorNode[];
  assets: EmbeddedSceneAsset[];
}

const MAX_SCENE_NODES = 10_000;
const MAX_EMBEDDED_ASSET_BYTES = 64 * 1024 * 1024;
const MAX_SCENE_FILE_BYTES = 256 * 1024 * 1024;
const MAX_NODE_SCRIPT_BYTES = 1024 * 1024;
const MAX_SCENE_SCRIPT_BYTES = 64 * 1024 * 1024;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readSceneNumber(
  record: Record<string, unknown>,
  key: string,
  fallback: number,
  integer = false,
  minimum = Number.NEGATIVE_INFINITY,
): number {
  const value = record[key];
  if (value === undefined) return fallback;
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    (integer && !Number.isInteger(value)) ||
    value < minimum
  ) {
    throw new Error(`Scene node has an invalid ${key} value.`);
  }
  return value;
}

function readMovementKey(
  record: Record<string, unknown>,
  key: string,
  fallback: string,
): string {
  const value = record[key];
  if (value === undefined) return fallback;
  if (typeof value !== "string" || !value.trim() || value.trim().length > 20) {
    throw new Error(`Scene node has an invalid ${key} binding.`);
  }
  return value.trim();
}

function scriptSlug(node: EditorNode): string {
  const slug = node.type.toLowerCase().replace(/[^a-z0-9_$]+/g, "");
  if (!slug) return `node${node.id}`;
  return /^[a-z_$]/.test(slug) ? slug : `node_${slug}`;
}

function nodeScriptFileName(node: EditorNode): string {
  return `${scriptSlug(node)}-${node.id}.js`;
}

function defaultNodeScript(node: EditorNode): string {
  return `export const ${scriptSlug(node)} = {\n  ready() {},\n  update(delta) {},\n};\n`;
}

function readScriptSource(entry: Record<string, unknown>): string | undefined {
  const source = entry.scriptSource;
  if (source === undefined) return undefined;
  if (typeof source !== "string" || new TextEncoder().encode(source).byteLength > MAX_NODE_SCRIPT_BYTES) {
    throw new Error("Scene node script must be smaller than 1 MB.");
  }
  return source;
}

function readAnimationConnections(entry: Record<string, unknown>): number[] {
  const connections = entry.animationConnections;
  if (connections === undefined) return [];
  if (!Array.isArray(connections)) {
    throw new Error("Scene node contains invalid or duplicate animation connections.");
  }
  const parsed: number[] = [];
  for (const connection of connections) {
    if (typeof connection !== "number" || !Number.isSafeInteger(connection)) {
      throw new Error("Scene node contains invalid or duplicate animation connections.");
    }
    parsed.push(connection);
  }
  if (new Set(parsed).size !== parsed.length) {
    throw new Error("Scene node contains invalid or duplicate animation connections.");
  }
  return parsed;
}

function parseSceneNodes(value: unknown): EditorNode[] {
  if (!Array.isArray(value) || value.length > MAX_SCENE_NODES) {
    throw new Error(`Scene files must contain no more than ${MAX_SCENE_NODES} nodes.`);
  }
  const parsed = value.map((entry): EditorNode => {
    if (!isRecord(entry)) throw new Error("Scene file contains an invalid node.");
    const { id, name, type, parentId, assetId, visible, animationPlaying } = entry;
    let parsedParentId: number | null;
    if (parentId === null) parsedParentId = null;
    else if (typeof parentId === "number" && Number.isSafeInteger(parentId)) parsedParentId = parentId;
    else throw new Error("Scene file contains a node with an invalid parent ID.");
    if (
      typeof id !== "number" ||
      !Number.isSafeInteger(id) ||
      id < 1 ||
      typeof type !== "string" ||
      !Object.prototype.hasOwnProperty.call(NODE_DEFINITIONS, type) ||
      (typeof name !== "string") ||
      (assetId !== undefined && assetId !== null && typeof assetId !== "string") ||
      (visible !== undefined && typeof visible !== "boolean") ||
      (animationPlaying !== undefined && typeof animationPlaying !== "boolean") ||
      (entry.scriptAssetId !== undefined && (typeof entry.scriptAssetId !== "string" || !entry.scriptAssetId))
    ) {
      throw new Error("Scene file contains a node with invalid identity or hierarchy data.");
    }
    const scriptSource = readScriptSource(entry);
    const animationConnections = readAnimationConnections(entry);
    if (entry.scriptAssetId !== undefined && scriptSource === undefined) {
      throw new Error("A node script file must include its source in the scene.");
    }
    if (animationConnections.length && scriptSource === undefined) {
      throw new Error("A node must have a script before it can connect animation nodes.");
    }
    return {
      id,
      name: name.trim() || type,
      type,
      parentId: parsedParentId,
      depth: 0,
      x: readSceneNumber(entry, "x", 0),
      y: readSceneNumber(entry, "y", 0),
      rotation: readSceneNumber(entry, "rotation", 0),
      scale: readSceneNumber(entry, "scale", 1),
      assetId: typeof assetId === "string" ? assetId : undefined,
      visible: visible ?? true,
      columns: readSceneNumber(entry, "columns", 1, true, 1),
      rows: readSceneNumber(entry, "rows", 1, true, 1),
      frame: readSceneNumber(entry, "frame", 0, true, 0),
      marginLeft: readSceneNumber(entry, "marginLeft", 0, true, 0),
      marginTop: readSceneNumber(entry, "marginTop", 0, true, 0),
      marginRight: readSceneNumber(entry, "marginRight", 0, true, 0),
      marginBottom: readSceneNumber(entry, "marginBottom", 0, true, 0),
      spacingX: readSceneNumber(entry, "spacingX", 0, true, 0),
      spacingY: readSceneNumber(entry, "spacingY", 0, true, 0),
      animationFps: readSceneNumber(entry, "animationFps", 8, true, 1),
      animationPlaying: animationPlaying ?? false,
      ...(type === "CharacterController2D"
        ? {
            movementSpeed: readSceneNumber(entry, "movementSpeed", 200, false, 1),
            moveUp: readMovementKey(entry, "moveUp", "w"),
            moveDown: readMovementKey(entry, "moveDown", "s"),
            moveLeft: readMovementKey(entry, "moveLeft", "a"),
            moveRight: readMovementKey(entry, "moveRight", "d"),
          }
        : {}),
      ...(scriptSource !== undefined
        ? {
            scriptSource,
            scriptAssetId: typeof entry.scriptAssetId === "string" ? entry.scriptAssetId : undefined,
            animationConnections,
          }
        : {}),
    };
  });
  const totalScriptBytes = parsed.reduce(
    (total, node) => total + (node.scriptSource ? new TextEncoder().encode(node.scriptSource).byteLength : 0),
    0,
  );
  if (totalScriptBytes > MAX_SCENE_SCRIPT_BYTES) {
    throw new Error("Scene scripts must total less than 64 MB.");
  }
  if (parsed.some((node) => node.type === "CharacterController2D" && (node.movementSpeed ?? 200) > 2000)) {
    throw new Error("Character controller speed must not exceed 2000 pixels per second.");
  }

  const byId = new Map<number, EditorNode>();
  for (const node of parsed) {
    if (byId.has(node.id)) throw new Error(`Scene file contains duplicate node ID ${node.id}.`);
    byId.set(node.id, node);
  }
  for (const node of parsed) {
    const connections = node.animationConnections ?? [];
    if (connections.length && node.scriptSource === undefined) {
      throw new Error(`Node "${node.name}" must have a script before it can connect animation nodes.`);
    }
    for (const targetId of connections) {
      const target = byId.get(targetId);
      if (
        targetId === node.id ||
        !target ||
        target.type !== "AnimatedSprite2D" ||
        target.scriptSource === undefined
      ) {
        throw new Error(`Node "${node.name}" has an invalid animation script connection.`);
      }
    }
  }
  for (const node of parsed) {
    if (node.parentId !== null && !byId.has(node.parentId)) {
      throw new Error(`Scene node "${node.name}" refers to a missing parent.`);
    }
    if (
      node.type === "CharacterController2D" &&
      byId.get(node.parentId ?? -1)?.type !== "CharacterBody2D"
    ) {
      throw new Error("CharacterController2D must be a child of CharacterBody2D.");
    }
  }
  const controllerParents = new Set<number>();
  for (const node of parsed) {
    if (node.type !== "CharacterController2D" || node.parentId === null) continue;
    if (controllerParents.has(node.parentId)) {
      throw new Error("A CharacterBody2D can only have one CharacterController2D child.");
    }
    controllerParents.add(node.parentId);
  }

  const depths = new Map<number, number>();
  for (const node of parsed) {
    if (depths.has(node.id)) continue;
    const path: EditorNode[] = [];
    const pathIds = new Set<number>();
    let cursor = node;
    while (!depths.has(cursor.id)) {
      if (pathIds.has(cursor.id)) throw new Error("Scene hierarchy contains a parent cycle.");
      pathIds.add(cursor.id);
      path.push(cursor);
      if (cursor.parentId === null) {
        depths.set(cursor.id, 0);
        path.pop();
        break;
      }
      const parent = byId.get(cursor.parentId);
      if (!parent) throw new Error(`Scene node "${cursor.name}" refers to a missing parent.`);
      cursor = parent;
    }
    let depth = depths.get(cursor.id) ?? 0;
    for (let index = path.length - 1; index >= 0; index -= 1) {
      depth += 1;
      depths.set(path[index].id, depth);
    }
  }
  for (const node of parsed) node.depth = depths.get(node.id) ?? 0;
  return parsed.sort((a, b) => a.depth - b.depth);
}

function parseSceneFile(value: unknown): ParsedSceneFile {
  if (!isRecord(value) || value.format !== "frameslice-2d-scene") {
    throw new Error("This file is not a FrameSlice 2D scene.");
  }
  if (value.version !== 1 && value.version !== 2 && value.version !== 3) {
    throw new Error("This scene file version is not supported.");
  }
  const nodes = parseSceneNodes(value.nodes);
  const embeddedAssets: EmbeddedSceneAsset[] = [];
  if (value.version >= 2) {
    if (!Array.isArray(value.assets)) throw new Error("Scene file is missing its embedded asset list.");
    const ids = new Set<string>();
    for (const entry of value.assets) {
      if (
        !isRecord(entry) ||
        typeof entry.id !== "string" ||
        !entry.id ||
        typeof entry.name !== "string" ||
        !entry.name.trim() ||
        typeof entry.mimeType !== "string" ||
        !entry.mimeType.startsWith("image/") ||
        typeof entry.base64 !== "string" ||
        ids.has(entry.id)
      ) {
        throw new Error("Scene file contains an invalid embedded image.");
      }
      ids.add(entry.id);
      embeddedAssets.push({
        id: entry.id,
        name: entry.name,
        mimeType: entry.mimeType,
        base64: entry.base64,
      });
    }
    for (const node of nodes) {
      if (node.assetId && !ids.has(node.assetId)) {
        throw new Error(`Scene image "${node.assetId}" is missing from the embedded assets.`);
      }
    }
  }
  return { version: value.version, nodes, assets: embeddedAssets };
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
  setMovementControllers(controllers: MovementControllerConfig[]): void;
  setToolMode(mode: ViewportTool): void;
  setSnapToGrid(enabled: boolean): void;
  setCameraPosition(x: number, y: number): void;
  resetView(): void;
  setZoom(zoom: number): void;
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
const sceneTabs = ref<EditorSceneTab[]>([
  { id: 1, name: "[empty]", nodes: [], selectedNodeId: null },
]);
const activeSceneTabId = ref(1);
const sceneSwitching = ref(false);
const collapsedNodeIds = ref(new Set<number>());
const renamingNodeId = ref<number | null>(null);
const nodeBranchClipboard = ref<NodeBranchClipboard | null>(null);
const emit = defineEmits(["feedback"]);
const gameViewport = ref<EditorViewport | null>(null);
const assetPicker = ref<HTMLInputElement | null>(null);
const scenePicker = ref<HTMLInputElement | null>(null);
const instantiateScenePicker = ref<HTMLInputElement | null>(null);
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
const scriptEditorOpen = ref(false);
const editingScriptNodeId = ref<number | null>(null);
const editingScriptAssetId = ref<string | null>(null);
const standaloneScriptSource = ref("");
const scriptSaving = ref(false);
const sceneTab = ref<"scene" | "import">("scene");
const projectTab = ref<"files" | "history">("files");
const rightTab = ref<"inspector" | "settings">("inspector");
const bottomTab = ref<"output" | "debugger" | "audio" | "spritesheet" | "animation">("output");
const activeMenu = ref<string | null>(null);
const contextMenu = ref<{ x: number; y: number; targetId: number | null } | null>(null);
const viewportContextMenu = ref<{ x: number; y: number; worldX: number; worldY: number } | null>(null);
const nodePickerScope = ref<"root" | "child" | null>(null);
const nodePlacementWorld = ref<{ x: number; y: number } | null>(null);
const pendingInstantiationPosition = ref<{ x: number; y: number } | null>(null);
const pendingInstantiationParentId = ref<number | null>(null);
const nodeFilter = ref("");
const gridVisible = ref(false);
const gridSize = ref(32);
const viewportZoom = ref(1);
const viewportTool = ref<ViewportTool>("select");
const snapToGrid = ref(false);
const viewportCenter = ref({ x: 0, y: 0 });
const viewOptionsOpen = ref(false);
const maxFPS = ref(60);
const isPlaying = ref(false);
const output = ref(["2D editor ready. Create a root node to begin."]);
const history = ref<string[]>([]);
let nextNodeId = 1;
let nextSceneTabId = 2;

const selectedNode = computed(
  () => nodes.value.find((node) => node.id === selectedNodeId.value) ?? null,
);
const sceneLabel = computed(
  () => nodes.value.find((node) => node.parentId === null)?.name ?? "New2DScene",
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
const editingScriptNode = computed(
  () => nodes.value.find((node) => node.id === editingScriptNodeId.value) ?? null,
);
const editingScriptAsset = computed(
  () => assets.value.find((asset) => asset.id === editingScriptAssetId.value) ?? null,
);
const editingScriptNodeName = computed(
  () => editingScriptNode.value?.name ?? editingScriptAsset.value?.name ?? "Script",
);
const animationScriptTargets = computed<ScriptAnimationTarget[]>(() => {
  const node = editingScriptNode.value;
  if (!node) return [];
  const connectedIds = new Set(node.animationConnections ?? []);
  return nodes.value
    .filter((target) => target.type === "AnimatedSprite2D" && target.id !== node.id)
    .map((target) => ({
      id: target.id,
      name: target.name,
      connected: connectedIds.has(target.id),
    }));
});
const generatedScriptImports = computed(() => {
  const node = editingScriptNode.value;
  return node ? getGeneratedImports(node) : "";
});
const editingScriptFileName = computed(() => {
  const node = editingScriptNode.value;
  return node ? nodeScriptFileName(node) : editingScriptAsset.value?.name ?? "";
});
const editingScriptSource = computed(
  () => editingScriptNode.value?.scriptSource ?? standaloneScriptSource.value,
);
const movementControllers = computed<MovementControllerConfig[]>(() =>
  nodes.value.flatMap((node) => {
    if (node.type !== "CharacterController2D") return [];
    let parentId = node.parentId;
    while (parentId !== null) {
      const parent = nodes.value.find((candidate) => candidate.id === parentId);
      if (!parent) return [];
      if (parent.type === "CharacterBody2D") {
        return [{
          targetId: String(parent.id),
          moveUp: node.moveUp ?? "w",
          moveDown: node.moveDown ?? "s",
          moveLeft: node.moveLeft ?? "a",
          moveRight: node.moveRight ?? "d",
          movementSpeed: node.movementSpeed ?? 200,
        }];
      }
      parentId = parent.parentId;
    }
    return [];
  }),
);
const capturingMovementKey = ref<MovementKeyField | null>(null);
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
  const hasChildren = nodes.value.some((item) => item.parentId === targetId);
  const isCollapsed = collapsedNodeIds.value.has(targetId);
  return [
    { label: "Add Child Node…", action: "add-child", icon: Plus, shortcut: "Ctrl+A", disabled: !methods.includes("addChild") },
    { label: "Instantiate Child Scene…", action: "instantiate-child-scene", icon: FilePlus2, shortcut: "Ctrl+Shift+A" },
    { label: `${isCollapsed ? "Expand" : "Collapse"} Branch`, action: "toggle-branch", icon: Layers, disabled: !hasChildren },
    { separator: true as const },
    { label: "Cut", action: "cut", icon: Scissors, shortcut: "Ctrl+X" },
    { label: "Copy", action: "copy", icon: Copy, shortcut: "Ctrl+C" },
    {
      label: "Paste",
      action: "paste",
      icon: ClipboardPaste,
      shortcut: "Ctrl+V",
      disabled: !nodeBranchClipboard.value?.nodes.length,
    },
    { separator: true as const },
    { label: node?.scriptSource === undefined ? "Add Script…" : "Edit Script…", action: "script", icon: Code2 },
    { label: "Rename", action: "rename", icon: Pencil, shortcut: "F2" },
    {
      label: "Change Type…",
      action: "change-type",
      icon: RefreshCw,
      disabled: true,
      title: "Changing node types in-place is not supported yet.",
    },
    { separator: true as const },
    {
      label: "Save Branch as Scene…",
      action: "save-branch",
      icon: Save,
      disabled: node?.type === "CharacterController2D",
      title: node?.type === "CharacterController2D" ? "Save its CharacterBody2D parent branch instead." : undefined,
    },
    { label: "Copy Node Path", action: "copy-path", icon: FileText, shortcut: "Ctrl+Shift+C" },
    { label: "Open Documentation", action: "documentation", icon: CircleHelp },
    { separator: true as const },
    { label: "Delete", action: "delete", icon: Trash2, shortcut: "Delete", danger: true, disabled: !methods.includes("queueFree") },
  ];
});
const viewportContextMenuItems = computed(() => [
  { label: "Add 2D Node Here…", action: "add-node-here", icon: Plus },
  { label: "Instantiate Scene Here…", action: "instantiate-scene-here", icon: FolderOpen },
  { separator: true as const },
  { label: "Move Node(s) Here", action: "move-node-here", icon: Move, disabled: !selectedNode.value },
]);
const spriteAnimationPreviewing = computed(
  () => nodes.value.some((node) => node.type === "AnimatedSprite2D" && node.animationPlaying),
);
const menuIcons = {
  File: FileText,
  Edit: Pencil,
  Scene: Layers,
  Project: FolderOpen,
  Debug: Bug,
  Editor: Settings,
  Help: CircleHelp,
};

function sceneTabLabel(tab: EditorSceneTab): string {
  const tabNodes = tab.id === activeSceneTabId.value ? nodes.value : tab.nodes;
  return tabNodes.find((node) => node.parentId === null)?.name ?? tab.name;
}

const visibleAssets = computed(() => {
  const search = assetFilter.value.trim().toLowerCase();
  return assets.value.filter((asset) =>
    `${asset.name} ${asset.kind} ${asset.details.source ?? ""}`.toLowerCase().includes(search),
  );
});
const visibleNodes = computed(() => {
  const search = nodeFilter.value.trim().toLowerCase();
  if (search) {
    return nodes.value.filter((node) => `${node.name} ${node.type}`.toLowerCase().includes(search));
  }
  return nodes.value.filter((node) => {
    let parentId = node.parentId;
    while (parentId !== null) {
      if (collapsedNodeIds.value.has(parentId)) return false;
      parentId = nodes.value.find((candidate) => candidate.id === parentId)?.parentId ?? null;
    }
    return true;
  });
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

function getGeneratedImports(node: EditorNode): string {
  return (node.animationConnections ?? [])
    .map((targetId) => nodes.value.find((target) => target.id === targetId))
    .filter((target): target is EditorNode => !!target)
    .map((target) => {
      const symbol = scriptSlug(target);
      return `import { ${symbol} as ${symbol}_${target.id} } from "./${nodeScriptFileName(target)}";`;
    })
    .join("\n");
}

async function saveNodeScriptFile(node: EditorNode, source: string): Promise<void> {
  if (new TextEncoder().encode(source).byteLength > MAX_NODE_SCRIPT_BYTES) {
    throw new Error("Scripts must be smaller than 1 MB.");
  }
  const generatedImports = getGeneratedImports(node);
  const contents = generatedImports ? `${generatedImports}\n\n${source}` : source;
  if (new TextEncoder().encode(contents).byteLength > MAX_NODE_SCRIPT_BYTES) {
    throw new Error("Script source and generated imports must total less than 1 MB.");
  }
  const fileName = nodeScriptFileName(node);
  const asset = await saveProjectAsset({
    ...(node.scriptAssetId ? { id: node.scriptAssetId } : {}),
    blob: new Blob([contents], { type: "text/javascript" }),
    name: fileName,
    kind: "script",
    details: {
      source: "2D Node Script",
      nodeId: node.id,
      nodeName: node.name,
      path: `res://scripts/${fileName}`,
    },
  });
  node.scriptAssetId = asset.id;
}

async function openNodeScript(node: EditorNode | null): Promise<void> {
  if (!node) return;
  if (node.scriptSource === undefined) {
    node.scriptSource = defaultNodeScript(node);
    node.animationConnections = [];
  }
  try {
    await saveNodeScriptFile(node, node.scriptSource);
    await refreshAssets();
    selectedNodeId.value = node.id;
    editingScriptNodeId.value = node.id;
    editingScriptAssetId.value = null;
    scriptEditorOpen.value = true;
    assetError.value = "";
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not create the node script.";
    assetError.value = message;
    log(`Script setup failed: ${message}`);
  }
}

async function openScriptAsset(asset: AssetMetadata): Promise<void> {
  const attachedNode = nodes.value.find((node) => node.scriptAssetId === asset.id);
  if (attachedNode) {
    await openNodeScript(attachedNode);
    return;
  }
  try {
    const script = await getProjectAsset(asset.id);
    if (!script || script.kind !== "script") throw new Error("This script file is no longer available.");
    standaloneScriptSource.value = await script.blob.text();
    editingScriptNodeId.value = null;
    editingScriptAssetId.value = asset.id;
    scriptEditorOpen.value = true;
    assetError.value = "";
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not open this script file.";
    assetError.value = message;
    log(`Script open failed: ${message}`);
  }
}

async function saveNodeScript(source: string): Promise<void> {
  const node = editingScriptNode.value;
  const asset = editingScriptAsset.value;
  if (!node && !asset) return;
  const previousSource = node?.scriptSource;
  scriptSaving.value = true;
  try {
    if (node) {
      await saveNodeScriptFile(node, source);
      node.scriptSource = source;
    } else if (asset) {
      if (new TextEncoder().encode(source).byteLength > MAX_NODE_SCRIPT_BYTES) {
        throw new Error("Scripts must be smaller than 1 MB.");
      }
      await saveProjectAsset({
        id: asset.id,
        blob: new Blob([source], { type: "text/javascript" }),
        name: asset.name,
        kind: "script",
        details: asset.details,
      });
      standaloneScriptSource.value = source;
    }
    await refreshAssets();
    recordHistory(`Saved script for ${node?.name ?? asset?.name ?? "node"}`);
    log(`Saved ${node ? nodeScriptFileName(node) : asset?.name}. Scripts are not executed yet.`);
    assetError.value = "";
  } catch (error) {
    if (node) node.scriptSource = previousSource;
    const message = error instanceof Error ? error.message : "Could not save this script.";
    assetError.value = message;
    log(`Script save failed: ${message}`);
  } finally {
    scriptSaving.value = false;
  }
}

async function connectAnimationScript(targetId: number): Promise<void> {
  const source = editingScriptNode.value;
  const target = nodes.value.find((node) => node.id === targetId);
  if (!source || scriptSaving.value || !target || target.type !== "AnimatedSprite2D" || source.id === target.id) return;
  if ((source.animationConnections ?? []).includes(target.id)) return;
  const previousSourceConnections = [...(source.animationConnections ?? [])];
  scriptSaving.value = true;
  try {
    if (target.scriptSource === undefined) {
      target.scriptSource = defaultNodeScript(target);
      target.animationConnections = [];
    }
    await saveNodeScriptFile(target, target.scriptSource);
    source.animationConnections = [...previousSourceConnections, target.id];
    await saveNodeScriptFile(source, source.scriptSource ?? defaultNodeScript(source));
    await refreshAssets();
    recordHistory(`Connected ${source.name} to ${target.name} animation`);
    log(`Connected ${source.name} to ${target.name}; the script now imports its module.`);
  } catch (error) {
    source.animationConnections = previousSourceConnections;
    const message = error instanceof Error ? error.message : "Could not connect the animation script.";
    assetError.value = message;
    log(`Animation connection failed: ${message}`);
  } finally {
    scriptSaving.value = false;
  }
}

async function disconnectAnimationScript(targetId: number): Promise<void> {
  const source = editingScriptNode.value;
  if (!source || scriptSaving.value) return;
  const previousConnections = [...(source.animationConnections ?? [])];
  source.animationConnections = previousConnections.filter((id) => id !== targetId);
  scriptSaving.value = true;
  try {
    await saveNodeScriptFile(source, source.scriptSource ?? "");
    await refreshAssets();
    recordHistory(`Disconnected animation from ${source.name}`);
    assetError.value = "";
  } catch (error) {
    source.animationConnections = previousConnections;
    const message = error instanceof Error ? error.message : "Could not update the script imports.";
    assetError.value = message;
    log(`Animation disconnect failed: ${message}`);
  } finally {
    scriptSaving.value = false;
  }
}

async function deleteAsset(asset: AssetMetadata): Promise<void> {
  try {
    await deleteProjectAsset(asset.id);
    const detachedScriptNode = asset.kind === "script"
      ? nodes.value.find((node) => node.scriptAssetId === asset.id)
      : undefined;
    if (detachedScriptNode) {
      detachedScriptNode.scriptAssetId = undefined;
      detachedScriptNode.scriptSource = undefined;
      detachedScriptNode.animationConnections = [];
      for (const node of nodes.value) {
        if (!node.animationConnections?.includes(detachedScriptNode.id)) continue;
        node.animationConnections = node.animationConnections.filter((id) => id !== detachedScriptNode.id);
        if (node.scriptSource !== undefined) {
          await saveNodeScriptFile(node, node.scriptSource);
        }
      }
    }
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
    if (
      editingScriptAssetId.value === asset.id ||
      editingScriptNodeId.value === detachedScriptNode?.id
    ) {
      scriptEditorOpen.value = false;
      editingScriptAssetId.value = null;
      editingScriptNodeId.value = null;
    }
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
  if (asset.kind === "script") {
    await openScriptAsset(asset);
    return;
  }
  if (asset.kind === "scene") {
    try {
      const scene = await getProjectAsset(asset.id);
      if (!scene) throw new Error("This scene file is no longer available.");
      await openSceneInNewTab(scene.blob, asset.name);
    } catch (error) {
      assetError.value = error instanceof Error ? error.message : "Could not open this scene.";
      log(`Scene open failed: ${assetError.value}`);
    }
    return;
  }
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

async function createRoot(type: NodeType, position = { x: 0, y: 0 }): Promise<boolean> {
  if (nodes.value.length) return false;
  if (type === "CharacterController2D") {
    log("Add CharacterController2D as a child of CharacterBody2D.");
    return false;
  }
  const node: EditorNode = {
    id: nextNodeId++,
    name: type,
    type,
    parentId: null,
    depth: 0,
    x: position.x,
    y: position.y,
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

async function addNode(type: NodeType, position = { x: 0, y: 0 }): Promise<void> {
  if (!nodes.value.length) {
    await createRoot(type, position);
    return;
  }
  const parent = selectedNode.value ?? nodes.value[0];
  if (type === "CharacterController2D" && parent.type !== "CharacterBody2D") {
    log("Select a CharacterBody2D node before adding its CharacterController2D child.");
    return;
  }
  if (
    type === "CharacterController2D" &&
    nodes.value.some((node) => node.type === "CharacterController2D" && node.parentId === parent.id)
  ) {
    log(`${parent.name} already has a CharacterController2D child.`);
    return;
  }
  if (!(await ensureNodeRegistered(parent))) return;
  const node: EditorNode = {
    id: nextNodeId++,
    name: type,
    type,
    parentId: parent.id,
    depth: parent.depth + 1,
    x: position.x,
    y: position.y,
    rotation: 0,
    scale: 1,
    visible: true,
    ...(type === "CharacterController2D"
      ? {
          movementSpeed: 200,
          moveUp: "w",
          moveDown: "s",
          moveLeft: "a",
          moveRight: "d",
        }
      : {}),
  };
  if (!(await registerEditorNode(node))) return;
  nodes.value.push(node);
  selectedNodeId.value = node.id;
  nodePickerScope.value = null;
  nodeFilter.value = "";
  recordHistory(`Added ${type} to ${parent.name}`);
  log(`${type} added to ${parent.name}.`);
}

function cloneSceneNodes(source: EditorNode[]): EditorNode[] {
  return source.map((node) => ({
    ...node,
    ...(node.animationConnections
      ? { animationConnections: [...node.animationConnections] }
      : {}),
  }));
}

function saveActiveTabSnapshot(): void {
  const activeTab = sceneTabs.value.find((tab) => tab.id === activeSceneTabId.value);
  if (!activeTab) return;
  activeTab.nodes = cloneSceneNodes(nodes.value);
  activeTab.selectedNodeId = selectedNodeId.value;
}

async function newScene(): Promise<void> {
  if (sceneSwitching.value) return;
  saveActiveTabSnapshot();
  sceneSwitching.value = true;
  try {
    if (gameViewport.value) await gameViewport.value.clearEditorNodes();
    nodes.value = [];
    selectedNodeId.value = null;
    nodePickerScope.value = null;
    nodePlacementWorld.value = null;
    isPlaying.value = false;
    const newTab: EditorSceneTab = {
      id: nextSceneTabId++,
      name: "[empty]",
      nodes: [],
      selectedNodeId: null,
    };
    sceneTabs.value.push(newTab);
    activeSceneTabId.value = newTab.id;
    recordHistory("Created an empty scene tab");
    log("New scene tab created.");
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not create a new scene tab.";
    assetError.value = message;
    log(`New scene tab failed: ${message}`);
  } finally {
    sceneSwitching.value = false;
  }
}

async function activateSceneTab(tabId: number): Promise<boolean> {
  if (sceneSwitching.value) return false;
  const target = sceneTabs.value.find((tab) => tab.id === tabId);
  if (!target) return false;
  if (target.id === activeSceneTabId.value) return true;
  saveActiveTabSnapshot();
  sceneSwitching.value = true;
  try {
    await replaceSceneNodes(cloneSceneNodes(target.nodes));
    activeSceneTabId.value = target.id;
    if (target.selectedNodeId !== null && nodes.value.some((node) => node.id === target.selectedNodeId)) {
      selectedNodeId.value = target.selectedNodeId;
    }
    isPlaying.value = false;
    log(`Switched to scene ${sceneTabLabel(target)}.`);
    return true;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not switch scene tabs.";
    assetError.value = message;
    log(`Scene tab switch failed: ${message}`);
    return false;
  } finally {
    sceneSwitching.value = false;
  }
}

async function closeSceneTab(tabId: number): Promise<void> {
  if (sceneSwitching.value) return;
  const index = sceneTabs.value.findIndex((tab) => tab.id === tabId);
  if (index < 0) return;
  if (tabId !== activeSceneTabId.value) {
    sceneTabs.value = sceneTabs.value.filter((tab) => tab.id !== tabId);
    return;
  }
  if (sceneTabs.value.length === 1) {
    sceneSwitching.value = true;
    try {
      if (gameViewport.value) await gameViewport.value.clearEditorNodes();
      nodes.value = [];
      selectedNodeId.value = null;
      isPlaying.value = false;
      const onlyTab = sceneTabs.value[0];
      if (onlyTab) {
        onlyTab.name = "[empty]";
        onlyTab.nodes = [];
        onlyTab.selectedNodeId = null;
      }
      log("Scene tab closed.");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not close the scene tab.";
      assetError.value = message;
      log(`Scene tab close failed: ${message}`);
    } finally {
      sceneSwitching.value = false;
    }
    return;
  }
  const nextTab = sceneTabs.value[index === 0 ? 1 : index - 1];
  if (nextTab && await activateSceneTab(nextTab.id)) {
    sceneTabs.value = sceneTabs.value.filter((tab) => tab.id !== tabId);
  }
}

function openNodePicker(scope: "root" | "child"): void {
  nodePickerScope.value = nodePickerScope.value === scope ? null : scope;
  if (!nodePickerScope.value) nodePlacementWorld.value = null;
}

function closeNodePicker(): void {
  nodePickerScope.value = null;
  nodePlacementWorld.value = null;
}

function openViewportContextMenu(event: MouseEvent): void {
  event.preventDefault();
  const viewport = gameViewport.value;
  if (!viewport) return;
  try {
    const world = viewport.screenToWorld(event.clientX, event.clientY);
    viewportContextMenu.value = {
      x: event.clientX,
      y: event.clientY,
      worldX: world.x,
      worldY: world.y,
    };
  } catch (error) {
    assetError.value = error instanceof Error ? error.message : "Could not read the viewport position.";
  }
}

function handleViewportContextAction(action: string): void {
  const menu = viewportContextMenu.value;
  viewportContextMenu.value = null;
  if (!menu) return;
  const worldPosition = snapToGrid.value
    ? {
        x: Math.round(menu.worldX / gridSize.value) * gridSize.value,
        y: Math.round(menu.worldY / gridSize.value) * gridSize.value,
      }
    : { x: menu.worldX, y: menu.worldY };
  if (action === "add-node-here") {
    nodePlacementWorld.value = worldPosition;
    nodePickerScope.value = nodes.value.length ? "child" : "root";
  } else if (action === "instantiate-scene-here") {
    pendingInstantiationPosition.value = worldPosition;
    pendingInstantiationParentId.value = null;
    instantiateScenePicker.value?.click();
  } else if (action === "move-node-here") {
    const node = selectedNode.value;
    const viewport = gameViewport.value;
    if (!node || !viewport) return;
    try {
      const parent = node.parentId === null
        ? null
        : nodes.value.find((candidate) => candidate.id === node.parentId) ?? null;
      const position = parent
        ? viewport.worldToNodeLocal(String(parent.id), worldPosition.x, worldPosition.y)
        : worldPosition;
      node.x = position.x;
      node.y = position.y;
      viewport.setNodeTransform(String(node.id), position);
      recordHistory(`Moved ${node.name} to viewport position`);
      log(`${node.name} moved to the selected viewport position.`);
    } catch (error) {
      assetError.value = error instanceof Error ? error.message : "Could not move the selected node.";
    }
  }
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

function getNodeBranch(rootId: number): EditorNode[] {
  const branchIds = new Set([rootId]);
  let added = true;
  while (added) {
    added = false;
    for (const node of nodes.value) {
      if (node.parentId !== null && branchIds.has(node.parentId) && !branchIds.has(node.id)) {
        branchIds.add(node.id);
        added = true;
      }
    }
  }
  return nodes.value.filter((node) => branchIds.has(node.id));
}

function toggleNodeBranch(nodeId: number): void {
  const node = nodes.value.find((candidate) => candidate.id === nodeId);
  if (!node || !nodes.value.some((candidate) => candidate.parentId === node.id)) return;
  const next = new Set(collapsedNodeIds.value);
  if (next.has(node.id)) next.delete(node.id);
  else next.add(node.id);
  collapsedNodeIds.value = next;
}

function toggleSelectedBranch(): void {
  if (selectedNode.value) toggleNodeBranch(selectedNode.value.id);
}

function pickChildSceneForSelectedNode(): void {
  const node = selectedNode.value;
  if (!node) return;
  pendingInstantiationPosition.value = { x: 0, y: 0 };
  pendingInstantiationParentId.value = node.id;
  instantiateScenePicker.value?.click();
}

function copySelectedBranch(cut = false): void {
  const node = selectedNode.value;
  if (!node) return;
  nodeBranchClipboard.value = {
    nodes: cloneSceneNodes(getNodeBranch(node.id)),
    parentId: node.parentId,
  };
  if (cut) void deleteSelectedNode();
  else log(`Copied ${node.name} and its descendants.`);
}

async function pasteNodeBranch(): Promise<void> {
  const clipboard = nodeBranchClipboard.value;
  if (!clipboard?.nodes.length) return;
  const root = clipboard.nodes[0];
  if (!root) return;
  const parent =
    (clipboard.parentId === null
      ? null
      : nodes.value.find((node) => node.id === clipboard.parentId)) ??
    (selectedNode.value && !clipboard.nodes.some((node) => node.id === selectedNode.value?.id)
      ? selectedNode.value
      : null);
  if (root.type === "CharacterController2D" && parent?.type !== "CharacterBody2D") {
    log("A CharacterController2D branch can only be pasted under a CharacterBody2D.");
    return;
  }
  const previousNextNodeId = nextNodeId;
  const idMap = new Map(clipboard.nodes.map((node) => [node.id, nextNodeId++]));
  const depthOffset = parent ? parent.depth + 1 - root.depth : -root.depth;
  const pastedNodes = clipboard.nodes.map((node) => {
    const newId = idMap.get(node.id);
    if (newId === undefined) throw new Error(`Could not assign a new ID to ${node.name}.`);
    const parentId = node.id === root.id
      ? parent?.id ?? null
      : node.parentId === null
        ? null
        : idMap.get(node.parentId) ?? null;
    const animationConnections = node.animationConnections
      ?.filter((targetId) => idMap.has(targetId))
      .map((targetId) => idMap.get(targetId))
      .filter((targetId): targetId is number => targetId !== undefined);
    return {
      ...node,
      id: newId,
      parentId,
      depth: node.depth + depthOffset,
      x: node.id === root.id ? node.x + 24 : node.x,
      y: node.id === root.id ? node.y + 24 : node.y,
      scriptAssetId: undefined,
      animationPlaying: false,
      animationConnections,
    };
  });
  const controllerParents = new Set<number>();
  for (const node of pastedNodes) {
    if (node.type !== "CharacterController2D") continue;
    const controllerParent = pastedNodes.find((candidate) => candidate.id === node.parentId)
      ?? nodes.value.find((candidate) => candidate.id === node.parentId);
    if (controllerParent?.type !== "CharacterBody2D") {
      nextNodeId = previousNextNodeId;
      log("CharacterController2D must remain a child of CharacterBody2D.");
      return;
    }
    if (controllerParents.has(controllerParent.id) ||
      nodes.value.some((candidate) => candidate.type === "CharacterController2D" && candidate.parentId === controllerParent.id)) {
      nextNodeId = previousNextNodeId;
      log(`${controllerParent.name} already has a CharacterController2D child.`);
      return;
    }
    controllerParents.add(controllerParent.id);
  }

  try {
    if (parent && !(await ensureNodeRegistered(parent))) {
      throw new Error(assetError.value || "The target parent could not be added to the 2D viewport.");
    }
    nodes.value = [...nodes.value, ...pastedNodes];
    await mountSceneNodes(pastedNodes);
    sortSceneTree();
    selectedNodeId.value = idMap.get(root.id) ?? null;
    recordHistory(`Pasted ${root.name} branch`);
    log(`Pasted ${root.name} and its descendants.`);
  } catch (error) {
    for (const node of [...pastedNodes].sort((a, b) => b.depth - a.depth)) {
      gameViewport.value?.removeEditorNode(String(node.id));
    }
    const scriptIds = pastedNodes.flatMap((node) => node.scriptAssetId ? [node.scriptAssetId] : []);
    nodes.value = nodes.value.filter((node) => !pastedNodes.some((pasted) => pasted.id === node.id));
    nextNodeId = previousNextNodeId;
    await Promise.allSettled(scriptIds.map((assetId) => deleteProjectAsset(assetId)));
    await refreshAssets();
    assetError.value = error instanceof Error ? error.message : "Could not paste this node branch.";
    log(`Node paste failed: ${assetError.value}`);
  }
}

function handleSceneContextAction(action: string): void {
  const targetId = contextMenu.value?.targetId;
  if (targetId !== null && targetId !== undefined && nodes.value.some((node) => node.id === targetId)) {
    selectedNodeId.value = targetId;
  }
  contextMenu.value = null;
  if (action === "add-child") openNodePicker("child");
  else if (action === "duplicate") void duplicateSelectedNode();
  else if (action === "instantiate-child-scene") pickChildSceneForSelectedNode();
  else if (action === "toggle-branch") toggleSelectedBranch();
  else if (action === "cut") copySelectedBranch(true);
  else if (action === "copy") copySelectedBranch();
  else if (action === "rename") renamingNodeId.value = selectedNode.value?.id ?? null;
  else if (action === "save-branch") {
    if (selectedNode.value) void saveNodeBranch(selectedNode.value);
  } else if (action === "copy-path") void copySelectedNodePath();
  else if (action === "documentation") openNodeDocumentation(selectedNode.value);
  else if (action === "paste") void pasteNodeBranch();
  else if (action === "delete") void deleteSelectedNode();
  else if (action === "script") void openNodeScript(selectedNode.value);
  else if (action === "create-2d-root") createRoot("Node2D");
  else if (action === "create-ui-root") createRoot("Control");
  else if (action === "create-other-root") openNodePicker("root");
}

async function chooseNodeType(type: string): Promise<void> {
  const scope = nodePickerScope.value;
  const placement = nodePlacementWorld.value;
  nodePlacementWorld.value = null;
  nodePickerScope.value = null;
  if (placement) {
    try {
      if (scope === "child" && nodes.value.length) {
        const parent = selectedNode.value ?? nodes.value[0];
        const localPosition = parent && gameViewport.value
          ? gameViewport.value.worldToNodeLocal(String(parent.id), placement.x, placement.y)
          : placement;
        await addNode(type, localPosition);
      } else {
        await createRoot(type, placement);
      }
    } catch (error) {
      assetError.value = error instanceof Error ? error.message : "Could not create a node at this position.";
    }
    return;
  }
  if (scope === "child" && nodes.value.length) await addNode(type);
  else await createRoot(type);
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

function renameNode(nodeId: number, name: string): void {
  const node = nodes.value.find((item) => item.id === nodeId);
  if (!node) return;
  const nextName = name.trim() || node.type;
  if (node.name === nextName) return;
  const previousName = node.name;
  node.name = nextName;
  recordHistory(`Renamed ${previousName} to ${nextName}`);
  log(`Renamed ${previousName} to ${nextName}.`);
}

function finishNodeRename(nodeId: number): void {
  if (renamingNodeId.value === nodeId) renamingNodeId.value = null;
}

function selectEditorNode(id: string): void {
  const node = nodes.value.find((item) => String(item.id) === id);
  if (node) selectedNodeId.value = node.id;
}

function updateNodePosition(position: {
  id: string;
  x: number;
  y: number;
  rotation?: number;
  scale?: number;
}): void {
  const node = nodes.value.find((item) => String(item.id) === position.id);
  if (!node) return;
  node.x = position.x;
  node.y = position.y;
  if (position.rotation !== undefined) node.rotation = position.rotation;
  if (position.scale !== undefined) node.scale = position.scale;
}

function updateViewportAxis(axis: "x" | "y", event: Event): void {
  const input = event.target;
  if (!(input instanceof HTMLInputElement)) return;
  const value = Number(input.value);
  if (!Number.isFinite(value)) return;
  const next = { ...viewportCenter.value, [axis]: value };
  viewportCenter.value = next;
  gameViewport.value?.setCameraPosition(next.x, next.y);
}

function resetViewport(): void {
  viewportZoom.value = 1;
  viewportCenter.value = { x: 0, y: 0 };
  gameViewport.value?.resetView();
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
  if (source.type === "CharacterController2D" && target.type !== "CharacterBody2D") {
    log("CharacterController2D must remain a child of CharacterBody2D.");
    return;
  }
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
  if (
    source.type === "CharacterController2D" &&
    nodes.value.some((node) => node.type === "CharacterController2D" && node.parentId === source.parentId && node.id !== source.id)
  ) {
    log("This CharacterBody2D already has a movement controller.");
    return;
  }
  const duplicate: EditorNode = {
    ...source,
    id: nextNodeId++,
    name: `${source.name} Copy`,
    x: source.x + 24,
    y: source.y + 24,
    visible: source.visible ?? true,
    animationPlaying: false,
    scriptAssetId: undefined,
    animationConnections: [...(source.animationConnections ?? [])],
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
    if (duplicate.scriptSource !== undefined) {
      await saveNodeScriptFile(duplicate, duplicate.scriptSource);
    }
    nodes.value.push(duplicate);
    selectedNodeId.value = duplicate.id;
    recordHistory(`Duplicated ${source.name}`);
    log(`${source.name} duplicated.`);
  } catch (error) {
    gameViewport.value?.removeEditorNode(String(duplicate.id));
    assetError.value = error instanceof Error ? error.message : "Could not duplicate this node.";
    log(`Node duplication failed: ${assetError.value}`);
  }
}

async function deleteSelectedNode(): Promise<void> {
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
  for (const node of nodes.value) {
    const remainingConnections = (node.animationConnections ?? []).filter((id) => !removedIds.has(id));
    if (remainingConnections.length === (node.animationConnections ?? []).length) continue;
    node.animationConnections = remainingConnections;
    if (node.scriptSource !== undefined) {
      try {
        await saveNodeScriptFile(node, node.scriptSource);
      } catch (error) {
        const message = error instanceof Error ? error.message : "Could not update a connected node script.";
        assetError.value = message;
        log(`Could not update ${node.name}'s script imports: ${message}`);
      }
    }
  }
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

function startMovementKeyCapture(field: MovementKeyField): void {
  capturingMovementKey.value = field;
}

function captureMovementKey(event: KeyboardEvent): void {
  const field = capturingMovementKey.value;
  if (!field) return;
  event.preventDefault();
  event.stopPropagation();
  if (event.key === "Escape") {
    capturingMovementKey.value = null;
    return;
  }
  if (["Shift", "Control", "Alt", "Meta"].includes(event.key)) return;
  const node = selectedNode.value;
  if (!node || node.type !== "CharacterController2D" || event.key.length > 20) {
    capturingMovementKey.value = null;
    return;
  }
  node[field] = event.key;
  capturingMovementKey.value = null;
  log(`${movementKeyBindings.find((binding) => binding.field === field)?.label ?? "Movement"} bound to ${event.key}.`);
}

function handleNodeShortcuts(event: KeyboardEvent): void {
  if (capturingMovementKey.value) return;
  const target = event.target;
  if (
    target instanceof HTMLElement &&
    (target.isContentEditable || target.closest("input, textarea, select, [contenteditable='true']"))
  ) {
    return;
  }
  const hasModifier = event.ctrlKey || event.metaKey;
  const key = event.key.toLowerCase();
  if (hasModifier && event.shiftKey && key === "a" && selectedNode.value) {
    event.preventDefault();
    contextMenu.value = null;
    pickChildSceneForSelectedNode();
  } else if (hasModifier && event.shiftKey && key === "c" && selectedNode.value) {
    event.preventDefault();
    contextMenu.value = null;
    void copySelectedNodePath();
  } else if (hasModifier && key === "a" && selectedNode.value) {
    event.preventDefault();
    contextMenu.value = null;
    openNodePicker("child");
  } else if (hasModifier && key === "x" && selectedNode.value) {
    event.preventDefault();
    contextMenu.value = null;
    copySelectedBranch(true);
  } else if (hasModifier && key === "c" && selectedNode.value) {
    event.preventDefault();
    contextMenu.value = null;
    copySelectedBranch();
  } else if (hasModifier && key === "v" && nodeBranchClipboard.value) {
    event.preventDefault();
    contextMenu.value = null;
    void pasteNodeBranch();
  } else if (!hasModifier && event.key === "F2" && selectedNode.value) {
    event.preventDefault();
    contextMenu.value = null;
    renamingNodeId.value = selectedNode.value.id;
  } else if (!hasModifier && event.key === "Delete" && selectedNode.value) {
    event.preventDefault();
    contextMenu.value = null;
    void deleteSelectedNode();
  }
}

function updateMovementSpeed(event: Event): void {
  const input = event.target;
  const node = selectedNode.value;
  if (!(input instanceof HTMLInputElement) || node?.type !== "CharacterController2D") return;
  const speed = Number(input.value);
  if (!Number.isFinite(speed) || speed < 1 || speed > 2000) {
    input.value = String(node.movementSpeed ?? 200);
    log("Movement speed must be between 1 and 2000 pixels per second.");
    return;
  }
  node.movementSpeed = speed;
}

function movementKeyLabel(field: MovementKeyField): string {
  const key = selectedNode.value?.[field] ?? ({ moveUp: "w", moveDown: "s", moveLeft: "a", moveRight: "d" }[field]);
  return key.length === 1 ? key.toUpperCase() : key;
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

async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  const chunkSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize));
  }
  return btoa(binary);
}

function base64ToBlob(base64: string, mimeType: string): Blob {
  const maxEncodedLength = Math.ceil(MAX_EMBEDDED_ASSET_BYTES / 3) * 4 + 4;
  if (base64.length > maxEncodedLength) {
    throw new Error("An embedded scene image exceeds the 64 MB asset limit.");
  }
  let binary: string;
  try {
    binary = atob(base64);
  } catch {
    throw new Error("A scene image contains invalid base64 data.");
  }
  if (binary.length > MAX_EMBEDDED_ASSET_BYTES) {
    throw new Error("An embedded scene image exceeds the 64 MB asset limit.");
  }
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return new Blob([bytes], { type: mimeType });
}

async function mountSceneNodes(sceneNodes: EditorNode[]): Promise<void> {
  const viewport = gameViewport.value;
  if (!viewport) throw new Error("The 2D viewport is not ready to load a scene.");
  for (const node of [...sceneNodes].sort((a, b) => a.depth - b.depth)) {
    if (!(await registerEditorNode(node))) {
      throw new Error(assetError.value || `Could not create ${node.name}.`);
    }
    if (node.assetId) {
      const asset = await getProjectAsset(node.assetId);
      if (!asset || !asset.mimeType.startsWith("image/")) {
        throw new Error(`The image for ${node.name} is missing from the project assets.`);
      }
      await viewport.addImageAsset(String(node.id), asset.blob);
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
        fps: node.animationFps ?? 8,
      });
    }
    if (node.scriptSource !== undefined) {
      await saveNodeScriptFile(node, node.scriptSource);
    }
  }
  viewport.setMovementControllers(movementControllers.value);
}

async function replaceSceneNodes(nextNodes: EditorNode[]): Promise<void> {
  const viewport = gameViewport.value;
  if (!viewport) throw new Error("The 2D viewport is not ready to load a scene.");
  await Promise.all(pendingNodeRegistrations.values());
  const previousNodes = nodes.value.map((node) => ({ ...node }));
  const previousSelectedId = selectedNodeId.value;
  const previousPlaying = isPlaying.value;
  const previousNextNodeId = nextNodeId;
  try {
    await viewport.clearEditorNodes();
    nodes.value = nextNodes;
    selectedNodeId.value = null;
    await mountSceneNodes(nextNodes);
    selectedNodeId.value =
      nextNodes.find((node) => node.parentId === null)?.id ?? nextNodes[0]?.id ?? null;
    isPlaying.value = false;
    nextNodeId = Math.max(nextNodeId, 1, ...nextNodes.map((node) => node.id + 1));
    sortSceneTree();
  } catch (loadError) {
    try {
      await viewport.clearEditorNodes();
      nodes.value = previousNodes;
      selectedNodeId.value = null;
      await mountSceneNodes(previousNodes);
      selectedNodeId.value = previousNodes.some((node) => node.id === previousSelectedId)
        ? previousSelectedId
        : previousNodes.find((node) => node.parentId === null)?.id ?? previousNodes[0]?.id ?? null;
      isPlaying.value = previousPlaying;
      nextNodeId = previousNextNodeId;
    } catch (restoreError) {
      await viewport.clearEditorNodes();
      nodes.value = [];
      selectedNodeId.value = null;
      isPlaying.value = false;
      nextNodeId = previousNextNodeId;
      const restoreMessage = restoreError instanceof Error ? restoreError.message : "unknown restore error";
      throw new Error(
        `Could not load the scene (${loadError instanceof Error ? loadError.message : "unknown error"}); restoring the previous scene also failed (${restoreMessage}).`,
      );
    }
    throw loadError;
  }
}

async function loadSceneBlob(blob: Blob, sourceName: string): Promise<void> {
  if (blob.size > MAX_SCENE_FILE_BYTES) {
    throw new Error("Scene files must be smaller than 256 MB.");
  }
  let source: unknown;
  try {
    source = JSON.parse(await blob.text());
  } catch {
    throw new Error("This scene file contains invalid JSON.");
  }
  const parsed = parseSceneFile(source);
  const assetIds = new Map<string, string>();
  const importedAssetIds: string[] = [];
  const previousNextNodeId = nextNodeId;

  try {
    if (parsed.version >= 2) {
      for (const embeddedAsset of parsed.assets) {
        const imageBlob = base64ToBlob(embeddedAsset.base64, embeddedAsset.mimeType);
        const imported = await saveProjectAsset({
          blob: imageBlob,
          name: embeddedAsset.name,
          kind: "image",
          details: { source: `Imported from ${sourceName}`, sceneAssetId: embeddedAsset.id },
        });
        assetIds.set(embeddedAsset.id, imported.id);
        importedAssetIds.push(imported.id);
      }
    } else {
      for (const assetId of new Set(parsed.nodes.flatMap((node) => node.assetId ? [node.assetId] : []))) {
        const asset = await getProjectAsset(assetId);
        if (!asset || !asset.mimeType.startsWith("image/")) {
          throw new Error(`Scene image "${assetId}" is not available in this browser's project assets.`);
        }
        assetIds.set(assetId, assetId);
      }
    }

    const nodeIds = new Map(parsed.nodes.map((node) => [node.id, nextNodeId++]));
    const restoredNodes = parsed.nodes.map((node) => {
      const id = nodeIds.get(node.id);
      if (id === undefined) throw new Error(`Could not assign a new ID to ${node.name}.`);
      const parentId = node.parentId === null ? null : nodeIds.get(node.parentId);
      if (node.parentId !== null && parentId === undefined) {
        throw new Error(`Could not restore the parent of ${node.name}.`);
      }
      const animationConnections = node.animationConnections?.map((targetId) => {
        const mappedId = nodeIds.get(targetId);
        if (mappedId === undefined) throw new Error(`Could not restore an animation link for ${node.name}.`);
        return mappedId;
      });
      let assetId = node.assetId;
      if (assetId) {
        const restoredAssetId = assetIds.get(assetId);
        if (!restoredAssetId) throw new Error(`Scene image "${assetId}" could not be restored.`);
        assetId = restoredAssetId;
      }
      return {
        ...node,
        id,
        parentId: parentId ?? null,
        assetId,
        scriptAssetId: undefined,
        animationConnections,
      };
    });
    await replaceSceneNodes(restoredNodes);
    await refreshAssets();
    recordHistory(`Opened scene ${sourceName}`);
    assetError.value = "";
    log(`Opened scene ${sourceName} with ${restoredNodes.length} node${restoredNodes.length === 1 ? "" : "s"}.`);
  } catch (error) {
    nextNodeId = previousNextNodeId;
    const cleanupResults = await Promise.allSettled(
      importedAssetIds.map((assetId) => deleteProjectAsset(assetId)),
    );
    await refreshAssets();
    if (cleanupResults.some((result) => result.status === "rejected")) {
      throw new Error(
        `${error instanceof Error ? error.message : "Could not open this scene."} Some imported images could not be cleaned up.`,
      );
    }
    throw error;
  }
}

async function openSceneInNewTab(blob: Blob, sourceName: string): Promise<void> {
  const previousTabId = activeSceneTabId.value;
  await newScene();
  const openedTabId = activeSceneTabId.value;
  if (openedTabId === previousTabId) {
    throw new Error("Could not create a scene tab for the opened scene.");
  }
  try {
    await loadSceneBlob(blob, sourceName);
  } catch (error) {
    await closeSceneTab(openedTabId);
    throw error;
  }
}

async function openSceneFile(event: Event): Promise<void> {
  const input = event.target;
  if (!(input instanceof HTMLInputElement)) return;
  const file = input.files?.[0];
  input.value = "";
  if (!file) return;
  try {
    await openSceneInNewTab(file, file.name);
  } catch (error) {
    assetError.value = error instanceof Error ? error.message : "Could not open this scene.";
    log(`Scene open failed: ${assetError.value}`);
  }
}

async function instantiateSceneBlob(
  blob: Blob,
  sourceName: string,
  position: { x: number; y: number },
  parentNodeId: number | null = null,
): Promise<void> {
  if (blob.size > MAX_SCENE_FILE_BYTES) {
    throw new Error("Scene files must be smaller than 256 MB.");
  }
  let source: unknown;
  try {
    source = JSON.parse(await blob.text());
  } catch {
    throw new Error("This scene file contains invalid JSON.");
  }
  const parsed = parseSceneFile(source);
  const instanceParent = parentNodeId === null
    ? null
    : nodes.value.find((node) => node.id === parentNodeId) ?? null;
  if (parentNodeId !== null && !instanceParent) {
    throw new Error("The target node for this child scene no longer exists.");
  }
  if (nodes.value.length + parsed.nodes.length > MAX_SCENE_NODES) {
    throw new Error(`The current scene would exceed the ${MAX_SCENE_NODES.toLocaleString()} node limit.`);
  }
  const combinedScriptBytes = [...nodes.value, ...parsed.nodes].reduce(
    (total, node) => total + (node.scriptSource ? new TextEncoder().encode(node.scriptSource).byteLength : 0),
    0,
  );
  if (combinedScriptBytes > MAX_SCENE_SCRIPT_BYTES) {
    throw new Error("Instantiating this scene would exceed the 64 MB combined script limit.");
  }
  const assetIds = new Map<string, string>();
  const importedAssetIds: string[] = [];
  const previousNextNodeId = nextNodeId;
  const previousSelectedNodeId = selectedNodeId.value;
  const idMap = new Map(parsed.nodes.map((node) => [node.id, nextNodeId++]));
  const importedNodes: EditorNode[] = [];
  const firstRoot = parsed.nodes.find((node) => node.parentId === null);
  const rootOffset = firstRoot
    ? { x: position.x - firstRoot.x, y: position.y - firstRoot.y }
    : position;
  const depthOffset = instanceParent ? instanceParent.depth + 1 : 0;

  try {
    if (parsed.version >= 2) {
      for (const embeddedAsset of parsed.assets) {
        const imageBlob = base64ToBlob(embeddedAsset.base64, embeddedAsset.mimeType);
        const imported = await saveProjectAsset({
          blob: imageBlob,
          name: embeddedAsset.name,
          kind: "image",
          details: { source: `Instantiated from ${sourceName}`, sceneAssetId: embeddedAsset.id },
        });
        assetIds.set(embeddedAsset.id, imported.id);
        importedAssetIds.push(imported.id);
      }
    } else {
      for (const assetId of new Set(parsed.nodes.flatMap((node) => node.assetId ? [node.assetId] : []))) {
        const asset = await getProjectAsset(assetId);
        if (!asset || !asset.mimeType.startsWith("image/")) {
          throw new Error(`Scene image "${assetId}" is not available in this browser's project assets.`);
        }
        assetIds.set(assetId, assetId);
      }
    }

    for (const node of parsed.nodes) {
      const id = idMap.get(node.id);
      if (id === undefined) throw new Error(`Could not assign a new ID to ${node.name}.`);
      const parentId = node.parentId === null
        ? instanceParent?.id ?? null
        : idMap.get(node.parentId);
      if (node.parentId !== null && parentId === undefined) {
        throw new Error(`Could not restore the parent of ${node.name}.`);
      }
      const connections = node.animationConnections?.map((targetId) => {
        const mappedId = idMap.get(targetId);
        if (mappedId === undefined) throw new Error(`Could not restore an animation link for ${node.name}.`);
        return mappedId;
      });
      let assetId = node.assetId;
      if (assetId) {
        const mappedAssetId = assetIds.get(assetId);
        if (!mappedAssetId) throw new Error(`Scene image "${assetId}" could not be restored.`);
        assetId = mappedAssetId;
      }
      importedNodes.push({
        ...node,
        id,
        parentId: parentId ?? null,
        depth: node.depth + depthOffset,
        x: node.parentId === null ? node.x + rootOffset.x : node.x,
        y: node.parentId === null ? node.y + rootOffset.y : node.y,
        assetId,
        scriptAssetId: undefined,
        animationConnections: connections,
      });
    }

    nodes.value = [...nodes.value, ...importedNodes];
    await mountSceneNodes(importedNodes);
    sortSceneTree();
    selectedNodeId.value =
      importedNodes.find((node) => node.parentId === null)?.id ?? importedNodes[0]?.id ?? selectedNodeId.value;
    await refreshAssets();
    recordHistory(`Instantiated scene ${sourceName}`);
    assetError.value = "";
    log(`Instantiated ${sourceName} with ${importedNodes.length} node${importedNodes.length === 1 ? "" : "s"}.`);
  } catch (error) {
    const viewport = gameViewport.value;
    for (const node of [...importedNodes].sort((a, b) => b.depth - a.depth)) {
      viewport?.removeEditorNode(String(node.id));
    }
    const importedScriptIds = importedNodes.flatMap((node) => node.scriptAssetId ? [node.scriptAssetId] : []);
    nodes.value = nodes.value.filter((node) => !importedNodes.some((imported) => imported.id === node.id));
    if (importedNodes.some((node) => node.id === selectedNodeId.value)) {
      selectedNodeId.value = previousSelectedNodeId;
    }
    nextNodeId = previousNextNodeId;
    const cleanupResults = await Promise.allSettled(
      [...importedAssetIds, ...importedScriptIds].map((assetId) => deleteProjectAsset(assetId)),
    );
    await refreshAssets();
    if (cleanupResults.some((result) => result.status === "rejected")) {
      throw new Error(
        `${error instanceof Error ? error.message : "Could not instantiate this scene."} Some imported assets could not be cleaned up.`,
      );
    }
    throw error;
  }
}

async function instantiateSceneFile(event: Event): Promise<void> {
  const input = event.target;
  if (!(input instanceof HTMLInputElement)) return;
  const file = input.files?.[0];
  input.value = "";
  const position = pendingInstantiationPosition.value;
  const parentNodeId = pendingInstantiationParentId.value;
  pendingInstantiationPosition.value = null;
  pendingInstantiationParentId.value = null;
  if (!file || !position) return;
  try {
    await instantiateSceneBlob(file, file.name, position, parentNodeId);
  } catch (error) {
    assetError.value = error instanceof Error ? error.message : "Could not instantiate this scene.";
    log(`Scene instantiation failed: ${assetError.value}`);
  }
}

async function createSceneBundle(sceneNodes: EditorNode[]): Promise<Blob> {
  const scriptBytes = sceneNodes.reduce(
      (total, node) =>
        total + (node.scriptSource ? new TextEncoder().encode(node.scriptSource).byteLength : 0),
      0,
  );
  if (scriptBytes > MAX_SCENE_SCRIPT_BYTES) {
    throw new Error("Scene scripts must total less than 64 MB.");
  }
  const embeddedAssets: EmbeddedSceneAsset[] = [];
  for (const assetId of new Set(sceneNodes.flatMap((node) => node.assetId ? [node.assetId] : []))) {
    const asset = await getProjectAsset(assetId);
    if (!asset || !asset.mimeType.startsWith("image/")) {
      throw new Error(`The image asset for this scene is missing: ${assetId}`);
    }
    embeddedAssets.push({
      id: asset.id,
      name: asset.name,
      mimeType: asset.mimeType,
      base64: await blobToBase64(asset.blob),
    });
  }
  const sceneData = {
    format: "frameslice-2d-scene",
    version: 3,
    nodes: sceneNodes,
    assets: embeddedAssets,
  };
  return new Blob([JSON.stringify(sceneData, null, 2)], { type: "application/json" });
}

function downloadSceneBlob(blob: Blob, sceneName: string): void {
  const url = URL.createObjectURL(blob);
  const download = document.createElement("a");
  download.href = url;
  download.download = sceneName;
  download.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

function getNodePath(node: EditorNode): string {
  const path = [node.name];
  let parentId = node.parentId;
  while (parentId !== null) {
    const parent = nodes.value.find((candidate) => candidate.id === parentId);
    if (!parent) break;
    path.unshift(parent.name);
    parentId = parent.parentId;
  }
  return `/${path.join("/")}`;
}

async function copySelectedNodePath(): Promise<void> {
  const node = selectedNode.value;
  if (!node) return;
  const path = getNodePath(node);
  try {
    if (!navigator.clipboard?.writeText) {
      throw new Error("Clipboard access is not available in this browser context.");
    }
    await navigator.clipboard.writeText(path);
    log(`Copied node path ${path}.`);
    assetError.value = "";
  } catch (error) {
    assetError.value = error instanceof Error ? error.message : "Could not copy the node path.";
    log(`Copy node path failed: ${assetError.value}`);
  }
}

function openNodeDocumentation(node: EditorNode | null): void {
  if (!node) return;
  const url = node.type === "CharacterController2D"
    ? `${window.location.origin}/documentation#game-engine`
    : `https://docs.godotengine.org/en/stable/classes/class_${node.type.toLowerCase()}.html`;
  const windowRef = window.open(url, "_blank", "noopener,noreferrer");
  if (!windowRef) {
    assetError.value = "The documentation tab was blocked by the browser.";
    log(`Could not open documentation for ${node.type}.`);
  }
}

async function saveNodeBranch(root: EditorNode): Promise<void> {
  if (root.type === "CharacterController2D") {
    assetError.value = "Save its CharacterBody2D parent branch instead.";
    return;
  }
  const branchIds = new Set(getNodeBranch(root.id).map((node) => node.id));
  const branchNodes = getNodeBranch(root.id).map((node) => ({
    ...node,
    parentId: node.id === root.id ? null : node.parentId,
    depth: node.depth - root.depth,
    scriptAssetId: undefined,
    animationConnections: node.animationConnections?.filter((targetId) => branchIds.has(targetId)),
  }));
  try {
    const blob = await createSceneBundle(branchNodes);
    const baseName = root.name.replace(/[\\/:*?"<>|]+/g, "_").trim() || root.type;
    const sceneName = `${baseName}.scene.json`;
    downloadSceneBlob(blob, sceneName);
    await saveProjectAsset({
      blob,
      name: sceneName,
      kind: "scene",
      details: { source: "Game Engine Branch", nodeCount: branchNodes.length },
    });
    await refreshAssets();
    recordHistory(`Saved ${root.name} branch as a scene`);
    assetError.value = "";
    log(`Saved ${root.name} branch as ${sceneName}.`);
  } catch (error) {
    assetError.value = error instanceof Error ? error.message : "Could not save this node branch.";
    log(`Branch save failed: ${assetError.value}`);
  }
}

async function saveScene(): Promise<void> {
  let blob: Blob;
  try {
    blob = await createSceneBundle(nodes.value);
  } catch (error) {
    assetError.value = error instanceof Error ? error.message : "Could not save the scene to the asset library.";
    log(`Scene save failed: ${assetError.value}`);
    return;
  }
  const sceneName = `${sceneLabel.value || "empty-scene"}.scene.json`;
  downloadSceneBlob(blob, sceneName);
  recordHistory(`Saved scene ${sceneLabel.value || "empty-scene"}`);
  log("Portable scene downloaded with its referenced images.");
  assetError.value = "";

  try {
    await saveProjectAsset({
      blob,
      name: sceneName,
      kind: "scene",
      details: { source: "Game Engine", nodeCount: nodes.value.length },
    });
    await refreshAssets();
  } catch (error) {
    assetError.value = error instanceof Error ? error.message : "Could not store the scene in the project asset library.";
    log(`Scene download succeeded, but storing it in the project library failed: ${assetError.value}`);
  }
}

function toggleMenu(menu: string): void {
  activeMenu.value = activeMenu.value === menu ? null : menu;
}

function runMenuAction(action: string): void {
  activeMenu.value = null;
  if (action === "new-scene") newScene();
  else if (action === "open-scene") scenePicker.value?.click();
  else if (action === "save-scene") saveScene();
  else if (action === "add-node") openNodePicker(nodes.value.length ? "child" : "root");
  else if (action === "run") togglePlay();
  else if (action === "settings") rightTab.value = "settings";
  else if (action === "inspector") rightTab.value = "inspector";
  else if (action === "grid") gridVisible.value = !gridVisible.value;
  else if (action === "reset-zoom") resetViewport();
  else if (action === "output") bottomTab.value = "output";
  else if (action === "debugger") bottomTab.value = "debugger";
  else if (action === "audio") bottomTab.value = "audio";
}

watch(gridVisible, (visible) => {
  log(`Grid ${visible ? "enabled" : "hidden"}.`);
});

let unsubscribeAssets: (() => void) | null = null;
onMounted(() => {
  window.addEventListener("keydown", captureMovementKey, true);
  window.addEventListener("keydown", handleNodeShortcuts);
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
  window.removeEventListener("keydown", captureMovementKey, true);
  window.removeEventListener("keydown", handleNodeShortcuts);
  capturingMovementKey.value = null;
  unsubscribeAssets?.();
  unsubscribeAssets = null;
});
</script>

<template>
  <main class="engine-editor" aria-label="2D game editor" @click="activeMenu = null; viewOptionsOpen = false">
    <input ref="spritePicker" class="asset-picker" type="file" accept="image/*" @change="importImageForSelectedNode" />
    <input ref="scenePicker" class="asset-picker" type="file" accept=".json,application/json" @change="openSceneFile" />
    <input ref="instantiateScenePicker" class="asset-picker" type="file" accept=".json,application/json" @change="instantiateSceneFile" />
    <header class="godot-header">
      <nav class="godot-menus" aria-label="Editor menus">
        <div v-for="menu in ['File', 'Edit', 'Scene', 'Project', 'Debug', 'Editor', 'Help']" :key="menu" class="godot-menu-wrap">
          <button type="button" class="godot-menu-button" :aria-expanded="activeMenu === menu" @click.stop="toggleMenu(menu)">
            <component :is="menuIcons[menu]" :size="13" aria-hidden="true" />{{ menu }}
          </button>
          <div v-if="activeMenu === menu" class="godot-menu-popover" @click.stop>
            <template v-if="menu === 'File'">
              <button type="button" @click="runMenuAction('new-scene')"><FilePlus2 :size="14" aria-hidden="true" />New Scene</button>
              <button type="button" @click="runMenuAction('open-scene')"><FolderOpen :size="14" aria-hidden="true" />Open Scene JSON…</button>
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
        <button type="button" class="mode-button" :disabled="!selectedNode" title="Open or attach a JavaScript script to the selected node" @click="openNodeScript(selectedNode)"><Code2 :size="13" aria-hidden="true" />Script</button>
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
              <div class="create-root-title"><strong>Create Root Node:</strong></div>
              <button type="button" class="root-choice" @click="createRoot('Node2D')"><Grid2X2 :size="14" aria-hidden="true" />2D Scene</button>
              <button type="button" class="root-choice" @click="createRoot('Control')"><PanelLeft :size="14" aria-hidden="true" />User Interface</button>
              <button type="button" class="root-choice" @click="openNodePicker('root')"><Plus :size="14" aria-hidden="true" />Other Node</button>
              <p class="camera-note">A 2D scene starts without a Camera2D. Add one with Other Node if needed.</p>
            </template>
            <div v-else class="scene-tree" role="tree" aria-label="Scene tree">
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
                  :renaming="renamingNodeId === node.id"
                  :has-children="nodes.some((candidate) => candidate.parentId === node.id)"
                  :collapsed="collapsedNodeIds.has(node.id)"
                  @select="selectedNodeId = $event"
                  @contextmenu="openNodeContextMenu"
                  @rename="renameNode"
                  @rename-end="finishNodeRename"
                  @toggle-branch="toggleNodeBranch"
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
                      <Code2 v-else-if="asset.kind === 'script'" :size="14" aria-hidden="true" />
                      <Grid2X2 v-else-if="asset.kind === 'map' || asset.kind === 'tileset'" :size="14" aria-hidden="true" />
                      <Image v-else :size="14" aria-hidden="true" />
                    </span>
                    <span class="asset-entry-copy"><strong>{{ asset.name }}</strong><small>{{ asset.kind }} · {{ Math.max(1, Math.round(asset.size / 1024)) }} KB</small></span>
                    <span v-if="asset.mimeType.startsWith('image/')" class="asset-add-action"><Plus :size="13" aria-hidden="true" /></span>
                  </button>
                  <button
                    v-if="asset.mimeType.startsWith('image/') || asset.kind === 'script'"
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
          <div class="scene-tab-list" role="tablist" aria-label="Open scenes">
            <div
              v-for="tab in sceneTabs"
              :key="tab.id"
              class="open-scene-tab"
              :class="{ active: tab.id === activeSceneTabId }"
            >
              <button
                type="button"
                class="scene-tab-select"
                role="tab"
                :aria-selected="tab.id === activeSceneTabId"
                :disabled="sceneSwitching"
                @click="activateSceneTab(tab.id)"
              >
                <FileText :size="13" aria-hidden="true" />
                <span>{{ sceneTabLabel(tab) }}</span>
              </button>
              <button
                type="button"
                class="scene-tab-close"
                :aria-label="`Close ${sceneTabLabel(tab)}`"
                title="Close scene"
                :disabled="sceneSwitching"
                @click.stop="closeSceneTab(tab.id)"
              ><X :size="12" aria-hidden="true" /></button>
            </div>
          </div>
          <button type="button" class="new-scene-tab" title="New scene tab" aria-label="New scene tab" :disabled="sceneSwitching" @click="newScene"><FilePlus2 :size="14" aria-hidden="true" /></button>
          <span class="tabbar-spacer"></span>
          <button type="button" class="editor-icon" title="Viewport options" aria-label="Viewport options" @click.stop="viewOptionsOpen = !viewOptionsOpen"><MoreHorizontal :size="14" aria-hidden="true" /></button>
        </div>
        <div class="viewport-toolbar">
          <button type="button" class="tool-button" title="Select" aria-label="Select" :aria-pressed="viewportTool === 'select'" :class="{ selected: viewportTool === 'select' }" @click="viewportTool = 'select'"><ScanEye :size="14" aria-hidden="true" /></button>
          <button type="button" class="tool-button" title="Move" aria-label="Move" :aria-pressed="viewportTool === 'move'" :class="{ selected: viewportTool === 'move' }" @click="viewportTool = 'move'"><Move :size="14" aria-hidden="true" /></button>
          <button type="button" class="tool-button" title="Rotate (drag horizontally)" aria-label="Rotate" :aria-pressed="viewportTool === 'rotate'" :class="{ selected: viewportTool === 'rotate' }" @click="viewportTool = 'rotate'"><RotateCcw :size="14" aria-hidden="true" /></button>
          <button type="button" class="tool-button" title="Scale (drag horizontally)" aria-label="Scale" :aria-pressed="viewportTool === 'scale'" :class="{ selected: viewportTool === 'scale' }" @click="viewportTool = 'scale'"><Box :size="14" aria-hidden="true" /></button>
          <span class="toolbar-divider"></span>
          <button type="button" class="tool-button" title="Toggle snapping" aria-label="Toggle snapping" :aria-pressed="snapToGrid" :class="{ selected: snapToGrid }" @click="snapToGrid = !snapToGrid"><Grid2X2 :size="14" aria-hidden="true" /></button>
          <button type="button" class="tool-button" title="Toggle grid" aria-label="Toggle grid" :aria-pressed="gridVisible" :class="{ selected: gridVisible }" @click="gridVisible = !gridVisible"><Grid2X2 :size="14" aria-hidden="true" /></button>
          <label class="grid-size-control" title="Grid size"><span>Grid</span><select v-model.number="gridSize"><option :value="16">16 px</option><option :value="32">32 px</option><option :value="64">64 px</option></select></label>
          <div class="view-menu-wrap">
            <button type="button" class="view-menu-button" :aria-expanded="viewOptionsOpen" @click.stop="viewOptionsOpen = !viewOptionsOpen">View <MoreHorizontal :size="13" aria-hidden="true" /></button>
            <div v-if="viewOptionsOpen" class="view-menu-popover" @click.stop>
              <button type="button" @click="gridVisible = !gridVisible; viewOptionsOpen = false">{{ gridVisible ? "Hide Grid" : "Show Grid" }}</button>
              <button type="button" @click="snapToGrid = !snapToGrid; viewOptionsOpen = false">{{ snapToGrid ? "Disable Snapping" : "Enable Snapping" }}</button>
              <button type="button" @click="resetViewport(); viewOptionsOpen = false">Reset View</button>
            </div>
          </div>
          <span class="toolbar-divider"></span>
          <span class="drag-help">{{ viewportTool === "select" ? "Select nodes" : `${viewportTool} nodes` }} · Drag empty space to pan · Wheel to zoom</span>
        </div>
        <div class="viewport-frame" @contextmenu="openViewportContextMenu">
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
              :running="isPlaying"
              :movement-controllers="movementControllers"
              :show-toolbar="false"
              :paused="!isPlaying && !spriteAnimationPreviewing"
              :grid-visible="gridVisible"
              :grid-size="gridSize"
              :max-f-p-s="maxFPS"
              :zoom="viewportZoom"
              :tool-mode="viewportTool"
              :snap-to-grid="snapToGrid"
              @update:zoom="viewportZoom = $event"
              @node-select="selectEditorNode"
              @node-move="updateNodePosition"
              @camera-position="viewportCenter = $event"
            />
          </Drag>
          <div class="viewport-zoom-hud" @pointerdown.stop @contextmenu.stop.prevent>
            <button type="button" aria-label="Zoom out" title="Zoom out" @click="viewportZoom = Math.max(0.5, Number((viewportZoom - 0.1).toFixed(1))); gameViewport?.setZoom(viewportZoom)"><ZoomOut :size="13" aria-hidden="true" /></button>
            <output>{{ Math.round(viewportZoom * 100) }}%</output>
            <button type="button" aria-label="Zoom in" title="Zoom in" @click="viewportZoom = Math.min(2.5, Number((viewportZoom + 0.1).toFixed(1))); gameViewport?.setZoom(viewportZoom)"><ZoomIn :size="13" aria-hidden="true" /></button>
            <button type="button" aria-label="Reset view" title="Reset view" @click="resetViewport"><ScanEye :size="13" aria-hidden="true" /></button>
          </div>
          <input
            class="viewport-scrollbar horizontal"
            type="range"
            min="-1600"
            max="1600"
            step="1"
            :value="viewportCenter.x"
            aria-label="Scroll viewport horizontally"
            @pointerdown.stop
            @input="updateViewportAxis('x', $event)"
            @contextmenu.stop.prevent
          />
          <input
            class="viewport-scrollbar vertical"
            type="range"
            min="-1200"
            max="1200"
            step="1"
            :value="viewportCenter.y"
            aria-label="Scroll viewport vertically"
            @pointerdown.stop
            @input="updateViewportAxis('y', $event)"
            @contextmenu.stop.prevent
          />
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
              <button type="button" class="node-script-reference" @click="openNodeScript(selectedNode)">
                <Code2 :size="13" aria-hidden="true" />
                <span>{{ selectedNode.scriptSource === undefined ? "Attach Script" : "Script" }}</span>
                <strong>{{ selectedNode.scriptSource === undefined ? "Attach…" : nodeScriptFileName(selectedNode) }}</strong>
              </button>
            </section>
            <section class="property-section">
              <h3>Transform</h3>
              <label class="property-row"><span>Position X</span><input type="number" :value="selectedNode.x" @change="updateSelectedFromInput('x', $event)" /></label>
              <label class="property-row"><span>Position Y</span><input type="number" :value="selectedNode.y" @change="updateSelectedFromInput('y', $event)" /></label>
              <label class="property-row"><span>Rotation</span><input type="number" :value="selectedNode.rotation" @change="updateSelectedFromInput('rotation', $event)" /></label>
              <label class="property-row"><span>Scale</span><input type="number" min="0.01" step="0.1" :value="selectedNode.scale" @change="updateSelectedFromInput('scale', $event)" /></label>
            </section>
            <section v-if="selectedNode.type === 'CharacterController2D'" class="property-section">
              <h3>Character Controller</h3>
              <p class="controller-section-help">Hold these keys while Run Scene is active. Movement is applied to the parent CharacterBody2D.</p>
              <label class="property-row"><span>Speed (px/s)</span><input type="number" min="1" max="2000" step="10" :value="selectedNode.movementSpeed ?? 200" @change="updateMovementSpeed" /></label>
              <div v-for="binding in movementKeyBindings" :key="binding.field" class="movement-binding-row">
                <span>{{ binding.label }}</span>
                <button
                  type="button"
                  class="movement-key-button"
                  :class="{ capturing: capturingMovementKey === binding.field }"
                  :aria-label="`Set ${binding.label} key`"
                  @click.stop="startMovementKeyCapture(binding.field)"
                >
                  {{ capturingMovementKey === binding.field ? "Press a key…" : movementKeyLabel(binding.field) }}
                </button>
              </div>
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
      :wide="contextMenu.targetId !== null"
      @close="contextMenu = null"
      @select="handleSceneContextAction"
    />
    <ContextMenu
      v-if="viewportContextMenu"
      :x="viewportContextMenu.x"
      :y="viewportContextMenu.y"
      :items="viewportContextMenuItems"
      @close="viewportContextMenu = null"
      @select="handleViewportContextAction"
    />
    <NodePickerDialog
      :open="nodePickerScope !== null"
      :scope="nodePickerScope ?? 'root'"
      :catalog="NODE_CATALOG"
      :descriptions="NODE_DESCRIPTIONS"
      @close="closeNodePicker"
      @create="chooseNodeType"
    />
    <SpriteCutDialog
      :open="spriteCutDialogOpen"
      :asset="selectedAsset"
      :settings="selectedSpriteFrameSettings"
      @close="spriteCutDialogOpen = false"
      @apply="applySpriteCutSettings"
    />
    <ScriptEditorDialog
      :open="scriptEditorOpen"
      :node-name="editingScriptNodeName"
      :file-name="editingScriptFileName"
      :source="editingScriptSource"
      :generated-imports="generatedScriptImports"
      :animation-targets="animationScriptTargets"
      :saving="scriptSaving"
      @close="scriptEditorOpen = false"
      @save="saveNodeScript"
      @connect="connectAnimationScript"
      @disconnect="disconnectAnimationScript"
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
  display: inline-flex;
  width: 11px;
  height: 16px;
  align-items: center;
  justify-content: center;
  color: #81838f;
}

:deep(.tree-branch.expandable) {
  color: #b6b7c1;
  cursor: pointer;
}

:deep(.tree-node-icon) {
  color: #b4a1f3;
}

:deep(.tree-node-icon.camera) {
  color: #73b5e8;
}

:deep(.tree-node-label) {
  min-width: 0;
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

:deep(.tree-node-name-input) {
  min-width: 0;
  height: 19px;
  flex: 1;
  padding: 0 4px;
  border: 1px solid #8a75be;
  border-radius: 2px;
  outline: none;
  background: #1d1b25;
  color: #f0eafa;
  font: inherit;
}

:deep(.tree-script-indicator) {
  flex: 0 0 auto;
  padding: 1px 3px;
  border: 1px solid #62568a;
  border-radius: 3px;
  color: #c4b5fd;
  font-size: 7px;
  font-weight: 700;
}

.node-script-reference {
  display: flex;
  width: 100%;
  min-height: 28px;
  align-items: center;
  gap: 7px;
  margin-top: 6px;
  padding: 0 7px;
  border: 1px solid #403a50;
  border-radius: 4px;
  background: #2b2834;
  color: #c9c1db;
  font-size: 9px;
  text-align: left;
}

.node-script-reference strong {
  margin-left: auto;
  overflow: hidden;
  color: #ded8ef;
  font-weight: 500;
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
  gap: 3px;
  padding: 0 5px;
  border-bottom: 1px solid #34353c;
  background: #22232a;
}

.scene-tab-list {
  display: flex;
  min-width: 0;
  height: 31px;
  align-items: stretch;
  overflow-x: auto;
  scrollbar-width: thin;
}

.open-scene-tab {
  display: flex;
  min-width: 105px;
  max-width: 220px;
  height: 31px;
  align-items: center;
  border-bottom: 2px solid transparent;
  color: #b7b8c0;
}

.open-scene-tab.active {
  border-bottom-color: #858793;
  color: #e0e0e5;
}

.scene-tab-select {
  display: flex;
  min-width: 0;
  height: 100%;
  flex: 1;
  align-items: center;
  gap: 7px;
  padding: 0 7px;
  border: 0;
  background: transparent;
  color: inherit;
  font-size: 10px;
}

.scene-tab-select span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.scene-tab-select svg {
  color: #a897e1;
}

.scene-tab-close {
  display: grid;
  width: 22px;
  height: 100%;
  flex: 0 0 22px;
  place-items: center;
  border: 0;
  background: transparent;
  color: #96979f;
}

.scene-tab-close:hover:not(:disabled) {
  color: #f0a2a2;
}

.scene-tab-select:disabled,
.scene-tab-close:disabled,
.new-scene-tab:disabled {
  cursor: wait;
  opacity: 0.6;
}

.new-scene-tab {
  flex: 0 0 26px;
}

.viewport-toolbar {
  position: relative;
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

.grid-size-control {
  display: flex;
  align-items: center;
  gap: 5px;
  color: #bfc0c9;
  font-size: 9px;
}

.grid-size-control select {
  height: 23px;
  border: 1px solid #484a54;
  border-radius: 3px;
  background: #22232a;
  color: #d7d8df;
  font: inherit;
}

.view-menu-wrap {
  position: relative;
}

.view-menu-button {
  display: flex;
  height: 25px;
  align-items: center;
  gap: 5px;
  padding: 0 7px;
  border: 1px solid #484a54;
  border-radius: 3px;
  background: #303139;
  color: #d2d3da;
  font-size: 10px;
}

.view-menu-popover {
  position: absolute;
  z-index: 20;
  top: calc(100% + 5px);
  left: 0;
  display: grid;
  width: 150px;
  gap: 2px;
  padding: 5px;
  border: 1px solid #494a56;
  border-radius: 4px;
  background: #22232a;
  box-shadow: 0 8px 24px #0009;
}

.view-menu-popover button {
  min-height: 27px;
  padding: 0 7px;
  border: 0;
  border-radius: 3px;
  background: transparent;
  color: #dedee5;
  font-size: 10px;
  text-align: left;
}

.view-menu-popover button:hover {
  background: #373843;
}

.drag-help {
  overflow: hidden;
  color: #a6a8b2;
  font-size: 9px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.viewport-frame {
  position: relative;
  display: flex;
  min-height: 100px;
  flex: 1;
  overflow: hidden;
  background: #4c4c4c;
}

.viewport-zoom-hud {
  position: absolute;
  z-index: 3;
  top: 9px;
  left: 9px;
  display: flex;
  height: 28px;
  align-items: center;
  gap: 2px;
  padding: 2px 4px;
  border: 1px solid #30313a;
  border-radius: 4px;
  background: #22232ae8;
  box-shadow: 0 2px 8px #0005;
}

.viewport-zoom-hud button {
  display: grid;
  width: 24px;
  height: 22px;
  place-items: center;
  border: 0;
  border-radius: 3px;
  background: transparent;
  color: #d4d5dd;
}

.viewport-zoom-hud button:hover {
  background: #3a3b46;
  color: #fff;
}

.viewport-zoom-hud output {
  min-width: 39px;
  color: #e2e2e9;
  font-size: 10px;
  text-align: center;
}

.viewport-scrollbar {
  position: absolute;
  z-index: 3;
  margin: 0;
  accent-color: #7c87a0;
  opacity: 0.8;
}

.viewport-scrollbar.horizontal {
  right: 18px;
  bottom: 1px;
  left: 18px;
  width: auto;
  height: 13px;
}

.viewport-scrollbar.vertical {
  top: 15px;
  right: 1px;
  bottom: 17px;
  width: 13px;
  direction: rtl;
  writing-mode: vertical-lr;
}

.viewport-scrollbar:hover {
  opacity: 1;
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

.controller-section-help {
  margin: 0 0 7px;
  color: #90929e;
  font-size: 8px;
  line-height: 1.4;
}

.movement-binding-row {
  display: flex;
  min-height: 27px;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  color: #a0a2ad;
  font-size: 9px;
}

.movement-key-button {
  min-width: 62px;
  min-height: 22px;
  padding: 2px 6px;
  border: 1px solid #3c3d47;
  border-radius: 3px;
  background: #292a32;
  color: #dcdce2;
  text-align: center;
}

.movement-key-button.capturing {
  border-color: #9a84e6;
  color: #c0acf4;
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
