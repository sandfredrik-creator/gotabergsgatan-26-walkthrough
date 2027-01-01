import * as THREE from 'three';
import { pushCircleFromEnvironment } from './collisionUtils.js';
import { EYE_HEIGHT, PLAYER_RADIUS, ROOMS, getFloorElevation } from './floorplan.js';
import { getCatalogItem, collectFurnitureSeats } from './mioCatalog.js';

function lerpAngle(a, b, t) {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

export class PlayerController {
  constructor(camera, domElement, colliders, interactiveDoors, interactiveCabinets = [], getFurnitureItems = null, getSeats = null) {
    this.camera = camera;
    this.domElement = domElement;
    this.wallColliders = colliders.wallColliders;
    this.boxColliders = colliders.boxColliders;
    this.obbColliders = [];
    this.actorColliders = [];
    this.interactiveDoors = interactiveDoors;
    this.interactiveCabinets = interactiveCabinets || [];
    this.getFurnitureItems = getFurnitureItems;
    this.getSeats = getSeats;
    this._lastPromptKey = null;
    this.enabled = true;

    this.camera.rotation.order = 'YXZ';

    this.keys = new Set();
    this.arrowMode = 'turn'; // 'turn' | 'strafe'
    this.walkSpeed = 2.6;
    this.sprintMultiplier = 1.65;
    this.turnSpeed = 1.95;

    this.yaw = Math.PI;
    this.pitch = 0;
    this.bobPhase = 0;
    this.stepDistAccum = 0;

    this.isDragging = false;
    this.mouseLookActive = false;
    this.lastMouseX = 0;
    this.lastMouseY = 0;

    // Touch controls state (iPad / tablet)
    this.touchMove = { forward: 0, right: 0 };
    this.lookTouchId = null;
    this.lastTouchX = 0;
    this.lastTouchY = 0;

    this.onArrowModeChange = null;
    this.onInteractPrompt = null;
    this.onStep = null;
    this.onDoorStateChange = null;
    this.onDoorClosed = null;
    this.onCabinetStateChange = null;
    this.onTvInteract = null;
    this.onLampInteract = null;

    this.seatState = null; // null | { phase: 'sit_down'|'seated'|'stand_up', seat, fromPos, blend }

    this.resetToEntrance();
    this.bindEvents();
  }

  setObbColliders(obbColliders) {
    this.obbColliders = obbColliders || [];
  }

  setActorColliders(actorColliders) {
    this.actorColliders = actorColliders || [];
  }

  setMouseLookActive(active) {
    this.mouseLookActive = Boolean(active);
    this.lastMouseX = null;
    this.lastMouseY = null;
  }

  setTouchMove(forward, right) {
    this.touchMove.forward = THREE.MathUtils.clamp(forward, -1, 1);
    this.touchMove.right = THREE.MathUtils.clamp(right, -1, 1);
  }

  setEnabled(enabled) {
    this.enabled = enabled;
    if (!enabled) {
      this.exitSeatInstant();
      this.keys.clear();
      this.touchMove.forward = 0;
      this.touchMove.right = 0;
      this.lookTouchId = null;
      this.isDragging = false;
      this.mouseLookActive = false;
      this.domElement.classList.remove('dragging');
      if (document.pointerLockElement === this.domElement) {
        document.exitPointerLock();
      }
    }
  }

  resetToEntrance() {
    this.exitSeatInstant();
    const entre = ROOMS[0];
    this.teleport(entre.spawnPos[0], entre.spawnPos[1], entre.spawnYaw);
  }

  teleport(x, z, yaw = this.yaw) {
    this.exitSeatInstant();
    this.camera.position.set(x, getFloorElevation(x, z) + EYE_HEIGHT, z);
    this.yaw = yaw;
    this.pitch = 0;
    this.bobPhase = 0;
    this.applyRotation();
  }

  sitInSeat(seat) {
    if (!seat) return;
    this.seatState = {
      phase: 'sit_down',
      seat,
      fromPos: { x: this.camera.position.x, z: this.camera.position.z },
      blend: 0,
    };
    this.bobPhase = 0;
  }

  standUpFromSeat() {
    if (!this.seatState || this.seatState.phase === 'stand_up') return;
    this.seatState.phase = 'stand_up';
    this.seatState.blend = 0;
    this.seatState.fromPos = { x: this.camera.position.x, z: this.camera.position.z };
  }

  exitSeatInstant() {
    if (!this.seatState) return;
    const ap = this.seatState.seat?.approachPos;
    if (ap) {
      this.camera.position.x = ap.x;
      this.camera.position.z = ap.z;
    }
    this.camera.position.y = getFloorElevation(this.camera.position.x, this.camera.position.z) + EYE_HEIGHT;
    this.seatState = null;
    this.resolveCollisions();
  }

  applyRotation() {
    this.camera.rotation.y = this.yaw;
    this.camera.rotation.x = this.pitch;
  }

  bindEvents() {
    window.addEventListener('keydown', (e) => {
      if (!this.enabled) return;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      this.keys.add(e.code);

      if (e.code === 'KeyE') {
        this.toggleNearestInteract();
      }
      if (e.code === 'KeyS') {
        this.toggleNearestSeat();
      }
      if (e.code === 'Space' && this.seatState && this.seatState.phase !== 'stand_up') {
        this.standUpFromSeat();
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      this.touchMove.forward = 0;
      this.touchMove.right = 0;
      this.lookTouchId = null;
      this.isDragging = false;
      this.domElement.classList.remove('dragging');
    });

    // Touch-drag to look on iPad / tablets (tracks a dedicated touch ID for multi-touch with joystick)
    this.domElement.addEventListener(
      'touchstart',
      (e) => {
        if (!this.enabled) return;
        e.preventDefault();
        if (this.lookTouchId === null && e.changedTouches.length > 0) {
          const t = e.changedTouches[0];
          this.lookTouchId = t.identifier;
          this.lastTouchX = t.clientX;
          this.lastTouchY = t.clientY;
        }
      },
      { passive: false }
    );

    this.domElement.addEventListener(
      'touchmove',
      (e) => {
        if (!this.enabled || this.lookTouchId === null) return;
        for (const t of e.changedTouches) {
          if (t.identifier === this.lookTouchId) {
            e.preventDefault();
            const dx = t.clientX - this.lastTouchX;
            const dy = t.clientY - this.lastTouchY;
            this.lastTouchX = t.clientX;
            this.lastTouchY = t.clientY;
            const sensitivity = 0.0038;
            this.yaw -= dx * sensitivity;
            this.pitch = THREE.MathUtils.clamp(
              this.pitch - dy * sensitivity,
              -Math.PI * 0.44,
              Math.PI * 0.44
            );
            this.applyRotation();
            break;
          }
        }
      },
      { passive: false }
    );

    const endLookTouch = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === this.lookTouchId) {
          this.lookTouchId = null;
          break;
        }
      }
    };
    this.domElement.addEventListener('touchend', endLookTouch, { passive: true });
    this.domElement.addEventListener('touchcancel', endLookTouch, { passive: true });

    // Click-and-drag look (works anytime without requiring pointer lock)
    this.domElement.addEventListener('mousedown', (e) => {
      if (document.pointerLockElement === this.domElement) return;
      this.isDragging = true;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
      this.domElement.classList.add('dragging');
    });

    window.addEventListener('mouseup', () => {
      this.isDragging = false;
      this.domElement.classList.remove('dragging');
    });

    window.addEventListener('mousemove', (e) => {
      if (!this.enabled) return;
      const sensitivity = 0.0024;
      if (document.pointerLockElement === this.domElement) {
        this.yaw -= e.movementX * sensitivity;
        this.pitch = THREE.MathUtils.clamp(
          this.pitch - e.movementY * sensitivity,
          -Math.PI * 0.44,
          Math.PI * 0.44
        );
        this.applyRotation();
      } else if (this.isDragging || this.mouseLookActive) {
        if (this.lastMouseX === null || this.lastMouseY === null) {
          this.lastMouseX = e.clientX;
          this.lastMouseY = e.clientY;
          return;
        }
        const dx = e.clientX - this.lastMouseX;
        const dy = e.clientY - this.lastMouseY;
        this.lastMouseX = e.clientX;
        this.lastMouseY = e.clientY;
        this.yaw -= dx * sensitivity * 1.3;
        this.pitch = THREE.MathUtils.clamp(
          this.pitch - dy * sensitivity * 1.3,
          -Math.PI * 0.44,
          Math.PI * 0.44
        );
        this.applyRotation();
      }
    });
  }

  toggleArrowMode() {
    this.arrowMode = this.arrowMode === 'turn' ? 'strafe' : 'turn';
    if (this.onArrowModeChange) this.onArrowModeChange(this.arrowMode);
    return this.arrowMode;
  }

  getInteractContext() {
    const px = this.camera.position.x;
    const py = this.camera.position.y;
    const pz = this.camera.position.z;

    const cp = Math.cos(this.pitch);
    const lookX = -Math.sin(this.yaw) * cp;
    const lookY = Math.sin(this.pitch);
    const lookZ = -Math.cos(this.yaw) * cp;

    let bestInteract = null;
    let bestInteractScore = Infinity;
    let bestSeat = null;
    let bestSeatScore = Infinity;

    const evalCandidate = (kind, obj, tx, ty, tz, maxDist, minDot) => {
      const dx = tx - px;
      const dy = ty - py;
      const dz = tz - pz;
      const dist2D = Math.hypot(dx, dz);
      if (dist2D > maxDist) return;
      const dist3D = Math.max(0.05, Math.hypot(dx, dy, dz));
      const dot = (dx * lookX + dy * lookY + dz * lookZ) / dist3D;
      if (dot < minDot && dist2D > 0.95) return;
      const score = dist2D - dot * 0.72;
      if (kind === 'seat') {
        if (score < bestSeatScore) {
          bestSeatScore = score;
          bestSeat = { kind, obj, dist: dist2D };
        }
      } else if (score < bestInteractScore) {
        bestInteractScore = score;
        bestInteract = { kind, obj, dist: dist2D };
      }
    };

    for (const door of this.interactiveDoors) {
      evalCandidate('door', door, door.worldCenter.x, 1.35, door.worldCenter.z, 2.05, -0.1);
    }

    for (const cab of this.interactiveCabinets) {
      evalCandidate('cabinet', cab, cab.worldCenter.x, cab.interactY ?? 1.25, cab.worldCenter.z, 1.75, 0.2);
    }

    if (this.getFurnitureItems) {
      const items = this.getFurnitureItems() || [];
      for (const item of items) {
        if (item.catalogId === 'tv-65-wall') {
          evalCandidate('tv', item, item.x, 1.47, item.z, 2.5, 0.38);
          continue;
        }
        const spec = getCatalogItem(item.catalogId);
        if (spec?.isLamp) {
          const ly = spec.ceilingMounted ? 2.25 : spec.wallMounted ? (spec.mountY || 1.68) : Math.min(1.55, spec.h * 0.72);
          evalCandidate('lamp', { item, spec }, item.x, ly, item.z, spec.ceilingMounted ? 2.85 : 2.15, 0.28);
        }
      }
      if (!this.seatState) {
        const seats = this.getSeats ? (this.getSeats() || []) : collectFurnitureSeats(items);
        for (const seat of seats) {
          const dSeat = Math.hypot(seat.seatPos.x - px, seat.seatPos.z - pz);
          const dApp = Math.hypot(seat.approachPos.x - px, seat.approachPos.z - pz);
          if (dSeat <= 1.55 || dApp <= 1.3) {
            evalCandidate('seat', seat, seat.seatPos.x, 0.75, seat.seatPos.z, 1.65, 0.05);
          }
        }
      }
    }

    const seatTarget = this.seatState
      ? { kind: 'seated', obj: this.seatState.seat, dist: 0 }
      : bestSeat;

    return { interactTarget: bestInteract, seatTarget };
  }

  getNearestInteractable() {
    const { interactTarget, seatTarget } = this.getInteractContext();
    return interactTarget || seatTarget;
  }

  toggleNearestInteract() {
    const { interactTarget } = this.getInteractContext();
    if (!interactTarget) return;

    if (interactTarget.kind === 'door') {
      const door = interactTarget.obj;
      const maxState = door.maxState ?? (door.isPocket ? 1 : 2);
      door.openState = (door.openState + 1) % (maxState + 1);
      door.isOpen = door.openState > 0;
    } else if (interactTarget.kind === 'cabinet') {
      const cab = interactTarget.obj;
      cab.openState = cab.openState === 0 ? 1 : 0;
    } else if (interactTarget.kind === 'tv') {
      if (this.onTvInteract) this.onTvInteract(interactTarget.obj);
    } else if (interactTarget.kind === 'lamp') {
      if (this.onLampInteract) this.onLampInteract(interactTarget.obj);
    }
  }

  toggleNearestSeat() {
    if (this.seatState) {
      if (this.seatState.phase !== 'stand_up') this.standUpFromSeat();
      return;
    }
    const { seatTarget } = this.getInteractContext();
    if (seatTarget && seatTarget.kind === 'seat') {
      this.sitInSeat(seatTarget.obj);
    }
  }

  toggleNearestInteractable() {
    const { interactTarget, seatTarget } = this.getInteractContext();
    if (interactTarget) this.toggleNearestInteract();
    else if (seatTarget) this.toggleNearestSeat();
  }

  update(dt) {
    if (!this.enabled) return;
    const clampedDt = Math.min(dt, 0.05);

    const isMouseLook =
      document.pointerLockElement === this.domElement ||
      this.isDragging ||
      this.mouseLookActive;
    const useStrafe = this.arrowMode === 'strafe' || isMouseLook;

    // While seated or transitioning sit/stand: allow full looking around & stand up on movement keys
    if (this.seatState) {
      const st = this.seatState;
      const { seat } = st;
      if (this.keys.has('ArrowLeft')) this.yaw += this.turnSpeed * clampedDt;
      if (this.keys.has('ArrowRight')) this.yaw -= this.turnSpeed * clampedDt;

      if (st.phase === 'sit_down') {
        st.blend = Math.min(1, st.blend + clampedDt * 1.9);
        const k = st.blend * st.blend * (3 - 2 * st.blend);
        const standY = getFloorElevation(st.fromPos.x, st.fromPos.z) + EYE_HEIGHT;
        this.camera.position.x = THREE.MathUtils.lerp(st.fromPos.x, seat.seatPos.x, k);
        this.camera.position.z = THREE.MathUtils.lerp(st.fromPos.z, seat.seatPos.z, k);
        this.camera.position.y = THREE.MathUtils.lerp(standY, seat.eyeY, k);
        this.yaw = lerpAngle(this.yaw, seat.forwardYaw, Math.min(1, clampedDt * 5.2));
        this.pitch = THREE.MathUtils.lerp(this.pitch, 0, Math.min(1, clampedDt * 4.0));
        if (st.blend >= 1) {
          st.phase = 'seated';
        }
      } else if (st.phase === 'seated') {
        this.camera.position.set(seat.seatPos.x, seat.eyeY, seat.seatPos.z);
        if (
          this.keys.has('ArrowUp') ||
          this.keys.has('ArrowDown') ||
          this.keys.has('KeyW') ||
          this.keys.has('KeyA') ||
          this.keys.has('KeyD') ||
          Math.hypot(this.touchMove.forward, this.touchMove.right) > 0.35
        ) {
          this.standUpFromSeat();
        }
      } else if (st.phase === 'stand_up') {
        st.blend = Math.min(1, st.blend + clampedDt * 2.2);
        const k = st.blend * st.blend * (3 - 2 * st.blend);
        const standY = getFloorElevation(seat.approachPos.x, seat.approachPos.z) + EYE_HEIGHT;
        this.camera.position.x = THREE.MathUtils.lerp(seat.seatPos.x, seat.approachPos.x, k);
        this.camera.position.z = THREE.MathUtils.lerp(seat.seatPos.z, seat.approachPos.z, k);
        this.camera.position.y = THREE.MathUtils.lerp(seat.eyeY, standY, k);
        if (st.blend >= 1) {
          this.camera.position.y = standY;
          this.seatState = null;
          this.resolveCollisions();
        }
      }
      this.applyRotation();
    } else {
      // Turning via ArrowLeft / ArrowRight (when not in strafe / mouse-look mode)
      if (!useStrafe) {
        if (this.keys.has('ArrowLeft')) this.yaw += this.turnSpeed * clampedDt;
        if (this.keys.has('ArrowRight')) this.yaw -= this.turnSpeed * clampedDt;
      }

      // Forward/backward & strafe movement (S is dedicated to Sit/Stand; ArrowDown/X or Touch Joystick walks backward)
      let moveForward = this.touchMove.forward;
      let moveRight = this.touchMove.right;

      if (this.keys.has('ArrowUp') || this.keys.has('KeyW')) moveForward += 1;
      if (this.keys.has('ArrowDown') || this.keys.has('KeyX')) moveForward -= 1;

      if (this.keys.has('KeyD')) moveRight += 1;
      if (this.keys.has('KeyA')) moveRight -= 1;

      if (useStrafe) {
        if (this.keys.has('ArrowRight')) moveRight += 1;
        if (this.keys.has('ArrowLeft')) moveRight -= 1;
      }

      const sprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
      const speed = this.walkSpeed * (sprint ? this.sprintMultiplier : 1);

      if (Math.abs(moveForward) > 0.04 || Math.abs(moveRight) > 0.04) {
        const mag = Math.hypot(moveForward, moveRight);
        const clampedMag = Math.min(1, mag);
        const nf = (moveForward / mag) * clampedMag;
        const nr = (moveRight / mag) * clampedMag;

        const fx = -Math.sin(this.yaw);
        const fz = -Math.cos(this.yaw);
        const rx = Math.cos(this.yaw);
        const rz = -Math.sin(this.yaw);

        const vx = (fx * nf + rx * nr) * speed * clampedDt;
        const vz = (fz * nf + rz * nr) * speed * clampedDt;

        const prevX = this.camera.position.x;
        const prevZ = this.camera.position.z;
        this.camera.position.x += vx;
        this.camera.position.z += vz;

        this.resolveCollisions();

        const moved = Math.hypot(this.camera.position.x - prevX, this.camera.position.z - prevZ);
        this.stepDistAccum += moved;
        if (this.stepDistAccum >= 0.95) {
          this.stepDistAccum = 0;
          if (this.onStep) this.onStep(this.camera.position.x, this.camera.position.z);
        }

        this.bobPhase += clampedDt * (sprint ? 12.5 : 8.5);
        const targetY = getFloorElevation(this.camera.position.x, this.camera.position.z) + EYE_HEIGHT + Math.sin(this.bobPhase) * 0.012;
        this.camera.position.y += (targetY - this.camera.position.y) * Math.min(1, clampedDt * 14);
      } else {
        this.bobPhase = 0;
        this.stepDistAccum = 0.55; // quick crisp first step on next move
        const targetY = getFloorElevation(this.camera.position.x, this.camera.position.z) + EYE_HEIGHT;
        this.camera.position.y += (targetY - this.camera.position.y) * Math.min(1, clampedDt * 12);
      }

      this.applyRotation();
    }

    this.updateDoorsAndCabinets(clampedDt);

    if (this.onInteractPrompt) {
      const ctx = this.getInteractContext();
      const it = ctx.interactTarget;
      const st = ctx.seatTarget;
      const itState = it
        ? (it.kind === 'lamp' ? it.obj.item.isOn !== false : it.obj.openState ?? '')
        : '';
      const key = `${it ? `${it.kind}:${it.obj.id || it.obj.item?.uid || it.obj.uid || ''}:${itState}` : ''}|${st ? `${st.kind}:${st.obj.key || ''}` : ''}`;
      if (key !== this._lastPromptKey) {
        this._lastPromptKey = key;
        this.onInteractPrompt(ctx);
      }
    }
  }

  updateDoorsAndCabinets(dt) {
    const clampedDt = Math.min(dt, 0.05);
    // Animate doors smoothly (0 = closed, 1 = open 90°, 2 = wide open up to maxOpenDeg)
    for (const door of this.interactiveDoors) {
      if (door._soundOpenState === undefined) door._soundOpenState = door.openState;
      if (door.openState !== door._soundOpenState) {
        const opening = door.openState > door._soundOpenState;
        door._soundOpenState = door.openState;
        if (this.onDoorStateChange) this.onDoorStateChange(door, opening);
      }

      const target = door.openState;
      if (Math.abs(door.progress - target) > 0.001) {
        const step = clampedDt * 3.6;
        if (door.progress < target) door.progress = Math.min(target, door.progress + step);
        else door.progress = Math.max(target, door.progress - step);

        if (!door.isPocket && target === 0 && door.progress === 0 && this.onDoorClosed) {
          this.onDoorClosed(door);
        }

        for (const p of door.pivots) {
          if (p.slideDist) {
            p.group.position.set(
              p.closedPos.x + p.slideDir.x * p.slideDist * door.progress,
              p.closedPos.y,
              p.closedPos.z + p.slideDir.z * p.slideDist * door.progress
            );
          } else {
            const delta =
              door.progress <= 1
                ? p.open90Delta * door.progress
                : p.open90Delta + (p.open170Delta - p.open90Delta) * (door.progress - 1);
            p.group.rotation.y = p.baseAngle + delta;
          }
        }
      }
    }

    // Animate cupboards, wardrobes, drawers, fridges & freezers smoothly
    for (const cab of this.interactiveCabinets) {
      if (cab._soundOpenState === undefined) cab._soundOpenState = cab.openState;
      if (cab.openState !== cab._soundOpenState) {
        const opening = cab.openState > cab._soundOpenState;
        cab._soundOpenState = cab.openState;
        if (this.onCabinetStateChange) this.onCabinetStateChange(cab, opening);
      }

      const target = cab.openState;
      if (Math.abs(cab.progress - target) > 0.001) {
        const step = clampedDt * 4.0;
        if (cab.progress < target) cab.progress = Math.min(target, cab.progress + step);
        else cab.progress = Math.max(target, cab.progress - step);

        const k = cab.progress * cab.progress * (3 - 2 * cab.progress);
        if (cab.interiorMat) {
          cab.interiorMat.emissiveIntensity = 0.04 + k * 0.42;
        }
        for (const p of cab.pivots) {
          if (p.slideDist) {
            p.group.position.set(
              p.closedPos.x + p.slideDir.x * p.slideDist * k,
              p.closedPos.y,
              p.closedPos.z + p.slideDir.z * p.slideDist * k
            );
          } else {
            p.group.rotation.y = p.openDelta * k;
          }
        }
      }
    }
  }

  resolveCollisions() {
    let px = this.camera.position.x;
    let pz = this.camera.position.z;

    for (let iter = 0; iter < 3; iter++) {
      // 1-3. Walls, closed doors, fixture AABBs, and furniture OBBs
      const env = pushCircleFromEnvironment(
        px,
        pz,
        PLAYER_RADIUS,
        this.wallColliders,
        this.boxColliders,
        this.obbColliders,
        this.interactiveDoors,
        true
      );
      px = env.x;
      pz = env.z;

      // 4. Solid actor collision (people & dogs on floor)
      for (const actor of this.actorColliders) {
        const dx = px - actor.x;
        const dz = pz - actor.z;
        const minDist = PLAYER_RADIUS + actor.radius;
        const distSq = dx * dx + dz * dz;
        if (distSq < minDist * minDist) {
          const dist = Math.sqrt(distSq);
          const nx = dist > 1e-6 ? dx / dist : 1;
          const nz = dist > 1e-6 ? dz / dist : 0;
          const push = minDist - dist;
          px += nx * push;
          pz += nz * push;
        }
      }
    }

    this.camera.position.x = px;
    this.camera.position.z = pz;
  }
}
