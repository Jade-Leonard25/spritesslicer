export function getGeneratedImports(context, node) {
  const targetIds = new Set([
    ...(node.animationConnections ?? []),
    ...context.nodes.value
      .filter((target) => target.parentId === node.id)
      .map((target) => target.id),
  ]);
  return [...targetIds]
    .map((targetId) => context.nodes.value.find((target) => target.id === targetId))
    .filter((target) =>
      target &&
      target.id !== node.id &&
      (target.scriptAssetId || target.scriptSource !== undefined),
    )
    .map((target) => {
      const symbol = context.scriptSlug(target);
      return `import { ${symbol} as ${symbol}_${target.id} } from "./${context.nodeScriptFileName(target)}";`;
    })
    .join("\n");
}
