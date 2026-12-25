import * as THREE from 'three';

function makeCanvasTexture(size, drawFn, repeatX = 1, repeatY = 1, linear = false) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  drawFn(ctx, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = linear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function drawWoodBlock(ctx, x, y, w, h, tone, horizontal, bumpMode = false) {
  ctx.fillStyle = tone;
  ctx.fillRect(x, y, w, h);

  ctx.strokeStyle = bumpMode ? 'rgba(180, 180, 180, 0.35)' : 'rgba(84, 52, 24, 0.17)';
  ctx.lineWidth = bumpMode ? 1.5 : 1.1;
  const lines = 6;
  for (let i = 1; i <= lines; i++) {
    ctx.beginPath();
    if (horizontal) {
      const gy = y + (i / (lines + 1)) * h;
      ctx.moveTo(x + 2, gy);
      ctx.bezierCurveTo(x + w * 0.33, gy + (i % 2 === 0 ? 1.4 : -1.4), x + w * 0.66, gy - (i % 2 === 0 ? 1.2 : -1.2), x + w - 2, gy);
    } else {
      const gx = x + (i / (lines + 1)) * w;
      ctx.moveTo(gx, y + 2);
      ctx.bezierCurveTo(gx + (i % 2 === 0 ? 1.4 : -1.4), y + h * 0.33, gx - (i % 2 === 0 ? 1.2 : -1.2), y + h * 0.66, gx, y + h - 2);
    }
    ctx.stroke();
  }

  ctx.strokeStyle = bumpMode ? 'rgb(45, 45, 45)' : 'rgba(70, 44, 20, 0.42)';
  ctx.lineWidth = bumpMode ? 2.4 : 1.4;
  ctx.strokeRect(x, y, w, h);
}

export function createMaterials() {
  // 1. Classic Oak Herringbone Parquet (color + bump + satin lacquer roughness)
  const buildHerringbone = (tones, bumpMode) => {
    const tex = makeCanvasTexture(1024, (ctx, s) => {
      const u = s / 6;
      let idx = 0;
      const drawWrapped = (x, y, w, h, horizontal) => {
        const tone = tones[(idx++ * 5 + 3) % tones.length];
        for (const ox of [0, -s]) {
          for (const oy of [0, -s]) {
            drawWoodBlock(ctx, x + ox, y + oy, w, h, tone, horizontal, bumpMode);
          }
        }
      };
      for (let k = 0; k < 6; k++) {
        drawWrapped(k * u, k * u, 3 * u, u, true);
        drawWrapped(k * u, ((k + 1) % 6) * u, u, 3 * u, false);
      }
    }, 1 / 0.54, 1 / 0.54, bumpMode);
    tex.rotation = Math.PI / 4;
    return tex;
  };

  const herringboneTex = buildHerringbone(
    ['#c59c6c', '#b98e5e', '#cea879', '#b08454', '#c09767', '#cba374'],
    false
  );
  const herringboneBump = buildHerringbone(
    ['#e0e0e0', '#d4d4d4', '#e8e8e8', '#cfcfcf', '#dcdcdc', '#e4e4e4'],
    true
  );
  const herringboneRough = buildHerringbone(
    ['#545454', '#666666', '#4c4c4c', '#6e6e6e', '#5a5a5a', '#606060'],
    true
  );

  // 2. 3-Strip Oak Plank Parquet (color + bump + satin roughness)
  const buildOakPlank = (tones, bumpMode) =>
    makeCanvasTexture(1024, (ctx, s) => {
      ctx.fillStyle = tones[0];
      ctx.fillRect(0, 0, s, s);
      const cols = 12;
      const colW = s / cols;
      for (let c = 0; c < cols; c++) {
        const x = c * colW;
        const numSegs = 2 + (c % 2);
        const offset = ((c * 193) % s);
        for (let seg = -1; seg <= numSegs; seg++) {
          const segH = s / numSegs;
          const y = seg * segH + offset;
          const tone = tones[(c * 7 + seg * 3 + 12) % tones.length];
          drawWoodBlock(ctx, x, y, colW, segH, tone, false, bumpMode);
        }
      }
    }, 1 / 1.1, 1 / 1.1, bumpMode);

  const oakPlankTex = buildOakPlank(
    ['#c9a06f', '#b88c5c', '#d1aa79', '#ae8252', '#c19665', '#cca474'],
    false
  );
  const oakPlankBump = buildOakPlank(
    ['#e2e2e2', '#d6d6d6', '#eaeaea', '#d0d0d0', '#dcdcdc', '#e5e5e5'],
    true
  );
  const oakPlankRough = buildOakPlank(
    ['#686868', '#787878', '#5e5e5e', '#808080', '#6c6c6c', '#727272'],
    true
  );

  // 3. Grey Speckled Terrazzo Stone (Entré, WC, WC/D)
  const terrazzoTex = makeCanvasTexture(1024, (ctx, s) => {
    ctx.fillStyle = '#9aa0a2';
    ctx.fillRect(0, 0, s, s);
    const chipColors = ['#b8bec0', '#7c8285', '#cfd4d6', '#666b6e', '#aeb4b5', '#dcdede'];
    for (let i = 0; i < 3200; i++) {
      const x = ((i * 197 + (i % 7) * 23) % s);
      const y = ((i * 313 + (i % 11) * 19) % s);
      const r = 1.6 + (i % 5) * 1.4;
      ctx.fillStyle = chipColors[i % chipColors.length];
      ctx.beginPath();
      ctx.ellipse(x, y, r, r * 0.72, (i * 0.6) % Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(62, 66, 70, 0.34)';
    ctx.lineWidth = 3;
    ctx.strokeRect(0, 0, s, s);
  }, 1 / 0.6, 1 / 0.6, false);

  const terrazzoBump = makeCanvasTexture(512, (ctx, s) => {
    ctx.fillStyle = '#dcdcdc';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 1400; i++) {
      const x = ((i * 197 + (i % 7) * 23) % s);
      const y = ((i * 313 + (i % 11) * 19) % s);
      ctx.fillStyle = i % 2 === 0 ? '#ededed' : '#cccccc';
      ctx.fillRect(x, y, 2, 2);
    }
    ctx.strokeStyle = '#383838';
    ctx.lineWidth = 4;
    ctx.strokeRect(0, 0, s, s);
  }, 1 / 0.6, 1 / 0.6, true);

  // 4. White Large-Format Stacked Bathroom Wall Tiles (glossy tile face + matte recessed grout)
  const bathWallTileTex = makeCanvasTexture(512, (ctx, s) => {
    ctx.fillStyle = '#f3f4f2';
    ctx.fillRect(0, 0, s, s);
    const cols = 2;
    const rows = 4;
    const cw = s / cols;
    const rh = s / rows;
    ctx.strokeStyle = '#c2c6c4';
    ctx.lineWidth = 4;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#f7f8f6' : '#f1f2f0';
        ctx.fillRect(c * cw, r * rh, cw, rh);
        ctx.strokeRect(c * cw, r * rh, cw, rh);
      }
    }
  }, 1 / 0.85, 1 / 0.95, false);

  const makeGridTileData = (cols, rows, faceVal, groutVal, lineW) =>
    makeCanvasTexture(512, (ctx, s) => {
      ctx.fillStyle = faceVal;
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = groutVal;
      ctx.lineWidth = lineW;
      const cw = s / cols;
      const rh = s / rows;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          ctx.strokeRect(c * cw, r * rh, cw, rh);
        }
      }
    }, cols === 2 ? 1 / 0.85 : 1 / 0.6, cols === 2 ? 1 / 0.95 : 1 / 0.6, true);

  const bathTileBump = makeGridTileData(2, 4, '#f0f0f0', '#484848', 5);
  const bathTileRough = makeGridTileData(2, 4, '#2a2a2a', '#dedede', 5);

  // 5. Kitchen White Square Tile Backsplash (glazed ceramic + recessed grout)
  const kitchenTileTex = makeCanvasTexture(256, (ctx, s) => {
    ctx.fillStyle = '#f6f6f4';
    ctx.fillRect(0, 0, s, s);
    const n = 4;
    const step = s / n;
    ctx.strokeStyle = '#cfd2cf';
    ctx.lineWidth = 2.5;
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#f8f8f6' : '#f3f3f0';
        ctx.fillRect(c * step, r * step, step, step);
        ctx.strokeRect(c * step, r * step, step, step);
      }
    }
  }, 1 / 0.6, 1 / 0.6, false);
  const kitchenTileBump = makeGridTileData(4, 4, '#f0f0f0', '#404040', 5);
  const kitchenTileRough = makeGridTileData(4, 4, '#242424', '#d8d8d8', 5);

  // 6. Cream Tonal Vertical-Striped Wallpaper (Grand Living Room)
  const stripedWallTex = makeCanvasTexture(256, (ctx, s) => {
    ctx.fillStyle = '#edece6';
    ctx.fillRect(0, 0, s, s);
    const stripes = 8;
    const sw = s / stripes;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#f1f0eb' : '#e4e3dc';
      ctx.fillRect(i * sw, 0, sw, s);
    }
  }, 2.5, 1, false);

  // 7. Smooth Matte Mineral Plaster for Painted Walls (color + subtle plaster bump)
  const plasterBump = makeCanvasTexture(256, (ctx, s) => {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 4200; i++) {
      const x = (i * 67 + (i % 13) * 19) % s;
      const y = (i * 113 + (i % 17) * 23) % s;
      ctx.fillStyle = i % 2 === 0 ? '#6e6e6e' : '#949494';
      ctx.fillRect(x, y, 2, 2);
    }
  }, 8, 8, true);

  const makeWallMat = (hex) => {
    const tex = makeCanvasTexture(256, (ctx, s) => {
      ctx.fillStyle = hex;
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 2400; i++) {
        const x = (i * 67 + (i % 13) * 19) % s;
        const y = (i * 113 + (i % 17) * 23) % s;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.006)' : 'rgba(255,255,255,0.008)';
        ctx.fillRect(x, y, 1, 1);
      }
    }, 6, 6, false);
    return new THREE.MeshStandardMaterial({
      map: tex,
      bumpMap: plasterBump,
      bumpScale: 0.002,
      roughness: 0.92,
      metalness: 0.01,
      envMapIntensity: 0.55,
    });
  };

  // 8. Dark Green-Grey Veined Marble + Polished Countertop Quartz
  const marbleTex = makeCanvasTexture(512, (ctx, s) => {
    ctx.fillStyle = '#47504b';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 44; i++) {
      ctx.strokeStyle = i % 3 === 0 ? 'rgba(225, 232, 226, 0.32)' : 'rgba(22, 28, 25, 0.40)';
      ctx.lineWidth = 1 + (i % 3);
      ctx.beginPath();
      let x = (i * 43) % s;
      let y = 0;
      ctx.moveTo(x, y);
      for (let step = 0; step < 12; step++) {
        x += ((step * 29 + i * 17) % 40) - 20;
        y += s / 12;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }, 1, 1, false);

  const quartzTex = makeCanvasTexture(256, (ctx, s) => {
    ctx.fillStyle = '#f2f2ef';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 900; i++) {
      const x = (i * 89) % s;
      const y = (i * 151) % s;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(180,180,175,0.22)' : 'rgba(255,255,255,0.38)';
      ctx.fillRect(x, y, 2, 1);
    }
  }, 4, 2, false);

  // 9. White Firebox Brick (color + recessed mortar bump)
  const fireboxBrickTex = makeCanvasTexture(256, (ctx, s) => {
    ctx.fillStyle = '#dcdad5';
    ctx.fillRect(0, 0, s, s);
    const rows = 6;
    const cols = 3;
    const rh = s / rows;
    const cw = s / cols;
    ctx.strokeStyle = '#6f6c66';
    ctx.lineWidth = 2.5;
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * (cw / 2);
      for (let c = -1; c <= cols; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#e3e1dc' : '#d5d2cc';
        ctx.fillRect(c * cw + off, r * rh, cw, rh);
        ctx.strokeRect(c * cw + off, r * rh, cw, rh);
      }
    }
  }, 1, 1, false);

  const fireboxBrickBump = makeCanvasTexture(256, (ctx, s) => {
    ctx.fillStyle = '#dedede';
    ctx.fillRect(0, 0, s, s);
    const rows = 6;
    const cols = 3;
    const rh = s / rows;
    const cw = s / cols;
    ctx.strokeStyle = '#383838';
    ctx.lineWidth = 3;
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * (cw / 2);
      for (let c = -1; c <= cols; c++) {
        ctx.strokeRect(c * cw + off, r * rh, cw, rh);
      }
    }
  }, 1, 1, true);

  return {
    floors: {
      herringbone: new THREE.MeshPhysicalMaterial({
        map: herringboneTex,
        bumpMap: herringboneBump,
        bumpScale: 0.0045,
        roughnessMap: herringboneRough,
        roughness: 0.9,
        metalness: 0.02,
        clearcoat: 0.24,
        clearcoatRoughness: 0.34,
        envMapIntensity: 1.05,
      }),
      oak_plank: new THREE.MeshPhysicalMaterial({
        map: oakPlankTex,
        bumpMap: oakPlankBump,
        bumpScale: 0.004,
        roughnessMap: oakPlankRough,
        roughness: 0.9,
        metalness: 0.02,
        clearcoat: 0.18,
        clearcoatRoughness: 0.38,
        envMapIntensity: 0.95,
      }),
      terrazzo: new THREE.MeshPhysicalMaterial({
        map: terrazzoTex,
        bumpMap: terrazzoBump,
        bumpScale: 0.0035,
        roughness: 0.38,
        metalness: 0.04,
        clearcoat: 0.26,
        clearcoatRoughness: 0.24,
        envMapIntensity: 1.1,
      }),
      balcony: new THREE.MeshStandardMaterial({
        color: 0x9aa0a3,
        bumpMap: plasterBump,
        bumpScale: 0.004,
        roughness: 0.88,
        metalness: 0.02,
      }),
    },
    walls: {
      cool_grey: makeWallMat('#c6c8c3'),
      greige: makeWallMat('#c9c4ba'),
      striped_wainscot: new THREE.MeshStandardMaterial({
        map: stripedWallTex,
        bumpMap: plasterBump,
        bumpScale: 0.0018,
        roughness: 0.88,
        envMapIntensity: 0.55,
      }),
      bath_tile: new THREE.MeshPhysicalMaterial({
        map: bathWallTileTex,
        bumpMap: bathTileBump,
        bumpScale: 0.005,
        roughnessMap: bathTileRough,
        roughness: 0.9,
        metalness: 0.03,
        clearcoat: 0.45,
        clearcoatRoughness: 0.16,
        envMapIntensity: 1.15,
      }),
      exterior: new THREE.MeshStandardMaterial({
        color: 0xdccaa5,
        bumpMap: plasterBump,
        bumpScale: 0.006,
        roughness: 0.9,
      }),
    },
    ceiling: new THREE.MeshStandardMaterial({ color: 0xf7f7f4, roughness: 0.94, envMapIntensity: 0.45 }),
    trim: new THREE.MeshStandardMaterial({ color: 0xf7f6f2, roughness: 0.34, metalness: 0.03, envMapIntensity: 0.75 }),
    doorWood: new THREE.MeshStandardMaterial({ color: 0xf5f4f0, roughness: 0.36, metalness: 0.03, envMapIntensity: 0.8 }),
    doorFront: new THREE.MeshStandardMaterial({ color: 0x5c5f5e, roughness: 0.52, metalness: 0.14, envMapIntensity: 0.75 }),
    glass: new THREE.MeshPhysicalMaterial({
      color: 0xdff1fa,
      transparent: true,
      opacity: 0.2,
      roughness: 0.04,
      metalness: 0.06,
      ior: 1.52,
      reflectivity: 0.92,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      envMapIntensity: 2.0,
      side: THREE.DoubleSide,
    }),
    kitchenCabinet: new THREE.MeshStandardMaterial({ color: 0xa4a7a4, roughness: 0.4, metalness: 0.04, envMapIntensity: 0.8 }),
    kitchenCabinetInset: new THREE.MeshStandardMaterial({ color: 0x999c99, roughness: 0.44, metalness: 0.04, envMapIntensity: 0.75 }),
    kitchenBacksplash: new THREE.MeshPhysicalMaterial({
      map: kitchenTileTex,
      bumpMap: kitchenTileBump,
      bumpScale: 0.004,
      roughnessMap: kitchenTileRough,
      roughness: 0.9,
      metalness: 0.03,
      clearcoat: 0.52,
      clearcoatRoughness: 0.14,
      envMapIntensity: 1.15,
    }),
    counterTop: new THREE.MeshPhysicalMaterial({
      map: quartzTex,
      roughness: 0.18,
      metalness: 0.04,
      clearcoat: 0.48,
      clearcoatRoughness: 0.14,
      envMapIntensity: 1.25,
    }),
    blackGlass: new THREE.MeshPhysicalMaterial({
      color: 0x15171a,
      roughness: 0.08,
      metalness: 0.35,
      clearcoat: 0.9,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.6,
    }),
    stoneSill: new THREE.MeshStandardMaterial({ color: 0x1d2022, roughness: 0.28, metalness: 0.18, envMapIntensity: 1.0 }),
    radiatorWhite: new THREE.MeshStandardMaterial({ color: 0xf4f5f4, roughness: 0.32, metalness: 0.15, envMapIntensity: 0.85 }),
    applianceSteel: new THREE.MeshStandardMaterial({ color: 0xc8cdd2, roughness: 0.22, metalness: 0.86, envMapIntensity: 1.35 }),
    applianceWhite: new THREE.MeshStandardMaterial({ color: 0xf6f7f8, roughness: 0.22, metalness: 0.12, envMapIntensity: 0.9 }),
    wardrobeWhite: new THREE.MeshStandardMaterial({ color: 0xf4f3ef, roughness: 0.38, metalness: 0.03, envMapIntensity: 0.75 }),
    wardrobeInset: new THREE.MeshStandardMaterial({ color: 0xebeae5, roughness: 0.44, metalness: 0.03, envMapIntensity: 0.7 }),
    porcelain: new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.12,
      metalness: 0.03,
      clearcoat: 0.65,
      clearcoatRoughness: 0.1,
      envMapIntensity: 1.2,
    }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xe3e7eb, roughness: 0.12, metalness: 0.94, envMapIntensity: 1.65 }),
    balconyRail: new THREE.MeshStandardMaterial({ color: 0x2f5d46, roughness: 0.42, metalness: 0.52, envMapIntensity: 1.0 }),
    marble: new THREE.MeshPhysicalMaterial({
      map: marbleTex,
      roughness: 0.22,
      metalness: 0.05,
      clearcoat: 0.55,
      clearcoatRoughness: 0.14,
      envMapIntensity: 1.3,
    }),
    fireboxBrick: new THREE.MeshStandardMaterial({
      map: fireboxBrickTex,
      bumpMap: fireboxBrickBump,
      bumpScale: 0.006,
      roughness: 0.78,
    }),
    firewood: new THREE.MeshStandardMaterial({
      color: 0x6b4c32,
      bumpMap: plasterBump,
      bumpScale: 0.008,
      roughness: 0.88,
    }),
  };
}

// =========================================================================
// NON-REFLECTIVE PROCEDURAL TEXTILE & FABRIC SYSTEM
// All textiles set specularIntensity=0, sheen=0, clearcoat=0, metalness=0,
// roughness=1.0, and envMapIntensity=0 so they never reflect light.
// =========================================================================

const _fabricBumpCache = new Map();
const _fabricAlbedoCache = new Map();
const _rugPairCache = new Map();

function seededNoise(i, salt = 0) {
  let n = Math.imul(i ^ (salt * 374761393), 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function parseRgb(hex) {
  const c = new THREE.Color(hex || '#cccccc');
  return [Math.round(c.r * 255), Math.round(c.g * 255), Math.round(c.b * 255)];
}

function shiftRgb(rgb, delta) {
  const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
  return `rgb(${clamp(rgb[0] + delta)}, ${clamp(rgb[1] + delta)}, ${clamp(rgb[2] + delta)})`;
}

function shiftRgbMul(rgb, mul, bias = 0) {
  const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
  return `rgb(${clamp(rgb[0] * mul + bias)}, ${clamp(rgb[1] * mul + bias)}, ${clamp(rgb[2] * mul + bias)})`;
}

export function scaleBoxMetricUVs(geo, bw, bh, bd, tilesPerMeter = 2.2) {
  const uv = geo.attributes.uv;
  if (!uv || uv.count !== 24) return geo;
  // Three.js BoxGeometry face order: +X (bd x bh), -X (bd x bh), +Y (bw x bd), -Y (bw x bd), +Z (bw x bh), -Z (bw x bh)
  const dims = [
    [bd, bh],
    [bd, bh],
    [bw, bd],
    [bw, bd],
    [bw, bh],
    [bw, bh],
  ];
  for (let f = 0; f < 6; f++) {
    const su = dims[f][0] * tilesPerMeter;
    const sv = dims[f][1] * tilesPerMeter;
    const base = f * 4;
    for (let v = 0; v < 4; v++) {
      const idx = base + v;
      uv.setXY(idx, uv.getX(idx) * su, uv.getY(idx) * sv);
    }
  }
  uv.needsUpdate = true;
  return geo;
}

export function getFabricBumpMap(style = 'linen') {
  if (_fabricBumpCache.has(style)) return _fabricBumpCache.get(style);

  const size = style === 'sheepskin' || style === 'velvet' ? 256 : 256;
  const tex = makeCanvasTexture(size, (ctx, s) => {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, s, s);

    if (style === 'linen' || style === 'cotton') {
      const pitch = style === 'cotton' ? 3 : 4;
      const contrast = style === 'cotton' ? 26 : 42;
      for (let y = 0; y < s; y += pitch) {
        const weftVar = (seededNoise(y, 11) - 0.5) * 14;
        for (let x = 0; x < s; x += pitch) {
          const warpOver = ((x / pitch + y / pitch) % 2) === 0;
          const slub = (seededNoise(x * 7 + y * 13, 19) - 0.5) * 16;
          const v = Math.max(20, Math.min(235, Math.round(128 + (warpOver ? contrast : -contrast) + weftVar + slub)));
          ctx.fillStyle = `rgb(${v},${v},${v})`;
          ctx.fillRect(x, y, pitch, pitch);
          // Subtle thread shadow groove along edge
          ctx.fillStyle = 'rgba(40,40,40,0.22)';
          ctx.fillRect(x, y + pitch - 1, pitch, 1);
          ctx.fillRect(x + pitch - 1, y, 1, pitch);
        }
      }
    } else if (style === 'melange' || style === 'twill') {
      const pitch = 4;
      for (let y = 0; y < s; y += pitch) {
        for (let x = 0; x < s; x += pitch) {
          const phase = ((x / pitch + y / pitch) % 4);
          const ridge = phase < 2 ? 36 : -34;
          const grain = (seededNoise(x * 17 + y * 29, 3) - 0.5) * 20;
          const v = Math.max(20, Math.min(235, Math.round(128 + ridge + grain)));
          ctx.fillStyle = `rgb(${v},${v},${v})`;
          ctx.fillRect(x, y, pitch, pitch);
        }
      }
    } else if (style === 'knit') {
      // Ribbed V-stitch wool knit relief
      const colW = 8;
      const rowH = 8;
      for (let y = 0; y < s; y += rowH) {
        for (let x = 0; x < s; x += colW) {
          const isRib = ((x / colW) % 2) === 0;
          ctx.fillStyle = isRib ? '#a6a6a6' : '#646464';
          ctx.fillRect(x + 1, y + 1, colW - 2, rowH - 2);
          ctx.fillStyle = '#484848';
          ctx.fillRect(x, y, 1, rowH);
        }
      }
    } else if (style === 'sheepskin') {
      ctx.fillStyle = '#5e5e5e';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 650; i++) {
        const cx = seededNoise(i, 1) * s;
        const cy = seededNoise(i, 2) * s;
        const r = 5 + seededNoise(i, 3) * 9;
        const lum = Math.round(135 + seededNoise(i, 4) * 95);
        for (const ox of [0, -s, s]) {
          for (const oy of [0, -s, s]) {
            const g = ctx.createRadialGradient(cx + ox, cy + oy, 1, cx + ox, cy + oy, r);
            g.addColorStop(0, `rgb(${lum},${lum},${lum})`);
            g.addColorStop(1, 'rgba(90,90,90,0)');
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(cx + ox, cy + oy, r, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    } else {
      // 'velvet' — ultra-fine brushed non-periodic matte pile
      for (let i = 0; i < 5200; i++) {
        const x = (seededNoise(i, 5) * s) | 0;
        const y = (seededNoise(i, 6) * s) | 0;
        const v = i % 2 === 0 ? '#989898' : '#6b6b6b';
        ctx.fillStyle = v;
        ctx.fillRect(x, y, 2, 2);
      }
    }
  }, 1, 1, true);

  _fabricBumpCache.set(style, tex);
  return tex;
}

export function getFabricAlbedoTex(style = 'linen', hex = '#d3c8b8', repeatX = 1, repeatY = 1) {
  const key = `${style}|${hex}|${repeatX}|${repeatY}`;
  if (_fabricAlbedoCache.has(key)) return _fabricAlbedoCache.get(key);

  const rgb = parseRgb(hex);
  const size = 256;
  const tex = makeCanvasTexture(size, (ctx, s) => {
    ctx.fillStyle = shiftRgbMul(rgb, 1.0, 0);
    ctx.fillRect(0, 0, s, s);

    if (style === 'linen' || style === 'cotton') {
      const pitch = style === 'cotton' ? 3 : 4;
      const amp = style === 'cotton' ? 0.045 : 0.095;
      for (let y = 0; y < s; y += pitch) {
        const rowShift = (seededNoise(y, 12) - 0.5) * amp;
        for (let x = 0; x < s; x += pitch) {
          const colShift = (seededNoise(x, 22) - 0.5) * amp;
          const over = ((x / pitch + y / pitch) % 2) === 0;
          const checker = over ? amp * 0.65 : -amp * 0.65;
          const slub = (seededNoise(x * 19 + y * 31, 33) - 0.5) * amp * 0.7;
          ctx.fillStyle = shiftRgbMul(rgb, 1 + rowShift + colShift + checker + slub);
          ctx.fillRect(x, y, pitch, pitch);
          // Delicate thread seam crease
          ctx.fillStyle = shiftRgbMul(rgb, 0.90);
          ctx.fillRect(x, y + pitch - 1, pitch, 1);
        }
      }
      if (style === 'linen') {
        // Organic horizontal linen slub threads
        for (let i = 0; i < 42; i++) {
          const sy = Math.floor(seededNoise(i, 44) * (s / pitch)) * pitch;
          const sx = seededNoise(i, 45) * s;
          const sl = 14 + seededNoise(i, 46) * 44;
          ctx.fillStyle = i % 2 === 0 ? shiftRgbMul(rgb, 1.10, 4) : shiftRgbMul(rgb, 0.86, -4);
          ctx.fillRect(sx, sy, sl, 2);
        }
      }
    } else if (style === 'melange' || style === 'twill') {
      const pitch = 4;
      const flecked = style === 'melange';
      for (let y = 0; y < s; y += pitch) {
        for (let x = 0; x < s; x += pitch) {
          const diag = ((x / pitch + y / pitch) % 4) < 2;
          const baseMul = diag ? 1.06 : 0.93;
          const fleck = (seededNoise(x * 23 + y * 41, 7) - 0.5) * (flecked ? 0.22 : 0.10);
          ctx.fillStyle = shiftRgbMul(rgb, baseMul + fleck, diag ? 2 : -2);
          ctx.fillRect(x, y, pitch, pitch);
        }
      }
      if (flecked) {
        // Fine Scandinavian melange contrast fibers
        for (let i = 0; i < 900; i++) {
          const fx = (seededNoise(i, 51) * s) | 0;
          const fy = (seededNoise(i, 52) * s) | 0;
          ctx.fillStyle = i % 3 === 0 ? shiftRgbMul(rgb, 1.18, 12) : shiftRgbMul(rgb, 0.78, -6);
          ctx.fillRect(fx, fy, 2, 1);
        }
      }
    } else if (style === 'knit') {
      const colW = 8;
      const rowH = 6;
      for (let y = 0; y < s; y += rowH) {
        for (let x = 0; x < s; x += colW) {
          const isRib = ((x / colW) % 2) === 0;
          const varAmt = (seededNoise(x * 13 + y * 7, 81) - 0.5) * 0.08;
          ctx.fillStyle = shiftRgbMul(rgb, (isRib ? 1.07 : 0.91) + varAmt);
          ctx.fillRect(x, y, colW, rowH);
          ctx.fillStyle = shiftRgbMul(rgb, 0.84);
          ctx.fillRect(x, y, 1, rowH);
        }
      }
    } else if (style === 'sheepskin') {
      ctx.fillStyle = shiftRgbMul(rgb, 0.90);
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 550; i++) {
        const cx = seededNoise(i, 61) * s;
        const cy = seededNoise(i, 62) * s;
        const r = 4 + seededNoise(i, 63) * 8;
        const mul = 0.88 + seededNoise(i, 64) * 0.20;
        ctx.fillStyle = shiftRgbMul(rgb, mul);
        for (const ox of [0, -s, s]) {
          for (const oy of [0, -s, s]) {
            ctx.beginPath();
            ctx.arc(cx + ox, cy + oy, r, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    } else {
      // 'velvet' — soft rich mottled textile variation with zero sheen
      for (let i = 0; i < 240; i++) {
        const cx = seededNoise(i, 71) * s;
        const cy = seededNoise(i, 72) * s;
        const r = 10 + seededNoise(i, 73) * 20;
        const mul = 0.94 + seededNoise(i, 74) * 0.12;
        ctx.fillStyle = shiftRgbMul(rgb, mul);
        ctx.globalAlpha = 0.16;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1.0;
      for (let i = 0; i < 2400; i++) {
        const x = (seededNoise(i, 75) * s) | 0;
        const y = (seededNoise(i, 76) * s) | 0;
        ctx.fillStyle = i % 2 === 0 ? shiftRgbMul(rgb, 1.06) : shiftRgbMul(rgb, 0.93);
        ctx.fillRect(x, y, 2, 2);
      }
    }
  }, repeatX, repeatY, false);

  _fabricAlbedoCache.set(key, tex);
  return tex;
}

export function createTextileMaterial(opts = {}) {
  const {
    style = 'linen',
    color = '#d3c8b8',
    repeatX = 1,
    repeatY = 1,
    bumpScale = null,
    transparent = false,
    opacity = 1.0,
    side = THREE.FrontSide,
    emissive = null,
    emissiveIntensity = 0,
  } = opts;

  const defaultBump =
    style === 'sheepskin' ? 0.011 :
    style === 'melange' || style === 'knit' ? 0.0065 :
    style === 'cotton' ? 0.003 :
    style === 'velvet' ? 0.0025 : 0.0055;

  const matOpts = {
    color: 0xffffff,
    map: getFabricAlbedoTex(style, color, repeatX, repeatY),
    bumpMap: getFabricBumpMap(style),
    bumpScale: bumpScale !== null ? bumpScale : defaultBump,
    roughness: 1.0,
    metalness: 0.0,
    specularIntensity: 0.0,
    sheen: 0.0,
    clearcoat: 0.0,
    envMapIntensity: 0.0,
    transparent,
    opacity,
    side,
  };
  if (emissive) {
    matOpts.emissive = new THREE.Color(emissive);
    matOpts.emissiveIntensity = emissiveIntensity;
  }
  return new THREE.MeshPhysicalMaterial(matOpts);
}

export function getRugTextures(rugStyle = 'braid_wool', baseHex = '#e6dfd1') {
  const key = `${rugStyle}|${baseHex}`;
  if (_rugPairCache.has(key)) return _rugPairCache.get(key);

  const rgb = parseRgb(baseHex);
  const size = 512;

  const map = makeCanvasTexture(size, (ctx, s) => {
    ctx.fillStyle = shiftRgbMul(rgb, 1.0);
    ctx.fillRect(0, 0, s, s);

    if (rugStyle === 'flatweave_stockholm') {
      // Crisp Scandinavian flatweave stripe bands & subtle geometric pattern
      const stripeHex = (rgb[0] + rgb[1] + rgb[2]) / 3 > 195
        ? '#4c4f54'
        : shiftRgbMul(rgb, 0.72);
      const bandH = s / 8;
      for (let b = 0; b < 8; b++) {
        if (b % 2 === 1) {
          ctx.fillStyle = stripeHex;
          ctx.globalAlpha = 0.86;
          ctx.fillRect(0, b * bandH + bandH * 0.28, s, bandH * 0.44);
        }
      }
      ctx.globalAlpha = 1.0;
      // Dense flatweave warp/weft yarns over the stripes
      for (let y = 0; y < s; y += 4) {
        ctx.fillStyle = (y / 4) % 2 === 0 ? 'rgba(255,255,255,0.11)' : 'rgba(0,0,0,0.10)';
        ctx.fillRect(0, y, s, 2);
      }
      for (let x = 0; x < s; x += 6) {
        ctx.fillStyle = (x / 6) % 2 === 0 ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.05)';
        ctx.fillRect(x, 0, 2, s);
      }
    } else if (rugStyle === 'jute') {
      // Natural twisted herringbone basketweave jute braids
      const cell = 16;
      for (let y = 0; y < s; y += cell) {
        for (let x = 0; x < s; x += cell) {
          const alt = (((x / cell) + (y / cell)) % 2) === 0;
          const v = (seededNoise(x * 13 + y * 19, 91) - 0.5) * 0.14;
          ctx.fillStyle = shiftRgbMul(rgb, (alt ? 1.06 : 0.90) + v);
          ctx.fillRect(x, y, cell, cell);
          // Sub-strand twist lines
          ctx.fillStyle = shiftRgbMul(rgb, 0.78);
          if (alt) {
            for (let k = 0; k < cell; k += 4) ctx.fillRect(x + k, y, 1, cell);
          } else {
            for (let k = 0; k < cell; k += 4) ctx.fillRect(x, y + k, cell, 1);
          }
        }
      }
    } else if (rugStyle === 'braid_wool') {
      // Braided wool cord rows with flecked melange yarns
      const rowH = 10;
      for (let y = 0; y < s; y += rowH) {
        const rowTone = (seededNoise(y, 102) - 0.5) * 0.08;
        ctx.fillStyle = shiftRgbMul(rgb, 1.0 + rowTone);
        ctx.fillRect(0, y, s, rowH);
        ctx.fillStyle = shiftRgbMul(rgb, 0.84);
        ctx.fillRect(0, y + rowH - 2, s, 2);
        // Chevron braid ticks
        for (let x = 0; x < s; x += 12) {
          const fleck = (seededNoise(x * 7 + y * 11, 103) - 0.5) * 0.14;
          ctx.fillStyle = shiftRgbMul(rgb, (x / 12) % 2 === 0 ? 1.08 + fleck : 0.93 + fleck);
          ctx.fillRect(x, y + 1, 9, rowH - 3);
        }
      }
    } else if (rugStyle === 'salon_heritage') {
      // Turn-of-the-century woven wool Persian/Kilim salon rug with triple framed border & central diamond medallion
      const lum = (rgb[0] + rgb[1] + rgb[2]) / 3;
      const borderCol = lum > 155 ? '#46525c' : '#e6dccb';
      const innerAccent = lum > 155 ? '#9c5b44' : '#c7b59a';
      const darkLine = shiftRgbMul(rgb, 0.52);

      // Soft warm muted vintage base field
      ctx.fillStyle = shiftRgbMul(rgb, 1.02);
      ctx.fillRect(0, 0, s, s);

      // Subtle fringed cream top/bottom woven selvedge strips
      ctx.fillStyle = '#ddd4c3';
      ctx.fillRect(0, 0, s, 8);
      ctx.fillRect(0, s - 8, s, 8);

      // Outer heritage border band
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 28;
      ctx.strokeRect(22, 22, s - 44, s - 44);

      // Delicate geometric guard borders
      ctx.strokeStyle = darkLine;
      ctx.lineWidth = 3;
      ctx.strokeRect(38, 38, s - 76, s - 76);
      ctx.strokeStyle = innerAccent;
      ctx.lineWidth = 6;
      ctx.strokeRect(46, 46, s - 92, s - 92);

      // Corner ornaments
      for (const [cx, cy] of [[68, 68], [s - 68, 68], [68, s - 68], [s - 68, s - 68]]) {
        ctx.fillStyle = borderCol;
        ctx.beginPath();
        ctx.moveTo(cx, cy - 18);
        ctx.lineTo(cx + 18, cy);
        ctx.lineTo(cx, cy + 18);
        ctx.lineTo(cx - 18, cy);
        ctx.closePath();
        ctx.fill();
      }

      // Layered stepped central salon medallion
      const drawDiamond = (rx, ry, fillStyle) => {
        ctx.fillStyle = fillStyle;
        ctx.beginPath();
        ctx.moveTo(s / 2, s / 2 - ry);
        ctx.lineTo(s / 2 + rx, s / 2);
        ctx.lineTo(s / 2, s / 2 + ry);
        ctx.lineTo(s / 2 - rx, s / 2);
        ctx.closePath();
        ctx.fill();
      };
      drawDiamond(112, 132, borderCol);
      drawDiamond(88, 104, innerAccent);
      drawDiamond(56, 68, shiftRgbMul(rgb, 0.94));
      drawDiamond(24, 30, darkLine);

      // Fine hand-knotted wool abrash texture overlay across entire rug
      for (let y = 0; y < s; y += 3) {
        const abrash = (seededNoise(y, 131) - 0.5) * 0.09;
        ctx.fillStyle = abrash >= 0 ? 'rgba(255,250,240,0.065)' : 'rgba(28,22,18,0.07)';
        ctx.fillRect(0, y, s, 2);
      }
      for (let i = 0; i < 6500; i++) {
        const x = (seededNoise(i, 132) * s) | 0;
        const y = (seededNoise(i, 133) * s) | 0;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.055)';
        ctx.fillRect(x, y, 2, 2);
      }
    } else {
      // 'tufted_wool' — lush cut-pile tufted wool flecks & heather
      for (let i = 0; i < 6500; i++) {
        const x = (seededNoise(i, 111) * s) | 0;
        const y = (seededNoise(i, 112) * s) | 0;
        const sz = 2 + (i % 3);
        const mul = 0.88 + seededNoise(i, 113) * 0.22;
        ctx.fillStyle = shiftRgbMul(rgb, mul);
        ctx.fillRect(x, y, sz, sz);
      }
    }
  }, 1, 1, false);

  const bump = makeCanvasTexture(256, (ctx, s) => {
    ctx.fillStyle = '#7c7c7c';
    ctx.fillRect(0, 0, s, s);
    if (rugStyle === 'jute') {
      const cell = 16;
      for (let y = 0; y < s; y += cell) {
        for (let x = 0; x < s; x += cell) {
          const alt = (((x / cell) + (y / cell)) % 2) === 0;
          ctx.fillStyle = alt ? '#b8b8b8' : '#585858';
          ctx.fillRect(x + 1, y + 1, cell - 2, cell - 2);
        }
      }
    } else if (rugStyle === 'braid_wool') {
      for (let y = 0; y < s; y += 8) {
        ctx.fillStyle = '#b4b4b4';
        ctx.fillRect(0, y + 1, s, 5);
        ctx.fillStyle = '#4a4a4a';
        ctx.fillRect(0, y + 6, s, 2);
      }
    } else if (rugStyle === 'flatweave_stockholm') {
      for (let y = 0; y < s; y += 4) {
        ctx.fillStyle = (y / 4) % 2 === 0 ? '#a8a8a8' : '#5a5a5a';
        ctx.fillRect(0, y, s, 2);
      }
    } else {
      for (let i = 0; i < 3600; i++) {
        const x = (seededNoise(i, 121) * s) | 0;
        const y = (seededNoise(i, 122) * s) | 0;
        ctx.fillStyle = i % 2 === 0 ? '#c0c0c0' : '#4a4a4a';
        ctx.fillRect(x, y, 2, 2);
      }
    }
  }, 1, 1, true);

  const pair = { map, bumpMap: bump };
  _rugPairCache.set(key, pair);
  return pair;
}
