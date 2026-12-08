export function getSelectedSpriteFrameSettings(context) {
  return {
    columns: context.selectedNode.value?.columns ?? 1,
    rows: context.selectedNode.value?.rows ?? 1,
    frame: context.selectedNode.value?.frame ?? 0,
    marginLeft: context.selectedNode.value?.marginLeft ?? 0,
    marginTop: context.selectedNode.value?.marginTop ?? 0,
    marginRight: context.selectedNode.value?.marginRight ?? 0,
    marginBottom: context.selectedNode.value?.marginBottom ?? 0,
    spacingX: context.selectedNode.value?.spacingX ?? 0,
    spacingY: context.selectedNode.value?.spacingY ?? 0,
  };
}
