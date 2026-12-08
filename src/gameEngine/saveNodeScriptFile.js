export async function saveNodeScriptFile(context, node, source) {
  if (new TextEncoder().encode(source).byteLength > context.maxNodeScriptBytes) {
    throw new Error("Scripts must be smaller than 1 MB.");
  }
  const generatedImports = context.getGeneratedImports(node);
  const contents = generatedImports ? `${generatedImports}\n\n${source}` : source;
  if (new TextEncoder().encode(contents).byteLength > context.maxNodeScriptBytes) {
    throw new Error("Script source and generated imports must total less than 1 MB.");
  }
  const fileName = context.nodeScriptFileName(node);
  const asset = await context.saveProjectAsset({
    ...(node.scriptAssetId ? { id: node.scriptAssetId } : {}),
    blob: new Blob([contents], { type: "text/javascript" }),
    name: fileName,
    kind: "script",
    details: {
      source: "2D Node Script",
      nodeId: node.id,
      nodeName: node.name,
      path: `res://scripts/${fileName}`,
    },
  });
  node.scriptAssetId = asset.id;
}
