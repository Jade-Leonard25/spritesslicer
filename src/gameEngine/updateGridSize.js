export function updateGridSize(context, event) {
  const input = event.target;
  const size = Number(input.value);
  if (!Number.isFinite(size)) return;
  context.gridSize.value = Math.max(8, Math.min(256, Math.round(size)));
}
