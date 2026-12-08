export function handleNodeShortcuts(context, event) {
  if (context.capturingMovementKey.value) return;
  const target = event.target;
  if (
    target instanceof HTMLElement &&
    (target.isContentEditable || target.closest("input, textarea, select, [contenteditable='true']"))
  ) {
    return;
  }
  const hasModifier = event.ctrlKey || event.metaKey;
  const key = event.key.toLowerCase();
  if (hasModifier && event.shiftKey && key === "a" && context.selectedNode.value) {
    event.preventDefault();
    context.contextMenu.value = null;
    context.pickChildSceneForSelectedNode();
  } else if (hasModifier && event.shiftKey && key === "c" && context.selectedNode.value) {
    event.preventDefault();
    context.contextMenu.value = null;
    void context.copySelectedNodePath();
  } else if (hasModifier && key === "a" && context.selectedNode.value) {
    event.preventDefault();
    context.contextMenu.value = null;
    context.openNodePicker("child");
  } else if (hasModifier && key === "x" && context.selectedNode.value) {
    event.preventDefault();
    context.contextMenu.value = null;
    context.copySelectedBranch(true);
  } else if (hasModifier && key === "c" && context.selectedNode.value) {
    event.preventDefault();
    context.contextMenu.value = null;
    context.copySelectedBranch();
  } else if (hasModifier && key === "v" && context.nodeBranchClipboard.value) {
    event.preventDefault();
    context.contextMenu.value = null;
    void context.pasteNodeBranch();
  } else if (!hasModifier && event.key === "F2" && context.selectedNode.value) {
    event.preventDefault();
    context.contextMenu.value = null;
    context.renamingNodeId.value = context.selectedNode.value.id;
  } else if (!hasModifier && event.key === "Delete" && context.selectedNode.value) {
    event.preventDefault();
    context.contextMenu.value = null;
    void context.deleteSelectedNode();
  }
}
