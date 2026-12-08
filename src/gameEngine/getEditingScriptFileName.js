export function getEditingScriptFileName(context) {
  const node = context.editingScriptNode.value;
  return node ? context.nodeScriptFileName(node) : context.editingScriptAsset.value?.name ?? "";
}
