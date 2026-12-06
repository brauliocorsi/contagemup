import * as THREE from 'three';
import type { WarehouseBounds } from './FloorBuilder';

export interface Obstacle {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

const EYE = 1.62;
const MARGIN = 0.6;
const WALK = 2.8;
const RUN = 5.2;
const TAU = 0.085;

/** First-person rig with collision: it never crosses a rack or a wall. */
export class WalkRig {
  position = new THREE.Vector3(0, EYE, 8);
  yaw = Math.PI;
  pitch = 0;

  private velocity = new THREE.Vector2(0, 0);
  private joystick: { x: number; y: number } | null = null;
  private keys = new Set<string>();
  private pointers = new Map<number, { x: number; y: number }>();
  private destination: THREE.Vector3 | null = null;
  private running = false;

  constructor(
    private camera: THREE.PerspectiveCamera,
    private dom: HTMLElement,
    private obstacles: Obstacle[],
    private bounds: WarehouseBounds,
    private onChange: () => void,
  ) {
    dom.addEventListener('pointerdown', this.onPointerDown);
    dom.addEventListener('pointermove', this.onPointerMove);
    dom.addEventListener('pointerup', this.onPointerUp);
    dom.addEventListener('pointercancel', this.onPointerUp);
    dom.addEventListener('wheel', this.onWheel, { passive: false });
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    this.apply();
  }

  private onPointerDown = (event: PointerEvent) => {
    this.dom.setPointerCapture?.(event.pointerId);
    this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    this.destination = null;
    this.onChange();
  };

  private onPointerMove = (event: PointerEvent) => {
    if (!this.pointers.has(event.pointerId)) return;
    const previous = this.pointers.get(event.pointerId)!;
    this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (this.pointers.size >= 2) return;
    this.yaw -= (event.clientX - previous.x) * 0.0045;
    this.pitch = THREE.MathUtils.clamp(this.pitch - (event.clientY - previous.y) * 0.0035, -0.85, 0.75);
    this.onChange();
  };

  private onPointerUp = (event: PointerEvent) => {
    this.pointers.delete(event.pointerId);
    this.onChange();
  };

  private onWheel = (event: WheelEvent) => {
    event.preventDefault();
    const forward = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    this.move(forward.multiplyScalar(-event.deltaY * 0.02));
  };

  private onKeyDown = (event: KeyboardEvent) => {
    const target = event.target as HTMLElement | null;
    if (target && /input|textarea|select/i.test(target.tagName)) return;
    const key = event.key.toLowerCase();
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'q', 'e', 'shift'].includes(key)) {
      this.keys.add(key);
      this.destination = null;
      event.preventDefault();
      this.onChange();
    }
  };

  private onKeyUp = (event: KeyboardEvent) => this.keys.delete(event.key.toLowerCase());

  setJoystick(vector: { x: number; y: number } | null) {
    this.joystick = vector;
    if (vector && (Math.abs(vector.x) > 0.05 || Math.abs(vector.y) > 0.05)) this.destination = null;
    this.onChange();
  }

  walkTo(point: THREE.Vector3) {
    this.destination = new THREE.Vector3(point.x, EYE, point.z);
    this.onChange();
  }

  teleport(point: THREE.Vector3, faceToward?: THREE.Vector3) {
    this.position.set(THREE.MathUtils.clamp(point.x, this.bounds.minX + 0.6, this.bounds.maxX - 0.6), EYE,
      THREE.MathUtils.clamp(point.z, this.bounds.minZ + 0.6, this.bounds.maxZ - 0.6));
    if (faceToward) this.yaw = Math.atan2(faceToward.x - this.position.x, faceToward.z - this.position.z);
    this.apply();
    this.onChange();
  }

  private move(delta: THREE.Vector3) {
    const next = this.position.clone().add(delta);
    next.x = THREE.MathUtils.clamp(next.x, this.bounds.minX + 0.35, this.bounds.maxX - 0.35);
    next.z = THREE.MathUtils.clamp(next.z, this.bounds.minZ + 0.35, this.bounds.maxZ - 0.35);
    for (const obstacle of this.obstacles) {
      const minX = obstacle.minX - MARGIN;
      const maxX = obstacle.maxX + MARGIN;
      const minZ = obstacle.minZ - MARGIN;
      const maxZ = obstacle.maxZ + MARGIN;
      if (next.x > minX && next.x < maxX && next.z > minZ && next.z < maxZ) {
        const pushLeft = next.x - minX;
        const pushRight = maxX - next.x;
        const pushBack = next.z - minZ;
        const pushForward = maxZ - next.z;
        const smallest = Math.min(pushLeft, pushRight, pushBack, pushForward);
        if (smallest === pushLeft) next.x = minX;
        else if (smallest === pushRight) next.x = maxX;
        else if (smallest === pushBack) next.z = minZ;
        else next.z = maxZ;
      }
    }
    this.position.copy(next);
  }

  /** Returns true while the walker or the view is still settling. */
  update(dt: number): boolean {
    const forward = new THREE.Vector2(Math.sin(this.yaw), Math.cos(this.yaw));
    const right = new THREE.Vector2(forward.y, -forward.x);
    const desired = new THREE.Vector2(0, 0);
    const speed = this.running ? RUN : WALK;

    if (this.joystick) desired.addScaledVector(forward, -this.joystick.y * speed).addScaledVector(right, this.joystick.x * speed);

    if (this.keys.has('w') || this.keys.has('arrowup')) desired.addScaledVector(forward, speed);
    if (this.keys.has('s') || this.keys.has('arrowdown')) desired.addScaledVector(forward, -speed);
    if (this.keys.has('a') || this.keys.has('arrowleft')) desired.addScaledVector(right, -speed);
    if (this.keys.has('d') || this.keys.has('arrowright')) desired.addScaledVector(right, speed);
    if (this.keys.has('q')) this.yaw += 1.8 * dt;
    if (this.keys.has('e')) this.yaw -= 1.8 * dt;
    this.running = this.keys.has('shift');

    if (this.destination && !this.keys.size && !this.joystick) {
      const to = new THREE.Vector2(this.destination.x - this.position.x, this.destination.z - this.position.z);
      if (to.length() < 0.45) this.destination = null;
      else desired.addScaledVector(to.normalize(), speed * 0.8);
    }

    const k = 1 - Math.exp(-dt / TAU);
    this.velocity.add(desired.clone().sub(this.velocity).multiplyScalar(k));
    const moving = this.velocity.length() > 0.02 || this.destination != null;
    if (moving) this.move(new THREE.Vector3(this.velocity.x * dt, 0, this.velocity.y * dt));
    if (moving || this.pointers.size) this.apply();
    return moving;
  }

  private apply() {
    this.camera.position.copy(this.position);
    const direction = new THREE.Vector3(
      Math.sin(this.yaw) * Math.cos(this.pitch),
      Math.sin(this.pitch),
      Math.cos(this.yaw) * Math.cos(this.pitch),
    );
    this.camera.lookAt(this.position.clone().add(direction));
  }

  dispose() {
    const dom = this.dom;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    dom.removeEventListener('pointermove', this.onPointerMove);
    dom.removeEventListener('pointerup', this.onPointerUp);
    dom.removeEventListener('pointercancel', this.onPointerUp);
    dom.removeEventListener('wheel', this.onWheel);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
  }
}
