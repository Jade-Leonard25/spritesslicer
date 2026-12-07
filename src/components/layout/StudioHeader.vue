<script setup>
import { onMounted, onUnmounted, ref } from "vue";
import { ChevronDown, Gamepad2, LogOut, Settings, UserRoundPen, Users } from "@lucide/vue";
import appIcon from "../../assets/icon.png";

defineProps({
  workspace: { type: String, required: true },
  workspaces: { type: Array, required: true },
  user: { type: Object, default: null },
});

const emit = defineEmits(["switch", "settings", "change-profile", "sign-out"]);
const headerRoot = ref(null);
const toolsOpen = ref(false);
const accountOpen = ref(false);

function closeMenusOnOutside(event) {
  if (!headerRoot.value?.contains(event.target)) {
    toolsOpen.value = false;
    accountOpen.value = false;
  }
}

function selectWorkspace(workspace) {
  toolsOpen.value = false;
  emit("switch", workspace);
}

function selectAccountAction(action) {
  accountOpen.value = false;
  emit(action);
}

onMounted(() => document.addEventListener("pointerdown", closeMenusOnOutside));
onUnmounted(() => document.removeEventListener("pointerdown", closeMenusOnOutside));
</script>

<template>
  <header ref="headerRoot" class="studio-header">
    <RouterLink class="studio-brand" to="/dashboard" aria-label="FrameSlice dashboard">
      <img :src="appIcon" alt="" />
      <span>FrameSlice</span>
    </RouterLink>

    <nav class="studio-tool-nav" aria-label="Dashboard tools">
      <button
        type="button"
        class="studio-nav-button"
        :class="{ active: workspace === 'game-engine' }"
        @click="selectWorkspace('game-engine')"
      >
        <Gamepad2 :size="15" aria-hidden="true" />
        2D Game Engine
      </button>
      <div class="studio-dropdown">
        <button
          type="button"
          class="studio-nav-button"
          :class="{ active: workspace !== 'game-engine' }"
          aria-haspopup="menu"
          :aria-expanded="toolsOpen"
          @click="toolsOpen = !toolsOpen"
        >
          Tools <ChevronDown :size="13" aria-hidden="true" />
        </button>
        <div v-if="toolsOpen" class="studio-dropdown-menu" role="menu" aria-label="More tools">
          <button
            v-for="tool in workspaces.filter((item) => item.id !== 'game-engine')"
            :key="tool.id"
            type="button"
            role="menuitem"
            :class="{ selected: workspace === tool.id }"
            @click="selectWorkspace(tool.id)"
          >
            {{ tool.label }}
          </button>
        </div>
      </div>
    </nav>

    <div class="studio-header-spacer"></div>
    <nav class="studio-header-actions" aria-label="Account and community">
      <RouterLink class="studio-community-link" to="/community">
        <Users :size="15" aria-hidden="true" />Community
      </RouterLink>
      <div v-if="user" class="studio-account">
        <button
          type="button"
          class="studio-account-trigger"
          :aria-label="`${user.name} account menu`"
          aria-haspopup="menu"
          :aria-expanded="accountOpen"
          @click="accountOpen = !accountOpen"
        >
          <span class="studio-avatar">{{ user.name.slice(0, 1).toUpperCase() }}</span>
          <span class="studio-account-name">{{ user.name }}</span>
          <ChevronDown :size="13" aria-hidden="true" />
        </button>
        <div v-if="accountOpen" class="studio-dropdown-menu studio-account-menu" role="menu" aria-label="Account menu">
          <div class="studio-account-details">
            <strong>{{ user.name }}</strong>
            <small>{{ user.email }}</small>
          </div>
          <button type="button" role="menuitem" @click="selectAccountAction('settings')">
            <Settings :size="14" aria-hidden="true" />Settings
          </button>
          <button type="button" role="menuitem" @click="selectAccountAction('change-profile')">
            <UserRoundPen :size="14" aria-hidden="true" />Change profile
          </button>
          <div class="studio-menu-divider"></div>
          <button type="button" class="studio-sign-out" role="menuitem" @click="selectAccountAction('sign-out')">
            <LogOut :size="14" aria-hidden="true" />Sign out
          </button>
        </div>
      </div>
    </nav>
  </header>
</template>

<style scoped>
.studio-header {
  position: relative;
  z-index: 20;
  display: flex;
  min-height: 54px;
  flex: 0 0 54px;
  align-items: center;
  gap: 20px;
  padding: 0 18px;
  border-bottom: 1px solid #232530;
  background: #111217;
  color: #e8e8ec;
  font-size: 11px;
}

.studio-brand {
  display: inline-flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 9px;
  color: #f4f4f5;
  font-size: 13px;
  font-weight: 700;
  text-decoration: none;
}

.studio-brand img {
  width: 30px;
  height: 30px;
  border-radius: 8px;
}

.studio-tool-nav,
.studio-header-actions {
  display: flex;
  height: 100%;
  align-items: center;
  gap: 6px;
}

.studio-nav-button,
.studio-community-link {
  display: inline-flex;
  min-height: 32px;
  align-items: center;
  gap: 7px;
  padding: 0 10px;
  border: 1px solid transparent;
  border-radius: 6px;
  background: transparent;
  color: #a7a9b5;
  font: inherit;
  text-decoration: none;
  cursor: pointer;
}

.studio-nav-button:hover,
.studio-nav-button.active,
.studio-community-link:hover {
  border-color: #343944;
  background: #1b1d27;
  color: #f4f4f5;
}

.studio-dropdown,
.studio-account {
  position: relative;
}

.studio-dropdown-menu {
  position: absolute;
  z-index: 30;
  top: calc(100% + 7px);
  left: 0;
  width: 190px;
  padding: 5px;
  border: 1px solid #323648;
  border-radius: 8px;
  background: #181a23;
  box-shadow: 0 12px 30px #0008;
}

.studio-dropdown-menu button {
  display: flex;
  width: 100%;
  min-height: 30px;
  align-items: center;
  gap: 7px;
  padding: 0 8px;
  border: 0;
  border-radius: 5px;
  background: transparent;
  color: #e8e8ec;
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.studio-dropdown-menu button:hover,
.studio-dropdown-menu button.selected {
  background: #292b38;
}

.studio-header-spacer {
  flex: 1;
}

.studio-header-actions {
  gap: 10px;
}

.studio-account-trigger {
  display: inline-flex;
  min-height: 34px;
  align-items: center;
  gap: 7px;
  padding: 2px 6px 2px 3px;
  border: 1px solid transparent;
  border-radius: 7px;
  background: transparent;
  color: #e8e8ec;
  font: inherit;
  cursor: pointer;
}

.studio-account-trigger:hover,
.studio-account-trigger[aria-expanded="true"] {
  border-color: #343944;
  background: #1b1d27;
}

.studio-avatar {
  display: grid;
  width: 25px;
  height: 25px;
  place-items: center;
  border-radius: 50%;
  background: #352c4d;
  color: #d7caff;
  font-weight: 700;
}

.studio-account-name {
  max-width: 130px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.studio-account-menu {
  right: 0;
  left: auto;
  width: 220px;
}

.studio-account-details {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 3px;
  padding: 8px;
  border-bottom: 1px solid #232530;
}

.studio-account-details strong,
.studio-account-details small {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.studio-account-details small {
  color: #8e92a4;
  font-size: 10px;
}

.studio-menu-divider {
  height: 1px;
  margin: 4px 3px;
  background: #232530;
}

.studio-dropdown-menu button.studio-sign-out {
  color: #ff9a9a;
}

@media (max-width: 620px) {
  .studio-header {
    gap: 8px;
    padding: 0 9px;
  }

  .studio-brand span,
  .studio-account-name {
    display: none;
  }

  .studio-nav-button,
  .studio-community-link {
    gap: 5px;
    padding: 0 7px;
  }
}
</style>
