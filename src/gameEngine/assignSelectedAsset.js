export async function assignSelectedAsset(context, event) {
  const input = event.target;
  const node = context.selectedNode.value;
  if (!(input instanceof HTMLSelectElement) || !node || !input.value) return;
  const asset = context.assets.value.find((item) => item.id === input.value);
  if (!asset) {
    context.assetError.value = "This image is no longer available in the asset library.";
    return;
  }
  try {
    await context.assignImageToNode(node, asset);
  } catch (error) {
    context.assetError.value = error instanceof Error ? error.message : "Could not assign this image.";
    context.log(`Image assignment failed: ${context.assetError.value}`);
  }
}
