export function registerEditorNode(context, node) {
  const pending = context.pendingNodeRegistrations.get(node.id);
  if (pending) return pending;
  const viewport = context.gameViewport.value;
  if (!viewport) {
    context.assetError.value = "The 2D viewport is not ready to create this node.";
    return Promise.resolve(false);
  }
  const registration = viewport.addEditorNode(
    String(node.id),
    node.type,
    node.x,
    node.y,
    node.parentId === null ? null : String(node.parentId),
  ).then(() => {
    viewport.setNodeTransform(String(node.id), {
      rotation: node.rotation,
      scale: node.scale,
    });
    viewport.setNodeVisible(String(node.id), node.visible ?? true);
    return true;
  }).catch((error) => {
    const message = error instanceof Error ? error.message : "Could not create the 2D node.";
    context.assetError.value = message;
    context.log(`Could not create ${node.name}: ${message}`);
    return false;
  }).finally(() => {
    context.pendingNodeRegistrations.delete(node.id);
  });
  context.pendingNodeRegistrations.set(node.id, registration);
  return registration;
}
