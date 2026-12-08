export function movementKeyLabel(context, field) {
  const key = context.selectedNode.value?.[field] ?? ({ moveUp: "w", moveDown: "s", moveLeft: "a", moveRight: "d" }[field]);
  return key.length === 1 ? key.toUpperCase() : key;
}
