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
import {
  getPersistentStorageStatus,
  getProjectAsset,
  listProjectAssets,
  requestPersistentStorage,
  saveProjectAsset,
  subscribeToAssetChanges,
  type AssetMetadata,
} from "../engine/io/AssetLibrary";
import PanelResizeHandle from "../components/layout/PanelResizeHandle.vue";
import { NODE_CATALOG, NODE_COMPONENTS } from "./nodeCatalog.js";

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
}

interface EditorViewport {
  addImageAsset(id: string, blob: Blob, x: number, y: number): Promise<void>;
  clearImageAssets(): Promise<void>;
  setImageTransform(
    id: string,
    transform: { x?: number; y?: number; rotation?: number; scale?: number },
  ): void;
}

const nodes = ref<EditorNode[]>([]);
const emit = defineEmits(["feedback"]);
const gameViewport = ref<EditorViewport | null>(null);
const assetPicker = ref<HTMLInputElement | null>(null);
const assets = ref<AssetMetadata[]>([]);
const assetFilter = ref("");
const assetError = ref("");
const persistentStorage = ref<boolean | null>(null);
const storageStatusLoaded = ref(false);
const requestingPersistence = ref(false);
const leftDockWidth = ref(230);
const rightDockWidth = ref(245);
const selectedNodeId = ref<number | null>(null);
const sceneTab = ref<"scene" | "import">("scene");
const projectTab = ref<"files" | "history">("files");
const rightTab = ref<"inspector" | "settings">("inspector");
const bottomTab = ref<"output" | "debugger" | "audio">("output");
const activeMenu = ref<string | null>(null);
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
const selectedAsset = computed(
  () => assets.value.find((asset) => asset.id === selectedNode.value?.assetId) ?? null,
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

async function importAsset(event: Event): Promise<void> {
  const input = event.target;
  if (!(input instanceof HTMLInputElement)) return;
  const file = input.files?.[0];
  input.value = "";
  if (!file) return;
  try {
    if (!file.type.startsWith("image/") && !/\.(png|jpe?g|webp|gif|bmp|svg)$/i.test(file.name)) {
      throw new Error("The game viewport currently accepts image assets.");
    }
    const asset = await saveProjectAsset({
      blob: file,
      name: file.name,
      kind: "image",
      details: { source: "Game Engine import" },
    });
    await refreshAssets();
    log(`Imported ${asset.name} into the shared asset library.`);
  } catch (error) {
    assetError.value = error instanceof Error ? error.message : "Could not import this asset.";
    log(`Asset import failed: ${assetError.value}`);
  }
}

async function addAssetToScene(asset: AssetMetadata): Promise<void> {
  if (!asset.mimeType.startsWith("image/")) {
    log(`${asset.name} is stored in the library but is not an image that can be placed in the viewport.`);
    return;
  }
  try {
    const storedAsset = await getProjectAsset(asset.id);
    if (!storedAsset) throw new Error("This asset is no longer available in the library.");
    if (!storedAsset.mimeType.startsWith("image/")) {
      throw new Error("This library entry does not contain a supported image.");
    }
    const viewport = gameViewport.value;
    if (!viewport) throw new Error("The 2D viewport is not ready yet.");
    if (!nodes.value.length) createRoot("Node2D");
    const parent = selectedNode.value ?? nodes.value[0];
    const node: EditorNode = {
      id: nextNodeId++,
      name: asset.name.replace(/\.[^.]+$/, "") || "Sprite2D",
      type: "Sprite2D",
      parentId: parent.id,
      depth: parent.depth + 1,
      x: 1600,
      y: 1200,
      rotation: 0,
      scale: 1,
      assetId: asset.id,
    };
    await viewport.addImageAsset(String(node.id), storedAsset.blob, node.x, node.y);
    nodes.value.push(node);
    selectedNodeId.value = node.id;
    recordHistory(`Added ${asset.name} from the asset library`);
    log(`Added ${asset.name} to the 2D scene.`);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not add this asset to the scene.";
    assetError.value = message;
    log(`Could not add ${asset.name}: ${message}`);
  }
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

function createRoot(type: NodeType): void {
  if (nodes.value.length) return;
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
  };
  nodes.value = [node];
  selectedNodeId.value = node.id;
  nodePickerScope.value = null;
  nodeFilter.value = "";
  recordHistory(`Created ${type} root`);
  log(type === "Node2D" ? "Node2D root created. No Camera2D node was added." : `${type} root created.`);
}

function addNode(type: NodeType): void {
  if (!nodes.value.length) {
    createRoot(type);
    return;
  }
  const parent = selectedNode.value ?? nodes.value[0];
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
  };
  nodes.value.push(node);
  selectedNodeId.value = node.id;
  nodePickerScope.value = null;
  nodeFilter.value = "";
  recordHistory(`Added ${type} to ${parent.name}`);
  log(`${type} added to ${parent.name}.`);
}

function newScene(): void {
  void gameViewport.value?.clearImageAssets().catch((error: unknown) => {
    log(`Could not release scene images: ${error instanceof Error ? error.message : "unknown error"}`);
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

function chooseNodeType(type: string): void {
  if (nodePickerScope.value === "child" && nodes.value.length) addNode(type);
  else createRoot(type);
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
  if (selectedNode.value.assetId) {
    gameViewport.value?.setImageTransform(String(selectedNode.value.id), {
      x: selectedNode.value.x,
      y: selectedNode.value.y,
      rotation: selectedNode.value.rotation,
      scale: selectedNode.value.scale,
    });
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
          <div v-if="sceneTab === 'scene'" class="scene-panel-content">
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
              <component
                :is="NODE_COMPONENTS[node.type] ?? NODE_COMPONENTS.Node2D"
                v-for="node in visibleNodes"
                :key="node.id"
                :node="node"
                :selected="selectedNodeId === node.id"
                @select="selectedNodeId = $event"
              />
            </div>
          </div>
          <div v-else class="import-view">
            <strong>Import</strong>
            <p>Imported textures, audio, and other project resources will appear here.</p>
          </div>
        </section>

        <section class="dock-panel filesystem-panel">
          <header class="panel-tabs">
            <button type="button" :class="{ active: projectTab === 'files' }" @click="projectTab = 'files'"><FolderOpen :size="13" aria-hidden="true" />FileSystem</button>
            <button type="button" :class="{ active: projectTab === 'history' }" @click="projectTab = 'history'"><RotateCcw :size="13" aria-hidden="true" />History</button>
            <span class="panel-spacer"></span>
            <button type="button" title="Refresh shared assets" aria-label="Refresh shared assets" @click="refreshAssets"><RefreshCw :size="14" aria-hidden="true" /></button>
          </header>
          <div v-if="projectTab === 'files'" class="filesystem-content">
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
            <button
              v-for="asset in visibleAssets"
              :key="asset.id"
              type="button"
              class="asset-entry"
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
            <p v-if="!visibleAssets.length && !assetError" class="empty-files">
              {{ assets.length ? "No files match this filter." : "Import an image or create an asset in another workspace." }}
            </p>
          </div>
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
          <GameViewport
            ref="gameViewport"
            scene-type="empty"
            :show-toolbar="false"
            :paused="!isPlaying"
            :grid-visible="gridVisible"
            :grid-size="gridSize"
            :max-f-p-s="maxFPS"
            :zoom="viewportZoom"
            @update:zoom="viewportZoom = $event"
          />
        </div>
        <section class="bottom-dock">
          <header class="bottom-tabs">
            <button type="button" :class="{ active: bottomTab === 'output' }" @click="bottomTab = 'output'"><MessageSquare :size="13" aria-hidden="true" />Output</button>
            <button type="button" :class="{ active: bottomTab === 'debugger' }" @click="bottomTab = 'debugger'"><Bug :size="13" aria-hidden="true" />Debugger</button>
            <button type="button" :class="{ active: bottomTab === 'audio' }" @click="bottomTab = 'audio'"><Activity :size="13" aria-hidden="true" />Audio</button>
            <span class="panel-spacer"></span>
            <button v-if="bottomTab === 'output'" type="button" class="clear-output" @click="output = []"><Trash2 :size="13" aria-hidden="true" />Clear</button>
          </header>
          <div v-if="bottomTab === 'output'" class="output-lines" aria-live="polite">
            <p v-for="(line, index) in output" :key="`${index}-${line}`"><span>{{ String(index + 1).padStart(2, "0") }}</span>{{ line }}</p>
            <p v-if="!output.length" class="empty-files">Output is clear.</p>
          </div>
          <div v-else-if="bottomTab === 'debugger'" class="bottom-empty">Run the scene to inspect runtime state.</div>
          <div v-else class="bottom-empty">No audio buses are configured.</div>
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
            </section>
            <section class="property-section">
              <h3>Transform</h3>
              <label class="property-row"><span>Position X</span><input type="number" :value="selectedNode.x" @change="updateSelectedFromInput('x', $event)" /></label>
              <label class="property-row"><span>Position Y</span><input type="number" :value="selectedNode.y" @change="updateSelectedFromInput('y', $event)" /></label>
              <label class="property-row"><span>Rotation</span><input type="number" :value="selectedNode.rotation" @change="updateSelectedFromInput('rotation', $event)" /></label>
              <label class="property-row"><span>Scale</span><input type="number" min="0.01" step="0.1" :value="selectedNode.scale" @change="updateSelectedFromInput('scale', $event)" /></label>
            </section>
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

.bottom-dock {
  display: flex;
  height: 115px;
  flex: 0 0 115px;
  flex-direction: column;
  border-top: 1px solid #383941;
  background: #202127;
}

.bottom-tabs {
  min-height: 30px;
  gap: 13px;
  padding: 0 9px;
  border-bottom: 1px solid #34353e;
}

.bottom-tabs button {
  display: inline-flex;
  height: 29px;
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
