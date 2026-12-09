<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import { Download, Film, Pause, Play } from "@lucide/vue";
import { motion } from "motion-v";
import Button from "../../ui/Button.vue";
import Input from "../../ui/Input.vue";
import PanelResizeHandle from "../../layout/PanelResizeHandle.vue";

const props = defineProps({
  slices: { type: Array, required: true },
  sourceImage: { type: String, default: "" },
  sourceName: { type: String, default: "" },
  embedded: { type: Boolean, default: false },
});

const emit = defineEmits(["open-slicer", "asset-export", "preview-frame"]);
const frames = ref([]);
const frameOrderUndo = ref([]);
const currentIndex = ref(0);
const draggedIndex = ref(null);
const dropTargetIndex = ref(null);
const duration = ref(120);
const playing = ref(false);
const exportError = ref("");
const sidebarWidth = ref(220);
const currentFrame = computed(() => frames.value[currentIndex.value] ?? null);
let playbackTimer = null;

watch(
  () => props.slices,
  (slices) => {
    stopPlayback();
    finishFrameDrag();
    frameOrderUndo.value = [];
    frames.value = slices.map((slice) => ({
      id: slice.id,
      frame: slice.frame,
      row: slice.row,
      column: slice.column,
      src: slice.processedSrc || slice.src,
    }));
    currentIndex.value = 0;
  },
  { immediate: true },
);

watch(
  currentFrame,
  (frame) => emit("preview-frame", frame?.frame ?? null),
  { immediate: true },
);

function stopPlayback() {
  playing.value = false;
  if (playbackTimer !== null) {
    window.clearTimeout(playbackTimer);
    playbackTimer = null;
  }
}

function scheduleNextFrame() {
  if (!playing.value || frames.value.length < 2) return;
  playbackTimer = window.setTimeout(() => {
    currentIndex.value = (currentIndex.value + 1) % frames.value.length;
    scheduleNextFrame();
  }, duration.value);
}

function togglePlayback() {
  if (playing.value) {
    stopPlayback();
    return;
  }
  if (frames.value.length < 2) return;
  playing.value = true;
  scheduleNextFrame();
}

function updateDuration(event) {
  const nextDuration = Math.max(40, Math.min(1000, Number(event.target.value) || 120));
  if (nextDuration !== duration.value) {
    frameOrderUndo.value.push({
      order: frames.value.map((frame) => frame.id),
      duration: duration.value,
    });
    if (frameOrderUndo.value.length > 60) frameOrderUndo.value.shift();
  }
  duration.value = nextDuration;
  event.target.value = duration.value;
  if (playing.value) {
    stopPlayback();
    playing.value = true;
    scheduleNextFrame();
  }
}

function selectFrame(index) {
  stopPlayback();
  currentIndex.value = index;
}

function seekAnimation(event) {
  stopPlayback();
  currentIndex.value = Number(event.target.value);
}

function startFrameDrag(index, event) {
  draggedIndex.value = index;
  event.dataTransfer.effectAllowed = "move";
  event.dataTransfer.setData("text/plain", String(index));
}

function finishFrameDrag() {
  draggedIndex.value = null;
  dropTargetIndex.value = null;
}

function undoFrameOrder() {
  const previous = frameOrderUndo.value.pop();
  if (!previous) return false;
  stopPlayback();
  const selectedFrameId = currentFrame.value?.id;
  const framesById = new Map(frames.value.map((frame) => [frame.id, frame]));
  frames.value = previous.order.map((id) => framesById.get(id)).filter(Boolean);
  duration.value = previous.duration;
  currentIndex.value = frames.value.findIndex((frame) => frame.id === selectedFrameId);
  return true;
}

function handleUndoShortcut(event) {
  if ((!event.ctrlKey && !event.metaKey) || event.key.toLowerCase() !== "z" || event.shiftKey) return;
  if (event.target instanceof HTMLElement && event.target.closest("input:not([type='range']):not([type='checkbox']), textarea, select, [contenteditable='true']")) return;
  if (undoFrameOrder()) event.preventDefault();
}

function reorderFrames(targetIndex) {
  const sourceIndex = draggedIndex.value;
  if (sourceIndex === null || sourceIndex === targetIndex) {
    finishFrameDrag();
    return;
  }

  frameOrderUndo.value.push({
    order: frames.value.map((frame) => frame.id),
    duration: duration.value,
  });
  if (frameOrderUndo.value.length > 60) frameOrderUndo.value.shift();
  const selectedFrameId = currentFrame.value?.id;
  const [frame] = frames.value.splice(sourceIndex, 1);
  frames.value.splice(targetIndex, 0, frame);
  currentIndex.value = frames.value.findIndex((item) => item.id === selectedFrameId);
  finishFrameDrag();
}

function loadFrameImage(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("A sliced frame could not be loaded."));
    image.src = src;
  });
}

async function exportSpritesheet() {
  if (!frames.value.length) return;
  exportError.value = "";
  try {
    const images = await Promise.all(frames.value.map((frame) => loadFrameImage(frame.src)));
    const cellWidth = Math.max(...images.map((image) => image.naturalWidth));
    const cellHeight = Math.max(...images.map((image) => image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = cellWidth * images.length;
    canvas.height = cellHeight;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas rendering is unavailable.");
    context.imageSmoothingEnabled = false;
    images.forEach((image, index) => {
      const x = index * cellWidth + Math.floor((cellWidth - image.naturalWidth) / 2);
      const y = Math.floor((cellHeight - image.naturalHeight) / 2);
      context.drawImage(image, x, y);
    });
    const blob = await new Promise((resolve, reject) => {
      canvas.toBlob((result) => result ? resolve(result) : reject(new Error("PNG encoding failed.")), "image/png");
    });
    const name = `animation-${images.length}-frames.png`;
    emit("asset-export", {
      blob,
      name,
      frameCount: images.length,
      frameDuration: duration.value,
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    link.click();
    URL.revokeObjectURL(url);
  } catch (error) {
    exportError.value = `Couldn't export spritesheet: ${error.message}`;
  }
}

onMounted(() => window.addEventListener("keydown", handleUndoShortcut));
onUnmounted(() => {
  window.removeEventListener("keydown", handleUndoShortcut);
  stopPlayback();
  emit("preview-frame", null);
});
</script>

<template>
  <div class="sprite-animation" :class="{ embedded }">
    <header class="sprite-animation-toolbar">
      <div>
        <h2>Sprite Animator</h2>
        <p>Animate the slices from your sprite sheet.</p>
      </div>
      <div class="sprite-animation-actions">
        <label class="animation-duration">Frame duration
          <Input :model-value="duration" type="number" min="40" max="1000" step="10" aria-label="Frame duration in milliseconds" @change="updateDuration" />
          <span>ms</span>
        </label>
        <Button :disabled="frames.length < 2" @click="togglePlayback">
          <component :is="playing ? Pause : Play" :size="14" aria-hidden="true" />
          {{ playing ? "Pause" : "Play" }}
        </Button>
        <Button v-if="!embedded" variant="primary" :disabled="!frames.length" @click="exportSpritesheet"><Download :size="14" aria-hidden="true" />Export spritesheet</Button>
      </div>
    </header>

    <div v-if="frames.length && !embedded" class="sprite-animation-content" :style="{ '--animation-sidebar-width': `${sidebarWidth}px` }">
      <motion.section
        v-if="!embedded"
        class="sprite-animation-stage"
        :initial="{ opacity: 0, y: 8 }"
        :animate="{ opacity: 1, y: 0 }"
        :transition="{ duration: 0.18 }"
      >
        <div class="sprite-animation-checker">
          <img v-if="currentFrame" :src="currentFrame.src" :alt="`Animation frame ${currentIndex + 1}`" />
        </div>
        <div class="sprite-animation-caption">
          <span>Frame {{ currentIndex + 1 }} of {{ frames.length }}</span>
          <span v-if="currentFrame">Row {{ currentFrame.row + 1 }} · Column {{ currentFrame.column + 1 }}</span>
        </div>
        <label class="sprite-animation-progress">
          <input
            type="range"
            min="0"
            :max="frames.length - 1"
            :value="currentIndex"
            :aria-valuetext="`Frame ${currentIndex + 1} of ${frames.length}`"
            aria-label="Playback position"
            @input="seekAnimation"
          />
        </label>
        <p class="sprite-animation-instructions">Drag frames in the timeline to reorder them · Play to preview · Adjust frame duration above</p>
      </motion.section>

      <PanelResizeHandle
        class="animation-sidebar-resizer"
        side="right"
        label="animation frames"
        :width="sidebarWidth"
        :min="170"
        :max="420"
        @update:width="sidebarWidth = $event"
      />

      <aside class="sprite-animation-sidebar">
        <section v-if="sourceImage" class="sprite-animation-source">
          <header><strong>Source sheet</strong><small>{{ sourceName }}</small></header>
          <div class="sprite-animation-source-image">
            <img :src="sourceImage" :alt="sourceName || 'Imported sprite sheet'" />
          </div>
        </section>
        <section class="sprite-animation-timeline" aria-label="Animation timeline">
          <header><strong>Frames</strong><small>{{ frames.length }} sliced sprites</small></header>
          <div class="sprite-animation-frames">
            <Button
              v-for="(frame, index) in frames"
              :key="frame.id"
              class="sprite-animation-frame"
              :class="{
                selected: currentIndex === index,
                dragging: draggedIndex === index,
                'drop-target': dropTargetIndex === index && draggedIndex !== index,
              }"
              draggable="true"
              :aria-label="`Select frame ${index + 1}, row ${frame.row + 1}, column ${frame.column + 1}`"
              :aria-current="currentIndex === index ? 'step' : undefined"
              @dragstart="startFrameDrag(index, $event)"
              @dragover.prevent="dropTargetIndex = index"
              @drop.prevent="reorderFrames(index)"
              @dragend="finishFrameDrag"
              @click="selectFrame(index)"
            >
              <img :src="frame.src" alt="" />
              <span>{{ String(index + 1).padStart(2, "0") }}</span>
            </Button>
          </div>
          <p v-if="frames.length < 2" class="muted">Slice at least two sprites to preview an animation.</p>
        </section>
      </aside>
    </div>

    <div v-else-if="!frames.length" class="sprite-animation-empty">
      <div class="empty-state">
        <span class="empty-icon">SA</span>
        <h2>{{ sourceImage ? "No frames selected" : "No sliced sprites yet" }}</h2>
        <p>{{ sourceImage ? "All slices are excluded from this animation. Keep at least one slice in Sprite Sheet to animate it." : embedded ? "Select a sprite node with an imported image to create animation frames." : "Open a sprite sheet in Image Slicer and create slices. They’ll appear here as animation frames." }}</p>
        <div v-if="sourceImage" class="sprite-animation-empty-source">
          <img :src="sourceImage" :alt="sourceName || 'Imported sprite sheet'" />
          <span>{{ sourceName || "Imported sprite sheet" }}</span>
        </div>
        <Button v-if="!embedded" variant="primary" @click="emit('open-slicer')"><Film :size="14" aria-hidden="true" />Open Image Slicer</Button>
      </div>
    </div>
    <p v-if="exportError" class="error-text">{{ exportError }}</p>
  </div>
</template>

<style scoped>
.sprite-animation {
  display: flex;
  min-width: 0;
  min-height: 0;
  flex: 1;
  flex-direction: column;
  gap: 10px;
}

.sprite-animation-toolbar {
  display: flex;
  min-height: 42px;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.sprite-animation-toolbar h2 { margin: 0; font-size: 13px; }
.sprite-animation-toolbar p { margin: 3px 0 0; color: var(--muted); font-size: 10px; }
.sprite-animation-actions { display: flex; align-items: center; gap: 7px; }
.animation-duration { display: flex; align-items: center; gap: 5px; color: var(--muted); font-size: 9px; }
.animation-duration :deep(.ui-input) { width: 58px; height: 28px; }
.sprite-animation-content { display: grid; min-height: 0; flex: 1; grid-template-columns: minmax(0, 1fr) 12px minmax(170px, var(--animation-sidebar-width, 220px)); gap: 8px; }
.sprite-animation-sidebar { display: flex; min-width: 0; min-height: 0; flex-direction: column; gap: 8px; }
.sprite-animation-source { display: flex; min-height: 0; flex-direction: column; gap: 6px; padding: 8px; border: 1px solid var(--border); border-radius: 8px; background: var(--panel); }
.sprite-animation-source > header, .sprite-animation-timeline > header { display: flex; justify-content: space-between; gap: 5px; }
.sprite-animation-source > header strong { font-size: 10px; }
.sprite-animation-source > header small { max-width: 120px; overflow: hidden; color: var(--muted); font-size: 8px; text-overflow: ellipsis; white-space: nowrap; }
.sprite-animation-source-image { display: grid; min-height: 72px; max-height: 140px; flex: 1; place-items: center; overflow: hidden; border-radius: 4px; background-color: #34313d; background-image: linear-gradient(45deg, #46424f 25%, transparent 25%), linear-gradient(-45deg, #46424f 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #46424f 75%), linear-gradient(-45deg, transparent 75%, #46424f 75%); background-position: 0 0, 0 8px, 8px -8px, -8px 0; background-size: 16px 16px; }
.sprite-animation-source-image img { max-width: 100%; max-height: 100%; image-rendering: pixelated; object-fit: contain; }
.sprite-animation-stage { display: flex; min-width: 0; min-height: 0; flex-direction: column; align-items: center; justify-content: center; gap: 8px; overflow: hidden; border: 1px solid var(--border); border-radius: 9px; background: #0b0c10; }
.sprite-animation-checker { display: grid; width: min(100%, 64vh, 620px); aspect-ratio: 1; place-items: center; overflow: hidden; border: 1px solid var(--border-strong); border-radius: 5px; background-color: #34313d; background-image: linear-gradient(45deg, #46424f 25%, transparent 25%), linear-gradient(-45deg, #46424f 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #46424f 75%), linear-gradient(-45deg, transparent 75%, #46424f 75%); background-position: 0 0, 0 8px, 8px -8px, -8px 0; background-size: 16px 16px; }
.sprite-animation-checker img { max-width: 100%; max-height: 100%; image-rendering: pixelated; object-fit: contain; }
.sprite-animation-caption { display: flex; width: min(100%, 620px); justify-content: space-between; gap: 8px; color: var(--muted); font-size: 9px; }
.sprite-animation-progress { display: block; width: min(100%, 620px); }
.sprite-animation-progress input { display: block; width: 100%; height: 14px; margin: 0; accent-color: var(--accent); cursor: pointer; }
.sprite-animation-timeline { display: flex; min-height: 0; flex: 1; flex-direction: column; gap: 8px; padding: 10px; border: 1px solid var(--border); border-radius: 9px; background: var(--panel); }
.sprite-animation-timeline > header strong { font-size: 11px; }
.sprite-animation-timeline > header small { color: var(--muted); font-size: 9px; }
.sprite-animation-instructions { max-width: 90%; margin: 0; color: var(--muted); font-size: 9px; line-height: 1.4; text-align: center; }
.sprite-animation-frames { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); align-content: start; gap: 6px; overflow-y: auto; }
.sprite-animation-frame { display: flex; min-width: 0; height: 78px; flex-direction: column; align-items: center; justify-content: center; gap: 4px; padding: 5px; border: 1px solid var(--border); border-radius: 6px; background: var(--raised); color: var(--muted); cursor: grab; }
.sprite-animation-frame:active { cursor: grabbing; }
.sprite-animation-frame.selected { border-color: var(--accent); background: var(--accent-bg); color: var(--text); }
.sprite-animation-frame.dragging { opacity: 0.4; }
.sprite-animation-frame.drop-target { border-color: var(--accent); box-shadow: inset 0 0 0 1px var(--accent); }
.sprite-animation-frame img { width: 48px; height: 48px; image-rendering: pixelated; object-fit: contain; }
.sprite-animation-frame span { font-size: 8px; }
.sprite-animation-timeline > p { margin: 0; font-size: 9px; line-height: 1.4; }
.sprite-animation-empty { display: grid; min-height: 0; flex: 1; place-items: center; border: 1px solid var(--border); border-radius: 9px; background: #0b0c10; }
.sprite-animation-empty-source { display: flex; max-width: min(100%, 320px); flex-direction: column; align-items: center; gap: 5px; margin: 0 auto 10px; color: var(--muted); font-size: 9px; }
.sprite-animation-empty-source img { max-width: 100%; max-height: 180px; image-rendering: pixelated; object-fit: contain; }
.sprite-animation.embedded { gap: 4px; }
.sprite-animation.embedded .sprite-animation-toolbar { min-height: 28px; }
.sprite-animation.embedded .sprite-animation-toolbar h2 { font-size: 11px; }
.sprite-animation.embedded .sprite-animation-toolbar p { display: none; }
.sprite-animation.embedded .sprite-animation-content { grid-template-columns: minmax(0, 1fr); grid-template-rows: minmax(0, 1fr); gap: 6px; }
.sprite-animation.embedded .animation-sidebar-resizer,
.sprite-animation.embedded .sprite-animation-source,
.sprite-animation.embedded .sprite-animation-instructions { display: none; }
.sprite-animation.embedded .sprite-animation-sidebar { display: flex; }
.sprite-animation.embedded .sprite-animation-stage { gap: 4px; padding: 5px; border-radius: 6px; }
.sprite-animation.embedded .sprite-animation-checker { width: min(100%, 96px); aspect-ratio: 1; }
.sprite-animation.embedded .sprite-animation-caption { width: 100%; font-size: 8px; }
.sprite-animation.embedded .sprite-animation-progress { width: 100%; }
.sprite-animation.embedded .sprite-animation-timeline { gap: 4px; padding: 5px; }
.sprite-animation.embedded .sprite-animation-timeline > header strong { font-size: 9px; }
.sprite-animation.embedded .sprite-animation-timeline > header small { font-size: 8px; }
.sprite-animation.embedded .sprite-animation-frames { display: flex; overflow: auto; }
.sprite-animation.embedded .sprite-animation-frame { width: 64px; height: 66px; flex: 0 0 64px; }
.sprite-animation.embedded .sprite-animation-frame img { width: 40px; height: 40px; }
.sprite-animation.embedded .sprite-animation-empty { border: 0; }
.sprite-animation.embedded .sprite-animation-empty h2 { font-size: 12px; }
.sprite-animation.embedded .sprite-animation-empty p { font-size: 9px; }
@media (max-width: 820px) {
  .sprite-animation-toolbar { align-items: flex-start; flex-direction: column; }
  .sprite-animation-actions { flex-wrap: wrap; }
  .sprite-animation-content { grid-template-columns: minmax(0, 1fr); grid-template-rows: minmax(0, 1fr) 180px; }
  .animation-sidebar-resizer { display: none; }
  .sprite-animation-sidebar { display: grid; grid-template-columns: 1fr 1.4fr; }
  .sprite-animation-source { min-height: 0; }
  .sprite-animation-timeline { overflow: hidden; }
  .sprite-animation-frames { display: flex; overflow-x: auto; overflow-y: hidden; }
  .sprite-animation-frame { width: 74px; flex: 0 0 74px; }
}
</style>
