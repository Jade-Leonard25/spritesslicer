import { Application, Assets, Graphics, Sprite, Texture } from "pixi.js";
import { Camera } from "../Camera";
import { Scene } from "../Scene";

const WORLD_WIDTH = 3200;
const WORLD_HEIGHT = 2400;

export class EmptyEditorScene extends Scene {
  private readonly grid = new Graphics();
  private readonly imageSprites = new Map<string, { sprite: Sprite; url: string }>();
  private camera: Camera | null = null;
  private gridSize = 32;

  public constructor(private readonly onZoomChange?: (zoom: number) => void) {
    super();
  }

  protected override onInit(app: Application): void {
    this.groundLayer.addChild(
      new Graphics().rect(0, 0, WORLD_WIDTH, WORLD_HEIGHT).fill(0x4c4c4c),
    );
    this.tileLayer.addChild(this.grid);
    this.effectsLayer.addChild(
      new Graphics()
        .moveTo(0, WORLD_HEIGHT / 2)
        .lineTo(WORLD_WIDTH, WORLD_HEIGHT / 2)
        .stroke({ color: 0xc65353, alpha: 0.9, width: 1 })
        .moveTo(WORLD_WIDTH / 2, 0)
        .lineTo(WORLD_WIDTH / 2, WORLD_HEIGHT)
        .stroke({ color: 0x6ab278, alpha: 0.9, width: 1 }),
    );
    this.drawGrid();

    this.camera = new Camera(app, this.worldContainer, this.onZoomChange);
    this.camera.setBounds(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    this.camera.setPosition(WORLD_WIDTH / 2, WORLD_HEIGHT / 2);
  }

  public override update(dt: number): void {
    this.camera?.update(dt);
  }

  public setGridVisible(visible: boolean): void {
    this.grid.visible = visible;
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

  public async addImageAsset(
    id: string,
    imageUrl: string,
    x: number,
    y: number,
  ): Promise<void> {
    const existing = this.imageSprites.get(id);
    if (existing) {
      URL.revokeObjectURL(imageUrl);
      existing.sprite.position.set(x, y);
      return;
    }

    const texture = await Assets.load<Texture>(imageUrl);
    const sprite = new Sprite(texture);
    sprite.anchor.set(0.5);
    sprite.position.set(x, y);
    sprite.eventMode = "static";
    this.entityLayer.addChild(sprite);
    this.imageSprites.set(id, { sprite, url: imageUrl });
  }

  public setImageTransform(
    id: string,
    transform: { x?: number; y?: number; rotation?: number; scale?: number },
  ): void {
    const sprite = this.imageSprites.get(id)?.sprite;
    if (!sprite) return;
    if (transform.x !== undefined) sprite.x = transform.x;
    if (transform.y !== undefined) sprite.y = transform.y;
    if (transform.rotation !== undefined) sprite.rotation = (transform.rotation * Math.PI) / 180;
    if (transform.scale !== undefined) sprite.scale.set(transform.scale);
  }

  public async clearImageAssets(): Promise<void> {
    const loadedAssets = [...this.imageSprites.values()];
    this.imageSprites.clear();
    const errors: unknown[] = [];
    for (const { sprite, url } of loadedAssets) {
      sprite.removeFromParent();
      sprite.destroy({ texture: false, textureSource: false });
      try {
        await Assets.unload(url);
      } catch (error) {
        errors.push(error);
      } finally {
        URL.revokeObjectURL(url);
      }
    }
    if (errors.length) {
      throw new AggregateError(errors, "One or more imported image textures could not be unloaded.");
    }
  }

  protected override onDestroy(): void {
    void this.clearImageAssets().catch((error: unknown) => {
      console.error("Could not release imported scene textures:", error);
    });
    this.camera?.destroy();
    this.camera = null;
  }

  private drawGrid(): void {
    this.grid.clear();
    for (let x = WORLD_WIDTH / 2; x <= WORLD_WIDTH; x += this.gridSize) {
      this.grid.moveTo(x, 0).lineTo(x, WORLD_HEIGHT);
      if (x !== WORLD_WIDTH / 2) {
        this.grid.moveTo(WORLD_WIDTH - x, 0).lineTo(WORLD_WIDTH - x, WORLD_HEIGHT);
      }
    }
    for (let y = WORLD_HEIGHT / 2; y <= WORLD_HEIGHT; y += this.gridSize) {
      this.grid.moveTo(0, y).lineTo(WORLD_WIDTH, y);
      if (y !== WORLD_HEIGHT / 2) {
        this.grid.moveTo(0, WORLD_HEIGHT - y).lineTo(WORLD_WIDTH, WORLD_HEIGHT - y);
      }
    }
    this.grid.stroke({ color: 0x343642, alpha: 0.62, width: 1 });
    this.grid
      .rect(0, 0, WORLD_WIDTH, WORLD_HEIGHT)
      .stroke({ color: 0x77798b, alpha: 0.75, width: 2 });
  }
}
