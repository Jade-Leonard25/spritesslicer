<script setup lang="ts">
import { ref } from "vue";

const props = defineProps<{
  dragId: string | number;
  dragType?: "node" | "asset";
  disabled?: boolean;
  dropDisabled?: boolean;
  acceptFiles?: boolean;
  acceptDragTypes?: Array<"node" | "asset">;
  dropLabel?: string;
}>();

const emit = defineEmits<{
  "drag-start": [id: string];
  "drag-end": [id: string];
  drop: [payload: {
    sourceId: string;
    sourceType: "node" | "asset";
    targetId: string;
    clientX: number;
    clientY: number;
  }];
  files: [payload: { files: File[]; clientX: number; clientY: number }];
}>();

const transferTypes = {
  node: "application/x-frameslice-node",
  asset: "application/x-frameslice-asset",
};
const dropKind = ref<"files" | "node" | "asset" | null>(null);

function onDragStart(event: DragEvent): void {
  if (props.disabled || !event.dataTransfer) {
    event.preventDefault();
    return;
  }
  const id = String(props.dragId);
  event.dataTransfer.effectAllowed = "move";
  event.dataTransfer.setData(transferTypes[props.dragType ?? "node"], id);
  emit("drag-start", id);
}

function onDragOver(event: DragEvent): void {
  if (props.dropDisabled) return;
  const types = Array.from(event.dataTransfer?.types ?? []);
  const fileDrop = props.acceptFiles && types.includes("Files");
  const dragType = (props.acceptDragTypes ?? ["node"]).find((type) =>
    types.includes(transferTypes[type]),
  );
  if (!fileDrop && !dragType) return;
  event.preventDefault();
  if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
  dropKind.value = fileDrop ? "files" : dragType ?? null;
}

function onDragLeave(event: DragEvent): void {
  const currentTarget = event.currentTarget;
  const relatedTarget = event.relatedTarget;
  if (
    currentTarget instanceof Element &&
    relatedTarget instanceof Node &&
    currentTarget.contains(relatedTarget)
  ) {
    return;
  }
  dropKind.value = null;
}

function onDrop(event: DragEvent): void {
  dropKind.value = null;
  if (props.dropDisabled || !event.dataTransfer) return;
  const { dataTransfer } = event;
  const position = { clientX: event.clientX, clientY: event.clientY };
  const files = Array.from(dataTransfer.files);
  if (props.acceptFiles && files.length) {
    event.preventDefault();
    emit("files", { files, ...position });
    return;
  }
  const sourceType = (props.acceptDragTypes ?? ["node"]).find((type) =>
    dataTransfer.getData(transferTypes[type]),
  );
  if (!sourceType) return;
  const sourceId = dataTransfer.getData(transferTypes[sourceType]);
  if (!sourceId) return;
  event.preventDefault();
  emit("drop", {
    sourceId,
    sourceType,
    targetId: String(props.dragId),
    ...position,
  });
}

function onDragEnd(): void {
  dropKind.value = null;
  emit("drag-end", String(props.dragId));
}
</script>

<template>
  <div
    class="drag-item"
    :class="{
      'is-drop-target': dropKind === 'node' || dropKind === 'asset',
      'is-file-drop-target': dropKind === 'files',
    }"
    :draggable="!disabled"
    @dragstart="onDragStart"
    @dragend="onDragEnd"
    @dragover="onDragOver"
    @dragleave="onDragLeave"
    @drop="onDrop"
  >
    <slot />
    <span v-if="dropKind === 'files' && acceptFiles" class="drop-hint">
      {{ dropLabel ?? "Drop image files to import" }}
    </span>
  </div>
</template>

<style scoped>
.drag-item {
  position: relative;
  width: 100%;
  min-width: 0;
}

.drag-item[draggable="true"] {
  cursor: grab;
}

.drag-item[draggable="true"]:active {
  cursor: grabbing;
}

.drag-item.is-drop-target :deep(.tree-row) {
  outline: 1px solid #aa96ef;
  outline-offset: -1px;
}

.drag-item.is-file-drop-target {
  outline: 2px dashed #aa96ef;
  outline-offset: -2px;
  background: rgb(154 132 230 / 12%);
}

.drop-hint {
  position: absolute;
  z-index: 3;
  inset: 0;
  display: grid;
  place-items: center;
  background: rgb(19 19 24 / 82%);
  color: #ede8ff;
  font-size: 12px;
  pointer-events: none;
}
</style>
