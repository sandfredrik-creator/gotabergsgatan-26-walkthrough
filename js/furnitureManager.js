import * as THREE from 'three';
import { createFurnitureMesh, getCatalogItem } from './mioCatalog.js';

const STORAGE_KEY = 'apartment_mio_furniture_v3';
const PREV_163_STORAGE_KEY = 'apartment_mio_furniture_v2';
const LEGACY_STORAGE_KEY = 'apartment_mio_furniture_v1';
const SCALE_FROM_163 = 0.99385;
const LEGACY_SCALE = 1.294;

// Tasteful Mio starter layout fitted cleanly to the 161 m² floorplan (with angled SE open fireplace!)
export const STARTER_LAYOUT = [
  // VARDAGSRUM / ALLRUM (West) — Lounge area (45° corner stove in SE, Nevada right-divan facing TV)
  { catalogId: 'braid-rug-250', x: 3.12, z: -2.53, rotationDeg: 90, finishIndex: 0 },
  { catalogId: 'nevada-divan-right', x: 3.02, z: -3.82, rotationDeg: 0, finishIndex: 1 },
  { catalogId: 'bianca-coffee-round', x: 3.32, z: -2.23, rotationDeg: 0, finishIndex: 0 },
  { catalogId: 'timeout-chair', x: 5.40, z: -2.53, rotationDeg: -130, finishIndex: 0 },
  { catalogId: 'tino-tv', x: 3.62, z: -0.24, rotationDeg: 180, finishIndex: 0 },
  { catalogId: 'tv-65-wall', x: 3.62, z: -0.07, rotationDeg: 180, finishIndex: 0 },
  { catalogId: 'pot-olive', x: 0.55, z: -0.55, rotationDeg: 0, finishIndex: 0 },

  // VARDAGSRUM / ALLRUM (East) — Grand Dining Room
  { catalogId: 'fermo-rug-160', x: 10.38, z: -3.18, rotationDeg: 90, finishIndex: 0, customW: 2.60, customD: 3.40 },
  { catalogId: 'wilma-dining-6', x: 10.38, z: -3.18, rotationDeg: 0, finishIndex: 0 },
  { catalogId: 'wilma-sideboard', x: 10.38, z: -0.28, rotationDeg: 180, finishIndex: 0 },
  { catalogId: 'pot-ficus', x: 12.26, z: -0.52, rotationDeg: 0, finishIndex: 0 },

  // KÖK — Breakfast nook
  { catalogId: 'wilma-round-112', x: 1.74, z: -7.15, rotationDeg: 0, finishIndex: 0 },
  { catalogId: 'wilma-chair', x: 0.90, z: -7.15, rotationDeg: -90, finishIndex: 0 },
  { catalogId: 'wilma-chair', x: 2.58, z: -7.15, rotationDeg: 90, finishIndex: 0 },

  // SOVRUM (West) — Master Bedroom + Working Desk
  { catalogId: 'newyork-bed-180', x: 15.25, z: -5.44, rotationDeg: 0, finishIndex: 0 },
  { catalogId: 'olivia-rug-round', x: 15.25, z: -4.12, rotationDeg: 0, finishIndex: 0 },
  { catalogId: 'linne-desk-140', x: 13.42, z: -3.72, rotationDeg: 90, finishIndex: 0 },

  // SOVRUM (East) — Guest / Single Bedroom
  { catalogId: 'sense-bed-120', x: 17.82, z: -5.46, rotationDeg: 0, finishIndex: 0 },

  // IKEA & Mio Lighting (Ceiling Pendants & Standing Floor Lamps)
  { catalogId: 'mio-chloe-pendant', x: 10.38, z: -3.18, rotationDeg: 0, finishIndex: 0, isOn: true },
  { catalogId: 'ikea-skaftet-arc', x: 1.48, z: -4.85, rotationDeg: -35, finishIndex: 0, isOn: true },
  { catalogId: 'ikea-skurup-pendant', x: 3.10, z: -7.92, rotationDeg: 0, finishIndex: 0, isOn: true },
  { catalogId: 'mio-grace-floor', x: 16.05, z: -2.95, rotationDeg: 0, finishIndex: 0, isOn: true },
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
    Object.assign(item, patch);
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

  setAllLampsOn(on) {
    let changed = false;
    for (const item of this.items) {
      const spec = getCatalogItem(item.catalogId);
      if (!spec?.isLamp) continue;
      if ((item.isOn !== false) !== Boolean(on)) {
        item.isOn = Boolean(on);
        changed = true;
      }
    }
    if (changed) this.sync();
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

    for (const item of this.items) {
      const spec = getCatalogItem(item.catalogId);
      if (!spec) continue;

      const w = item.customW || spec.w;
      const d = item.customD || spec.d;
      const lampOn = item.isOn !== false;
      const mesh = createFurnitureMesh(spec, item.finishIndex, w, d, {
        tvTexture: spec.modelType === 'wall_tv' ? this.tvPlayer?.texture || null : null,
        lampOn,
      });

      // Elevate surface-mounted table lamps cleanly onto any table/desk/sideboard/dresser beneath them
      let baseY = 0;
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
            baseY = Math.max(baseY, oSpec.h);
          }
        }
      }

      mesh.position.set(item.x, baseY, item.z);
      const angleRad = (item.rotationDeg * Math.PI) / 180;
      mesh.rotation.y = -angleRad;
      this.group.add(mesh);
      mesh.traverse((ch) => {
        if (ch.userData?.isTvLight) this.tvLights.push(ch);
        if (ch.userData?.isLampLight) this.lampLights.push(ch);
      });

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

  loadFromStorage() {
    try {
      let raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const prev163 = localStorage.getItem(PREV_163_STORAGE_KEY);
        const legacyRaw = prev163 || localStorage.getItem(LEGACY_STORAGE_KEY);
        const factor = prev163 ? SCALE_FROM_163 : LEGACY_SCALE;
        if (legacyRaw) {
          const parsedLegacy = JSON.parse(legacyRaw);
          if (Array.isArray(parsedLegacy)) {
            this.items = this.hydrateItems(
              parsedLegacy.map((entry) => ({
                ...entry,
                x: (Number(entry.x) || 0) * factor,
                z: (Number(entry.z) || 0) * factor,
              }))
            );
            this.saveToStorage();
            this.rebuild3D();
            return;
          }
        }
        this.items = [];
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
