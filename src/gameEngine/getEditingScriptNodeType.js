export function getEditingScriptNodeType(context) {
  return context.editingScriptNode.value?.type ?? "";
}
