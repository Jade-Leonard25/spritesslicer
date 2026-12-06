<script setup>
import { computed, nextTick, onMounted, ref } from "vue";
import { useRoute } from "vue-router";
import Button from "../components/ui/Button.vue";
import {
  beginDashboardSignIn,
  clearDashboardSession,
  getDashboardAccessToken,
  getDashboardSession,
} from "../lib/dashboardSession.js";

const route = useRoute();
const apiUrl = (import.meta.env.VITE_API_URL || "https://spritesslicer.onrender.com").replace(/\/+$/, "");
const user = ref(null);
const posts = ref([]);
const replies = ref([]);
const activeFilter = ref("all");
const openPostID = ref("");
const replyDraft = ref("");
const loading = ref(true);
const repliesLoading = ref(false);
const sendingReply = ref(false);
const error = ref("");
const sessionNotice = ref("");
const canInteract = computed(() => Boolean(user.value && getDashboardAccessToken()));
const technicalPosts = computed(() => posts.value.filter((post) => post.problem_type === "question"));
const visiblePosts = computed(() => {
  if (activeFilter.value === "technical") return technicalPosts.value;
  if (activeFilter.value === "reports") {
    return posts.value.filter((post) => ["bug", "crash", "account", "other"].includes(post.problem_type));
  }
  return posts.value;
});

onMounted(loadCommunity);

async function loadCommunity() {
  loading.value = true;
  error.value = "";
  try {
    try {
      user.value = await getDashboardSession();
    } catch (sessionError) {
      sessionNotice.value = "Your account could not be verified. You can still browse the community.";
      console.warn("Could not verify community session:", sessionError);
    }

    let token = getDashboardAccessToken();
    let response = await fetchPosts(token);
    if (response.status === 401 && token) {
      clearDashboardSession();
      user.value = null;
      token = null;
      response = await fetchPosts(token);
    }
    if (!response.ok) throw new Error(`Could not load community posts (${response.status}).`);

    const result = await response.json();
    if (!Array.isArray(result.posts)) throw new Error("The community returned an invalid post list.");
    posts.value = result.posts;
    await nextTick();
    if (typeof route.query.post === "string") {
      document.getElementById(`post-${route.query.post}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  } catch (loadError) {
    error.value = loadError instanceof Error ? loadError.message : "Could not load community posts.";
  } finally {
    loading.value = false;
  }
}

function fetchPosts(token) {
  const headers = token ? { Authorization: `Bearer ${token}` } : {};
  return fetch(`${apiUrl}/api/community/posts`, { headers, cache: "no-store" });
}

function signIn() {
  beginDashboardSignIn("login", "/community");
}

async function showTechnicalPost(post) {
  activeFilter.value = "technical";
  await nextTick();
  document.getElementById(`post-${post.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
}

async function toggleLike(post) {
  const token = getDashboardAccessToken();
  if (!token) {
    signIn();
    return;
  }
  error.value = "";
  try {
    const response = await fetch(`${apiUrl}/api/community/posts/${post.id}/likes`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || `Could not update like (${response.status}).`);
    post.likes = result.likes;
    post.liked_by_me = result.liked;
  } catch (likeError) {
    error.value = likeError instanceof Error ? likeError.message : "Could not update like.";
  }
}

async function toggleReplies(post) {
  if (openPostID.value === post.id) {
    openPostID.value = "";
    replies.value = [];
    return;
  }
  openPostID.value = post.id;
  replies.value = [];
  repliesLoading.value = true;
  error.value = "";
  try {
    const response = await fetch(`${apiUrl}/api/community/posts/${post.id}/replies`, { cache: "no-store" });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || `Could not load replies (${response.status}).`);
    if (!Array.isArray(result.replies)) throw new Error("The community returned invalid replies.");
    replies.value = result.replies;
  } catch (replyError) {
    error.value = replyError instanceof Error ? replyError.message : "Could not load replies.";
  } finally {
    repliesLoading.value = false;
  }
}

async function sendReply(post) {
  const token = getDashboardAccessToken();
  if (!token) {
    signIn();
    return;
  }
  const message = replyDraft.value.trim();
  if (!message) return;

  sendingReply.value = true;
  error.value = "";
  try {
    const response = await fetch(`${apiUrl}/api/community/posts/${post.id}/replies`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ message }),
      cache: "no-store",
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || `Could not send reply (${response.status}).`);
    if (!result.reply || typeof result.reply.id !== "string") {
      throw new Error("The community returned an invalid reply.");
    }
    replies.value.push(result.reply);
    post.replies += 1;
    replyDraft.value = "";
  } catch (replyError) {
    error.value = replyError instanceof Error ? replyError.message : "Could not send reply.";
  } finally {
    sendingReply.value = false;
  }
}

function formatDate(value) {
  return new Date(value).toLocaleString();
}

function typeLabel(value) {
  return {
    bug: "Bug or error",
    crash: "App crash",
    account: "Account issue",
    question: "Question",
    idea: "Idea",
    other: "Other",
  }[value] ?? "Feedback";
}
</script>

<template>
  <main class="community-page">
    <header class="community-header">
      <RouterLink class="brand" to="/studio/slicer">FrameSlice</RouterLink>
      <nav aria-label="Dashboard navigation">
        <RouterLink to="/studio/slicer">Dashboard</RouterLink>
        <RouterLink class="active-link" to="/community">Community</RouterLink>
        <RouterLink class="report-link" to="/feedback">Report a problem</RouterLink>
      </nav>
    </header>

    <section class="community-layout">
      <div class="community-heading">
        <div>
          <p class="eyebrow">FRAMESLICE COMMUNITY</p>
          <h1>Community support</h1>
          <p>Share problems and ideas, like posts, and help each other find answers.</p>
        </div>
        <RouterLink class="new-report" to="/feedback">＋ New report</RouterLink>
      </div>

      <p v-if="sessionNotice" class="session-notice">{{ sessionNotice }}</p>
      <p v-if="error" class="community-error" role="alert">{{ error }}</p>

      <div class="community-columns">
        <div class="feed-column">
          <div class="feed-filters" aria-label="Filter community posts">
            <button type="button" :class="{ selected: activeFilter === 'all' }" @click="activeFilter = 'all'">All posts</button>
            <button type="button" :class="{ selected: activeFilter === 'technical' }" @click="activeFilter = 'technical'">Technical</button>
            <button type="button" :class="{ selected: activeFilter === 'reports' }" @click="activeFilter = 'reports'">Reports</button>
          </div>

          <p v-if="loading" class="community-state">Loading community posts…</p>
          <p v-else-if="!posts.length" class="community-state empty-feed">
            No posts yet. Be the first to <RouterLink to="/feedback">share an idea or problem</RouterLink>.
          </p>
          <p v-else-if="!visiblePosts.length" class="community-state empty-feed">
            No posts in this category yet. You can <RouterLink :to="{ name: 'feedback', query: { type: activeFilter === 'technical' ? 'question' : 'bug' } }">start the conversation</RouterLink>.
          </p>

          <div v-else class="post-list">
            <article
              v-for="post in visiblePosts"
              :id="`post-${post.id}`"
              :key="post.id"
              class="community-post"
              :class="{ highlighted: route.query.post === post.id }"
            >
              <header class="post-header">
                <span class="avatar">{{ (post.username || "?").slice(0, 1).toUpperCase() }}</span>
                <div class="post-author">
                  <strong>{{ post.username }}</strong>
                  <time :datetime="post.created_at">{{ formatDate(post.created_at) }}</time>
                </div>
                <span class="problem-type">{{ typeLabel(post.problem_type) }}</span>
              </header>
              <p class="post-message">{{ post.complaint }}</p>
              <footer class="post-actions">
                <button type="button" :class="{ liked: post.liked_by_me }" @click="toggleLike(post)">
                  ♥ {{ post.likes }} <span>{{ post.liked_by_me ? "Liked" : "Like" }}</span>
                </button>
                <button type="button" @click="toggleReplies(post)">
                  ◯ {{ post.replies }} <span>{{ post.replies === 1 ? "Reply" : "Replies" }}</span>
                </button>
                <span v-if="!canInteract" class="sign-in-hint">Sign in to like or reply</span>
              </footer>

              <section v-if="openPostID === post.id" class="reply-section">
                <p v-if="repliesLoading" class="community-state">Loading replies…</p>
                <div v-else-if="replies.length" class="reply-list">
                  <article v-for="reply in replies" :key="reply.id" class="reply-item">
                    <strong>{{ reply.username }}</strong>
                    <time :datetime="reply.created_at">{{ formatDate(reply.created_at) }}</time>
                    <p>{{ reply.message }}</p>
                  </article>
                </div>
                <p v-else class="community-state">No replies yet.</p>
                <form v-if="canInteract" class="reply-form" @submit.prevent="sendReply(post)">
                  <textarea v-model="replyDraft" maxlength="2000" rows="2" placeholder="Write a helpful reply…" required></textarea>
                  <Button variant="primary" type="submit" :disabled="sendingReply || !replyDraft.trim()">
                    {{ sendingReply ? "Sending…" : "Reply" }}
                  </Button>
                </form>
                <button v-else type="button" class="signin-button" @click="signIn">Sign in to reply</button>
              </section>
            </article>
          </div>
        </div>

        <aside class="community-sidebar" aria-label="Community actions">
          <section class="sidebar-card action-card">
            <span class="sidebar-icon report-icon">!</span>
            <p class="sidebar-eyebrow">NEED HELP?</p>
            <h2>Report a problem</h2>
            <p>Tell the community what went wrong and get help from other creators.</p>
            <RouterLink class="sidebar-action report-action" :to="{ name: 'feedback', query: { type: 'bug' } }">Write a report <span>↗</span></RouterLink>
          </section>

          <section class="sidebar-card technical-card">
            <div class="technical-heading">
              <div>
                <p class="sidebar-eyebrow">SHARE KNOW-HOW</p>
                <h2>Technical posts</h2>
              </div>
              <span class="post-count">{{ technicalPosts.length }}</span>
            </div>
            <p class="technical-description">Ask how-to questions and discuss tools, workflows, and technical issues.</p>
            <RouterLink class="sidebar-action technical-action" :to="{ name: 'feedback', query: { type: 'question' } }">Start a technical post <span>＋</span></RouterLink>
            <div v-if="technicalPosts.length" class="technical-list">
              <button
                v-for="post in technicalPosts.slice(0, 3)"
                :key="post.id"
                type="button"
                class="technical-post-link"
                @click="showTechnicalPost(post)"
              >
                <span>{{ post.username }} · {{ formatDate(post.created_at) }}</span>
                <strong>{{ post.complaint }}</strong>
              </button>
              <button type="button" class="see-technical" @click="activeFilter = 'technical'">See all technical posts</button>
            </div>
            <p v-else class="no-technical-posts">No technical posts yet — start the first one.</p>
          </section>

          <section class="sidebar-note">
            <strong>Good community, better tools.</strong>
            <p>Keep replies kind, useful, and focused on helping other creators.</p>
          </section>
        </aside>
      </div>
    </section>
  </main>
</template>

<style scoped>
.community-page {
  min-height: 100vh;
  padding: 22px;
  background: #101116;
  color: #f5f4f8;
  font: 14px/1.5 system-ui, sans-serif;
}

.community-header,
.community-header nav,
.community-heading,
.post-header,
.post-actions,
.reply-form {
  display: flex;
  align-items: center;
}

.community-header {
  max-width: 1040px;
  justify-content: space-between;
  gap: 18px;
  margin: 0 auto;
  padding: 6px 0 18px;
  border-bottom: 1px solid #2a2b35;
}

.community-header nav { gap: 18px; }
.community-header a { color: #bcb4d5; text-decoration: none; }
.community-header a:hover, .community-header .active-link { color: #fff; }
.community-header .brand { color: #fff; font-size: 15px; font-weight: 700; }
.community-header .report-link { color: #ff8872; }

.community-layout {
  width: min(1120px, 100%);
  margin: 34px auto;
}

.community-heading {
  justify-content: space-between;
  gap: 20px;
  margin-bottom: 22px;
}

.eyebrow {
  margin: 0 0 4px;
  color: #b7a0ff;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: .16em;
}

h1 { margin: 0; font-size: 28px; letter-spacing: -.04em; }
.community-heading p:not(.eyebrow) { margin: 7px 0 0; color: #aaaab7; }
.new-report, .signin-button {
  display: inline-flex;
  min-height: 34px;
  align-items: center;
  justify-content: center;
  padding: 0 12px;
  border: 1px solid #624b96;
  border-radius: 7px;
  background: #271f38;
  color: #e2d9ff;
  text-decoration: none;
  white-space: nowrap;
}

.new-report:hover, .signin-button:hover { background: #35294b; }
.session-notice, .community-error { padding: 10px 12px; border-radius: 7px; background: #241e2a; color: #e7bfd0; font-size: 12px; }
.community-state { color: #aaaab7; font-size: 13px; }
.community-state a { color: #ff8872; }
.community-columns { display: grid; grid-template-columns: minmax(0, 1fr) 300px; align-items: start; gap: 20px; }
.feed-column { min-width: 0; }
.feed-filters { display: flex; gap: 7px; margin: 0 0 12px; padding: 4px; border: 1px solid #2c2d37; border-radius: 9px; background: #17181f; }
.feed-filters button { padding: 7px 12px; border: 0; border-radius: 6px; background: transparent; color: #a4a4b1; font: inherit; font-size: 11px; cursor: pointer; }
.feed-filters button:hover { color: #fff; }
.feed-filters button.selected { background: #2b2538; color: #e5dcff; }
.empty-feed { padding: 26px 18px; border: 1px dashed #373743; border-radius: 11px; text-align: center; }
.post-list { display: grid; gap: 12px; }

.community-post {
  padding: 17px;
  border: 1px solid #30313b;
  border-radius: 12px;
  background: #191a22;
  transition: border-color .2s, box-shadow .2s;
}

.community-post.highlighted { border-color: #b79bff; box-shadow: 0 0 0 2px #b79bff33; }
.post-header { gap: 10px; }
.avatar { display: grid; width: 34px; height: 34px; flex: 0 0 34px; place-items: center; border-radius: 50%; background: #352c4d; color: #d7caff; font-weight: 700; }
.post-author { display: grid; gap: 2px; min-width: 0; }
.post-author strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.post-author time, .reply-item time { color: #898a98; font-size: 10px; }
.problem-type { margin-left: auto; padding: 4px 8px; border: 1px solid #383443; border-radius: 999px; background: #211d2b; color: #c8b7f4; font-size: 10px; white-space: nowrap; }
.post-message { margin: 15px 0; overflow-wrap: anywhere; white-space: pre-wrap; }
.post-actions { gap: 16px; border-top: 1px solid #2a2b35; padding-top: 10px; }
.post-actions button { padding: 4px 6px; border: 0; background: transparent; color: #a9a9b5; font: inherit; font-size: 12px; cursor: pointer; }
.post-actions button:hover, .post-actions button.liked { color: #ff8f9c; }
.sign-in-hint { margin-left: auto; color: #848492; font-size: 10px; }

.reply-section { display: grid; gap: 11px; margin-top: 10px; padding: 12px 0 0 44px; border-top: 1px solid #2a2b35; }
.reply-list { display: grid; gap: 9px; }
.reply-item { padding: 9px 11px; border-radius: 8px; background: #13141a; }
.reply-item strong { margin-right: 8px; font-size: 11px; }
.reply-item p { margin: 5px 0 0; color: #d2d0da; white-space: pre-wrap; overflow-wrap: anywhere; }
.reply-form { align-items: flex-end; gap: 8px; }
.reply-form textarea { min-width: 0; flex: 1; resize: vertical; padding: 9px; border: 1px solid #383944; border-radius: 7px; outline: none; background: #121319; color: #f3f2f7; font: inherit; }
.reply-form textarea:focus { border-color: #9f85ec; }

.community-sidebar { position: sticky; top: 20px; display: grid; gap: 12px; }
.sidebar-card { padding: 17px; border: 1px solid #30313b; border-radius: 12px; background: linear-gradient(145deg, #1d1b27, #191a22 70%); }
.action-card { position: relative; overflow: hidden; }
.action-card::after { position: absolute; top: -34px; right: -28px; width: 120px; height: 120px; border-radius: 50%; background: #ff806b12; content: ""; }
.sidebar-icon { display: grid; width: 30px; height: 30px; place-items: center; border-radius: 9px; font-size: 17px; font-weight: 700; }
.report-icon { background: #38252a; color: #ff9a86; }
.sidebar-eyebrow { margin: 14px 0 4px; color: #9c91b9; font-size: 9px; font-weight: 750; letter-spacing: .15em; }
.sidebar-card h2 { margin: 0; font-size: 17px; letter-spacing: -.025em; }
.sidebar-card > p:not(.sidebar-eyebrow) { margin: 7px 0 14px; color: #a8a7b3; font-size: 11px; line-height: 1.55; }
.sidebar-action { display: flex; min-height: 34px; align-items: center; justify-content: space-between; padding: 0 10px; border: 1px solid #624b96; border-radius: 7px; color: #e2d9ff; font-size: 11px; font-weight: 650; text-decoration: none; }
.sidebar-action:hover { filter: brightness(1.15); }
.report-action { border-color: #68453f; background: #332327; color: #ffb09f; }
.technical-action { background: #282238; }
.technical-heading { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.technical-heading .sidebar-eyebrow { margin-top: 0; }
.post-count { display: grid; min-width: 25px; height: 25px; place-items: center; border-radius: 50%; background: #2c253b; color: #d7caff; font-size: 10px; font-weight: 700; }
.technical-description { margin-bottom: 12px !important; }
.technical-list { display: grid; gap: 2px; margin-top: 12px; }
.technical-post-link { display: grid; gap: 4px; padding: 9px 0; border: 0; border-bottom: 1px solid #2b2b35; background: transparent; color: inherit; text-align: left; cursor: pointer; }
.technical-post-link > span { color: #8d8c99; font-size: 9px; }
.technical-post-link strong { display: -webkit-box; overflow: hidden; color: #d4d1de; font-size: 10px; font-weight: 500; line-height: 1.45; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
.technical-post-link:hover strong { color: #fff; }
.see-technical { justify-self: start; margin-top: 7px; padding: 3px 0; border: 0; background: transparent; color: #b7a0ff; font: inherit; font-size: 10px; cursor: pointer; }
.no-technical-posts { margin: 12px 0 0 !important; color: #898895 !important; font-size: 10px !important; }
.sidebar-note { padding: 12px 14px; border-left: 2px solid #7760a8; color: #c7c3d1; }
.sidebar-note strong { font-size: 11px; }
.sidebar-note p { margin: 4px 0 0; color: #888794; font-size: 10px; line-height: 1.5; }

@media (max-width: 620px) {
  .community-page { padding: 16px; }
  .community-header nav { gap: 10px; font-size: 12px; }
  .community-heading { align-items: flex-start; flex-direction: column; }
  .sign-in-hint { display: none; }
  .reply-section { padding-left: 0; }
}

@media (max-width: 900px) {
  .community-columns { grid-template-columns: minmax(0, 1fr) 260px; gap: 12px; }
  .community-sidebar { top: 12px; }
}

@media (max-width: 720px) {
  .community-columns { grid-template-columns: 1fr; }
  .community-sidebar { position: static; grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .sidebar-note { grid-column: 1 / -1; }
}

@media (max-width: 480px) {
  .community-sidebar { grid-template-columns: 1fr; }
  .sidebar-note { grid-column: auto; }
}
</style>
