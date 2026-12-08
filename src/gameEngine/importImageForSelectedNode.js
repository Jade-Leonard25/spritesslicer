export async function importImageForSelectedNode(context, event) {
  const input = event.target;
  if (!(input instanceof HTMLInputElement)) return;
  const file = input.files?.[0];
  input.value = "";
  const node = context.selectedNode.value;
  if (!file || !node || !context.selectedNodeIsSprite.value) return;
  try {
    const asset = await context.storeImageFile(file, "2D Sprite node");
    await context.refreshAssets();
    await context.assignImageToNode(node, asset);
  } catch (error) {
    context.assetError.value = error instanceof Error ? error.message : "Could not import this image.";
    context.log(`Image import failed: ${context.assetError.value}`);
  }
}
