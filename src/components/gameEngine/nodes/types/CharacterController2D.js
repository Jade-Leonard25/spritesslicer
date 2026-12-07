import { createNodeComponent } from "../createNodeComponent.js";

export default createNodeComponent("CharacterController2D", {
  category: "Input",
  properties: ["movementSpeed", "moveUp", "moveDown", "moveLeft", "moveRight"],
});
