export function updateViewportAxis(context, axis, event) {
  const input = event.target;
  if (!(input instanceof HTMLInputElement)) return;
  const value = Number(input.value);
  if (!Number.isFinite(value)) return;
  const next = { ...context.viewportCenter.value, [axis]: value };
  context.viewportCenter.value = next;
  context.gameViewport.value?.setCameraPosition(next.x, next.y);
}
