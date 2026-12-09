const GENERATED_NODE_IMPORTS_START = "// FrameSlice generated node imports:start";
const GENERATED_NODE_IMPORTS_END = "// FrameSlice generated node imports:end";
const GENERATED_SCRIPT_IMPORTS_START = "// FrameSlice generated imports:start";
const GENERATED_SCRIPT_IMPORTS_END = "// FrameSlice generated imports:end";
const SCENE_NODES_START = "// FrameSlice active scene nodes:start";
const SCENE_NODES_END = "// FrameSlice active scene nodes:end";

function directoryPath(path) {
  return path.slice(0, path.lastIndexOf("/") + 1);
}

function isWithinDirectory(path, directory) {
  return typeof path === "string" && path.startsWith(directory);
}

function resolveModulePath(fromPath, modulePath) {
  if (!modulePath.startsWith(".")) return null;
  const segments = fromPath.replace(/^res:\/\//, "").split("/");
  segments.pop();
  for (const segment of modulePath.split("/")) {
    if (!segment || segment === ".") continue;
    if (segment === "..") segments.pop();
    else segments.push(segment);
  }
  return `res://${segments.join("/")}`;
}

function importedPaths(source) {
  return source.split(/\r?\n/).flatMap((line) => {
    const match = line.match(/^\s*import\s+(?:.*?\s+from\s+)?["']([^"']+)["']/);
    return match ? [match[1]] : [];
  });
}

function generatedImports(source) {
  const start = source.indexOf(GENERATED_NODE_IMPORTS_START);
  const end = source.indexOf(GENERATED_NODE_IMPORTS_END);
  if (start < 0 || end < start) return [];
  return importedPaths(source.slice(start, end));
}

function activeSceneNodeIds(source) {
  const start = source.indexOf(SCENE_NODES_START);
  const end = source.indexOf(SCENE_NODES_END);
  if (start < 0 || end < start) return null;
  const encodedIds = source.slice(start + SCENE_NODES_START.length, end).trim();
  const ids = JSON.parse(encodedIds);
  if (!Array.isArray(ids) || ids.some((id) => !Number.isSafeInteger(id) || id < 1)) {
    throw new Error("The generated active scene node list in index.js is invalid.");
  }
  return new Set(ids);
}

function sourceWithoutGeneratedImports(source, asset, nodeAssets) {
  const start = source.indexOf(GENERATED_SCRIPT_IMPORTS_START);
  const end = source.indexOf(GENERATED_SCRIPT_IMPORTS_END);
  if (start >= 0 && end >= start) {
    return `${source.slice(0, start)}${source.slice(end + GENERATED_SCRIPT_IMPORTS_END.length)}`.trimStart();
  }

  const nodePaths = new Set(nodeAssets.map((nodeAsset) => nodeAsset.details.path));
  const lines = source.split(/\r?\n/);
  let firstSourceLine = 0;
  while (firstSourceLine < lines.length) {
    const line = lines[firstSourceLine];
    if (!line.trim()) {
      firstSourceLine += 1;
      continue;
    }
    const modulePath = importedPaths(line)[0];
    if (!modulePath || !nodePaths.has(resolveModulePath(String(asset.details.path), modulePath))) break;
    firstSourceLine += 1;
  }
  return lines.slice(firstSourceLine).join("\n");
}

function nodeIdForAsset(asset) {
  if (Number.isSafeInteger(asset.details.nodeId) && asset.details.nodeId > 0) {
    return asset.details.nodeId;
  }
  const match = asset.name.match(/-(\d+)\.js$/i);
  return match ? Number(match[1]) : null;
}

function latestAssetsByKey(assets, keyForAsset) {
  const latest = new Map();
  for (const asset of assets) {
    const key = keyForAsset(asset);
    const current = latest.get(key);
    if (!current || asset.createdAt > current.createdAt) latest.set(key, asset);
  }
  return [...latest.values()];
}

function uniqueNodeAssets(assets) {
  return latestAssetsByKey(
    latestAssetsByKey(assets, (asset) => asset.details.path),
    (asset) => nodeIdForAsset(asset) ?? asset.id,
  );
}

function nodeStateForAsset(context, asset, scriptSource) {
  const encodedState = asset.details.editorNode;
  if (typeof encodedState === "string") {
    const state = JSON.parse(encodedState);
    if (
      typeof state !== "object" ||
      state === null ||
      !Number.isSafeInteger(state.id) ||
      typeof state.type !== "string" ||
      !context.nodeDefinitions[state.type] ||
      typeof state.name !== "string" ||
      state.parentId !== null && !Number.isSafeInteger(state.parentId)
    ) {
      throw new Error(`Saved node data for ${asset.name} is invalid.`);
    }
    return { ...state, scriptAssetId: asset.id, scriptSource };
  }

  const id = nodeIdForAsset(asset);
  if (id === null) throw new Error(`Could not restore a node ID from ${asset.name}.`);
  const name = typeof asset.details.nodeName === "string"
    ? asset.details.nodeName
    : asset.name.replace(/-\d+\.js$/i, "");
  const type = typeof asset.details.nodeType === "string" && context.nodeDefinitions[asset.details.nodeType]
    ? asset.details.nodeType
    : context.nodeDefinitions[name]
      ? name
      : Object.keys(context.nodeDefinitions).find((candidate) => asset.name.startsWith(`${candidate}-`)) ?? "Node2D";

  return {
    id,
    name,
    type,
    parentId: null,
    x: 0,
    y: 0,
    rotation: 0,
    scale: 1,
    visible: true,
    scriptAssetId: asset.id,
    scriptSource,
    animationConnections: [],
  };
}

function wouldCreateParentCycle(nodesById, parentId, childId) {
  let currentId = parentId;
  const visited = new Set();
  while (currentId !== null && !visited.has(currentId)) {
    if (currentId === childId) return true;
    visited.add(currentId);
    currentId = nodesById.get(currentId)?.parentId ?? null;
  }
  return false;
}

async function restoreProjectScene(context, projectFolderId) {
  const isProjectOpen = typeof projectFolderId === "string";
  if (!isProjectOpen && context.nodes.value.length) return false;
  await context.refreshAssets();
  if (!isProjectOpen && context.nodes.value.length) return false;

  const nodeAssets = context.assets.value.filter((asset) =>
    asset.kind === "script" &&
    asset.details.source === "2D Node Script" &&
    typeof asset.details.path === "string",
  );
  const selectedLocation = context.fileSystemPanel.value
    ?.getSelectedFolderAssetLocation("index.js");
  const selectedFolderId = projectFolderId ?? selectedLocation?.folderId;
  const projectDirectory = isProjectOpen && selectedLocation
    ? directoryPath(selectedLocation.path)
    : null;
  if (!nodeAssets.length && !isProjectOpen) return false;

  const entries = context.assets.value.filter((asset) =>
    asset.name === "index.js" &&
    asset.kind === "script" &&
    typeof asset.details.path === "string",
  );
  const candidates = await Promise.all(entries.map(async (entry) => {
    const stored = await context.getProjectAsset(entry.id);
    if (!stored) return null;
    const source = await stored.blob.text();
    const directory = directoryPath(entry.details.path);
    const inProject = uniqueNodeAssets(
      nodeAssets.filter((asset) => isWithinDirectory(asset.details.path, directory)),
    );
    if (!inProject.length) return null;
    const importedNodePaths = new Set(
      generatedImports(source)
        .map((path) => resolveModulePath(entry.details.path, path))
        .filter((path) => typeof path === "string"),
    );
    const importedNodeAssets = uniqueNodeAssets(
      inProject.filter((asset) => importedNodePaths.has(asset.details.path)),
    );
    return {
      entry,
      inProject,
      importedNodeAssets,
      activeNodeIds: activeSceneNodeIds(source),
      selected: entry.details.folderId === selectedFolderId,
    };
  }));
  const availableCandidates = candidates
    .filter(Boolean)
    .filter((candidate) =>
      !isProjectOpen ||
      candidate.entry.details.folderId === projectFolderId ||
      projectDirectory !== null && isWithinDirectory(candidate.entry.details.path, projectDirectory),
    );
  const candidate = availableCandidates
    .sort((left, right) =>
      Number(right.selected) - Number(left.selected) ||
      (right.activeNodeIds?.size ?? 0) - (left.activeNodeIds?.size ?? 0) ||
      right.importedNodeAssets.length - left.importedNodeAssets.length ||
      right.inProject.length - left.inProject.length ||
      right.entry.createdAt - left.entry.createdAt,
    )[0];

  if (candidate?.activeNodeIds?.size === 0) {
    if (!isProjectOpen) return false;
    await context.replaceSceneNodes([]);
    context.saveActiveTabSnapshot();
    context.log(`Opened ${selectedLocation?.folderName ?? "project"} with no scene nodes.`);
    return true;
  }
  let selectedNodeAssets = candidate?.activeNodeIds
    ? uniqueNodeAssets(
      candidate.importedNodeAssets.filter((asset) => candidate.activeNodeIds.has(nodeIdForAsset(asset))),
    )
    : candidate?.importedNodeAssets.length
      ? candidate.importedNodeAssets
      : candidate?.inProject ?? [];
  if (!candidate && isProjectOpen) {
    selectedNodeAssets = uniqueNodeAssets(nodeAssets.filter((asset) =>
      asset.details.folderId === projectFolderId ||
      projectDirectory !== null && isWithinDirectory(asset.details.path, projectDirectory),
    ));
  }
  if (candidate?.activeNodeIds?.size && selectedNodeAssets.length !== candidate.activeNodeIds.size) {
    const restoredIds = new Set(selectedNodeAssets.map((asset) => nodeIdForAsset(asset)));
    const missingIds = [...candidate.activeNodeIds].filter((id) => !restoredIds.has(id));
    throw new Error(`Could not restore node scripts with IDs: ${missingIds.join(", ")}.`);
  }
  if (!selectedNodeAssets.length && isProjectOpen) {
    await context.replaceSceneNodes([]);
    context.saveActiveTabSnapshot();
    context.log(`Opened ${selectedLocation?.folderName ?? "project"} with no scene nodes.`);
    return true;
  }
  if (!selectedNodeAssets.length && !isProjectOpen) {
    const groups = new Map();
    for (const asset of nodeAssets) {
      const key = String(asset.details.folderId ?? directoryPath(asset.details.path));
      groups.set(key, [...(groups.get(key) ?? []), asset]);
    }
    selectedNodeAssets = uniqueNodeAssets(
      [...groups.values()].sort((left, right) =>
        right.length - left.length ||
        Math.max(...right.map((asset) => asset.createdAt)) - Math.max(...left.map((asset) => asset.createdAt)),
      )[0] ?? [],
    );
  }
  if (!selectedNodeAssets.length) return false;

  const selectedPaths = new Set(selectedNodeAssets.map((asset) => asset.details.path));
  const restoredNodes = [];
  const sourcesById = new Map();
  const nodeAssetById = new Map();
  const savedStateIds = new Set();
  for (const asset of selectedNodeAssets) {
    const stored = await context.getProjectAsset(asset.id);
    if (!stored) throw new Error(`The node script ${asset.name} is no longer available.`);
    const storedSource = await stored.blob.text();
    const scriptSource = sourceWithoutGeneratedImports(storedSource, asset, selectedNodeAssets);
    const node = nodeStateForAsset(context, asset, scriptSource);
    if (nodeAssetById.has(node.id)) throw new Error(`Multiple saved scripts use node ID ${node.id}.`);
    if (typeof asset.details.editorNode === "string") savedStateIds.add(node.id);
    restoredNodes.push(node);
    sourcesById.set(node.id, storedSource);
    nodeAssetById.set(node.id, asset);
  }

  const nodesById = new Map(restoredNodes.map((node) => [node.id, node]));
  for (const node of restoredNodes) {
    if (savedStateIds.has(node.id)) continue;
    const asset = nodeAssetById.get(node.id);
    for (const modulePath of importedPaths(sourcesById.get(node.id) ?? "")) {
      const targetPath = resolveModulePath(String(asset.details.path), modulePath);
      if (!selectedPaths.has(targetPath)) continue;
      const childAsset = selectedNodeAssets.find((candidateAsset) => candidateAsset.details.path === targetPath);
      const childId = childAsset ? nodeIdForAsset(childAsset) : null;
      const child = childId === null ? undefined : nodesById.get(childId);
      if (
        !child ||
        savedStateIds.has(child.id) ||
        child.parentId !== null ||
        wouldCreateParentCycle(nodesById, node.id, child.id)
      ) {
        continue;
      }
      child.parentId = node.id;
    }
  }

  await context.replaceSceneNodes(restoredNodes);
  context.saveActiveTabSnapshot();
  context.log(`Restored ${restoredNodes.length} scene node${restoredNodes.length === 1 ? "" : "s"} from project scripts.`);
  return true;
}

export async function restoreSceneFromScripts(context, projectFolderId) {
  if (typeof projectFolderId !== "string") return restoreProjectScene(context);
  if (context.sceneSwitching.value) return false;
  context.sceneSwitching.value = true;
  try {
    return await restoreProjectScene(context, projectFolderId);
  } finally {
    context.sceneSwitching.value = false;
  }
}
