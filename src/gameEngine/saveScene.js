export async function saveScene(context) {
  let blob;
  try {
    blob = await context.createSceneBundle(context.nodes.value);
  } catch (error) {
    context.assetError.value = error instanceof Error ? error.message : "Could not save the scene to the asset library.";
    context.log(`Scene save failed: ${context.assetError.value}`);
    return;
  }
  const sceneName = `${context.sceneLabel.value || "empty-scene"}.scene.json`;
  const selectedLocation = context.fileSystemPanel.value?.getSelectedFolderAssetLocation(sceneName);
  if (!selectedLocation) {
    context.assetError.value = "The FileSystem panel is unavailable.";
    return;
  }
  const { isRoot, ...location } = selectedLocation;
  context.downloadSceneBlob(blob, sceneName);
  context.recordHistory(`Saved scene ${context.sceneLabel.value || "empty-scene"}`);
  context.log(`Saved scene to ${location.path} and downloaded a portable copy.`);
  context.assetError.value = "";

  try {
    const existingScene = context.assets.value.find(
      (asset) =>
        asset.kind === "scene" &&
        asset.name === sceneName &&
        String(asset.details.folderId ?? (isRoot ? location.folderId : "")) === location.folderId,
    );
    await context.saveProjectAsset({
      ...(existingScene ? { id: existingScene.id } : {}),
      blob,
      name: sceneName,
      kind: "scene",
      details: { source: "Game Engine", nodeCount: context.nodes.value.length, ...location },
    });
    await context.refreshAssets();
  } catch (error) {
    context.assetError.value = error instanceof Error ? error.message : "Could not store the scene in the project asset library.";
    context.log(`Scene download succeeded, but storing it in the project library failed: ${context.assetError.value}`);
  }
}
