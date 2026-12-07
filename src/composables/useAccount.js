import { ref } from "vue";
import {
  beginDashboardSignIn,
  signOutDashboard,
  updateDashboardUserName,
} from "../lib/dashboardSession.js";

const maxProfileNameLength = 100;

export function useAccount({
  profileName,
  profileEmail,
  profileError,
  profileDialogOpen,
  settingsDialogOpen,
  user,
  router,
  notify,
}) {
  const savingProfile = ref(false);

  function signIn() {
    beginDashboardSignIn("login", router.currentRoute.value.fullPath || "/dashboard");
  }

  async function signOut() {
    try {
      await signOutDashboard();
    } catch (error) {
      notify(`Signed out locally, but server sign-out failed: ${error.message}`);
    }
    user.value = null;
    await router.push({ name: "login" });
  }

  function openProfileEditor() {
    if (!user.value) return;
    settingsDialogOpen.value = false;
    profileName.value = user.value.name;
    profileEmail.value = user.value.email;
    profileError.value = "";
    profileDialogOpen.value = true;
  }

  function closeProfileEditor() {
    profileDialogOpen.value = false;
    profileError.value = "";
  }

  function closeSettingsDialog() {
    settingsDialogOpen.value = false;
  }

  async function saveProfile() {
    const name = profileName.value.trim();
    if (!user.value?.id || !name) {
      profileError.value = "Enter a display name.";
      return;
    }
    if (Array.from(name).length > maxProfileNameLength) {
      profileError.value = `Display names must be ${maxProfileNameLength} characters or fewer.`;
      return;
    }
    if (savingProfile.value) return;

    savingProfile.value = true;
    try {
      user.value = await updateDashboardUserName(name);
      closeProfileEditor();
      notify("Your account display name was updated.");
    } catch (error) {
      profileError.value = `Couldn't update profile: ${error.message}`;
    } finally {
      savingProfile.value = false;
    }
  }

  function showAppSettings() {
    settingsDialogOpen.value = true;
  }

  return {
    signIn,
    signOut,
    openProfileEditor,
    closeProfileEditor,
    closeSettingsDialog,
    saveProfile,
    savingProfile,
    showAppSettings,
  };
}
