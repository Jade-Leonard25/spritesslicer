import { createSceneGraph } from "./sceneGraph.js";

export async function mountSceneNodes(context, sceneNodes) {
  const viewport = context.gameViewport.value;
  if (!viewport) throw new Error("The 2D viewport is not ready to load a scene.");
  const graph = createSceneGraph(sceneNodes);
  for (const node of [...sceneNodes].sort((a, b) => graph.depthOf(a) - graph.depthOf(b))) {
    if (!(await context.registerEditorNode(node))) {
      throw new Error(context.assetError.value || `Could not create ${node.name}.`);
    }
    if (node.assetId) {
      const asset = await context.getProjectAsset(node.assetId);
      if (!asset || !asset.mimeType.startsWith("image/")) {
        throw new Error(`The image for ${node.name} is missing from the project assets.`);
      }
      await viewport.addImageAsset(String(node.id), asset.blob);
      viewport.setNodeTransform(String(node.id), {
        x: node.x,
        y: node.y,
        rotation: node.rotation,
        scale: node.scale,
      });
      viewport.setNodeVisible(String(node.id), node.visible ?? true);
      viewport.setImageFrame(String(node.id), context.getSpriteFrameSettings(node));
      viewport.setImageAnimation(String(node.id), {
        playing: node.type === "AnimatedSprite2D" && node.animationPlaying === true,
        fps: node.animationFps ?? 8,
      });
    }
    if (node.scriptSource !== undefined) {
      await context.saveNodeScriptFile(node, node.scriptSource);
    }
  }
  viewport.setMovementControllers(context.movementControllers.value);
}
