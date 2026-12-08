import { createSceneGraph } from "./sceneGraph.js";

export function sortSceneTree(nodes) {
  const ordered = createSceneGraph(nodes.value).sortNodes();
  if (ordered !== nodes.value) nodes.value = ordered;
}
