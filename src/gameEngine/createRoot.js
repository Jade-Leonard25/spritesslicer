export async function createRoot(context, type, position = { x: 0, y: 0 }) {
  if (context.nodes.value.length) return false;
  if (type === "CharacterController2D") {
    context.log("Add CharacterController2D as a child of CharacterBody2D.");
    return false;
  }
  const node = {
    id: context.nextNodeId(),
    name: type,
    type,
    parentId: null,
    x: position.x,
    y: position.y,
    rotation: 0,
    scale: 1,
    visible: true,
  };
  context.nodes.value = [node];
  context.selectedNodeId.value = node.id;
  context.nodePickerScope.value = null;
  context.nodeFilter.value = "";
  if (!(await context.registerEditorNode(node))) {
    context.nodes.value = [];
    context.selectedNodeId.value = null;
    return false;
  }
  try {
    await context.syncNodeScript(node);
  } catch (error) {
    context.gameViewport.value?.removeEditorNode(String(node.id));
    context.nodes.value = [];
    context.selectedNodeId.value = null;
    if (node.scriptAssetId) {
      try {
        await context.deleteProjectAsset(node.scriptAssetId);
        await context.refreshAssets();
        await context.syncProjectNodeImports();
      } catch (cleanupError) {
        context.log(`Could not clean up ${node.name}'s script: ${cleanupError instanceof Error ? cleanupError.message : "unknown error"}`);
      }
    }
    context.assetError.value = error instanceof Error ? error.message : `Could not create the ${type} script.`;
    context.log(`Could not create the ${type} script: ${context.assetError.value}`);
    return false;
  }
  context.recordHistory(`Created ${type} root`);
  context.log(type === "Node2D" ? "Node2D root created. No Camera2D node was added." : `${type} root created.`);
  return true;
}
