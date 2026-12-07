<script setup>
import { computed, ref } from "vue";
import { Grid2X2 } from "@lucide/vue";
import MapAtlasTiles from "./MapAtlasTiles.vue";

const props = defineProps({
  tileset: { type: Object, default: null },
  tiles: { type: Array, required: true },
  selection: { type: Object, required: true },
});

const emit = defineEmits(["select-area"]);
const cellSize = 26;
const outline = ref(null);
const sizeLabel = ref(null);
let drag = null;

const selection = computed(() => {
  const region = props.selection;
  const x = Math.min(region.x1 ?? region.x, region.x2 ?? region.x);
  const y = Math.min(region.y1 ?? region.y, region.y2 ?? region.y);
  const right = Math.max(region.x1 ?? region.x + region.width - 1, region.x2 ?? region.x + region.width - 1);
  const bottom = Math.max(region.y1 ?? region.y + region.height - 1, region.y2 ?? region.y + region.height - 1);
  return { x, y, width: right - x + 1, height: bottom - y + 1 };
});

const selectionLabel = computed(() => `${selection.value.width} × ${selection.value.height}`);

function updateRegion(x, y) {
  if (!drag) return;
  drag.x2 = x;
  drag.y2 = y;
  updateOutline(regionFromDrag());
}

function regionFromDrag() {
  const x = Math.min(drag.x1, drag.x2);
  const y = Math.min(drag.y1, drag.y2);
  return {
    x,
    y,
    width: Math.abs(drag.x2 - drag.x1) + 1,
    height: Math.abs(drag.y2 - drag.y1) + 1,
  };
}

function updateOutline(region) {
  const element = outline.value;
  if (!element) return;
  element.style.left = `${region.x * cellSize}px`;
  element.style.top = `${region.y * cellSize}px`;
  element.style.width = `${region.width * cellSize}px`;
  element.style.height = `${region.height * cellSize}px`;
  if (sizeLabel.value) sizeLabel.value.textContent = `Selection ${region.width} × ${region.height}`;
}

function startSelection(event) {
  if (event.button !== 0 || !props.tileset) return;
  const cell = event.target.closest("[data-column][data-row]");
  if (!cell) return;
  const x = Number(cell.dataset.column);
  const y = Number(cell.dataset.row);
  drag = { x1: x, y1: y, x2: x, y2: y };
  updateOutline(regionFromDrag());
  event.currentTarget.setPointerCapture(event.pointerId);
  event.preventDefault();
}

function moveSelection(event) {
  if (!drag) return;
  const cell = document.elementFromPoint(event.clientX, event.clientY)?.closest("[data-column][data-row]");
  if (!cell) return;
  updateRegion(Number(cell.dataset.column), Number(cell.dataset.row));
}

function endSelection(event) {
  if (!drag) return;
  if (event.type === "pointerup") {
    moveSelection(event);
    emit("select-area", regionFromDrag());
  } else {
    updateOutline(selection.value);
  }
  drag = null;
  if (event.currentTarget.hasPointerCapture(event.pointerId)) {
    event.currentTarget.releasePointerCapture(event.pointerId);
  }
}
</script>

<template>
  <section class="atlas-dock">
    <header class="atlas-dock-header">
      <div>
        <strong><Grid2X2 :size="13" aria-hidden="true" /> Tile Atlas</strong>
        <small>{{ tileset ? `${tileset.name} · drag to select a rectangular region` : "Import a tileset image to select tiles" }}</small>
      </div>
      <span v-if="tileset" ref="sizeLabel" class="selection-size">Selection {{ selectionLabel }}</span>
    </header>
    <div
      v-if="tileset"
      class="atlas-scroll"
      @pointerdown="startSelection"
      @pointermove="moveSelection"
      @pointerup="endSelection"
      @pointercancel="endSelection"
    >
      <div
        class="atlas-sheet-grid"
      >
        <MapAtlasTiles :tiles="tiles" :columns="tileset.columns" />
        <div
          ref="outline"
          class="selection-outline"
          :style="{
            left: `${selection.x * cellSize}px`,
            top: `${selection.y * cellSize}px`,
            width: `${selection.width * cellSize}px`,
            height: `${selection.height * cellSize}px`,
          }"
        ></div>
      </div>
    </div>
    <div v-else class="atlas-dock-empty">Import a tileset image from the right sidebar to populate the atlas.</div>
  </section>
</template>

<style scoped>
.atlas-dock { display: flex; min-height: 100px; max-height: 178px; flex: 0 0 150px; flex-direction: column; gap: 7px; padding: 8px 10px 9px; border: 1px solid var(--border); border-radius: 7px; background: var(--panel); }
.atlas-dock-header { display: flex; min-height: 24px; align-items: center; justify-content: space-between; gap: 8px; }
.atlas-dock-header strong, .atlas-dock-header small { display: block; }
.atlas-dock-header strong { display: flex; align-items: center; gap: 5px; color: var(--text); font-size: 11px; font-weight: 650; }
.atlas-dock-header small { max-width: 520px; margin-top: 2px; overflow: hidden; color: var(--muted); font-size: 9px; text-overflow: ellipsis; white-space: nowrap; }
.selection-size { flex: 0 0 auto; padding: 3px 6px; border: 1px solid #69559e; border-radius: 4px; background: var(--accent-bg); color: #d8ccff; font-size: 9px; }
.atlas-scroll { min-height: 0; flex: 1; overflow: auto; overscroll-behavior: contain; border: 1px solid var(--border); border-radius: 4px; background: #101117; touch-action: none; }
.atlas-sheet-grid { position: relative; width: max-content; }
.selection-outline { position: absolute; z-index: 1; border: 2px solid var(--accent); background: #a78bfa26; box-shadow: 0 0 0 1px #111; pointer-events: none; }
.atlas-dock-empty { display: grid; min-height: 45px; flex: 1; place-items: center; border: 1px dashed var(--border-strong); border-radius: 5px; color: var(--muted); font-size: 9px; text-align: center; }
@media (max-width: 720px) {
  .atlas-dock { flex-basis: 110px; }
}
</style>
