export function getSelectedAsset(context) {
  return context.assets.value.find((asset) => asset.id === context.selectedNode.value?.assetId) ?? null;
}
