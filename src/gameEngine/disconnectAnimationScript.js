export async function disconnectAnimationScript(context, targetId) {
  const source = context.editingScriptNode.value;
  if (!source || context.scriptSaving.value) return;
  const previousConnections = [...(source.animationConnections ?? [])];
  source.animationConnections = previousConnections.filter((id) => id !== targetId);
  context.scriptSaving.value = true;
  try {
    await context.saveNodeScriptFile(source, source.scriptSource ?? "");
    await context.refreshAssets();
    context.recordHistory(`Disconnected animation from ${source.name}`);
    context.assetError.value = "";
  } catch (error) {
    source.animationConnections = previousConnections;
    const message = error instanceof Error ? error.message : "Could not update the script imports.";
    context.assetError.value = message;
    context.log(`Animation disconnect failed: ${message}`);
  } finally {
    context.scriptSaving.value = false;
  }
}
