export function updateMovementSpeed(context, event) {
  const input = event.target;
  const node = context.selectedNode.value;
  if (!(input instanceof HTMLInputElement) || node?.type !== "CharacterController2D") return;
  const speed = Number(input.value);
  if (!Number.isFinite(speed) || speed < 1 || speed > 2000) {
    input.value = String(node.movementSpeed ?? 200);
    context.log("Movement speed must be between 1 and 2000 pixels per second.");
    return;
  }
  node.movementSpeed = speed;
}
