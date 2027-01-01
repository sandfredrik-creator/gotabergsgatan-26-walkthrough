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

// Apartment-wide dynamic floor coverage grid (covers all 10 indoor rooms dynamically around live furniture & doors)
const GRID_CELL = 0.28;       // 28 cm grid cell (~0.8x robot diameter for tight bathroom/chair passages)
const GRID_X0 = 0.14;
const GRID_Z0 = -11.62;
const GRID_X1 = 20.40;
const GRID_Z1 = 0.00;
const GRID_COLS = Math.ceil((GRID_X1 - GRID_X0) / GRID_CELL) + 1;
const GRID_ROWS = Math.ceil((GRID_Z1 - GRID_Z0) / GRID_CELL) + 1;
const SWEEP_RADIUS = 0.44;    // Effective suction + side-brush sweep radius (wall-safe via graph hops <= 2)
const CLEAN_SPEED = 0.46;     // Brisk, realistic cleaning speed (m/s)
const TRANSIT_SPEED = 0.54;   // Transit & return-to-base speed (m/s)

function gridIndex(c, r) {
  return r * GRID_COLS + c;
}

function isNearKitchenThreshold(x, z) {
  for (const th of KITCHEN_THRESHOLDS) {
    const coord = th.axis === 'x' ? x : z;
    const spanCoord = th.axis === 'x' ? z : x;
    if (Math.abs(coord - th.pos) <= 0.36 && spanCoord >= th.minSpan - 0.18 && spanCoord <= th.maxSpan + 0.18) {
      return true;
    }
  }
  return false;
}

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
    this.chargeDuration = 11 + Math.random() * 5;
    this.turretLift = 1.0; // 1 = raised, 0 = retracted flush

    // ProLeap™ 4 cm kitchen doorway threshold climb/drop state
    this.proLeapExtend = 0;         // 0 = retracted, 1 = deployed for 4 cm step climb
    this.thresholdMode = null;      // null | 'climb' | 'drop'
    this.thresholdSpeedScale = 1.0; // Slows gently while climbing/dropping over a threshold
    this._thresholdSoundCooldown = 0;
    this._lastDropLanded = false;
    this._lastDisplayedLabel = 'Cleaning';

    // Dynamic full-floor coverage grid & room-by-room sweep state
    this.gridCells = new Map();
    this.dockCellIdx = null;
    this.envSignature = '';
    this.cleanedCells = new Set();
    this.cleanedCoords = [];
    this.skippedCells = new Set();
    this.reachableTotal = 0;
    this.reachableCleaned = 0;
    this.coveragePercent = 0;
    this.activeRoomId = 'kok';
    this.sweepDirX = 1;
    this.targetCellIdx = null;
    this.targetTimer = 0;
    this.targetStuckCount = 0;
    this.returnRetryTimer = 0;
    this.path = [];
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

  getCoveragePercent() {
    return this.coveragePercent;
  }

  getCoverageStats() {
    return {
      cleaned: this.reachableCleaned,
      total: this.reachableTotal,
      percent: this.coveragePercent,
    };
  }

  getStatusLabel() {
    if (this.thresholdMode === 'climb') return 'Climbing Step';
    if (this.thresholdMode === 'drop') return 'Crossing Step';
    switch (this.state) {
      case 'cleaning':
        return this.reachableTotal > 0 ? `Cleaning ${this.coveragePercent}%` : 'Cleaning';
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
    const label = this.getStatusLabel();
    this._lastDisplayedLabel = label;
    if (this.onStateChange) this.onStateChange(next, label);
  }

  _resetCoverage() {
    this.cleanedCells.clear();
    this.cleanedCoords = [];
    this.skippedCells.clear();
    this.reachableCleaned = 0;
    this.coveragePercent = 0;
    this.activeRoomId = 'kok';
    this.sweepDirX = 1;
    this.targetCellIdx = null;
    this.targetTimer = 0;
    this.targetStuckCount = 0;
    this.path = [];
  }

  // Send robot back to its kitchen base station on demand (or after full-floor completion)
  sendToBase() {
    if (this.state === 'docking' || this.state === 'emptying' || this.state === 'charging') return;
    this.path = [];
    this.targetCellIdx = null;
    this.targetStuckCount = 0;
    this.returnRetryTimer = 0;
    this._setState('returning');
    if (this.onChime) this.onChime(this.pos.x, this.pos.z, 'return');
  }

  // Start / resume full-floor cleaning immediately
  startCleaning() {
    if (this.state === 'cleaning') return;
    if (this.state === 'charging' || this.state === 'emptying' || this.state === 'docking') {
      this._setState('undocking');
      if (this.onChime) this.onChime(this.pos.x, this.pos.z, 'start');
    } else {
      // If recalled mid-run, resume remaining uncleaned areas; if already 100%, start fresh cycle
      if (this.reachableTotal > 0 && this.reachableCleaned >= this.reachableTotal) {
        this._resetCoverage();
      } else {
        this.skippedCells.clear();
        this.path = [];
        this.targetCellIdx = null;
        this.targetStuckCount = 0;
      }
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

  _computeEnvSignature(avoidCtx) {
    if (!avoidCtx) return '';
    let sig = '';
    const doors = avoidCtx.interactiveDoors || this.interactiveDoors || [];
    for (let i = 0; i < doors.length; i++) {
      const d = doors[i];
      // Quantize door progress into closed (0), ~90° (1), ~170° (2)
      const q = d.progress < 0.72 ? 0 : d.progress < 1.35 ? 1 : 2;
      sig += q;
    }
    const obbs = avoidCtx.obbColliders || [];
    let hash = obbs.length * 31;
    for (let i = 0; i < obbs.length; i++) {
      const o = obbs[i];
      hash += Math.round(o.cx * 50) * 3 + Math.round(o.cz * 50) * 7 + Math.round(o.halfW * 50) * 11 + Math.round(o.angleRad * 20);
    }
    return `${sig}|${obbs.length}|${hash}`;
  }

  _ensureNavGrid(avoidCtx) {
    if (!avoidCtx) return;
    const sig = this._computeEnvSignature(avoidCtx);
    if (sig === this.envSignature && this.gridCells.size > 0) return;
    this.envSignature = sig;
    this._rebuildNavGrid(avoidCtx);
    // Clear temporary skips when doors or furniture change so newly opened areas are visited
    this.skippedCells.clear();
    this.path = [];
    this.targetCellIdx = null;
  }

  _rebuildNavGrid(avoidCtx) {
    const wallColliders = avoidCtx.wallColliders || [];
    const boxColliders = avoidCtx.boxColliders || [];
    const obbColliders = avoidCtx.obbColliders || [];
    const interactiveDoors = avoidCtx.interactiveDoors || this.interactiveDoors || [];

    const cells = new Map();

    for (let r = 0; r < GRID_ROWS; r++) {
      const rawZ = GRID_Z0 + r * GRID_CELL;
      for (let c = 0; c < GRID_COLS; c++) {
        const rawX = GRID_X0 + c * GRID_CELL;
        const res = pushCircleFromEnvironment(
          rawX,
          rawZ,
          ROBOT_RADIUS + 0.012,
          wallColliders,
          boxColliders,
          obbColliders,
          interactiveDoors,
          true
        );
        if (Math.hypot(res.x - rawX, res.z - rawZ) > 0.085) continue;

        // Re-verify the nudged point actually has full clearance on all sides (rejects narrow pinches)
        const verify = pushCircleFromEnvironment(
          res.x,
          res.z,
          ROBOT_RADIUS + 0.012,
          wallColliders,
          boxColliders,
          obbColliders,
          interactiveDoors,
          true
        );
        if (Math.hypot(verify.x - res.x, verify.z - res.z) > 0.005) continue;

        const room = getRoomAt(res.x, res.z);
        if (room && room.outdoor) continue;
        if (!room) {
          // Keep doorway transition cells between indoor rooms while rejecting exterior void
          const nearIndoor =
            (getRoomAt(res.x + 0.20, res.z) && !getRoomAt(res.x + 0.20, res.z).outdoor) ||
            (getRoomAt(res.x - 0.20, res.z) && !getRoomAt(res.x - 0.20, res.z).outdoor) ||
            (getRoomAt(res.x, res.z + 0.20) && !getRoomAt(res.x, res.z + 0.20).outdoor) ||
            (getRoomAt(res.x, res.z - 0.20) && !getRoomAt(res.x, res.z - 0.20).outdoor);
          if (!nearIndoor) continue;
        }

        const idx = gridIndex(c, r);
        cells.set(idx, {
          idx,
          c,
          r,
          x: res.x,
          z: res.z,
          room: room ? room.id : 'doorway',
          neighbors: [],
        });
      }
    }

    // Build 4-connected wall-safe edges with strict 3-point clearance sampling along each transition
    for (const cell of cells.values()) {
      for (const [dc, dr] of [[1, 0], [0, 1]]) {
        const nbIdx = gridIndex(cell.c + dc, cell.r + dr);
        const nb = cells.get(nbIdx);
        if (!nb) continue;
        let edgeClear = true;
        for (const t of [0.25, 0.5, 0.75]) {
          const mx = cell.x + (nb.x - cell.x) * t;
          const mz = cell.z + (nb.z - cell.z) * t;
          const mres = pushCircleFromEnvironment(
            mx,
            mz,
            ROBOT_RADIUS + 0.008,
            wallColliders,
            boxColliders,
            obbColliders,
            interactiveDoors,
            true
          );
          if (Math.hypot(mres.x - mx, mres.z - mz) > 0.005) {
            edgeClear = false;
            break;
          }
        }
        if (!edgeClear) continue;
        cell.neighbors.push(nbIdx);
        nb.neighbors.push(cell.idx);
      }
    }

    this.gridCells = cells;
    this.dockCellIdx = this._nearestGridCell(VACUUM_BASE.x, VACUUM_BASE.approachZ);
  }

  _nearestGridCell(x, z) {
    if (this.gridCells.size === 0) return null;
    // Fast local window search first
    const c0 = Math.round((x - GRID_X0) / GRID_CELL);
    const r0 = Math.round((z - GRID_Z0) / GRID_CELL);
    let bestIdx = null;
    let bestD2 = Infinity;

    for (let rad = 1; rad <= 4 && bestIdx === null; rad++) {
      for (let dr = -rad; dr <= rad; dr++) {
        const r = r0 + dr;
        if (r < 0 || r >= GRID_ROWS) continue;
        for (let dc = -rad; dc <= rad; dc++) {
          const c = c0 + dc;
          if (c < 0 || c >= GRID_COLS) continue;
          const idx = gridIndex(c, r);
          const cell = this.gridCells.get(idx);
          if (!cell) continue;
          const d2 = (cell.x - x) ** 2 + (cell.z - z) ** 2;
          if (d2 < bestD2) {
            bestD2 = d2;
            bestIdx = idx;
          }
        }
      }
    }

    if (bestIdx !== null) return bestIdx;

    // Fallback global scan
    for (const cell of this.gridCells.values()) {
      const d2 = (cell.x - x) ** 2 + (cell.z - z) ** 2;
      if (d2 < bestD2) {
        bestD2 = d2;
        bestIdx = cell.idx;
      }
    }
    return bestIdx;
  }

  _runGridBfs(startIdx, goalIdx = null) {
    const dist = new Map();
    const parent = new Map();
    if (startIdx === null || !this.gridCells.has(startIdx)) {
      return { dist, parent };
    }
    dist.set(startIdx, 0);
    parent.set(startIdx, null);
    const queue = [startIdx];
    let head = 0;

    while (head < queue.length) {
      const curIdx = queue[head++];
      if (goalIdx !== null && curIdx === goalIdx) break;
      const curDist = dist.get(curIdx);
      const cell = this.gridCells.get(curIdx);
      for (let i = 0; i < cell.neighbors.length; i++) {
        const nbIdx = cell.neighbors[i];
        if (dist.has(nbIdx)) continue;
        dist.set(nbIdx, curDist + 1);
        parent.set(nbIdx, curIdx);
        queue.push(nbIdx);
      }
    }
    return { dist, parent };
  }

  _reconstructCellPath(parent, goalIdx) {
    const indices = [];
    let cur = goalIdx;
    while (cur !== null && cur !== undefined) {
      indices.push(cur);
      cur = parent.get(cur);
    }
    indices.reverse();
    return indices;
  }

  _isSegmentClear(ax, az, bx, bz, avoidCtx) {
    if (!avoidCtx) return true;
    const dist = Math.hypot(bx - ax, bz - az);
    const steps = Math.max(2, Math.ceil(dist / 0.12));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const sx = ax + (bx - ax) * t;
      const sz = az + (bz - az) * t;
      if (isNearKitchenThreshold(sx, sz)) return false;
      const res = pushCircleFromEnvironment(
        sx,
        sz,
        ROBOT_RADIUS + 0.012,
        avoidCtx.wallColliders || [],
        avoidCtx.boxColliders || [],
        avoidCtx.obbColliders || [],
        avoidCtx.interactiveDoors || this.interactiveDoors || [],
        true
      );
      if (Math.hypot(res.x - sx, res.z - sz) > 0.025) return false;
    }
    return true;
  }

  _smoothCellPath(indices, avoidCtx) {
    if (!indices || indices.length === 0) return [];
    const pts = indices.map((idx) => this.gridCells.get(idx)).filter(Boolean);
    if (pts.length <= 2) {
      return pts.map((c) => ({ x: c.x, z: c.z, idx: c.idx, room: c.room }));
    }

    const smoothed = [];
    let i = 0;
    smoothed.push({ x: pts[0].x, z: pts[0].z, idx: pts[0].idx, room: pts[0].room });

    while (i < pts.length - 1) {
      let bestJ = i + 1;
      const maxJ = Math.min(pts.length - 1, i + 8);
      for (let j = i + 2; j <= maxJ; j++) {
        // Never skip through doorway or kitchen-threshold cells so robot enters squarely
        let hitsSpecial = false;
        for (let k = i + 1; k <= j; k++) {
          if (pts[k].room === 'doorway' || isNearKitchenThreshold(pts[k].x, pts[k].z)) {
            hitsSpecial = true;
            break;
          }
        }
        if (hitsSpecial) break;
        if (Math.hypot(pts[j].x - pts[i].x, pts[j].z - pts[i].z) > 2.2) break;
        if (this._isSegmentClear(pts[i].x, pts[i].z, pts[j].x, pts[j].z, avoidCtx)) {
          bestJ = j;
        }
      }
      i = bestJ;
      smoothed.push({ x: pts[i].x, z: pts[i].z, idx: pts[i].idx, room: pts[i].room });
    }

    // Drop the starting cell if robot is already right on top of it
    if (smoothed.length > 1 && Math.hypot(smoothed[0].x - this.pos.x, smoothed[0].z - this.pos.z) < 0.20) {
      smoothed.shift();
    }
    return smoothed;
  }

  _markCleanedAroundRobot() {
    const curIdx = this._nearestGridCell(this.pos.x, this.pos.z);
    if (curIdx === null) return;
    const curCell = this.gridCells.get(curIdx);
    const curRoom = curCell ? curCell.room : null;

    // Bounded graph BFS (depth <= 2) ensures sweep radius never bleeds through thin walls
    const depth = new Map([[curIdx, 0]]);
    const queue = [curIdx];
    let head = 0;
    let newlyMarked = 0;

    while (head < queue.length) {
      const idx = queue[head++];
      const d = depth.get(idx);
      const cell = this.gridCells.get(idx);
      if (!cell) continue;

      // Require robot body to actually enter a different room (e.g. WC) rather than sweeping across a doorway
      const maxSweep = cell.room === curRoom ? SWEEP_RADIUS : 0.20;
      if (
        cell.room !== 'doorway' &&
        !this.cleanedCells.has(idx) &&
        Math.hypot(cell.x - this.pos.x, cell.z - this.pos.z) <= maxSweep
      ) {
        this.cleanedCells.add(idx);
        this.cleanedCoords.push([cell.x, cell.z]);
        newlyMarked++;
      }

      if (d < 2) {
        for (let i = 0; i < cell.neighbors.length; i++) {
          const nbIdx = cell.neighbors[i];
          if (!depth.has(nbIdx)) {
            depth.set(nbIdx, d + 1);
            queue.push(nbIdx);
          }
        }
      }
    }

    if (newlyMarked > 0 && this.reachableTotal > 0) {
      this.reachableCleaned = Math.min(this.reachableTotal, this.reachableCleaned + newlyMarked);
      this.coveragePercent = Math.min(100, Math.round((this.reachableCleaned / this.reachableTotal) * 100));
    }
  }

  _planNextCleaningTarget(avoidCtx) {
    const startIdx = this._nearestGridCell(this.pos.x, this.pos.z);
    if (startIdx === null) return false;
    const startCell = this.gridCells.get(startIdx);
    const { dist, parent } = this._runGridBfs(startIdx);

    let totalReachable = 0;
    let cleanedReachable = 0;
    const uncleanedInRoom = [];
    let bestOtherCell = null;
    let bestOtherDist = Infinity;

    const preferredRoom =
      this.activeRoomId && this.activeRoomId !== 'doorway'
        ? this.activeRoomId
        : startCell.room !== 'doorway'
          ? startCell.room
          : 'kok';

    for (const [idx, d] of dist) {
      const cell = this.gridCells.get(idx);
      if (!cell || cell.room === 'doorway' || this.skippedCells.has(idx)) continue;
      totalReachable++;
      if (this.cleanedCells.has(idx)) {
        cleanedReachable++;
        continue;
      }
      if (cell.room === preferredRoom) {
        uncleanedInRoom.push({ cell, d });
      } else if (d < bestOtherDist) {
        bestOtherDist = d;
        bestOtherCell = cell;
      }
    }

    this.reachableTotal = totalReachable;
    this.reachableCleaned = cleanedReachable;
    this.coveragePercent = totalReachable > 0 ? Math.min(100, Math.round((cleanedReachable / totalReachable) * 100)) : 100;

    let chosenCell = null;

    if (uncleanedInRoom.length > 0) {
      // Neat parallel boustrophedon (lawnmower) sweep within the active room
      let bestScore = Infinity;
      for (let i = 0; i < uncleanedInRoom.length; i++) {
        const { cell, d } = uncleanedInRoom[i];
        let score = d;
        const dr = Math.abs(cell.r - startCell.r);
        const dc = cell.c - startCell.c;

        // Strong preference for continuing along the current row lane in the current sweep direction
        if (dr === 0 && d <= 4) {
          score -= 0.85;
          if (Math.sign(dc) === this.sweepDirX) {
            score -= 0.55;
          }
        } else if (dr <= 2 && d <= 5) {
          // Smooth U-turn onto adjacent parallel lane
          score -= 0.25;
        }

        if (score < bestScore) {
          bestScore = score;
          chosenCell = cell;
        }
      }
      if (chosenCell && chosenCell.c !== startCell.c) {
        this.sweepDirX = Math.sign(chosenCell.c - startCell.c);
      }
      this.activeRoomId = preferredRoom;
    } else if (bestOtherCell) {
      // Current room is 100% cleaned: advance to the nearest uncleaned area in the next room
      chosenCell = bestOtherCell;
      this.activeRoomId = bestOtherCell.room;
    } else {
      // All reachable floor areas across the entire apartment have been visited!
      this.coveragePercent = 100;
      return false;
    }

    const rawPath = this._reconstructCellPath(parent, chosenCell.idx);
    this.path = this._smoothCellPath(rawPath, avoidCtx);
    this.targetCellIdx = chosenCell.idx;
    this.targetTimer = 0;
    this.targetStuckCount = 0;
    return true;
  }

  _planPathToDock(avoidCtx) {
    const startIdx = this._nearestGridCell(this.pos.x, this.pos.z);
    if (startIdx === null || this.dockCellIdx === null) return false;
    const { parent } = this._runGridBfs(startIdx, this.dockCellIdx);
    if (!parent.has(this.dockCellIdx)) return false;

    const rawPath = this._reconstructCellPath(parent, this.dockCellIdx);
    const smoothed = this._smoothCellPath(rawPath, avoidCtx);
    smoothed.push({ x: VACUUM_BASE.x, z: VACUUM_BASE.approachZ, idx: this.dockCellIdx, room: 'kok' });
    this.path = smoothed;
    return true;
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
      // Grid path already avoids static furniture; keep dynamic avoidance for people, dogs, toddlers & player
      if (otherBlockers.length > 0) {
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
          false
        );
        if (steer && steer.blockedPoint) {
          desiredYaw = Math.atan2(steer.dirX, steer.dirZ);
        }
      }
    }

    const yawDiff = normalizeAngle(desiredYaw - this.yaw);
    const turnRate = 3.4;
    this.yaw = normalizeAngle(this.yaw + Math.max(-turnRate * dt, Math.min(turnRate * dt, yawDiff)));

    // True differential-drive robot pivots in place for sharp turns (essential in tight spaces like WC),
    // and slows gently while ProLeap-climbing or descending a 4 cm kitchen doorway threshold
    const alignFactor = Math.abs(yawDiff) > 1.05 ? 0 : Math.max(0.08, Math.cos(yawDiff));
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

    if (this.state === 'cleaning' || this.state === 'returning') {
      this._ensureNavGrid(activeAvoidCtx);
    }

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

    // Notify HUD if threshold crossing or live coverage % updated the status label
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
    // Continuously mark swept floor cells within wall-safe reach of the robot
    this._markCleanedAroundRobot();

    // If the final target cell is already swept while approaching (and not mid-threshold), advance cleanly
    if (
      this.targetCellIdx !== null &&
      this.path.length <= 1 &&
      this.cleanedCells.has(this.targetCellIdx) &&
      !isNearKitchenThreshold(this.pos.x, this.pos.z)
    ) {
      this.path = [];
      this.targetCellIdx = null;
    }

    // Pick next uncleaned floor area (finishes current room before moving to nearest uncleaned room)
    if (this.path.length === 0) {
      const hasMore = this._planNextCleaningTarget(avoidCtx);
      if (!hasMore) {
        // Every reachable floor area in all accessible rooms has been visited — return to base!
        this.sendToBase();
        return;
      }
    }

    const target = this.path[0];
    if (!target) return;

    this.targetTimer += dt;
    const isTransit = this.path.length > 2 || target.room === 'doorway';
    const moveSpeed = isTransit ? TRANSIT_SPEED : CLEAN_SPEED;
    const { arrived } = this._steerAndMove(dt, target.x, target.z, moveSpeed, avoidCtx, false);

    if (arrived) {
      this.path.shift();
      this.targetTimer = 0;
      this.targetStuckCount = 0;
      if (this.path.length === 0 && this.targetCellIdx !== null) {
        // Ensure arrival marks the reached target cell even on tight corners
        if (!this.cleanedCells.has(this.targetCellIdx)) {
          const cell = this.gridCells.get(this.targetCellIdx);
          if (cell && cell.room !== 'doorway') {
            this.cleanedCells.add(this.targetCellIdx);
            this.cleanedCoords.push([cell.x, cell.z]);
          }
        }
        this.targetCellIdx = null;
      }
    } else if (this.targetTimer > 12.0) {
      // Safety guard: skip an unexpectedly blocked single target instead of looping forever
      if (this.targetCellIdx !== null) {
        this.skippedCells.add(this.targetCellIdx);
      }
      this.path = [];
      this.targetCellIdx = null;
      this.targetTimer = 0;
    }

    this._checkStuck(dt, avoidCtx);
  }

  _checkStuck(dt, avoidCtx) {
    this.stuckTimer += dt;
    if (this.stuckTimer < 2.0) return;
    const moved = Math.hypot(this.pos.x - this.lastProgressPos.x, this.pos.z - this.lastProgressPos.z);
    this.lastProgressPos.set(this.pos.x, this.pos.z);
    this.stuckTimer = 0;

    if (moved < 0.08) {
      this.targetStuckCount++;
      if (this.state === 'returning') {
        this._planPathToDock(avoidCtx);
      } else if (this.targetStuckCount >= 2) {
        if (this.targetCellIdx !== null) {
          this.skippedCells.add(this.targetCellIdx);
        }
        this.path = [];
        this.targetCellIdx = null;
        this.targetStuckCount = 0;
      } else {
        // Re-plan cleanly around any obstacle or person
        this.path = [];
      }
    } else {
      this.targetStuckCount = 0;
    }
  }

  _updateReturning(dt, avoidCtx) {
    if (this.path.length === 0) {
      const ok = this._planPathToDock(avoidCtx);
      if (!ok) {
        // Kitchen route is currently blocked by a closed door: pause briefly and re-check periodically
        this.speed = 0;
        this.returnRetryTimer += dt;
        if (this.returnRetryTimer >= 2.5) {
          this.returnRetryTimer = 0;
          this.envSignature = ''; // Force grid refresh to detect reopened doors
        }
        return;
      }
    }

    const target = this.path[0];
    const { arrived } = this._steerAndMove(dt, target.x, target.z, TRANSIT_SPEED, avoidCtx, false);
    if (arrived) {
      this.path.shift();
      if (this.path.length === 0) {
        this._setState('dock_align');
      }
    }
    this._checkStuck(dt, avoidCtx);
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
      // Start a brand-new full-floor cleaning cycle
      this._resetCoverage();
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
      cleanedCoords: this.cleanedCoords,
      cellSize: GRID_CELL,
      coveragePercent: this.coveragePercent,
    };
  }
}
