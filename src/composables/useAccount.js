import {
  beginDashboardSignIn,
  signOutDashboard,
} from "../lib/dashboardSession.js";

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
  function signIn() {
    beginDashboardSignIn("login", router.currentRoute.value.fullPath || "/studio/slicer");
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

  function saveProfile() {
    const name = profileName.value.trim();
    if (!user.value?.id || !name) {
      profileError.value = "Enter a display name.";
      return;
    }

    try {
      const profiles = JSON.parse(localStorage.getItem("frameslice.profiles") || "{}");
      profiles[user.value.id] = { name };
      localStorage.setItem("frameslice.profiles", JSON.stringify(profiles));
      user.value = { ...user.value, name };
      closeProfileEditor();
      notify("Display name updated on this device.");
    } catch (error) {
      profileError.value = `Couldn't update profile: ${error.message}`;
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
    showAppSettings,
  };
}
