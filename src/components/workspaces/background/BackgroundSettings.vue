<script setup>
import { WandSparkles } from "@lucide/vue";

defineProps({
  tolerance: { type: Number, required: true },
  alphaCutoff: { type: Number, required: true },
  trimFringe: Boolean,
});

const emit = defineEmits(["update:tolerance", "update:alpha-cutoff", "update:trim-fringe"]);
</script>

<template>
  <aside class="side-panel bg-settings">
    <div class="panel-heading"><WandSparkles :size="14" aria-hidden="true" /><strong>Removal settings</strong></div>
    <label class="field-label">Tolerance <strong>{{ tolerance }}</strong>
      <input :value="tolerance" type="range" min="0" max="255" step="5" @input="emit('update:tolerance', Number($event.target.value))" />
    </label>
    <label class="field-label">Alpha cutoff <strong>{{ alphaCutoff }}</strong>
      <input :value="alphaCutoff" type="range" min="0" max="255" step="5" @input="emit('update:alpha-cutoff', Number($event.target.value))" />
    </label>
    <label class="check-row"><input :checked="trimFringe" type="checkbox" @change="emit('update:trim-fringe', $event.target.checked)" /> Trim dark edge fringe</label>
    <p class="hint-card">Flood fill starts from all four edges. Matching color enclosed inside the art stays intact.</p>
  </aside>
</template>
