import { createNodeComponent } from "../createNodeComponent.js";

export default createNodeComponent("TileMap", {
  category: "Tilemaps",
  properties: ["tileSet", "tileSize", "renderingEnabled", "physicsEnabled"],
});
