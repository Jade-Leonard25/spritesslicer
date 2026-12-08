export function captureMovementKey(context, event) {
  const field = context.capturingMovementKey.value;
  if (!field) return;
  event.preventDefault();
  event.stopPropagation();
  if (event.key === "Escape") {
    context.capturingMovementKey.value = null;
    return;
  }
  if (["Shift", "Control", "Alt", "Meta"].includes(event.key)) return;
  const node = context.selectedNode.value;
  if (!node || node.type !== "CharacterController2D" || event.key.length > 20) {
    context.capturingMovementKey.value = null;
    return;
  }
  node[field] = event.key;
  context.capturingMovementKey.value = null;
  context.log(`${context.movementKeyBindings.find((binding) => binding.field === field)?.label ?? "Movement"} bound to ${event.key}.`);
}
