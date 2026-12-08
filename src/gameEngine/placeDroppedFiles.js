export async function placeDroppedFiles(context, payload) {
  const viewport = context.gameViewport.value;
  if (!viewport) {
    context.assetError.value = "The 2D viewport is not ready to receive files.";
    return;
  }
  try {
    for (const file of payload.files) {
      if (!context.isImageFile(file)) throw new Error(`${file.name} is not a supported image file.`);
    }
    const worldPosition = viewport.screenToWorld(payload.clientX, payload.clientY);
    for (const [index, file] of payload.files.entries()) {
      const asset = await context.storeImageFile(file, "2D Viewport file drop");
      await context.placeAssetAtWorldPosition(asset, worldPosition.x + index * 24, worldPosition.y + index * 24);
    }
    await context.refreshAssets();
    context.assetError.value = "";
  } catch (error) {
    context.assetError.value = error instanceof Error ? error.message : "Could not place the dropped image.";
    context.log(`Viewport file drop failed: ${context.assetError.value}`);
  }
}
