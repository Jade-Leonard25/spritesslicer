export async function refreshEditorAssets(context) {
  try {
    context.assets.value = await context.listProjectAssets();
    context.assetError.value = "";
  } catch (error) {
    context.assetError.value = error instanceof Error ? error.message : "Could not load the asset library.";
  }
}
