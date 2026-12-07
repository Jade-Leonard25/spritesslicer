<script setup>
import { ref } from "vue";
import { FileUp, ImagePlus, Trash2 } from "@lucide/vue";
import Button from "../../ui/Button.vue";

defineProps({
  tilesets: { type: Array, required: true },
  selectedTilesetId: { type: String, default: "" },
  tileWidth: { type: Number, required: true },
  tileHeight: { type: Number, required: true },
});

const emit = defineEmits([
  "import",
  "drop-file",
  "select-tileset",
  "remove-tileset",
  "update:tile-width",
  "update:tile-height",
]);
const dragging = ref(false);

function dropImage(event) {
  dragging.value = false;
  const file = event.dataTransfer?.files?.[0];
  if (file) emit("drop-file", file);
}
</script>

<template>
  <section class="tileset-sidebar">
    <header class="dock-heading">
      <div>
        <strong>Tile Sets</strong>
        <small>Import an atlas and choose tiles</small>
      </div>
      <Button class="btn compact" @click="emit('import')"><ImagePlus :size="13" aria-hidden="true" />Import image</Button>
    </header>

    <div class="tile-source-size">
      <label>Tile width<input :value="tileWidth" type="number" min="1" max="512" @input="emit('update:tile-width', Number($event.target.value))" /></label>
      <span>×</span>
      <label>Tile height<input :value="tileHeight" type="number" min="1" max="512" @input="emit('update:tile-height', Number($event.target.value))" /></label>
      <small>px</small>
    </div>

    <div
      class="tileset-dropzone"
      :class="{ dragging }"
      @dragenter.prevent="dragging = true"
      @dragover.prevent="dragging = true"
      @dragleave.prevent="dragging = false"
      @drop.prevent="dropImage"
    >
      <strong>Drop a tileset image here</strong>
      <small>PNG, JPG, WEBP or BMP · tiles are sliced at the size above</small>
      <Button class="browse-button" @click="emit('import')"><FileUp :size="13" aria-hidden="true" />Browse files…</Button>
    </div>

    <div v-if="tilesets.length" class="tileset-library">
      <div class="dock-section-title">IMPORTED ATLASES</div>
      <div
        v-for="tileset in tilesets"
        :key="tileset.id"
        class="tileset-card"
        :class="{ active: selectedTilesetId === tileset.id }"
        :title="tileset.name"
      >
        <Button class="tileset-select" @click="emit('select-tileset', tileset.id)">
          <img :src="tileset.src" alt="" />
          <span class="tileset-copy">
            <strong>{{ tileset.name }}</strong>
            <small>{{ tileset.columns }} × {{ tileset.rows }} tiles · {{ tileset.tileW }} × {{ tileset.tileH }} px</small>
          </span>
        </Button>
        <Button
          class="tileset-remove"
          type="button"
          :aria-label="`Remove ${tileset.name}`"
          title="Remove image and its placed tiles"
          @click.stop="emit('remove-tileset', tileset.id)"
        ><Trash2 :size="14" aria-hidden="true" /></Button>
      </div>
    </div>

  </section>
</template>

<style scoped>
.tileset-sidebar { display: flex; flex-direction: column; gap: 8px; padding-top: 7px; border-top: 1px solid var(--border); }
.dock-heading { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
.dock-heading strong, .dock-heading small { display: block; }
.dock-heading strong, .atlas-heading strong { color: var(--text); font-size: 11px; font-weight: 650; }
.dock-heading small, .atlas-heading small { margin-top: 2px; color: var(--muted); font-size: 9px; }
.tile-source-size { display: flex; align-items: flex-end; gap: 5px; }
.tile-source-size label { display: flex; min-width: 0; flex: 1; flex-direction: column; gap: 3px; color: var(--muted); font-size: 9px; }
.tile-source-size input { width: 100%; height: 24px; padding: 0 6px; border: 1px solid var(--border-strong); border-radius: 4px; background: var(--raised); color: var(--text); font-size: 10px; }
.tile-source-size > span, .tile-source-size > small { padding-bottom: 5px; color: var(--muted); font-size: 9px; }
.tileset-dropzone { display: flex; min-height: 66px; flex-direction: column; align-items: center; justify-content: center; gap: 3px; padding: 7px; border: 1px dashed #49405f; border-radius: 6px; background: #191722; text-align: center; transition: background .12s, border-color .12s; }
.tileset-dropzone.dragging { border-color: var(--accent); background: var(--accent-bg); }
.tileset-dropzone strong { color: #ded8ef; font-size: 10px; font-weight: 550; }
.tileset-dropzone small { color: var(--muted); font-size: 8px; line-height: 1.35; }
.browse-button { display: inline-flex; align-items: center; gap: 5px; padding: 2px 5px; border: 0; background: transparent; color: var(--accent); font-size: 9px; cursor: pointer; }
.browse-button:hover { text-decoration: underline; }
.tileset-library { display: flex; max-height: 160px; flex-direction: column; gap: 4px; overflow-y: auto; }
.dock-section-title { color: var(--muted); font-size: 8px; font-weight: 700; letter-spacing: .8px; }
.tileset-card { display: flex; min-width: 0; align-items: center; gap: 4px; padding: 3px; border: 1px solid var(--border); border-radius: 5px; background: var(--raised); }
.tileset-card:hover { border-color: var(--border-strong); }
.tileset-card.active { border-color: #69559e; background: var(--accent-bg); }
.tileset-select { display: flex; min-width: 0; flex: 1; align-items: center; gap: 7px; padding: 1px; border: 0; background: transparent; color: inherit; text-align: left; cursor: pointer; }
.tileset-select:hover .tileset-copy strong { color: #d8ccff; }
.tileset-remove { display: grid; width: 24px; height: 24px; flex: 0 0 24px; place-items: center; border: 0; border-radius: 4px; background: transparent; color: var(--muted); font-size: 15px; cursor: pointer; }
.tileset-remove:hover { background: #422b36; color: #ff9aaf; }
.tileset-card img { width: 31px; height: 31px; flex: 0 0 31px; border-radius: 3px; background-color: #0b0c10; object-fit: contain; image-rendering: pixelated; }
.tileset-copy { min-width: 0; }
.tileset-copy strong, .tileset-copy small { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tileset-copy strong { color: var(--text); font-size: 9px; font-weight: 550; }
.tileset-copy small { margin-top: 2px; color: var(--muted); font-size: 8px; }
.btn { flex: 0 0 auto; }
</style>
