import * as THREE from 'three';
import { getFloorElevation } from './floorplan.js';
import { collectFurnitureSeats, createFurnitureMesh, getCatalogItem, populateCoatRackCoats } from './mioCatalog.js';

const STORAGE_KEY = 'apartment_mio_furniture_v11';
const PREV_V3_STORAGE_KEY = 'apartment_mio_furniture_v3';
const PREV_163_STORAGE_KEY = 'apartment_mio_furniture_v2';
const LEGACY_STORAGE_KEY = 'apartment_mio_furniture_v1';
const SCALE_FROM_163 = 0.99385;
const LEGACY_SCALE = 1.294;

// Default apartment furniture layout fitted cleanly to the 161 m² floorplan
export const STARTER_LAYOUT = [
  // VARDAGSRUM / ALLRUM (West) — Lounge area (Nevada 3-seat divan, wall TV, rug, lamps & plants)
  { catalogId: 'braid-rug-250', x: 3.35, z: -2.55, rotationDeg: 90, finishIndex: 0 },
  { catalogId: 'nevada-divan-right', x: 3.15, z: -3.82, rotationDeg: 0, finishIndex: 1 },
  { catalogId: 'bianca-coffee-round', x: 3.50, z: -2.18, rotationDeg: 0, finishIndex: 0 },
  { catalogId: 'tino-tv', x: 3.62, z: -0.24, rotationDeg: 180, finishIndex: 0 },
  { catalogId: 'tv-65-wall', x: 3.62, z: -0.07, rotationDeg: 180, finishIndex: 0 },
  { catalogId: 'ikea-skaftet-arc', x: 1.38, z: -4.65, rotationDeg: -35, finishIndex: 0, isOn: true },
  { catalogId: 'mio-atelier-pendant', x: 3.35, z: -2.45, rotationDeg: 0, finishIndex: 0, isOn: true },
  { catalogId: 'ikea-fado-table', x: 0.65, z: -3.15, rotationDeg: 0, finishIndex: 0, isOn: true },
  { catalogId: 'pot-olive', x: 0.58, z: -0.58, rotationDeg: 0, finishIndex: 0 },
  { catalogId: 'fejka-monstera-ikea', x: 0.62, z: -5.05, rotationDeg: 0, finishIndex: 0 },

  // VARDAGSRUM / ALLRUM (East, paneled walls) — Gothenburg sekelskifte salon ensemble: Smoked Walnut 240×105 pedestal dining table, 8 upholstered Lindholm salon chairs, Heritage bordered wool carpet, chandelier, sideboard, reading corner, lamp & plant
  { catalogId: 'salong-heritage-rug', x: 10.30, z: -3.40, rotationDeg: 0, finishIndex: 0, customW: 2.90, customD: 4.10 },
  { catalogId: 'lindholm-dining-240', x: 10.30, z: -3.40, rotationDeg: 90, finishIndex: 0 },
  { catalogId: 'lindholm-salon-chair', x: 9.50, z: -4.16, rotationDeg: -90, finishIndex: 0 },
  { catalogId: 'lindholm-salon-chair', x: 9.50, z: -3.40, rotationDeg: -90, finishIndex: 0 },
  { catalogId: 'lindholm-salon-chair', x: 9.50, z: -2.64, rotationDeg: -90, finishIndex: 0 },
  { catalogId: 'lindholm-salon-chair', x: 11.10, z: -4.16, rotationDeg: 90, finishIndex: 0 },
  { catalogId: 'lindholm-salon-chair', x: 11.10, z: -3.40, rotationDeg: 90, finishIndex: 0 },
  { catalogId: 'lindholm-salon-chair', x: 11.10, z: -2.64, rotationDeg: 90, finishIndex: 0 },
  { catalogId: 'lindholm-salon-chair', x: 10.30, z: -4.92, rotationDeg: 0, finishIndex: 0 },
  { catalogId: 'lindholm-salon-chair', x: 10.30, z: -1.88, rotationDeg: 180, finishIndex: 0 },
  { catalogId: 'mio-chloe-pendant', x: 10.30, z: -3.40, rotationDeg: 0, finishIndex: 0, isOn: true },
  { catalogId: 'timeout-chair', x: 11.72, z: -6.55, rotationDeg: 50, finishIndex: 0 },
  { catalogId: 'wilma-sideboard', x: 10.30, z: -0.24, rotationDeg: 180, finishIndex: 0 },
  { catalogId: 'mio-vega-table', x: 9.77, z: -0.24, rotationDeg: 0, finishIndex: 0, isOn: true },
  { catalogId: 'pot-ficus', x: 12.30, z: -0.50, rotationDeg: 0, finishIndex: 0 },

  // KÖK — Smaller dining table for 4 persons with matching IKEA EKEDALEN chairs, pendant lamp & plant
  { catalogId: 'wilma-table-145', x: 1.55, z: -7.15, rotationDeg: 0, finishIndex: 0 },
  { catalogId: 'ekedalen-chair-ikea', x: 1.15, z: -7.83, rotationDeg: 0, finishIndex: 0 },
  { catalogId: 'ekedalen-chair-ikea', x: 1.95, z: -7.83, rotationDeg: 0, finishIndex: 0 },
  { catalogId: 'ekedalen-chair-ikea', x: 1.15, z: -6.47, rotationDeg: 180, finishIndex: 0 },
  { catalogId: 'ekedalen-chair-ikea', x: 1.95, z: -6.47, rotationDeg: 180, finishIndex: 0 },
  { catalogId: 'ikea-skurup-pendant', x: 1.55, z: -7.15, rotationDeg: 0, finishIndex: 0, isOn: true },
  { catalogId: 'fejka-monstera-ikea', x: 0.52, z: -6.22, rotationDeg: 0, finishIndex: 0 },

  // HALL — Classic coat hanger & hat shelf along North hallway wall
  { catalogId: 'classic-coat-shelf', x: 9.25, z: -9.04, rotationDeg: 0, finishIndex: 0 },

  // SOVRUM (West, large bedroom) — Twin/double bed with head against right side wall, rug, dresser, lamps & plant
  { catalogId: 'sandhamn-bed-160', x: 15.50, z: -4.40, rotationDeg: 90, finishIndex: 0 },
  { catalogId: 'olivia-rug-round', x: 15.05, z: -4.40, rotationDeg: 0, finishIndex: 0 },
  { catalogId: 'malm-dresser-ikea', x: 13.30, z: -4.45, rotationDeg: 90, finishIndex: 1 },
  { catalogId: 'mio-grace-floor', x: 16.20, z: -5.95, rotationDeg: 0, finishIndex: 0, isOn: true },
  { catalogId: 'ikea-vindkast-pendant', x: 15.10, z: -4.60, rotationDeg: 0, finishIndex: 0, isOn: true },
  { catalogId: 'pot-olive', x: 13.45, z: -5.95, rotationDeg: 0, finishIndex: 0 },

  // SOVRUM (East, small bedroom) — Home office with desk, chair, bookshelf, rug, desk lamp, pendant & plant
  { catalogId: 'alex-desk-ikea', x: 17.88, z: -5.85, rotationDeg: 180, finishIndex: 1 },
  { catalogId: 'odger-chair-ikea', x: 17.88, z: -5.18, rotationDeg: 180, finishIndex: 0 },
  { catalogId: 'kallax-4x4-ikea', x: 16.90, z: -4.65, rotationDeg: 90, finishIndex: 1 },
  { catalogId: 'olivia-rug-round', x: 17.82, z: -4.95, rotationDeg: 0, finishIndex: 1, customW: 1.50, customD: 1.50 },
  { catalogId: 'ikea-tarnaby-lamp', x: 18.38, z: -5.85, rotationDeg: 0, finishIndex: 0, isOn: true },
  { catalogId: 'ikea-vindkast-pendant', x: 17.84, z: -4.77, rotationDeg: 0, finishIndex: 0, isOn: true },
  { catalogId: 'fejka-monstera-ikea', x: 18.62, z: -3.65, rotationDeg: 0, finishIndex: 0 },
];

export class FurnitureManager {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = 'MioFurnitureGroup';
    this.scene.add(this.group);

    this.items = [];
    this.obbColliders = [];
    this.tvLights = [];
    this.lampLights = [];
    this.lampRigs = new Map();
    this.coatRackGroups = [];
    this.coatCount = 1;
    this.cachedSeats = [];
    this.tvPlayer = null;
    this.nextUid = 1;
    this.onChange = null;

    this.loadFromStorage();
  }

  setTvPlayer(tvPlayer) {
    this.tvPlayer = tvPlayer;
    this.rebuild3D();
  }

  makeUid() {
    return `mio-${this.nextUid++}-${Date.now().toString(36)}`;
  }

  addItem(catalogId, x, z, rotationDeg = 0, finishIndex = 0, customW = null, customD = null, isOn = true) {
    const spec = getCatalogItem(catalogId);
    if (!spec) return null;
    const item = {
      uid: this.makeUid(),
      catalogId,
      x,
      z,
      rotationDeg,
      finishIndex,
      customW: customW || null,
      customD: customD || null,
      isOn: spec.isLamp ? isOn !== false : undefined,
    };
    this.items.push(item);
    this.sync();
    return item;
  }

  updateItem(uid, patch) {
    const item = this.items.find((i) => i.uid === uid);
    if (!item) return null;
    const keys = Object.keys(patch || {});
    const isLampOnly = keys.length === 1 && keys[0] === 'isOn';
    Object.assign(item, patch);
    if (isLampOnly && this.lampRigs.has(uid)) {
      this.applyLampRigState(uid, item.isOn !== false);
      this.saveToStorage();
      if (this.onChange) this.onChange(this.items);
      return item;
    }
    this.sync();
    return item;
  }

  removeItem(uid) {
    const idx = this.items.findIndex((i) => i.uid === uid);
    if (idx === -1) return false;
    this.items.splice(idx, 1);
    this.sync();
    return true;
  }

  duplicateItem(uid) {
    const src = this.items.find((i) => i.uid === uid);
    if (!src) return null;
    return this.addItem(
      src.catalogId,
      src.x + 0.35,
      src.z + 0.35,
      src.rotationDeg,
      src.finishIndex,
      src.customW,
      src.customD,
      src.isOn
    );
  }

  applyLampRigState(uid, on) {
    const rig = this.lampRigs.get(uid);
    if (!rig) return;
    for (const l of rig.lights) {
      l.visible = on;
      l.intensity = on ? (l.userData.baseIntensity || 3.0) : 0;
    }
    for (const m of rig.mats) {
      m.emissiveIntensity = on ? m.userData.lampEmissiveOn : 0;
      if (m.userData.lampOnHex) {
        m.color.set(on ? m.userData.lampOnHex : m.userData.lampOffHex);
      }
    }
  }

  setAllLampsOn(on) {
    let changed = false;
    const targetOn = Boolean(on);
    for (const item of this.items) {
      const spec = getCatalogItem(item.catalogId);
      if (!spec?.isLamp) continue;
      if ((item.isOn !== false) !== targetOn) {
        item.isOn = targetOn;
        this.applyLampRigState(item.uid, targetOn);
        changed = true;
      }
    }
    if (changed) {
      this.saveToStorage();
      if (this.onChange) this.onChange(this.items);
    }
    return changed;
  }

  clearAll() {
    this.items = [];
    this.sync();
  }

  loadStarterLayout() {
    this.items = STARTER_LAYOUT.map((entry) => ({
      uid: this.makeUid(),
      customW: null,
      customD: null,
      ...entry,
    }));
    this.sync();
  }

  sync() {
    this.rebuild3D();
    this.saveToStorage();
    if (this.onChange) this.onChange(this.items);
  }

  rebuild3D() {
    while (this.group.children.length > 0) {
      this.group.remove(this.group.children[0]);
    }
    this.obbColliders = [];
    this.tvLights = [];
    this.lampLights = [];
    this.lampRigs.clear();
    this.coatRackGroups = [];
    this.cachedSeats = collectFurnitureSeats(this.items);

    for (const item of this.items) {
      const spec = getCatalogItem(item.catalogId);
      if (!spec) continue;

      const w = item.customW || spec.w;
      const d = item.customD || spec.d;
      const lampOn = item.isOn !== false;
      const mesh = createFurnitureMesh(spec, item.finishIndex, w, d, {
        tvTexture: spec.modelType === 'wall_tv' ? this.tvPlayer?.texture || null : null,
        lampOn,
        coatCount: this.coatCount,
      });

      // Elevate furniture to local room floor height (e.g. +4 cm in KÖK) and surface-mounted lamps onto tables
      let baseY = getFloorElevation(item.x, item.z);
      if (spec.surfaceMounted) {
        for (const other of this.items) {
          if (other === item) continue;
          const oSpec = getCatalogItem(other.catalogId);
          if (!oSpec || oSpec.walkable || oSpec.isLamp || oSpec.modelType === 'bed') continue;
          if (
            !oSpec.modelType.includes('table') &&
            !oSpec.modelType.includes('coffee') &&
            !oSpec.modelType.includes('desk') &&
            oSpec.modelType !== 'sideboard' &&
            oSpec.modelType !== 'tv_bench' &&
            oSpec.modelType !== 'dresser' &&
            oSpec.modelType !== 'dining_group_6'
          ) {
            continue;
          }
          const ow = other.customW || oSpec.w;
          const od = other.customD || oSpec.d;
          const orad = (other.rotationDeg * Math.PI) / 180;
          const dx = item.x - other.x;
          const dz = item.z - other.z;
          const lx = dx * Math.cos(orad) + dz * Math.sin(orad);
          const lz = -dx * Math.sin(orad) + dz * Math.cos(orad);
          if (Math.abs(lx) <= ow / 2 + 0.04 && Math.abs(lz) <= od / 2 + 0.04) {
            baseY = Math.max(baseY, getFloorElevation(other.x, other.z) + oSpec.h);
          }
        }
      }

      mesh.position.set(item.x, baseY, item.z);
      const angleRad = (item.rotationDeg * Math.PI) / 180;
      mesh.rotation.y = -angleRad;
      this.group.add(mesh);
      const lampLightsLocal = [];
      const lampMatsLocal = new Set();
      mesh.traverse((ch) => {
        if (ch.userData?.isTvLight) this.tvLights.push(ch);
        if (ch.userData?.isLampLight) {
          this.lampLights.push(ch);
          lampLightsLocal.push(ch);
        }
        if (ch.isMesh && ch.material?.userData?.isLampMat) {
          lampMatsLocal.add(ch.material);
        }
        if (ch.userData?.isCoatRackCoats) {
          this.coatRackGroups.push(ch);
        }
      });
      if (spec.isLamp) {
        this.lampRigs.set(item.uid, { lights: lampLightsLocal, mats: [...lampMatsLocal] });
      }

      if (!spec.walkable) {
        if (spec.modelType === 'divan' || spec.modelType === 'divan_right') {
          const mainD = 0.92;
          const divanW = 0.96;
          const cos = Math.cos(angleRad);
          const sin = Math.sin(angleRad);
          const toW = (lx, lz) => ({
            cx: item.x + lx * cos - lz * sin,
            cz: item.z + lx * sin + lz * cos,
          });
          const backCtr = toW(0, -d / 2 + mainD / 2);
          this.obbColliders.push({
            cx: backCtr.cx,
            cz: backCtr.cz,
            halfW: w / 2,
            halfD: mainD / 2,
            angleRad,
            round: false,
          });
          const onNegX = spec.modelType === 'divan_right';
          const legCtr = toW(onNegX ? -w / 2 + divanW / 2 : w / 2 - divanW / 2, mainD / 2);
          this.obbColliders.push({
            cx: legCtr.cx,
            cz: legCtr.cz,
            halfW: divanW / 2,
            halfD: (d - mainD) / 2,
            angleRad,
            round: false,
          });
        } else {
          this.obbColliders.push({
            cx: item.x,
            cz: item.z,
            halfW: w / 2,
            halfD: d / 2,
            angleRad,
            round: spec.shape === 'round',
          });
        }
      }
    }
  }

  serializeItems() {
    return this.items.map(({ catalogId, x, z, rotationDeg, finishIndex, customW, customD, isOn }) => {
      const out = {
        catalogId,
        x: Number(x.toFixed(3)),
        z: Number(z.toFixed(3)),
        rotationDeg: Math.round(rotationDeg),
        finishIndex,
      };
      if (customW) out.customW = Number(customW.toFixed(2));
      if (customD) out.customD = Number(customD.toFixed(2));
      if (typeof isOn === 'boolean') out.isOn = isOn;
      return out;
    });
  }

  hydrateItems(list) {
    return list
      .filter((entry) => entry && getCatalogItem(entry.catalogId))
      .map((entry) => {
        const spec = getCatalogItem(entry.catalogId);
        return {
          uid: this.makeUid(),
          catalogId: entry.catalogId,
          x: Number(entry.x) || 0,
          z: Number(entry.z) || 0,
          rotationDeg: Number(entry.rotationDeg) || 0,
          finishIndex: Number(entry.finishIndex) || 0,
          customW: entry.customW ? Number(entry.customW) : null,
          customD: entry.customD ? Number(entry.customD) : null,
          isOn: spec.isLamp ? entry.isOn !== false : undefined,
        };
      });
  }

  saveToStorage() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.serializeItems()));
    } catch {
      // Ignore storage quota errors
    }
  }

  setCoatCount(count) {
    const next = Math.max(0, Math.round(count || 0));
    if (next === this.coatCount) return;
    this.coatCount = next;
    for (const cg of this.coatRackGroups) {
      populateCoatRackCoats(cg, next, cg.userData?.w || 1.10, cg.userData?.mountY || 1.70);
    }
  }

  loadFromStorage() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        // First startup on v11: load default furniture layout cleanly
        this.items = STARTER_LAYOUT.map((entry) => ({
          uid: this.makeUid(),
          customW: null,
          customD: null,
          ...entry,
        }));
        this.saveToStorage();
        this.rebuild3D();
        return;
      }
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        this.items = this.hydrateItems(parsed);
      }
    } catch {
      this.items = [];
    }
    this.rebuild3D();
  }

  exportJSON() {
    return JSON.stringify({ version: 3, apartment: 'Plan 1:100 (161 m2)', items: this.serializeItems() }, null, 2);
  }

  importJSON(jsonText) {
    const data = JSON.parse(jsonText);
    const list = Array.isArray(data) ? data : data?.items;
    if (!Array.isArray(list)) throw new Error('Invalid layout JSON');
    this.items = this.hydrateItems(list);
    this.sync();
  }
}
