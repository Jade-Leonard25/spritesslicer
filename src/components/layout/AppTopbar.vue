<script setup>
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
    <Button class="icon-button sidebar-trigger" :title="sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'" @click="$emit('toggle-sidebar')">≡</Button>
    <div class="menu-wrap">
      <Button class="menu-trigger" :class="{ selected: activeMenu === 'file' }" @click.stop="$emit('toggle-menu', 'file')">File <span>⌄</span></Button>
      <div v-if="activeMenu === 'file'" class="menu-popover">
        <Button unstyled @click="$emit('run-menu', 'new')">New project <kbd>Ctrl+N</kbd></Button>
        <Button unstyled @click="$emit('run-menu', 'open')">Open project <kbd>Ctrl+O</kbd></Button>
        <div class="menu-separator"></div>
        <Button unstyled @click="$emit('run-menu', 'save')">Save <kbd>Ctrl+S</kbd></Button>
        <Button unstyled @click="$emit('run-menu', 'save-as')">Save as…</Button>
        <div class="menu-separator"></div>
        <Button unstyled @click="$emit('run-menu', 'png')">Export PNG</Button>
        <Button v-if="showJpgExport" unstyled @click="$emit('run-menu', 'jpg')">Export JPG</Button>
      </div>
    </div>
    <div class="menu-wrap">
      <Button class="menu-trigger" :class="{ selected: activeMenu === 'edit' }" @click.stop="$emit('toggle-menu', 'edit')">Edit <span>⌄</span></Button>
      <div v-if="activeMenu === 'edit'" class="menu-popover">
        <Button unstyled @click="$emit('run-menu', 'zoom-in')">Zoom in <kbd>Ctrl++</kbd></Button>
        <Button unstyled @click="$emit('run-menu', 'zoom-out')">Zoom out <kbd>Ctrl+-</kbd></Button>
      </div>
    </div>
    <div class="workspace-title"><small>WORKSPACE</small><strong>{{ workspaceName }}</strong></div>
    <div class="topbar-spacer"></div>
    <Button class="btn feedback-trigger" @click="$emit('feedback')">Feedback</Button>
  </header>
</template>
