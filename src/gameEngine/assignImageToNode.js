export async function assignImageToNode(context, node, asset) {
  if (!asset.mimeType.startsWith("image/")) throw new Error("Choose an image asset.");
  const storedAsset = await context.getProjectAsset(asset.id);
  if (!storedAsset) throw new Error("This asset is no longer available in the library.");
  if (!storedAsset.mimeType.startsWith("image/")) {
    throw new Error("This library entry does not contain a supported image.");
  }
  const viewport = context.gameViewport.value;
  if (!viewport) throw new Error("The 2D viewport is not ready yet.");
  const nodeIsInScene = context.nodes.value.some((current) => current.id === node.id);
  if (!(await context.ensureNodeRegistered(node))) {
    throw new Error(context.assetError.value || "The node or its parent could not be added to the 2D viewport.");
  }
  node.columns = 1;
  node.rows = 1;
  node.frame = 0;
  node.marginLeft = 0;
  node.marginTop = 0;
  node.marginRight = 0;
  node.marginBottom = 0;
  node.spacingX = 0;
  node.spacingY = 0;
  node.animationFps ??= 8;
  node.animationPlaying = false;
  try {
    await viewport.addImageAsset(String(node.id), storedAsset.blob);
    node.assetId = asset.id;
    if (node.scriptSource === undefined) await context.syncNodeScript(node);
    viewport.setNodeTransform(String(node.id), {
      x: node.x,
      y: node.y,
      rotation: node.rotation,
      scale: node.scale,
    });
    viewport.setNodeVisible(String(node.id), node.visible ?? true);
    viewport.setImageFrame(String(node.id), context.getSpriteFrameSettings(node));
    viewport.setImageAnimation(String(node.id), {
      playing: node.type === "AnimatedSprite2D" && node.animationPlaying === true,
      fps: node.animationFps,
    });
  } catch (error) {
    if (!nodeIsInScene) viewport.removeEditorNode(String(node.id));
    throw error;
  }
  context.recordHistory(`Assigned ${asset.name} to ${node.name}`);
  context.assetError.value = "";
  context.log(`Assigned ${asset.name} to ${node.name}.`);
}
