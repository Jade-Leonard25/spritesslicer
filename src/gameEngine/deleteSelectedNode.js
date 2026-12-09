import { createSceneGraph } from "./sceneGraph.js";

export async function deleteSelectedNode(context, nodeId) {
  const selected = nodeId === undefined
    ? context.selectedNode.value
    : context.nodes.value.find((node) => node.id === nodeId);
  if (!selected) return;
  const graph = createSceneGraph(context.nodes.value);
  const removedNodes = graph.collectBranch(selected.id);
  const removedIds = new Set(removedNodes.map((node) => node.id));
  const removedScriptAssets = removedNodes
    .map((node) => context.assets.value.find((asset) => asset.id === node.scriptAssetId))
    .filter(Boolean);
  const removedScriptFolderId = removedScriptAssets
    .map((asset) => asset.details.folderId)
    .find((folderId) => typeof folderId === "string");
  const removedScriptPath = removedScriptAssets
    .map((asset) => asset.details.path)
    .find((path) => typeof path === "string");
  removedNodes.sort((a, b) => graph.depthOf(b) - graph.depthOf(a));
  for (const node of removedNodes) context.gameViewport.value?.removeEditorNode(String(node.id));
  context.nodes.value = context.nodes.value.filter((node) => !removedIds.has(node.id));
  const failedScriptDeletes = [];
  for (const node of removedNodes) {
    if (!node.scriptAssetId) continue;
    try {
      await context.deleteProjectAsset(node.scriptAssetId);
    } catch (error) {
      failedScriptDeletes.push(
        `${node.name}: ${error instanceof Error ? error.message : "Could not delete its script file."}`,
      );
    }
  }
  if (removedNodes.some((node) => node.scriptAssetId)) await context.refreshAssets();
  if (failedScriptDeletes.length) {
    context.assetError.value = `Some node script files could not be deleted: ${failedScriptDeletes.join("; ")}`;
    context.log(context.assetError.value);
  }
  for (const node of context.nodes.value) {
    const remainingConnections = (node.animationConnections ?? []).filter((id) => !removedIds.has(id));
    if (remainingConnections.length === (node.animationConnections ?? []).length) continue;
    node.animationConnections = remainingConnections;
    if (node.scriptSource !== undefined) {
      try {
        await context.saveNodeScriptFile(node, node.scriptSource);
      } catch (error) {
        const message = error instanceof Error ? error.message : "Could not update a connected node script.";
        context.assetError.value = message;
        context.log(`Could not update ${node.name}'s script imports: ${message}`);
      }
    }
  }
  const affectedParentIds = removedNodes.flatMap((node) =>
    node.parentId !== null && !removedIds.has(node.parentId) ? [node.parentId] : [],
  );
  try {
    await context.syncNodeScriptParents(affectedParentIds);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not update parent script imports.";
    context.assetError.value = message;
    context.log(`Parent script imports could not be updated: ${message}`);
  }
  try {
    await context.syncProjectNodeImports(
      undefined,
      removedScriptFolderId,
      undefined,
      removedScriptPath,
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not update the Vite entry imports.";
    context.assetError.value = message;
    context.log(`Node imports could not be updated: ${message}`);
  }
  context.selectedNodeId.value = context.nodes.value.some((node) => node.id === selected.parentId)
    ? selected.parentId
    : context.nodes.value.find((node) => node.parentId === null)?.id ?? null;
  if (removedIds.has(context.editingScriptNodeId.value)) {
    context.scriptEditorOpen.value = false;
    context.editingScriptAssetId.value = null;
    context.editingScriptNodeId.value = null;
  }
  context.recordHistory(`Deleted ${selected.name}`);
  context.log(`${selected.name} deleted.`);
}
