export function toggleSelectedBranch(context) {
  if (context.selectedNode.value) context.toggleNodeBranch(context.selectedNode.value.id);
}
