export function updateSelectedNode(context, field, value) {
  if (!context.selectedNode.value) return;
  if (field === "name") {
    context.selectedNode.value.name = String(value).trim() || context.selectedNode.value.type;
    return;
  }
  const nextValue = Number(value);
  if (!Number.isFinite(nextValue)) return;
  context.selectedNode.value[field] = nextValue;
  context.gameViewport.value?.setNodeTransform(String(context.selectedNode.value.id), {
    x: context.selectedNode.value.x,
    y: context.selectedNode.value.y,
    rotation: context.selectedNode.value.rotation,
    scale: context.selectedNode.value.scale,
  });
}
