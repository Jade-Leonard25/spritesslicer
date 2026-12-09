export async function duplicateSelectedNode(context) {
  const source = context.selectedNode.value;
  if (!source) return;
  if (
    source.type === "CharacterController2D" &&
    context.nodes.value.some((node) => node.type === "CharacterController2D" && node.parentId === source.parentId && node.id !== source.id)
  ) {
    context.log("This CharacterBody2D already has a movement controller.");
    return;
  }
  const duplicate = {
    ...source,
    id: context.nextNodeId(),
    name: `${source.name} Copy`,
    x: source.x + 24,
    y: source.y + 24,
    visible: source.visible ?? true,
    animationPlaying: false,
    scriptAssetId: undefined,
    animationConnections: [...(source.animationConnections ?? [])],
  };
  try {
    if (source.assetId) {
      const asset = context.assets.value.find((item) => item.id === source.assetId);
      if (!asset) throw new Error("The source node's image is no longer available.");
      await context.assignImageToNode(duplicate, asset);
      duplicate.columns = source.columns ?? 1;
      duplicate.rows = source.rows ?? 1;
      duplicate.frame = source.frame ?? 0;
      duplicate.marginLeft = source.marginLeft ?? 0;
      duplicate.marginTop = source.marginTop ?? 0;
      duplicate.marginRight = source.marginRight ?? 0;
      duplicate.marginBottom = source.marginBottom ?? 0;
      duplicate.spacingX = source.spacingX ?? 0;
      duplicate.spacingY = source.spacingY ?? 0;
      duplicate.animationFps = source.animationFps ?? 8;
      duplicate.animationPlaying = source.animationPlaying ?? false;
      context.gameViewport.value?.setImageFrame(String(duplicate.id), context.getSpriteFrameSettings(duplicate));
      context.gameViewport.value?.setImageAnimation(String(duplicate.id), {
        playing: duplicate.type === "AnimatedSprite2D" && duplicate.animationPlaying,
        fps: duplicate.animationFps,
      });
      context.gameViewport.value?.setNodeVisible(String(duplicate.id), duplicate.visible ?? true);
    }
    if (!source.assetId) {
      if (!(await context.ensureNodeRegistered(duplicate))) return;
    }
    await context.syncNodeScript(duplicate);
    context.nodes.value.push(duplicate);
    try {
      await context.syncNodeScriptParents([duplicate.parentId]);
    } catch (error) {
      context.assetError.value = error instanceof Error ? error.message : "Could not update the parent script imports.";
      context.log(`Node was duplicated, but its parent script could not be updated: ${context.assetError.value}`);
    }
    context.selectedNodeId.value = duplicate.id;
    context.recordHistory(`Duplicated ${source.name}`);
    context.log(`${source.name} duplicated.`);
  } catch (error) {
    context.gameViewport.value?.removeEditorNode(String(duplicate.id));
    context.assetError.value = error instanceof Error ? error.message : "Could not duplicate this node.";
    context.log(`Node duplication failed: ${context.assetError.value}`);
  }
}
