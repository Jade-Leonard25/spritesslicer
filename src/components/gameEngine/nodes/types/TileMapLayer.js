import { createNodeComponent } from "../createNodeComponent.js";

export default createNodeComponent("TileMapLayer", {
  category: "Tilemaps",
  properties: [
    "enabled",
    "tileSet",
    "tileSize",
    "renderingEnabled",
    "physicsEnabled",
    "collisionLayer",
    "collisionMask",
  ],
});
