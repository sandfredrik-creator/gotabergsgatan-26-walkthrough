import * as THREE from 'three';

function makeSkyTexture(stops, withStars = false) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, c.height);
  for (const [offset, color] of stops) g.addColorStop(offset, color);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, c.width, c.height);

  if (withStars) {
    for (let i = 0; i < 240; i++) {
      const sx = (i * 197 + 43) % c.width;
      const sy = (i * 97 + 17) % Math.floor(c.height * 0.48);
      const r = i % 7 === 0 ? 1.5 : 0.85;
      ctx.fillStyle = `rgba(235, 244, 255, ${0.35 + (i % 5) * 0.13})`;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Soft Nordic coastal clouds high in the sky
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    for (let i = 0; i < 14; i++) {
      const cx = (i * 89 + 35) % c.width;
      const cy = 92 + (i % 4) * 34;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 52 + (i % 3) * 24, 10 + (i % 2) * 6, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// High-detail procedural brick / rendered plaster / rusticated granite facade texture
function makeFacadeTexture(baseHex, accentHex, style = 'brick') {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);

  if (style === 'brick') {
    const rowH = 14;
    const brickW = 34;
    for (let r = 0; r * rowH < 512; r++) {
      const y = r * rowH;
      const offset = (r % 2) * (brickW / 2);
      for (let x = -brickW; x < 512 + brickW; x += brickW) {
        const hash = Math.abs(Math.sin(r * 19.3 + x * 7.1));
        ctx.fillStyle = hash > 0.65 ? accentHex : baseHex;
        ctx.globalAlpha = 0.28 + hash * 0.25;
        ctx.fillRect(x + offset + 1.5, y + 1.5, brickW - 3, rowH - 3);
      }
      ctx.globalAlpha = 0.22;
      ctx.fillStyle = '#d8d2c6';
      ctx.fillRect(0, y, 512, 1.5);
    }
    ctx.globalAlpha = 1;
  } else if (style === 'ashlar') {
    const rowH = 42;
    const blockW = 86;
    for (let r = 0; r * rowH < 512; r++) {
      const y = r * rowH;
      const off = (r % 2) * (blockW / 2);
      for (let x = -blockW; x < 512 + blockW; x += blockW) {
        const v = Math.abs(Math.sin(r * 11.7 + x * 3.3));
        ctx.fillStyle = v > 0.5 ? accentHex : baseHex;
        ctx.fillRect(x + off + 2, y + 2, blockW - 4, rowH - 4);
        ctx.strokeStyle = 'rgba(40,42,46,0.28)';
        ctx.lineWidth = 2;
        ctx.strokeRect(x + off + 2, y + 2, blockW - 4, rowH - 4);
      }
    }
  } else {
    // Subtle sekelskifte rendered plaster grain
    for (let i = 0; i < 2400; i++) {
      const px = (i * 137) % 512;
      const py = (i * 269) % 512;
      ctx.fillStyle = i % 2 === 0 ? accentHex : 'rgba(255,255,255,0.14)';
      ctx.globalAlpha = 0.14;
      ctx.fillRect(px, py, 3, 3);
    }
    ctx.globalAlpha = 1;
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

// Procedural Gothenburg cobblestone / granite granite-paver sidewalk texture
function makeCobbleTexture(baseHex = '#888b8f', lineHex = '#61656b') {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = lineHex;
  ctx.fillRect(0, 0, 256, 256);
  const s = 16;
  for (let r = 0; r < 16; r++) {
    const off = (r % 2) * (s / 2);
    for (let col = -1; col < 17; col++) {
      const v = Math.abs(Math.sin(r * 13.1 + col * 5.7));
      ctx.fillStyle = baseHex;
      ctx.globalAlpha = 0.72 + v * 0.28;
      ctx.fillRect(col * s + off + 1, r * s + 1, s - 2, s - 2);
    }
  }
  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 18);
  return tex;
}

// Helper to build a detailed 1890s-1900s Lorensberg building block with T-post windows,
// stone lintels, belt cornices, balconies, pitched zinc/tile roof, dormers & chimneys
function addHistoricBuilding(root, opts) {
  const {
    cx,
    cz,
    w,
    d,
    groundY,
    floors = 5,
    floorH = 3.55,
    plinthH = 3.9,
    facadeMat,
    plinthMat,
    trimMat,
    roofMat,
    winDarkMat,
    winLitMat,
    mullionMat,
    balconyRailMat,
    faceDir = '-X', // '-X' (faces West street), '+Z' (faces South courtyard), '-Z' (faces North), '+X'
    hasBalconies = false,
    balconyFloors = [1, 2, 3],
    hasAwning = false,
    awningText = '',
    hasCornerCupola = false,
    cupolaSide = 1,
    cupolaMat = null,
    seed = 1,
  } = opts;

  const totalH = plinthH + (floors - 1) * floorH;
  const group = new THREE.Group();
  group.position.set(cx, groundY, cz);

  // Main upper masonry body
  const upperH = totalH - plinthH;
  const upperBody = new THREE.Mesh(new THREE.BoxGeometry(w, upperH, d), facadeMat);
  upperBody.position.set(0, plinthH + upperH / 2, 0);
  upperBody.receiveShadow = true;
  upperBody.castShadow = true;
  group.add(upperBody);

  // Rusticated stone plinth / ground floor
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, plinthH, d + 0.08), plinthMat);
  plinth.position.set(0, plinthH / 2, 0);
  plinth.receiveShadow = true;
  group.add(plinth);

  // Horizontal stone belt cornice above ground floor & eaves cornice at roofline
  const belt = new THREE.Mesh(new THREE.BoxGeometry(w + 0.24, 0.22, d + 0.24), trimMat);
  belt.position.set(0, plinthH + 0.04, 0);
  group.add(belt);

  const eaves = new THREE.Mesh(new THREE.BoxGeometry(w + 0.36, 0.34, d + 0.36), trimMat);
  eaves.position.set(0, totalH - 0.10, 0);
  group.add(eaves);

  // Steep pitched / mansard Gothenburg roof
  const roofH = 2.85;
  const roofTop = new THREE.Mesh(new THREE.BoxGeometry(w - 1.1, roofH, d - 1.1), roofMat);
  roofTop.position.set(0, totalH + roofH / 2 - 0.05, 0);
  group.add(roofTop);

  // Sloped front roof skirt + brick chimneys
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(w + 0.06, 0.42, d + 0.06), roofMat);
  skirt.position.set(0, totalH + 0.22, 0);
  group.add(skirt);

  const chimMat = new THREE.MeshStandardMaterial({ color: 0x7a483a, roughness: 0.9 });
  for (const frac of [-0.28, 0.26]) {
    const ch = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.85, 0.95), chimMat);
    if (faceDir === '-X' || faceDir === '+X') {
      ch.position.set(0, totalH + roofH + 0.65, d * frac);
    } else {
      ch.position.set(w * frac, totalH + roofH + 0.65, 0);
    }
    group.add(ch);
  }

  // Build facade windows along primary visible face
  const isAlongZ = faceDir === '-X' || faceDir === '+X';
  const spanLen = isAlongZ ? d : w;
  const halfDepth = (isAlongZ ? w : d) / 2;
  const faceSign = faceDir === '+X' || faceDir === '+Z' ? 1 : -1;
  const winCount = Math.max(3, Math.floor((spanLen - 2.2) / 3.1));
  const step = (spanLen - 2.4) / Math.max(1, winCount - 1);

  for (let f = 0; f < floors; f++) {
    const wy = f === 0 ? plinthH * 0.56 : plinthH + (f - 1) * floorH + floorH * 0.54;
    const winH = f === 0 ? 2.05 : f === floors - 1 ? 1.65 : 1.92;
    const winW = 1.24;

    for (let i = 0; i < winCount; i++) {
      const sPos = -spanLen / 2 + 1.2 + (winCount === 1 ? 0 : i * step);
      const isLit = ((i * 7 + f * 13 + seed * 5) % 5) === 0;
      const paneMat = isLit ? winLitMat : winDarkMat;

      const winGrp = new THREE.Group();
      if (isAlongZ) {
        winGrp.position.set(faceSign * (halfDepth + 0.04), wy, sPos);
        winGrp.rotation.y = faceSign > 0 ? Math.PI / 2 : -Math.PI / 2;
      } else {
        winGrp.position.set(sPos, wy, faceSign * (halfDepth + 0.04));
        winGrp.rotation.y = faceSign > 0 ? 0 : Math.PI;
      }

      // Recessed glazing
      const glass = new THREE.Mesh(new THREE.BoxGeometry(winW, winH, 0.06), paneMat);
      winGrp.add(glass);

      // Dark brown T-post wooden mullions
      const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.06, winH, 0.09), mullionMat);
      winGrp.add(vBar);
      const hBar = new THREE.Mesh(new THREE.BoxGeometry(winW, 0.06, 0.09), mullionMat);
      hBar.position.y = winH * 0.22;
      winGrp.add(hBar);

      // Carved stone lintel & window sill
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(winW + 0.26, 0.16, 0.14), trimMat);
      lintel.position.set(0, winH / 2 + 0.10, 0.03);
      winGrp.add(lintel);
      const sill = new THREE.Mesh(new THREE.BoxGeometry(winW + 0.20, 0.10, 0.15), trimMat);
      sill.position.set(0, -winH / 2 - 0.06, 0.04);
      winGrp.add(sill);

      // Stacked wrought-iron balconies on designated central bays
      if (hasBalconies && balconyFloors.includes(f) && (i === Math.floor(winCount / 2) || (winCount >= 6 && i === Math.floor(winCount / 2) - 1))) {
        const bSlab = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.13, 0.95), trimMat);
        bSlab.position.set(0, -winH / 2 - 0.12, 0.50);
        winGrp.add(bSlab);

        const bFront = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.92, 0.05), balconyRailMat);
        bFront.position.set(0, -winH / 2 + 0.36, 0.94);
        winGrp.add(bFront);

        for (const sx of [-1.04, 1.04]) {
          const bSide = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.92, 0.92), balconyRailMat);
          bSide.position.set(sx, -winH / 2 + 0.36, 0.48);
          winGrp.add(bSide);
        }
      }

      group.add(winGrp);
    }
  }

  // Attic dormers along roof edge
  for (let i = 0; i < Math.max(2, Math.floor(winCount / 2)); i++) {
    const sPos = -spanLen / 2 + 2.8 + i * ((spanLen - 5.6) / Math.max(1, Math.floor(winCount / 2) - 1));
    const dorm = new THREE.Group();
    if (isAlongZ) {
      dorm.position.set(faceSign * (halfDepth - 0.35), totalH + 1.15, sPos);
      dorm.rotation.y = faceSign > 0 ? Math.PI / 2 : -Math.PI / 2;
    } else {
      dorm.position.set(sPos, totalH + 1.15, faceSign * (halfDepth - 0.35));
      dorm.rotation.y = faceSign > 0 ? 0 : Math.PI;
    }
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.35, 1.45, 1.15), roofMat);
    dorm.add(body);
    const pane = new THREE.Mesh(new THREE.BoxGeometry(0.88, 1.0, 0.08), winDarkMat);
    pane.position.z = 0.56;
    dorm.add(pane);
    group.add(dorm);
  }

  // Restaurant awning (e.g. Restaurang 28+ black awning on Götabergsgatan 28)
  if (hasAwning && isAlongZ) {
    const awningMat = new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.85 });
    const awning = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.12, 4.6), awningMat);
    awning.position.set(faceSign * (halfDepth + 0.62), 2.85, -d * 0.18);
    awning.rotation.z = faceSign * -0.28;
    group.add(awning);

    if (awningText) {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 64;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#15171b';
      ctx.fillRect(0, 0, 256, 64);
      ctx.fillStyle = '#f2e6cf';
      ctx.font = 'bold 34px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(awningText, 128, 34);
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      const sign = new THREE.Mesh(
        new THREE.PlaneGeometry(2.4, 0.55),
        new THREE.MeshBasicMaterial({ map: tex })
      );
      sign.position.set(faceSign * (halfDepth + 1.24), 2.66, -d * 0.18);
      sign.rotation.y = faceSign > 0 ? Math.PI / 2 : -Math.PI / 2;
      group.add(sign);
    }
  }

  // Patinated verdigris-green copper corner turret / cupola (Engelbrektsgatan corner)
  if (hasCornerCupola && cupolaMat) {
    const turret = new THREE.Group();
    const tz = cupolaSide * (d / 2 - 1.4);
    const tx = faceSign * (w / 2 - 1.4);
    turret.position.set(tx, totalH, tz);
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(1.85, 1.95, 2.2, 12), trimMat);
    drum.position.y = 1.1;
    turret.add(drum);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(1.9, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), cupolaMat);
    dome.position.y = 2.15;
    turret.add(dome);
    const spire = new THREE.Mesh(new THREE.ConeGeometry(0.45, 2.8, 10), cupolaMat);
    spire.position.y = 4.9;
    turret.add(spire);
    group.add(turret);
  }

  root.add(group);
}

// Monumental Vasakyrkan (stone nave + square bell tower + clock faces + verdigris copper spire)
// Located SSW across Engelbrektsgatan from Götabergsgatan 26A
function buildVasakyrkan(root, groundY, copperMat, winLitMat) {
  const church = new THREE.Group();
  church.position.set(-54, groundY, 54);
  church.rotation.y = 0.24;

  const graniteMat = new THREE.MeshStandardMaterial({
    map: makeFacadeTexture('#a79276', '#8d7960', 'ashlar'),
    roughness: 0.90,
  });
  const archMat = new THREE.MeshStandardMaterial({ color: 0x3b352e, roughness: 0.75 });

  // Raised stone terrace plinth
  const base = new THREE.Mesh(new THREE.BoxGeometry(24, 2.2, 34), graniteMat);
  base.position.set(0, 1.1, 0);
  church.add(base);

  // Main stone nave
  const nave = new THREE.Mesh(new THREE.BoxGeometry(16, 12.5, 28), graniteMat);
  nave.position.set(0, 2.2 + 6.25, 0);
  nave.castShadow = true;
  church.add(nave);

  // Steep patinated green copper gable roof over nave
  const roofPrism = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 11.4, 8.8, 4), copperMat);
  roofPrism.rotation.y = Math.PI / 4;
  roofPrism.scale.set(1.02, 1.0, 1.72);
  roofPrism.position.set(0, 14.7 + 3.6, 0);
  church.add(roofPrism);

  // Tall square bell tower rising above southern Vasaparken treetops
  const tower = new THREE.Mesh(new THREE.BoxGeometry(7.8, 25.5, 7.8), graniteMat);
  tower.position.set(0, 2.2 + 12.75, -10.5);
  tower.castShadow = true;
  church.add(tower);

  // Arched belfry louver openings near top of tower
  for (const [rx, rz, rotY] of [
    [0, -3.94, Math.PI],
    [0, 3.94, 0],
    [3.94, 0, Math.PI / 2],
    [-3.94, 0, -Math.PI / 2],
  ]) {
    for (const off of [-1.8, -0.9, 0, 0.9, 1.8]) {
      const slot = new THREE.Mesh(new THREE.BoxGeometry(0.42, 2.3, 0.14), archMat);
      slot.position.set(
        rx + (Math.abs(rz) > 1 ? off : 0),
        24.6,
        -10.5 + rz + (Math.abs(rx) > 1 ? off : 0)
      );
      slot.rotation.y = rotY;
      church.add(slot);
    }

    // White circular clock face on tower
    const clockFace = new THREE.Mesh(
      new THREE.CylinderGeometry(1.15, 1.15, 0.12, 20),
      new THREE.MeshStandardMaterial({ color: 0xf4f1e6, roughness: 0.45 })
    );
    clockFace.rotation.x = Math.PI / 2;
    clockFace.rotation.z = rotY;
    clockFace.position.set(rx, 21.4, -10.5 + rz);
    church.add(clockFace);
  }

  // Iconic pyramidal verdigris-green copper spire
  const spire = new THREE.Mesh(new THREE.ConeGeometry(5.6, 12.2, 4), copperMat);
  spire.rotation.y = Math.PI / 4;
  spire.position.set(0, 27.7 + 6.1, -10.5);
  church.add(spire);

  // Small side apse turret with copper roof
  const apse = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 2.9, 10.5, 12), graniteMat);
  apse.position.set(7.5, 2.2 + 5.25, -9.5);
  church.add(apse);
  const apseCap = new THREE.Mesh(new THREE.ConeGeometry(3.1, 4.2, 12), copperMat);
  apseCap.position.set(7.5, 2.2 + 10.5 + 2.1, -9.5);
  church.add(apseCap);

  // Tall arched church windows along nave
  for (let wz = -6; wz <= 10; wz += 4.2) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.18, 4.6, 1.6), winLitMat);
    win.position.set(8.05, 8.8, wz);
    church.add(win);
  }

  root.add(church);
}

// Simple low-poly parked Scandinavian street car
function addParkedCar(root, x, y, z, rotY, bodyColorHex, winMat) {
  const car = new THREE.Group();
  car.position.set(x, y, z);
  car.rotation.y = rotY;

  const bodyMat = new THREE.MeshStandardMaterial({ color: bodyColorHex, roughness: 0.35, metalness: 0.45 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x1b1d20, roughness: 0.9 });

  const lower = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.62, 4.25), bodyMat);
  lower.position.y = 0.56;
  lower.castShadow = true;
  car.add(lower);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.56, 2.25), bodyMat);
  cabin.position.set(0, 1.12, -0.15);
  car.add(cabin);

  const glass = new THREE.Mesh(new THREE.BoxGeometry(1.59, 0.44, 1.98), winMat);
  glass.position.set(0, 1.13, -0.15);
  car.add(glass);

  for (const wx of [-0.85, 0.85]) {
    for (const wz of [-1.28, 1.28]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.22, 10), tireMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(wx, 0.31, wz);
      car.add(wheel);
    }
  }
  root.add(car);
}

// Realistic Gothenburg park & courtyard trees (oak/linden, Scots pine with reddish-brown upper trunk, Norway spruce)
function addTree(root, tx, baseY, tz, scale, species, mats) {
  if (species === 'pine') {
    const trunkH = 11.4 * scale;
    const lowerH = trunkH * 0.45;
    const upperH = trunkH * 0.55;
    const lowerTrunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22 * scale, 0.32 * scale, lowerH, 8),
      mats.darkBark
    );
    lowerTrunk.position.set(tx, baseY + lowerH / 2, tz);
    root.add(lowerTrunk);

    const upperTrunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14 * scale, 0.22 * scale, upperH, 8),
      mats.pineBark
    );
    upperTrunk.position.set(tx, baseY + lowerH + upperH / 2, tz);
    root.add(upperTrunk);

    const cy = baseY + trunkH;
    for (const [ox, oy, oz, rx, ry, rz] of [
      [0, 1.2, 0, 2.8, 1.45, 2.6],
      [-1.5, 0.4, 0.9, 2.1, 1.15, 2.0],
      [1.4, 0.6, -0.8, 2.0, 1.2, 2.1],
      [0.2, 2.1, 0.3, 1.9, 1.05, 1.8],
    ]) {
      const cap = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), mats.pineNeedle);
      cap.scale.set(rx * scale, ry * scale, rz * scale);
      cap.position.set(tx + ox * scale, cy + oy * scale, tz + oz * scale);
      cap.castShadow = true;
      cap.receiveShadow = true;
      root.add(cap);
    }
    return;
  }

  if (species === 'spruce') {
    const trunkH = 4.2 * scale;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16 * scale, 0.28 * scale, trunkH, 7), mats.darkBark);
    trunk.position.set(tx, baseY + trunkH / 2, tz);
    root.add(trunk);

    const tiers = [
      [3.8, 3.2, 4.4],
      [6.4, 2.6, 4.0],
      [8.8, 2.0, 3.6],
      [11.0, 1.4, 3.2],
      [12.8, 0.85, 2.5],
    ];
    for (const [ty, rad, h] of tiers) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(rad * scale, h * scale, 9), mats.spruceNeedle);
      cone.position.set(tx, baseY + ty * scale, tz);
      cone.castShadow = true;
      root.add(cone);
    }
    return;
  }

  // Broad deciduous oak / linden / maple
  const trunkH = 8.4 * scale;
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.20 * scale, 0.34 * scale, trunkH, 8), mats.darkBark);
  trunk.position.set(tx, baseY + trunkH / 2, tz);
  root.add(trunk);

  const lMat = species === 'linden' ? mats.leafBright : mats.leafDeep;
  const cy = baseY + trunkH;
  for (const [ox, oy, oz, r] of [
    [0, 2.2, 0, 2.7],
    [-1.6, 1.2, 1.1, 2.1],
    [1.6, 1.4, -1.0, 2.2],
    [0.5, 3.4, 0.5, 1.9],
    [-0.9, 2.8, -1.2, 1.8],
  ]) {
    const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(r * scale, 1), lMat);
    crown.position.set(tx + ox * scale, cy + oy * scale, tz + oz * scale);
    crown.castShadow = true;
    crown.receiveShadow = true;
    root.add(crown);
  }
}

export function buildExteriorEnvironment(root, mats, lightingRefs = null) {
  const skyTextures = {
    day: makeSkyTexture([
      [0.0, '#5a90c8'],
      [0.44, '#9cc2e6'],
      [0.62, '#dfecf6'],
      [1.0, '#c8d2da'],
    ]),
    evening: makeSkyTexture([
      [0.0, '#232b4f'],
      [0.34, '#7c4c72'],
      [0.56, '#e58852'],
      [0.72, '#f4ba7b'],
      [1.0, '#3e2d2c'],
    ]),
    night: makeSkyTexture(
      [
        [0.0, '#030712'],
        [0.48, '#0b152a'],
        [0.68, '#162542'],
        [1.0, '#070b14'],
      ],
      true
    ),
  };

  const skyDomeMat = new THREE.MeshBasicMaterial({
    map: skyTextures.day,
    side: THREE.BackSide,
    depthWrite: false,
  });
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(135, 28, 18), skyDomeMat);
  skyDome.position.set(-10, -2, -5);
  root.add(skyDome);

  if (lightingRefs) {
    lightingRefs.skyDomeMat = skyDomeMat;
    lightingRefs.skyTextures = skyTextures;
  }

  // Street level is 11.4 m below apartment floor -> Götabergsgatan 26A, 4th floor (vån 4)
  const groundY = -11.4;

  // Shared Gothenburg architectural materials
  const asphaltMat = new THREE.MeshStandardMaterial({ color: 0x5c6066, roughness: 0.92 });
  const cobbleMat = new THREE.MeshStandardMaterial({ map: makeCobbleTexture('#8d9096', '#676b72'), roughness: 0.88 });
  const curbMat = new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.82 });
  const rusticatedPlinthMat = new THREE.MeshStandardMaterial({
    map: makeFacadeTexture('#a4a5a0', '#8b8d88', 'ashlar'),
    roughness: 0.88,
  });
  const ownBrickMat = new THREE.MeshStandardMaterial({
    map: makeFacadeTexture('#d5c39c', '#c5b084', 'brick'),
    roughness: 0.84,
  });
  const brick24Mat = new THREE.MeshStandardMaterial({
    map: makeFacadeTexture('#b5664e', '#9c523c', 'brick'),
    roughness: 0.86,
  });
  const brick28Mat = new THREE.MeshStandardMaterial({
    map: makeFacadeTexture('#985543', '#7f4435', 'brick'),
    roughness: 0.86,
  });
  const plasterCreamMat = new THREE.MeshStandardMaterial({
    map: makeFacadeTexture('#e3d6b7', '#d2c29d', 'plaster'),
    roughness: 0.88,
  });
  const plasterRoseMat = new THREE.MeshStandardMaterial({
    map: makeFacadeTexture('#cfab97', '#bd9782', 'plaster'),
    roughness: 0.88,
  });
  const plasterWarmMat = new THREE.MeshStandardMaterial({
    map: makeFacadeTexture('#dad0bc', '#c8bda8', 'plaster'),
    roughness: 0.88,
  });
  const stoneTrimMat = new THREE.MeshStandardMaterial({ color: 0xd8d0be, roughness: 0.82 });
  const zincRoofMat = new THREE.MeshStandardMaterial({ color: 0x43494f, roughness: 0.58, metalness: 0.35 });
  const tileRoofMat = new THREE.MeshStandardMaterial({ color: 0x9c4d38, roughness: 0.85 });
  const verdigrisCopperMat = new THREE.MeshStandardMaterial({ color: 0x5c8f7b, roughness: 0.52, metalness: 0.25 });
  const mullionBrownMat = new THREE.MeshStandardMaterial({ color: 0x3b2a20, roughness: 0.72 });
  const blackIronMat = new THREE.MeshStandardMaterial({ color: 0x202528, roughness: 0.45, metalness: 0.65 });
  const winDarkMat = new THREE.MeshStandardMaterial({ color: 0x222c36, roughness: 0.22, metalness: 0.48 });
  const winLitMat = new THREE.MeshStandardMaterial({
    color: 0x2a3542,
    emissive: new THREE.Color(0xffc978),
    emissiveIntensity: 0,
    roughness: 0.25,
    metalness: 0.35,
  });
  if (lightingRefs) lightingRefs.streetWinLitMat = winLitMat;

  // Base city ground plane
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(220, 220), asphaltMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(-15, groundY, -5);
  ground.receiveShadow = true;
  root.add(ground);

  // =========================================================================
  // 1. GÖTABERGSGATAN 26A'S OWN LOWER STORIES (Floors 1–3 + rusticated plinth)
  // =========================================================================
  const lowerFacadeH = 11.32; // stops cleanly at y = -0.08 below 4th-floor slab
  const plinthH = 4.1;
  const upperLowerH = lowerFacadeH - plinthH;

  // Lower yellow-beige brick stories (Floors 2 & 3)
  const ownLowerWest = new THREE.Mesh(new THREE.BoxGeometry(13.2, upperLowerH, 10.6), ownBrickMat);
  ownLowerWest.position.set(6.2, groundY + plinthH + upperLowerH / 2, -5.0);
  ownLowerWest.receiveShadow = true;
  root.add(ownLowerWest);

  const ownLowerEast = new THREE.Mesh(new THREE.BoxGeometry(8.2, lowerFacadeH, 6.6), plasterWarmMat);
  ownLowerEast.position.set(16.6, groundY + lowerFacadeH / 2, -3.1);
  ownLowerEast.receiveShadow = true;
  root.add(ownLowerEast);

  // Rough-hewn light-grey granite ground floor plinth (råkopp)
  const ownPlinth = new THREE.Mesh(new THREE.BoxGeometry(13.34, plinthH, 10.74), rusticatedPlinthMat);
  ownPlinth.position.set(6.2, groundY + plinthH / 2, -5.0);
  root.add(ownPlinth);

  // Stone belt cornices & ornate lintels along lower stories
  for (const fy of [groundY + plinthH, -3.7, -7.4]) {
    const belt = new THREE.Mesh(new THREE.BoxGeometry(13.42, 0.18, 10.82), stoneTrimMat);
    belt.position.set(6.2, fy, -5.0);
    root.add(belt);
  }

  // Lower-story dark-brown T-post windows, arched ground-floor windows & verdigris balconies below our 4th-floor balcony
  for (const wy of [-2.0, -5.6, -9.2]) {
    for (const wz of [-9.0, -7.0, -4.3, -1.9]) {
      const lw = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.95, 1.28), (Math.round(wy + wz) % 2 === 0) ? winLitMat : winDarkMat);
      lw.position.set(-0.42, wy, wz);
      root.add(lw);
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 1.52), stoneTrimMat);
      lintel.position.set(-0.44, wy + 1.06, wz);
      root.add(lintel);
    }
    if (wy > -8.0) {
      // Stacked patinated green wrought-iron balconies below our 4th-floor kitchen balcony
      const lb = new THREE.Mesh(new THREE.BoxGeometry(1.54, 0.14, 2.69), stoneTrimMat);
      lb.position.set(-1.17, wy - 1.15, -9.05);
      root.add(lb);
      const lrail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.02, 2.69), mats.balconyRail);
      lrail.position.set(-1.92, wy - 0.62, -9.05);
      root.add(lrail);
      for (const bz of [-10.37, -7.73]) {
        const srail = new THREE.Mesh(new THREE.BoxGeometry(1.52, 1.02, 0.05), mats.balconyRail);
        srail.position.set(-1.17, wy - 0.62, bz);
        root.add(srail);
      }
    }
  }

  // =========================================================================
  // 2. NEIGHBORING LORENSBERG FACADES ALONG GÖTABERGSGATAN (North & South)
  // =========================================================================
  // Götabergsgatan 24 (immediately north: 5-story reddish-terracotta brick + black iron balconies)
  addHistoricBuilding(root, {
    cx: 6.2,
    cz: -23.0,
    w: 13.2,
    d: 24.6,
    groundY,
    floors: 5,
    facadeMat: brick24Mat,
    plinthMat: rusticatedPlinthMat,
    trimMat: stoneTrimMat,
    roofMat: zincRoofMat,
    winDarkMat,
    winLitMat,
    mullionMat: mullionBrownMat,
    balconyRailMat: blackIronMat,
    faceDir: '-X',
    hasBalconies: true,
    balconyFloors: [1, 2, 3],
    seed: 2,
  });

  // Across Kristinelundsgatan (NNW corner: light cream-yellow rendered facade + red terracotta tile roof)
  addHistoricBuilding(root, {
    cx: 6.6,
    cz: -56.0,
    w: 14.0,
    d: 26.0,
    groundY,
    floors: 5,
    facadeMat: plasterCreamMat,
    plinthMat: rusticatedPlinthMat,
    trimMat: stoneTrimMat,
    roofMat: tileRoofMat,
    winDarkMat,
    winLitMat,
    mullionMat: mullionBrownMat,
    balconyRailMat: blackIronMat,
    faceDir: '-X',
    hasBalconies: false,
    seed: 3,
  });

  // Götabergsgatan 26B / 28 (immediately south along street edge: warm reddish-brown brick,
  // Restaurang 28+ black awning, and verdigris copper corner cupola at Engelbrektsgatan).
  // Kept strictly along the street wing (x <= 6.2) so Aerial 3D Dollhouse view from South stays clear!
  addHistoricBuilding(root, {
    cx: 3.1,
    cz: 16.5,
    w: 7.0,
    d: 31.6,
    groundY,
    floors: 5,
    facadeMat: brick28Mat,
    plinthMat: rusticatedPlinthMat,
    trimMat: stoneTrimMat,
    roofMat: zincRoofMat,
    winDarkMat,
    winLitMat,
    mullionMat: mullionBrownMat,
    balconyRailMat: mats.balconyRail,
    faceDir: '-X',
    hasBalconies: true,
    balconyFloors: [1, 2, 3],
    hasAwning: true,
    awningText: '28+',
    hasCornerCupola: true,
    cupolaSide: 1,
    cupolaMat: verdigrisCopperMat,
    seed: 4,
  });

  // =========================================================================
  // 3. GÖTABERGSGATAN STREETSCAPE DIRECTLY BELOW (Width ~19 m)
  // =========================================================================
  // East stone-paver sidewalk (smågatsten) & granite curb along #24–#28
  const eastSidewalk = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.16, 130), cobbleMat);
  eastSidewalk.position.set(-2.1, groundY + 0.08, -8);
  eastSidewalk.receiveShadow = true;
  root.add(eastSidewalk);

  const eastCurb = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 130), curbMat);
  eastCurb.position.set(-3.86, groundY + 0.09, -8);
  root.add(eastCurb);

  // Dashed lane marking & white nose-in parking bay stripes along West (Vasaparken) edge
  const stripeMat = new THREE.MeshBasicMaterial({ color: 0xe2e5e9 });
  for (let wz = -54; wz <= 36; wz += 2.65) {
    // Angled/perpendicular parking stall dividers on park side (x = -13.6..-18.6)
    const stall = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 0.11), stripeMat);
    stall.rotation.x = -Math.PI / 2;
    stall.rotation.z = -0.22;
    stall.position.set(-16.1, groundY + 0.02, wz);
    root.add(stall);
  }

  // Crosswalk stripes at Kristinelundsgatan (z = -39) and Engelbrektsgatan (z = +38)
  for (const czCross of [-39, 38]) {
    for (let cx = -13.0; cx <= -4.5; cx += 1.05) {
      const bar = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 2.4), stripeMat);
      bar.rotation.x = -Math.PI / 2;
      bar.position.set(cx, groundY + 0.025, czCross);
      root.add(bar);
    }
  }

  // Parked cars: parallel along East curb + nose-in along West Vasaparken rock edge
  const carPalette = [0x2a313c, 0xc8ccd2, 0x1e293b, 0x5d6774, 0x7c2d36, 0x3b4e5a, 0xd8d5cc];
  [
    [-4.9, -24.0, 0],
    [-4.9, -15.5, 0],
    [-4.9, -6.2, Math.PI],
    [-4.9, 3.8, 0],
    [-4.9, 14.5, 0],
  ].forEach(([cx, cz, ry], i) => addParkedCar(root, cx, groundY, cz, ry, carPalette[i % carPalette.length], winDarkMat));

  [-30.5, -25.2, -19.8, -14.5, -9.2, -3.9, 1.4, 6.7, 12.0, 19.8, 25.2].forEach((cz, i) => {
    addParkedCar(root, -16.2, groundY, cz, Math.PI / 2 - 0.22, carPalette[(i + 2) % carPalette.length], winDarkMat);
  });

  // Overhead catenary-suspended Gothenburg pendant streetlamps strung across Götabergsgatan
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x5a6068, roughness: 0.5, metalness: 0.65 });
  const wireMat = new THREE.MeshBasicMaterial({ color: 0x2a2e33 });
  for (const lz of [-28, -13, 2, 17, 32]) {
    // Slender grey pole on the park edge (x = -19.0)
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.11, 7.6, 8), poleMat);
    pole.position.set(-19.0, groundY + 3.8, lz);
    root.add(pole);

    // Horizontal catenary suspension wire across Götabergsgatan to facade anchor
    const wire = new THREE.Mesh(new THREE.BoxGeometry(18.6, 0.025, 0.025), wireMat);
    wire.position.set(-9.7, groundY + 7.1, lz);
    root.add(wire);

    // Hanging streetlamp hood + glowing diffuser globe
    const hood = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.22, 10), poleMat);
    hood.position.set(-9.5, groundY + 6.96, lz);
    root.add(hood);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), winLitMat);
    bulb.position.set(-9.5, groundY + 6.82, lz);
    root.add(bulb);
  }

  // Blue Swedish parking sign ("P") & ticket machine along the Vasaparken parking strip
  const signPost = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.35, 8), poleMat);
  signPost.position.set(-18.6, groundY + 1.18, -6.5);
  root.add(signPost);
  const pSign = new THREE.Mesh(
    new THREE.BoxGeometry(0.05, 0.58, 0.44),
    new THREE.MeshStandardMaterial({ color: 0x1659a8, roughness: 0.4 })
  );
  pSign.position.set(-18.6, groundY + 2.25, -6.5);
  root.add(pSign);

  // =========================================================================
  // 4. DIRECTLY OPPOSITE WEST (x < -19.0) — VASAPARKEN GRANITE CLIFF & CANOPY
  // =========================================================================
  const graniteCliffMat = new THREE.MeshStandardMaterial({ color: 0x6f7370, roughness: 0.94 });
  const mossRockMat = new THREE.MeshStandardMaterial({ color: 0x5c6a57, roughness: 0.95 });
  const lawnMat = new THREE.MeshStandardMaterial({ color: 0x4e7b42, roughness: 0.95 });
  const gravelMat = new THREE.MeshStandardMaterial({ color: 0xc9beaa, roughness: 0.93 });

  // Rugged 3.2 m natural Gothenburg granite bedrock embankment rising directly behind the parked cars
  for (let i = 0; i < 24; i++) {
    const rz = -56 + i * 4.2;
    const h = 2.6 + Math.abs(Math.sin(i * 1.9)) * 1.5;
    const dRock = 4.9 + (i % 3) * 0.7;
    const wRock = 4.2 + (i % 2) * 1.4;
    const rock = new THREE.Mesh(
      new THREE.DodecahedronGeometry(1, 0),
      i % 3 === 0 ? mossRockMat : graniteCliffMat
    );
    rock.scale.set(wRock * 0.68, h * 0.65, dRock * 0.62);
    rock.position.set(-20.9 - (i % 2) * 0.6, groundY + h * 0.48, rz);
    rock.rotation.set(0.15 * (i % 3), i * 0.7, 0.1 * (i % 2));
    rock.receiveShadow = true;
    root.add(rock);
  }

  // Elevated Vasaparken grassy hilltop plateau & gentle slope above the granite cliff
  const parkY = groundY + 3.25; // sits ~8.15 m below our 4th floor window sill
  const parkPlateau = new THREE.Mesh(new THREE.BoxGeometry(64, 3.4, 118), lawnMat);
  parkPlateau.position.set(-54, groundY + 1.65, -8);
  parkPlateau.receiveShadow = true;
  root.add(parkPlateau);

  // Dark-iron Vasaparken cliff-rim railing along top of bedrock bluff
  const rimRailTop = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 98), blackIronMat);
  rimRailTop.position.set(-22.2, parkY + 0.92, -8);
  root.add(rimRailTop);
  const rimRailMid = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 98), blackIronMat);
  rimRailMid.position.set(-22.2, parkY + 0.48, -8);
  root.add(rimRailMid);
  for (let pz = -54; pz <= 38; pz += 3.2) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.98, 0.06), blackIronMat);
    post.position.set(-22.2, parkY + 0.49, pz);
    root.add(post);
  }

  // Winding Vasaparken gravel promenade & wooden benches atop the park plateau
  const mainParkPath = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 102), gravelMat);
  mainParkPath.rotation.x = -Math.PI / 2;
  mainParkPath.position.set(-32.5, parkY + 0.12, -8);
  mainParkPath.receiveShadow = true;
  root.add(mainParkPath);

  const crossParkPath = new THREE.Mesh(new THREE.PlaneGeometry(54, 2.8), gravelMat);
  crossParkPath.rotation.x = -Math.PI / 2;
  crossParkPath.rotation.z = 0.10;
  crossParkPath.position.set(-48, parkY + 0.13, -10);
  crossParkPath.receiveShadow = true;
  root.add(crossParkPath);

  const benchWood = new THREE.MeshStandardMaterial({ color: 0x7a5233, roughness: 0.82 });
  for (const bz of [-24, -12, 0, 12]) {
    const bench = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.48, 1.9), benchWood);
    bench.position.set(-30.0, parkY + 0.34, bz);
    root.add(bench);
  }

  // Distant Göteborgs universitet neoclassical main building glimpsed across Vasaparken (WNW)
  addHistoricBuilding(root, {
    cx: -84,
    cz: -28,
    w: 18,
    d: 52,
    groundY: parkY,
    floors: 4,
    floorH: 4.1,
    plinthH: 3.8,
    facadeMat: plasterCreamMat,
    plinthMat: rusticatedPlinthMat,
    trimMat: stoneTrimMat,
    roofMat: zincRoofMat,
    winDarkMat,
    winLitMat,
    mullionMat: mullionBrownMat,
    balconyRailMat: blackIronMat,
    faceDir: '+X',
    hasBalconies: false,
    seed: 7,
  });

  // Distant Vasastaden buildings along Aschebergsgatan beyond the far west edge of Vasaparken
  addHistoricBuilding(root, {
    cx: -88,
    cz: 18,
    w: 16,
    d: 36,
    groundY: parkY,
    floors: 5,
    facadeMat: brick24Mat,
    plinthMat: rusticatedPlinthMat,
    trimMat: stoneTrimMat,
    roofMat: tileRoofMat,
    winDarkMat,
    winLitMat,
    mullionMat: mullionBrownMat,
    balconyRailMat: blackIronMat,
    faceDir: '+X',
    seed: 8,
  });

  // Monumental Vasakyrkan (SSW across Engelbrektsgatan — visible above southern Vasaparken trees!)
  buildVasakyrkan(root, groundY, verdigrisCopperMat, winLitMat);

  // =========================================================================
  // 5. NORTH & EAST LORENSBERG ENCLOSED INNER COURTYARD (Bedrooms, Dining, WC)
  // =========================================================================
  // Granite cobble courtyard paving
  const courtPaving = new THREE.Mesh(new THREE.PlaneGeometry(34, 34), cobbleMat);
  courtPaving.rotation.x = -Math.PI / 2;
  courtPaving.position.set(20.5, groundY + 0.03, -18.0);
  courtPaving.receiveShadow = true;
  root.add(courtPaving);

  // Central green courtyard garden island bordered by granite curb & gravel path
  const courtLawn = new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.22, 12.5), lawnMat);
  courtLawn.position.set(20.0, groundY + 0.11, -18.2);
  courtLawn.receiveShadow = true;
  root.add(courtLawn);

  const hedgeMat = new THREE.MeshStandardMaterial({ color: 0x3b6335, roughness: 0.9 });
  for (const [hx, hz, hw, hd] of [
    [20.0, -12.1, 11.2, 0.45],
    [20.0, -24.3, 11.2, 0.45],
    [14.4, -18.2, 0.45, 11.8],
  ]) {
    const hedge = new THREE.Mesh(new THREE.BoxGeometry(hw, 0.72, hd), hedgeMat);
    hedge.position.set(hx, groundY + 0.46, hz);
    root.add(hedge);
  }

  // Courtyard bicycle shelter (cykelförråd) & wooden garden table/benches
  const bikeRoof = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.10, 2.3), zincRoofMat);
  bikeRoof.position.set(24.5, groundY + 2.35, -10.2);
  bikeRoof.rotation.x = 0.08;
  root.add(bikeRoof);
  for (const bx of [22.1, 26.9]) {
    for (const bz of [-11.2, -9.2]) {
      const bp = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.35, 8), blackIronMat);
      bp.position.set(bx, groundY + 1.18, bz);
      root.add(bp);
    }
  }
  const courtTable = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.74, 0.92), benchWood);
  courtTable.position.set(19.6, groundY + 0.56, -18.0);
  root.add(courtTable);

  // Courtyard warm globe lantern posts
  for (const [lx, lz] of [[15.2, -13.0], [24.2, -16.8], [18.5, -24.5]]) {
    const lp = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 3.2, 8), blackIronMat);
    lp.position.set(lx, groundY + 1.6, lz);
    root.add(lp);
    const globe = new THREE.Mesh(new THREE.SphereGeometry(0.20, 10, 10), winLitMat);
    globe.position.set(lx, groundY + 3.3, lz);
    root.add(globe);
  }

  // North courtyard wing (rear of #24 / Kristinelundsgatan corner wing — warm cream-ochre plaster)
  addHistoricBuilding(root, {
    cx: 22.0,
    cz: -33.5,
    w: 36.0,
    d: 11.0,
    groundY,
    floors: 5,
    facadeMat: plasterCreamMat,
    plinthMat: rusticatedPlinthMat,
    trimMat: stoneTrimMat,
    roofMat: tileRoofMat,
    winDarkMat,
    winLitMat,
    mullionMat: mullionBrownMat,
    balconyRailMat: blackIronMat,
    faceDir: '+Z',
    hasBalconies: true,
    balconyFloors: [1, 2, 3],
    seed: 5,
  });

  // East courtyard wing (rear of Chalmersgatan buildings — dusty rose-terracotta Gothenburg courtyard facade)
  addHistoricBuilding(root, {
    cx: 38.0,
    cz: -14.0,
    w: 12.0,
    d: 36.0,
    groundY,
    floors: 5,
    facadeMat: plasterRoseMat,
    plinthMat: rusticatedPlinthMat,
    trimMat: stoneTrimMat,
    roofMat: zincRoofMat,
    winDarkMat,
    winLitMat,
    mullionMat: mullionBrownMat,
    balconyRailMat: blackIronMat,
    faceDir: '-X',
    hasBalconies: true,
    balconyFloors: [1, 2, 3],
    seed: 6,
  });

  // =========================================================================
  // 6. MATURE VASAPARKEN & COURTYARD TREES (4th-floor canopy eye level!)
  // =========================================================================
  const treeMats = {
    darkBark: new THREE.MeshStandardMaterial({ color: 0x4c3f34, roughness: 0.92 }),
    pineBark: new THREE.MeshStandardMaterial({ color: 0x8e5638, roughness: 0.88 }),
    leafDeep: new THREE.MeshStandardMaterial({ color: 0x3f6739, roughness: 0.88 }),
    leafBright: new THREE.MeshStandardMaterial({ color: 0x568147, roughness: 0.86 }),
    pineNeedle: new THREE.MeshStandardMaterial({ color: 0x2f5334, roughness: 0.88 }),
    spruceNeedle: new THREE.MeshStandardMaterial({ color: 0x28472e, roughness: 0.90 }),
  };

  // Vasaparken front cliff rim & interior trees (planted atop parkY = -8.15 -> crowns rise to y = +1..+7, right at 4th-floor eye level!)
  const vasaparkenTrees = [
    // Immediate rim trees directly across Götabergsgatan from #26A's 4th-floor balcony & living room
    [-25.0, -24.0, 1.15, 'oak'],
    [-24.2, -14.5, 1.05, 'pine'],
    [-25.2, -6.8, 1.12, 'linden'],
    [-24.6, 1.2, 1.18, 'oak'],
    [-25.4, 10.5, 1.08, 'pine'],
    [-24.8, 20.5, 1.15, 'linden'],
    [-25.8, -33.5, 1.20, 'linden'],
    // Mid-park dense mixed canopy (oaks, lindens, Scots pines & Norway spruces)
    [-36.5, -28.0, 1.25, 'oak'],
    [-37.0, -17.5, 1.18, 'linden'],
    [-36.0, -8.5, 1.22, 'spruce'],
    [-37.5, 0.5, 1.20, 'pine'],
    [-36.5, 11.0, 1.25, 'oak'],
    [-38.0, 22.5, 1.18, 'spruce'],
    [-48.0, -22.0, 1.32, 'oak'],
    [-49.5, -9.5, 1.28, 'pine'],
    [-47.5, 4.0, 1.30, 'linden'],
    [-51.0, 17.0, 1.22, 'oak'],
    [-62.0, -14.0, 1.35, 'linden'],
    [-64.0, 2.0, 1.30, 'pine'],
  ];
  for (const [tx, tz, sc, sp] of vasaparkenTrees) {
    addTree(root, tx, parkY, tz, sc, sp, treeMats);
  }

  // Lorensberg inner courtyard trees (planted at courtyard groundY = -11.4 -> leafy crowns reach 3rd–4th floor windows)
  const courtyardTrees = [
    [15.8, -16.2, 1.18, 'linden'],
    [23.5, -19.5, 1.15, 'oak'],
    [18.8, -22.2, 1.05, 'linden'],
  ];
  for (const [tx, tz, sc, sp] of courtyardTrees) {
    addTree(root, tx, groundY, tz, sc, sp, treeMats);
  }
}
