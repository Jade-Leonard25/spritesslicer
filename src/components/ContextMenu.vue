<script setup lang="ts">
import { onMounted, onUnmounted, ref, type Component } from "vue";

export type ContextMenuItem =
  | { separator: true }
  | {
      label: string;
      action: string;
      icon?: Component;
      disabled?: boolean;
      danger?: boolean;
      shortcut?: string;
      title?: string;
    };

const props = withDefaults(defineProps<{
  x: number;
  y: number;
  items: ContextMenuItem[];
  wide?: boolean;
}>(), {
  wide: false,
});

const emit = defineEmits<{
  close: [];
  select: [action: string];
}>();

const menuElement = ref<HTMLElement | null>(null);

function handleOutsidePointerDown(event: PointerEvent): void {
  if (event.target instanceof Node && !menuElement.value?.contains(event.target)) {
    emit("close");
  }
}

function handleKeydown(event: KeyboardEvent): void {
  if (event.key === "Escape") emit("close");
}

onMounted(() => {
  document.addEventListener("pointerdown", handleOutsidePointerDown, true);
  window.addEventListener("keydown", handleKeydown);
});

onUnmounted(() => {
  document.removeEventListener("pointerdown", handleOutsidePointerDown, true);
  window.removeEventListener("keydown", handleKeydown);
});
</script>

<template>
  <Teleport to="body">
    <div
      ref="menuElement"
      class="editor-context-menu"
      :class="{ wide: props.wide }"
      role="menu"
      :style="{
        '--context-menu-x': `${props.x}px`,
        '--context-menu-y': `${props.y}px`,
        '--context-menu-width': props.wide ? '320px' : '200px',
        '--context-menu-height-limit': props.wide ? '360px' : '220px',
      }"
      @contextmenu.prevent
    >
      <template v-for="(item, index) in props.items" :key="'separator' in item ? `separator-${index}` : item.action">
        <div v-if="'separator' in item" class="editor-context-menu-separator" role="separator"></div>
        <button
          v-else
          type="button"
          role="menuitem"
          :disabled="item.disabled"
          :title="item.title"
          :class="{ danger: item.danger }"
          @click="emit('select', item.action); emit('close')"
        >
          <component :is="item.icon" v-if="item.icon" :size="14" aria-hidden="true" />
          <span class="editor-context-menu-label">{{ item.label }}</span>
          <kbd v-if="item.shortcut">{{ item.shortcut }}</kbd>
        </button>
      </template>
    </div>
  </Teleport>
</template>

<style scoped>
.editor-context-menu {
  position: fixed;
  z-index: 10000;
  top: clamp(8px, var(--context-menu-y), max(8px, calc(100vh - var(--context-menu-height-limit) - 8px)));
  left: clamp(8px, var(--context-menu-x), max(8px, calc(100vw - var(--context-menu-width) - 8px)));
  display: grid;
  width: var(--context-menu-width);
  max-height: min(calc(100vh - 16px), var(--context-menu-height-limit));
  gap: 2px;
  overflow: auto;
  padding: 5px;
  border: 1px solid #494a56;
  border-radius: 5px;
  background: #22232a;
  box-shadow: 0 8px 24px #0009;
  color: #e2e2e9;
  font-size: 11px;
}

.editor-context-menu button {
  display: flex;
  min-height: 28px;
  align-items: center;
  gap: 8px;
  padding: 0 8px;
  border: 0;
  border-radius: 3px;
  background: transparent;
  color: inherit;
  text-align: left;
}

.editor-context-menu button:hover:not(:disabled) {
  background: #373843;
}

.editor-context-menu-label {
  min-width: 0;
  flex: 1;
}

.editor-context-menu kbd {
  flex: 0 0 auto;
  color: #9798a1;
  font: inherit;
}

.editor-context-menu button:disabled {
  cursor: not-allowed;
  opacity: 0.45;
}

.editor-context-menu button.danger {
  color: #ff9a9a;
}

.editor-context-menu-separator {
  height: 1px;
  margin: 3px 4px;
  background: #41424c;
}
</style>
