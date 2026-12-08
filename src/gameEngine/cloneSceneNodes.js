export function cloneSceneNodes(source) {
  return source.map((node) => ({
    ...node,
    ...(node.animationConnections ? { animationConnections: [...node.animationConnections] } : {}),
  }));
}
