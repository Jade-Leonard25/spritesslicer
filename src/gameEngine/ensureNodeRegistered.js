export async function ensureNodeRegistered(context, node) {
  if (node.parentId !== null) {
    const parent = context.nodes.value.find((candidate) => candidate.id === node.parentId);
    if (!parent) {
      context.assetError.value = "The parent node is no longer in the scene.";
      return false;
    }
    if (!(await context.ensureNodeRegistered(parent))) return false;
  }
  return context.registerEditorNode(node);
}
