export async function onEditorMounted(context) {
  window.addEventListener("keydown", context.captureMovementKey, true);
  window.addEventListener("keydown", context.handleNodeShortcuts);
  context.unsubscribeAssets = context.subscribeToAssetChanges(context.refreshAssets);
  try {
    await context.refreshAssets();
    await context.restoreSceneFromScripts();
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not restore the project scene.";
    context.assetError.value = message;
    context.log(`Scene restore failed: ${message}`);
  }
}
