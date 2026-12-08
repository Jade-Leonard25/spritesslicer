export function getEditingScriptSource(context) {
  return context.editingScriptNode.value?.scriptSource ?? context.standaloneScriptSource.value;
}
