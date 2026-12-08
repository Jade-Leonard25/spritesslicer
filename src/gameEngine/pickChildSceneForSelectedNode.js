export function pickChildSceneForSelectedNode(context) {
  const node = context.selectedNode.value;
  if (!node) return;
  context.pendingInstantiationPosition.value = { x: 0, y: 0 };
  context.pendingInstantiationParentId.value = node.id;
  context.instantiateScenePicker.value?.click();
}
