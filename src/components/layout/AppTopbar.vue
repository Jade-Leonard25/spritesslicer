<script setup>
import Button from "../ui/Button.vue";

defineProps({
  sidebarCollapsed: Boolean,
  activeMenu: String,
  workspaceName: String,
  projectName: String,
  showJpgExport: Boolean,
});

defineEmits([
  "toggle-sidebar",
  "toggle-menu",
  "run-menu",
  "update:project-name",
  "save",
  "save-as",
  "exit",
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
        <div class="menu-separator"></div>
        <Button unstyled @click="$emit('run-menu', 'exit')">Exit FrameSlice</Button>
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
    <div class="project-chip">
      <span>Project</span>
      <input :value="projectName" aria-label="Project name" @input="$emit('update:project-name', $event.target.value)" />
    </div>
    <Button class="btn primary top-save" @click="$emit('save')">Save</Button>
    <Button class="btn top-save-as" @click="$emit('save-as')">Save as</Button>
    <Button class="icon-button" title="Exit FrameSlice" @click="$emit('exit')">×</Button>
  </header>
</template>
