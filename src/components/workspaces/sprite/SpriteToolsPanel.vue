<script setup>
import { ref } from "vue";
import { Check, Eraser, PaintBucket, Pencil, Palette, Pipette, Plus, Trash2 } from "@lucide/vue";
import Button from "../../ui/Button.vue";

defineProps({
  tool: { type: String, required: true },
  color: { type: String, required: true },
  mirrorX: Boolean,
  mirrorY: Boolean,
  size: { type: Number, required: true },
});

const emit = defineEmits(["update:tool", "update:color", "update:mirror-x", "update:mirror-y", "resize"]);
const tools = ["pencil", "eraser", "fill", "eyedropper"];
const icons = { pencil: Pencil, eraser: Eraser, fill: PaintBucket, eyedropper: Pipette };
const defaultColors = ["#111827", "#ffffff", "#ef4444", "#f97316", "#facc15", "#84cc16", "#22c55e", "#14b8a6", "#06b6d4", "#3b82f6", "#6366f1", "#8b5cf6", "#d946ef", "#ec4899", "#a16207", "#94a3b8"];
const paletteStorageKey = "frameslice.sprite.palette";

function loadPalette() {
  try {
    const saved = JSON.parse(localStorage.getItem(paletteStorageKey) || "null");
    if (Array.isArray(saved)) {
      const valid = saved.filter((color) => typeof color === "string" && /^#[\da-f]{6}$/i.test(color)).slice(0, 32);
      if (valid.length) return valid;
    }
  } catch {
    return [...defaultColors];
  }
  return [...defaultColors];
}

const colors = ref(loadPalette());
const paletteMode = ref(false);

function savePalette() {
  localStorage.setItem(paletteStorageKey, JSON.stringify(colors.value));
}

function addPaletteColor(color) {
  if (colors.value.length >= 32 || colors.value.includes(color.toLowerCase())) return;
  colors.value.push(color.toLowerCase());
  savePalette();
}

function removePaletteColor(color) {
  if (colors.value.length <= 1) return;
  colors.value = colors.value.filter((item) => item !== color);
  savePalette();
}
</script>

<template>
  <aside class="side-panel sprite-tools">
    <div class="panel-label">TOOLS</div>
    <Button v-for="item in tools" :key="item" class="btn tool-button" :class="{ selected: tool === item }" :aria-label="item" :title="item" :aria-pressed="tool === item" @click="emit('update:tool', item)">
      <component :is="icons[item]" :size="16" :stroke-width="1.8" aria-hidden="true" />
    </Button>
    <div class="palette-heading">
      <div class="panel-label color-label"><Palette :size="13" aria-hidden="true" />PALETTE</div>
      <Button class="palette-mode-button" :class="{ selected: paletteMode }" @click="paletteMode = !paletteMode">
        <Pencil v-if="!paletteMode" :size="12" aria-hidden="true" />
        <Check v-else :size="12" aria-hidden="true" />
        {{ paletteMode ? "Done" : "Edit" }}
      </Button>
    </div>
    <label class="color-input"><span :style="{ background: color }"></span><input :value="color" type="color" aria-label="Choose current color" @input="emit('update:color', $event.target.value)" /></label>
    <div class="palette">
      <span v-for="swatch in colors" :key="swatch" class="palette-item">
        <Button class="palette-swatch" :class="{ active: color.toLowerCase() === swatch }" :style="{ background: swatch }" :title="`Select ${swatch}`" :aria-label="`Select color ${swatch}`" @click="emit('update:color', swatch)"></Button>
        <Button v-if="paletteMode" class="palette-remove" :disabled="colors.length <= 1" :aria-label="`Remove color ${swatch}`" @click="removePaletteColor(swatch)"><Trash2 :size="9" aria-hidden="true" /></Button>
      </span>
      <Button v-if="paletteMode" class="palette-add" :disabled="colors.length >= 32 || colors.includes(color.toLowerCase())" aria-label="Add current color to palette" title="Add current color" @click="addPaletteColor(color)"><Plus :size="13" aria-hidden="true" /></Button>
    </div>
    <p v-if="paletteMode" class="palette-hint">Choose a color, then add it to your saved palette.</p>
    <label class="check-row"><input :checked="mirrorX" type="checkbox" @change="emit('update:mirror-x', $event.target.checked)" /> Mirror horizontally</label>
    <label class="check-row"><input :checked="mirrorY" type="checkbox" @change="emit('update:mirror-y', $event.target.checked)" /> Mirror vertically</label>
    <label class="field-label">Canvas size
      <select :value="size" @change="emit('resize', $event.target.value)">
        <option :value="16">16 × 16</option><option :value="32">32 × 32</option><option :value="64">64 × 64</option>
      </select>
    </label>
  </aside>
</template>

<style scoped>
.palette-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.palette-mode-button {
  padding: 2px 6px;
  border: 1px solid var(--border-strong);
  border-radius: 4px;
  background: var(--raised);
  color: var(--muted);
  font-size: 10px;
  cursor: pointer;
}

.palette-mode-button.selected {
  border-color: var(--accent);
  color: var(--text);
}

.palette-item {
  position: relative;
  display: inline-flex;
}

.palette .palette-swatch {
  width: 22px;
  height: 22px;
}

.palette .palette-swatch.active {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

.palette .palette-remove {
  position: absolute;
  top: -5px;
  right: -5px;
  display: grid;
  width: 13px;
  height: 13px;
  padding: 0;
  place-items: center;
  border: 1px solid var(--border-strong);
  border-radius: 50%;
  background: #22232c;
  color: var(--text);
  font-size: 10px;
  line-height: 1;
  cursor: pointer;
}

.palette .palette-remove:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.palette .palette-add {
  width: 22px;
  height: 22px;
  padding: 0;
  border: 1px dashed var(--border-strong);
  border-radius: 4px;
  background: transparent;
  color: var(--text);
  font-size: 16px;
  line-height: 1;
  cursor: pointer;
}

.palette .palette-add:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.palette-hint {
  margin: 0;
  color: var(--muted);
  font-size: 10px;
  line-height: 1.4;
}
</style>
