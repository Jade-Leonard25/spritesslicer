export function updateAnimationFps(context, event) {
  const input = event.target;
  const node = context.selectedNode.value;
  if (!(input instanceof HTMLInputElement) || !node) return;
  const fps = Number(input.value);
  if (!Number.isInteger(fps) || fps < 1 || fps > 60) {
    input.value = String(node.animationFps ?? 8);
    return;
  }
  const previousFps = node.animationFps ?? 8;
  node.animationFps = fps;
  try {
    context.gameViewport.value?.setImageAnimation(String(node.id), {
      playing: node.animationPlaying === true,
      fps,
    });
    context.assetError.value = "";
  } catch (error) {
    node.animationFps = previousFps;
    input.value = String(previousFps);
    context.assetError.value = error instanceof Error ? error.message : "Could not update sprite animation.";
  }
}
