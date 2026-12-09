<script setup>
import { useId } from "vue";
import { ChevronDown } from "@lucide/vue";

defineProps({
  modelValue: { type: Boolean, default: true },
  title: { type: String, required: true },
});

defineEmits(["update:modelValue"]);

const panelId = useId();
</script>

<template>
  <section class="ui-accordion">
    <header class="ui-accordion-header">
      <button
        type="button"
        class="ui-accordion-trigger"
        :aria-expanded="modelValue"
        :aria-controls="panelId"
        @click="$emit('update:modelValue', !modelValue)"
      >
        <ChevronDown :size="13" aria-hidden="true" :class="{ 'is-collapsed': !modelValue }" />
        <span class="ui-accordion-title"><slot name="title">{{ title }}</slot></span>
      </button>
      <div v-if="$slots.actions" class="ui-accordion-actions">
        <slot name="actions" />
      </div>
    </header>
    <div
      :id="panelId"
      class="ui-accordion-content"
      role="region"
      :aria-label="title"
      v-show="modelValue"
    >
      <slot />
    </div>
  </section>
</template>

<style scoped>
.ui-accordion {
  min-width: 0;
}

.ui-accordion-header {
  display: flex;
  min-width: 0;
  min-height: 26px;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
}

.ui-accordion-trigger {
  display: flex;
  min-width: 0;
  min-height: 26px;
  flex: 1;
  align-items: center;
  gap: 6px;
  padding: 0 5px;
  border: 0;
  border-radius: 3px;
  background: transparent;
  color: #bfc0c9;
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.ui-accordion-trigger:hover {
  background: #30313a;
  color: #f0f0f4;
}

.ui-accordion-trigger:focus-visible {
  outline: 2px solid var(--accent, #a78bfa);
  outline-offset: -2px;
}

.ui-accordion-trigger svg {
  flex: 0 0 auto;
  transition: transform 0.14s ease;
}

.ui-accordion-trigger svg.is-collapsed {
  transform: rotate(-90deg);
}

.ui-accordion-title {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ui-accordion-actions {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
}

.ui-accordion-content {
  min-width: 0;
}
</style>
