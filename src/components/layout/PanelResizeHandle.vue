<script setup>
import { onUnmounted, ref } from "vue";
import { GripVertical } from "@lucide/vue";

const props = defineProps({
  width: { type: Number, required: true },
  min: { type: Number, required: true },
  max: { type: Number, required: true },
  side: { type: String, required: true },
  label: { type: String, required: true },
});

const emit = defineEmits(["update:width"]);
const drag = ref(null);

function resizeTo(width) {
  emit("update:width", Math.max(props.min, Math.min(props.max, width)));
}

function startResize(event) {
  if (event.button !== 0) return;
  event.preventDefault();
  drag.value = { pointerId: event.pointerId, startX: event.clientX, startWidth: props.width };
  window.addEventListener("pointermove", moveResize);
  window.addEventListener("pointerup", endResize);
  window.addEventListener("pointercancel", endResize);
}

function moveResize(event) {
  if (!drag.value || drag.value.pointerId !== event.pointerId) return;
  const direction = props.side === "left" ? 1 : -1;
  resizeTo(drag.value.startWidth + (event.clientX - drag.value.startX) * direction);
}

function endResize(event) {
  if (drag.value?.pointerId !== event.pointerId) return;
  drag.value = null;
  window.removeEventListener("pointermove", moveResize);
  window.removeEventListener("pointerup", endResize);
  window.removeEventListener("pointercancel", endResize);
}

function resizeWithKeyboard(event) {
  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
  event.preventDefault();
  const direction = props.side === "left" ? 1 : -1;
  resizeTo(props.width + (event.key === "ArrowRight" ? direction : -direction) * 10);
}

onUnmounted(() => {
  window.removeEventListener("pointermove", moveResize);
  window.removeEventListener("pointerup", endResize);
  window.removeEventListener("pointercancel", endResize);
});
</script>

<template>
  <div
    class="panel-resize-handle"
    :class="{ dragging: drag }"
    role="separator"
    aria-orientation="vertical"
    :aria-label="`Resize ${label} panel`"
    :aria-valuemin="min"
    :aria-valuemax="max"
    :aria-valuenow="width"
    title="Drag or use the arrow keys to resize"
    tabindex="0"
    @pointerdown="startResize"
    @keydown="resizeWithKeyboard"
  >
    <GripVertical :size="14" aria-hidden="true" />
  </div>
</template>

<style scoped>
.panel-resize-handle {
  display: grid;
  min-width: 12px;
  place-items: center;
  color: var(--muted);
  cursor: col-resize;
  touch-action: none;
  user-select: none;
}

.panel-resize-handle svg {
  border-radius: 4px;
  opacity: .55;
}

.panel-resize-handle:hover,
.panel-resize-handle:focus-visible,
.panel-resize-handle.dragging {
  color: var(--accent);
}

.panel-resize-handle:hover svg,
.panel-resize-handle:focus-visible svg,
.panel-resize-handle.dragging svg { opacity: 1; }
.panel-resize-handle:focus-visible {
  outline: none;
}
</style>
