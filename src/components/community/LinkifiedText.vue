<script setup>
import { computed } from "vue";

const props = defineProps({
  text: { type: String, required: true },
});

const segments = computed(() => {
  const result = [];
  const pattern = /https?:\/\/[^\s<>"']+|www\.[^\s<>"']+/gi;
  let cursor = 0;

  for (const match of props.text.matchAll(pattern)) {
    const rawUrl = match[0];
    let displayEnd = rawUrl.length;
    while (displayEnd > 0 && /[.,!?;:]$/.test(rawUrl.slice(0, displayEnd))) displayEnd -= 1;
    while (
      displayEnd > 0 &&
      rawUrl[displayEnd - 1] === ")" &&
      (rawUrl.slice(0, displayEnd).match(/\)/g)?.length || 0) >
        (rawUrl.slice(0, displayEnd).match(/\(/g)?.length || 0)
    ) {
      displayEnd -= 1;
    }

    const display = rawUrl.slice(0, displayEnd);
    if (!display) continue;

    const start = match.index;
    result.push({ text: props.text.slice(cursor, start) });
    const candidate = /^www\./i.test(display) ? `https://${display}` : display;
    let href;
    try {
      const parsed = new URL(candidate);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") href = parsed.href;
    } catch {
      href = undefined;
    }
    if (href) result.push({ text: display, href });
    else result.push({ text: display });
    cursor = start + displayEnd;
  }

  if (cursor < props.text.length) result.push({ text: props.text.slice(cursor) });
  return result.length ? result : [{ text: props.text }];
});
</script>

<template>
  <template v-for="(segment, index) in segments" :key="index">
    <a
      v-if="segment.href"
      :href="segment.href"
      target="_blank"
      rel="noopener noreferrer"
    >{{ segment.text }}</a>
    <template v-else>{{ segment.text }}</template>
  </template>
</template>

<style scoped>
a {
  color: #83b9ff;
  text-decoration: underline;
  text-decoration-color: #83b9ff88;
  text-underline-offset: 2px;
  overflow-wrap: anywhere;
}

a:hover {
  color: #b7d7ff;
  text-decoration-color: currentColor;
}
</style>
