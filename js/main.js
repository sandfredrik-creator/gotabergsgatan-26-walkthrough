import * as THREE from 'three';
import { AerialViewController } from './aerialView.js';
import { buildApartment } from './apartmentBuilder.js';
import { AutoTour } from './autoTour.js';
import { resolveAllActorCollisions } from './collisionUtils.js';
import { DogAgent } from './dogAgent.js';
import { EYE_HEIGHT, getFloorElevation, getRoomAt, getRoomMeasurements } from './floorplan.js';
import { FurnitureManager } from './furnitureManager.js';
import { Minimap } from './minimap.js';
import { Planner2D } from './planner2D.js';
import { PlayerController } from './playerController.js';
import { ResidentAgent, tryStartConversations, tryStartToasts } from './residentAgent.js';
import { ShoppingListPanel } from './shoppingList.js';
import { SoundEngine } from './soundEngine.js';
import { ToddlerAgent } from './toddlerAgent.js';
import { TvMusicVideoPlayer } from './tvMusicVideo.js';
import { DreameL50Agent, VACUUM_BASE_COLLIDER } from './vacuumAgent.js';

const canvas = document.getElementById('scene-canvas');
const roomNameEl = document.getElementById('room-name');
const interactPromptEl = document.getElementById('interact-prompt');
const minimapPanel = document.getElementById('minimap-panel');
const minimapCanvas = document.getElementById('minimap-canvas');

const btnFurnish2D = document.getElementById('btn-furnish-2d');
const btnAerial3D = document.getElementById('btn-aerial-3d');
const btnCompactAerial = document.getElementById('btn-compact-aerial');
const aerialBarEl = document.getElementById('aerial-bar');
const btnAerialDollhouse = document.getElementById('btn-aerial-dollhouse');
const btnAerialTopdown = document.getElementById('btn-aerial-topdown');
const btnAerialRotate = document.getElementById('btn-aerial-rotate');
const btnAerialReset = document.getElementById('btn-aerial-reset');
const btnAerialExit = document.getElementById('btn-aerial-exit');
const btnShoppingList = document.getElementById('btn-shopping-list');
const btnPlannerShopping = document.getElementById('btn-planner-shopping');
const btnAutoTour = document.getElementById('btn-auto-tour');
const peopleStepperEl = document.getElementById('people-stepper');
const peopleCountLabelEl = document.getElementById('people-count-label');
const peopleModeSelectorEl = document.getElementById('people-mode-selector');
const btnPeopleDec = document.getElementById('btn-people-dec');
const btnPeopleInc = document.getElementById('btn-people-inc');
const dogsStepperEl = document.getElementById('dogs-stepper');
const dogsCountLabelEl = document.getElementById('dogs-count-label');
const btnDogsDec = document.getElementById('btn-dogs-dec');
const btnDogsInc = document.getElementById('btn-dogs-inc');
const toddlersStepperEl = document.getElementById('toddlers-stepper');
const toddlersCountLabelEl = document.getElementById('toddlers-count-label');
const btnToddlersDec = document.getElementById('btn-toddlers-dec');
const btnToddlersInc = document.getElementById('btn-toddlers-inc');
const btnVacuum = document.getElementById('btn-vacuum');
const lightingSelectorEl = document.getElementById('lighting-selector');
const btnCeilingLights = document.getElementById('btn-ceiling-lights');
const spotDimmerWrapEl = document.getElementById('spot-dimmer-wrap');
const btnSpotToggle = document.getElementById('btn-spot-toggle');
const spotDimmerInput = document.getElementById('spot-dimmer');
const spotDimmerValEl = document.getElementById('spot-dimmer-val');
const btnAllLamps = document.getElementById('btn-all-lamps');
const btnPointerLock = document.getElementById('btn-pointer-lock');
const ipadBadgeEl = document.getElementById('ipad-badge');
const flashlightPillEl = document.getElementById('flashlight-pill');
const tapePillEl = document.getElementById('tape-pill');
const touchControlsEl = document.getElementById('touch-controls');
const touchJoystickEl = document.getElementById('touch-joystick');
const touchKnobEl = document.getElementById('touch-joystick-knob');
const touchBtnSit = document.getElementById('touch-btn-sit');
const touchBtnInteract = document.getElementById('touch-btn-interact');
const btnCompactFurnish = document.getElementById('btn-compact-furnish');
const btnCompactMap = document.getElementById('btn-compact-map');
const btnHudMenu = document.getElementById('btn-hud-menu');
const btnGrid = document.getElementById('btn-grid');
const btnMeasurements = document.getElementById('btn-measurements');
const btnPlannerMeasures = document.getElementById('btn-planner-measures');
const btnTape = document.getElementById('btn-tape');
const btnPlannerTape = document.getElementById('btn-planner-tape');
const plannerTapeReadoutEl = document.getElementById('planner-tape-readout');
const btnPaintings = document.getElementById('btn-paintings');
const btnCurtains = document.getElementById('btn-curtains');
const btnSound = document.getElementById('btn-sound');
const btnArrowMode = document.getElementById('btn-arrow-mode');
const btnMinimap = document.getElementById('btn-minimap');
const btnReset = document.getElementById('btn-reset');
const btnHideHud = document.getElementById('btn-hide-hud');
const btnShowHud = document.getElementById('btn-show-hud');

// --- Renderer & Scene ---
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.06;

// Build Day / Evening / Night PMREM Environment Maps for accurate PBR reflections
const envMaps = {};
{
  const pmrem = new THREE.PMREMGenerator(renderer);
  const buildEnv = (bgHex, ceilHex, floorHex, westHex, northHex, wallHex) => {
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(bgHex);

    const ceilBounce = new THREE.Mesh(
      new THREE.PlaneGeometry(18, 18),
      new THREE.MeshBasicMaterial({ color: ceilHex, side: THREE.DoubleSide })
    );
    ceilBounce.rotation.x = Math.PI / 2;
    ceilBounce.position.y = 4;
    envScene.add(ceilBounce);

    const floorBounce = new THREE.Mesh(
      new THREE.PlaneGeometry(18, 18),
      new THREE.MeshBasicMaterial({ color: floorHex, side: THREE.DoubleSide })
    );
    floorBounce.rotation.x = -Math.PI / 2;
    floorBounce.position.y = -2;
    envScene.add(floorBounce);

    const westWin = new THREE.Mesh(
      new THREE.PlaneGeometry(9, 4.5),
      new THREE.MeshBasicMaterial({ color: westHex, side: THREE.DoubleSide })
    );
    westWin.position.set(-7, 1.5, 0);
    westWin.rotation.y = Math.PI / 2;
    envScene.add(westWin);

    const northWin = new THREE.Mesh(
      new THREE.PlaneGeometry(9, 4.5),
      new THREE.MeshBasicMaterial({ color: northHex, side: THREE.DoubleSide })
    );
    northWin.position.set(0, 1.5, -7);
    envScene.add(northWin);

    const warmWall = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 6),
      new THREE.MeshBasicMaterial({ color: wallHex, side: THREE.DoubleSide })
    );
    warmWall.position.set(7, 1.0, 0);
    warmWall.rotation.y = -Math.PI / 2;
    envScene.add(warmWall);

    return pmrem.fromScene(envScene, 0.045).texture;
  };

  envMaps.day = buildEnv(0xdbe8f4, 0xf9f7f2, 0x9b7a52, 0xffffff, 0xe6f2ff, 0xded9cf);
  envMaps.evening = buildEnv(0x6d4a58, 0xffe4c4, 0x735235, 0xffae6e, 0xb87482, 0x9e7d6c);
  envMaps.night = buildEnv(0x0b1324, 0xffe0b5, 0x453222, 0x20385e, 0x1a2e4d, 0x3b3530);
  pmrem.dispose();
}

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xcde0f0);
scene.fog = new THREE.Fog(0xdce8f2, 42, 155);
scene.environment = envMaps.day;
scene.environmentIntensity = 0.78;

const camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.08, 240);
camera.position.set(7.02, EYE_HEIGHT, -10.80);
scene.add(camera);

// --- Player Flashlight (active in Night mode when all lights & lamps are off) ---
const flashlightOrigin = new THREE.Vector3(0.15, -0.17, -0.10);
const flashlightTargetPos = new THREE.Vector3(0, -0.02, -5.0);

const flashlightSpot = new THREE.SpotLight(0xfff1d6, 14, 18, Math.PI / 6.2, 0.62, 1.45);
flashlightSpot.position.copy(flashlightOrigin);
flashlightSpot.target.position.copy(flashlightTargetPos);
flashlightSpot.castShadow = true;
flashlightSpot.shadow.mapSize.set(1024, 1024);
flashlightSpot.shadow.camera.near = 0.25;
flashlightSpot.shadow.camera.far = 18;
flashlightSpot.shadow.bias = -0.0005;
flashlightSpot.shadow.normalBias = 0.018;
flashlightSpot.shadow.radius = 2.0;
flashlightSpot.visible = false;
camera.add(flashlightSpot);
camera.add(flashlightSpot.target);

const flashlightSpill = new THREE.SpotLight(0xffe8c2, 2.4, 10, Math.PI / 3.2, 0.9, 1.8);
flashlightSpill.position.copy(flashlightOrigin);
flashlightSpill.target.position.copy(flashlightTargetPos);
flashlightSpill.castShadow = false;
flashlightSpill.visible = false;
camera.add(flashlightSpill);

const beamLen = 3.2;
const beamRadius = Math.tan(Math.PI / 6.2) * beamLen;
const beamGeo = new THREE.ConeGeometry(beamRadius, beamLen, 36, 1, true);
beamGeo.translate(0, -beamLen / 2, 0);
beamGeo.rotateX(-Math.PI / 2);
const beamMat = new THREE.ShaderMaterial({
  uniforms: {
    uLength: { value: beamLen },
    uColor: { value: new THREE.Color(0xfff0cc) },
    uOpacity: { value: 0.085 },
  },
  vertexShader: `
    varying float vAlong;
    varying vec3 vNormalView;
    varying vec3 vViewPos;
    uniform float uLength;
    void main() {
      vAlong = clamp(position.z / uLength, 0.0, 1.0);
      vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
      vViewPos = -mvPos.xyz;
      vNormalView = normalize(normalMatrix * normal);
      gl_Position = projectionMatrix * mvPos;
    }
  `,
  fragmentShader: `
    varying float vAlong;
    varying vec3 vNormalView;
    varying vec3 vViewPos;
    uniform vec3 uColor;
    uniform float uOpacity;
    void main() {
      vec3 n = normalize(vNormalView);
      vec3 v = normalize(vViewPos);
      float edge = pow(abs(dot(n, v)), 1.75);
      float fadeIn = smoothstep(0.04, 0.18, vAlong);
      float fadeOut = pow(1.0 - vAlong, 1.85);
      float alpha = uOpacity * edge * fadeIn * fadeOut;
      gl_FragColor = vec4(uColor, alpha);
    }
  `,
  transparent: true,
  depthWrite: false,
  depthTest: true,
  side: THREE.DoubleSide,
  blending: THREE.AdditiveBlending,
});
const flashlightBeamMesh = new THREE.Mesh(beamGeo, beamMat);
flashlightBeamMesh.position.copy(flashlightOrigin);
const beamDir = flashlightTargetPos.clone().sub(flashlightOrigin).normalize();
flashlightBeamMesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), beamDir);
flashlightBeamMesh.renderOrder = 2;
flashlightBeamMesh.frustumCulled = false;
flashlightBeamMesh.visible = false;
camera.add(flashlightBeamMesh);

// --- Photorealistic Architectural Daylight & Fill Lighting ---
const hemiLight = new THREE.HemisphereLight(0xeef6ff, 0x8f7c66, 0.42);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(0xfff1dc, 2.75);
sunLight.position.set(-16, 12, -8.5);
sunLight.target.position.set(7, 0, -5);
scene.add(sunLight.target);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
sunLight.shadow.camera.near = 2;
sunLight.shadow.camera.far = 52;
sunLight.shadow.camera.left = -16;
sunLight.shadow.camera.right = 18;
sunLight.shadow.camera.top = 15;
sunLight.shadow.camera.bottom = -14;
sunLight.shadow.bias = -0.0004;
sunLight.shadow.normalBias = 0.015;
sunLight.shadow.radius = 2.5;
scene.add(sunLight);

// --- Build Apartment ---
const apartment = buildApartment(scene);
apartment.boxColliders.push(VACUUM_BASE_COLLIDER);

// --- Day / Evening / Night Lighting Conditions ---
const LIGHTING_PRESETS = {
  day: {
    bg: 0xcde0f0,
    fog: 0xdce8f2,
    exposure: 1.06,
    envIntensity: 0.78,
    hemiSky: 0xeef6ff,
    hemiGround: 0x8f7c66,
    hemiInt: 0.42,
    sunColor: 0xfff1dc,
    sunInt: 2.75,
    sunPos: [-16, 12, -8.5],
    ceilColor: 0xffe9ce,
    ceilMul: 1.45,
    canopyEmissive: 0.75,
    winColor: 0xeef6ff,
    winMul: 1.0,
    underCabInt: 1.55,
    hearthInt: 1.35,
    emberEmissive: 1.5,
    streetWinEmissive: 0.0,
    tvLightInt: 0.95,
    lampMul: 0.85,
  },
  evening: {
    bg: 0xc48268,
    fog: 0xb6765e,
    exposure: 1.04,
    envIntensity: 0.56,
    hemiSky: 0xd8a2b4,
    hemiGround: 0x6b4b38,
    hemiInt: 0.30,
    sunColor: 0xff9a48,
    sunInt: 3.15,
    sunPos: [-20, 4.8, -5.5],
    ceilColor: 0xffd7a8,
    ceilMul: 2.35,
    canopyEmissive: 1.25,
    winColor: 0xffb57a,
    winMul: 0.75,
    underCabInt: 2.2,
    hearthInt: 2.25,
    emberEmissive: 2.4,
    streetWinEmissive: 0.45,
    tvLightInt: 1.4,
    lampMul: 1.35,
  },
  night: {
    bg: 0x03060e,
    fog: 0x040710,
    exposure: 0.96,
    envIntensity: 0.014,
    envLitIntensity: 0.12,
    hemiSky: 0x091122,
    hemiGround: 0x050507,
    hemiInt: 0.016,
    sunColor: 0x5c7eb0,
    sunInt: 0.025,
    sunPos: [-16, 15, -10],
    ceilColor: 0xffcf94,
    ceilMul: 2.55,
    canopyEmissive: 1.75,
    winColor: 0x2c4a75,
    winMul: 0.02,
    underCabInt: 2.25,
    hearthInt: 0.10,
    emberEmissive: 0.28,
    streetWinEmissive: 0.85,
    tvLightInt: 0.14,
    lampMul: 1.80,
  },
};

let currentLightingMode = 'day';
let currentTvLightInt = LIGHTING_PRESETS.day.tvLightInt;
let ceilingLightsOn = true;
let spotDimmerLevel = 1.0; // 0..1 for the 4 rows of 3 built-in ceiling spotlights
let lastNonZeroSpotDimmer = 0.75;
let furnitureManager = null;
let vacuumAgent = null;
let aerialView = null;

function countActivePlacedLamps() {
  if (!furnitureManager) return 0;
  return furnitureManager.lampLights.filter((l) => l.visible).length;
}

function applyApartmentLights() {
  const p = LIGHTING_PRESETS[currentLightingMode] || LIGHTING_PRESETS.day;
  const placedOn = countActivePlacedLamps();
  const spotsOn = spotDimmerLevel > 0.01;
  const anyOn = ceilingLightsOn || spotsOn || placedOn > 0;

  if (currentLightingMode === 'night') {
    scene.environmentIntensity = anyOn ? p.envLitIntensity : p.envIntensity;
    hemiLight.intensity = anyOn ? 0.048 : p.hemiInt;
  } else {
    scene.environmentIntensity = p.envIntensity;
    hemiLight.intensity = p.hemiInt;
  }

  const refs = apartment.lightingRefs;
  if (refs) {
    for (const c of refs.ceilingLights) {
      c.light.color.setHex(p.ceilColor);
      c.light.intensity = ceilingLightsOn ? c.baseIntensity * p.ceilMul : 0;
      c.light.visible = ceilingLightsOn;
      c.canopyMat.emissiveIntensity = ceilingLightsOn ? p.canopyEmissive : 0.02;
    }
    if (refs.spotRows) {
      // Subtle warm-dim shift from amber 2200K at low dim to warm white 2900K at 100%
      const warmColor = new THREE.Color(0xffb46b).lerp(new THREE.Color(p.ceilColor), spotDimmerLevel);
      for (const row of refs.spotRows) {
        row.light.color.copy(warmColor);
        row.light.intensity = spotsOn ? row.baseIntensity * p.ceilMul * spotDimmerLevel : 0;
        row.light.visible = spotsOn;
        row.lensMat.emissive.copy(warmColor);
        row.lensMat.emissiveIntensity = spotsOn ? 0.18 + p.canopyEmissive * 1.15 * spotDimmerLevel : 0.01;
      }
    }
    if (refs.underCabLight) {
      refs.underCabLight.intensity = ceilingLightsOn ? p.underCabInt : 0;
      refs.underCabLight.visible = ceilingLightsOn;
    }
  }

  if (furnitureManager) {
    for (const light of furnitureManager.lampLights) {
      if (light.visible) {
        light.intensity = (light.userData.baseIntensity || 3.0) * p.lampMul;
      } else {
        light.intensity = 0;
      }
    }
  }

  const flashlightOn = currentLightingMode === 'night' && !anyOn && !(aerialView && aerialView.active);
  flashlightSpot.visible = flashlightOn;
  flashlightSpill.visible = flashlightOn;
  flashlightBeamMesh.visible = flashlightOn;
  if (flashlightPillEl) flashlightPillEl.classList.toggle('hidden', !flashlightOn);

  const pct = Math.round(spotDimmerLevel * 100);
  spotDimmerInput.value = String(pct);
  spotDimmerValEl.textContent = `${pct}%`;
  spotDimmerWrapEl.classList.toggle('active', spotsOn);
  btnCeilingLights.classList.toggle('active', ceilingLightsOn);
  btnCeilingLights.textContent = ceilingLightsOn ? 'Ceiling: On' : 'Ceiling: Off';
  btnAllLamps.classList.toggle('active', anyOn);
  btnAllLamps.textContent = anyOn ? 'Lamps: On' : 'Lamps: Off';
}

function setLightingMode(mode) {
  const p = LIGHTING_PRESETS[mode] || LIGHTING_PRESETS.day;
  const prevMode = currentLightingMode;
  currentLightingMode = LIGHTING_PRESETS[mode] ? mode : 'day';

  // In Night mode, default built-in ceiling & spotlight rows off so IKEA/Mio lamps shine (or user can dim spotlights up)
  if (currentLightingMode === 'night' && prevMode !== 'night') {
    ceilingLightsOn = false;
    spotDimmerLevel = 0;
  } else if (currentLightingMode !== 'night' && prevMode === 'night') {
    ceilingLightsOn = true;
    spotDimmerLevel = 1.0;
  }

  scene.background.setHex(p.bg);
  scene.fog.color.setHex(p.fog);
  scene.environment = envMaps[currentLightingMode];
  renderer.toneMappingExposure = p.exposure;

  hemiLight.color.setHex(p.hemiSky);
  hemiLight.groundColor.setHex(p.hemiGround);

  sunLight.color.setHex(p.sunColor);
  sunLight.intensity = p.sunInt;
  sunLight.position.set(p.sunPos[0], p.sunPos[1], p.sunPos[2]);

  const refs = apartment.lightingRefs;
  if (refs) {
    if (refs.skyDomeMat && refs.skyTextures[currentLightingMode]) {
      refs.skyDomeMat.map = refs.skyTextures[currentLightingMode];
      refs.skyDomeMat.needsUpdate = true;
    }
    for (const w of refs.windowLights) {
      w.light.color.setHex(p.winColor);
      w.light.intensity = w.baseIntensity * p.winMul;
    }
    if (refs.hearthLight) refs.hearthLight.intensity = p.hearthInt;
    if (refs.emberMat) refs.emberMat.emissiveIntensity = p.emberEmissive;
    if (refs.streetWinLitMat) refs.streetWinLitMat.emissiveIntensity = p.streetWinEmissive;
  }

  currentTvLightInt = p.tvLightInt;
  if (vacuumAgent) vacuumAgent.setNightMode(currentLightingMode !== 'day');
  applyApartmentLights();
  lightingSelectorEl.querySelectorAll('.seg-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.light === currentLightingMode);
  });
}

function toggleCeilingLights() {
  ceilingLightsOn = !ceilingLightsOn;
  applyApartmentLights();
}

function setSpotDimmer(level) {
  spotDimmerLevel = Math.max(0, Math.min(1, level));
  if (spotDimmerLevel > 0.01) lastNonZeroSpotDimmer = spotDimmerLevel;
  applyApartmentLights();
}

function toggleSpotlights() {
  setSpotDimmer(spotDimmerLevel > 0.01 ? 0 : lastNonZeroSpotDimmer);
}

function toggleAllLamps() {
  const anyOn = ceilingLightsOn || spotDimmerLevel > 0.01 || countActivePlacedLamps() > 0;
  const targetOn = !anyOn;
  if (!targetOn) {
    ceilingLightsOn = false;
    spotDimmerLevel = 0;
  } else if (currentLightingMode !== 'night' || !furnitureManager || furnitureManager.lampLights.length === 0) {
    ceilingLightsOn = true;
    spotDimmerLevel = lastNonZeroSpotDimmer;
  }
  if (furnitureManager) {
    furnitureManager.setAllLampsOn(targetOn);
  }
  applyApartmentLights();
}

btnCeilingLights.addEventListener('click', toggleCeilingLights);
btnSpotToggle.addEventListener('click', toggleSpotlights);
spotDimmerInput.addEventListener('input', () => setSpotDimmer(Number(spotDimmerInput.value) / 100));
btnAllLamps.addEventListener('click', toggleAllLamps);

lightingSelectorEl.querySelectorAll('.seg-btn').forEach((btn) => {
  btn.addEventListener('click', () => setLightingMode(btn.dataset.light));
});
setLightingMode('evening');

// --- Mio Furniture Manager & Random Music Video TV Player ---
const tvPlayer = new TvMusicVideoPlayer();
furnitureManager = new FurnitureManager(scene);
furnitureManager.setTvPlayer(tvPlayer);
applyApartmentLights();

// --- Player Controller ---
const controller = new PlayerController(
  camera,
  canvas,
  { wallColliders: apartment.wallColliders, boxColliders: apartment.boxColliders },
  apartment.interactiveDoors,
  apartment.interactiveCabinets,
  () => furnitureManager.items,
  () => furnitureManager.cachedSeats
);
controller.setObbColliders(furnitureManager.obbColliders);
let shoppingList = null;
furnitureManager.onChange = () => {
  controller.setObbColliders(furnitureManager.obbColliders);
  applyApartmentLights();
  if (shoppingList) {
    updateShoppingButtons();
    if (shoppingList.isOpen) shoppingList.render();
  }
  for (const r of residents) {
    r.onFurnitureLayoutChanged();
  }
};

// --- Spatial Web Audio Sound Effects ---
const soundEngine = new SoundEngine(camera, controller, furnitureManager);
controller.onStep = (x, z) => soundEngine.playStep(x, z, true);
controller.onDoorStateChange = (door, isOpening) =>
  soundEngine.playDoor(door.worldCenter.x, door.worldCenter.z, door.isPocket, isOpening);
controller.onDoorClosed = (door) =>
  soundEngine.playDoorLatch(door.worldCenter.x, door.worldCenter.z);
controller.onCabinetStateChange = (cab, isOpening) =>
  soundEngine.playDoor(cab.worldCenter.x, cab.worldCenter.z, cab.id.includes('-dr-'), isOpening);
controller.onTvInteract = () => {
  tvPlayer.pickRandomNextTrack();
  controller.onInteractPrompt?.(controller.getInteractContext());
};
controller.onLampInteract = ({ item }) => {
  furnitureManager.updateItem(item.uid, { isOn: item.isOn === false });
  soundEngine.playDoorLatch(item.x, item.z);
  controller.onInteractPrompt?.(controller.getInteractContext());
};

tvPlayer.onBeat = (track, beatIdx, chordHz) => {
  if (planner.isOpen || !tvPlayer.isOn) return;
  for (const item of furnitureManager.items) {
    if (item.catalogId === 'tv-65-wall') {
      soundEngine.playTvMusicStep(item.x, item.z, beatIdx, chordHz, track.style);
      break;
    }
  }
};

soundEngine.onStateChange = (enabled) => {
  btnSound.classList.toggle('active', enabled);
  btnSound.textContent = enabled ? 'Sound: On' : 'Sound: Off';
};
btnSound.addEventListener('click', () => soundEngine.toggle());

// --- Animated People, Dogs & Toddlers (selectable count 0..99) ---
const MAX_AGENTS = 99;
const residents = [];
const dogs = [];
const toddlers = [];
let lastNonZeroPeople = 1;
let lastNonZeroDogs = 1;
let lastNonZeroToddlers = 1;
let currentPeopleMode = 'random';

function setPeopleBehaviorMode(mode) {
  currentPeopleMode = ['mingle', 'sit', 'random'].includes(mode) ? mode : 'random';
  for (const r of residents) {
    r.setBehaviorMode(currentPeopleMode);
  }
  peopleModeSelectorEl.querySelectorAll('.seg-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.pmode === currentPeopleMode);
  });
}

peopleModeSelectorEl.querySelectorAll('.seg-btn').forEach((btn) => {
  btn.addEventListener('click', () => setPeopleBehaviorMode(btn.dataset.pmode));
});

function setPeopleCount(count) {
  const n = Math.max(0, Math.min(MAX_AGENTS, Math.round(count)));
  if (n > 0) lastNonZeroPeople = n;
  while (residents.length < n) {
    const r = new ResidentAgent(
      scene,
      furnitureManager,
      apartment.interactiveDoors,
      residents.length,
      () => residents,
      currentPeopleMode
    );
    r.onStep = (x, z) => soundEngine.playStep(x, z, false);
    r.onSpeak = (x, z, gender) => soundEngine.playSpeechSyllable(x, z, gender);
    r.onStartle = (x, z) => soundEngine.playStartleGasp(x, z);
    r.onToast = (x, z) => soundEngine.playGlassClink(x, z);
    residents.push(r);
  }
  while (residents.length > n) {
    residents.pop().dispose();
  }
  for (const r of residents) {
    r.checkMingleRebalance();
  }
  peopleCountLabelEl.textContent = `People: ${n}`;
  peopleStepperEl.classList.toggle('active', n > 0);
  if (furnitureManager) furnitureManager.setCoatCount(n);
}

function setDogsCount(count) {
  const n = Math.max(0, Math.min(MAX_AGENTS, Math.round(count)));
  if (n > 0) lastNonZeroDogs = n;
  while (dogs.length < n) {
    const d = new DogAgent(
      scene,
      furnitureManager,
      apartment.interactiveDoors,
      () => residents.map((r) => r.pos),
      dogs.length,
      () => dogs
    );
    d.onBark = (x, z, dbl, urgent) => soundEngine.playDogBark(x, z, dbl, urgent);
    d.onHowl = (x, z) => soundEngine.playDogHowl(x, z);
    dogs.push(d);
  }
  while (dogs.length > n) {
    dogs.pop().dispose();
  }
  dogsCountLabelEl.textContent = `Dogs: ${n}`;
  dogsStepperEl.classList.toggle('active', n > 0);
}

function setToddlersCount(count) {
  const n = Math.max(0, Math.min(MAX_AGENTS, Math.round(count)));
  if (n > 0) lastNonZeroToddlers = n;
  while (toddlers.length < n) {
    const t = new ToddlerAgent(
      scene,
      furnitureManager,
      apartment.interactiveDoors,
      toddlers.length,
      () => toddlers
    );
    t.onStep = (x, z) => soundEngine.playToddlerStep(x, z);
    t.onBabble = (x, z) => soundEngine.playToddlerBabble(x, z);
    toddlers.push(t);
  }
  while (toddlers.length > n) {
    toddlers.pop().dispose();
  }
  toddlersCountLabelEl.textContent = `Toddlers: ${n}`;
  toddlersStepperEl.classList.toggle('active', n > 0);
}

function togglePeople() {
  setPeopleCount(residents.length > 0 ? 0 : lastNonZeroPeople);
}

function toggleDogs() {
  setDogsCount(dogs.length > 0 ? 0 : lastNonZeroDogs);
}

function toggleToddlers() {
  setToddlersCount(toddlers.length > 0 ? 0 : lastNonZeroToddlers);
}

btnPeopleDec.addEventListener('click', (e) => setPeopleCount(residents.length - (e.shiftKey ? 10 : 1)));
btnPeopleInc.addEventListener('click', (e) => setPeopleCount(residents.length + (e.shiftKey ? 10 : 1)));
peopleCountLabelEl.addEventListener('click', togglePeople);

btnDogsDec.addEventListener('click', (e) => setDogsCount(dogs.length - (e.shiftKey ? 10 : 1)));
btnDogsInc.addEventListener('click', (e) => setDogsCount(dogs.length + (e.shiftKey ? 10 : 1)));
dogsCountLabelEl.addEventListener('click', toggleDogs);

btnToddlersDec.addEventListener('click', (e) => setToddlersCount(toddlers.length - (e.shiftKey ? 10 : 1)));
btnToddlersInc.addEventListener('click', (e) => setToddlersCount(toddlers.length + (e.shiftKey ? 10 : 1)));
toddlersCountLabelEl.addEventListener('click', toggleToddlers);

setPeopleCount(1);
setDogsCount(1);
setToddlersCount(0);

// --- Dreame L50 Ultra (White) Robot Vacuum & Kitchen Base Station ---
vacuumAgent = new DreameL50Agent(scene, apartment.interactiveDoors);
vacuumAgent.setNightMode(currentLightingMode !== 'day');
vacuumAgent.onChime = (x, z, kind) => soundEngine.playVacuumChime(x, z, kind);
vacuumAgent.onThresholdStep = (x, z, kind) => soundEngine.playVacuumThreshold(x, z, kind);
const syncVacuumButton = (state, label) => {
  if (!btnVacuum) return;
  btnVacuum.textContent = `Dreame L50: ${label}`;
  btnVacuum.classList.toggle('active', state !== 'charging');
};
vacuumAgent.onStateChange = syncVacuumButton;
syncVacuumButton(vacuumAgent.state, vacuumAgent.getStatusLabel());
if (btnVacuum) {
  btnVacuum.addEventListener('click', () => vacuumAgent.toggleCycle());
}

// --- Auto Tour ---
const autoTour = new AutoTour(
  camera,
  controller,
  apartment.interactiveDoors,
  furnitureManager,
  apartment.interactiveCabinets
);
autoTour.onStep = (x, z) => soundEngine.playStep(x, z, true);
autoTour.onStateChange = (active) => {
  btnAutoTour.classList.toggle('active', active);
  btnAutoTour.textContent = active ? 'Auto Tour: On' : 'Auto Tour';
  if (active) {
    if (aerialView && aerialView.active) setAerialMode(false);
    controller.exitSeatInstant();
  } else {
    controller.resolveCollisions();
  }
};
btnAutoTour.addEventListener('click', () => autoTour.toggle());
autoTour.start();

// --- Aerial 3D Dollhouse & Top-Down View (ceiling hidden) ---
let aerialSavedWalkState = {
  x: camera.position.x,
  y: camera.position.y,
  z: camera.position.z,
  yaw: controller.yaw,
  pitch: controller.pitch,
};

function updateAerialPresetButtons(preset) {
  if (btnAerialDollhouse) btnAerialDollhouse.classList.toggle('active', preset !== 'topdown');
  if (btnAerialTopdown) btnAerialTopdown.classList.toggle('active', preset === 'topdown');
  if (aerialView && aerialView.active) {
    roomNameEl.textContent = preset === 'topdown' ? 'AERIAL 3D · TOP-DOWN' : 'AERIAL 3D · DOLLHOUSE';
  }
}

aerialView = new AerialViewController({
  camera,
  domElement: canvas,
  onPresetChange: (preset) => updateAerialPresetButtons(preset),
  onDropToWalk: (wx, wz, room) => {
    setAerialMode(false, 'dollhouse', { x: wx, z: wz, room });
  },
});

function setAerialMode(active, preset = 'dollhouse', dropWalk = null) {
  if (!aerialView) return;
  if (active === aerialView.active) {
    if (active) {
      if (preset === 'topdown') aerialView.snapTopDown();
      else aerialView.snapDollhouse();
    }
    return;
  }

  if (active) {
    if (autoTour.active) autoTour.stop();
    if (planner.isOpen) planner.close();
    setHudMenuOpen(false);
    deactivateMouseLook();
    controller.exitSeatInstant();

    aerialSavedWalkState = {
      x: camera.position.x,
      y: camera.position.y,
      z: camera.position.z,
      yaw: controller.yaw,
      pitch: controller.pitch,
    };

    controller.setEnabled(false);
    if (apartment.ceilingGroup) apartment.ceilingGroup.visible = false;
    if (scene.fog) {
      scene.fog.near = 68;
      scene.fog.far = 220;
    }

    aerialView.enter(preset);
    document.body.classList.add('aerial-mode');
    if (aerialBarEl) aerialBarEl.classList.remove('hidden');
    if (btnAerial3D) {
      btnAerial3D.classList.add('active');
      btnAerial3D.textContent = 'Aerial 3D: On';
    }
    if (btnCompactAerial) btnCompactAerial.classList.add('active');
    updateAerialPresetButtons(aerialView.getActivePreset());
    applyApartmentLights();
  } else {
    aerialView.exit();
    if (apartment.ceilingGroup) apartment.ceilingGroup.visible = true;
    if (scene.fog) {
      scene.fog.near = 42;
      scene.fog.far = 155;
    }

    document.body.classList.remove('aerial-mode');
    if (aerialBarEl) aerialBarEl.classList.add('hidden');
    if (btnAerial3D) {
      btnAerial3D.classList.remove('active');
      btnAerial3D.textContent = 'Aerial 3D';
    }
    if (btnCompactAerial) btnCompactAerial.classList.remove('active');

    if (dropWalk) {
      const yaw = dropWalk.room?.spawnYaw ?? aerialSavedWalkState.yaw;
      controller.teleport(dropWalk.x, dropWalk.z, yaw);
      camera.position.y = getFloorElevation(dropWalk.x, dropWalk.z) + EYE_HEIGHT;
      controller.pitch = 0;
      controller.applyRotation();
    } else {
      camera.position.set(aerialSavedWalkState.x, aerialSavedWalkState.y, aerialSavedWalkState.z);
      controller.yaw = aerialSavedWalkState.yaw;
      controller.pitch = aerialSavedWalkState.pitch;
      controller.applyRotation();
    }

    controller.setEnabled(!planner.isOpen);
    controller.resolveCollisions();
    if (isTouchDevice && !planner.isOpen) touchControlsEl.classList.remove('hidden');
    lastRoomId = '';
    updateRoomBadge(getRoomAt(camera.position.x, camera.position.z));
    applyApartmentLights();
  }
}

function toggleAerialMode() {
  setAerialMode(!(aerialView && aerialView.active));
}

if (btnAerial3D) btnAerial3D.addEventListener('click', toggleAerialMode);
if (btnCompactAerial) btnCompactAerial.addEventListener('click', toggleAerialMode);
if (btnAerialDollhouse) btnAerialDollhouse.addEventListener('click', () => aerialView.snapDollhouse());
if (btnAerialTopdown) btnAerialTopdown.addEventListener('click', () => aerialView.snapTopDown());
if (btnAerialRotate) btnAerialRotate.addEventListener('click', () => aerialView.rotateBy(Math.PI / 2));
if (btnAerialReset) {
  btnAerialReset.addEventListener('click', () => {
    if (aerialView.getActivePreset() === 'topdown') aerialView.snapTopDown();
    else aerialView.snapDollhouse();
  });
}
if (btnAerialExit) btnAerialExit.addEventListener('click', () => setAerialMode(false));

// --- Minimap ---
const minimap = new Minimap(minimapCanvas, (room) => {
  autoTour.stop();
  if (aerialView && aerialView.active) {
    aerialView.focusPoint(room.spawnPos[0], room.spawnPos[1], 11.5);
    return;
  }
  controller.teleport(room.spawnPos[0], room.spawnPos[1], room.spawnYaw);
});

// --- 2D Mio Furniture Planner ---
const plannerOverlay = document.getElementById('planner-overlay');
const planner = new Planner2D({
  overlay: plannerOverlay,
  canvas: document.getElementById('planner-canvas'),
  furnitureManager,
  catalogListEl: document.getElementById('catalog-list'),
  categoryTabsEl: document.getElementById('catalog-categories'),
  searchInputEl: document.getElementById('catalog-search'),
  inspectorEl: document.getElementById('planner-inspector'),
  snapBtnEl: document.getElementById('btn-planner-snap'),
  itemCountEl: document.getElementById('planner-item-count'),
  getPlayerState: () =>
    aerialView && aerialView.active
      ? { x: aerialSavedWalkState.x, z: aerialSavedWalkState.z, yaw: aerialSavedWalkState.yaw }
      : { x: camera.position.x, z: camera.position.z, yaw: controller.yaw },
  onMovePlayer: (x, z) => {
    if (aerialView && aerialView.active) {
      aerialSavedWalkState.x = x;
      aerialSavedWalkState.z = z;
      aerialSavedWalkState.y = getFloorElevation(x, z) + EYE_HEIGHT;
      aerialView.focusPoint(x, z, aerialView.targetDistance);
    } else {
      controller.teleport(x, z, controller.yaw);
    }
  },
  onTapeUpdate: (info) => updatePlannerTapeUI(info),
  onExitTo3D: () => {
    if (aerialView && aerialView.active) {
      controller.setEnabled(false);
    } else {
      controller.setEnabled(true);
      controller.resolveCollisions();
      if (isTouchDevice) touchControlsEl.classList.remove('hidden');
    }
  },
});

function openPlanner() {
  autoTour.stop();
  setCleanView(false);
  setHudMenuOpen(false);
  controller.setEnabled(false);
  touchControlsEl.classList.add('hidden');
  planner.open();
}

function togglePlanner() {
  if (planner.isOpen) planner.close();
  else openPlanner();
}

// --- Toggleable Shopping List ---
shoppingList = new ShoppingListPanel({
  panelEl: document.getElementById('shopping-panel'),
  bodyEl: document.getElementById('shopping-body'),
  summaryEl: document.getElementById('shopping-summary'),
  metaEl: document.getElementById('shopping-meta'),
  furnitureManager,
  onStateChange: (open) => {
    btnShoppingList.classList.toggle('active', open);
    btnPlannerShopping.classList.toggle('active', open);
    if (open && document.pointerLockElement === canvas) {
      document.exitPointerLock();
    }
  },
  onSelectItem: (uid) => {
    if (!planner.isOpen) openPlanner();
    planner.selectedUid = uid;
    planner.updateInspector();
    planner.render();
  },
});

function updateShoppingButtons() {
  const { totalCount } = shoppingList.getTotals();
  const label = `Shopping List (${totalCount})`;
  btnShoppingList.textContent = label;
  btnPlannerShopping.textContent = label;
}
updateShoppingButtons();

btnShoppingList.addEventListener('click', () => shoppingList.toggle());
btnPlannerShopping.addEventListener('click', () => shoppingList.toggle());
document.getElementById('btn-shopping-close').addEventListener('click', () => shoppingList.close());
const btnShoppingCopy = document.getElementById('btn-shopping-copy');
btnShoppingCopy.addEventListener('click', async () => {
  const text = shoppingList.exportPlainText();
  try {
    await navigator.clipboard.writeText(text);
    btnShoppingCopy.textContent = 'Copied!';
    setTimeout(() => { btnShoppingCopy.textContent = 'Copy'; }, 1400);
  } catch {
    btnShoppingCopy.textContent = 'Copy';
  }
});

btnFurnish2D.addEventListener('click', openPlanner);
document.getElementById('btn-walk-3d').addEventListener('click', () => planner.close());
document.getElementById('btn-planner-snap').addEventListener('click', () => planner.cycleSnapMode());
btnPlannerMeasures.addEventListener('click', () => toggleMeasurements());
btnPlannerTape.addEventListener('click', () => toggleTapeMeasure());
document.getElementById('btn-planner-fit').addEventListener('click', () => {
  planner.fitView();
  planner.render();
});
document.getElementById('btn-planner-starter').addEventListener('click', () => {
  furnitureManager.loadStarterLayout();
  planner.selectedUid = null;
  planner.updateInspector();
  planner.render();
});
document.getElementById('btn-planner-clear').addEventListener('click', () => {
  furnitureManager.clearAll();
  planner.selectedUid = null;
  planner.updateInspector();
  planner.render();
});
document.getElementById('btn-planner-export').addEventListener('click', () => {
  const blob = new Blob([furnitureManager.exportJSON()], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'apartment-mio-layout.json';
  a.click();
  URL.revokeObjectURL(url);
});
const importFileInput = document.getElementById('planner-import-file');
document.getElementById('btn-planner-import').addEventListener('click', () => importFileInput.click());
importFileInput.addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const text = await file.text();
    furnitureManager.importJSON(text);
    planner.selectedUid = null;
    planner.updateInspector();
    planner.render();
  } catch (err) {
    alert(`Could not import layout: ${err.message}`);
  } finally {
    importFileInput.value = '';
  }
});

// --- iPad, Phone & Screen-Size Responsive Controls ---
const urlParams = new URLSearchParams(window.location.search);
const isIPadDevice =
  /iPad/i.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1) ||
  (/Macintosh/i.test(navigator.userAgent) && (navigator.maxTouchPoints || 0) > 1) ||
  urlParams.get('ipad') === '1';
const isPhoneUA = /iPhone|iPod|Android.*Mobile|Windows Phone|BlackBerry|Mobile/i.test(navigator.userAgent);
const isTouchCapable = ('ontouchstart' in window) || (navigator.maxTouchPoints || 0) > 0;

let isTouchDevice = false;
let isPhoneMode = false;
let minimapUserToggled = false;
let touchControlsBound = false;
let maxJoyDist = 42;

function bindTouchControlsOnce() {
  if (touchControlsBound) return;
  touchControlsBound = true;

  let joyTouchId = null;
  const updateJoystick = (clientX, clientY) => {
    const rect = touchJoystickEl.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxJoyDist) {
      dx = (dx / dist) * maxJoyDist;
      dy = (dy / dist) * maxJoyDist;
    }
    touchKnobEl.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
    controller.setTouchMove(-dy / maxJoyDist, dx / maxJoyDist);
  };
  const resetJoystick = () => {
    joyTouchId = null;
    touchKnobEl.style.transform = 'translate(0px, 0px)';
    controller.setTouchMove(0, 0);
  };

  touchJoystickEl.addEventListener(
    'touchstart',
    (e) => {
      e.preventDefault();
      if (autoTour.active) autoTour.stop();
      if (joyTouchId === null && e.changedTouches.length > 0) {
        const t = e.changedTouches[0];
        joyTouchId = t.identifier;
        updateJoystick(t.clientX, t.clientY);
      }
    },
    { passive: false }
  );
  touchJoystickEl.addEventListener(
    'touchmove',
    (e) => {
      if (joyTouchId === null) return;
      for (const t of e.changedTouches) {
        if (t.identifier === joyTouchId) {
          e.preventDefault();
          updateJoystick(t.clientX, t.clientY);
          break;
        }
      }
    },
    { passive: false }
  );
  const onJoyEnd = (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === joyTouchId) {
        resetJoystick();
        break;
      }
    }
  };
  touchJoystickEl.addEventListener('touchend', onJoyEnd, { passive: true });
  touchJoystickEl.addEventListener('touchcancel', onJoyEnd, { passive: true });

  touchBtnSit.addEventListener('click', () => controller.toggleNearestSeat());
  touchBtnInteract.addEventListener('click', () => controller.toggleNearestInteract());
}

function setHudMenuOpen(open) {
  document.body.classList.toggle('hud-menu-open', open);
  btnHudMenu.classList.toggle('active', open);
  btnHudMenu.setAttribute('aria-expanded', open ? 'true' : 'false');
  btnHudMenu.innerHTML = open ? 'Controls &#9652;' : 'Controls &#9662;';
}

function updateResponsiveLayout() {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const isPhone = isPhoneUA || Math.min(vw, vh) < 560 || vw <= 680 || urlParams.get('phone') === '1';
  const isCompact = vw <= 780 || vh <= 500 || isPhone;
  const useTouch = isIPadDevice || isPhoneUA || isTouchCapable || isPhone || urlParams.get('ipad') === '1';

  isPhoneMode = isPhone;
  isTouchDevice = useTouch;
  maxJoyDist = isPhone ? 34 : 42;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isPhone ? 1.5 : 2));

  document.body.classList.toggle('touch-device', useTouch);
  document.body.classList.toggle('ipad-mode', isIPadDevice && !isPhone);
  document.body.classList.toggle('phone-device', isPhone);
  document.body.classList.toggle('compact-hud', isCompact);

  if (!isCompact) {
    setHudMenuOpen(false);
  }

  if (useTouch) {
    bindTouchControlsOnce();
    if (!planner.isOpen) touchControlsEl.classList.remove('hidden');
    ipadBadgeEl.textContent = isIPadDevice ? 'iPad Touch' : 'Touch Controls';
    ipadBadgeEl.classList.toggle('hidden', isPhone);
  } else {
    touchControlsEl.classList.add('hidden');
    ipadBadgeEl.classList.add('hidden');
  }

  if (!minimapUserToggled) {
    minimapPanel.classList.toggle('hidden', isPhone);
  }
  const mapVisible = !minimapPanel.classList.contains('hidden');
  btnMinimap.classList.toggle('active', mapVisible);
  btnCompactMap.classList.toggle('active', mapVisible);
}

btnCompactFurnish.addEventListener('click', () => {
  setHudMenuOpen(false);
  openPlanner();
});
btnCompactMap.addEventListener('click', () => toggleMinimap());
btnHudMenu.addEventListener('click', () => {
  setHudMenuOpen(!document.body.classList.contains('hud-menu-open'));
});

updateResponsiveLayout();

// --- HUD Actions ---
function formatInteractText(target) {
  if (!target) return '';
  if (target.kind === 'tv') {
    const tr = tvPlayer.currentTrack;
    return `TV: &ldquo;${tr.title}&rdquo; (${tr.artist}) &middot; Press <kbd>E</kbd> for next random music video`;
  }
  if (target.kind === 'lamp') {
    const { item, spec } = target.obj;
    return `Press <kbd>E</kbd> to turn ${item.isOn !== false ? 'off' : 'on'} ${spec.name}`;
  }
  if (target.kind === 'cabinet') {
    const cab = target.obj;
    return `Press <kbd>E</kbd> to ${cab.openState > 0 ? 'close' : 'open'} ${cab.label}`;
  }
  if (target.kind === 'door') {
    const door = target.obj;
    if (door.isPocket) return `Press <kbd>E</kbd> to ${door.openState > 0 ? 'close' : 'open'} ${door.label}`;
    const maxState = door.maxState ?? 2;
    if (door.openState === 0) return `Press <kbd>E</kbd> to open ${door.label} (90&deg;)`;
    if (door.openState === 1 && maxState >= 2) return `Press <kbd>E</kbd> to open ${door.label} wide (${door.maxOpenDeg || 170}&deg;)`;
    return `Press <kbd>E</kbd> to close ${door.label}`;
  }
  return '';
}

controller.onInteractPrompt = (ctx) => {
  const interactTarget = ctx?.interactTarget || null;
  const seatTarget = ctx?.seatTarget || null;

  if (isTouchDevice) {
    if (seatTarget?.kind === 'seated') {
      touchBtnSit.disabled = false;
      touchBtnSit.textContent = 'Stand Up';
    } else if (seatTarget?.kind === 'seat') {
      touchBtnSit.disabled = false;
      touchBtnSit.textContent = 'Sit Down';
    } else {
      touchBtnSit.disabled = true;
      touchBtnSit.textContent = 'Sit';
    }

    if (interactTarget) {
      touchBtnInteract.disabled = false;
      if (interactTarget.kind === 'door') {
        const d = interactTarget.obj;
        const maxState = d.maxState ?? (d.isPocket ? 1 : 2);
        touchBtnInteract.textContent =
          d.openState === 0
            ? 'Open Door'
            : d.openState === 1 && maxState >= 2
              ? `Open ${d.maxOpenDeg || 170}°`
              : 'Close Door';
      } else if (interactTarget.kind === 'cabinet') {
        touchBtnInteract.textContent = interactTarget.obj.openState > 0 ? 'Close' : 'Open';
      } else if (interactTarget.kind === 'lamp') {
        touchBtnInteract.textContent = interactTarget.obj.item.isOn !== false ? 'Lamp Off' : 'Lamp On';
      } else if (interactTarget.kind === 'tv') {
        touchBtnInteract.textContent = 'Next TV';
      }
    } else {
      touchBtnInteract.disabled = true;
      touchBtnInteract.textContent = 'Open / Lamp';
    }
  }

  const parts = [];
  if (interactTarget) {
    parts.push(formatInteractText(interactTarget));
  }
  if (seatTarget?.kind === 'seated') {
    parts.push(`Seated in ${seatTarget.obj.label} &middot; Press <kbd>S</kbd>, <kbd>Space</kbd>, or move to stand up`);
  } else if (seatTarget?.kind === 'seat') {
    parts.push(`Press <kbd>S</kbd> to sit in ${seatTarget.obj.label}`);
  }

  if (parts.length === 0 || isTouchDevice) {
    interactPromptEl.classList.add('hidden');
    return;
  }
  interactPromptEl.innerHTML = parts.join(' &nbsp;|&nbsp; ');
  interactPromptEl.classList.remove('hidden');
};

controller.onArrowModeChange = (mode) => {
  btnArrowMode.textContent = mode === 'turn' ? 'Arrows: Turn' : 'Arrows: Strafe';
};

function updateMouseLookUI(active) {
  btnPointerLock.classList.toggle('active', active);
  btnPointerLock.textContent = active ? 'Mouse Look (Esc)' : 'Mouse Look';
  if (active) {
    btnArrowMode.textContent = 'Arrows: Strafe (Mouse)';
  } else {
    btnArrowMode.textContent = controller.arrowMode === 'turn' ? 'Arrows: Turn' : 'Arrows: Strafe';
  }
}

function activateFallbackMouseLook() {
  controller.setMouseLookActive(true);
  updateMouseLookUI(true);
}

function deactivateMouseLook() {
  controller.setMouseLookActive(false);
  if (document.pointerLockElement === canvas) {
    document.exitPointerLock();
  }
  updateMouseLookUI(false);
}

function togglePointerLock() {
  if (planner.isOpen || (aerialView && aerialView.active)) return;
  if (document.pointerLockElement === canvas || controller.mouseLookActive) {
    deactivateMouseLook();
    return;
  }
  if (canvas.requestPointerLock) {
    try {
      const res = canvas.requestPointerLock();
      if (res && typeof res.catch === 'function') {
        res.catch(() => activateFallbackMouseLook());
      }
    } catch {
      activateFallbackMouseLook();
    }
  } else {
    activateFallbackMouseLook();
  }
}

document.addEventListener('pointerlockchange', () => {
  const locked = document.pointerLockElement === canvas;
  if (locked) controller.setMouseLookActive(false);
  updateMouseLookUI(locked || controller.mouseLookActive);
});

btnPointerLock.addEventListener('click', togglePointerLock);

function toggleGrid() {
  apartment.scaleGrid.visible = !apartment.scaleGrid.visible;
  btnGrid.classList.toggle('active', apartment.scaleGrid.visible);
}
btnGrid.addEventListener('click', toggleGrid);

function updateRoomBadge(room) {
  if (!room) {
    roomNameEl.textContent = 'OUTSIDE';
    return;
  }
  if (apartment.measurementsGroup.visible) {
    const m = getRoomMeasurements(room);
    if (m) {
      roomNameEl.textContent = `${room.name} · ${m.widthM.toFixed(2)}×${m.depthM.toFixed(2)} m (${m.areaSqm.toFixed(1)} m²)`;
      return;
    }
  }
  roomNameEl.textContent = room.name;
}

function toggleMeasurements() {
  const next = !apartment.measurementsGroup.visible;
  apartment.measurementsGroup.visible = next;
  btnMeasurements.classList.toggle('active', next);
  btnMeasurements.textContent = next ? 'Measures: On' : 'Measures';
  btnPlannerMeasures.classList.toggle('active', next);
  btnPlannerMeasures.textContent = next ? 'Measures: On' : 'Measures';
  planner.setShowMeasurements(next);
  updateRoomBadge(getRoomAt(camera.position.x, camera.position.z));
}
btnMeasurements.addEventListener('click', toggleMeasurements);

// --- Interactive Two-Point Tape Measure (3D + 2D) ---
let tapeMeasureActive = false;
let tapePtA = null;
let tapePtB = null;
let tapeHoverPt = null;
let tapeClickStart = null;
const tapeRaycaster = new THREE.Raycaster();
const tapeNdc = new THREE.Vector2();

const tapeGroup = new THREE.Group();
tapeGroup.name = 'TapeMeasureGroup';
tapeGroup.visible = false;
scene.add(tapeGroup);

const tapePinGeo = new THREE.SphereGeometry(0.042, 16, 14);
const tapePinMat = new THREE.MeshBasicMaterial({ color: 0xfacc15, depthTest: false });
const tapeRingMat = new THREE.MeshBasicMaterial({ color: 0x422006, depthTest: false });
const makeTapePin = () => {
  const g = new THREE.Group();
  const outer = new THREE.Mesh(new THREE.SphereGeometry(0.056, 16, 14), tapeRingMat);
  outer.renderOrder = 997;
  const inner = new THREE.Mesh(tapePinGeo, tapePinMat);
  inner.renderOrder = 998;
  g.add(outer, inner);
  g.visible = false;
  tapeGroup.add(g);
  return g;
};
const tapePinA = makeTapePin();
const tapePinB = makeTapePin();
const tapeBeamMesh = new THREE.Mesh(
  new THREE.CylinderGeometry(0.013, 0.013, 1, 10),
  new THREE.MeshBasicMaterial({ color: 0xfacc15, depthTest: false })
);
tapeBeamMesh.renderOrder = 997;
tapeBeamMesh.visible = false;
tapeGroup.add(tapeBeamMesh);

const tapeSpriteCanvas = document.createElement('canvas');
tapeSpriteCanvas.width = 320;
tapeSpriteCanvas.height = 96;
const tapeSpriteCtx = tapeSpriteCanvas.getContext('2d');
const tapeSpriteTex = new THREE.CanvasTexture(tapeSpriteCanvas);
tapeSpriteTex.colorSpace = THREE.SRGBColorSpace;
const tapeSprite = new THREE.Sprite(
  new THREE.SpriteMaterial({ map: tapeSpriteTex, transparent: true, depthTest: false, depthWrite: false })
);
tapeSprite.scale.set(0.95, 0.285, 1);
tapeSprite.renderOrder = 999;
tapeSprite.visible = false;
tapeGroup.add(tapeSprite);

function setTapeSpriteText(text) {
  const c = tapeSpriteCanvas;
  const ctx = tapeSpriteCtx;
  ctx.clearRect(0, 0, c.width, c.height);
  ctx.fillStyle = 'rgba(66, 32, 6, 0.94)';
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(8, 8, c.width - 16, c.height - 16, 22);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#fef08a';
  ctx.font = 'bold 42px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, c.width / 2, c.height / 2 + 2);
  tapeSpriteTex.needsUpdate = true;
}

function updatePlannerTapeUI(info) {
  if (!info) {
    plannerTapeReadoutEl.classList.add('hidden');
    plannerTapeReadoutEl.textContent = '';
    return;
  }
  plannerTapeReadoutEl.classList.remove('hidden');
  if (info.a && info.b) {
    plannerTapeReadoutEl.textContent = `${info.dist.toFixed(2)} m (ΔX ${info.dx.toFixed(2)} m · ΔZ ${info.dz.toFixed(2)} m)`;
  } else if (info.a && info.preview) {
    plannerTapeReadoutEl.textContent = `Point 2: ${info.dist.toFixed(2)} m`;
  } else if (info.a) {
    plannerTapeReadoutEl.textContent = 'Click point 2';
  } else {
    plannerTapeReadoutEl.textContent = 'Click point 1';
  }
}

function updateTape3DVisuals() {
  if (!tapeMeasureActive) {
    tapeGroup.visible = false;
    tapePillEl.classList.add('hidden');
    return;
  }
  tapeGroup.visible = true;
  tapePillEl.classList.remove('hidden');

  const endPt = tapePtB || (tapePtA && tapeHoverPt ? tapeHoverPt : null);
  tapePinA.visible = Boolean(tapePtA);
  if (tapePtA) tapePinA.position.copy(tapePtA);

  tapePinB.visible = Boolean(endPt);
  if (endPt) tapePinB.position.copy(endPt);

  if (tapePtA && endPt) {
    const dist = tapePtA.distanceTo(endPt);
    if (dist > 0.01) {
      const mid = tapePtA.clone().add(endPt).multiplyScalar(0.5);
      const dir = endPt.clone().sub(tapePtA).normalize();
      tapeBeamMesh.position.copy(mid);
      tapeBeamMesh.scale.set(1, dist, 1);
      tapeBeamMesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      tapeBeamMesh.visible = true;

      setTapeSpriteText(`${dist.toFixed(2)} m`);
      tapeSprite.position.set(mid.x, mid.y + 0.16, mid.z);
      tapeSprite.visible = true;
    } else {
      tapeBeamMesh.visible = false;
      tapeSprite.visible = false;
    }
    const dx = Math.abs(endPt.x - tapePtA.x);
    const dy = Math.abs(endPt.y - tapePtA.y);
    const dz = Math.abs(endPt.z - tapePtA.z);
    if (tapePtB) {
      tapePillEl.textContent = `Measured: ${dist.toFixed(2)} m (ΔX ${dx.toFixed(2)} · ΔZ ${dz.toFixed(2)}${dy > 0.04 ? ` · ΔY ${dy.toFixed(2)}` : ''}) — Click for new`;
    } else {
      tapePillEl.textContent = `Tape: ${dist.toFixed(2)} m — Click point 2`;
    }
  } else {
    tapeBeamMesh.visible = false;
    tapeSprite.visible = false;
    tapePillEl.textContent = tapePtA ? 'Tape: Click point 2' : 'Tape: Click point 1 (drag to look)';
  }
}

function isTapeIgnoredObject(obj) {
  let cur = obj;
  while (cur) {
    if (cur === tapeGroup || cur === apartment.scaleGrid || cur === apartment.measurementsGroup) return true;
    cur = cur.parent;
  }
  return false;
}

function raycastTapeSurface(clientX, clientY) {
  const locked = document.pointerLockElement === canvas || controller.mouseLookActive;
  if (locked) {
    tapeNdc.set(0, 0);
  } else {
    const rect = canvas.getBoundingClientRect();
    tapeNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    tapeNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  }
  tapeRaycaster.setFromCamera(tapeNdc, camera);
  const hits = tapeRaycaster.intersectObjects([apartment.root, furnitureManager.group], true);
  for (const h of hits) {
    if (!h.object?.isMesh || isTapeIgnoredObject(h.object)) continue;
    return h.point.clone();
  }
  return null;
}

function toggleTapeMeasure(forceState = null) {
  const next = forceState === null ? !tapeMeasureActive : Boolean(forceState);
  tapeMeasureActive = next;
  if (!next) {
    tapePtA = null;
    tapePtB = null;
    tapeHoverPt = null;
  }
  document.body.classList.toggle('tape-mode', next);
  btnTape.classList.toggle('active', next);
  btnTape.textContent = next ? 'Tape: On' : 'Tape Measure';
  btnPlannerTape.classList.toggle('active', next);
  btnPlannerTape.textContent = next ? 'Tape: On' : 'Tape Measure';
  planner.setTapeMode(next);
  updateTape3DVisuals();
}
btnTape.addEventListener('click', () => toggleTapeMeasure());

function togglePaintings() {
  apartment.paintingsGroup.visible = !apartment.paintingsGroup.visible;
  btnPaintings.classList.toggle('active', apartment.paintingsGroup.visible);
  btnPaintings.textContent = apartment.paintingsGroup.visible ? 'Paintings: On' : 'Paintings: Off';
}
btnPaintings.addEventListener('click', togglePaintings);

function toggleCurtains() {
  apartment.curtainsGroup.visible = !apartment.curtainsGroup.visible;
  btnCurtains.classList.toggle('active', apartment.curtainsGroup.visible);
  btnCurtains.textContent = apartment.curtainsGroup.visible ? 'Curtains: On' : 'Curtains: Off';
}
btnCurtains.addEventListener('click', toggleCurtains);

btnArrowMode.addEventListener('click', () => controller.toggleArrowMode());

function toggleMinimap() {
  minimapUserToggled = true;
  const hidden = minimapPanel.classList.toggle('hidden');
  btnMinimap.classList.toggle('active', !hidden);
  btnCompactMap.classList.toggle('active', !hidden);
}
btnMinimap.addEventListener('click', toggleMinimap);

btnReset.addEventListener('click', () => {
  autoTour.stop();
  if (aerialView && aerialView.active) {
    if (aerialView.getActivePreset() === 'topdown') aerialView.snapTopDown();
    else aerialView.snapDollhouse();
    return;
  }
  controller.resetToEntrance();
});

function setCleanView(clean) {
  const on = Boolean(clean);
  document.body.classList.toggle('clean-view', on);
  btnHideHud.classList.toggle('active', on);
  btnShowHud.classList.toggle('hidden', !on);
}

function toggleCleanView() {
  setCleanView(!document.body.classList.contains('clean-view'));
}

btnHideHud.addEventListener('click', () => setCleanView(true));
btnShowHud.addEventListener('click', () => setCleanView(false));

canvas.addEventListener('mousedown', (e) => {
  if (autoTour.active) autoTour.stop();
  if (document.body.classList.contains('hud-menu-open')) setHudMenuOpen(false);
  if (tapeMeasureActive && !planner.isOpen && e.button === 0) {
    tapeClickStart = { x: e.clientX, y: e.clientY };
  } else {
    tapeClickStart = null;
  }
});
canvas.addEventListener('mousemove', (e) => {
  if (!tapeMeasureActive || planner.isOpen || !tapePtA || tapePtB || controller.isDragging) return;
  const pt = raycastTapeSurface(e.clientX, e.clientY);
  if (pt) {
    tapeHoverPt = pt;
    updateTape3DVisuals();
  }
});
canvas.addEventListener('mouseup', (e) => {
  if (!tapeMeasureActive || planner.isOpen || e.button !== 0 || !tapeClickStart) return;
  const moved = Math.hypot(e.clientX - tapeClickStart.x, e.clientY - tapeClickStart.y);
  tapeClickStart = null;
  if (moved > 5) return;
  const pt = raycastTapeSurface(e.clientX, e.clientY);
  if (!pt) return;
  if (!tapePtA || (tapePtA && tapePtB)) {
    tapePtA = pt;
    tapePtB = null;
    tapeHoverPt = pt;
  } else {
    tapePtB = pt;
    tapeHoverPt = null;
  }
  updateTape3DVisuals();
});
canvas.addEventListener(
  'touchstart',
  () => {
    if (autoTour.active) autoTour.stop();
    if (document.body.classList.contains('hud-menu-open')) setHudMenuOpen(false);
  },
  { passive: true }
);

window.addEventListener('keydown', (e) => {
  if (document.activeElement?.tagName === 'INPUT') return;
  if (e.code === 'KeyC') {
    e.preventDefault();
    shoppingList.toggle();
    return;
  }
  if (e.code === 'Escape' && shoppingList.isOpen) {
    shoppingList.close();
    return;
  }
  if (e.code === 'KeyI') {
    e.preventDefault();
    toggleMeasurements();
    return;
  }
  if (e.code === 'KeyY') {
    e.preventDefault();
    toggleTapeMeasure();
    return;
  }
  if (e.code === 'Escape' && tapeMeasureActive) {
    toggleTapeMeasure(false);
    return;
  }
  if (e.code === 'KeyF') {
    e.preventDefault();
    togglePlanner();
    return;
  }
  if (planner.isOpen) return;
  if (e.code === 'KeyQ') {
    e.preventDefault();
    toggleAerialMode();
    return;
  }
  if (e.code === 'KeyZ') {
    toggleCleanView();
    return;
  }
  if (e.code === 'Escape' && document.body.classList.contains('clean-view')) {
    setCleanView(false);
    return;
  }
  if (e.code === 'Escape' && aerialView && aerialView.active) {
    setAerialMode(false);
    return;
  }
  if (e.code === 'KeyT') {
    autoTour.toggle();
    return;
  }
  if (autoTour.active && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyX'].includes(e.code)) {
    autoTour.stop();
  }
  if (e.code === 'Escape' && autoTour.active) {
    autoTour.stop();
    return;
  }
  if (e.code === 'Escape' && controller.mouseLookActive) {
    deactivateMouseLook();
    return;
  }
  if (e.code === 'KeyG') toggleGrid();
  if (e.code === 'KeyK') togglePaintings();
  if (e.code === 'KeyO') toggleCurtains();
  if (e.code === 'KeyV') soundEngine.toggle();
  if (e.code === 'KeyN') {
    const order = ['day', 'evening', 'night'];
    const next = order[(order.indexOf(currentLightingMode) + 1) % order.length];
    setLightingMode(next);
  }
  if (e.code === 'KeyH') toggleAllLamps();
  if (e.code === 'KeyP') togglePeople();
  if (e.code === 'KeyB') toggleDogs();
  if (e.code === 'KeyU') toggleToddlers();
  if (e.code === 'KeyM') toggleMinimap();
  if (e.code === 'KeyR') {
    autoTour.stop();
    if (aerialView && aerialView.active) {
      if (aerialView.getActivePreset() === 'topdown') aerialView.snapTopDown();
      else aerialView.snapDollhouse();
    } else {
      controller.resetToEntrance();
    }
  }
  if (e.code === 'KeyL') {
    autoTour.stop();
    togglePointerLock();
  }
});

const onViewportResize = () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  updateResponsiveLayout();
  if (planner.isOpen) {
    planner.resizeCanvas();
    planner.fitView();
    planner.render();
  }
};
window.addEventListener('resize', onViewportResize);
window.addEventListener('orientationchange', () => setTimeout(onViewportResize, 80));

// --- Main Loop ---
let prevTime = performance.now();
let lastRoomId = '';
let minimapAccum = 0;

// Reusable scratch buffers to minimize per-frame GC pressure
const actorCollidersBuf = [];
const blockersBuf = [];
const residentMarkersBuf = [];
const dogMarkersBuf = [];
const toddlerMarkersBuf = [];

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(Math.max((now - prevTime) / 1000, 0), 0.05);
  prevTime = now;

  if (planner.isOpen) {
    soundEngine.updateVacuumHum(vacuumAgent.pos.x, vacuumAgent.pos.z, false, false);
    return;
  }

  const inAerial = Boolean(aerialView && aerialView.active);

  actorCollidersBuf.length = 0;
  for (const r of residents) {
    if (r.enabled) actorCollidersBuf.push({ x: r.pos.x, z: r.pos.z, radius: 0.28 });
  }
  for (const d of dogs) {
    if (d.enabled && d.pos.y < 0.25) actorCollidersBuf.push({ x: d.pos.x, z: d.pos.z, radius: 0.24 });
  }
  for (const t of toddlers) {
    if (t.enabled) actorCollidersBuf.push({ x: t.pos.x, z: t.pos.z, radius: 0.22 });
  }
  controller.setActorColliders(actorCollidersBuf);
  if (inAerial) {
    aerialView.update(dt);
    controller.updateDoorsAndCabinets(dt);
  } else {
    controller.update(dt);
  }

  tvPlayer.update(dt);
  for (const light of furnitureManager.tvLights) {
    light.color.copy(tvPlayer.screenColor);
    light.intensity = tvPlayer.isOn ? currentTvLightInt : 0;
  }
  autoTour.update(dt);

  blockersBuf.length = 0;
  if (!inAerial) {
    blockersBuf.push({ ref: null, x: camera.position.x, z: camera.position.z, radius: 0.22 });
  }
  for (const r of residents) {
    if (r.enabled) blockersBuf.push({ ref: r, x: r.pos.x, z: r.pos.z, radius: 0.28 });
  }
  for (const d of dogs) {
    if (d.enabled && d.pos.y < 0.25) blockersBuf.push({ ref: d, x: d.pos.x, z: d.pos.z, radius: 0.24 });
  }
  for (const t of toddlers) {
    if (t.enabled) blockersBuf.push({ ref: t, x: t.pos.x, z: t.pos.z, radius: 0.22 });
  }
  if (vacuumAgent.enabled && !['charging', 'emptying', 'docking'].includes(vacuumAgent.state)) {
    blockersBuf.push({ ref: vacuumAgent, x: vacuumAgent.pos.x, z: vacuumAgent.pos.z, radius: 0.20 });
  }

  const avoidCtx = {
    blockers: blockersBuf,
    wallColliders: apartment.wallColliders,
    boxColliders: apartment.boxColliders,
    interactiveDoors: apartment.interactiveDoors,
    obbColliders: furnitureManager.obbColliders,
  };

  for (const r of residents) r.update(dt, camera.position, avoidCtx, dogs);
  for (const d of dogs) d.update(dt, camera.position, avoidCtx);
  for (const t of toddlers) t.update(dt, camera.position, avoidCtx, dogs);
  vacuumAgent.update(dt, avoidCtx);
  soundEngine.updateVacuumHum(
    vacuumAgent.pos.x,
    vacuumAgent.pos.z,
    vacuumAgent.isRunningAudio(),
    vacuumAgent.isEmptyingAudio()
  );
  tryStartConversations(residents, apartment.interactiveDoors);
  tryStartToasts(residents);

  // Solid collision resolution: Person<->Person, Dog<->Dog, Toddler<->All, Actor<->Walls/Furniture/Player
  resolveAllActorCollisions(
    residents,
    dogs,
    apartment.wallColliders,
    apartment.boxColliders,
    furnitureManager.obbColliders,
    apartment.interactiveDoors,
    inAerial ? null : camera.position,
    toddlers
  );

  const playerMapX = inAerial ? aerialSavedWalkState.x : camera.position.x;
  const playerMapZ = inAerial ? aerialSavedWalkState.z : camera.position.z;
  const playerMapYaw = inAerial ? aerialSavedWalkState.yaw : controller.yaw;
  const room = getRoomAt(playerMapX, playerMapZ);
  const roomId = inAerial ? `aerial:${aerialView.getActivePreset()}` : (room ? room.id : 'outside');
  const roomChanged = roomId !== lastRoomId;
  if (roomChanged) {
    lastRoomId = roomId;
    if (inAerial) {
      updateAerialPresetButtons(aerialView.getActivePreset());
    } else {
      updateRoomBadge(room);
    }
  }

  minimapAccum += dt;
  if (
    !minimapPanel.classList.contains('hidden') &&
    !document.body.classList.contains('clean-view') &&
    (roomChanged || minimapAccum >= 0.042)
  ) {
    minimapAccum = 0;
    residentMarkersBuf.length = 0;
    for (const r of residents) {
      const m = r.getMapMarker();
      if (m) residentMarkersBuf.push(m);
    }
    dogMarkersBuf.length = 0;
    for (const d of dogs) {
      const m = d.getMapMarker();
      if (m) dogMarkersBuf.push(m);
    }
    toddlerMarkersBuf.length = 0;
    for (const t of toddlers) {
      const m = t.getMapMarker();
      if (m) toddlerMarkersBuf.push(m);
    }
    minimap.render(
      playerMapX,
      playerMapZ,
      playerMapYaw,
      inAerial ? null : (room ? room.id : null),
      furnitureManager.items,
      apartment.interactiveDoors,
      residentMarkersBuf,
      dogMarkersBuf,
      toddlerMarkersBuf,
      vacuumAgent.getMapMarker()
    );
  }

  renderer.render(scene, camera);
}

requestAnimationFrame(animate);
