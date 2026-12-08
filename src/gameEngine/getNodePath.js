import { createSceneGraph } from "./sceneGraph.js";

export function getNodePath(context, node) {
  const path = [node.name];
  let parentId = node.parentId;
  const nodeById = createSceneGraph(context.nodes.value).nodeById;
  while (parentId !== null) {
    const parent = nodeById.get(parentId);
    if (!parent) break;
    path.unshift(parent.name);
    parentId = parent.parentId;
  }
  return `/${path.join("/")}`;
}
