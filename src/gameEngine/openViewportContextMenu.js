export function openViewportContextMenu(context, event) {
  event.preventDefault();
  const viewport = context.gameViewport.value;
  if (!viewport) return;
  try {
    const world = viewport.screenToWorld(event.clientX, event.clientY);
    context.viewportContextMenu.value = {
      x: event.clientX,
      y: event.clientY,
      worldX: world.x,
      worldY: world.y,
    };
  } catch (error) {
    context.assetError.value = error instanceof Error ? error.message : "Could not read the viewport position.";
  }
}
