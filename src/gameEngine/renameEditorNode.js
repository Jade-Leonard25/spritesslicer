export function renameEditorNode(context, nodeId, name) {
  const node = context.nodes.value.find((item) => item.id === nodeId);
  if (!node) return;
  const nextName = name.trim() || node.type;
  if (node.name === nextName) return;
  const previousName = node.name;
  node.name = nextName;
  context.recordHistory(`Renamed ${previousName} to ${nextName}`);
  context.log(`Renamed ${previousName} to ${nextName}.`);
}
