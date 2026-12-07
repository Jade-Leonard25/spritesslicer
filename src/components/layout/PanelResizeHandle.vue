<script setup>
import { onUnmounted, ref } from "vue";
import { GripVertical } from "@lucide/vue";

const props = defineProps({
  width: { type: Number, default: 0 },
  height: { type: Number, default: 0 },
  min: { type: Number, required: true },
  max: { type: Number, required: true },
  side: { type: String, required: true },
  orientation: { type: String, default: "vertical" },
  label: { type: String, required: true },
});

const emit = defineEmits(["update:width", "update:height"]);
const drag = ref(null);

function currentSize() {
  return props.orientation === "horizontal" ? props.height : props.width;
}

function resizeTo(size) {
  const value = Math.max(props.min, Math.min(props.max, size));
  emit(props.orientation === "horizontal" ? "update:height" : "update:width", value);
}

function startResize(event) {
  if (event.button !== 0) return;
  event.preventDefault();
  drag.value = {
    pointerId: event.pointerId,
    startPosition: props.orientation === "horizontal" ? event.clientY : event.clientX,
    startSize: currentSize(),
  };
  window.addEventListener("pointermove", moveResize);
  window.addEventListener("pointerup", endResize);
  window.addEventListener("pointercancel", endResize);
}

function moveResize(event) {
  if (!drag.value || drag.value.pointerId !== event.pointerId) return;
  const position = props.orientation === "horizontal" ? event.clientY : event.clientX;
  const direction =
    props.orientation === "horizontal"
      ? props.side === "top" ? 1 : -1
      : props.side === "left" ? 1 : -1;
  resizeTo(drag.value.startSize + (position - drag.value.startPosition) * direction);
}

function endResize(event) {
  if (drag.value?.pointerId !== event.pointerId) return;
  drag.value = null;
  window.removeEventListener("pointermove", moveResize);
  window.removeEventListener("pointerup", endResize);
  window.removeEventListener("pointercancel", endResize);
}

function resizeWithKeyboard(event) {
  const keys =
    props.orientation === "horizontal"
      ? ["ArrowUp", "ArrowDown"]
      : ["ArrowLeft", "ArrowRight"];
  if (!keys.includes(event.key)) return;
  event.preventDefault();
  const increasingKey =
    props.orientation === "horizontal"
      ? props.side === "top" ? "ArrowDown" : "ArrowUp"
      : props.side === "left" ? "ArrowRight" : "ArrowLeft";
  resizeTo(currentSize() + (event.key === increasingKey ? 10 : -10));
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
    :class="{ dragging: drag, horizontal: orientation === 'horizontal' }"
    role="separator"
    :aria-orientation="orientation"
    :aria-label="`Resize ${label} panel`"
    :aria-valuemin="min"
    :aria-valuemax="max"
    :aria-valuenow="currentSize()"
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

.panel-resize-handle.horizontal {
  width: 100%;
  min-width: 0;
  min-height: 8px;
  height: 8px;
  cursor: row-resize;
}

.panel-resize-handle.horizontal svg {
  transform: rotate(90deg);
}
</style>
