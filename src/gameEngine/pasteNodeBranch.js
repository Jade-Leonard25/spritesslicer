import { createSceneGraph } from "./sceneGraph.js";

export async function pasteNodeBranch(context) {
  const clipboard = context.nodeBranchClipboard.value;
  if (!clipboard?.nodes.length) return;
  const root = clipboard.nodes[0];
  if (!root) return;
  const parent =
    (clipboard.parentId === null
      ? null
      : context.nodes.value.find((node) => node.id === clipboard.parentId)) ??
    (context.selectedNode.value && !clipboard.nodes.some((node) => node.id === context.selectedNode.value?.id)
      ? context.selectedNode.value
      : null);
  if (root.type === "CharacterController2D" && parent?.type !== "CharacterBody2D") {
    context.log("A CharacterController2D branch can only be pasted under a CharacterBody2D.");
    return;
  }
  const previousNextNodeId = context.currentNextNodeId();
  const idMap = new Map(clipboard.nodes.map((node) => [node.id, context.nextNodeId()]));
  const pastedNodes = clipboard.nodes.map((node) => {
    const newId = idMap.get(node.id);
    if (newId === undefined) throw new Error(`Could not assign a new ID to ${node.name}.`);
    const parentId = node.id === root.id
      ? parent?.id ?? null
      : node.parentId === null
        ? null
        : idMap.get(node.parentId) ?? null;
    const animationConnections = node.animationConnections
      ?.filter((targetId) => idMap.has(targetId))
      .map((targetId) => idMap.get(targetId))
      .filter((targetId) => targetId !== undefined);
    return {
      ...node,
      id: newId,
      parentId,
      x: node.id === root.id ? node.x + 24 : node.x,
      y: node.id === root.id ? node.y + 24 : node.y,
      scriptAssetId: undefined,
      animationPlaying: false,
      animationConnections,
    };
  });
  const controllerParents = new Set();
  for (const node of pastedNodes) {
    if (node.type !== "CharacterController2D") continue;
    const controllerParent = pastedNodes.find((candidate) => candidate.id === node.parentId)
      ?? context.nodes.value.find((candidate) => candidate.id === node.parentId);
    if (controllerParent?.type !== "CharacterBody2D") {
      context.setNextNodeId(previousNextNodeId);
      context.log("CharacterController2D must remain a child of CharacterBody2D.");
      return;
    }
    if (controllerParents.has(controllerParent.id) ||
      context.nodes.value.some((candidate) => candidate.type === "CharacterController2D" && candidate.parentId === controllerParent.id)) {
      context.setNextNodeId(previousNextNodeId);
      context.log(`${controllerParent.name} already has a CharacterController2D child.`);
      return;
    }
    controllerParents.add(controllerParent.id);
  }

  try {
    if (parent && !(await context.ensureNodeRegistered(parent))) {
      throw new Error(context.assetError.value || "The target parent could not be added to the 2D viewport.");
    }
    context.nodes.value = [...context.nodes.value, ...pastedNodes];
    await context.mountSceneNodes(pastedNodes);
    if (parent) await context.syncNodeScriptParents([parent.id]);
    context.sortSceneTree();
    context.selectedNodeId.value = idMap.get(root.id) ?? null;
    context.recordHistory(`Pasted ${root.name} branch`);
    context.log(`Pasted ${root.name} and its descendants.`);
  } catch (error) {
    const pastedGraph = createSceneGraph(pastedNodes);
    for (const node of [...pastedNodes].sort((a, b) => pastedGraph.depthOf(b) - pastedGraph.depthOf(a))) {
      context.gameViewport.value?.removeEditorNode(String(node.id));
    }
    const scriptIds = pastedNodes.flatMap((node) => node.scriptAssetId ? [node.scriptAssetId] : []);
    context.nodes.value = context.nodes.value.filter((node) => !pastedNodes.some((pasted) => pasted.id === node.id));
    context.setNextNodeId(previousNextNodeId);
    await Promise.allSettled(scriptIds.map((assetId) => context.deleteProjectAsset(assetId)));
    await context.refreshAssets();
    context.assetError.value = error instanceof Error ? error.message : "Could not paste this node branch.";
    context.log(`Node paste failed: ${context.assetError.value}`);
  }
}
