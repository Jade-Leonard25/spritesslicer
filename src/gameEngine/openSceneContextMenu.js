export function openSceneContextMenu(context, event) {
  event.preventDefault();
  const selectedId = context.nodes.value.find((node) => node.id === context.selectedNodeId.value)?.id;
  context.contextMenu.value = {
    x: event.clientX,
    y: event.clientY,
    targetId: selectedId ?? context.nodes.value[0]?.id ?? null,
  };
}
