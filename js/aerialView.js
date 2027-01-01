import * as THREE from 'three';
import { getBoundingBox, getRoomAt } from './floorplan.js';

const MIN_POLAR = 0.025; // ~1.4° from straight down (crisp Top-Down plan without gimbal lock)
const MAX_POLAR = 1.34;  // ~77° low oblique dollhouse angle
const DOLLHOUSE_POLAR = 0.72; // ~41° architectural dollhouse default
const MIN_DIST = 5.2;
const MAX_DIST = 42.0;
const AERIAL_FOV = 46;
const WALK_FOV = 68;

export class AerialViewController {
  constructor({ camera, domElement, onPresetChange, onDropToWalk }) {
    this.camera = camera;
    this.domElement = domElement;
    this.onPresetChange = onPresetChange || null;
    this.onDropToWalk = onDropToWalk || null;

    this.bbox = getBoundingBox();
    this.centerX = (this.bbox.minX + this.bbox.maxX) * 0.5;
    this.centerZ = (this.bbox.minZ + this.bbox.maxZ) * 0.5;
    this.spanX = this.bbox.maxX - this.bbox.minX;
    this.spanZ = this.bbox.maxZ - this.bbox.minZ;

    this.active = false;
    this.keys = new Set();

    // Current (damped) and target spherical coordinates around (tx, ty, tz)
    this.tx = this.centerX;
    this.ty = 0.35;
    this.tz = this.centerZ;
    this.targetTx = this.tx;
    this.targetTy = this.ty;
    this.targetTz = this.tz;

    this.azimuth = 0;
    this.targetAzimuth = 0;
    this.polar = DOLLHOUSE_POLAR;
    this.targetPolar = DOLLHOUSE_POLAR;
    this.distance = 24;
    this.targetDistance = 24;

    this.dragMode = null; // 'orbit' | 'pan'
    this.lastX = 0;
    this.lastY = 0;
    this.pinchState = null;
    this.lastTapTime = 0;
    this.lastTapPos = [0, 0];

    this._lastReportedPreset = 'dollhouse';
    this._raycaster = new THREE.Raycaster();
    this._floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this._ndc = new THREE.Vector2();
    this._hitPt = new THREE.Vector3();

    this.bindEvents();
  }

  computeFitDistance(topDown = false) {
    const aspect = Math.max(0.5, this.camera.aspect || (window.innerWidth / Math.max(1, window.innerHeight)));
    const vFovRad = THREE.MathUtils.degToRad(AERIAL_FOV);
    const tanHalfV = Math.tan(vFovRad * 0.5);
    const tanHalfH = tanHalfV * aspect;

    // Fit full apartment footprint with comfortable breathing room
    const padX = this.spanX * 0.58;
    const padZ = this.spanZ * (topDown ? 0.62 : 0.72);
    const distV = padZ / tanHalfV;
    const distH = padX / tanHalfH;
    const base = Math.max(distV, distH);
    return THREE.MathUtils.clamp(topDown ? base * 1.02 : base * 1.08, 15, 36);
  }

  enter(preset = 'dollhouse') {
    this.active = true;
    this.keys.clear();
    this.dragMode = null;
    this.pinchState = null;

    this.camera.fov = AERIAL_FOV;
    this.camera.updateProjectionMatrix();

    if (preset === 'topdown') {
      this.snapTopDown(true);
    } else {
      this.snapDollhouse(true);
    }
    this.applyCameraTransform();
  }

  exit() {
    this.active = false;
    this.keys.clear();
    this.dragMode = null;
    this.pinchState = null;

    this.camera.fov = WALK_FOV;
    this.camera.updateProjectionMatrix();
  }

  snapDollhouse(immediate = false) {
    this.targetTx = this.centerX;
    this.targetTy = 0.35;
    this.targetTz = this.centerZ;
    this.targetAzimuth = 0;
    this.targetPolar = DOLLHOUSE_POLAR;
    this.targetDistance = this.computeFitDistance(false);
    if (immediate) {
      this.tx = this.targetTx;
      this.ty = this.targetTy;
      this.tz = this.targetTz;
      this.azimuth = this.targetAzimuth;
      this.polar = this.targetPolar;
      this.distance = this.targetDistance;
    }
    this.emitPresetIfChanged();
  }

  snapTopDown(immediate = false) {
    this.targetTx = this.centerX;
    this.targetTy = 0.0;
    this.targetTz = this.centerZ;
    this.targetAzimuth = 0;
    this.targetPolar = MIN_POLAR;
    this.targetDistance = this.computeFitDistance(true);
    if (immediate) {
      this.tx = this.targetTx;
      this.ty = this.targetTy;
      this.tz = this.targetTz;
      this.azimuth = this.targetAzimuth;
      this.polar = this.targetPolar;
      this.distance = this.targetDistance;
    }
    this.emitPresetIfChanged();
  }

  rotateBy(deltaRad) {
    this.targetAzimuth += deltaRad;
  }

  focusPoint(wx, wz, zoomDist = 11.5) {
    this.targetTx = THREE.MathUtils.clamp(wx, this.bbox.minX - 2, this.bbox.maxX + 2);
    this.targetTz = THREE.MathUtils.clamp(wz, this.bbox.minZ - 2, this.bbox.maxZ + 2);
    this.targetDistance = THREE.MathUtils.clamp(zoomDist, MIN_DIST, MAX_DIST);
  }

  getActivePreset() {
    return this.targetPolar < 0.14 ? 'topdown' : 'dollhouse';
  }

  emitPresetIfChanged() {
    const preset = this.getActivePreset();
    if (preset !== this._lastReportedPreset) {
      this._lastReportedPreset = preset;
      if (this.onPresetChange) this.onPresetChange(preset);
    } else if (this.onPresetChange) {
      this.onPresetChange(preset);
    }
  }

  panByScreenDelta(dxPx, dyPx) {
    const h = Math.max(200, this.domElement.clientHeight || window.innerHeight);
    const vFovRad = THREE.MathUtils.degToRad(this.camera.fov);
    const worldPerPx = (2 * this.distance * Math.tan(vFovRad * 0.5)) / h;

    const cosA = Math.cos(this.azimuth);
    const sinA = Math.sin(this.azimuth);
    // Screen-right in XZ = (cosA, -sinA), screen-up in XZ = (-sinA, -cosA)
    const rightX = cosA;
    const rightZ = -sinA;
    const fwdX = -sinA;
    const fwdZ = -cosA;

    this.targetTx += (-rightX * dxPx + fwdX * dyPx) * worldPerPx;
    this.targetTz += (-rightZ * dxPx + fwdZ * dyPx) * worldPerPx;
    this.clampTarget();
  }

  clampTarget() {
    this.targetTx = THREE.MathUtils.clamp(this.targetTx, this.bbox.minX - 6, this.bbox.maxX + 6);
    this.targetTz = THREE.MathUtils.clamp(this.targetTz, this.bbox.minZ - 6, this.bbox.maxZ + 6);
  }

  raycastFloor(clientX, clientY) {
    const rect = this.domElement.getBoundingClientRect();
    this._ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this._ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this._raycaster.setFromCamera(this._ndc, this.camera);
    const hit = this._raycaster.ray.intersectPlane(this._floorPlane, this._hitPt);
    return hit ? { x: this._hitPt.x, z: this._hitPt.z } : null;
  }

  tryDropToWalk(clientX, clientY) {
    if (!this.onDropToWalk) return;
    const pt = this.raycastFloor(clientX, clientY);
    if (!pt) return;
    const room = getRoomAt(pt.x, pt.z);
    if (room) {
      this.onDropToWalk(pt.x, pt.z, room);
    }
  }

  bindEvents() {
    this.domElement.addEventListener('mousedown', (e) => {
      if (!this.active) return;
      if (e.button === 2 || e.button === 1 || (e.button === 0 && e.shiftKey)) {
        this.dragMode = 'pan';
      } else if (e.button === 0) {
        this.dragMode = 'orbit';
      } else {
        return;
      }
      this.lastX = e.clientX;
      this.lastY = e.clientY;
    });

    window.addEventListener('mousemove', (e) => {
      if (!this.active || !this.dragMode) return;
      const dx = e.clientX - this.lastX;
      const dy = e.clientY - this.lastY;
      this.lastX = e.clientX;
      this.lastY = e.clientY;

      if (this.dragMode === 'orbit') {
        this.targetAzimuth -= dx * 0.0062;
        this.targetPolar = THREE.MathUtils.clamp(this.targetPolar - dy * 0.0055, MIN_POLAR, MAX_POLAR);
        this.emitPresetIfChanged();
      } else if (this.dragMode === 'pan') {
        this.panByScreenDelta(dx, dy);
      }
    });

    window.addEventListener('mouseup', () => {
      this.dragMode = null;
    });

    this.domElement.addEventListener(
      'wheel',
      (e) => {
        if (!this.active) return;
        e.preventDefault();
        const factor = e.deltaY > 0 ? 1.11 : 0.90;
        this.targetDistance = THREE.MathUtils.clamp(this.targetDistance * factor, MIN_DIST, MAX_DIST);
      },
      { passive: false }
    );

    this.domElement.addEventListener('contextmenu', (e) => {
      if (this.active) e.preventDefault();
    });

    this.domElement.addEventListener('dblclick', (e) => {
      if (!this.active) return;
      this.tryDropToWalk(e.clientX, e.clientY);
    });

    // Touch controls: 1-finger orbit, 2-finger pan + pinch zoom, double-tap drop into Walk 3D
    this.domElement.addEventListener(
      'touchstart',
      (e) => {
        if (!this.active) return;
        e.preventDefault();
        if (e.touches.length === 2) {
          this.dragMode = null;
          const t0 = e.touches[0];
          const t1 = e.touches[1];
          this.pinchState = {
            dist: Math.max(12, Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY)),
            origDistance: this.targetDistance,
            midX: (t0.clientX + t1.clientX) * 0.5,
            midY: (t0.clientY + t1.clientY) * 0.5,
          };
          return;
        }
        if (e.touches.length === 1) {
          this.pinchState = null;
          const t = e.touches[0];
          const now = performance.now();
          if (now - this.lastTapTime < 320 && Math.hypot(t.clientX - this.lastTapPos[0], t.clientY - this.lastTapPos[1]) < 30) {
            this.lastTapTime = 0;
            this.tryDropToWalk(t.clientX, t.clientY);
            return;
          }
          this.lastTapTime = now;
          this.lastTapPos = [t.clientX, t.clientY];
          this.dragMode = 'orbit';
          this.lastX = t.clientX;
          this.lastY = t.clientY;
        }
      },
      { passive: false }
    );

    this.domElement.addEventListener(
      'touchmove',
      (e) => {
        if (!this.active) return;
        e.preventDefault();
        if (e.touches.length === 2 && this.pinchState) {
          const t0 = e.touches[0];
          const t1 = e.touches[1];
          const curDist = Math.max(12, Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY));
          const midX = (t0.clientX + t1.clientX) * 0.5;
          const midY = (t0.clientY + t1.clientY) * 0.5;

          const ratio = this.pinchState.dist / curDist;
          this.targetDistance = THREE.MathUtils.clamp(this.pinchState.origDistance * ratio, MIN_DIST, MAX_DIST);
          this.panByScreenDelta(midX - this.pinchState.midX, midY - this.pinchState.midY);
          this.pinchState.midX = midX;
          this.pinchState.midY = midY;
          return;
        }
        if (e.touches.length === 1 && this.dragMode === 'orbit') {
          const t = e.touches[0];
          const dx = t.clientX - this.lastX;
          const dy = t.clientY - this.lastY;
          this.lastX = t.clientX;
          this.lastY = t.clientY;
          this.targetAzimuth -= dx * 0.007;
          this.targetPolar = THREE.MathUtils.clamp(this.targetPolar - dy * 0.006, MIN_POLAR, MAX_POLAR);
          this.emitPresetIfChanged();
        }
      },
      { passive: false }
    );

    const endTouch = () => {
      this.pinchState = null;
      this.dragMode = null;
    };
    this.domElement.addEventListener('touchend', endTouch, { passive: true });
    this.domElement.addEventListener('touchcancel', endTouch, { passive: true });

    window.addEventListener('keydown', (e) => {
      if (!this.active) return;
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      this.keys.add(e.code);
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      this.dragMode = null;
      this.pinchState = null;
    });
  }

  applyCameraTransform() {
    const sinP = Math.sin(this.polar);
    const cosP = Math.cos(this.polar);
    const sinA = Math.sin(this.azimuth);
    const cosA = Math.cos(this.azimuth);

    this.camera.position.set(
      this.tx + this.distance * sinP * sinA,
      this.ty + this.distance * cosP,
      this.tz + this.distance * sinP * cosA
    );
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(this.tx, this.ty, this.tz);
  }

  update(dt) {
    if (!this.active) return;
    const clampedDt = Math.min(dt, 0.05);

    // Keyboard pan & zoom
    let moveFwd = 0;
    let moveRight = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveFwd += 1;
    if (this.keys.has('KeyS') || this.keys.has('KeyX') || this.keys.has('ArrowDown')) moveFwd -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveRight += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveRight -= 1;

    if (moveFwd !== 0 || moveRight !== 0) {
      const mag = Math.hypot(moveFwd, moveRight);
      const speed = Math.max(4.5, this.distance * 0.48) * clampedDt;
      const nf = (moveFwd / mag) * speed;
      const nr = (moveRight / mag) * speed;
      const cosA = Math.cos(this.azimuth);
      const sinA = Math.sin(this.azimuth);
      this.targetTx += -sinA * nf + cosA * nr;
      this.targetTz += -cosA * nf - sinA * nr;
      this.clampTarget();
    }

    if (this.keys.has('Equal') || this.keys.has('NumpadAdd')) {
      this.targetDistance = THREE.MathUtils.clamp(this.targetDistance * (1 - 1.15 * clampedDt), MIN_DIST, MAX_DIST);
    }
    if (this.keys.has('Minus') || this.keys.has('NumpadSubtract')) {
      this.targetDistance = THREE.MathUtils.clamp(this.targetDistance * (1 + 1.15 * clampedDt), MIN_DIST, MAX_DIST);
    }

    // Smooth exponential damping
    const k = 1 - Math.exp(-11 * clampedDt);
    this.tx += (this.targetTx - this.tx) * k;
    this.ty += (this.targetTy - this.ty) * k;
    this.tz += (this.targetTz - this.tz) * k;
    this.azimuth += (this.targetAzimuth - this.azimuth) * k;
    this.polar += (this.targetPolar - this.polar) * k;
    this.distance += (this.targetDistance - this.distance) * k;

    this.applyCameraTransform();
  }
}
