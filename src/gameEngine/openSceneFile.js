export async function openSceneFile(context, event) {
  const input = event.target;
  if (!(input instanceof HTMLInputElement)) return;
  const file = input.files?.[0];
  input.value = "";
  if (!file) return;
  try {
    await context.openSceneInNewTab(file, file.name);
  } catch (error) {
    context.assetError.value = error instanceof Error ? error.message : "Could not open this scene.";
    context.log(`Scene open failed: ${context.assetError.value}`);
  }
}
