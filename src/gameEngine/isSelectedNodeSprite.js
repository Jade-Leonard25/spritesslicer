export function isSelectedNodeSprite(context) {
  return context.selectedNode.value?.type === "Sprite2D" || context.selectedNode.value?.type === "AnimatedSprite2D";
}
