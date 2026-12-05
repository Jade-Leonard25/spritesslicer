import { base64FromBytes } from "../lib/browserFiles.js";

export function useAccount({
  authMode,
  authName,
  authEmail,
  authPassword,
  authError,
  profileName,
  profileEmail,
  profileError,
  profileDialogOpen,
  settingsDialogOpen,
  user,
  router,
  notify,
}) {
  async function authenticate() {
    authError.value = "";
    const email = authEmail.value.trim().toLowerCase();
    const name = authName.value.trim();
    const password = authPassword.value;
    if (!email || !password || (authMode.value === "register" && !name)) {
      authError.value = "Complete all required fields.";
      return;
    }
    try {
      const accounts = JSON.parse(localStorage.getItem("frameslice.accounts") || "{}");
      if (authMode.value === "register") {
        if (password.length < 8) {
          authError.value = "Use a password with at least 8 characters.";
          return;
        }
        if (accounts[email]) {
          authError.value = "An account with that email already exists.";
          return;
        }
        const salt = crypto.getRandomValues(new Uint8Array(16));
        accounts[email] = {
          name,
          salt: base64FromBytes(salt),
          hash: await hashPassword(password, salt),
        };
        localStorage.setItem("frameslice.accounts", JSON.stringify(accounts));
        user.value = { email, name };
      } else {
        const account = accounts[email];
        const suppliedHash = account
          ? await hashPassword(password, Uint8Array.from(atob(account.salt), (char) => char.charCodeAt(0)))
          : "";
        if (!account || suppliedHash !== account.hash) {
          authError.value = "That email and password don't match.";
          return;
        }
        user.value = { email, name: account.name };
      }
      localStorage.setItem("frameslice.session", JSON.stringify(user.value));
      await router.push({ name: "studio", params: { workspace: "slicer" } });
      notify(`Welcome, ${user.value.name}.`);
    } catch (error) {
      authError.value = `Local sign-in failed: ${error.message}`;
    }
  }

  async function hashPassword(password, salt) {
    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(password),
      "PBKDF2",
      false,
      ["deriveBits"],
    );
    const bits = await crypto.subtle.deriveBits(
      { name: "PBKDF2", salt, iterations: 120_000, hash: "SHA-256" },
      key,
      256,
    );
    return [...new Uint8Array(bits)].map((value) => value.toString(16).padStart(2, "0")).join("");
  }

  function signOut() {
    localStorage.removeItem("frameslice.session");
    user.value = null;
    authPassword.value = "";
    router.push({ name: "login" });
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
    if (!user.value) return;
    const name = profileName.value.trim();
    const email = profileEmail.value.trim().toLowerCase();
    if (!name || !email) {
      profileError.value = "Enter a display name and email address.";
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      profileError.value = "Enter a valid email address.";
      return;
    }

    try {
      const accounts = JSON.parse(localStorage.getItem("frameslice.accounts") || "{}");
      const oldEmail = user.value.email;
      const account = accounts[oldEmail];
      if (!account) throw new Error("The local account record could not be found.");
      if (email !== oldEmail && accounts[email]) {
        profileError.value = "An account with that email already exists.";
        return;
      }

      const updatedUser = { name, email };
      const updatedAccounts = { ...accounts };
      delete updatedAccounts[oldEmail];
      updatedAccounts[email] = { ...account, name };
      localStorage.setItem("frameslice.accounts", JSON.stringify(updatedAccounts));
      localStorage.setItem("frameslice.session", JSON.stringify(updatedUser));
      user.value = updatedUser;
      closeProfileEditor();
      notify("Profile updated.");
    } catch (error) {
      profileError.value = `Couldn't update profile: ${error.message}`;
    }
  }

  function showAppSettings() {
    settingsDialogOpen.value = true;
  }

  function toggleAuthMode() {
    authError.value = "";
    router.push({ name: authMode.value === "login" ? "register" : "login" });
  }

  return {
    authenticate,
    signOut,
    openProfileEditor,
    closeProfileEditor,
    closeSettingsDialog,
    saveProfile,
    showAppSettings,
    toggleAuthMode,
  };
}
