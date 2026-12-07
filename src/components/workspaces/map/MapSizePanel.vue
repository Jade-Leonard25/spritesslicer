<script setup>
import { Check, Ruler } from "@lucide/vue";
import Button from "../../ui/Button.vue";

defineProps({
  width: { type: Number, required: true },
  height: { type: Number, required: true },
});

const emit = defineEmits(["update:width", "update:height", "apply"]);
</script>

<template>
  <div class="map-size-controls">
    <div class="panel-label"><Ruler :size="13" aria-hidden="true" /> MAP SIZE</div>
    <div class="dimension-fields">
      <label>Width<input :value="width" type="number" min="1" max="500" @input="emit('update:width', Number($event.target.value))" /></label>
      <label>Height<input :value="height" type="number" min="1" max="500" @input="emit('update:height', Number($event.target.value))" /></label>
    </div>
    <Button class="btn full-width" @click="emit('apply')"><Check :size="14" aria-hidden="true" />Apply size</Button>
  </div>
</template>
