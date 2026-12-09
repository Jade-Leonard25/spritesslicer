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
        let target = parent;
        let ancestorId = parent.parentId;
        while (ancestorId !== null) {
          const ancestor = graph.nodeById.get(ancestorId);
          if (!ancestor) break;
          if (ancestor.type === "Sprite2D" || ancestor.type === "AnimatedSprite2D") {
            target = ancestor;
            break;
          }
          ancestorId = ancestor.parentId;
        }
        return [{
          targetId: String(target.id),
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
