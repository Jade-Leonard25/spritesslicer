export async function deleteAsset(context, asset) {
  try {
    const attachedScriptNode = asset.kind === "script"
      ? context.nodes.value.find((node) => node.scriptAssetId === asset.id)
      : undefined;
    if (attachedScriptNode) {
      await context.deleteSelectedNode(attachedScriptNode.id);
      if (context.assets.value.some((entry) => entry.id === asset.id)) return;
      context.log(`${asset.name} deleted from project assets with ${attachedScriptNode.name}.`);
      return;
    }

    await context.deleteProjectAsset(asset.id);
    if (asset.kind === "script") {
      await context.syncProjectNodeImports(
        undefined,
        typeof asset.details.folderId === "string" ? asset.details.folderId : undefined,
        undefined,
        typeof asset.details.path === "string" ? asset.details.path : undefined,
      );
    }
    for (const node of context.nodes.value) {
      if (node.assetId !== asset.id) continue;
      context.gameViewport.value?.clearImageAsset(String(node.id));
      node.assetId = undefined;
      node.columns = 1;
      node.rows = 1;
      node.frame = 0;
      node.marginLeft = 0;
      node.marginTop = 0;
      node.marginRight = 0;
      node.marginBottom = 0;
      node.spacingX = 0;
      node.spacingY = 0;
      node.animationPlaying = false;
    }
    await context.refreshAssets();
    if (context.editingScriptAssetId.value === asset.id) {
      context.scriptEditorOpen.value = false;
      context.editingScriptAssetId.value = null;
      context.editingScriptNodeId.value = null;
    }
    context.recordHistory(`Deleted ${asset.name} from project assets`);
    context.log(`${asset.name} deleted from project assets.`);
    context.assetError.value = "";
  } catch (error) {
    context.assetError.value = error instanceof Error ? error.message : "Could not delete this project asset.";
    context.log(`Asset deletion failed: ${context.assetError.value}`);
  }
}
