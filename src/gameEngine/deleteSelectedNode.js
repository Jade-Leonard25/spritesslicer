import { createSceneGraph } from "./sceneGraph.js";

export async function deleteSelectedNode(context) {
  const selected = context.selectedNode.value;
  if (!selected) return;
  const graph = createSceneGraph(context.nodes.value);
  const removedNodes = graph.collectBranch(selected.id);
  const removedIds = new Set(removedNodes.map((node) => node.id));
  removedNodes.sort((a, b) => graph.depthOf(b) - graph.depthOf(a));
  for (const node of removedNodes) context.gameViewport.value?.removeEditorNode(String(node.id));
  context.nodes.value = context.nodes.value.filter((node) => !removedIds.has(node.id));
  for (const node of context.nodes.value) {
    const remainingConnections = (node.animationConnections ?? []).filter((id) => !removedIds.has(id));
    if (remainingConnections.length === (node.animationConnections ?? []).length) continue;
    node.animationConnections = remainingConnections;
    if (node.scriptSource !== undefined) {
      try {
        await context.saveNodeScriptFile(node, node.scriptSource);
      } catch (error) {
        const message = error instanceof Error ? error.message : "Could not update a connected node script.";
        context.assetError.value = message;
        context.log(`Could not update ${node.name}'s script imports: ${message}`);
      }
    }
  }
  context.selectedNodeId.value = context.nodes.value.some((node) => node.id === selected.parentId)
    ? selected.parentId
    : context.nodes.value.find((node) => node.parentId === null)?.id ?? null;
  context.recordHistory(`Deleted ${selected.name}`);
  context.log(`${selected.name} deleted.`);
}
