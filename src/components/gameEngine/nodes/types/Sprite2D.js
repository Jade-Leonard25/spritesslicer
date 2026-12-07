import { createNodeComponent } from "../createNodeComponent.js";

export default createNodeComponent("Sprite2D", {
  category: "Rendering",
  methods: ["setTexture", "setFrame", "setRegionEnabled"],
  properties: ["texture", "hframes", "vframes", "frame", "flipH", "flipV", "centered"],
});
