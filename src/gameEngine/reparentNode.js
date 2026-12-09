import { createSceneGraph } from "./sceneGraph.js";

export async function reparentNode(context, payload) {
  if (payload.sourceType === "asset") {
    void context.assignDroppedAssetToNode(payload);
    return;
  }
  const sourceId = Number(payload.sourceId);
  const targetId = Number(payload.targetId);
  const graph = createSceneGraph(context.nodes.value);
  const source = graph.nodeById.get(sourceId);
  const target = graph.nodeById.get(targetId);
  if (!source || !target || source.id === target.id) return;
  if (source.type === "CharacterController2D" && target.type !== "CharacterBody2D") {
    context.log("CharacterController2D must remain a child of CharacterBody2D.");
    return;
  }
  if (source.parentId === null) {
    context.assetError.value = "The root node cannot be moved beneath another node.";
    return;
  }
  if (source.parentId === target.id) return;

  const subtree = new Set(graph.collectBranch(source.id).map((node) => node.id));
  if (subtree.has(target.id)) {
    context.assetError.value = "A node cannot be moved beneath itself or one of its children.";
    return;
  }

  const viewport = context.gameViewport.value;
  if (!viewport) {
    context.assetError.value = "The 2D viewport is not ready to move this node.";
    return;
  }
  try {
    const previousParentId = source.parentId;
    viewport.reparentEditorNode(String(source.id), String(target.id));
    source.parentId = target.id;
    context.sortSceneTree();
    let parentScriptsSynced = true;
    try {
      await context.syncNodeScriptParents([previousParentId, target.id]);
    } catch (error) {
      parentScriptsSynced = false;
      context.assetError.value = error instanceof Error ? error.message : "Could not update parent script imports.";
      context.log(`Node was moved, but parent script imports could not be updated: ${context.assetError.value}`);
    }
    if (parentScriptsSynced) context.assetError.value = "";
    context.recordHistory(`Moved ${source.name} under ${target.name}`);
    context.log(`${source.name} moved under ${target.name}.`);
  } catch (error) {
    context.assetError.value = error instanceof Error ? error.message : "Could not move this node.";
    context.log(`Node move failed: ${context.assetError.value}`);
  }
}
