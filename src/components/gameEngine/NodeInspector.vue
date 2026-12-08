<script setup lang="ts">
import { computed } from "vue";
import {
  Code2,
  FilePlus2,
  Grid2X2,
  ImagePlus,
  Plus,
  Trash2,
} from "@lucide/vue";
import type { AssetMetadata } from "../../engine/io/AssetLibrary";

type MovementKeyField = "moveUp" | "moveDown" | "moveLeft" | "moveRight";

interface InspectorNode {
  id: number;
  name: string;
  type: string;
  x: number;
  y: number;
  rotation: number;
  scale: number;
  assetId?: string;
  visible?: boolean;
  movementSpeed?: number;
  moveUp?: string;
  moveDown?: string;
  moveLeft?: string;
  moveRight?: string;
  scriptSource?: string;
  columns?: number;
  rows?: number;
  frame?: number;
  animationFps?: number;
  animationPlaying?: boolean;
}

interface FileDropPayload {
  files: File[];
  clientX: number;
  clientY: number;
}

interface EditorDropPayload {
  sourceId: string;
  sourceType: "node" | "asset";
  targetId: string;
  clientX: number;
  clientY: number;
}

const props = defineProps<{
  node: InspectorNode | null;
  nodeMethods: string[];
  selectedAsset: AssetMetadata | null;
  assets: AssetMetadata[];
  scriptFileName: string;
  assetError: string;
  capturingMovementKey: MovementKeyField | null;
  movementKeyBindings: { field: MovementKeyField; label: string }[];
}>();

const emit = defineEmits<{
  "update-selected-from-input": [field: "name" | "x" | "y" | "rotation" | "scale", event: Event];
  "update-visibility": [event: Event];
  "add-child": [];
  duplicate: [];
  delete: [];
  "open-script": [node: InspectorNode];
  "update-movement-speed": [event: Event];
  "start-movement-key-capture": [field: MovementKeyField];
  "import-dropped-sprite": [payload: FileDropPayload];
  "assign-dropped-asset": [payload: EditorDropPayload];
  "open-sprite-picker": [];
  "remove-image": [];
  "assign-selected-asset": [event: Event];
  "open-sprite-cut": [];
  "update-animation-fps": [event: Event];
  "update-animation-playing": [event: Event];
}>();

const imageAssets = computed(() => props.assets.filter((asset) => asset.mimeType.startsWith("image/")));
const selectedNodeIsSprite = computed(
  () => props.node?.type === "Sprite2D" || props.node?.type === "AnimatedSprite2D",
);

function movementKeyLabel(field: MovementKeyField): string {
  const node = props.node;
  const key = node?.[field] ?? ({ moveUp: "w", moveDown: "s", moveLeft: "a", moveRight: "d" }[field]);
  return key.length === 1 ? key.toUpperCase() : key;
}
</script>

<template>
  <div v-if="node" class="inspector-content">
    <div class="selected-node-heading"><span class="selected-node-icon">{{ node.type === "Camera2D" ? "◉" : "◇" }}</span><div><strong>{{ node.name }}</strong><small>{{ node.type }}</small></div></div>
    <section class="property-section">
      <h3>Node</h3>
      <label class="property-row"><span>Name</span><input :value="node.name" @input="emit('update-selected-from-input', 'name', $event)" /></label>
      <div class="property-row"><span>Type</span><output>{{ node.type }}</output></div>
      <div v-if="node.assetId" class="property-row"><span>Texture</span><output>{{ selectedAsset?.name ?? "Missing asset" }}</output></div>
      <label class="node-visibility"><input type="checkbox" :checked="node.visible ?? true" @change="emit('update-visibility', $event)" />Visible</label>
      <div class="node-actions">
        <button v-if="nodeMethods.includes('addChild')" type="button" @click="emit('add-child')"><Plus :size="12" aria-hidden="true" />Add Child</button>
        <button v-if="nodeMethods.includes('duplicate')" type="button" @click="emit('duplicate')"><FilePlus2 :size="12" aria-hidden="true" />Duplicate</button>
        <button v-if="nodeMethods.includes('queueFree')" type="button" class="danger" @click="emit('delete')"><Trash2 :size="12" aria-hidden="true" />Delete</button>
      </div>
      <button type="button" class="node-script-reference" @click="emit('open-script', node)">
        <Code2 :size="13" aria-hidden="true" />
        <span>{{ node.scriptSource === undefined ? "Attach Script" : "Script" }}</span>
        <strong>{{ node.scriptSource === undefined ? "Attach…" : scriptFileName }}</strong>
      </button>
    </section>
    <section class="property-section">
      <h3>Transform</h3>
      <label class="property-row"><span>Position X</span><input type="number" :value="node.x" @change="emit('update-selected-from-input', 'x', $event)" /></label>
      <label class="property-row"><span>Position Y</span><input type="number" :value="node.y" @change="emit('update-selected-from-input', 'y', $event)" /></label>
      <label class="property-row"><span>Rotation</span><input type="number" :value="node.rotation" @change="emit('update-selected-from-input', 'rotation', $event)" /></label>
      <label class="property-row"><span>Scale</span><input type="number" min="0.01" step="0.1" :value="node.scale" @change="emit('update-selected-from-input', 'scale', $event)" /></label>
    </section>
    <section v-if="node.type === 'CharacterController2D'" class="property-section">
      <h3>Character Controller</h3>
      <p class="controller-section-help">Hold these keys while Run Scene is active. Movement is applied to the parent CharacterBody2D.</p>
      <label class="property-row"><span>Speed (px/s)</span><input type="number" min="1" max="2000" step="10" :value="node.movementSpeed ?? 200" @change="emit('update-movement-speed', $event)" /></label>
      <div v-for="binding in movementKeyBindings" :key="binding.field" class="movement-binding-row">
        <span>{{ binding.label }}</span>
        <button
          type="button"
          class="movement-key-button"
          :class="{ capturing: capturingMovementKey === binding.field }"
          :aria-label="`Set ${binding.label} key`"
          @click.stop="emit('start-movement-key-capture', binding.field)"
        >
          {{ capturingMovementKey === binding.field ? "Press a key…" : movementKeyLabel(binding.field) }}
        </button>
      </div>
    </section>
    <Drag
      v-if="selectedNodeIsSprite"
      class="sprite-inspector-drop-zone"
      drag-id="sprite-inspector"
      :disabled="true"
      accept-files
      :accept-drag-types="['asset']"
      drop-label="Drop an image to assign it to this sprite"
      @files="emit('import-dropped-sprite', $event)"
      @drop="emit('assign-dropped-asset', $event)"
    >
      <section class="property-section">
        <h3>Sprite</h3>
        <div class="sprite-image-actions">
          <button type="button" class="sprite-import-button" @click="emit('open-sprite-picker')"><ImagePlus :size="13" aria-hidden="true" />Import image</button>
          <button
            type="button"
            class="sprite-remove-button"
            :disabled="!node.assetId"
            title="Remove this image from the node and keep the project asset"
            @click="emit('remove-image')"
          >
            <Trash2 :size="13" aria-hidden="true" />Remove image
          </button>
        </div>
        <label class="property-row"><span>Texture</span>
          <select :value="node.assetId ?? ''" @change="emit('assign-selected-asset', $event)">
            <option value="">Choose image…</option>
            <option v-for="asset in imageAssets" :key="asset.id" :value="asset.id">{{ asset.name }}</option>
          </select>
        </label>
        <p class="sprite-section-help">Set the frame grid, trim margins on each side, and choose spacing between frames.</p>
        <button type="button" class="sprite-cut-open-button" :disabled="!node.assetId" @click="emit('open-sprite-cut')">
          <Grid2X2 :size="13" aria-hidden="true" />Cut Sprite Sheet…
        </button>
        <p v-if="node.assetId" class="sprite-cut-summary">
          {{ node.columns ?? 1 }} columns × {{ node.rows ?? 1 }} rows · frame {{ (node.frame ?? 0) + 1 }}
        </p>
        <template v-if="node.type === 'AnimatedSprite2D'">
          <label class="property-row"><span>Animation FPS</span><input type="number" min="1" max="60" :value="node.animationFps ?? 8" :disabled="!node.assetId" @change="emit('update-animation-fps', $event)" /></label>
          <label class="sprite-play-row"><input type="checkbox" :checked="node.animationPlaying ?? false" :disabled="!node.assetId || (node.columns ?? 1) * (node.rows ?? 1) < 2" @change="emit('update-animation-playing', $event)" />Preview animation in viewport</label>
        </template>
        <p v-if="assetError" class="asset-error" role="alert">{{ assetError }}</p>
      </section>
    </Drag>
  </div>
  <div v-else class="inspector-empty">
    <div class="empty-inspector-icon">◇</div>
    <strong>No node selected</strong>
    <p>Create a 2D Scene root or choose a node to inspect its properties.</p>
  </div>
</template>

<style scoped>
.inspector-content {
  min-height: 0;
  flex: 1;
  overflow: auto;
}

.selected-node-heading {
  display: flex;
  min-height: 58px;
  align-items: center;
  gap: 9px;
  padding: 0 10px;
  border-bottom: 1px solid #34353e;
}

.selected-node-heading strong,
.selected-node-heading small {
  display: block;
}

.selected-node-heading small {
  margin-top: 3px;
  color: #9597a3;
  font-size: 9px;
}

.selected-node-icon {
  display: grid;
  width: 29px;
  height: 29px;
  place-items: center;
  border: 1px solid #45464f;
  border-radius: 4px;
  background: #303139;
  color: #c0acf4;
}

.property-section {
  padding: 9px 9px 10px;
  border-bottom: 1px solid #34353e;
}

.sprite-inspector-drop-zone {
  width: 100%;
  min-width: 0;
}

.property-section h3 {
  margin: 0 0 8px;
  color: #bfc0c9;
  font-size: 9px;
  font-weight: 650;
  letter-spacing: 0.55px;
  text-transform: uppercase;
}

.property-row {
  display: flex;
  min-height: 27px;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  color: #a0a2ad;
  font-size: 9px;
}

.property-row input,
.property-row output,
.property-row select {
  width: 55%;
  min-width: 0;
  padding: 4px 6px;
  border: 1px solid #3c3d47;
  border-radius: 3px;
  outline: 0;
  background: #292a32;
  color: #dcdce2;
  text-align: right;
}

.property-row select {
  text-align: left;
}

.node-visibility {
  display: flex;
  min-height: 27px;
  align-items: center;
  gap: 7px;
  color: #a0a2ad;
  font-size: 9px;
}

.node-visibility input {
  accent-color: #9a84e6;
}

.node-actions {
  display: flex;
  gap: 4px;
  margin-top: 6px;
}

.node-actions button {
  display: inline-flex;
  min-height: 25px;
  flex: 1;
  align-items: center;
  justify-content: center;
  gap: 4px;
  padding: 0 4px;
  border: 1px solid #3c3d47;
  border-radius: 4px;
  background: #292a32;
  color: #dcdce2;
  font-size: 8px;
}

.node-actions button.danger {
  color: #ff9a9a;
}

.property-row input:disabled {
  opacity: 0.5;
}

.node-script-reference {
  display: flex;
  width: 100%;
  min-height: 28px;
  align-items: center;
  gap: 7px;
  margin-top: 6px;
  padding: 0 7px;
  border: 1px solid #403a50;
  border-radius: 4px;
  background: #2b2834;
  color: #c9c1db;
  font-size: 9px;
  text-align: left;
}

.node-script-reference strong {
  margin-left: auto;
  overflow: hidden;
  color: #ded8ef;
  font-weight: 500;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.controller-section-help {
  margin: 0 0 7px;
  color: #90929e;
  font-size: 8px;
  line-height: 1.4;
}

.movement-binding-row {
  display: flex;
  min-height: 27px;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  color: #a0a2ad;
  font-size: 9px;
}

.movement-key-button {
  min-width: 62px;
  min-height: 22px;
  padding: 2px 6px;
  border: 1px solid #3c3d47;
  border-radius: 3px;
  background: #292a32;
  color: #dcdce2;
  text-align: center;
}

.movement-key-button.capturing {
  border-color: #9a84e6;
  color: #c0acf4;
}

.sprite-image-actions {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 5px;
  margin-bottom: 7px;
}

.sprite-import-button {
  display: flex;
  width: 100%;
  min-height: 28px;
  align-items: center;
  justify-content: center;
  gap: 6px;
  margin-bottom: 0;
  border: 1px solid #474252;
  border-radius: 4px;
  background: #302d3b;
  color: #e2dbf4;
  font-size: 9px;
}

.sprite-remove-button {
  display: flex;
  min-width: 0;
  min-height: 28px;
  align-items: center;
  justify-content: center;
  gap: 5px;
  padding: 0 4px;
  border: 1px solid #554047;
  border-radius: 4px;
  background: #382b31;
  color: #ffaaaa;
  font-size: 9px;
}

.sprite-remove-button:disabled {
  cursor: not-allowed;
  opacity: 0.45;
}

.sprite-section-help {
  margin: 4px 0 7px;
  color: #90929e;
  font-size: 8px;
  line-height: 1.4;
}

.sprite-cut-open-button {
  display: flex;
  width: 100%;
  min-height: 28px;
  align-items: center;
  justify-content: center;
  gap: 6px;
  margin-bottom: 5px;
  border: 1px solid #474252;
  border-radius: 4px;
  background: #302d3b;
  color: #e2dbf4;
  font-size: 9px;
}

.sprite-cut-open-button:disabled {
  cursor: not-allowed;
  opacity: 0.45;
}

.sprite-cut-summary {
  margin: 3px 0 7px;
  color: #a0a2ad;
  font-size: 8px;
}

.sprite-play-row {
  display: flex;
  min-height: 28px;
  align-items: center;
  gap: 7px;
  color: #a0a2ad;
  font-size: 9px;
}

.sprite-play-row input {
  accent-color: #9a84e6;
}

.inspector-empty {
  display: flex;
  min-height: 170px;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 20px;
  color: #c4c5ce;
  text-align: center;
}

.empty-inspector-icon {
  margin-bottom: 9px;
  color: #9b8bc4;
  font-size: 23px;
}

.inspector-empty p {
  color: #90929e;
  font-size: 9px;
  line-height: 1.5;
}

.asset-error {
  margin: 4px 6px;
  color: #ff9a9a;
  font-size: 9px;
  line-height: 1.4;
  overflow-wrap: anywhere;
}
</style>
