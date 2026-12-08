export function updateNodeVisibility(context, event) {
  const input = event.target;
  const node = context.selectedNode.value;
  if (!(input instanceof HTMLInputElement) || !node) return;
  node.visible = input.checked;
  context.gameViewport.value?.setNodeVisible(String(node.id), node.visible);
}
