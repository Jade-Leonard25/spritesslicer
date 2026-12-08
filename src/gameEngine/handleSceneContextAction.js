export function handleSceneContextAction(context, action) {
  const targetId = context.contextMenu.value?.targetId;
  if (targetId !== null && targetId !== undefined && context.nodes.value.some((node) => node.id === targetId)) {
    context.selectedNodeId.value = targetId;
  }
  context.contextMenu.value = null;
  if (action === "add-child") context.openNodePicker("child");
  else if (action === "duplicate") void context.duplicateSelectedNode();
  else if (action === "instantiate-child-scene") context.pickChildSceneForSelectedNode();
  else if (action === "toggle-branch") context.toggleSelectedBranch();
  else if (action === "cut") context.copySelectedBranch(true);
  else if (action === "copy") context.copySelectedBranch();
  else if (action === "rename") context.renamingNodeId.value = context.selectedNode.value?.id ?? null;
  else if (action === "save-branch") {
    if (context.selectedNode.value) void context.saveNodeBranch(context.selectedNode.value);
  } else if (action === "copy-path") void context.copySelectedNodePath();
  else if (action === "documentation") context.openNodeDocumentation(context.selectedNode.value);
  else if (action === "paste") void context.pasteNodeBranch();
  else if (action === "delete") void context.deleteSelectedNode();
  else if (action === "script") void context.openNodeScript(context.selectedNode.value);
  else if (action === "create-2d-root") context.createRoot("Node2D");
  else if (action === "create-ui-root") context.createRoot("Control");
  else if (action === "create-other-root") context.openNodePicker("root");
}
