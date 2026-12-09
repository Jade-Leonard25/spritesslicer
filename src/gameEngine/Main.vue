<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from "vue";
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Box,
  Bug,
  ChevronDown,
  ChevronRight,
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
import FileSystemPanel from "../components/gameEngine/FileSystemPanel.vue";
import NodeInspector from "../components/gameEngine/NodeInspector.vue";
import SpriteNodeDock from "../components/workspaces/sprite/SpriteNodeDock.vue";
import Button from "../components/ui/Button.vue";
import Dialog from "../components/ui/Dialog.vue";
import Input from "../components/ui/Input.vue";
import {
  deleteProjectAsset,
  getProjectAsset,
  listProjectAssets,
  saveProjectAsset,
  subscribeToAssetChanges,
  type AssetMetadata,
} from "../engine/io/AssetLibrary";
import PanelResizeHandle from "../components/layout/PanelResizeHandle.vue";
import { NODE_CATALOG, NODE_COMPONENTS, NODE_DEFINITIONS } from "./nodeCatalog.js";
import { NODE_DESCRIPTIONS } from "./nodeDocumentation.js";
import { getGeneratedImports as getGeneratedImportsAction } from "./getGeneratedImports.js";
import { saveNodeScriptFile as saveNodeScriptFileAction } from "./saveNodeScriptFile.js";
import {
  syncNodeScript as syncNodeScriptAction,
  syncNodeScriptParents as syncNodeScriptParentsAction,
  syncProjectNodeImports as syncProjectNodeImportsAction,
} from "./syncNodeScript.js";
import { openNodeScript as openNodeScriptAction } from "./openNodeScript.js";
import { openScriptAsset as openScriptAssetAction } from "./openScriptAsset.js";
import { saveNodeScript as saveNodeScriptAction } from "./saveNodeScript.js";
import { connectAnimationScript as connectAnimationScriptAction } from "./connectAnimationScript.js";
import { disconnectAnimationScript as disconnectAnimationScriptAction } from "./disconnectAnimationScript.js";
import { cloneSceneNodes as cloneSceneNodesAction } from "./cloneSceneNodes.js";
import { sceneTabLabel as sceneTabLabelAction } from "./sceneTabLabel.js";
import { saveActiveTabSnapshot as saveActiveTabSnapshotAction } from "./saveActiveTabSnapshot.js";
import { newScene as newSceneAction } from "./newScene.js";
import { activateSceneTab as activateSceneTabAction } from "./activateSceneTab.js";
import { closeSceneTab as closeSceneTabAction } from "./closeSceneTab.js";
import { deleteAsset as deleteAssetAction } from "./deleteAsset.js";
import { isImageFile as isImageFileAction } from "./isImageFile.js";
import { storeImageFile as storeImageFileAction } from "./storeImageFile.js";
import { importDroppedFiles as importDroppedFilesAction } from "./importDroppedFiles.js";
import { importDroppedSprite as importDroppedSpriteAction } from "./importDroppedSprite.js";
import { placeAssetAtWorldPosition as placeAssetAtWorldPositionAction } from "./placeAssetAtWorldPosition.js";
import { placeDroppedFiles as placeDroppedFilesAction } from "./placeDroppedFiles.js";
import { placeDroppedAsset as placeDroppedAssetAction } from "./placeDroppedAsset.js";
import { assignDroppedAssetToNode as assignDroppedAssetToNodeAction } from "./assignDroppedAssetToNode.js";
import { assignDroppedAssetToSelectedSprite as assignDroppedAssetToSelectedSpriteAction } from "./assignDroppedAssetToSelectedSprite.js";
import { addAssetToScene as addAssetToSceneAction } from "./addAssetToScene.js";
import { assignImageToNode as assignImageToNodeAction } from "./assignImageToNode.js";
import { importImageForSelectedNode as importImageForSelectedNodeAction } from "./importImageForSelectedNode.js";
import { assignSelectedAsset as assignSelectedAssetAction } from "./assignSelectedAsset.js";
import { applySpriteCutSettings as applySpriteCutSettingsAction } from "./applySpriteCutSettings.js";
import { openSpriteCutDialog as openSpriteCutDialogAction } from "./openSpriteCutDialog.js";
import { updateAnimationFps as updateAnimationFpsAction } from "./updateAnimationFps.js";
import { updateAnimationPlaying as updateAnimationPlayingAction } from "./updateAnimationPlaying.js";
import { registerEditorNode as registerEditorNodeAction } from "./registerEditorNode.js";
import { ensureNodeRegistered as ensureNodeRegisteredAction } from "./ensureNodeRegistered.js";
import { createRoot as createRootAction } from "./createRoot.js";
import { addNode as addNodeAction } from "./addNode.js";
import { getNodeBranch as getNodeBranchAction } from "./getNodeBranch.js";
import { toggleNodeBranch as toggleNodeBranchAction } from "./toggleNodeBranch.js";
import { toggleSelectedBranch as toggleSelectedBranchAction } from "./toggleSelectedBranch.js";
import { pickChildSceneForSelectedNode as pickChildSceneForSelectedNodeAction } from "./pickChildSceneForSelectedNode.js";
import { copySelectedBranch as copySelectedBranchAction } from "./copySelectedBranch.js";
import { pasteNodeBranch as pasteNodeBranchAction } from "./pasteNodeBranch.js";
import { reparentNode as reparentNodeAction } from "./reparentNode.js";
import { duplicateSelectedNode as duplicateSelectedNodeAction } from "./duplicateSelectedNode.js";
import { deleteSelectedNode as deleteSelectedNodeAction } from "./deleteSelectedNode.js";
import { mountSceneNodes as mountSceneNodesAction } from "./mountSceneNodes.js";
import { replaceSceneNodes as replaceSceneNodesAction } from "./replaceSceneNodes.js";
import { restoreSceneFromScripts as restoreSceneFromScriptsAction } from "./restoreSceneFromScripts.js";
import { loadSceneBlob as loadSceneBlobAction } from "./loadSceneBlob.js";
import { openSceneInNewTab as openSceneInNewTabAction } from "./openSceneInNewTab.js";
import { openSceneFile as openSceneFileAction } from "./openSceneFile.js";
import { instantiateSceneBlob as instantiateSceneBlobAction } from "./instantiateSceneBlob.js";
import { instantiateSceneFile as instantiateSceneFileAction } from "./instantiateSceneFile.js";
import { createSceneBundle as createSceneBundleAction } from "./createSceneBundle.js";
import { downloadSceneBlob as downloadSceneBlobAction } from "./downloadSceneBlob.js";
import { getNodePath as getNodePathAction } from "./getNodePath.js";
import { copySelectedNodePath as copySelectedNodePathAction } from "./copySelectedNodePath.js";
import { openNodeDocumentation as openNodeDocumentationAction } from "./openNodeDocumentation.js";
import { saveNodeBranch as saveNodeBranchAction } from "./saveNodeBranch.js";
import { saveScene as saveSceneAction } from "./saveScene.js";
import { getSpriteFrameSettings } from "./getSpriteFrameSettings.js";
import { sortSceneTree as sortSceneTreeAction } from "./sortSceneTree.js";
import { bindAction } from "./bindAction.js";
import { logEditorMessage as logAction } from "./logEditorMessage.js";
import { refreshEditorAssets as refreshAssetsAction } from "./refreshEditorAssets.js";
import { recordEditorHistory as recordHistoryAction } from "./recordEditorHistory.js";
import { toggleNodePicker as openNodePickerAction } from "./toggleNodePicker.js";
import { closeNodePicker as closeNodePickerAction } from "./closeNodePicker.js";
import { openViewportContextMenu as openViewportContextMenuAction } from "./openViewportContextMenu.js";
import { handleViewportContextAction as handleViewportContextActionAction } from "./handleViewportContextAction.js";
import { openSceneContextMenu as openSceneContextMenuAction } from "./openSceneContextMenu.js";
import { openNodeContextMenu as openNodeContextMenuAction } from "./openNodeContextMenu.js";
import { handleSceneContextAction as handleSceneContextActionAction } from "./handleSceneContextAction.js";
import { chooseNodeType as chooseNodeTypeAction } from "./chooseNodeType.js";
import { updateSelectedNode as updateSelectedAction } from "./updateSelectedNode.js";
import { renameEditorNode as renameNodeAction } from "./renameEditorNode.js";
import { finishNodeRename as finishNodeRenameAction } from "./finishNodeRename.js";
import { selectEditorNode as selectEditorNodeAction } from "./selectEditorNode.js";
import { updateNodePosition as updateNodePositionAction } from "./updateNodePosition.js";
import { updateViewportAxis as updateViewportAxisAction } from "./updateViewportAxis.js";
import { resetViewport as resetViewportAction } from "./resetViewport.js";
import { updateNodeVisibility as updateNodeVisibilityAction } from "./updateNodeVisibility.js";
import { removeImageFromSelectedNode as removeImageFromSelectedNodeAction } from "./removeImageFromSelectedNode.js";
import { selectSpriteFrame as selectSpriteFrameAction } from "./selectSpriteFrame.js";
import { updateSelectedFromInput as updateSelectedFromInputAction } from "./updateSelectedFromInput.js";
import { startMovementKeyCapture as startMovementKeyCaptureAction } from "./startMovementKeyCapture.js";
import { captureMovementKey as captureMovementKeyAction } from "./captureMovementKey.js";
import { handleNodeShortcuts as handleNodeShortcutsAction } from "./handleNodeShortcuts.js";
import { updateMovementSpeed as updateMovementSpeedAction } from "./updateMovementSpeed.js";
import { movementKeyLabel as movementKeyLabelAction } from "./movementKeyLabel.js";
import { updateGridSize as updateGridSizeAction } from "./updateGridSize.js";
import { updateMaxFPS as updateMaxFPSAction } from "./updateMaxFPS.js";
import { togglePlay as togglePlayAction } from "./togglePlay.js";
import { toggleMenu as toggleMenuAction } from "./toggleMenu.js";
import { runMenuAction as runMenuActionAction } from "./runMenuAction.js";
import { getCurrentNodeId as getCurrentNodeIdAction } from "./getCurrentNodeId.js";
import { allocateNextNodeId as allocateNextNodeIdAction } from "./allocateNextNodeId.js";
import { setNextNodeId as setNextNodeIdAction } from "./setNextNodeId.js";
import { allocateNextSceneTabId as allocateNextSceneTabIdAction } from "./allocateNextSceneTabId.js";
import { getSelectedNode as getSelectedNodeAction } from "./getSelectedNode.js";
import { getSceneLabel as getSceneLabelAction } from "./getSceneLabel.js";
import { getSelectedNodeDefinition as getSelectedNodeDefinitionAction } from "./getSelectedNodeDefinition.js";
import { getSelectedAsset as getSelectedAssetAction } from "./getSelectedAsset.js";
import { isSelectedNodeSprite as isSelectedNodeSpriteAction } from "./isSelectedNodeSprite.js";
import { getEditingScriptNode as getEditingScriptNodeAction } from "./getEditingScriptNode.js";
import { getEditingScriptAsset as getEditingScriptAssetAction } from "./getEditingScriptAsset.js";
import { getEditingScriptNodeName as getEditingScriptNodeNameAction } from "./getEditingScriptNodeName.js";
import { getEditingScriptNodeType as getEditingScriptNodeTypeAction } from "./getEditingScriptNodeType.js";
import { getAnimationScriptTargets as getAnimationScriptTargetsAction } from "./getAnimationScriptTargets.js";
import { getGeneratedScriptImports as getGeneratedScriptImportsAction } from "./getGeneratedScriptImports.js";
import { getEditingScriptFileName as getEditingScriptFileNameAction } from "./getEditingScriptFileName.js";
import { getEditingScriptSource as getEditingScriptSourceAction } from "./getEditingScriptSource.js";
import { getMovementControllers as getMovementControllersAction } from "./getMovementControllers.js";
import { getSelectedSpriteFrameSettings as getSelectedSpriteFrameSettingsAction } from "./getSelectedSpriteFrameSettings.js";
import { getContextMenuItems as getContextMenuItemsAction } from "./getContextMenuItems.js";
import { getViewportContextMenuItems as getViewportContextMenuItemsAction } from "./getViewportContextMenuItems.js";
import { isSpriteAnimationPreviewing as isSpriteAnimationPreviewingAction } from "./isSpriteAnimationPreviewing.js";
import { getVisibleNodes as getVisibleNodesAction } from "./getVisibleNodes.js";
import { handleGridVisibility as handleGridVisibilityAction } from "./handleGridVisibility.js";
import { onEditorMounted as onEditorMountedAction } from "./onEditorMounted.js";
import { onEditorUnmounted as onEditorUnmountedAction } from "./onEditorUnmounted.js";
import {
  base64ToBlob,
  blobToBase64,
  defaultNodeScript,
  MAX_EMBEDDED_ASSET_BYTES,
  MAX_NODE_SCRIPT_BYTES,
  MAX_SCENE_FILE_BYTES,
  MAX_SCENE_NODES,
  MAX_SCENE_SCRIPT_BYTES,
  nodeScriptFileName,
  parseSceneFile,
  scriptSlug,
} from "./sceneFile.js";
import { createSceneGraph } from "./sceneGraph.js";
import type { SpriteFrameSettings } from "../engine/spriteFrames";
import type { MovementControllerConfig, ViewportTool } from "../engine/scenes/EmptyEditorScene";

type NodeType = string;

interface EditorNode {
  id: number;
  name: string;
  type: NodeType;
  parentId: number | null;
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

const pendingNodeRegistrations = new Map<number, Promise<boolean>>();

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
  setImagePreviewFrame(id: string, frame: number | null): void;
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

interface FileSystemPanelHandle {
  getSelectedFolderAssetLocation(fileName: string): {
    folderId: string;
    folderName: string;
    path: string;
    isRoot: boolean;
  };
  openProjectPicker(): void;
  openNewProjectDialog(): void;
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
const fileSystemPanel = ref<FileSystemPanelHandle | null>(null);
const scenePicker = ref<HTMLInputElement | null>(null);
const instantiateScenePicker = ref<HTMLInputElement | null>(null);
const spritePicker = ref<HTMLInputElement | null>(null);
const assets = ref<AssetMetadata[]>([]);
const assetError = ref("");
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
const nextNodeId = ref(1);
const nextSceneTabId = ref(2);

const computedActionContext: Record<string, unknown> = {
  nodes,
  assets,
  selectedNodeId,
  editingScriptNodeId,
  editingScriptAssetId,
  standaloneScriptSource,
  contextMenu,
  collapsedNodeIds,
  nodeBranchClipboard,
  nodeFilter,
  nodeDefinitions: NODE_DEFINITIONS,
  nodeScriptFileName,
};
const selectedNode = computed<EditorNode | null>(bindAction(getSelectedNodeAction, computedActionContext));
computedActionContext.selectedNode = selectedNode;
const sceneLabel = computed<string>(bindAction(getSceneLabelAction, computedActionContext));
computedActionContext.sceneLabel = sceneLabel;
const selectedNodeDefinition = computed(bindAction(getSelectedNodeDefinitionAction, computedActionContext));
computedActionContext.selectedNodeDefinition = selectedNodeDefinition;
const selectedAsset = computed<AssetMetadata | null>(bindAction(getSelectedAssetAction, computedActionContext));
computedActionContext.selectedAsset = selectedAsset;
const selectedNodeIsSprite = computed<boolean>(bindAction(isSelectedNodeSpriteAction, computedActionContext));
computedActionContext.selectedNodeIsSprite = selectedNodeIsSprite;
const editingScriptNode = computed<EditorNode | null>(bindAction(getEditingScriptNodeAction, computedActionContext));
computedActionContext.editingScriptNode = editingScriptNode;
const editingScriptAsset = computed<AssetMetadata | null>(bindAction(getEditingScriptAssetAction, computedActionContext));
computedActionContext.editingScriptAsset = editingScriptAsset;
const editingScriptNodeName = computed<string>(bindAction(getEditingScriptNodeNameAction, computedActionContext));
computedActionContext.editingScriptNodeName = editingScriptNodeName;
const editingScriptNodeType = computed<string>(bindAction(getEditingScriptNodeTypeAction, computedActionContext));
computedActionContext.editingScriptNodeType = editingScriptNodeType;
const scriptActionContext: Record<string, unknown> = {
  nodes,
  assets,
  assetError,
  selectedNodeId,
  editingScriptNodeId,
  editingScriptAssetId,
  standaloneScriptSource,
  scriptSaving,
  scriptEditorOpen,
  fileSystemPanel,
  editingScriptNode,
  editingScriptAsset,
  nodeScriptFileName,
  defaultNodeScript,
  scriptSlug,
  maxNodeScriptBytes: MAX_NODE_SCRIPT_BYTES,
  getProjectAsset,
  saveProjectAsset,
};
const getGeneratedImports = bindAction(getGeneratedImportsAction, scriptActionContext);
scriptActionContext.getGeneratedImports = getGeneratedImports;
const saveNodeScriptFile = bindAction(saveNodeScriptFileAction, scriptActionContext);
scriptActionContext.saveNodeScriptFile = saveNodeScriptFile;
const syncProjectNodeImports = bindAction(syncProjectNodeImportsAction, scriptActionContext);
scriptActionContext.syncProjectNodeImports = syncProjectNodeImports;
const syncNodeScript = bindAction(syncNodeScriptAction, scriptActionContext);
scriptActionContext.syncNodeScript = syncNodeScript;
const syncNodeScriptParents = bindAction(syncNodeScriptParentsAction, scriptActionContext);
scriptActionContext.syncNodeScriptParents = syncNodeScriptParents;
const openNodeScript = bindAction(openNodeScriptAction, scriptActionContext);
scriptActionContext.openNodeScript = openNodeScript;
const openScriptAsset = bindAction(openScriptAssetAction, scriptActionContext);
scriptActionContext.openScriptAsset = openScriptAsset;
const saveNodeScript = bindAction(saveNodeScriptAction, scriptActionContext);
const connectAnimationScript = bindAction(connectAnimationScriptAction, scriptActionContext);
const disconnectAnimationScript = bindAction(disconnectAnimationScriptAction, scriptActionContext);
computedActionContext.getGeneratedImports = getGeneratedImports;
const sceneIdContext = { nextNodeId, nextSceneTabId };
const currentNodeId = bindAction(getCurrentNodeIdAction, sceneIdContext);
const allocateNodeId = bindAction(allocateNextNodeIdAction, sceneIdContext);
const setNodeId = bindAction(setNextNodeIdAction, sceneIdContext);
const allocateSceneTabId = bindAction(allocateNextSceneTabIdAction, sceneIdContext);
const sceneTabActionContext: Record<string, unknown> = {
  nodes,
  sceneTabs,
  activeSceneTabId,
  sceneSwitching,
  selectedNodeId,
  gameViewport,
  syncProjectNodeImports,
  nodePickerScope,
  nodePlacementWorld,
  isPlaying,
  assetError,
  getNextSceneTabId: allocateSceneTabId,
};
const cloneSceneNodes = cloneSceneNodesAction;
sceneTabActionContext.cloneSceneNodes = cloneSceneNodes;
const sceneTabLabel = bindAction(sceneTabLabelAction, sceneTabActionContext);
sceneTabActionContext.sceneTabLabel = sceneTabLabel;
const saveActiveTabSnapshot = bindAction(saveActiveTabSnapshotAction, sceneTabActionContext);
sceneTabActionContext.saveActiveTabSnapshot = saveActiveTabSnapshot;
const newScene = bindAction(newSceneAction, sceneTabActionContext);
const activateSceneTab = bindAction(activateSceneTabAction, sceneTabActionContext);
sceneTabActionContext.activateSceneTab = activateSceneTab;
const closeSceneTab = bindAction(closeSceneTabAction, sceneTabActionContext);
const animationScriptTargets = computed<ScriptAnimationTarget[]>(
  bindAction(getAnimationScriptTargetsAction, computedActionContext),
);
const generatedScriptImports = computed<string>(
  bindAction(getGeneratedScriptImportsAction, computedActionContext),
);
const editingScriptFileName = computed<string>(
  bindAction(getEditingScriptFileNameAction, computedActionContext),
);
const editingScriptSource = computed<string>(
  bindAction(getEditingScriptSourceAction, computedActionContext),
);
const movementControllers = computed<MovementControllerConfig[]>(
  bindAction(getMovementControllersAction, computedActionContext),
);
const capturingMovementKey = ref<MovementKeyField | null>(null);
const selectedSpriteFrameSettings = computed<SpriteFrameSettings>(
  bindAction(getSelectedSpriteFrameSettingsAction, computedActionContext),
);
const contextMenuItems = computed(bindAction(getContextMenuItemsAction, computedActionContext));
const viewportContextMenuItems = computed(
  bindAction(getViewportContextMenuItemsAction, computedActionContext),
);
const spriteAnimationPreviewing = computed<boolean>(
  bindAction(isSpriteAnimationPreviewingAction, computedActionContext),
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

const visibleNodes = computed(bindAction(getVisibleNodesAction, computedActionContext));

const editorActionContext: Record<string, unknown> = {
  nodes,
  gameViewport,
  assetError,
  selectedNodeId,
  selectedNode,
  selectedNodeIsSprite,
  output,
  history,
  assets,
  fileSystemPanel,
  scenePicker,
  instantiateScenePicker,
  nodePickerScope,
  nodePlacementWorld,
  pendingInstantiationPosition,
  pendingInstantiationParentId,
  viewportContextMenu,
  contextMenu,
  snapToGrid,
  gridSize,
  renamingNodeId,
  viewportCenter,
  viewportZoom,
  capturingMovementKey,
  nodeBranchClipboard,
  movementKeyBindings,
  activeMenu,
  rightTab,
  bottomTab,
  gridVisible,
  isPlaying,
  maxFPS,
  listProjectAssets,
  getSpriteFrameSettings,
  newScene,
};
const sortSceneTree = bindAction(sortSceneTreeAction, nodes);
const log = bindAction(logAction, editorActionContext);
editorActionContext.log = log;
const refreshAssets = bindAction(refreshAssetsAction, editorActionContext);
editorActionContext.refreshAssets = refreshAssets;
const recordHistory = bindAction(recordHistoryAction, editorActionContext);
editorActionContext.recordHistory = recordHistory;
Object.assign(scriptActionContext, { refreshAssets, recordHistory, log });
Object.assign(sceneTabActionContext, { recordHistory, log });
const openNodePicker = bindAction(openNodePickerAction, editorActionContext);
editorActionContext.openNodePicker = openNodePicker;
const closeNodePicker = bindAction(closeNodePickerAction, editorActionContext);
editorActionContext.closeNodePicker = closeNodePicker;

const openViewportContextMenu = bindAction(openViewportContextMenuAction, editorActionContext);
const handleViewportContextAction = bindAction(handleViewportContextActionAction, editorActionContext);
const openSceneContextMenu = bindAction(openSceneContextMenuAction, editorActionContext);
const openNodeContextMenu = bindAction(openNodeContextMenuAction, editorActionContext);
const handleSceneContextAction = bindAction(handleSceneContextActionAction, editorActionContext);
const chooseNodeType = bindAction(chooseNodeTypeAction, editorActionContext);
const updateSelected = bindAction(updateSelectedAction, editorActionContext);
const renameNode = bindAction(renameNodeAction, editorActionContext);
const finishNodeRename = bindAction(finishNodeRenameAction, editorActionContext);
const selectEditorNode = bindAction(selectEditorNodeAction, editorActionContext);
const updateNodePosition = bindAction(updateNodePositionAction, editorActionContext);
const updateViewportAxis = bindAction(updateViewportAxisAction, editorActionContext);
const resetViewport = bindAction(resetViewportAction, editorActionContext);
const updateNodeVisibility = bindAction(updateNodeVisibilityAction, editorActionContext);
const removeImageFromSelectedNode = bindAction(removeImageFromSelectedNodeAction, editorActionContext);
const selectSpriteFrame = bindAction(selectSpriteFrameAction, editorActionContext);
const updateSelectedFromInput = bindAction(updateSelectedFromInputAction, editorActionContext);
const startMovementKeyCapture = bindAction(startMovementKeyCaptureAction, editorActionContext);
const captureMovementKey = bindAction(captureMovementKeyAction, editorActionContext);
const handleNodeShortcuts = bindAction(handleNodeShortcutsAction, editorActionContext);
const updateMovementSpeed = bindAction(updateMovementSpeedAction, editorActionContext);
const movementKeyLabel = bindAction(movementKeyLabelAction, editorActionContext);
const updateGridSize = bindAction(updateGridSizeAction, editorActionContext);
const updateMaxFPS = bindAction(updateMaxFPSAction, editorActionContext);
const togglePlay = bindAction(togglePlayAction, editorActionContext);
const toggleMenu = bindAction(toggleMenuAction, editorActionContext);
const runMenuAction = bindAction(runMenuActionAction, editorActionContext);
Object.assign(editorActionContext, {
  openViewportContextMenu,
  handleViewportContextAction,
  openSceneContextMenu,
  openNodeContextMenu,
  handleSceneContextAction,
  chooseNodeType,
  updateSelected,
  renameNode,
  finishNodeRename,
  selectEditorNode,
  updateNodePosition,
  updateViewportAxis,
  resetViewport,
  updateNodeVisibility,
  removeImageFromSelectedNode,
  selectSpriteFrame,
  updateSelectedFromInput,
  startMovementKeyCapture,
  captureMovementKey,
  handleNodeShortcuts,
  updateMovementSpeed,
  movementKeyLabel,
  updateGridSize,
  updateMaxFPS,
  togglePlay,
  toggleMenu,
  runMenuAction,
});

const sceneIoContext: Record<string, unknown> = {
  nodes,
  nodeDefinitions: NODE_DEFINITIONS,
  gameViewport,
  assetError,
  selectedNodeId,
  selectedNode,
  isPlaying,
  sceneSwitching,
  pendingNodeRegistrations,
  pendingInstantiationPosition,
  pendingInstantiationParentId,
  activeSceneTabId,
  sceneLabel,
  assets,
  fileSystemPanel,
  movementControllers,
  maxSceneFileBytes: MAX_SCENE_FILE_BYTES,
  maxSceneNodes: MAX_SCENE_NODES,
  maxSceneScriptBytes: MAX_SCENE_SCRIPT_BYTES,
  parseSceneFile,
  base64ToBlob,
  blobToBase64,
  getProjectAsset,
  saveProjectAsset,
  deleteProjectAsset,
  refreshAssets,
  getSpriteFrameSettings,
  saveNodeScriptFile,
  syncProjectNodeImports,
  syncNodeScript,
  syncNodeScriptParents,
  currentNextNodeId: currentNodeId,
  nextNodeId: allocateNodeId,
  setNextNodeId: setNodeId,
  sortSceneTree,
  recordHistory,
  log,
  newScene,
  closeSceneTab,
  saveActiveTabSnapshot,
};
const mountSceneNodes = bindAction(mountSceneNodesAction, sceneIoContext);
sceneIoContext.mountSceneNodes = mountSceneNodes;
const replaceSceneNodes = bindAction(replaceSceneNodesAction, sceneIoContext);
sceneIoContext.replaceSceneNodes = replaceSceneNodes;
sceneTabActionContext.replaceSceneNodes = replaceSceneNodes;
const restoreSceneFromScripts = bindAction(restoreSceneFromScriptsAction, sceneIoContext);
async function openProjectFolderScene(folderId: string): Promise<void> {
  try {
    await restoreSceneFromScripts(folderId);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not open this project scene.";
    assetError.value = message;
    log(`Project scene open failed: ${message}`);
  }
}
const loadSceneBlob = bindAction(loadSceneBlobAction, sceneIoContext);
sceneIoContext.loadSceneBlob = loadSceneBlob;
const openSceneInNewTab = bindAction(openSceneInNewTabAction, sceneIoContext);
sceneIoContext.openSceneInNewTab = openSceneInNewTab;
const openSceneFile = bindAction(openSceneFileAction, sceneIoContext);
sceneIoContext.openSceneFile = openSceneFile;
const instantiateSceneBlob = bindAction(instantiateSceneBlobAction, sceneIoContext);
sceneIoContext.instantiateSceneBlob = instantiateSceneBlob;
const instantiateSceneFile = bindAction(instantiateSceneFileAction, sceneIoContext);
sceneIoContext.instantiateSceneFile = instantiateSceneFile;
const createSceneBundle = bindAction(createSceneBundleAction, sceneIoContext);
sceneIoContext.createSceneBundle = createSceneBundle;
const downloadSceneBlob = downloadSceneBlobAction;
sceneIoContext.downloadSceneBlob = downloadSceneBlob;
const getNodePath = bindAction(getNodePathAction, sceneIoContext);
sceneIoContext.getNodePath = getNodePath;
const copySelectedNodePath = bindAction(copySelectedNodePathAction, sceneIoContext);
sceneIoContext.copySelectedNodePath = copySelectedNodePath;
const openNodeDocumentation = bindAction(openNodeDocumentationAction, sceneIoContext);
sceneIoContext.openNodeDocumentation = openNodeDocumentation;
const saveNodeBranch = bindAction(saveNodeBranchAction, sceneIoContext);
sceneIoContext.saveNodeBranch = saveNodeBranch;
const saveScene = bindAction(saveSceneAction, sceneIoContext);
sceneIoContext.saveScene = saveScene;

const nodeActionContext: Record<string, unknown> = {
  nodes,
  gameViewport,
  assetError,
  log,
  pendingNodeRegistrations,
  selectedNodeId,
  selectedNode,
  nodePickerScope,
  nodeFilter,
  nodeBranchClipboard,
  collapsedNodeIds,
  pendingInstantiationPosition,
  pendingInstantiationParentId,
  instantiateScenePicker,
  assets,
  recordHistory,
  getSpriteFrameSettings,
  saveNodeScriptFile,
  syncNodeScript,
  syncNodeScriptParents,
  syncProjectNodeImports,
  defaultNodeScript,
  mountSceneNodes,
  sortSceneTree,
  deleteProjectAsset,
  refreshAssets,
  createSceneGraph,
  currentNextNodeId: currentNodeId,
  nextNodeId: allocateNodeId,
  setNextNodeId: setNodeId,
};
const registerEditorNode = bindAction(registerEditorNodeAction, nodeActionContext);
nodeActionContext.registerEditorNode = registerEditorNode;
sceneIoContext.registerEditorNode = registerEditorNode;
const ensureNodeRegistered = bindAction(ensureNodeRegisteredAction, nodeActionContext);
nodeActionContext.ensureNodeRegistered = ensureNodeRegistered;
const createRoot = bindAction(createRootAction, nodeActionContext);
nodeActionContext.createRoot = createRoot;
const addNode = bindAction(addNodeAction, nodeActionContext);
nodeActionContext.addNode = addNode;
Object.assign(editorActionContext, { registerEditorNode, ensureNodeRegistered, createRoot, addNode });

const assetActionContext: Record<string, unknown> = {
  nodes,
  assets,
  selectedNode,
  selectedNodeId,
  selectedNodeIsSprite,
  assetError,
  gameViewport,
  editingScriptAssetId,
  editingScriptNodeId,
  scriptEditorOpen,
  spriteCutDialogOpen,
  getProjectAsset,
  saveProjectAsset,
  deleteProjectAsset,
  refreshAssets,
  getSpriteFrameSettings,
  recordHistory,
  log,
  nextNodeId: allocateNodeId,
  createRoot,
  ensureNodeRegistered,
  saveNodeScriptFile,
  syncNodeScript,
  syncNodeScriptParents,
  syncProjectNodeImports,
  openScriptAsset,
  openSceneInNewTab,
};
const deleteAsset = bindAction(deleteAssetAction, assetActionContext);
async function deleteAssetsFromProject(assetsToDelete: AssetMetadata[]): Promise<string[]> {
  const failures: string[] = [];
  for (const asset of assetsToDelete) {
    assetError.value = "";
    await deleteAsset(asset);
    if (assetError.value) failures.push(`${asset.name}: ${assetError.value}`);
  }
  assetError.value = failures.length
    ? `Some files could not be deleted: ${failures.join("; ")}`
    : "";
  return failures;
}
const isImageFile = isImageFileAction;
assetActionContext.isImageFile = isImageFile;
const storeImageFile = bindAction(storeImageFileAction, assetActionContext);
assetActionContext.storeImageFile = storeImageFile;
const importDroppedFiles = bindAction(importDroppedFilesAction, assetActionContext);
const importDroppedSprite = bindAction(importDroppedSpriteAction, assetActionContext);
const placeAssetAtWorldPosition = bindAction(placeAssetAtWorldPositionAction, assetActionContext);
assetActionContext.placeAssetAtWorldPosition = placeAssetAtWorldPosition;
const placeDroppedFiles = bindAction(placeDroppedFilesAction, assetActionContext);
const placeDroppedAsset = bindAction(placeDroppedAssetAction, assetActionContext);
const assignDroppedAssetToNode = bindAction(assignDroppedAssetToNodeAction, assetActionContext);
const assignDroppedAssetToSelectedSprite = bindAction(assignDroppedAssetToSelectedSpriteAction, assetActionContext);
const addAssetToScene = bindAction(addAssetToSceneAction, assetActionContext);
const assignImageToNode = bindAction(assignImageToNodeAction, assetActionContext);
assetActionContext.assignImageToNode = assignImageToNode;
const importImageForSelectedNode = bindAction(importImageForSelectedNodeAction, assetActionContext);
const assignSelectedAsset = bindAction(assignSelectedAssetAction, assetActionContext);
const applySpriteCutSettings = bindAction(applySpriteCutSettingsAction, assetActionContext);
const openSpriteCutDialog = bindAction(openSpriteCutDialogAction, assetActionContext);
const updateAnimationFps = bindAction(updateAnimationFpsAction, assetActionContext);
const updateAnimationPlaying = bindAction(updateAnimationPlayingAction, assetActionContext);
Object.assign(assetActionContext, {
  deleteAsset,
  isImageFile,
  storeImageFile,
  importDroppedFiles,
  importDroppedSprite,
  placeAssetAtWorldPosition,
  placeDroppedFiles,
  placeDroppedAsset,
  assignDroppedAssetToNode,
  assignDroppedAssetToSelectedSprite,
  addAssetToScene,
  assignImageToNode,
  importImageForSelectedNode,
  assignSelectedAsset,
  applySpriteCutSettings,
  openSpriteCutDialog,
  updateAnimationFps,
  updateAnimationPlaying,
});
Object.assign(nodeActionContext, assetActionContext);
const getNodeBranch = bindAction(getNodeBranchAction, nodeActionContext);
nodeActionContext.getNodeBranch = getNodeBranch;
nodeActionContext.cloneSceneNodes = cloneSceneNodes;
const toggleNodeBranch = bindAction(toggleNodeBranchAction, nodeActionContext);
nodeActionContext.toggleNodeBranch = toggleNodeBranch;
const toggleSelectedBranch = bindAction(toggleSelectedBranchAction, nodeActionContext);
const pickChildSceneForSelectedNode = bindAction(pickChildSceneForSelectedNodeAction, nodeActionContext);
const copySelectedBranch = bindAction(copySelectedBranchAction, nodeActionContext);
const pasteNodeBranch = bindAction(pasteNodeBranchAction, nodeActionContext);
const reparentNode = bindAction(reparentNodeAction, nodeActionContext);
const duplicateSelectedNode = bindAction(duplicateSelectedNodeAction, nodeActionContext);
const deleteSelectedNode = bindAction(deleteSelectedNodeAction, nodeActionContext);
nodeActionContext.deleteSelectedNode = deleteSelectedNode;
assetActionContext.deleteSelectedNode = deleteSelectedNode;
Object.assign(
  editorActionContext,
  scriptActionContext,
  sceneTabActionContext,
  sceneIoContext,
  nodeActionContext,
  assetActionContext,
);

const lifecycleContext: Record<string, unknown> = {
  log,
  refreshAssets,
  subscribeToAssetChanges,
  restoreSceneFromScripts,
  assetError,
  capturingMovementKey,
  captureMovementKey,
  handleNodeShortcuts,
  unsubscribeAssets: null,
};
function setSpriteAnimationPreview(nodeId: number | null, frame: number | null): void {
  if (nodeId === null) return;
  const node = selectedNode.value;
  if (
    frame !== null &&
    (bottomTab.value !== "animation" ||
      node?.id !== nodeId ||
      !node.assetId ||
      !selectedNodeIsSprite.value ||
      selectedAsset.value?.id !== node.assetId)
  ) {
    return;
  }
  gameViewport.value?.setImagePreviewFrame(String(nodeId), frame);
}

watch(selectedNodeId, (nodeId, previousNodeId) => {
  if (previousNodeId !== null) {
    gameViewport.value?.setImagePreviewFrame(String(previousNodeId), null);
  }
  if (nodeId !== null) gameViewport.value?.setImagePreviewFrame(String(nodeId), null);
});
watch(bottomTab, (tab, previousTab) => {
  if (previousTab === "animation" && tab !== "animation" && selectedNodeId.value !== null) {
    gameViewport.value?.setImagePreviewFrame(String(selectedNodeId.value), null);
  }
});
watch(gridVisible, bindAction(handleGridVisibilityAction, lifecycleContext));
let nodeSnapshotSaveTimer: ReturnType<typeof setTimeout> | null = null;
let nodeSnapshotSaveQueue = Promise.resolve();
watch(nodes, () => {
  if (nodeSnapshotSaveTimer !== null) clearTimeout(nodeSnapshotSaveTimer);
  nodeSnapshotSaveTimer = setTimeout(() => {
    nodeSnapshotSaveTimer = null;
    nodeSnapshotSaveQueue = nodeSnapshotSaveQueue
      .then(async () => {
        for (const node of nodes.value) {
          if (!node.scriptAssetId || node.scriptSource === undefined) continue;
          await saveNodeScriptFile(node, node.scriptSource);
        }
      })
      .catch((error: unknown) => {
        const message = error instanceof Error ? error.message : "Could not save scene node state.";
        assetError.value = message;
        log(`Scene node autosave failed: ${message}`);
      });
  }, 300);
}, { deep: true });
onMounted(bindAction(onEditorMountedAction, lifecycleContext));
onUnmounted(() => {
  if (nodeSnapshotSaveTimer !== null) clearTimeout(nodeSnapshotSaveTimer);
  bindAction(onEditorUnmountedAction, lifecycleContext)();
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
              <button type="button" @click="runMenuAction('new-project')"><FilePlus2 :size="14" aria-hidden="true" />New Project…</button>
              <button type="button" @click="runMenuAction('open-project')"><FolderOpen :size="14" aria-hidden="true" />Open Project…</button>
              <hr />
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
              <button
                type="button"
                :title="nodes.length ? 'Add a child node' : 'Add a root node'"
                :aria-label="nodes.length ? 'Add a child node' : 'Add a root node'"
                @click="openNodePicker(nodes.length ? 'child' : 'root')"
              ><Plus :size="14" aria-hidden="true" /></button>
              <button type="button" title="Instance a scene" aria-label="Instance a scene" disabled><FilePlus2 :size="14" aria-hidden="true" /></button>
              <input v-model="nodeFilter" aria-label="Filter nodes" placeholder="Filter Nodes" />
              <button type="button" title="Search nodes" aria-label="Search nodes"><Search :size="14" aria-hidden="true" /></button>
            </div>

            <template v-if="!nodes.length">
              <p class="empty-scene-hint">Add a root node with the + button to start your scene.</p>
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
                  :has-children="node.hasChildren"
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

        <FileSystemPanel
          ref="fileSystemPanel"
          :assets="assets"
          :history="history"
          :error="assetError"
          :refresh-assets="refreshAssets"
          :delete-assets="deleteAssetsFromProject"
          :record-history="recordHistory"
          :log="log"
          @update:error="assetError = $event"
          @select-asset="addAssetToScene"
          @delete-asset="deleteAsset"
          @open-script-asset="openScriptAsset"
          @open-project-folder="openProjectFolderScene"
          @files-dropped="importDroppedFiles"
        />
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
            <button type="button" aria-label="Zoom out" title="Zoom out" @click="viewportZoom = Math.max(0.1, Number((viewportZoom - 0.1).toFixed(1))); gameViewport?.setZoom(viewportZoom)"><ZoomOut :size="13" aria-hidden="true" /></button>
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
          side="bottom"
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
            @preview-frame="setSpriteAnimationPreview"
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

        <NodeInspector
          v-if="rightTab === 'inspector'"
          :node="selectedNode"
          :node-methods="selectedNodeDefinition?.methods ?? []"
          :selected-asset="selectedAsset"
          :assets="assets"
          :script-file-name="selectedNode ? nodeScriptFileName(selectedNode) : ''"
          :asset-error="assetError"
          :capturing-movement-key="capturingMovementKey"
          :movement-key-bindings="movementKeyBindings"
          @update-selected-from-input="updateSelectedFromInput"
          @update-visibility="updateNodeVisibility"
          @add-child="openNodePicker('child')"
          @duplicate="duplicateSelectedNode"
          @delete="deleteSelectedNode"
          @open-script="openNodeScript(selectedNode)"
          @update-movement-speed="updateMovementSpeed"
          @start-movement-key-capture="startMovementKeyCapture"
          @import-dropped-sprite="importDroppedSprite"
          @assign-dropped-asset="assignDroppedAssetToSelectedSprite"
          @open-sprite-picker="spritePicker?.click()"
          @remove-image="removeImageFromSelectedNode"
          @assign-selected-asset="assignSelectedAsset"
          @open-sprite-cut="openSpriteCutDialog"
          @update-animation-fps="updateAnimationFps"
          @update-animation-playing="updateAnimationPlaying"
        />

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
      :node-type="editingScriptNodeType"
      :file-name="editingScriptFileName"
      :source="editingScriptSource"
      :generated-imports="generatedScriptImports"
      :animation-targets="animationScriptTargets"
      :saving="scriptSaving"
      :save-error="assetError"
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

.empty-scene-hint {
  margin: 14px 9px;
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

.empty-files {
  margin: 8px 9px;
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

.settings-content {
  min-height: 0;
  flex: 1;
  overflow: auto;
}

.settings-section {
  padding: 9px 9px 10px;
  border-bottom: 1px solid #34353e;
}

.settings-section h3 {
  margin: 0 0 8px;
  color: #bfc0c9;
  font-size: 9px;
  font-weight: 650;
  letter-spacing: 0.55px;
  text-transform: uppercase;
}

.setting-row {
  display: flex;
  min-height: 27px;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  color: #a0a2ad;
  font-size: 9px;
}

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
