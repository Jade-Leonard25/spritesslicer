export async function loadSceneBlob(context, blob, sourceName) {
  if (blob.size > context.maxSceneFileBytes) {
    throw new Error("Scene files must be smaller than 256 MB.");
  }
  let source;
  try {
    source = JSON.parse(await blob.text());
  } catch {
    throw new Error("This scene file contains invalid JSON.");
  }
  const parsed = context.parseSceneFile(source);
  const assetIds = new Map();
  const importedAssetIds = [];
  const previousNextNodeId = context.currentNextNodeId();

  try {
    if (parsed.version >= 2) {
      for (const embeddedAsset of parsed.assets) {
        const imageBlob = context.base64ToBlob(embeddedAsset.base64, embeddedAsset.mimeType);
        const imported = await context.saveProjectAsset({
          blob: imageBlob,
          name: embeddedAsset.name,
          kind: "image",
          details: { source: `Imported from ${sourceName}`, sceneAssetId: embeddedAsset.id },
        });
        assetIds.set(embeddedAsset.id, imported.id);
        importedAssetIds.push(imported.id);
      }
    } else {
      for (const assetId of new Set(parsed.nodes.flatMap((node) => node.assetId ? [node.assetId] : []))) {
        const asset = await context.getProjectAsset(assetId);
        if (!asset || !asset.mimeType.startsWith("image/")) {
          throw new Error(`Scene image "${assetId}" is not available in this browser's project assets.`);
        }
        assetIds.set(assetId, assetId);
      }
    }

    const nodeIds = new Map(parsed.nodes.map((node) => [node.id, context.nextNodeId()]));
    const restoredNodes = parsed.nodes.map((node) => {
      const id = nodeIds.get(node.id);
      if (id === undefined) throw new Error(`Could not assign a new ID to ${node.name}.`);
      const parentId = node.parentId === null ? null : nodeIds.get(node.parentId);
      if (node.parentId !== null && parentId === undefined) {
        throw new Error(`Could not restore the parent of ${node.name}.`);
      }
      const animationConnections = node.animationConnections?.map((targetId) => {
        const mappedId = nodeIds.get(targetId);
        if (mappedId === undefined) throw new Error(`Could not restore an animation link for ${node.name}.`);
        return mappedId;
      });
      let assetId = node.assetId;
      if (assetId) {
        const restoredAssetId = assetIds.get(assetId);
        if (!restoredAssetId) throw new Error(`Scene image "${assetId}" could not be restored.`);
        assetId = restoredAssetId;
      }
      return {
        ...node,
        id,
        parentId: parentId ?? null,
        assetId,
        scriptAssetId: undefined,
        animationConnections,
      };
    });
    await context.replaceSceneNodes(restoredNodes);
    await context.refreshAssets();
    context.recordHistory(`Opened scene ${sourceName}`);
    context.assetError.value = "";
    context.log(`Opened scene ${sourceName} with ${restoredNodes.length} node${restoredNodes.length === 1 ? "" : "s"}.`);
  } catch (error) {
    context.setNextNodeId(previousNextNodeId);
    const cleanupResults = await Promise.allSettled(
      importedAssetIds.map((assetId) => context.deleteProjectAsset(assetId)),
    );
    await context.refreshAssets();
    if (cleanupResults.some((result) => result.status === "rejected")) {
      throw new Error(
        `${error instanceof Error ? error.message : "Could not open this scene."} Some imported images could not be cleaned up.`,
      );
    }
    throw error;
  }
}
