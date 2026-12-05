<script setup>
import { computed, useAttrs } from "vue";
import { cva } from "class-variance-authority";
import { motion } from "motion-v";
import { cn } from "../../lib/utils.js";

defineOptions({ inheritAttrs: false });

const props = defineProps({
  collapsed: Boolean,
  side: {
    type: String,
    default: "left",
    validator: (value) => ["left", "right"].includes(value),
  },
});

const attrs = useAttrs();
const sidebarVariants = cva("ui-sidebar", {
  variants: {
    collapsed: { true: "ui-sidebar-collapsed", false: "" },
    side: { left: "ui-sidebar-left", right: "ui-sidebar-right" },
  },
  defaultVariants: { collapsed: false, side: "left" },
});
const classes = computed(() => cn(sidebarVariants({ collapsed: props.collapsed, side: props.side }), attrs.class));
const forwardedAttrs = computed(() => Object.fromEntries(Object.entries(attrs).filter(([key]) => key !== "class")));
</script>

<template>
  <motion.aside
    v-bind="forwardedAttrs"
    :class="classes"
    :initial="false"
    :animate="{ opacity: 1, x: collapsed ? -2 : 0 }"
    :transition="{ duration: 0.16, ease: 'easeOut' }"
  >
    <slot />
  </motion.aside>
</template>

<style scoped>
.ui-sidebar {
  display: flex;
  min-width: 0;
  min-height: 0;
  flex-direction: column;
}

.ui-sidebar-left { border-right: 1px solid var(--border); }
.ui-sidebar-right { border-left: 1px solid var(--border); }
</style>
