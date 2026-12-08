export async function importDroppedFiles(context, payload) {
  if (!payload.files.length) return;
  try {
    for (const file of payload.files) {
      if (!context.isImageFile(file)) throw new Error(`${file.name} is not a supported image file.`);
    }
    for (const file of payload.files) {
      await context.storeImageFile(file, "Game Engine file drop");
    }
    await context.refreshAssets();
    context.log(`${payload.files.length} image${payload.files.length === 1 ? "" : "s"} added to the project assets.`);
    context.assetError.value = "";
  } catch (error) {
    context.assetError.value = error instanceof Error ? error.message : "Could not import the dropped files.";
    context.log(`File drop failed: ${context.assetError.value}`);
  }
}
