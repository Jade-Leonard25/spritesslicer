<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref } from "vue";
import {
  Bell,
  ChevronDown,
  EyeOff,
  Flag,
  Heart,
  LogOut,
  MessageCircle,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Send,
  Trash2,
  UserRound,
  Users,
  X,
} from "@lucide/vue";
import { useRoute, useRouter } from "vue-router";
import Button from "../components/ui/Button.vue";
import Dialog from "../components/ui/Dialog.vue";
import LinkifiedText from "../components/community/LinkifiedText.vue";
import ReplyThread from "../components/community/ReplyThread.vue";
import {
  beginDashboardSignIn,
  clearDashboardSession,
  getDashboardAccessToken,
  getDashboardSession,
  getProcessApiUrl,
  signOutDashboard,
} from "../lib/dashboardSession.js";

const route = useRoute();
const router = useRouter();
const apiUrl = getProcessApiUrl();
const user = ref(null);
const posts = ref([]);
const replies = ref([]);
const pendingReplyLikes = ref(new Set());
const notifications = ref([]);
const activeFilter = ref("all");
const openPostID = ref("");
const replyDraft = ref("");
const loading = ref(true);
const repliesLoading = ref(false);
const pendingLikes = ref(new Set());
const deletingPosts = ref(new Set());
const sendingReply = ref(false);
const error = ref("");
const sessionNotice = ref("");
const notificationError = ref("");
const notificationsLoading = ref(false);
const notificationsOpen = ref(false);
const accountMenuOpen = ref(false);
const postMenuID = ref("");
const hiddenPostIDs = ref(new Set());
const deletePostTarget = ref(null);
const deletePostError = ref("");
const reportPost = ref(null);
const reportReason = ref("spam");
const reportDetails = ref("");
const reportingPost = ref(false);
const addPostOpen = ref(false);
const addPostType = ref("question");
const addPostComplaint = ref("");
const addingPost = ref(false);
const addPostError = ref("");
const unreadNotificationCount = ref(0);
const portalRoot = ref(null);
const canInteract = computed(() => Boolean(user.value && getDashboardAccessToken()));
const technicalPosts = computed(() => posts.value.filter((post) => post.problem_type === "question"));
const visiblePosts = computed(() => {
  let filteredPosts = posts.value.filter(
    (post) => !post.not_interested_by_me && !hiddenPostIDs.value.has(post.id),
  );
  if (activeFilter.value === "technical") {
    filteredPosts = filteredPosts.filter((post) => post.problem_type === "question");
  }
  if (activeFilter.value === "reports") {
    filteredPosts = filteredPosts.filter((post) => ["bug", "crash", "account", "other"].includes(post.problem_type));
  }
  return filteredPosts;
});
const replyTree = computed(() => {
  const nodes = new Map(replies.value.map((reply) => [reply.id, { reply, children: [] }]));
  const roots = [];
  for (const reply of replies.value) {
    const node = nodes.get(reply.id);
    const parent = reply.parent_reply_id ? nodes.get(reply.parent_reply_id) : null;
    if (parent) parent.children.push(node);
    else roots.push(node);
  }
  return roots;
});

onMounted(() => {
  try {
    const storedHiddenPostIDs = JSON.parse(localStorage.getItem("frameslice-hidden-community-posts") || "[]");
    if (Array.isArray(storedHiddenPostIDs)) {
      hiddenPostIDs.value = new Set(storedHiddenPostIDs.filter((id) => typeof id === "string"));
    }
  } catch (storageError) {
    console.warn("Could not restore hidden community posts:", storageError);
    sessionNotice.value = "Your hidden posts could not be restored on this device.";
  }
  void loadCommunity();
  document.addEventListener("pointerdown", closePortalsOnOutside);
  document.addEventListener("keydown", closePortalsOnEscape);
});

onUnmounted(() => {
  document.removeEventListener("pointerdown", closePortalsOnOutside);
  document.removeEventListener("keydown", closePortalsOnEscape);
});

function closePortalsOnOutside(event) {
  if (!portalRoot.value?.contains(event.target)) {
    notificationsOpen.value = false;
    accountMenuOpen.value = false;
  }
  if (!event.target.closest(".post-menu-wrap")) postMenuID.value = "";
}

function closePortalsOnEscape(event) {
  if (event.key === "Escape") {
    notificationsOpen.value = false;
    accountMenuOpen.value = false;
    postMenuID.value = "";
    if (reportPost.value) closeReportDialog();
  }
}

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
    if (user.value) void loadNotifications();
    await nextTick();
    if (typeof route.query.post === "string") {
      if (!posts.value.some((post) => post.id === route.query.post)) {
        try {
          await loadPost(route.query.post);
          await nextTick();
        } catch (postError) {
          error.value = postError instanceof Error ? postError.message : "Could not load the linked post.";
        }
      }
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
  return fetch(`${apiUrl}/api/community/posts`, {
    headers,
    credentials: "include",
    cache: "no-store",
  });
}

function signIn() {
  beginDashboardSignIn("login", "/community");
}

async function loadPost(postID) {
  const token = getDashboardAccessToken();
  const response = await fetch(`${apiUrl}/api/community/posts/${encodeURIComponent(postID)}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    credentials: "include",
    cache: "no-store",
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      typeof result?.error === "string" ? result.error : `Could not load post (${response.status}).`,
    );
  }
  if (!result?.post || result.post.id !== postID) {
    throw new Error("The community returned an invalid post.");
  }
  if (!posts.value.some((post) => post.id === postID)) posts.value.unshift(result.post);
}

async function loadNotifications() {
  const token = getDashboardAccessToken();
  if (!token) {
    notifications.value = [];
    unreadNotificationCount.value = 0;
    return;
  }

  notificationsLoading.value = true;
  notificationError.value = "";
  try {
    const response = await fetch(`${apiUrl}/api/notifications`, {
      headers: { Authorization: `Bearer ${token}` },
      credentials: "include",
      cache: "no-store",
    });
    const result = await response.json().catch(() => ({}));
    if (response.status === 401) {
      clearDashboardSession();
      user.value = null;
      notifications.value = [];
      unreadNotificationCount.value = 0;
      throw new Error("Your session expired. Please sign in again.");
    }
    if (!response.ok) {
      throw new Error(
        typeof result?.error === "string" ? result.error : `Could not load notifications (${response.status}).`,
      );
    }
    if (
      !Array.isArray(result?.notifications) ||
      !Number.isInteger(result.unread_count) ||
      result.unread_count < 0
    ) {
      throw new Error("The notification response was invalid.");
    }
    notifications.value = result.notifications;
    unreadNotificationCount.value = result.unread_count;
  } catch (loadError) {
    notificationError.value = loadError instanceof Error ? loadError.message : "Could not load notifications.";
  } finally {
    notificationsLoading.value = false;
  }
}

async function toggleNotifications() {
  if (!canInteract.value) {
    signIn();
    return;
  }
  accountMenuOpen.value = false;
  notificationsOpen.value = !notificationsOpen.value;
  if (notificationsOpen.value) await loadNotifications();
}

function toggleAccountMenu() {
  notificationsOpen.value = false;
  accountMenuOpen.value = !accountMenuOpen.value;
}

function togglePostMenu(postID) {
  postMenuID.value = postMenuID.value === postID ? "" : postID;
  notificationsOpen.value = false;
  accountMenuOpen.value = false;
}

function openDeletePostDialog(post) {
  postMenuID.value = "";
  if (!post.owned_by_me) return;
  if (!canInteract.value) {
    signIn();
    return;
  }
  deletePostError.value = "";
  deletePostTarget.value = post;
}

function closeDeletePostDialog() {
  const postID = deletePostTarget.value?.id;
  if (postID && deletingPosts.value.has(postID)) return;
  deletePostTarget.value = null;
  deletePostError.value = "";
}

async function confirmDeletePost() {
  const post = deletePostTarget.value;
  if (!post || !post.owned_by_me || deletingPosts.value.has(post.id)) return;

  const token = getDashboardAccessToken();
  if (!token) {
    closeDeletePostDialog();
    signIn();
    return;
  }

  deletePostError.value = "";
  deletingPosts.value = new Set(deletingPosts.value).add(post.id);
  try {
    const response = await fetch(`${apiUrl}/api/community/posts/${encodeURIComponent(post.id)}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
      credentials: "include",
      cache: "no-store",
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(
        typeof result?.error === "string"
          ? result.error
          : `Could not delete this post (${response.status}).`,
      );
    }

    posts.value = posts.value.filter((item) => item.id !== post.id);
    if (openPostID.value === post.id) {
      openPostID.value = "";
      replies.value = [];
      replyDraft.value = "";
    }
    deletePostTarget.value = null;
    sessionNotice.value = "Your post and its replies were deleted.";
  } catch (deleteError) {
    deletePostError.value = deleteError instanceof Error ? deleteError.message : "Could not delete this post.";
  } finally {
    const pending = new Set(deletingPosts.value);
    pending.delete(post.id);
    deletingPosts.value = pending;
  }
}

async function hidePost(post) {
  postMenuID.value = "";
  const token = canInteract.value ? getDashboardAccessToken() : null;
  if (token) {
    error.value = "";
    try {
      const response = await fetch(
        `${apiUrl}/api/community/posts/${encodeURIComponent(post.id)}/not-interested`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
          credentials: "include",
          cache: "no-store",
        },
      );
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(
          typeof result?.error === "string"
            ? result.error
            : `Could not hide this post (${response.status}).`,
        );
      }
      post.not_interested_by_me = true;
      sessionNotice.value = "This post won’t appear in your community feed.";
    } catch (dismissError) {
      error.value = dismissError instanceof Error
        ? dismissError.message
        : "Could not hide this post.";
    }
    return;
  }

  const hiddenIDs = new Set(hiddenPostIDs.value);
  hiddenIDs.add(post.id);
  hiddenPostIDs.value = hiddenIDs;
  try {
    localStorage.setItem("frameslice-hidden-community-posts", JSON.stringify([...hiddenIDs]));
    sessionNotice.value = "This post will stay hidden on this device.";
  } catch (storageError) {
    console.error("Could not save hidden community posts:", storageError);
    sessionNotice.value = "This post is hidden for now, but could not be saved on this device.";
  }
}

function openReportDialog(post) {
  postMenuID.value = "";
  if (!canInteract.value) {
    signIn();
    return;
  }
  reportPost.value = post;
  reportReason.value = "spam";
  reportDetails.value = "";
}

function closeReportDialog() {
  reportPost.value = null;
  reportReason.value = "spam";
  reportDetails.value = "";
  reportingPost.value = false;
}

function openAddPostDialog() {
  if (!canInteract.value) {
    signIn();
    return;
  }
  addPostType.value = "question";
  addPostComplaint.value = "";
  addPostError.value = "";
  addPostOpen.value = true;
}

function closeAddPostDialog() {
  if (addingPost.value) return;
  addPostOpen.value = false;
  addPostError.value = "";
}

async function submitCommunityPost() {
  if (addingPost.value || !addPostComplaint.value.trim()) return;
  const token = getDashboardAccessToken();
  if (!token) {
    signIn();
    return;
  }

  addingPost.value = true;
  addPostError.value = "";
  try {
    const response = await fetch(`${apiUrl}/feedback`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      credentials: "include",
      cache: "no-store",
      body: JSON.stringify({
        problem_type: addPostType.value,
        complaint: addPostComplaint.value.trim(),
      }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(
        typeof result?.error === "string"
          ? result.error
          : `Could not publish your post (${response.status}).`,
      );
    }
    if (typeof result?.id !== "string") {
      throw new Error("The server did not return the new post ID.");
    }

    const createdPost = {
      id: result.id,
      username: user.value.username || user.value.name,
      problem_type: addPostType.value,
      complaint: addPostComplaint.value.trim(),
      created_at: new Date().toISOString(),
      likes: 0,
      replies: 0,
      liked_by_me: false,
      not_interested_by_me: false,
      owned_by_me: true,
    };
    posts.value.unshift(createdPost);
    activeFilter.value = "all";
    addPostOpen.value = false;
    addPostComplaint.value = "";
    sessionNotice.value = "Your post has been published.";
    await router.push({ name: "community", query: { post: result.id } });
    await nextTick();
    document.getElementById(`post-${result.id}`)?.scrollIntoView({
      behavior: "smooth",
      block: "center",
    });
  } catch (submitError) {
    addPostError.value = submitError instanceof Error
      ? submitError.message
      : "Could not publish your post.";
  } finally {
    addingPost.value = false;
  }
}

async function submitPostReport() {
  if (!reportPost.value || reportingPost.value) return;
  const token = getDashboardAccessToken();
  if (!token) {
    signIn();
    return;
  }

  reportingPost.value = true;
  error.value = "";
  try {
    const response = await fetch(`${apiUrl}/api/community/posts/${encodeURIComponent(reportPost.value.id)}/report`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      credentials: "include",
      cache: "no-store",
      body: JSON.stringify({ reason: reportReason.value, details: reportDetails.value }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(typeof result?.error === "string" ? result.error : `Could not report this post (${response.status}).`);
    }
    closeReportDialog();
    sessionNotice.value = "Thanks. The post report has been submitted for review.";
  } catch (reportError) {
    error.value = reportError instanceof Error ? reportError.message : "Could not report this post.";
  } finally {
    reportingPost.value = false;
  }
}

async function signOut() {
  try {
    await signOutDashboard();
    sessionNotice.value = "You are signed out. Sign in to like, reply, and receive notifications.";
  } catch (signOutError) {
    sessionNotice.value = signOutError instanceof Error
      ? `Signed out on this device, but server sign-out failed: ${signOutError.message}`
      : "Signed out on this device, but server sign-out failed.";
  }
  user.value = null;
  notifications.value = [];
  unreadNotificationCount.value = 0;
  accountMenuOpen.value = false;
}

function markNotificationRead(notification) {
  if (notification.read_at) return;
  const previousReadAt = notification.read_at;
  notification.read_at = new Date().toISOString();
  unreadNotificationCount.value = Math.max(0, unreadNotificationCount.value - 1);
  void (async () => {
    try {
      const response = await fetch(`${apiUrl}/api/notifications/${notification.id}/read`, {
        method: "POST",
        headers: { Authorization: `Bearer ${getDashboardAccessToken()}` },
        credentials: "include",
        cache: "no-store",
      });
      if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        throw new Error(
          typeof result?.error === "string"
            ? result.error
            : `Could not mark notification read (${response.status}).`,
        );
      }
    } catch (markError) {
      notification.read_at = previousReadAt;
      unreadNotificationCount.value += 1;
      notificationError.value = markError instanceof Error ? markError.message : "Could not mark notification read.";
    }
  })();
}

async function openNotification(notification) {
  notificationsOpen.value = false;
  activeFilter.value = "all";
  markNotificationRead(notification);
  try {
    if (!posts.value.some((post) => post.id === notification.post_id)) {
      await loadPost(notification.post_id);
    }
    await router.push({ name: "community", query: { post: notification.post_id } });
    await nextTick();
    document.getElementById(`post-${notification.post_id}`)?.scrollIntoView({
      behavior: "smooth",
      block: "center",
    });
  } catch (openError) {
    error.value = openError instanceof Error ? openError.message : "Could not open the post.";
  }
}

function notificationText(notification) {
  return notification.type === "like" ? "liked your post" : "replied to your post";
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
  if (pendingLikes.value.has(post.id)) return;

  const previousLiked = post.liked_by_me;
  const previousLikes = post.likes;
  post.liked_by_me = !previousLiked;
  post.likes = Math.max(0, previousLikes + (post.liked_by_me ? 1 : -1));
  pendingLikes.value = new Set(pendingLikes.value).add(post.id);
  error.value = "";
  try {
    const response = await fetch(`${apiUrl}/api/community/posts/${post.id}/likes`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      credentials: "include",
      cache: "no-store",
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(
        typeof result?.error === "string"
          ? result.error
          : `Could not update like (${response.status}).`,
      );
    }
    if (!Number.isInteger(result?.likes) || typeof result.liked !== "boolean") {
      throw new Error("The server returned an invalid like update.");
    }
    post.likes = result.likes;
    post.liked_by_me = result.liked;
  } catch (likeError) {
    post.likes = previousLikes;
    post.liked_by_me = previousLiked;
    error.value = likeError instanceof Error ? likeError.message : "Could not update like.";
  } finally {
    const remaining = new Set(pendingLikes.value);
    remaining.delete(post.id);
    pendingLikes.value = remaining;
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
    const token = getDashboardAccessToken();
    const response = await fetch(`${apiUrl}/api/community/posts/${post.id}/replies`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      credentials: "include",
      cache: "no-store",
    });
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

async function toggleReplyLike(reply) {
  const token = getDashboardAccessToken();
  if (!token) {
    signIn();
    return;
  }
  if (pendingReplyLikes.value.has(reply.id)) return;

  const previousLiked = reply.liked_by_me;
  const previousLikes = reply.likes;
  reply.liked_by_me = !previousLiked;
  reply.likes = Math.max(0, previousLikes + (reply.liked_by_me ? 1 : -1));
  pendingReplyLikes.value = new Set(pendingReplyLikes.value).add(reply.id);
  error.value = "";
  try {
    const response = await fetch(`${apiUrl}/api/community/replies/${reply.id}/likes`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      credentials: "include",
      cache: "no-store",
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(
        typeof result?.error === "string"
          ? result.error
          : `Could not update reply like (${response.status}).`,
      );
    }
    if (!Number.isInteger(result?.likes) || typeof result.liked !== "boolean") {
      throw new Error("The server returned an invalid reply-like update.");
    }
    reply.likes = result.likes;
    reply.liked_by_me = result.liked;
  } catch (likeError) {
    reply.likes = previousLikes;
    reply.liked_by_me = previousLiked;
    error.value = likeError instanceof Error ? likeError.message : "Could not update reply like.";
  } finally {
    const remaining = new Set(pendingReplyLikes.value);
    remaining.delete(reply.id);
    pendingReplyLikes.value = remaining;
  }
}

async function sendReply(post, draft = replyDraft.value, parentReplyID = "") {
  const token = getDashboardAccessToken();
  if (!token) {
    signIn();
    return false;
  }
  const message = draft.trim();
  if (!message) return false;

  sendingReply.value = true;
  error.value = "";
  try {
    const endpoint = parentReplyID
      ? `${apiUrl}/api/community/replies/${parentReplyID}/replies`
      : `${apiUrl}/api/community/posts/${post.id}/replies`;
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      credentials: "include",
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
    if (!parentReplyID) replyDraft.value = "";
    return true;
  } catch (replyError) {
    error.value = replyError instanceof Error ? replyError.message : "Could not send reply.";
    return false;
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
      <RouterLink class="brand" to="/dashboard">FrameSlice</RouterLink>
      <div class="community-header-right">
        <nav aria-label="Dashboard navigation">
          <RouterLink to="/dashboard">Dashboard</RouterLink>
          <RouterLink class="active-link" to="/community">Community</RouterLink>
          <RouterLink class="report-link" to="/feedback">Report a problem</RouterLink>
        </nav>
        <div ref="portalRoot" class="community-portal">
          <div class="portal-control">
            <button
              type="button"
              class="portal-icon-button"
              aria-label="Notifications"
              aria-haspopup="dialog"
              :aria-expanded="notificationsOpen"
              :title="canInteract ? 'Notifications' : 'Sign in to view notifications'"
              @click="toggleNotifications"
            >
              <Bell :size="17" aria-hidden="true" />
              <span v-if="unreadNotificationCount" class="notification-badge">
                {{ unreadNotificationCount > 99 ? "99+" : unreadNotificationCount }}
              </span>
            </button>
            <section
              v-if="notificationsOpen"
              class="notification-panel"
              role="dialog"
              aria-label="Notifications"
            >
              <header class="portal-panel-header">
                <div>
                  <strong>Notifications</strong>
                  <small>{{ unreadNotificationCount }} unread</small>
                </div>
                <div class="portal-panel-actions">
                  <button
                    type="button"
                    class="portal-close"
                    aria-label="Reload notifications"
                    title="Reload notifications"
                    :disabled="notificationsLoading"
                    @click="loadNotifications"
                  >
                    <RefreshCw :size="15" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    class="portal-close"
                    aria-label="Close notifications"
                    @click="notificationsOpen = false"
                  >
                    <X :size="16" aria-hidden="true" />
                  </button>
                </div>
              </header>
              <p v-if="notificationError" class="notification-error" role="alert">{{ notificationError }}</p>
              <p v-if="notificationsLoading" class="notification-empty">Loading notifications…</p>
              <div v-else-if="notifications.length" class="notification-list">
                <button
                  v-for="notification in notifications"
                  :key="notification.id"
                  type="button"
                  class="notification-item"
                  :class="{ unread: !notification.read_at }"
                  @click="openNotification(notification)"
                >
                  <span class="notification-type-icon">
                    <Heart v-if="notification.type === 'like'" :size="15" aria-hidden="true" />
                    <MessageCircle v-else :size="15" aria-hidden="true" />
                  </span>
                  <span class="notification-copy">
                    <strong>{{ notification.actor_name }} {{ notificationText(notification) }}</strong>
                    <small>{{ formatDate(notification.created_at) }}</small>
                  </span>
                  <span v-if="!notification.read_at" class="unread-indicator" aria-label="Unread"></span>
                </button>
              </div>
              <p v-else-if="!notificationsLoading && !notificationError" class="notification-empty">You’re all caught up.</p>
            </section>
          </div>

          <div class="portal-control">
            <button
              type="button"
              class="account-trigger"
              :aria-label="user ? `${user.name} account menu` : 'Sign in'"
              aria-haspopup="menu"
              :aria-expanded="accountMenuOpen"
              @click="toggleAccountMenu"
            >
              <span class="portal-avatar">
                <span v-if="user">{{ user.name.slice(0, 1).toUpperCase() }}</span>
                <UserRound v-else :size="16" aria-hidden="true" />
              </span>
              <span class="portal-account-name">{{ user ? user.name : "Sign in" }}</span>
              <ChevronDown :size="14" aria-hidden="true" />
            </button>
            <div v-if="accountMenuOpen" class="portal-account-menu" role="menu" aria-label="Account menu">
              <template v-if="user">
                <div class="portal-account-details">
                  <strong>{{ user.name }}</strong>
                  <small>{{ user.email }}</small>
                </div>
                <RouterLink class="portal-menu-item" role="menuitem" to="/dashboard" @click="accountMenuOpen = false">
                  <UserRound :size="15" aria-hidden="true" />Open studio
                </RouterLink>
                <RouterLink class="portal-menu-item" role="menuitem" to="/profile" @click="accountMenuOpen = false">
                  <UserRound :size="15" aria-hidden="true" />Edit profile
                </RouterLink>
                <button type="button" class="portal-menu-item" role="menuitem" @click="signOut">
                  <LogOut :size="15" aria-hidden="true" />Sign out
                </button>
              </template>
              <template v-else>
                <RouterLink class="portal-menu-item" role="menuitem" to="/login" @click="accountMenuOpen = false">
                  <UserRound :size="15" aria-hidden="true" />Sign in
                </RouterLink>
                <RouterLink class="portal-menu-item" role="menuitem" to="/register" @click="accountMenuOpen = false">
                  Create account
                </RouterLink>
              </template>
            </div>
          </div>
        </div>
      </div>
    </header>

    <section class="community-layout">
      <div class="community-heading">
        <div>
          <p class="eyebrow">FRAMESLICE COMMUNITY</p>
          <h1><Users :size="24" aria-hidden="true" />Community support</h1>
          <p>Share problems and ideas, like posts, and help each other find answers.</p>
        </div>
        <Button class="new-report" variant="primary" type="button" @click="openAddPostDialog">
          <Plus :size="15" aria-hidden="true" />Add post
        </Button>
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
                <div class="post-menu-wrap">
                  <button
                    type="button"
                    class="post-menu-button"
                    :aria-expanded="postMenuID === post.id"
                    aria-haspopup="menu"
                    :aria-label="`More options for ${post.username}'s post`"
                    @click="togglePostMenu(post.id)"
                  ><MoreHorizontal :size="17" aria-hidden="true" /></button>
                  <div v-if="postMenuID === post.id" class="post-menu" role="menu">
                    <button type="button" role="menuitem" @click="openReportDialog(post)"><Flag :size="14" aria-hidden="true" />Report this post</button>
                    <button type="button" role="menuitem" @click="hidePost(post)"><EyeOff :size="14" aria-hidden="true" />I’m not interested</button>
                    <button
                      v-if="post.owned_by_me"
                      type="button"
                      role="menuitem"
                      :disabled="deletingPosts.has(post.id)"
                      @click="openDeletePostDialog(post)"
                    ><Trash2 :size="14" aria-hidden="true" />{{ deletingPosts.has(post.id) ? "Deleting…" : "Delete post" }}</button>
                  </div>
                </div>
              </header>
              <p class="post-message"><LinkifiedText :text="post.complaint" /></p>
              <footer class="post-actions">
                <button
                  type="button"
                  :class="{ liked: post.liked_by_me }"
                  :disabled="pendingLikes.has(post.id)"
                  :aria-pressed="post.liked_by_me"
                  @click="toggleLike(post)"
                >
                  <Heart :size="14" :fill="post.liked_by_me ? 'currentColor' : 'none'" aria-hidden="true" />
                  {{ post.likes }} <span>{{ post.liked_by_me ? "Liked" : "Like" }}</span>
                </button>
                <button type="button" @click="toggleReplies(post)">
                  <MessageCircle :size="14" aria-hidden="true" />
                  {{ post.replies }} <span>{{ post.replies === 1 ? "Reply" : "Replies" }}</span>
                </button>
                <span v-if="!canInteract" class="sign-in-hint">Sign in to like or reply</span>
              </footer>

              <section v-if="openPostID === post.id" class="reply-section">
                <p v-if="repliesLoading" class="community-state">Loading replies…</p>
                <div v-else-if="replies.length" class="reply-list">
                  <ReplyThread
                    v-for="reply in replyTree"
                    :key="reply.reply.id"
                    :node="reply"
                    :post="post"
                    :can-interact="canInteract"
                    :pending-likes="pendingReplyLikes"
                    :sending-reply="sendingReply"
                    :on-toggle-like="toggleReplyLike"
                    :on-send-reply="sendReply"
                    :on-sign-in="signIn"
                  />
                </div>
                <p v-else class="community-state">No replies yet.</p>
                <form v-if="canInteract" class="reply-form" @submit.prevent="sendReply(post)">
                  <textarea v-model="replyDraft" maxlength="2000" rows="2" placeholder="Write a helpful reply…" required></textarea>
                  <Button variant="primary" type="submit" :disabled="sendingReply || !replyDraft.trim()">
                    <Send v-if="!sendingReply" :size="14" aria-hidden="true" />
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
            <RouterLink class="sidebar-action report-action" :to="{ name: 'feedback', query: { type: 'bug' } }"><Flag :size="14" aria-hidden="true" />Write a report</RouterLink>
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

    <Dialog
      :open="addPostOpen"
      label="Add a community post"
      size="sm"
      backdrop-class="community-add-backdrop"
      panel-class="community-add-dialog"
      @close="closeAddPostDialog"
    >
      <header class="add-post-header">
        <div>
          <p class="eyebrow">FRAMESLICE COMMUNITY</p>
          <h2>Create a post</h2>
        </div>
        <button
          type="button"
          class="report-modal-close"
          aria-label="Close dialog"
          :disabled="addingPost"
          @click="closeAddPostDialog"
        ><X :size="15" aria-hidden="true" /></button>
      </header>
      <form class="add-post-form" @submit.prevent="submitCommunityPost">
        <label>
          Post type
          <select v-model="addPostType" required>
            <option value="bug">Bug or error</option>
            <option value="crash">App crash</option>
            <option value="account">Account issue</option>
            <option value="question">Question</option>
            <option value="idea">Idea or suggestion</option>
            <option value="other">Other</option>
          </select>
        </label>
        <label>
          Your post
          <textarea
            v-model="addPostComplaint"
            maxlength="2000"
            rows="6"
            placeholder="Share a question, problem, or idea with the community."
            required
          ></textarea>
        </label>
        <p v-if="addPostError" class="add-post-error" role="alert">{{ addPostError }}</p>
        <div class="report-modal-actions">
          <button
            type="button"
            class="report-cancel"
            :disabled="addingPost"
            @click="closeAddPostDialog"
          >Cancel</button>
          <Button variant="primary" type="submit" :disabled="addingPost || !addPostComplaint.trim()">
            {{ addingPost ? "Publishing…" : "Publish post" }}
          </Button>
        </div>
      </form>
    </Dialog>

    <Dialog
      :open="Boolean(deletePostTarget)"
      label="Delete community post"
      size="sm"
      backdrop-class="community-add-backdrop"
      panel-class="community-add-dialog"
      @close="closeDeletePostDialog"
    >
      <header class="add-post-header">
        <div>
          <p class="eyebrow">COMMUNITY POST</p>
          <h2>Delete your post?</h2>
        </div>
        <button
          type="button"
          class="report-modal-close"
          aria-label="Close dialog"
          :disabled="Boolean(deletePostTarget && deletingPosts.has(deletePostTarget.id))"
          @click="closeDeletePostDialog"
        ><X :size="15" aria-hidden="true" /></button>
      </header>
      <p class="delete-post-copy">This permanently deletes the post and its replies. This action can’t be undone.</p>
      <p v-if="deletePostError" class="add-post-error" role="alert">{{ deletePostError }}</p>
      <div class="report-modal-actions">
        <button
          type="button"
          class="report-cancel"
          :disabled="Boolean(deletePostTarget && deletingPosts.has(deletePostTarget.id))"
          @click="closeDeletePostDialog"
        >Cancel</button>
        <Button
          variant="destructive"
          type="button"
          :disabled="Boolean(deletePostTarget && deletingPosts.has(deletePostTarget.id))"
          @click="confirmDeletePost"
        >
          {{ deletePostTarget && deletingPosts.has(deletePostTarget.id) ? "Deleting…" : "Delete post" }}
        </Button>
      </div>
    </Dialog>

    <div v-if="reportPost" class="report-modal-backdrop" role="presentation" @mousedown.self="closeReportDialog">
      <section class="report-modal" role="dialog" aria-modal="true" aria-labelledby="report-post-title">
        <header>
          <div>
            <p class="eyebrow">COMMUNITY SAFETY</p>
            <h2 id="report-post-title">Report this post</h2>
          </div>
          <button type="button" class="report-modal-close" aria-label="Close report dialog" @click="closeReportDialog"><X :size="15" aria-hidden="true" /></button>
        </header>
        <p class="report-post-preview">{{ reportPost.complaint }}</p>
        <form @submit.prevent="submitPostReport">
          <label>
            Reason
            <select v-model="reportReason" required>
              <option value="spam">Spam or promotion</option>
              <option value="harassment">Harassment or bullying</option>
              <option value="inappropriate">Inappropriate content</option>
              <option value="misinformation">Misinformation</option>
              <option value="other">Other</option>
            </select>
          </label>
          <label>
            Details <span>(optional)</span>
            <textarea v-model="reportDetails" maxlength="1000" rows="4" placeholder="Tell us what is wrong with this post."></textarea>
          </label>
          <div class="report-modal-actions">
            <button type="button" class="report-cancel" @click="closeReportDialog">Cancel</button>
            <Button variant="primary" type="submit" :disabled="reportingPost">
              {{ reportingPost ? "Submitting…" : "Submit report" }}
            </Button>
          </div>
        </form>
      </section>
    </div>
    <footer class="community-footer" aria-label="Legal information">
      <RouterLink to="/privacy-policy">Privacy Policy</RouterLink>
      <RouterLink to="/terms-of-service">Terms of Service</RouterLink>
    </footer>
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

.community-footer { display: flex; justify-content: center; gap: 18px; padding: 26px 8px 8px; font-size: 11px; }
.community-footer a { color: #8d8e9c; text-decoration: none; }
.community-footer a:hover { color: #e2d9ff; }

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

.community-header-right { display: flex; align-items: center; gap: 17px; }
.community-header nav { gap: 18px; }
.community-header a { color: #bcb4d5; text-decoration: none; }
.community-header a:hover, .community-header .active-link { color: #fff; }
.community-header .brand { color: #fff; font-size: 15px; font-weight: 700; }
.community-header .report-link { color: #ff8872; }
.community-portal { display: flex; align-items: center; gap: 8px; }
.portal-control { position: relative; }
.portal-icon-button,
.account-trigger {
  display: inline-flex;
  min-height: 36px;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 0 9px;
  border: 1px solid #30313b;
  border-radius: 8px;
  background: #191a22;
  color: #d3cede;
  font: inherit;
  font-size: 11px;
  cursor: pointer;
}
.portal-icon-button { position: relative; width: 36px; padding: 0; }
.portal-icon-button:hover, .account-trigger:hover, .account-trigger[aria-expanded="true"] { border-color: #51416f; background: #211d2b; color: #fff; }
.notification-badge { position: absolute; top: -5px; right: -5px; min-width: 17px; height: 17px; padding: 0 4px; border: 2px solid #101116; border-radius: 999px; background: #ff806b; color: #21151a; font-size: 8px; font-weight: 800; line-height: 13px; }
.portal-avatar { display: grid; width: 23px; height: 23px; flex: 0 0 23px; place-items: center; border-radius: 50%; background: #382e50; color: #dfd4ff; font-size: 10px; font-weight: 750; }
.portal-account-name { max-width: 110px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.notification-panel,
.portal-account-menu {
  position: absolute;
  z-index: 50;
  top: calc(100% + 9px);
  right: 0;
  width: min(340px, calc(100vw - 32px));
  overflow: hidden;
  border: 1px solid #393a46;
  border-radius: 11px;
  background: #191a22;
  box-shadow: 0 16px 42px #0009;
}
.portal-panel-header { display: flex; align-items: center; justify-content: space-between; padding: 13px 14px; border-bottom: 1px solid #2c2d37; }
.portal-panel-header div { display: grid; gap: 2px; }
.portal-panel-header strong { font-size: 12px; }
.portal-panel-header small, .notification-copy small { color: #898a98; font-size: 9px; }
.portal-panel-actions { display: flex; align-items: center; gap: 3px; }
.portal-close { display: grid; width: 27px; height: 27px; place-items: center; border: 0; border-radius: 6px; background: transparent; color: #a9a9b5; cursor: pointer; }
.portal-close:hover { background: #292a35; color: #fff; }
.portal-close:disabled { opacity: .5; cursor: wait; }
.notification-list { max-height: 360px; overflow: auto; }
.notification-item { display: grid; width: 100%; grid-template-columns: 30px minmax(0, 1fr) 7px; align-items: center; gap: 9px; padding: 11px 13px; border: 0; border-bottom: 1px solid #292a34; background: transparent; color: #d6d4dd; text-align: left; cursor: pointer; }
.notification-item:hover, .notification-item.unread { background: #211e2c; }
.notification-type-icon { display: grid; width: 29px; height: 29px; place-items: center; border-radius: 8px; background: #30243c; color: #cfb8ff; }
.notification-copy { display: grid; min-width: 0; gap: 4px; }
.notification-copy strong { overflow: hidden; font-size: 10px; font-weight: 600; text-overflow: ellipsis; white-space: nowrap; }
.unread-indicator { width: 7px; height: 7px; border-radius: 50%; background: #aa8cff; }
.notification-empty { margin: 0; padding: 22px 14px; color: #9393a0; font-size: 10px; text-align: center; }
.notification-error { margin: 9px 12px 0; color: #ff9a9a; font-size: 10px; }
.portal-account-menu { width: 225px; padding: 5px; }
.portal-account-details { display: grid; gap: 4px; padding: 10px 9px; border-bottom: 1px solid #2c2d37; }
.portal-account-details strong { overflow: hidden; font-size: 11px; text-overflow: ellipsis; white-space: nowrap; }
.portal-account-details small { overflow: hidden; color: #9293a0; font-size: 9px; text-overflow: ellipsis; white-space: nowrap; }
.portal-menu-item { display: flex; width: 100%; min-height: 34px; align-items: center; gap: 9px; padding: 0 9px; border: 0; border-radius: 6px; background: transparent; color: #d1cfda !important; font: inherit; font-size: 10px; text-align: left; text-decoration: none; cursor: pointer; }
.portal-menu-item:hover { background: #292a35; color: #fff !important; }
.portal-menu-item svg { color: #a59db7; }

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

h1 { display: flex; align-items: center; gap: 9px; margin: 0; font-size: 28px; letter-spacing: -.04em; }
.community-heading p:not(.eyebrow) { margin: 7px 0 0; color: #aaaab7; }
.community-heading :deep(.new-report) { border-color: #9c83e7; background: #b7a0ff; color: #14121b; font-weight: 650; }
.community-heading :deep(.new-report:hover) { background: #c4b4ff; }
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
.post-menu-wrap { position: relative; }
.post-menu-button { display: grid; width: 32px; height: 32px; place-items: center; border: 0; border-radius: 7px; background: transparent; color: #a9a7b4; font-size: 20px; line-height: 1; cursor: pointer; }
.post-menu-button:hover, .post-menu-button[aria-expanded="true"] { background: #292a35; color: #fff; }
.post-menu { position: absolute; z-index: 40; top: calc(100% + 6px); right: 0; width: 210px; padding: 5px; border: 1px solid #393a46; border-radius: 9px; background: #1b1c24; box-shadow: 0 14px 36px #0009; }
.post-menu button { display: flex; align-items: center; gap: 8px; width: 100%; min-height: 36px; padding: 0 9px; border: 0; border-radius: 6px; background: transparent; color: #d7d5df; font: inherit; font-size: 11px; text-align: left; cursor: pointer; }
.post-menu button:hover { background: #292a35; color: #fff; }
.post-message { margin: 15px 0; overflow-wrap: anywhere; white-space: pre-wrap; }
.post-actions { gap: 16px; border-top: 1px solid #2a2b35; padding-top: 10px; }
.post-actions button { display: inline-flex; align-items: center; gap: 5px; padding: 4px 6px; border: 0; background: transparent; color: #a9a9b5; font: inherit; font-size: 12px; cursor: pointer; }
.post-actions button:disabled { cursor: wait; opacity: .7; }
.post-actions button:hover, .post-actions button.liked { color: #ff8f9c; }
.sign-in-hint { margin-left: auto; color: #848492; font-size: 10px; }

.reply-section { display: grid; gap: 11px; margin-top: 10px; padding: 12px 0 0 44px; border-top: 1px solid #2a2b35; }
.reply-list { display: grid; gap: 9px; }
.reply-form { align-items: flex-end; gap: 8px; }
.reply-form textarea { min-width: 0; flex: 1; resize: vertical; padding: 9px; border: 1px solid #383944; border-radius: 7px; outline: none; background: #121319; color: #f3f2f7; font: inherit; }
.reply-form textarea:focus { border-color: #9f85ec; }

.report-modal-backdrop { position: fixed; z-index: 100; inset: 0; display: grid; place-items: center; padding: 20px; background: #08090dcc; }
.report-modal { width: min(480px, 100%); padding: 18px; border: 1px solid #41414d; border-radius: 12px; background: #191a22; box-shadow: 0 24px 70px #000b; }
.report-modal header { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; }
.report-modal h2 { margin: 0; font-size: 20px; }
.report-modal-close { display: grid; width: 30px; height: 30px; place-items: center; border: 0; border-radius: 7px; background: transparent; color: #aaaab7; cursor: pointer; }
.report-modal-close:hover { background: #292a35; color: #fff; }
.report-post-preview { max-height: 88px; overflow: auto; margin: 14px 0; padding: 10px; border: 1px solid #30313b; border-radius: 8px; background: #121319; color: #bbb9c5; font-size: 11px; }
.report-modal form { display: grid; gap: 12px; }
.report-modal label { display: grid; gap: 6px; color: #cfcdd8; font-size: 11px; }
.report-modal label span { color: #858593; }
.report-modal select, .report-modal textarea { width: 100%; box-sizing: border-box; border: 1px solid #3a3b47; border-radius: 7px; background: #121319; color: #f3f2f7; font: inherit; }
.report-modal select { height: 38px; padding: 0 9px; }
.report-modal textarea { resize: vertical; padding: 9px; }
.report-modal select:focus, .report-modal textarea:focus { border-color: #9f85ec; outline: none; }
.report-modal-actions { display: flex; justify-content: flex-end; gap: 8px; }
.report-cancel { min-height: 34px; padding: 0 12px; border: 1px solid #393a46; border-radius: 7px; background: transparent; color: #c6c4d0; cursor: pointer; }
.report-cancel:hover { background: #292a35; color: #fff; }
.report-cancel:disabled { cursor: wait; opacity: .6; }
.add-post-header { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; }
.add-post-header .eyebrow { margin-bottom: 5px; }
.add-post-header h2 { margin: 0; font-size: 20px; }
.add-post-form { display: grid; gap: 14px; overflow-y: auto; }
.add-post-form label { display: grid; gap: 6px; color: #cfcdd8; font-size: 11px; }
.add-post-form select, .add-post-form textarea { width: 100%; box-sizing: border-box; border: 1px solid #3a3b47; border-radius: 7px; background: #121319; color: #f3f2f7; font: inherit; }
.add-post-form select { height: 38px; padding: 0 9px; }
.add-post-form textarea { min-height: 120px; resize: vertical; padding: 9px; }
.add-post-form select:focus, .add-post-form textarea:focus { border-color: #9f85ec; outline: none; }
.add-post-error { margin: 0; color: #ff9a91; font-size: 12px; }
.delete-post-copy { margin: 0; color: #c6c4d0; font-size: 12px; line-height: 1.5; }
:deep(.community-add-dialog) { width: min(480px, calc(100vw - 32px)); height: auto; max-height: calc(100vh - 32px); padding: 18px; gap: 16px; }
:deep(.community-add-backdrop) { z-index: 110; padding: 16px; }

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
