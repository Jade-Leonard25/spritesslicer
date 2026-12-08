export function getGeneratedScriptImports(context) {
  const node = context.editingScriptNode.value;
  return node ? context.getGeneratedImports(node) : "";
}
