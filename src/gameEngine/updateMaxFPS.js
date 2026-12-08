export function updateMaxFPS(context, event) {
  const input = event.target;
  const fps = Number(input.value);
  if (!Number.isFinite(fps)) return;
  context.maxFPS.value = Math.max(1, Math.min(240, Math.round(fps)));
}
