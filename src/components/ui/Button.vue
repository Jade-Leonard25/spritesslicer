<script setup>
import { computed, useAttrs } from "vue";
import { cva } from "class-variance-authority";
import { motion } from "motion-v";
import { cn } from "../../lib/utils.js";

defineOptions({ inheritAttrs: false });

const props = defineProps({
  variant: {
    type: String,
    default: "default",
    validator: (value) => ["default", "primary", "secondary", "outline", "ghost", "destructive"].includes(value),
  },
  size: {
    type: String,
    default: "default",
    validator: (value) => ["default", "sm", "lg", "icon"].includes(value),
  },
  type: { type: String, default: "button" },
  disabled: Boolean,
  unstyled: Boolean,
});

const attrs = useAttrs();
const buttonVariants = cva("ui-button", {
  variants: {
    variant: {
      default: "ui-button-default",
      primary: "ui-button-primary",
      secondary: "ui-button-secondary",
      outline: "ui-button-outline",
      ghost: "ui-button-ghost",
      destructive: "ui-button-destructive",
    },
    size: {
      default: "ui-button-md",
      sm: "ui-button-sm",
      lg: "ui-button-lg",
      icon: "ui-button-icon",
    },
  },
  defaultVariants: { variant: "default", size: "default" },
});
const classes = computed(() => (
  props.unstyled || attrs.class
    ? cn(attrs.class)
    : cn(buttonVariants({ variant: props.variant, size: props.size }))
));
const forwardedAttrs = computed(() => Object.fromEntries(Object.entries(attrs).filter(([key]) => key !== "class")));
</script>

<template>
  <motion.button
    v-bind="forwardedAttrs"
    :type="type"
    :disabled="disabled"
    :class="classes"
    :whileHover="disabled ? undefined : { y: -1 }"
    :whilePress="disabled ? undefined : { scale: 0.97 }"
    :transition="{ duration: 0.12 }"
  >
    <slot />
  </motion.button>
</template>

<style scoped>
.ui-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  border: 1px solid var(--border-strong);
  border-radius: 6px;
  color: var(--text);
  font: inherit;
  cursor: pointer;
  transition: background-color .12s, border-color .12s, color .12s;
}

.ui-button-default, .ui-button-secondary { background: var(--raised); }
.ui-button-default:hover, .ui-button-secondary:hover { background: #292b38; }
.ui-button-primary { border-color: #9c83e7; background: var(--accent); color: #14121b; font-weight: 650; }
.ui-button-primary:hover { background: #beaaff; }
.ui-button-outline { background: transparent; }
.ui-button-outline:hover, .ui-button-ghost:hover { background: var(--raised); }
.ui-button-ghost { border-color: transparent; background: transparent; }
.ui-button-destructive { border-color: #693b47; background: #3a2029; color: #ffb1b8; }
.ui-button-destructive:hover { background: #512a36; }
.ui-button-md { min-height: 32px; padding: 0 11px; font-size: 11px; }
.ui-button-sm { min-height: 26px; padding: 0 8px; font-size: 10px; }
.ui-button-lg { min-height: 38px; padding: 0 14px; font-size: 12px; }
.ui-button-icon { width: 32px; height: 32px; padding: 0; }
.ui-button:disabled { opacity: .45; cursor: not-allowed; }
.ui-button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
</style>
