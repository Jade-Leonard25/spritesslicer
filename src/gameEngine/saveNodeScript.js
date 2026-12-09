const GENERATED_IMPORTS_START = "// FrameSlice generated imports:start";
const GENERATED_IMPORTS_END = "// FrameSlice generated imports:end";

function stripGeneratedImports(source) {
  const start = source.indexOf(GENERATED_IMPORTS_START);
  const end = source.indexOf(GENERATED_IMPORTS_END);
  if (start < 0 || end < start) return source;
  return `${source.slice(0, start)}${source.slice(end + GENERATED_IMPORTS_END.length)}`.replace(/^\n+/, "");
}

export async function saveNodeScript(context, source) {
  const node = context.editingScriptNode.value;
  const asset = context.editingScriptAsset.value;
  if (!node && !asset) {
    const message = "No script is selected to save.";
    context.assetError.value = message;
    context.log(`Script save failed: ${message}`);
    return;
  }
  const previousSource = node?.scriptSource;
  context.scriptSaving.value = true;
  try {
    if (node) {
      const editableSource = stripGeneratedImports(source);
      await context.saveNodeScriptFile(node, editableSource);
      node.scriptSource = editableSource;
    } else if (asset) {
      if (new TextEncoder().encode(source).byteLength > context.maxNodeScriptBytes) {
        throw new Error("Scripts must be smaller than 1 MB.");
      }
      await context.saveProjectAsset({
        id: asset.id,
        blob: new Blob([source], { type: "text/javascript" }),
        name: asset.name,
        kind: "script",
        details: asset.details,
      });
      context.standaloneScriptSource.value = source;
    }
    await context.refreshAssets();
    context.recordHistory(`Saved script for ${node?.name ?? asset?.name ?? "node"}`);
    context.log(`Saved ${node ? context.nodeScriptFileName(node) : asset?.name}. Scripts are not executed yet.`);
    context.assetError.value = "";
    context.scriptEditorOpen.value = false;
  } catch (error) {
    if (node) node.scriptSource = previousSource;
    const message = error instanceof Error ? error.message : "Could not save this script.";
    context.assetError.value = message;
    context.log(`Script save failed: ${message}`);
  } finally {
    context.scriptSaving.value = false;
  }
}
