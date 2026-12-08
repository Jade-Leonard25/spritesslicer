export function getEditingScriptNode(context) {
  return context.nodes.value.find((node) => node.id === context.editingScriptNodeId.value) ?? null;
}
