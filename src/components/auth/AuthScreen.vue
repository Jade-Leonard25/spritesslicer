<script setup>
import appIcon from "../../assets/icon.png";
import Button from "../ui/Button.vue";

defineProps({
  mode: { type: String, required: true },
  name: { type: String, required: true },
  email: { type: String, required: true },
  password: { type: String, required: true },
  error: { type: String, default: "" },
});

const emit = defineEmits(["update:name", "update:email", "update:password", "submit", "toggle-mode"]);
</script>

<template>
  <section class="auth-screen">
    <div class="auth-card">
      <div class="auth-art">
        <div class="brand-lockup">
          <img class="brand-mark" :src="appIcon" alt="" />
          <div><strong>FrameSlice</strong><small>PIXEL ART STUDIO</small></div>
        </div>
        <div class="auth-hero">
          <span class="eyebrow">A LOCAL CREATIVE WORKSPACE</span>
          <h1>Make every pixel count.</h1>
          <p>Slice sprite sheets, craft pixel art, build layered maps, and clean transparent edges.</p>
        </div>
        <div class="pixel-art" aria-hidden="true">
          <i v-for="n in 25" :key="n" :class="`pixel p${n}`"></i>
        </div>
        <small class="local-note">● All files stay on this device · Offline friendly</small>
      </div>
      <form class="auth-form" @submit.prevent="emit('submit')">
        <span class="eyebrow purple">{{ mode === "register" ? "CREATE LOCAL ACCOUNT" : "WELCOME BACK" }}</span>
        <h2>{{ mode === "register" ? "Create your account" : "Sign in to FrameSlice" }}</h2>
        <p>Continue to your private desktop workspace.</p>
        <label v-if="mode === 'register'">Display name<input :value="name" autocomplete="name" required @input="emit('update:name', $event.target.value)" /></label>
        <label>Email address<input :value="email" type="email" autocomplete="email" required @input="emit('update:email', $event.target.value)" /></label>
        <label>Password<input :value="password" type="password" :autocomplete="mode === 'register' ? 'new-password' : 'current-password'" required @input="emit('update:password', $event.target.value)" /></label>
        <p v-if="error" class="error-text">{{ error }}</p>
        <Button class="btn primary wide" type="submit">{{ mode === "register" ? "Create account" : "Sign in" }}</Button>
        <Button class="link-button" type="button" @click="emit('toggle-mode')">
          {{ mode === "register" ? "Already have an account? Sign in" : "New to FrameSlice? Create an account" }}
        </Button>
        <small class="privacy-note">Passwords are stored as salted local hashes. No cloud account is used.</small>
      </form>
    </div>
  </section>
</template>
