export function getEditingScriptAsset(context) {
  return context.assets.value.find((asset) => asset.id === context.editingScriptAssetId.value) ?? null;
}
