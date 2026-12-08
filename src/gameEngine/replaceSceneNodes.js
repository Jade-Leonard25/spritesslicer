export async function replaceSceneNodes(context, nextNodes) {
  const viewport = context.gameViewport.value;
  if (!viewport) throw new Error("The 2D viewport is not ready to load a scene.");
  await Promise.all(context.pendingNodeRegistrations.values());
  const previousNodes = context.nodes.value.map((node) => ({ ...node }));
  const previousSelectedId = context.selectedNodeId.value;
  const previousPlaying = context.isPlaying.value;
  const previousNextNodeId = context.currentNextNodeId();
  try {
    await viewport.clearEditorNodes();
    context.nodes.value = nextNodes;
    context.selectedNodeId.value = null;
    await context.mountSceneNodes(nextNodes);
    context.selectedNodeId.value =
      nextNodes.find((node) => node.parentId === null)?.id ?? nextNodes[0]?.id ?? null;
    context.isPlaying.value = false;
    context.setNextNodeId(Math.max(context.currentNextNodeId(), 1, ...nextNodes.map((node) => node.id + 1)));
    context.sortSceneTree();
  } catch (loadError) {
    try {
      await viewport.clearEditorNodes();
      context.nodes.value = previousNodes;
      context.selectedNodeId.value = null;
      await context.mountSceneNodes(previousNodes);
      context.selectedNodeId.value = previousNodes.some((node) => node.id === previousSelectedId)
        ? previousSelectedId
        : previousNodes.find((node) => node.parentId === null)?.id ?? previousNodes[0]?.id ?? null;
      context.isPlaying.value = previousPlaying;
      context.setNextNodeId(previousNextNodeId);
    } catch (restoreError) {
      await viewport.clearEditorNodes();
      context.nodes.value = [];
      context.selectedNodeId.value = null;
      context.isPlaying.value = false;
      context.setNextNodeId(previousNextNodeId);
      const restoreMessage = restoreError instanceof Error ? restoreError.message : "unknown restore error";
      throw new Error(
        `Could not load the scene (${loadError instanceof Error ? loadError.message : "unknown error"}); restoring the previous scene also failed (${restoreMessage}).`,
      );
    }
    throw loadError;
  }
}
