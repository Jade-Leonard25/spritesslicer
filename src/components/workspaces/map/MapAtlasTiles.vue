<script setup>
import Button from "../../ui/Button.vue";

const props = defineProps({
  tiles: { type: Array, required: true },
  columns: { type: Number, required: true },
});

const cellSize = 26;

function tileStyle(tile) {
  return {
    backgroundImage: `url("${tile.tileset.src}")`,
    backgroundSize: `${tile.tileset.columns * cellSize}px ${tile.tileset.rows * cellSize}px`,
    backgroundPosition: `-${tile.column * cellSize}px -${tile.row * cellSize}px`,
  };
}
</script>

<template>
  <div class="atlas-tile-grid" :style="{ gridTemplateColumns: `repeat(${props.columns}, ${cellSize}px)` }">
    <Button
      v-for="tile in props.tiles"
      :key="tile.index"
      class="atlas-cell"
      :data-column="tile.column"
      :data-row="tile.row"
      :style="tileStyle(tile)"
      :title="`Column ${tile.column + 1}, row ${tile.row + 1}`"
      tabindex="-1"
    ></Button>
  </div>
</template>

<style scoped>
.atlas-tile-grid { display: grid; width: max-content; }
.atlas-cell { width: 26px; height: 26px; padding: 0; border: 1px solid #55515e; background-color: #272832; background-repeat: no-repeat; image-rendering: pixelated; cursor: crosshair; }
.atlas-cell:hover { box-shadow: inset 0 0 0 1px #fff; }
</style>
