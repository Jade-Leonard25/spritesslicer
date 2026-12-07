<script setup>
import { computed } from "vue";
import { FileText, ShieldCheck } from "@lucide/vue";
import { useRoute } from "vue-router";

const route = useRoute();

const documents = {
  "privacy-policy": {
    title: "Privacy Policy",
    intro:
      "FrameSlice provides browser-based tools for creating game art, plus optional accounts and community features. This policy describes what information those features use and where it is stored.",
    sections: [
      {
        title: "Information used by FrameSlice",
        paragraphs: [
          "If you create an account, FrameSlice processes the name and email address you provide, along with authentication and session data needed to sign you in. Google or GitHub may provide account information when you choose one of those sign-in options.",
          "Community posts, comments, replies, likes, and submitted feedback are processed by the FrameSlice API. Community posts and replies are public. Your email address is not included in public community responses.",
        ],
      },
      {
        title: "Information kept on your device",
        paragraphs: [
          "Image editing and exports happen in your browser. Source images and editor projects are not uploaded by the image-editing workflows. Project files are saved where you choose; drafts, palettes, and editor preferences may be stored in your browser.",
          "Clearing browser storage can remove locally saved drafts and preferences. Export or save project files if you want to keep a copy.",
        ],
      },
      {
        title: "How information is used",
        paragraphs: [
          "Information is used to provide sign-in, account, community, notification, and feedback features; display community content; respond to reports; and maintain the security and operation of FrameSlice.",
          "The backend runs on Cloudflare Workers and stores account and community data in Cloudflare D1. If you use Google or GitHub sign-in, those providers process information under their own privacy policies.",
        ],
      },
      {
        title: "Public content, storage, and requests",
        paragraphs: [
          "Community posts and replies can be viewed publicly. Do not include private or sensitive information in public posts.",
          "Account and community information is retained as needed to provide and protect the service. To ask about your account information or make a privacy request, use the Feedback page; sign-in is required.",
        ],
      },
      {
        title: "Changes and contact",
        paragraphs: [
          "This policy may be updated as FrameSlice changes. The date below indicates the latest revision. For privacy questions, contact us through the Feedback page; sign-in is required.",
        ],
      },
    ],
  },
  "terms-of-service": {
    title: "Terms of Service",
    intro:
      "These terms cover your use of FrameSlice, including its browser-based creative tools, accounts, and community features.",
    sections: [
      {
        title: "Using FrameSlice",
        paragraphs: [
          "You may use the local editing tools without an account. An account is required for certain community and feedback features. You are responsible for keeping your sign-in credentials secure and for activity under your account.",
        ],
      },
      {
        title: "Your files and content",
        paragraphs: [
          "You retain ownership of the artwork and files you create. Project files and drafts may be stored on your device, so keep your own backups.",
          "Community posts and replies are public. By submitting content to the community, you allow FrameSlice to store and display it as needed to operate the community. Do not post content you do not have permission to share.",
        ],
      },
      {
        title: "Community conduct",
        paragraphs: [
          "Do not use FrameSlice to break the law, infringe another person's rights, harass others, distribute spam or malicious software, or interfere with the service. Do not post private information about yourself or others in public areas.",
          "We may remove content or restrict access when needed to address abuse, protect users, or maintain the service.",
        ],
      },
      {
        title: "Service availability",
        paragraphs: [
          "FrameSlice may change or discontinue features. The service is provided on an as-available basis. Keep copies of important projects and exported files; locally stored work may be lost if browser data is cleared or the device becomes unavailable.",
        ],
      },
      {
        title: "Changes and contact",
        paragraphs: [
          "These terms may be updated as FrameSlice changes. Continued use after an update means you accept the revised terms. For questions, use the Feedback page; sign-in is required.",
        ],
      },
    ],
  },
};

const document = computed(() => documents[route.name] || documents["privacy-policy"]);
</script>

<template>
  <main class="legal-page">
    <header class="legal-header">
      <RouterLink class="legal-brand" to="/community">FrameSlice</RouterLink>
      <nav aria-label="Legal pages">
        <RouterLink to="/privacy-policy"><ShieldCheck :size="14" aria-hidden="true" />Privacy Policy</RouterLink>
        <RouterLink to="/terms-of-service"><FileText :size="14" aria-hidden="true" />Terms of Service</RouterLink>
      </nav>
    </header>

    <article class="legal-content">
      <p class="legal-eyebrow">FRAMESLICE</p>
      <h1>
        <component :is="route.name === 'privacy-policy' ? ShieldCheck : FileText" :size="27" aria-hidden="true" />
        {{ document.title }}
      </h1>
      <p class="legal-updated">Last updated: December 7, 2026</p>
      <p class="legal-intro">{{ document.intro }}</p>

      <section v-for="section in document.sections" :key="section.title">
        <h2>{{ section.title }}</h2>
        <p v-for="paragraph in section.paragraphs" :key="paragraph">{{ paragraph }}</p>
      </section>

      <p class="legal-contact">Questions? Visit the <RouterLink to="/feedback">Feedback page</RouterLink>.</p>
    </article>
  </main>
</template>

<style scoped>
.legal-page {
  min-height: 100vh;
  padding: 22px;
  background: #101116;
  color: #e8e8ec;
  font: 14px/1.7 Inter, ui-sans-serif, system-ui, sans-serif;
}

.legal-header,
.legal-header nav {
  display: flex;
  align-items: center;
}

.legal-header {
  max-width: 1000px;
  justify-content: space-between;
  gap: 20px;
  margin: 0 auto;
  padding: 4px 0 22px;
  border-bottom: 1px solid #292a35;
}

.legal-header nav { gap: 18px; }
.legal-header a { display: inline-flex; align-items: center; gap: 6px; color: #bcb4d5; text-decoration: none; }
.legal-header a:hover, .legal-content a:hover { color: #fff; }
.legal-header .legal-brand { color: #fff; font-size: 15px; font-weight: 700; }

.legal-content {
  max-width: 760px;
  margin: 54px auto 80px;
}

.legal-eyebrow {
  margin: 0 0 8px;
  color: #b7a3ff;
  font-size: 10px;
  font-weight: 750;
  letter-spacing: 1.4px;
}

h1 { display: flex; align-items: center; gap: 10px; margin: 0; color: #fff; font-size: clamp(30px, 5vw, 42px); line-height: 1.2; }
.legal-updated { margin: 12px 0 26px; color: #9698a7; font-size: 12px; }
.legal-intro { margin: 0 0 34px; color: #d3d3dc; font-size: 16px; }
.legal-content section { margin: 30px 0; }
.legal-content h2 { margin: 0 0 10px; color: #f4f4f5; font-size: 18px; }
.legal-content section p { margin: 0 0 12px; color: #b9bac6; }
.legal-content a { color: #c4b5fd; }
.legal-contact { margin-top: 40px; padding-top: 20px; border-top: 1px solid #292a35; color: #b9bac6; }

@media (max-width: 520px) {
  .legal-page { padding: 16px; }
  .legal-header { align-items: flex-start; flex-direction: column; }
  .legal-header nav { gap: 14px; font-size: 12px; }
  .legal-content { margin-top: 34px; }
}
</style>
