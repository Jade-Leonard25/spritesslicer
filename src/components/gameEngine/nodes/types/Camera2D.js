import { createNodeComponent } from "../createNodeComponent.js";

export default createNodeComponent("Camera2D", {
  category: "2D",
  methods: ["makeCurrent", "clearCurrent", "resetSmoothing"],
  properties: ["enabled", "zoom", "offset", "limitLeft", "limitTop", "limitRight", "limitBottom"],
});
