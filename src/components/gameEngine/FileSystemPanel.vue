<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from "vue";
import {
  ArrowLeft,
  ArrowRight,
  Code2,
  FilePlus2,
  FileText,
  FolderOpen,
  Grid2X2,
  Image,
  ImagePlus,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Star,
  Trash2,
} from "@lucide/vue";
import Button from "../ui/Button.vue";
import Accordion from "../ui/Accordion.vue";
import ContextMenu from "../ContextMenu.vue";
import Dialog from "../ui/Dialog.vue";
import Drag from "../Drag.vue";
import Input from "../ui/Input.vue";
import ProjectFolderTreeItem from "./ProjectFolderTreeItem.vue";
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

interface ProjectFolderTreeEntry extends ProjectFolder {
  children: ProjectFolderTreeEntry[];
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
  deleteAssets: (assets: AssetMetadata[]) => Promise<string[]>;
  recordHistory: (message: string) => void;
  log: (message: string) => void;
}>();

const emit = defineEmits<{
  (event: "update:error", message: string): void;
  (event: "select-asset", asset: AssetMetadata): void;
  (event: "delete-asset", asset: AssetMetadata): void;
  (event: "open-script-asset", asset: AssetMetadata): void;
  (event: "open-project-folder", folderId: string): void;
  (event: "files-dropped", payload: FileDropPayload): void;
}>();

const projectFolderPicker = ref<HTMLInputElement | null>(null);
const folderImagePicker = ref<HTMLInputElement | null>(null);
const projectFolders = ref<ProjectFolder[]>([]);
const selectedFolderId = ref<string | null>(ASSETS_FOLDER_ID);
const pendingImageImportFolderId = ref<string>(ASSETS_FOLDER_ID);
const collapsedProjectFolderIds = ref(new Set<string>());
const filesystemContextMenu = ref<{ x: number; y: number; folderId: string | null } | null>(null);
const fileCreationDialog = ref<"folder" | "script" | "rename" | "project" | null>(null);
const fileCreationName = ref("");
const fileCreationError = ref("");
const folderRenameId = ref<string | null>(null);
const folderDeleteId = ref<string | null>(null);
const folderDeleteError = ref("");
const deleteAllFolderId = ref<string | null>(null);
const deleteAllFolderError = ref("");
const deletingAllFolderAssets = ref(false);
const assetFilter = ref("");
const projectTab = ref<"files" | "history">("files");
const foldersAccordionOpen = ref(true);
const selectedAssetId = ref<string | null>(null);

const filesystemContextMenuItems = computed(() => {
  const folderId = filesystemContextMenu.value?.folderId ?? ASSETS_FOLDER_ID;
  const isProjectRoot = folderId === ASSETS_FOLDER_ID;
  const items = [
    {
      label: isProjectRoot ? "Create Root Folder" : "Create Folder",
      action: isProjectRoot ? "create-root-folder" : "create-folder",
      icon: FolderOpen,
    },
    { label: "Create Script", action: "create-script", icon: FilePlus2 },
    { label: "Import Image", action: "import-image", icon: ImagePlus },
  ];
  if (!isProjectRoot) {
    items.push(
      { label: "Delete All Files", action: "delete-all-files", icon: Trash2 },
      { label: "Rename", action: "rename-folder", icon: Pencil },
      { label: "Delete", action: "delete-folder", icon: Trash2 },
    );
  }
  return items;
});

const selectedFolderAssets = computed(() => {
  return props.assets.filter((asset) => {
    const storedFolderId = asset.details.folderId;
    const folderId =
      !storedFolderId ||
      storedFolderId === LEGACY_STORAGE_FOLDER_ID ||
      !projectFolders.value.some((folder) => folder.id === String(storedFolderId))
        ? ASSETS_FOLDER_ID
        : String(storedFolderId);
    return folderId === String(selectedFolderId.value ?? "");
  });
});
const visibleAssets = computed(() => {
  const search = assetFilter.value.trim().toLowerCase();
  return selectedFolderAssets.value.filter((asset) =>
    `${asset.name} ${asset.kind} ${asset.details.source ?? ""}`.toLowerCase().includes(search),
  );
});

const projectFolderTree = computed(() => {
  const entries = new Map(
    projectFolders.value.map((folder) => [folder.id, { ...folder, children: [] as ProjectFolderTreeEntry[] }]),
  );
  const roots: ProjectFolderTreeEntry[] = [];
  for (const folder of projectFolders.value) {
    const entry = entries.get(folder.id);
    if (!entry) continue;
    const parent = folder.parentId ? entries.get(folder.parentId) : undefined;
    if (parent) parent.children.push(entry);
    else roots.push(entry);
  }
  return roots;
});

const folderPendingDelete = computed(
  () => projectFolders.value.find((folder) => folder.id === folderDeleteId.value) ?? null,
);
const deleteAllFolderTarget = computed(
  () => projectFolders.value.find((folder) => folder.id === deleteAllFolderId.value) ?? null,
);
const deleteAllFolderAssets = computed(() => {
  const rootId = deleteAllFolderId.value;
  if (!rootId) return [];
  const folderIds = new Set([rootId]);
  let addedFolder = true;
  while (addedFolder) {
    addedFolder = false;
    for (const folder of projectFolders.value) {
      if (folder.parentId && folderIds.has(folder.parentId) && !folderIds.has(folder.id)) {
        folderIds.add(folder.id);
        addedFolder = true;
      }
    }
  }
  return props.assets.filter((asset) => folderIds.has(String(asset.details.folderId ?? "")));
});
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
function getAssetPath(asset: AssetMetadata): string {
  const path = asset.details.path;
  if (typeof path === "string" && path.startsWith("res://")) return path;
  return `${getProjectFolderPath(selectedFolderId.value)}${asset.name}`;
}

function getProjectFolderPath(folderId: string | null): string {
  const path: string[] = [];
  const visited = new Set<string>();
  let currentId = folderId;
  while (currentId && !visited.has(currentId)) {
    visited.add(currentId);
    if (currentId === ASSETS_FOLDER_ID) break;
    const folder = projectFolders.value.find((item) => item.id === currentId);
    if (!folder) break;
    path.unshift(folder.name);
    currentId = folder.parentId;
  }
  return `res://${path.length ? `${path.join("/")}/` : ""}`;
}

function getSelectedFolderAssetLocation(fileName: string): FolderAssetLocation {
  const folderId = selectedFolderId.value ?? ASSETS_FOLDER_ID;
  const folderName = projectFolders.value.find((folder) => folder.id === folderId)?.name ?? "Project";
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

function openFolderImagePicker(folderId: string): void {
  pendingImageImportFolderId.value = folderId;
  folderImagePicker.value?.click();
}

async function importImagesToFolder(event: Event): Promise<void> {
  const input = event.currentTarget;
  if (!(input instanceof HTMLInputElement)) return;
  const files = Array.from(input.files ?? []);
  input.value = "";
  const folderId = pendingImageImportFolderId.value;
  const folder = projectFolders.value.find((item) => item.id === folderId);
  const folderName = folder?.name ?? "Project";
  let imported = 0;
  const failures: string[] = [];

  for (const file of files) {
    if (!file.type.startsWith("image/")) {
      failures.push(`${file.name}: not an image`);
      continue;
    }
    try {
      await saveProjectAsset({
        blob: file,
        name: file.name,
        kind: "image",
        details: {
          source: "FileSystem Import",
          folderId,
          folderName,
          path: `${getProjectFolderPath(folderId)}${file.name}`,
        },
      });
      imported += 1;
    } catch (error) {
      failures.push(`${file.name}: ${error instanceof Error ? error.message : "could not import"}`);
    }
  }

  if (imported) {
    await props.refreshAssets();
    props.recordHistory(`Imported ${imported} image${imported === 1 ? "" : "s"} into ${folderName}`);
    props.log(`Imported ${imported} image${imported === 1 ? "" : "s"} into ${getProjectFolderPath(folderId)}`);
  }
  if (failures.length) {
    setError(`Some images could not be imported: ${failures.join("; ")}`);
  }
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

function openFileCreationDialog(type: "folder" | "root-folder" | "script" | "project"): void {
  fileCreationDialog.value = type;
  folderRenameId.value = null;
  fileCreationName.value =
    type === "script" ? "new-script.js" : type === "project" ? "New Project" : "New Folder";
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

async function createNewProject(inputName: string): Promise<boolean> {
  const name = inputName.trim().replace(/[\\/:*?"<>|]+/g, "_").slice(0, 80);
  if (!name) {
    fileCreationError.value = "Enter a project name.";
    return false;
  }
  if (projectFolders.value.some((folder) =>
    folder.parentId === ASSETS_FOLDER_ID && folder.name.trim().toLowerCase() === name.toLowerCase(),
  )) {
    fileCreationError.value = `A project named ${name} already exists.`;
    return false;
  }

  const folderId = typeof crypto.randomUUID === "function" ? crypto.randomUUID() : `folder-${Date.now()}`;
  const escapedTitle = name.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character] ?? character);
  const packageName = name
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^[._-]+|[._-]+$/g, "") || "vite-project";
  const starterFiles: Array<{
    name: string;
    kind: AssetKind;
    mimeType: string;
    relativePath: string;
    source: string;
  }> = [
    {
      name: "index.html",
      kind: "other",
      mimeType: "text/html",
      relativePath: "index.html",
      source: `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapedTitle}</title>
  </head>
  <body>
    <div id="app"></div>
    <script type="module" src="/index.js"><\/script>
  </body>
</html>
`,
    },
    {
      name: "index.js",
      kind: "script",
      mimeType: "text/javascript",
      relativePath: "index.js",
      source: `import "./style.css";

// FrameSlice generated node imports:start
// FrameSlice generated node imports:end

const app = document.querySelector("#app");
if (!app) throw new Error("Missing #app mount point in index.html");

const heading = document.createElement("h1");
heading.textContent = ${JSON.stringify(name)};
const message = document.createElement("p");
message.textContent = "Edit index.js to start building your web experience.";

app.replaceChildren(heading, message);
`,
    },
    {
      name: "style.css",
      kind: "other",
      mimeType: "text/css",
      relativePath: "style.css",
      source: `:root {
  font-family: Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  color: #e8eaf0;
  background: #171922;
  font-synthesis: none;
  text-rendering: optimizeLegibility;
}

* {
  box-sizing: border-box;
}

body {
  min-width: 320px;
  min-height: 100vh;
  margin: 0;
  display: grid;
  place-items: center;
}

#app {
  width: min(720px, calc(100% - 32px));
  padding: 32px;
  border: 1px solid #343747;
  border-radius: 12px;
  background: #20232e;
}

h1 {
  margin: 0 0 8px;
}

p {
  margin: 0;
  color: #aeb3c2;
}
`,
    },
    {
      name: "package.json",
      kind: "other",
      mimeType: "application/json",
      relativePath: "package.json",
      source: `${JSON.stringify({
        name: packageName,
        private: true,
        version: "1.0.0",
        type: "module",
        scripts: {
          dev: "vite",
          build: "vite build",
          preview: "vite preview",
        },
        devDependencies: {
          vite: "^8.0.16",
        },
        dependencies: {
          "pixi.js": "^8.23.0",
        },
      }, null, 2)}\n`,
    },
    {
      name: "vite.config.js",
      kind: "script",
      mimeType: "text/javascript",
      relativePath: "vite.config.js",
      source: `import { defineConfig } from "vite";

export default defineConfig({});
`,
    },
    {
      name: ".gitignore",
      kind: "other",
      mimeType: "text/plain",
      relativePath: ".gitignore",
      source: `node_modules/
dist/
.DS_Store
`,
    },
    {
      name: "README.md",
      kind: "other",
      mimeType: "text/markdown",
      relativePath: "README.md",
      source: `# ${name}

Install dependencies and start the Vite development server:

\`\`\`sh
npm install
npm run dev
\`\`\`

Build for deployment with \`npm run build\`.
`,
    },
  ];
  const createdAssets: AssetMetadata[] = [];

  try {
    for (const file of starterFiles) {
      const asset = await saveProjectAsset({
        blob: new Blob([file.source], { type: file.mimeType }),
        name: file.name,
        kind: file.kind,
        details: {
          source: "New Project Template",
          folderId,
          folderName: name,
          path: `res://${name}/${file.relativePath}`,
        },
      });
      createdAssets.push(asset);
    }

    projectFolders.value.push({ id: folderId, name, parentId: ASSETS_FOLDER_ID });
    try {
      localStorage.setItem(PROJECT_FOLDERS_KEY, JSON.stringify(projectFolders.value));
    } catch (error) {
      projectFolders.value = projectFolders.value.filter((folder) => folder.id !== folderId);
      throw error;
    }
  } catch (error) {
    const cleanupErrors: string[] = [];
    for (const asset of createdAssets) {
      try {
        await deleteProjectAsset(asset.id);
      } catch (cleanupError) {
        cleanupErrors.push(cleanupError instanceof Error ? cleanupError.message : `Could not remove ${asset.name}.`);
      }
    }
    if (createdAssets.length) await props.refreshAssets();
    fileCreationError.value = [
      error instanceof Error ? error.message : "Could not create the project starter files.",
      ...cleanupErrors,
    ].join(" ");
    return false;
  }

  selectedFolderId.value = folderId;
  const expanded = new Set(collapsedProjectFolderIds.value);
  expanded.delete(ASSETS_FOLDER_ID);
  collapsedProjectFolderIds.value = expanded;
  await props.refreshAssets();
  props.recordHistory(`Created project ${name}`);
  props.log(`Created Vite project ${name} at res://${name}/. Run npm install, then npm run dev from its project folder.`);
  const entryScript = createdAssets.find((asset) => asset.name === "index.js");
  if (entryScript) emit("open-script-asset", entryScript);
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

async function deleteAllFilesInFolder(): Promise<void> {
  const folder = deleteAllFolderTarget.value;
  const assets = [...deleteAllFolderAssets.value];
  if (!folder || !assets.length || deletingAllFolderAssets.value) return;

  deletingAllFolderAssets.value = true;
  deleteAllFolderError.value = "";
  try {
    const failures = await props.deleteAssets(assets);
    await props.refreshAssets();
    if (failures.length) {
      deleteAllFolderError.value = `Could not delete ${failures.length} of ${assets.length} files: ${failures.join("; ")}`;
      return;
    }
    props.recordHistory(`Deleted ${assets.length} files from ${folder.name}`);
    props.log(`Deleted all ${assets.length} files in ${folder.name}; folders were kept.`);
    deleteAllFolderId.value = null;
  } catch (error) {
    deleteAllFolderError.value = error instanceof Error
      ? error.message
      : `Could not delete files from ${folder.name}.`;
  } finally {
    deletingAllFolderAssets.value = false;
  }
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
        folderName: folder?.name ?? "Project",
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
  const created = type === "folder" || type === "root-folder"
    ? createProjectFolder(fileCreationName.value, type === "root-folder")
    : type === "rename"
      ? renameProjectFolder(folderRenameId.value, fileCreationName.value)
      : type === "project"
      ? await createNewProject(fileCreationName.value)
        : await createStandaloneScript(fileCreationName.value);
  if (created) {
    fileCreationDialog.value = null;
    folderRenameId.value = null;
  }
}

function openFilesystemContextMenu(event: MouseEvent): void {
  selectedFolderId.value = ASSETS_FOLDER_ID;
  filesystemContextMenu.value = { x: event.clientX, y: event.clientY, folderId: ASSETS_FOLDER_ID };
}

function openFolderContextMenu(event: MouseEvent, folderId: string | null): void {
  const targetFolderId = folderId ?? ASSETS_FOLDER_ID;
  selectProjectFolder(targetFolderId, false);
  filesystemContextMenu.value = { x: event.clientX, y: event.clientY, folderId: targetFolderId };
}

function selectProjectFolder(folderId: string, openProject = true): void {
  selectedFolderId.value = folderId;
  const expanded = new Set(collapsedProjectFolderIds.value);
  let currentId = folderId;
  const visited = new Set<string>();
  while (currentId !== ASSETS_FOLDER_ID && !visited.has(currentId)) {
    visited.add(currentId);
    expanded.delete(currentId);
    const folder = projectFolders.value.find((item) => item.id === currentId);
    if (!folder?.parentId) break;
    currentId = folder.parentId;
  }
  collapsedProjectFolderIds.value = expanded;
  const folder = projectFolders.value.find((item) => item.id === folderId);
  if (openProject && folder?.parentId === ASSETS_FOLDER_ID) emit("open-project-folder", folder.id);
}

function toggleProjectFolder(folderId: string): void {
  const next = new Set(collapsedProjectFolderIds.value);
  if (next.has(folderId)) next.delete(folderId);
  else next.add(folderId);
  collapsedProjectFolderIds.value = next;
}

function setProjectFolderExpanded(folderId: string, expanded: boolean): void {
  selectProjectFolder(folderId);
  if (!expanded) {
    const next = new Set(collapsedProjectFolderIds.value);
    next.add(folderId);
    collapsedProjectFolderIds.value = next;
  }
}

function handleFilesystemContextAction(action: string): void {
  const folderId = filesystemContextMenu.value?.folderId ?? ASSETS_FOLDER_ID;
  filesystemContextMenu.value = null;
  if (action === "create-root-folder") openFileCreationDialog("root-folder");
  if (action === "create-folder") openFileCreationDialog("folder");
  if (action === "create-script") openFileCreationDialog("script");
  if (action === "import-image") openFolderImagePicker(folderId);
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
  if (action === "delete-all-files" && folderId && folderId !== ASSETS_FOLDER_ID) {
    deleteAllFolderId.value = folderId;
    deleteAllFolderError.value = "";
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
    <input
      ref="folderImagePicker"
      class="asset-picker"
      type="file"
      accept="image/*"
      multiple
      aria-label="Import images into the selected folder"
      @change="importImagesToFolder"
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
          <div class="project-path" @contextmenu.prevent="openFilesystemContextMenu">
            <button
              type="button"
              :disabled="selectedFolderId === ASSETS_FOLDER_ID"
              aria-label="Go to parent folder"
              @click="selectProjectFolder(projectFolders.find((folder) => folder.id === selectedFolderId)?.parentId ?? ASSETS_FOLDER_ID)"
            ><ArrowLeft :size="12" aria-hidden="true" /></button>
            <span><ArrowRight :size="12" aria-hidden="true" /></span>
            <strong>{{ currentProjectFolderPath }}</strong>
          </div>
          <div class="file-filter"><input v-model="assetFilter" aria-label="Filter files" placeholder="Filter Files" /><Search :size="13" aria-hidden="true" /></div>
          <div class="project-folder"><Star :size="13" aria-hidden="true" /> Favorites</div>
          <Accordion v-model="foldersAccordionOpen" title="Project Folders">
            <template #actions>
              <button
                type="button"
                class="filesystem-create-root-button"
                aria-label="Create root folder"
                title="Create Root Folder"
                @click="openFileCreationDialog('root-folder')"
              >
                <Plus :size="13" aria-hidden="true" />
              </button>
            </template>
            <ProjectFolderTreeItem
              class="filesystem-folder-tree"
              :folders="projectFolderTree"
              :selected-folder-id="selectedFolderId ?? ASSETS_FOLDER_ID"
              :collapsed-folder-ids="collapsedProjectFolderIds"
              role="tree"
              aria-label="Project folders"
              @select="selectProjectFolder"
              @toggle="setProjectFolderExpanded"
              @contextmenu="openFolderContextMenu"
            >
              <template #contents="{ folder: selectedFolder }">
                <section
                  v-if="selectedFolderAssets.length || props.error || assetFilter.trim()"
                  class="filesystem-folder-assets"
                  :aria-label="`Files inside ${selectedFolder.name}`"
                >
                  <Drag
                    v-for="asset in visibleAssets"
                    :key="asset.id"
                    class="asset-drag-source"
                    :drag-id="asset.id"
                    drag-type="asset"
                  >
                    <div class="asset-entry" :class="{ 'is-selected': selectedAssetId === asset.id }">
                      <button
                        type="button"
                        class="asset-entry-main"
                        :class="{ 'is-selected': asset.mimeType.startsWith('image/') && selectedAssetId === asset.id }"
                        :aria-pressed="asset.mimeType.startsWith('image/') ? selectedAssetId === asset.id : undefined"
                        :title="`${getAssetPath(asset)} · ${asset.kind} · ${asset.details.source ?? 'Shared project asset'}`"
                        @click="asset.mimeType.startsWith('image/') ? selectedAssetId = asset.id : emit('select-asset', asset)"
                      >
                        <span class="asset-icon">
                          <FileText v-if="asset.kind === 'scene'" :size="14" aria-hidden="true" />
                          <Code2 v-else-if="asset.kind === 'script'" :size="14" aria-hidden="true" />
                          <Grid2X2 v-else-if="asset.kind === 'map' || asset.kind === 'tileset'" :size="14" aria-hidden="true" />
                          <Image v-else :size="14" aria-hidden="true" />
                        </span>
                        <span class="asset-entry-copy">
                          <strong>{{ asset.name }}</strong>
                          <small>{{ asset.kind }} · {{ Math.max(1, Math.round(asset.size / 1024)) }} KB</small>
                          <small class="asset-entry-path">{{ getAssetPath(asset) }}</small>
                        </span>
                      </button>
                      <button
                        v-if="asset.mimeType.startsWith('image/')"
                        type="button"
                        class="asset-add-action"
                        :aria-label="`Add ${asset.name} to the scene`"
                        title="Add image to scene"
                        @click.stop="emit('select-asset', asset)"
                      ><Plus :size="13" aria-hidden="true" /></button>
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
                    No files match this filter.
                  </p>
                </section>
              </template>
            </ProjectFolderTreeItem>
          </Accordion>
          <p v-if="props.error" class="asset-error" role="alert">{{ props.error }}</p>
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
        : fileCreationDialog === 'root-folder'
          ? 'Create Root Folder'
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
              : fileCreationDialog === "root-folder"
                ? "Create Root Folder"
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
    <Dialog
      :open="deleteAllFolderId !== null"
      :label="`Delete All Files in ${deleteAllFolderTarget?.name ?? 'Folder'}`"
      size="sm"
      panel-class="filesystem-create-dialog"
      @close="deleteAllFolderId = null; deleteAllFolderError = ''"
    >
      <div class="filesystem-create-form">
        <p>
          Delete all {{ deleteAllFolderAssets.length }} file{{ deleteAllFolderAssets.length === 1 ? "" : "s" }}
          in “{{ deleteAllFolderTarget?.name }}” and its nested folders? The folders will remain.
          This cannot be undone.
        </p>
        <p v-if="deleteAllFolderError" class="filesystem-create-error" role="alert">
          {{ deleteAllFolderError }}
        </p>
        <footer>
          <Button
            variant="outline"
            :disabled="deletingAllFolderAssets"
            @click="deleteAllFolderId = null; deleteAllFolderError = ''"
          >Cancel</Button>
          <Button
            variant="primary"
            :disabled="!deleteAllFolderAssets.length || deletingAllFolderAssets"
            @click="deleteAllFilesInFolder"
          >{{ deletingAllFolderAssets ? "Deleting…" : "Delete All Files" }}</Button>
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

.filesystem-create-root-button {
  display: grid;
  width: 21px;
  height: 21px;
  place-items: center;
  border: 0;
  border-radius: 3px;
  background: transparent;
  color: #aeb0bb;
  cursor: pointer;
}

.filesystem-create-root-button:hover {
  background: #30313a;
  color: #fff;
}

.filesystem-folder-assets {
  position: relative;
  margin: 2px 0 3px;
  padding-left: 8px;
  border-left: 1px solid #44464b;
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

.asset-entry-main.is-selected {
  color: #e7ddff;
}

.asset-entry.is-selected {
  background: #302a40;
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

.asset-entry-copy small.asset-entry-path {
  overflow: hidden;
  color: #777b89;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.asset-add-action {
  display: grid;
  width: 23px;
  height: 23px;
  flex: 0 0 23px;
  place-items: center;
  border: 0;
  border-radius: 3px;
  background: transparent;
  color: #b7a4f5;
  cursor: pointer;
}

.asset-add-action:hover {
  background: #40375a;
  color: #e2d7ff;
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
