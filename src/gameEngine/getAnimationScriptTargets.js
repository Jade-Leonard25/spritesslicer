export function getAnimationScriptTargets(context) {
  const node = context.editingScriptNode.value;
  if (!node) return [];
  const connectedIds = new Set(node.animationConnections ?? []);
  return context.nodes.value
    .filter((target) => target.type === "AnimatedSprite2D" && target.id !== node.id)
    .map((target) => ({
      id: target.id,
      name: target.name,
      connected: connectedIds.has(target.id),
    }));
}
