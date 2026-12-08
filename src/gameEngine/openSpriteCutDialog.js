export function openSpriteCutDialog(context) {
  if (!context.selectedNode.value?.assetId || !context.selectedNodeIsSprite.value) return;
  context.spriteCutDialogOpen.value = true;
}
