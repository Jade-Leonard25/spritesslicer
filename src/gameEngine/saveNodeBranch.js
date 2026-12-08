export async function saveNodeBranch(context, root) {
  if (root.type === "CharacterController2D") {
    context.assetError.value = "Save its CharacterBody2D parent branch instead.";
    return;
  }
  const branch = context.getNodeBranch(root.id);
  const branchIds = new Set(branch.map((node) => node.id));
  const branchNodes = branch.map((node) => ({
    ...node,
    parentId: node.id === root.id ? null : node.parentId,
    scriptAssetId: undefined,
    animationConnections: node.animationConnections?.filter((targetId) => branchIds.has(targetId)),
  }));
  try {
    const blob = await context.createSceneBundle(branchNodes);
    const baseName = root.name.replace(/[\\/:*?"<>|]+/g, "_").trim() || root.type;
    const sceneName = `${baseName}.scene.json`;
    const selectedLocation = context.fileSystemPanel.value?.getSelectedFolderAssetLocation(sceneName);
    if (!selectedLocation) throw new Error("The FileSystem panel is unavailable.");
    const { folderId, folderName, path } = selectedLocation;
    const location = { folderId, folderName, path };
    context.downloadSceneBlob(blob, sceneName);
    await context.saveProjectAsset({
      blob,
      name: sceneName,
      kind: "scene",
      details: { source: "Game Engine Branch", nodeCount: branchNodes.length, ...location },
    });
    await context.refreshAssets();
    context.recordHistory(`Saved ${root.name} branch as a scene`);
    context.assetError.value = "";
    context.log(`Saved ${root.name} branch to ${location.path}.`);
  } catch (error) {
    context.assetError.value = error instanceof Error ? error.message : "Could not save this node branch.";
    context.log(`Branch save failed: ${context.assetError.value}`);
  }
}
