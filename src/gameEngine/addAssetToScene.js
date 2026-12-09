export async function addAssetToScene(context, asset) {
  if (asset.kind === "script") {
    await context.openScriptAsset(asset);
    return;
  }
  if (asset.kind === "scene") {
    try {
      const scene = await context.getProjectAsset(asset.id);
      if (!scene) throw new Error("This scene file is no longer available.");
      await context.openSceneInNewTab(scene.blob, asset.name);
    } catch (error) {
      context.assetError.value = error instanceof Error ? error.message : "Could not open this scene.";
      context.log(`Scene open failed: ${context.assetError.value}`);
    }
    return;
  }
  if (!asset.mimeType.startsWith("image/")) {
    context.log(`${asset.name} is stored in the library but is not an image that can be placed in the viewport.`);
    return;
  }
  try {
    if (context.selectedNodeIsSprite.value && context.selectedNode.value) {
      await context.assignImageToNode(context.selectedNode.value, asset);
      return;
    }
    if (!context.nodes.value.length) await context.createRoot("Node2D");
    const parent = context.selectedNode.value ?? context.nodes.value[0];
    if (!parent) throw new Error(context.assetError.value || "Create a scene root before adding an image.");
    const node = {
      id: context.nextNodeId(),
      name: asset.name.replace(/\.[^.]+$/, "") || "Sprite2D",
      type: "Sprite2D",
      parentId: parent.id,
      x: 0,
      y: 0,
      rotation: 0,
      scale: 1,
      visible: true,
    };
    await context.assignImageToNode(node, asset);
    context.nodes.value.push(node);
    try {
      await context.syncNodeScriptParents([parent.id]);
    } catch (error) {
      context.assetError.value = error instanceof Error ? error.message : "Could not update the parent script imports.";
      context.log(`Sprite was added, but its parent script could not be updated: ${context.assetError.value}`);
    }
    context.selectedNodeId.value = node.id;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not add this asset to the scene.";
    context.assetError.value = message;
    context.log(`Could not add ${asset.name}: ${message}`);
  }
}
