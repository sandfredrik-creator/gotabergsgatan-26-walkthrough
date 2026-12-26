import * as THREE from 'three';
import { computeAvoidanceSteer } from './collisionUtils.js';
import { getFloorElevation } from './floorplan.js';
import { createTextileMaterial } from './textures.js';

// Walkable interior navigation graph aligned to the 161 m² floorplan
const WAYPOINTS = {
  hall: { x: 8.25, z: -8.30 },
  entre: { x: 7.02, z: -10.50 },
  doorKokHall: { x: 6.28, z: -6.50, doorId: 'door-kok-hall' },
  kokCenter: { x: 3.80, z: -7.70 },
  kokPocket: { x: 3.10, z: -5.70, doorId: 'door-kok-living' },
  livLNorth: { x: 3.10, z: -5.20 },
  livLNW: { x: 1.15, z: -5.05 },
  livLNE: { x: 5.25, z: -5.05 },
  livLCenter: { x: 6.35, z: -3.10 },
  livLWindow: { x: 1.15, z: -1.80 },
  livLFire: { x: 5.85, z: -1.75 },
  doorLivDouble: { x: 7.68, z: -3.00, doorId: 'door-living-double' },
  doorHallLivR: { x: 7.68, z: -6.50, doorId: 'door-hall-living' },
  livRCenter: { x: 8.60, z: -3.20 },
  livRNW: { x: 8.75, z: -5.20 },
  livRNorth: { x: 11.40, z: -5.75 },
  livRNE: { x: 12.10, z: -4.50 },
  livRSouth: { x: 8.60, z: -1.35 },
  livRSE: { x: 12.10, z: -1.35 },
  doorPassage: { x: 12.93, z: -1.40, doorId: 'door-passage' },
  passageWest: { x: 14.22, z: -1.40 },
  passageMid: { x: 17.20, z: -1.40 },
  doorSov1: { x: 14.22, z: -2.23, doorId: 'door-sovrum-1' },
  sov1Center: { x: 14.40, z: -3.40 },
  doorSov2: { x: 17.20, z: -2.23, doorId: 'door-sovrum-2' },
  sov2Center: { x: 17.28, z: -3.45 },
};

const EDGES = [
  ['hall', 'entre'],
  ['hall', 'doorKokHall'],
  ['doorKokHall', 'kokCenter'],
  ['hall', 'doorHallLivR'],
  ['doorHallLivR', 'livRNW'],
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
  ['passageWest', 'passageMid'],
  ['passageMid', 'doorSov2'],
  ['doorSov2', 'sov2Center'],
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

const TODDLER_STYLES = [
  { skin: 0xf3cbb1, hair: 0xc99c58, shirt: 0xf7e8a4, overalls: 0x4f7fa8, shoe: 0xd9534f, hairKind: 'tuft', spawnWp: 'livLCenter', offset: [0.42, 0.35] },
  { skin: 0xe6b494, hair: 0x4a3122, shirt: 0xf9cbd3, overalls: 0x6f9678, shoe: 0xf4f1ea, hairKind: 'pigtails', spawnWp: 'kokCenter', offset: [-0.40, 0.30] },
  { skin: 0xb67b56, hair: 0x1b1614, shirt: 0xa6d8d4, overalls: 0xc87d4b, shoe: 0x3b6ea5, hairKind: 'curls', spawnWp: 'livRCenter', offset: [-0.35, -0.35] },
  { skin: 0xf0c2a4, hair: 0x9b5133, shirt: 0xf5f2eb, overalls: 0xb06b82, shoe: 0xe2a832, hairKind: 'pigtails', spawnWp: 'sov1Center', offset: [0.30, -0.25] },
  { skin: 0xdda886, hair: 0x2c221c, shirt: 0xd8ead2, overalls: 0x455a75, shoe: 0x67b26f, hairKind: 'tuft', spawnWp: 'hall', offset: [-0.25, -0.25] },
];

const TODDLER_PHRASES = [
  'Hehe! 🧸',
  'Titta! ✨',
  'Brmm! 🚗',
  'Oj! 🎈',
  'Mamma!',
  'Pappa!',
];

function lerpAngle(a, b, t) {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

function createToddlerSpeechBubble() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: true });
  const sprite = new THREE.Sprite(mat);
  sprite.position.set(0, 1.08, 0);
  sprite.scale.set(0.56, 0.28, 1);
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
      ctx.fillStyle = 'rgba(255, 248, 252, 0.96)';
      ctx.strokeStyle = '#db2777';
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

      ctx.fillStyle = '#500724';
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

/**
 * Builds an articulated ~0.82 m tall toddler mesh with realistic toddler proportions
 * (larger head-to-body ratio, chubby limbs, overalls, rosy cheeks, and sneakers).
 */
function buildToddlerMesh(styleIdx = 0) {
  const st = TODDLER_STYLES[styleIdx % TODDLER_STYLES.length];
  const root = new THREE.Group();
  root.name = `AnimatedToddler-${styleIdx}`;

  const skinMat = new THREE.MeshStandardMaterial({ color: st.skin, roughness: 0.60, metalness: 0.01 });
  const cheekMat = new THREE.MeshStandardMaterial({ color: 0xee8f88, roughness: 0.72 });
  const hairMat = new THREE.MeshStandardMaterial({ color: st.hair, roughness: 0.78, metalness: 0.04 });
  const shirtMat = createTextileMaterial({
    style: 'cotton',
    color: `#${new THREE.Color(st.shirt).getHexString()}`,
    repeatX: 1.8,
    repeatY: 1.8,
  });
  const overallsCol = new THREE.Color(st.overalls);
  if (styleIdx >= TODDLER_STYLES.length) {
    const hueShift = (styleIdx * 0.6180339887) % 1;
    overallsCol.offsetHSL(hueShift, 0.08, ((styleIdx % 3) - 1) * 0.05);
  }
  const overallsMat = createTextileMaterial({
    style: 'twill',
    color: `#${overallsCol.getHexString()}`,
    repeatX: 1.8,
    repeatY: 1.8,
  });
  const shoeMat = new THREE.MeshStandardMaterial({ color: st.shoe, roughness: 0.52 });
  const soleMat = new THREE.MeshStandardMaterial({ color: 0xf7f6f2, roughness: 0.7 });
  const buttonMat = new THREE.MeshStandardMaterial({ color: 0xf5d47a, roughness: 0.35, metalness: 0.6 });
  const eyeWhiteMat = new THREE.MeshStandardMaterial({ color: 0xfcfcfc, roughness: 0.25 });
  const eyeDarkMat = new THREE.MeshStandardMaterial({ color: 0x1b1512, roughness: 0.18 });
  const lipMat = new THREE.MeshStandardMaterial({ color: 0xd17c72, roughness: 0.55 });

  const makeShadowed = (geo, mat) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  };

  // Pelvis / Hips (standing hip height y = 0.34m -> total toddler height ~0.82m)
  const hipsGroup = new THREE.Group();
  hipsGroup.position.set(0, 0.34, 0);
  root.add(hipsGroup);

  const diaperPelvis = makeShadowed(new THREE.SphereGeometry(0.118, 18, 14), overallsMat);
  diaperPelvis.scale.set(1.08, 0.82, 0.96);
  diaperPelvis.position.y = 0.02;
  hipsGroup.add(diaperPelvis);

  // Torso
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 0.06, 0);
  hipsGroup.add(torsoGroup);

  const belly = makeShadowed(new THREE.CylinderGeometry(0.104, 0.116, 0.16, 18), shirtMat);
  belly.scale.set(1.06, 1, 0.92);
  belly.position.y = 0.08;
  torsoGroup.add(belly);

  const chest = makeShadowed(new THREE.CylinderGeometry(0.098, 0.106, 0.11, 18), shirtMat);
  chest.scale.set(1.06, 1, 0.86);
  chest.position.y = 0.18;
  torsoGroup.add(chest);

  // Overall bib & shoulder straps
  const bib = makeShadowed(new THREE.BoxGeometry(0.115, 0.14, 0.03), overallsMat);
  bib.position.set(0, 0.105, 0.095);
  torsoGroup.add(bib);
  for (const sx of [-1, 1]) {
    const strap = makeShadowed(new THREE.BoxGeometry(0.026, 0.15, 0.175), overallsMat);
    strap.position.set(sx * 0.048, 0.165, 0.0);
    torsoGroup.add(strap);
    const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.012, 10), buttonMat);
    btn.rotation.x = Math.PI / 2;
    btn.position.set(sx * 0.044, 0.155, 0.112);
    torsoGroup.add(btn);
  }

  // Head & Neck (proportionally larger round toddler head)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.24, 0.006);
  torsoGroup.add(headGroup);

  const neck = makeShadowed(new THREE.CylinderGeometry(0.036, 0.042, 0.05, 12), skinMat);
  neck.position.y = 0.02;
  headGroup.add(neck);

  const head = makeShadowed(new THREE.SphereGeometry(0.106, 22, 18), skinMat);
  head.scale.set(0.98, 1.02, 0.98);
  head.position.set(0, 0.125, 0.004);
  headGroup.add(head);

  // Cute round button nose, rosy cheeks, wide toddler eyes & smile
  const nose = makeShadowed(new THREE.SphereGeometry(0.012, 10, 10), skinMat);
  nose.position.set(0, 0.118, 0.108);
  headGroup.add(nose);

  for (const sx of [-1, 1]) {
    const ear = makeShadowed(new THREE.SphereGeometry(0.019, 10, 10), skinMat);
    ear.scale.set(0.45, 1.05, 0.72);
    ear.position.set(sx * 0.100, 0.122, -0.005);
    headGroup.add(ear);

    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.018, 10, 10), cheekMat);
    cheek.scale.set(1.1, 0.8, 0.45);
    cheek.position.set(sx * 0.056, 0.102, 0.088);
    headGroup.add(cheek);

    const eyeWhite = new THREE.Mesh(new THREE.SphereGeometry(0.015, 10, 10), eyeWhiteMat);
    eyeWhite.scale.set(1.1, 1.0, 0.55);
    eyeWhite.position.set(sx * 0.038, 0.136, 0.094);
    headGroup.add(eyeWhite);

    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.009, 8, 8), eyeDarkMat);
    pupil.position.set(sx * 0.038, 0.136, 0.102);
    headGroup.add(pupil);
  }

  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.007, 0.008), lipMat);
  mouth.position.set(0, 0.090, 0.097);
  headGroup.add(mouth);

  // Toddler hair cap + tuft / pigtails / curls
  const hairCap = makeShadowed(new THREE.SphereGeometry(0.110, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.52), hairMat);
  hairCap.rotation.x = -0.14;
  hairCap.position.set(0, 0.138, -0.008);
  headGroup.add(hairCap);

  if (st.hairKind === 'pigtails') {
    for (const sx of [-1, 1]) {
      const puff = makeShadowed(new THREE.SphereGeometry(0.036, 12, 10), hairMat);
      puff.position.set(sx * 0.105, 0.175, -0.025);
      headGroup.add(puff);
    }
  } else if (st.hairKind === 'curls') {
    for (const [cx, cy, cz] of [[0, 0.235, 0.02], [-0.05, 0.22, -0.02], [0.05, 0.22, -0.02], [0, 0.20, -0.07]]) {
      const curl = makeShadowed(new THREE.SphereGeometry(0.034, 10, 10), hairMat);
      curl.position.set(cx, cy, cz);
      headGroup.add(curl);
    }
  } else {
    const tuft = makeShadowed(new THREE.ConeGeometry(0.028, 0.055, 8), hairMat);
    tuft.rotation.x = 0.25;
    tuft.position.set(0.01, 0.245, 0.03);
    headGroup.add(tuft);
  }

  // Short chubby arms
  const buildArm = (sideSign) => {
    const shoulderPivot = new THREE.Group();
    shoulderPivot.position.set(sideSign * 0.118, 0.205, 0);
    torsoGroup.add(shoulderPivot);

    const upperArm = makeShadowed(new THREE.CapsuleGeometry(0.032, 0.085, 6, 10), shirtMat);
    upperArm.position.y = -0.055;
    shoulderPivot.add(upperArm);

    const elbowPivot = new THREE.Group();
    elbowPivot.position.set(0, -0.105, 0);
    shoulderPivot.add(elbowPivot);

    const forearm = makeShadowed(new THREE.CapsuleGeometry(0.028, 0.075, 6, 10), skinMat);
    forearm.position.y = -0.048;
    elbowPivot.add(forearm);

    const hand = makeShadowed(new THREE.SphereGeometry(0.028, 10, 10), skinMat);
    hand.position.y = -0.095;
    elbowPivot.add(hand);

    return { shoulderPivot, elbowPivot };
  };
  const leftArm = buildArm(1);
  const rightArm = buildArm(-1);

  // Short chubby toddler legs & cute rounded sneakers
  const buildLeg = (sideSign) => {
    const hipPivot = new THREE.Group();
    hipPivot.position.set(sideSign * 0.062, -0.01, 0);
    hipsGroup.add(hipPivot);

    const thigh = makeShadowed(new THREE.CapsuleGeometry(0.044, 0.11, 6, 12), overallsMat);
    thigh.position.y = -0.075;
    hipPivot.add(thigh);

    const kneePivot = new THREE.Group();
    kneePivot.position.set(0, -0.15, 0);
    hipPivot.add(kneePivot);

    const shin = makeShadowed(new THREE.CapsuleGeometry(0.038, 0.11, 6, 12), overallsMat);
    shin.position.y = -0.075;
    kneePivot.add(shin);

    const anklePivot = new THREE.Group();
    anklePivot.position.set(0, -0.155, 0);
    kneePivot.add(anklePivot);

    const shoe = makeShadowed(new THREE.BoxGeometry(0.068, 0.042, 0.125), shoeMat);
    shoe.position.set(0, -0.008, 0.026);
    anklePivot.add(shoe);

    const toe = makeShadowed(new THREE.SphereGeometry(0.034, 10, 10), shoeMat);
    toe.scale.set(1.0, 0.65, 1.1);
    toe.position.set(0, -0.011, 0.082);
    anklePivot.add(toe);

    const sole = makeShadowed(new THREE.BoxGeometry(0.072, 0.016, 0.138), soleMat);
    sole.position.set(0, -0.030, 0.030);
    anklePivot.add(sole);

    return { hipPivot, kneePivot, anklePivot };
  };
  const leftLeg = buildLeg(1);
  const rightLeg = buildLeg(-1);

  const bubble = createToddlerSpeechBubble();
  root.add(bubble.sprite);

  return {
    root,
    hipsGroup,
    torsoGroup,
    headGroup,
    mouth,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    setSpeech: bubble.setSpeech,
  };
}

export class ToddlerAgent {
  constructor(scene, furnitureManager, interactiveDoors, styleIndex = 0, getPeerToddlers = null) {
    this.scene = scene;
    this.furnitureManager = furnitureManager;
    this.interactiveDoors = interactiveDoors;
    this.doorById = new Map(interactiveDoors.map((d) => [d.id, d]));
    this.styleIndex = styleIndex;
    this.getPeerToddlers = getPeerToddlers;

    this.enabled = true;
    this.rig = buildToddlerMesh(styleIndex);
    this.scene.add(this.rig.root);

    const st = TODDLER_STYLES[styleIndex % TODDLER_STYLES.length];
    const roomWps = Object.entries(WAYPOINTS).filter(([, w]) => !w.doorId);
    let spawnWpId = st.spawnWp;
    let spawnOffX = st.offset[0];
    let spawnOffZ = st.offset[1];
    if (styleIndex >= TODDLER_STYLES.length && roomWps.length > 0) {
      const slot = roomWps[styleIndex % roomWps.length];
      spawnWpId = slot[0];
      const ring = 1 + Math.floor(styleIndex / roomWps.length);
      const ang = styleIndex * 2.399963;
      const rad = Math.min(0.55, 0.15 * ring);
      spawnOffX = Math.cos(ang) * rad;
      spawnOffZ = Math.sin(ang) * rad;
    }

    const startWp = WAYPOINTS[spawnWpId] || WAYPOINTS.livLCenter;
    this.currentWaypoint = spawnWpId;
    this.pos = new THREE.Vector3(startWp.x + spawnOffX, 0, startWp.z + spawnOffZ);
    this.yaw = (styleIndex * 1.7) % (Math.PI * 2);
    this.targetYaw = this.yaw;
    this.walkPhase = styleIndex * 1.1;
    this.idlePhase = styleIndex * 1.3;
    this.sitBlend = 0;

    // Sound hooks (injected from main.js)
    this.onStep = null;
    this.onBabble = null;

    this.waitingDoorTimer = 0;
    this.blockedDoorsMap = new Map();
    this.bumpAvoidTimer = 0;
    this.bumpAvoidSign = 1;
    this.stepDistAccum = 0;
    this.progressTimer = 0;
    this.progressRefX = this.pos.x;
    this.progressRefZ = this.pos.z;
    this.stuckCount = 0;

    // Mode: 'walk' | 'stand_play' | 'floor_sit'
    this.mode = 'walk';
    this.activityTimer = 0;
    this.babbleTimer = 2 + Math.random() * 6;
    this.phrase = TODDLER_PHRASES[styleIndex % TODDLER_PHRASES.length];
    this.pathQueue = [];
    this.pendingGoal = null;
    this.statusLabel = 'toddling around';

    this.rig.root.position.copy(this.pos);
    this.rig.root.rotation.y = this.yaw;
    this.pickNextGoal();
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

  getMapMarker() {
    if (!this.enabled) return null;
    return { x: this.pos.x, z: this.pos.z, yaw: this.yaw, label: this.statusLabel };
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
        const wp = WAYPOINTS[nxt];
        if (wp?.doorId && this.blockedDoorsMap.has(wp.doorId)) continue;
        const nextPath = [...path, nxt];
        if (nxt === goalId) return nextPath.slice(1);
        visited.add(nxt);
        queue.push(nextPath);
      }
    }
    return [];
  }

  pickNextGoal() {
    const curWp = this.findNearestWaypoint(this.pos.x, this.pos.z);
    const roomKeys = Object.keys(WAYPOINTS).filter((k) => !WAYPOINTS[k].doorId && k !== curWp);
    // Shuffle slightly and pick a reachable waypoint
    for (let attempt = 0; attempt < 6; attempt++) {
      const chosenId = roomKeys[Math.floor(Math.random() * roomKeys.length)] || 'livLCenter';
      const wpPath = this.computeBfsPath(curWp, chosenId);
      if (wpPath.length === 0 && chosenId !== curWp) continue;

      const jitterAngle = Math.random() * Math.PI * 2;
      const jitterR = 0.25 + Math.random() * 0.45;
      const wp = WAYPOINTS[chosenId];
      this.pathQueue = wpPath.map((id) => ({
        x: WAYPOINTS[id].x,
        z: WAYPOINTS[id].z,
        doorId: WAYPOINTS[id].doorId || null,
        wpId: id,
      }));
      this.pathQueue.push({
        x: wp.x + Math.cos(jitterAngle) * jitterR,
        z: wp.z + Math.sin(jitterAngle) * jitterR,
        wpId: chosenId,
      });
      this.pendingGoal = {
        sitOnFloor: Math.random() < 0.34,
        excited: Math.random() < 0.28,
      };
      this.mode = 'walk';
      this.statusLabel = 'toddling around';
      this.progressTimer = 0;
      this.progressRefX = this.pos.x;
      this.progressRefZ = this.pos.z;
      this.stuckCount = 0;
      return;
    }

    // Fallback: toddle in current room if all doors are blocked
    const localWp = WAYPOINTS[curWp] || WAYPOINTS.livLCenter;
    const ang = Math.random() * Math.PI * 2;
    this.pathQueue = [{ x: localWp.x + Math.cos(ang) * 0.55, z: localWp.z + Math.sin(ang) * 0.55, wpId: curWp }];
    this.pendingGoal = { sitOnFloor: true, excited: false };
    this.mode = 'walk';
  }

  update(dt, playerPos, avoidCtx = null, dogs = []) {
    if (!this.enabled) return;
    const cDt = Math.min(dt, 0.05);
    if (this.bumpAvoidTimer > 0) this.bumpAvoidTimer = Math.max(0, this.bumpAvoidTimer - cDt);
    for (const [dId, rem] of this.blockedDoorsMap) {
      if (rem <= cDt) this.blockedDoorsMap.delete(dId);
      else this.blockedDoorsMap.set(dId, rem - cDt);
    }

    // Notice nearby dog & cheerfully exclaim occasionally
    this.babbleTimer -= cDt;
    if (this.babbleTimer <= 0) {
      this.babbleTimer = 4.5 + Math.random() * 7.5;
      const nearDog = dogs?.some((d) => d.enabled && Math.hypot(d.pos.x - this.pos.x, d.pos.z - this.pos.z) < 2.0);
      if (nearDog) {
        this.phrase = 'Vovve! 🐶';
      } else {
        this.phrase = TODDLER_PHRASES[Math.floor(Math.random() * TODDLER_PHRASES.length)];
      }
      if (this.onBabble && Math.random() < 0.6) {
        this.onBabble(this.pos.x, this.pos.z);
      }
    }

    if (this.mode === 'walk') {
      this.updateWalking(cDt, playerPos, avoidCtx);
    } else if (this.mode === 'floor_sit') {
      this.idlePhase += cDt;
      this.sitBlend = Math.min(1, this.sitBlend + cDt * 2.5);
      this.activityTimer -= cDt;
      this.yaw = lerpAngle(this.yaw, this.targetYaw, Math.min(1, cDt * 4));
      this.applyPose(cDt, false);
      if (this.activityTimer <= 0) {
        this.sitBlend = 0;
        this.pickNextGoal();
      }
    } else {
      // stand_play
      this.idlePhase += cDt;
      this.sitBlend = Math.max(0, this.sitBlend - cDt * 3);
      this.activityTimer -= cDt;
      this.yaw = lerpAngle(this.yaw, this.targetYaw, Math.min(1, cDt * 4));
      this.applyPose(cDt, false);
      if (this.activityTimer <= 0) {
        this.pickNextGoal();
      }
    }

    const targetFloorY = getFloorElevation(this.pos.x, this.pos.z);
    this.pos.y += (targetFloorY - this.pos.y) * Math.min(1, cDt * 14);
    this.rig.root.position.copy(this.pos);
    this.rig.root.rotation.y = this.yaw;
  }

  updateWalking(dt, playerPos, avoidCtx = null) {
    if (this.pathQueue.length === 0) {
      this.targetYaw = Math.random() * Math.PI * 2;
      if (this.pendingGoal?.sitOnFloor) {
        this.mode = 'floor_sit';
        this.activityTimer = 3.5 + Math.random() * 4.5;
        this.statusLabel = 'playing on the floor';
      } else {
        this.mode = 'stand_play';
        this.activityTimer = 2.2 + Math.random() * 3.0;
        this.statusLabel = 'looking around curiously';
      }
      this.applyPose(dt, false);
      return;
    }

    const next = this.pathQueue[0];
    if (next.doorId) {
      const door = this.doorById.get(next.doorId);
      const distToDoor = Math.hypot(next.x - this.pos.x, next.z - this.pos.z);
      if (door && distToDoor < 1.0 && door.progress < 0.92) {
        // Closed doors block small toddlers briefly; if door remains closed, turn back to another room
        this.waitingDoorTimer += dt;
        if (this.waitingDoorTimer > 3.2) {
          this.waitingDoorTimer = 0;
          this.blockedDoorsMap.set(door.id, 14);
          this.pathQueue = [];
          this.pendingGoal = null;
          this.pickNextGoal();
          return;
        }
        this.idlePhase += dt;
        this.yaw = lerpAngle(this.yaw, Math.atan2(next.x - this.pos.x, next.z - this.pos.z), Math.min(1, dt * 6));
        this.applyPose(dt, false);
        return;
      }
    }
    this.waitingDoorTimer = 0;

    this.progressTimer += dt;
    if (this.progressTimer >= 1.1) {
      const moved = Math.hypot(this.pos.x - this.progressRefX, this.pos.z - this.progressRefZ);
      this.progressRefX = this.pos.x;
      this.progressRefZ = this.pos.z;
      this.progressTimer = 0;
      if (moved < 0.12) {
        this.stuckCount += 1;
        if (this.stuckCount === 1) {
          this.bumpAvoidSign = -this.bumpAvoidSign;
          this.bumpAvoidTimer = 0.95;
          if (this.pathQueue.length > 1 && !this.pathQueue[0]?.doorId) this.pathQueue.shift();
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

    if (dist < 0.16) {
      if (next.wpId) this.currentWaypoint = next.wpId;
      this.pathQueue.shift();
      this.applyPose(dt, dist > 0.02);
      return;
    }

    let moveDirX = dx / dist;
    let moveDirZ = dz / dist;

    if (avoidCtx) {
      const blockers = avoidCtx.blockers.filter((b) => b.ref !== this);
      const steer = computeAvoidanceSteer(
        this.pos.x,
        this.pos.z,
        0.22,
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

    const walkSpeed = this.pendingGoal?.excited ? 0.96 : 0.72;
    const step = Math.min(dist, walkSpeed * dt);
    this.pos.x += moveDirX * step;
    this.pos.z += moveDirZ * step;
    this.stepDistAccum += step;
    if (this.stepDistAccum >= 0.34) {
      this.stepDistAccum = 0;
      if (this.onStep) this.onStep(this.pos.x, this.pos.z);
    }

    const desiredYaw = Math.atan2(moveDirX, moveDirZ);
    this.yaw = lerpAngle(this.yaw, desiredYaw, Math.min(1, dt * 8.0));
    this.walkPhase += dt * (this.pendingGoal?.excited ? 10.5 : 8.2);
    this.applyPose(dt, true);
  }

  applyPose(dt, isWalking) {
    const r = this.rig;
    const standHipY = 0.34;
    const floorSitHipY = 0.12;
    const showBubble = this.babbleTimer > 3.0;
    r.setSpeech(showBubble ? this.phrase : null);
    r.mouth.scale.y = showBubble ? 1.0 + Math.abs(Math.sin(this.idlePhase * 10)) * 1.4 : 1.0;

    if (isWalking && this.sitBlend < 0.05) {
      const s = Math.sin(this.walkPhase);
      const c = Math.cos(this.walkPhase);

      // Bouncy side-to-side toddler waddle
      r.hipsGroup.position.y = standHipY + Math.abs(c) * 0.020;
      r.hipsGroup.rotation.z = s * 0.09;
      r.hipsGroup.rotation.y = s * 0.08;
      r.torsoGroup.rotation.x = 0.08;
      r.torsoGroup.rotation.z = -s * 0.06;
      r.torsoGroup.rotation.y = -s * 0.08;
      r.headGroup.rotation.y = Math.sin(this.walkPhase * 0.4) * 0.14;
      r.headGroup.rotation.x = -0.02;

      r.leftLeg.hipPivot.rotation.x = -s * 0.52;
      r.rightLeg.hipPivot.rotation.x = s * 0.52;
      r.leftLeg.kneePivot.rotation.x = Math.max(0, s * 0.62 + 0.12);
      r.rightLeg.kneePivot.rotation.x = Math.max(0, -s * 0.62 + 0.12);
      r.leftLeg.anklePivot.rotation.x = s * 0.15;
      r.rightLeg.anklePivot.rotation.x = -s * 0.15;

      // Arms held slightly out & up for toddler balance
      r.leftArm.shoulderPivot.rotation.x = -0.35 + s * 0.28;
      r.rightArm.shoulderPivot.rotation.x = -0.35 - s * 0.28;
      r.leftArm.shoulderPivot.rotation.z = 0.30;
      r.rightArm.shoulderPivot.rotation.z = -0.30;
      r.leftArm.elbowPivot.rotation.x = -0.55;
      r.rightArm.elbowPivot.rotation.x = -0.55;
      return;
    }

    const k = Math.min(1, dt * 8);
    const sit = this.sitBlend;
    const bounce = Math.sin(this.idlePhase * 3.2);

    r.hipsGroup.position.y = THREE.MathUtils.lerp(
      r.hipsGroup.position.y,
      THREE.MathUtils.lerp(standHipY, floorSitHipY, sit) + (1 - sit) * Math.abs(bounce) * 0.008,
      k
    );
    r.hipsGroup.rotation.z = THREE.MathUtils.lerp(r.hipsGroup.rotation.z, 0, k);
    r.hipsGroup.rotation.y = THREE.MathUtils.lerp(r.hipsGroup.rotation.y, 0, k);
    r.torsoGroup.rotation.z = THREE.MathUtils.lerp(r.torsoGroup.rotation.z, 0, k);
    r.torsoGroup.rotation.x = THREE.MathUtils.lerp(r.torsoGroup.rotation.x, sit > 0.3 ? 0.12 : 0.03, k);
    r.headGroup.rotation.y = THREE.MathUtils.lerp(r.headGroup.rotation.y, Math.sin(this.idlePhase * 0.9) * 0.28, k);
    r.headGroup.rotation.x = THREE.MathUtils.lerp(r.headGroup.rotation.x, -0.05 + bounce * 0.04, k);

    r.leftLeg.hipPivot.rotation.x = THREE.MathUtils.lerp(r.leftLeg.hipPivot.rotation.x, sit * -1.45, k);
    r.rightLeg.hipPivot.rotation.x = THREE.MathUtils.lerp(r.rightLeg.hipPivot.rotation.x, sit * -1.45, k);
    r.leftLeg.hipPivot.rotation.z = THREE.MathUtils.lerp(r.leftLeg.hipPivot.rotation.z, sit * 0.28, k);
    r.rightLeg.hipPivot.rotation.z = THREE.MathUtils.lerp(r.rightLeg.hipPivot.rotation.z, sit * -0.28, k);
    r.leftLeg.kneePivot.rotation.x = THREE.MathUtils.lerp(r.leftLeg.kneePivot.rotation.x, sit * 0.45, k);
    r.rightLeg.kneePivot.rotation.x = THREE.MathUtils.lerp(r.rightLeg.kneePivot.rotation.x, sit * 0.45, k);

    const wave = Math.sin(this.idlePhase * 4.5);
    r.leftArm.shoulderPivot.rotation.x = THREE.MathUtils.lerp(r.leftArm.shoulderPivot.rotation.x, -0.28 + wave * 0.14, k);
    r.rightArm.shoulderPivot.rotation.x = THREE.MathUtils.lerp(r.rightArm.shoulderPivot.rotation.x, -0.28 - wave * 0.14, k);
    r.leftArm.shoulderPivot.rotation.z = THREE.MathUtils.lerp(r.leftArm.shoulderPivot.rotation.z, 0.22, k);
    r.rightArm.shoulderPivot.rotation.z = THREE.MathUtils.lerp(r.rightArm.shoulderPivot.rotation.z, -0.22, k);
    r.leftArm.elbowPivot.rotation.x = THREE.MathUtils.lerp(r.leftArm.elbowPivot.rotation.x, -0.45, k);
    r.rightArm.elbowPivot.rotation.x = THREE.MathUtils.lerp(r.rightArm.elbowPivot.rotation.x, -0.45, k);
  }
}
