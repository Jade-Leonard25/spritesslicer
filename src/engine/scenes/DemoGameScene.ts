import { Application, Container, Graphics } from "pixi.js";
import { Camera } from "../Camera";
import { Scene } from "../Scene";

const TILE_SIZE = 32;
const MAP_COLUMNS = 48;
const MAP_ROWS = 32;
const WORLD_WIDTH = TILE_SIZE * MAP_COLUMNS;
const WORLD_HEIGHT = TILE_SIZE * MAP_ROWS;
const PLAYER_SIZE = 22;
const PLAYER_SPEED = 190;

interface Obstacle {
  x: number;
  y: number;
  width: number;
  height: number;
}

export class DemoGameScene extends Scene {
  public readonly cameraMode = { value: "follow" as "follow" | "free" };
  private player: Container | null = null;
  private readonly keys = new Set<string>();
  private obstacles: Obstacle[] = [];
  private velocity = { x: 0, y: 0 };
  private cameraController: Camera | null = null;

  protected override onInit(app: Application): void {
    this.drawGround();
    this.drawTileGrid();
    this.drawProps();
    this.createPlayer();
    this.cameraController = new Camera(app, this.worldContainer);
    this.cameraController.setBounds(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    this.setCameraMode("follow");
  }

  public override update(dt: number): void {
    if (!this.player || !this.cameraController) return;

    const horizontal =
      Number(this.keys.has("d") || this.keys.has("arrowright")) -
      Number(this.keys.has("a") || this.keys.has("arrowleft"));
    const vertical =
      Number(this.keys.has("s") || this.keys.has("arrowdown")) -
      Number(this.keys.has("w") || this.keys.has("arrowup"));
    const length = Math.hypot(horizontal, vertical) || 1;
    this.velocity.x = (horizontal / length) * PLAYER_SPEED;
    this.velocity.y = (vertical / length) * PLAYER_SPEED;

    const delta = Math.max(0, Math.min(dt, 0.05));
    this.movePlayer(this.velocity.x * delta, 0);
    this.movePlayer(0, this.velocity.y * delta);
    this.cameraController.update(delta);
  }

  public setCameraMode(mode: "follow" | "free"): void {
    this.cameraMode.value = mode;
    this.cameraController?.setDragEnabled(mode === "free");
    if (mode === "follow" && this.player && this.cameraController) {
      const player = this.player;
      const scene = this;
      this.cameraController.follow(
        {
          get x() {
            return player.x + PLAYER_SIZE / 2;
          },
          get y() {
            return player.y + PLAYER_SIZE / 2;
          },
          get vx() {
            return scene.velocity.x;
          },
          get vy() {
            return scene.velocity.y;
          },
        },
        5,
        { lookAhead: 0.15, deadzone: { x: 48, y: 32 } },
      );
    } else {
      this.cameraController?.clearFollow();
    }
  }

  public resetZoom(): void {
    this.cameraController?.resetZoom();
  }

  protected override onDestroy(): void {
    this.cameraController?.destroy();
    this.cameraController = null;
    this.keys.clear();
    this.app?.canvas.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("blur", this.clearKeys);
    this.player = null;
    this.obstacles = [];
  }

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    const key = event.key.toLowerCase();
    if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(key)) {
      event.preventDefault();
      this.keys.add(key);
    }
  };

  private readonly onKeyUp = (event: KeyboardEvent): void => {
    this.keys.delete(event.key.toLowerCase());
  };

  private drawGround(): void {
    const ground = new Graphics().rect(0, 0, WORLD_WIDTH, WORLD_HEIGHT).fill(0x263b32);
    this.groundLayer.addChild(ground);
  }

  private drawTileGrid(): void {
    const tiles = new Graphics();
    for (let row = 0; row < MAP_ROWS; row += 1) {
      for (let column = 0; column < MAP_COLUMNS; column += 1) {
        if ((row + column) % 2 === 0) {
          tiles
            .rect(column * TILE_SIZE, row * TILE_SIZE, TILE_SIZE, TILE_SIZE)
            .fill({ color: 0x2a4036, alpha: 0.55 });
        }
      }
    }

    for (let column = 0; column <= MAP_COLUMNS; column += 1) {
      const x = column * TILE_SIZE;
      tiles.moveTo(x, 0).lineTo(x, WORLD_HEIGHT);
    }
    for (let row = 0; row <= MAP_ROWS; row += 1) {
      const y = row * TILE_SIZE;
      tiles.moveTo(0, y).lineTo(WORLD_WIDTH, y);
    }
    tiles.stroke({ color: 0x3c5648, alpha: 0.58, width: 1 });
    this.tileLayer.addChild(tiles);
  }

  private drawProps(): void {
    this.obstacles = [
      { x: 300, y: 230, width: 96, height: 54 },
      { x: 630, y: 330, width: 64, height: 108 },
      { x: 920, y: 205, width: 128, height: 44 },
      { x: 1135, y: 680, width: 90, height: 72 },
      { x: 455, y: 740, width: 128, height: 48 },
    ];

    for (const [index, obstacle] of this.obstacles.entries()) {
      const prop = new Graphics()
        .roundRect(obstacle.x, obstacle.y, obstacle.width, obstacle.height, 7)
        .fill(index % 2 === 0 ? 0x715b43 : 0x596a4c)
        .roundRect(obstacle.x + 5, obstacle.y + 5, obstacle.width - 10, obstacle.height - 10, 4)
        .stroke({ color: 0x9b8060, alpha: 0.7, width: 2 });
      this.groundLayer.addChild(prop);
    }

    const boundary = new Graphics()
      .rect(1, 1, WORLD_WIDTH - 2, WORLD_HEIGHT - 2)
      .stroke({ color: 0xa2c49b, alpha: 0.8, width: 3 });
    this.effectsLayer.addChild(boundary);
  }

  private createPlayer(): void {
    const player = new Container();
    player.position.set(145, 145);
    const body = new Graphics()
      .roundRect(0, 0, PLAYER_SIZE, PLAYER_SIZE, 5)
      .fill(0xe4b84f)
      .roundRect(3, 3, PLAYER_SIZE - 6, PLAYER_SIZE - 7, 3)
      .fill(0xf4d478)
      .rect(14, 7, 3, 3)
      .fill(0x2b2a25);
    player.addChild(body);
    this.player = player;
    this.entityLayer.addChild(player);
    player.on("pointerdown", () => this.cameraController?.shake(3, 0.18));
    player.eventMode = "static";
    player.cursor = "pointer";

    this.app?.canvas.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("blur", this.clearKeys);
  }

  private readonly clearKeys = (): void => {
    this.keys.clear();
  };

  private movePlayer(dx: number, dy: number): void {
    if (!this.player) return;
    const nextX = Math.max(0, Math.min(WORLD_WIDTH - PLAYER_SIZE, this.player.x + dx));
    const nextY = Math.max(0, Math.min(WORLD_HEIGHT - PLAYER_SIZE, this.player.y + dy));

    if (!this.collides(nextX, this.player.y)) this.player.x = nextX;
    if (!this.collides(this.player.x, nextY)) this.player.y = nextY;
  }

  private collides(x: number, y: number): boolean {
    return this.obstacles.some(
      (obstacle) =>
        x < obstacle.x + obstacle.width &&
        x + PLAYER_SIZE > obstacle.x &&
        y < obstacle.y + obstacle.height &&
        y + PLAYER_SIZE > obstacle.y,
    );
  }
}
