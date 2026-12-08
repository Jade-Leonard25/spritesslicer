export function openNodeContextMenu(context, nodeId, event) {
  event.preventDefault();
  context.selectedNodeId.value = nodeId;
  context.contextMenu.value = { x: event.clientX, y: event.clientY, targetId: nodeId };
}
