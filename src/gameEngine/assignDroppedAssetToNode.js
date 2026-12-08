export async function assignDroppedAssetToNode(context, payload) {
  const targetId = Number(payload.targetId);
  const target = context.nodes.value.find((node) => node.id === targetId);
  const asset = context.assets.value.find((item) => item.id === payload.sourceId);
  if (!target || !asset) {
    context.assetError.value = "The target node or project asset is no longer available.";
    return;
  }
  if (target.type === "Sprite2D" || target.type === "AnimatedSprite2D") {
    try {
      await context.assignImageToNode(target, asset);
      context.assetError.value = "";
      context.recordHistory(`Assigned ${asset.name} to ${target.name}`);
      return;
    } catch (error) {
      context.assetError.value = error instanceof Error ? error.message : "Could not assign this image.";
      return;
    }
  }
  const child = {
    id: context.nextNodeId(),
    name: asset.name.replace(/\.[^.]+$/, "") || "Sprite2D",
    type: "Sprite2D",
    parentId: target.id,
    x: 0,
    y: 0,
    rotation: 0,
    scale: 1,
    visible: true,
  };
  try {
    await context.assignImageToNode(child, asset);
    context.nodes.value.push(child);
    context.selectedNodeId.value = child.id;
  } catch (error) {
    context.assetError.value = error instanceof Error ? error.message : "Could not place this image under the node.";
    context.log(`Asset drop failed: ${context.assetError.value}`);
  }
}
