import { Application, Container } from "pixi.js";

export abstract class Scene {
  public readonly worldContainer = new Container();
  public readonly groundLayer = new Container();
  public readonly tileLayer = new Container();
  public readonly entityLayer = new Container();
  public readonly effectsLayer = new Container();
  public readonly uiLayer = new Container();
  protected app: Application | null = null;
  private initialized = false;

  public init(app: Application): void {
    if (this.initialized) {
      throw new Error("A scene instance can only be initialized once.");
    }

    this.app = app;
    this.initialized = true;
    this.worldContainer.addChild(
      this.groundLayer,
      this.tileLayer,
      this.entityLayer,
      this.effectsLayer,
      this.uiLayer,
    );
    app.stage.addChild(this.worldContainer);
    this.onInit(app);
  }

  public update(_dt: number): void {}

  public destroy(): void {
    if (!this.initialized) return;
    try {
      this.onDestroy();
    } finally {
      this.worldContainer.removeFromParent();
      this.worldContainer.destroy({ children: true });
      this.app = null;
      this.initialized = false;
    }
  }

  protected onInit(_app: Application): void {}

  protected onDestroy(): void {}
}
