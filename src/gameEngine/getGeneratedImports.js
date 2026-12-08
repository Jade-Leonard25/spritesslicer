export function getGeneratedImports(context, node) {
  return (node.animationConnections ?? [])
    .map((targetId) => context.nodes.value.find((target) => target.id === targetId))
    .filter(Boolean)
    .map((target) => {
      const symbol = context.scriptSlug(target);
      return `import { ${symbol} as ${symbol}_${target.id} } from "./${context.nodeScriptFileName(target)}";`;
    })
    .join("\n");
}
