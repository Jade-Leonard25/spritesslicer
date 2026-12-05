<script setup>
import { computed, useAttrs } from "vue";
import { cva } from "class-variance-authority";
import { motion } from "motion-v";
import { cn } from "../../lib/utils.js";

defineOptions({ inheritAttrs: false });

const props = defineProps({
  modelValue: { type: [String, Number], default: "" },
  type: { type: String, default: "text" },
  variant: {
    type: String,
    default: "default",
    validator: (value) => ["default", "error"].includes(value),
  },
});

const emit = defineEmits(["update:modelValue"]);
const attrs = useAttrs();
const inputVariants = cva("ui-input", {
  variants: {
    variant: { default: "ui-input-default", error: "ui-input-error" },
  },
  defaultVariants: { variant: "default" },
});
const classes = computed(() => cn(inputVariants({ variant: props.variant }), attrs.class));
const forwardedAttrs = computed(() => Object.fromEntries(Object.entries(attrs).filter(([key]) => key !== "class")));
</script>

<template>
  <motion.input
    v-bind="forwardedAttrs"
    :type="type"
    :value="modelValue"
    :class="classes"
    :whileFocus="{ scale: 1.005 }"
    :transition="{ duration: 0.12 }"
    @input="emit('update:modelValue', $event.target.value)"
  />
</template>

<style scoped>
.ui-input {
  width: 100%;
  min-width: 0;
  height: 32px;
  padding: 0 9px;
  border: 1px solid var(--border-strong);
  border-radius: 6px;
  outline: 0;
  background: var(--raised);
  color: var(--text);
  font: inherit;
  font-size: 11px;
  transition: border-color .12s;
}

.ui-input-default:focus { border-color: var(--accent); }
.ui-input-error { border-color: #b94b5b; }
.ui-input-error:focus { border-color: #ff7d8d; }
</style>
