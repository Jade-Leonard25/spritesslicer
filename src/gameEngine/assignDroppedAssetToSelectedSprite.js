export async function assignDroppedAssetToSelectedSprite(context, payload) {
  if (payload.sourceType !== "asset") return;
  const node = context.selectedNode.value;
  const asset = context.assets.value.find((item) => item.id === payload.sourceId);
  if (!node || !context.selectedNodeIsSprite.value || !asset) {
    context.assetError.value = "Select a Sprite2D node and choose an image asset to assign.";
    return;
  }
  try {
    await context.assignImageToNode(node, asset);
  } catch (error) {
    context.assetError.value = error instanceof Error ? error.message : "Could not assign this image.";
  }
}
