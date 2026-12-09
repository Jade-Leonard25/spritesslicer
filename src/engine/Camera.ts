import { Application, Container } from "pixi.js";

export interface CameraTarget {
  x: number;
  y: number;
  vx?: number;
  vy?: number;
}

export interface CameraFollowOptions {
  /** Look-ahead time in seconds, using the target's velocity when available. */
  lookAhead?: number;
  /** Horizontal and vertical deadzone sizes in world units. */
  deadzone?: { x: number; y: number };
}

interface Point {
  x: number;
  y: number;
}

export class Camera {
  public minZoom = 0.1;
  public maxZoom = 2.5;
  public zoom = 1;

  private center: Point = { x: 0, y: 0 };
  private bounds: { x: number; y: number; width: number; height: number } | null = null;
  private target: CameraTarget | null = null;
  private followSpeed = 5;
  private followOptions: CameraFollowOptions = {};
  private dragEnabled = true;
  private dragging = false;
  private activePointerId: number | null = null;
  private previousPointer: Point = { x: 0, y: 0 };
  private shakeRemaining = 0;
  private shakeDuration = 0;
  private shakeIntensity = 0;
  private destroyed = false;

  private readonly onPointerDown = (event: PointerEvent): void => {
    if (!this.dragEnabled || (event.button !== 0 && event.button !== 1) || event.defaultPrevented) return;
    this.dragging = true;
    this.activePointerId = event.pointerId;
    this.previousPointer = this.eventPosition(event);
    event.preventDefault();
    this.app.canvas.focus({ preventScroll: true });
    this.app.canvas.setPointerCapture(event.pointerId);
  };

  private readonly onPointerMove = (event: PointerEvent): void => {
    if (!this.dragging || event.pointerId !== this.activePointerId) return;
    const position = this.eventPosition(event);
    this.center.x -= (position.x - this.previousPointer.x) / this.zoom;
    this.center.y -= (position.y - this.previousPointer.y) / this.zoom;
    this.previousPointer = position;
    this.clampCenter();
    this.applyTransform();
    this.onPositionChange?.({ ...this.center });
  };

  private readonly onPointerUp = (event: PointerEvent): void => {
    if (event.pointerId !== this.activePointerId) return;
    this.dragging = false;
    this.activePointerId = null;
    if (this.app.canvas.hasPointerCapture(event.pointerId)) {
      this.app.canvas.releasePointerCapture(event.pointerId);
    }
  };

  private readonly onLostPointerCapture = (event: PointerEvent): void => {
    if (event.pointerId !== this.activePointerId) return;
    this.dragging = false;
    this.activePointerId = null;
  };

  private readonly onWheel = (event: WheelEvent): void => {
    event.preventDefault();
    const pointer = this.eventPosition(event);
    const worldPoint = this.screenToWorld(pointer.x, pointer.y);
    this.setZoom(this.zoom * Math.exp(-event.deltaY * 0.001));
    this.center.x = worldPoint.x - (pointer.x - this.screenWidth / 2) / this.zoom;
    this.center.y = worldPoint.y - (pointer.y - this.screenHeight / 2) / this.zoom;
    this.clampCenter();
    this.applyTransform();
    this.onPositionChange?.({ ...this.center });
  };

  public constructor(
    private readonly app: Application,
    private readonly world: Container,
    private readonly onZoomChange?: (zoom: number) => void,
    private readonly onPositionChange?: (position: Point) => void,
  ) {
    const canvas = this.app.canvas;
    canvas.addEventListener("pointerdown", this.onPointerDown);
    canvas.addEventListener("pointermove", this.onPointerMove);
    canvas.addEventListener("pointerup", this.onPointerUp);
    canvas.addEventListener("pointercancel", this.onPointerUp);
    canvas.addEventListener("lostpointercapture", this.onLostPointerCapture);
    canvas.addEventListener("wheel", this.onWheel, { passive: false });
    this.center = { x: this.screenWidth / 2, y: this.screenHeight / 2 };
    this.applyTransform();
  }

  public follow(
    target: CameraTarget,
    lerpSpeed = 5,
    options: CameraFollowOptions = {},
  ): void {
    if (!Number.isFinite(lerpSpeed) || lerpSpeed < 0) {
      throw new Error("Camera follow speed must be a non-negative finite number.");
    }
    this.target = target;
    this.followSpeed = lerpSpeed;
    this.followOptions = options;
  }

  public clearFollow(): void {
    this.target = null;
  }

  public setPosition(x: number, y: number): void {
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      throw new Error("Camera position must use finite coordinates.");
    }
    this.center = { x, y };
    this.clampCenter();
    this.applyTransform();
    this.onPositionChange?.({ ...this.center });
  }

  public getPosition(): Point {
    return { ...this.center };
  }

  public setDragEnabled(enabled: boolean): void {
    this.dragEnabled = enabled;
    if (!enabled && this.activePointerId !== null) {
      const pointerId = this.activePointerId;
      this.dragging = false;
      this.activePointerId = null;
      if (this.app.canvas.hasPointerCapture(pointerId)) {
        this.app.canvas.releasePointerCapture(pointerId);
      }
    }
  }

  public setBounds(x: number, y: number, width: number, height: number): void {
    if (![x, y, width, height].every(Number.isFinite) || width <= 0 || height <= 0) {
      throw new Error("Camera bounds must have finite coordinates and positive dimensions.");
    }
    this.bounds = { x, y, width, height };
    this.clampCenter();
    this.applyTransform();
    this.onPositionChange?.({ ...this.center });
  }

  public setZoom(zoom: number): void {
    if (!Number.isFinite(zoom)) throw new Error("Camera zoom must be finite.");
    this.zoom = Math.max(this.minZoom, Math.min(this.maxZoom, zoom));
    this.clampCenter();
    this.applyTransform();
    this.onZoomChange?.(this.zoom);
    this.onPositionChange?.({ ...this.center });
  }

  public resetZoom(): void {
    this.setZoom(1);
    this.clampCenter();
    this.applyTransform();
  }

  public shake(intensity: number, duration: number): void {
    if (!Number.isFinite(intensity) || !Number.isFinite(duration) || intensity < 0 || duration < 0) {
      throw new Error("Camera shake intensity and duration must be non-negative finite numbers.");
    }
    this.shakeIntensity = intensity;
    this.shakeDuration = duration;
    this.shakeRemaining = duration;
  }

  public update(dt: number): void {
    if (this.destroyed) return;
    const delta = Math.max(0, Math.min(dt, 0.1));

    if (this.target) {
      const desired = this.followPoint();
      const blend = this.followSpeed === 0 ? 1 : 1 - Math.exp(-this.followSpeed * delta);
      this.center.x += (desired.x - this.center.x) * blend;
      this.center.y += (desired.y - this.center.y) * blend;
    }

    this.clampCenter();
    let shakeX = 0;
    let shakeY = 0;
    if (this.shakeRemaining > 0) {
      const strength = this.shakeIntensity * (this.shakeRemaining / this.shakeDuration);
      shakeX = (Math.random() * 2 - 1) * strength;
      shakeY = (Math.random() * 2 - 1) * strength;
      this.shakeRemaining = Math.max(0, this.shakeRemaining - delta);
    }
    this.applyTransform(shakeX, shakeY);
  }

  public screenToWorld(x: number, y: number): Point {
    return {
      x: (x - this.screenWidth / 2) / this.zoom + this.center.x,
      y: (y - this.screenHeight / 2) / this.zoom + this.center.y,
    };
  }

  public screenToWorldClient(clientX: number, clientY: number): Point {
    const position = this.clientToScreen(clientX, clientY);
    return this.screenToWorld(position.x, position.y);
  }

  public worldToScreen(x: number, y: number): Point {
    return {
      x: (x - this.center.x) * this.zoom + this.screenWidth / 2,
      y: (y - this.center.y) * this.zoom + this.screenHeight / 2,
    };
  }

  public destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    const canvas = this.app.canvas;
    canvas.removeEventListener("pointerdown", this.onPointerDown);
    canvas.removeEventListener("pointermove", this.onPointerMove);
    canvas.removeEventListener("pointerup", this.onPointerUp);
    canvas.removeEventListener("pointercancel", this.onPointerUp);
    canvas.removeEventListener("lostpointercapture", this.onLostPointerCapture);
    canvas.removeEventListener("wheel", this.onWheel);
  }

  private get screenWidth(): number {
    return this.app.screen.width;
  }

  private get screenHeight(): number {
    return this.app.screen.height;
  }

  private eventPosition(event: MouseEvent): Point {
    return this.clientToScreen(event.clientX, event.clientY);
  }

  private clientToScreen(clientX: number, clientY: number): Point {
    const rect = this.app.canvas.getBoundingClientRect();
    const scaleX = rect.width ? this.screenWidth / rect.width : 1;
    const scaleY = rect.height ? this.screenHeight / rect.height : 1;
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY,
    };
  }

  private followPoint(): Point {
    const target = this.target;
    if (!target) return this.center;
    const lookAhead = Math.max(0, this.followOptions.lookAhead ?? 0);
    const targetX = target.x + (target.vx ?? 0) * lookAhead;
    const targetY = target.y + (target.vy ?? 0) * lookAhead;
    const deadzone = this.followOptions.deadzone ?? { x: 0, y: 0 };
    const dx = targetX - this.center.x;
    const dy = targetY - this.center.y;

    return {
      x: Math.abs(dx) > Math.max(0, deadzone.x)
        ? targetX - Math.sign(dx) * Math.max(0, deadzone.x)
        : this.center.x,
      y: Math.abs(dy) > Math.max(0, deadzone.y)
        ? targetY - Math.sign(dy) * Math.max(0, deadzone.y)
        : this.center.y,
    };
  }

  private clampCenter(): void {
    if (!this.bounds) return;
    const halfWidth = this.screenWidth / this.zoom / 2;
    const halfHeight = this.screenHeight / this.zoom / 2;
    const { x, y, width, height } = this.bounds;
    this.center.x =
      width <= halfWidth * 2
        ? x + width / 2
        : Math.max(x + halfWidth, Math.min(x + width - halfWidth, this.center.x));
    this.center.y =
      height <= halfHeight * 2
        ? y + height / 2
        : Math.max(y + halfHeight, Math.min(y + height - halfHeight, this.center.y));
  }

  private applyTransform(shakeX = 0, shakeY = 0): void {
    this.world.scale.set(this.zoom);
    this.world.position.set(
      this.screenWidth / 2 - this.center.x * this.zoom + shakeX,
      this.screenHeight / 2 - this.center.y * this.zoom + shakeY,
    );
  }
}
