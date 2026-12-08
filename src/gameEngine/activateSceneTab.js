export async function activateSceneTab(context, tabId) {
  if (context.sceneSwitching.value) return false;
  const target = context.sceneTabs.value.find((tab) => tab.id === tabId);
  if (!target) return false;
  if (target.id === context.activeSceneTabId.value) return true;
  context.saveActiveTabSnapshot();
  context.sceneSwitching.value = true;
  try {
    await context.replaceSceneNodes(context.cloneSceneNodes(target.nodes));
    context.activeSceneTabId.value = target.id;
    if (target.selectedNodeId !== null && context.nodes.value.some((node) => node.id === target.selectedNodeId)) {
      context.selectedNodeId.value = target.selectedNodeId;
    }
    context.isPlaying.value = false;
    context.log(`Switched to scene ${context.sceneTabLabel(target)}.`);
    return true;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not switch scene tabs.";
    context.assetError.value = message;
    context.log(`Scene tab switch failed: ${message}`);
    return false;
  } finally {
    context.sceneSwitching.value = false;
  }
}
