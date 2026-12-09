const GENERATED_IMPORTS_START = "// FrameSlice generated imports:start";
const GENERATED_IMPORTS_END = "// FrameSlice generated imports:end";

export async function saveNodeScriptFile(context, node, source) {
  if (new TextEncoder().encode(source).byteLength > context.maxNodeScriptBytes) {
    throw new Error("Scripts must be smaller than 1 MB.");
  }
  const generatedImports = context.getGeneratedImports(node);
  const contents = generatedImports
    ? `${GENERATED_IMPORTS_START}\n${generatedImports}\n${GENERATED_IMPORTS_END}\n\n${source}`
    : source;
  if (new TextEncoder().encode(contents).byteLength > context.maxNodeScriptBytes) {
    throw new Error("Script source and generated imports must total less than 1 MB.");
  }
  const fileName = context.nodeScriptFileName(node);
  const existingAsset = node.scriptAssetId
    ? await context.getProjectAsset(node.scriptAssetId)
    : null;
  const peerWithScript = !existingAsset
    ? context.nodes.value.find((candidate) => candidate.id !== node.id && candidate.scriptAssetId)
    : null;
  const peerAsset = peerWithScript
    ? await context.getProjectAsset(peerWithScript.scriptAssetId)
    : null;
  const folderAnchor = existingAsset ?? peerAsset;
  const selectedLocation = context.fileSystemPanel.value?.getSelectedFolderAssetLocation(fileName);
  const existingFolderId = typeof folderAnchor?.details.folderId === "string"
    ? folderAnchor.details.folderId
    : null;
  const existingFolderName = typeof folderAnchor?.details.folderName === "string"
    ? folderAnchor.details.folderName
    : null;
  const existingPath = typeof folderAnchor?.details.path === "string"
    ? folderAnchor.details.path
    : null;
  const path = existingFolderId && existingPath
    ? `${existingPath.slice(0, existingPath.lastIndexOf("/") + 1)}${fileName}`
    : selectedLocation?.path ?? `res://scripts/${fileName}`;
  const asset = await context.saveProjectAsset({
    ...(node.scriptAssetId ? { id: node.scriptAssetId } : {}),
    blob: new Blob([contents], { type: "text/javascript" }),
    name: fileName,
    kind: "script",
    details: {
      source: "2D Node Script",
      nodeId: node.id,
      nodeName: node.name,
      nodeType: node.type,
      editorNode: JSON.stringify(Object.fromEntries(
        Object.entries(node).filter(([key]) => key !== "scriptSource"),
      )),
      ...(existingFolderId
        ? { folderId: existingFolderId, folderName: existingFolderName ?? "Project" }
        : selectedLocation
          ? { folderId: selectedLocation.folderId, folderName: selectedLocation.folderName }
          : {}),
      path,
    },
  });
  node.scriptAssetId = asset.id;
}
