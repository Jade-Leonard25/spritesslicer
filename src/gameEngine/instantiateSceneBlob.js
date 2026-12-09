import { createSceneGraph } from "./sceneGraph.js";

export async function instantiateSceneBlob(context, blob, sourceName, position, parentNodeId = null) {
  if (blob.size > context.maxSceneFileBytes) {
    throw new Error("Scene files must be smaller than 256 MB.");
  }
  let source;
  try {
    source = JSON.parse(await blob.text());
  } catch {
    throw new Error("This scene file contains invalid JSON.");
  }
  const parsed = context.parseSceneFile(source);
  const instanceParent = parentNodeId === null
    ? null
    : context.nodes.value.find((node) => node.id === parentNodeId) ?? null;
  if (parentNodeId !== null && !instanceParent) {
    throw new Error("The target node for this child scene no longer exists.");
  }
  if (context.nodes.value.length + parsed.nodes.length > context.maxSceneNodes) {
    throw new Error(`The current scene would exceed the ${context.maxSceneNodes.toLocaleString()} node limit.`);
  }
  const combinedScriptBytes = [...context.nodes.value, ...parsed.nodes].reduce(
    (total, node) => total + (node.scriptSource ? new TextEncoder().encode(node.scriptSource).byteLength : 0),
    0,
  );
  if (combinedScriptBytes > context.maxSceneScriptBytes) {
    throw new Error("Instantiating this scene would exceed the 64 MB combined script limit.");
  }
  const assetIds = new Map();
  const importedAssetIds = [];
  const previousNextNodeId = context.currentNextNodeId();
  const previousSelectedNodeId = context.selectedNodeId.value;
  const idMap = new Map(parsed.nodes.map((node) => [node.id, context.nextNodeId()]));
  const importedNodes = [];
  const firstRoot = parsed.nodes.find((node) => node.parentId === null);
  const rootOffset = firstRoot
    ? { x: position.x - firstRoot.x, y: position.y - firstRoot.y }
    : position;

  try {
    if (parsed.version >= 2) {
      for (const embeddedAsset of parsed.assets) {
        const imageBlob = context.base64ToBlob(embeddedAsset.base64, embeddedAsset.mimeType);
        const imported = await context.saveProjectAsset({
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
        const asset = await context.getProjectAsset(assetId);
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
        x: node.parentId === null ? node.x + rootOffset.x : node.x,
        y: node.parentId === null ? node.y + rootOffset.y : node.y,
        assetId,
        scriptAssetId: undefined,
        animationConnections: connections,
      });
    }

    context.nodes.value = [...context.nodes.value, ...importedNodes];
    await context.mountSceneNodes(importedNodes);
    if (instanceParent) await context.syncNodeScriptParents([instanceParent.id]);
    context.sortSceneTree();
    context.selectedNodeId.value =
      importedNodes.find((node) => node.parentId === null)?.id ?? importedNodes[0]?.id ?? context.selectedNodeId.value;
    await context.refreshAssets();
    context.recordHistory(`Instantiated scene ${sourceName}`);
    context.assetError.value = "";
    context.log(`Instantiated ${sourceName} with ${importedNodes.length} node${importedNodes.length === 1 ? "" : "s"}.`);
  } catch (error) {
    const viewport = context.gameViewport.value;
    const importedGraph = createSceneGraph(importedNodes);
    for (const node of [...importedNodes].sort((a, b) => importedGraph.depthOf(b) - importedGraph.depthOf(a))) {
      viewport?.removeEditorNode(String(node.id));
    }
    const importedScriptIds = importedNodes.flatMap((node) => node.scriptAssetId ? [node.scriptAssetId] : []);
    context.nodes.value = context.nodes.value.filter((node) => !importedNodes.some((imported) => imported.id === node.id));
    if (importedNodes.some((node) => node.id === context.selectedNodeId.value)) {
      context.selectedNodeId.value = previousSelectedNodeId;
    }
    context.setNextNodeId(previousNextNodeId);
    const cleanupResults = await Promise.allSettled(
      [...importedAssetIds, ...importedScriptIds].map((assetId) => context.deleteProjectAsset(assetId)),
    );
    await context.refreshAssets();
    if (cleanupResults.some((result) => result.status === "rejected")) {
      throw new Error(
        `${error instanceof Error ? error.message : "Could not instantiate this scene."} Some imported assets could not be cleaned up.`,
      );
    }
    throw error;
  }
}
