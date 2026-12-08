export function copySelectedBranch(context, cut = false) {
  const node = context.selectedNode.value;
  if (!node) return;
  context.nodeBranchClipboard.value = {
    nodes: context.cloneSceneNodes(context.getNodeBranch(node.id)),
    parentId: node.parentId,
  };
  if (cut) void context.deleteSelectedNode();
  else context.log(`Copied ${node.name} and its descendants.`);
}
