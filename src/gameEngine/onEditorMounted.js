export function onEditorMounted(context) {
  window.addEventListener("keydown", context.captureMovementKey, true);
  window.addEventListener("keydown", context.handleNodeShortcuts);
  void context.refreshAssets();
  context.unsubscribeAssets = context.subscribeToAssetChanges(context.refreshAssets);
}
