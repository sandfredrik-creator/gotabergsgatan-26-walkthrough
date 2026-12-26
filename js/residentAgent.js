import * as THREE from 'three';
import { computeAvoidanceSteer, pushCircleFromEnvironment } from './collisionUtils.js';
import { getFloorElevation } from './floorplan.js';
import { collectFurnitureSeats } from './mioCatalog.js';
import { createTextileMaterial } from './textures.js';

// Walkable interior navigation graph aligned to the 161 m² floorplan (openings & clear room corridors)
const WAYPOINTS = {
  hall: { x: 8.25, z: -8.30 },
  entre: { x: 7.02, z: -10.50 },
  doorKokHall: { x: 6.28, z: -6.50, doorId: 'door-kok-hall' },
  kokCenter: { x: 3.80, z: -7.70 },
  kokSink: { x: 2.65, z: -9.05, lookYaw: Math.PI }, // faces North (-Z) at sink
  kokStove: { x: 4.15, z: -9.05, lookYaw: Math.PI }, // faces North (-Z) at stove
  kokPocket: { x: 3.10, z: -5.70, doorId: 'door-kok-living' },
  livLNorth: { x: 3.10, z: -5.20 },
  livLNW: { x: 1.15, z: -5.05 },
  livLNE: { x: 5.25, z: -5.05 },
  livLCenter: { x: 6.35, z: -3.10 },
  livLWindow: { x: 1.05, z: -1.95, lookYaw: -Math.PI / 2 }, // faces West (-X) window
  livLFire: { x: 5.85, z: -1.75, lookYaw: Math.PI * 0.25 }, // faces SE (+X,+Z) 45° stove
  doorLivDouble: { x: 7.68, z: -3.00, doorId: 'door-living-double' },
  doorHallLivR: { x: 7.68, z: -6.50, doorId: 'door-hall-living' },
  livRCenter: { x: 8.60, z: -3.20 },
  livRNW: { x: 8.75, z: -5.20 },
  livRNorth: { x: 10.70, z: -5.75, lookYaw: Math.PI * 0.78 }, // courtyard bay window
  livRNE: { x: 12.10, z: -4.50 },
  livRSouth: { x: 8.60, z: -1.35 },
  livRSE: { x: 12.10, z: -1.35 },
  doorPassage: { x: 12.93, z: -1.40, doorId: 'door-passage' },
  passageWest: { x: 14.22, z: -1.40 },
  passageMid: { x: 17.20, z: -1.40 },
  doorSov1: { x: 14.22, z: -2.23, doorId: 'door-sovrum-1' },
  sov1Center: { x: 14.08, z: -3.25 },
  doorSov2: { x: 17.20, z: -2.23, doorId: 'door-sovrum-2' },
  sov2Center: { x: 17.28, z: -3.45 },
};

const EDGES = [
  ['hall', 'entre'],
  ['hall', 'doorKokHall'],
  ['doorKokHall', 'kokCenter'],
  ['hall', 'doorHallLivR'],
  ['doorHallLivR', 'livRNW'],
  ['kokCenter', 'kokSink'],
  ['kokCenter', 'kokStove'],
  ['kokSink', 'kokStove'],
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

const STAND_ACTIVITIES = [
  { waypoint: 'kokSink', kind: 'kitchen_counter', label: 'by the kitchen sink', duration: [6, 11] },
  { waypoint: 'kokStove', kind: 'kitchen_stove', label: 'at the stove', duration: [6, 11] },
  { waypoint: 'livLFire', kind: 'fireplace', label: 'by the corner stove', duration: [5, 9] },
  { waypoint: 'livLWindow', kind: 'window', label: 'looking out the living room window', duration: [5, 8] },
  { waypoint: 'livRNorth', kind: 'window', label: 'looking out toward the courtyard', duration: [5, 8] },
  { waypoint: 'entre', kind: 'idle_room', label: 'in the entrance', duration: [3, 6] },
  { waypoint: 'sov1Center', kind: 'idle_room', label: 'in the bedroom', duration: [4, 7] },
];

function lerpAngle(a, b, t) {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

const PERSON_STYLES = [
  { gender: 'woman', skin: 0xe3b698, hair: 0x3a281e, sweater: 0xd8cfc2, collar: 0xc6bdb0, pants: 0x2b3648, shoe: 0x35383d, spawnWp: 'livLCenter', offset: [0, 0] },
  { gender: 'woman', skin: 0xd6a17e, hair: 0x1d1816, sweater: 0x566b5d, collar: 0x485b4e, pants: 0x333840, shoe: 0x25282c, spawnWp: 'kokCenter', offset: [0.35, 0.25] },
  { gender: 'man', skin: 0xedc8ae, hair: 0x9b6b3e, sweater: 0x465c78, collar: 0x394b63, pants: 0x62584d, shoe: 0x48382c, spawnWp: 'livRCenter', offset: [-0.30, 0.20] },
  { gender: 'woman', skin: 0xa67352, hair: 0x191514, sweater: 0xa85848, collar: 0x8f493b, pants: 0x242a33, shoe: 0x2b2d30, spawnWp: 'hall', offset: [0.15, -0.20] },
  { gender: 'man', skin: 0xdfae8c, hair: 0x61422c, sweater: 0xc9a96e, collar: 0xb09158, pants: 0x2f3b4c, shoe: 0x3b3835, spawnWp: 'sov1Center', offset: [-0.20, 0.30] },
];

const CHAT_PHRASES = [
  'Hej! ☕',
  'Fint ljus!',
  'Mysig lgh!',
  'Kaffe sen?',
  'Hur mår du?',
  'Trevligt!',
];

const MINGLE_HUBS = [
  { id: 'livLCenter', wpId: 'livLWindow', x: 1.45, z: -1.45, rx: 0.85, rz: 0.85 },
  { id: 'livRCenter', wpId: 'livRNorth', x: 9.85, z: -5.70, rx: 0.85, rz: 0.45 },
  { id: 'kokCenter', wpId: 'kokCenter', x: 4.35, z: -7.45, rx: 0.85, rz: 0.85 },
  { id: 'sov1Center', wpId: 'sov1Center', x: 14.90, z: -5.85, rx: 0.85, rz: 0.42 },
  { id: 'sov2Center', wpId: 'sov2Center', x: 17.45, z: -3.45, rx: 0.45, rz: 0.65 },
  { id: 'hall', wpId: 'hall', x: 8.20, z: -8.25, rx: 1.05, rz: 0.62 },
];

function createSpeechBubble() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: true });
  const sprite = new THREE.Sprite(mat);
  sprite.position.set(0, 2.04, 0);
  sprite.scale.set(0.58, 0.29, 1);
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
      ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
      ctx.strokeStyle = '#64748b';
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

      ctx.fillStyle = '#0f172a';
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

function buildResidentMesh(styleIdx = 0) {
  const st = PERSON_STYLES[styleIdx % PERSON_STYLES.length];
  const root = new THREE.Group();
  root.name = `AnimatedResident-${styleIdx}`;

  const skinMat = new THREE.MeshStandardMaterial({ color: st.skin, roughness: 0.62, metalness: 0.02 });
  const hairMat = new THREE.MeshStandardMaterial({ color: st.hair, roughness: 0.78, metalness: 0.05 });
  const sweaterCol = new THREE.Color(st.sweater);
  const collarCol = new THREE.Color(st.collar);
  if (styleIdx >= PERSON_STYLES.length) {
    const hueShift = ((styleIdx * 0.6180339887) % 1);
    sweaterCol.offsetHSL(hueShift, 0.06, ((styleIdx % 3) - 1) * 0.05);
    collarCol.copy(sweaterCol).multiplyScalar(0.88);
  }
  const sweaterMat = createTextileMaterial({ style: 'knit', color: `#${sweaterCol.getHexString()}`, repeatX: 2.2, repeatY: 2.2 });
  const collarMat = createTextileMaterial({ style: 'knit', color: `#${collarCol.getHexString()}`, repeatX: 2.0, repeatY: 1.5 });
  const shirtMat = createTextileMaterial({ style: 'cotton', color: '#f4f3ef', repeatX: 2.0, repeatY: 1.5 });
  const pantsMat = createTextileMaterial({
    style: 'twill',
    color: `#${new THREE.Color(st.pants).getHexString()}`,
    repeatX: 2.0,
    repeatY: 2.5,
  });
  const beltMat = new THREE.MeshStandardMaterial({ color: 0x3a2a1e, roughness: 0.55 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xc8a45c, roughness: 0.3, metalness: 0.85 });
  const shoeUpperMat = new THREE.MeshStandardMaterial({ color: st.shoe, roughness: 0.52 });
  const shoeSoleMat = new THREE.MeshStandardMaterial({ color: 0xeae8e3, roughness: 0.72 });
  const eyeWhiteMat = new THREE.MeshStandardMaterial({ color: 0xfbfbfb, roughness: 0.25 });
  const eyeDarkMat = new THREE.MeshStandardMaterial({ color: 0x1e1815, roughness: 0.2 });
  const lipMat = new THREE.MeshStandardMaterial({ color: 0xc27b6b, roughness: 0.55 });

  const makeShadowed = (geo, mat) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  };

  // --- Pelvis / Hips (standing root height y = 0.89) ---
  const hipsGroup = new THREE.Group();
  hipsGroup.position.set(0, 0.89, 0);
  root.add(hipsGroup);

  const pelvis = makeShadowed(new THREE.CylinderGeometry(0.140, 0.152, 0.16, 18), pantsMat);
  pelvis.scale.set(1.12, 1, 0.78);
  pelvis.position.y = 0.03;
  hipsGroup.add(pelvis);

  const belt = makeShadowed(new THREE.CylinderGeometry(0.154, 0.154, 0.034, 18), beltMat);
  belt.scale.set(1.12, 1, 0.79);
  belt.position.y = 0.098;
  hipsGroup.add(belt);

  const buckle = makeShadowed(new THREE.BoxGeometry(0.044, 0.036, 0.016), brassMat);
  buckle.position.set(0, 0.098, 0.124);
  hipsGroup.add(buckle);

  // --- Torso / Spine ---
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 0.11, 0);
  hipsGroup.add(torsoGroup);

  const shirtHem = makeShadowed(new THREE.CylinderGeometry(0.147, 0.149, 0.030, 18), shirtMat);
  shirtHem.scale.set(1.13, 1, 0.79);
  shirtHem.position.y = 0.012;
  torsoGroup.add(shirtHem);

  const waist = makeShadowed(new THREE.CylinderGeometry(0.152, 0.148, 0.20, 20), sweaterMat);
  waist.scale.set(1.14, 1, 0.78);
  waist.position.y = 0.125;
  torsoGroup.add(waist);

  const chest = makeShadowed(new THREE.CylinderGeometry(0.166, 0.152, 0.24, 20), sweaterMat);
  chest.scale.set(1.14, 1, 0.76);
  chest.position.y = 0.32;
  torsoGroup.add(chest);

  const shoulders = makeShadowed(new THREE.CapsuleGeometry(0.070, 0.24, 10, 16), sweaterMat);
  shoulders.rotation.z = Math.PI / 2;
  shoulders.scale.set(0.95, 1, 0.90);
  shoulders.position.y = 0.415;
  torsoGroup.add(shoulders);

  const collar = makeShadowed(new THREE.TorusGeometry(0.068, 0.020, 10, 18), collarMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 0.455, 0.008);
  torsoGroup.add(collar);

  // --- Head & Neck ---
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.46, 0.01);
  torsoGroup.add(headGroup);

  const neck = makeShadowed(new THREE.CylinderGeometry(0.046, 0.054, 0.11, 14), skinMat);
  neck.position.y = 0.04;
  headGroup.add(neck);

  const head = makeShadowed(new THREE.SphereGeometry(0.106, 22, 18), skinMat);
  head.scale.set(0.92, 1.12, 0.98);
  head.position.set(0, 0.175, 0.006);
  headGroup.add(head);

  // Nose, ears, eyes, eyebrows, mouth
  const nose = makeShadowed(new THREE.ConeGeometry(0.014, 0.036, 8), skinMat);
  nose.rotation.x = Math.PI * 0.42;
  nose.position.set(0, 0.168, 0.108);
  headGroup.add(nose);

  for (const sx of [-1, 1]) {
    const ear = makeShadowed(new THREE.SphereGeometry(0.021, 10, 10), skinMat);
    ear.scale.set(0.42, 1.15, 0.72);
    ear.position.set(sx * 0.095, 0.170, -0.005);
    headGroup.add(ear);

    const eyeWhite = new THREE.Mesh(new THREE.SphereGeometry(0.013, 10, 10), eyeWhiteMat);
    eyeWhite.scale.set(1.2, 0.85, 0.6);
    eyeWhite.position.set(sx * 0.035, 0.190, 0.092);
    headGroup.add(eyeWhite);

    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.007, 8, 8), eyeDarkMat);
    pupil.position.set(sx * 0.035, 0.190, 0.100);
    headGroup.add(pupil);

    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.006, 0.008), hairMat);
    brow.rotation.z = sx * -0.08;
    brow.position.set(sx * 0.035, 0.210, 0.095);
    headGroup.add(brow);
  }

  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.006, 0.008), lipMat);
  mouth.position.set(0, 0.132, 0.095);
  headGroup.add(mouth);

  // Sculpted hair cap sitting cleanly above the brow + smooth temple waves & back bun
  const hairCap = makeShadowed(new THREE.SphereGeometry(0.111, 22, 18, 0, Math.PI * 2, 0, Math.PI * 0.50), hairMat);
  hairCap.scale.set(0.95, 1.06, 1.02);
  hairCap.rotation.x = -0.04;
  hairCap.position.set(0, 0.196, -0.006);
  headGroup.add(hairCap);

  const hairBack = makeShadowed(new THREE.SphereGeometry(0.096, 16, 14), hairMat);
  hairBack.scale.set(0.94, 1.08, 0.84);
  hairBack.position.set(0, 0.165, -0.040);
  headGroup.add(hairBack);

  if (st.gender === 'woman') {
    const hairBun = makeShadowed(new THREE.SphereGeometry(0.044, 14, 12), hairMat);
    hairBun.position.set(0, 0.165, -0.112);
    headGroup.add(hairBun);

    for (const sx of [-1, 1]) {
      const temple = makeShadowed(new THREE.SphereGeometry(0.048, 12, 12), hairMat);
      temple.scale.set(0.45, 1.15, 0.85);
      temple.position.set(sx * 0.082, 0.198, 0.012);
      headGroup.add(temple);
    }
  }

  // --- Arms ---
  const buildArm = (sideSign) => {
    const shoulderPivot = new THREE.Group();
    shoulderPivot.position.set(sideSign * 0.198, 0.415, 0);
    torsoGroup.add(shoulderPivot);

    const shoulderCap = makeShadowed(new THREE.SphereGeometry(0.048, 12, 12), sweaterMat);
    shoulderPivot.add(shoulderCap);

    const upperArm = makeShadowed(new THREE.CapsuleGeometry(0.046, 0.22, 8, 12), sweaterMat);
    upperArm.position.y = -0.13;
    shoulderPivot.add(upperArm);

    const elbowPivot = new THREE.Group();
    elbowPivot.position.set(0, -0.27, 0);
    shoulderPivot.add(elbowPivot);

    const forearm = makeShadowed(new THREE.CapsuleGeometry(0.038, 0.20, 8, 12), sweaterMat);
    forearm.position.y = -0.11;
    elbowPivot.add(forearm);

    const cuff = makeShadowed(new THREE.CylinderGeometry(0.037, 0.035, 0.025, 12), collarMat);
    cuff.position.y = -0.22;
    elbowPivot.add(cuff);

    const hand = makeShadowed(new THREE.SphereGeometry(0.036, 12, 10), skinMat);
    hand.scale.set(0.82, 1.25, 0.65);
    hand.position.y = -0.255;
    elbowPivot.add(hand);

    return { shoulderPivot, elbowPivot };
  };

  const leftArm = buildArm(1);
  const rightArm = buildArm(-1);

  // --- Wine glass carried in right hand when mingling ---
  const wineGlass = new THREE.Group();
  wineGlass.name = 'WineGlassProp';
  wineGlass.position.set(0, -0.262, 0.036);
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xf4f9ff,
    transparent: true,
    opacity: 0.45,
    roughness: 0.08,
    metalness: 0.06,
    clearcoat: 1.0,
    side: THREE.DoubleSide,
  });
  const isWhiteWine = styleIdx % 3 === 0;
  const wineMat = new THREE.MeshPhysicalMaterial({
    color: isWhiteWine ? 0xeedd82 : 0x6c0f1d,
    transparent: true,
    opacity: 0.86,
    roughness: 0.14,
    metalness: 0.02,
  });
  const glassFoot = new THREE.Mesh(new THREE.CylinderGeometry(0.030, 0.032, 0.004, 12), glassMat);
  glassFoot.position.y = -0.056;
  wineGlass.add(glassFoot);
  const glassStem = new THREE.Mesh(new THREE.CylinderGeometry(0.0035, 0.0035, 0.082, 8), glassMat);
  glassStem.position.y = -0.015;
  wineGlass.add(glassStem);
  const bowlPts = [
    new THREE.Vector2(0.003, 0.024),
    new THREE.Vector2(0.026, 0.034),
    new THREE.Vector2(0.037, 0.062),
    new THREE.Vector2(0.035, 0.095),
    new THREE.Vector2(0.029, 0.118),
  ];
  const glassBowl = new THREE.Mesh(new THREE.LatheGeometry(bowlPts, 14), glassMat);
  wineGlass.add(glassBowl);
  const wineLiquid = new THREE.Mesh(new THREE.CylinderGeometry(0.031, 0.019, 0.038, 12), wineMat);
  wineLiquid.position.y = 0.052;
  wineGlass.add(wineLiquid);
  wineGlass.visible = false;
  rightArm.elbowPivot.add(wineGlass);

  // --- Legs ---
  const buildLeg = (sideSign) => {
    const hipPivot = new THREE.Group();
    hipPivot.position.set(sideSign * 0.095, -0.02, 0);
    hipsGroup.add(hipPivot);

    const thigh = makeShadowed(new THREE.CapsuleGeometry(0.066, 0.30, 8, 14), pantsMat);
    thigh.position.y = -0.20;
    hipPivot.add(thigh);

    const kneePivot = new THREE.Group();
    kneePivot.position.set(0, -0.40, 0);
    hipPivot.add(kneePivot);

    const shin = makeShadowed(new THREE.CapsuleGeometry(0.052, 0.31, 8, 14), pantsMat);
    shin.position.y = -0.20;
    kneePivot.add(shin);

    const anklePivot = new THREE.Group();
    anklePivot.position.set(0, -0.41, 0);
    kneePivot.add(anklePivot);

    const shoeUpper = makeShadowed(new THREE.BoxGeometry(0.092, 0.055, 0.21), shoeUpperMat);
    shoeUpper.position.set(0, -0.02, 0.045);
    anklePivot.add(shoeUpper);

    const toeCap = makeShadowed(new THREE.SphereGeometry(0.046, 12, 10), shoeUpperMat);
    toeCap.scale.set(1.0, 0.60, 1.15);
    toeCap.position.set(0, -0.025, 0.14);
    anklePivot.add(toeCap);

    const sole = makeShadowed(new THREE.BoxGeometry(0.096, 0.022, 0.235), shoeSoleMat);
    sole.position.set(0, -0.049, 0.052);
    anklePivot.add(sole);

    return { hipPivot, kneePivot, anklePivot };
  };

  const leftLeg = buildLeg(1);
  const rightLeg = buildLeg(-1);
  const bubble = createSpeechBubble();
  root.add(bubble.sprite);

  return {
    root,
    hipsGroup,
    torsoGroup,
    headGroup,
    mouth,
    leftArm,
    rightArm,
    wineGlass,
    leftLeg,
    rightLeg,
    speechSprite: bubble.sprite,
    setSpeech: bubble.setSpeech,
  };
}

export class ResidentAgent {
  constructor(scene, furnitureManager, interactiveDoors, styleIndex = 0, getPeerResidents = null, behaviorMode = 'random') {
    this.scene = scene;
    this.furnitureManager = furnitureManager;
    this.interactiveDoors = interactiveDoors;
    this.doorById = new Map(interactiveDoors.map((d) => [d.id, d]));
    this.styleIndex = styleIndex;
    this.getPeerResidents = getPeerResidents;
    this.behaviorMode = behaviorMode; // 'mingle' | 'sit' | 'random'
    this.mingleSpotCheckTimer = 0;

    const st = PERSON_STYLES[styleIndex % PERSON_STYLES.length];
    this.gender = st.gender;
    this.enabled = true;
    this.rig = buildResidentMesh(styleIndex);
    this.scene.add(this.rig.root);

    const roomWps = Object.entries(WAYPOINTS).filter(([, w]) => !w.doorId);
    let spawnWpId = st.spawnWp;
    let spawnOffX = st.offset[0];
    let spawnOffZ = st.offset[1];
    if (styleIndex >= PERSON_STYLES.length && roomWps.length > 0) {
      const slot = roomWps[styleIndex % roomWps.length];
      spawnWpId = slot[0];
      const ring = 1 + Math.floor(styleIndex / roomWps.length);
      const ang = styleIndex * 2.399963;
      const rad = Math.min(0.55, 0.14 * ring);
      spawnOffX = Math.cos(ang) * rad;
      spawnOffZ = Math.sin(ang) * rad;
    }
    const startWp = WAYPOINTS[spawnWpId] || WAYPOINTS.livLCenter;
    this.currentWaypoint = spawnWpId;
    this.pos = new THREE.Vector3(startWp.x + spawnOffX, 0, startWp.z + spawnOffZ);
    this.yaw = (styleIndex * 1.3) % (Math.PI * 2);
    this.walkPhase = styleIndex * 0.9;
    this.idlePhase = styleIndex * 1.4;
    this.sitBlend = 0; // 0 = standing, 1 = seated
    this.waitingDoorTimer = 0;
    this.bumpAvoidTimer = 0;
    this.bumpAvoidSign = 1;
    this.stepDistAccum = 0;
    this.progressTimer = 0;
    this.progressRefX = this.pos.x;
    this.progressRefZ = this.pos.z;
    this.stuckCount = 0;

    // Sound hooks (injected from main.js)
    this.onStep = null;
    this.onSpeak = null;
    this.onStartle = null;
    this.onToast = null;
    this.talkSoundTimer = 0.2;

    // Conversation & mingling toast state
    this.talkPartner = null;
    this.talkTimer = 0;
    this.talkCooldown = 2 + (styleIndex % 4) * 1.5;
    this.talkRoleOffset = (styleIndex % 4) * 1.1;
    this.talkPhrase = CHAT_PHRASES[styleIndex % CHAT_PHRASES.length];
    this.talkResumeMode = 'walk';
    this.greetCheckMap = new Map();
    this.toastTimer = 0;
    this.toastDuration = 2.6;
    this.toastCooldown = 6 + ((styleIndex * 3.7) % 14);
    this.toastPartner = null;
    this.toastClinked = false;

    // Dog fear state — only some people can ever be startled, and only rarely
    this.isAfraidOfDogs = this.gender === 'woman' && (styleIndex === 0 || styleIndex % 3 === 0);
    this.fleePhrase = 'En hund! 😱';
    this.fearCooldown = 8 + Math.random() * 14;
    this.fleeRerouteCooldown = 0;
    this.dogCheckMap = new Map();

    // Mode: 'walk' | 'stand_activity' | 'mingle' | 'sit_down' | 'sitting' | 'stand_up' | 'talking' | 'flee'
    this.mode = 'walk';
    this.activityTimer = 0.35 + ((styleIndex * 0.43) % 2.4);
    this.activityKind = 'idle_room';
    this.targetYaw = this.yaw;
    this.pathQueue = [];
    this.pendingGoal = null;
    this.seatApproach = null;
    this.seatWorld = null;
    this.seatKey = null;
    this.standExitPos = null;
    this.mingleGroupKey = null;
    this.mingleRebalanceTimer = 1.0;
    this.mingleSpotCheckTimer = 1.5;
    this.failedSeatMap = new Map();
    this.lastAvoidCtx = null;
    this.statusLabel = 'walking in the apartment';

    this.rig.root.position.copy(this.pos);
    this.rig.root.rotation.y = this.yaw;
    this.pickNextGoal();
  }

  setBehaviorMode(newMode) {
    if (!['mingle', 'sit', 'random'].includes(newMode)) return;
    this.behaviorMode = newMode;
    this.talkPartner = null;
    this.toastTimer = 0;
    this.toastPartner = null;
    this.failedSeatMap.clear();
    this.rig.setSpeech(null);
    this.rig.mouth.scale.y = 1;

    if (newMode === 'sit') {
      if (this.mode === 'sitting' || this.mode === 'sit_down' || this.pendingGoal?.type === 'sit') {
        return;
      }
      this.pickNextGoal();
      return;
    }

    if (this.mode === 'sitting' || this.mode === 'sit_down') {
      this.mode = 'stand_up';
      this.statusLabel = 'standing up';
      return;
    }

    if (this.mode !== 'stand_up' && this.mode !== 'flee') {
      this.pickNextGoal();
    }
  }

  onBump(bx, bz) {
    if (this.mode !== 'walk') return;
    if (this.bumpAvoidTimer > 0.15) return;
    const fx = Math.sin(this.yaw);
    const fz = Math.cos(this.yaw);
    const lat = (bx - this.pos.x) * -fz + (bz - this.pos.z) * fx;
    this.bumpAvoidSign = Math.abs(lat) > 0.05 ? (lat > 0 ? -1 : 1) : 1;
    this.bumpAvoidTimer = 0.72;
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
      if (wp.doorId) continue; // prefer room centers over door thresholds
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
        const nextPath = [...path, nxt];
        if (nxt === goalId) return nextPath.slice(1);
        visited.add(nxt);
        queue.push(nextPath);
      }
    }
    return [];
  }

  collectSeatTargets() {
    const rawSeats = collectFurnitureSeats(this.furnitureManager?.items || []);
    const ctx = this.lastAvoidCtx;
    return rawSeats.map((s) => {
      let approachPos = s.approachPos;
      if (ctx && s.approachCandidates && s.approachCandidates.length > 1) {
        let bestCand = s.approachCandidates[0];
        let bestPenalty = Infinity;
        for (const cand of s.approachCandidates) {
          const pushed = pushCircleFromEnvironment(
            cand.x,
            cand.z,
            0.25,
            ctx.wallColliders,
            ctx.boxColliders,
            ctx.obbColliders,
            ctx.interactiveDoors,
            true
          );
          const pen = Math.hypot(pushed.x - cand.x, pushed.z - cand.z);
          if (pen < bestPenalty) {
            bestPenalty = pen;
            bestCand = cand;
            if (pen < 0.02) break;
          }
        }
        approachPos = bestCand;
      }
      return {
        key: s.key,
        label: s.label,
        seatPos: s.seatPos,
        approachPos,
        yaw: s.actorYaw,
        seatY: s.seatY,
        kind: s.kind,
        nearestWp: this.findNearestWaypoint(approachPos.x, approachPos.z),
      };
    });
  }

  getFreeSeatTargets() {
    const allSeats = this.collectSeatTargets();
    const peers = this.getPeerResidents?.() || [];
    const claimedKeys = new Set();
    const occupiedPositions = [];

    for (const p of peers) {
      if (p === this || !p.enabled) continue;
      if (p.pendingGoal?.type === 'sit' && p.pendingGoal.seat) {
        if (p.pendingGoal.seat.key) claimedKeys.add(p.pendingGoal.seat.key);
        occupiedPositions.push(p.pendingGoal.seat.seatPos);
      }
      if (p.mode === 'sitting' || p.mode === 'sit_down' || p.mode === 'stand_up') {
        if (p.seatKey) claimedKeys.add(p.seatKey);
        if (p.seatWorld) occupiedPositions.push(p.seatWorld);
      }
    }

    const available = allSeats.filter((s) => {
      if (claimedKeys.has(s.key)) return false;
      for (const pos of occupiedPositions) {
        if (Math.hypot(pos.x - s.seatPos.x, pos.z - s.seatPos.z) < 0.22) {
          return false;
        }
      }
      return true;
    });

    const preferred = available.filter((s) => !this.failedSeatMap.has(s.key));
    return preferred.length > 0 ? preferred : available;
  }

  getMingleAssignment() {
    const peers = (this.getPeerResidents?.() || []).filter((p) => p.enabled);
    const nonSeatedPeers = peers.filter(
      (p) =>
        p.mode !== 'sitting' &&
        p.mode !== 'sit_down' &&
        p.mode !== 'stand_up' &&
        p.pendingGoal?.type !== 'sit'
    );
    const nGroup = Math.max(1, nonSeatedPeers.length);
    // Keep at least 2 people per room group (except single person) and divide evenly across all 6 rooms
    const hubCount = Math.min(MINGLE_HUBS.length, Math.max(1, Math.floor(nGroup / 2)));
    const rank = Math.max(0, nonSeatedPeers.indexOf(this));
    const hubIdx = rank % hubCount;
    const groupPeers = nonSeatedPeers.filter((_, idx) => idx % hubCount === hubIdx);
    const slotInHub = Math.max(0, groupPeers.indexOf(this));
    const groupSize = Math.max(1, groupPeers.length);
    return {
      hubCount,
      hubIdx,
      slotInHub,
      groupSize,
      key: `${hubCount}:${hubIdx}`,
    };
  }

  checkMingleRebalance() {
    if (this.behaviorMode === 'random') return;
    if (this.mode !== 'mingle' && !(this.mode === 'walk' && this.pendingGoal?.type === 'mingle')) return;
    const next = this.getMingleAssignment();
    if (next.key !== this.mingleGroupKey) {
      this.routeToMingleGroup();
    }
  }

  onFurnitureLayoutChanged() {
    const seats = this.collectSeatTargets();
    if (this.mode === 'sitting' || this.mode === 'sit_down') {
      const match = seats.find(
        (s) =>
          s.key === this.seatKey &&
          this.seatWorld &&
          Math.hypot(s.seatPos.x - this.seatWorld.x, s.seatPos.z - this.seatWorld.z) < 0.25
      );
      if (!match) {
        this.mode = 'stand_up';
        this.pendingGoal = null;
        this.statusLabel = 'standing up';
      }
      return;
    }

    if (this.pendingGoal?.type === 'sit') {
      const target = this.pendingGoal.seat;
      const match = seats.find(
        (s) =>
          s.key === target?.key &&
          Math.hypot(s.seatPos.x - target.seatPos.x, s.seatPos.z - target.seatPos.z) < 0.25
      );
      if (!match) {
        this.pickNextGoal();
      }
      return;
    }

    if (
      this.behaviorMode === 'sit' &&
      (this.mode === 'mingle' || (this.mode === 'walk' && this.pendingGoal?.type === 'mingle'))
    ) {
      if (this.getFreeSeatTargets().length > 0) {
        this.pickNextGoal();
      }
    }
  }

  routeToMingleGroup() {
    const { hubIdx, slotInHub, groupSize, key } = this.getMingleAssignment();
    const hub = MINGLE_HUBS[hubIdx];
    this.mingleGroupKey = key;

    const ring = Math.floor(slotInHub / 8);
    const ringCount = Math.min(8, Math.max(2, groupSize - ring * 8));
    const angle = ((slotInHub % 8) / ringCount) * Math.PI * 2 + ring * 0.42;
    const scale = Math.min(1.08, 0.72 + ring * 0.28);
    let targetX = hub.x + Math.cos(angle) * hub.rx * scale;
    let targetZ = hub.z + Math.sin(angle) * hub.rz * scale;
    let sanitized = false;
    if (this.lastAvoidCtx) {
      const clamped = pushCircleFromEnvironment(
        targetX,
        targetZ,
        0.30,
        this.lastAvoidCtx.wallColliders,
        this.lastAvoidCtx.boxColliders,
        this.lastAvoidCtx.obbColliders,
        this.lastAvoidCtx.interactiveDoors,
        true
      );
      targetX = clamped.x;
      targetZ = clamped.z;
      sanitized = true;
    }
    const lookYaw = Math.atan2(hub.x - targetX, hub.z - targetZ);

    const curWp = this.findNearestWaypoint(this.pos.x, this.pos.z);
    const wpPath = this.computeBfsPath(curWp, hub.wpId);
    this.pathQueue = wpPath.map((id) => ({
      x: WAYPOINTS[id].x,
      z: WAYPOINTS[id].z,
      doorId: WAYPOINTS[id].doorId || null,
      wpId: id,
    }));
    this.pathQueue.push({ x: targetX, z: targetZ, wpId: hub.wpId });
    this.pendingGoal = { type: 'mingle', hub, lookYaw, sanitized };
    this.mode = 'walk';
    this.mingleSpotCheckTimer = 1.5;
    this.mingleRebalanceTimer = 1.2;
    this.statusLabel = 'joining a group to mingle';
    this.progressTimer = 0;
    this.progressRefX = this.pos.x;
    this.progressRefZ = this.pos.z;
    this.stuckCount = 0;
  }

  pickNextGoal() {
    // 1. MINGLE MODE: gather in equal social circles spread over all rooms
    if (this.behaviorMode === 'mingle') {
      this.routeToMingleGroup();
      return;
    }

    // 2. SIT DOWN MODE: use all available seats first; remaining people mingle
    if (this.behaviorMode === 'sit') {
      const seats = this.getFreeSeatTargets();
      if (seats.length > 0) {
        seats.sort(
          (a, b) =>
            Math.hypot(a.seatPos.x - this.pos.x, a.seatPos.z - this.pos.z) -
            Math.hypot(b.seatPos.x - this.pos.x, b.seatPos.z - this.pos.z)
        );
        const seat = seats[0];
        const curWp = this.findNearestWaypoint(this.pos.x, this.pos.z);
        const wpPath = this.computeBfsPath(curWp, seat.nearestWp);
        this.pathQueue = wpPath.map((id) => ({
          x: WAYPOINTS[id].x,
          z: WAYPOINTS[id].z,
          doorId: WAYPOINTS[id].doorId || null,
          wpId: id,
        }));
        this.pathQueue.push({ x: seat.approachPos.x, z: seat.approachPos.z, wpId: seat.nearestWp });
        this.pendingGoal = { type: 'sit', seat };
        this.mode = 'walk';
        this.statusLabel = `walking to ${seat.label}`;
        this.progressTimer = 0;
        this.progressRefX = this.pos.x;
        this.progressRefZ = this.pos.z;
        this.stuckCount = 0;
        return;
      }
      this.routeToMingleGroup();
      return;
    }

    // 3. RANDOM MODE: people just walk around across rooms
    const roomKeys = Object.keys(WAYPOINTS).filter((k) => !WAYPOINTS[k].doorId && k !== this.currentWaypoint);
    const chosenId = roomKeys[Math.floor(Math.random() * roomKeys.length)] || 'livLCenter';
    const curWp = this.findNearestWaypoint(this.pos.x, this.pos.z);
    const wpPath = this.computeBfsPath(curWp, chosenId);
    if (wpPath.length === 0) wpPath.push(chosenId);
    this.pathQueue = wpPath.map((id) => ({
      x: WAYPOINTS[id].x,
      z: WAYPOINTS[id].z,
      doorId: WAYPOINTS[id].doorId || null,
      wpId: id,
    }));
    this.pendingGoal = {
      type: 'stand',
      activity: {
        waypoint: chosenId,
        kind: 'idle_room',
        label: 'walking around',
        duration: [0.4, 1.3],
      },
    };
    this.mode = 'walk';
    this.statusLabel = 'walking around';
    this.progressTimer = 0;
    this.progressRefX = this.pos.x;
    this.progressRefZ = this.pos.z;
    this.stuckCount = 0;
  }

  triggerFleeFromDog(dog) {
    this.rig.setSpeech(null);
    this.rig.mouth.scale.y = 1;
    this.talkPartner = null;
    this.toastTimer = 0;
    this.toastPartner = null;
    this.sitBlend = 0;
    this.seatWorld = null;
    this.seatApproach = null;
    this.seatKey = null;
    this.pos.y = 0;
    this.rig.hipsGroup.rotation.x = 0;
    this.rig.speechSprite.position.y = 2.04;

    // Pick the room waypoint farthest from the dog
    let bestWpId = 'entre';
    let bestDist = -1;
    for (const [id, wp] of Object.entries(WAYPOINTS)) {
      if (wp.doorId) continue;
      const d = Math.hypot(wp.x - dog.pos.x, wp.z - dog.pos.z);
      if (d > bestDist) {
        bestDist = d;
        bestWpId = id;
      }
    }

    const curWp = this.findNearestWaypoint(this.pos.x, this.pos.z);
    const wpPath = this.computeBfsPath(curWp, bestWpId);
    if (wpPath.length === 0) wpPath.push(bestWpId);
    this.pathQueue = wpPath.map((id) => ({
      x: WAYPOINTS[id].x,
      z: WAYPOINTS[id].z,
      doorId: WAYPOINTS[id].doorId || null,
      wpId: id,
    }));
    this.pendingGoal = { type: 'flee', dog };
    this.mode = 'flee';
    this.fleePhrase = Math.random() < 0.5 ? 'En hund! 😱' : 'Hjälp! 😨';
    this.fleeRerouteCooldown = 2.5;
    this.fearCooldown = 45 + Math.random() * 25;
    if (this.onStartle) this.onStartle(this.pos.x, this.pos.z);
    this.statusLabel = 'running away from a dog';
    this.progressTimer = 0;
    this.progressRefX = this.pos.x;
    this.progressRefZ = this.pos.z;
    this.stuckCount = 0;
  }

  startToast(partner, isInitiator = false) {
    this.toastPartner = partner;
    this.toastTimer = this.toastDuration;
    this.toastCooldown = 24 + Math.random() * 20;
    this.toastClinked = !isInitiator;
    this.talkPhrase = 'Skål! 🥂';
  }

  startTalking(partner, roleOffset, duration) {
    this.talkResumeMode = this.mode === 'walk' && this.pathQueue.length > 0 ? 'walk' : 'pick_new';
    this.talkPartner = partner;
    this.talkTimer = duration;
    this.talkRoleOffset = roleOffset;
    this.talkSoundTimer = roleOffset === 0 ? 0.08 : 0.48;
    this.talkPhrase = CHAT_PHRASES[Math.floor(Math.random() * CHAT_PHRASES.length)];
    this.mode = 'talking';
    this.statusLabel = 'chatting with a neighbor';
  }

  endTalking() {
    this.rig.setSpeech(null);
    this.rig.mouth.scale.y = 1;
    this.talkPartner = null;
    this.talkCooldown = 14 + Math.random() * 6;
    this.progressTimer = 0;
    this.progressRefX = this.pos.x;
    this.progressRefZ = this.pos.z;
    this.stuckCount = 0;
    if (this.talkResumeMode === 'walk' && this.pathQueue.length > 0) {
      this.mode = 'walk';
      this.statusLabel = 'walking through the apartment';
    } else {
      this.pickNextGoal();
    }
  }

  update(dt, playerPos, avoidCtx = null, dogs = []) {
    if (!this.enabled) return;
    if (avoidCtx) this.lastAvoidCtx = avoidCtx;
    const cDt = Math.min(dt, 0.05);
    if (this.bumpAvoidTimer > 0) this.bumpAvoidTimer = Math.max(0, this.bumpAvoidTimer - cDt);
    if (this.talkCooldown > 0) this.talkCooldown = Math.max(0, this.talkCooldown - cDt);
    if (this.toastCooldown > 0 && this.toastTimer <= 0) this.toastCooldown = Math.max(0, this.toastCooldown - cDt);
    if (this.fleeRerouteCooldown > 0) this.fleeRerouteCooldown = Math.max(0, this.fleeRerouteCooldown - cDt);
    if (this.fearCooldown > 0 && this.mode !== 'flee') {
      this.fearCooldown = Math.max(0, this.fearCooldown - cDt);
    }
    for (const [peer, rem] of this.greetCheckMap) {
      if (rem <= cDt) this.greetCheckMap.delete(peer);
      else this.greetCheckMap.set(peer, rem - cDt);
    }
    for (const [dog, rem] of this.dogCheckMap) {
      if (rem <= cDt) this.dogCheckMap.delete(dog);
      else this.dogCheckMap.set(dog, rem - cDt);
    }
    for (const [sKey, rem] of this.failedSeatMap) {
      if (rem <= cDt) this.failedSeatMap.delete(sKey);
      else this.failedSeatMap.set(sKey, rem - cDt);
    }

    // Only certain residents get startled by dogs, and only rarely when close
    if (this.isAfraidOfDogs && dogs && dogs.length > 0) {
      if (this.mode === 'flee') {
        if (this.fleeRerouteCooldown <= 0) {
          let closeDog = null;
          let closeD = Infinity;
          for (const d of dogs) {
            if (!d.enabled) continue;
            const dist = Math.hypot(d.pos.x - this.pos.x, d.pos.z - this.pos.z);
            if (dist < 1.5 && dist < closeD) {
              closeD = dist;
              closeDog = d;
            }
          }
          if (closeDog) {
            this.triggerFleeFromDog(closeDog);
          }
        }
      } else if (this.fearCooldown <= 0 && (this.mode === 'walk' || this.mode === 'stand_activity' || this.mode === 'talking')) {
        for (const d of dogs) {
          if (!d.enabled || this.dogCheckMap.has(d)) continue;
          const dist = Math.hypot(d.pos.x - this.pos.x, d.pos.z - this.pos.z);
          if (dist < 1.35) {
            this.dogCheckMap.set(d, 26 + Math.random() * 14);
            if (Math.random() < 0.12) {
              this.triggerFleeFromDog(d);
              break;
            }
          }
        }
      }
    }

    if (this.mode !== 'talking' && this.mode !== 'mingle' && this.mode !== 'flee') {
      this.rig.setSpeech(null);
      this.rig.mouth.scale.y = 1;
    }

    if (this.mode === 'walk' || this.mode === 'flee') {
      if (this.mode === 'walk' && this.pendingGoal?.type === 'mingle' && this.behaviorMode !== 'random') {
        if (this.behaviorMode === 'sit') {
          this.mingleSpotCheckTimer -= cDt;
          if (this.mingleSpotCheckTimer <= 0) {
            this.mingleSpotCheckTimer = 1.5;
            if (this.getFreeSeatTargets().length > 0) {
              this.pickNextGoal();
              return;
            }
          }
        }
        this.mingleRebalanceTimer -= cDt;
        if (this.mingleRebalanceTimer <= 0) {
          this.mingleRebalanceTimer = 1.2;
          this.checkMingleRebalance();
        }
      }
      this.updateWalking(cDt, playerPos, avoidCtx);
    } else if (this.mode === 'mingle') {
      this.idlePhase += cDt;
      this.activityTimer -= cDt;
      if (this.toastTimer > 0) {
        this.toastTimer = Math.max(0, this.toastTimer - cDt);
        if (this.toastPartner && this.toastPartner.enabled) {
          this.targetYaw = Math.atan2(
            this.toastPartner.pos.x - this.pos.x,
            this.toastPartner.pos.z - this.pos.z
          );
        }
        const progress = 1 - this.toastTimer / this.toastDuration;
        if (progress >= 0.36 && !this.toastClinked) {
          this.toastClinked = true;
          if (this.onToast) {
            const cx = this.toastPartner ? (this.pos.x + this.toastPartner.pos.x) * 0.5 : this.pos.x;
            const cz = this.toastPartner ? (this.pos.z + this.toastPartner.pos.z) * 0.5 : this.pos.z;
            this.onToast(cx, cz);
          }
        }
        if (this.toastTimer <= 0) {
          this.toastPartner = null;
          this.targetYaw = this.pendingGoal?.lookYaw ?? this.yaw;
          this.talkPhrase = CHAT_PHRASES[Math.floor(Math.random() * CHAT_PHRASES.length)];
        }
      } else if (Math.random() < cDt * 0.12) {
        this.talkPhrase = CHAT_PHRASES[Math.floor(Math.random() * CHAT_PHRASES.length)];
      }
      this.yaw = lerpAngle(this.yaw, this.targetYaw, Math.min(1, cDt * 5.2));
      this.talkSoundTimer -= cDt;
      if (this.talkSoundTimer <= 0) {
        this.talkSoundTimer = 0.65 + Math.random() * 0.95;
        const peers = this.getPeerResidents?.() || [];
        const hasNearbyPeer = peers.some(
          (p) => p !== this && p.enabled && Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) < 2.8
        );
        if (hasNearbyPeer && this.onSpeak) {
          this.onSpeak(this.pos.x, this.pos.z, this.gender);
        }
      }
      this.applyPose(cDt, false);

      if (this.behaviorMode === 'sit') {
        this.mingleSpotCheckTimer -= cDt;
        if (this.mingleSpotCheckTimer <= 0) {
          this.mingleSpotCheckTimer = 1.5;
          if (this.getFreeSeatTargets().length > 0) {
            this.pickNextGoal();
            return;
          }
        }
      }
      this.mingleRebalanceTimer -= cDt;
      if (this.mingleRebalanceTimer <= 0) {
        this.mingleRebalanceTimer = 1.2;
        this.checkMingleRebalance();
      }
      if (this.activityTimer <= 0) {
        this.pickNextGoal();
      }
    } else if (this.mode === 'talking') {
      this.idlePhase += cDt;
      this.talkTimer -= cDt;
      if (!this.talkPartner || !this.talkPartner.enabled || this.talkPartner.mode !== 'talking' || this.talkTimer <= 0) {
        this.endTalking();
      } else {
        const dx = this.talkPartner.pos.x - this.pos.x;
        const dz = this.talkPartner.pos.z - this.pos.z;
        const dist = Math.hypot(dx, dz);
        this.targetYaw = Math.atan2(dx, dz);
        this.yaw = lerpAngle(this.yaw, this.targetYaw, Math.min(1, cDt * 7.5));
        // Keep comfortable 0.90m conversational distance if too close
        if (dist > 1e-4 && dist < 0.86) {
          this.pos.x -= (dx / dist) * Math.min(0.4, (0.86 - dist) * cDt * 2.5);
          this.pos.z -= (dz / dist) * Math.min(0.4, (0.86 - dist) * cDt * 2.5);
        }
        this.talkSoundTimer -= cDt;
        if (this.talkSoundTimer <= 0) {
          this.talkSoundTimer = 0.45 + Math.random() * 0.55;
          if (this.onSpeak) this.onSpeak(this.pos.x, this.pos.z, this.gender);
        }
        this.applyPose(cDt, false);
      }
    } else if (this.mode === 'sit_down') {
      this.sitBlend = Math.min(1, this.sitBlend + cDt * 1.9);
      if (this.seatWorld && this.seatApproach) {
        this.pos.x = THREE.MathUtils.lerp(this.seatApproach.x, this.seatWorld.x, this.sitBlend);
        this.pos.z = THREE.MathUtils.lerp(this.seatApproach.z, this.seatWorld.z, this.sitBlend);
        this.yaw = lerpAngle(this.yaw, this.targetYaw, Math.min(1, cDt * 8));
      }
      if (this.sitBlend >= 1) {
        this.mode = 'sitting';
        this.activityTimer = 7 + Math.random() * 6;
        this.statusLabel = this.pendingGoal?.seat?.label || 'sitting';
      }
      this.applyPose(cDt, false);
    } else if (this.mode === 'sitting') {
      this.idlePhase += cDt;
      if (this.behaviorMode !== 'sit') {
        this.activityTimer -= cDt;
      }
      this.yaw = lerpAngle(this.yaw, this.targetYaw, Math.min(1, cDt * 5));
      this.applyPose(cDt, false);
      if (this.behaviorMode !== 'sit' && this.activityTimer <= 0) {
        this.mode = 'stand_up';
        this.statusLabel = 'standing up';
      }
    } else if (this.mode === 'stand_up') {
      this.sitBlend = Math.max(0, this.sitBlend - cDt * 2.1);
      if (this.seatWorld && this.seatApproach) {
        this.pos.x = THREE.MathUtils.lerp(this.seatApproach.x, this.seatWorld.x, this.sitBlend);
        this.pos.z = THREE.MathUtils.lerp(this.seatApproach.z, this.seatWorld.z, this.sitBlend);
      }
      if (this.sitBlend <= 0) {
        this.seatWorld = null;
        this.seatApproach = null;
        this.seatKey = null;
        this.pickNextGoal();
      }
      this.applyPose(cDt, false);
    } else if (this.mode === 'stand_activity') {
      this.idlePhase += cDt;
      this.activityTimer -= cDt;
      this.yaw = lerpAngle(this.yaw, this.targetYaw, Math.min(1, cDt * 4.5));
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
      if (this.mode === 'flee') {
        this.rig.setSpeech(null);
        this.pickNextGoal();
      } else if (this.pendingGoal?.type === 'sit') {
        const s = this.pendingGoal.seat;
        this.seatApproach = { ...this.pos };
        this.seatWorld = { ...s.seatPos };
        this.seatKey = s.key;
        this.targetYaw = s.yaw;
        this.activityKind = s.kind;
        this.mode = 'sit_down';
      } else if (this.pendingGoal?.type === 'mingle') {
        this.targetYaw = this.pendingGoal.lookYaw;
        this.activityKind = 'idle_room';
        this.activityTimer = 18 + Math.random() * 14;
        this.talkPhrase = CHAT_PHRASES[Math.floor(Math.random() * CHAT_PHRASES.length)];
        this.talkSoundTimer = 0.25 + (this.styleIndex % 4) * 0.35;
        this.mingleSpotCheckTimer = 1.5;
        this.mingleRebalanceTimer = 1.2;
        this.statusLabel = 'mingling & chatting';
        this.mode = 'mingle';
      } else if (this.pendingGoal?.type === 'stand') {
        const act = this.pendingGoal.activity;
        const wp = WAYPOINTS[act.waypoint];
        this.targetYaw = wp?.lookYaw ?? this.yaw;
        this.activityKind = act.kind;
        const [minT, maxT] = act.duration;
        this.activityTimer = minT + Math.random() * (maxT - minT);
        this.statusLabel = act.label;
        this.mode = 'stand_activity';
      } else {
        this.pickNextGoal();
      }
      this.applyPose(dt, false);
      return;
    }

    const next = this.pathQueue[0];

    // Check door clearance before crossing a doorway node
    if (next.doorId) {
      const door = this.doorById.get(next.doorId);
      const distToDoor = Math.hypot(next.x - this.pos.x, next.z - this.pos.z);
      if (door && distToDoor < 1.15 && door.progress < 0.92) {
        if (door.openState === 0) {
          door.openState = 1;
          door.isOpen = true;
        }
        this.waitingDoorTimer += dt;
        if (this.waitingDoorTimer > 2.6) {
          this.waitingDoorTimer = 0;
          this.pathQueue = [];
          this.pendingGoal = null;
          this.pickNextGoal();
          return;
        }
        this.idlePhase += dt;
        const lookDoorYaw = Math.atan2(next.x - this.pos.x, next.z - this.pos.z);
        this.yaw = lerpAngle(this.yaw, lookDoorYaw, Math.min(1, dt * 6));
        this.applyPose(dt, false);
        return;
      }
    }
    this.waitingDoorTimer = 0;

    // Stuck-progress watchdog: never stay trapped against any corner/furniture/crowd
    this.progressTimer += dt;
    if (this.progressTimer >= 1.1) {
      const moved = Math.hypot(this.pos.x - this.progressRefX, this.pos.z - this.progressRefZ);
      this.progressRefX = this.pos.x;
      this.progressRefZ = this.pos.z;
      this.progressTimer = 0;
      if (moved < 0.16) {
        this.stuckCount += 1;
        if (this.stuckCount === 1) {
          this.bumpAvoidSign = -this.bumpAvoidSign;
          this.bumpAvoidTimer = 1.1;
          if (this.pathQueue.length > 1 && !this.pathQueue[0]?.doorId) {
            this.pathQueue.shift();
          }
        } else {
          if (this.pendingGoal?.type === 'sit' && this.pendingGoal.seat?.key) {
            this.failedSeatMap.set(this.pendingGoal.seat.key, 6.0);
          }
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

    if (this.pendingGoal?.type === 'mingle' && !this.pendingGoal.sanitized && avoidCtx && this.pathQueue.length > 0) {
      const last = this.pathQueue[this.pathQueue.length - 1];
      const clamped = pushCircleFromEnvironment(
        last.x,
        last.z,
        0.30,
        avoidCtx.wallColliders,
        avoidCtx.boxColliders,
        avoidCtx.obbColliders,
        avoidCtx.interactiveDoors,
        true
      );
      last.x = clamped.x;
      last.z = clamped.z;
      this.pendingGoal.lookYaw = Math.atan2(this.pendingGoal.hub.x - last.x, this.pendingGoal.hub.z - last.z);
      this.pendingGoal.sanitized = true;
    }

    const dx = next.x - this.pos.x;
    const dz = next.z - this.pos.z;
    const dist = Math.hypot(dx, dz);

    const arrivalTol = this.pathQueue.length === 1 && this.pendingGoal?.type === 'sit' ? 0.28 : 0.14;
    if (dist < arrivalTol) {
      if (next.wpId) this.currentWaypoint = next.wpId;
      this.pathQueue.shift();
      this.applyPose(dt, dist > 0.02);
      return;
    }

    let moveDirX = dx / dist;
    let moveDirZ = dz / dist;

    if (avoidCtx) {
      const finalSeatApproach = this.pathQueue.length <= 1 && this.pendingGoal?.type === 'sit' && dist < 1.15;
      const blockers = avoidCtx.blockers.filter((b) => {
        if (b.ref === this) return false;
        if (finalSeatApproach && (b.ref?.mode === 'sitting' || b.ref?.mode === 'sit_down')) return false;
        return true;
      });
      // Skip intermediate non-door waypoint if someone is already standing on it
      const blockerOnNext = blockers.some((b) => Math.hypot(b.x - next.x, b.z - next.z) < 0.55);
      if (!next.doorId && blockerOnNext && dist < 0.78) {
        if (this.pathQueue.length > 1 || this.pendingGoal?.type === 'stand') {
          if (next.wpId) this.currentWaypoint = next.wpId;
          this.pathQueue.shift();
          this.applyPose(dt, false);
          return;
        }
      }

      const steer = computeAvoidanceSteer(
        this.pos.x,
        this.pos.z,
        0.28,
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

    if (this.mode === 'flee') {
      this.rig.setSpeech(this.fleePhrase);
    }

    const walkSpeed = this.mode === 'flee' ? 2.35 : 1.18;
    const step = Math.min(dist, walkSpeed * dt);
    this.pos.x += moveDirX * step;
    this.pos.z += moveDirZ * step;
    this.stepDistAccum += step;
    if (this.stepDistAccum >= 0.62) {
      this.stepDistAccum = 0;
      if (this.onStep) this.onStep(this.pos.x, this.pos.z);
    }

    const desiredYaw = Math.atan2(moveDirX, moveDirZ);
    this.yaw = lerpAngle(this.yaw, desiredYaw, Math.min(1, dt * (this.mode === 'flee' ? 12 : 8.5)));
    this.walkPhase += dt * (this.mode === 'flee' ? 11.8 : 6.4);
    this.applyPose(dt, true);
  }

  applyPose(dt, isWalking) {
    const r = this.rig;
    const sit = this.sitBlend;
    const seatHeight = this.pendingGoal?.seat?.seatY ?? 0.45;
    const standHipY = 0.89;
    const sitHipY = seatHeight + 0.04;
    const hasWineGlass =
      this.mode !== 'flee' &&
      sit < 0.1 &&
      (this.mode === 'mingle' || this.behaviorMode === 'mingle' || this.pendingGoal?.type === 'mingle');
    r.wineGlass.visible = hasWineGlass;

    if (isWalking && sit < 0.05) {
      const s = Math.sin(this.walkPhase);
      const c = Math.cos(this.walkPhase);
      const absC = Math.abs(c);

      r.speechSprite.position.y = 2.04;
      r.hipsGroup.rotation.x = 0;
      r.hipsGroup.position.y = standHipY + absC * 0.022;
      r.hipsGroup.rotation.y = s * 0.06;
      r.leftLeg.hipPivot.rotation.z = 0;
      r.rightLeg.hipPivot.rotation.z = 0;
      r.torsoGroup.rotation.x = 0.04;
      r.torsoGroup.rotation.y = -s * 0.09;
      r.headGroup.rotation.y = Math.sin(this.walkPhase * 0.35) * 0.10;
      r.headGroup.rotation.x = 0.02;

      // Leg stride (negative rotation.x swings forward)
      r.leftLeg.hipPivot.rotation.x = -s * 0.46;
      r.rightLeg.hipPivot.rotation.x = s * 0.46;
      r.leftLeg.kneePivot.rotation.x = Math.max(0, s * 0.58 + 0.08);
      r.rightLeg.kneePivot.rotation.x = Math.max(0, -s * 0.58 + 0.08);
      r.leftLeg.anklePivot.rotation.x = s * 0.14;
      r.rightLeg.anklePivot.rotation.x = -s * 0.14;

      // Natural counter-swinging arms (keep right arm steady carrying wine glass when mingling)
      const isFlee = this.mode === 'flee';
      r.leftArm.shoulderPivot.rotation.x = isFlee ? -0.75 + s * 0.45 : s * 0.34;
      r.leftArm.shoulderPivot.rotation.z = isFlee ? 0.24 : 0.08;
      r.leftArm.elbowPivot.rotation.x = isFlee ? -1.1 : -0.25 - Math.max(0, -s) * 0.18;
      if (hasWineGlass) {
        r.rightArm.shoulderPivot.rotation.x = -0.20 + s * 0.04;
        r.rightArm.shoulderPivot.rotation.z = -0.06;
        r.rightArm.elbowPivot.rotation.x = -1.32;
        r.wineGlass.rotation.x = -(r.rightArm.shoulderPivot.rotation.x + r.rightArm.elbowPivot.rotation.x);
      } else {
        r.rightArm.shoulderPivot.rotation.x = isFlee ? -0.75 - s * 0.45 : -s * 0.34;
        r.rightArm.shoulderPivot.rotation.z = isFlee ? -0.24 : -0.08;
        r.rightArm.elbowPivot.rotation.x = isFlee ? -1.1 : -0.25 - Math.max(0, s) * 0.18;
      }
      return;
    }

    r.speechSprite.position.y = 2.04;
    r.hipsGroup.rotation.x = THREE.MathUtils.lerp(r.hipsGroup.rotation.x, 0, Math.min(1, dt * 10));
    r.leftLeg.hipPivot.rotation.z = THREE.MathUtils.lerp(r.leftLeg.hipPivot.rotation.z, 0, Math.min(1, dt * 10));
    r.rightLeg.hipPivot.rotation.z = THREE.MathUtils.lerp(r.rightLeg.hipPivot.rotation.z, 0, Math.min(1, dt * 10));
    r.headGroup.rotation.z = THREE.MathUtils.lerp(r.headGroup.rotation.z, 0, Math.min(1, dt * 8));

    // Smooth blend between standing activity pose (sit=0) and seated pose (sit=1)
    const breathe = Math.sin(this.idlePhase * 1.9);
    const lookSweep = Math.sin(this.idlePhase * 0.55);
    const k = Math.min(1, dt * 8);

    const targetHipY = THREE.MathUtils.lerp(standHipY, sitHipY, sit) + breathe * 0.004 * (1 - sit);
    r.hipsGroup.position.y = THREE.MathUtils.lerp(r.hipsGroup.position.y, targetHipY, k);
    r.hipsGroup.rotation.y = THREE.MathUtils.lerp(r.hipsGroup.rotation.y, 0, k);

    const torsoLean = THREE.MathUtils.lerp(0.02, -0.10, sit) + breathe * 0.015;
    r.torsoGroup.rotation.x = THREE.MathUtils.lerp(r.torsoGroup.rotation.x, torsoLean, k);
    r.torsoGroup.rotation.y = THREE.MathUtils.lerp(r.torsoGroup.rotation.y, lookSweep * 0.05, k);

    r.headGroup.rotation.y = THREE.MathUtils.lerp(r.headGroup.rotation.y, lookSweep * 0.22, k);
    const isTalking = this.mode === 'talking' || this.mode === 'mingle';
    const isToasting = this.mode === 'mingle' && this.toastTimer > 0;
    const toastP = isToasting ? 1 - this.toastTimer / this.toastDuration : 0;
    const isSpeaking = isTalking && (isToasting || Math.sin(this.idlePhase * 1.65 + this.talkRoleOffset) > -0.1);

    if (isTalking) {
      const showToastBubble = isToasting && toastP > 0.12 && toastP < 0.88;
      r.setSpeech(showToastBubble ? 'Skål! 🥂' : isSpeaking && !isToasting ? this.talkPhrase : null);
      r.mouth.scale.y = isSpeaking ? 1.0 + Math.abs(Math.sin(this.idlePhase * 11.5)) * 1.6 : 1.0;
    }

    r.headGroup.rotation.x = THREE.MathUtils.lerp(
      r.headGroup.rotation.x,
      isTalking
        ? isSpeaking
          ? -0.02 + Math.sin(this.idlePhase * 3.1) * 0.04
          : 0.04 + Math.sin(this.idlePhase * 4.2) * 0.07
        : sit > 0.5
          ? 0.03
          : this.activityKind.startsWith('kitchen')
            ? 0.16
            : -0.02,
      k
    );

    // Legs: standing straight vs seated (~-85 deg thighs, +85 deg shins)
    const legPitch = sit * -1.48;
    const kneeBend = sit * 1.48;
    r.leftLeg.hipPivot.rotation.x = THREE.MathUtils.lerp(r.leftLeg.hipPivot.rotation.x, legPitch, k);
    r.rightLeg.hipPivot.rotation.x = THREE.MathUtils.lerp(r.rightLeg.hipPivot.rotation.x, legPitch, k);
    r.leftLeg.kneePivot.rotation.x = THREE.MathUtils.lerp(r.leftLeg.kneePivot.rotation.x, kneeBend, k);
    r.rightLeg.kneePivot.rotation.x = THREE.MathUtils.lerp(r.rightLeg.kneePivot.rotation.x, kneeBend, k);
    r.leftLeg.anklePivot.rotation.x = THREE.MathUtils.lerp(r.leftLeg.anklePivot.rotation.x, 0, k);
    r.rightLeg.anklePivot.rotation.x = THREE.MathUtils.lerp(r.rightLeg.anklePivot.rotation.x, 0, k);

    // Arms: seated relaxed lap/armrest OR kitchen counter task OR fireplace/window/toast pose
    let lShX = -0.05;
    let rShX = -0.05;
    let lElX = -0.16;
    let rElX = -0.16;
    let rShZ = sit > 0.35 ? -0.14 : -0.09;

    if (isToasting) {
      const lift = Math.sin(Math.min(1, toastP / 0.88) * Math.PI);
      const clink = Math.exp(-Math.pow((toastP - 0.38) / 0.08, 2));
      lShX = -0.16;
      lElX = -0.44;
      rShX = -0.24 - lift * 0.62 - clink * 0.12;
      rElX = -1.28 + lift * 0.42 - clink * 0.08;
      rShZ = THREE.MathUtils.lerp(-0.08, 0.08, lift);
    } else if (isTalking) {
      if (isSpeaking) {
        const gWave = Math.sin(this.idlePhase * 3.8 + this.talkRoleOffset);
        lShX = -0.36 + gWave * 0.14;
        lElX = -0.92 + gWave * 0.24;
        if (hasWineGlass) {
          rShX = -0.20 + Math.sin(this.idlePhase * 1.6) * 0.04;
          rElX = -1.28;
          rShZ = -0.07;
        } else {
          rShX = -0.28 - gWave * 0.12;
          rElX = -0.78 - gWave * 0.20;
        }
      } else {
        lShX = -0.14;
        lElX = -0.38;
        if (hasWineGlass) {
          rShX = -0.18 + Math.sin(this.idlePhase * 1.2) * 0.03;
          rElX = -1.26;
          rShZ = -0.07;
        } else {
          rShX = -0.18;
          rElX = -0.52;
        }
      }
    } else if (sit > 0.35) {
      lShX = -0.35;
      rShX = -0.35;
      lElX = -0.82;
      rElX = -0.82;
    } else if (this.activityKind === 'kitchen_counter' || this.activityKind === 'kitchen_stove') {
      const workWave = Math.sin(this.idlePhase * 2.8);
      lShX = -0.45 + workWave * 0.08;
      rShX = -0.52 - workWave * 0.10;
      lElX = -0.95 + workWave * 0.12;
      rElX = -1.02 - workWave * 0.14;
    } else if (this.activityKind === 'fireplace') {
      lShX = -0.28;
      rShX = -0.28;
      lElX = -0.55;
      rElX = -0.55;
    }

    r.leftArm.shoulderPivot.rotation.x = THREE.MathUtils.lerp(r.leftArm.shoulderPivot.rotation.x, lShX, k);
    r.rightArm.shoulderPivot.rotation.x = THREE.MathUtils.lerp(r.rightArm.shoulderPivot.rotation.x, rShX, k);
    r.leftArm.shoulderPivot.rotation.z = THREE.MathUtils.lerp(r.leftArm.shoulderPivot.rotation.z, sit > 0.35 ? 0.14 : 0.09, k);
    r.rightArm.shoulderPivot.rotation.z = THREE.MathUtils.lerp(r.rightArm.shoulderPivot.rotation.z, rShZ, k);
    r.leftArm.elbowPivot.rotation.x = THREE.MathUtils.lerp(r.leftArm.elbowPivot.rotation.x, lElX, k);
    r.rightArm.elbowPivot.rotation.x = THREE.MathUtils.lerp(r.rightArm.elbowPivot.rotation.x, rElX, k);
    if (hasWineGlass) {
      r.wineGlass.rotation.x = -(r.rightArm.shoulderPivot.rotation.x + r.rightArm.elbowPivot.rotation.x);
    }
  }
}

/**
 * Occasionally coordinates two nearby mingling residents to raise their wine glasses and toast.
 */
export function tryStartToasts(residents) {
  if (!residents || residents.length < 2) return;
  for (let i = 0; i < residents.length; i++) {
    const a = residents[i];
    if (!a.enabled || a.mode !== 'mingle' || a.toastTimer > 0 || a.toastCooldown > 0) continue;

    let bestPartner = null;
    let bestDist = Infinity;
    for (let j = 0; j < residents.length; j++) {
      if (i === j) continue;
      const b = residents[j];
      if (!b.enabled || b.mode !== 'mingle' || b.toastTimer > 0 || b.toastCooldown > 0) continue;
      const d = Math.hypot(b.pos.x - a.pos.x, b.pos.z - a.pos.z);
      if (d > 0.35 && d < 2.25 && d < bestDist) {
        bestDist = d;
        bestPartner = b;
      }
    }

    if (!bestPartner) {
      a.toastCooldown = 6 + Math.random() * 5;
      continue;
    }

    if (Math.random() < 0.38) {
      a.startToast(bestPartner, true);
      bestPartner.startToast(a, false);
    } else {
      a.toastCooldown = 8 + Math.random() * 8;
    }
  }
}

/**
 * Checks pairs of floor-level characters meeting each other and occasionally starts a short animated conversation.
 */
export function tryStartConversations(residents, interactiveDoors) {
  if (!residents || residents.length < 2) return;
  for (let i = 0; i < residents.length; i++) {
    const a = residents[i];
    if (
      !a.enabled ||
      a.behaviorMode === 'random' ||
      (a.mode !== 'walk' && a.mode !== 'stand_activity') ||
      a.talkCooldown > 0
    ) {
      continue;
    }

    for (let j = i + 1; j < residents.length; j++) {
      const b = residents[j];
      if (
        !b.enabled ||
        b.behaviorMode === 'random' ||
        (b.mode !== 'walk' && b.mode !== 'stand_activity') ||
        b.talkCooldown > 0
      ) {
        continue;
      }

      const dist = Math.hypot(b.pos.x - a.pos.x, b.pos.z - a.pos.z);
      if (dist < 0.70 || dist > 1.70) continue;
      if (a.greetCheckMap.has(b) || b.greetCheckMap.has(a)) continue;

      // Avoid stopping directly inside narrow doorway thresholds
      let inDoorway = false;
      for (const door of interactiveDoors) {
        if (
          Math.hypot(door.worldCenter.x - a.pos.x, door.worldCenter.z - a.pos.z) < 0.90 ||
          Math.hypot(door.worldCenter.x - b.pos.x, door.worldCenter.z - b.pos.z) < 0.90
        ) {
          inDoorway = true;
          break;
        }
      }
      if (inDoorway) continue;

      // Roll once per meeting
      a.greetCheckMap.set(b, 9);
      b.greetCheckMap.set(a, 9);

      if (Math.random() < 0.55) {
        const dur = 4.6 + Math.random() * 2.8;
        a.startTalking(b, 0, dur);
        b.startTalking(a, Math.PI, dur);
        break;
      }
    }
  }
}
