<script setup>
import { computed, nextTick, onMounted, ref, watch } from "vue";
import { ArrowLeft, ArrowRight, Gamepad2, Grid2X2, Image, Layers, Map, MessageCircle, Palette, Save, Search, Sparkles, Users } from "@lucide/vue";
import { useRoute } from "vue-router";
import { NODE_CATALOG } from "../gameEngine/nodeCatalog.js";
import {
  EDITOR_IMPLEMENTED_METHODS,
  NODE_DESCRIPTIONS,
  NODE_METHOD_DESCRIPTIONS,
} from "../gameEngine/nodeDocumentation.js";

const guides = [
  { id: "slicer", title: "Slice a sprite sheet", icon: Grid2X2 },
  { id: "sprite", title: "Create a sprite", icon: Palette },
  { id: "animation", title: "Animate frames", icon: Sparkles },
  { id: "map", title: "Build a tile map", icon: Map },
  { id: "background", title: "Remove a background", icon: Image },
  { id: "game-engine", title: "Use the 2D Game Engine", icon: Gamepad2 },
  { id: "node-reference", title: "2D nodes and functions", icon: Layers },
  { id: "community", title: "Visit the Community", icon: MessageCircle },
  { id: "files", title: "Save and export", icon: Save },
];

const nodeQuery = ref("");
const nodeCategory = ref("all");
const route = useRoute();
const nodeCategories = computed(() => [...new Set(NODE_CATALOG.map((node) => node.category))]);
const documentedNodes = computed(() => {
  const query = nodeQuery.value.trim().toLowerCase();
  return NODE_CATALOG.filter((node) => {
    if (nodeCategory.value !== "all" && node.category !== nodeCategory.value) return false;
    if (!query) return true;
    const description = NODE_DESCRIPTIONS[node.type] ?? "";
    const searchable = [
      node.type,
      node.category,
      description,
      ...(node.definition.methods ?? []),
      ...(node.definition.properties ?? []),
    ].join(" ").toLowerCase();
    return searchable.includes(query);
  });
});

async function openNodeFromHash() {
  const hash = route.hash.startsWith("#node-") ? route.hash.slice(1) : "";
  if (!hash) return;

  nodeQuery.value = "";
  nodeCategory.value = "all";
  await nextTick();

  const card = document.getElementById(hash);
  if (!(card instanceof HTMLDetailsElement)) return;
  card.open = true;
  card.scrollIntoView({ behavior: "smooth", block: "start" });
}

onMounted(openNodeFromHash);
watch(() => route.hash, openNodeFromHash);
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
            <li>Keep multiple scenes open in the tab bar. Use the plus button or <strong>New Scene</strong> to create an independent tab; opening a <code>.scene.json</code> or clicking a saved scene in FileSystem opens it in its own tab. To start fresh, create a root such as <code>Node2D</code>. Right-click a node to add a child, duplicate it, or delete it with its descendants.</li>
            <li>Import images from the FileSystem panel, drop image files onto it, or drag an asset onto the viewport or a scene node. Click an image asset's plus button to add it under the selected node.</li>
            <li>Select a <code>Sprite2D</code> or <code>AnimatedSprite2D</code> and open <strong>Cut Sprite Sheet</strong> in the Inspector. Set rows and columns, select a frame, and adjust left, top, right, and bottom margins plus horizontal and vertical spacing. Uneven pixel divisions are distributed across frames.</li>
            <li>Use the Sprite Sheet dock to preview and select frames. For <code>AnimatedSprite2D</code>, set the animation FPS and enable viewport preview.</li>
            <li>Use the viewport toolbar to select, move, rotate, or scale nodes. Enable snapping to align transforms to the grid; scroll to zoom, drag empty space or use the middle mouse button to pan, and use the viewport scrollbars to navigate.</li>
            <li>Right-click the viewport to add a node at the cursor, instantiate a scene into the current scene, or move the selected node to that position.</li>
            <li>For keyboard movement, add a <code>CharacterBody2D</code>, add a <code>CharacterController2D</code> as its child, and set its speed and movement keys in the Inspector. Hold the keys while <strong>Run Scene</strong> is active.</li>
            <li>Select any node and use its <strong>Script</strong> reference in the Inspector, or right-click it and choose <strong>Add Script</strong>. Edit the JavaScript file in the Script editor; connect an <code>AnimatedSprite2D</code> to generate an import. Scripts are saved but not executed.</li>
            <li>Use <strong>Run Scene</strong> to preview the scene and <strong>Download Scene JSON</strong> to save a portable scene bundle.</li>
          </ol>
          <p><strong>Remove image</strong> in the Sprite Inspector unassigns a texture but keeps its project file. The trash button in the FileSystem deletes the image asset and clears it from nodes that use it.</p>
          <p>Scene JSON bundles image data used by the scene. Opening it restores those images to the current browser's project asset library; clicking a saved scene in FileSystem opens it too.</p>
          <p>Scenes start without a <code>Camera2D</code>; add one from the node picker when your scene needs a camera.</p>
        </section>

        <section id="node-reference">
          <span class="guide-number">07</span>
          <h2>2D node and function reference</h2>
          <p>Browse all {{ NODE_CATALOG.length }} node types in the editor catalog. Expand a node to see its purpose, declared functions, and properties.</p>
          <p class="node-reference-note">
            <strong>Implementation status:</strong> “Editor action” functions are connected to scene-tree operations. Other node-specific functions and properties are catalog references only; they are not yet callable from scripts or backed by full Godot node behavior.
          </p>

          <div class="node-reference-filters">
            <label class="node-search">
              <Search :size="14" aria-hidden="true" />
              <input v-model="nodeQuery" type="search" aria-label="Search node types and functions" placeholder="Search nodes, functions, or properties" />
            </label>
            <label class="node-category-filter">
              <span>Category</span>
              <select v-model="nodeCategory" aria-label="Filter node category">
                <option value="all">All categories</option>
                <option v-for="category in nodeCategories" :key="category" :value="category">{{ category }}</option>
              </select>
            </label>
          </div>
          <p class="node-result-count">Showing {{ documentedNodes.length }} of {{ NODE_CATALOG.length }} node types</p>

          <div class="node-reference-list">
            <details
              v-for="node in documentedNodes"
              :id="`node-${node.type}`"
              :key="node.type"
              class="node-reference-card"
            >
              <summary>
                <strong>{{ node.type }}</strong>
                <span>{{ node.category }}</span>
              </summary>
              <p>{{ NODE_DESCRIPTIONS[node.type] ?? "A node type listed in the editor catalog." }}</p>

              <h3>Functions</h3>
              <dl class="node-method-list">
                <div v-for="method in node.definition.methods ?? []" :key="method">
                  <dt>
                    <code>{{ method }}()</code>
                    <small :class="{ implemented: EDITOR_IMPLEMENTED_METHODS.has(method) }">
                      {{ EDITOR_IMPLEMENTED_METHODS.has(method) ? "Editor action" : "Catalog reference" }}
                    </small>
                  </dt>
                  <dd>{{ NODE_METHOD_DESCRIPTIONS[method] ?? "Declared in the node catalog; no runtime behavior is currently provided." }}</dd>
                </div>
              </dl>

              <h3>Declared properties</h3>
              <div class="node-property-list">
                <code v-for="property in node.definition.properties ?? []" :key="property">{{ property }}</code>
              </div>
            </details>
            <p v-if="!documentedNodes.length" class="node-no-results">No node types match this search.</p>
          </div>
        </section>

        <section id="community">
          <span class="guide-number">08</span>
          <h2>Visit the Community</h2>
          <p>Choose <strong>Community</strong> in the Dashboard sidebar to browse public posts and discussions. Sign in to use account features such as liking posts, replying, and submitting reports.</p>
        </section>

        <section id="files">
          <span class="guide-number">09</span>
          <h2>Save and export</h2>
          <p>Image processing happens in your browser. Game Engine image assets are stored in the browser's project asset library; use the FileSystem trash button to delete an image or export/download project data for a backup. Scene JSON bundles referenced images, so it can be opened in another browser.</p>
          <p>Other project files are saved where you choose; drafts, palettes, and editor preferences stay in this browser. Export important work so you have a backup.</p>
          <p>For keyboard and canvas controls, use <kbd>Ctrl</kbd>/<kbd>Cmd</kbd> + <kbd>Z</kbd> to undo, <kbd>Esc</kbd> to close a context menu, scroll to zoom, and middle-mouse drag or drag empty viewport space to pan. Right-click nodes or the viewport for editor actions.</p>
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

.node-reference-note {
  padding: 12px 14px;
  border: 1px solid #f0bf5a35;
  border-radius: 7px;
  background: #e9b64d0b;
  font-size: 11px;
}

.node-reference-note strong { color: #f0d99d; }

.node-reference-filters {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(190px, 250px);
  gap: 12px;
  margin-top: 20px;
}

.node-search,
.node-category-filter {
  display: flex;
  min-height: 38px;
  align-items: center;
  gap: 8px;
  padding: 0 10px;
  border: 1px solid #343543;
  border-radius: 6px;
  background: #171820;
  color: #9999a8;
}

.node-search input,
.node-category-filter select {
  width: 100%;
  min-width: 0;
  border: 0;
  outline: 0;
  background: transparent;
  color: #e8e8ec;
  font: inherit;
  font-size: 11px;
}

.node-search input::placeholder { color: #777987; }
.node-category-filter span { flex: 0 0 auto; font-size: 10px; }
.node-category-filter select option { background: #171820; }
.node-result-count { color: #898b99 !important; font-size: 10px; }

.node-reference-list {
  display: grid;
  gap: 6px;
  margin-top: 12px;
}

.node-reference-card {
  overflow: hidden;
  border: 1px solid #30313c;
  border-radius: 6px;
  background: #15161d;
}

.node-reference-card summary {
  display: flex;
  min-height: 38px;
  align-items: center;
  gap: 10px;
  padding: 7px 11px;
  cursor: pointer;
  list-style-position: inside;
}

.node-reference-card summary strong { color: #e6e2f1; font-size: 11px; }
.node-reference-card summary span { color: #9798a6; font-size: 9px; }
.node-reference-card > p,
.node-reference-card > h3,
.node-method-list,
.node-property-list { margin-right: 14px; margin-left: 32px; }
.node-reference-card > p { font-size: 11px; }
.node-reference-card > h3 { margin-top: 15px; margin-bottom: 6px; color: #d3c5ff; font-size: 10px; }

.node-method-list {
  display: grid;
  gap: 7px;
  margin-top: 0;
  padding: 0;
  list-style: none;
}

.node-method-list > div {
  display: grid;
  grid-template-columns: minmax(150px, 0.8fr) minmax(0, 1.2fr);
  gap: 5px 12px;
}

.node-method-list dt {
  display: flex;
  align-items: center;
  gap: 8px;
}

.node-method-list dt code { color: #d8d1ea; }
.node-method-list dt small { color: #dbb969; font-size: 8px; }
.node-method-list dt small.implemented { color: #8ed3ae; }
.node-method-list dd { margin: 0; color: #a6a7b3; font-size: 10px; }

.node-property-list {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  margin-top: 8px;
  margin-bottom: 15px;
}

.node-property-list code { font-size: 9px; }
.node-no-results { padding: 10px; color: #a6a7b3; }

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
  .node-reference-filters { grid-template-columns: 1fr; }
  .node-method-list > div { grid-template-columns: 1fr; }
}

@media (max-width: 430px) {
  .docs-header { align-items: flex-start; flex-direction: column; }
  .docs-header nav { width: 100%; justify-content: space-between; }
  .docs-footer { align-items: flex-start; flex-direction: column; }
}
</style>
