export function resetViewport(context) {
  context.viewportZoom.value = 1;
  context.viewportCenter.value = { x: 0, y: 0 };
  context.gameViewport.value?.resetView();
}
