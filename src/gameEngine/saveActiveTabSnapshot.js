export function saveActiveTabSnapshot(context) {
  const activeTab = context.sceneTabs.value.find((tab) => tab.id === context.activeSceneTabId.value);
  if (!activeTab) return;
  activeTab.nodes = context.cloneSceneNodes(context.nodes.value);
  activeTab.selectedNodeId = context.selectedNodeId.value;
}
