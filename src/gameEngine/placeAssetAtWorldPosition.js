export async function placeAssetAtWorldPosition(context, asset, worldX, worldY) {
  if (!context.nodes.value.length) await context.createRoot("Node2D");
  const root = context.nodes.value.find((node) => node.parentId === null);
  const viewport = context.gameViewport.value;
  if (!root || !viewport) throw new Error("Create a scene and wait for the viewport before dropping an image.");
  if (!(await context.ensureNodeRegistered(root))) {
    throw new Error(context.assetError.value || "The scene root could not be added to the 2D viewport.");
  }
  const position = viewport.worldToNodeLocal(String(root.id), worldX, worldY);
  const node = {
    id: context.nextNodeId(),
    name: asset.name.replace(/\.[^.]+$/, "") || "Sprite2D",
    type: "Sprite2D",
    parentId: root.id,
    x: position.x,
    y: position.y,
    rotation: 0,
    scale: 1,
    visible: true,
  };
  await context.assignImageToNode(node, asset);
  context.nodes.value.push(node);
  try {
    await context.syncNodeScriptParents([root.id]);
  } catch (error) {
    context.assetError.value = error instanceof Error ? error.message : "Could not update the parent script imports.";
    context.log(`Sprite was placed, but its parent script could not be updated: ${context.assetError.value}`);
  }
  context.selectedNodeId.value = node.id;
}
