import { createSceneGraph } from "./sceneGraph.js";

export function getMovementControllers(context) {
  const graph = createSceneGraph(context.nodes.value);
  return context.nodes.value.flatMap((node) => {
    if (node.type !== "CharacterController2D") return [];
    let parentId = node.parentId;
    while (parentId !== null) {
      const parent = graph.nodeById.get(parentId);
      if (!parent) return [];
      if (parent.type === "CharacterBody2D") {
        return [{
          targetId: String(parent.id),
          moveUp: node.moveUp ?? "w",
          moveDown: node.moveDown ?? "s",
          moveLeft: node.moveLeft ?? "a",
          moveRight: node.moveRight ?? "d",
          movementSpeed: node.movementSpeed ?? 200,
        }];
      }
      parentId = parent.parentId;
    }
    return [];
  });
}
