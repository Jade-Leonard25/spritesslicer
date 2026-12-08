export async function openNodeScript(context, node) {
  if (!node) return;
  if (node.scriptSource === undefined) {
    node.scriptSource = context.defaultNodeScript(node);
    node.animationConnections = [];
  }
  try {
    await context.saveNodeScriptFile(node, node.scriptSource);
    await context.refreshAssets();
    context.selectedNodeId.value = node.id;
    context.editingScriptNodeId.value = node.id;
    context.editingScriptAssetId.value = null;
    context.scriptEditorOpen.value = true;
    context.assetError.value = "";
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not create the node script.";
    context.assetError.value = message;
    context.log(`Script setup failed: ${message}`);
  }
}
