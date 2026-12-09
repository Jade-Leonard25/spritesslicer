<script setup>
import { computed, onUnmounted, ref, watch } from "vue";
import { getProjectAsset } from "../../../engine/io/AssetLibrary";
import { getSpriteFrameRect } from "../../../engine/spriteFrames";
import SlicePreviewPanel from "../slicer/SlicePreviewPanel.vue";
import SpriteAnimationWorkspace from "./SpriteAnimationWorkspace.vue";

const props = defineProps({
  asset: { type: Object, default: null },
  node: { type: Object, default: null },
  mode: { type: String, required: true },
});

const emit = defineEmits(["select-frame", "preview-frame"]);
const slices = ref([]);
const imageUrl = ref("");
const error = ref("");
const loading = ref(false);
const page = ref(0);
const excludedFrames = ref(new Set());
const visibleSlices = computed(() => slices.value.slice(page.value * 48, page.value * 48 + 48));
const animationSlices = computed(() => slices.value.filter((slice) => !slice.excludedFromAnimation));
const pageCount = computed(() => Math.max(1, Math.ceil(slices.value.length / 48)));
let loadSequence = 0;
let activeImageUrl = "";

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("The sprite image could not be decoded."));
    image.src = url;
  });
}

async function loadSlices() {
  const sequence = ++loadSequence;
  if (activeImageUrl) URL.revokeObjectURL(activeImageUrl);
  activeImageUrl = "";
  imageUrl.value = "";
  slices.value = [];
  excludedFrames.value = new Set();
  page.value = 0;
  error.value = "";
  loading.value = false;
  if (!props.asset) return;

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

    const columns = props.node?.columns ?? 1;
    const rows = props.node?.rows ?? 1;
    const settings = {
      columns,
      rows,
      frame: props.node?.frame ?? 0,
      marginLeft: props.node?.marginLeft ?? 0,
      marginTop: props.node?.marginTop ?? 0,
      marginRight: props.node?.marginRight ?? 0,
      marginBottom: props.node?.marginBottom ?? 0,
      spacingX: props.node?.spacingX ?? 0,
      spacingY: props.node?.spacingY ?? 0,
    };
    const frameCount = Math.min(rows * columns, 120);
    const nextSlices = [];
    for (let frame = 0; frame < frameCount; frame += 1) {
      const rect = getSpriteFrameRect(image.naturalWidth, image.naturalHeight, {
        ...settings,
        frame,
      });
      const canvas = document.createElement("canvas");
      canvas.width = rect.width;
      canvas.height = rect.height;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Canvas rendering is unavailable.");
      const row = Math.floor(frame / columns);
      const column = frame % columns;
      context.imageSmoothingEnabled = false;
      context.drawImage(
        image,
        rect.x,
        rect.y,
        rect.width,
        rect.height,
        0,
        0,
        rect.width,
        rect.height,
      );
      nextSlices.push({
        id: `${row}:${column}`,
        frame,
        row,
        column,
        x: rect.x,
        y: rect.y,
        width: rect.width,
        height: rect.height,
        src: canvas.toDataURL("image/png"),
        excludedFromAnimation: false,
      });
    }

    activeImageUrl = pendingUrl;
    imageUrl.value = pendingUrl;
    slices.value = nextSlices;
  } catch (loadError) {
    if (pendingUrl) URL.revokeObjectURL(pendingUrl);
    if (sequence === loadSequence) {
      error.value = loadError instanceof Error ? loadError.message : "Could not cut this sprite sheet.";
    }
  } finally {
    if (sequence === loadSequence) loading.value = false;
  }
}

function changePage(delta) {
  page.value = Math.max(0, Math.min(pageCount.value - 1, page.value + delta));
}

function selectFrame(frame) {
  emit("select-frame", frame);
}

function toggleAnimationSlice(slice) {
  const excluded = new Set(excludedFrames.value);
  if (excluded.has(slice.frame)) excluded.delete(slice.frame);
  else excluded.add(slice.frame);
  excludedFrames.value = excluded;
  slices.value = slices.value.map((item) => ({
    ...item,
    excludedFromAnimation: excluded.has(item.frame),
  }));
}

watch(
  () => [
    props.asset?.id,
    props.node?.id,
    props.node?.rows,
    props.node?.columns,
    props.node?.marginLeft,
    props.node?.marginTop,
    props.node?.marginRight,
    props.node?.marginBottom,
    props.node?.spacingX,
    props.node?.spacingY,
  ],
  () => void loadSlices(),
  { immediate: true },
);

onUnmounted(() => {
  loadSequence += 1;
  if (activeImageUrl) URL.revokeObjectURL(activeImageUrl);
});
</script>

<template>
  <div class="sprite-node-dock">
    <SlicePreviewPanel
      v-if="mode === 'spritesheet' && asset && !loading && !error"
      embedded
      :slices="visibleSlices"
      :total="slices.length"
      :excluded-count="excludedFrames.size"
      :page="page"
      :page-count="pageCount"
      :selected-frame="node?.frame ?? 0"
      @change-page="changePage"
      @select-frame="selectFrame"
      @toggle-animation="toggleAnimationSlice"
    />
    <SpriteAnimationWorkspace
      v-else-if="mode === 'animation' && asset && !loading && !error"
      embedded
      :slices="animationSlices"
      :source-image="imageUrl"
      :source-name="asset?.name ?? ''"
      @preview-frame="emit('preview-frame', node?.id ?? null, $event)"
    />
    <p v-else-if="loading" class="sprite-dock-message">Loading image frames…</p>
    <p v-else-if="error" class="sprite-dock-message error" role="alert">{{ error }}</p>
    <p v-else class="sprite-dock-message">Select a Sprite2D or AnimatedSprite2D node, then drop an image here to cut its frames.</p>
  </div>
</template>

<style scoped>
.sprite-node-dock {
  min-width: 0;
  min-height: 0;
  height: 100%;
}

.sprite-dock-message {
  display: grid;
  height: 100%;
  margin: 0;
  padding: 10px;
  place-items: center;
  color: #a0a2ad;
  font-size: 10px;
  text-align: center;
}

.sprite-dock-message.error {
  color: #ff9a9a;
}

.sprite-node-dock :deep(.slice-panel) {
  height: 100%;
  gap: 5px;
  padding: 4px 8px;
  border: 0;
  border-radius: 0;
  background: transparent;
}

.sprite-node-dock :deep(.slice-list) {
  display: flex;
  min-height: 0;
  flex: 1;
  gap: 6px;
  overflow: auto;
}

.sprite-node-dock :deep(.slice-card) {
  width: 106px;
  flex: 0 0 106px;
  padding: 4px;
}

.sprite-node-dock :deep(.slice-card.selected) {
  border-color: #9a84e6;
}

.sprite-node-dock :deep(.slice-card img) {
  height: 48px;
}

.sprite-node-dock :deep(.slice-actions) {
  flex-direction: column;
  gap: 3px;
  margin-top: 4px;
}

.sprite-node-dock :deep(.slice-actions .btn) {
  width: 100%;
  min-height: 20px;
  padding: 2px 4px;
  font-size: 8px;
}
</style>
