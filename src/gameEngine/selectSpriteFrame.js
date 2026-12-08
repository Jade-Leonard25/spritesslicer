export function selectSpriteFrame(context, frame) {
  const node = context.selectedNode.value;
  if (!node?.assetId || !Number.isInteger(frame) || frame < 0) return;
  try {
    context.gameViewport.value?.setImageFrame(String(node.id), context.getSpriteFrameSettings(node, frame));
    node.frame = frame;
    context.assetError.value = "";
  } catch (error) {
    context.assetError.value = error instanceof Error ? error.message : "Could not select this sprite frame.";
  }
}
