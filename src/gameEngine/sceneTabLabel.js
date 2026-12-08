export function sceneTabLabel(context, tab) {
  const tabNodes = tab.id === context.activeSceneTabId.value ? context.nodes.value : tab.nodes;
  return tabNodes.find((node) => node.parentId === null)?.name ?? tab.name;
}
