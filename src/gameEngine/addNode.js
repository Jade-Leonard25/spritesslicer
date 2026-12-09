export async function addNode(context, type, position = { x: 0, y: 0 }) {
  if (!context.nodes.value.length) {
    await context.createRoot(type, position);
    return;
  }
  const parent = context.selectedNode.value ?? context.nodes.value[0];
  if (type === "CharacterController2D" && parent.type !== "CharacterBody2D") {
    context.log("Select a CharacterBody2D node before adding its CharacterController2D child.");
    return;
  }
  if (
    type === "CharacterController2D" &&
    context.nodes.value.some((node) => node.type === "CharacterController2D" && node.parentId === parent.id)
  ) {
    context.log(`${parent.name} already has a CharacterController2D child.`);
    return;
  }
  if (!(await context.ensureNodeRegistered(parent))) return;
  const node = {
    id: context.nextNodeId(),
    name: type,
    type,
    parentId: parent.id,
    x: position.x,
    y: position.y,
    rotation: 0,
    scale: 1,
    visible: true,
    ...(type === "CharacterController2D"
      ? {
          movementSpeed: 200,
          moveUp: "w",
          moveDown: "s",
          moveLeft: "a",
          moveRight: "d",
        }
      : {}),
  };
  if (!(await context.registerEditorNode(node))) return;
  try {
    await context.syncNodeScript(node);
  } catch (error) {
    context.gameViewport.value?.removeEditorNode(String(node.id));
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
    return;
  }
  context.nodes.value.push(node);
  try {
    await context.syncNodeScriptParents([parent.id]);
  } catch (error) {
    context.assetError.value = error instanceof Error ? error.message : "Could not update the parent script imports.";
    context.log(`Node was added, but its parent script could not be updated: ${context.assetError.value}`);
  }
  context.selectedNodeId.value = node.id;
  context.nodePickerScope.value = null;
  context.nodeFilter.value = "";
  context.recordHistory(`Added ${type} to ${parent.name}`);
  context.log(`${type} added to ${parent.name}.`);
}
