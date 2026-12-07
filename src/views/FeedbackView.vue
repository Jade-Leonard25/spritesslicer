<script setup>
import { onMounted, ref } from "vue";
import { ArrowLeft, Bug, Grid2X2, Mail, MessageSquare, Send, UserRound, Users } from "@lucide/vue";
import { useRoute, useRouter } from "vue-router";
import Button from "../components/ui/Button.vue";
import {
  beginDashboardSignIn,
  getDashboardAccessToken,
  getDashboardSession,
  getProcessApiUrl,
} from "../lib/dashboardSession.js";

const router = useRouter();
const route = useRoute();
const apiUrl = getProcessApiUrl();
const user = ref(null);
const validProblemTypes = new Set(["bug", "crash", "account", "question", "idea", "other"]);
const requestedProblemType = route.query.type;
const problemType = ref(
  typeof requestedProblemType === "string" && validProblemTypes.has(requestedProblemType)
    ? requestedProblemType
    : "bug",
);
const complaint = ref("");
const loading = ref(true);
const sending = ref(false);
const error = ref("");

onMounted(async () => {
  try {
    user.value = await getDashboardSession();
    if (!user.value) beginDashboardSignIn("login", "/feedback");
  } catch (sessionError) {
    error.value = sessionError instanceof Error ? sessionError.message : "Could not verify your account.";
  } finally {
    loading.value = false;
  }
});

async function submitFeedback() {
  const token = getDashboardAccessToken();
  if (!token) {
    try {
      beginDashboardSignIn("login", "/feedback");
    } catch (signInError) {
      error.value = signInError instanceof Error ? signInError.message : "Could not open sign-in.";
    }
    return;
  }

  sending.value = true;
  error.value = "";
  try {
    const response = await fetch(`${apiUrl}/feedback`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      credentials: "include",
      body: JSON.stringify({
        username: user.value.username || user.value.name,
        email: user.value.email,
        problem_type: problemType.value,
        complaint: complaint.value,
      }),
      cache: "no-store",
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(
        typeof result.error === "string"
          ? result.error
          : `Could not send your report (${response.status}).`,
      );
    }
    if (typeof result.id !== "string") {
      throw new Error("The server did not return the new report ID.");
    }
    await router.push({ name: "community", query: { post: result.id } });
  } catch (submitError) {
    error.value = submitError instanceof Error ? submitError.message : "Could not send your report.";
  } finally {
    sending.value = false;
  }
}
</script>

<template>
  <main class="feedback-page">
    <header class="feedback-page-header">
      <RouterLink class="brand" to="/dashboard">FrameSlice</RouterLink>
      <nav aria-label="Dashboard navigation">
        <RouterLink to="/community"><Users :size="14" aria-hidden="true" />Community</RouterLink>
        <RouterLink to="/dashboard"><Grid2X2 :size="14" aria-hidden="true" />Dashboard</RouterLink>
      </nav>
    </header>

    <section class="feedback-card">
      <RouterLink class="back-link" to="/community"><ArrowLeft :size="14" aria-hidden="true" />Community support</RouterLink>
      <p class="eyebrow"><MessageSquare :size="13" aria-hidden="true" /> FEEDBACK & SUPPORT</p>
      <h1><Bug :size="24" aria-hidden="true" />Report a problem</h1>
      <p class="intro">Share a problem or question with the FrameSlice community. Your email stays private.</p>

      <p v-if="loading" class="page-state">Verifying your account…</p>
      <form v-else-if="user" class="feedback-form" @submit.prevent="submitFeedback">
        <label>
          <span class="feedback-label"><UserRound :size="13" aria-hidden="true" />Username</span>
          <input :value="user.username || user.name" type="text" autocomplete="username" readonly />
        </label>
        <label>
          <span class="feedback-label"><Mail :size="13" aria-hidden="true" />Email</span>
          <input :value="user.email" type="email" autocomplete="email" readonly />
        </label>
        <label>
          Problem type
          <select v-model="problemType">
            <option value="bug">Bug or error</option>
            <option value="crash">App crash</option>
            <option value="account">Account issue</option>
            <option value="question">Question</option>
            <option value="idea">Idea or suggestion</option>
            <option value="other">Other</option>
          </select>
        </label>
        <label>
          Describe the problem
          <textarea
            v-model="complaint"
            maxlength="2000"
            rows="7"
            placeholder="What happened? Include the steps to reproduce it if you can."
            required
          ></textarea>
        </label>
        <p v-if="error" class="error-message" role="alert">{{ error }}</p>
        <div class="form-actions">
          <RouterLink class="secondary-button" to="/community"><ArrowLeft :size="14" aria-hidden="true" />Cancel</RouterLink>
          <Button variant="primary" type="submit" :disabled="sending">
            <Send v-if="!sending" :size="14" aria-hidden="true" />
            {{ sending ? "Sending…" : "Submit report" }}
          </Button>
        </div>
      </form>
      <p v-else-if="error" class="error-message" role="alert">{{ error }}</p>
    </section>
  </main>
</template>

<style scoped>
.feedback-page {
  min-height: 100vh;
  padding: 22px;
  background: #101116;
  color: #f5f4f8;
  font: 14px/1.5 system-ui, sans-serif;
}

.feedback-page-header,
.feedback-page-header nav,
.form-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.feedback-page-header {
  max-width: 1000px;
  margin: 0 auto;
  padding: 6px 0 22px;
  border-bottom: 1px solid #2a2b35;
}

.feedback-page-header a,
.back-link {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: #bcb4d5;
  text-decoration: none;
}

.feedback-page-header .brand {
  color: #fff;
  font-size: 15px;
  font-weight: 700;
}

.feedback-page-header a:hover,
.back-link:hover {
  color: #ff806b;
}

.feedback-card {
  width: min(620px, 100%);
  margin: 42px auto;
  padding: 28px;
  border: 1px solid #30313b;
  border-radius: 14px;
  background: #191a22;
}

.back-link {
  font-size: 12px;
}

.eyebrow {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 28px 0 5px;
  color: #b7a0ff;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: .16em;
}

h1 {
  display: flex;
  align-items: center;
  gap: 9px;
  margin: 0;
  font-size: 28px;
  letter-spacing: -.04em;
}

.intro,
.page-state {
  color: #aaaab7;
}

.feedback-form {
  display: grid;
  gap: 15px;
  margin-top: 24px;
}

.feedback-form label {
  display: grid;
  gap: 6px;
  color: #d3d1db;
  font-size: 12px;
}
.feedback-label { display: inline-flex; align-items: center; gap: 6px; }

.feedback-form input,
.feedback-form select,
.feedback-form textarea {
  width: 100%;
  border: 1px solid #383944;
  border-radius: 7px;
  padding: 10px 11px;
  outline: none;
  background: #121319;
  color: #f3f2f7;
  font: inherit;
}

.feedback-form input[readonly] {
  color: #a4a4b1;
}

.feedback-form textarea {
  min-height: 150px;
  resize: vertical;
}

.feedback-form input:focus,
.feedback-form select:focus,
.feedback-form textarea:focus {
  border-color: #9f85ec;
}

.form-actions {
  justify-content: flex-end;
  margin-top: 2px;
}

.secondary-button {
  color: #c9c6d3;
  text-decoration: none;
}

.error-message {
  margin: 0;
  color: #ff9a91;
  font-size: 12px;
}

@media (max-width: 560px) {
  .feedback-page { padding: 16px; }
  .feedback-card { margin: 24px auto; padding: 20px; }
}
</style>
