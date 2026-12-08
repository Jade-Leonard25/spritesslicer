import { createSceneGraph } from "./sceneGraph.js";

export function getNodeBranch(context, rootId) {
  return createSceneGraph(context.nodes.value).collectBranch(rootId);
}
