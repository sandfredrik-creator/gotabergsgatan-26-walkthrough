import {
  BALCONY,
  DOOR_JAMB_WIDTH,
  FIXTURES,
  GRID_STEP,
  ROOMS,
  WALLS,
  getBoundingBox,
  getRoomMeasurements,
} from './floorplan.js';
import { MIO_CATALOG, MIO_CATEGORIES, estimateItemPrice, formatPriceSek, getCatalogItem } from './mioCatalog.js';

export class Planner2D {
  constructor(options) {
    this.overlay = options.overlay;
    this.canvas = options.canvas;
    this.ctx = this.canvas.getContext('2d');
    this.furnitureManager = options.furnitureManager;
    this.onExitTo3D = options.onExitTo3D;
    this.getPlayerState = options.getPlayerState;
    this.onMovePlayer = options.onMovePlayer;
    this.onTapeUpdate = options.onTapeUpdate || null;

    this.catalogListEl = options.catalogListEl;
    this.categoryTabsEl = options.categoryTabsEl;
    this.searchInputEl = options.searchInputEl;
    this.inspectorEl = options.inspectorEl;
    this.snapBtnEl = options.snapBtnEl;
    this.itemCountEl = options.itemCountEl;

    this.isOpen = false;
    this.activeBrand = 'all';
    this.activeCategory = 'all';
    this.searchQuery = '';
    this.snapMode = 'wall'; // 'wall' | 'grid1m' | 'free'
    this.showGrid = true;
    this.showMeasurements = false;
    this.tapeMode = false;
    this.tapeA = null;
    this.tapeB = null;
    this.tapeHover = null;

    this.selectedUid = null;
    this.dragState = null; // { mode: 'move'|'rotate'|'pan', ... }
    this.dragCatalogPayload = null;
    this.hoverDropPos = null;

    this.bbox = getBoundingBox();
    this.zoom = 1;
    this.panX = 0;
    this.panY = 0;

    this.catalogFinishPrefs = {};
    this.wallSnapLines = this.extractWallSnapLines();

    this.buildCatalogUI();
    this.bindEvents();
  }

  extractWallSnapLines() {
    // Axis-aligned interior wall face lines for soft wall snapping
    const xLines = new Set();
    const zLines = new Set();
    for (const wall of WALLS) {
      const [x1, z1] = wall.p1;
      const [x2, z2] = wall.p2;
      const half = wall.thickness / 2;
      if (Math.abs(x1 - x2) < 0.02) {
        xLines.add(x1 - half);
        xLines.add(x1 + half);
      } else if (Math.abs(z1 - z2) < 0.02) {
        zLines.add(z1 - half);
        zLines.add(z1 + half);
      }
    }
    return { x: [...xLines], z: [...zLines] };
  }

  open() {
    this.isOpen = true;
    this.overlay.classList.remove('hidden');
    this.resizeCanvas();
    this.fitView();
    this.render();
    this.updateInspector();
  }

  close() {
    this.isOpen = false;
    this.overlay.classList.add('hidden');
    if (this.onExitTo3D) this.onExitTo3D();
  }

  resizeCanvas() {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(300, parent.clientWidth);
    const h = Math.max(240, parent.clientHeight);
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.dpr = dpr;
  }

  fitView() {
    const w = this.canvas.width / (this.dpr || 1);
    const h = this.canvas.height / (this.dpr || 1);
    const bw = this.bbox.maxX - this.bbox.minX;
    const bh = this.bbox.maxZ - this.bbox.minZ;
    const pad = 34;
    this.baseScale = Math.min((w - pad * 2) / bw, (h - pad * 2) / bh);
    this.zoom = 1;
    this.panX = (w - bw * this.baseScale) / 2;
    this.panY = (h - bh * this.baseScale) / 2;
  }

  getScale() {
    return (this.baseScale || 32) * this.zoom;
  }

  worldToScreen(wx, wz) {
    const s = this.getScale();
    return [
      this.panX + (wx - this.bbox.minX) * s,
      this.panY + (wz - this.bbox.minZ) * s,
    ];
  }

  screenToWorld(sx, sy) {
    const s = this.getScale();
    return [
      this.bbox.minX + (sx - this.panX) / s,
      this.bbox.minZ + (sy - this.panY) / s,
    ];
  }

  cycleSnapMode() {
    const order = ['wall', 'grid1m', 'free'];
    const next = order[(order.indexOf(this.snapMode) + 1) % order.length];
    this.snapMode = next;
    const labels = {
      wall: 'Snap: Wall + 10cm',
      grid1m: 'Snap: 1m Grid',
      free: 'Snap: Free',
    };
    if (this.snapBtnEl) this.snapBtnEl.textContent = labels[next];
    this.render();
  }

  setShowMeasurements(show) {
    this.showMeasurements = Boolean(show);
    this.render();
  }

  setTapeMode(enabled) {
    this.tapeMode = Boolean(enabled);
    if (!this.tapeMode) {
      this.tapeA = null;
      this.tapeB = null;
      this.tapeHover = null;
    }
    this.notifyTapeUpdate();
    this.render();
  }

  snapTapePoint(wx, wz) {
    let sx = Math.round(wx * 100) / 100;
    let sz = Math.round(wz * 100) / 100;
    if (this.snapMode !== 'free') {
      const snapDist = 0.08;
      for (const lx of this.wallSnapLines.x) {
        if (Math.abs(wx - lx) < snapDist) {
          sx = lx;
          break;
        }
      }
      for (const lz of this.wallSnapLines.z) {
        if (Math.abs(wz - lz) < snapDist) {
          sz = lz;
          break;
        }
      }
    }
    return { x: sx, z: sz };
  }

  notifyTapeUpdate() {
    if (!this.onTapeUpdate) return;
    if (!this.tapeMode) {
      this.onTapeUpdate(null);
      return;
    }
    const target = this.tapeB || (this.tapeA && this.tapeHover ? this.tapeHover : null);
    if (this.tapeA && target) {
      const dx = Math.abs(target.x - this.tapeA.x);
      const dz = Math.abs(target.z - this.tapeA.z);
      const dist = Math.hypot(dx, dz);
      this.onTapeUpdate({
        a: this.tapeA,
        b: this.tapeB,
        preview: !this.tapeB,
        dist,
        dx,
        dz,
      });
    } else {
      this.onTapeUpdate({ a: this.tapeA, b: null, preview: false, dist: 0, dx: 0, dz: 0 });
    }
  }

  getItemSize(item, spec) {
    return {
      w: item?.customW || spec.w,
      d: item?.customD || spec.d,
    };
  }

  snapWallMount(wx, wz, spec) {
    let bestDist = 0.58;
    let best = null;
    for (const wall of WALLS) {
      const [x1, z1] = wall.p1;
      const [x2, z2] = wall.p2;
      const vx = x2 - x1;
      const vz = z2 - z1;
      const lSq = vx * vx + vz * vz;
      if (lSq < 1e-6) continue;
      const t = Math.max(0, Math.min(1, ((wx - x1) * vx + (wz - z1) * vz) / lSq));
      const cx = x1 + t * vx;
      const cz = z1 + t * vz;
      const dx = wx - cx;
      const dz = wz - cz;
      const dist = Math.hypot(dx, dz);
      const half = wall.thickness / 2;
      if (dist < half + bestDist) {
        bestDist = dist - half;
        let nx = dx;
        let nz = dz;
        if (dist < 1e-4) {
          const len = Math.sqrt(lSq);
          nx = -vz / len;
          nz = vx / len;
        } else {
          nx /= dist;
          nz /= dist;
        }
        const offset = half + spec.d / 2 + 0.005;
        const deg = Math.round((Math.atan2(-nx, nz) * 180) / Math.PI);
        best = { x: cx + nx * offset, z: cz + nz * offset, rotationDeg: deg };
      }
    }
    return best;
  }

  snapPosition(wx, wz, spec, rotationDeg, customW = null, customD = null) {
    if (spec.wallMounted && this.snapMode !== 'free') {
      const mounted = this.snapWallMount(wx, wz, spec);
      if (mounted) return [mounted.x, mounted.z, mounted.rotationDeg];
    }

    if (this.snapMode === 'free') return [wx, wz, null];

    if (this.snapMode === 'grid1m') {
      return [
        Math.round(wx / GRID_STEP) * GRID_STEP,
        Math.round(wz / GRID_STEP) * GRID_STEP,
        null,
      ];
    }

    const w = customW || spec.w;
    const d = customD || spec.d;

    // 'wall' mode: 10 cm grid + magnetic snap of item outer edges to nearby wall faces
    let sx = Math.round(wx * 10) / 10;
    let sz = Math.round(wz * 10) / 10;

    const rad = (rotationDeg * Math.PI) / 180;
    const halfX = (Math.abs(w * Math.cos(rad)) + Math.abs(d * Math.sin(rad))) / 2;
    const halfZ = (Math.abs(w * Math.sin(rad)) + Math.abs(d * Math.cos(rad))) / 2;
    const snapDist = 0.14;

    for (const lineX of this.wallSnapLines.x) {
      if (Math.abs((wx - halfX) - lineX) < snapDist) {
        sx = lineX + halfX + 0.01;
        break;
      }
      if (Math.abs((wx + halfX) - lineX) < snapDist) {
        sx = lineX - halfX - 0.01;
        break;
      }
    }
    for (const lineZ of this.wallSnapLines.z) {
      if (Math.abs((wz - halfZ) - lineZ) < snapDist) {
        sz = lineZ + halfZ + 0.01;
        break;
      }
      if (Math.abs((wz + halfZ) - lineZ) < snapDist) {
        sz = lineZ - halfZ - 0.01;
        break;
      }
    }

    return [sx, sz, null];
  }

  buildCatalogUI() {
    this.categoryTabsEl.innerHTML = '';

    // Compact Brand filter row (All | Mio | IKEA)
    for (const [brandId, brandLabel] of [['all', 'All Brands'], ['Mio', 'Mio'], ['IKEA', 'IKEA']]) {
      const btn = document.createElement('button');
      btn.className = `cat-tab brand-tab${brandId === this.activeBrand ? ' active' : ''}`;
      btn.textContent = brandLabel;
      btn.addEventListener('click', () => {
        this.activeBrand = brandId;
        this.categoryTabsEl.querySelectorAll('.brand-tab').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.renderCatalogList();
      });
      this.categoryTabsEl.appendChild(btn);
    }

    const br = document.createElement('div');
    br.className = 'cat-tabs-break';
    this.categoryTabsEl.appendChild(br);

    for (const cat of MIO_CATEGORIES) {
      const btn = document.createElement('button');
      btn.className = `cat-tab cat-only-tab${cat.id === this.activeCategory ? ' active' : ''}`;
      btn.textContent = cat.label;
      btn.addEventListener('click', () => {
        this.activeCategory = cat.id;
        this.categoryTabsEl.querySelectorAll('.cat-only-tab').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.renderCatalogList();
      });
      this.categoryTabsEl.appendChild(btn);
    }
    this.renderCatalogList();
  }

  renderCatalogList() {
    const q = this.searchQuery.trim().toLowerCase();
    const filtered = MIO_CATALOG.filter((item) => {
      const itemBrand = item.brand || 'Mio';
      if (this.activeBrand !== 'all' && itemBrand !== this.activeBrand) return false;
      if (this.activeCategory !== 'all' && item.category !== this.activeCategory) return false;
      if (
        q &&
        !item.name.toLowerCase().includes(q) &&
        !item.series.toLowerCase().includes(q) &&
        !itemBrand.toLowerCase().includes(q) &&
        !(item.keywords || '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

    this.catalogListEl.innerHTML = '';
    for (const item of filtered) {
      const itemBrand = item.brand || 'Mio';
      const finIdx = this.catalogFinishPrefs[item.id] || 0;
      const fin = item.finishes[finIdx] || item.finishes[0];

      const card = document.createElement('div');
      card.className = 'catalog-card';
      card.draggable = true;

      const dimsCm = `${itemBrand} · ${Math.round(item.w * 100)} × ${Math.round(item.d * 100)} cm · ${formatPriceSek(item.priceSek || 0)}`;
      const iconShape =
        item.shape === 'round'
          ? `<div class="cat-icon round" style="background:${fin.hex}"></div>`
          : item.shape === 'divan_r' || item.shape === 'divan_l'
            ? `<div class="cat-icon divan" style="background:${fin.hex}"></div>`
            : `<div class="cat-icon rect" style="background:${fin.hex}"></div>`;

      const swatches = item.finishes
        .map(
          (f, idx) =>
            `<button class="swatch-dot${idx === finIdx ? ' active' : ''}" data-fin="${idx}" style="background:${f.hex}" title="${f.name}"></button>`
        )
        .join('');

      card.innerHTML = `
        <div class="cat-card-top">
          ${iconShape}
          <div class="cat-meta">
            <div class="cat-name">${item.name}</div>
            <div class="cat-dims">${dimsCm}</div>
          </div>
          <button class="cat-add-btn" title="Place in visible area">+ Place</button>
        </div>
        <div class="cat-swatches">${swatches}</div>
      `;

      card.querySelectorAll('.swatch-dot').forEach((dot) => {
        dot.addEventListener('click', (e) => {
          e.stopPropagation();
          this.catalogFinishPrefs[item.id] = Number(dot.dataset.fin);
          this.renderCatalogList();
        });
      });

      card.querySelector('.cat-add-btn').addEventListener('click', (e) => {
        e.stopPropagation();
        this.placeItemAtViewCenter(item.id);
      });

      card.addEventListener('dragstart', (e) => {
        this.dragCatalogPayload = {
          catalogId: item.id,
          finishIndex: this.catalogFinishPrefs[item.id] || 0,
        };
        e.dataTransfer.setData('text/plain', item.id);
        e.dataTransfer.effectAllowed = 'copy';
      });

      card.addEventListener('dragend', () => {
        this.dragCatalogPayload = null;
        this.hoverDropPos = null;
        this.render();
      });

      this.catalogListEl.appendChild(card);
    }
  }

  placeItemAtViewCenter(catalogId) {
    const spec = getCatalogItem(catalogId);
    if (!spec) return;
    const w = this.canvas.width / (this.dpr || 1);
    const h = this.canvas.height / (this.dpr || 1);
    let [wx, wz] = this.screenToWorld(w / 2, h / 2);
    // Offset slightly if multiple items placed sequentially at center
    const count = this.furnitureManager.items.length;
    wx += ((count % 3) - 1) * 0.25;
    wz += ((Math.floor(count / 3) % 3) - 1) * 0.25;
    const [sx, sz, autoRot] = this.snapPosition(wx, wz, spec, 0);
    const fin = this.catalogFinishPrefs[catalogId] || 0;
    const placed = this.furnitureManager.addItem(catalogId, sx, sz, autoRot ?? 0, fin);
    if (placed) {
      this.selectedUid = placed.uid;
      this.updateInspector();
      this.render();
    }
  }

  getSelectedItem() {
    if (!this.selectedUid) return null;
    return this.furnitureManager.items.find((i) => i.uid === this.selectedUid) || null;
  }

  rotateSelected(deltaDeg) {
    const item = this.getSelectedItem();
    if (!item) return;
    let next = (item.rotationDeg + deltaDeg) % 360;
    if (next > 180) next -= 360;
    if (next <= -180) next += 360;
    this.furnitureManager.updateItem(item.uid, { rotationDeg: next });
    this.updateInspector();
    this.render();
  }

  deleteSelected() {
    const item = this.getSelectedItem();
    if (!item) return;
    this.furnitureManager.removeItem(item.uid);
    this.selectedUid = null;
    this.updateInspector();
    this.render();
  }

  duplicateSelected() {
    const item = this.getSelectedItem();
    if (!item) return;
    const dup = this.furnitureManager.duplicateItem(item.uid);
    if (dup) {
      this.selectedUid = dup.uid;
      this.updateInspector();
      this.render();
    }
  }

  updateInspector() {
    if (this.itemCountEl) {
      const n = this.furnitureManager.items.length;
      this.itemCountEl.textContent = `${n} item${n === 1 ? '' : 's'} placed`;
    }

    const item = this.getSelectedItem();
    if (!item) {
      this.inspectorEl.classList.add('hidden');
      return;
    }
    const spec = getCatalogItem(item.catalogId);
    if (!spec) {
      this.inspectorEl.classList.add('hidden');
      return;
    }

    this.inspectorEl.classList.remove('hidden');
    const { w, d } = this.getItemSize(item, spec);
    const est = estimateItemPrice(spec, item);
    const priceLabel = est.isEstimated ? `~${formatPriceSek(est.price)} (est. special carpet)` : formatPriceSek(est.price);
    const overlap = this.checkWallOverlap(item, spec);
    const swatches = spec.finishes
      .map(
        (f, idx) =>
          `<button class="swatch-dot${idx === item.finishIndex ? ' active' : ''}" data-fin="${idx}" style="background:${f.hex}" title="${f.name}"></button>`
      )
      .join('');

    const resizeHtml = spec.resizable
      ? spec.shape === 'round'
        ? `<div class="insp-resize">
             <label>Ø cm <input type="number" id="rug-w-input" min="80" max="500" step="10" value="${Math.round(w * 100)}" /></label>
           </div>`
        : `<div class="insp-resize">
             <label>W cm <input type="number" id="rug-w-input" min="80" max="500" step="10" value="${Math.round(w * 100)}" /></label>
             <label>L cm <input type="number" id="rug-d-input" min="80" max="500" step="10" value="${Math.round(d * 100)}" /></label>
           </div>`
      : '';

    const lampToggleHtml = spec.isLamp
      ? `<button class="hud-btn${item.isOn !== false ? ' active' : ''}" data-act="toggle-lamp">${item.isOn !== false ? 'Lamp: On' : 'Lamp: Off'}</button>`
      : '';
    const mountTag = spec.ceilingMounted ? ' &middot; Ceiling' : spec.wallMounted ? ' &middot; Wall-hung' : '';

    this.inspectorEl.innerHTML = `
      <div class="insp-title">
        <strong>${spec.name}</strong>
        <span>${Math.round(w * 100)}×${Math.round(d * 100)} cm &middot; ${Math.round(item.rotationDeg)}&deg; &middot; ${priceLabel}${mountTag}</span>
        ${overlap ? '<span class="insp-warn">Overlaps wall</span>' : ''}
      </div>
      <div class="insp-swatches">${swatches}</div>
      ${resizeHtml}
      <div class="insp-actions">
        ${lampToggleHtml}
        <button class="hud-btn" data-act="rot-l">-15&deg;</button>
        <button class="hud-btn" data-act="rot-r">+15&deg;</button>
        <button class="hud-btn" data-act="rot-90">90&deg;</button>
        <button class="hud-btn" data-act="dup">Duplicate</button>
        <button class="hud-btn danger" data-act="del">Delete</button>
      </div>
    `;

    if (spec.resizable) {
      const wInput = this.inspectorEl.querySelector('#rug-w-input');
      const dInput = this.inspectorEl.querySelector('#rug-d-input');
      const applySize = () => {
        const nw = Math.max(0.8, Math.min(5.0, (Number(wInput.value) || 100) / 100));
        const nd = dInput ? Math.max(0.8, Math.min(5.0, (Number(dInput.value) || 100) / 100)) : nw;
        this.furnitureManager.updateItem(item.uid, { customW: nw, customD: nd });
        this.render();
      };
      wInput?.addEventListener('change', () => { applySize(); this.updateInspector(); });
      dInput?.addEventListener('change', () => { applySize(); this.updateInspector(); });
    }

    this.inspectorEl.querySelectorAll('.swatch-dot').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.furnitureManager.updateItem(item.uid, { finishIndex: Number(btn.dataset.fin) });
        this.updateInspector();
        this.render();
      });
    });

    this.inspectorEl.querySelector('[data-act="toggle-lamp"]')?.addEventListener('click', () => {
      this.furnitureManager.updateItem(item.uid, { isOn: item.isOn === false });
      this.updateInspector();
      this.render();
    });
    this.inspectorEl.querySelector('[data-act="rot-l"]').addEventListener('click', () => this.rotateSelected(-15));
    this.inspectorEl.querySelector('[data-act="rot-r"]').addEventListener('click', () => this.rotateSelected(15));
    this.inspectorEl.querySelector('[data-act="rot-90"]').addEventListener('click', () => this.rotateSelected(90));
    this.inspectorEl.querySelector('[data-act="dup"]').addEventListener('click', () => this.duplicateSelected());
    this.inspectorEl.querySelector('[data-act="del"]').addEventListener('click', () => this.deleteSelected());
  }

  getRotateHandleWorld(item, spec) {
    const { d } = this.getItemSize(item, spec);
    const rad = (item.rotationDeg * Math.PI) / 180;
    const dist = d / 2 + 0.42;
    return [item.x + Math.sin(rad) * dist, item.z - Math.cos(rad) * dist];
  }

  getResizeHandleWorld(item, spec) {
    const { w, d } = this.getItemSize(item, spec);
    const rad = (item.rotationDeg * Math.PI) / 180;
    const lx = w / 2;
    const lz = d / 2;
    return [
      item.x + lx * Math.cos(rad) - lz * Math.sin(rad),
      item.z + lx * Math.sin(rad) + lz * Math.cos(rad),
    ];
  }

  hitTestItem(wx, wz) {
    // Check rotation & resize handles of selected item first
    const sel = this.getSelectedItem();
    if (sel) {
      const selSpec = getCatalogItem(sel.catalogId);
      if (selSpec) {
        if (selSpec.resizable) {
          const [rx, rz] = this.getResizeHandleWorld(sel, selSpec);
          if (Math.hypot(wx - rx, wz - rz) < 0.28) {
            return { item: sel, mode: 'resize' };
          }
        }
        const [hx, hz] = this.getRotateHandleWorld(sel, selSpec);
        if (Math.hypot(wx - hx, wz - hz) < 0.28) {
          return { item: sel, mode: 'rotate' };
        }
      }
    }

    // Top-most hit test (solid items checked before rugs, wall-hung TV on top!)
    const ordered = [...this.furnitureManager.items].sort((a, b) => {
      const sa = getCatalogItem(a.catalogId);
      const sb = getCatalogItem(b.catalogId);
      const pa = sa?.ceilingMounted ? -2 : sa?.wallMounted ? -1 : sa?.surfaceMounted ? 0 : sa?.walkable ? 2 : 1;
      const pb = sb?.ceilingMounted ? -2 : sb?.wallMounted ? -1 : sb?.surfaceMounted ? 0 : sb?.walkable ? 2 : 1;
      return pa - pb;
    });

    for (const item of ordered) {
      const spec = getCatalogItem(item.catalogId);
      if (!spec) continue;
      const { w, d } = this.getItemSize(item, spec);
      const rad = (item.rotationDeg * Math.PI) / 180;
      const dx = wx - item.x;
      const dz = wz - item.z;
      const lx = dx * Math.cos(rad) + dz * Math.sin(rad);
      const lz = -dx * Math.sin(rad) + dz * Math.cos(rad);
      if (spec.shape === 'round') {
        if (Math.hypot(lx, lz) <= w / 2 + 0.06) {
          return { item, mode: 'move' };
        }
      } else if (Math.abs(lx) <= w / 2 + 0.06 && Math.abs(lz) <= d / 2 + 0.06) {
        return { item, mode: 'move' };
      }
    }
    return null;
  }

  checkWallOverlap(item, spec) {
    if (spec.walkable) return false;
    const { w, d } = this.getItemSize(item, spec);
    const rad = (item.rotationDeg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const hw = w / 2 - 0.02;
    const hd = d / 2 - 0.02;

    // Sample perimeter points of furniture against solid wall segments
    const samplePts = [];
    for (let i = -2; i <= 2; i++) {
      for (let j = -2; j <= 2; j++) {
        if (Math.abs(i) < 2 && Math.abs(j) < 2) continue;
        const lx = (i / 2) * hw;
        const lz = (j / 2) * hd;
        samplePts.push([item.x + lx * cos - lz * sin, item.z + lx * sin + lz * cos]);
      }
    }

    for (const wall of WALLS) {
      const [x1, z1] = wall.p1;
      const [x2, z2] = wall.p2;
      const dx = x2 - x1;
      const dz = z2 - z1;
      const len = Math.hypot(dx, dz);
      if (len < 1e-4) continue;
      const ux = dx / len;
      const uz = dz / len;
      const half = wall.thickness / 2;

      const openings = [...(wall.openings || [])].sort((a, b) => a.start - b.start);
      let cursor = 0;
      const solidRanges = [];
      for (const op of openings) {
        if (op.start > cursor) solidRanges.push([cursor, op.start]);
        if (op.type === 'window') solidRanges.push([op.start, op.end]);
        cursor = Math.max(cursor, op.end);
      }
      if (cursor < len) solidRanges.push([cursor, len]);

      for (const [s, e] of solidRanges) {
        const ax = x1 + ux * s;
        const az = z1 + uz * s;
        const bx = x1 + ux * e;
        const bz = z1 + uz * e;
        const vx = bx - ax;
        const vz = bz - az;
        const lSq = vx * vx + vz * vz;
        for (const [px, pz] of samplePts) {
          const t = Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / (lSq + 1e-8)));
          const cx = ax + t * vx;
          const cz = az + t * vz;
          if (Math.hypot(px - cx, pz - cz) < half) return true;
        }
      }
    }
    return false;
  }

  bindEvents() {
    this.searchInputEl.addEventListener('input', () => {
      this.searchQuery = this.searchInputEl.value;
      this.renderCatalogList();
    });

    window.addEventListener('resize', () => {
      if (!this.isOpen) return;
      this.resizeCanvas();
      this.render();
    });

    const getCanvasPos = (e) => {
      const rect = this.canvas.getBoundingClientRect();
      return [e.clientX - rect.left, e.clientY - rect.top];
    };

    // Drag from catalog sidebar -> Drop on canvas
    this.canvas.addEventListener('dragover', (e) => {
      if (!this.dragCatalogPayload) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
      const [sx, sy] = getCanvasPos(e);
      const [wx, wz] = this.screenToWorld(sx, sy);
      const spec = getCatalogItem(this.dragCatalogPayload.catalogId);
      if (spec) {
        const [snapX, snapZ, autoRot] = this.snapPosition(wx, wz, spec, 0);
        this.hoverDropPos = {
          x: snapX,
          z: snapZ,
          rotationDeg: autoRot ?? 0,
          spec,
          finishIndex: this.dragCatalogPayload.finishIndex,
        };
        this.render();
      }
    });

    this.canvas.addEventListener('drop', (e) => {
      if (!this.dragCatalogPayload) return;
      e.preventDefault();
      const [sx, sy] = getCanvasPos(e);
      const [wx, wz] = this.screenToWorld(sx, sy);
      const spec = getCatalogItem(this.dragCatalogPayload.catalogId);
      if (spec) {
        const [snapX, snapZ, autoRot] = this.snapPosition(wx, wz, spec, 0);
        const placed = this.furnitureManager.addItem(
          this.dragCatalogPayload.catalogId,
          snapX,
          snapZ,
          autoRot ?? 0,
          this.dragCatalogPayload.finishIndex
        );
        if (placed) {
          this.selectedUid = placed.uid;
        }
      }
      this.hoverDropPos = null;
      this.dragCatalogPayload = null;
      this.updateInspector();
      this.render();
    });

    const beginDrag = (sx, sy, isPanBtn = false) => {
      const [wx, wz] = this.screenToWorld(sx, sy);
      if (isPanBtn) {
        this.dragState = { mode: 'pan', startX: sx, startY: sy, origPanX: this.panX, origPanY: this.panY };
        return;
      }
      const hit = this.hitTestItem(wx, wz);
      if (hit) {
        this.selectedUid = hit.item.uid;
        this.dragState = {
          mode: hit.mode,
          uid: hit.item.uid,
          offsetX: hit.item.x - wx,
          offsetZ: hit.item.z - wz,
        };
      } else {
        this.selectedUid = null;
        this.dragState = {
          mode: 'pan',
          startX: sx,
          startY: sy,
          origPanX: this.panX,
          origPanY: this.panY,
        };
      }
      this.updateInspector();
      this.render();
    };

    const moveDrag = (sx, sy, freeSnap = false) => {
      if (!this.isOpen || !this.dragState) return;
      const [wx, wz] = this.screenToWorld(sx, sy);

      if (this.dragState.mode === 'pan') {
        this.panX = this.dragState.origPanX + (sx - this.dragState.startX);
        this.panY = this.dragState.origPanY + (sy - this.dragState.startY);
        this.render();
        return;
      }

      const item = this.furnitureManager.items.find((i) => i.uid === this.dragState.uid);
      if (!item) return;
      const spec = getCatalogItem(item.catalogId);
      if (!spec) return;

      if (this.dragState.mode === 'move') {
        const rawX = wx + this.dragState.offsetX;
        const rawZ = wz + this.dragState.offsetZ;
        const { w: iw, d: id } = this.getItemSize(item, spec);
        if (freeSnap) {
          this.furnitureManager.updateItem(item.uid, { x: rawX, z: rawZ });
        } else {
          const [nx, nz, autoRot] = this.snapPosition(rawX, rawZ, spec, item.rotationDeg, iw, id);
          const patch = { x: nx, z: nz };
          if (autoRot !== null) patch.rotationDeg = autoRot;
          this.furnitureManager.updateItem(item.uid, patch);
        }
        this.updateInspector();
        this.render();
      } else if (this.dragState.mode === 'rotate') {
        const angleRad = Math.atan2(wx - item.x, -(wz - item.z));
        let deg = (angleRad * 180) / Math.PI;
        if (!freeSnap) {
          const step = this.snapMode === 'grid1m' ? 90 : 15;
          deg = Math.round(deg / step) * step;
        } else {
          deg = Math.round(deg);
        }
        this.furnitureManager.updateItem(item.uid, { rotationDeg: deg });
        this.updateInspector();
        this.render();
      } else if (this.dragState.mode === 'resize' && spec.resizable) {
        const rad = (item.rotationDeg * Math.PI) / 180;
        const dx = wx - item.x;
        const dz = wz - item.z;
        const lx = dx * Math.cos(rad) + dz * Math.sin(rad);
        const lz = -dx * Math.sin(rad) + dz * Math.cos(rad);
        let nw = Math.max(0.8, Math.min(5.0, Math.round(Math.abs(lx) * 20) / 10));
        let nd = Math.max(0.8, Math.min(5.0, Math.round(Math.abs(lz) * 20) / 10));
        if (spec.shape === 'round') {
          const diam = Math.max(nw, nd);
          nw = diam;
          nd = diam;
        }
        this.furnitureManager.updateItem(item.uid, { customW: nw, customD: nd });
        this.updateInspector();
        this.render();
      }
    };

    this.canvas.addEventListener('mousedown', (e) => {
      const [sx, sy] = getCanvasPos(e);
      if (this.tapeMode && e.button === 0) {
        this.dragState = {
          mode: 'tape_pending',
          startX: sx,
          startY: sy,
          origPanX: this.panX,
          origPanY: this.panY,
          moved: false,
        };
        return;
      }
      beginDrag(sx, sy, e.button === 1 || e.button === 2);
    });

    window.addEventListener('mousemove', (e) => {
      if (!this.isOpen) return;
      const [sx, sy] = getCanvasPos(e);
      if (this.dragState?.mode === 'tape_pending') {
        if (Math.hypot(sx - this.dragState.startX, sy - this.dragState.startY) > 5) {
          this.dragState.moved = true;
          this.dragState.mode = 'pan';
          this.panX = this.dragState.origPanX + (sx - this.dragState.startX);
          this.panY = this.dragState.origPanY + (sy - this.dragState.startY);
          this.render();
        }
        return;
      }
      if (this.dragState) {
        moveDrag(sx, sy, e.altKey);
        return;
      }
      if (this.tapeMode && this.tapeA && !this.tapeB) {
        const [wx, wz] = this.screenToWorld(sx, sy);
        this.tapeHover = this.snapTapePoint(wx, wz);
        this.notifyTapeUpdate();
        this.render();
      }
    });

    window.addEventListener('mouseup', (e) => {
      if (this.dragState?.mode === 'tape_pending' && !this.dragState.moved && this.isOpen) {
        const [sx, sy] = getCanvasPos(e);
        const [wx, wz] = this.screenToWorld(sx, sy);
        const pt = this.snapTapePoint(wx, wz);
        if (!this.tapeA || (this.tapeA && this.tapeB)) {
          this.tapeA = pt;
          this.tapeB = null;
          this.tapeHover = pt;
        } else {
          this.tapeB = pt;
          this.tapeHover = null;
        }
        this.dragState = null;
        this.notifyTapeUpdate();
        this.render();
        return;
      }
      this.dragState = null;
    });

    // Touch controls for 2D planner on iPad (1-finger drag/pan/select, double-tap floor, 2-finger pinch-zoom)
    let pinchState = null;
    let lastTapTime = 0;
    let lastTapPos = [0, 0];
    this.canvas.addEventListener(
      'touchstart',
      (e) => {
        if (!this.isOpen) return;
        e.preventDefault();
        if (e.touches.length === 2) {
          this.dragState = null;
          const [x1, y1] = getCanvasPos(e.touches[0]);
          const [x2, y2] = getCanvasPos(e.touches[1]);
          const midX = (x1 + x2) / 2;
          const midY = (y1 + y2) / 2;
          const [wx, wz] = this.screenToWorld(midX, midY);
          pinchState = {
            dist: Math.max(10, Math.hypot(x2 - x1, y2 - y1)),
            origZoom: this.zoom,
            wx,
            wz,
          };
          return;
        }
        if (e.touches.length === 1) {
          pinchState = null;
          const [sx, sy] = getCanvasPos(e.touches[0]);
          const now = performance.now();
          if (now - lastTapTime < 320 && Math.hypot(sx - lastTapPos[0], sy - lastTapPos[1]) < 28) {
            const [wx, wz] = this.screenToWorld(sx, sy);
            const hit = this.hitTestItem(wx, wz);
            if (!hit && this.onMovePlayer) {
              this.onMovePlayer(wx, wz);
              this.render();
              lastTapTime = 0;
              return;
            }
          }
          lastTapTime = now;
          lastTapPos = [sx, sy];
          beginDrag(sx, sy, false);
        }
      },
      { passive: false }
    );

    this.canvas.addEventListener(
      'touchmove',
      (e) => {
        if (!this.isOpen) return;
        e.preventDefault();
        if (e.touches.length === 2 && pinchState) {
          const [x1, y1] = getCanvasPos(e.touches[0]);
          const [x2, y2] = getCanvasPos(e.touches[1]);
          const midX = (x1 + x2) / 2;
          const midY = (y1 + y2) / 2;
          const curDist = Math.max(10, Math.hypot(x2 - x1, y2 - y1));
          this.zoom = Math.max(0.6, Math.min(4.5, pinchState.origZoom * (curDist / pinchState.dist)));
          const newScale = this.getScale();
          this.panX = midX - (pinchState.wx - this.bbox.minX) * newScale;
          this.panY = midY - (pinchState.wz - this.bbox.minZ) * newScale;
          this.render();
          return;
        }
        if (e.touches.length === 1 && this.dragState) {
          const [sx, sy] = getCanvasPos(e.touches[0]);
          moveDrag(sx, sy, false);
        }
      },
      { passive: false }
    );

    const endTouch = () => {
      pinchState = null;
      this.dragState = null;
    };
    this.canvas.addEventListener('touchend', endTouch, { passive: true });
    this.canvas.addEventListener('touchcancel', endTouch, { passive: true });

    this.canvas.addEventListener('dblclick', (e) => {
      const [sx, sy] = getCanvasPos(e);
      const [wx, wz] = this.screenToWorld(sx, sy);
      const hit = this.hitTestItem(wx, wz);
      if (!hit && this.onMovePlayer) {
        // Double-click empty floor to move 3D player position there!
        this.onMovePlayer(wx, wz);
        this.render();
      }
    });

    this.canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const [sx, sy] = getCanvasPos(e);
        const [wx, wz] = this.screenToWorld(sx, sy);
        const factor = e.deltaY < 0 ? 1.12 : 0.89;
        this.zoom = Math.max(0.6, Math.min(4.5, this.zoom * factor));
        const newScale = this.getScale();
        this.panX = sx - (wx - this.bbox.minX) * newScale;
        this.panY = sy - (wz - this.bbox.minZ) * newScale;
        this.render();
      },
      { passive: false }
    );

    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    // Keyboard shortcuts when 2D planner is open
    window.addEventListener('keydown', (e) => {
      if (!this.isOpen) return;
      if (document.activeElement?.tagName === 'INPUT') {
        if (e.code === 'Escape' || e.code === 'Enter') document.activeElement.blur();
        return;
      }

      const item = this.getSelectedItem();
      if (e.code === 'Escape') {
        if (item) {
          this.selectedUid = null;
          this.updateInspector();
          this.render();
        } else {
          this.close();
        }
        return;
      }

      if (!item) return;

      if (e.code === 'Delete' || e.code === 'Backspace') {
        e.preventDefault();
        this.deleteSelected();
      } else if (e.code === 'KeyR' || e.code === 'KeyE') {
        e.preventDefault();
        const step = this.snapMode === 'grid1m' ? 90 : 15;
        this.rotateSelected(e.shiftKey ? -step : step);
      } else if (e.code === 'KeyQ') {
        e.preventDefault();
        const step = this.snapMode === 'grid1m' ? 90 : 15;
        this.rotateSelected(-step);
      } else if (e.code === 'KeyD' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        this.duplicateSelected();
      } else if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        e.preventDefault();
        const step = e.shiftKey ? 0.20 : 0.05;
        const dx = e.code === 'ArrowRight' ? step : e.code === 'ArrowLeft' ? -step : 0;
        const dz = e.code === 'ArrowDown' ? step : e.code === 'ArrowUp' ? -step : 0;
        this.furnitureManager.updateItem(item.uid, { x: item.x + dx, z: item.z + dz });
        this.updateInspector();
        this.render();
      }
    });
  }

  render() {
    if (!this.isOpen) return;
    const ctx = this.ctx;
    const dpr = this.dpr || 1;
    const w = this.canvas.width / dpr;
    const h = this.canvas.height / dpr;

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#f3f4f6';
    ctx.fillRect(0, 0, w, h);

    const scale = this.getScale();

    // 1. Rooms
    for (const room of ROOMS) {
      ctx.beginPath();
      room.polygon.forEach(([x, z], idx) => {
        const [sx, sy] = this.worldToScreen(x, z);
        if (idx === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      });
      ctx.closePath();
      ctx.fillStyle = room.outdoor ? '#eef1f5' : '#ffffff';
      ctx.fill();
    }

    // 2. 1m Scale Grid
    if (this.showGrid) {
      ctx.strokeStyle = this.snapMode === 'grid1m' ? 'rgba(37, 99, 235, 0.22)' : 'rgba(148, 163, 184, 0.22)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = Math.floor(this.bbox.minX / GRID_STEP) * GRID_STEP; x <= this.bbox.maxX; x += GRID_STEP) {
        const [sx0, sy0] = this.worldToScreen(x, this.bbox.minZ);
        const [sx1, sy1] = this.worldToScreen(x, this.bbox.maxZ);
        ctx.moveTo(sx0, sy0);
        ctx.lineTo(sx1, sy1);
      }
      for (let z = Math.floor(this.bbox.minZ / GRID_STEP) * GRID_STEP; z <= this.bbox.maxZ; z += GRID_STEP) {
        const [sx0, sy0] = this.worldToScreen(this.bbox.minX, z);
        const [sx1, sy1] = this.worldToScreen(this.bbox.maxX, z);
        ctx.moveTo(sx0, sy0);
        ctx.lineTo(sx1, sy1);
      }
      ctx.stroke();
    }

    // Tile grids in ENTRÉ, WC, WC/D
    ctx.strokeStyle = 'rgba(130, 138, 150, 0.35)';
    ctx.lineWidth = 0.8;
    const drawTileGrid = (x0, x1, z0, z1, step) => {
      ctx.beginPath();
      for (let x = x0; x <= x1 + 1e-4; x += step) {
        const [cx0, cy0] = this.worldToScreen(x, z0);
        const [cx1, cy1] = this.worldToScreen(x, z1);
        ctx.moveTo(cx0, cy0);
        ctx.lineTo(cx1, cy1);
      }
      for (let z = z0; z <= z1 + 1e-4; z += step) {
        const [cx0, cy0] = this.worldToScreen(x0, z);
        const [cx1, cy1] = this.worldToScreen(x1, z);
        ctx.moveTo(cx0, cy0);
        ctx.lineTo(cx1, cy1);
      }
      ctx.stroke();
    };
    drawTileGrid(6.35, 7.95, -11.65, -9.21, 0.36);
    drawTileGrid(10.79, 11.97, -9.34, -7.94, 0.36);
    drawTileGrid(17.83, 20.38, -1.97, 0.00, 0.40);

    // Balcony outline
    {
      const [bx1, by1] = this.worldToScreen(BALCONY.xMin, BALCONY.zMin);
      const [bx2, by2] = this.worldToScreen(BALCONY.xMax, BALCONY.zMax);
      ctx.strokeStyle = '#2f5d46';
      ctx.lineWidth = 2;
      ctx.strokeRect(bx1, by1, bx2 - bx1, by2 - by1);
    }

    // 3. Built-in Fixtures
    ctx.lineWidth = 1;
    ctx.strokeStyle = '#64748b';
    ctx.fillStyle = '#e8ecf1';
    for (const fix of FIXTURES) {
      if (fix.type === 'upper_cabinets') continue;
      if (fix.type === 'coat_rack') {
        const [fx, fy] = this.worldToScreen(fix.x, fix.z);
        ctx.strokeRect(fx, fy, fix.w * scale, fix.d * scale);
        continue;
      }
      if (fix.type === 'open_fireplace') {
        const cxC = fix.cornerX;
        const czC = fix.cornerZ;
        const arm = fix.arm;
        const ret = fix.returnD;
        // Diagonal hearth slab projecting flush NW from the 45° stove face
        const hOff = 0.36;
        const [hx1, hy1] = this.worldToScreen(cxC - arm, czC - ret);
        const [hx2, hy2] = this.worldToScreen(cxC - arm - hOff, czC - ret - hOff);
        const [hx3, hy3] = this.worldToScreen(cxC - ret - hOff, czC - arm - hOff);
        const [hx4, hy4] = this.worldToScreen(cxC - ret, czC - arm);
        ctx.fillStyle = '#d1d5db';
        ctx.beginPath();
        ctx.moveTo(hx1, hy1);
        ctx.lineTo(hx2, hy2);
        ctx.lineTo(hx3, hy3);
        ctx.lineTo(hx4, hy4);
        ctx.closePath();
        ctx.fill();

        const pts = [
          [cxC, czC],
          [cxC - arm, czC],
          [cxC - arm, czC - ret],
          [cxC - ret, czC - arm],
          [cxC, czC - arm],
        ];
        ctx.fillStyle = '#47504b';
        ctx.beginPath();
        pts.forEach(([px, pz], idx) => {
          const [sx, sy] = this.worldToScreen(px, pz);
          if (idx === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        });
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        const faceSpan = arm - ret;
        const [fx1, fy1] = this.worldToScreen(cxC - arm + faceSpan * 0.25, czC - ret - faceSpan * 0.25);
        const [fx2, fy2] = this.worldToScreen(cxC - arm + faceSpan * 0.75, czC - ret - faceSpan * 0.75);
        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = Math.max(2, 0.16 * scale);
        ctx.beginPath();
        ctx.moveTo(fx1, fy1);
        ctx.lineTo(fx2, fy2);
        ctx.stroke();
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 1;
        ctx.fillStyle = '#e8ecf1';
        continue;
      }
      if (fix.type === 'corner_unit') {
        const [x0, y0] = this.worldToScreen(fix.x, fix.z);
        const [x1, y1] = this.worldToScreen(fix.x + fix.size, fix.z);
        const [x2, y2] = this.worldToScreen(fix.x, fix.z - fix.size);
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        continue;
      }
      const [fx, fy] = this.worldToScreen(fix.x, fix.z);
      const fw = fix.w * scale;
      const fd = fix.d * scale;
      ctx.fillRect(fx, fy, fw, fd);
      ctx.strokeRect(fx, fy, fw, fd);
      if (fix.label) {
        ctx.fillStyle = '#334155';
        ctx.font = `bold ${Math.max(8, Math.min(11, scale * 0.24))}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(fix.label, fx + fw / 2, fy + fd / 2);
        ctx.fillStyle = '#e8ecf1';
      }
    }

    // 4. Room labels (subtle watermark under placed furniture)
    ctx.fillStyle = 'rgba(71, 85, 105, 0.45)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const room of ROOMS) {
      const [lx, ly] = this.worldToScreen(room.labelPos[0], room.labelPos[1]);
      ctx.font = `bold ${Math.max(9, Math.min(13, scale * 0.26))}px sans-serif`;
      const lines = (room.shortName || room.name).split('\n');
      lines.forEach((line, idx) => {
        ctx.fillText(line, lx, ly + (idx - (lines.length - 1) / 2) * 14);
      });
    }

    // 5. Placed Mio Furniture (rugs at bottom, solid in middle, wall-hung TV on top)
    const sorted = [...this.furnitureManager.items].sort((a, b) => {
      const sa = getCatalogItem(a.catalogId);
      const sb = getCatalogItem(b.catalogId);
      const pa = sa?.ceilingMounted ? 4 : sa?.wallMounted ? 3 : sa?.surfaceMounted ? 2 : sa?.walkable ? 0 : 1;
      const pb = sb?.ceilingMounted ? 4 : sb?.wallMounted ? 3 : sb?.surfaceMounted ? 2 : sb?.walkable ? 0 : 1;
      return pa - pb;
    });

    for (const item of sorted) {
      const spec = getCatalogItem(item.catalogId);
      if (!spec) continue;
      this.drawFurnitureFootprint(ctx, item, spec, scale, item.uid === this.selectedUid, false);
    }

    // Drag-and-drop preview ghost
    if (this.hoverDropPos) {
      this.drawFurnitureFootprint(
        ctx,
        {
          uid: 'ghost',
          catalogId: this.hoverDropPos.spec.id,
          x: this.hoverDropPos.x,
          z: this.hoverDropPos.z,
          rotationDeg: this.hoverDropPos.rotationDeg || 0,
          finishIndex: this.hoverDropPos.finishIndex,
        },
        this.hoverDropPos.spec,
        scale,
        true,
        true
      );
    }

    // 6. Walls & Doors on top so wall boundaries are crystal clear
    for (const wall of WALLS) {
      const [x1, z1] = wall.p1;
      const [x2, z2] = wall.p2;
      const dx = x2 - x1;
      const dz = z2 - z1;
      const len = Math.hypot(dx, dz);
      if (len < 1e-4) continue;
      const ux = dx / len;
      const uz = dz / len;

      const drawSeg = (s, e, color, widthPx) => {
        const [sx, sy] = this.worldToScreen(x1 + ux * s, z1 + uz * s);
        const [ex, ey] = this.worldToScreen(x1 + ux * e, z1 + uz * e);
        ctx.strokeStyle = color;
        ctx.lineWidth = widthPx;
        ctx.lineCap = 'butt';
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(ex, ey);
        ctx.stroke();
      };

      const solidW = Math.max(2.5, wall.thickness * scale);
      const openings = [...(wall.openings || [])].sort((a, b) => a.start - b.start);
      let cursor = 0;

      for (const op of openings) {
        if (op.start > cursor) {
          drawSeg(cursor, op.start, wall.exterior ? '#111827' : '#334155', solidW);
        }
        if (op.type === 'window') {
          drawSeg(op.start, op.end, '#60a5fa', Math.max(2, solidW * 0.45));
        } else if (op.type === 'door' && !op.noLeaf) {
          if (op.pocketDoor) {
            // Sliding pocket doors shown retracted inside wall pockets
            drawSeg(op.start - 0.55, op.start + 0.08, '#94a3b8', Math.max(1.5, solidW * 0.32));
            drawSeg(op.end - 0.08, op.end + 0.55, '#94a3b8', Math.max(1.5, solidW * 0.32));
          } else {
            const baseAngle = Math.atan2(-uz, ux);
            const swingSide = -(op.swingDir || 1);
            const jambOffset = swingSide * (wall.thickness / 2 + 0.010);
            const offX = -uz * jambOffset;
            const offZ = ux * jambOffset;
            const drawSwing = (sHinge, leafLen, dirSign, openDelta) => {
              const [chx, chy] = this.worldToScreen(x1 + ux * sHinge + offX, z1 + uz * sHinge + offZ);
              const r = leafLen * scale;
              const closedWorldAngle = Math.atan2(dirSign * uz, dirSign * ux);
              const openAngle = baseAngle + openDelta;
              const openWorldAngle = Math.atan2(-dirSign * Math.sin(openAngle), dirSign * Math.cos(openAngle));

              ctx.strokeStyle = '#64748b';
              ctx.lineWidth = 1.1;
              ctx.beginPath();
              ctx.moveTo(chx, chy);
              ctx.lineTo(chx + Math.cos(openWorldAngle) * r, chy + Math.sin(openWorldAngle) * r);
              ctx.stroke();

              let diff = openWorldAngle - closedWorldAngle;
              while (diff > Math.PI) diff -= Math.PI * 2;
              while (diff < -Math.PI) diff += Math.PI * 2;
              ctx.beginPath();
              ctx.arc(chx, chy, r, closedWorldAngle, openWorldAngle, diff < 0);
              ctx.stroke();
            };

            const wClear = op.end - op.start - DOOR_JAMB_WIDTH * 2;
            if (op.doubleDoor) {
              const halfW = wClear / 2 - 0.002;
              const openA = op.swingDir * (Math.PI * 0.5);
              drawSwing(op.start + DOOR_JAMB_WIDTH, halfW, 1, openA);
              drawSwing(op.end - DOOR_JAMB_WIDTH, halfW, -1, -openA);
            } else {
              const useStart = op.hinge !== 'end';
              const sHinge = useStart ? op.start + DOOR_JAMB_WIDTH : op.end - DOOR_JAMB_WIDTH;
              const dirSign = useStart ? 1 : -1;
              drawSwing(sHinge, wClear - 0.004, dirSign, op.swingDir * (Math.PI * 0.5) * dirSign);
            }
          }
        }
        cursor = Math.max(cursor, op.end);
      }
      if (cursor < len) {
        drawSeg(cursor, len, wall.exterior ? '#111827' : '#334155', solidW);
      }
    }

    // 6b. Room Measurement Indicators (meters & m²) when toggled on
    if (this.showMeasurements) {
      this.drawRoomMeasurements(ctx, scale);
    }

    // 6c. Interactive Tape Measure line & distance badge
    if (this.tapeMode && this.tapeA) {
      this.drawTapeMeasure(ctx);
    }

    // 7. Player Marker (double-click anywhere to reposition 3D start!)
    if (this.getPlayerState) {
      const p = this.getPlayerState();
      const [px, py] = this.worldToScreen(p.x, p.z);
      const dirAngle = Math.atan2(-Math.cos(p.yaw), -Math.sin(p.yaw));

      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.arc(px, py, 24, dirAngle - 0.45, dirAngle + 0.45);
      ctx.closePath();
      ctx.fillStyle = 'rgba(37, 99, 235, 0.22)';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(px, py, 6, 0, Math.PI * 2);
      ctx.fillStyle = '#2563eb';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
    }

    ctx.restore();
  }

  drawTapeMeasure(ctx) {
    const a = this.tapeA;
    const b = this.tapeB || this.tapeHover;
    if (!a) return;
    const [ax, ay] = this.worldToScreen(a.x, a.z);
    ctx.save();

    if (b) {
      const [bx, by] = this.worldToScreen(b.x, b.z);
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2.6;
      if (!this.tapeB) ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();
      ctx.setLineDash([]);

      const dist = Math.hypot(b.x - a.x, b.z - a.z);
      if (dist >= 0.02) {
        const mx = (ax + bx) * 0.5;
        const my = (ay + by) * 0.5;
        const label = `${dist.toFixed(2)} m`;
        ctx.font = 'bold 12px sans-serif';
        const lw = ctx.measureText(label).width + 14;
        ctx.fillStyle = 'rgba(66, 32, 6, 0.94)';
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.roundRect(mx - lw / 2, my - 11, lw, 22, 11);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fef08a';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, mx, my);
      }

      ctx.beginPath();
      ctx.arc(bx, by, this.tapeB ? 5.5 : 4.5, 0, Math.PI * 2);
      ctx.fillStyle = this.tapeB ? '#facc15' : '#fde047';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#422006';
      ctx.stroke();
    }

    ctx.beginPath();
    ctx.arc(ax, ay, 5.5, 0, Math.PI * 2);
    ctx.fillStyle = '#facc15';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#422006';
    ctx.stroke();
    ctx.restore();
  }

  drawRoomMeasurements(ctx, scale) {
    ctx.save();
    const inset = 0.24;
    const trim = 0.16;
    for (const room of ROOMS) {
      const m = getRoomMeasurements(room);
      if (!m) continue;

      ctx.strokeStyle = '#0284c7';
      ctx.lineWidth = 1.4;
      for (const edge of m.edges) {
        if (edge.lengthM - trim * 2 < 0.35) continue;
        const ox = edge.nx * inset;
        const oz = edge.nz * inset;
        const ax = edge.p1[0] + edge.ux * trim + ox;
        const az = edge.p1[1] + edge.uz * trim + oz;
        const bx = edge.p2[0] - edge.ux * trim + ox;
        const bz = edge.p2[1] - edge.uz * trim + oz;
        const [sax, say] = this.worldToScreen(ax, az);
        const [sbx, sby] = this.worldToScreen(bx, bz);

        ctx.beginPath();
        ctx.moveTo(sax, say);
        ctx.lineTo(sbx, sby);
        ctx.stroke();

        // End ticks
        for (const [ex, ez] of [[ax, az], [bx, bz]]) {
          const [tx0, ty0] = this.worldToScreen(ex - edge.nx * 0.08, ez - edge.nz * 0.08);
          const [tx1, ty1] = this.worldToScreen(ex + edge.nx * 0.08, ez + edge.nz * 0.08);
          ctx.beginPath();
          ctx.moveTo(tx0, ty0);
          ctx.lineTo(tx1, ty1);
          ctx.stroke();
        }

        // Meter text pill at midpoint
        const mx = (sax + sbx) * 0.5;
        const my = (say + sby) * 0.5;
        const label = `${edge.lengthM.toFixed(2)} m`;
        ctx.font = `bold ${Math.max(8, Math.min(11, scale * 0.23))}px sans-serif`;
        const tw = ctx.measureText(label).width + 8;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.90)';
        ctx.fillRect(mx - tw / 2, my - 7, tw, 14);
        ctx.fillStyle = '#0369a1';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, mx, my);
      }

      // Room W × D m & m² summary below room label
      const [lx, ly] = this.worldToScreen(room.labelPos[0], room.labelPos[1]);
      const summary = `${m.widthM.toFixed(2)}×${m.depthM.toFixed(2)} m · ${m.areaSqm.toFixed(1)} m²`;
      ctx.font = `600 ${Math.max(7.5, Math.min(10.5, scale * 0.21))}px sans-serif`;
      const sw = ctx.measureText(summary).width + 10;
      const sy = ly + 15;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
      ctx.fillRect(lx - sw / 2, sy - 7, sw, 14);
      ctx.fillStyle = '#7dd3fc';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(summary, lx, sy);
    }
    ctx.restore();
  }

  drawFurnitureFootprint(ctx, item, spec, scale, isSelected, isGhost) {
    const fin = spec.finishes[item.finishIndex] || spec.finishes[0];
    const [cx, cy] = this.worldToScreen(item.x, item.z);
    const { w, d } = this.getItemSize(item, spec);
    const pw = w * scale;
    const pd = d * scale;
    const rad = (item.rotationDeg * Math.PI) / 180;
    const overlap = !isGhost && this.checkWallOverlap(item, spec);

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rad);
    if (isGhost) ctx.globalAlpha = 0.6;

    ctx.fillStyle = fin.hex;
    ctx.strokeStyle = overlap ? '#dc2626' : isSelected ? '#2563eb' : '#334155';
    ctx.lineWidth = isSelected || overlap ? 2.2 : 1.2;

    if (spec.shape === 'round') {
      if (spec.ceilingMounted) ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.arc(0, 0, pw / 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);

      if (spec.modelType === 'potted_plant' || spec.modelType === 'potted_olive') {
        // Botanical leaf crown inside round pot
        ctx.fillStyle = fin.leafHex || '#3f6a40';
        ctx.beginPath();
        ctx.arc(0, 0, pw * 0.36, 0, Math.PI * 2);
        ctx.fill();
      } else if (spec.isLamp) {
        const lampOn = item.isOn !== false;
        ctx.fillStyle = lampOn ? (fin.innerHex || '#fef08a') : '#64748b';
        ctx.beginPath();
        ctx.arc(spec.modelType === 'floor_lamp' ? pw * 0.12 : 0, 0, pw * 0.24, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (spec.modelType === 'arc_lamp' || spec.modelType === 'wall_sconce') {
      ctx.fillRect(-pw / 2, -pd / 2, pw, pd);
      ctx.strokeRect(-pw / 2, -pd / 2, pw, pd);
      ctx.fillStyle = item.isOn !== false ? (fin.innerHex || '#fef08a') : '#64748b';
      ctx.beginPath();
      ctx.arc(0, pd * 0.26, Math.max(4, pw * 0.28), 0, Math.PI * 2);
      ctx.fill();
    } else if (spec.shape === 'divan_r' || spec.shape === 'divan_l') {
      // L-shaped divan footprint: 'divan_l' = right side when sitting facing +Z (-X in local frame)
      const mainD = 0.92 * scale;
      const divanW = 0.96 * scale;
      ctx.beginPath();
      if (spec.shape === 'divan_l') {
        ctx.moveTo(-pw / 2, -pd / 2);
        ctx.lineTo(pw / 2, -pd / 2);
        ctx.lineTo(pw / 2, -pd / 2 + mainD);
        ctx.lineTo(-pw / 2 + divanW, -pd / 2 + mainD);
        ctx.lineTo(-pw / 2 + divanW, pd / 2);
        ctx.lineTo(-pw / 2, pd / 2);
      } else {
        ctx.moveTo(-pw / 2, -pd / 2);
        ctx.lineTo(pw / 2, -pd / 2);
        ctx.lineTo(pw / 2, pd / 2);
        ctx.lineTo(pw / 2 - divanW, pd / 2);
        ctx.lineTo(pw / 2 - divanW, -pd / 2 + mainD);
        ctx.lineTo(-pw / 2, -pd / 2 + mainD);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      ctx.fillRect(-pw / 2, -pd / 2, pw, 0.20 * scale);
    } else if (spec.modelType === 'dining_group_6') {
      // 190 x 105 cm dining table + 6 chairs
      const tw = 1.90 * scale;
      const td = 1.05 * scale;
      const cw = 0.44 * scale;
      const cd = 0.44 * scale;
      ctx.fillStyle = fin.seatHex || '#ddd7cb';
      for (const ox of [-0.58 * scale, 0, 0.58 * scale]) {
        for (const side of [-1, 1]) {
          const cyChair = side * (td / 2 + 0.16 * scale);
          ctx.fillRect(ox - cw / 2, cyChair - cd / 2, cw, cd);
          ctx.strokeRect(ox - cw / 2, cyChair - cd / 2, cw, cd);
        }
      }
      ctx.fillStyle = fin.hex;
      ctx.fillRect(-tw / 2, -td / 2, tw, td);
      ctx.strokeRect(-tw / 2, -td / 2, tw, td);
    } else if (spec.modelType === 'dining_group_8') {
      // 260 x 95 cm STRANDTORP table + 8 BERGMUND chairs (3 per long side + 2 head ends)
      const tw = 2.60 * scale;
      const td = 0.95 * scale;
      const cw = 0.46 * scale;
      const cd = 0.46 * scale;
      ctx.fillStyle = fin.seatHex || '#7e8286';
      for (const ox of [-0.68 * scale, 0, 0.68 * scale]) {
        for (const side of [-1, 1]) {
          const cyChair = side * (td / 2 + 0.18 * scale);
          ctx.fillRect(ox - cw / 2, cyChair - cd / 2, cw, cd);
          ctx.strokeRect(ox - cw / 2, cyChair - cd / 2, cw, cd);
        }
      }
      for (const endSide of [-1, 1]) {
        const cxChair = endSide * (tw / 2 + 0.18 * scale);
        ctx.fillRect(cxChair - cd / 2, -cw / 2, cd, cw);
        ctx.strokeRect(cxChair - cd / 2, -cw / 2, cd, cw);
      }
      ctx.fillStyle = fin.hex;
      ctx.fillRect(-tw / 2, -td / 2, tw, td);
      ctx.strokeRect(-tw / 2, -td / 2, tw, td);
    } else if (spec.modelType === 'wall_tv') {
      ctx.fillStyle = fin.hex;
      ctx.fillRect(-pw / 2, -pd / 2, pw, pd);
      ctx.strokeRect(-pw / 2, -pd / 2, pw, pd);
      // Bright screen-front indicator line on +Z side (facing room)
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(-pw / 2 + 2, pd / 2 - 2.5, pw - 4, 2.5);
    } else if (spec.modelType === 'coat_shelf') {
      ctx.fillStyle = fin.hex;
      ctx.fillRect(-pw / 2, -pd / 2, pw, pd);
      ctx.strokeRect(-pw / 2, -pd / 2, pw, pd);
      // Slatted shelf lines & coat hooks along rail
      ctx.strokeStyle = 'rgba(0,0,0,0.22)';
      ctx.lineWidth = 0.8;
      for (let s = 1; s <= 3; s++) {
        const sy = -pd / 2 + (pd * s) / 4;
        ctx.beginPath();
        ctx.moveTo(-pw / 2 + 2, sy);
        ctx.lineTo(pw / 2 - 2, sy);
        ctx.stroke();
      }
      ctx.fillStyle = fin.legHex || '#475569';
      for (let h = 0; h < 5; h++) {
        const hx = -pw / 2 + 6 + (h * (pw - 12)) / 4;
        ctx.beginPath();
        ctx.arc(hx, pd * 0.12, 2.1, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      ctx.fillRect(-pw / 2, -pd / 2, pw, pd);
      ctx.strokeRect(-pw / 2, -pd / 2, pw, pd);

      // Architectural top-down details by furniture type
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      if (spec.modelType === 'bed') {
        ctx.fillRect(-pw / 2, -pd / 2, pw, 0.14 * scale);
        ctx.fillStyle = fin.duvetHex || '#ffffff';
        ctx.fillRect(-pw / 2 + 4, -pd / 2 + 0.16 * scale, pw - 8, pd * 0.22);
      } else if (spec.modelType === 'sofa' || spec.modelType === 'chair' || spec.modelType === 'bergmund_chair' || spec.modelType === 'ekedalen_chair' || spec.modelType === 'salon_chair' || spec.modelType === 'armchair') {
        if (spec.modelType === 'salon_chair') {
          ctx.fillStyle = fin.seatHex || '#ded5c5';
          ctx.beginPath();
          ctx.arc(0, 0, Math.min(pw, pd) * 0.44, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = fin.hex;
          ctx.lineWidth = Math.max(3, pd * 0.16);
          ctx.beginPath();
          ctx.arc(0, 0.02 * scale, Math.min(pw, pd) * 0.40, Math.PI * 0.92, Math.PI * 2.08);
          ctx.stroke();
          ctx.lineWidth = 1.2;
        } else {
          ctx.fillRect(-pw / 2, -pd / 2, pw, Math.max(4, pd * 0.18));
          if (spec.modelType === 'armchair') {
            ctx.fillRect(-pw / 2, -pd / 2, Math.max(3, pw * 0.14), pd * 0.85);
            ctx.fillRect(pw / 2 - Math.max(3, pw * 0.14), -pd / 2, Math.max(3, pw * 0.14), pd * 0.85);
          }
        }
      } else if (spec.modelType === 'pedestal_dining_table') {
        ctx.strokeStyle = 'rgba(0,0,0,0.22)';
        ctx.lineWidth = 1;
        ctx.strokeRect(-pw / 2 + 3, -pd / 2 + 3, pw - 6, pd - 6);
        for (const sx of [-1, 1]) {
          ctx.beginPath();
          ctx.arc(sx * pw * 0.27, 0, Math.max(4, pd * 0.14), 0, Math.PI * 2);
          ctx.stroke();
        }
      } else if (spec.modelType === 'desk' || spec.modelType === 'alex_desk') {
        ctx.fillRect(-pw / 2 + 4, -pd / 2 + 4, pw - 8, 3);
        if (spec.modelType === 'alex_desk') {
          ctx.strokeStyle = 'rgba(0,0,0,0.22)';
          ctx.strokeRect(-pw / 2 + 2, -pd / 2 + 2, Math.max(8, pw * 0.24), pd - 4);
        }
      } else if (spec.modelType === 'bookshelf' || spec.modelType === 'cube_shelf' || spec.modelType === 'dresser') {
        ctx.fillRect(-pw / 2, pd / 2 - Math.max(3, pd * 0.12), pw, Math.max(3, pd * 0.12));
        if (spec.modelType === 'cube_shelf') {
          for (let k = 1; k < 4; k++) {
            const dx = -pw / 2 + (pw * k) / 4;
            ctx.fillRect(dx - 0.5, -pd / 2, 1, pd);
          }
        }
      } else if (spec.modelType === 'rug_rect') {
        ctx.strokeStyle = spec.id === 'salong-heritage-rug' ? 'rgba(48, 52, 60, 0.42)' : 'rgba(0,0,0,0.16)';
        ctx.lineWidth = spec.id === 'salong-heritage-rug' ? 2.5 : 1;
        ctx.strokeRect(-pw / 2 + 4, -pd / 2 + 4, pw - 8, pd - 8);
        if (spec.id === 'salong-heritage-rug') {
          ctx.lineWidth = 1;
          ctx.strokeRect(-pw / 2 + 9, -pd / 2 + 9, pw - 18, pd - 18);
          ctx.beginPath();
          ctx.moveTo(0, -pd * 0.20);
          ctx.lineTo(pw * 0.20, 0);
          ctx.lineTo(0, pd * 0.20);
          ctx.lineTo(-pw * 0.20, 0);
          ctx.closePath();
          ctx.stroke();
        }
      }
    }

    // Label (skip on tiny items unless zoomed in; always keep horizontal/upright)
    if (pw > 26 && (pd > 16 || spec.wallMounted)) {
      ctx.save();
      ctx.rotate(-rad);
      ctx.fillStyle = spec.wallMounted ? '#0f172a' : '#0f172a';
      ctx.font = `600 ${Math.max(7.5, Math.min(10.5, scale * 0.21))}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (spec.wallMounted) {
        ctx.fillStyle = 'rgba(255,255,255,0.88)';
        ctx.fillRect(-20, -6, 40, 12);
        ctx.fillStyle = '#0f172a';
      }
      ctx.fillText(spec.series, 0, 0);
      ctx.restore();
    }

    // Selection handles (rotation at -Z + corner resize for resizable rugs)
    if (isSelected && !isGhost) {
      const handleY = -pd / 2 - 0.42 * scale;
      ctx.strokeStyle = '#2563eb';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(0, -pd / 2);
      ctx.lineTo(0, handleY);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, handleY, 6, 0, Math.PI * 2);
      ctx.fillStyle = '#2563eb';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();

      if (spec.resizable) {
        ctx.fillStyle = '#16a34a';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.8;
        ctx.fillRect(pw / 2 - 6, pd / 2 - 6, 12, 12);
        ctx.strokeRect(pw / 2 - 6, pd / 2 - 6, 12, 12);
      }
    }

    ctx.restore();
  }
}
