const GENERATED_IMPORTS_START = "// FrameSlice generated imports:start";
const GENERATED_IMPORTS_END = "// FrameSlice generated imports:end";

export function getEditingScriptSource(context) {
  const node = context.editingScriptNode.value;
  if (!node) return context.standaloneScriptSource.value;
  const imports = context.getGeneratedImports(node);
  if (!imports) return node.scriptSource ?? "";
  return `${GENERATED_IMPORTS_START}\n${imports}\n${GENERATED_IMPORTS_END}\n\n${node.scriptSource ?? ""}`;
}
