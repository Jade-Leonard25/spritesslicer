<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from "vue";
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  ChevronRight,
  Code2,
  FilePlus2,
  FileText,
  FolderOpen,
  Grid2X2,
  Image,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Star,
  Trash2,
} from "@lucide/vue";
import Button from "../ui/Button.vue";
import ContextMenu from "../ContextMenu.vue";
import Dialog from "../ui/Dialog.vue";
import Drag from "../Drag.vue";
import Input from "../ui/Input.vue";
import {
  deleteProjectAsset,
  saveProjectAsset,
  type AssetKind,
  type AssetMetadata,
} from "../../engine/io/AssetLibrary";

interface ProjectFolder {
  id: string;
  name: string;
  parentId: string | null;
}

interface FileDropPayload {
  files: File[];
  clientX: number;
  clientY: number;
}

interface FolderAssetLocation {
  folderId: string;
  folderName: string;
  path: string;
  isRoot: boolean;
}

const PROJECT_FOLDERS_KEY = "frameslice.projectFolders";
const ASSETS_FOLDER_ID = "root-assets";
const LEGACY_STORAGE_FOLDER_ID = "root-2g";

const props = defineProps<{
  assets: AssetMetadata[];
  history: string[];
  error: string;
  refreshAssets: () => Promise<void>;
  recordHistory: (message: string) => void;
  log: (message: string) => void;
}>();

const emit = defineEmits<{
  (event: "update:error", message: string): void;
  (event: "select-asset", asset: AssetMetadata): void;
  (event: "delete-asset", asset: AssetMetadata): void;
  (event: "open-script-asset", asset: AssetMetadata): void;
  (event: "files-dropped", payload: FileDropPayload): void;
}>();

const projectFolderPicker = ref<HTMLInputElement | null>(null);
const projectFolders = ref<ProjectFolder[]>([]);
const selectedFolderId = ref<string | null>(ASSETS_FOLDER_ID);
const collapsedProjectFolderIds = ref(new Set<string>());
const filesystemContextMenu = ref<{ x: number; y: number; folderId: string | null } | null>(null);
const fileCreationDialog = ref<"folder" | "script" | "rename" | "project" | null>(null);
const fileCreationName = ref("");
const fileCreationError = ref("");
const folderRenameId = ref<string | null>(null);
const folderDeleteId = ref<string | null>(null);
const folderDeleteError = ref("");
const assetFilter = ref("");
const projectTab = ref<"files" | "history">("files");

const filesystemContextMenuItems = computed(() => {
  const items = [
    { label: "Create Folder", action: "create-folder", icon: FolderOpen },
    { label: "Create Script", action: "create-script", icon: FilePlus2 },
  ];
  const folderId = filesystemContextMenu.value?.folderId;
  if (folderId && folderId !== ASSETS_FOLDER_ID) {
    items.push(
      { label: "Rename", action: "rename-folder", icon: Pencil },
      { label: "Delete", action: "delete-folder", icon: Trash2 },
    );
  }
  return items;
});

const visibleAssets = computed(() => {
  const search = assetFilter.value.trim().toLowerCase();
  return props.assets.filter((asset) => {
    const storedFolderId = asset.details.folderId;
    const folderId =
      !storedFolderId ||
      storedFolderId === LEGACY_STORAGE_FOLDER_ID ||
      !projectFolders.value.some((folder) => folder.id === String(storedFolderId))
        ? ASSETS_FOLDER_ID
        : String(storedFolderId);
    return (
      `${asset.name} ${asset.kind} ${asset.details.source ?? ""}`.toLowerCase().includes(search) &&
      folderId === String(selectedFolderId.value ?? "")
    );
  });
});

const projectFolderTree = computed(() => {
  const childrenByParent = new Map<string, ProjectFolder[]>();
  for (const folder of projectFolders.value) {
    const siblings = childrenByParent.get(folder.parentId ?? ASSETS_FOLDER_ID) ?? [];
    siblings.push(folder);
    childrenByParent.set(folder.parentId ?? ASSETS_FOLDER_ID, siblings);
  }
  const result: Array<ProjectFolder & {
    depth: number;
    hasChildren: boolean;
    isLast: boolean;
    guides: boolean[];
  }> = [];
  const visited = new Set<string>();
  const visit = (parentId: string, depth: number, guides: boolean[]): void => {
    const siblings = childrenByParent.get(parentId) ?? [];
    siblings.forEach((folder, index) => {
      if (visited.has(folder.id)) return;
      visited.add(folder.id);
      const children = childrenByParent.get(folder.id) ?? [];
      const isLast = index === siblings.length - 1;
      result.push({ ...folder, depth, hasChildren: children.length > 0, isLast, guides });
      if (!collapsedProjectFolderIds.value.has(folder.id)) {
        visit(folder.id, depth + 1, [...guides, !isLast]);
      }
    });
  };
  if (!collapsedProjectFolderIds.value.has(ASSETS_FOLDER_ID)) {
    visit(ASSETS_FOLDER_ID, 1, []);
  }
  return result;
});

const folderPendingDelete = computed(
  () => projectFolders.value.find((folder) => folder.id === folderDeleteId.value) ?? null,
);
const folderDeleteContents = computed(() => {
  const folderId = folderDeleteId.value;
  if (!folderId) return { childFolders: 0, assets: 0 };
  return {
    childFolders: projectFolders.value.filter((folder) => folder.parentId === folderId).length,
    assets: props.assets.filter((asset) => String(asset.details.folderId ?? "") === folderId).length,
  };
});
const folderDeleteBlockedMessage = computed(() => {
  const { childFolders, assets: folderAssets } = folderDeleteContents.value;
  if (!childFolders && !folderAssets) return "";
  const contents = [
    childFolders ? `${childFolders} child folder${childFolders === 1 ? "" : "s"}` : "",
    folderAssets ? `${folderAssets} asset${folderAssets === 1 ? "" : "s"}` : "",
  ].filter(Boolean);
  return `This folder contains ${contents.join(" and ")}. Move or remove its contents before deleting it.`;
});
const currentProjectFolderPath = computed(() => getProjectFolderPath(selectedFolderId.value));

function getProjectFolderPath(folderId: string | null): string {
  const path: string[] = [];
  const visited = new Set<string>();
  let currentId = folderId;
  while (currentId && !visited.has(currentId)) {
    visited.add(currentId);
    if (currentId === ASSETS_FOLDER_ID) {
      path.unshift("Assets");
      break;
    }
    const folder = projectFolders.value.find((item) => item.id === currentId);
    if (!folder) break;
    path.unshift(folder.name);
    currentId = folder.parentId;
  }
  return `res://${path.length ? `${path.join("/")}/` : ""}`;
}

function getSelectedFolderAssetLocation(fileName: string): FolderAssetLocation {
  const folderId = selectedFolderId.value ?? ASSETS_FOLDER_ID;
  const folderName = projectFolders.value.find((folder) => folder.id === folderId)?.name ?? "Assets";
  return {
    folderId,
    folderName,
    path: `${getProjectFolderPath(folderId)}${fileName}`,
    isRoot: folderId === ASSETS_FOLDER_ID,
  };
}

function setError(message: string): void {
  emit("update:error", message);
}

function openProjectPicker(): void {
  projectFolderPicker.value?.click();
}

function openNewProjectDialog(): void {
  openFileCreationDialog("project");
}

defineExpose({ getSelectedFolderAssetLocation, openProjectPicker, openNewProjectDialog });

function loadProjectFolders(): void {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(PROJECT_FOLDERS_KEY) || "[]");
    const folders: ProjectFolder[] = [];
    const seenIds = new Set<string>();
    if (Array.isArray(stored)) {
      for (const value of stored) {
        if (
          !value ||
          typeof value.id !== "string" ||
          !value.id.trim() ||
          typeof value.name !== "string" ||
          !value.name.trim() ||
          (value.parentId !== undefined && value.parentId !== null && typeof value.parentId !== "string") ||
          seenIds.has(value.id)
        ) {
          continue;
        }
        seenIds.add(value.id);
        folders.push({
          id: value.id,
          name: value.name.trim(),
          parentId: typeof value.parentId === "string" ? value.parentId : null,
        });
      }
    }
    const duplicateAssetsIds = new Set(
      folders
        .filter((folder) =>
          folder.id !== ASSETS_FOLDER_ID &&
          folder.name.trim().toLowerCase() === "assets" &&
          (folder.parentId === null ||
            folder.parentId === ASSETS_FOLDER_ID ||
            folder.parentId === LEGACY_STORAGE_FOLDER_ID),
        )
        .map((folder) => folder.id),
    );
    const retainedFolders = folders.filter((folder) =>
      folder.id !== ASSETS_FOLDER_ID &&
      folder.id !== LEGACY_STORAGE_FOLDER_ID &&
      !duplicateAssetsIds.has(folder.id),
    );
    const retainedIds = new Set(retainedFolders.map((folder) => folder.id));
    const normalizedFolders = retainedFolders.map((folder) => {
      const parentId = folder.parentId;
      return {
        ...folder,
        parentId:
          parentId === null ||
          parentId === LEGACY_STORAGE_FOLDER_ID ||
          duplicateAssetsIds.has(parentId) ||
          (parentId !== ASSETS_FOLDER_ID && !retainedIds.has(parentId))
            ? ASSETS_FOLDER_ID
            : parentId,
      };
    });
    const parentById = new Map(normalizedFolders.map((folder) => [folder.id, folder.parentId]));
    const cyclicIds = new Set<string>();
    for (const folder of normalizedFolders) {
      const path: string[] = [];
      const pathIndices = new Map<string, number>();
      let currentId: string | null = folder.id;
      while (currentId && currentId !== ASSETS_FOLDER_ID) {
        const cycleStart = pathIndices.get(currentId);
        if (cycleStart !== undefined) {
          for (const id of path.slice(cycleStart)) cyclicIds.add(id);
          break;
        }
        pathIndices.set(currentId, path.length);
        path.push(currentId);
        currentId = parentById.get(currentId) ?? null;
      }
    }
    projectFolders.value = normalizedFolders.map((folder) =>
      cyclicIds.has(folder.id) ? { ...folder, parentId: ASSETS_FOLDER_ID } : folder,
    );
    if (
      selectedFolderId.value !== null &&
      selectedFolderId.value !== ASSETS_FOLDER_ID &&
      !retainedIds.has(selectedFolderId.value)
    ) {
      selectedFolderId.value = ASSETS_FOLDER_ID;
    }
    localStorage.setItem(PROJECT_FOLDERS_KEY, JSON.stringify(projectFolders.value));
  } catch (error) {
    setError(error instanceof Error ? error.message : "Could not load project folders.");
  }
}

function openFileCreationDialog(type: "folder" | "script" | "project"): void {
  fileCreationDialog.value = type;
  folderRenameId.value = null;
  fileCreationName.value =
    type === "folder" ? "New Folder" : type === "project" ? "New Project" : "new-script.js";
  fileCreationError.value = "";
  void nextTick(() => document.getElementById("file-creation-name")?.focus());
}

function closeFileCreationDialog(): void {
  fileCreationDialog.value = null;
  folderRenameId.value = null;
  fileCreationError.value = "";
}

function createProjectFolder(inputName: string, projectRoot = false): boolean {
  const name = inputName.trim().replace(/[\\/:*?"<>|]+/g, "_").slice(0, 80);
  if (!name) {
    fileCreationError.value = "Enter a folder name.";
    return false;
  }
  const parentId = projectRoot ? ASSETS_FOLDER_ID : selectedFolderId.value ?? ASSETS_FOLDER_ID;
  if (projectFolders.value.some((folder) =>
    folder.parentId === parentId && folder.name.trim().toLowerCase() === name.toLowerCase(),
  )) {
    fileCreationError.value = `A folder named ${name} already exists here.`;
    return false;
  }
  const folderId = typeof crypto.randomUUID === "function" ? crypto.randomUUID() : `folder-${Date.now()}`;
  projectFolders.value.push({ id: folderId, name, parentId });
  try {
    localStorage.setItem(PROJECT_FOLDERS_KEY, JSON.stringify(projectFolders.value));
  } catch (error) {
    projectFolders.value = projectFolders.value.filter((folder) => folder.id !== folderId);
    fileCreationError.value = error instanceof Error ? error.message : "Could not save this folder.";
    return false;
  }
  const expanded = new Set(collapsedProjectFolderIds.value);
  expanded.delete(parentId);
  collapsedProjectFolderIds.value = expanded;
  if (projectRoot) selectedFolderId.value = folderId;
  props.recordHistory(`Created folder ${name}`);
  props.log(`Created folder ${getProjectFolderPath(parentId)}${name}/`);
  return true;
}

function sanitizeProjectPathSegment(segment: string): string {
  const name = segment.trim().replace(/[\\/:*?"<>|]+/g, "_").slice(0, 120);
  if (!name || name === "." || name === "..") {
    throw new Error("The selected folder contains an invalid path.");
  }
  return name;
}

function projectAssetKind(file: File): AssetKind {
  const name = file.name.toLowerCase();
  if (file.type.startsWith("image/")) return "image";
  if (name.endsWith(".js") || name.endsWith(".mjs")) return "script";
  if (name.endsWith(".scene.json")) return "scene";
  if (name.endsWith(".slcmap")) return "map";
  return "other";
}

async function openProjectFromFolder(event: Event): Promise<void> {
  const input = event.target;
  if (!(input instanceof HTMLInputElement)) return;
  const files = Array.from(input.files ?? []);
  input.value = "";
  if (!files.length) {
    setError("The selected folder does not contain any files.");
    return;
  }

  const paths = files.map((file) => {
    const rawPath = file.webkitRelativePath || file.name;
    return rawPath.split("/").map(sanitizeProjectPathSegment);
  });
  const sourceRootName = paths[0]?.[0];
  if (!sourceRootName || paths.some((path) => path[0] !== sourceRootName)) {
    setError("The selected files do not belong to one project folder.");
    return;
  }

  let projectName = sourceRootName;
  let suffix = 2;
  while (projectFolders.value.some((folder) =>
    folder.parentId === ASSETS_FOLDER_ID && folder.name.toLowerCase() === projectName.toLowerCase(),
  )) {
    projectName = `${sourceRootName} (${suffix})`;
    suffix += 1;
  }

  const previousFolders = projectFolders.value;
  const rootId = typeof crypto.randomUUID === "function" ? crypto.randomUUID() : `project-${Date.now()}`;
  const nextFolders: ProjectFolder[] = [
    ...previousFolders,
    { id: rootId, name: projectName, parentId: ASSETS_FOLDER_ID },
  ];
  const folderIds = new Map<string, string>([["", rootId]]);
  const importedFiles: Array<{ file: File; fileName: string; folderId: string; relativePath: string }> = [];

  try {
    for (let index = 0; index < files.length; index += 1) {
      const file = files[index];
      const path = paths[index];
      if (!file || !path || path.length < 2) {
        throw new Error("Could not read the selected project folder structure.");
      }
      const segments = path.slice(1);
      const fileName = segments.pop();
      if (!fileName) throw new Error("A project file has no name.");

      let parentId = rootId;
      let relativeFolderPath = "";
      for (const segment of segments) {
        relativeFolderPath = relativeFolderPath ? `${relativeFolderPath}/${segment}` : segment;
        let folderId = folderIds.get(relativeFolderPath);
        if (!folderId) {
          folderId = typeof crypto.randomUUID === "function"
            ? crypto.randomUUID()
            : `folder-${Date.now()}-${nextFolders.length}`;
          nextFolders.push({ id: folderId, name: segment, parentId });
          folderIds.set(relativeFolderPath, folderId);
        }
        parentId = folderId;
      }
      importedFiles.push({
        file,
        fileName,
        folderId: parentId,
        relativePath: segments.length ? `${segments.join("/")}/${fileName}` : fileName,
      });
    }

    projectFolders.value = nextFolders;
    localStorage.setItem(PROJECT_FOLDERS_KEY, JSON.stringify(nextFolders));
    const importedAssetIds: string[] = [];
    try {
      for (const item of importedFiles) {
        const metadata = await saveProjectAsset({
          blob: item.file,
          name: item.fileName,
          kind: projectAssetKind(item.file),
          details: {
            source: "Opened Project",
            folderId: item.folderId,
            folderName: nextFolders.find((folder) => folder.id === item.folderId)?.name ?? projectName,
            path: `${getProjectFolderPath(item.folderId)}${item.fileName}`,
            relativePath: item.relativePath,
          },
        });
        importedAssetIds.push(metadata.id);
      }
    } catch (error) {
      const cleanup = await Promise.allSettled(importedAssetIds.map((id) => deleteProjectAsset(id)));
      projectFolders.value = previousFolders;
      localStorage.setItem(PROJECT_FOLDERS_KEY, JSON.stringify(previousFolders));
      if (cleanup.some((result) => result.status === "rejected")) {
        throw new Error("Project import failed and some imported files could not be rolled back.");
      }
      throw error;
    }

    selectedFolderId.value = rootId;
    const expanded = new Set(collapsedProjectFolderIds.value);
    expanded.delete(ASSETS_FOLDER_ID);
    collapsedProjectFolderIds.value = expanded;
    await props.refreshAssets();
    props.recordHistory(`Opened project ${projectName}`);
    props.log(`Opened project ${projectName} with ${importedFiles.length} file${importedFiles.length === 1 ? "" : "s"}.`);
    setError("");
  } catch (error) {
    if (projectFolders.value !== previousFolders) {
      projectFolders.value = previousFolders;
      try {
        localStorage.setItem(PROJECT_FOLDERS_KEY, JSON.stringify(previousFolders));
      } catch {
        setError("Project import failed and the folder list could not be restored.");
        return;
      }
    }
    setError(error instanceof Error ? error.message : "Could not open this project folder.");
    props.log(`Open project failed: ${error instanceof Error ? error.message : "Could not open this project folder."}`);
  }
}

function renameProjectFolder(folderId: string | null, inputName: string): boolean {
  const folder = projectFolders.value.find((item) => item.id === folderId);
  const name = inputName.trim().replace(/[\\/:*?"<>|]+/g, "_").slice(0, 80);
  if (!folder) {
    fileCreationError.value = "This folder no longer exists.";
    return false;
  }
  if (!name) {
    fileCreationError.value = "Enter a folder name.";
    return false;
  }
  if (projectFolders.value.some((item) =>
    item.id !== folder.id &&
    item.parentId === folder.parentId &&
    item.name.trim().toLowerCase() === name.toLowerCase(),
  )) {
    fileCreationError.value = `A folder named ${name} already exists here.`;
    return false;
  }
  const previousName = folder.name;
  folder.name = name;
  try {
    localStorage.setItem(PROJECT_FOLDERS_KEY, JSON.stringify(projectFolders.value));
  } catch (error) {
    folder.name = previousName;
    fileCreationError.value = error instanceof Error ? error.message : "Could not rename this folder.";
    return false;
  }
  props.recordHistory(`Renamed folder ${previousName} to ${name}`);
  props.log(`Renamed folder ${previousName} to ${name}.`);
  return true;
}

function deleteProjectFolder(): void {
  const folder = folderPendingDelete.value;
  if (!folder) {
    folderDeleteId.value = null;
    return;
  }
  if (folderDeleteBlockedMessage.value) return;
  const previousFolders = projectFolders.value;
  projectFolders.value = previousFolders.filter((item) => item.id !== folder.id);
  try {
    localStorage.setItem(PROJECT_FOLDERS_KEY, JSON.stringify(projectFolders.value));
  } catch (error) {
    projectFolders.value = previousFolders;
    folderDeleteError.value = error instanceof Error ? error.message : "Could not delete this folder.";
    return;
  }
  if (selectedFolderId.value === folder.id) {
    selectedFolderId.value = folder.parentId ?? ASSETS_FOLDER_ID;
  }
  const collapsed = new Set(collapsedProjectFolderIds.value);
  collapsed.delete(folder.id);
  collapsedProjectFolderIds.value = collapsed;
  props.recordHistory(`Deleted folder ${folder.name}`);
  props.log(`Deleted empty folder ${folder.name}.`);
  folderDeleteId.value = null;
  folderDeleteError.value = "";
}

async function createStandaloneScript(inputName: string): Promise<boolean> {
  let name = inputName.trim().replace(/[\\/:*?"<>|]+/g, "_");
  if (!name.toLowerCase().endsWith(".js") && !name.toLowerCase().endsWith(".mjs")) {
    name = `${name}.js`;
  }
  if (!name) {
    fileCreationError.value = "Enter a script file name.";
    return false;
  }
  const folderId = selectedFolderId.value ?? ASSETS_FOLDER_ID;
  if (props.assets.some((asset) =>
    asset.kind === "script" &&
    String(!asset.details.folderId || asset.details.folderId === LEGACY_STORAGE_FOLDER_ID
      ? ASSETS_FOLDER_ID
      : asset.details.folderId) === folderId &&
    asset.name.toLowerCase() === name.toLowerCase(),
  )) {
    fileCreationError.value = `A script named ${name} already exists here.`;
    return false;
  }

  try {
    const folder = projectFolders.value.find((item) => item.id === folderId);
    const asset = await saveProjectAsset({
      blob: new Blob(["export function ready() {\n  \n}\n"], { type: "text/javascript" }),
      name,
      kind: "script",
      details: {
        source: "FileSystem Script",
        folderId,
        folderName: folder?.name ?? "Assets",
        path: `${getProjectFolderPath(folderId)}${name}`,
      },
    });
    await props.refreshAssets();
    emit("open-script-asset", asset);
    props.recordHistory(`Created script ${name}`);
    props.log(`Created ${name}`);
    return true;
  } catch (error) {
    fileCreationError.value = error instanceof Error ? error.message : "Could not create the script.";
    return false;
  }
}

async function submitFileCreation(): Promise<void> {
  const type = fileCreationDialog.value;
  if (!type) return;
  const created = type === "folder"
    ? createProjectFolder(fileCreationName.value)
    : type === "rename"
      ? renameProjectFolder(folderRenameId.value, fileCreationName.value)
      : type === "project"
        ? createProjectFolder(fileCreationName.value, true)
        : await createStandaloneScript(fileCreationName.value);
  if (created) {
    fileCreationDialog.value = null;
    folderRenameId.value = null;
  }
}

function openFilesystemContextMenu(event: MouseEvent): void {
  filesystemContextMenu.value = { x: event.clientX, y: event.clientY, folderId: null };
}

function openFolderContextMenu(event: MouseEvent, folderId: string | null): void {
  const targetFolderId = folderId ?? ASSETS_FOLDER_ID;
  selectedFolderId.value = targetFolderId;
  filesystemContextMenu.value = { x: event.clientX, y: event.clientY, folderId: targetFolderId };
}

function toggleProjectFolder(folderId: string): void {
  const next = new Set(collapsedProjectFolderIds.value);
  if (next.has(folderId)) next.delete(folderId);
  else next.add(folderId);
  collapsedProjectFolderIds.value = next;
}

function handleFilesystemContextAction(action: string): void {
  const folderId = filesystemContextMenu.value?.folderId ?? null;
  filesystemContextMenu.value = null;
  if (action === "create-folder") openFileCreationDialog("folder");
  if (action === "create-script") openFileCreationDialog("script");
  if (action === "rename-folder" && folderId) {
    const folder = projectFolders.value.find((item) => item.id === folderId);
    if (folder) {
      folderRenameId.value = folderId;
      fileCreationDialog.value = "rename";
      fileCreationName.value = folder.name;
      fileCreationError.value = "";
      void nextTick(() => document.getElementById("file-creation-name")?.focus());
    }
  }
  if (action === "delete-folder" && folderId) {
    folderDeleteId.value = folderId;
    folderDeleteError.value = "";
  }
}

onMounted(loadProjectFolders);
</script>

<template>
  <div class="filesystem-panel-shell">
    <input
      ref="projectFolderPicker"
      class="asset-picker"
      type="file"
      webkitdirectory
      multiple
      aria-label="Open a project folder"
      @change="openProjectFromFolder"
    />
    <section class="filesystem-panel">
      <header class="panel-tabs">
        <button type="button" :class="{ active: projectTab === 'files' }" @click="projectTab = 'files'"><FolderOpen :size="13" aria-hidden="true" />FileSystem</button>
        <button type="button" :class="{ active: projectTab === 'history' }" @click="projectTab = 'history'"><RotateCcw :size="13" aria-hidden="true" />History</button>
        <span class="panel-spacer"></span>
        <button type="button" title="Refresh shared assets" aria-label="Refresh shared assets" @click="props.refreshAssets()"><RefreshCw :size="14" aria-hidden="true" /></button>
      </header>
      <Drag
        v-if="projectTab === 'files'"
        class="filesystem-drop-target"
        drag-id="project-assets"
        :disabled="true"
        accept-files
        drop-label="Drop image files to add them to the project"
        @files="emit('files-dropped', $event)"
      >
        <div class="filesystem-content" @contextmenu.prevent="openFilesystemContextMenu">
          <div class="project-path">
            <button
              type="button"
              :disabled="selectedFolderId === null"
              aria-label="Go to parent folder"
              @click="selectedFolderId = selectedFolderId === ASSETS_FOLDER_ID
                ? null
                : projectFolders.find((folder) => folder.id === selectedFolderId)?.parentId ?? ASSETS_FOLDER_ID"
            ><ArrowLeft :size="12" aria-hidden="true" /></button>
            <span><ArrowRight :size="12" aria-hidden="true" /></span>
            <strong>{{ currentProjectFolderPath }}</strong>
          </div>
          <div class="file-filter"><input v-model="assetFilter" aria-label="Filter files" placeholder="Filter Files" /><Search :size="13" aria-hidden="true" /></div>
          <div class="project-folder"><Star :size="13" aria-hidden="true" /> Favorites</div>
          <div class="filesystem-folder-tree" role="tree" aria-label="Project folders">
            <div
              class="filesystem-folder-row"
              :class="{ selected: selectedFolderId === ASSETS_FOLDER_ID }"
              style="--folder-depth: 0"
              role="treeitem"
              :aria-selected="selectedFolderId === ASSETS_FOLDER_ID"
              :aria-expanded="!collapsedProjectFolderIds.has(ASSETS_FOLDER_ID)"
            >
              <button
                type="button"
                class="filesystem-folder-toggle"
                aria-label="Toggle Assets folder"
                @click="toggleProjectFolder(ASSETS_FOLDER_ID)"
              >
                <component
                  :is="collapsedProjectFolderIds.has(ASSETS_FOLDER_ID) ? ChevronRight : ChevronDown"
                  :size="12"
                  aria-hidden="true"
                />
              </button>
              <button
                type="button"
                class="filesystem-folder-name"
                @click="selectedFolderId = ASSETS_FOLDER_ID"
                @contextmenu.stop.prevent="openFolderContextMenu($event, ASSETS_FOLDER_ID)"
              ><FolderOpen :size="13" aria-hidden="true" />Assets</button>
            </div>
            <div
              v-for="folder in projectFolderTree"
              :key="folder.id"
              class="filesystem-folder-row"
              :class="{ selected: selectedFolderId === folder.id, 'is-last': folder.isLast }"
              :style="{ '--folder-depth': folder.depth }"
              role="treeitem"
              :aria-level="folder.depth + 1"
              :aria-selected="selectedFolderId === folder.id"
              :aria-expanded="folder.hasChildren ? !collapsedProjectFolderIds.has(folder.id) : undefined"
            >
              <span
                v-for="(continues, depth) in folder.guides"
                v-show="continues"
                :key="depth"
                class="filesystem-folder-guide"
                :style="{ left: `${9 + depth * 13}px` }"
                aria-hidden="true"
              ></span>
              <button
                type="button"
                class="filesystem-folder-toggle"
                :disabled="!folder.hasChildren"
                :aria-label="`${collapsedProjectFolderIds.has(folder.id) ? 'Expand' : 'Collapse'} ${folder.name}`"
                @click="toggleProjectFolder(folder.id)"
              >
                <component
                  :is="collapsedProjectFolderIds.has(folder.id) ? ChevronRight : ChevronDown"
                  v-if="folder.hasChildren"
                  :size="12"
                  aria-hidden="true"
                />
                <span v-else class="filesystem-folder-toggle-spacer"></span>
              </button>
              <button
                type="button"
                class="filesystem-folder-name"
                @click="selectedFolderId = folder.id"
                @contextmenu.stop.prevent="openFolderContextMenu($event, folder.id)"
              ><FolderOpen :size="13" aria-hidden="true" />{{ folder.name }}</button>
            </div>
          </div>
          <p v-if="props.error" class="asset-error" role="alert">{{ props.error }}</p>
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
                @click="emit('select-asset', asset)"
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
                @click.stop="emit('delete-asset', asset)"
              >
                <Trash2 :size="13" aria-hidden="true" />
              </button>
            </div>
          </Drag>
          <p v-if="!visibleAssets.length && !props.error" class="empty-files">
            {{ props.assets.length ? "No files match this filter." : "Drop images here to add them to the project." }}
          </p>
        </div>
      </Drag>
      <div v-else class="history-list">
        <p v-if="!props.history.length" class="empty-files">No scene changes yet</p>
        <button v-for="(item, index) in props.history" :key="`${index}-${item}`" type="button">{{ item }}</button>
      </div>
    </section>

    <ContextMenu
      v-if="filesystemContextMenu"
      :x="filesystemContextMenu.x"
      :y="filesystemContextMenu.y"
      :items="filesystemContextMenuItems"
      @close="filesystemContextMenu = null"
      @select="handleFilesystemContextAction"
    />
    <Dialog
      :open="fileCreationDialog !== null"
      :label="fileCreationDialog === 'rename'
        ? 'Rename Folder'
        : fileCreationDialog === 'folder'
          ? 'Create Folder'
          : fileCreationDialog === 'project' ? 'New Project' : 'Create Script'"
      size="sm"
      panel-class="filesystem-create-dialog"
      @close="closeFileCreationDialog"
    >
      <form class="filesystem-create-form" @submit.prevent="submitFileCreation">
        <label for="file-creation-name">
          {{ fileCreationDialog === "script"
            ? "JavaScript file name"
            : fileCreationDialog === "project" ? "Project name" : "Folder name" }}
        </label>
        <Input
          id="file-creation-name"
          v-model="fileCreationName"
          :placeholder="fileCreationDialog === 'script'
            ? 'new-script.js'
            : fileCreationDialog === 'project' ? 'Project name' : 'Folder name'"
          :aria-invalid="Boolean(fileCreationError)"
          autofocus
          @keydown.enter.prevent="submitFileCreation"
        />
        <p v-if="fileCreationError" class="filesystem-create-error" role="alert">{{ fileCreationError }}</p>
        <footer>
          <Button variant="outline" @click="closeFileCreationDialog">Cancel</Button>
          <Button variant="primary" type="submit">
            {{ fileCreationDialog === "rename"
              ? "Save Name"
              : fileCreationDialog === "folder"
                ? "Create Folder"
                : fileCreationDialog === "project" ? "Create Project" : "Create Script" }}
          </Button>
        </footer>
      </form>
    </Dialog>
    <Dialog
      :open="folderDeleteId !== null"
      :label="folderDeleteBlockedMessage ? 'Folder Is Not Empty' : 'Delete Folder'"
      size="sm"
      panel-class="filesystem-create-dialog"
      @close="folderDeleteId = null; folderDeleteError = ''"
    >
      <div class="filesystem-create-form">
        <p v-if="folderDeleteBlockedMessage" class="filesystem-create-error" role="alert">
          {{ folderDeleteBlockedMessage }}
        </p>
        <p v-else>
          Delete the empty folder “{{ folderPendingDelete?.name }}”? This cannot be undone.
        </p>
        <p v-if="folderDeleteError" class="filesystem-create-error" role="alert">{{ folderDeleteError }}</p>
        <footer>
          <Button variant="outline" @click="folderDeleteId = null; folderDeleteError = ''">Cancel</Button>
          <Button
            variant="primary"
            :disabled="Boolean(folderDeleteBlockedMessage)"
            @click="deleteProjectFolder"
          >Delete Folder</Button>
        </footer>
      </div>
    </Dialog>
  </div>
</template>

<style scoped>
.filesystem-panel-shell {
  display: flex;
  min-width: 0;
  min-height: 175px;
  flex: 1;
  flex-direction: column;
}

.filesystem-panel {
  display: flex;
  min-width: 0;
  min-height: 0;
  flex: 1;
  flex-direction: column;
  overflow: hidden;
  border: 1px solid #30313a;
  border-radius: 4px;
  background: #202127;
}

.panel-tabs {
  display: flex;
  min-height: 31px;
  align-items: center;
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

.panel-spacer {
  flex: 1;
}

.filesystem-drop-target {
  display: flex;
  min-height: 0;
  flex: 1;
  overflow: hidden;
}

.filesystem-content {
  position: relative;
  min-height: 0;
  flex: 1;
  overflow: auto;
  padding: 5px;
}

.history-list {
  position: relative;
  min-height: 0;
  flex: 1;
  overflow: auto;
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

.project-path button {
  display: grid;
  width: 24px;
  height: 24px;
  place-items: center;
  border: 0;
  border-radius: 3px;
  background: transparent;
  color: #aeb0bb;
}

.project-path button:disabled {
  opacity: 0.35;
}

.file-filter input {
  min-width: 0;
  min-width: 0;
  height: 25px;
  flex: 1;
  padding: 0 7px;
  border: 1px solid #393a43;
  border-radius: 4px;
  outline: 0;
  background: #18191f;
  color: #dddde4;
  font-size: 10px;
  padding: 0 7px;
  border: 1px solid #393a43;
  border-radius: 4px;
  outline: 0;
  background: #18191f;
  color: #dddde4;
  font-size: 10px;
}

.project-folder {
  display: flex;
  width: 100%;
  height: 23px;
  align-items: center;
  gap: 6px;
  padding: 0 7px;
  border: 0;
  background: transparent;
  color: #bfc0c9;
  text-align: left;
}

.filesystem-folder-tree {
  display: grid;
  gap: 1px;
  padding: 2px 0;
}

.filesystem-folder-row {
  position: relative;
  display: flex;
  min-width: 0;
  min-height: 23px;
  align-items: center;
  gap: 2px;
  padding-left: calc(3px + var(--folder-depth) * 13px);
}

.filesystem-folder-row::before,
.filesystem-folder-row::after {
  position: absolute;
  content: "";
  pointer-events: none;
}

.filesystem-folder-row::before {
  top: 0;
  bottom: 0;
  left: calc(9px + (var(--folder-depth) - 1) * 13px);
  border-left: 1px solid #44464b;
}

.filesystem-folder-row.is-last::before {
  bottom: 50%;
}

.filesystem-folder-guide {
  position: absolute;
  z-index: 0;
  top: 0;
  bottom: 0;
  border-left: 1px solid #44464b;
  pointer-events: none;
}

.filesystem-folder-row::after {
  top: 50%;
  left: calc(9px + (var(--folder-depth) - 1) * 13px);
  width: 10px;
  border-top: 1px solid #44464b;
}

.filesystem-folder-row[style*="--folder-depth: 0"]::before,
.filesystem-folder-row[style*="--folder-depth: 0"]::after {
  display: none;
}

.filesystem-folder-toggle,
.filesystem-folder-name {
  display: inline-flex;
  min-height: 21px;
  align-items: center;
  border: 0;
  border-radius: 3px;
  background: transparent;
  color: #bfc0c9;
}

.filesystem-folder-toggle {
  width: 14px;
  flex: 0 0 14px;
  justify-content: center;
  padding: 0;
  color: #92949e;
}

.filesystem-folder-toggle:disabled {
  cursor: default;
}

.filesystem-folder-toggle-spacer {
  width: 12px;
}

.filesystem-folder-name {
  min-width: 0;
  flex: 1;
  gap: 5px;
  overflow: hidden;
  padding: 0 5px;
  text-align: left;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.filesystem-folder-name svg {
  flex: 0 0 auto;
  color: #9eacbf;
}

.filesystem-folder-row:hover,
.filesystem-folder-row.selected {
  border-radius: 3px;
  background: #393a42;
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

.empty-files {
  margin: 8px 9px;
  color: #8f919d;
  font-size: 10px;
  line-height: 1.45;
}

.asset-error {
  margin: 4px 6px;
  color: #ff9a9a;
  font-size: 9px;
  line-height: 1.4;
  overflow-wrap: anywhere;
}

.filesystem-create-form {
  display: grid;
  gap: 9px;
}

.filesystem-create-form > label {
  color: var(--text);
  font-size: 12px;
  font-weight: 600;
}

.filesystem-create-error {
  margin: 0;
  color: #ff9a9a;
  font-size: 11px;
}

.filesystem-create-form footer {
  display: flex;
  justify-content: flex-end;
  gap: 7px;
  padding-top: 4px;
}

.asset-picker {
  display: none;
}
</style>
