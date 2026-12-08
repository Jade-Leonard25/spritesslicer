export async function importDroppedSprite(context, payload) {
  const node = context.selectedNode.value;
  if (!node || !context.selectedNodeIsSprite.value) {
    context.assetError.value = "Select a Sprite2D or AnimatedSprite2D before dropping an image here.";
    return;
  }
  if (payload.files.length !== 1) {
    context.assetError.value = "Drop one sprite sheet at a time.";
    return;
  }
  try {
    const asset = await context.storeImageFile(payload.files[0], "2D Sprite file drop");
    await context.refreshAssets();
    await context.assignImageToNode(node, asset);
  } catch (error) {
    context.assetError.value = error instanceof Error ? error.message : "Could not assign the dropped image.";
    context.log(`Sprite file drop failed: ${context.assetError.value}`);
  }
}
