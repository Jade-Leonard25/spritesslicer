import { createNodeComponent } from "../createNodeComponent.js";

export default createNodeComponent("Node2D", {
  category: "2D",
  methods: ["addChild", "getChildren", "getParent", "getPath", "duplicate", "queueFree"],
  properties: ["position", "rotation", "scale", "visible", "zIndex"],
});
