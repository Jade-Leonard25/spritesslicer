const IMPORTS_START = "// FrameSlice generated node imports:start";
const IMPORTS_END = "// FrameSlice generated node imports:end";
const SCENE_NODES_START = "// FrameSlice active scene nodes:start";
const SCENE_NODES_END = "// FrameSlice active scene nodes:end";

function relativeModulePath(fromPath, toPath) {
  const from = fromPath.replace(/^res:\/\//, "").split("/");
  from.pop();
  const to = toPath.replace(/^res:\/\//, "").split("/");
  let shared = 0;
  while (shared < from.length && shared < to.length && from[shared] === to[shared]) {
    shared += 1;
  }
  const relative = [
    ...from.slice(shared).map(() => ".."),
    ...to.slice(shared),
  ].join("/");
  return relative.startsWith(".") ? relative : `./${relative}`;
}

function directoryPath(path) {
  return path.slice(0, path.lastIndexOf("/") + 1);
}

function isWithinDirectory(path, directory) {
  return typeof path === "string" && path.startsWith(directory);
}

function replaceGeneratedImports(source, imports) {
  const block = `${IMPORTS_START}\n${imports.join("\n")}\n${IMPORTS_END}`;
  const start = source.indexOf(IMPORTS_START);
  const end = source.indexOf(IMPORTS_END);
  if (start >= 0 && end >= start) {
    return `${source.slice(0, start)}${block}${source.slice(end + IMPORTS_END.length)}`;
  }
  return `${source.trimEnd()}\n\n${block}\n`;
}

function replaceActiveSceneNodes(source, nodeIds) {
  const block = `${SCENE_NODES_START}\n${JSON.stringify(nodeIds)}\n${SCENE_NODES_END}`;
  const start = source.indexOf(SCENE_NODES_START);
  const end = source.indexOf(SCENE_NODES_END);
  if (start >= 0 && end >= start) {
    return `${source.slice(0, start)}${block}${source.slice(end + SCENE_NODES_END.length)}`;
  }
  return `${source.trimEnd()}\n\n${block}\n`;
}

export async function syncProjectNodeImports(
  context,
  additionalNode,
  preferredFolderId,
  entryAssetId,
  preferredPath,
) {
  await context.refreshAssets();
  const sceneNodes = new Map(context.nodes.value.map((node) => [node.id, node]));
  if (additionalNode) sceneNodes.set(additionalNode.id, additionalNode);
  const scriptIds = new Set(
    [...sceneNodes.values()].flatMap((node) => node.scriptAssetId ? [node.scriptAssetId] : []),
  );
  const nodeAssets = context.assets.value.filter((asset) =>
    scriptIds.has(asset.id) && asset.kind === "script" && typeof asset.details.path === "string",
  );
  const activeEntry = context.assets.value.find((asset) =>
    asset.id === entryAssetId && asset.name === "index.js" && asset.kind === "script",
  );
  const selectedFolderId = context.fileSystemPanel.value
    ?.getSelectedFolderAssetLocation("index.js").folderId;
  const entries = context.assets.value.filter((asset) =>
    asset.kind === "script" &&
    asset.name === "index.js" &&
    typeof asset.details.path === "string",
  );
  const preferredFolderEntry = [
    preferredFolderId,
    ...nodeAssets.map((asset) => asset.details.folderId),
    selectedFolderId,
  ]
    .filter((folderId) => typeof folderId === "string")
    .map((folderId) => entries.find((asset) => asset.details.folderId === folderId))
    .find(Boolean);
  const targetPaths = [
    preferredPath,
    ...nodeAssets.map((asset) => asset.details.path),
  ].filter((path) => typeof path === "string");
  const pathEntry = entries
    .map((asset) => ({
      asset,
      directory: directoryPath(asset.details.path),
    }))
    .filter(({ directory }) => targetPaths.some((path) => isWithinDirectory(path, directory)))
    .sort((left, right) => right.directory.length - left.directory.length)[0]?.asset;
  const entry = activeEntry ?? preferredFolderEntry ?? pathEntry;
  if (!entry) return;

  const entryDirectory = directoryPath(entry.details.path);
  const imports = nodeAssets
    .filter((asset) =>
      asset.details.folderId === entry.details.folderId ||
      isWithinDirectory(asset.details.path, entryDirectory),
    )
    .map((asset) => `import ${JSON.stringify(relativeModulePath(entry.details.path, String(asset.details.path)))};`)
    .sort();
  const activeNodeIds = [...sceneNodes.values()]
    .filter((node) => node.scriptAssetId && scriptIds.has(node.scriptAssetId))
    .map((node) => node.id)
    .sort((left, right) => left - right);
  const storedEntry = await context.getProjectAsset(entry.id);
  if (!storedEntry) throw new Error("The project index.js file is no longer available.");
  const source = await storedEntry.blob.text();
  const updatedSource = replaceActiveSceneNodes(
    replaceGeneratedImports(source, imports),
    activeNodeIds,
  );
  if (updatedSource === source) return;
  await context.saveProjectAsset({
    id: entry.id,
    blob: new Blob([updatedSource], { type: storedEntry.mimeType }),
    name: entry.name,
    kind: entry.kind,
    details: { ...entry.details },
  });
  if (
    (context.editingScriptAssetId?.value === entry.id || entryAssetId === entry.id) &&
    context.scriptEditorOpen?.value
  ) {
    context.standaloneScriptSource.value = updatedSource;
  }
  await context.refreshAssets();
}

export async function syncNodeScript(context, node, options = {}) {
  if (node.scriptSource === undefined) {
    node.scriptSource = context.defaultNodeScript(node);
  }
  node.animationConnections ??= [];
  await context.saveNodeScriptFile(node, node.scriptSource);
  if (options.syncImports !== false) {
    await context.syncProjectNodeImports(node);
  }
}

export async function syncNodeScriptParents(context, parentIds) {
  const parentNodes = [...new Set(parentIds)]
    .map((parentId) => context.nodes.value.find((node) => node.id === parentId))
    .filter((node) => node?.scriptAssetId && node.scriptSource !== undefined);
  for (const node of parentNodes) {
    await context.saveNodeScriptFile(node, node.scriptSource);
  }
  if (parentNodes.length) await context.refreshAssets();
}
