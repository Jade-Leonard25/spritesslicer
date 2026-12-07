<script setup>
import { ArrowLeft, ArrowRight, Gamepad2, Grid2X2, Image, Map, MessageCircle, Palette, Save, Sparkles, Users } from "@lucide/vue";

const guides = [
  { id: "slicer", title: "Slice a sprite sheet", icon: Grid2X2 },
  { id: "sprite", title: "Create a sprite", icon: Palette },
  { id: "animation", title: "Animate frames", icon: Sparkles },
  { id: "map", title: "Build a tile map", icon: Map },
  { id: "background", title: "Remove a background", icon: Image },
  { id: "game-engine", title: "Use the 2D Game Engine", icon: Gamepad2 },
  { id: "community", title: "Visit the Community", icon: MessageCircle },
  { id: "files", title: "Save and export", icon: Save },
];
</script>

<template>
  <main class="documentation-page">
    <header class="docs-header">
      <RouterLink class="docs-brand" to="/">FrameSlice</RouterLink>
      <nav aria-label="Documentation navigation">
        <RouterLink to="/"><ArrowLeft :size="13" aria-hidden="true" />Home</RouterLink>
        <RouterLink to="/community"><Users :size="13" aria-hidden="true" />Community</RouterLink>
        <RouterLink class="docs-dashboard" to="/dashboard"><Grid2X2 :size="13" aria-hidden="true" />Open Dashboard</RouterLink>
      </nav>
    </header>

    <section class="docs-hero">
      <p class="docs-eyebrow">FRAMESLICE GUIDES</p>
      <h1>Make the most of your studio.</h1>
      <p>Quick guides to slicing, drawing, animating, and building with FrameSlice.</p>
    </section>

    <div class="docs-layout">
      <nav class="docs-toc" aria-label="On this page">
        <strong>On this page</strong>
        <a v-for="guide in guides" :key="guide.id" :href="`#${guide.id}`">
          <component :is="guide.icon" :size="14" aria-hidden="true" />
          {{ guide.title }}
        </a>
      </nav>

      <article class="docs-article">
        <section id="slicer">
          <span class="guide-number">01</span>
          <h2>Slice a sprite sheet</h2>
          <ol>
            <li>Open <RouterLink to="/dashboard">Dashboard</RouterLink> and choose <strong>Image slicer</strong>.</li>
            <li>Open a PNG, JPG, WEBP, or BMP image, then set the row and column grid or adjust guide lines.</li>
            <li>Review the slice previews and export the frames you need as PNG or JPG.</li>
          </ol>
          <p>Images must be under 64 MB and no larger than 4096 × 4096 pixels or 16,777,216 total pixels.</p>
        </section>

        <section id="sprite">
          <span class="guide-number">02</span>
          <h2>Create a sprite</h2>
          <p>Choose <strong>Sprite creator</strong> and select a 16 × 16, 32 × 32, or 64 × 64 canvas. Draw with the pencil, eraser, fill, and eyedropper tools; use mirror controls for symmetrical art.</p>
          <p>Save a draft on this device or export the finished sprite as a transparent PNG.</p>
        </section>

        <section id="animation">
          <span class="guide-number">03</span>
          <h2>Animate frames</h2>
          <p>Open <strong>Sprite animator</strong> after slicing a sheet. Reorder included frames, set the frame duration, preview playback, and export a horizontal PNG spritesheet. Animations support up to 120 frames.</p>
        </section>

        <section id="map">
          <span class="guide-number">04</span>
          <h2>Build a tile map</h2>
          <p>Import a tile atlas in <strong>Map creator</strong>, choose the source tile size, and paint with the selected tile. Add layers and use paint, erase, fill, and sample tools to build your map.</p>
          <p>Maps support up to 500 × 500 cells and 64 layers. Save a <code>.slcmap</code> project or export a PNG.</p>
        </section>

        <section id="background">
          <span class="guide-number">05</span>
          <h2>Remove a flat background</h2>
          <p>Open an image in <strong>Background remover</strong>, adjust color tolerance and alpha cutoff, and optionally trim dark fringe. Removal starts at the image edges, preserving matching color enclosed by the artwork.</p>
        </section>

        <section id="game-engine">
          <span class="guide-number">06</span>
          <h2>Use the 2D Game Engine</h2>
          <ol>
            <li>Start a new scene and create a <code>Node2D</code> root, or pick another root with <strong>Other Node</strong>.</li>
            <li>Add child nodes from the scene tree. Use the <strong>Import</strong> tab to bring an image into the shared asset library, then add it to the scene.</li>
            <li>Select a node to edit its properties in the Inspector. Use <strong>Run Scene</strong> to preview the scene and <strong>Download Scene JSON</strong> to save it.</li>
          </ol>
          <p>Scenes start without a <code>Camera2D</code>; add one from the node picker when your scene needs a camera.</p>
        </section>

        <section id="community">
          <span class="guide-number">07</span>
          <h2>Visit the Community</h2>
          <p>Choose <strong>Community</strong> in the Dashboard sidebar to browse public posts and discussions. Sign in to use account features such as liking posts, replying, and submitting reports.</p>
        </section>

        <section id="files">
          <span class="guide-number">08</span>
          <h2>Save and export</h2>
          <p>Image processing and exports happen in your browser. Project files are saved where you choose; drafts, palettes, and editor preferences stay in this browser. Export important work so you have a backup.</p>
          <p>For keyboard and canvas controls, use <kbd>Ctrl</kbd>/<kbd>Cmd</kbd> + <kbd>Z</kbd> to undo. Scroll to zoom and middle-mouse drag to pan.</p>
        </section>
      </article>
    </div>

    <footer class="docs-footer">
      <span>Ready to create?</span>
      <RouterLink to="/dashboard">Open the Dashboard <ArrowRight :size="15" aria-hidden="true" /></RouterLink>
    </footer>
  </main>
</template>

<style scoped>
.documentation-page {
  min-height: 100vh;
  padding: 22px;
  background: #101116;
  color: #e8e8ec;
  font: 13px/1.7 Inter, ui-sans-serif, system-ui, sans-serif;
}

.docs-header,
.docs-header nav {
  display: flex;
  align-items: center;
}

.docs-header {
  max-width: 1080px;
  justify-content: space-between;
  gap: 20px;
  margin: 0 auto;
  padding: 5px 0 18px;
  border-bottom: 1px solid #292a35;
}

.docs-header nav { gap: 20px; }
.docs-header a { display: inline-flex; align-items: center; gap: 6px; color: #aaa9b7; font-size: 11px; text-decoration: none; }
.docs-header a:hover, .docs-article a:hover { color: #fff; }
.docs-header .docs-brand { color: #fff; font-size: 15px; font-weight: 700; }
.docs-header .docs-dashboard { padding: 8px 12px; border: 1px solid #a78bfa45; border-radius: 7px; color: #d3c5ff; }

.docs-hero { max-width: 1080px; margin: 62px auto 42px; }
.docs-eyebrow { margin: 0 0 9px; color: #b7a3ff; font-size: 9px; font-weight: 750; letter-spacing: 1.4px; }
.docs-hero h1 { margin: 0; color: #fbfaff; font-size: clamp(32px, 5vw, 48px); letter-spacing: -1.7px; line-height: 1.12; }
.docs-hero > p:last-child { margin: 13px 0 0; color: #9c9baa; }

.docs-layout { display: grid; max-width: 1080px; grid-template-columns: 220px minmax(0, 1fr); gap: 65px; margin: 0 auto; }
.docs-toc { position: sticky; top: 24px; display: flex; height: max-content; flex-direction: column; gap: 10px; padding: 17px; border: 1px solid #ffffff10; border-radius: 10px; background: #171820; }
.docs-toc strong { margin-bottom: 4px; color: #eeeaf6; font-size: 11px; }
.docs-toc a { display: flex; align-items: center; gap: 7px; color: #9999a8; font-size: 10px; text-decoration: none; }
.docs-toc a:hover { color: #c7b5ff; }
.docs-article section { position: relative; scroll-margin-top: 24px; margin: 0 0 42px; padding-bottom: 30px; border-bottom: 1px solid #ffffff10; }
.guide-number { color: #a88cff; font-size: 9px; font-weight: 750; letter-spacing: 1px; }
.docs-article h2 { margin: 4px 0 13px; color: #f3f1f8; font-size: 19px; letter-spacing: -.4px; }
.docs-article p, .docs-article li { color: #adaebb; }
.docs-article p { margin: 11px 0 0; }
.docs-article ol { display: grid; gap: 9px; margin: 0; padding-left: 21px; }
.docs-article li::marker { color: #aa91f6; }
.docs-article a { color: #c4b5fd; }
.docs-article code, .docs-article kbd { border: 1px solid #343543; border-radius: 4px; background: #1b1c25; color: #d8d1ea; font: 11px ui-monospace, monospace; }
.docs-article code { padding: 2px 5px; }
.docs-article kbd { padding: 2px 5px; }

.docs-footer { display: flex; max-width: 1080px; align-items: center; justify-content: space-between; gap: 15px; margin: 0 auto; padding: 23px 0 12px; color: #9695a4; font-size: 11px; }
.docs-footer a { display: inline-flex; align-items: center; gap: 6px; color: #c4b5fd; font-weight: 650; text-decoration: none; }
.docs-footer a:hover { color: #fff; }

@media (max-width: 700px) {
  .documentation-page { padding: 16px; }
  .docs-header nav { gap: 12px; }
  .docs-hero { margin: 43px auto 30px; }
  .docs-layout { grid-template-columns: 1fr; gap: 28px; }
  .docs-toc { position: static; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px 12px; }
  .docs-toc strong { grid-column: 1 / -1; }
}

@media (max-width: 430px) {
  .docs-header { align-items: flex-start; flex-direction: column; }
  .docs-header nav { width: 100%; justify-content: space-between; }
  .docs-footer { align-items: flex-start; flex-direction: column; }
}
</style>
