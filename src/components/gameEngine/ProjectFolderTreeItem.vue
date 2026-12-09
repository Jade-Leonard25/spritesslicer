<script setup lang="ts">
import Accordion from "../ui/Accordion.vue";
import { FolderOpen } from "@lucide/vue";

interface FolderTreeEntry {
  id: string;
  name: string;
  parentId: string | null;
  children: FolderTreeEntry[];
}

defineOptions({ name: "ProjectFolderTreeItem" });

defineProps<{
  folders: FolderTreeEntry[];
  selectedFolderId: string;
  collapsedFolderIds: Set<string>;
  depth?: number;
}>();

const emit = defineEmits<{
  (event: "select", folderId: string): void;
  (event: "toggle", folderId: string, expanded: boolean): void;
  (event: "contextmenu", mouseEvent: MouseEvent, folderId: string): void;
}>();

function setFolderExpanded(folderId: string, expanded: boolean): void {
  emit("toggle", folderId, expanded);
}

function forwardToggle(folderId: string, expanded: boolean): void {
  emit("toggle", folderId, expanded);
}

function forwardContextMenu(event: MouseEvent, folderId: string): void {
  emit("contextmenu", event, folderId);
}
</script>

<template>
  <div class="project-folder-tree-items">
    <Accordion
      v-for="folder in folders"
      :key="folder.id"
      class="project-folder-accordion"
      :class="{ 'is-selected': selectedFolderId === folder.id }"
      :model-value="!collapsedFolderIds.has(folder.id)"
      :title="folder.name"
      role="treeitem"
      :aria-level="(depth ?? 1)"
      :aria-selected="selectedFolderId === folder.id"
      :aria-expanded="!collapsedFolderIds.has(folder.id)"
      @update:model-value="setFolderExpanded(folder.id, $event)"
      @contextmenu.stop.prevent="emit('contextmenu', $event, folder.id)"
    >
      <template #title>
        <span class="project-folder-title">
          <FolderOpen :size="13" aria-hidden="true" />
          {{ folder.name }}
        </span>
      </template>
      <slot v-if="selectedFolderId === folder.id" name="contents" :folder="folder" />
      <ProjectFolderTreeItem
        v-if="folder.children.length"
        :folders="folder.children"
        :selected-folder-id="selectedFolderId"
        :collapsed-folder-ids="collapsedFolderIds"
        :depth="(depth ?? 1) + 1"
        @select="emit('select', $event)"
        @toggle="forwardToggle"
        @contextmenu="forwardContextMenu"
      >
        <template #contents="slotProps">
          <slot name="contents" v-bind="slotProps" />
        </template>
      </ProjectFolderTreeItem>
    </Accordion>
  </div>
</template>

<style scoped>
.project-folder-tree-items {
  display: grid;
  gap: 1px;
}

.project-folder-accordion {
  min-width: 0;
  padding-left: 12px;
  border-left: 1px solid #44464b;
}

.project-folder-accordion.is-selected {
  border-radius: 3px;
  background: #393a42;
}

.project-folder-title {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 5px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.project-folder-title svg {
  flex: 0 0 auto;
  color: #9eacbf;
}
</style>
