<script setup>
import {
  ChevronDown,
  Download,
  FilePlus2,
  FolderOpen,
  Image,
  MessageSquare,
  PanelLeft,
  Save,
  ZoomIn,
  ZoomOut,
} from "@lucide/vue";
import Button from "../ui/Button.vue";

defineProps({
  sidebarCollapsed: Boolean,
  activeMenu: String,
  workspaceName: String,
  showJpgExport: Boolean,
});

defineEmits([
  "toggle-sidebar",
  "toggle-menu",
  "run-menu",
  "feedback",
]);
</script>

<template>
  <header class="topbar">
    <Button class="icon-button sidebar-trigger" :title="sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'" :aria-label="sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'" @click="$emit('toggle-sidebar')"><PanelLeft :size="16" aria-hidden="true" /></Button>
    <div class="menu-wrap">
      <Button class="menu-trigger" :class="{ selected: activeMenu === 'file' }" @click.stop="$emit('toggle-menu', 'file')">File <ChevronDown :size="13" aria-hidden="true" /></Button>
      <div v-if="activeMenu === 'file'" class="menu-popover">
        <Button unstyled @click="$emit('run-menu', 'new')"><FilePlus2 :size="14" aria-hidden="true" />New project <kbd>Ctrl+N</kbd></Button>
        <Button unstyled @click="$emit('run-menu', 'open')"><FolderOpen :size="14" aria-hidden="true" />Open project <kbd>Ctrl+O</kbd></Button>
        <div class="menu-separator"></div>
        <Button unstyled @click="$emit('run-menu', 'save')"><Save :size="14" aria-hidden="true" />Save <kbd>Ctrl+S</kbd></Button>
        <Button unstyled @click="$emit('run-menu', 'save-as')"><Save :size="14" aria-hidden="true" />Save as…</Button>
        <div class="menu-separator"></div>
        <Button unstyled @click="$emit('run-menu', 'png')"><Download :size="14" aria-hidden="true" />Export PNG</Button>
        <Button v-if="showJpgExport" unstyled @click="$emit('run-menu', 'jpg')"><Image :size="14" aria-hidden="true" />Export JPG</Button>
      </div>
    </div>
    <div class="menu-wrap">
      <Button class="menu-trigger" :class="{ selected: activeMenu === 'edit' }" @click.stop="$emit('toggle-menu', 'edit')">Edit <ChevronDown :size="13" aria-hidden="true" /></Button>
      <div v-if="activeMenu === 'edit'" class="menu-popover">
        <Button unstyled @click="$emit('run-menu', 'zoom-in')"><ZoomIn :size="14" aria-hidden="true" />Zoom in <kbd>Ctrl++</kbd></Button>
        <Button unstyled @click="$emit('run-menu', 'zoom-out')"><ZoomOut :size="14" aria-hidden="true" />Zoom out <kbd>Ctrl+-</kbd></Button>
      </div>
    </div>
    <div class="workspace-title"><small>WORKSPACE</small><strong>{{ workspaceName }}</strong></div>
    <div class="topbar-spacer"></div>
    <Button class="btn feedback-trigger" @click="$emit('feedback')"><MessageSquare :size="14" aria-hidden="true" />Feedback</Button>
  </header>
</template>
