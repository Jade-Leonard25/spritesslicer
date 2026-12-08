export function updateNodePosition(context, position) {
  const node = context.nodes.value.find((item) => String(item.id) === position.id);
  if (!node) return;
  node.x = position.x;
  node.y = position.y;
  if (position.rotation !== undefined) node.rotation = position.rotation;
  if (position.scale !== undefined) node.scale = position.scale;
}
