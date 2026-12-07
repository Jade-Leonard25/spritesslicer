<script setup>
import { onMounted, ref } from "vue";
import {
  ArrowLeft,
  KeyRound,
  ShieldCheck,
  UserRound,
  Users,
} from "@lucide/vue";
import Button from "../components/ui/Button.vue";
import {
  authRequest,
  readAuthResponse,
} from "../lib/authClient.js";
import {
  beginDashboardSignIn,
  getDashboardAccessToken,
  getDashboardSession,
  getProcessApiUrl,
  saveDashboardProfile,
} from "../lib/dashboardSession.js";

const user = ref(null);
const profileName = ref("");
const username = ref("");
const profile = ref(null);
const loading = ref(true);
const saving = ref(false);
const changingPassword = ref(false);
const profileError = ref("");
const passwordError = ref("");
const passwordMessage = ref("");
const currentPassword = ref("");
const newPassword = ref("");
const confirmPassword = ref("");
const passwordMinLength = 8;

onMounted(loadProfile);

async function loadProfile() {
  try {
    user.value = await getDashboardSession(true);
    if (!user.value) {
      beginDashboardSignIn("login", "/profile");
      return;
    }
    profileName.value = user.value.name;

    const response = await fetch(`${getProcessApiUrl()}/api/account/profile`, {
      headers: getDashboardAccessToken()
        ? { Authorization: `Bearer ${getDashboardAccessToken()}` }
        : {},
      credentials: "include",
      cache: "no-store",
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(typeof result.error === "string" ? result.error : `Could not load profile (${response.status}).`);
    }
    if (typeof result.hasPassword !== "boolean" || !(typeof result.username === "string" || result.username === null)) {
      throw new Error("The profile response was invalid.");
    }
    profile.value = result;
    username.value = result.username || "";
  } catch (loadError) {
    profileError.value = loadError instanceof Error ? loadError.message : "Could not load your profile.";
  } finally {
    loading.value = false;
  }
}

async function saveProfileChanges() {
  if (saving.value || !user.value) return;
  saving.value = true;
  profileError.value = "";
  try {
    user.value = await saveDashboardProfile(profileName.value, username.value);
    profile.value.username = user.value.username || username.value.trim().toLowerCase();
  } catch (saveError) {
    profileError.value = saveError instanceof Error ? saveError.message : "Could not save your profile.";
  } finally {
    saving.value = false;
  }
}

async function submitPassword() {
  if (changingPassword.value) return;
  passwordError.value = "";
  passwordMessage.value = "";
  if (newPassword.value.length < passwordMinLength || newPassword.value.length > 128) {
    passwordError.value = "Passwords must be between 8 and 128 characters.";
    return;
  }
  if (newPassword.value !== confirmPassword.value) {
    passwordError.value = "The new passwords do not match.";
    return;
  }
  if (profile.value?.hasPassword && !currentPassword.value) {
    passwordError.value = "Enter your current password.";
    return;
  }

  changingPassword.value = true;
  try {
    const endpoint = profile.value?.hasPassword ? "change-password" : "set-password";
    const payload = profile.value?.hasPassword
      ? { currentPassword: currentPassword.value, newPassword: newPassword.value }
      : { newPassword: newPassword.value };
    const response = await authRequest(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const result = await readAuthResponse(response);
    if (!response.ok) {
      throw new Error(result?.message || result?.error || `Could not update password (${response.status}).`);
    }
    profile.value.hasPassword = true;
    currentPassword.value = "";
    newPassword.value = "";
    confirmPassword.value = "";
    passwordMessage.value = "Your password was updated.";
  } catch (passwordUpdateError) {
    passwordError.value = passwordUpdateError instanceof Error
      ? passwordUpdateError.message
      : "Could not update your password.";
  } finally {
    changingPassword.value = false;
  }
}
</script>

<template>
  <main class="profile-page">
    <header class="profile-header">
      <RouterLink class="profile-brand" to="/dashboard">FrameSlice</RouterLink>
      <nav aria-label="Account navigation">
        <RouterLink to="/community"><Users :size="14" aria-hidden="true" />Community</RouterLink>
        <RouterLink to="/dashboard"><UserRound :size="14" aria-hidden="true" />Studio</RouterLink>
      </nav>
    </header>

    <section class="profile-card">
      <RouterLink class="profile-back" to="/dashboard"><ArrowLeft :size="14" aria-hidden="true" />Back to studio</RouterLink>
      <p class="profile-eyebrow"><UserRound :size="13" aria-hidden="true" /> ACCOUNT</p>
      <h1>Edit your profile</h1>
      <p class="profile-intro">Manage your account details and the username shown on your community posts.</p>

      <p v-if="loading" class="profile-state">Loading your profile…</p>
      <div v-else-if="user && profile" class="profile-content">
        <form class="profile-form" @submit.prevent="saveProfileChanges">
          <label>
            <span>Account ID</span>
            <input :value="user.id" readonly />
          </label>
          <label>
            <span>Name</span>
            <input v-model="profileName" autocomplete="name" maxlength="100" required />
          </label>
          <label>
            <span>Email address</span>
            <input :value="user.email" type="email" autocomplete="email" readonly />
            <small>Email changes require account verification and aren’t available here.</small>
          </label>
          <label>
            <span>Community username</span>
            <input v-model="username" autocomplete="username" minlength="3" maxlength="24" pattern="[A-Za-z0-9_]+" placeholder="your_username" required />
            <small>3–24 letters, numbers, or underscores. This name is shown on your posts and replies.</small>
          </label>
          <p v-if="profileError" class="profile-error" role="alert">{{ profileError }}</p>
          <Button class="profile-submit" type="submit" :disabled="saving">
            {{ saving ? "Saving…" : "Save profile" }}
          </Button>
        </form>

        <section class="password-section" aria-labelledby="password-title">
          <div class="password-heading">
            <ShieldCheck :size="18" aria-hidden="true" />
            <div>
              <h2 id="password-title">{{ profile.hasPassword ? "Change password" : "Add a password" }}</h2>
              <p>{{ profile.hasPassword ? "Confirm your current password before choosing a new one." : "Create a password so you can also sign in with email." }}</p>
            </div>
          </div>
          <form class="profile-form" @submit.prevent="submitPassword">
            <label v-if="profile.hasPassword">
              <span>Current password</span>
              <input v-model="currentPassword" type="password" autocomplete="current-password" required />
            </label>
            <label>
              <span><KeyRound :size="13" aria-hidden="true" />New password</span>
              <input v-model="newPassword" type="password" autocomplete="new-password" :minlength="passwordMinLength" maxlength="128" required />
            </label>
            <label>
              <span>Confirm new password</span>
              <input v-model="confirmPassword" type="password" autocomplete="new-password" :minlength="passwordMinLength" maxlength="128" required />
            </label>
            <p v-if="passwordError" class="profile-error" role="alert">{{ passwordError }}</p>
            <p v-if="passwordMessage" class="profile-success" role="status">{{ passwordMessage }}</p>
            <Button class="profile-submit" type="submit" :disabled="changingPassword">
              {{ changingPassword ? "Updating…" : profile.hasPassword ? "Change password" : "Add password" }}
            </Button>
          </form>
        </section>
      </div>
      <p v-else-if="profileError" class="profile-error" role="alert">{{ profileError }}</p>
      <p v-else class="profile-state">Sign in to manage your account.</p>
    </section>
  </main>
</template>

<style scoped>
.profile-page { min-height: 100vh; padding: 0 24px 48px; background: #101116; color: #f2f1f8; font-family: Inter, ui-sans-serif, system-ui, sans-serif; }
.profile-header { display: flex; max-width: 1000px; height: 66px; align-items: center; justify-content: space-between; margin: 0 auto; border-bottom: 1px solid #292a35; }
.profile-brand { color: #fff; font-size: 15px; font-weight: 800; text-decoration: none; }
.profile-header nav { display: flex; gap: 20px; }
.profile-header nav a, .profile-back { display: inline-flex; align-items: center; gap: 6px; color: #b7b5c3; font-size: 11px; text-decoration: none; }
.profile-header nav a:hover, .profile-back:hover { color: #fff; }
.profile-card { width: min(660px, 100%); margin: 34px auto 0; padding: 28px; border: 1px solid #30313d; border-radius: 14px; background: #191a22; }
.profile-back { margin-bottom: 25px; }
.profile-eyebrow { display: flex; align-items: center; gap: 6px; margin: 0 0 9px; color: #b7a3ff; font-size: 9px; font-weight: 800; letter-spacing: 1.3px; }
h1 { margin: 0; font-size: 25px; letter-spacing: -.04em; }
.profile-intro { margin: 8px 0 22px; color: #a4a4b2; font-size: 12px; line-height: 1.6; }
.profile-content { display: grid; gap: 25px; }
.profile-form { display: grid; gap: 13px; }
.profile-form label { display: grid; gap: 6px; color: #d3d2dc; font-size: 10px; font-weight: 650; }
.profile-form label > span { display: flex; align-items: center; gap: 5px; }
.profile-form input { width: 100%; min-height: 40px; padding: 0 11px; border: 1px solid #373844; border-radius: 7px; outline: none; background: #111218; color: #f3f1fa; font: inherit; font-size: 12px; }
.profile-form input:focus { border-color: #9c83e7; outline: 2px solid #9c83e733; }
.profile-form input[readonly] { color: #9293a0; }
.profile-form small { color: #858694; font-size: 9px; font-weight: 400; line-height: 1.5; }
.profile-submit { min-height: 38px; justify-content: center; border-color: #9c83e7; background: #a78bfa; color: #14121b; font-weight: 700; }
.profile-submit:hover:not(:disabled) { background: #b9a5ff; }
.profile-error { margin: 0; color: #ff9a9a; font-size: 11px; line-height: 1.5; }
.profile-success { margin: 0; color: #8fe0b0; font-size: 11px; }
.profile-state { color: #a4a4b2; font-size: 12px; }
.password-section { padding-top: 21px; border-top: 1px solid #30313d; }
.password-heading { display: flex; align-items: flex-start; gap: 10px; margin-bottom: 16px; color: #b7a3ff; }
.password-heading h2 { margin: 0; color: #f2f1f8; font-size: 14px; }
.password-heading p { margin: 5px 0 0; color: #a4a4b2; font-size: 10px; line-height: 1.5; }
@media (max-width: 560px) { .profile-page { padding: 0 14px 30px; } .profile-card { margin-top: 20px; padding: 20px 16px; } }
</style>
