import { Application } from "pixi.js";
import { Scene } from "./Scene";

export class SceneManager {
  private readonly scenes = new Map<string, () => Scene>();
  private activeScene: Scene | null = null;
  private paused = false;
  private destroyed = false;

  private readonly tick = (): void => {
    if (!this.paused) this.activeScene?.update(this.app.ticker.deltaMS / 1000);
  };

  public constructor(private readonly app: Application) {
    this.app.ticker.add(this.tick);
  }

  public register(name: string, factory: () => Scene): void {
    this.assertAlive();
    if (!name.trim()) throw new Error("Scene names cannot be empty.");
    this.scenes.set(name, factory);
  }

  public switchTo(name: string): void {
    this.assertAlive();
    const factory = this.scenes.get(name);
    if (!factory) throw new Error(`No scene is registered as "${name}".`);
    this.activate(factory());
  }

  public setScene(scene: Scene): void {
    this.assertAlive();
    this.activate(scene);
  }

  public setPaused(paused: boolean): void {
    this.assertAlive();
    this.paused = paused;
  }

  public destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.app.ticker.remove(this.tick);
    const activeScene = this.activeScene;
    this.activeScene = null;
    this.scenes.clear();
    activeScene?.destroy();
  }

  private activate(scene: Scene): void {
    if (scene === this.activeScene) return;

    const previousScene = this.activeScene;
    this.activeScene = null;
    previousScene?.destroy();
    this.app.stage.removeChildren();

    try {
      scene.init(this.app);
      this.activeScene = scene;
    } catch (error) {
      try {
        scene.destroy();
      } catch (cleanupError) {
        this.app.stage.removeChildren();
        throw new AggregateError(
          [error, cleanupError],
          "Scene initialization and cleanup both failed.",
        );
      }
      this.app.stage.removeChildren();
      throw error;
    }
  }

  private assertAlive(): void {
    if (this.destroyed) throw new Error("The scene manager has been destroyed.");
  }
}
