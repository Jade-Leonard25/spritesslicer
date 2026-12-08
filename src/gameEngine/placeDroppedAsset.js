export async function placeDroppedAsset(context, payload) {
  if (payload.sourceType !== "asset") return;
  const asset = context.assets.value.find((item) => item.id === payload.sourceId);
  const viewport = context.gameViewport.value;
  if (!asset || !viewport) {
    context.assetError.value = asset ? "The 2D viewport is not ready." : "This project asset is no longer available.";
    return;
  }
  try {
    const worldPosition = viewport.screenToWorld(payload.clientX, payload.clientY);
    await context.placeAssetAtWorldPosition(asset, worldPosition.x, worldPosition.y);
    context.assetError.value = "";
  } catch (error) {
    context.assetError.value = error instanceof Error ? error.message : "Could not place this project asset.";
    context.log(`Asset placement failed: ${context.assetError.value}`);
  }
}
