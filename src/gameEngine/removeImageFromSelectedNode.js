export function removeImageFromSelectedNode(context) {
  const node = context.selectedNode.value;
  if (!node?.assetId) return;
  context.gameViewport.value?.clearImageAsset(String(node.id));
  node.assetId = undefined;
  node.columns = 1;
  node.rows = 1;
  node.frame = 0;
  node.marginLeft = 0;
  node.marginTop = 0;
  node.marginRight = 0;
  node.marginBottom = 0;
  node.spacingX = 0;
  node.spacingY = 0;
  node.animationPlaying = false;
  context.recordHistory(`Removed image from ${node.name}`);
  context.assetError.value = "";
  context.log(`Image removed from ${node.name}; the project asset was kept.`);
}
