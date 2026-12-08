export function getSelectedNodeDefinition(context) {
  return context.selectedNode.value ? context.nodeDefinitions[context.selectedNode.value.type] : null;
}
