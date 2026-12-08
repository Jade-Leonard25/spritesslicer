export function getSelectedNode(context) {
  return context.nodes.value.find((node) => node.id === context.selectedNodeId.value) ?? null;
}
