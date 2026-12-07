<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from "vue";
import { Move, RotateCcw, ScanEye } from "@lucide/vue";
import { Application } from "pixi.js";
import { SceneManager } from "../engine/SceneManager";
import { DemoGameScene } from "../engine/scenes/DemoGameScene";
import { EmptyEditorScene } from "../engine/scenes/EmptyEditorScene";

const host = ref<HTMLDivElement | null>(null);
const props = withDefaults(
  defineProps<{
    paused?: boolean;
    sceneType?: "demo" | "empty";
    gridVisible?: boolean;
    gridSize?: number;
    maxFPS?: number;
    zoom?: number;
    showToolbar?: boolean;
  }>(),
  {
    paused: false,
    sceneType: "demo",
    gridVisible: false,
    gridSize: 32,
    maxFPS: 60,
    zoom: 1,
    showToolbar: true,
  },
);
const cameraMode = ref<"follow" | "free">(props.sceneType === "empty" ? "free" : "follow");
const loadError = ref("");
const emit = defineEmits<{ "update:zoom": [zoom: number] }>();
let application: Application | null = null;
let manager: SceneManager | null = null;
let demoScene: DemoGameScene | null = null;
let emptyScene: EmptyEditorScene | null = null;
let resizeObserver: ResizeObserver | null = null;
let disposed = false;
let sceneWaiters: Array<{
  resolve: (scene: EmptyEditorScene) => void;
  reject: (error: Error) => void;
}> = [];

function waitForEmptyScene(): Promise<EmptyEditorScene> {
  if (emptyScene) return Promise.resolve(emptyScene);
  if (loadError.value) return Promise.reject(new Error(loadError.value));
  if (disposed) return Promise.reject(new Error("The game viewport has been disposed."));
  return new Promise((resolve, reject) => sceneWaiters.push({ resolve, reject }));
}

async function addImageAsset(
  id: string,
  blob: Blob,
  x: number,
  y: number,
): Promise<void> {
  const scene = await waitForEmptyScene();
  const imageUrl = URL.createObjectURL(blob);
  try {
    await scene.addImageAsset(id, imageUrl, x, y);
  } catch (error) {
    URL.revokeObjectURL(imageUrl);
    throw error;
  }
}

async function clearImageAssets(): Promise<void> {
  const scene = await waitForEmptyScene();
  await scene.clearImageAssets();
}

function setImageTransform(
  id: string,
  transform: { x?: number; y?: number; rotation?: number; scale?: number },
): void {
  emptyScene?.setImageTransform(id, transform);
}

defineExpose({ addImageAsset, clearImageAssets, setImageTransform });

function setCameraMode(mode: "follow" | "free"): void {
  cameraMode.value = mode;
  demoScene?.setCameraMode(mode);
  emptyScene?.setCameraMode(mode);
}

function resetZoom(): void {
  demoScene?.resetZoom();
  emptyScene?.setZoom(1);
}

function destroyGame(): void {
  resizeObserver?.disconnect();
  resizeObserver = null;
  manager?.destroy();
  manager = null;
  if (application) {
    application.destroy(
      { removeView: true },
      { children: true, texture: false, textureSource: false },
    );
    application = null;
  }
  demoScene = null;
  emptyScene = null;
}

watch(
  () => props.paused,
  (paused) => {
    manager?.setPaused(paused);
  },
);

watch(
  () => props.gridVisible,
  (visible) => emptyScene?.setGridVisible(visible),
);

watch(
  () => props.gridSize,
  (size) => emptyScene?.setGridSize(size),
);

watch(
  () => props.zoom,
  (zoom) => emptyScene?.setZoom(zoom),
);

watch(
  () => props.maxFPS,
  (maxFPS) => {
    if (application && Number.isFinite(maxFPS) && maxFPS >= 1 && maxFPS <= 240) {
      application.ticker.maxFPS = maxFPS;
    }
  },
);

onMounted(async () => {
  const element = host.value;
  if (!element) return;

  const app = new Application();
  let initialized = false;
  try {
    const width = Math.max(1, element.clientWidth);
    const height = Math.max(1, element.clientHeight);
    await app.init({
      width,
      height,
      background: "#18221d",
      antialias: false,
      autoDensity: true,
      resolution: Math.max(1, window.devicePixelRatio || 1),
      roundPixels: true,
    });
    initialized = true;
    if (disposed) {
      app.destroy({ removeView: true }, { children: true, texture: false, textureSource: false });
      return;
    }

    application = app;
    app.canvas.className = "game-canvas";
    app.canvas.tabIndex = 0;
    app.canvas.setAttribute("aria-label", "2D game world. Click the game and use WASD or arrow keys to move.");
    element.appendChild(app.canvas);

    const sceneManager = new SceneManager(app);
    const scene =
      props.sceneType === "empty"
        ? new EmptyEditorScene((zoom) => emit("update:zoom", zoom))
        : new DemoGameScene();
    manager = sceneManager;
    if (scene instanceof DemoGameScene) {
      demoScene = scene;
    } else {
      emptyScene = scene;
      scene.setGridVisible(props.gridVisible);
      scene.setGridSize(props.gridSize);
      scene.setZoom(props.zoom);
    }
    sceneManager.setScene(scene);
    if (scene instanceof EmptyEditorScene) {
      for (const waiter of sceneWaiters) waiter.resolve(scene);
      sceneWaiters = [];
    }
    sceneManager.setPaused(props.paused);
    app.ticker.maxFPS = props.maxFPS;

    resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry || !application) return;
      const { width: nextWidth, height: nextHeight } = entry.contentRect;
      application.renderer.resize(Math.max(1, nextWidth), Math.max(1, nextHeight));
    });
    resizeObserver.observe(element);
  } catch (error) {
    if (application === app) {
      destroyGame();
    } else if (initialized) {
      app.destroy({ removeView: true }, { children: true, texture: false, textureSource: false });
    }
    loadError.value = error instanceof Error ? error.message : "The game could not be initialized.";
    for (const waiter of sceneWaiters) waiter.reject(new Error(loadError.value));
    sceneWaiters = [];
    console.error("Game viewport initialization failed:", error);
  }
});

onUnmounted(() => {
  disposed = true;
  for (const waiter of sceneWaiters) {
    waiter.reject(new Error("The game viewport has been disposed."));
  }
  sceneWaiters = [];
  destroyGame();
});
</script>

<template>
  <section class="game-viewport" aria-label="Game preview">
    <header v-if="showToolbar" class="game-toolbar">
      <div class="game-toolbar-copy">
        <strong>{{ sceneType === "empty" ? "2D Viewport" : "Prototype world" }}</strong>
        <span>{{ sceneType === "empty" ? "Empty scene · drag to pan · scroll to zoom" : "WASD / arrows to move · drag to pan · scroll to zoom" }}</span>
      </div>
      <div class="game-controls" role="group" aria-label="Camera controls">
        <button
          v-if="sceneType !== 'empty'"
          type="button"
          :class="{ selected: cameraMode === 'follow' }"
          :aria-pressed="cameraMode === 'follow'"
          @click="setCameraMode('follow')"
        >
          <ScanEye :size="13" aria-hidden="true" />
          Follow player
        </button>
        <button
          type="button"
          :class="{ selected: cameraMode === 'free' }"
          :aria-pressed="cameraMode === 'free'"
          @click="setCameraMode('free')"
        >
          <Move :size="13" aria-hidden="true" />
          {{ sceneType === "empty" ? "Pan" : "Free pan" }}
        </button>
        <button type="button" @click="resetZoom"><RotateCcw :size="13" aria-hidden="true" />Reset zoom</button>
      </div>
    </header>
    <div ref="host" class="game-canvas-host">
      <p v-if="loadError" class="game-load-error" role="alert">{{ loadError }}</p>
    </div>
  </section>
</template>

<style scoped>
.game-viewport {
  display: flex;
  min-width: 0;
  min-height: 0;
  flex: 1;
  flex-direction: column;
  gap: 12px;
}

.game-toolbar {
  display: flex;
  min-height: 40px;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.game-toolbar-copy strong,
.game-toolbar-copy span {
  display: block;
}

.game-toolbar-copy strong {
  font-size: 13px;
}

.game-toolbar-copy span {
  margin-top: 3px;
  color: #8e92a4;
  font-size: 10px;
}

.game-controls {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

.game-controls button {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 28px;
  padding: 0 9px;
  border: 1px solid #323648;
  border-radius: 6px;
  background: #1c1e28;
  color: #f4f4f5;
  font: inherit;
  font-size: 10px;
  cursor: pointer;
}

.game-controls button:hover,
.game-controls button.selected {
  border-color: #a78bfa;
  background: #29233d;
}

.game-canvas-host {
  position: relative;
  min-height: 220px;
  flex: 1;
  overflow: hidden;
  border: 1px solid #323648;
  border-radius: 10px;
  background: #18221d;
}

:deep(.game-canvas) {
  display: block;
  width: 100%;
  height: 100%;
  outline: none;
  image-rendering: pixelated;
  touch-action: none;
}

.game-load-error {
  position: absolute;
  inset: 12px;
  color: #ff9a9a;
}

@media (max-width: 620px) {
  .game-toolbar {
    align-items: flex-start;
    flex-direction: column;
  }
}
</style>
