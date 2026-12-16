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
