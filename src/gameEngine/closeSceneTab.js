export async function closeSceneTab(context, tabId) {
  if (context.sceneSwitching.value) return;
  const index = context.sceneTabs.value.findIndex((tab) => tab.id === tabId);
  if (index < 0) return;
  if (tabId !== context.activeSceneTabId.value) {
    context.sceneTabs.value = context.sceneTabs.value.filter((tab) => tab.id !== tabId);
    return;
  }
  if (context.sceneTabs.value.length === 1) {
    context.sceneSwitching.value = true;
    try {
      if (context.gameViewport.value) await context.gameViewport.value.clearEditorNodes();
      context.nodes.value = [];
      context.selectedNodeId.value = null;
      context.isPlaying.value = false;
      const onlyTab = context.sceneTabs.value[0];
      if (onlyTab) {
        onlyTab.name = "[empty]";
        onlyTab.nodes = [];
        onlyTab.selectedNodeId = null;
      }
      context.log("Scene tab closed.");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not close the scene tab.";
      context.assetError.value = message;
      context.log(`Scene tab close failed: ${message}`);
    } finally {
      context.sceneSwitching.value = false;
    }
    return;
  }
  const nextTab = context.sceneTabs.value[index === 0 ? 1 : index - 1];
  if (nextTab && await context.activateSceneTab(nextTab.id)) {
    context.sceneTabs.value = context.sceneTabs.value.filter((tab) => tab.id !== tabId);
  }
}
