import { createNodeComponent } from "../createNodeComponent.js";

export default createNodeComponent("ColorRect", {
  category: "User Interface",
  methods: ["setColor"],
  properties: ["color", "size", "position", "visible"],
});
