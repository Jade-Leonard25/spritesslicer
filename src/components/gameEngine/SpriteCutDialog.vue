<script setup lang="ts">
import { computed, onUnmounted, reactive, ref, watch } from "vue";
import { Check, X } from "@lucide/vue";
import { getProjectAsset, type AssetMetadata } from "../../engine/io/AssetLibrary";
import { getSpriteFrameRect, type SpriteFrameSettings } from "../../engine/spriteFrames";
import Dialog from "../ui/Dialog.vue";

const props = withDefaults(defineProps<{
  open: boolean;
  asset: AssetMetadata | null;
  settings?: Partial<SpriteFrameSettings>;
}>(), {
  settings: () => ({}),
});

const emit = defineEmits<{
  close: [];
  apply: [settings: SpriteFrameSettings];
}>();

const draft = reactive<SpriteFrameSettings>({
  columns: 1,
  rows: 1,
  frame: 0,
  marginLeft: 0,
  marginTop: 0,
  marginRight: 0,
  marginBottom: 0,
  spacingX: 0,
  spacingY: 0,
});
const sourceUrl = ref("");
const sourceSize = ref<{ width: number; height: number } | null>(null);
const sourceError = ref("");
const loading = ref(false);
let loadSequence = 0;
let activeUrl = "";

function resetDraft(): void {
  draft.columns = props.settings?.columns ?? 1;
  draft.rows = props.settings?.rows ?? 1;
  draft.frame = props.settings?.frame ?? 0;
  draft.marginLeft = props.settings?.marginLeft ?? 0;
  draft.marginTop = props.settings?.marginTop ?? 0;
  draft.marginRight = props.settings?.marginRight ?? 0;
  draft.marginBottom = props.settings?.marginBottom ?? 0;
  draft.spacingX = props.settings?.spacingX ?? 0;
  draft.spacingY = props.settings?.spacingY ?? 0;
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("The sprite sheet could not be decoded."));
    image.src = url;
  });
}

async function loadSource(): Promise<void> {
  const sequence = ++loadSequence;
  if (activeUrl) URL.revokeObjectURL(activeUrl);
  activeUrl = "";
  sourceUrl.value = "";
  sourceSize.value = null;
  sourceError.value = "";
  if (!props.open || !props.asset) return;

  loading.value = true;
  let pendingUrl = "";
  try {
    const asset = await getProjectAsset(props.asset.id);
    if (!asset) throw new Error("This image is no longer available in the asset library.");
    pendingUrl = URL.createObjectURL(asset.blob);
    const image = await loadImage(pendingUrl);
    if (sequence !== loadSequence) {
      URL.revokeObjectURL(pendingUrl);
      return;
    }
    activeUrl = pendingUrl;
    sourceUrl.value = pendingUrl;
    sourceSize.value = { width: image.naturalWidth, height: image.naturalHeight };
  } catch (error) {
    if (pendingUrl) URL.revokeObjectURL(pendingUrl);
    if (sequence === loadSequence) {
      sourceError.value = error instanceof Error ? error.message : "Could not load the sprite sheet.";
    }
  } finally {
    if (sequence === loadSequence) loading.value = false;
  }
}

const previewRects = computed(() => {
  if (!sourceSize.value) return [];
  try {
    const count = Math.min(draft.columns * draft.rows, 120);
    const rectangles = [];
    for (let frame = 0; frame < count; frame += 1) {
      rectangles.push({
        frame,
        ...getSpriteFrameRect(sourceSize.value.width, sourceSize.value.height, {
          ...draft,
          frame,
        }),
      });
    }
    return rectangles;
  } catch {
    return [];
  }
});

const validationError = computed(() => {
  if (loading.value) return "Loading sprite sheet…";
  if (sourceError.value) return sourceError.value;
  if (!sourceSize.value) return "Choose an image to cut.";
  try {
    getSpriteFrameRect(sourceSize.value.width, sourceSize.value.height, draft);
    return "";
  } catch (error) {
    return error instanceof Error ? error.message : "These cut settings are not valid.";
  }
});

const previewStyle = computed(() => {
  if (!sourceSize.value) return {};
  const scale = Math.min(640 / sourceSize.value.width, 330 / sourceSize.value.height);
  return {
    width: `${sourceSize.value.width * scale}px`,
    height: `${sourceSize.value.height * scale}px`,
  };
});

watch(
  () => [props.open, props.asset?.id] as const,
  ([open]) => {
    if (open) {
      resetDraft();
      void loadSource();
    } else {
      loadSequence += 1;
      if (activeUrl) URL.revokeObjectURL(activeUrl);
      activeUrl = "";
      sourceUrl.value = "";
      sourceSize.value = null;
      loading.value = false;
    }
  },
  { immediate: true },
);

onUnmounted(() => {
  loadSequence += 1;
  if (activeUrl) URL.revokeObjectURL(activeUrl);
});
</script>

<template>
  <Dialog
    :open="open"
    label="Cut Sprite Sheet"
    size="lg"
    panel-class="sprite-cut-dialog-panel"
    @close="emit('close')"
  >
    <header class="sprite-cut-header">
      <div>
        <h2>Cut Sprite Sheet</h2>
        <p>{{ asset?.name ?? "No image selected" }}<span v-if="sourceSize"> · {{ sourceSize.width }} × {{ sourceSize.height }} px</span></p>
      </div>
      <button type="button" class="sprite-cut-close" aria-label="Close dialog" @click="emit('close')"><X :size="16" /></button>
    </header>

    <div class="sprite-cut-body">
      <section class="sprite-cut-controls" aria-label="Sprite sheet cut settings">
        <label>Columns<input v-model.number="draft.columns" type="number" min="1" step="1" /></label>
        <label>Rows<input v-model.number="draft.rows" type="number" min="1" step="1" /></label>
        <label>Left margin (px)<input v-model.number="draft.marginLeft" type="number" min="0" step="1" /></label>
        <label>Top margin (px)<input v-model.number="draft.marginTop" type="number" min="0" step="1" /></label>
        <label>Right margin (px)<input v-model.number="draft.marginRight" type="number" min="0" step="1" /></label>
        <label>Bottom margin (px)<input v-model.number="draft.marginBottom" type="number" min="0" step="1" /></label>
        <label>Horizontal spacing (px)<input v-model.number="draft.spacingX" type="number" min="0" step="1" /></label>
        <label>Vertical spacing (px)<input v-model.number="draft.spacingY" type="number" min="0" step="1" /></label>
        <label>Selected frame<input v-model.number="draft.frame" type="number" min="0" :max="draft.columns * draft.rows - 1" step="1" /></label>
        <p v-if="validationError" class="sprite-cut-error" role="alert">{{ validationError }}</p>
      </section>

      <section class="sprite-cut-preview" aria-label="Sprite cut preview">
        <p class="sprite-cut-instructions">Click a frame to choose it. Margins and spacing are applied on every side of the sheet.</p>
        <div v-if="loading" class="sprite-cut-empty">Loading image…</div>
        <div v-else-if="sourceError" class="sprite-cut-empty error">{{ sourceError }}</div>
        <div v-else-if="sourceUrl && sourceSize" class="sprite-cut-sheet" :style="previewStyle">
          <img :src="sourceUrl" :alt="asset?.name ?? 'Sprite sheet'" draggable="false" />
          <svg
            :viewBox="`0 0 ${sourceSize.width} ${sourceSize.height}`"
            preserveAspectRatio="none"
            aria-label="Click a frame to select it"
          >
            <rect
              v-for="rect in previewRects"
              :key="rect.frame"
              :x="rect.x"
              :y="rect.y"
              :width="rect.width"
              :height="rect.height"
              :class="{ selected: draft.frame === rect.frame }"
              @click="draft.frame = rect.frame"
            />
          </svg>
        </div>
        <div v-else class="sprite-cut-empty">Import or assign an image before cutting.</div>
        <p v-if="sourceSize" class="sprite-cut-count">
          {{ Math.min(draft.columns * draft.rows, 120) }} frame{{ draft.columns * draft.rows === 1 ? "" : "s" }} · {{ Math.min(draft.columns * draft.rows, 120) }} maximum previews
        </p>
      </section>
    </div>

    <footer class="sprite-cut-footer">
      <button type="button" class="sprite-cut-cancel" @click="emit('close')">Cancel</button>
      <button type="button" class="sprite-cut-apply" :disabled="!!validationError" @click="emit('apply', { ...draft }); emit('close')">
        <Check :size="14" aria-hidden="true" />Apply cut
      </button>
    </footer>
  </Dialog>
</template>

<style scoped>
:deep(.sprite-cut-dialog-panel) {
  gap: 12px;
}

.sprite-cut-header,
.sprite-cut-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.sprite-cut-header h2 {
  margin: 0;
  color: #eceaf3;
  font-size: 15px;
}

.sprite-cut-header p,
.sprite-cut-instructions,
.sprite-cut-count {
  margin: 4px 0 0;
  color: #a4a4b0;
  font-size: 10px;
}

.sprite-cut-close {
  display: grid;
  width: 28px;
  height: 28px;
  place-items: center;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: #b8b8c2;
}

.sprite-cut-close:hover {
  background: #373843;
}

.sprite-cut-body {
  display: grid;
  min-height: 0;
  flex: 1;
  grid-template-columns: minmax(190px, 230px) minmax(0, 1fr);
  gap: 14px;
  overflow: hidden;
}

.sprite-cut-controls {
  display: grid;
  align-content: start;
  gap: 8px;
  overflow: auto;
  padding-right: 4px;
}

.sprite-cut-controls label {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 75px;
  align-items: center;
  gap: 8px;
  color: #c8c8d1;
  font-size: 10px;
}

.sprite-cut-controls input {
  width: 75px;
  min-height: 27px;
  padding: 3px 6px;
  border: 1px solid #474252;
  border-radius: 4px;
  background: #1d1e24;
  color: #e3e1ea;
}

.sprite-cut-error {
  margin: 0;
  color: #ff9a9a;
  font-size: 10px;
  line-height: 1.4;
}

.sprite-cut-preview {
  display: flex;
  min-width: 0;
  min-height: 0;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 9px;
  overflow: auto;
  border: 1px solid #3b3c46;
  border-radius: 5px;
  background-color: #24252d;
  background-image: linear-gradient(45deg, #30313b 25%, transparent 25%), linear-gradient(-45deg, #30313b 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #30313b 75%), linear-gradient(-45deg, transparent 75%, #30313b 75%);
  background-position: 0 0, 0 8px, 8px -8px, -8px 0;
  background-size: 16px 16px;
  padding: 12px;
}

.sprite-cut-instructions {
  text-align: center;
}

.sprite-cut-sheet {
  position: relative;
  flex: 0 0 auto;
  max-width: 100%;
}

.sprite-cut-sheet img,
.sprite-cut-sheet svg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}

.sprite-cut-sheet img {
  image-rendering: pixelated;
  object-fit: fill;
}

.sprite-cut-sheet svg {
  overflow: visible;
}

.sprite-cut-sheet rect {
  fill: #805ed022;
  stroke: #b4a1f3;
  stroke-width: 1;
  vector-effect: non-scaling-stroke;
  cursor: pointer;
}

.sprite-cut-sheet rect.selected {
  fill: #a48aff44;
  stroke: #ffe28a;
  stroke-width: 2;
}

.sprite-cut-empty {
  display: grid;
  min-height: 120px;
  flex: 1;
  place-items: center;
  color: #a4a4b0;
  font-size: 11px;
  text-align: center;
}

.sprite-cut-empty.error {
  color: #ff9a9a;
}

.sprite-cut-count {
  margin: 0;
}

.sprite-cut-footer {
  justify-content: flex-end;
  border-top: 1px solid #3b3c46;
  padding-top: 9px;
}

.sprite-cut-footer button {
  display: flex;
  min-height: 29px;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 0 10px;
  border: 1px solid #474252;
  border-radius: 4px;
  background: #302d3b;
  color: #e2dbf4;
  font-size: 10px;
}

.sprite-cut-footer .sprite-cut-apply {
  border-color: #7662b4;
  background: #51427e;
}

.sprite-cut-footer button:disabled {
  cursor: not-allowed;
  opacity: 0.5;
}

@media (max-width: 700px) {
  .sprite-cut-body {
    grid-template-columns: 1fr;
    grid-template-rows: auto minmax(150px, 1fr);
    overflow: auto;
  }

  .sprite-cut-controls {
    grid-template-columns: 1fr 1fr;
  }
}
</style>
