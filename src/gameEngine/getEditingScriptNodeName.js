export function getEditingScriptNodeName(context) {
  return context.editingScriptNode.value?.name ?? context.editingScriptAsset.value?.name ?? "Script";
}
