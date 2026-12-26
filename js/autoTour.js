import * as THREE from 'three';
import { EYE_HEIGHT, getFloorElevation, getRoomAt } from './floorplan.js';
import { collectFurnitureSeats } from './mioCatalog.js';

// Guided apartment tour loop aligned to 161 m² floorplan & open doorways
const TOUR_STEPS = [
  {
    id: 'entre',
    x: 7.02,
    z: -10.65,
    stop: { duration: 3.4, baseYaw: Math.PI * 0.96, sweepYaw: 0.42, pitchTilt: 0.04 },
  },
  { id: 'hall-n', x: 7.02, z: -8.35 },
  {
    id: 'hall-center',
    x: 8.45,
    z: -8.52,
    stop: { duration: 2.8, baseYaw: Math.PI * 0.72, sweepYaw: 0.45, pitchTilt: 0.02 },
  },
  { id: 'hall-kok', x: 6.28, z: -6.50, doorId: 'door-kok-hall' },
  {
    id: 'kok-center',
    x: 3.85,
    z: -7.65,
    stop: { duration: 4.8, baseYaw: Math.PI * 0.22, sweepYaw: 0.72, pitchTilt: 0.05 }, // pans across KÖK cabinets, sink, stove & balcony
  },
  { id: 'kok-pocket', x: 3.10, z: -5.70, doorId: 'door-kok-living' },
  { id: 'liv-l-entry', x: 3.10, z: -5.18 },
  { id: 'liv-l-north-east', x: 5.75, z: -5.05 },
  {
    id: 'liv-l-lounge',
    x: 6.45,
    z: -2.95,
    stop: { duration: 5.2, baseYaw: Math.PI * 0.62, sweepYaw: 0.75, pitchTilt: 0.06 }, // pans between sofa/TV lounge and 45° corner stove
  },
  { id: 'liv-double', x: 7.68, z: -3.00, doorId: 'door-living-double' },
  { id: 'liv-r-west', x: 8.65, z: -3.00 },
  { id: 'liv-r-nw', x: 8.85, z: -5.55 },
  {
    id: 'liv-r-dining',
    x: 10.75,
    z: -5.55,
    stop: { duration: 4.8, baseYaw: Math.PI * 0.95, sweepYaw: 0.65, pitchTilt: 0.07 }, // pans over dining table, wainscoting & ceiling coffer
  },
  { id: 'liv-r-ne', x: 12.15, z: -4.50 },
  { id: 'liv-r-se', x: 12.15, z: -1.40 },
  { id: 'pas-door', x: 12.93, z: -1.40, doorId: 'door-passage' },
  { id: 'pas-w', x: 14.22, z: -1.40 },
  { id: 'sov1-door', x: 14.22, z: -2.23, doorId: 'door-sovrum-1' },
  {
    id: 'sov1-center',
    x: 14.08,
    z: -3.25,
    stop: { duration: 4.2, baseYaw: -Math.PI * 0.35, sweepYaw: 0.68, pitchTilt: 0.04 }, // master bedroom bed (head against right wall), dresser & window
  },
  { id: 'sov1-exit', x: 14.22, z: -2.23, doorId: 'door-sovrum-1' },
  {
    id: 'pas-mid1',
    x: 14.58,
    z: -1.50,
    stop: { duration: 2.6, baseYaw: Math.PI * 0.85, sweepYaw: 0.45, pitchTilt: 0.02 },
  },
  { id: 'pas-mid2', x: 17.20, z: -1.40 },
  { id: 'sov2-door', x: 17.20, z: -2.23, doorId: 'door-sovrum-2' },
  {
    id: 'sov2-center',
    x: 17.42,
    z: -3.50,
    stop: { duration: 3.8, baseYaw: -Math.PI * 0.14, sweepYaw: 0.45, pitchTilt: 0.04 }, // guest bedroom
  },
  { id: 'sov2-exit', x: 17.20, z: -2.23, doorId: 'door-sovrum-2' },
  { id: 'pas-e', x: 17.20, z: -1.40 },
  { id: 'wcd-door', x: 17.78, z: -1.40, doorId: 'door-wcd' },
  {
    id: 'wcd-center',
    x: 18.85,
    z: -1.25,
    stop: { duration: 3.6, baseYaw: -Math.PI * 0.55, sweepYaw: 0.55, pitchTilt: 0.03 }, // bathroom vanity, mirror & shower
  },
  { id: 'wcd-exit', x: 17.78, z: -1.40, doorId: 'door-wcd' },
  { id: 'pas-ret-e', x: 17.20, z: -1.40 },
  { id: 'pas-ret-w', x: 12.93, z: -1.40, doorId: 'door-passage' },
  { id: 'liv-r-ret-se', x: 12.15, z: -1.10 },
  { id: 'liv-r-ret-sw', x: 8.65, z: -1.10 },
  { id: 'liv-r-ret-nw', x: 8.65, z: -6.50 },
  { id: 'hall-liv-ret', x: 7.68, z: -6.50, doorId: 'door-hall-living' },
  { id: 'hall-s-ret', x: 7.02, z: -6.50 },
];

function lerpAngle(a, b, t) {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

export class AutoTour {
  constructor(camera, controller, interactiveDoors, furnitureManager = null, interactiveCabinets = []) {
    this.camera = camera;
    this.controller = controller;
    this.doorById = new Map(interactiveDoors.map((d) => [d.id, d]));
    this.furnitureManager = furnitureManager;
    this.interactiveCabinets = interactiveCabinets || [];

    this.active = false;
    this.stepIndex = 0;
    this.phase = 'move'; // 'move' | 'look' | 'seat_*' | 'cab_approach' | 'cab_open' | 'cab_look' | 'cab_close'
    this.lookElapsed = 0;
    this.lookDuration = 0;
    this.bobPhase = 0;
    this.stepDistAccum = 0;
    this.pendingSeat = null;
    this.pendingInspect = null;
    this.seatFromPos = null;
    this.seatReturnPos = null;
    this.sitBlend = 0;
    this.seatTimer = 0;
    this.recentSeatKeys = new Set();
    this.recentInspectKeys = new Set();
    this.onStateChange = null;
    this.onStep = null;
  }

  collectInspectablesForRoom(roomId) {
    const list = [];
    for (const cab of this.interactiveCabinets) {
      if (cab.id.includes('-dr-')) continue;
      if (roomId === 'kok') {
        if (cab.id === 'kok-k' || cab.id === 'kok-f') {
          list.push({
            key: `cab-${cab.id}`,
            obj: cab,
            inspectPos: { x: 4.48, z: cab.worldCenter.z },
            lookYaw: -Math.PI / 2,
            lookPitch: -0.1,
          });
        } else if (cab.id.startsWith('kok-upper-') && cab.worldCenter.x >= 2.0 && cab.worldCenter.x <= 5.2) {
          list.push({
            key: `cab-${cab.id}`,
            obj: cab,
            inspectPos: { x: cab.worldCenter.x, z: -8.62 },
            lookYaw: 0,
            lookPitch: 0.08,
          });
        }
      } else if (roomId === 'passage' && cab.id.startsWith('pas-')) {
        list.push({
          key: `cab-${cab.id}`,
          obj: cab,
          inspectPos: { x: cab.worldCenter.x, z: -1.52 },
          lookYaw: Math.PI,
          lookPitch: -0.05,
        });
      }
    }

    if (roomId === 'hall') {
      const wcDoor = this.doorById.get('door-wc');
      if (wcDoor) {
        list.push({
          key: 'door-wc',
          obj: wcDoor,
          inspectPos: { x: 9.85, z: -8.35 },
          lookYaw: -Math.PI / 2,
          lookPitch: -0.04,
        });
      }
    } else if (roomId === 'kok') {
      const balcDoor = this.doorById.get('door-balcony');
      if (balcDoor) {
        list.push({
          key: 'door-balcony',
          obj: balcDoor,
          inspectPos: { x: 0.92, z: -9.05 },
          lookYaw: Math.PI / 2,
          lookPitch: 0.02,
        });
      }
    }
    return list;
  }

  pickInspectableForRoom(stopTarget) {
    const room = getRoomAt(stopTarget.x, stopTarget.z);
    if (!room) return null;
    const all = this.collectInspectablesForRoom(room.id);
    if (all.length === 0) return null;
    if (Math.random() > 0.52) return null;

    let pool = all.filter((x) => !this.recentInspectKeys.has(x.key));
    if (pool.length === 0) {
      for (const x of all) this.recentInspectKeys.delete(x.key);
      pool = all;
    }
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    this.recentInspectKeys.add(chosen.key);
    return chosen;
  }

  collectTourSeats() {
    return collectFurnitureSeats(this.furnitureManager?.items || []).map((seat) => {
      const room = getRoomAt(seat.approachPos.x, seat.approachPos.z);
      return { ...seat, roomId: room ? room.id : null };
    });
  }

  pickSeatForRoom(stopTarget) {
    const room = getRoomAt(stopTarget.x, stopTarget.z);
    if (!room) return null;
    const allSeats = this.collectTourSeats().filter((s) => s.roomId === room.id);
    if (allSeats.length === 0) return null;
    // "Sometimes" sit down on a chair/sofa (~65% chance when room has seating)
    if (Math.random() > 0.65) return null;

    let pool = allSeats.filter((s) => !this.recentSeatKeys.has(s.key));
    if (pool.length === 0) {
      for (const s of allSeats) this.recentSeatKeys.delete(s.key);
      pool = allSeats;
    }
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    this.recentSeatKeys.add(chosen.key);
    return chosen;
  }

  start() {
    if (this.active) return;
    // Start smoothly from the nearest tour waypoint to the current camera position
    const px = this.camera.position.x;
    const pz = this.camera.position.z;
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < TOUR_STEPS.length; i++) {
      const s = TOUR_STEPS[i];
      if (s.doorId) continue;
      const d = Math.hypot(s.x - px, s.z - pz);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    this.stepIndex = bestIdx;
    this.phase = 'move';
    this.lookElapsed = 0;
    this.bobPhase = 0;
    this.pendingSeat = null;
    this.pendingInspect = null;
    this.seatFromPos = null;
    this.seatReturnPos = null;
    this.sitBlend = 0;
    this.seatTimer = 0;
    this.active = true;
    this.controller.keys.clear();
    if (this.onStateChange) this.onStateChange(true);
  }

  stop() {
    if (!this.active) return;
    this.active = false;
    if (
      this.pendingSeat &&
      (this.phase === 'sit_down' || this.phase === 'sit_look' || this.phase === 'stand_up')
    ) {
      this.camera.position.x = this.pendingSeat.approachPos.x;
      this.camera.position.z = this.pendingSeat.approachPos.z;
    }
    if (
      this.pendingInspect &&
      (this.phase === 'cab_open' || this.phase === 'cab_look') &&
      this.pendingInspect.obj.openState > 0
    ) {
      this.pendingInspect.obj.openState = 0;
      if ('isOpen' in this.pendingInspect.obj) this.pendingInspect.obj.isOpen = false;
    }
    this.pendingSeat = null;
    this.pendingInspect = null;
    this.phase = 'move';
    this.camera.position.y = getFloorElevation(this.camera.position.x, this.camera.position.z) + EYE_HEIGHT;
    if (this.onStateChange) this.onStateChange(false);
  }

  toggle() {
    if (this.active) this.stop();
    else this.start();
    return this.active;
  }

  advanceStep() {
    this.stepIndex = (this.stepIndex + 1) % TOUR_STEPS.length;
    this.phase = 'move';
    this.lookElapsed = 0;
    this.pendingSeat = null;
    this.pendingInspect = null;
  }

  update(dt) {
    if (!this.active) return;
    const cDt = Math.min(dt, 0.05);
    const target = TOUR_STEPS[this.stepIndex];
    const targetEyeY = () => getFloorElevation(this.camera.position.x, this.camera.position.z) + EYE_HEIGHT;

    if (this.phase === 'look' && target.stop) {
      this.lookElapsed += cDt;
      const dur = this.lookDuration || target.stop.duration;
      const t = Math.min(1, this.lookElapsed / dur);
      // Smooth sine sweep: look left, pan right, return gently toward center
      const sweep = Math.sin(t * Math.PI * 2) * target.stop.sweepYaw;
      const desiredYaw = target.stop.baseYaw + sweep;
      const desiredPitch = Math.sin(t * Math.PI) * (target.stop.pitchTilt || 0.04);

      this.controller.yaw = lerpAngle(this.controller.yaw, desiredYaw, Math.min(1, cDt * 2.6));
      this.controller.pitch = THREE.MathUtils.lerp(this.controller.pitch, desiredPitch, Math.min(1, cDt * 2.4));
      this.camera.position.y += (targetEyeY() - this.camera.position.y) * Math.min(1, cDt * 8);
      this.controller.applyRotation();

      if (this.lookElapsed >= dur) {
        if (this.pendingInspect) {
          this.seatReturnPos = { x: target.x, z: target.z };
          this.seatTimer = 0;
          this.phase = 'cab_approach';
        } else if (this.pendingSeat) {
          this.seatReturnPos = { x: target.x, z: target.z };
          this.seatTimer = 0;
          this.phase = 'seat_approach';
        } else {
          this.advanceStep();
        }
      }
      return;
    }

    if (this.phase === 'cab_approach' && this.pendingInspect) {
      this.seatTimer += cDt;
      const px = this.camera.position.x;
      const pz = this.camera.position.z;
      const dx = this.pendingInspect.inspectPos.x - px;
      const dz = this.pendingInspect.inspectPos.z - pz;
      const dist = Math.hypot(dx, dz);

      if (dist < 0.14) {
        this.pendingInspect.obj.openState = 1;
        if ('isOpen' in this.pendingInspect.obj) this.pendingInspect.obj.isOpen = true;
        this.seatTimer = 0;
        this.phase = 'cab_open';
        return;
      }
      if (this.seatTimer > 5.0) {
        this.phase = 'seat_return';
        this.seatTimer = 0;
        return;
      }

      const step = Math.min(dist, 1.25 * cDt);
      this.camera.position.x = px + (dx / dist) * step;
      this.camera.position.z = pz + (dz / dist) * step;
      this.stepDistAccum += step;
      if (this.stepDistAccum >= 0.85) {
        this.stepDistAccum = 0;
        if (this.onStep) this.onStep(this.camera.position.x, this.camera.position.z);
      }
      this.bobPhase += cDt * 4.8;
      this.camera.position.y += (targetEyeY() + Math.sin(this.bobPhase) * 0.004 - this.camera.position.y) * Math.min(1, cDt * 12);
      const moveYaw = Math.atan2(-dx, -dz);
      const desiredYaw = dist < 0.75 ? lerpAngle(moveYaw, this.pendingInspect.lookYaw, 1 - dist / 0.75) : moveYaw;
      this.controller.yaw = lerpAngle(this.controller.yaw, desiredYaw, Math.min(1, cDt * 3.8));
      this.controller.pitch = THREE.MathUtils.lerp(this.controller.pitch, 0, Math.min(1, cDt * 3.0));
      this.controller.applyRotation();
      return;
    }

    if (this.phase === 'cab_open' && this.pendingInspect) {
      this.seatTimer += cDt;
      this.controller.yaw = lerpAngle(this.controller.yaw, this.pendingInspect.lookYaw, Math.min(1, cDt * 4.5));
      this.controller.pitch = THREE.MathUtils.lerp(this.controller.pitch, this.pendingInspect.lookPitch, Math.min(1, cDt * 3.5));
      this.camera.position.y += (targetEyeY() - this.camera.position.y) * Math.min(1, cDt * 8);
      this.controller.applyRotation();
      if (this.pendingInspect.obj.progress >= 0.88 || this.seatTimer >= 1.1) {
        this.lookElapsed = 0;
        this.lookDuration = 2.6;
        this.phase = 'cab_look';
      }
      return;
    }

    if (this.phase === 'cab_look' && this.pendingInspect) {
      this.lookElapsed += cDt;
      const t = Math.min(1, this.lookElapsed / this.lookDuration);
      const sweep = Math.sin(t * Math.PI * 2) * 0.22;
      this.controller.yaw = lerpAngle(this.controller.yaw, this.pendingInspect.lookYaw + sweep, Math.min(1, cDt * 3.0));
      this.controller.pitch = THREE.MathUtils.lerp(this.controller.pitch, this.pendingInspect.lookPitch, Math.min(1, cDt * 3.0));
      this.controller.applyRotation();
      if (this.lookElapsed >= this.lookDuration) {
        this.pendingInspect.obj.openState = 0;
        if ('isOpen' in this.pendingInspect.obj) this.pendingInspect.obj.isOpen = false;
        this.seatTimer = 0;
        this.phase = 'cab_close';
      }
      return;
    }

    if (this.phase === 'cab_close' && this.pendingInspect) {
      this.seatTimer += cDt;
      this.controller.yaw = lerpAngle(this.controller.yaw, this.pendingInspect.lookYaw, Math.min(1, cDt * 4.0));
      this.controller.pitch = THREE.MathUtils.lerp(this.controller.pitch, 0, Math.min(1, cDt * 3.0));
      this.controller.applyRotation();
      if (this.pendingInspect.obj.progress <= 0.05 || this.seatTimer >= 1.1) {
        this.pendingInspect = null;
        this.seatTimer = 0;
        this.phase = 'seat_return';
      }
      return;
    }

    if (this.phase === 'seat_approach' && this.pendingSeat) {
      this.seatTimer += cDt;
      const px = this.camera.position.x;
      const pz = this.camera.position.z;
      const dx = this.pendingSeat.approachPos.x - px;
      const dz = this.pendingSeat.approachPos.z - pz;
      const dist = Math.hypot(dx, dz);

      if (dist < 0.12) {
        this.seatFromPos = { x: px, z: pz };
        this.sitBlend = 0;
        this.phase = 'sit_down';
        return;
      }
      if (this.seatTimer > 5.0) {
        this.phase = 'seat_return';
        this.seatTimer = 0;
        return;
      }

      const step = Math.min(dist, 1.25 * cDt);
      this.camera.position.x = px + (dx / dist) * step;
      this.camera.position.z = pz + (dz / dist) * step;
      this.stepDistAccum += step;
      if (this.stepDistAccum >= 0.85) {
        this.stepDistAccum = 0;
        if (this.onStep) this.onStep(this.camera.position.x, this.camera.position.z);
      }
      this.bobPhase += cDt * 4.8;
      this.camera.position.y += (targetEyeY() + Math.sin(this.bobPhase) * 0.004 - this.camera.position.y) * Math.min(1, cDt * 12);
      const moveYaw = Math.atan2(-dx, -dz);
      const desiredYaw =
        dist < 0.75
          ? lerpAngle(moveYaw, this.pendingSeat.forwardYaw, 1 - dist / 0.75)
          : moveYaw;
      this.controller.yaw = lerpAngle(this.controller.yaw, desiredYaw, Math.min(1, cDt * 3.5));
      this.controller.pitch = THREE.MathUtils.lerp(this.controller.pitch, 0, Math.min(1, cDt * 3.0));
      this.controller.applyRotation();
      return;
    }

    if (this.phase === 'sit_down' && this.pendingSeat) {
      this.sitBlend = Math.min(1, this.sitBlend + cDt * 1.45);
      const k = this.sitBlend * this.sitBlend * (3 - 2 * this.sitBlend);
      const from = this.seatFromPos || this.pendingSeat.approachPos;
      const standY = getFloorElevation(from.x, from.z) + EYE_HEIGHT;
      this.camera.position.x = THREE.MathUtils.lerp(from.x, this.pendingSeat.seatPos.x, k);
      this.camera.position.z = THREE.MathUtils.lerp(from.z, this.pendingSeat.seatPos.z, k);
      this.camera.position.y = THREE.MathUtils.lerp(standY, this.pendingSeat.eyeY, k);
      this.controller.yaw = lerpAngle(this.controller.yaw, this.pendingSeat.forwardYaw, Math.min(1, cDt * 4.2));
      this.controller.pitch = THREE.MathUtils.lerp(this.controller.pitch, 0.02, Math.min(1, cDt * 3.0));
      this.controller.applyRotation();
      if (this.sitBlend >= 1) {
        this.phase = 'sit_look';
        this.lookElapsed = 0;
        this.lookDuration = 4.4;
      }
      return;
    }

    if (this.phase === 'sit_look' && this.pendingSeat) {
      this.lookElapsed += cDt;
      const dur = this.lookDuration;
      const t = Math.min(1, this.lookElapsed / dur);
      const sweep = Math.sin(t * Math.PI * 2) * 0.68;
      const desiredYaw = this.pendingSeat.forwardYaw + sweep;
      const desiredPitch = 0.02 + Math.sin(t * Math.PI) * 0.04;

      this.camera.position.x = this.pendingSeat.seatPos.x;
      this.camera.position.z = this.pendingSeat.seatPos.z;
      this.camera.position.y = this.pendingSeat.eyeY;
      this.controller.yaw = lerpAngle(this.controller.yaw, desiredYaw, Math.min(1, cDt * 2.5));
      this.controller.pitch = THREE.MathUtils.lerp(this.controller.pitch, desiredPitch, Math.min(1, cDt * 2.4));
      this.controller.applyRotation();
      if (this.lookElapsed >= dur) {
        this.sitBlend = 0;
        this.phase = 'stand_up';
      }
      return;
    }

    if (this.phase === 'stand_up' && this.pendingSeat) {
      this.sitBlend = Math.min(1, this.sitBlend + cDt * 1.6);
      const k = this.sitBlend * this.sitBlend * (3 - 2 * this.sitBlend);
      const standY = getFloorElevation(this.pendingSeat.approachPos.x, this.pendingSeat.approachPos.z) + EYE_HEIGHT;
      this.camera.position.x = THREE.MathUtils.lerp(this.pendingSeat.seatPos.x, this.pendingSeat.approachPos.x, k);
      this.camera.position.z = THREE.MathUtils.lerp(this.pendingSeat.seatPos.z, this.pendingSeat.approachPos.z, k);
      this.camera.position.y = THREE.MathUtils.lerp(this.pendingSeat.eyeY, standY, k);
      this.controller.pitch = THREE.MathUtils.lerp(this.controller.pitch, 0, Math.min(1, cDt * 3.2));
      this.controller.applyRotation();
      if (this.sitBlend >= 1) {
        this.phase = 'seat_return';
        this.seatTimer = 0;
      }
      return;
    }

    if (this.phase === 'seat_return') {
      this.seatTimer += cDt;
      const dest = this.seatReturnPos || target;
      const px = this.camera.position.x;
      const pz = this.camera.position.z;
      const dx = dest.x - px;
      const dz = dest.z - pz;
      const dist = Math.hypot(dx, dz);

      if (dist < 0.16 || this.seatTimer > 5.0) {
        this.advanceStep();
        return;
      }

      const step = Math.min(dist, 1.35 * cDt);
      this.camera.position.x = px + (dx / dist) * step;
      this.camera.position.z = pz + (dz / dist) * step;
      this.stepDistAccum += step;
      if (this.stepDistAccum >= 0.85) {
        this.stepDistAccum = 0;
        if (this.onStep) this.onStep(this.camera.position.x, this.camera.position.z);
      }
      this.bobPhase += cDt * 5.0;
      this.camera.position.y += (targetEyeY() + Math.sin(this.bobPhase) * 0.004 - this.camera.position.y) * Math.min(1, cDt * 12);
      const moveYaw = Math.atan2(-dx, -dz);
      this.controller.yaw = lerpAngle(this.controller.yaw, moveYaw, Math.min(1, cDt * 3.6));
      this.controller.pitch = THREE.MathUtils.lerp(this.controller.pitch, 0, Math.min(1, cDt * 3.0));
      this.controller.applyRotation();
      return;
    }

    const px = this.camera.position.x;
    const pz = this.camera.position.z;
    const dx = target.x - px;
    const dz = target.z - pz;
    const dist = Math.hypot(dx, dz);

    // Open closed doors cleanly ahead of the camera
    if (target.doorId && dist < 1.35) {
      const door = this.doorById.get(target.doorId);
      if (door && door.progress < 0.72) {
        if (door.openState === 0) {
          door.openState = 1;
          door.isOpen = true;
        }
        const doorYaw = Math.atan2(-dx, -dz);
        this.controller.yaw = lerpAngle(this.controller.yaw, doorYaw, Math.min(1, cDt * 3.5));
        this.controller.applyRotation();
        return;
      }
    }

    if (dist < 0.16) {
      if (target.stop) {
        this.pendingInspect = this.pickInspectableForRoom(target);
        this.pendingSeat = this.pendingInspect ? null : this.pickSeatForRoom(target);
        this.phase = 'look';
        this.lookElapsed = 0;
        this.lookDuration =
          this.pendingInspect || this.pendingSeat
            ? Math.min(2.0, target.stop.duration)
            : target.stop.duration;
      } else {
        this.advanceStep();
      }
      return;
    }

    // Ease pace slightly as approaching a viewpoint stop
    const baseSpeed = 1.55;
    const speed = target.stop && dist < 1.1 ? Math.max(0.55, baseSpeed * (dist / 1.1)) : baseSpeed;
    const step = Math.min(dist, speed * cDt);

    this.camera.position.x = px + (dx / dist) * step;
    this.camera.position.z = pz + (dz / dist) * step;
    this.stepDistAccum += step;
    if (this.stepDistAccum >= 0.85) {
      this.stepDistAccum = 0;
      if (this.onStep) this.onStep(this.camera.position.x, this.camera.position.z);
    }
    this.bobPhase += cDt * 5.2;
    this.camera.position.y += (targetEyeY() + Math.sin(this.bobPhase) * 0.005 - this.camera.position.y) * Math.min(1, cDt * 12);

    // Look smoothly along walking direction (or blend toward stop baseYaw near stop)
    const moveYaw = Math.atan2(-dx, -dz);
    const desiredYaw =
      target.stop && dist < 0.85
        ? lerpAngle(moveYaw, target.stop.baseYaw, 1 - dist / 0.85)
        : moveYaw;
    this.controller.yaw = lerpAngle(this.controller.yaw, desiredYaw, Math.min(1, cDt * 3.4));
    this.controller.pitch = THREE.MathUtils.lerp(this.controller.pitch, 0, Math.min(1, cDt * 3.0));
    this.controller.applyRotation();
  }
}
