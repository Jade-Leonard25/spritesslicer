export async function renameEditorNode(context, nodeId, name) {
  const node = context.nodes.value.find((item) => item.id === nodeId);
  if (!node) return;
  const nextName = name.trim() || node.type;
  if (node.name === nextName) return;
  const previousName = node.name;
  const previousSource = node.scriptSource;
  const hadDefaultSource = previousSource === undefined ||
    previousSource === context.defaultNodeScript(node);
  node.name = nextName;
  if (hadDefaultSource) node.scriptSource = context.defaultNodeScript(node);
  try {
    await context.syncNodeScript(node, { syncImports: false });
    for (const connectedNode of context.nodes.value) {
      if (connectedNode.id === node.id || !connectedNode.animationConnections?.includes(node.id)) continue;
      await context.saveNodeScriptFile(
        connectedNode,
        connectedNode.scriptSource ?? context.defaultNodeScript(connectedNode),
      );
    }
      if (node.parentId !== null) await context.syncNodeScriptParents([node.parentId]);
    await context.syncProjectNodeImports();
  } catch (error) {
    node.name = previousName;
    node.scriptSource = previousSource;
    try {
      await context.syncNodeScript(node, { syncImports: false });
      for (const connectedNode of context.nodes.value) {
        if (connectedNode.id === node.id || !connectedNode.animationConnections?.includes(node.id)) continue;
        await context.saveNodeScriptFile(
          connectedNode,
          connectedNode.scriptSource ?? context.defaultNodeScript(connectedNode),
        );
      }
        if (node.parentId !== null) await context.syncNodeScriptParents([node.parentId]);
      await context.syncProjectNodeImports();
    } catch (rollbackError) {
      context.log(`Could not restore ${previousName}'s script imports: ${rollbackError instanceof Error ? rollbackError.message : "unknown error"}`);
    }
    context.assetError.value = error instanceof Error ? error.message : "Could not update the renamed node script.";
    context.log(`Could not rename ${previousName}: ${context.assetError.value}`);
    return;
  }
  context.recordHistory(`Renamed ${previousName} to ${nextName}`);
  context.log(`Renamed ${previousName} to ${nextName}.`);
}
