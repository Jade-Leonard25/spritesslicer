export function getSpriteFrameSettings(node, frame = node.frame ?? 0) {
  return {
    columns: node.columns ?? 1,
    rows: node.rows ?? 1,
    frame,
    marginLeft: node.marginLeft ?? 0,
    marginTop: node.marginTop ?? 0,
    marginRight: node.marginRight ?? 0,
    marginBottom: node.marginBottom ?? 0,
    spacingX: node.spacingX ?? 0,
    spacingY: node.spacingY ?? 0,
  };
}
