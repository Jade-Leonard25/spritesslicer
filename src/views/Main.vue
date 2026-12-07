<script setup>
import { motion } from "motion-v";
import { ArrowRight, BookOpen, FileText, Grid2X2, Image, LogIn, Pencil, ScanEye, ShieldCheck, Sparkles, Users } from "@lucide/vue";
import brandIcon from "../assets/icon.png";
import claudeIcon from "../assets/claude.png";
import copilotIcon from "../assets/copilot.png";
import { useSeo } from "../composables/useSeo";

useSeo({
  title: "Free 2D Game Engine & Scene Editor | FrameSlice",
  description:
    "Build and preview 2D game scenes in FrameSlice, a free browser-based game engine. Arrange scene nodes, import sprite assets, and export your scene as JSON.",
  path: "/",
  image: `${import.meta.env.VITE_SITE_URL || "https://spritesslicer.dashboard-slicer.workers.dev"}/icon-1024.png`,
  schema: {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "FrameSlice",
    applicationCategory: "DeveloperApplication",
    operatingSystem: "Web",
    url: "https://spritesslicer.dashboard-slicer.workers.dev/",
    description:
      "A browser-based 2D game engine and scene editor for composing nodes, importing image assets, previewing scenes, and exporting scene data.",
    featureList: [
      "Visual 2D scene and node editor",
      "Import and reuse image assets in game scenes",
      "Preview 2D scenes in the browser",
      "Export scene data as JSON",
    ],
  },
});

const features = [
  {
    number: "01",
    title: "Start with a scene",
    description: "Create a 2D scene and choose a root node to organize your game objects.",
    icon: "grid",
    iconComponent: Grid2X2,
  },
  {
    number: "02",
    title: "Build with nodes",
    description: "Add supported 2D nodes, arrange your scene tree, and edit object properties.",
    icon: "pixel",
    iconComponent: Grid2X2,
  },
  {
    number: "03",
    title: "Import, preview, export",
    description: "Add image assets to your scene, run a preview, and download scene data as JSON.",
    icon: "local",
    iconComponent: ScanEye,
  },
];

const pixelColors = [
  "", "", "violet", "violet", "", "", "",
  "", "violet", "violet", "violet", "violet", "", "",
  "violet", "violet", "mint", "violet", "mint", "violet", "violet",
  "violet", "violet", "violet", "violet", "violet", "violet", "violet",
  "", "violet", "violet", "amber", "violet", "violet", "",
  "", "", "violet", "violet", "violet", "", "",
  "", "violet", "", "", "", "violet", "",
];

</script>

<template>
  <main class="landing-page">
    <header class="landing-header">
      <RouterLink class="landing-brand" to="/" aria-label="FrameSlice home">
        <img :src="brandIcon" alt="" />
        <span>FrameSlice</span>
      </RouterLink>

      <nav class="landing-nav" aria-label="Main navigation">
        <a href="#features">Features</a>
        <RouterLink to="/community"><Users :size="15" aria-hidden="true" />Community</RouterLink>
      </nav>

      <div class="landing-header-actions">
        <a
          class="github-link"
          href="https://github.com/Jade-Leonard25/spritesslicer"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="FrameSlice on GitHub"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="currentColor"
              d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.387.6.111.82-.261.82-.577v-2.234c-3.338.726-4.043-1.416-4.043-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.09-.745.083-.729.083-.729 1.205.084 1.84 1.237 1.84 1.237 1.07 1.835 2.807 1.305 3.492.998.108-.776.418-1.305.762-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.468-2.381 1.235-3.221-.124-.303-.535-1.523.117-3.176 0 0 1.008-.322 3.3 1.23a11.5 11.5 0 0 1 6.004 0c2.29-1.552 3.297-1.23 3.297-1.23.654 1.653.243 2.873.12 3.176.77.84 1.233 1.911 1.233 3.221 0 4.61-2.805 5.625-5.478 5.92.43.372.814 1.102.814 2.222v3.293c0 .319.216.694.825.576C20.565 22.092 24 17.597 24 12.297c0-6.627-5.373-12-12-12"
            />
          </svg>
          <span>GitHub</span>
        </a>
        <RouterLink class="signin-link" to="/login"><LogIn :size="15" aria-hidden="true" />Sign in</RouterLink>
        <RouterLink class="header-dashboard" to="/dashboard">Open studio <ArrowRight :size="15" aria-hidden="true" /></RouterLink>
      </div>
    </header>

    <section class="landing-hero">
      <div class="hero-glow hero-glow-left" aria-hidden="true"></div>
      <div class="hero-glow hero-glow-right" aria-hidden="true"></div>

      <motion.div
        class="hero-content"
        :initial="{ opacity: 0, y: 22 }"
        :animate="{ opacity: 1, y: 0 }"
        :transition="{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }"
      >
        <div class="hero-eyebrow"><span></span> YOUR NEXT GAME STARTS HERE</div>
        <h1>Build and preview <br /><span>2D game scenes.</span></h1>
        <p class="hero-copy">
          A free, browser-based 2D game engine to compose scenes, add image assets,
          and preview your game ideas as you build.
        </p>

        <div class="hero-actions">
          <RouterLink class="hero-button primary-button" to="/dashboard">
            Open game engine
            <ArrowRight :size="16" aria-hidden="true" />
          </RouterLink>
          <RouterLink class="hero-button secondary-button" to="/documentation">
            <BookOpen :size="16" aria-hidden="true" />
            Documentation
          </RouterLink>
        </div>
        <p class="hero-note">Free, open-source 2D game engine <span>·</span> MIT OR Apache-2.0 <span>·</span> Made for creators</p>
      </motion.div>

      <motion.div
        class="editor-preview"
        :initial="{ opacity: 0, y: 34, scale: 0.97 }"
        :animate="{ opacity: 1, y: 0, scale: 1 }"
        :transition="{ duration: 0.8, delay: 0.16, ease: [0.22, 1, 0.36, 1] }"
        aria-label="Preview of the FrameSlice 2D game engine scene editor"
      >
        <div class="preview-topbar">
          <div class="window-dots"><i></i><i></i><i></i></div>
          <span>2D scene editor</span>
          <span class="preview-status"><b></b> Scene preview</span>
        </div>
        <div class="preview-body">
          <div class="preview-tools">
            <span class="tool-selected"><Sparkles :size="15" aria-hidden="true" /></span>
            <span><Grid2X2 :size="15" aria-hidden="true" /></span>
            <span><Image :size="15" aria-hidden="true" /></span>
            <span><ScanEye :size="15" aria-hidden="true" /></span>
          </div>
          <div class="preview-canvas">
            <div class="canvas-label">PLAYER_SCENE · Node2D</div>
            <motion.div
              class="pixel-character"
              :animate="{ y: [0, -5, 0] }"
              :transition="{ duration: 3.2, repeat: Infinity, ease: 'easeInOut' }"
            >
              <span
                v-for="(color, index) in pixelColors"
                :key="index"
                class="pixel"
                :class="color"
              ></span>
            </motion.div>
            <div class="canvas-grid" aria-hidden="true"></div>
          </div>
          <div class="preview-inspector">
            <span class="inspector-label">NODE PROPERTIES</span>
            <div class="swatches"><i></i><i></i><i></i><i></i><i></i></div>
            <span class="inspector-label layer-label">SCENE TREE</span>
            <div class="layer-row"><b></b> Player</div>
            <div class="layer-row muted-layer"><b></b> Sprite2D</div>
          </div>
        </div>
        <motion.div
          class="floating-note"
          :animate="{ y: [0, -6, 0] }"
          :transition="{ duration: 4, repeat: Infinity, ease: 'easeInOut', delay: 0.5 }"
        >
          <span class="note-spark">✦</span>
          <span><strong>Scene ready</strong><small>Preview your game world</small></span>
        </motion.div>
      </motion.div>
    </section>

    <section id="features" class="features-section">
      <div class="section-heading">
        <p class="section-eyebrow">YOUR 2D WORKSPACE</p>
        <h2>From a new scene to a playable preview.</h2>
        <p>Build a scene, add image assets, and test the result in your browser.</p>
      </div>

      <div class="feature-grid">
        <motion.article
          v-for="(feature, index) in features"
          :key="feature.number"
          class="feature-card"
          :initial="{ opacity: 0, y: 18 }"
          :whileInView="{ opacity: 1, y: 0 }"
          :viewport="{ once: true, amount: 0.25 }"
          :transition="{ duration: 0.45, delay: index * 0.1 }"
          :whileHover="{ y: -4 }"
        >
          <div class="feature-card-top">
            <span class="feature-icon" :class="`icon-${feature.icon}`">
              <component :is="feature.iconComponent" :size="22" :stroke-width="1.8" aria-hidden="true" />
            </span>
            <span class="feature-number">{{ feature.number }}</span>
          </div>
          <h3>{{ feature.title }}</h3>
          <p>{{ feature.description }}</p>
        </motion.article>
      </div>
    </section>

    <section class="landing-bottom">
      <p>Ready to start building your 2D game?</p>
      <RouterLink to="/dashboard">Open the game engine <ArrowRight :size="16" aria-hidden="true" /></RouterLink>
    </section>

    <section class="ai-workflows-section" aria-labelledby="asset-workflow-heading">
      <div class="ai-workflows-heading">
        <p>FROM ASSETS TO SCENES</p>
        <h2 id="asset-workflow-heading">Bring your artwork into a 2D game scene</h2>
      </div>
      <div class="ai-workflow-grid">
        <article>
          <h3>Import image assets</h3>
          <p>Bring supported image files into the shared asset library, whether they are hand-drawn sprites or generated artwork.</p>
        </article>
        <article>
          <h3>Compose and preview your scene</h3>
          <p>Add images to a scene as sprite nodes, arrange objects in the scene tree, then preview and download the scene as JSON.</p>
        </article>
      </div>
    </section>

    <footer class="landing-footer">
      <RouterLink class="footer-brand" to="/">
        <img :src="brandIcon" alt="" />
        <span>FrameSlice</span>
      </RouterLink>
      <span class="footer-copy">
        A browser-based workspace for building 2D game scenes.
        <span class="footer-ai-credit">
          Created with
          <a href="https://claude.ai/" target="_blank" rel="noopener noreferrer">
            <img :src="claudeIcon" alt="" aria-hidden="true" />Claude
          </a>
          and
          <a href="https://github.com/features/copilot" target="_blank" rel="noopener noreferrer">
            <img :src="copilotIcon" alt="" aria-hidden="true" />GitHub Copilot
          </a>
        </span>
      </span>
      <nav aria-label="Footer navigation">
      <RouterLink to="/community"><Users :size="13" aria-hidden="true" />Community</RouterLink>
      <RouterLink to="/documentation"><BookOpen :size="13" aria-hidden="true" />Documentation</RouterLink>
      <RouterLink to="/privacy-policy"><ShieldCheck :size="13" aria-hidden="true" />Privacy</RouterLink>
      <RouterLink to="/terms-of-service"><FileText :size="13" aria-hidden="true" />Terms</RouterLink>
      </nav>
    </footer>
  </main>
</template>

<style scoped>
.landing-page {
  min-height: 100vh;
  overflow: hidden;
  background:
    radial-gradient(ellipse at 50% 27%, #211934 0, #14131d 34%, transparent 62%),
    #101116;
  color: #f4f4f5;
  font: 14px/1.5 Inter, "Segoe UI Variable", ui-sans-serif, system-ui, sans-serif;
}

.landing-header {
  position: relative;
  z-index: 2;
  display: flex;
  width: min(100% - 64px, 1120px);
  height: 76px;
  align-items: center;
  justify-content: space-between;
  gap: 25px;
  margin: 0 auto;
  border-bottom: 1px solid #ffffff0d;
}

.landing-brand,
.footer-brand {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  color: #f7f5ff;
  font-size: 15px;
  font-weight: 720;
  letter-spacing: -.3px;
  text-decoration: none;
}

.landing-brand img,
.footer-brand img { width: 32px; height: 32px; border-radius: 9px; }
.landing-nav,
.landing-header-actions { display: flex; align-items: center; gap: 28px; }
.landing-nav a,
.signin-link,
.github-link,
.landing-footer nav a { display: inline-flex; align-items: center; gap: 5px; color: #a7a5b4; font-size: 12px; text-decoration: none; transition: color .18s ease; }
.landing-nav a, .signin-link, .header-dashboard { display: inline-flex; align-items: center; gap: 7px; }
.landing-nav a:hover,
.signin-link:hover,
.github-link:hover,
.landing-footer nav a:hover { color: #fff; }
.landing-header-actions { gap: 20px; }
.github-link { display: inline-flex; align-items: center; gap: 7px; }
.header-dashboard { padding: 9px 14px; border: 1px solid #ffffff1b; border-radius: 9px; background: #ffffff08; color: #f4f1ff; font-size: 11px; text-decoration: none; transition: background .18s, border-color .18s; }
.header-dashboard:hover { border-color: #a78bfa70; background: #a78bfa17; }

.landing-hero {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 91px 24px 70px;
  isolation: isolate;
}

.hero-glow { position: absolute; z-index: -1; width: 430px; height: 430px; border-radius: 50%; filter: blur(90px); opacity: .16; pointer-events: none; }
.hero-glow-left { top: 180px; left: calc(50% - 480px); background: #714ddb; }
.hero-glow-right { top: 340px; right: calc(50% - 500px); background: #37c6b0; opacity: .09; }
.hero-content { display: flex; max-width: 800px; flex-direction: column; align-items: center; text-align: center; }
.hero-eyebrow,
.section-eyebrow { color: #c6b4ff; font-size: 9px; font-weight: 750; letter-spacing: 1.65px; }
.hero-eyebrow { display: flex; align-items: center; gap: 8px; padding: 7px 12px; border: 1px solid #a78bfa2a; border-radius: 999px; background: #a78bfa0c; }
.hero-eyebrow span { width: 6px; height: 6px; border-radius: 50%; background: #b6a0ff; box-shadow: 0 0 12px #a78bfa; }
.hero-content h1 { margin: 22px 0 0; color: #fbfaff; font-size: clamp(48px, 7.3vw, 82px); font-weight: 760; letter-spacing: -5.6px; line-height: .99; }
.hero-content h1 span { color: #c2acff; background: linear-gradient(100deg, #d6c6ff 4%, #a88cff 55%, #84dfd0 100%); background-clip: text; -webkit-text-fill-color: transparent; }
.hero-copy { max-width: 550px; margin: 22px 0 0; color: #aaa8b8; font-size: 15px; line-height: 1.75; }
.hero-actions { display: flex; flex-wrap: wrap; justify-content: center; gap: 12px; margin-top: 29px; }
.hero-button { display: inline-flex; min-width: 164px; height: 48px; align-items: center; justify-content: center; gap: 11px; border: 1px solid transparent; border-radius: 10px; font-size: 12px; font-weight: 680; text-decoration: none; transition: transform .18s ease, box-shadow .18s ease, background .18s ease; }
.hero-button:hover { transform: translateY(-2px); }
.hero-button svg { width: 17px; height: 17px; fill: none; stroke: currentColor; stroke-linecap: round; stroke-linejoin: round; stroke-width: 1.6; }
.primary-button { background: #b69cff; box-shadow: 0 8px 26px #8f6beb30; color: #171322; }
.primary-button:hover { background: #c7b5ff; box-shadow: 0 12px 30px #8f6beb45; }
.secondary-button { border-color: #ffffff1b; background: #ffffff08; color: #e5e2ef; }
.secondary-button:hover { background: #ffffff11; }
.hero-note { margin: 16px 0 0; color: #747382; font-size: 10px; }
.hero-note span { padding: 0 6px; color: #c6b4ff; }

.editor-preview { position: relative; width: min(760px, 100%); height: 365px; margin-top: 67px; overflow: visible; border: 1px solid #ffffff1a; border-radius: 14px; background: #171821; box-shadow: 0 36px 100px #0007, 0 0 0 7px #ffffff04; }
.preview-topbar { display: flex; height: 42px; align-items: center; gap: 14px; padding: 0 15px; border-bottom: 1px solid #ffffff0d; color: #9999a8; font-size: 9px; }
.window-dots { display: flex; gap: 5px; }
.window-dots i { width: 6px; height: 6px; border-radius: 50%; background: #f17171; }
.window-dots i:nth-child(2) { background: #e8b866; }
.window-dots i:nth-child(3) { background: #70ce9e; }
.preview-status { display: inline-flex; align-items: center; gap: 6px; margin-left: auto; color: #888998; }
.preview-status b { width: 5px; height: 5px; border-radius: 50%; background: #73d6a4; }
.preview-body { display: grid; height: calc(100% - 42px); grid-template-columns: 44px minmax(0, 1fr) 145px; }
.preview-tools { display: flex; flex-direction: column; align-items: center; gap: 14px; padding: 15px 0; border-right: 1px solid #ffffff0c; color: #727382; font-size: 13px; }
.preview-tools span { display: grid; width: 27px; height: 27px; place-items: center; border-radius: 6px; }
.preview-tools .tool-selected { background: #a78bfa25; color: #c7b5ff; }
.preview-canvas { position: relative; display: grid; place-items: center; overflow: hidden; background-color: #14151d; background-image: linear-gradient(#ffffff08 1px, transparent 1px), linear-gradient(90deg, #ffffff08 1px, transparent 1px); background-size: 24px 24px; }
.canvas-label { position: absolute; top: 14px; left: 17px; color: #737584; font-size: 8px; letter-spacing: .9px; }
.pixel-character { display: grid; width: 161px; height: 161px; grid-template-columns: repeat(7, 1fr); grid-template-rows: repeat(7, 1fr); gap: 3px; filter: drop-shadow(0 10px 24px #a78bfa28); }
.pixel { border-radius: 3px; }
.pixel.violet { background: #9c7bea; box-shadow: inset 0 1px #ffffff24; }
.pixel.mint { background: #79dbc1; }
.pixel.amber { background: #ffd37f; }
.preview-inspector { padding: 18px 12px; border-left: 1px solid #ffffff0c; }
.inspector-label { color: #767887; font-size: 7px; font-weight: 700; letter-spacing: .9px; }
.swatches { display: flex; gap: 5px; margin-top: 10px; }
.swatches i { width: 18px; height: 18px; border: 1px solid #ffffff25; border-radius: 5px; background: #9c7bea; }
.swatches i:nth-child(2) { background: #79dbc1; }
.swatches i:nth-child(3) { background: #ffd37f; }
.swatches i:nth-child(4) { background: #f28eae; }
.swatches i:nth-child(5) { background: #353744; }
.layer-label { display: block; margin-top: 27px; }
.layer-row { display: flex; align-items: center; gap: 7px; margin-top: 9px; padding: 7px; border: 1px solid #ffffff10; border-radius: 5px; background: #ffffff05; color: #b9b8c5; font-size: 8px; }
.layer-row b { width: 7px; height: 7px; border-radius: 2px; background: #9c7bea; }
.layer-row.muted-layer { color: #777987; }
.layer-row.muted-layer b { background: #79dbc1; }
.floating-note { position: absolute; right: -24px; bottom: 36px; display: flex; align-items: center; gap: 10px; padding: 12px 15px; border: 1px solid #ffffff1b; border-radius: 10px; background: #20212b; box-shadow: 0 14px 35px #0006; }
.note-spark { display: grid; width: 28px; height: 28px; place-items: center; border-radius: 8px; background: #a78bfa21; color: #c6b4ff; font-size: 15px; }
.floating-note strong, .floating-note small { display: block; }
.floating-note strong { color: #f2effa; font-size: 9px; }
.floating-note small { margin-top: 2px; color: #8d8e9c; font-size: 8px; }

.features-section { width: min(100% - 64px, 1000px); margin: 28px auto 0; padding: 50px 0 92px; }
.section-heading { text-align: center; }
.section-eyebrow { margin: 0; font-size: 8px; }
.section-heading h2 { margin: 12px 0 0; color: #f5f2fd; font-size: clamp(26px, 4vw, 38px); letter-spacing: -1.6px; }
.section-heading > p:last-child { margin: 10px 0 0; color: #9392a1; font-size: 12px; }
.feature-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; margin-top: 34px; }
.feature-card { min-height: 175px; padding: 19px; border: 1px solid #ffffff10; border-radius: 11px; background: linear-gradient(145deg, #1a1b25, #15161e); }
.feature-card-top { display: flex; align-items: center; justify-content: space-between; }
.feature-icon { display: grid; width: 34px; height: 34px; place-items: center; border: 1px solid #a78bfa28; border-radius: 9px; background: #a78bfa12; color: #c4b1ff; font-size: 16px; }
.icon-pixel { border-color: #70d6bd28; background: #70d6bd12; color: #7edbc5; }
.icon-local { border-color: #ffd37f30; background: #ffd37f12; color: #ffd37f; }
.feature-number { color: #686a79; font-size: 9px; letter-spacing: 1px; }
.feature-card h3 { margin: 17px 0 5px; color: #eeedf4; font-size: 13px; }
.feature-card p { margin: 0; color: #9293a1; font-size: 10px; line-height: 1.7; }

.landing-bottom { display: flex; min-height: 126px; align-items: center; justify-content: center; gap: 14px; padding: 25px; border-top: 1px solid #ffffff0b; border-bottom: 1px solid #ffffff0b; background: #ffffff03; }
.landing-bottom p { margin: 0; color: #9a99a8; font-size: 12px; }
.landing-bottom a { display: inline-flex; align-items: center; gap: 6px; color: #c6b4ff; font-size: 12px; font-weight: 650; text-decoration: none; }
.landing-bottom a:hover svg { transform: translateX(4px); }
.landing-bottom a svg { transition: transform .16s ease; }

.ai-workflows-section {
  display: grid;
  width: min(100% - 64px, 1120px);
  grid-template-columns: 260px minmax(0, 1fr);
  align-items: start;
  gap: 34px;
  margin: 0 auto;
  padding: 58px 0;
  border-bottom: 1px solid #ffffff0b;
}
.ai-workflows-heading > p {
  margin: 0;
  color: #c6b4ff;
  font-size: 8px;
  font-weight: 750;
  letter-spacing: 1.4px;
}
.ai-workflows-heading h2 {
  margin: 10px 0 0;
  color: #eceaf3;
  font-size: 20px;
  letter-spacing: -.6px;
  line-height: 1.35;
}
.ai-workflow-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}
.ai-workflow-grid article {
  padding: 18px;
  border: 1px solid #ffffff12;
  border-radius: 10px;
  background: #ffffff05;
}
.ai-workflow-grid h3 {
  margin: 0 0 7px;
  color: #dedbea;
  font-size: 12px;
}
.ai-workflow-grid p {
  margin: 0;
  color: #9293a1;
  font-size: 9px;
  line-height: 1.7;
}

.landing-footer { display: flex; width: min(100% - 64px, 1120px); min-height: 82px; align-items: center; gap: 18px; margin: 0 auto; }
.footer-brand { font-size: 12px; }
.footer-brand img { width: 25px; height: 25px; border-radius: 7px; }
.footer-copy { color: #747583; font-size: 9px; }
.footer-ai-credit {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  margin-left: 8px;
  color: #8b8998;
}
.footer-ai-credit a {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: #aaa8b6;
  text-decoration: none;
}
.footer-ai-credit a:hover { color: #ddd5fb; }
.footer-ai-credit img {
  width: 12px;
  height: 12px;
  border-radius: 2px;
  object-fit: contain;
}
.landing-footer nav { display: flex; gap: 19px; margin-left: auto; }
.landing-footer nav a { font-size: 10px; }

@media (max-width: 760px) {
  .landing-header { width: min(100% - 32px, 1120px); height: 66px; gap: 12px; }
  .landing-brand { font-size: 13px; }
  .landing-brand img { width: 28px; height: 28px; }
  .landing-nav { gap: 13px; }
  .landing-nav a, .signin-link { font-size: 10px; }
  .landing-header-actions { gap: 12px; }
  .header-dashboard { padding: 8px 10px; font-size: 10px; }
  .landing-hero { padding: 72px 18px 45px; }
  .hero-content h1 { letter-spacing: -3.2px; }
  .hero-copy { max-width: 480px; font-size: 13px; }
  .editor-preview { height: 310px; margin-top: 50px; }
  .preview-body { grid-template-columns: 38px minmax(0, 1fr) 118px; }
  .pixel-character { width: 133px; height: 133px; }
  .preview-inspector { padding: 16px 8px; }
  .floating-note { right: -7px; bottom: 19px; }
  .features-section, .landing-footer { width: min(100% - 32px, 1000px); }
  .feature-grid { gap: 10px; }
  .feature-card { padding: 15px; }
}

@media (max-width: 540px) {
  .landing-header { flex-wrap: wrap; height: auto; min-height: 66px; padding: 12px 0; }
  .landing-nav { order: 3; width: 100%; justify-content: center; }
  .signin-link { display: none; }
  .hero-eyebrow { font-size: 8px; }
  .hero-content h1 { font-size: 48px; letter-spacing: -3px; }
  .hero-copy { max-width: 340px; }
  .hero-actions { width: 100%; flex-direction: column; align-items: stretch; max-width: 300px; }
  .hero-button { width: 100%; }
  .hero-note { max-width: 280px; line-height: 1.8; }
  .editor-preview { height: 255px; margin-top: 42px; }
  .preview-body { grid-template-columns: 34px minmax(0, 1fr) 86px; }
  .preview-inspector { padding: 14px 6px; }
  .inspector-label { font-size: 6px; }
  .swatches { gap: 3px; }
  .swatches i { width: 13px; height: 13px; }
  .layer-row { gap: 4px; padding: 6px 4px; font-size: 7px; }
  .pixel-character { width: 105px; height: 105px; gap: 2px; }
  .floating-note { right: -4px; bottom: 12px; padding: 9px; }
  .features-section { padding: 38px 0 60px; }
  .feature-grid { grid-template-columns: 1fr; }
  .feature-card { min-height: 0; }
  .landing-bottom { flex-direction: column; gap: 8px; text-align: center; }
  .ai-workflows-section {
    width: min(100% - 32px, 1120px);
    grid-template-columns: 1fr;
    gap: 18px;
    padding: 36px 0;
  }
  .ai-workflow-grid { grid-template-columns: 1fr; }
  .landing-footer { flex-wrap: wrap; justify-content: space-between; padding: 17px 0; }
  .footer-copy { order: 3; width: 100%; }
  .footer-ai-credit { display: flex; margin: 6px 0 0; }
  .landing-footer nav { gap: 12px; margin-left: 0; }
}
</style>
