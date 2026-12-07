<script setup>
import { defineAsyncComponent } from "vue";
import {
  Download,
  Eraser,
  Eye,
  EyeOff,
  FilePlus2,
  Film,
  Gamepad2,
  ImagePlus,
  Layers,
  Minus,
  PaintBucket,
  Pencil,
  Pipette,
  Plus,
  Redo2,
  Rows3,
  Save,
  ScanEye,
  Trash2,
  Undo2,
  WandSparkles,
  X,
  Columns3,
  ZoomIn,
  ZoomOut,
} from "@lucide/vue";
import { useRouter } from "vue-router";
import "./app.css";
import Button from "./components/ui/Button.vue";
import Dialog from "./components/ui/Dialog.vue";
import Input from "./components/ui/Input.vue";
import PanelResizeHandle from "./components/layout/PanelResizeHandle.vue";
import WorkspaceSidebar from "./components/layout/WorkspaceSidebar.vue";
import AppTopbar from "./components/layout/AppTopbar.vue";
import AssetLibraryPicker from "./components/AssetLibraryPicker.vue";
import BackgroundSettings from "./components/workspaces/background/BackgroundSettings.vue";
import MapAtlasDock from "./components/workspaces/map/MapAtlasDock.vue";
import MapSizePanel from "./components/workspaces/map/MapSizePanel.vue";
import MapTilesetSidebar from "./components/workspaces/map/MapTilesetSidebar.vue";
import SlicePreviewPanel from "./components/workspaces/slicer/SlicePreviewPanel.vue";
import SpriteAnimationWorkspace from "./components/workspaces/sprite/SpriteAnimationWorkspace.vue";
import SpriteToolsPanel from "./components/workspaces/sprite/SpriteToolsPanel.vue";
import { useStudio } from "./composables/useStudio.js";

const GameEngineEditor = defineAsyncComponent(() => import("./gameEngine/Main.vue"));
const router = useRouter();
const mapToolIcons = { pencil: Pencil, eraser: Eraser, fill: PaintBucket, eyedropper: Pipette };

function openFeedback() {
  router.push({ name: "feedback" });
}

function openCommunity() {
  router.push({ name: "community" });
}

const {
  activeMapTiles,
  activeMenu,
  addMapLayer,
  addMapTileset,
  addMapTilesetFromLibrary,
  animationSlices,
  animationSourceImage,
  backgroundSettingsWidth,
  bgAlphaCutoff,
  bgCanvas,
  bgImage,
  bgImageName,
  bgProcessed,
  bgTolerance,
  bgTrimFringe,
  bgZoom,
  changeSlicerPage,
  chooseBackgroundImage,
  chooseBackgroundFromLibrary,
  chooseImage,
  chooseImageFromLibrary,
  chooseMapView,
  closeMapContextMenu,
  closeMapViewDialog,
  closeMenu,
  closeProfileEditor,
  closeSettingsDialog,
  deleteMapLayer,
  drawMapPreview,
  endCanvasPan,
  endGuideDrag,
  endMapStroke,
  endSpriteStroke,
  excludedAnimationCount,
  exportBackground,
  exportCurrent,
  exportSliceBackground,
  exportSlices,
  exportSprite,
  filledSpritePixels,
  guideCountLimit,
  imagePicker,
  imageAssets,
  importSpriteFromLibrary,
  mapBrushRegion,
  mapCanvas,
  mapContextMenu,
  mapDoc,
  mapGridVisible,
  mapHasPaintedTiles,
  mapHeightInput,
  mapHovered,
  mapInspectorWidth,
  mapLayer,
  mapPicker,
  mapProjectionCanvas,
  mapProjectionZoom,
  mapSourceTileHeight,
  mapSourceTileWidth,
  mapTool,
  mapView,
  mapViewLabel,
  mapWidthInput,
  mapZoom,
  moveCanvasPan,
  moveGuideDrag,
  moveMapStroke,
  moveSpriteStroke,
  newMap,
  newProject,
  newSprite,
  openMapContextMenu,
  openProfileEditor,
  openProject,
  processBackground,
  profileDialogOpen,
  profileEmail,
  profileError,
  profileName,
  project,
  projectPicker,
  redoSprite,
  removeMapTileset,
  removeSliceBackground,
  resizeMap,
  resizeSprite,
  runMenuAction,
  saveAnimationAsset,
  saveMap,
  saveProfile,
  savingProfile,
  saveSpriteDraft,
  selectMapRegion,
  selectMapTileset,
  selectedTileset,
  selectedTilesetId,
  sessionReady,
  setGuideCount,
  setGuideCountValue,
  settingsDialogOpen,
  showAppSettings,
  sidebarCollapsed,
  signIn,
  signOut,
  slicePreviews,
  slicerCanvas,
  slicerPanelWidth,
  slicerPreviewPage,
  sourceImage,
  spriteCanvas,
  spriteColor,
  spriteInspectorWidth,
  spriteMirrorX,
  spriteMirrorY,
  spritePreviewCanvas,
  spriteRedo,
  spriteSize,
  spriteTool,
  spriteToolsWidth,
  spriteUndo,
  spriteZoom,
  startCanvasPan,
  startGuideDrag,
  startMapStroke,
  startSpriteStroke,
  statusMessage,
  switchWorkspace,
  toast,
  toggleAnimationSlice,
  toggleMapLayerVisibility,
  toggleMenu,
  toggleSidebar,
  totalSlices,
  undoSprite,
  updateBackgroundSetting,
  user,
  workspace,
  workspaceSidebarWidth,
  workspaceName,
  workspaces,
  zoomCanvas,
} = useStudio();
</script>

<template>
  <div v-if="!sessionReady" class="session-loading">Verifying dashboard session…</div>
  <div v-else class="app-shell" @click.self="closeMenu">
    <input ref="imagePicker" class="hidden-input" type="file" accept="image/png,image/jpeg,image/webp,image/bmp" />
    <input ref="projectPicker" class="hidden-input" type="file" accept=".slc,application/json" />
    <input ref="mapPicker" class="hidden-input" type="file" accept=".slcmap,application/json" />

    <WorkspaceSidebar
      :collapsed="sidebarCollapsed"
      :style="{ '--workspace-sidebar-width': `${workspaceSidebarWidth}px` }"
      :workspaces="workspaces"
      :workspace="workspace"
      :user="user"
      @switch="switchWorkspace"
      @new-project="newProject"
      @open-project="openProject"
      @sign-in="signIn"
      @sign-out="signOut"
      @settings="showAppSettings"
      @change-profile="openProfileEditor"
      @community="openCommunity"
    />
    <PanelResizeHandle
      v-if="!sidebarCollapsed"
      class="workspace-sidebar-resizer"
      side="left"
      label="workspace navigation"
      :width="workspaceSidebarWidth"
      :min="170"
      :max="360"
      @update:width="workspaceSidebarWidth = $event"
    />

    <div class="main-shell">
      <AppTopbar
        v-if="workspace !== 'game-engine'"
        :sidebar-collapsed="sidebarCollapsed"
        :active-menu="activeMenu"
        :workspace-name="workspaceName"
        :show-jpg-export="workspace === 'slicer'"
        @toggle-sidebar="toggleSidebar"
        @toggle-menu="toggleMenu"
        @run-menu="runMenuAction"
        @feedback="openFeedback"
      />

      <section v-if="workspace === 'slicer'" class="workspace">
        <div class="slicer-document-bar">
          <strong>{{ project.imageName || "No sprite sheet loaded" }}</strong>
          <span v-if="sourceImage" class="muted">{{ sourceImage.naturalWidth }} × {{ sourceImage.naturalHeight }} px</span>
        </div>
        <div class="slicer-toolbar">
          <div class="toolbar-group">
            <Button class="btn" @click="chooseImage()"><ImagePlus :size="14" aria-hidden="true" />Open image</Button>
            <AssetLibraryPicker :assets="imageAssets" @select="chooseImageFromLibrary" />
          </div>
          <div class="toolbar-group">
            <Button class="btn" title="Add a column immediately" :disabled="project.columns >= guideCountLimit('vertical')" @click="setGuideCount('vertical', 1)"><Columns3 :size="14" aria-hidden="true" />Add vertical</Button>
            <Button class="btn" title="Add a row immediately" :disabled="project.rows >= guideCountLimit('horizontal')" @click="setGuideCount('horizontal', 1)"><Rows3 :size="14" aria-hidden="true" />Add horizontal</Button>
          </div>
          <div class="toolbar-group guide-counts">
            <div class="count-control">
              <span>Rows</span>
              <Button class="btn compact" aria-label="Remove row" :disabled="project.rows <= 1" @click="setGuideCount('horizontal', -1)"><Minus :size="13" aria-hidden="true" /></Button>
              <input class="guide-count-input" type="number" min="1" :max="guideCountLimit('horizontal')" :value="project.rows" aria-label="Number of rows" @change="setGuideCountValue('horizontal', $event)" />
              <Button class="btn compact" aria-label="Add row" :disabled="project.rows >= guideCountLimit('horizontal')" @click="setGuideCount('horizontal', 1)"><Plus :size="13" aria-hidden="true" /></Button>
            </div>
            <div class="count-control">
              <span>Cols</span>
              <Button class="btn compact" aria-label="Remove column" :disabled="project.columns <= 1" @click="setGuideCount('vertical', -1)"><Minus :size="13" aria-hidden="true" /></Button>
              <input class="guide-count-input" type="number" min="1" :max="guideCountLimit('vertical')" :value="project.columns" aria-label="Number of columns" @change="setGuideCountValue('vertical', $event)" />
              <Button class="btn compact" aria-label="Add column" :disabled="project.columns >= guideCountLimit('vertical')" @click="setGuideCount('vertical', 1)"><Plus :size="13" aria-hidden="true" /></Button>
            </div>
          </div>
          <div class="toolbar-group zoom-controls">
            <Button class="btn compact" aria-label="Zoom out" @click="project.zoom = Math.max(25, project.zoom - 10)"><ZoomOut :size="14" aria-hidden="true" /></Button>
            <span class="zoom-value">{{ project.zoom }}%</span>
            <Button class="btn compact" aria-label="Zoom in" @click="project.zoom = Math.min(200, project.zoom + 10)"><ZoomIn :size="14" aria-hidden="true" /></Button>
            <Button class="btn compact" @click="project.zoom = 100"><ScanEye :size="14" aria-hidden="true" />Fit</Button>
            <span class="zoom-hint">Wheel: zoom · middle-drag: pan</span>
          </div>
          <div class="toolbar-group export-controls">
            <Button class="btn" :disabled="!sourceImage" @click="exportSlices('png')"><Download :size="14" aria-hidden="true" />Export PNG</Button>
            <Button class="btn" :disabled="!sourceImage" @click="exportSlices('jpg')"><Download :size="14" aria-hidden="true" />Export JPG</Button>
            <Button class="btn" @click="switchWorkspace('animation')"><Film :size="14" aria-hidden="true" />Sprite animator</Button>
          </div>
        </div>
        <div class="slicer-layout" :style="{ '--slicer-panel-width': `${slicerPanelWidth}px` }">
          <section class="canvas-frame slicer-frame" @pointerdown="startCanvasPan" @pointermove="moveCanvasPan" @pointerup="endCanvasPan" @pointercancel="endCanvasPan">
            <div v-if="!sourceImage" class="empty-state">
              <span class="empty-icon">Sheet</span>
              <h2>Slice a sprite sheet</h2>
              <p>Open a sheet, add rows or columns, then drag guides to adjust the slices.</p>
              <Button class="btn primary" @click="chooseImage()"><ImagePlus :size="14" aria-hidden="true" />Choose sprite sheet</Button>
            </div>
            <div v-else class="canvas-viewport">
              <div class="ruler-top"><span>0 px</span><span>{{ sourceImage.naturalWidth }} px</span></div>
              <div class="slicer-canvas-row">
                <div class="ruler-side"><span v-for="line in project.horizontalLines" :key="line">{{ Math.round(line * sourceImage.naturalHeight / 100) }}</span></div>
                <canvas
                  ref="slicerCanvas"
                  class="slicer-canvas"
                  :style="{ transform: `scale(${project.zoom / 100})` }"
                  title="Scroll to zoom"
                  @wheel.prevent="zoomCanvas($event, 'slicer')"
                  @pointerdown="startGuideDrag"
                  @pointermove="moveGuideDrag"
                  @pointerup="endGuideDrag"
                  @pointercancel="endGuideDrag"
                ></canvas>
              </div>
              <p class="canvas-help">Drag guides to adjust · Row and column changes update the slice previews</p>
            </div>
          </section>
          <PanelResizeHandle side="right" label="slice preview" :width="slicerPanelWidth" :min="180" :max="480" @update:width="slicerPanelWidth = $event" />
          <SlicePreviewPanel
            :slices="slicePreviews"
            :total="totalSlices"
            :excluded-count="excludedAnimationCount"
            :page="slicerPreviewPage"
            :page-count="Math.max(1, Math.ceil(totalSlices / 48))"
            @change-page="changeSlicerPage"
            @remove-background="removeSliceBackground"
            @export-background="exportSliceBackground"
            @toggle-animation="toggleAnimationSlice"
          />
        </div>
      </section>

      <section v-else-if="workspace === 'sprite'" class="workspace">
        <div class="action-row">
          <Button class="btn" :disabled="!spriteUndo.length" @click="undoSprite"><Undo2 :size="14" aria-hidden="true" />Undo</Button>
          <Button class="btn" :disabled="!spriteRedo.length" @click="redoSprite"><Redo2 :size="14" aria-hidden="true" />Redo</Button>
          <Button class="btn" @click="newSprite"><FilePlus2 :size="14" aria-hidden="true" />New</Button>
          <AssetLibraryPicker :assets="imageAssets" label="Use image" @select="importSpriteFromLibrary" />
          <Button class="btn" @click="saveSpriteDraft"><Save :size="14" aria-hidden="true" />Save draft</Button>
          <Button class="btn primary" @click="exportSprite"><Download :size="14" aria-hidden="true" />Export PNG</Button>
          <span class="count-label">{{ spriteZoom }}% · wheel: zoom · middle-drag: pan</span>
        </div>
        <div class="sprite-layout" :style="{ '--sprite-tools-width': `${spriteToolsWidth}px`, '--sprite-inspector-width': `${spriteInspectorWidth}px` }">
          <SpriteToolsPanel
            :tool="spriteTool"
            :color="spriteColor"
            :mirror-x="spriteMirrorX"
            :mirror-y="spriteMirrorY"
            :size="spriteSize"
            @update:tool="spriteTool = $event"
            @update:color="spriteColor = $event"
            @update:mirror-x="spriteMirrorX = $event"
            @update:mirror-y="spriteMirrorY = $event"
            @resize="resizeSprite"
          />
          <PanelResizeHandle side="left" label="sprite tools" :width="spriteToolsWidth" :min="160" :max="340" @update:width="spriteToolsWidth = $event" />
          <section class="canvas-frame sprite-frame" @pointerdown="startCanvasPan" @pointermove="moveCanvasPan" @pointerup="endCanvasPan" @pointercancel="endCanvasPan">
            <canvas ref="spriteCanvas" class="sprite-canvas" :style="{ transform: `scale(${spriteZoom / 100})` }" title="Scroll to zoom" @wheel.prevent="zoomCanvas($event, 'sprite')" @pointerdown="startSpriteStroke" @pointermove="moveSpriteStroke" @pointerup="endSpriteStroke" @pointercancel="endSpriteStroke" @pointerleave="endSpriteStroke"></canvas>
          </section>
          <PanelResizeHandle class="sprite-inspector-resizer" side="right" label="sprite inspector" :width="spriteInspectorWidth" :min="190" :max="420" @update:width="spriteInspectorWidth = $event" />
          <aside class="side-panel inspector">
            <div class="panel-heading"><strong>Inspector</strong></div>
            <div class="sprite-preview">
              <div class="preview-heading">
                <span>Preview</span>
                <small>{{ spriteSize }} × {{ spriteSize }}</small>
              </div>
              <canvas ref="spritePreviewCanvas" class="sprite-preview-canvas" aria-label="Live sprite preview"></canvas>
            </div>
            <div class="inspector-stat"><span>Canvas</span><strong>{{ spriteSize }} × {{ spriteSize }} px</strong></div>
            <div class="inspector-stat"><span>Filled pixels</span><strong>{{ filledSpritePixels }}</strong></div>
            <div class="inspector-stat"><span>Output</span><strong>Transparent PNG</strong></div>
            <div class="hint-card">Drag to draw. Use fill for connected regions and eyedropper to sample a painted pixel.</div>
          </aside>
        </div>
      </section>

      <section v-else-if="workspace === 'animation'" class="workspace">
        <SpriteAnimationWorkspace
          :slices="animationSlices"
          :source-image="animationSourceImage"
          :source-name="project.imageName"
          @open-slicer="switchWorkspace('slicer')"
          @asset-export="saveAnimationAsset"
        />
      </section>

      <section v-else-if="workspace === 'map'" class="workspace map-workspace">
        <div class="toolbar-wrap">
          <Button class="btn" :disabled="mapView !== 'top'" @click="newMap"><FilePlus2 :size="14" aria-hidden="true" />New map</Button>
          <AssetLibraryPicker :assets="imageAssets" label="Shared tilesets" @select="addMapTilesetFromLibrary" />
          <Button class="btn" @click="chooseMapView('iso')"><Gamepad2 :size="14" aria-hidden="true" />3D preview</Button>
          <Button class="btn" @click="saveMap(true)"><Save :size="14" aria-hidden="true" />Save map</Button>
          <Button class="btn primary" @click="exportCurrent('png')"><Download :size="14" aria-hidden="true" />Export PNG</Button>
          <span class="toolbar-separator"></span>
          <Button v-for="tool in ['pencil', 'eraser', 'fill', 'eyedropper']" :key="tool" class="btn compact" :class="{ selected: mapTool === tool }" :disabled="mapView !== 'top'" @click="mapTool = tool"><component :is="mapToolIcons[tool]" :size="14" aria-hidden="true" />{{ tool[0].toUpperCase() + tool.slice(1) }}</Button>
          <label class="check-row grid-toggle"><input v-model="mapGridVisible" type="checkbox" :disabled="mapView !== 'top'" @change="drawMapPreview" /> Grid</label>
          <div class="map-toolbar-zoom">
            <Button class="btn compact" aria-label="Zoom out" @click="mapZoom = Math.max(25, mapZoom - 10)"><ZoomOut :size="14" aria-hidden="true" /></Button>
            <span>{{ mapZoom }}%</span>
            <Button class="btn compact" aria-label="Zoom in" @click="mapZoom = Math.min(400, mapZoom + 10)"><ZoomIn :size="14" aria-hidden="true" /></Button>
            <Button class="btn compact" @click="mapZoom = 100"><ScanEye :size="14" aria-hidden="true" />Fit</Button>
          </div>
          <span class="count-label">{{ mapZoom }}% · wheel: zoom · middle-drag: pan · {{ mapViewLabel }}</span>
        </div>
        <div class="map-main" :style="{ '--map-inspector-width': `${mapInspectorWidth}px` }">
          <section class="canvas-frame map-frame" @pointerdown="startCanvasPan" @pointermove="moveCanvasPan" @pointerup="endCanvasPan" @pointercancel="endCanvasPan" @contextmenu.prevent="openMapContextMenu" @click="closeMapContextMenu">
            <div class="canvas-viewport">
              <canvas ref="mapCanvas" class="map-canvas" :style="{ transform: `scale(${mapZoom / 100})` }" title="Scroll to zoom" @wheel.prevent="zoomCanvas($event, 'map')" @pointerdown="startMapStroke" @pointermove="moveMapStroke" @pointerup="endMapStroke" @pointercancel="endMapStroke" @pointerleave="mapHovered = null; drawMapPreview()"></canvas>
            </div>
            <div v-if="!mapHasPaintedTiles" class="map-empty-prompt">
              <span v-if="mapDoc.tilesets.length">Choose a tile from the atlas below, then click or drag on the map to place it.</span>
              <span v-else>Import a tileset image, then choose a tile from the atlas below.</span>
            </div>
            <div
              v-if="mapContextMenu.open"
              class="map-view-menu"
              :style="{ left: `${mapContextMenu.x}px`, top: `${mapContextMenu.y}px` }"
              role="menu"
              @click.stop
            >
              <div class="map-menu-title">MAP VIEW</div>
              <Button unstyled role="menuitem" @click="chooseMapView('top')">Top-down editor</Button>
              <Button unstyled role="menuitem" @click="chooseMapView('iso')">Open 3D preview</Button>
            </div>
          </section>
          <PanelResizeHandle side="right" label="map inspector" :width="mapInspectorWidth" :min="190" :max="440" @update:width="mapInspectorWidth = $event" />
          <aside class="side-panel map-inspector" :class="{ 'read-only-view': mapView !== 'top' }" :inert="mapView !== 'top'">
            <MapSizePanel
              :width="mapWidthInput"
              :height="mapHeightInput"
              @update:width="mapWidthInput = $event"
              @update:height="mapHeightInput = $event"
              @apply="resizeMap"
            />
            <div class="panel-label layer-heading"><Layers :size="13" aria-hidden="true" />LAYERS <Button class="icon-button" title="Add layer" aria-label="Add layer" @click="addMapLayer"><Plus :size="14" aria-hidden="true" /></Button></div>
            <div class="layer-list">
              <div v-for="(layer, index) in mapDoc.layers" :key="layer.id" class="layer-row" :class="{ active: mapLayer === index }">
                <Button class="layer-name" @click="mapLayer = index">{{ layer.name }}</Button>
                <Button class="icon-button layer-action" :title="layer.visible ? 'Hide layer' : 'Show layer'" :aria-label="layer.visible ? 'Hide layer' : 'Show layer'" @click="toggleMapLayerVisibility(layer)"><component :is="layer.visible ? Eye : EyeOff" :size="14" aria-hidden="true" /></Button>
                <Button class="icon-button layer-action" :disabled="mapDoc.layers.length === 1" title="Delete layer" aria-label="Delete layer" @click="deleteMapLayer(index)"><Trash2 :size="14" aria-hidden="true" /></Button>
              </div>
            </div>
            <MapTilesetSidebar
              :tilesets="mapDoc.tilesets"
              :selected-tileset-id="selectedTilesetId"
              :tile-width="mapSourceTileWidth"
              :tile-height="mapSourceTileHeight"
              @import="addMapTileset()"
              @drop-file="addMapTileset"
              @select-tileset="selectMapTileset"
              @remove-tileset="removeMapTileset"
              @update:tile-width="mapSourceTileWidth = $event"
              @update:tile-height="mapSourceTileHeight = $event"
            />
          </aside>
        </div>
        <MapAtlasDock
          :tileset="selectedTileset"
          :tiles="activeMapTiles"
          :selection="mapBrushRegion"
          @select-area="selectMapRegion"
        />
        <Dialog
          :open="mapView !== 'top'"
          :label="mapViewLabel"
          panel-class="map-view-dialog"
          backdrop-class="map-dialog-backdrop"
          @close="closeMapViewDialog"
        >
          <header class="map-view-dialog-header">
            <div><strong>Top-down 3D preview</strong><small>Isometric projection · read-only</small></div>
            <div class="map-view-zoom">
              <Button class="btn compact" aria-label="Zoom out" @click="mapProjectionZoom = Math.max(25, mapProjectionZoom - 10)"><ZoomOut :size="14" aria-hidden="true" /></Button>
              <span>{{ mapProjectionZoom }}%</span>
              <Button class="btn compact" aria-label="Zoom in" @click="mapProjectionZoom = Math.min(400, mapProjectionZoom + 10)"><ZoomIn :size="14" aria-hidden="true" /></Button>
              <Button class="btn compact" @click="mapProjectionZoom = 100"><ScanEye :size="14" aria-hidden="true" />Fit</Button>
            </div>
            <Button class="icon-button" aria-label="Close view" title="Close view" @click="closeMapViewDialog"><X :size="14" aria-hidden="true" /></Button>
          </header>
          <div class="map-projection-stage" @pointerdown="startCanvasPan" @pointermove="moveCanvasPan" @pointerup="endCanvasPan" @pointercancel="endCanvasPan">
            <canvas
              ref="mapProjectionCanvas"
              class="map-projection-canvas"
              :style="{ transform: `scale(${mapProjectionZoom / 100})` }"
              title="Scroll to zoom"
              @wheel.prevent="zoomCanvas($event, 'map-preview')"
            ></canvas>
            <div v-if="!mapHasPaintedTiles" class="map-preview-empty">Paint tiles in the top-down editor to see them here.</div>
          </div>
          <footer class="map-view-dialog-footer">
            <span class="muted">Map data is unchanged · middle-drag to pan</span>
            <Button class="btn" @click="closeMapViewDialog">Back to top-down editing</Button>
          </footer>
        </Dialog>
      </section>

      <section v-else-if="workspace === 'game-engine'" class="workspace game-engine-workspace">
        <GameEngineEditor @feedback="openFeedback" />
      </section>

      <section v-else class="workspace bg-workspace">
        <div class="toolbar-wrap">
          <Button class="btn" @click="chooseBackgroundImage()"><ImagePlus :size="14" aria-hidden="true" />Choose image</Button>
          <AssetLibraryPicker :assets="imageAssets" label="Use shared image" @select="chooseBackgroundFromLibrary" />
          <Button class="btn primary" :disabled="!bgImage" @click="processBackground"><WandSparkles :size="14" aria-hidden="true" />Remove background</Button>
          <Button class="btn" :disabled="!bgProcessed" @click="exportBackground"><Download :size="14" aria-hidden="true" />Export PNG</Button>
          <span class="muted">{{ bgImageName || "Edge-connected color removal · hard alpha threshold" }}</span>
          <span class="count-label">{{ bgZoom }}% · wheel: zoom · middle-drag: pan</span>
        </div>
        <div class="bg-layout" :style="{ '--background-settings-width': `${backgroundSettingsWidth}px` }">
          <section class="canvas-frame bg-frame" @pointerdown="startCanvasPan" @pointermove="moveCanvasPan" @pointerup="endCanvasPan" @pointercancel="endCanvasPan">
            <div v-if="!bgImage" class="empty-state">
              <span class="empty-icon">BG</span><h2>Remove a flat background</h2><p>Sample edge-connected pixels and export a transparent PNG.</p>
              <Button class="btn primary" @click="chooseBackgroundImage()"><ImagePlus :size="14" aria-hidden="true" />Choose image</Button>
            </div>
            <div v-else class="canvas-viewport"><canvas ref="bgCanvas" class="bg-canvas" :style="{ transform: `scale(${bgZoom / 100})` }" title="Scroll to zoom" @wheel.prevent="zoomCanvas($event, 'background')"></canvas></div>
          </section>
          <PanelResizeHandle side="right" label="background settings" :width="backgroundSettingsWidth" :min="180" :max="420" @update:width="backgroundSettingsWidth = $event" />
          <BackgroundSettings
            :tolerance="bgTolerance"
            :alpha-cutoff="bgAlphaCutoff"
            :trim-fringe="bgTrimFringe"
            @update:tolerance="updateBackgroundSetting('tolerance', $event)"
            @update:alpha-cutoff="updateBackgroundSetting('alphaCutoff', $event)"
            @update:trim-fringe="updateBackgroundSetting('trimFringe', $event)"
          />
        </div>
      </section>

      <footer class="statusbar"><span class="status-led"></span><span>{{ statusMessage }}</span><span class="status-spacer"></span><span>FRAMESLICE DESKTOP</span></footer>
    </div>
    <Dialog
      :open="settingsDialogOpen"
      label="Account settings"
      size="sm"
      panel-class="map-view-dialog account-settings-dialog"
      backdrop-class="map-dialog-backdrop account-dialog-backdrop"
      @close="closeSettingsDialog"
    >
        <header class="map-view-dialog-header">
          <div><strong>Account settings</strong><small>Manage your sign-in profile.</small></div>
          <Button variant="ghost" size="icon" aria-label="Close dialog" @click="closeSettingsDialog"><X :size="15" aria-hidden="true" /></Button>
        </header>
        <div class="account-settings-details">
          <div><span>Display name</span><strong>{{ user?.name }}</strong></div>
          <div><span>Email address</span><strong>{{ user?.email }}</strong></div>
          <p class="muted">Your display name is saved to your account. Projects remain stored on this device.</p>
        </div>
        <footer class="map-view-dialog-footer">
          <Button variant="outline" @click="openProfileEditor">Change profile</Button>
          <Button variant="primary" @click="closeSettingsDialog">Done</Button>
        </footer>
    </Dialog>
    <Dialog
      :open="profileDialogOpen"
      label="Change profile"
      size="sm"
      panel-class="map-view-dialog account-profile-dialog"
      backdrop-class="map-dialog-backdrop account-dialog-backdrop"
      @close="closeProfileEditor"
    >
      <form class="account-profile-form" @submit.prevent="saveProfile">
        <header class="map-view-dialog-header">
          <div><strong>Change profile</strong><small>Update the display name for your account.</small></div>
          <Button variant="ghost" size="icon" type="button" aria-label="Close dialog" @click="closeProfileEditor"><X :size="15" aria-hidden="true" /></Button>
        </header>
        <label class="field-label">Display name
          <Input v-model="profileName" autocomplete="name" maxlength="100" required />
        </label>
        <label class="field-label">Email address
          <Input v-model="profileEmail" type="email" autocomplete="email" readonly />
        </label>
        <p v-if="profileError" class="error-text">{{ profileError }}</p>
        <footer class="map-view-dialog-footer account-dialog-actions">
          <Button variant="outline" type="button" @click="closeProfileEditor">Cancel</Button>
          <Button variant="primary" type="submit" :disabled="savingProfile">
            {{ savingProfile ? "Saving…" : "Save changes" }}
          </Button>
        </footer>
      </form>
    </Dialog>
    <div v-if="toast" class="toast">{{ toast }}</div>
  </div>
</template>
