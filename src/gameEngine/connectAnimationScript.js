export async function connectAnimationScript(context, targetId) {
  const source = context.editingScriptNode.value;
  const target = context.nodes.value.find((node) => node.id === targetId);
  if (!source || context.scriptSaving.value || !target || target.type !== "AnimatedSprite2D" || source.id === target.id) return;
  if ((source.animationConnections ?? []).includes(target.id)) return;
  const previousSourceConnections = [...(source.animationConnections ?? [])];
  context.scriptSaving.value = true;
  try {
    if (target.scriptSource === undefined) {
      target.scriptSource = context.defaultNodeScript(target);
      target.animationConnections = [];
    }
    await context.saveNodeScriptFile(target, target.scriptSource);
    source.animationConnections = [...previousSourceConnections, target.id];
    await context.saveNodeScriptFile(source, source.scriptSource ?? context.defaultNodeScript(source));
    await context.refreshAssets();
    context.recordHistory(`Connected ${source.name} to ${target.name} animation`);
    context.log(`Connected ${source.name} to ${target.name}; the script now imports its module.`);
  } catch (error) {
    source.animationConnections = previousSourceConnections;
    const message = error instanceof Error ? error.message : "Could not connect the animation script.";
    context.assetError.value = message;
    context.log(`Animation connection failed: ${message}`);
  } finally {
    context.scriptSaving.value = false;
  }
}
