<script setup>
import { Check, ChevronLeft, ChevronRight, Download, Eraser, Film } from "@lucide/vue";
import Button from "../../ui/Button.vue";

defineProps({
  slices: { type: Array, required: true },
  total: { type: Number, required: true },
  excludedCount: { type: Number, default: 0 },
  page: { type: Number, required: true },
  pageCount: { type: Number, required: true },
  embedded: { type: Boolean, default: false },
  selectedFrame: { type: Number, default: -1 },
});

const emit = defineEmits(["change-page", "remove-background", "export-background", "toggle-animation", "select-frame"]);
</script>

<template>
  <aside class="side-panel slice-panel">
    <div class="panel-heading">
      <div>
        <strong>Cut previews</strong>
        <small>{{ total }} slices<span v-if="excludedCount"> · {{ excludedCount }} excluded from animation</span></small>
      </div>
      <div class="pager">
        <Button class="icon-button" :disabled="page === 0" aria-label="Previous preview page" @click="emit('change-page', -1)"><ChevronLeft :size="15" aria-hidden="true" /></Button>
        <span>{{ page + 1 }}/{{ pageCount }}</span>
        <Button class="icon-button" :disabled="page + 1 >= pageCount" aria-label="Next preview page" @click="emit('change-page', 1)"><ChevronRight :size="15" aria-hidden="true" /></Button>
      </div>
    </div>
    <div class="slice-list">
      <div v-for="slice in slices" :key="slice.id" class="slice-card" :class="{ excluded: slice.excludedFromAnimation, selected: embedded && selectedFrame === slice.frame }">
        <img :src="slice.processedSrc || slice.src" :alt="`Slice row ${slice.row + 1}, column ${slice.column + 1}`" />
        <small>R{{ slice.row + 1 }} · C{{ slice.column + 1 }}<span v-if="slice.processedSrc"> · Transparent</span></small>
        <div class="slice-actions">
          <template v-if="embedded">
            <Button class="btn compact" :class="{ selected: selectedFrame === slice.frame }" :aria-pressed="selectedFrame === slice.frame" @click="emit('select-frame', slice.frame)">Use frame {{ slice.frame }}</Button>
            <Button class="btn compact" :class="{ selected: slice.excludedFromAnimation }" :aria-pressed="slice.excludedFromAnimation" @click="emit('toggle-animation', slice)"><Check v-if="slice.excludedFromAnimation" :size="13" aria-hidden="true" /><Film v-else :size="13" aria-hidden="true" />{{ slice.excludedFromAnimation ? "Include in animation" : "Exclude from animation" }}</Button>
          </template>
          <template v-else>
          <Button
            class="btn compact"
            :class="{ selected: slice.excludedFromAnimation }"
            :aria-pressed="slice.excludedFromAnimation"
            :title="slice.excludedFromAnimation ? 'Keep this slice in the animation' : 'Exclude this slice from the animation'"
            @click="emit('toggle-animation', slice)"
          ><Check v-if="slice.excludedFromAnimation" :size="13" aria-hidden="true" /><Film v-else :size="13" aria-hidden="true" />{{ slice.excludedFromAnimation ? "Keep in animation" : "Exclude from animation" }}</Button>
          <Button class="btn compact" title="Uses the current background-removal settings" @click="emit('remove-background', slice)"><Eraser :size="13" aria-hidden="true" />{{ slice.processedSrc ? "Reprocess BG" : "Remove BG" }}</Button>
          <Button v-if="slice.processedSrc" class="btn compact" @click="emit('export-background', slice)"><Download :size="13" aria-hidden="true" />Export PNG</Button>
          </template>
        </div>
      </div>
      <p v-if="!slices.length" class="muted small-note">Open a sheet to preview its slices.</p>
    </div>
  </aside>
</template>
