export function handleViewportContextAction(context, action) {
  const menu = context.viewportContextMenu.value;
  context.viewportContextMenu.value = null;
  if (!menu) return;
  const worldPosition = context.snapToGrid.value
    ? {
        x: Math.round(menu.worldX / context.gridSize.value) * context.gridSize.value,
        y: Math.round(menu.worldY / context.gridSize.value) * context.gridSize.value,
      }
    : { x: menu.worldX, y: menu.worldY };
  if (action === "add-node-here") {
    context.nodePlacementWorld.value = worldPosition;
    context.nodePickerScope.value = context.nodes.value.length ? "child" : "root";
  } else if (action === "instantiate-scene-here") {
    context.pendingInstantiationPosition.value = worldPosition;
    context.pendingInstantiationParentId.value = null;
    context.instantiateScenePicker.value?.click();
  } else if (action === "move-node-here") {
    const node = context.selectedNode.value;
    const viewport = context.gameViewport.value;
    if (!node || !viewport) return;
    try {
      const parent = node.parentId === null
        ? null
        : context.nodes.value.find((candidate) => candidate.id === node.parentId) ?? null;
      const position = parent
        ? viewport.worldToNodeLocal(String(parent.id), worldPosition.x, worldPosition.y)
        : worldPosition;
      node.x = position.x;
      node.y = position.y;
      viewport.setNodeTransform(String(node.id), position);
      context.recordHistory(`Moved ${node.name} to viewport position`);
      context.log(`${node.name} moved to the selected viewport position.`);
    } catch (error) {
      context.assetError.value = error instanceof Error ? error.message : "Could not move the selected node.";
    }
  }
}
