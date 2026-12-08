export async function createSceneBundle(context, sceneNodes) {
  const scriptBytes = sceneNodes.reduce(
    (total, node) =>
      total + (node.scriptSource ? new TextEncoder().encode(node.scriptSource).byteLength : 0),
    0,
  );
  if (scriptBytes > context.maxSceneScriptBytes) {
    throw new Error("Scene scripts must total less than 64 MB.");
  }
  const embeddedAssets = [];
  for (const assetId of new Set(sceneNodes.flatMap((node) => node.assetId ? [node.assetId] : []))) {
    const asset = await context.getProjectAsset(assetId);
    if (!asset || !asset.mimeType.startsWith("image/")) {
      throw new Error(`The image asset for this scene is missing: ${assetId}`);
    }
    embeddedAssets.push({
      id: asset.id,
      name: asset.name,
      mimeType: asset.mimeType,
      base64: await context.blobToBase64(asset.blob),
    });
  }
  const sceneData = {
    format: "frameslice-2d-scene",
    version: 3,
    nodes: sceneNodes,
    assets: embeddedAssets,
  };
  return new Blob([JSON.stringify(sceneData, null, 2)], { type: "application/json" });
}
