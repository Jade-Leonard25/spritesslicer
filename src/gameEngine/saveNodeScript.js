export async function saveNodeScript(context, source) {
  const node = context.editingScriptNode.value;
  const asset = context.editingScriptAsset.value;
  if (!node && !asset) return;
  const previousSource = node?.scriptSource;
  context.scriptSaving.value = true;
  try {
    if (node) {
      await context.saveNodeScriptFile(node, source);
      node.scriptSource = source;
    } else if (asset) {
      if (new TextEncoder().encode(source).byteLength > context.maxNodeScriptBytes) {
        throw new Error("Scripts must be smaller than 1 MB.");
      }
      await context.saveProjectAsset({
        id: asset.id,
        blob: new Blob([source], { type: "text/javascript" }),
        name: asset.name,
        kind: "script",
        details: asset.details,
      });
      context.standaloneScriptSource.value = source;
    }
    await context.refreshAssets();
    context.recordHistory(`Saved script for ${node?.name ?? asset?.name ?? "node"}`);
    context.log(`Saved ${node ? context.nodeScriptFileName(node) : asset?.name}. Scripts are not executed yet.`);
    context.assetError.value = "";
  } catch (error) {
    if (node) node.scriptSource = previousSource;
    const message = error instanceof Error ? error.message : "Could not save this script.";
    context.assetError.value = message;
    context.log(`Script save failed: ${message}`);
  } finally {
    context.scriptSaving.value = false;
  }
}
