import * as THREE from 'three';
import { computeAvoidanceSteer, pushCircleFromEnvironment } from './collisionUtils.js';
import { KITCHEN_FLOOR_ELEVATION, KITCHEN_THRESHOLDS, getFloorElevation, getRoomAt } from './floorplan.js';

// Base station placed flush against North kitchen wall (z = -10.08) on the +4 cm elevated kitchen floor,
// directly to the left (-X) of the dishwasher (kok-dm at x = 1.41..2.01),
// cleanly clear of the West balcony door swing arc (x <= 0.75).
export const VACUUM_BASE = {
  x: 1.16,
  z: -10.07,        // Back face ~1 cm off North kitchen wall
  width: 0.38,      // 380 mm Dreame L50 Ultra omni-station width (x: 0.97..1.35, 6 cm left of dishwasher at 1.41)
  depth: 0.44,      // 440 mm main tower depth (+ 0.12 m sloped entry ramp flush with dishwasher front)
  height: 0.59,     // 590 mm tower height (fits cleanly below 0.90 m kitchen counter)
  dockZ: -9.68,     // Robot center Z when fully backed into the recessed washboard bay
  approachZ: -9.04, // Staging point directly in front of the ramp
};

export const VACUUM_BASE_COLLIDER = {
  minX: VACUUM_BASE.x - VACUUM_BASE.width * 0.5 - 0.01,
  maxX: VACUUM_BASE.x + VACUUM_BASE.width * 0.5 + 0.01,
  minZ: -10.08,
  maxZ: VACUUM_BASE.z + VACUUM_BASE.depth + 0.12,
};

const ROBOT_RADIUS = 0.175; // 350 mm Dreame L50 Ultra diameter

// Apartment-wide floor navigation graph (respects live door states & aligns squarely with kitchen thresholds)
const WAYPOINTS = {
  dockApproach: { x: VACUUM_BASE.x, z: VACUUM_BASE.approachZ, room: 'kok' },
  kokNW:        { x: 1.45, z: -8.65, room: 'kok' },
  kokCenter:    { x: 3.45, z: -8.35, room: 'kok' },
  kokEast:      { x: 4.85, z: -8.45, room: 'kok' },
  kokSouth:     { x: 3.65, z: -6.55, room: 'kok' },
  kokEastDoor:  { x: 5.72, z: -6.50, room: 'kok' },
  doorKokHall:  { x: 6.28, z: -6.50, doorId: 'door-kok-hall' },
  hall:         { x: 8.15, z: -8.25, room: 'hall' },
  hallSouth:    { x: 7.02, z: -6.50, room: 'hall' },
  entre:        { x: 7.02, z: -10.35, room: 'entre' },
  kokSouthDoor: { x: 3.10, z: -6.28, room: 'kok' },
  kokPocket:    { x: 3.10, z: -5.70, doorId: 'door-kok-living' },
  livLNorth:    { x: 3.10, z: -5.05, room: 'vardagsrum-l' },
  livLNW:       { x: 1.25, z: -4.95, room: 'vardagsrum-l' },
  livLNE:       { x: 5.20, z: -4.95, room: 'vardagsrum-l' },
  livLCenter:   { x: 5.65, z: -3.05, room: 'vardagsrum-l' },
  livLWest:     { x: 1.25, z: -2.05, room: 'vardagsrum-l' },
  doorLivDbl:   { x: 7.68, z: -3.00, doorId: 'door-living-double' },
  doorHallLivR: { x: 7.68, z: -6.50, doorId: 'door-hall-living' },
  livRNW:       { x: 8.55, z: -5.25, room: 'vardagsrum-r' },
  livRCenter:   { x: 8.65, z: -3.15, room: 'vardagsrum-r' },
  livRNorth:    { x: 11.20, z: -5.70, room: 'vardagsrum-r' },
  livRNE:       { x: 12.00, z: -4.35, room: 'vardagsrum-r' },
  livRSouth:    { x: 8.65, z: -1.30, room: 'vardagsrum-r' },
  livRSE:       { x: 12.00, z: -1.30, room: 'vardagsrum-r' },
  doorPassage:  { x: 12.93, z: -1.40, doorId: 'door-passage' },
  passageWest:  { x: 14.22, z: -1.40, room: 'passage' },
  doorSov1:     { x: 14.22, z: -2.23, doorId: 'door-sovrum-1' },
  sov1Center:   { x: 14.30, z: -3.35, room: 'sovrum-1' },
};

const EDGES = [
  ['dockApproach', 'kokNW'],
  ['kokNW', 'kokCenter'],
  ['kokCenter', 'kokEast'],
  ['kokCenter', 'kokSouth'],
  ['kokEast', 'kokSouth'],
  ['kokSouth', 'kokEastDoor'],
  ['kokEast', 'kokEastDoor'],
  ['kokEastDoor', 'doorKokHall'],
  ['kokSouth', 'kokSouthDoor'],
  ['kokSouthDoor', 'kokPocket'],
  ['doorKokHall', 'hallSouth'],
  ['hallSouth', 'hall'],
  ['hall', 'entre'],
  ['hallSouth', 'doorHallLivR'],
  ['doorHallLivR', 'livRNW'],
  ['kokPocket', 'livLNorth'],
  ['livLNorth', 'livLNW'],
  ['livLNorth', 'livLNE'],
  ['livLNW', 'livLWest'],
  ['livLNE', 'livLCenter'],
  ['livLCenter', 'doorLivDbl'],
  ['doorLivDbl', 'livRCenter'],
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
  const m = new Map();
  for (const k of Object.keys(WAYPOINTS)) m.set(k, []);
  for (const [a, b] of EDGES) {
    m.get(a).push(b);
    m.get(b).push(a);
  }
  return m;
})();

// Room cleaning zones (each defines a clean open floor sweep area where the robot runs neat parallel lanes)
const CLEANING_ZONES = [
  { id: 'kok-main',   wp: 'kokCenter',  minX: 1.55, maxX: 5.15, minZ: -9.15, maxZ: -6.20 },
  { id: 'hall-zone',  wp: 'hall',       minX: 6.70, maxX: 9.25, minZ: -8.90, maxZ: -7.65 },
  { id: 'entre-zone', wp: 'entre',      minX: 6.65, maxX: 7.70, minZ: -11.00, maxZ: -9.55 },
  { id: 'liv-l-zone', wp: 'livLNorth',  minX: 0.95, maxX: 5.85, minZ: -5.35, maxZ: -1.40 },
  { id: 'liv-r-zone', wp: 'livRCenter', minX: 8.20, maxX: 12.15, minZ: -5.80, maxZ: -1.10 },
  { id: 'sov1-zone',  wp: 'sov1Center', minX: 13.70, maxX: 14.95, minZ: -5.20, maxZ: -2.65 },
];

function normalizeAngle(a) {
  let d = ((a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function createRoundedRectShape(w, h, r) {
  const s = new THREE.Shape();
  const hw = w * 0.5;
  const hh = h * 0.5;
  const cr = Math.min(r, hw * 0.45, hh * 0.45);
  s.moveTo(-hw + cr, -hh);
  s.lineTo(hw - cr, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + cr);
  s.lineTo(hw, hh - cr);
  s.quadraticCurveTo(hw, hh, hw - cr, hh);
  s.lineTo(-hw + cr, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - cr);
  s.lineTo(-hw, -hh + cr);
  s.quadraticCurveTo(-hw, -hh, -hw + cr, -hh);
  return s;
}

// Procedural subtle fluted pearl-white panel + brushed gold "DREAME" badge for the L50 Ultra front cover
function createBaseFrontTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d');

  // Satin matte pearl-white base
  ctx.fillStyle = '#f3f2ee';
  ctx.fillRect(0, 0, 256, 512);

  // Subtle Dreame L50 vertical fluted panel lines in mid-section
  for (let x = 18; x < 238; x += 8) {
    ctx.fillStyle = 'rgba(180, 178, 172, 0.20)';
    ctx.fillRect(x, 128, 2, 232);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.fillRect(x + 2, 128, 2, 232);
  }

  // Clean inset dust-bag cover hairline
  ctx.strokeStyle = 'rgba(155, 152, 145, 0.48)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(14, 118, 228, 252, 16);
  ctx.stroke();

  // Champagne-gold minimalist Dreame wordmark near upper center
  ctx.fillStyle = '#b79b6b';
  ctx.font = '600 22px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('DREAME', 128, 66);

  ctx.fillStyle = 'rgba(165, 146, 112, 0.72)';
  ctx.font = '500 11px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText('L50 ULTRA', 128, 90);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRobotShadowTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 18, 64, 64, 62);
  g.addColorStop(0.0, 'rgba(0, 0, 0, 0.46)');
  g.addColorStop(0.65, 'rgba(0, 0, 0, 0.24)');
  g.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

// Build high-detail white Dreame L50 Ultra Omni Base Station
function buildBaseStationMesh() {
  const group = new THREE.Group();
  group.name = 'DreameL50BaseStation';

  const whiteMat = new THREE.MeshStandardMaterial({
    color: 0xf4f3ef,
    roughness: 0.34,
    metalness: 0.04,
  });
  const whiteTopMat = new THREE.MeshStandardMaterial({
    color: 0xf7f6f2,
    roughness: 0.28,
    metalness: 0.05,
  });
  const goldTrimMat = new THREE.MeshStandardMaterial({
    color: 0xcab082,
    roughness: 0.26,
    metalness: 0.78,
  });
  const bayDarkMat = new THREE.MeshStandardMaterial({
    color: 0x26282c,
    roughness: 0.58,
    metalness: 0.14,
  });
  const washboardMat = new THREE.MeshStandardMaterial({
    color: 0x35383e,
    roughness: 0.52,
    metalness: 0.18,
  });
  const frontTex = createBaseFrontTexture();
  const frontPanelMat = new THREE.MeshStandardMaterial({
    map: frontTex,
    roughness: 0.36,
    metalness: 0.04,
  });
  const ledMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xdff4ff,
    emissiveIntensity: 1.2,
    roughness: 0.2,
  });

  const W = VACUUM_BASE.width;
  const D = VACUUM_BASE.depth;
  const H = VACUUM_BASE.height;
  const bayH = 0.145;
  const backBlockD = 0.18; // Rear cabinet behind the recessed alcove (z = 0..0.18)

  // Upper rounded-corner white tower body (above the open docking alcove, y = bayH..H-0.02)
  const towerShape = createRoundedRectShape(W, D, 0.048);
  const towerGeo = new THREE.ExtrudeGeometry(towerShape, {
    depth: H - bayH - 0.022,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.005,
    bevelSegments: 3,
  });
  towerGeo.rotateX(-Math.PI / 2);
  const tower = new THREE.Mesh(towerGeo, whiteMat);
  tower.position.set(0, bayH + 0.002, D * 0.5);
  tower.castShadow = true;
  tower.receiveShadow = true;
  group.add(tower);

  // Lower rear white cabinet behind the docking bay (z = 0..backBlockD, y = 0..bayH)
  const rearLower = new THREE.Mesh(new THREE.BoxGeometry(W + 0.004, bayH + 0.004, backBlockD), whiteMat);
  rearLower.position.set(0, (bayH + 0.004) * 0.5, backBlockD * 0.5);
  rearLower.castShadow = true;
  rearLower.receiveShadow = true;
  group.add(rearLower);

  // Slim matte-white side cheeks framing the genuinely open docking bay (inner clearance = 0.356 m > 0.350 m robot)
  const cheekW = 0.014;
  const cheekD = D - backBlockD + 0.006;
  for (const side of [-1, 1]) {
    const cheek = new THREE.Mesh(new THREE.BoxGeometry(cheekW, bayH + 0.004, cheekD), whiteMat);
    cheek.position.set(side * (W * 0.5 - cheekW * 0.5 + 0.002), (bayH + 0.004) * 0.5, backBlockD + cheekD * 0.5 - 0.004);
    cheek.castShadow = true;
    cheek.receiveShadow = true;
    group.add(cheek);
  }

  // Dark recessed interior ceiling, rear wall & inner side liners inside the open alcove
  const innerW = W - cheekW * 2 - 0.002;
  const innerBack = new THREE.Mesh(new THREE.PlaneGeometry(innerW, bayH - 0.014), bayDarkMat);
  innerBack.position.set(0, 0.014 + (bayH - 0.014) * 0.5, backBlockD + 0.002);
  group.add(innerBack);

  const innerCeil = new THREE.Mesh(new THREE.PlaneGeometry(innerW, cheekD), bayDarkMat);
  innerCeil.rotation.x = Math.PI / 2;
  innerCeil.position.set(0, bayH - 0.002, backBlockD + cheekD * 0.5);
  group.add(innerCeil);

  // Dark washboard floor pan inside alcove (y = 0.014)
  const washFloor = new THREE.Mesh(new THREE.BoxGeometry(innerW, 0.014, cheekD), washboardMat);
  washFloor.position.set(0, 0.007, backBlockD + cheekD * 0.5);
  washFloor.receiveShadow = true;
  group.add(washFloor);

  // Subtle top water-tank lid & champagne-gold accent collar seam
  const seamShape = createRoundedRectShape(W + 0.004, D + 0.004, 0.05);
  const seamGeo = new THREE.ExtrudeGeometry(seamShape, { depth: 0.006, bevelEnabled: false });
  seamGeo.rotateX(-Math.PI / 2);
  const goldSeam = new THREE.Mesh(seamGeo, goldTrimMat);
  goldSeam.position.set(0, H - 0.024, D * 0.5);
  group.add(goldSeam);

  const lidGeo = new THREE.ExtrudeGeometry(createRoundedRectShape(W - 0.004, D - 0.004, 0.046), {
    depth: 0.018,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 2,
  });
  lidGeo.rotateX(-Math.PI / 2);
  const lid = new THREE.Mesh(lidGeo, whiteTopMat);
  lid.position.set(0, H - 0.018, D * 0.5);
  lid.castShadow = true;
  lid.receiveShadow = true;
  group.add(lid);

  // Fluted front dust-bag door & DREAME L50 ULTRA faceplate (upper front above open docking bay)
  const facePanel = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.036, H - 0.19), frontPanelMat);
  facePanel.position.set(0, 0.165 + (H - 0.19) * 0.5, D + 0.0062);
  group.add(facePanel);

  // Thin status LED strip centered near top of front bezel
  const statusLed = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.0045, 0.005), ledMat);
  statusLed.position.set(0, H - 0.045, D + 0.0055);
  group.add(statusLed);

  // Subtle dark trim lintel above docking mouth
  const mouthTop = new THREE.Mesh(new THREE.BoxGeometry(innerW + 0.004, 0.008, 0.014), bayDarkMat);
  mouthTop.position.set(0, bayH - 0.002, D - 0.002);
  group.add(mouthTop);

  // Two brushed-brass charging contact pads + IR homing beacon mounted on inner rear alcove wall
  for (const cx of [-0.044, 0.044]) {
    const contact = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.022, 0.005), goldTrimMat);
    contact.position.set(cx, 0.052, backBlockD + 0.005);
    group.add(contact);
  }
  const irWindow = new THREE.Mesh(
    new THREE.BoxGeometry(0.052, 0.014, 0.005),
    new THREE.MeshStandardMaterial({ color: 0x101216, roughness: 0.12, metalness: 0.3 })
  );
  irWindow.position.set(0, 0.114, backBlockD + 0.005);
  group.add(irWindow);

  // Sloped matte-white docking entry ramp extending forward (+Z) onto kitchen oak floor
  const rampBase = new THREE.Mesh(new THREE.BoxGeometry(W - 0.012, 0.014, 0.12), whiteMat);
  rampBase.position.set(0, 0.007, D + 0.058);
  rampBase.receiveShadow = true;
  group.add(rampBase);

  const rampSlope = new THREE.Mesh(new THREE.BoxGeometry(W - 0.022, 0.010, 0.12), whiteMat);
  rampSlope.position.set(0, 0.008, D + 0.064);
  rampSlope.rotation.x = 0.105;
  rampSlope.receiveShadow = true;
  group.add(rampSlope);

  // Subtle washboard traction ribs along ramp
  for (let i = -3; i <= 3; i++) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.0025, 0.082), washboardMat);
    rib.position.set(i * 0.040, 0.0135, D + 0.042);
    rib.rotation.x = 0.095;
    group.add(rib);
  }

  // Position flush against North kitchen wall on the +4 cm elevated kitchen floor, left of dishwasher
  group.position.set(VACUUM_BASE.x, KITCHEN_FLOOR_ELEVATION, VACUUM_BASE.z);

  return { group, ledMat };
}

// Build high-detail white Dreame L50 Ultra Robot Vacuum (with VersaLift LiDAR + ProLeap climbing legs)
function buildRobotMesh() {
  const root = new THREE.Group();
  root.name = 'DreameL50Robot';

  // Pitch pivot positioned at wheel-axle height (y = 0.032) so threshold climb/drop tilts naturally
  const chassisTiltGroup = new THREE.Group();
  chassisTiltGroup.position.y = 0.032;
  root.add(chassisTiltGroup);

  const bodyGroup = new THREE.Group();
  bodyGroup.position.y = -0.032;
  chassisTiltGroup.add(bodyGroup);

  const whiteShellMat = new THREE.MeshStandardMaterial({
    color: 0xf6f5f0,
    roughness: 0.24,
    metalness: 0.04,
  });
  const whiteBumperMat = new THREE.MeshStandardMaterial({
    color: 0xeeede8,
    roughness: 0.32,
    metalness: 0.04,
  });
  const goldAccentMat = new THREE.MeshStandardMaterial({
    color: 0xcab082,
    roughness: 0.24,
    metalness: 0.82,
  });
  const darkVisorMat = new THREE.MeshStandardMaterial({
    color: 0x16181c,
    roughness: 0.14,
    metalness: 0.35,
  });
  const darkBaseMat = new THREE.MeshStandardMaterial({
    color: 0x26282c,
    roughness: 0.72,
    metalness: 0.1,
  });
  const mopMat = new THREE.MeshStandardMaterial({
    color: 0xd9d7d0,
    roughness: 0.94,
    metalness: 0.0,
  });
  const statusRingMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xdff5ff,
    emissiveIntensity: 1.1,
    roughness: 0.2,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfff8e6,
    emissive: 0xfff0cc,
    emissiveIntensity: 0.45,
    roughness: 0.15,
  });

  // Grounded contact shadow beneath the robot
  const shadowMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(ROBOT_RADIUS * 2.5, ROBOT_RADIUS * 2.5),
    new THREE.MeshBasicMaterial({
      map: createRobotShadowTexture(),
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    })
  );
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.002;
  root.add(shadowMesh);

  // Lower dark chassis skirt
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(ROBOT_RADIUS * 0.97, ROBOT_RADIUS * 0.95, 0.022, 36), darkBaseMat);
  skirt.position.y = 0.017;
  skirt.castShadow = true;
  bodyGroup.add(skirt);

  // Main matte-white cylindrical body (height up to ~0.086 m)
  const mainBody = new THREE.Mesh(new THREE.CylinderGeometry(ROBOT_RADIUS, ROBOT_RADIUS, 0.056, 36), whiteShellMat);
  mainBody.position.y = 0.052;
  mainBody.castShadow = true;
  mainBody.receiveShadow = true;
  bodyGroup.add(mainBody);

  // Softly beveled top plate
  const topCap = new THREE.Mesh(new THREE.CylinderGeometry(ROBOT_RADIUS * 0.93, ROBOT_RADIUS, 0.008, 36), whiteShellMat);
  topCap.position.y = 0.084;
  topCap.receiveShadow = true;
  bodyGroup.add(topCap);

  // Signature champagne-gold perimeter trim ring on top edge
  const goldRing = new THREE.Mesh(new THREE.TorusGeometry(ROBOT_RADIUS * 0.93, 0.0024, 10, 48), goldAccentMat);
  goldRing.rotation.x = Math.PI / 2;
  goldRing.position.y = 0.0875;
  bodyGroup.add(goldRing);

  // Front spring bumper seam (front = +Z)
  const bumperArc = new THREE.Mesh(
    new THREE.CylinderGeometry(ROBOT_RADIUS + 0.0025, ROBOT_RADIUS + 0.0025, 0.044, 28, 1, true, -Math.PI * 0.44, Math.PI * 0.88),
    whiteBumperMat
  );
  bumperArc.position.y = 0.048;
  bodyGroup.add(bumperArc);

  // Front AI RGB + Dual-Laser dark smoked-glass optical visor (+Z face)
  const visor = new THREE.Mesh(
    new THREE.CylinderGeometry(ROBOT_RADIUS + 0.004, ROBOT_RADIUS + 0.004, 0.020, 20, 1, true, -0.34, 0.68),
    darkVisorMat
  );
  visor.position.y = 0.048;
  bodyGroup.add(visor);

  // Tiny front LED navigation headlight centered in visor
  const headlight = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.006, 0.005), headlightMat);
  headlight.position.set(0, 0.048, ROBOT_RADIUS + 0.003);
  bodyGroup.add(headlight);

  // Subtle floor headlight glow disc ahead of robot (visible mostly in Evening/Night mode)
  const headLightSpot = new THREE.PointLight(0xfff2d6, 0.0, 1.4, 2.0);
  headLightSpot.position.set(0, 0.06, ROBOT_RADIUS + 0.06);
  bodyGroup.add(headLightSpot);

  // VersaLift Retractable DToF LiDAR Turret (rises while cleaning, retracts flush when docking!)
  const turretGroup = new THREE.Group();
  turretGroup.position.set(0, 0.088, -0.022);
  bodyGroup.add(turretGroup);

  const turretWell = new THREE.Mesh(new THREE.RingGeometry(0.049, 0.054, 32), goldAccentMat);
  turretWell.rotation.x = -Math.PI / 2;
  turretWell.position.set(0, 0.0885, -0.022);
  bodyGroup.add(turretWell);

  const turretWindow = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.017, 28), darkVisorMat);
  turretWindow.position.y = 0.0085;
  turretGroup.add(turretWindow);

  const turretCap = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.006, 28), whiteShellMat);
  turretCap.position.y = 0.019;
  turretCap.castShadow = true;
  turretGroup.add(turretCap);

  const turretGoldRing = new THREE.Mesh(new THREE.TorusGeometry(0.047, 0.0018, 8, 32), goldAccentMat);
  turretGoldRing.rotation.x = Math.PI / 2;
  turretGoldRing.position.y = 0.022;
  turretGroup.add(turretGoldRing);

  // Internal spinning laser scanner dot inside turret optical slot
  const lidarRotor = new THREE.Group();
  lidarRotor.position.y = 0.009;
  const emitter = new THREE.Mesh(
    new THREE.BoxGeometry(0.012, 0.006, 0.048),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x38bdf8, emissiveIntensity: 0.7 })
  );
  lidarRotor.add(emitter);
  turretGroup.add(lidarRotor);

  // Subtle top capacitive power button & glowing status ring (+Z side of top deck)
  const statusRing = new THREE.Mesh(new THREE.RingGeometry(0.011, 0.015, 24), statusRingMat);
  statusRing.rotation.x = -Math.PI / 2;
  statusRing.position.set(0, 0.089, 0.072);
  bodyGroup.add(statusRing);

  // Spinning 3-arm front-right side sweeping brush
  const sideBrush = new THREE.Group();
  sideBrush.position.set(0.112, 0.011, 0.112);
  const brushHub = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.008, 12), darkBaseMat);
  sideBrush.add(brushHub);
  const bristleMat = new THREE.MeshStandardMaterial({ color: 0xb8bcc2, roughness: 0.75 });
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.003, 0.058), bristleMat);
    arm.position.set(Math.sin(a) * 0.028, 0, Math.cos(a) * 0.028);
    arm.rotation.y = a;
    sideBrush.add(arm);
  }
  bodyGroup.add(sideBrush);

  // Dual rear spinning rotary mop pads (visible underneath rear skirt)
  const mopPads = [];
  for (const mx of [-0.068, 0.068]) {
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.064, 0.009, 20), mopMat);
    pad.position.set(mx, 0.007, -0.072);
    bodyGroup.add(pad);
    mopPads.push(pad);
  }

  // Twin Dreame ProLeap™ retractable robotic climbing legs (deploy downward/forward on 4 cm kitchen thresholds)
  const proLeapLegs = [];
  for (const side of [-1, 1]) {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * 0.138, 0.032, 0.056);

    const hingeCap = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.014, 12), goldAccentMat);
    hingeCap.rotation.z = Math.PI / 2;
    legPivot.add(hingeCap);

    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.050, 0.016), whiteBumperMat);
    strut.position.set(0, -0.022, 0.010);
    strut.rotation.x = -0.35;
    strut.castShadow = true;
    legPivot.add(strut);

    const footPad = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.012, 0.034), darkBaseMat);
    footPad.position.set(0, -0.044, 0.022);
    legPivot.add(footPad);

    // Default folded neatly inside the wheel arch (invisible when driving on flat floors)
    legPivot.scale.setScalar(0.001);
    bodyGroup.add(legPivot);
    proLeapLegs.push(legPivot);
  }

  return {
    root,
    chassisTiltGroup,
    bodyGroup,
    shadowMesh,
    turretGroup,
    lidarRotor,
    sideBrush,
    mopPads,
    proLeapLegs,
    statusRingMat,
    headlightMat,
    headLightSpot,
  };
}

export class DreameL50Agent {
  constructor(scene, interactiveDoors) {
    this.scene = scene;
    this.interactiveDoors = interactiveDoors || [];
    this.enabled = true;

    // Build & mount static white base station + animated robot
    this.baseRig = buildBaseStationMesh();
    this.scene.add(this.baseRig.group);

    this.robotRig = buildRobotMesh();
    this.scene.add(this.robotRig.root);

    // Start actively running right out in front of the kitchen base station on the +4 cm elevated floor!
    this.pos = new THREE.Vector3(VACUUM_BASE.x, KITCHEN_FLOOR_ELEVATION, VACUUM_BASE.approachZ);
    this.yaw = 0.55; // Facing diagonally into KÖK
    this.pitch = 0; // Chassis pitch (negative = nose up climbing, positive = nose down dropping)
    this.speed = 0;

    // Lifecycle state: 'cleaning' | 'returning' | 'dock_align' | 'docking' | 'emptying' | 'charging' | 'undocking'
    this.state = 'cleaning';
    this.stateTimer = 0;
    this.cleanDuration = 48 + Math.random() * 22; // 48–70 s cleaning cycle before returning to base
    this.chargeDuration = 11 + Math.random() * 5;
    this.turretLift = 1.0; // 1 = raised, 0 = retracted flush

    // ProLeap™ 4 cm kitchen doorway threshold climb/drop state
    this.proLeapExtend = 0;         // 0 = retracted, 1 = deployed for 4 cm step climb
    this.thresholdMode = null;      // null | 'climb' | 'drop'
    this.thresholdSpeedScale = 1.0; // Slows gently while climbing/dropping over a threshold
    this._thresholdSoundCooldown = 0;
    this._lastDropLanded = false;
    this._lastDisplayedLabel = 'Cleaning';

    // Cleaning lane & navigation state
    this.zoneIndex = 0;
    this.zoneTimer = 11 + Math.random() * 8; // Venture across kitchen thresholds into adjacent rooms promptly
    this.path = [];
    this.laneHeading = 0.25;
    this.laneTurnPause = 0;
    this.laneTurnDir = 1;
    this.stuckTimer = 0;
    this.lastProgressPos = new THREE.Vector2(this.pos.x, this.pos.z);

    this.isNightMode = false;
    this.simTime = 0;

    // Callbacks wired by main.js / SoundEngine
    this.onStateChange = null;
    this.onChime = null;
    this.onThresholdStep = null;

    this._syncTransform();
  }

  getBasePosition() {
    return { x: VACUUM_BASE.x, z: VACUUM_BASE.z + VACUUM_BASE.depth * 0.5 };
  }

  setNightMode(isDark) {
    this.isNightMode = Boolean(isDark);
  }

  getStatusLabel() {
    if (this.thresholdMode === 'climb') return 'Climbing Step';
    if (this.thresholdMode === 'drop') return 'Crossing Step';
    switch (this.state) {
      case 'cleaning':   return 'Cleaning';
      case 'returning':  return 'Returning';
      case 'dock_align': return 'Docking';
      case 'docking':    return 'Docking';
      case 'emptying':   return 'Auto-Empty';
      case 'charging':   return 'Charging';
      case 'undocking':  return 'Starting';
      default:           return 'Cleaning';
    }
  }

  isRunningAudio() {
    return this.state === 'cleaning' || this.state === 'returning' || this.state === 'undocking' || this.state === 'docking';
  }

  isEmptyingAudio() {
    return this.state === 'emptying';
  }

  _setState(next) {
    if (this.state === next) return;
    this.state = next;
    this.stateTimer = 0;
    if (this.onStateChange) this.onStateChange(next, this.getStatusLabel());
  }

  // Send robot back to its kitchen base station on demand
  sendToBase() {
    if (this.state === 'docking' || this.state === 'emptying' || this.state === 'charging') return;
    this.path = this._computePathTo('dockApproach');
    this._setState('returning');
    if (this.onChime) this.onChime(this.pos.x, this.pos.z, 'return');
  }

  // Start / resume cleaning immediately
  startCleaning() {
    if (this.state === 'cleaning') return;
    if (this.state === 'charging' || this.state === 'emptying' || this.state === 'docking') {
      this._setState('undocking');
      if (this.onChime) this.onChime(this.pos.x, this.pos.z, 'start');
    } else {
      this.cleanDuration = 48 + Math.random() * 22;
      this.zoneTimer = 16 + Math.random() * 12;
      this.path = [];
      this._setState('cleaning');
      if (this.onChime) this.onChime(this.pos.x, this.pos.z, 'start');
    }
  }

  // Single-button toggle for HUD or E-key interaction
  toggleCycle() {
    if (this.state === 'cleaning' || this.state === 'undocking') {
      this.sendToBase();
    } else {
      this.startCleaning();
    }
  }

  _isDoorPassable(doorId) {
    if (!doorId) return true;
    const d = this.interactiveDoors.find((dr) => dr.id === doorId);
    if (!d) return true;
    return d.progress >= 0.72;
  }

  _nearestWaypoint(x, z) {
    let bestKey = 'kokCenter';
    let bestD = Infinity;
    for (const [k, wp] of Object.entries(WAYPOINTS)) {
      if (wp.doorId && !this._isDoorPassable(wp.doorId)) continue;
      const d = Math.hypot(wp.x - x, wp.z - z);
      if (d < bestD) {
        bestD = d;
        bestKey = k;
      }
    }
    return bestKey;
  }

  _computePathTo(goalKey) {
    const startKey = this._nearestWaypoint(this.pos.x, this.pos.z);
    if (startKey === goalKey) return [WAYPOINTS[goalKey]];

    const queue = [startKey];
    const prev = new Map([[startKey, null]]);
    while (queue.length > 0) {
      const cur = queue.shift();
      if (cur === goalKey) break;
      for (const nb of ADJACENCY.get(cur) || []) {
        if (prev.has(nb)) continue;
        const wp = WAYPOINTS[nb];
        if (wp.doorId && !this._isDoorPassable(wp.doorId)) continue;
        prev.set(nb, cur);
        queue.push(nb);
      }
    }

    if (!prev.has(goalKey)) {
      return [WAYPOINTS[goalKey]];
    }

    const keys = [];
    let cur = goalKey;
    while (cur) {
      keys.push(cur);
      cur = prev.get(cur);
    }
    keys.reverse();
    return keys.map((k) => WAYPOINTS[k]);
  }

  _pickNextCleaningZone() {
    // Filter to zones reachable through currently open doors
    const startKey = this._nearestWaypoint(this.pos.x, this.pos.z);
    const reachable = new Set([startKey]);
    const queue = [startKey];
    while (queue.length > 0) {
      const cur = queue.shift();
      for (const nb of ADJACENCY.get(cur) || []) {
        if (reachable.has(nb)) continue;
        const wp = WAYPOINTS[nb];
        if (wp.doorId && !this._isDoorPassable(wp.doorId)) continue;
        reachable.add(nb);
        queue.push(nb);
      }
    }

    const candidates = CLEANING_ZONES.filter((z) => reachable.has(z.wp));
    if (candidates.length === 0) return CLEANING_ZONES[0];
    if (candidates.length === 1) return candidates[0];

    const others = candidates.filter((_, idx) => idx !== this.zoneIndex);
    const pick = others[Math.floor(Math.random() * others.length)] || candidates[0];
    this.zoneIndex = CLEANING_ZONES.indexOf(pick);
    return pick;
  }

  _steerAndMove(dt, targetX, targetZ, moveSpeed, avoidCtx, allowDockEntry = false) {
    const dx = targetX - this.pos.x;
    const dz = targetZ - this.pos.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.02) {
      this.speed = 0;
      return { arrived: true, blocked: false };
    }

    let desiredYaw = Math.atan2(dx, dz);
    if (avoidCtx && !allowDockEntry) {
      const otherBlockers = (avoidCtx.blockers || []).filter((b) => b.ref !== this);
      const steer = computeAvoidanceSteer(
        this.pos.x,
        this.pos.z,
        ROBOT_RADIUS + 0.03,
        dx / dist,
        dz / dist,
        otherBlockers,
        0,
        1,
        avoidCtx.wallColliders,
        avoidCtx.boxColliders,
        avoidCtx.interactiveDoors,
        avoidCtx.obbColliders,
        true
      );
      if (steer) {
        desiredYaw = Math.atan2(steer.dirX, steer.dirZ);
      }
    }

    const yawDiff = normalizeAngle(desiredYaw - this.yaw);
    const turnRate = 2.4;
    this.yaw = normalizeAngle(this.yaw + Math.max(-turnRate * dt, Math.min(turnRate * dt, yawDiff)));

    // Real differential-drive robot pivots before driving fast when turning sharply,
    // and slows gently while ProLeap-climbing or descending a 4 cm kitchen doorway threshold
    const alignFactor = Math.max(0.18, Math.cos(yawDiff));
    const v = moveSpeed * alignFactor * this.thresholdSpeedScale;
    this.speed = v;

    const nextX = this.pos.x + Math.sin(this.yaw) * v * dt;
    const nextZ = this.pos.z + Math.cos(this.yaw) * v * dt;

    if (avoidCtx && !allowDockEntry) {
      const res = pushCircleFromEnvironment(
        nextX,
        nextZ,
        ROBOT_RADIUS,
        avoidCtx.wallColliders,
        avoidCtx.boxColliders,
        avoidCtx.obbColliders,
        avoidCtx.interactiveDoors,
        true
      );
      const pushDist = Math.hypot(res.x - nextX, res.z - nextZ);
      this.pos.x = res.x;
      this.pos.z = res.z;
      return { arrived: Math.hypot(targetX - this.pos.x, targetZ - this.pos.z) < 0.14, blocked: pushDist > 0.004 };
    }

    this.pos.x = nextX;
    this.pos.z = nextZ;
    return { arrived: Math.hypot(targetX - this.pos.x, targetZ - this.pos.z) < 0.05, blocked: false };
  }

  update(dt, avoidCtx) {
    if (!this.enabled) return;
    this.simTime += dt;
    this.stateTimer += dt;
    if (this._thresholdSoundCooldown > 0) {
      this._thresholdSoundCooldown = Math.max(0, this._thresholdSoundCooldown - dt);
    }

    // Filter out base station collider only while actually rolling onto/off the ramp
    const activeAvoidCtx = avoidCtx
      ? {
          ...avoidCtx,
          boxColliders:
            this.state === 'docking' || this.state === 'undocking'
              ? avoidCtx.boxColliders.filter((b) => b !== VACUUM_BASE_COLLIDER)
              : avoidCtx.boxColliders,
        }
      : null;

    if (this.state === 'cleaning') {
      this._updateCleaning(dt, activeAvoidCtx);
    } else if (this.state === 'returning') {
      this._updateReturning(dt, activeAvoidCtx);
    } else if (this.state === 'dock_align') {
      this._updateDockAlign(dt);
    } else if (this.state === 'docking') {
      this._updateDocking(dt);
    } else if (this.state === 'emptying') {
      this._updateEmptying(dt);
    } else if (this.state === 'charging') {
      this._updateCharging(dt);
    } else if (this.state === 'undocking') {
      this._updateUndocking(dt);
    }

    // Solve floor elevation + ProLeap™ 4 cm kitchen doorway threshold climb / drop kinematics
    this._updateThresholdTraversal(dt);

    // Notify HUD if threshold crossing temporarily updated the status label
    const currentLabel = this.getStatusLabel();
    if (currentLabel !== this._lastDisplayedLabel) {
      this._lastDisplayedLabel = currentLabel;
      if (this.onStateChange) this.onStateChange(this.state, currentLabel);
    }

    // Animate VersaLift LiDAR turret, ProLeap legs, side brush, mop pads, headlight & status LEDs
    this._animateRig(dt);
    this._syncTransform();
  }

  _updateCleaning(dt, avoidCtx) {
    // Periodically return to base station to wash mops / auto-empty & recharge!
    if (this.stateTimer >= this.cleanDuration) {
      this.sendToBase();
      return;
    }

    // Rotate between reachable rooms every ~20–30 s
    this.zoneTimer -= dt;
    if (this.zoneTimer <= 0 && this.path.length === 0) {
      const nextZone = this._pickNextCleaningZone();
      this.path = this._computePathTo(nextZone.wp);
      this.zoneTimer = 20 + Math.random() * 14;
      this.laneHeading = (Math.floor(Math.random() * 4) * Math.PI) / 2;
    }

    // If traveling between rooms, follow waypoint path
    if (this.path.length > 0) {
      const target = this.path[0];
      if (target.doorId && !this._isDoorPassable(target.doorId)) {
        // Door closed mid-transit: re-pick an accessible room
        this.path = [];
        const z = this._pickNextCleaningZone();
        this.path = this._computePathTo(z.wp);
        return;
      }
      const { arrived } = this._steerAndMove(dt, target.x, target.z, 0.36, avoidCtx, false);
      if (arrived) {
        this.path.shift();
      }
      this._checkStuck(dt);
      return;
    }

    // Inside active room: realistic boustrophedon straight-line sweep + smooth obstacle pivot!
    if (this.laneTurnPause > 0) {
      this.laneTurnPause -= dt;
      this.speed = 0;
      const diff = normalizeAngle(this.laneHeading - this.yaw);
      this.yaw = normalizeAngle(this.yaw + Math.max(-2.4 * dt, Math.min(2.4 * dt, diff)));
      return;
    }

    const zone = CLEANING_ZONES[this.zoneIndex] || CLEANING_ZONES[0];
    const aheadX = this.pos.x + Math.sin(this.laneHeading) * 0.85;
    const aheadZ = this.pos.z + Math.cos(this.laneHeading) * 0.85;
    const { blocked } = this._steerAndMove(dt, aheadX, aheadZ, 0.33, avoidCtx, false);

    // Turn neatly at zone edge or when bumper/LiDAR meets furniture/wall/person
    const outOfZone =
      this.pos.x < zone.minX || this.pos.x > zone.maxX ||
      this.pos.z < zone.minZ || this.pos.z > zone.maxZ;

    if (blocked || outOfZone) {
      // Pivot cleanly to next sweep heading (~120–165° turn like real robotic edge bounce + parallel offset)
      const turnAngle = (Math.PI * (0.68 + Math.random() * 0.28)) * this.laneTurnDir;
      this.laneHeading = normalizeAngle(this.yaw + turnAngle);
      if (Math.random() < 0.35) this.laneTurnDir *= -1;
      this.laneTurnPause = 0.28;
      // Nudge slightly back inside zone center if drifted outside
      if (outOfZone) {
        const cx = (zone.minX + zone.maxX) * 0.5;
        const cz = (zone.minZ + zone.maxZ) * 0.5;
        this.laneHeading = Math.atan2(cx - this.pos.x, cz - this.pos.z) + (Math.random() - 0.5) * 0.55;
      }
    }

    this._checkStuck(dt);
  }

  _checkStuck(dt) {
    this.stuckTimer += dt;
    if (this.stuckTimer < 1.8) return;
    const moved = Math.hypot(this.pos.x - this.lastProgressPos.x, this.pos.z - this.lastProgressPos.z);
    this.lastProgressPos.set(this.pos.x, this.pos.z);
    this.stuckTimer = 0;

    if (moved < 0.08) {
      // Crisp unstuck pivot toward open room center
      if (this.state === 'returning') {
        this.path = this._computePathTo('dockApproach');
      } else {
        this.laneHeading = normalizeAngle(this.yaw + Math.PI * (0.75 + Math.random() * 0.5));
        this.laneTurnPause = 0.22;
      }
    }
  }

  _updateReturning(dt, avoidCtx) {
    if (this.path.length === 0) {
      this.path = this._computePathTo('dockApproach');
    }
    const target = this.path[0];
    // If a door between the robot and kitchen got closed, gently wait/fallback to cleaning current room
    if (target.doorId && !this._isDoorPassable(target.doorId)) {
      const room = getRoomAt(this.pos.x, this.pos.z);
      if (room && room.id !== 'kok') {
        // Re-try path or continue cleaning until kitchen door opens
        this.cleanDuration = 28;
        this.path = [];
        this._setState('cleaning');
        return;
      }
    }

    const { arrived } = this._steerAndMove(dt, target.x, target.z, 0.38, avoidCtx, false);
    if (arrived) {
      this.path.shift();
      if (this.path.length === 0) {
        this._setState('dock_align');
      }
    }
    this._checkStuck(dt);
  }

  _updateDockAlign(dt) {
    // Center cleanly on X = VACUUM_BASE.x and rotate so rear faces the base station (yaw = 0 -> facing South +Z!)
    const dx = VACUUM_BASE.x - this.pos.x;
    const dz = VACUUM_BASE.approachZ - this.pos.z;
    if (Math.hypot(dx, dz) > 0.035) {
      this.pos.x += dx * Math.min(1, dt * 4.0);
      this.pos.z += dz * Math.min(1, dt * 4.0);
    }

    const diff = normalizeAngle(0 - this.yaw);
    const step = Math.max(-2.0 * dt, Math.min(2.0 * dt, diff));
    this.yaw = normalizeAngle(this.yaw + step);
    this.speed = 0.08;

    if (Math.abs(diff) < 0.03 && Math.hypot(dx, dz) <= 0.04) {
      this.yaw = 0;
      this.pos.x = VACUUM_BASE.x;
      this._setState('docking');
    }
  }

  _updateDocking(dt) {
    // Slowly reverse straight back (-Z) up the beveled ramp into the recessed dark docking bay!
    this.speed = 0.20;
    this.yaw = 0;
    this.pos.x += (VACUUM_BASE.x - this.pos.x) * Math.min(1, dt * 6);
    this.pos.z -= 0.20 * dt;

    // Gentle ramp climb y: +0.040 -> +0.054 m above the elevated kitchen floor
    const rampStartZ = VACUUM_BASE.z + VACUUM_BASE.depth + 0.24;
    const rampT = Math.max(0, Math.min(1, (rampStartZ - this.pos.z) / (rampStartZ - VACUUM_BASE.dockZ)));
    this.pos.y = KITCHEN_FLOOR_ELEVATION + rampT * 0.014;
    this.pitch = rampT > 0.05 && rampT < 0.92 ? 0.055 : 0;

    if (this.pos.z <= VACUUM_BASE.dockZ) {
      this.pos.z = VACUUM_BASE.dockZ;
      this.pos.y = KITCHEN_FLOOR_ELEVATION + 0.014;
      this.pitch = 0;
      this.speed = 0;
      this._setState('emptying');
      if (this.onChime) this.onChime(this.pos.x, this.pos.z, 'dock');
    }
  }

  _updateEmptying(dt) {
    this.speed = 0;
    this.pos.set(VACUUM_BASE.x, KITCHEN_FLOOR_ELEVATION + 0.014, VACUUM_BASE.dockZ);
    this.yaw = 0;
    this.pitch = 0;
    // Brief authentic auto-empty dust & mop-wash cycle (4.5 s)
    if (this.stateTimer >= 4.5) {
      this.chargeDuration = 11 + Math.random() * 5;
      this._setState('charging');
    }
  }

  _updateCharging(dt) {
    this.speed = 0;
    this.pos.set(VACUUM_BASE.x, KITCHEN_FLOOR_ELEVATION + 0.014, VACUUM_BASE.dockZ);
    this.yaw = 0;
    this.pitch = 0;
    if (this.stateTimer >= this.chargeDuration) {
      this._setState('undocking');
      if (this.onChime) this.onChime(this.pos.x, this.pos.z, 'start');
    }
  }

  _updateUndocking(dt) {
    // Roll smoothly forward (+Z) off the docking ramp back onto the elevated kitchen oak floor
    this.speed = 0.20;
    this.yaw = 0;
    this.pos.z += 0.20 * dt;

    const rampStartZ = VACUUM_BASE.z + VACUUM_BASE.depth + 0.24;
    const rampT = Math.max(0, Math.min(1, (rampStartZ - this.pos.z) / (rampStartZ - VACUUM_BASE.dockZ)));
    this.pos.y = KITCHEN_FLOOR_ELEVATION + rampT * 0.014;
    this.pitch = rampT > 0.05 && rampT < 0.92 ? 0.055 : 0;

    if (this.pos.z >= VACUUM_BASE.approachZ) {
      this.pos.z = VACUUM_BASE.approachZ;
      this.pos.y = KITCHEN_FLOOR_ELEVATION;
      this.pitch = 0;
      this.cleanDuration = 48 + Math.random() * 22;
      this.zoneTimer = 11 + Math.random() * 8;
      const nextZone = this._pickNextCleaningZone();
      this.path = this._computePathTo(nextZone.wp);
      this._setState('cleaning');
    }
  }

  // Smooth kinematics for climbing UP (with ProLeap™ retractable legs) or dropping DOWN the 4 cm kitchen thresholds
  _updateThresholdTraversal(dt) {
    if (this.state === 'docking' || this.state === 'emptying' || this.state === 'charging' || this.state === 'undocking') {
      this.thresholdMode = null;
      this.thresholdSpeedScale = 1.0;
      this.proLeapExtend += (0 - this.proLeapExtend) * Math.min(1, dt * 8);
      return;
    }

    const baseFloorY = getFloorElevation(this.pos.x, this.pos.z);
    let targetY = baseFloorY;
    let targetPitch = 0;
    let targetProLeap = 0;
    let nextMode = null;
    let nextSpeedScale = 1.0;

    const smoothstep = (e0, e1, x) => {
      const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
      return t * t * (3 - 2 * t);
    };

    for (const th of KITCHEN_THRESHOLDS) {
      const coord = th.axis === 'x' ? this.pos.x : this.pos.z;
      const spanCoord = th.axis === 'x' ? this.pos.z : this.pos.x;
      if (spanCoord < th.minSpan - 0.14 || spanCoord > th.maxSpan + 0.14) continue;

      // Signed distance toward elevated KÖK side: s > 0 in KÖK (y = 0.04), s < 0 in HALL / VARDAGSRUM L (y = 0.00)
      const s = (coord - th.pos) * th.highDir;
      if (s < -0.28 || s > 0.24) continue;

      const fwdAxis = th.axis === 'x' ? Math.sin(this.yaw) : Math.cos(this.yaw);
      const headingIntoHigh = fwdAxis * th.highDir; // > 0 = climbing into KÖK, < 0 = dropping out of KÖK
      const capTopY = th.stepH + th.capH;           // 0.048 m proud oak threshold cap

      if (headingIntoHigh >= 0.05) {
        // CLIMBING UP (y = 0.00 -> 0.048 oak cap -> 0.040 KÖK floor) using ProLeap™ legs!
        nextMode = 'climb';
        nextSpeedScale = 0.44;

        // Deploy ProLeap legs as front reaches the 4 cm riser (s = -0.26..-0.02), retract as rear clears (+0.14)
        const legUp = smoothstep(-0.26, -0.14, s);
        const legDown = 1 - smoothstep(0.02, 0.16, s);
        targetProLeap = legUp * legDown;

        // Chassis elevation climbs smoothly up the 4 cm step, crests the 8 mm oak cap, and settles at 0.040 m
        if (s < 0.04) {
          targetY = smoothstep(-0.20, 0.04, s) * capTopY;
        } else {
          targetY = capTopY - smoothstep(0.04, 0.18, s) * th.capH;
        }

        // Pitch nose UP (negative rotation.x) while mounting the 4 cm riser, leveling as rear wheels follow up
        const noseUp = smoothstep(-0.24, -0.10, s) * (1 - smoothstep(-0.02, 0.12, s));
        targetPitch = -0.27 * noseUp;

        if (this.thresholdMode !== 'climb' && s > -0.24 && s < -0.04 && this._thresholdSoundCooldown <= 0) {
          this._thresholdSoundCooldown = 1.6;
          if (this.onThresholdStep) this.onThresholdStep(this.pos.x, this.pos.z, 'climb');
        }
        this._lastDropLanded = false;
      } else {
        // DROPPING DOWN (y = 0.040 KÖK -> 0.048 oak cap -> controlled 4 cm drop to 0.00 lower parquet)
        nextMode = 'drop';
        nextSpeedScale = 0.52;
        targetProLeap = 0;

        if (s > 0.06) {
          // Mounting the 8 mm proud oak threshold strip from KÖK side
          const bump = smoothstep(0.20, 0.07, s);
          targetY = th.stepH + bump * th.capH;
          targetPitch = -0.05 * bump;
          this._lastDropLanded = false;
        } else if (s > -0.11) {
          // Front rolls over the 4 cm step lip and drops smoothly down onto the lower room floor
          const dropT = smoothstep(0.06, -0.10, s);
          targetY = capTopY * (1 - dropT);
          targetPitch = 0.25 * Math.sin(dropT * Math.PI);
          if (dropT > 0.85 && !this._lastDropLanded && this._thresholdSoundCooldown <= 0) {
            this._lastDropLanded = true;
            this._thresholdSoundCooldown = 1.4;
            if (this.onThresholdStep) this.onThresholdStep(this.pos.x, this.pos.z, 'drop');
          }
        } else {
          // Brief damped suspension settle after dropping 4 cm onto the lower floor
          const settle = 1 - smoothstep(-0.11, -0.24, s);
          targetY = 0;
          targetPitch = 0.04 * settle;
        }
      }
      break;
    }

    this.thresholdMode = nextMode;
    this.thresholdSpeedScale = nextSpeedScale;
    this.pos.y += (targetY - this.pos.y) * Math.min(1, dt * 16);
    this.pitch += (targetPitch - this.pitch) * Math.min(1, dt * 12);
    this.proLeapExtend += (targetProLeap - this.proLeapExtend) * Math.min(1, dt * 10);
  }

  _animateRig(dt) {
    const {
      chassisTiltGroup,
      shadowMesh,
      turretGroup,
      lidarRotor,
      sideBrush,
      mopPads,
      proLeapLegs,
      statusRingMat,
      headlightMat,
      headLightSpot,
    } = this.robotRig;

    // Retract VersaLift LiDAR turret flush while docked/docking; lift cleanly while navigating
    const wantLift = (this.state === 'cleaning' || this.state === 'returning' || this.state === 'dock_align') ? 1.0 : 0.0;
    this.turretLift += (wantLift - this.turretLift) * Math.min(1, dt * 4.5);
    turretGroup.position.y = 0.070 + this.turretLift * 0.019;

    // Animate ProLeap™ retractable climbing legs cleanly out of wheel arches when mounting a 4 cm threshold
    const ext = Math.max(0, Math.min(1, this.proLeapExtend));
    for (const leg of proLeapLegs) {
      if (ext < 0.03) {
        leg.visible = false;
      } else {
        leg.visible = true;
        leg.scale.setScalar(0.35 + ext * 0.65);
        // Swing downward from tucked (-0.95 rad) to bracing downward/forward (+0.18 rad)
        leg.rotation.x = -0.95 + ext * 1.13;
      }
    }

    // Apply chassis pitch around wheel axle & keep contact shadow grounded near local floor
    chassisTiltGroup.rotation.x = this.pitch;
    const localFloor = getFloorElevation(this.pos.x, this.pos.z);
    shadowMesh.position.y = Math.min(0.002, localFloor - this.pos.y + 0.002);

    // Spin LiDAR rotor, side brush & dual mop pads while actively cleaning
    const isCleaning = this.state === 'cleaning';
    const isMoving = this.speed > 0.02;
    if (isMoving || this.turretLift > 0.25) {
      lidarRotor.rotation.y += dt * 14.0;
    }
    if (isCleaning) {
      sideBrush.rotation.y -= dt * 9.5;
      mopPads[0].rotation.y += dt * 7.0;
      mopPads[1].rotation.y -= dt * 7.0;
    } else if (isMoving) {
      sideBrush.rotation.y -= dt * 2.5;
    }

    // Subtle realistic LED status indicators on robot & base station
    const pulse = 0.5 + 0.5 * Math.sin(this.simTime * 2.6);
    if (this.state === 'emptying') {
      statusRingMat.emissive.setHex(0xf59e0b);
      statusRingMat.emissiveIntensity = 0.8 + pulse * 1.0;
      this.baseRig.ledMat.emissive.setHex(0xf59e0b);
      this.baseRig.ledMat.emissiveIntensity = 1.0 + pulse * 1.1;
    } else if (this.state === 'charging') {
      statusRingMat.emissive.setHex(0xe2f5ff);
      statusRingMat.emissiveIntensity = 0.35 + pulse * 0.55;
      this.baseRig.ledMat.emissive.setHex(0xe2f5ff);
      this.baseRig.ledMat.emissiveIntensity = 0.45 + pulse * 0.55;
    } else if (this.state === 'returning' || this.state === 'dock_align' || this.state === 'docking') {
      statusRingMat.emissive.setHex(0x7dd3fc);
      statusRingMat.emissiveIntensity = 0.7 + pulse * 0.7;
      this.baseRig.ledMat.emissive.setHex(0x7dd3fc);
      this.baseRig.ledMat.emissiveIntensity = 0.7 + pulse * 0.7;
    } else {
      statusRingMat.emissive.setHex(0xffffff);
      statusRingMat.emissiveIntensity = 1.15;
      this.baseRig.ledMat.emissive.setHex(0xdff4ff);
      this.baseRig.ledMat.emissiveIntensity = 0.55;
    }

    // Auto LED headlight illuminates dimly in Day, softly brighter in Evening/Night mode while active
    const lightActive = this.state !== 'charging' && this.state !== 'emptying';
    headlightMat.emissiveIntensity = lightActive ? (this.isNightMode ? 2.2 : 0.45) : 0.05;
    headLightSpot.intensity = lightActive && this.isNightMode ? 0.85 : 0.0;
  }

  _syncTransform() {
    this.robotRig.root.position.copy(this.pos);
    this.robotRig.root.rotation.y = this.yaw;
  }

  getMapMarker() {
    if (!this.enabled) return null;
    return {
      x: this.pos.x,
      z: this.pos.z,
      yaw: this.yaw,
      state: this.state,
      baseX: VACUUM_BASE.x,
      baseZ: VACUUM_BASE.z + VACUUM_BASE.depth * 0.5,
    };
  }
}
