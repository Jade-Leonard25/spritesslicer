<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from "vue";
import {
  autocompletion,
  closeBrackets,
  closeBracketsKeymap,
  completeFromList,
  completionKeymap,
} from "@codemirror/autocomplete";
import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { javascript, javascriptLanguage } from "@codemirror/lang-javascript";
import {
  bracketMatching,
  defaultHighlightStyle,
  indentOnInput,
  syntaxHighlighting,
} from "@codemirror/language";
import { Compartment } from "@codemirror/state";
import {
  drawSelection,
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
} from "@codemirror/view";
import { oneDark } from "@codemirror/theme-one-dark";
import MiniIDEEditorFallback from "./MiniIDEEditorFallback.vue";

const props = withDefaults(
  defineProps<{
    modelValue: string;
    id?: string;
    disabled?: boolean;
    label?: string;
  }>(),
  {
    disabled: false,
    label: "JavaScript source",
  },
);

const emit = defineEmits<{
  "update:modelValue": [value: string];
}>();

const editorHost = ref<HTMLDivElement | null>(null);
const initializationError = ref<Error | null>(null);
const editable = new Compartment();
let editor: EditorView | null = null;
let syncingFromProp = false;

const projectCompletions = completeFromList([
  { label: "app", type: "variable", info: "The #app mount point in main.html." },
  { label: "document", type: "variable", info: "The current browser document." },
  { label: "window", type: "variable", info: "The current browser window." },
  { label: "console", type: "variable", info: "Write messages to the browser console." },
  { label: "createElement", type: "function", info: "Create a DOM element." },
  { label: "getElementById", type: "function", info: "Find an element by its id." },
  { label: "querySelector", type: "function", info: "Find the first element matching a CSS selector." },
  { label: "addEventListener", type: "function", info: "Listen for a DOM event." },
  { label: "append", type: "function", info: "Append nodes or text to an element." },
  { label: "appendChild", type: "function", info: "Append a node to an element." },
  { label: "textContent", type: "property", info: "Read or set an element's text." },
  { label: "requestAnimationFrame", type: "function", info: "Schedule an update before the next browser repaint." },
  { label: "setTimeout", type: "function", info: "Run a callback after a delay." },
  { label: "setInterval", type: "function", info: "Run a callback repeatedly after a delay." },
  { label: "localStorage", type: "variable", info: "Store data in this browser." },
]);

const editorTheme = EditorView.theme(
  {
    "&": {
      height: "100%",
      minHeight: "360px",
      backgroundColor: "#17181f",
      color: "#e5e5ec",
      fontSize: "12px",
    },
    "&.cm-focused": { outline: "none" },
    ".cm-scroller": {
      overflow: "auto",
      fontFamily: "'SFMono-Regular', Consolas, 'Liberation Mono', monospace",
      lineHeight: "1.65",
    },
    ".cm-content": { padding: "12px 0" },
    ".cm-gutters": {
      border: "none",
      backgroundColor: "#17181f",
      color: "#777987",
    },
    ".cm-activeLine": { backgroundColor: "#22232c" },
    ".cm-activeLineGutter": { backgroundColor: "#22232c" },
    ".cm-cursor": { borderLeftColor: "#b69aff" },
    ".cm-selectionBackground": { backgroundColor: "#464058" },
    ".cm-tooltip": {
      border: "1px solid #494652",
      backgroundColor: "#25252e",
      color: "#e5e5ec",
    },
    ".cm-tooltip-autocomplete > ul > li[aria-selected]": {
      backgroundColor: "#493d67",
      color: "#ffffff",
    },
  },
  { dark: true },
);

onMounted(() => {
  if (!editorHost.value) return;
  try {
    editor = new EditorView({
      parent: editorHost.value,
      doc: props.modelValue,
      extensions: [
        lineNumbers(),
        highlightActiveLineGutter(),
        drawSelection(),
        history(),
        indentOnInput(),
        bracketMatching(),
        closeBrackets(),
        syntaxHighlighting(defaultHighlightStyle, { fallback: true }),
        highlightActiveLine(),
        keymap.of([
          ...closeBracketsKeymap,
          ...defaultKeymap,
          ...historyKeymap,
          ...completionKeymap,
          indentWithTab,
        ]),
        EditorView.lineWrapping,
        javascript(),
        javascriptLanguage.data.of({ autocomplete: projectCompletions }),
        autocompletion({ activateOnTyping: true }),
        oneDark,
        editorTheme,
        editable.of(EditorView.editable.of(!props.disabled)),
        EditorView.contentAttributes.of({
          ...(props.id ? { id: props.id } : {}),
          "aria-label": props.label,
          "aria-multiline": "true",
          spellcheck: "false",
        }),
        EditorView.updateListener.of((update) => {
          if (update.docChanged && !syncingFromProp) {
            emit("update:modelValue", update.state.doc.toString());
          }
        }),
      ],
    });
  } catch (error) {
    initializationError.value = error instanceof Error
      ? error
      : new Error("Unknown CodeMirror initialization error.");
  }
});

watch(
  () => props.modelValue,
  (value) => {
    if (!editor || editor.state.doc.toString() === value) return;
    syncingFromProp = true;
    editor.dispatch({
      changes: { from: 0, to: editor.state.doc.length, insert: value },
    });
    syncingFromProp = false;
  },
);

watch(
  () => props.disabled,
  (disabled) => {
    editor?.dispatch({
      effects: editable.reconfigure(EditorView.editable.of(!disabled)),
    });
  },
);

onBeforeUnmount(() => {
  editor?.destroy();
  editor = null;
});
</script>

<template>
  <MiniIDEEditorFallback
    v-if="initializationError"
    :id="id"
    :model-value="modelValue"
    :disabled="disabled"
    :label="label"
    :error="initializationError"
    @update:model-value="emit('update:modelValue', $event)"
  />
  <div v-else ref="editorHost" class="mini-ide-editor" :aria-label="label"></div>
</template>

<style scoped>
.mini-ide-editor {
  min-width: 0;
  min-height: 360px;
  height: 100%;
  overflow: hidden;
  border: 1px solid #494652;
  border-radius: 5px;
  background: #17181f;
}

.mini-ide-editor :deep(.cm-editor) {
  height: 100%;
}

.mini-ide-editor :deep(.cm-tooltip-autocomplete ul) {
  max-width: 320px;
  font: 11px/1.5 "SFMono-Regular", Consolas, "Liberation Mono", monospace;
}
</style>
