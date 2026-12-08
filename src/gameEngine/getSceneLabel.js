export function getSceneLabel(context) {
  return context.nodes.value.find((node) => node.parentId === null)?.name ?? "New2DScene";
}
