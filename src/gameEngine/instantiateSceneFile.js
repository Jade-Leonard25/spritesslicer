export async function instantiateSceneFile(context, event) {
  const input = event.target;
  if (!(input instanceof HTMLInputElement)) return;
  const file = input.files?.[0];
  input.value = "";
  const position = context.pendingInstantiationPosition.value;
  const parentNodeId = context.pendingInstantiationParentId.value;
  context.pendingInstantiationPosition.value = null;
  context.pendingInstantiationParentId.value = null;
  if (!file || !position) return;
  try {
    await context.instantiateSceneBlob(file, file.name, position, parentNodeId);
  } catch (error) {
    context.assetError.value = error instanceof Error ? error.message : "Could not instantiate this scene.";
    context.log(`Scene instantiation failed: ${context.assetError.value}`);
  }
}
