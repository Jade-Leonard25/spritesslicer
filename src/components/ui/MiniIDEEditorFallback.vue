<script setup lang="ts">
defineProps<{
  modelValue: string;
  id?: string;
  label?: string;
  disabled?: boolean;
  error?: Error;
}>();

const emit = defineEmits<{
  "update:modelValue": [value: string];
}>();

function updateSource(event: Event): void {
  const target = event.currentTarget;
  if (target instanceof HTMLTextAreaElement) {
    emit("update:modelValue", target.value);
  }
}
</script>

<template>
  <div class="mini-ide-editor-fallback">
    <p v-if="error" class="mini-ide-editor-error" role="alert">
      The code editor did not load: {{ error.message }}. You can still edit the source below.
    </p>
    <p v-else class="mini-ide-editor-loading" role="status">Loading JavaScript editor…</p>
    <textarea
      :id="id"
      :value="modelValue"
      :aria-label="label ?? 'JavaScript source'"
      :disabled="disabled"
      autocomplete="off"
      autocapitalize="off"
      spellcheck="false"
      @input="updateSource"
    ></textarea>
  </div>
</template>

<style scoped>
.mini-ide-editor-fallback {
  display: flex;
  min-width: 0;
  min-height: 360px;
  height: 100%;
  flex-direction: column;
  overflow: hidden;
  border: 1px solid #494652;
  border-radius: 5px;
  background: #17181f;
}

.mini-ide-editor-fallback p {
  flex: 0 0 auto;
  margin: 0;
  padding: 5px 10px;
  color: #a4a4b0;
  font: 10px/1.4 sans-serif;
}

.mini-ide-editor-fallback .mini-ide-editor-error {
  color: #ffaaa7;
  background: #351f26;
}

.mini-ide-editor-fallback textarea {
  width: 100%;
  min-height: 0;
  flex: 1;
  resize: none;
  padding: 12px;
  border: 0;
  outline: 0;
  background: transparent;
  color: #e2e2e9;
  font: 12px/1.55 ui-monospace, SFMono-Regular, Menlo, monospace;
  tab-size: 2;
}
</style>
