export function selectEditorNode(context, id) {
  const node = context.nodes.value.find((item) => String(item.id) === id);
  if (node) context.selectedNodeId.value = node.id;
}
