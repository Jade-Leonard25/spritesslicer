<script setup>
import { ArrowRight, CircleAlert } from "@lucide/vue";
import { useRouter } from "vue-router";

const message = sessionStorage.getItem("frameslice.dashboard-auth-error") || "Dashboard sign-in could not be verified.";
const router = useRouter();

function retry() {
  sessionStorage.removeItem("frameslice.dashboard-auth-error");
  router.push("/login");
}
</script>

<template>
  <main class="auth-redirect-error">
    <section>
      <h1><CircleAlert :size="21" aria-hidden="true" />Could not verify sign-in</h1>
      <p>{{ message }}</p>
      <button type="button" @click="retry">Return to sign in <ArrowRight :size="15" aria-hidden="true" /></button>
    </section>
  </main>
</template>

<style scoped>
.auth-redirect-error {
  display: grid;
  min-height: 100vh;
  place-items: center;
  padding: 2rem;
  background: #111116;
  color: #f5f3ff;
}

section {
  width: min(100%, 28rem);
  padding: 2rem;
  border: 1px solid #393843;
  border-radius: 1rem;
  background: #191920;
}

h1 {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  font-size: 1.25rem;
}

p {
  margin: 1rem 0 1.5rem;
  color: #aaa7b5;
  line-height: 1.5;
}

button {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 0.75rem 1rem;
  border: 0;
  border-radius: 0.5rem;
  background: #f48672;
  color: #17141c;
  font-weight: 700;
  cursor: pointer;
}
</style>
