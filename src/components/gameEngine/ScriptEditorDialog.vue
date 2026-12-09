<script setup lang="ts">
import { defineAsyncComponent, ref, watch } from "vue";
import { BookOpen, Code2, Link2, Save, Unlink, X } from "@lucide/vue";
import Dialog from "../ui/Dialog.vue";
import Button from "../ui/Button.vue";
import MiniIDEEditorFallback from "../ui/MiniIDEEditorFallback.vue";

const MiniIDEEditor = defineAsyncComponent({
  loader: () => import("../ui/MiniIDEEditor.vue"),
  loadingComponent: MiniIDEEditorFallback,
  errorComponent: MiniIDEEditorFallback,
  delay: 0,
});

export interface ScriptAnimationTarget {
  id: number;
  name: string;
  connected: boolean;
}

const props = defineProps<{
  open: boolean;
  nodeName: string;
  nodeType?: string;
  fileName: string;
  source: string;
  generatedImports: string;
  animationTargets: ScriptAnimationTarget[];
  saving?: boolean;
  saveError?: string;
}>();

const emit = defineEmits<{
  close: [];
  save: [source: string];
  connect: [targetId: number];
  disconnect: [targetId: number];
}>();

const draft = ref("");
const selectedTargetId = ref("");

watch(
  () => [props.open, props.source] as const,
  ([open, source]) => {
    if (open) {
      draft.value = source;
      selectedTargetId.value = "";
    }
  },
);
</script>

<template>
  <Dialog
    :open="open"
    :label="`Script editor for ${nodeName}`"
    size="lg"
    panel-class="node-script-dialog"
    @close="emit('close')"
  >
    <header class="script-dialog-header">
      <div>
        <h2><Code2 :size="17" aria-hidden="true" />{{ fileName }}</h2>
        <p>Script attached to <strong>{{ nodeName }}</strong> · JavaScript is saved but not executed.</p>
      </div>
      <div class="script-header-actions">
        <RouterLink
          v-if="nodeType"
          :to="{ path: '/documentation', hash: `#node-${nodeType}` }"
          custom
          v-slot="{ navigate }"
        >
          <Button size="sm" variant="outline" type="button" @click="navigate">
            <BookOpen :size="13" aria-hidden="true" />
            Official Documentation
          </Button>
        </RouterLink>
        <button type="button" class="script-close-button" aria-label="Close script editor" @click="emit('close')">
          <X :size="16" aria-hidden="true" />
        </button>
      </div>
    </header>

    <section class="script-connections">
      <div class="script-connections-heading">
        <strong>Animation connections</strong>
        <span>Connect AnimatedSprite2D nodes here; child-node imports appear below.</span>
      </div>
      <div class="script-connect-controls">
        <select v-model="selectedTargetId" aria-label="Animated sprite to connect">
          <option value="">Choose an AnimatedSprite2D…</option>
          <option
            v-for="target in animationTargets.filter((item) => !item.connected)"
            :key="target.id"
            :value="String(target.id)"
          >
            {{ target.name }}
          </option>
        </select>
        <button
          type="button"
          :disabled="!selectedTargetId || saving"
          @click="emit('connect', Number(selectedTargetId)); selectedTargetId = ''"
        >
          <Link2 :size="13" aria-hidden="true" />Connect
        </button>
      </div>
      <div v-if="animationTargets.some((target) => target.connected)" class="script-connected-list">
        <span v-for="target in animationTargets.filter((item) => item.connected)" :key="target.id" class="script-connected-chip">
          {{ target.name }}
          <button type="button" :aria-label="`Disconnect ${target.name}`" :disabled="saving" @click="emit('disconnect', target.id)">
            <Unlink :size="12" aria-hidden="true" />
          </button>
        </span>
      </div>
      <p v-else class="script-no-connections">No animation nodes connected.</p>
    </section>

    <section v-if="generatedImports" class="script-generated-imports">
      <strong>Generated imports</strong>
      <p>Shown at the top of the JavaScript source below and included in the saved file.</p>
    </section>

    <label class="script-editor-label" for="node-script-source">JavaScript source</label>
    <MiniIDEEditor
      id="node-script-source"
      v-model="draft"
      :disabled="saving"
      label="JavaScript source"
    />
    <p v-if="saveError" class="script-save-error" role="alert">{{ saveError }}</p>

    <footer class="script-dialog-footer">
      <span>Editing only · scripts do not run in the scene yet.</span>
      <div>
        <button type="button" class="script-cancel-button" :disabled="saving" @click="emit('close')">Cancel</button>
        <button type="button" class="script-save-button" :disabled="saving" @click="emit('save', draft)">
          <Save :size="14" aria-hidden="true" />{{ saving ? "Saving…" : "Save Script" }}
        </button>
      </div>
    </footer>
  </Dialog>
</template>

<style scoped>
:deep(.node-script-dialog) {
  gap: 10px;
}

.script-dialog-header,
.script-dialog-footer,
.script-connect-controls {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.script-dialog-header h2 {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  color: #eceaf3;
  font-size: 15px;
}

.script-header-actions {
  display: flex;
  align-items: center;
  gap: 6px;
}

.script-dialog-header p,
.script-dialog-footer > span,
.script-connections-heading span,
.script-no-connections {
  margin: 4px 0 0;
  color: #a4a4b0;
  font-size: 10px;
}

.script-close-button,
.script-connected-chip button {
  display: grid;
  place-items: center;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: #b8b8c2;
}

.script-close-button {
  width: 28px;
  height: 28px;
}

.script-connections {
  display: grid;
  gap: 7px;
  padding: 9px;
  border: 1px solid #393a45;
  border-radius: 5px;
  background: #22232a;
}

.script-connections-heading strong,
.script-generated-imports strong,
.script-editor-label {
  display: block;
  color: #d3d2dc;
  font-size: 10px;
}

.script-connect-controls {
  justify-content: flex-start;
}

.script-connect-controls select {
  min-width: 220px;
  min-height: 28px;
  padding: 4px 7px;
  border: 1px solid #454650;
  border-radius: 4px;
  background: #1d1e24;
  color: #e2e2e9;
  font: inherit;
  font-size: 10px;
}

.script-connect-controls button,
.script-save-button,
.script-cancel-button {
  display: inline-flex;
  min-height: 28px;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 0 9px;
  border: 1px solid #454650;
  border-radius: 4px;
  background: #2b2c35;
  color: #e2e2e9;
  font: inherit;
  font-size: 10px;
}

.script-connect-controls button:disabled,
.script-dialog-footer button:disabled {
  cursor: not-allowed;
  opacity: 0.5;
}

.script-connected-list {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

.script-connected-chip {
  display: inline-flex;
  min-height: 23px;
  align-items: center;
  gap: 5px;
  padding: 2px 5px 2px 8px;
  border: 1px solid #484257;
  border-radius: 12px;
  background: #302d3b;
  color: #ded8ef;
  font-size: 9px;
}

.script-connected-chip button {
  width: 18px;
  height: 18px;
}

.script-generated-imports {
  padding: 8px;
  border: 1px solid #393a45;
  border-radius: 4px;
  background: #1a1b21;
}

.script-generated-imports p {
  margin: 4px 0 0;
  color: #999ba8;
  font-size: 9px;
}

.script-editor-label {
  margin-bottom: -5px;
}

.script-save-error {
  margin: -4px 0 0;
  color: #ffaaa7;
  font-size: 10px;
}

.script-code-editor {
  min-height: 0;
  flex: 1;
  resize: none;
  padding: 12px;
  border: 1px solid #393a45;
  border-radius: 5px;
  outline: 0;
  background: #17181e;
  color: #e2e2e9;
  font: 12px/1.55 ui-monospace, SFMono-Regular, Menlo, monospace;
  tab-size: 2;
}

.script-code-editor:focus {
  border-color: #7866b4;
}

.script-dialog-footer {
  min-height: 30px;
}

.script-dialog-footer > div {
  display: flex;
  gap: 6px;
}

.script-save-button {
  border-color: #66568f;
  background: #39304d;
  color: #ece5fa;
}

@media (max-width: 640px) {
  .script-connect-controls {
    align-items: stretch;
    flex-direction: column;
  }

  .script-connect-controls select {
    min-width: 0;
  }

  .script-dialog-footer {
    align-items: flex-start;
    flex-direction: column;
  }
}
</style>
