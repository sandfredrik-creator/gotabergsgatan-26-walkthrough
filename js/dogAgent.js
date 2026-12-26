import * as THREE from 'three';
import { computeAvoidanceSteer, pushCircleFromObb } from './collisionUtils.js';
import { getFloorElevation } from './floorplan.js';
import { getCatalogItem } from './mioCatalog.js';

// Walkable interior navigation graph aligned to the 161 m² floorplan (openings & clear room corridors)
const WAYPOINTS = {
  hall: { x: 8.25, z: -8.30 },
  entre: { x: 7.02, z: -10.50 },
  doorKokHall: { x: 6.28, z: -6.50, doorId: 'door-kok-hall' },
  kokCenter: { x: 3.80, z: -7.70 },
  kokNook: { x: 2.95, z: -8.40, lookYaw: Math.PI },
  kokPocket: { x: 3.10, z: -5.70, doorId: 'door-kok-living' },
  livLNorth: { x: 3.10, z: -5.20 },
  livLNW: { x: 1.15, z: -5.05 },
  livLNE: { x: 5.25, z: -5.05 },
  livLCenter: { x: 6.35, z: -3.10 },
  livLWindow: { x: 1.15, z: -1.80, lookYaw: -Math.PI / 2 },
  livLFire: { x: 5.95, z: -1.75, lookYaw: Math.PI * 0.25 },
  doorLivDouble: { x: 7.68, z: -3.00, doorId: 'door-living-double' },
  doorHallLivR: { x: 7.68, z: -6.50, doorId: 'door-hall-living' },
  livRCenter: { x: 8.60, z: -3.20 },
  livRNW: { x: 8.75, z: -5.20 },
  livRNorth: { x: 11.40, z: -5.75, lookYaw: Math.PI * 0.88 },
  livRNE: { x: 12.10, z: -4.50 },
  livRSouth: { x: 8.60, z: -1.35 },
  livRSE: { x: 12.10, z: -1.35 },
  doorPassage: { x: 12.93, z: -1.40, doorId: 'door-passage' },
  passageWest: { x: 14.22, z: -1.40 },
  doorSov1: { x: 14.22, z: -2.23, doorId: 'door-sovrum-1' },
  sov1Center: { x: 14.40, z: -3.40 },
};

const EDGES = [
  ['hall', 'entre'],
  ['hall', 'doorKokHall'],
  ['doorKokHall', 'kokCenter'],
  ['hall', 'doorHallLivR'],
  ['doorHallLivR', 'livRNW'],
  ['kokCenter', 'kokNook'],
  ['kokCenter', 'kokPocket'],
  ['kokPocket', 'livLNorth'],
  ['livLNorth', 'livLNW'],
  ['livLNorth', 'livLNE'],
  ['livLNW', 'livLWindow'],
  ['livLNE', 'livLCenter'],
  ['livLCenter', 'livLFire'],
  ['livLCenter', 'doorLivDouble'],
  ['doorLivDouble', 'livRCenter'],
  ['livRCenter', 'livRNW'],
  ['livRNW', 'livRNorth'],
  ['livRNorth', 'livRNE'],
  ['livRNE', 'livRSE'],
  ['livRCenter', 'livRSouth'],
  ['livRSouth', 'livRSE'],
  ['livRSE', 'doorPassage'],
  ['doorPassage', 'passageWest'],
  ['passageWest', 'doorSov1'],
  ['doorSov1', 'sov1Center'],
];

const ADJACENCY = (() => {
  const map = new Map();
  for (const k of Object.keys(WAYPOINTS)) map.set(k, []);
  for (const [a, b] of EDGES) {
    map.get(a).push(b);
    map.get(b).push(a);
  }
  return map;
})();

const EXPLORE_SPOTS = [
  { waypoint: 'livLFire', sit: true, label: 'warming up by the corner stove' },
  { waypoint: 'kokNook', sit: true, label: 'waiting hopefully in the kitchen' },
  { waypoint: 'livLWindow', sit: true, label: 'looking out the window' },
  { waypoint: 'livRNorth', sit: false, label: 'sniffing near the courtyard window' },
  { waypoint: 'entre', sit: true, label: 'watching the front door' },
  { waypoint: 'sov1Center', sit: false, label: 'exploring the bedroom' },
];

function lerpAngle(a, b, t) {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

const DOG_BREEDS = [
  { fur: 0xd09e5e, cream: 0xeed9b6, ear: 0xb37f42, collar: 0x8a2c24, spawnWp: 'livLCenter', offset: [-0.55, 0.55] },
  { fur: 0x5c3c28, cream: 0x744d35, ear: 0x452b1c, collar: 0x265c73, spawnWp: 'kokCenter', offset: [-0.25, -0.35] },
  { fur: 0x2c2f36, cream: 0xc2935b, ear: 0x1e2025, collar: 0xb86425, spawnWp: 'livRCenter', offset: [0.30, -0.25] },
  { fur: 0xebe3d3, cream: 0xf7f4ec, ear: 0xd6cab3, collar: 0x2f6b4f, spawnWp: 'hall', offset: [-0.20, 0.20] },
  { fur: 0xa85b37, cream: 0xe6d3ba, ear: 0x824226, collar: 0x3b4d7a, spawnWp: 'sov1Center', offset: [0.20, 0.15] },
];

function createDogSpeechBubble() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: true });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(0.68, 0.34, 1);
  sprite.position.set(0, 0.88, 0.22);
  sprite.visible = false;

  let currentText = null;
  const setSpeech = (text) => {
    if (!text) {
      if (sprite.visible) sprite.visible = false;
      currentText = null;
      return;
    }
    if (text !== currentText) {
      currentText = text;
      ctx.clearRect(0, 0, 256, 128);
      ctx.fillStyle = 'rgba(255, 252, 245, 0.96)';
      ctx.strokeStyle = '#92400e';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(14, 14, 228, 80, 24);
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(116, 93);
      ctx.lineTo(128, 114);
      ctx.lineTo(142, 93);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillRect(114, 88, 30, 8);

      ctx.fillStyle = '#451a03';
      ctx.font = 'bold 34px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, 128, 55);
      tex.needsUpdate = true;
    }
    sprite.visible = true;
  };

  return { sprite, setSpeech };
}

function buildDogMesh(styleIdx = 0) {
  const b = DOG_BREEDS[styleIdx % DOG_BREEDS.length];
  const root = new THREE.Group();
  root.name = `AnimatedDog-${styleIdx}`;
  const speech = createDogSpeechBubble();
  root.add(speech.sprite);

  const furMat = new THREE.MeshStandardMaterial({ color: b.fur, roughness: 0.84, metalness: 0.02 });
  const creamMat = new THREE.MeshStandardMaterial({ color: b.cream, roughness: 0.86, metalness: 0.01 });
  const earMat = new THREE.MeshStandardMaterial({ color: b.ear, roughness: 0.85 });
  const noseMat = new THREE.MeshStandardMaterial({ color: 0x1e1612, roughness: 0.35, metalness: 0.08 });
  const eyeWhiteMat = new THREE.MeshStandardMaterial({ color: 0xfbfaf7, roughness: 0.25 });
  const collarMat = new THREE.MeshStandardMaterial({ color: b.collar, roughness: 0.55 });
  const tagMat = new THREE.MeshStandardMaterial({ color: 0xd9b24c, roughness: 0.25, metalness: 0.85 });
  const tongueMat = new THREE.MeshStandardMaterial({ color: 0xd9737d, roughness: 0.5 });

  const makeShadowed = (geo, mat) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  };

  // Root body group at standing torso center height y = 0.35
  const bodyGroup = new THREE.Group();
  bodyGroup.position.set(0, 0.35, 0);
  root.add(bodyGroup);

  // Sculpted torso aligned along +Z
  const torso = makeShadowed(new THREE.CapsuleGeometry(0.114, 0.34, 10, 18), furMat);
  torso.rotation.x = Math.PI / 2;
  torso.scale.set(0.95, 1.0, 1.02);
  bodyGroup.add(torso);

  const chestRuff = makeShadowed(new THREE.SphereGeometry(0.118, 16, 14), creamMat);
  chestRuff.scale.set(0.88, 1.05, 0.92);
  chestRuff.position.set(0, -0.015, 0.175);
  bodyGroup.add(chestRuff);

  const belly = makeShadowed(new THREE.CapsuleGeometry(0.088, 0.24, 8, 14), creamMat);
  belly.rotation.x = Math.PI / 2;
  belly.position.set(0, -0.045, 0.01);
  bodyGroup.add(belly);

  // --- Neck & Head ---
  const neckPivot = new THREE.Group();
  neckPivot.position.set(0, 0.075, 0.205);
  bodyGroup.add(neckPivot);

  const neck = makeShadowed(new THREE.CapsuleGeometry(0.078, 0.11, 8, 14), furMat);
  neck.rotation.x = 0.42;
  neck.position.set(0, 0.06, 0.035);
  neckPivot.add(neck);

  const collar = makeShadowed(new THREE.TorusGeometry(0.082, 0.014, 8, 18), collarMat);
  collar.rotation.x = Math.PI / 2 - 0.38;
  collar.position.set(0, 0.048, 0.035);
  neckPivot.add(collar);

  const collarTag = makeShadowed(new THREE.CylinderGeometry(0.015, 0.015, 0.005, 12), tagMat);
  collarTag.rotation.x = Math.PI / 2;
  collarTag.position.set(0, 0.005, 0.115);
  neckPivot.add(collarTag);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.145, 0.068);
  neckPivot.add(headGroup);

  const cranium = makeShadowed(new THREE.SphereGeometry(0.095, 18, 16), furMat);
  cranium.scale.set(0.96, 0.94, 1.06);
  headGroup.add(cranium);

  const snout = makeShadowed(new THREE.CapsuleGeometry(0.046, 0.075, 8, 14), creamMat);
  snout.rotation.x = Math.PI / 2;
  snout.scale.set(0.98, 1.0, 0.82);
  snout.position.set(0, -0.022, 0.105);
  headGroup.add(snout);

  const nose = makeShadowed(new THREE.SphereGeometry(0.024, 12, 10), noseMat);
  nose.scale.set(1.15, 0.85, 0.85);
  nose.position.set(0, -0.006, 0.162);
  headGroup.add(nose);

  const tongue = new THREE.Mesh(new THREE.CapsuleGeometry(0.013, 0.022, 6, 8), tongueMat);
  tongue.rotation.x = 0.45;
  tongue.position.set(0, -0.056, 0.125);
  headGroup.add(tongue);

  for (const sx of [-1, 1]) {
    const eyeW = new THREE.Mesh(new THREE.SphereGeometry(0.015, 10, 10), eyeWhiteMat);
    eyeW.position.set(sx * 0.046, 0.024, 0.078);
    headGroup.add(eyeW);

    const eyeP = new THREE.Mesh(new THREE.SphereGeometry(0.010, 10, 10), noseMat);
    eyeP.position.set(sx * 0.048, 0.024, 0.088);
    headGroup.add(eyeP);
  }

  const buildEar = (sideSign) => {
    const earPivot = new THREE.Group();
    earPivot.position.set(sideSign * 0.082, 0.055, -0.005);
    headGroup.add(earPivot);

    const ear = makeShadowed(new THREE.CapsuleGeometry(0.028, 0.075, 6, 12), earMat);
    ear.scale.set(0.50, 1.0, 1.12);
    ear.rotation.z = sideSign * 0.22;
    ear.position.set(sideSign * 0.014, -0.052, 0.010);
    earPivot.add(ear);
    return earPivot;
  };
  const earLeft = buildEar(1);
  const earRight = buildEar(-1);

  // --- Tail ---
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.068, -0.22);
  bodyGroup.add(tailPivot);

  const tail = makeShadowed(new THREE.CapsuleGeometry(0.022, 0.19, 8, 12), furMat);
  tail.rotation.x = -0.95;
  tail.position.set(0, 0.068, -0.095);
  tailPivot.add(tail);

  const tailTip = makeShadowed(new THREE.SphereGeometry(0.022, 10, 10), creamMat);
  tailTip.position.set(0, 0.135, -0.185);
  tailPivot.add(tailTip);

  // --- 4 Articulated Legs ---
  const buildLeg = (sx, sz) => {
    const hipPivot = new THREE.Group();
    hipPivot.position.set(sx * 0.082, -0.05, sz * 0.175);
    bodyGroup.add(hipPivot);

    const upper = makeShadowed(new THREE.CapsuleGeometry(0.036, 0.11, 8, 12), furMat);
    upper.position.y = -0.075;
    hipPivot.add(upper);

    const kneePivot = new THREE.Group();
    kneePivot.position.set(0, -0.15, 0);
    hipPivot.add(kneePivot);

    const lower = makeShadowed(new THREE.CapsuleGeometry(0.027, 0.10, 8, 12), furMat);
    lower.position.y = -0.065;
    kneePivot.add(lower);

    const paw = makeShadowed(new THREE.SphereGeometry(0.028, 12, 10), creamMat);
    paw.scale.set(0.95, 0.62, 1.30);
    paw.position.set(0, -0.135, 0.014);
    kneePivot.add(paw);

    return { hipPivot, kneePivot };
  };

  const flLeg = buildLeg(1, 1);
  const frLeg = buildLeg(-1, 1);
  const blLeg = buildLeg(1, -1);
  const brLeg = buildLeg(-1, -1);

  return {
    root,
    setSpeech: speech.setSpeech,
    bodyGroup,
    torso,
    neckPivot,
    headGroup,
    earLeft,
    earRight,
    tailPivot,
    flLeg,
    frLeg,
    blLeg,
    brLeg,
  };
}

export class DogAgent {
  constructor(scene, furnitureManager, interactiveDoors, getResidentPositions, styleIndex = 0, getPeerDogs = null) {
    this.scene = scene;
    this.furnitureManager = furnitureManager;
    this.doorById = new Map(interactiveDoors.map((d) => [d.id, d]));
    this.getResidentPositions = getResidentPositions || null;
    this.styleIndex = styleIndex;
    this.getPeerDogs = getPeerDogs;

    const b = DOG_BREEDS[styleIndex % DOG_BREEDS.length];
    this.enabled = true;
    this.rig = buildDogMesh(styleIndex);
    this.scene.add(this.rig.root);

    const roomWps = Object.entries(WAYPOINTS).filter(([, w]) => !w.doorId);
    let spawnWpId = b.spawnWp;
    let spawnOffX = b.offset[0];
    let spawnOffZ = b.offset[1];
    if (styleIndex >= DOG_BREEDS.length && roomWps.length > 0) {
      const slot = roomWps[(styleIndex * 3) % roomWps.length];
      spawnWpId = slot[0];
      const ring = 1 + Math.floor(styleIndex / roomWps.length);
      const ang = styleIndex * 2.399963;
      const rad = Math.min(0.52, 0.13 * ring);
      spawnOffX = Math.cos(ang) * rad;
      spawnOffZ = Math.sin(ang) * rad;
    }
    const startWp = WAYPOINTS[spawnWpId] || WAYPOINTS.livLCenter;
    this.currentWaypoint = spawnWpId;
    this.pos = new THREE.Vector3(startWp.x + spawnOffX, 0, startWp.z + spawnOffZ);
    this.yaw = -0.5 + styleIndex * 1.1;
    this.gaitPhase = styleIndex * 1.3;
    this.idlePhase = styleIndex * 0.8;
    this.sitBlend = 0;
    this.sleepBlend = 0;
    this.hopBlend = 0;
    this.surfaceY = 0;
    this.targetYaw = this.yaw;
    this.bumpAvoidTimer = 0;
    this.bumpAvoidSign = 1;
    this.waitingDoorTimer = 0;
    this.progressTimer = 0;
    this.progressRefX = this.pos.x;
    this.progressRefZ = this.pos.z;
    this.stuckCount = 0;

    // Occasional bark & closed-door begging timers
    this.barkCooldown = 10 + ((styleIndex * 5.7) % 16) + Math.random() * 10;
    this.doorCallCooldown = 0;
    this.isWaitingDoor = false;
    this.isHowling = false;
    this.blockedDoorsMap = new Map();
    this.onBark = null;
    this.onHowl = null;

    // 'walk' | 'hop_on' | 'sleep' | 'hop_off' | 'sit' | 'stand_idle'
    this.mode = 'stand_idle';
    this.activityTimer = 0.4 + ((styleIndex * 0.47) % 2.2);
    this.pathQueue = [];
    this.pendingGoal = null;
    this.jumpFrom = null;
    this.jumpTo = null;
    this.statusLabel = 'standing in the apartment';

    this.rig.root.position.copy(this.pos);
    this.rig.root.rotation.y = this.yaw;
  }

  onBump(bx, bz) {
    if (this.mode !== 'walk') return;
    if (this.bumpAvoidTimer > 0.15) return;
    const fx = Math.sin(this.yaw);
    const fz = Math.cos(this.yaw);
    const lat = (bx - this.pos.x) * -fz + (bz - this.pos.z) * fx;
    this.bumpAvoidSign = Math.abs(lat) > 0.05 ? (lat > 0 ? -1 : 1) : 1;
    this.bumpAvoidTimer = 0.65;
  }

  dispose() {
    this.scene.remove(this.rig.root);
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
    this.rig.root.visible = this.enabled;
  }

  getMapMarker() {
    if (!this.enabled) return null;
    return {
      x: this.pos.x,
      z: this.pos.z,
      yaw: this.yaw,
      label: this.statusLabel,
    };
  }

  findNearestWaypoint(x, z) {
    let bestId = 'livLCenter';
    let bestD = Infinity;
    for (const [id, wp] of Object.entries(WAYPOINTS)) {
      if (wp.doorId) continue;
      const d = Math.hypot(wp.x - x, wp.z - z);
      if (d < bestD) {
        bestD = d;
        bestId = id;
      }
    }
    return bestId;
  }

  computeBfsPath(startId, goalId) {
    if (startId === goalId) return [];
    const queue = [[startId]];
    const visited = new Set([startId]);
    while (queue.length > 0) {
      const path = queue.shift();
      const tail = path[path.length - 1];
      for (const nxt of ADJACENCY.get(tail) || []) {
        if (visited.has(nxt)) continue;
        const dId = WAYPOINTS[nxt]?.doorId;
        if (dId && this.blockedDoorsMap.has(dId)) continue;
        const nextPath = [...path, nxt];
        if (nxt === goalId) return nextPath.slice(1);
        visited.add(nxt);
        queue.push(nextPath);
      }
    }
    return [];
  }

  collectNapTargets() {
    const spots = [];
    const items = this.furnitureManager?.items || [];
    for (const item of items) {
      const spec = getCatalogItem(item.catalogId);
      if (!spec) continue;
      const rad = (item.rotationDeg * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      const toWorld = (lx, lz) => ({
        x: item.x + lx * cos - lz * sin,
        z: item.z + lx * sin + lz * cos,
      });

      const mt = spec.modelType;
      if (mt === 'divan' || mt === 'divan_right') {
        const d = item.customD || spec.d;
        const w = item.customW || spec.w;
        const onNegX = mt === 'divan_right';
        // Approach from clear open L-space beside the chaise extension (>= 0.34m clear of all OBBs)
        const chaiseX = onNegX ? -w / 2 + 0.48 : w / 2 - 0.48;
        const napPos = toWorld(chaiseX, 0.25);
        const appX = onNegX ? -w / 2 + 0.96 + 0.42 : w / 2 - 0.96 - 0.42;
        const approachPos = toWorld(appX, 0.28);
        spots.push({
          type: 'sofa',
          label: `sleeping on ${spec.series} sofa`,
          napPos,
          approachPos,
          surfY: 0.45,
          yaw: -rad + (onNegX ? 0.6 : -0.6),
          nearestWp: this.findNearestWaypoint(approachPos.x, approachPos.z),
        });
      } else if (mt === 'sofa') {
        const d = item.customD || spec.d;
        for (const sx of [-0.45, 0.45]) {
          const napPos = toWorld(sx, 0.08);
          const approachPos = toWorld(sx, d / 2 + 0.48);
          spots.push({
            type: 'sofa',
            label: `napping on ${spec.series} sofa`,
            napPos,
            approachPos,
            surfY: 0.45,
            yaw: -rad + Math.PI * 0.45,
            nearestWp: this.findNearestWaypoint(approachPos.x, approachPos.z),
          });
        }
      } else if (mt === 'armchair') {
        const d = item.customD || spec.d;
        const napPos = toWorld(0, 0.06);
        const approachPos = toWorld(0, d / 2 + 0.42);
        spots.push({
          type: 'sofa',
          label: `curled up in ${spec.series} armchair`,
          napPos,
          approachPos,
          surfY: 0.44,
          yaw: -rad + Math.PI * 0.25,
          nearestWp: this.findNearestWaypoint(approachPos.x, approachPos.z),
        });
      } else if (mt === 'rug_rect' || mt === 'rug_round') {
        const obbs = this.furnitureManager?.obbColliders || [];
        for (const [rx, rz] of [[-0.45, -0.35], [0.45, 0.35]]) {
          const napPos = toWorld(rx, rz);
          const blockedByFurniture = obbs.some((obb) => {
            const pushed = pushCircleFromObb(napPos.x, napPos.z, 0.34, obb);
            return Math.hypot(pushed.x - napPos.x, pushed.z - napPos.z) > 0.02;
          });
          if (blockedByFurniture) continue;
          spots.push({
            type: 'rug',
            label: 'curled up on the rug',
            napPos,
            approachPos: napPos,
            surfY: 0.015,
            yaw: Math.random() * Math.PI * 2,
            nearestWp: this.findNearestWaypoint(napPos.x, napPos.z),
          });
        }
      }
    }
    return spots;
  }

  pickNextGoal() {
    const allNaps = this.collectNapTargets();
    const peers = this.getPeerDogs?.() || [];
    const naps = allNaps.filter((n) => {
      for (const p of peers) {
        if (p === this) continue;
        const pNap = p.pendingGoal?.target?.napPos;
        if (pNap && Math.hypot(pNap.x - n.napPos.x, pNap.z - n.napPos.z) < 0.6) {
          return false;
        }
        if (Math.hypot(p.pos.x - n.napPos.x, p.pos.z - n.napPos.z) < 0.5) {
          return false;
        }
      }
      return true;
    });
    const resList = this.getResidentPositions?.() || [];
    const resPos = resList.length > 0 ? resList[Math.floor(Math.random() * resList.length)] : null;
    const roll = Math.random();

    // 45%: nap on sofa or rug
    if (naps.length > 0 && roll < 0.45) {
      const target = naps[Math.floor(Math.random() * naps.length)];
      const curWp = this.findNearestWaypoint(this.pos.x, this.pos.z);
      const wpPath = this.computeBfsPath(curWp, target.nearestWp);
      this.pathQueue = wpPath.map((id) => ({
        x: WAYPOINTS[id].x,
        z: WAYPOINTS[id].z,
        doorId: WAYPOINTS[id].doorId || null,
        wpId: id,
      }));
      this.pathQueue.push({ x: target.approachPos.x, z: target.approachPos.z, wpId: target.nearestWp });
      this.pendingGoal = { kind: 'nap', target };
      this.mode = 'walk';
      this.statusLabel = `trotting to ${target.label}`;
      this.progressTimer = 0;
      this.progressRefX = this.pos.x;
      this.progressRefZ = this.pos.z;
      this.stuckCount = 0;
      return;
    }

    // 20%: trot over to visit / sit by the resident human if enabled
    if (resPos && roll < 0.65) {
      const destWp = this.findNearestWaypoint(resPos.x, resPos.z);
      const curWp = this.findNearestWaypoint(this.pos.x, this.pos.z);
      const wpPath = this.computeBfsPath(curWp, destWp);
      this.pathQueue = wpPath.map((id) => ({
        x: WAYPOINTS[id].x,
        z: WAYPOINTS[id].z,
        doorId: WAYPOINTS[id].doorId || null,
        wpId: id,
      }));
      // Stand slightly offset from the resident
      const greetPos = { x: resPos.x - 0.55, z: resPos.z + 0.55 };
      this.pathQueue.push({ x: greetPos.x, z: greetPos.z, wpId: destWp });
      this.pendingGoal = {
        kind: 'explore',
        spot: {
          waypoint: destWp,
          sit: true,
          lookYaw: Math.atan2(resPos.x - greetPos.x, resPos.z - greetPos.z),
          label: 'sitting beside the person',
        },
      };
      this.mode = 'walk';
      this.statusLabel = 'trotting over to greet the person';
      this.progressTimer = 0;
      this.progressRefX = this.pos.x;
      this.progressRefZ = this.pos.z;
      this.stuckCount = 0;
      return;
    }

    // Otherwise: explore rooms, sniff kitchen, sit by fireplace or window
    const choices = EXPLORE_SPOTS.filter((s) => s.waypoint !== this.currentWaypoint);
    const chosen = choices[Math.floor(Math.random() * choices.length)] || EXPLORE_SPOTS[0];
    const curWp = this.findNearestWaypoint(this.pos.x, this.pos.z);
    const wpPath = this.computeBfsPath(curWp, chosen.waypoint);
    if (wpPath.length === 0) wpPath.push(chosen.waypoint);
    this.pathQueue = wpPath.map((id) => ({
      x: WAYPOINTS[id].x,
      z: WAYPOINTS[id].z,
      doorId: WAYPOINTS[id].doorId || null,
      wpId: id,
    }));
    this.pendingGoal = { kind: 'explore', spot: chosen };
    this.mode = 'walk';
    this.statusLabel = `wandering to ${chosen.label}`;
    this.progressTimer = 0;
    this.progressRefX = this.pos.x;
    this.progressRefZ = this.pos.z;
    this.stuckCount = 0;
  }

  update(dt, playerPos, avoidCtx = null) {
    if (!this.enabled) return;
    const cDt = Math.min(dt, 0.05);
    if (this.bumpAvoidTimer > 0) this.bumpAvoidTimer = Math.max(0, this.bumpAvoidTimer - cDt);
    if (this.doorCallCooldown > 0) this.doorCallCooldown = Math.max(0, this.doorCallCooldown - cDt);
    for (const [dId, rem] of this.blockedDoorsMap) {
      if (rem <= cDt) this.blockedDoorsMap.delete(dId);
      else this.blockedDoorsMap.set(dId, rem - cDt);
    }
    if (!this.isWaitingDoor) {
      this.rig.setSpeech(null);
      this.isHowling = false;
    }

    if (this.mode === 'walk' || this.mode === 'stand_idle' || this.mode === 'sit') {
      this.barkCooldown -= cDt;
      if (this.barkCooldown <= 0) {
        this.barkCooldown = 22 + Math.random() * 24;
        if (Math.random() < 0.55 && this.onBark) {
          this.onBark(this.pos.x, this.pos.z, Math.random() < 0.25);
        }
      }
    }

    if (this.mode === 'walk') {
      this.updateWalking(cDt, playerPos, avoidCtx);
    } else if (this.mode === 'hop_on') {
      this.hopBlend = Math.min(1, this.hopBlend + cDt * 2.1);
      if (this.jumpFrom && this.jumpTo) {
        this.pos.x = THREE.MathUtils.lerp(this.jumpFrom.x, this.jumpTo.x, this.hopBlend);
        this.pos.z = THREE.MathUtils.lerp(this.jumpFrom.z, this.jumpTo.z, this.hopBlend);
        const arc = 4 * this.hopBlend * (1 - this.hopBlend) * 0.24;
        this.pos.y = THREE.MathUtils.lerp(0, this.surfaceY, this.hopBlend) + arc;
        this.yaw = lerpAngle(this.yaw, this.targetYaw, Math.min(1, cDt * 7));
      }
      this.sleepBlend = Math.min(1, this.hopBlend * 0.55);
      this.applyPose(cDt, false);
      if (this.hopBlend >= 1) {
        this.pos.y = this.surfaceY;
        this.mode = 'sleep';
        this.activityTimer = 10 + Math.random() * 6;
        this.statusLabel = this.pendingGoal?.target?.label || 'sleeping';
      }
    } else if (this.mode === 'sleep') {
      this.idlePhase += cDt;
      this.sleepBlend = Math.min(1, this.sleepBlend + cDt * 1.6);
      this.sitBlend = Math.max(0, this.sitBlend - cDt * 3);
      this.activityTimer -= cDt;
      this.yaw = lerpAngle(this.yaw, this.targetYaw, Math.min(1, cDt * 4));
      this.applyPose(cDt, false);
      if (this.activityTimer <= 0) {
        if (this.surfaceY > 0.05) {
          this.hopBlend = 0;
          this.mode = 'hop_off';
          this.statusLabel = 'hopping down';
        } else {
          this.sleepBlend = 0;
          this.pickNextGoal();
        }
      }
    } else if (this.mode === 'hop_off') {
      this.hopBlend = Math.min(1, this.hopBlend + cDt * 2.2);
      this.sleepBlend = Math.max(0, 1 - this.hopBlend * 1.6);
      if (this.jumpFrom && this.jumpTo) {
        this.pos.x = THREE.MathUtils.lerp(this.jumpTo.x, this.jumpFrom.x, this.hopBlend);
        this.pos.z = THREE.MathUtils.lerp(this.jumpTo.z, this.jumpFrom.z, this.hopBlend);
        const arc = 4 * this.hopBlend * (1 - this.hopBlend) * 0.22;
        this.pos.y = THREE.MathUtils.lerp(this.surfaceY, 0, this.hopBlend) + arc;
      }
      this.applyPose(cDt, false);
      if (this.hopBlend >= 1) {
        this.pos.y = 0;
        this.surfaceY = 0;
        this.sleepBlend = 0;
        this.jumpFrom = null;
        this.jumpTo = null;
        this.pickNextGoal();
      }
    } else if (this.mode === 'sit') {
      this.idlePhase += cDt;
      this.sitBlend = Math.min(1, this.sitBlend + cDt * 2.4);
      this.sleepBlend = Math.max(0, this.sleepBlend - cDt * 3);
      this.activityTimer -= cDt;
      this.yaw = lerpAngle(this.yaw, this.targetYaw, Math.min(1, cDt * 5));
      this.applyPose(cDt, false);
      if (this.activityTimer <= 0) {
        this.sitBlend = 0;
        this.pickNextGoal();
      }
    } else if (this.mode === 'stand_idle') {
      this.idlePhase += cDt;
      this.sitBlend = Math.max(0, this.sitBlend - cDt * 3);
      this.sleepBlend = Math.max(0, this.sleepBlend - cDt * 3);
      this.activityTimer -= cDt;
      this.yaw = lerpAngle(this.yaw, this.targetYaw, Math.min(1, cDt * 4));
      this.applyPose(cDt, false);
      if (this.activityTimer <= 0) {
        this.pickNextGoal();
      }
    }

    if (this.mode !== 'hop_on' && this.mode !== 'hop_off' && !(this.mode === 'sleep' && this.surfaceY > 0.05)) {
      const targetFloorY = getFloorElevation(this.pos.x, this.pos.z);
      this.pos.y += (targetFloorY - this.pos.y) * Math.min(1, cDt * 14);
    }
    this.rig.root.position.copy(this.pos);
    this.rig.root.rotation.y = this.yaw;
  }

  updateWalking(dt, playerPos, avoidCtx = null) {
    if (this.pathQueue.length === 0) {
      if (this.pendingGoal?.kind === 'nap') {
        const t = this.pendingGoal.target;
        this.surfaceY = t.surfY;
        this.targetYaw = t.yaw;
        if (t.surfY > 0.05) {
          this.jumpFrom = { x: this.pos.x, z: this.pos.z };
          this.jumpTo = { x: t.napPos.x, z: t.napPos.z };
          this.hopBlend = 0;
          this.mode = 'hop_on';
        } else {
          this.mode = 'sleep';
          this.activityTimer = 9 + Math.random() * 6;
          this.statusLabel = t.label;
        }
      } else if (this.pendingGoal?.kind === 'explore') {
        const sp = this.pendingGoal.spot;
        const wp = WAYPOINTS[sp.waypoint];
        this.targetYaw = sp.lookYaw ?? wp?.lookYaw ?? this.yaw;
        this.activityTimer = 5 + Math.random() * 5;
        this.statusLabel = sp.label;
        this.mode = sp.sit ? 'sit' : 'stand_idle';
      } else {
        this.pickNextGoal();
      }
      this.applyPose(dt, false);
      return;
    }

    const next = this.pathQueue[0];
    this.isWaitingDoor = false;
    if (next.doorId) {
      const door = this.doorById.get(next.doorId);
      const distToDoor = Math.hypot(next.x - this.pos.x, next.z - this.pos.z);
      if (door && distToDoor < 1.05 && door.progress < 0.92) {
        // Dogs cannot open closed doors; sit at threshold and bark/howl for help
        this.isWaitingDoor = true;
        this.waitingDoorTimer += dt;
        this.sitBlend = Math.min(1, this.sitBlend + dt * 2.5);
        this.statusLabel = 'barking/howling at closed door';

        if (this.doorCallCooldown <= 0) {
          this.doorCallCooldown = 3.2 + Math.random() * 1.4;
          this.isHowling = Math.random() < 0.42;
          if (this.isHowling) {
            this.rig.setSpeech('Aooouu! 🐾');
            if (this.onHowl) this.onHowl(this.pos.x, this.pos.z);
          } else {
            this.rig.setSpeech('Voff! 🐾');
            if (this.onBark) this.onBark(this.pos.x, this.pos.z, Math.random() < 0.55, true);
          }
        }

        if (this.waitingDoorTimer > 10.5) {
          this.waitingDoorTimer = 0;
          this.isWaitingDoor = false;
          this.isHowling = false;
          this.sitBlend = 0;
          this.rig.setSpeech(null);
          this.blockedDoorsMap.set(door.id, 18);
          this.pathQueue = [];
          this.pendingGoal = null;
          this.pickNextGoal();
          return;
        }

        this.idlePhase += dt;
        const lookYaw = Math.atan2(next.x - this.pos.x, next.z - this.pos.z);
        this.yaw = lerpAngle(this.yaw, lookYaw, Math.min(1, dt * 7));
        this.applyPose(dt, false);
        return;
      }
    }
    this.waitingDoorTimer = 0;
    this.rig.setSpeech(null);
    this.isHowling = false;
    if (this.mode === 'walk') this.sitBlend = Math.max(0, this.sitBlend - dt * 4);

    // Stuck-progress watchdog: never stay trapped against any corner/furniture/crowd
    this.progressTimer += dt;
    if (this.progressTimer >= 1.0) {
      const moved = Math.hypot(this.pos.x - this.progressRefX, this.pos.z - this.progressRefZ);
      this.progressRefX = this.pos.x;
      this.progressRefZ = this.pos.z;
      this.progressTimer = 0;
      if (moved < 0.16) {
        this.stuckCount += 1;
        if (this.stuckCount === 1) {
          this.bumpAvoidSign = -this.bumpAvoidSign;
          this.bumpAvoidTimer = 1.0;
          if (this.pathQueue.length > 1 && !this.pathQueue[0]?.doorId) {
            this.pathQueue.shift();
          }
        } else {
          this.stuckCount = 0;
          this.pathQueue = [];
          this.pendingGoal = null;
          this.pickNextGoal();
          this.applyPose(dt, false);
          return;
        }
      } else {
        this.stuckCount = 0;
      }
    }

    const dx = next.x - this.pos.x;
    const dz = next.z - this.pos.z;
    const dist = Math.hypot(dx, dz);

    if (dist < 0.14) {
      if (next.wpId) this.currentWaypoint = next.wpId;
      this.pathQueue.shift();
      this.applyPose(dt, dist > 0.02);
      return;
    }

    let moveDirX = dx / dist;
    let moveDirZ = dz / dist;

    if (avoidCtx) {
      const blockers = avoidCtx.blockers.filter((b) => b.ref !== this);
      const blockerOnNext = blockers.some((b) => Math.hypot(b.x - next.x, b.z - next.z) < 0.50);
      if (!next.doorId && blockerOnNext && dist < 0.72) {
        if (this.pathQueue.length > 1 || this.pendingGoal?.kind === 'explore') {
          if (next.wpId) this.currentWaypoint = next.wpId;
          this.pathQueue.shift();
          this.applyPose(dt, false);
          return;
        }
      }

      const steer = computeAvoidanceSteer(
        this.pos.x,
        this.pos.z,
        0.24,
        moveDirX,
        moveDirZ,
        blockers,
        this.bumpAvoidTimer,
        this.bumpAvoidSign,
        avoidCtx.wallColliders,
        avoidCtx.boxColliders,
        avoidCtx.interactiveDoors,
        avoidCtx.obbColliders,
        true
      );
      moveDirX = steer.dirX;
      moveDirZ = steer.dirZ;
    }

    const trotSpeed = 1.48;
    const step = Math.min(dist, trotSpeed * dt);
    this.pos.x += moveDirX * step;
    this.pos.z += moveDirZ * step;

    const desiredYaw = Math.atan2(moveDirX, moveDirZ);
    this.yaw = lerpAngle(this.yaw, desiredYaw, Math.min(1, dt * 10));
    this.gaitPhase += dt * 10.5;
    this.applyPose(dt, true);
  }

  applyPose(dt, isWalking) {
    const r = this.rig;
    const k = Math.min(1, dt * 9);

    if (isWalking) {
      const p = this.gaitPhase;
      const fl = Math.sin(p);
      const fr = Math.sin(p + Math.PI);
      const bl = Math.sin(p + Math.PI * 0.75);
      const br = Math.sin(p + Math.PI * 1.75);

      r.bodyGroup.position.y = 0.35 + Math.abs(Math.cos(p)) * 0.016;
      r.bodyGroup.rotation.x = 0.02;
      r.bodyGroup.rotation.z = Math.sin(p) * 0.04;
      r.torso.scale.set(0.95, 1.0, 1.02);

      r.neckPivot.rotation.x = -0.05 + Math.sin(p * 2) * 0.04;
      r.headGroup.rotation.x = 0.06;
      r.headGroup.rotation.y = Math.sin(p * 0.35) * 0.12;
      r.earLeft.rotation.x = Math.abs(Math.sin(p)) * 0.16;
      r.earRight.rotation.x = Math.abs(Math.cos(p)) * 0.16;
      r.tailPivot.rotation.y = Math.sin(p * 1.1) * 0.42;
      r.tailPivot.rotation.x = 0.08;

      const setWalkLeg = (leg, s) => {
        leg.hipPivot.rotation.x = -s * 0.46;
        leg.kneePivot.rotation.x = Math.max(0, s * 0.58 + 0.06);
      };
      setWalkLeg(r.flLeg, fl);
      setWalkLeg(r.frLeg, fr);
      setWalkLeg(r.blLeg, bl);
      setWalkLeg(r.brLeg, br);
      return;
    }

    const sit = this.sitBlend;
    const slp = this.sleepBlend;
    const breathe = Math.sin(this.idlePhase * (slp > 0.5 ? 1.4 : 2.3));
    const tailWag = slp > 0.5 ? Math.sin(this.idlePhase * 1.2) * 0.06 : Math.sin(this.idlePhase * 5.8) * 0.48;

    const targetBodyY =
      slp > 0.05
        ? THREE.MathUtils.lerp(0.35, 0.11, slp)
        : THREE.MathUtils.lerp(0.35, 0.25, sit);
    const targetPitch =
      slp > 0.05 ? 0 : sit * -0.46;
    const targetRoll = slp * 0.14;

    r.bodyGroup.position.y = THREE.MathUtils.lerp(r.bodyGroup.position.y, targetBodyY, k);
    r.bodyGroup.rotation.x = THREE.MathUtils.lerp(r.bodyGroup.rotation.x, targetPitch, k);
    r.bodyGroup.rotation.z = THREE.MathUtils.lerp(r.bodyGroup.rotation.z, targetRoll, k);

    const chestPulse = 1 + breathe * (slp > 0.5 ? 0.032 : 0.015);
    r.torso.scale.set(0.95 * chestPulse, 1.0, 1.02);

    const neckTargetX = slp > 0.05 ? slp * 0.52 : this.isWaitingDoor && this.isHowling ? 0.08 : sit * 0.40;
    const headTargetX = slp > 0.05 ? slp * -0.22 : this.isWaitingDoor && this.isHowling ? -0.58 : 0.04;
    const headTargetY = slp > 0.05 ? slp * 0.26 : Math.sin(this.idlePhase * 0.7) * 0.25;

    r.neckPivot.rotation.x = THREE.MathUtils.lerp(r.neckPivot.rotation.x, neckTargetX, k);
    r.headGroup.rotation.x = THREE.MathUtils.lerp(r.headGroup.rotation.x, headTargetX, k);
    r.headGroup.rotation.y = THREE.MathUtils.lerp(r.headGroup.rotation.y, headTargetY, k);
    r.earLeft.rotation.x = THREE.MathUtils.lerp(r.earLeft.rotation.x, slp * 0.25, k);
    r.earRight.rotation.x = THREE.MathUtils.lerp(r.earRight.rotation.x, slp * 0.25, k);
    r.tailPivot.rotation.y = tailWag;
    r.tailPivot.rotation.x = THREE.MathUtils.lerp(r.tailPivot.rotation.x, slp > 0.5 ? -0.45 : sit > 0.5 ? 0.35 : 0.1, k);

    // Legs: curled asleep vs sitting vs standing alert
    const fHip = slp > 0.05 ? slp * -1.25 : sit * 0.44;
    const fKnee = slp > 0.05 ? slp * 1.15 : sit * -0.05;
    const bHip = slp > 0.05 ? slp * -1.15 : sit * -0.95;
    const bKnee = slp > 0.05 ? slp * 2.05 : sit * 2.05;

    for (const leg of [r.flLeg, r.frLeg]) {
      leg.hipPivot.rotation.x = THREE.MathUtils.lerp(leg.hipPivot.rotation.x, fHip, k);
      leg.kneePivot.rotation.x = THREE.MathUtils.lerp(leg.kneePivot.rotation.x, fKnee, k);
    }
    for (const leg of [r.blLeg, r.brLeg]) {
      leg.hipPivot.rotation.x = THREE.MathUtils.lerp(leg.hipPivot.rotation.x, bHip, k);
      leg.kneePivot.rotation.x = THREE.MathUtils.lerp(leg.kneePivot.rotation.x, bKnee, k);
    }
  }
}
