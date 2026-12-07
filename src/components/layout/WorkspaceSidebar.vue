<script setup>
import { onMounted, onUnmounted, ref } from "vue";
import {
  ChevronDown,
  ChevronUp,
  FilePlus2,
  FolderOpen,
  Gamepad2,
  Image,
  LogIn,
  LogOut,
  Map,
  MessageCircle,
  Palette,
  Scissors,
  Settings,
  ShieldCheck,
  Sparkles,
  UserRoundPen,
  Users,
} from "@lucide/vue";
import appIcon from "../../assets/icon.png";
import Button from "../ui/Button.vue";
import Sidebar from "../ui/Sidebar.vue";

defineProps({
  collapsed: Boolean,
  workspaces: { type: Array, required: true },
  workspace: { type: String, required: true },
  user: { type: Object, default: null },
});

const emit = defineEmits(["switch", "new-project", "open-project", "sign-in", "sign-out", "settings", "change-profile", "community"]);
const accountMenuOpen = ref(false);
const accountMenuRoot = ref(null);
const workspaceIcons = {
  slicer: Scissors,
  sprite: Palette,
  animation: Sparkles,
  map: Map,
  background: Image,
  "game-engine": Gamepad2,
};

function closeAccountMenuOnOutside(event) {
  if (!accountMenuRoot.value?.contains(event.target)) accountMenuOpen.value = false;
}

function selectAccountAction(action) {
  accountMenuOpen.value = false;
  emit(action);
}

onMounted(() => document.addEventListener("pointerdown", closeAccountMenuOnOutside));
onUnmounted(() => document.removeEventListener("pointerdown", closeAccountMenuOnOutside));
</script>

<template>
  <Sidebar class="sidebar" :class="{ collapsed }" :collapsed="collapsed">
    <div class="sidebar-brand">
      <img class="brand-mark" :src="appIcon" alt="" />
      <div v-if="!collapsed"><strong>FrameSlice</strong><small>PIXEL ART STUDIO</small></div>
    </div>
    <div v-if="!collapsed" class="section-label">WORKSPACES</div>
    <Button
      v-for="item in workspaces"
      :key="item.id"
      class="nav-item"
      :class="{ active: workspace === item.id }"
      :title="collapsed ? item.label : ''"
      @click="emit('switch', item.id)"
    >
      <span class="nav-icon"><component :is="workspaceIcons[item.id]" :size="16" aria-hidden="true" /></span>
      <span v-if="!collapsed">{{ item.label }}</span>
      <span v-if="!collapsed && workspace === item.id" class="nav-dot"></span>
    </Button>
    <Button
      class="nav-item"
      :title="collapsed ? 'Community' : ''"
      @click="emit('community')"
    >
      <span class="nav-icon"><Users :size="16" aria-hidden="true" /></span>
      <span v-if="!collapsed">Community</span>
    </Button>
    <template v-if="!collapsed">
      <div class="sidebar-divider"></div>
      <div class="section-label">PROJECT</div>
      <Button class="btn sidebar-action" @click="emit('new-project')"><FilePlus2 :size="14" aria-hidden="true" />New project</Button>
      <Button class="btn sidebar-action" @click="emit('open-project')"><FolderOpen :size="14" aria-hidden="true" />Open project</Button>
    </template>
    <div v-else class="collapsed-actions">
      <Button class="icon-button" title="New project" aria-label="New project" @click="emit('new-project')"><FilePlus2 :size="15" aria-hidden="true" /></Button>
      <Button class="icon-button" title="Open project" aria-label="Open project" @click="emit('open-project')"><FolderOpen :size="15" aria-hidden="true" /></Button>
    </div>
    <div class="sidebar-spacer"></div>
    <div v-if="!collapsed" class="offline-card"><ShieldCheck :size="15" aria-hidden="true" /><div><strong>All files stay local</strong><small>No cloud processing</small></div></div>
    <div ref="accountMenuRoot" class="account-menu-wrap" @keydown.esc.stop="accountMenuOpen = false">
      <template v-if="user">
        <Button
          class="account-row account-trigger"
          :class="{ compact: collapsed, selected: accountMenuOpen }"
          :title="collapsed ? `${user.name} account menu` : ''"
          :aria-label="`${user.name} account menu`"
          aria-haspopup="menu"
          :aria-expanded="accountMenuOpen"
          @click="accountMenuOpen = !accountMenuOpen"
        >
          <span class="avatar">{{ user.name.slice(0, 1).toUpperCase() }}</span>
          <span v-if="!collapsed" class="account-copy"><strong>{{ user.name }}</strong><small>Local account</small></span>
          <component :is="accountMenuOpen ? ChevronDown : ChevronUp" v-if="!collapsed" :size="14" aria-hidden="true" />
        </Button>
        <div v-if="accountMenuOpen" class="account-menu" role="menu" aria-label="Account menu">
          <div class="account-menu-details">
            <strong>{{ user.name }}</strong>
            <small>{{ user.email }}</small>
          </div>
          <Button class="account-menu-action" role="menuitem" @click="selectAccountAction('settings')">
            <Settings :size="14" aria-hidden="true" />Settings
          </Button>
          <Button class="account-menu-action" role="menuitem" @click="selectAccountAction('change-profile')">
            <UserRoundPen :size="14" aria-hidden="true" />Change profile
          </Button>
          <div class="account-menu-divider"></div>
          <Button class="account-menu-action signout-action" role="menuitem" @click="selectAccountAction('sign-out')">
            <LogOut :size="14" aria-hidden="true" />Sign out
          </Button>
        </div>
      </template>
      <Button
        v-else
        class="account-row account-trigger"
        :class="{ compact: collapsed }"
        :title="collapsed ? 'Sign in (optional)' : ''"
        aria-label="Sign in (optional)"
        @click="emit('sign-in')"
      >
        <span class="avatar"><LogIn :size="15" aria-hidden="true" /></span>
        <span v-if="!collapsed" class="account-copy"><strong>Sign in</strong><small>Optional account</small></span>
      </Button>
    </div>
  </Sidebar>
</template>
