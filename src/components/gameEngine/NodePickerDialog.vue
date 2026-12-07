<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import { ChevronDown, ChevronRight, Search, Star, X } from "@lucide/vue";
import Dialog from "../ui/Dialog.vue";

interface NodeCatalogEntry {
  type: string;
  category: string;
}

const props = defineProps<{
  open: boolean;
  scope: "root" | "child";
  catalog: NodeCatalogEntry[];
  descriptions: Record<string, string>;
}>();

const emit = defineEmits<{
  close: [];
  create: [type: string];
}>();

const searchInput = ref<HTMLInputElement | null>(null);
const search = ref("");
const categoryFilter = ref("All");
const selectedType = ref("Node2D");
const favorites = ref<string[]>([]);
const recent = ref<string[]>([]);
const collapsedCategories = ref(new Set<string>());

const categories = computed(() => [...new Set(props.catalog.map((node) => node.category))]);
const filteredNodes = computed(() => {
  const query = search.value.trim().toLowerCase();
  return props.catalog.filter((node) => {
    if (categoryFilter.value !== "All" && node.category !== categoryFilter.value) return false;
    const description = props.descriptions[node.type] ?? "";
    return `${node.type} ${node.category} ${description}`.toLowerCase().includes(query);
  });
});
const groupedNodes = computed(() => {
  const groups = new Map<string, NodeCatalogEntry[]>();
  for (const node of filteredNodes.value) {
    const group = groups.get(node.category) ?? [];
    group.push(node);
    groups.set(node.category, group);
  }
  return [...groups.entries()].map(([category, nodes]) => ({ category, nodes }));
});
const selectedNode = computed(
  () => props.catalog.find((node) => node.type === selectedType.value) ?? null,
);
const selectedIsFavorite = computed(() => favorites.value.includes(selectedType.value));

watch(
  () => props.open,
  (open) => {
    if (!open) return;
    search.value = "";
    categoryFilter.value = "All";
    selectedType.value = favorites.value[0] ?? "Node2D";
    collapsedCategories.value = new Set();
    void nextTick(() => searchInput.value?.focus());
  },
);

watch(filteredNodes, (nodes) => {
  if (!nodes.some((node) => node.type === selectedType.value)) {
    selectedType.value = nodes[0]?.type ?? "";
  }
});

function selectType(type: string): void {
  selectedType.value = type;
}

function selectSidebarType(type: string): void {
  search.value = "";
  categoryFilter.value = "All";
  selectedType.value = type;
}

function toggleFavorite(): void {
  if (!selectedType.value) return;
  favorites.value = selectedIsFavorite.value
    ? favorites.value.filter((type) => type !== selectedType.value)
    : [...favorites.value, selectedType.value];
}

function toggleCategory(category: string): void {
  const next = new Set(collapsedCategories.value);
  if (next.has(category)) next.delete(category);
  else next.add(category);
  collapsedCategories.value = next;
}

function createSelected(): void {
  if (!selectedNode.value) return;
  recent.value = [selectedNode.value.type, ...recent.value.filter((type) => type !== selectedNode.value?.type)].slice(0, 5);
  emit("create", selectedNode.value.type);
}
</script>

<template>
  <Dialog
    :open="open"
    :label="scope === 'root' ? 'Create New Node' : 'Add Child Node'"
    size="lg"
    panel-class="node-picker-dialog"
    @close="emit('close')"
  >
    <header class="node-picker-header">
      <strong>{{ scope === "root" ? "Create New Node" : "Add Child Node" }}</strong>
      <button type="button" aria-label="Close node picker" @click="emit('close')">
        <X :size="15" aria-hidden="true" />
      </button>
    </header>

    <div class="node-picker-layout">
      <aside class="node-picker-sidebar">
        <section>
          <h3>Favorites:</h3>
          <button
            v-for="type in favorites"
            :key="`favorite-${type}`"
            type="button"
            class="node-picker-sidebar-item"
            :class="{ active: selectedType === type }"
            @click="selectSidebarType(type)"
          >
            <span class="node-picker-symbol">◇</span><span>{{ type }}</span>
          </button>
          <p v-if="!favorites.length" class="node-picker-sidebar-empty">Favorite a node with the star button.</p>
        </section>
        <section>
          <h3>Recent:</h3>
          <button
            v-for="type in recent"
            :key="`recent-${type}`"
            type="button"
            class="node-picker-sidebar-item"
            :class="{ active: selectedType === type }"
            @click="selectSidebarType(type)"
          >
            <span class="node-picker-symbol">◇</span><span>{{ type }}</span>
          </button>
          <p v-if="!recent.length" class="node-picker-sidebar-empty">Created nodes will appear here.</p>
        </section>
      </aside>

      <div class="node-picker-main">
        <div class="node-picker-search-row">
          <label for="node-picker-search">Search:</label>
          <input
            id="node-picker-search"
            ref="searchInput"
            v-model="search"
            type="search"
            placeholder="Search nodes…"
            @keydown.enter.prevent="createSelected"
          />
          <button
            type="button"
            class="node-picker-favorite-button"
            :class="{ active: selectedIsFavorite }"
            :aria-label="selectedIsFavorite ? 'Remove selected node from favorites' : 'Add selected node to favorites'"
            :aria-pressed="selectedIsFavorite"
            :disabled="!selectedNode"
            @click="toggleFavorite"
          >
            <Star :size="15" aria-hidden="true" />
          </button>
        </div>

        <div class="node-picker-matches-heading">
          <strong>Matches:</strong>
          <label>
            <span>Filters</span>
            <select v-model="categoryFilter" aria-label="Filter node category">
              <option>All</option>
              <option v-for="category in categories" :key="category">{{ category }}</option>
            </select>
          </label>
        </div>

        <div class="node-picker-matches" role="tree" aria-label="Matching node types">
          <section v-for="group in groupedNodes" :key="group.category" class="node-picker-group">
            <button
              type="button"
              class="node-picker-group-heading"
              :aria-expanded="!collapsedCategories.has(group.category)"
              @click="toggleCategory(group.category)"
            >
              <component :is="collapsedCategories.has(group.category) ? ChevronRight : ChevronDown" :size="13" aria-hidden="true" />
              <span class="node-picker-symbol">◇</span>
              <span>{{ group.category }}</span>
              <small>{{ group.nodes.length }}</small>
            </button>
            <button
              v-for="node in group.nodes"
              v-show="!collapsedCategories.has(group.category)"
              :key="node.type"
              type="button"
              class="node-picker-match"
              :class="{ selected: selectedType === node.type }"
              role="treeitem"
              :aria-selected="selectedType === node.type"
              @click="selectType(node.type)"
              @dblclick="selectType(node.type); createSelected()"
            >
              <span class="node-picker-tree-indent"></span>
              <span class="node-picker-symbol">◇</span>
              <span>{{ node.type }}</span>
            </button>
          </section>
          <p v-if="!filteredNodes.length" class="node-picker-no-matches">No nodes match this search.</p>
        </div>

        <section class="node-picker-description">
          <strong>Description:</strong>
          <div class="node-picker-description-content">
            <template v-if="selectedNode">
              <b>Class {{ selectedNode.type }} <span>· {{ selectedNode.category }}</span></b>
              <p>{{ descriptions[selectedNode.type] ?? "A node type listed in the editor catalog." }}</p>
            </template>
            <p v-else>Select a node type to see its description.</p>
          </div>
        </section>
      </div>
    </div>

    <footer class="node-picker-footer">
      <button type="button" class="node-picker-cancel" @click="emit('close')">Cancel</button>
      <button type="button" class="node-picker-create" :disabled="!selectedNode" @click="createSelected">Create</button>
    </footer>
  </Dialog>
</template>

<style scoped>
:deep(.node-picker-dialog) {
  width: min(910px, calc(100vw - 32px));
  height: min(650px, calc(100vh - 32px));
  gap: 7px;
  padding: 8px 10px 10px;
  border-color: #65666c;
  border-radius: 6px;
  background: #292a2c;
  color: #d7d7d9;
  font: 13px/1.35 Inter, ui-sans-serif, system-ui, sans-serif;
}

.node-picker-header {
  display: flex;
  min-height: 23px;
  align-items: center;
  justify-content: center;
  border-bottom: 1px solid #444549;
  color: #e2e2e3;
  font-size: 13px;
}

.node-picker-header button {
  position: absolute;
  top: 8px;
  right: 9px;
  display: grid;
  width: 23px;
  height: 23px;
  place-items: center;
  border: 0;
  background: transparent;
  color: #bbbcc0;
}

.node-picker-layout {
  display: grid;
  min-height: 0;
  flex: 1;
  grid-template-columns: 152px minmax(0, 1fr);
  gap: 10px;
}

.node-picker-sidebar {
  display: flex;
  min-height: 0;
  flex-direction: column;
  gap: 8px;
  overflow: auto;
  padding: 7px 5px;
  border-right: 1px solid #424347;
}

.node-picker-sidebar section {
  min-height: 0;
}

.node-picker-sidebar h3,
.node-picker-search-row label,
.node-picker-matches-heading strong,
.node-picker-description > strong {
  margin: 0 0 5px;
  color: #d2d2d4;
  font-size: 12px;
  font-weight: 650;
}

.node-picker-sidebar-item {
  display: flex;
  width: 100%;
  min-height: 27px;
  align-items: center;
  gap: 7px;
  overflow: hidden;
  padding: 0 5px;
  border: 1px solid transparent;
  border-radius: 3px;
  background: transparent;
  color: #c8c8cb;
  text-align: left;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.node-picker-sidebar-item span:last-child {
  overflow: hidden;
  text-overflow: ellipsis;
}

.node-picker-sidebar-item:hover,
.node-picker-sidebar-item.active {
  border-color: #4a4b50;
  background: #38393d;
}

.node-picker-sidebar-empty {
  margin: 4px 3px;
  color: #88898d;
  font-size: 10px;
}

.node-picker-main {
  display: flex;
  min-width: 0;
  min-height: 0;
  flex-direction: column;
  gap: 7px;
  padding: 5px 2px 0 0;
}

.node-picker-search-row {
  display: grid;
  grid-template-columns: 1fr 31px;
  gap: 5px;
}

.node-picker-search-row label {
  grid-column: 1 / -1;
  margin: 0;
}

.node-picker-search-row input {
  width: 100%;
  height: 30px;
  padding: 0 9px;
  border: 1px solid #55575d;
  border-radius: 4px;
  outline: none;
  background: #1d1e20;
  color: #ececee;
}

.node-picker-search-row input:focus {
  border-color: #6692d4;
  box-shadow: 0 0 0 1px #6692d466;
}

.node-picker-favorite-button {
  display: grid;
  height: 30px;
  place-items: center;
  border: 1px solid #45464a;
  border-radius: 4px;
  background: #3a3b3e;
  color: #dedee0;
}

.node-picker-favorite-button.active {
  color: #f0c967;
}

.node-picker-favorite-button:disabled {
  opacity: 0.45;
}

.node-picker-matches-heading {
  display: flex;
  min-height: 21px;
  align-items: center;
  justify-content: space-between;
}

.node-picker-matches-heading strong {
  margin: 0;
}

.node-picker-matches-heading label {
  display: flex;
  align-items: center;
  gap: 5px;
  color: #b7b8bc;
  font-size: 11px;
}

.node-picker-matches-heading select {
  max-width: 160px;
  height: 24px;
  border: 1px solid #4a4b50;
  border-radius: 3px;
  background: #303134;
  color: #d5d5d7;
  font: inherit;
}

.node-picker-matches {
  min-height: 0;
  flex: 1;
  overflow: auto;
  padding: 4px;
  border: 1px solid #343538;
  border-radius: 4px;
  background: #202123;
}

.node-picker-group-heading,
.node-picker-match {
  display: flex;
  width: 100%;
  min-height: 25px;
  align-items: center;
  gap: 7px;
  padding: 0 6px;
  border: 0;
  border-radius: 3px;
  background: transparent;
  color: #cbcbce;
  text-align: left;
}

.node-picker-group-heading {
  position: sticky;
  top: -4px;
  z-index: 1;
  background: #3a3b3e;
  color: #e1e1e3;
  font-weight: 600;
}

.node-picker-group-heading small {
  margin-left: auto;
  color: #aaa;
  font-size: 10px;
}

.node-picker-match {
  padding-left: 17px;
}

.node-picker-match:hover,
.node-picker-group-heading:hover {
  background-color: #343539;
}

.node-picker-match.selected {
  background: #414247;
  color: #fff;
}

.node-picker-tree-indent {
  width: 11px;
  border-left: 1px solid #44464b;
}

.node-picker-symbol {
  flex: 0 0 auto;
  color: #9dc0f2;
}

.node-picker-no-matches {
  padding: 12px;
  color: #a1a2a5;
  text-align: center;
}

.node-picker-description {
  display: flex;
  min-height: 92px;
  flex-direction: column;
  gap: 5px;
}

.node-picker-description-content {
  min-height: 61px;
  overflow: auto;
  padding: 7px 9px;
  border-radius: 4px;
  background: #202123;
  color: #bcbcc0;
}

.node-picker-description-content b {
  color: #81b6f5;
  font-size: 12px;
}

.node-picker-description-content b span {
  color: #a8a9ad;
  font-weight: 400;
}

.node-picker-description-content p {
  margin: 6px 0 0;
  line-height: 1.4;
}

.node-picker-footer {
  display: flex;
  min-height: 32px;
  justify-content: center;
  gap: 12px;
  padding-top: 2px;
}

.node-picker-footer button {
  min-width: 92px;
  height: 30px;
  padding: 0 14px;
  border: 1px solid #4b4c50;
  border-radius: 4px;
  background: #393a3d;
  color: #dedee0;
}

.node-picker-footer button:hover:not(:disabled) {
  background: #46474b;
}

.node-picker-footer .node-picker-create {
  background: #414246;
  font-weight: 600;
}

.node-picker-footer button:disabled {
  cursor: not-allowed;
  opacity: 0.45;
}

@media (max-width: 560px) {
  :deep(.node-picker-dialog) {
    width: calc(100vw - 20px);
    height: calc(100vh - 20px);
  }

  .node-picker-layout {
    grid-template-columns: 112px minmax(0, 1fr);
    gap: 6px;
  }

  .node-picker-sidebar {
    padding-left: 1px;
  }
}
</style>
