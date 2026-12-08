export function applySpriteCutSettings(context, settings) {
  const node = context.selectedNode.value;
  if (!node?.assetId) return;
  const previous = context.getSpriteFrameSettings(node);
  Object.assign(node, settings);
  try {
    context.gameViewport.value?.setImageFrame(String(node.id), settings);
    context.assetError.value = "";
    context.recordHistory(`Cut ${node.name} sprite sheet into ${settings.columns} × ${settings.rows} frames`);
    context.log(`${node.name} sprite sheet cut into ${settings.columns} columns and ${settings.rows} rows.`);
  } catch (error) {
    Object.assign(node, previous);
    context.assetError.value = error instanceof Error ? error.message : "Could not cut this sprite sheet.";
    context.log(`Sprite sheet cut failed: ${context.assetError.value}`);
  }
}
