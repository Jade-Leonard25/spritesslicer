export function toggleNodeBranch(context, nodeId) {
  const graph = context.createSceneGraph(context.nodes.value);
  const node = graph.nodeById.get(nodeId);
  if (!node || !graph.hasChildren(node.id)) return;
  const next = new Set(context.collapsedNodeIds.value);
  if (next.has(node.id)) next.delete(node.id);
  else next.add(node.id);
  context.collapsedNodeIds.value = next;
}
