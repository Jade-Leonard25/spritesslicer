<script setup lang="ts">
import { FolderOpen } from "@lucide/vue";
import type { AssetMetadata } from "../engine/io/AssetLibrary";

defineProps<{
  assets: AssetMetadata[];
  label?: string;
}>();

const emit = defineEmits<{
  select: [assetId: string];
}>();

function selectAsset(event: Event): void {
  const select = event.target;
  if (!(select instanceof HTMLSelectElement)) return;
  const assetId = select.value;
  select.value = "";
  if (assetId) emit("select", assetId);
}
</script>

<template>
  <label class="asset-picker">
    <span class="asset-picker-label"><FolderOpen :size="13" aria-hidden="true" />{{ label ?? "Shared assets" }}</span>
    <select :disabled="!assets.length" aria-label="Choose a shared project asset" @change="selectAsset">
      <option value="">{{ assets.length ? "Use shared asset…" : "No shared images yet" }}</option>
      <option v-for="asset in assets" :key="asset.id" :value="asset.id">
        {{ asset.name }} · {{ asset.details.source ?? asset.kind }}
      </option>
    </select>
  </label>
</template>

<style scoped>
.asset-picker {
  display: inline-flex;
  min-width: 0;
  align-items: center;
  gap: 6px;
  color: #777987;
  font-size: 10px;
}

.asset-picker select {
  max-width: 210px;
  min-width: 120px;
  height: 29px;
  padding: 0 7px;
  border: 1px solid #393a43;
  border-radius: 5px;
  background: #1c1d24;
  color: #d3d4dc;
  font: inherit;
}

.asset-picker select:disabled {
  opacity: 0.6;
}

.asset-picker-label {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}
</style>
