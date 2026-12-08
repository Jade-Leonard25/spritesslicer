export async function chooseNodeType(context, type) {
  const scope = context.nodePickerScope.value;
  const placement = context.nodePlacementWorld.value;
  context.nodePlacementWorld.value = null;
  context.nodePickerScope.value = null;
  if (placement) {
    try {
      if (scope === "child" && context.nodes.value.length) {
        const parent = context.selectedNode.value ?? context.nodes.value[0];
        const localPosition = parent && context.gameViewport.value
          ? context.gameViewport.value.worldToNodeLocal(String(parent.id), placement.x, placement.y)
          : placement;
        await context.addNode(type, localPosition);
      } else {
        await context.createRoot(type, placement);
      }
    } catch (error) {
      context.assetError.value = error instanceof Error ? error.message : "Could not create a node at this position.";
    }
    return;
  }
  if (scope === "child" && context.nodes.value.length) await context.addNode(type);
  else await context.createRoot(type);
}
