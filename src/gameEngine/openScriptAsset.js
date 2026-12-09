export async function openScriptAsset(context, asset) {
  const attachedNode = context.nodes.value.find((node) => node.scriptAssetId === asset.id);
  if (attachedNode) {
    await context.openNodeScript(attachedNode);
    return;
  }
  try {
    if (asset.name === "index.js") {
      await context.syncProjectNodeImports(
        undefined,
        typeof asset.details.folderId === "string" ? asset.details.folderId : undefined,
        asset.id,
      );
    }
    const script = await context.getProjectAsset(asset.id);
    if (!script || script.kind !== "script") throw new Error("This script file is no longer available.");
    context.standaloneScriptSource.value = await script.blob.text();
    context.editingScriptNodeId.value = null;
    context.editingScriptAssetId.value = asset.id;
    context.scriptEditorOpen.value = true;
    context.assetError.value = "";
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not open this script file.";
    context.assetError.value = message;
    context.log(`Script open failed: ${message}`);
  }
}
