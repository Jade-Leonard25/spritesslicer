import { Application, Container, Graphics, Rectangle, Sprite, Texture } from "pixi.js";
import { Camera } from "../Camera";
import { Scene } from "../Scene";
import { getSpriteFrameRect, type SpriteFrameSettings } from "../spriteFrames";

const WORLD_WIDTH = 3200;
const WORLD_HEIGHT = 2400;

export interface MovementControllerConfig {
  targetId: string;
  moveUp: string;
  moveDown: string;
  moveLeft: string;
  moveRight: string;
  movementSpeed: number;
}

export type ViewportTool = "select" | "move" | "rotate" | "scale";

type ImageSpriteState = {
  sprite: Sprite;
  url: string;
  texture: Texture;
  frameTexture: Texture | null;
  previewFrameTexture: Texture | null;
  columns: number;
  rows: number;
  frame: number;
  marginLeft: number;
  marginTop: number;
  marginRight: number;
  marginBottom: number;
  spacingX: number;
  spacingY: number;
  animationPlaying: boolean;
  animationFps: number;
  animationElapsed: number;
};

async function loadPixiTexture(imageUrl: string): Promise<Texture> {
  const image = new Image();
  image.src = imageUrl;
  try {
    await image.decode();
  } catch {
    throw new Error("The imported image could not be decoded.");
  }
  if (!image.naturalWidth || !image.naturalHeight) {
    throw new Error("The imported image has no drawable pixels.");
  }
  const texture = Texture.from(image, true);
  if (texture.destroyed || !texture.source) {
    texture.destroy(true);
    throw new Error("The imported image did not produce a usable PixiJS texture.");
  }
  return texture;
}

export class EmptyEditorScene extends Scene {
  private readonly grid = new Graphics();
  private readonly nodeContainers = new Map<string, Container>();
  private readonly editorMarkers = new Map<string, Graphics>();
  private readonly imageSprites = new Map<string, ImageSpriteState>();
  private readonly imagePreviewFrames = new Map<string, number>();
  private camera: Camera | null = null;
  private gridSize = 32;
  private draggedSpriteId: string | null = null;
  private dragOffset = { x: 0, y: 0 };
  private activeTool: ViewportTool = "select";
  private snapToGrid = false;
  private dragStartPoint = { x: 0, y: 0 };
  private dragRotation = 0;
  private dragScale = 1;
  private movementControllers: MovementControllerConfig[] = [];
  private pressedKeys = new Set<string>();
  private running = false;
  private readonly handleMovementKeyDown = (event: KeyboardEvent): void => {
    if (!this.running || this.isEditableTarget(event.target)) return;
    const key = event.key.toLowerCase();
    if (!this.isMovementKey(key)) return;
    this.pressedKeys.add(key);
    event.preventDefault();
  };
  private readonly handleMovementKeyUp = (event: KeyboardEvent): void => {
    this.pressedKeys.delete(event.key.toLowerCase());
  };
  private readonly clearPressedKeys = (): void => {
    this.pressedKeys.clear();
  };

  public constructor(
    private readonly onZoomChange?: (zoom: number) => void,
    private readonly onNodeSelect?: (id: string) => void,
    private readonly onNodeMove?: (
      id: string,
      x: number,
      y: number,
      rotation?: number,
      scale?: number,
    ) => void,
    private readonly onCameraMove?: (position: { x: number; y: number }) => void,
  ) {
    super();
  }

  protected override onInit(app: Application): void {
    this.groundLayer.addChild(
      new Graphics()
        .rect(-WORLD_WIDTH / 2, -WORLD_HEIGHT / 2, WORLD_WIDTH, WORLD_HEIGHT)
        .fill(0x4c4c4c),
    );
    this.tileLayer.addChild(this.grid);
    this.effectsLayer.addChild(
      new Graphics()
        .moveTo(-WORLD_WIDTH / 2, 0)
        .lineTo(WORLD_WIDTH / 2, 0)
        .stroke({ color: 0xc65353, alpha: 0.9, width: 1 })
        .moveTo(0, -WORLD_HEIGHT / 2)
        .lineTo(0, WORLD_HEIGHT / 2)
        .stroke({ color: 0x6ab278, alpha: 0.9, width: 1 }),
    );
    this.drawGrid();

    this.camera = new Camera(app, this.worldContainer, this.onZoomChange, this.onCameraMove);
    this.camera.setBounds(-WORLD_WIDTH / 2, -WORLD_HEIGHT / 2, WORLD_WIDTH, WORLD_HEIGHT);
    this.camera.setPosition(0, 0);
  }

  public override update(dt: number): void {
    this.camera?.update(dt);
    for (const [id, image] of this.imageSprites) {
      if (!image.animationPlaying) continue;
      image.animationElapsed += dt;
      const frameDuration = 1 / image.animationFps;
      if (image.animationElapsed < frameDuration) continue;
      image.animationElapsed %= frameDuration;
      this.setImageFrame(id, {
        columns: image.columns,
        rows: image.rows,
        frame: (image.frame + 1) % (image.columns * image.rows),
        marginLeft: image.marginLeft,
        marginTop: image.marginTop,
        marginRight: image.marginRight,
        marginBottom: image.marginBottom,
        spacingX: image.spacingX,
        spacingY: image.spacingY,
      });
    }
    if (!this.running || !this.pressedKeys.size) return;
    const elapsed = Math.min(Math.max(dt, 0), 0.1);
    for (const controller of this.movementControllers) {
      const target = this.nodeContainers.get(controller.targetId);
      if (!target || target.destroyed) continue;
      const horizontal =
        Number(this.isPressed(controller.moveRight)) - Number(this.isPressed(controller.moveLeft));
      const vertical =
        Number(this.isPressed(controller.moveDown)) - Number(this.isPressed(controller.moveUp));
      if (horizontal === 0 && vertical === 0) continue;
      const length = Math.hypot(horizontal, vertical);
      target.x += (horizontal / length) * controller.movementSpeed * elapsed;
      target.y += (vertical / length) * controller.movementSpeed * elapsed;
      this.onNodeMove?.(controller.targetId, target.x, target.y);
    }
  }

  public setMovementControllers(controllers: MovementControllerConfig[]): void {
    this.movementControllers = controllers.filter(
      (controller) =>
        Number.isFinite(controller.movementSpeed) &&
        controller.movementSpeed >= 1 &&
        controller.movementSpeed <= 2000 &&
        this.nodeContainers.has(controller.targetId),
    );
    this.pressedKeys.clear();
  }

  public setRunning(running: boolean): void {
    if (this.running === running) return;
    this.running = running;
    this.pressedKeys.clear();
    if (running) {
      window.addEventListener("keydown", this.handleMovementKeyDown);
      window.addEventListener("keyup", this.handleMovementKeyUp);
      window.addEventListener("blur", this.clearPressedKeys);
    } else {
      window.removeEventListener("keydown", this.handleMovementKeyDown);
      window.removeEventListener("keyup", this.handleMovementKeyUp);
      window.removeEventListener("blur", this.clearPressedKeys);
    }
  }

  public setGridVisible(visible: boolean): void {
    this.grid.visible = visible;
  }

  public setToolMode(mode: ViewportTool): void {
    this.activeTool = mode;
    for (const [id, node] of this.nodeContainers) {
      if (node.destroyed) continue;
      node.cursor = mode === "select" ? "pointer" : "grab";
      if (this.draggedSpriteId === id) {
        this.draggedSpriteId = null;
        node.cursor = mode === "select" ? "pointer" : "grab";
      }
    }
  }

  public setSnapToGrid(enabled: boolean): void {
    this.snapToGrid = enabled;
  }

  public setCameraMode(mode: "follow" | "free"): void {
    this.camera?.setDragEnabled(mode === "free");
    if (mode === "free") this.camera?.clearFollow();
  }

  public setGridSize(size: number): void {
    if (!Number.isFinite(size) || size < 8 || size > 256) {
      throw new Error("Grid size must be between 8 and 256 pixels.");
    }
    if (size === this.gridSize) return;
    this.gridSize = size;
    this.drawGrid();
  }

  public setZoom(zoom: number): void {
    this.camera?.setZoom(zoom);
  }

  public setCameraPosition(x: number, y: number): void {
    this.camera?.setPosition(x, y);
  }

  public resetView(): void {
    this.camera?.setPosition(0, 0);
    this.camera?.resetZoom();
  }

  public screenToWorld(clientX: number, clientY: number): { x: number; y: number } {
    if (!this.camera) throw new Error("The 2D camera is not ready.");
    return this.camera.screenToWorldClient(clientX, clientY);
  }

  public worldToNodeLocal(
    id: string,
    worldX: number,
    worldY: number,
  ): { x: number; y: number } {
    const node = this.nodeContainers.get(id);
    if (!node || node.destroyed) throw new Error("The target node is no longer in the scene.");
    return node.toLocal({ x: worldX, y: worldY }, this.worldContainer);
  }

  public addEditorNode(
    id: string,
    type: string,
    x: number,
    y: number,
    parentId: string | null,
  ): void {
    if (this.nodeContainers.has(id)) return;
    const parent = parentId ? this.nodeContainers.get(parentId) : null;
    if (parentId && !parent) {
      throw new Error("The parent node must be added to the 2D scene first.");
    }
    const node = new Container();
    node.position.set(x, y);
    node.hitArea = new Rectangle(-12, -12, 24, 24);
    (parent ?? this.entityLayer).addChild(node);
    this.nodeContainers.set(id, node);
    const marker = new Graphics();
    const tint = type === "Camera2D" ? 0x78b8ff : type.includes("Body") ? 0xf0a875 : 0xb9a2ff;
    if (type === "Camera2D") {
      marker.circle(0, 0, 10).stroke({ color: tint, width: 2 });
      marker.moveTo(-5, 0).lineTo(5, 0).moveTo(0, -5).lineTo(0, 5).stroke({ color: tint, width: 1.5 });
    } else if (type.includes("Shape") || type.includes("Rect") || type.includes("Body")) {
      marker.rect(-8, -8, 16, 16).stroke({ color: tint, width: 2 });
    } else {
      marker.moveTo(0, -10).lineTo(10, 0).lineTo(0, 10).lineTo(-10, 0).closePath();
      marker.stroke({ color: tint, width: 2 });
    }
    node.addChild(marker);
    this.bindNodeInteraction(id, node);
    this.editorMarkers.set(id, marker);
  }

  public async addImageAsset(
    id: string,
    imageUrl: string,
  ): Promise<void> {
    const texture = await loadPixiTexture(imageUrl);
    const existing = this.imageSprites.get(id);
    const container = this.nodeContainers.get(id);
    if (!container || container.destroyed) {
      texture.destroy(true);
      throw new Error("The sprite node is no longer available in the 2D scene.");
    }
    if (existing) {
      const previousUrl = existing.url;
      const previousTexture = existing.texture;
      const replacement = new Sprite(texture);
      replacement.anchor.set(0.5);
      replacement.eventMode = "static";
      replacement.position.set(0, 0);
      container.addChild(replacement);
      existing.sprite.removeFromParent();
      if (!existing.sprite.destroyed) {
        existing.sprite.destroy({ texture: false, textureSource: false });
      }
      existing.frameTexture?.destroy(false);
      existing.frameTexture = null;
      existing.previewFrameTexture?.destroy(false);
      existing.previewFrameTexture = null;
      existing.texture = texture;
      existing.url = imageUrl;
      existing.columns = 1;
      existing.rows = 1;
      existing.frame = 0;
      existing.sprite = replacement;
      this.applyImagePreviewFrame(id, existing);
      container.hitArea = null;
      if (!previousTexture.destroyed) previousTexture.destroy(true);
      URL.revokeObjectURL(previousUrl);
      return;
    }

    const marker = this.editorMarkers.get(id);
    if (marker) {
      marker.removeFromParent();
      marker.destroy();
      this.editorMarkers.delete(id);
    }
    const sprite = new Sprite(texture);
    sprite.anchor.set(0.5);
    sprite.eventMode = "static";
    sprite.position.set(0, 0);
    container.hitArea = null;
    container.addChild(sprite);
    this.imageSprites.set(id, {
      sprite,
      url: imageUrl,
      texture,
      frameTexture: null,
      previewFrameTexture: null,
      columns: 1,
      rows: 1,
      frame: 0,
      marginLeft: 0,
      marginTop: 0,
      marginRight: 0,
      marginBottom: 0,
      spacingX: 0,
      spacingY: 0,
      animationPlaying: false,
      animationFps: 8,
      animationElapsed: 0,
    });
    const image = this.imageSprites.get(id);
    if (image) this.applyImagePreviewFrame(id, image);
  }

  public setImageFrame(
    id: string,
    settings: SpriteFrameSettings,
  ): void {
    const image = this.imageSprites.get(id);
    if (!image) return;
    const { columns, rows, frame } = settings;
    const rect = getSpriteFrameRect(image.texture.width, image.texture.height, settings);

    image.frameTexture?.destroy(false);
    image.frameTexture = null;
    image.columns = columns;
    image.rows = rows;
    image.frame = frame;
    image.marginLeft = settings.marginLeft ?? 0;
    image.marginTop = settings.marginTop ?? 0;
    image.marginRight = settings.marginRight ?? 0;
    image.marginBottom = settings.marginBottom ?? 0;
    image.spacingX = settings.spacingX ?? 0;
    image.spacingY = settings.spacingY ?? 0;
    image.animationElapsed = 0;
    if (
      columns === 1 &&
      rows === 1 &&
      image.marginLeft === 0 &&
      image.marginTop === 0 &&
      image.marginRight === 0 &&
      image.marginBottom === 0
    ) {
      this.updateImageSpriteTexture(image);
      this.applyImagePreviewFrame(id, image);
      return;
    }

    image.frameTexture = new Texture({
      source: image.texture.source,
      frame: new Rectangle(rect.x, rect.y, rect.width, rect.height),
    });
    this.updateImageSpriteTexture(image);
    this.applyImagePreviewFrame(id, image);
  }

  public setImagePreviewFrame(id: string, frame: number | null): void {
    if (frame === null) {
      this.imagePreviewFrames.delete(id);
      const image = this.imageSprites.get(id);
      if (!image) return;
      image.previewFrameTexture?.destroy(false);
      image.previewFrameTexture = null;
      this.updateImageSpriteTexture(image);
      return;
    }

    if (!Number.isInteger(frame) || frame < 0) return;
    this.imagePreviewFrames.set(id, frame);
    const image = this.imageSprites.get(id);
    if (image) this.applyImagePreviewFrame(id, image);
  }

  public setImageAnimation(
    id: string,
    settings: { playing: boolean; fps: number },
  ): void {
    const image = this.imageSprites.get(id);
    if (!image) return;
    if (!Number.isFinite(settings.fps) || settings.fps < 1 || settings.fps > 60) {
      throw new Error("Sprite animation FPS must be between 1 and 60.");
    }
    image.animationPlaying = settings.playing;
    image.animationFps = settings.fps;
    image.animationElapsed = 0;
  }

  public setNodeTransform(
    id: string,
    transform: { x?: number; y?: number; rotation?: number; scale?: number },
  ): void {
    const node = this.nodeContainers.get(id);
    if (!node) return;
    if (transform.x !== undefined) node.x = transform.x;
    if (transform.y !== undefined) node.y = transform.y;
    if (transform.rotation !== undefined) node.rotation = (transform.rotation * Math.PI) / 180;
    if (transform.scale !== undefined) node.scale.set(transform.scale);
  }

  public setNodeVisible(id: string, visible: boolean): void {
    const node = this.nodeContainers.get(id);
    if (node) node.visible = visible;
  }

  public clearImageAsset(id: string): void {
    this.imagePreviewFrames.delete(id);
    const image = this.imageSprites.get(id);
    if (!image) return;
    this.imageSprites.delete(id);
    if (this.draggedSpriteId === id) this.draggedSpriteId = null;
    image.frameTexture?.destroy(false);
    image.previewFrameTexture?.destroy(false);
    image.sprite.removeFromParent();
    if (!image.sprite.destroyed) {
      image.sprite.destroy({ texture: false, textureSource: false });
    }
    if (!image.texture.destroyed) image.texture.destroy(true);
    URL.revokeObjectURL(image.url);

    const node = this.nodeContainers.get(id);
    if (!node || node.destroyed) return;
    const marker = new Graphics()
      .moveTo(0, -10)
      .lineTo(10, 0)
      .lineTo(0, 10)
      .lineTo(-10, 0)
      .closePath()
      .stroke({ color: 0xb9a2ff, width: 2 });
    node.hitArea = new Rectangle(-12, -12, 24, 24);
    node.addChild(marker);
    this.editorMarkers.set(id, marker);
  }

  public reparentEditorNode(id: string, parentId: string): void {
    const node = this.nodeContainers.get(id);
    const parent = this.nodeContainers.get(parentId);
    if (!node || !parent || node.destroyed || parent.destroyed) {
      throw new Error("Both nodes must exist in the 2D scene before reparenting.");
    }
    let ancestor: Container | null = parent;
    while (ancestor) {
      if (ancestor === node) throw new Error("A node cannot be moved under itself or one of its children.");
      ancestor = ancestor.parent;
    }

    const worldPosition = node.getGlobalPosition();
    parent.addChild(node);
    node.position.copyFrom(parent.toLocal(worldPosition));
  }

  public removeEditorNode(id: string): void {
    const image = this.imageSprites.get(id);
    this.draggedSpriteId = this.draggedSpriteId === id ? null : this.draggedSpriteId;
    if (image) {
      this.imageSprites.delete(id);
      this.imagePreviewFrames.delete(id);
      image.frameTexture?.destroy(false);
      image.previewFrameTexture?.destroy(false);
      image.sprite.removeFromParent();
      if (!image.sprite.destroyed) {
        image.sprite.destroy({ texture: false, textureSource: false });
      }
      if (!image.texture.destroyed) image.texture.destroy(true);
      URL.revokeObjectURL(image.url);
    }
    const node = this.nodeContainers.get(id);
    node?.removeFromParent();
    node?.destroy({ children: true, texture: false, textureSource: false });
    this.nodeContainers.delete(id);
    this.editorMarkers.delete(id);
  }

  public async clearEditorNodes(): Promise<void> {
    await this.clearImageAssets();
    const nodes = new Set(this.nodeContainers.values());
    const roots = [...nodes].filter((node) => !nodes.has(node.parent as Container));
    for (const node of roots) {
      node.removeFromParent();
      node.destroy({ children: true, texture: false, textureSource: false });
    }
    this.nodeContainers.clear();
    this.editorMarkers.clear();
  }

  public async clearImageAssets(): Promise<void> {
    const loadedAssets = [...this.imageSprites.values()];
    this.imageSprites.clear();
    this.imagePreviewFrames.clear();
    for (const { sprite, url, texture, frameTexture, previewFrameTexture } of loadedAssets) {
      frameTexture?.destroy(false);
      previewFrameTexture?.destroy(false);
      sprite.removeFromParent();
      if (!sprite.destroyed) {
        sprite.destroy({ texture: false, textureSource: false });
      }
      if (!texture.destroyed) texture.destroy(true);
      URL.revokeObjectURL(url);
    }
  }

  protected override onDestroy(): void {
    this.setRunning(false);
    void this.clearEditorNodes().catch((error: unknown) => {
      console.error("Could not release imported scene textures:", error);
    });
    this.camera?.destroy();
    this.camera = null;
  }

  private applyImagePreviewFrame(
    id: string,
    image: ImageSpriteState,
  ): void {
    const frame = this.imagePreviewFrames.get(id);
    if (frame === undefined) return;
    if (frame >= image.columns * image.rows) {
      image.previewFrameTexture?.destroy(false);
      image.previewFrameTexture = null;
      this.updateImageSpriteTexture(image);
      return;
    }

    const rect = getSpriteFrameRect(image.texture.width, image.texture.height, {
      columns: image.columns,
      rows: image.rows,
      frame,
      marginLeft: image.marginLeft,
      marginTop: image.marginTop,
      marginRight: image.marginRight,
      marginBottom: image.marginBottom,
      spacingX: image.spacingX,
      spacingY: image.spacingY,
    });
    image.previewFrameTexture?.destroy(false);
    image.previewFrameTexture = new Texture({
      source: image.texture.source,
      frame: new Rectangle(rect.x, rect.y, rect.width, rect.height),
    });
    this.updateImageSpriteTexture(image);
  }

  private updateImageSpriteTexture(
    image: ImageSpriteState,
  ): void {
    image.sprite.texture =
      image.previewFrameTexture ?? image.frameTexture ?? image.texture;
  }

  private drawGrid(): void {
    this.grid.clear();
    const halfWidth = WORLD_WIDTH / 2;
    const halfHeight = WORLD_HEIGHT / 2;
    for (let x = 0; x <= halfWidth; x += this.gridSize) {
      this.grid.moveTo(x, -halfHeight).lineTo(x, halfHeight);
      if (x !== 0) {
        this.grid.moveTo(-x, -halfHeight).lineTo(-x, halfHeight);
      }
    }
    for (let y = 0; y <= halfHeight; y += this.gridSize) {
      this.grid.moveTo(-halfWidth, y).lineTo(halfWidth, y);
      if (y !== 0) {
        this.grid.moveTo(-halfWidth, -y).lineTo(halfWidth, -y);
      }
    }
    this.grid.stroke({ color: 0x343642, alpha: 0.62, width: 1 });
    this.grid
      .rect(-halfWidth, -halfHeight, WORLD_WIDTH, WORLD_HEIGHT)
      .stroke({ color: 0x77798b, alpha: 0.75, width: 2 });
  }

  private bindNodeInteraction(id: string, node: Container): void {
    node.eventMode = "static";
    node.cursor = "pointer";
    node.on("pointerdown", (event) => {
      if (event.button !== 0) return;
      const pointer = node.parent?.toLocal(event.global);
      if (!pointer) return;
      this.onNodeSelect?.(id);
      event.preventDefault();
      event.stopPropagation();
      if (this.activeTool === "select") return;
      this.draggedSpriteId = id;
      this.dragOffset = { x: node.x - pointer.x, y: node.y - pointer.y };
      this.dragStartPoint = pointer;
      this.dragRotation = node.rotation;
      this.dragScale = node.scale.x;
      node.cursor = "grabbing";
    });
    node.on("globalpointermove", (event) => {
      if (this.draggedSpriteId !== id) return;
      const pointer = node.parent?.toLocal(event.global);
      if (!pointer) return;
      if (this.activeTool === "move") {
        let x = pointer.x + this.dragOffset.x;
        let y = pointer.y + this.dragOffset.y;
        if (this.snapToGrid) {
          const parent = node.parent;
          if (parent) {
            const worldPosition = this.worldContainer.toLocal(parent.toGlobal({ x, y }));
            const snappedWorld = {
              x: Math.round(worldPosition.x / this.gridSize) * this.gridSize,
              y: Math.round(worldPosition.y / this.gridSize) * this.gridSize,
            };
            const localPosition = parent.toLocal(this.worldContainer.toGlobal(snappedWorld));
            x = localPosition.x;
            y = localPosition.y;
          }
        }
        node.position.set(x, y);
      } else if (this.activeTool === "rotate") {
        let rotation = this.dragRotation + (pointer.x - this.dragStartPoint.x) * 0.01;
        if (this.snapToGrid) {
          const step = Math.PI / 12;
          rotation = Math.round(rotation / step) * step;
        }
        node.rotation = rotation;
      } else if (this.activeTool === "scale") {
        const scale = Math.max(0.05, Math.min(20, this.dragScale + (pointer.x - this.dragStartPoint.x) / 100));
        const snappedScale = this.snapToGrid ? Math.round(scale * 10) / 10 : scale;
        node.scale.set(Math.max(0.05, snappedScale));
      }
      this.onNodeMove?.(id, node.x, node.y, (node.rotation * 180) / Math.PI, node.scale.x);
    });
    const finishDrag = () => {
      if (this.draggedSpriteId !== id) return;
      this.draggedSpriteId = null;
      node.cursor = this.activeTool === "select" ? "pointer" : "grab";
    };
    node.on("pointerup", finishDrag);
    node.on("pointerupoutside", finishDrag);
  }

  private isMovementKey(key: string): boolean {
    return this.movementControllers.some((controller) =>
      [controller.moveUp, controller.moveDown, controller.moveLeft, controller.moveRight]
        .some((binding) => binding.trim().toLowerCase() === key),
    );
  }

  private isPressed(binding: string): boolean {
    return this.pressedKeys.has(binding.trim().toLowerCase());
  }

  private isEditableTarget(target: EventTarget | null): boolean {
    return (
      target instanceof HTMLElement &&
      (target.isContentEditable || target.matches("input, textarea, select"))
    );
  }
}
