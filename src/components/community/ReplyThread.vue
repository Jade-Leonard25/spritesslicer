<script setup>
import { ref } from "vue";
import { Heart, MessageCircle, Send, X } from "@lucide/vue";
import Button from "../ui/Button.vue";
import LinkifiedText from "./LinkifiedText.vue";

defineOptions({ name: "ReplyThread" });

const props = defineProps({
  node: { type: Object, required: true },
  post: { type: Object, required: true },
  canInteract: Boolean,
  pendingLikes: { type: Set, required: true },
  sendingReply: Boolean,
  onToggleLike: { type: Function, required: true },
  onSendReply: { type: Function, required: true },
  onSignIn: { type: Function, required: true },
});

const draft = ref("");
const replyFormOpen = ref(false);
const reply = props.node.reply;

function toggleReplyForm() {
  if (!props.canInteract) {
    props.onSignIn();
    return;
  }
  replyFormOpen.value = !replyFormOpen.value;
}

async function submitReply() {
  if (props.sendingReply || !draft.value.trim()) return;
  const sent = await props.onSendReply(props.post, draft.value, reply.id);
  if (sent) {
    draft.value = "";
    replyFormOpen.value = false;
  }
}
</script>

<template>
  <article class="reply-thread">
    <header class="reply-thread-header">
      <strong>{{ reply.username }}</strong>
      <time :datetime="reply.created_at">{{ new Date(reply.created_at).toLocaleString() }}</time>
    </header>
    <p class="reply-thread-message">
      <LinkifiedText :text="reply.message" />
    </p>
    <div class="reply-thread-actions">
      <Button
        variant="ghost"
        size="sm"
        :aria-pressed="reply.liked_by_me"
        :disabled="pendingLikes.has(reply.id)"
        @click="onToggleLike(reply)"
      >
        <Heart :size="14" :fill="reply.liked_by_me ? 'currentColor' : 'none'" />
        {{ reply.likes }} {{ reply.liked_by_me ? "Liked" : "Like" }}
      </Button>
      <Button variant="ghost" size="sm" @click="toggleReplyForm">
        <MessageCircle :size="14" />
        Reply
      </Button>
    </div>

    <form v-if="replyFormOpen" class="reply-thread-form" @submit.prevent="submitReply">
      <textarea
        v-model="draft"
        maxlength="2000"
        rows="2"
        placeholder="Write a reply…"
        required
      ></textarea>
      <div class="reply-thread-form-actions">
        <Button variant="ghost" size="sm" @click="replyFormOpen = false"><X :size="13" aria-hidden="true" />Cancel</Button>
        <Button variant="primary" size="sm" type="submit" :disabled="sendingReply || !draft.trim()">
          <Send v-if="!sendingReply" :size="13" aria-hidden="true" />
          {{ sendingReply ? "Sending…" : "Reply" }}
        </Button>
      </div>
    </form>

    <div v-if="node.children.length" class="reply-thread-children">
      <ReplyThread
        v-for="child in node.children"
        :key="child.reply.id"
        :node="child"
        :post="post"
        :can-interact="canInteract"
        :pending-likes="pendingLikes"
        :sending-reply="sendingReply"
        :on-toggle-like="onToggleLike"
        :on-send-reply="onSendReply"
        :on-sign-in="onSignIn"
      />
    </div>
  </article>
</template>

<style scoped>
.reply-thread {
  min-width: 0;
  padding: 10px 0 0;
}

.reply-thread-header {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 8px;
  color: var(--text);
  font-size: 12px;
}

.reply-thread-header time {
  color: var(--muted);
  font-size: 10px;
}

.reply-thread-message {
  margin: 6px 0;
  color: var(--text);
  font-size: 12px;
  line-height: 1.55;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}

.reply-thread-actions,
.reply-thread-form-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
}

.reply-thread-actions :deep(.ui-button) {
  min-height: 26px;
  padding: 0 6px;
  color: var(--muted);
  font-size: 10px;
}

.reply-thread-actions :deep(.ui-button:hover) {
  color: var(--text);
}

.reply-thread-form {
  display: grid;
  gap: 8px;
  margin: 8px 0 4px;
}

.reply-thread-form textarea {
  width: 100%;
  min-height: 54px;
  resize: vertical;
  border: 1px solid var(--border-strong);
  border-radius: 6px;
  padding: 8px;
  background: var(--raised);
  color: var(--text);
  font: inherit;
  font-size: 11px;
}

.reply-thread-form-actions {
  justify-content: flex-end;
}

.reply-thread-children {
  margin: 8px 0 0 12px;
  border-left: 1px solid var(--border-strong);
  padding-left: 12px;
}
</style>
