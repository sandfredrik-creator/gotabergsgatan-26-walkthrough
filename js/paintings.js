import * as THREE from 'three';

function paintCanvasMotif(motif, wPx = 512, hPx = 640) {
  const c = document.createElement('canvas');
  c.width = wPx;
  c.height = hPx;
  const ctx = c.getContext('2d');

  // Subtle linen paper/canvas ground
  ctx.fillStyle = '#f3efe6';
  ctx.fillRect(0, 0, wPx, hPx);

  if (motif === 'gothenburg_harbor') {
    const sky = ctx.createLinearGradient(0, 0, 0, hPx * 0.62);
    sky.addColorStop(0, '#465d75');
    sky.addColorStop(0.55, '#a8998c');
    sky.addColorStop(1, '#e8c49a');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, wPx, hPx * 0.62);

    // Soft coastal headland silhouette
    ctx.fillStyle = '#33404a';
    ctx.beginPath();
    ctx.moveTo(0, hPx * 0.62);
    ctx.lineTo(wPx * 0.28, hPx * 0.51);
    ctx.lineTo(wPx * 0.56, hPx * 0.56);
    ctx.lineTo(wPx * 0.85, hPx * 0.49);
    ctx.lineTo(wPx, hPx * 0.58);
    ctx.lineTo(wPx, hPx * 0.62);
    ctx.closePath();
    ctx.fill();

    // Water & painterly sun reflections
    const sea = ctx.createLinearGradient(0, hPx * 0.62, 0, hPx);
    sea.addColorStop(0, '#5a6e7d');
    sea.addColorStop(1, '#2a3742');
    ctx.fillStyle = sea;
    ctx.fillRect(0, hPx * 0.62, wPx, hPx * 0.38);

    ctx.fillStyle = 'rgba(246, 206, 152, 0.45)';
    for (let i = 0; i < 18; i++) {
      const ry = hPx * 0.64 + i * 11;
      const rw = 65 - i * 2.2;
      ctx.fillRect(wPx * 0.48 - rw / 2 + Math.sin(i) * 8, ry, Math.max(12, rw), 4);
    }

    // Two delicate sailboats
    ctx.fillStyle = '#f8f3ea';
    for (const [bx, by, sc] of [[wPx * 0.36, hPx * 0.61, 1], [wPx * 0.64, hPx * 0.60, 0.72]]) {
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + 18 * sc, by - 48 * sc);
      ctx.lineTo(bx + 26 * sc, by);
      ctx.closePath();
      ctx.fill();
    }
  } else if (motif === 'archipelago') {
    const grad = ctx.createLinearGradient(0, 0, 0, hPx);
    grad.addColorStop(0, '#72899b');
    grad.addColorStop(0.5, '#d9cbb8');
    grad.addColorStop(0.72, '#4a6070');
    grad.addColorStop(1, '#263440');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, wPx, hPx);

    ctx.fillStyle = 'rgba(242, 224, 194, 0.72)';
    ctx.beginPath();
    ctx.arc(wPx * 0.62, hPx * 0.38, wPx * 0.085, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#2d3b42';
    ctx.beginPath();
    ctx.moveTo(0, hPx * 0.62);
    ctx.quadraticCurveTo(wPx * 0.25, hPx * 0.54, wPx * 0.54, hPx * 0.61);
    ctx.quadraticCurveTo(wPx * 0.8, hPx * 0.55, wPx, hPx * 0.60);
    ctx.lineTo(wPx, hPx * 0.65);
    ctx.lineTo(0, hPx * 0.65);
    ctx.closePath();
    ctx.fill();
  } else if (motif === 'nordic_botanical' || motif === 'sage_botanical') {
    ctx.fillStyle = motif === 'sage_botanical' ? '#edeae0' : '#f4f0e6';
    ctx.fillRect(0, 0, wPx, hPx);
    const stemCol = motif === 'sage_botanical' ? '#4d6150' : '#3a4a3c';
    const leafCol = motif === 'sage_botanical' ? '#708771' : '#536e55';

    ctx.strokeStyle = stemCol;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(wPx * 0.5, hPx * 0.88);
    ctx.quadraticCurveTo(wPx * 0.44, hPx * 0.52, wPx * 0.56, hPx * 0.16);
    ctx.stroke();

    ctx.fillStyle = leafCol;
    for (let i = 0; i < 11; i++) {
      const t = 0.16 + i * 0.068;
      const sx = wPx * (0.49 + Math.sin(t * 3) * 0.03);
      const sy = hPx * (0.85 - t * 0.68);
      const side = i % 2 === 0 ? 1 : -1;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(side * 0.58);
      ctx.beginPath();
      ctx.ellipse(side * 42, 0, 44, 21, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  } else if (motif === 'terracotta_arc') {
    ctx.fillStyle = '#ece5d8';
    ctx.fillRect(0, 0, wPx, hPx);
    ctx.fillStyle = '#b85c42';
    ctx.beginPath();
    ctx.arc(wPx * 0.5, hPx * 0.48, wPx * 0.28, 0, Math.PI, true);
    ctx.fill();

    ctx.fillStyle = '#d49d6a';
    ctx.beginPath();
    ctx.arc(wPx * 0.62, hPx * 0.64, wPx * 0.18, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#242220';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(wPx * 0.22, hPx * 0.76);
    ctx.bezierCurveTo(wPx * 0.3, hPx * 0.26, wPx * 0.72, hPx * 0.28, wPx * 0.78, hPx * 0.74);
    ctx.stroke();
  } else if (motif === 'citrus_still_life') {
    ctx.fillStyle = '#efe9dc';
    ctx.fillRect(0, 0, wPx, hPx);
    // Warm sage ceramic pitcher + oranges on table line
    ctx.fillStyle = '#c8bfb0';
    ctx.fillRect(0, hPx * 0.7, wPx, hPx * 0.3);
    ctx.fillStyle = '#4e6b5e';
    ctx.beginPath();
    ctx.ellipse(wPx * 0.44, hPx * 0.56, wPx * 0.14, hPx * 0.18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(wPx * 0.38, hPx * 0.32, wPx * 0.12, hPx * 0.14);

    ctx.fillStyle = '#df8638';
    ctx.beginPath();
    ctx.arc(wPx * 0.65, hPx * 0.71, wPx * 0.085, 0, Math.PI * 2);
    ctx.arc(wPx * 0.76, hPx * 0.74, wPx * 0.065, 0, Math.PI * 2);
    ctx.fill();
  } else if (motif === 'linen_study_a' || motif === 'linen_study_b') {
    ctx.fillStyle = '#e7e0d3';
    ctx.fillRect(0, 0, wPx, hPx);
    ctx.fillStyle = motif === 'linen_study_a' ? '#363b40' : '#8f7256';
    ctx.fillRect(wPx * 0.18, hPx * 0.18, wPx * 0.64, hPx * 0.42);
    ctx.fillStyle = motif === 'linen_study_a' ? '#c29b6c' : '#363b40';
    ctx.beginPath();
    ctx.arc(wPx * 0.5, hPx * 0.66, wPx * 0.16, 0, Math.PI * 2);
    ctx.fill();
  } else if (motif === 'nordic_meadow' || motif === 'mist_horizon') {
    const bg = ctx.createLinearGradient(0, 0, 0, hPx);
    bg.addColorStop(0, motif === 'mist_horizon' ? '#ced8de' : '#d5dfd3');
    bg.addColorStop(0.65, '#eae7de');
    bg.addColorStop(1, motif === 'mist_horizon' ? '#7b8b87' : '#6f7e63');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, wPx, hPx);

    // Soft tree / birch silhouettes
    ctx.strokeStyle = motif === 'mist_horizon' ? 'rgba(65,78,76,0.45)' : '#e6e2d8';
    for (let i = 0; i < 6; i++) {
      ctx.lineWidth = 6 + (i % 3) * 3;
      const x = wPx * (0.14 + i * 0.14);
      ctx.beginPath();
      ctx.moveTo(x, hPx * 0.85);
      ctx.lineTo(x + (i % 2 === 0 ? 12 : -10), hPx * 0.12);
      ctx.stroke();
    }
  } else {
    // minimalist_line
    ctx.fillStyle = '#f2ede3';
    ctx.fillRect(0, 0, wPx, hPx);
    ctx.strokeStyle = '#25272a';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(wPx * 0.5, hPx * 0.5, Math.min(wPx, hPx) * 0.25, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(wPx * 0.2, hPx * 0.62);
    ctx.bezierCurveTo(wPx * 0.4, hPx * 0.25, wPx * 0.65, hPx * 0.72, wPx * 0.82, hPx * 0.34);
    ctx.stroke();
  }

  // Subtle impasto/canvas weave overlay
  ctx.fillStyle = 'rgba(0,0,0,0.025)';
  for (let y = 0; y < hPx; y += 3) ctx.fillRect(0, y, wPx, 1);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

const PAINTING_SPECS = [
  // West Living Room (VARDAGSRUM L)
  { x: 1.10, y: 1.70, z: -5.62, rotY: 0, w: 0.78, h: 1.02, motif: 'nordic_botanical', frameHex: '#8d6b47', mat: true },
  { x: 5.20, y: 1.68, z: -5.62, rotY: 0, w: 1.28, h: 0.86, motif: 'archipelago', frameHex: '#5b442f', mat: true },
  { x: 7.60, y: 1.68, z: -4.78, rotY: -Math.PI / 2, w: 0.74, h: 0.94, motif: 'terracotta_arc', frameHex: '#25272a', mat: true },

  // Kitchen Breakfast Nook (KÖK)
  { x: 1.12, y: 1.66, z: -5.78, rotY: Math.PI, w: 0.66, h: 0.84, motif: 'citrus_still_life', frameHex: '#9c7850', mat: true },

  // Grand Dining Room (VARDAGSRUM R)
  { x: 10.38, y: 1.80, z: -0.01, rotY: Math.PI, w: 1.54, h: 0.98, motif: 'gothenburg_harbor', frameHex: '#63472c', mat: true },
  { x: 12.85, y: 1.72, z: -4.35, rotY: -Math.PI / 2, w: 0.66, h: 0.90, motif: 'linen_study_a', frameHex: '#26282c', mat: true },
  { x: 12.85, y: 1.72, z: -3.45, rotY: -Math.PI / 2, w: 0.66, h: 0.90, motif: 'linen_study_b', frameHex: '#26282c', mat: true },
  { x: 9.30, y: 1.72, z: -7.17, rotY: 0, w: 0.94, h: 0.72, motif: 'nordic_meadow', frameHex: '#8d6b47', mat: true },

  // Hall (HALL)
  { x: 9.35, y: 1.66, z: -9.20, rotY: 0, w: 0.98, h: 0.64, motif: 'minimalist_line', frameHex: '#8d6b47', mat: true },

  // Master Bedroom (SOVRUM L) & Guest Bedroom (SOVRUM R)
  { x: 16.54, y: 1.68, z: -4.35, rotY: -Math.PI / 2, w: 0.78, h: 0.98, motif: 'mist_horizon', frameHex: '#9c7850', mat: true },
  { x: 16.70, y: 1.68, z: -4.55, rotY: Math.PI / 2, w: 0.70, h: 0.88, motif: 'sage_botanical', frameHex: '#8d6b47', mat: true },
];

export function buildWallPaintings() {
  const group = new THREE.Group();
  group.name = 'WallPaintingsGroup';

  const matBoardMat = new THREE.MeshStandardMaterial({ color: 0xf6f3ec, roughness: 0.9 });

  for (const sp of PAINTING_SPECS) {
    const pg = new THREE.Group();
    pg.position.set(sp.x, sp.y, sp.z);
    pg.rotation.y = sp.rotY;

    const frameMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(sp.frameHex),
      roughness: 0.42,
      metalness: 0.08,
      envMapIntensity: 0.9,
    });

    const frameDepth = 0.032;
    const frameThick = 0.028;

    // 4 gallery frame moldings around perimeter
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(sp.w, frameThick, frameDepth), frameMat);
    topBar.position.set(0, sp.h / 2 - frameThick / 2, frameDepth / 2);
    topBar.castShadow = true;
    pg.add(topBar);

    const botBar = new THREE.Mesh(new THREE.BoxGeometry(sp.w, frameThick, frameDepth), frameMat);
    botBar.position.set(0, -sp.h / 2 + frameThick / 2, frameDepth / 2);
    botBar.castShadow = true;
    pg.add(botBar);

    const leftBar = new THREE.Mesh(new THREE.BoxGeometry(frameThick, sp.h - frameThick * 2, frameDepth), frameMat);
    leftBar.position.set(-sp.w / 2 + frameThick / 2, 0, frameDepth / 2);
    leftBar.castShadow = true;
    pg.add(leftBar);

    const rightBar = new THREE.Mesh(new THREE.BoxGeometry(frameThick, sp.h - frameThick * 2, frameDepth), frameMat);
    rightBar.position.set(sp.w / 2 - frameThick / 2, 0, frameDepth / 2);
    rightBar.castShadow = true;
    pg.add(rightBar);

    // Off-white passepartout matboard
    const innerW = sp.w - frameThick * 2;
    const innerH = sp.h - frameThick * 2;
    const matMesh = new THREE.Mesh(new THREE.PlaneGeometry(innerW, innerH), matBoardMat);
    matMesh.position.set(0, 0, 0.012);
    matMesh.receiveShadow = true;
    pg.add(matMesh);

    // Artwork print/canvas inside matboard with subtle protective glass gloss
    const artW = sp.mat ? innerW * 0.78 : innerW;
    const artH = sp.mat ? innerH * 0.78 : innerH;
    const artTex = paintCanvasMotif(sp.motif, Math.round(artW * 520), Math.round(artH * 520));
    const artMat = new THREE.MeshPhysicalMaterial({
      map: artTex,
      roughness: 0.24,
      clearcoat: 0.45,
      clearcoatRoughness: 0.18,
      envMapIntensity: 0.9,
    });
    const artMesh = new THREE.Mesh(new THREE.PlaneGeometry(artW, artH), artMat);
    artMesh.position.set(0, 0, 0.016);
    pg.add(artMesh);

    group.add(pg);
  }

  return group;
}
