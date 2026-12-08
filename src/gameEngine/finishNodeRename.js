export function finishNodeRename(context, nodeId) {
  if (context.renamingNodeId.value === nodeId) context.renamingNodeId.value = null;
}
