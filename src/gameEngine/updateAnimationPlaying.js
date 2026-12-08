export function updateAnimationPlaying(context, event) {
  const input = event.target;
  const node = context.selectedNode.value;
  if (!(input instanceof HTMLInputElement) || !node) return;
  node.animationPlaying = input.checked;
  context.gameViewport.value?.setImageAnimation(String(node.id), {
    playing: node.animationPlaying,
    fps: node.animationFps ?? 8,
  });
}
