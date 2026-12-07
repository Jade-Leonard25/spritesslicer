import { createNodeComponent } from "../createNodeComponent.js";

export default createNodeComponent("AnimatedSprite2D", {
  category: "Rendering",
  methods: ["play", "pause", "stop", "setFrame", "addAnimation"],
  properties: ["spriteFrames", "animation", "frame", "speedScale", "playing"],
});
