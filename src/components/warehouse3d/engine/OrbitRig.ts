import * as THREE from 'three';
import type { WarehouseBounds } from './FloorBuilder';

export interface OrbitState {
  theta: number;
  phi: number;
  radius: number;
  target: THREE.Vector3;
}

const TAU_ANGLE = 0.06;
const TAU_RADIUS = 0.075;
const MIN_PHI = 0.08;
const MAX_PHI = 1.52;
const MIN_RADIUS = 4;
const MAX_RADIUS = 90;

/** Damped orbit camera: the pointer moves a desired state and the camera chases it. */
export class OrbitRig {
  theta = 0.62;
  phi = 0.92;
  radius = 34;
  target = new THREE.Vector3(0, 1.6, -14);

  private thetaDesired = this.theta;
  private phiDesired = this.phi;
  private radiusDesired = this.radius;
  private targetDesired = this.target.clone();

  private spinVelocity = 0;
  private tiltVelocity = 0;
  private pointers = new Map<number, { x: number; y: number }>();
  private pinchDistance = 0;
  private pinchAngle = 0;
  private dragging = false;
  private panning = false;
  private last = { x: 0, y: 0 };
  private flight: { from: OrbitState; to: OrbitState; elapsed: number; duration: number } | null = null;
  bounds: WarehouseBounds;

  constructor(
    private camera: THREE.PerspectiveCamera,
    private dom: HTMLElement,
    bounds: WarehouseBounds,
    private reducedMotion: boolean,
    private onChange: () => void,
  ) {
    this.bounds = bounds;
    dom.addEventListener('pointerdown', this.onPointerDown);
    dom.addEventListener('pointermove', this.onPointerMove);
    dom.addEventListener('pointerup', this.onPointerUp);
    dom.addEventListener('pointercancel', this.onPointerUp);
    dom.addEventListener('wheel', this.onWheel, { passive: false });
    dom.addEventListener('contextmenu', this.onContextMenu);
    window.addEventListener('keydown', this.onKeyDown);
    this.apply();
  }

  private onContextMenu = (event: Event) => event.preventDefault();

  private onPointerDown = (event: PointerEvent) => {
    this.dom.setPointerCapture?.(event.pointerId);
    this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    this.flight = null;
    this.dragging = true;
    this.panning = event.button === 2 || event.shiftKey;
    this.last = { x: event.clientX, y: event.clientY };
    if (this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()];
      this.pinchDistance = Math.hypot(a.x - b.x, a.y - b.y);
      this.pinchAngle = Math.atan2(b.y - a.y, b.x - a.x);
    }
    this.onChange();
  };

  private onPointerMove = (event: PointerEvent) => {
    if (!this.pointers.has(event.pointerId)) return;
    const previous = this.pointers.get(event.pointerId)!;
    this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (this.pointers.size >= 2) {
      const [a, b] = [...this.pointers.values()];
      const distance = Math.hypot(a.x - b.x, a.y - b.y);
      const angle = Math.atan2(b.y - a.y, b.x - a.x);
      if (this.pinchDistance > 0) {
        this.radiusDesired = THREE.MathUtils.clamp(this.radiusDesired * (this.pinchDistance / Math.max(1, distance)), MIN_RADIUS, MAX_RADIUS);
        this.thetaDesired -= angle - this.pinchAngle;
      }
      this.pinchDistance = distance;
      this.pinchAngle = angle;
      const dx = (event.clientX - previous.x) / this.dom.clientWidth;
      const dy = (event.clientY - previous.y) / this.dom.clientHeight;
      this.pan(-dx * this.radius * 0.9, -dy * this.radius * 0.9);
      this.onChange();
      return;
    }

    if (!this.dragging) return;
    const dx = event.clientX - this.last.x;
    const dy = event.clientY - this.last.y;
    this.last = { x: event.clientX, y: event.clientY };
    if (this.panning) {
      this.pan(-dx / this.dom.clientWidth * this.radius * 1.6, -dy / this.dom.clientHeight * this.radius * 1.6);
    } else {
      this.thetaDesired -= dx * 0.005;
      this.phiDesired = THREE.MathUtils.clamp(this.phiDesired - dy * 0.005, MIN_PHI, MAX_PHI);
      this.spinVelocity = -dx * 0.005;
      this.tiltVelocity = -dy * 0.005;
    }
    this.onChange();
  };

  private onPointerUp = (event: PointerEvent) => {
    this.pointers.delete(event.pointerId);
    if (this.pointers.size < 2) this.pinchDistance = 0;
    if (this.pointers.size === 0) {
      this.dragging = false;
      this.panning = false;
    }
    this.onChange();
  };

  private onWheel = (event: WheelEvent) => {
    event.preventDefault();
    this.flight = null;
    this.radiusDesired = THREE.MathUtils.clamp(this.radiusDesired * Math.exp(event.deltaY * 0.0012), MIN_RADIUS, MAX_RADIUS);
    this.onChange();
  };

  private onKeyDown = (event: KeyboardEvent) => {
    const target = event.target as HTMLElement | null;
    if (target && /input|textarea|select/i.test(target.tagName)) return;
    const step = 1.6;
    switch (event.key.toLowerCase()) {
      case 'w': case 'arrowup': this.pan(0, -step); break;
      case 's': case 'arrowdown': this.pan(0, step); break;
      case 'a': case 'arrowleft': this.pan(-step, 0); break;
      case 'd': case 'arrowright': this.pan(step, 0); break;
      case 'q': this.thetaDesired += 0.18; break;
      case 'e': this.thetaDesired -= 0.18; break;
      case '+': case '=': this.radiusDesired = THREE.MathUtils.clamp(this.radiusDesired * 0.85, MIN_RADIUS, MAX_RADIUS); break;
      case '-': case '_': this.radiusDesired = THREE.MathUtils.clamp(this.radiusDesired * 1.18, MIN_RADIUS, MAX_RADIUS); break;
      default: return;
    }
    event.preventDefault();
    this.flight = null;
    this.onChange();
  };

  private pan(dx: number, dy: number) {
    const forward = new THREE.Vector3(Math.sin(this.theta), 0, Math.cos(this.theta)).normalize();
    const right = new THREE.Vector3(forward.z, 0, -forward.x);
    this.targetDesired.addScaledVector(right, dx).addScaledVector(forward, dy);
    this.clampTarget(this.targetDesired);
  }

  private clampTarget(vector: THREE.Vector3) {
    vector.x = THREE.MathUtils.clamp(vector.x, this.bounds.minX + 0.6, this.bounds.maxX - 0.6);
    vector.z = THREE.MathUtils.clamp(vector.z, this.bounds.minZ + 0.6, this.bounds.maxZ - 0.6);
    vector.y = THREE.MathUtils.clamp(vector.y, 0, 5);
  }

  flyTo(state: Partial<OrbitState>, duration = 0.9) {
    const to: OrbitState = {
      theta: state.theta ?? this.thetaDesired,
      phi: THREE.MathUtils.clamp(state.phi ?? this.phiDesired, MIN_PHI, MAX_PHI),
      radius: THREE.MathUtils.clamp(state.radius ?? this.radiusDesired, MIN_RADIUS, MAX_RADIUS),
      target: (state.target ?? this.targetDesired).clone(),
    };
    this.clampTarget(to.target);
    this.thetaDesired = to.theta;
    this.phiDesired = to.phi;
    this.radiusDesired = to.radius;
    this.targetDesired.copy(to.target);
    if (this.reducedMotion) {
      this.theta = to.theta;
      this.phi = to.phi;
      this.radius = to.radius;
      this.target.copy(to.target);
      this.apply();
      this.onChange();
      return;
    }
    this.spinVelocity = 0;
    this.tiltVelocity = 0;
    this.flight = {
      from: { theta: this.theta, phi: this.phi, radius: this.radius, target: this.target.clone() },
      to,
      elapsed: 0,
      duration: Math.max(0.25, Math.min(2.2, duration)),
    };
    this.onChange();
  }

  zoomBy(factor: number) {
    this.radiusDesired = THREE.MathUtils.clamp(this.radiusDesired * factor, MIN_RADIUS, MAX_RADIUS);
    this.onChange();
  }

  rotateBy(radians: number) {
    this.thetaDesired += radians;
    this.onChange();
  }

  setAerial(on: boolean) {
    this.flyTo({ phi: on ? 0.1 : 0.92, radius: on ? Math.max(this.radiusDesired, 42) : this.radiusDesired }, 0.8);
  }

  isAerial() {
    return this.phiDesired < 0.35;
  }

  home(state: OrbitState) {
    this.flyTo(state, 0.9);
  }

  /** Advances damping and inertia. Returns true while the camera is still moving. */
  update(dt: number): boolean {
    let moving = false;

    if (this.flight) {
      this.flight.elapsed += dt;
      const t = Math.min(1, this.flight.elapsed / this.flight.duration);
      const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      this.theta = THREE.MathUtils.lerp(this.flight.from.theta, this.flight.to.theta, eased);
      this.phi = THREE.MathUtils.lerp(this.flight.from.phi, this.flight.to.phi, eased);
      this.radius = THREE.MathUtils.lerp(this.flight.from.radius, this.flight.to.radius, eased);
      this.target.lerpVectors(this.flight.from.target, this.flight.to.target, eased);
      if (t >= 1) this.flight = null;
      moving = true;
    } else {
      if (!this.dragging) {
        const decay = Math.pow(0.9, dt * 60);
        if (Math.abs(this.spinVelocity) > 1e-4) {
          this.thetaDesired += this.spinVelocity;
          this.spinVelocity *= decay;
          moving = true;
        } else this.spinVelocity = 0;
        if (Math.abs(this.tiltVelocity) > 1e-4) {
          this.phiDesired = THREE.MathUtils.clamp(this.phiDesired + this.tiltVelocity, MIN_PHI, MAX_PHI);
          this.tiltVelocity *= decay;
          moving = true;
        } else this.tiltVelocity = 0;
      }

      const kAngle = 1 - Math.exp(-dt / TAU_ANGLE);
      const kRadius = 1 - Math.exp(-dt / TAU_RADIUS);
      const dTheta = this.thetaDesired - this.theta;
      const dPhi = this.phiDesired - this.phi;
      const dRadius = this.radiusDesired - this.radius;
      this.theta += dTheta * kAngle;
      this.phi += dPhi * kAngle;
      this.radius += dRadius * kRadius;
      this.target.lerp(this.targetDesired, 1 - Math.exp(-dt / TAU_ANGLE));
      if (Math.abs(dTheta) + Math.abs(dPhi) + Math.abs(dRadius) + this.target.distanceTo(this.targetDesired) > 1e-4) moving = true;
    }

    if (moving) this.apply();
    return moving;
  }

  private apply() {
    const sinPhi = Math.sin(this.phi);
    this.camera.position.set(
      this.target.x + this.radius * sinPhi * Math.sin(this.theta),
      Math.max(0.35, this.target.y + this.radius * Math.cos(this.phi)),
      this.target.z + this.radius * sinPhi * Math.cos(this.theta),
    );
    this.camera.lookAt(this.target);
  }

  state(): OrbitState {
    return { theta: this.theta, phi: this.phi, radius: this.radius, target: this.target.clone() };
  }

  dispose() {
    const dom = this.dom;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    dom.removeEventListener('pointermove', this.onPointerMove);
    dom.removeEventListener('pointerup', this.onPointerUp);
    dom.removeEventListener('pointercancel', this.onPointerUp);
    dom.removeEventListener('wheel', this.onWheel);
    dom.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('keydown', this.onKeyDown);
  }
}
