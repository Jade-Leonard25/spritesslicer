import { createSceneGraph } from "./sceneGraph.js";

export function getVisibleNodes(context) {
  const graph = createSceneGraph(context.nodes.value);
  const search = context.nodeFilter.value.trim().toLowerCase();
  const matchingNodes = search
    ? context.nodes.value.filter((node) => `${node.name} ${node.type}`.toLowerCase().includes(search))
    : graph.visibleNodes(context.collapsedNodeIds.value);
  return matchingNodes.map((node) => ({
    ...node,
    depth: graph.depthOf(node),
    hasChildren: graph.hasChildren(node.id),
  }));
}
