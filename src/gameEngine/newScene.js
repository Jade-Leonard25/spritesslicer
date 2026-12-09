export async function newScene(context) {
  if (context.sceneSwitching.value) return;
  context.saveActiveTabSnapshot();
  context.sceneSwitching.value = true;
  try {
    if (context.gameViewport.value) await context.gameViewport.value.clearEditorNodes();
    context.nodes.value = [];
    context.selectedNodeId.value = null;
    context.nodePickerScope.value = null;
    context.nodePlacementWorld.value = null;
    context.isPlaying.value = false;
    const newTab = {
      id: context.getNextSceneTabId(),
      name: "[empty]",
      nodes: [],
      selectedNodeId: null,
    };
    context.sceneTabs.value.push(newTab);
    context.activeSceneTabId.value = newTab.id;
    try {
      await context.syncProjectNodeImports();
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not update project node imports.";
      context.assetError.value = message;
      context.log(`New scene was created, but project imports could not be updated: ${message}`);
    }
    context.recordHistory("Created an empty scene tab");
    context.log("New scene tab created.");
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not create a new scene tab.";
    context.assetError.value = message;
    context.log(`New scene tab failed: ${message}`);
  } finally {
    context.sceneSwitching.value = false;
  }
}
