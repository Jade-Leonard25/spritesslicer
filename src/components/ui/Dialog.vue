<script setup>
import { computed, useAttrs } from "vue";
import { cva } from "class-variance-authority";
import { AnimatePresence, motion } from "motion-v";
import { cn } from "../../lib/utils.js";

defineOptions({ inheritAttrs: false });

const props = defineProps({
  open: Boolean,
  label: { type: String, required: true },
  size: {
    type: String,
    default: "default",
    validator: (value) => ["default", "sm", "lg"].includes(value),
  },
  panelClass: { type: String, default: "" },
  backdropClass: { type: String, default: "" },
});

const emit = defineEmits(["close"]);
const attrs = useAttrs();
const backdropVariants = cva("ui-dialog-backdrop");
const panelVariants = cva("ui-dialog-panel", {
  variants: {
    size: { default: "ui-dialog-md", sm: "ui-dialog-sm", lg: "ui-dialog-lg" },
  },
  defaultVariants: { size: "default" },
});
const backdropClassList = computed(() => cn(backdropVariants(), props.backdropClass));
const panelClassList = computed(() => cn(panelVariants({ size: props.size }), props.panelClass));
const forwardedAttrs = computed(() => Object.fromEntries(Object.entries(attrs).filter(([key]) => key !== "class")));
</script>

<template>
  <AnimatePresence>
    <motion.div
      v-if="open"
      key="dialog-backdrop"
      v-bind="forwardedAttrs"
      :class="backdropClassList"
      :initial="{ opacity: 0 }"
      :animate="{ opacity: 1 }"
      :exit="{ opacity: 0 }"
      :transition="{ duration: 0.16, ease: 'easeOut' }"
      @click.self="emit('close')"
    >
      <motion.section
        class="dialog-panel"
        :class="panelClassList"
        role="dialog"
        aria-modal="true"
        :aria-label="label"
        :initial="{ opacity: 0, scale: 0.96, y: 12 }"
        :animate="{ opacity: 1, scale: 1, y: 0 }"
        :exit="{ opacity: 0, scale: 0.97, y: 8 }"
        :transition="{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }"
        @keydown.esc.stop.prevent="emit('close')"
      >
        <slot />
      </motion.section>
    </motion.div>
  </AnimatePresence>
</template>

<style scoped>
.ui-dialog-backdrop {
  position: fixed;
  z-index: 35;
  inset: 0;
  display: grid;
  place-items: center;
  background: #0009;
}

.ui-dialog-panel {
  display: flex;
  max-width: calc(100vw - 32px);
  max-height: calc(100vh - 32px);
  flex-direction: column;
  gap: 8px;
  padding: 10px;
  border: 1px solid var(--border-strong);
  border-radius: 8px;
  background: var(--panel);
  box-shadow: 0 18px 50px #0009;
}

.ui-dialog-md { width: 600px; height: 400px; }
.ui-dialog-sm { width: 420px; height: auto; }
.ui-dialog-lg { width: 840px; height: min(680px, calc(100vh - 32px)); }
</style>
