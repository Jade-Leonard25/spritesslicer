<script setup>
import { ref } from "vue";
import { ArrowLeft, ArrowRight, CircleAlert, LockKeyhole, Mail, UserRound } from "@lucide/vue";
import { useRouter } from "vue-router";
import brandIcon from "../../assets/icon.png";
import { beginOAuthSignIn, submitDashboardCredentials } from "../../lib/dashboardSession.js";

const props = defineProps({
  mode: {
    type: String,
    required: true,
    validator: (value) => ["login", "register"].includes(value),
  },
});

const router = useRouter();
const name = ref("");
const email = ref("");
const password = ref("");
const error = ref("");
const busy = ref(false);
const isRegister = props.mode === "register";

async function submit() {
  if (busy.value) return;
  busy.value = true;
  error.value = "";
  try {
    await submitDashboardCredentials(
      props.mode,
      isRegister
        ? { name: name.value.trim(), email: email.value.trim(), password: password.value }
        : { email: email.value.trim(), password: password.value },
    );
    await router.push({ name: "auth-callback" });
  } catch (submitError) {
    error.value = submitError instanceof Error ? submitError.message : "Could not sign in.";
  } finally {
    busy.value = false;
  }
}

async function signInWith(provider) {
  if (busy.value) return;
  busy.value = true;
  error.value = "";
  try {
    await beginOAuthSignIn(provider);
  } catch (oauthError) {
    error.value = oauthError instanceof Error ? oauthError.message : "Could not start sign-in.";
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <main class="auth-page">
    <section class="auth-card" :aria-labelledby="`${mode}-title`">
      <RouterLink class="auth-brand" to="/community">
        <img :src="brandIcon" alt="" />
        <span>FrameSlice</span>
      </RouterLink>
      <p class="auth-eyebrow">SPRITE STUDIO COMMUNITY</p>
      <h1 :id="`${mode}-title`">{{ isRegister ? "Create your account" : "Welcome back" }}</h1>
      <p class="auth-subtitle">
        {{ isRegister ? "Join the community and start creating." : "Sign in to continue to FrameSlice." }}
      </p>

      <div class="auth-providers">
        <button type="button" class="provider-button" :disabled="busy" @click="signInWith('google')">
          <span class="google-mark" aria-hidden="true">G</span>
          Continue with Google
        </button>
        <button type="button" class="provider-button" :disabled="busy" @click="signInWith('github')">
          <svg aria-hidden="true" viewBox="0 0 24 24">
            <path fill="currentColor" d="M12 .9a11.1 11.1 0 0 0-3.51 21.63c.56.1.76-.24.76-.54v-2.08c-3.1.67-3.76-1.32-3.76-1.32-.5-1.29-1.24-1.63-1.24-1.63-1.01-.69.08-.68.08-.68 1.12.08 1.71 1.15 1.71 1.15 1 .1.75 2.45 4.93 1.75.1-.72.39-1.22.7-1.5-2.48-.28-5.09-1.24-5.09-5.52 0-1.22.44-2.22 1.15-3-.12-.28-.5-1.42.11-2.96 0 0 .94-.3 3.05 1.15a10.6 10.6 0 0 1 5.55 0c2.11-1.43 3.04-1.15 3.04-1.15.61 1.54.23 2.68.12 2.96.71.78 1.14 1.78 1.14 3.01 0 4.3-2.61 5.23-5.1 5.5.4.35.75 1.03.75 2.08v3.08c0 .3.2.65.77.54A11.1 11.1 0 0 0 12 .9Z" />
          </svg>
          Continue with GitHub
        </button>
      </div>

      <div class="auth-divider"><span>or continue with email</span></div>

      <form class="auth-form" @submit.prevent="submit">
        <label v-if="isRegister">
          <span class="auth-field-label"><UserRound :size="13" aria-hidden="true" />Name</span>
          <input v-model="name" name="name" autocomplete="name" required maxlength="100" />
        </label>
        <label>
          <span class="auth-field-label"><Mail :size="13" aria-hidden="true" />Email</span>
          <input v-model="email" name="email" type="email" autocomplete="email" required />
        </label>
        <label>
          <span class="auth-field-label"><LockKeyhole :size="13" aria-hidden="true" />Password</span>
          <input
            v-model="password"
            name="password"
            type="password"
            :autocomplete="isRegister ? 'new-password' : 'current-password'"
            :minlength="isRegister ? 8 : undefined"
            required
          />
        </label>
        <p v-if="error" class="auth-error" role="alert"><CircleAlert :size="14" aria-hidden="true" />{{ error }}</p>
        <button class="auth-submit" type="submit" :disabled="busy">
          {{ busy ? "Please wait…" : isRegister ? "Create account" : "Sign in" }}
          <ArrowRight v-if="!busy" :size="15" aria-hidden="true" />
        </button>
      </form>

      <p class="auth-switch">
        {{ isRegister ? "Already have an account?" : "New to FrameSlice?" }}
        <RouterLink :to="isRegister ? '/login' : '/register'">
          {{ isRegister ? "Sign in" : "Create an account" }}
        </RouterLink>
      </p>
      <nav class="auth-legal" aria-label="Legal pages">
        <RouterLink to="/privacy-policy">Privacy Policy</RouterLink>
        <RouterLink to="/terms-of-service">Terms of Service</RouterLink>
      </nav>
      <RouterLink class="auth-back" to="/community"><ArrowLeft :size="13" aria-hidden="true" />Back to community</RouterLink>
    </section>
  </main>
</template>

<style scoped>
.auth-page {
  display: grid;
  min-height: 100vh;
  place-items: center;
  padding: 32px 18px;
  background:
    radial-gradient(ellipse at 50% 0, #3a2c6155, transparent 55%),
    #101116;
  color: #f4f4f5;
}

.auth-card {
  width: min(100%, 410px);
  padding: 34px;
  border: 1px solid #2a2b36;
  border-radius: 16px;
  background: #171820;
  box-shadow: 0 24px 80px #0005;
}

.auth-brand {
  display: inline-flex;
  align-items: center;
  gap: 9px;
  color: inherit;
  font-size: 15px;
  font-weight: 700;
  text-decoration: none;
}

.auth-brand img { width: 30px; height: 30px; border-radius: 8px; }
.auth-eyebrow { margin: 28px 0 8px; color: #b7a3ff; font-size: 9px; font-weight: 800; letter-spacing: 1.4px; }
h1 { margin: 0; font-size: 24px; letter-spacing: -.5px; }
.auth-subtitle { margin: 8px 0 22px; color: #989aaa; font-size: 12px; }
.auth-providers, .auth-form { display: grid; gap: 10px; }
.provider-button, .auth-submit {
  display: flex;
  width: 100%;
  min-height: 42px;
  align-items: center;
  justify-content: center;
  gap: 10px;
  border: 1px solid #393b49;
  border-radius: 7px;
  background: #20212b;
  color: #f4f4f5;
  font: inherit;
  font-size: 11px;
  font-weight: 650;
  cursor: pointer;
}
.provider-button:hover:not(:disabled) { background: #292b38; }
.provider-button:disabled, .auth-submit:disabled { opacity: .55; cursor: wait; }
.provider-button svg { width: 17px; height: 17px; }
.google-mark { color: #fff; font-size: 17px; font-weight: 800; }
.auth-divider { display: flex; align-items: center; gap: 10px; margin: 20px 0; color: #747686; font-size: 9px; }
.auth-divider::before, .auth-divider::after { height: 1px; flex: 1; background: #2b2c37; content: ""; }
.auth-form label { display: grid; gap: 7px; color: #c9cad3; font-size: 10px; font-weight: 600; }
.auth-field-label { display: inline-flex; align-items: center; gap: 6px; }
.auth-form input {
  width: 100%;
  height: 39px;
  padding: 0 11px;
  border: 1px solid #353744;
  border-radius: 6px;
  background: #111219;
  color: #f4f4f5;
  font: inherit;
}
.auth-form input:focus { border-color: #9c83e7; outline: 2px solid #9c83e733; }
.auth-error { display: flex; align-items: flex-start; gap: 6px; margin: 2px 0 0; color: #ff9a9a; font-size: 10px; line-height: 1.5; }
.auth-submit { margin-top: 3px; border-color: #9c83e7; background: #a78bfa; color: #14121b; }
.auth-submit:hover:not(:disabled) { background: #b9a5ff; }
.auth-switch { margin: 20px 0 0; color: #9a9baa; font-size: 10px; text-align: center; }
.auth-switch a { margin-left: 4px; color: #c4b5fd; font-weight: 650; text-decoration: none; }
.auth-legal { display: flex; justify-content: center; gap: 16px; margin-top: 15px; font-size: 10px; }
.auth-legal a { color: #9a9baa; text-decoration: none; }
.auth-legal a:hover { color: #e2d9ff; }
.auth-back { display: flex; align-items: center; justify-content: center; gap: 5px; margin-top: 21px; color: #727584; font-size: 10px; text-align: center; text-decoration: none; }
.auth-switch a:hover, .auth-back:hover { color: #e2d9ff; }

@media (max-width: 460px) {
  .auth-card { padding: 26px 21px; }
}
</style>
