export function onEditorUnmounted(context) {
  window.removeEventListener("keydown", context.captureMovementKey, true);
  window.removeEventListener("keydown", context.handleNodeShortcuts);
  context.capturingMovementKey.value = null;
  context.unsubscribeAssets?.();
  context.unsubscribeAssets = null;
}
