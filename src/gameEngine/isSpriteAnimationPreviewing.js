export function isSpriteAnimationPreviewing(context) {
  return context.nodes.value.some((node) => node.type === "AnimatedSprite2D" && node.animationPlaying);
}
