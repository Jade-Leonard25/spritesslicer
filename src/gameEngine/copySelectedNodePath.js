export async function copySelectedNodePath(context) {
  const node = context.selectedNode.value;
  if (!node) return;
  const path = context.getNodePath(node);
  try {
    if (!navigator.clipboard?.writeText) {
      throw new Error("Clipboard access is not available in this browser context.");
    }
    await navigator.clipboard.writeText(path);
    context.log(`Copied node path ${path}.`);
    context.assetError.value = "";
  } catch (error) {
    context.assetError.value = error instanceof Error ? error.message : "Could not copy the node path.";
    context.log(`Copy node path failed: ${context.assetError.value}`);
  }
}
