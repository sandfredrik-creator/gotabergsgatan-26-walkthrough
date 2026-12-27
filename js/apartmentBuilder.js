import * as THREE from 'three';
import { buildWallPaintings } from './paintings.js';
import {
  BALCONY,
  CEILING_HEIGHT,
  FIXTURES,
  GRID_STEP,
  KITCHEN_FLOOR_ELEVATION,
  KITCHEN_THRESHOLDS,
  MODULE,
  ROOMS,
  WALLS,
  getBoundingBox,
  getRoomAt,
  getRoomMeasurements,
} from './floorplan.js';
import { createMaterials, createTextileMaterial, scaleBoxMetricUVs } from './textures.js';

function createRoomShape(poly, invertZ = true) {
  const shape = new THREE.Shape();
  poly.forEach(([x, z], idx) => {
    const sy = invertZ ? -z : z;
    if (idx === 0) shape.moveTo(x, sy);
    else shape.lineTo(x, sy);
  });
  shape.closePath();
  return shape;
}

export function buildApartment(scene) {
  const mats = createMaterials();
  const root = new THREE.Group();
  root.name = 'ApartmentRoot';

  const wallColliders = []; // { ax, az, bx, bz, halfThick }
  const boxColliders = [];  // { minX, maxX, minZ, maxZ }
  const interactiveDoors = [];
  const interactiveCabinets = [];
  const lightingRefs = {
    ceilingLights: [],
    spotRows: [],
    windowLights: [],
    underCabLight: null,
    hearthLight: null,
    emberMat: null,
    skyDomeMat: null,
    skyTextures: {},
    streetWinLitMat: null,
  };

  // --- 1. FLOORS & CEILINGS ---
  for (const room of ROOMS) {
    const floorShape = createRoomShape(room.polygon, true);
    const floorGeo = new THREE.ShapeGeometry(floorShape);
    const floorMat = mats.floors[room.floorType] || mats.floors.oak_plank;
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.y = room.floorElevation ?? (room.outdoor ? -0.04 : 0);
    floorMesh.receiveShadow = true;
    root.add(floorMesh);

    if (!room.outdoor) {
      const ceilShape = createRoomShape(room.polygon, false);
      const ceilGeo = new THREE.ShapeGeometry(ceilShape);
      const ceilMesh = new THREE.Mesh(ceilGeo, mats.ceiling);
      ceilMesh.rotation.x = Math.PI / 2;
      ceilMesh.position.y = CEILING_HEIGHT;
      root.add(ceilMesh);
    }
  }

  // Raised solid-oak doorway thresholds (4 cm kitchen step) in KÖK doorways
  buildKitchenThresholds(root, mats);

  // Decorative ceiling stucco moldings & rosettes in the two Living Rooms (Photos 14, 15, 16, 18)
  buildCeilingDecor(root, mats);

  // Balcony slab & green wrought-iron railing (Photo 3)
  buildBalcony(root, mats, wallColliders);

  // --- 2. WALLS, MOLDINGS, WAINSCOTING, WINDOWS & DOORS ---
  for (const wall of WALLS) {
    const [x1, z1] = wall.p1;
    const [x2, z2] = wall.p2;
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 1e-4) continue;

    const ux = dx / len;
    const uz = dz / len;
    const angle = Math.atan2(-uz, ux);
    const thick = wall.thickness;

    // Local +Z normal -> (-uz, ux), Local -Z normal -> (+uz, -ux)
    const sampleDist = thick / 2 + 0.16;
    const sampleSideRoomsAt = (t) => {
      const mx = x1 + ux * t;
      const mz = z1 + uz * t;
      return {
        roomPlusZ: getRoomAt(mx - uz * sampleDist, mz + ux * sampleDist),
        roomMinusZ: getRoomAt(mx + uz * sampleDist, mz - ux * sampleDist),
      };
    };

    const resolveWallMat = (room) => {
      if (!room || room.outdoor) return mats.walls.exterior;
      return mats.walls[room.wallTheme] || mats.walls.cool_grey;
    };

    const openings = [...(wall.openings || [])].sort((a, b) => a.start - b.start);

    const emitTrimSide = (segS, segE, segLen, mid, yBot, yTop, room, sideSign, normX, normZ, dirX, dirZ, faceDist, faceRotY) => {
      if (!room || room.outdoor) return;
      const zOff = sideSign * (faceDist + 0.008);

      // Skirting board
      if (yBot < 0.05 && room.wallTheme !== 'bath_tile') {
        const floorY = room.floorElevation || 0;
        const skirtH = room.id.startsWith('vardagsrum') ? 0.21 : 0.16;
        const skirtMat = room.id === 'wc' ? mats.floors.terrazzo : mats.trim;
        const skirt = new THREE.Mesh(
          new THREE.BoxGeometry(segLen, skirtH, 0.018),
          skirtMat
        );
        skirt.position.set(
          x1 + ux * mid + normX * zOff,
          floorY + skirtH / 2,
          z1 + uz * mid + normZ * zOff
        );
        skirt.rotation.y = faceRotY;
        skirt.receiveShadow = true;
        root.add(skirt);
      }

      // Raised-panel wainscoting (bröstpanel) in VARDAGSRUM R (Photos 14, 16)
      if (yBot < 0.05 && room.wallTheme === 'striped_wainscot') {
        const fullWain = yTop >= 1.22;
        const wainH = Math.min(1.22, yTop);
        if (wainH > 0.26) {
          const baseBoard = new THREE.Mesh(
            new THREE.BoxGeometry(segLen, wainH - 0.18, 0.016),
            mats.trim
          );
          baseBoard.position.set(
            x1 + ux * mid + normX * zOff,
            0.18 + (wainH - 0.18) / 2,
            z1 + uz * mid + normZ * zOff
          );
          baseBoard.rotation.y = faceRotY;
          baseBoard.receiveShadow = true;
          root.add(baseBoard);

          if (fullWain) {
            const rail = new THREE.Mesh(
              new THREE.BoxGeometry(segLen, 0.045, 0.032),
              mats.trim
            );
            const railOff = sideSign * (faceDist + 0.016);
            rail.position.set(
              x1 + ux * mid + normX * railOff,
              wainH,
              z1 + uz * mid + normZ * railOff
            );
            rail.rotation.y = faceRotY;
            root.add(rail);
          }

          const panelH = fullWain ? 0.68 : Math.max(0.18, wainH - 0.34);
          const panelY = fullWain ? 0.70 : 0.18 + (wainH - 0.18) / 2;
          const panelCount = Math.max(1, Math.floor(segLen / 0.52));
          const step = segLen / panelCount;
          for (let i = 0; i < panelCount; i++) {
            const pMid = segS + (i + 0.5) * step;
            const pw = step - 0.10;
            if (pw > 0.12) {
              const pFrame = new THREE.Mesh(
                new THREE.BoxGeometry(pw, panelH, 0.012),
                mats.trim
              );
              const pxOff = sideSign * (faceDist + 0.020);
              pFrame.position.set(
                x1 + ux * pMid + normX * pxOff,
                panelY,
                z1 + uz * pMid + normZ * pxOff
              );
              pFrame.rotation.y = faceRotY;
              root.add(pFrame);
            }
          }
        }
      }

      // Stepped crown molding at 3.50m ceiling (except plain bedrooms/bath)
      if (yTop > CEILING_HEIGHT - 0.05 && !room.id.startsWith('sovrum') && room.id !== 'wcd') {
        const crownH = room.id.startsWith('vardagsrum') ? 0.16 : 0.11;
        const crownD = room.id.startsWith('vardagsrum') ? 0.09 : 0.05;
        const crown = new THREE.Mesh(
          new THREE.BoxGeometry(segLen, crownH, crownD),
          mats.trim
        );
        const cOff = sideSign * (faceDist + crownD / 2 - 0.005);
        crown.position.set(
          x1 + ux * mid + normX * cOff,
          CEILING_HEIGHT - crownH / 2,
          z1 + uz * mid + normZ * cOff
        );
        crown.rotation.y = faceRotY;
        root.add(crown);
      }
    };

    const emitWallSegment = (s, e, yBot, yTop, roomPlusZ, roomMinusZ) => {
      const segLen = e - s;
      const h = yTop - yBot;
      if (segLen <= 0.002 || h <= 0.002) return;
      const mid = (s + e) / 2;
      const matPlusZ = resolveWallMat(roomPlusZ);
      const matMinusZ = resolveWallMat(roomMinusZ);
      const endPosRoom = !wall.exterior && e >= len - 0.01 ? getRoomAt(x2 + ux * 0.16, z2 + uz * 0.16) : null;
      const endNegRoom = !wall.exterior && s <= 0.01 ? getRoomAt(x1 - ux * 0.16, z1 - uz * 0.16) : null;
      const matEndPos = wall.exterior ? mats.trim : resolveWallMat(endPosRoom || roomPlusZ || roomMinusZ);
      const matEndNeg = wall.exterior ? mats.trim : resolveWallMat(endNegRoom || roomPlusZ || roomMinusZ);
      const capMat = wall.exterior ? mats.trim : resolveWallMat(roomPlusZ || roomMinusZ);

      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(segLen, h, thick),
        [matEndPos, matEndNeg, capMat, capMat, matPlusZ, matMinusZ]
      );
      mesh.position.set(x1 + ux * mid, yBot + h / 2, z1 + uz * mid);
      mesh.rotation.y = angle;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      root.add(mesh);

      emitTrimSide(s, e, segLen, mid, yBot, yTop, roomPlusZ, 1, -uz, ux, ux, uz, thick / 2, angle);
      emitTrimSide(s, e, segLen, mid, yBot, yTop, roomMinusZ, -1, -uz, ux, ux, uz, thick / 2, angle);

      // Trim exposed wide interior masonry pier end-caps (e.g. WC pier facing East dining bay)
      if (!wall.exterior && thick > 0.25) {
        const capRot = Math.atan2(ux, uz);
        for (const [isPosEnd, capRoom, endCoord] of [[true, endPosRoom, e], [false, endNegRoom, s]]) {
          if (!capRoom || capRoom.outdoor) continue;
          const sgn = isPosEnd ? 1 : -1;
          const nX = sgn * ux;
          const nZ = sgn * uz;
          const cxEnd = x1 + ux * endCoord;
          const czEnd = z1 + uz * endCoord;
          if (yBot < 0.05 && capRoom.wallTheme === 'striped_wainscot') {
            const wainH = Math.min(1.22, yTop);
            const board = new THREE.Mesh(new THREE.BoxGeometry(thick, wainH - 0.18, 0.016), mats.trim);
            board.position.set(cxEnd + nX * 0.008, 0.18 + (wainH - 0.18) / 2, czEnd + nZ * 0.008);
            board.rotation.y = capRot;
            root.add(board);

            const rail = new THREE.Mesh(new THREE.BoxGeometry(thick, 0.045, 0.032), mats.trim);
            rail.position.set(cxEnd + nX * 0.016, wainH, czEnd + nZ * 0.016);
            rail.rotation.y = capRot;
            root.add(rail);

            const pFrame = new THREE.Mesh(new THREE.BoxGeometry(Math.max(0.14, thick - 0.12), 0.68, 0.012), mats.trim);
            pFrame.position.set(cxEnd + nX * 0.020, 0.70, czEnd + nZ * 0.020);
            pFrame.rotation.y = capRot;
            root.add(pFrame);

            const skirt = new THREE.Mesh(new THREE.BoxGeometry(thick, 0.21, 0.018), mats.trim);
            skirt.position.set(cxEnd + nX * 0.009, 0.105, czEnd + nZ * 0.009);
            skirt.rotation.y = capRot;
            root.add(skirt);
          }
          if (yTop > CEILING_HEIGHT - 0.05 && capRoom.id.startsWith('vardagsrum')) {
            const crown = new THREE.Mesh(new THREE.BoxGeometry(thick, 0.16, 0.09), mats.trim);
            crown.position.set(cxEnd + nX * 0.04, CEILING_HEIGHT - 0.08, czEnd + nZ * 0.04);
            crown.rotation.y = capRot;
            root.add(crown);
          }
        }
      }
    };

    // Split multi-room walls (e.g. ext-south) cleanly at interior room boundaries
    const addWallBox = (s, e, yBot, yTop) => {
      const segLen = e - s;
      const h = yTop - yBot;
      if (segLen <= 0.002 || h <= 0.002) return;
      const stepSize = 0.10;
      const nSteps = Math.max(1, Math.ceil(segLen / stepSize));
      const dt = segLen / nSteps;
      const samples = [];
      for (let i = 0; i < nSteps; i++) {
        const t = s + (i + 0.5) * dt;
        const { roomPlusZ, roomMinusZ } = sampleSideRoomsAt(t);
        samples.push({ start: s + i * dt, end: s + (i + 1) * dt, rP: roomPlusZ, rM: roomMinusZ });
      }
      // Smooth tiny <= 0.30m null seams at perpendicular partition T-junctions
      for (const sideKey of ['rP', 'rM']) {
        for (let i = 0; i < samples.length; i++) {
          if (samples[i][sideKey]) continue;
          let j = i;
          while (j < samples.length && !samples[j][sideKey]) j++;
          if ((j - i) * dt <= 0.32) {
            const fill = (i > 0 ? samples[i - 1][sideKey] : null) || (j < samples.length ? samples[j][sideKey] : null);
            if (fill) {
              for (let k = i; k < j; k++) samples[k][sideKey] = fill;
            }
          }
          i = j - 1;
        }
      }

      let cur = samples[0];
      for (let i = 1; i < samples.length; i++) {
        const nx = samples[i];
        if ((nx.rP?.id || '') === (cur.rP?.id || '') && (nx.rM?.id || '') === (cur.rM?.id || '')) {
          cur.end = nx.end;
        } else {
          emitWallSegment(cur.start, cur.end, yBot, yTop, cur.rP, cur.rM);
          cur = nx;
        }
      }
      emitWallSegment(cur.start, cur.end, yBot, yTop, cur.rP, cur.rM);
    };

    const addColliderRange = (s, e, trimStart = false, trimEnd = false) => {
      const half = thick / 2;
      const cs = trimStart ? s + half : s;
      const ce = trimEnd ? e - half : e;
      if (ce - cs <= 0.01) return;
      wallColliders.push({
        ax: x1 + ux * cs,
        az: z1 + uz * cs,
        bx: x1 + ux * ce,
        bz: z1 + uz * ce,
        halfThick: half,
      });
    };

    let cursor = 0;
    let prevWasPassable = false;
    for (const op of openings) {
      if (op.start > cursor) {
        const curPassable = op.type === 'door' || op.type === 'arch';
        addWallBox(cursor, op.start, 0, CEILING_HEIGHT);
        addColliderRange(cursor, op.start, prevWasPassable, curPassable);
      }

      if (op.type === 'window') {
        addWallBox(op.start, op.end, 0, op.sill);
        addWallBox(op.start, op.end, op.top, CEILING_HEIGHT);
        addColliderRange(op.start, op.end, false, false);
        buildWindow(root, mats, x1, z1, ux, uz, angle, thick, op);
        prevWasPassable = false;
      } else if (op.type === 'arch' || op.type === 'door') {
        addWallBox(op.start, op.end, op.top, CEILING_HEIGHT);
        buildDoorFrame(root, mats, x1, z1, ux, uz, angle, thick, op);

        if (op.type === 'door' && !op.noLeaf) {
          const doorRecord = buildInteractiveDoor(root, mats, x1, z1, ux, uz, angle, thick, op);
          interactiveDoors.push(doorRecord);
        }
        prevWasPassable = true;
      }

      cursor = Math.max(cursor, op.end);
    }

    if (cursor < len) {
      addWallBox(cursor, len, 0, CEILING_HEIGHT);
      addColliderRange(cursor, len, prevWasPassable, false);
    }
  }

  // Seamless miter fills at angled wall junctions
  const angledJoints = [
    [7.18, -11.85, 0.40, mats.walls.greige],
    [8.33, -10.48, 0.40, mats.walls.greige],
    [10.69, -9.41, 0.40, mats.walls.cool_grey],
    [11.65, -9.70, 0.40, mats.walls.cool_grey],
    [12.17, -9.32, 0.40, mats.walls.cool_grey],
    [12.17, -7.99, 0.40, mats.walls.cool_grey],
    [13.04, -6.09, 0.40, mats.walls.cool_grey],
    [14.17, -6.73, 0.40, mats.walls.cool_grey],
  ];
  for (const [jx, jz, jThick, jMat] of angledJoints) {
    const col = new THREE.Mesh(
      new THREE.CylinderGeometry(jThick / 2, jThick / 2, CEILING_HEIGHT, 16),
      jMat
    );
    col.position.set(jx, CEILING_HEIGHT / 2, jz);
    col.castShadow = true;
    col.receiveShadow = true;
    root.add(col);
  }

  // --- 3. BUILT-IN FIXTURES & 60cm KITCHEN MODULES ---
  const kokFixturesRoot = new THREE.Group();
  kokFixturesRoot.position.y = KITCHEN_FLOOR_ELEVATION;
  root.add(kokFixturesRoot);
  for (const fix of FIXTURES) {
    const isKokFix = fix.id.startsWith('kok-');
    buildFixture(
      isKokFix ? kokFixturesRoot : root,
      mats,
      fix,
      boxColliders,
      wallColliders,
      interactiveCabinets,
      lightingRefs,
      isKokFix ? KITCHEN_FLOOR_ELEVATION : 0
    );
  }

  // --- 4. CEILING LIGHTS, 3-SPOTLIGHT ROWS & 1m SCALE GRID ---
  const lightPositions = [
    [3.10, -7.92, 1.35, false],  // KÖK
    [3.80, -2.81, 1.50, false],  // VARDAGSRUM L
    [10.35, -3.22, 1.50, false], // VARDAGSRUM R
    [14.80, -4.42, 1.05, false], // SOVRUM L
    [17.84, -4.77, 1.05, false], // SOVRUM R
  ];

  for (const [lx, lz, intensity, recessed] of lightPositions) {
    const canopyMat = new THREE.MeshStandardMaterial({
      color: 0xfff8ec,
      emissive: 0xffe6bd,
      emissiveIntensity: 0.9,
      roughness: 0.25,
    });
    const canopy = new THREE.Mesh(
      new THREE.CylinderGeometry(recessed ? 0.06 : 0.16, recessed ? 0.06 : 0.18, 0.025, 20),
      canopyMat
    );
    canopy.position.set(lx, CEILING_HEIGHT - 0.015, lz);
    root.add(canopy);

    const pt = new THREE.PointLight(0xffe9ce, intensity * 1.45, 11.5, 1.55);
    pt.position.set(lx, CEILING_HEIGHT - 0.25, lz);
    root.add(pt);
    lightingRefs.ceilingLights.push({ light: pt, baseIntensity: intensity, canopyMat });
  }

  // Rows of 3 built-in dimmable recessed ceiling spotlights in Hallway, Passage, WC & WC/D
  const spotRowSpecs = [
    {
      name: 'hall',
      spots: [[7.15, -8.52], [8.45, -8.52], [9.75, -8.52]],
      lightPos: [8.45, -8.52],
      baseIntensity: 1.25,
      distance: 8.5,
    },
    {
      name: 'wc',
      spots: [[11.04, -8.62], [11.40, -8.62], [11.76, -8.62]],
      lightPos: [11.40, -8.62],
      baseIntensity: 0.85,
      distance: 5.5,
    },
    {
      name: 'passage',
      spots: [[13.95, -1.38], [15.36, -1.38], [16.77, -1.38]],
      lightPos: [15.36, -1.38],
      baseIntensity: 1.15,
      distance: 8.8,
    },
    {
      name: 'wcd',
      spots: [[18.35, -1.04], [19.10, -1.04], [19.85, -1.04]],
      lightPos: [19.10, -1.04],
      baseIntensity: 0.95,
      distance: 6.5,
    },
  ];
  const bezelMat = new THREE.MeshStandardMaterial({ color: 0xf1f0ec, roughness: 0.35, metalness: 0.15 });
  const baffleMat = new THREE.MeshStandardMaterial({ color: 0x2a2c30, roughness: 0.72, metalness: 0.2 });

  for (const row of spotRowSpecs) {
    const lensMat = new THREE.MeshStandardMaterial({
      color: 0xfff8ec,
      emissive: 0xffe6bd,
      emissiveIntensity: 1.1,
      roughness: 0.2,
    });
    for (const [sx, sz] of row.spots) {
      const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.008, 18), bezelMat);
      bezel.position.set(sx, CEILING_HEIGHT - 0.004, sz);
      root.add(bezel);

      const baffle = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.052, 0.011, 16), baffleMat);
      baffle.position.set(sx, CEILING_HEIGHT - 0.006, sz);
      root.add(baffle);

      const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.006, 16), lensMat);
      lens.position.set(sx, CEILING_HEIGHT - 0.009, sz);
      root.add(lens);
    }

    const pt = new THREE.PointLight(0xffe8c8, row.baseIntensity * 1.45, row.distance, 1.45);
    pt.position.set(row.lightPos[0], CEILING_HEIGHT - 0.20, row.lightPos[1]);
    root.add(pt);
    lightingRefs.spotRows.push({
      name: row.name,
      light: pt,
      baseIntensity: row.baseIntensity,
      lensMat,
    });
  }

  // Soft cool-white Nordic window daylight portal fill (West street + North courtyard windows)
  const windowBouncePositions = [
    [0.85, -8.5, 1.65],  // KÖK balcony/west window
    [0.85, -2.8, 1.95],  // VARDAGSRUM L west windows
    [16.2, -6.1, 1.45],  // SOVRUM north windows
  ];
  for (const [wx, wz, wInt] of windowBouncePositions) {
    const wl = new THREE.PointLight(0xeef6ff, wInt, 7.5, 1.4);
    wl.position.set(wx, 1.85, wz);
    root.add(wl);
    lightingRefs.windowLights.push({ light: wl, baseIntensity: wInt });
  }

  // Subtle floor-wall ambient occlusion contact shadow strips along walls
  buildWallContactAO(root);

  // Warm under-cabinet LED glow in KÖK (centered over x = 1.41..6.21)
  const underCabLight = new THREE.PointLight(0xfff0d4, 1.8, 5.0, 1.6);
  underCabLight.position.set(3.81, 1.40, -9.54);
  root.add(underCabLight);
  lightingRefs.underCabLight = underCabLight;

  const scaleGrid = buildScaleGrid();
  scaleGrid.visible = false;
  root.add(scaleGrid);

  const measurementsGroup = buildRoomMeasurements();
  measurementsGroup.visible = false;
  root.add(measurementsGroup);

  const paintingsGroup = buildWallPaintings();
  root.add(paintingsGroup);

  const curtainsGroup = buildWindowCurtains(mats);
  root.add(curtainsGroup);

  // --- 6. EXTERIOR GROUND & HISTORIC NORDIC COURTYARD/STREET ---
  buildExteriorEnvironment(root, mats, lightingRefs);

  scene.add(root);

  return {
    root,
    wallColliders,
    boxColliders,
    interactiveDoors,
    interactiveCabinets,
    lightingRefs,
    paintingsGroup,
    curtainsGroup,
    scaleGrid,
    measurementsGroup,
  };
}

function buildCeilingDecor(root, mats) {
  // Coffered perimeter molding + rosette in VARDAGSRUM L & R
  const rooms = [
    { cx: 3.80, cz: -2.81, w: 5.75, d: 4.05, coffered: false },
    { cx: 10.35, cz: -3.08, w: 3.95, d: 4.60, coffered: true },
  ];

  for (const r of rooms) {
    const rosette = new THREE.Mesh(
      new THREE.CylinderGeometry(0.38, 0.42, 0.04, 24),
      mats.trim
    );
    rosette.position.set(r.cx, CEILING_HEIGHT - 0.02, r.cz);
    root.add(rosette);

    const innerRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.26, 0.02, 10, 24),
      mats.trim
    );
    innerRing.rotation.x = Math.PI / 2;
    innerRing.position.set(r.cx, CEILING_HEIGHT - 0.035, r.cz);
    root.add(innerRing);

    if (r.coffered) {
      const barThick = 0.08;
      const barH = 0.035;
      const bars = [
        [r.cx, r.cz - r.d / 2, r.w, barThick],
        [r.cx, r.cz + r.d / 2, r.w, barThick],
        [r.cx - r.w / 2, r.cz, barThick, r.d],
        [r.cx + r.w / 2, r.cz, barThick, r.d],
      ];
      for (const [bx, bz, bw, bd] of bars) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(bw, barH, bd), mats.trim);
        m.position.set(bx, CEILING_HEIGHT - barH / 2, bz);
        root.add(m);
      }
      const centerOval = new THREE.Mesh(
        new THREE.TorusGeometry(1.35, 0.032, 10, 36),
        mats.trim
      );
      centerOval.rotation.x = Math.PI / 2;
      centerOval.scale.set(1.15, 0.88, 1);
      centerOval.position.set(r.cx, CEILING_HEIGHT - 0.02, r.cz);
      root.add(centerOval);
    }
  }
}

function buildKitchenThresholds(root, mats) {
  const oakThresholdMat = new THREE.MeshStandardMaterial({
    color: 0xb58d5e,
    roughness: 0.42,
    metalness: 0.04,
  });
  const oakRiserMat = new THREE.MeshStandardMaterial({
    color: 0x9b7449,
    roughness: 0.50,
    metalness: 0.04,
  });
  const shadowLineMat = new THREE.MeshStandardMaterial({
    color: 0x4b3825,
    roughness: 0.72,
    metalness: 0.02,
  });

  for (const th of KITCHEN_THRESHOLDS) {
    const span = th.maxSpan - th.minSpan;
    const midSpan = (th.minSpan + th.maxSpan) * 0.5;
    const group = new THREE.Group();
    group.name = `Threshold_${th.id}`;

    // Local X = along doorway span, local Z = across doorway (+Z toward lower room, -Z toward elevated KÖK)
    if (th.axis === 'x') {
      // Doorway runs along Z, crossing along X (+X is HALL lower side when highDir = -1)
      group.position.set(th.pos, 0, midSpan);
      group.rotation.y = Math.PI / 2;
    } else {
      // Doorway runs along X, crossing along Z (+Z is VARDAGSRUM L lower side when highDir = -1)
      group.position.set(midSpan, 0, th.pos);
    }

    const stepH = th.stepH;      // 0.04 m elevation step
    const capH = th.capH;        // 0.008 m proud oak threshold cap
    const depth = th.depth;      // 0.16 m across wall opening

    // Solid oak vertical riser / step body filling y = 0..0.04 across the full wall jamb depth
    const baseBlock = new THREE.Mesh(new THREE.BoxGeometry(span, stepH, depth), oakRiserMat);
    baseBlock.position.set(0, stepH * 0.5, 0);
    baseBlock.castShadow = true;
    baseBlock.receiveShadow = true;
    group.add(baseBlock);

    // Subtle dark shadow groove at the bottom of the 4 cm riser face on the lower-room (+Z) side
    const groove = new THREE.Mesh(new THREE.BoxGeometry(span, 0.005, 0.006), shadowLineMat);
    groove.position.set(0, 0.003, depth * 0.5 + 0.001);
    group.add(groove);

    // Beveled solid-oak threshold cap plate (tröskel) sitting slightly proud above the kitchen floor
    const capW = span - 0.01;
    const capD = depth - 0.024;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(capW, capH, capD), oakThresholdMat);
    cap.position.set(0, stepH + capH * 0.5, 0);
    cap.castShadow = true;
    cap.receiveShadow = true;
    group.add(cap);

    // Angled oak bevels along kitchen (-Z) and lower-room (+Z) threshold edges for realistic profile
    for (const side of [-1, 1]) {
      const bevel = new THREE.Mesh(new THREE.BoxGeometry(capW, capH * 0.82, 0.018), oakThresholdMat);
      bevel.position.set(0, stepH + capH * 0.30, side * (capD * 0.5 + 0.005));
      bevel.rotation.x = side * 0.42;
      bevel.receiveShadow = true;
      group.add(bevel);
    }

    // Crisp oak nosing lip on the lower-room (+Z) step drop so the 4 cm edge catches light cleanly
    const nosing = new THREE.Mesh(new THREE.BoxGeometry(span, 0.010, 0.014), oakThresholdMat);
    nosing.position.set(0, stepH - 0.003, depth * 0.5 + 0.003);
    nosing.castShadow = true;
    nosing.receiveShadow = true;
    group.add(nosing);

    root.add(group);
  }

  // Seal the West balcony doorway step (KÖK y = +0.04 down to BALKONG y = -0.04)
  const balStep = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.088, 1.50), oakRiserMat);
  balStep.position.set(-0.20, 0.004, -8.765);
  balStep.receiveShadow = true;
  root.add(balStep);
}

function buildBalcony(root, mats, wallColliders) {
  const bw = BALCONY.xMax - BALCONY.xMin;
  const bd = BALCONY.zMax - BALCONY.zMin;
  const cx = (BALCONY.xMin + BALCONY.xMax) / 2;
  const cz = (BALCONY.zMin + BALCONY.zMax) / 2;

  const slab = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.22, bd), mats.floors.balcony);
  slab.position.set(cx, -0.15, cz);
  slab.receiveShadow = true;
  slab.castShadow = true;
  root.add(slab);

  const rh = BALCONY.railHeight;
  const addRailSegment = (x1, z1, x2, z2) => {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    const angle = Math.atan2(-dz, dx);
    const group = new THREE.Group();
    group.position.set((x1 + x2) / 2, -0.04, (z1 + z2) / 2);
    group.rotation.y = angle;

    const topBar = new THREE.Mesh(new THREE.BoxGeometry(len, 0.045, 0.045), mats.balconyRail);
    topBar.position.y = rh;
    topBar.castShadow = true;
    group.add(topBar);

    const botBar = new THREE.Mesh(new THREE.BoxGeometry(len, 0.03, 0.03), mats.balconyRail);
    botBar.position.y = 0.08;
    group.add(botBar);

    const count = Math.max(2, Math.floor(len / 0.15));
    for (let i = 0; i <= count; i++) {
      const bx = -len / 2 + (i / count) * len;
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.02, rh - 0.08, 0.02), mats.balconyRail);
      post.position.set(bx, (rh + 0.08) / 2, 0);
      post.castShadow = true;
      group.add(post);
    }

    root.add(group);
    wallColliders.push({ ax: x1, az: z1, bx: x2, bz: z2, halfThick: 0.06 });
  };

  addRailSegment(BALCONY.xMin + 0.03, BALCONY.zMin + 0.03, BALCONY.xMin + 0.03, BALCONY.zMax - 0.03);
  addRailSegment(BALCONY.xMin + 0.03, BALCONY.zMin + 0.03, BALCONY.xMax, BALCONY.zMin + 0.03);
  addRailSegment(BALCONY.xMin + 0.03, BALCONY.zMax - 0.03, BALCONY.xMax, BALCONY.zMax - 0.03);
}

function buildWindow(root, mats, x1, z1, ux, uz, angle, thick, op) {
  const w = op.end - op.start;
  const h = op.top - op.sill;
  const mid = (op.start + op.end) / 2;

  const group = new THREE.Group();
  group.position.set(x1 + ux * mid, op.sill, z1 + uz * mid);
  group.rotation.y = angle;

  // Dark/black stone window sill (Photos 3, 16, 18)
  const sillMesh = new THREE.Mesh(new THREE.BoxGeometry(w + 0.12, 0.035, thick + 0.08), mats.stoneSill);
  sillMesh.position.set(0, 0.018, 0);
  sillMesh.castShadow = true;
  sillMesh.receiveShadow = true;
  group.add(sillMesh);

  // White radiator underneath exterior windows (Photos 3, 18)
  const radW = Math.min(w * 0.85, 0.95);
  const radH = Math.min(0.56, op.sill - 0.24);
  if (radH > 0.20) {
    const rad = new THREE.Mesh(new THREE.BoxGeometry(radW, radH, 0.08), mats.radiatorWhite);
    rad.position.set(0, -op.sill + 0.16 + radH / 2, thick / 2 + 0.06);
    rad.castShadow = true;
    group.add(rad);
  }

  // White perimeter casing & mullions
  const fThick = 0.058;
  const fDepth = 0.085;
  const topBar = new THREE.Mesh(new THREE.BoxGeometry(w, fThick, fDepth), mats.trim);
  topBar.position.set(0, h - fThick / 2, 0);
  group.add(topBar);

  const botBar = new THREE.Mesh(new THREE.BoxGeometry(w, fThick, fDepth), mats.trim);
  botBar.position.set(0, fThick / 2 + 0.02, 0);
  group.add(botBar);

  const leftBar = new THREE.Mesh(new THREE.BoxGeometry(fThick, h, fDepth), mats.trim);
  leftBar.position.set(-w / 2 + fThick / 2, h / 2, 0);
  group.add(leftBar);

  const rightBar = new THREE.Mesh(new THREE.BoxGeometry(fThick, h, fDepth), mats.trim);
  rightBar.position.set(w / 2 - fThick / 2, h / 2, 0);
  group.add(rightBar);

  if ((op.panes || 1) >= 2) {
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.048, h, fDepth), mats.trim);
    mullion.position.set(0, h / 2, 0);
    group.add(mullion);
  }
  const transom = new THREE.Mesh(new THREE.BoxGeometry(w, 0.045, fDepth), mats.trim);
  transom.position.set(0, h * 0.72, 0);
  group.add(transom);

  const glass = new THREE.Mesh(new THREE.PlaneGeometry(w - fThick, h - fThick), mats.glass);
  glass.position.set(0, h / 2, 0);
  group.add(glass);

  root.add(group);
}

function buildDoorFrame(root, mats, x1, z1, ux, uz, angle, thick, op) {
  const w = op.end - op.start;
  const h = op.top;
  const mid = (op.start + op.end) / 2;

  const group = new THREE.Group();
  group.position.set(x1 + ux * mid, 0, z1 + uz * mid);
  group.rotation.y = angle;

  const jambW = 0.055;
  const archDepth = thick + 0.024;

  const leftJamb = new THREE.Mesh(new THREE.BoxGeometry(jambW, h, archDepth), mats.trim);
  leftJamb.position.set(-w / 2 + jambW / 2, h / 2, 0);
  group.add(leftJamb);

  const rightJamb = new THREE.Mesh(new THREE.BoxGeometry(jambW, h, archDepth), mats.trim);
  rightJamb.position.set(w / 2 - jambW / 2, h / 2, 0);
  group.add(rightJamb);

  const headJamb = new THREE.Mesh(new THREE.BoxGeometry(w, jambW, archDepth), mats.trim);
  headJamb.position.set(0, h - jambW / 2, 0);
  group.add(headJamb);

  // Classic Swedish architrave casings (foder) on both wall faces
  const caseW = 0.075;
  const caseThick = 0.016;
  for (const side of [-1, 1]) {
    const cz = side * (thick / 2 + caseThick / 2);
    const lc = new THREE.Mesh(new THREE.BoxGeometry(caseW, h + caseW * 0.6, caseThick), mats.trim);
    lc.position.set(-w / 2 - caseW * 0.25, (h + caseW * 0.6) / 2, cz);
    group.add(lc);

    const rc = new THREE.Mesh(new THREE.BoxGeometry(caseW, h + caseW * 0.6, caseThick), mats.trim);
    rc.position.set(w / 2 + caseW * 0.25, (h + caseW * 0.6) / 2, cz);
    group.add(rc);

    const hc = new THREE.Mesh(new THREE.BoxGeometry(w + caseW * 1.4, caseW * 0.9, caseThick), mats.trim);
    hc.position.set(0, h + caseW * 0.25, cz);
    group.add(hc);
  }

  root.add(group);
}

function createDoorLeafMesh(mats, leafW, leafH, isFront, isGlazed, dirSign) {
  const leafGroup = new THREE.Group();
  const leafThick = 0.044;
  const cx = dirSign * (leafW / 2);

  if (isFront) {
    // Dark matte-grey security entrance door + mail slot (Photo 11)
    const panel = new THREE.Mesh(new THREE.BoxGeometry(leafW, leafH, leafThick), mats.doorFront);
    panel.position.set(cx, leafH / 2, 0);
    panel.castShadow = true;
    panel.receiveShadow = true;
    leafGroup.add(panel);

    const mailSlot = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.015), mats.chrome);
    mailSlot.position.set(cx, 0.72, leafThick / 2 + 0.005);
    leafGroup.add(mailSlot);
  } else if (isGlazed) {
    const frameW = 0.09;
    const botKick = new THREE.Mesh(new THREE.BoxGeometry(leafW, 0.78, leafThick), mats.doorWood);
    botKick.position.set(cx, 0.39, 0);
    botKick.castShadow = true;
    leafGroup.add(botKick);

    const topRail = new THREE.Mesh(new THREE.BoxGeometry(leafW, frameW, leafThick), mats.doorWood);
    topRail.position.set(cx, leafH - frameW / 2, 0);
    leafGroup.add(topRail);

    const sideA = new THREE.Mesh(new THREE.BoxGeometry(frameW, leafH, leafThick), mats.doorWood);
    sideA.position.set(dirSign * (frameW / 2), leafH / 2, 0);
    leafGroup.add(sideA);

    const sideB = new THREE.Mesh(new THREE.BoxGeometry(frameW, leafH, leafThick), mats.doorWood);
    sideB.position.set(dirSign * (leafW - frameW / 2), leafH / 2, 0);
    leafGroup.add(sideB);

    const glass = new THREE.Mesh(
      new THREE.PlaneGeometry(leafW - frameW * 2, leafH - 0.78 - frameW),
      mats.glass
    );
    glass.position.set(cx, 0.78 + (leafH - 0.78 - frameW) / 2, 0);
    leafGroup.add(glass);
  } else {
    // Classic white 3-panel wooden door (Photos 1, 10, 16)
    const panel = new THREE.Mesh(new THREE.BoxGeometry(leafW, leafH, leafThick), mats.doorWood);
    panel.position.set(cx, leafH / 2, 0);
    panel.castShadow = true;
    panel.receiveShadow = true;
    leafGroup.add(panel);

    // 3 raised decorative panel frames on both faces
    const insetW = Math.max(0.18, leafW - 0.18);
    const panelSpecs = [
      [0.36, 0.42], // bottom panel
      [0.86, 0.24], // middle lock rail panel
      [1.62, 0.86], // tall upper panel
    ];
    for (const [py, ph] of panelSpecs) {
      for (const side of [-1, 1]) {
        const trimBox = new THREE.Mesh(
          new THREE.BoxGeometry(insetW, ph, 0.008),
          mats.trim
        );
        trimBox.position.set(cx, py, side * (leafThick / 2 + 0.004));
        leafGroup.add(trimBox);
      }
    }
  }

  // Chrome lever handle on both sides
  const handleX = dirSign * (leafW - 0.09);
  for (const side of [-1, 1]) {
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.02, 0.042), mats.chrome);
    handle.position.set(handleX, 1.02, side * (leafThick / 2 + 0.02));
    leafGroup.add(handle);
  }

  return leafGroup;
}

function buildInteractiveDoor(root, mats, x1, z1, ux, uz, angle, thick, op) {
  const clearW = op.end - op.start - 0.08;
  const isKitchenDoor = op.id === 'door-kok-hall' || op.id === 'door-kok-living' || op.id === 'door-balcony';
  const doorBaseY = isKitchenDoor ? KITCHEN_FLOOR_ELEVATION + 0.008 : 0;
  const leafH = op.top - 0.04 - doorBaseY;
  const isFront = op.id === 'door-entrance';

  const mid = (op.start + op.end) / 2;
  const worldCenter = new THREE.Vector3(x1 + ux * mid, 1.0, z1 + uz * mid);

  const pivots = [];
  const isPocket = Boolean(op.pocketDoor && op.doubleDoor);
  const swingSide = -(op.swingDir || 1);
  const jambOffset = isPocket ? 0 : swingSide * (thick / 2 + 0.008);
  const offX = -uz * jambOffset;
  const offZ = ux * jambOffset;

  if (isPocket) {
    const halfW = clearW / 2;
    const sStart = op.start + 0.04;
    const sEnd = op.end - 0.04;
    const slideDist = halfW - 0.035;

    const pLeft = new THREE.Group();
    const leftClosed = new THREE.Vector3(x1 + ux * sStart, doorBaseY, z1 + uz * sStart);
    pLeft.position.copy(leftClosed);
    pLeft.rotation.y = angle;
    pLeft.add(createDoorLeafMesh(mats, halfW, leafH, isFront, false, 1));
    root.add(pLeft);

    const pRight = new THREE.Group();
    const rightClosed = new THREE.Vector3(x1 + ux * sEnd, doorBaseY, z1 + uz * sEnd);
    pRight.position.copy(rightClosed);
    pRight.rotation.y = angle;
    pRight.add(createDoorLeafMesh(mats, halfW, leafH, isFront, false, -1));
    root.add(pRight);

    pivots.push(
      { group: pLeft, closedPos: leftClosed, slideDir: { x: -ux, z: -uz }, slideDist, leafW: halfW, dirSign: 1 },
      { group: pRight, closedPos: rightClosed, slideDir: { x: ux, z: uz }, slideDist, leafW: halfW, dirSign: -1 }
    );
  } else if (op.doubleDoor) {
    const halfW = clearW / 2;
    const sStart = op.start + 0.04;
    const sEnd = op.end - 0.04;

    const pLeft = new THREE.Group();
    pLeft.position.set(x1 + ux * sStart + offX, doorBaseY, z1 + uz * sStart + offZ);
    pLeft.rotation.y = angle;
    pLeft.add(createDoorLeafMesh(mats, halfW, leafH, isFront, op.glazed, 1));
    root.add(pLeft);

    const pRight = new THREE.Group();
    pRight.position.set(x1 + ux * sEnd + offX, doorBaseY, z1 + uz * sEnd + offZ);
    pRight.rotation.y = angle;
    pRight.add(createDoorLeafMesh(mats, halfW, leafH, isFront, op.glazed, -1));
    root.add(pRight);

    const a90 = op.swingDir * (Math.PI * 0.5);
    const a170 = op.swingDir * ((Math.PI * 170) / 180);
    pivots.push(
      { group: pLeft, baseAngle: angle, open90Delta: a90, open170Delta: a170, leafW: halfW, dirSign: 1 },
      { group: pRight, baseAngle: angle, open90Delta: -a90, open170Delta: -a170, leafW: halfW, dirSign: -1 }
    );
  } else {
    const useStart = op.hinge !== 'end';
    const sPos = useStart ? op.start + 0.04 : op.end - 0.04;
    const dirSign = useStart ? 1 : -1;

    const pivot = new THREE.Group();
    pivot.position.set(x1 + ux * sPos + offX, doorBaseY, z1 + uz * sPos + offZ);
    pivot.rotation.y = angle;
    pivot.add(createDoorLeafMesh(mats, clearW, leafH, isFront, op.glazed, dirSign));
    root.add(pivot);

    const a90 = op.swingDir * (Math.PI * 0.5) * dirSign;
    const a170 = op.swingDir * ((Math.PI * 170) / 180) * dirSign;
    pivots.push({ group: pivot, baseAngle: angle, open90Delta: a90, open170Delta: a170, leafW: clearW, dirSign });
  }

  const initialState =
    typeof op.initialOpen === 'number'
      ? Math.max(0, Math.min(isPocket ? 1 : 2, op.initialOpen))
      : op.initialOpen
        ? (isPocket ? 1 : 2)
        : 0;
  const record = {
    id: op.id,
    label: op.label || 'Door',
    isPocket,
    openState: initialState, // 0 = closed, 1 = 90°, 2 = 170° (pocket: 0 or 1)
    isOpen: initialState > 0,
    progress: initialState,
    pivots,
    worldCenter,
    closedSegment: {
      ax: x1 + ux * op.start,
      az: z1 + uz * op.start,
      bx: x1 + ux * op.end,
      bz: z1 + uz * op.end,
      halfThick: thick / 2,
    },
  };

  for (const p of pivots) {
    if (p.slideDist) {
      p.group.position.set(
        p.closedPos.x + p.slideDir.x * p.slideDist * record.progress,
        p.closedPos.y,
        p.closedPos.z + p.slideDir.z * p.slideDist * record.progress
      );
    } else {
      const delta =
        record.progress <= 1
          ? p.open90Delta * record.progress
          : p.open90Delta + (p.open170Delta - p.open90Delta) * (record.progress - 1);
      p.group.rotation.y = p.baseAngle + delta;
    }
  }

  return record;
}

function buildFixture(root, mats, fix, boxColliders, wallColliders, interactiveCabinets = [], lightingRefs = null, floorElevation = 0) {
  if (fix.type === 'upper_cabinets') {
    // Double-height cool-grey Shaker cabinets reaching ceiling + white tile backsplash (Photos 2, 3, 5)
    const totalH = CEILING_HEIGHT - 0.10 - floorElevation - fix.y0; // meets 3.40 m ceiling cleanly!
    const lowTierH = 1.16; // openable mid-height kitchen cupboards (1.48 to 2.64m)
    const topTierH = totalH - lowTierH;

    // Top-tier solid Shaker cupboards above reach (y = 2.64 to 3.40m)
    const topBody = new THREE.Mesh(
      new THREE.BoxGeometry(fix.w, topTierH, fix.d),
      mats.kitchenCabinet
    );
    topBody.position.set(fix.x + fix.w / 2, fix.y0 + lowTierH + topTierH / 2, fix.z + fix.d / 2);
    topBody.castShadow = true;
    topBody.receiveShadow = true;
    root.add(topBody);

    // White square ceramic tile backsplash behind counter (y = 0.90 to 1.48)
    const splash = new THREE.Mesh(
      new THREE.PlaneGeometry(fix.w, 0.58),
      mats.kitchenBacksplash
    );
    splash.position.set(fix.x + fix.w / 2, 0.90 + 0.29, fix.z + 0.008);
    splash.receiveShadow = true;
    root.add(splash);

    // East corner backsplash return & seamless upper cabinet return over counter next to K
    const eastSplash = new THREE.Mesh(
      new THREE.PlaneGeometry(0.60, 0.58),
      mats.kitchenBacksplash
    );
    eastSplash.rotation.y = -Math.PI / 2;
    eastSplash.position.set(fix.x + fix.w - 0.008, 0.90 + 0.29, fix.z + 0.30);
    root.add(eastSplash);

    const cornerReturn = new THREE.Mesh(
      new THREE.BoxGeometry(0.59, totalH, 0.24),
      mats.kitchenCabinet
    );
    cornerReturn.position.set(fix.x + fix.w - 0.30, fix.y0 + totalH / 2, fix.z + 0.48);
    cornerReturn.castShadow = true;
    root.add(cornerReturn);

    // Openable 0.60m lower kitchen cupboard bays with shelves & dishware
    const innerMat = new THREE.MeshStandardMaterial({ color: 0xecedeb, roughness: 0.6 });
    const plateMat = new THREE.MeshStandardMaterial({ color: 0xf7f7f5, roughness: 0.28 });
    const cupMatA = new THREE.MeshStandardMaterial({ color: 0x4b6a7a, roughness: 0.38 });
    const cupMatB = new THREE.MeshStandardMaterial({ color: 0xc27b5b, roughness: 0.42 });

    const count = Math.round(fix.w / MODULE);
    for (let i = 0; i < count; i++) {
      const bx = fix.x + i * MODULE;
      const mx = bx + MODULE / 2;
      const t = 0.022;

      // Carcass: back, bottom, top, left, right
      const back = new THREE.Mesh(new THREE.BoxGeometry(MODULE, lowTierH, 0.02), innerMat);
      back.position.set(mx, fix.y0 + lowTierH / 2, fix.z + 0.01);
      root.add(back);

      for (const py of [fix.y0 + t / 2, fix.y0 + lowTierH - t / 2]) {
        const board = new THREE.Mesh(new THREE.BoxGeometry(MODULE, t, fix.d - 0.02), innerMat);
        board.position.set(mx, py, fix.z + (fix.d - 0.02) / 2 + 0.01);
        root.add(board);
      }
      for (const sx of [bx + t / 2, bx + MODULE - t / 2]) {
        const side = new THREE.Mesh(new THREE.BoxGeometry(t, lowTierH, fix.d - 0.02), mats.kitchenCabinet);
        side.position.set(sx, fix.y0 + lowTierH / 2, fix.z + (fix.d - 0.02) / 2 + 0.01);
        root.add(side);
      }

      // 2 Interior shelves + plates/mugs
      for (let sIdx = 0; sIdx < 2; sIdx++) {
        const sy = fix.y0 + 0.38 + sIdx * 0.38;
        const shelf = new THREE.Mesh(new THREE.BoxGeometry(MODULE - t * 2, 0.018, fix.d - 0.06), innerMat);
        shelf.position.set(mx, sy, fix.z + (fix.d - 0.04) / 2);
        root.add(shelf);

        if (sIdx === 0) {
          const plateStack = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.10, 0.09, 16), plateMat);
          plateStack.position.set(mx - 0.08, sy + 0.054, fix.z + 0.18);
          root.add(plateStack);
          const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.05, 0.06, 14), i % 2 === 0 ? cupMatA : cupMatB);
          bowl.position.set(mx + 0.12, sy + 0.039, fix.z + 0.17);
          root.add(bowl);
        } else {
          for (let mIdx = 0; mIdx < 2; mIdx++) {
            const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.034, 0.085, 12), mIdx === 0 ? cupMatA : cupMatB);
            mug.position.set(mx - 0.09 + mIdx * 0.15, sy + 0.05, fix.z + 0.16);
            root.add(mug);
          }
        }
      }

      // Hinged front Shaker cupboard door (pairs swing outward symmetrically)
      const hingeRight = i % 2 === 1;
      const doorW = MODULE - 0.008;
      const doorH = lowTierH - 0.008;
      const doorPivot = new THREE.Group();
      doorPivot.position.set(hingeRight ? bx + MODULE - 0.004 : bx + 0.004, fix.y0 + lowTierH / 2, fix.z + fix.d - 0.01);

      const dirSign = hingeRight ? -1 : 1;
      const doorSlab = new THREE.Mesh(new THREE.BoxGeometry(doorW, doorH, 0.02), mats.kitchenCabinet);
      doorSlab.position.set(dirSign * (doorW / 2), 0, 0.01);
      doorSlab.castShadow = true;
      doorSlab.receiveShadow = true;
      doorPivot.add(doorSlab);

      const doorInset = new THREE.Mesh(new THREE.BoxGeometry(doorW - 0.05, doorH - 0.08, 0.008), mats.kitchenCabinetInset);
      doorInset.position.set(dirSign * (doorW / 2), 0, 0.022);
      doorPivot.add(doorInset);

      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.014, 10, 10), mats.chrome);
      knob.position.set(dirSign * (doorW - 0.07), -doorH / 2 + 0.12, 0.034);
      doorPivot.add(knob);

      root.add(doorPivot);
      interactiveCabinets.push({
        id: `kok-upper-${i}`,
        label: 'Kitchen Cupboard',
        category: 'cupboard',
        worldCenter: { x: mx, z: fix.z + fix.d },
        interactY: fix.y0 + 0.35,
        openState: 0,
        progress: 0,
        pivots: [{ group: doorPivot, openDelta: hingeRight ? 1.62 : -1.62 }],
      });

      // Top-tier decorative Shaker panel + knob up to ceiling
      const topDoor = new THREE.Mesh(
        new THREE.BoxGeometry(MODULE - 0.06, topTierH - 0.08, 0.012),
        mats.kitchenCabinetInset
      );
      topDoor.position.set(mx, fix.y0 + lowTierH + topTierH / 2, fix.z + fix.d + 0.004);
      root.add(topDoor);

      const topKnob = new THREE.Mesh(new THREE.SphereGeometry(0.014, 10, 10), mats.chrome);
      topKnob.position.set(mx + (hingeRight ? -0.18 : 0.18), fix.y0 + lowTierH + 0.08, fix.z + fix.d + 0.018);
      root.add(topKnob);
    }
    return;
  }

  if (fix.type === 'open_fireplace') {
    // Angled corner open stove / fireplace (öppen spis) in SE corner of VARDAGSRUM L, angled 45° towards the room
    const cxCorner = fix.cornerX;
    const czCorner = fix.cornerZ;
    const arm = fix.arm;
    const ret = fix.returnD;

    const makeCornerShape = (a, r) => {
      const s = new THREE.Shape();
      s.moveTo(cxCorner, -czCorner);
      s.lineTo(cxCorner - a, -czCorner);
      s.lineTo(cxCorner - a, -(czCorner - r));
      s.lineTo(cxCorner - r, -(czCorner - a));
      s.lineTo(cxCorner, -(czCorner - a));
      s.closePath();
      return s;
    };

    const columnGeo = new THREE.ExtrudeGeometry(makeCornerShape(arm, ret), {
      depth: CEILING_HEIGHT,
      bevelEnabled: false,
    });
    const column = new THREE.Mesh(columnGeo, mats.walls.cool_grey);
    column.rotation.x = -Math.PI / 2;
    column.castShadow = true;
    column.receiveShadow = true;
    root.add(column);

    const skirtGeo = new THREE.ExtrudeGeometry(makeCornerShape(arm + 0.015, ret + 0.015), {
      depth: 0.21,
      bevelEnabled: false,
    });
    const skirt = new THREE.Mesh(skirtGeo, mats.trim);
    skirt.rotation.x = -Math.PI / 2;
    root.add(skirt);

    const crownGeo = new THREE.ExtrudeGeometry(makeCornerShape(arm + 0.06, ret + 0.06), {
      depth: 0.16,
      bevelEnabled: false,
    });
    const crown = new THREE.Mesh(crownGeo, mats.trim);
    crown.rotation.x = -Math.PI / 2;
    crown.position.y = CEILING_HEIGHT - 0.16;
    root.add(crown);

    // 45° angled front face group (+Z faces NW into VARDAGSRUM L)
    const faceCx = cxCorner - (arm + ret) / 2;
    const faceCz = czCorner - (arm + ret) / 2;
    const faceW = (arm - ret) * Math.SQRT2;
    const fg = new THREE.Group();
    fg.position.set(faceCx, 0, faceCz);
    fg.rotation.y = -3 * Math.PI / 4;

    const mH = 1.08;
    const mW = faceW + 0.02;
    const mDepth = 0.20;
    const legW = 0.24;
    const openH = 0.70;
    const fireW = mW - legW * 2;

    // Flush dark green-grey marble hearth slab angled into the room
    const hearth = new THREE.Mesh(new THREE.BoxGeometry(mW + 0.24, 0.016, 0.56), mats.marble);
    hearth.position.set(0, 0.008, 0.26);
    hearth.receiveShadow = true;
    fg.add(hearth);

    const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(legW, mH - 0.06, mDepth), mats.marble);
    leftLeg.position.set(-mW / 2 + legW / 2, (mH - 0.06) / 2, 0.07);
    leftLeg.castShadow = true;
    fg.add(leftLeg);

    const rightLeg = new THREE.Mesh(new THREE.BoxGeometry(legW, mH - 0.06, mDepth), mats.marble);
    rightLeg.position.set(mW / 2 - legW / 2, (mH - 0.06) / 2, 0.07);
    rightLeg.castShadow = true;
    fg.add(rightLeg);

    const header = new THREE.Mesh(new THREE.BoxGeometry(fireW, mH - openH - 0.06, mDepth), mats.marble);
    header.position.set(0, openH + (mH - openH - 0.06) / 2, 0.07);
    fg.add(header);

    const mantel = new THREE.Mesh(new THREE.BoxGeometry(mW + 0.08, 0.065, mDepth + 0.07), mats.marble);
    mantel.position.set(0, mH - 0.03, 0.09);
    mantel.castShadow = true;
    fg.add(mantel);

    const fireBack = new THREE.Mesh(new THREE.BoxGeometry(fireW, openH, 0.04), mats.fireboxBrick);
    fireBack.position.set(0, openH / 2, 0.045);
    fg.add(fireBack);

    const grate = new THREE.Mesh(new THREE.BoxGeometry(fireW * 0.56, 0.03, 0.12), mats.stoneSill);
    grate.position.set(0, 0.035, 0.11);
    fg.add(grate);

    for (const [lx, lz, rot] of [[-0.08, 0.11, 0.2], [0.07, 0.10, -0.25]]) {
      const log = new THREE.Mesh(
        new THREE.CylinderGeometry(0.038, 0.042, 0.34, 10),
        mats.firewood
      );
      log.rotation.z = Math.PI / 2;
      log.rotation.y = rot;
      log.position.set(lx, 0.085, lz);
      fg.add(log);
    }

    // Subtle glowing embers & warm hearth light
    const emberMat = new THREE.MeshStandardMaterial({
      color: 0x3b180c,
      emissive: 0xff621a,
      emissiveIntensity: 1.8,
      roughness: 0.9,
    });
    const embers = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.025, 0.12), emberMat);
    embers.position.set(0, 0.056, 0.11);
    fg.add(embers);

    const hearthLight = new THREE.PointLight(0xff8438, 1.45, 4.6, 1.7);
    hearthLight.position.set(0, 0.28, 0.24);
    fg.add(hearthLight);
    if (lightingRefs) {
      lightingRefs.hearthLight = hearthLight;
      lightingRefs.emberMat = emberMat;
    }

    root.add(fg);

    // Exact diagonal + side-cheek colliders matching the 45° stove footprint
    wallColliders.push(
      { ax: cxCorner - arm, az: czCorner, bx: cxCorner - arm, bz: czCorner - ret, halfThick: 0.05 },
      { ax: cxCorner - arm, az: czCorner - ret, bx: cxCorner - ret, bz: czCorner - arm, halfThick: 0.16 },
      { ax: cxCorner - ret, az: czCorner - arm, bx: cxCorner, bz: czCorner - arm, halfThick: 0.05 }
    );
    boxColliders.push({
      minX: cxCorner - 0.62,
      maxX: cxCorner,
      minZ: czCorner - 0.62,
      maxZ: czCorner,
    });
    return;
  }

  if (fix.type === 'corner_unit') {
    const s = fix.size;
    const shape = new THREE.Shape();
    shape.moveTo(fix.x, -fix.z);
    shape.lineTo(fix.x + s, -fix.z);
    shape.lineTo(fix.x, -(fix.z - s));
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, { depth: fix.h, bevelEnabled: false });
    const mesh = new THREE.Mesh(geo, mats.trim);
    mesh.rotation.x = -Math.PI / 2;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);

    const cap = new THREE.Mesh(geo, mats.trim);
    cap.rotation.x = -Math.PI / 2;
    cap.scale.set(1.02, 1.02, 0.04);
    cap.position.y = fix.h;
    root.add(cap);

    // Subtle diagonal marble hearth plinth at KU base
    const hearthShape = new THREE.Shape();
    hearthShape.moveTo(fix.x, -fix.z);
    hearthShape.lineTo(fix.x + s + 0.14, -fix.z);
    hearthShape.lineTo(fix.x, -(fix.z - (s + 0.14)));
    hearthShape.closePath();
    const hearth = new THREE.Mesh(
      new THREE.ExtrudeGeometry(hearthShape, { depth: 0.015, bevelEnabled: false }),
      mats.marble
    );
    hearth.rotation.x = -Math.PI / 2;
    hearth.receiveShadow = true;
    root.add(hearth);

    boxColliders.push({
      minX: fix.x,
      maxX: fix.x + s * 0.72,
      minZ: fix.z - s * 0.72,
      maxZ: fix.z,
    });
    return;
  }

  const cx = fix.x + fix.w / 2;
  const cz = fix.z + fix.d / 2;

  if (fix.type === 'counter' || fix.type === 'dishwasher' || fix.type === 'stove' || fix.type === 'sink_counter') {
    const baseH = fix.h - 0.032;
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(fix.w - 0.005, baseH, fix.d - 0.02),
      mats.kitchenCabinet
    );
    body.position.set(cx, baseH / 2, cz - 0.01);
    body.castShadow = true;
    body.receiveShadow = true;
    root.add(body);

    // White fine-grained quartz/stone countertop (Photos 2, 3, 5)
    const top = new THREE.Mesh(new THREE.BoxGeometry(fix.w, 0.032, fix.d + 0.012), mats.counterTop);
    top.position.set(cx, fix.h - 0.016, cz);
    top.castShadow = true;
    top.receiveShadow = true;
    root.add(top);

    if (fix.type === 'stove') {
      // Black glass induction cooktop + black glass built-in oven (Photo 2, 5)
      const cooktop = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.01, 0.50), mats.blackGlass);
      cooktop.position.set(cx, fix.h + 0.004, cz);
      root.add(cooktop);

      // Slim range hood under upper cabinet
      const hood = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.035, 0.42), mats.applianceSteel);
      hood.position.set(cx, 1.46, fix.z + 0.21);
      root.add(hood);

      const ovenGlass = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.56, 0.025), mats.blackGlass);
      ovenGlass.position.set(cx, 0.52, fix.z + fix.d - 0.004);
      root.add(ovenGlass);

      const ovenHandle = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.018, 0.03), mats.chrome);
      ovenHandle.position.set(cx, 0.72, fix.z + fix.d + 0.02);
      root.add(ovenHandle);
    } else {
      // Shaker drawer / under-sink cupboard fronts + small round chrome knobs (Photo 2)
      const drawerYs = [0.22, 0.50, 0.74];
      const drawerHs = [0.24, 0.24, 0.16];
      const frontCount = Math.round(fix.w / MODULE);
      for (let m = 0; m < frontCount; m++) {
        const fx = fix.x + (m + 0.5) * MODULE;
        if (fix.type === 'counter' || fix.type === 'sink_counter') {
          for (let dIdx = 0; dIdx < 2; dIdx++) {
            const df = new THREE.Mesh(
              new THREE.BoxGeometry(MODULE - 0.05, drawerHs[dIdx], 0.01),
              mats.kitchenCabinetInset
            );
            df.position.set(fx, drawerYs[dIdx], fix.z + fix.d + 0.002);
            root.add(df);

            const knob = new THREE.Mesh(new THREE.SphereGeometry(0.013, 10, 10), mats.chrome);
            knob.position.set(fx, drawerYs[dIdx], fix.z + fix.d + 0.016);
            root.add(knob);
          }

          // Top cutlery/utensil drawer slides open toward +Z
          const drGroup = new THREE.Group();
          const closedPos = { x: fx, y: drawerYs[2], z: fix.z + fix.d + 0.002 };
          drGroup.position.set(closedPos.x, closedPos.y, closedPos.z);

          const topDf = new THREE.Mesh(
            new THREE.BoxGeometry(MODULE - 0.05, drawerHs[2], 0.014),
            mats.kitchenCabinetInset
          );
          drGroup.add(topDf);

          const topKnob = new THREE.Mesh(new THREE.SphereGeometry(0.013, 10, 10), mats.chrome);
          topKnob.position.set(0, 0, 0.015);
          drGroup.add(topKnob);

          const tray = new THREE.Mesh(
            new THREE.BoxGeometry(MODULE - 0.08, drawerHs[2] - 0.04, 0.36),
            new THREE.MeshStandardMaterial({ color: 0xd8cfc2, roughness: 0.75 })
          );
          tray.position.set(0, -0.02, -0.19);
          drGroup.add(tray);

          root.add(drGroup);
          interactiveCabinets.push({
            id: `${fix.id}-dr-${m}`,
            label: fix.type === 'sink_counter' ? 'Under-Sink Drawer' : 'Kitchen Drawer',
            category: 'cupboard',
            worldCenter: { x: fx, z: fix.z + fix.d },
            interactY: drawerYs[2],
            openState: 0,
            progress: 0,
            pivots: [
              {
                group: drGroup,
                closedPos: new THREE.Vector3(closedPos.x, closedPos.y, closedPos.z),
                slideDir: { x: 0, z: 1 },
                slideDist: 0.34,
              },
            ],
          });
        } else {
          for (let dIdx = 0; dIdx < 3; dIdx++) {
            const df = new THREE.Mesh(
              new THREE.BoxGeometry(MODULE - 0.05, drawerHs[dIdx], 0.01),
              mats.kitchenCabinetInset
            );
            df.position.set(fx, drawerYs[dIdx], fix.z + fix.d + 0.002);
            root.add(df);

            const knob = new THREE.Mesh(new THREE.SphereGeometry(0.013, 10, 10), mats.chrome);
            knob.position.set(fx, drawerYs[dIdx], fix.z + fix.d + 0.016);
            root.add(knob);
          }
        }
      }
    }

    if (fix.type === 'sink_counter') {
      const basin = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.015, 0.42), mats.applianceSteel);
      basin.position.set(cx - 0.12, fix.h + 0.004, cz);
      root.add(basin);

      const tapStem = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.25, 12), mats.chrome);
      tapStem.position.set(cx - 0.12, fix.h + 0.12, fix.z + 0.08);
      root.add(tapStem);

      const tapSpout = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 0.15), mats.chrome);
      tapSpout.position.set(cx - 0.12, fix.h + 0.24, fix.z + 0.15);
      root.add(tapSpout);
    }

    boxColliders.push({ minX: fix.x, maxX: fix.x + fix.w, minZ: fix.z, maxZ: fix.z + fix.d });
    return;
  }

    if (fix.type === 'fridge' || fix.type === 'freezer') {
    // Openable brushed stainless steel side-by-side fridge/freezer (Photo 5) + grey Shaker cabinets to ceiling
    const wallT = 0.036;
    const isFridge = fix.type === 'fridge';
    const interiorMat = new THREE.MeshStandardMaterial({
      color: isFridge ? 0xf2f7fb : 0xe8f1f8,
      emissive: isFridge ? 0xdbeeff : 0xcce3f5,
      emissiveIntensity: 0.04,
      roughness: 0.35,
    });

    // Outer steel enclosure sides/back/top/bottom leaving -X face open behind hinged door
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, fix.h, fix.d - 0.01), mats.applianceSteel);
    backWall.position.set(fix.x + fix.w - wallT / 2 - 0.005, fix.h / 2, cz);
    root.add(backWall);

    for (const sz of [fix.z + wallT / 2 + 0.005, fix.z + fix.d - wallT / 2 - 0.005]) {
      const side = new THREE.Mesh(new THREE.BoxGeometry(fix.w - 0.045, fix.h, wallT), mats.applianceSteel);
      side.position.set(cx + 0.018, fix.h / 2, sz);
      side.castShadow = true;
      root.add(side);
    }
    for (const sy of [wallT / 2, fix.h - wallT / 2]) {
      const cap = new THREE.Mesh(new THREE.BoxGeometry(fix.w - 0.045, wallT, fix.d - 0.01), mats.applianceSteel);
      cap.position.set(cx + 0.018, sy, cz);
      root.add(cap);
    }

    // Bright interior liner
    const backLiner = new THREE.Mesh(new THREE.BoxGeometry(0.01, fix.h - wallT * 2, fix.d - wallT * 2 - 0.01), interiorMat);
    backLiner.position.set(fix.x + fix.w - wallT - 0.005, fix.h / 2, cz);
    root.add(backLiner);

    if (isFridge) {
      const shelfMat = new THREE.MeshStandardMaterial({ color: 0xcbe3f0, roughness: 0.15, transparent: true, opacity: 0.85 });
      const milkMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 });
      const juiceMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.5 });
      const bottleMat = new THREE.MeshStandardMaterial({ color: 0x2f6f44, roughness: 0.25 });
      const tomatoMat = new THREE.MeshStandardMaterial({ color: 0xd9483b, roughness: 0.5 });

      for (let s = 0; s < 4; s++) {
        const sy = 0.42 + s * 0.36;
        const sh = new THREE.Mesh(new THREE.BoxGeometry(fix.w - 0.11, 0.014, fix.d - 0.10), shelfMat);
        sh.position.set(cx + 0.02, sy, cz);
        root.add(sh);

        if (s === 0) {
          const bin = new THREE.Mesh(new THREE.BoxGeometry(fix.w - 0.12, 0.22, fix.d - 0.12), shelfMat);
          bin.position.set(cx + 0.02, 0.18, cz);
          root.add(bin);
        } else if (s === 1) {
          const carton = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.22, 0.08), milkMat);
          carton.position.set(cx - 0.03, sy + 0.12, cz - 0.11);
          root.add(carton);
          const juice = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.21, 0.08), juiceMat);
          juice.position.set(cx - 0.02, sy + 0.115, cz + 0.02);
          root.add(juice);
          const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.04, 0.25, 12), bottleMat);
          bottle.position.set(cx + 0.05, sy + 0.135, cz + 0.13);
          root.add(bottle);
        } else if (s === 2) {
          const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.08, 0.07, 14), tomatoMat);
          bowl.position.set(cx, sy + 0.045, cz - 0.04);
          root.add(bowl);
        }
      }
    } else {
      const drawerMat = new THREE.MeshStandardMaterial({ color: 0xd8e5f0, roughness: 0.38 });
      for (let s = 0; s < 5; s++) {
        const dr = new THREE.Mesh(new THREE.BoxGeometry(fix.w - 0.11, 0.25, fix.d - 0.10), drawerMat);
        dr.position.set(cx + 0.02, 0.22 + s * 0.33, cz);
        root.add(dr);
      }
    }

    // Hinged front stainless steel door (fridge hinged North at fix.z; freezer hinged South at fix.z + fix.d)
    const doorPivot = new THREE.Group();
    const doorW = fix.d - 0.01;
    const doorThick = 0.042;
    if (isFridge) {
      doorPivot.position.set(fix.x + doorThick / 2, fix.h / 2, fix.z + 0.005);
      const panel = new THREE.Mesh(new THREE.BoxGeometry(doorThick, fix.h - 0.01, doorW), mats.applianceSteel);
      panel.position.set(0, 0, doorW / 2);
      panel.castShadow = true;
      doorPivot.add(panel);

      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.85, 10), mats.chrome);
      handle.position.set(-doorThick / 2 - 0.018, 0.14, doorW - 0.08);
      doorPivot.add(handle);
    } else {
      doorPivot.position.set(fix.x + doorThick / 2, fix.h / 2, fix.z + fix.d - 0.005);
      const panel = new THREE.Mesh(new THREE.BoxGeometry(doorThick, fix.h - 0.01, doorW), mats.applianceSteel);
      panel.position.set(0, 0, -doorW / 2);
      panel.castShadow = true;
      doorPivot.add(panel);

      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.85, 10), mats.chrome);
      handle.position.set(-doorThick / 2 - 0.018, 0.14, -doorW + 0.08);
      doorPivot.add(handle);
    }
    root.add(doorPivot);

    interactiveCabinets.push({
      id: fix.id,
      label: isFridge ? 'Fridge (K)' : 'Freezer (F)',
      category: isFridge ? 'fridge' : 'freezer',
      worldCenter: { x: fix.x, z: cz },
      interactY: 1.25,
      interiorMat,
      openState: 0,
      progress: 0,
      pivots: [{ group: doorPivot, openDelta: isFridge ? -1.65 : 1.65 }],
    });

    // Over-fridge grey Shaker cabinet reaching 3.40m ceiling
    const overH = CEILING_HEIGHT - 0.10 - floorElevation - fix.h;
    const overCab = new THREE.Mesh(
      new THREE.BoxGeometry(fix.w - 0.01, overH, fix.d - 0.01),
      mats.kitchenCabinet
    );
    overCab.position.set(cx, fix.h + overH / 2, cz);
    overCab.castShadow = true;
    root.add(overCab);

    boxColliders.push({ minX: fix.x, maxX: fix.x + fix.w, minZ: fix.z, maxZ: fix.z + fix.d });
    return;
  }

  if (fix.type === 'wardrobe') {
    // Openable floor-to-ceiling white Shaker built-in wardrobes (Photo 10)
    const fullH = CEILING_HEIGHT - 0.06;
    const lowCabH = 2.18;
    const topCabH = fullH - lowCabH;
    const wallT = 0.025;
    const facesPosZ = fix.doorFace === '+Z';

    // Upper solid transom cupboard (2.18m to ceiling)
    const topBody = new THREE.Mesh(
      new THREE.BoxGeometry(fix.w - 0.006, topCabH, fix.d - 0.008),
      mats.wardrobeWhite
    );
    topBody.position.set(cx, lowCabH + topCabH / 2, cz);
    topBody.castShadow = true;
    topBody.receiveShadow = true;
    root.add(topBody);

    const zTopPanel = facesPosZ ? fix.z + fix.d + 0.002 : fix.z - 0.002;
    const zTopKnob = facesPosZ ? fix.z + fix.d + 0.014 : fix.z - 0.014;
    const topPanel = new THREE.Mesh(new THREE.BoxGeometry(fix.w - 0.08, 0.92, 0.01), mats.wardrobeInset);
    topPanel.position.set(cx, 2.75, zTopPanel);
    root.add(topPanel);
    const topKnob = new THREE.Mesh(new THREE.SphereGeometry(0.013, 10, 10), mats.chrome);
    topKnob.position.set(cx + fix.w * 0.34, 2.38, zTopKnob);
    root.add(topKnob);

    // Openable lower wardrobe carcass (0..2.18m)
    const backZ = facesPosZ ? fix.z + wallT / 2 : fix.z + fix.d - wallT / 2;
    const back = new THREE.Mesh(new THREE.BoxGeometry(fix.w - 0.008, lowCabH, wallT), mats.wardrobeInset);
    back.position.set(cx, lowCabH / 2, backZ);
    root.add(back);

    for (const sx of [fix.x + wallT / 2 + 0.002, fix.x + fix.w - wallT / 2 - 0.002]) {
      const side = new THREE.Mesh(new THREE.BoxGeometry(wallT, lowCabH, fix.d - 0.02), mats.wardrobeWhite);
      side.position.set(sx, lowCabH / 2, cz);
      side.castShadow = true;
      root.add(side);
    }
    for (const py of [0.02, lowCabH - 0.012]) {
      const board = new THREE.Mesh(new THREE.BoxGeometry(fix.w - 0.01, 0.024, fix.d - 0.02), mats.wardrobeInset);
      board.position.set(cx, py, cz);
      root.add(board);
    }

    // Interior wardrobe contents (shelves/broom closet for 'ST', hanging clothes + shelf for 'G')
    if (fix.label === 'ST') {
      for (const sy of [0.65, 1.25, 1.82]) {
        const sh = new THREE.Mesh(new THREE.BoxGeometry(fix.w - 0.08, 0.018, fix.d - 0.08), mats.wardrobeInset);
        sh.position.set(cx + 0.06, sy, cz);
        root.add(sh);
      }
      const broom = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 1.45, 8), mats.trim);
      broom.position.set(fix.x + 0.14, 0.76, cz);
      root.add(broom);
      const vac = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.34, 14), mats.applianceSteel);
      vac.position.set(cx + 0.08, 0.19, cz);
      root.add(vac);
    } else {
      const topShelf = new THREE.Mesh(new THREE.BoxGeometry(fix.w - 0.06, 0.02, fix.d - 0.08), mats.wardrobeInset);
      topShelf.position.set(cx, 1.84, cz);
      root.add(topShelf);

      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, fix.w - 0.06, 10), mats.chrome);
      rod.rotation.z = Math.PI / 2;
      rod.position.set(cx, 1.68, cz);
      root.add(rod);

      const coatColors = ['#3d4f63', '#d8cfc2', '#4f6454', '#8c5646'];
      for (let h = 0; h < 4; h++) {
        const hm = createTextileMaterial({ style: h % 2 === 0 ? 'melange' : 'twill', color: coatColors[h] });
        const cw = 0.055;
        const ch = 0.85 + (h % 2) * 0.15;
        const cd = 0.36;
        const coat = new THREE.Mesh(scaleBoxMetricUVs(new THREE.BoxGeometry(cw, ch, cd), cw, ch, cd, 2.2), hm);
        coat.position.set(fix.x + 0.14 + h * ((fix.w - 0.28) / 3), 1.20, cz);
        root.add(coat);
      }
      const box = new THREE.Mesh(
        scaleBoxMetricUVs(new THREE.BoxGeometry(0.32, 0.20, 0.34), 0.32, 0.20, 0.34, 2.2),
        createTextileMaterial({ style: 'melange', color: '#8f877b' })
      );
      box.position.set(cx, 1.95, cz);
      root.add(box);
    }

    // Hinged lower wardrobe door pivoting outward from left edge
    const frontZ = facesPosZ ? fix.z + fix.d - 0.012 : fix.z + 0.012;
    const doorW = fix.w - 0.01;
    const doorH = lowCabH - 0.01;
    const doorPivot = new THREE.Group();
    doorPivot.position.set(fix.x + 0.005, lowCabH / 2, frontZ);

    const doorBody = new THREE.Mesh(new THREE.BoxGeometry(doorW, doorH, 0.02), mats.wardrobeWhite);
    doorBody.position.set(doorW / 2, 0, 0);
    doorBody.castShadow = true;
    doorBody.receiveShadow = true;
    doorPivot.add(doorBody);

    const lowPanel = new THREE.Mesh(new THREE.BoxGeometry(doorW - 0.08, 1.92, 0.01), mats.wardrobeInset);
    lowPanel.position.set(doorW / 2, 0.02, facesPosZ ? 0.01 : -0.01);
    doorPivot.add(lowPanel);

    const lowKnob = new THREE.Mesh(new THREE.SphereGeometry(0.013, 10, 10), mats.chrome);
    lowKnob.position.set(doorW - 0.08, 0.02, facesPosZ ? 0.024 : -0.024);
    doorPivot.add(lowKnob);

    root.add(doorPivot);
    interactiveCabinets.push({
      id: fix.id,
      label: fix.label === 'ST' ? 'Cleaning Closet (ST)' : 'Wardrobe (G)',
      category: 'wardrobe',
      worldCenter: { x: cx, z: frontZ },
      interactY: 1.25,
      openState: 0,
      progress: 0,
      pivots: [{ group: doorPivot, openDelta: facesPosZ ? -1.62 : 1.62 }],
    });

    boxColliders.push({ minX: fix.x, maxX: fix.x + fix.w, minZ: fix.z, maxZ: fix.z + fix.d });
    return;
  }

  if (fix.type === 'coat_rack') {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, 0.04), mats.trim);
    bar.position.set(cx, 1.55, fix.z + 0.03);
    root.add(bar);
    for (let i = -1; i <= 1; i++) {
      const hook = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.06, 8), mats.chrome);
      hook.rotation.x = Math.PI / 2;
      hook.position.set(cx + i * 0.10, 1.55, fix.z + 0.07);
      root.add(hook);
    }
    return;
  }

  if (fix.type === 'toilet') {
    const group = new THREE.Group();
    group.position.set(cx, 0, cz);
    if (fix.facing === '-Z') group.rotation.y = Math.PI;
    else if (fix.facing === '-X') group.rotation.y = -Math.PI / 2;
    else if (fix.facing === '+X') group.rotation.y = Math.PI / 2;

    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.14, 0.40, 18), mats.porcelain);
    base.position.set(0, 0.20, 0.08);
    group.add(base);

    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.16, 0.06, 18), mats.porcelain);
    bowl.position.set(0, 0.41, 0.08);
    group.add(bowl);

    const tank = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.42, 0.16), mats.porcelain);
    tank.position.set(0, 0.58, -0.18);
    group.add(tank);

    root.add(group);
    boxColliders.push({ minX: fix.x, maxX: fix.x + fix.w, minZ: fix.z, maxZ: fix.z + fix.d });
    return;
  }

  if (fix.type === 'vanity') {
    // White modern drawer vanity + LED-lit mirror cabinet + towel rail (Photo 6)
    const dir = fix.facing === '-Z' ? -1 : 1;
    const cabinet = new THREE.Mesh(new THREE.BoxGeometry(fix.w, 0.64, fix.d), mats.wardrobeWhite);
    cabinet.position.set(cx, 0.48, cz);
    root.add(cabinet);

    const basin = new THREE.Mesh(new THREE.BoxGeometry(fix.w + 0.02, 0.07, fix.d + 0.02), mats.porcelain);
    basin.position.set(cx, 0.84, cz);
    root.add(basin);

    const faucet = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.018, 0.14, 10), mats.chrome);
    faucet.position.set(cx, 0.93, cz - dir * fix.d * 0.3);
    root.add(faucet);

    const mirrorZ = dir === 1 ? fix.z + 0.06 : fix.z + fix.d - 0.06;
    const mirrorCab = new THREE.Mesh(
      new THREE.BoxGeometry(fix.w * 0.96, 0.82, 0.12),
      new THREE.MeshStandardMaterial({ color: 0xd9e8f2, roughness: 0.08, metalness: 0.88 })
    );
    mirrorCab.position.set(cx, 1.56, mirrorZ);
    root.add(mirrorCab);

    const ledBar = new THREE.Mesh(
      new THREE.BoxGeometry(fix.w * 0.96, 0.03, 0.14),
      new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xf4f8ff, emissiveIntensity: 1.1 })
    );
    ledBar.position.set(cx, 1.98, mirrorZ + dir * 0.01);
    root.add(ledBar);

    boxColliders.push({ minX: fix.x, maxX: fix.x + fix.w, minZ: fix.z, maxZ: fix.z + fix.d });
    return;
  }

  if (fix.type === 'shower') {
    const glassPanel = new THREE.Mesh(new THREE.BoxGeometry(0.02, fix.h, fix.d), mats.glass);
    glassPanel.position.set(fix.x, fix.h / 2, cz);
    root.add(glassPanel);

    const riser = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 1.15, 10), mats.chrome);
    riser.position.set(fix.x + fix.w - 0.05, 1.45, cz);
    root.add(riser);

    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.02, 16), mats.chrome);
    head.position.set(fix.x + fix.w - 0.22, 2.08, cz);
    root.add(head);

    // Chrome heated towel rail beside shower (Photo 6)
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.03, 1.25, 0.36), mats.chrome);
    rail.position.set(fix.x - 0.14, 1.35, fix.z - 0.16);
    root.add(rail);

    boxColliders.push({ minX: fix.x - 0.03, maxX: fix.x + 0.03, minZ: fix.z, maxZ: fix.z + fix.d });
  }
}

function buildScaleGrid() {
  const bbox = getBoundingBox();
  const points = [];
  const xStart = Math.floor(bbox.minX / GRID_STEP) * GRID_STEP;
  const xEnd = Math.ceil(bbox.maxX / GRID_STEP) * GRID_STEP;
  const zStart = Math.floor(bbox.minZ / GRID_STEP) * GRID_STEP;
  const zEnd = Math.ceil(bbox.maxZ / GRID_STEP) * GRID_STEP;
  const y = 0.008;

  for (let x = xStart; x <= xEnd + 1e-4; x += GRID_STEP) {
    points.push(new THREE.Vector3(x, y, zStart), new THREE.Vector3(x, y, zEnd));
  }
  for (let z = zStart; z <= zEnd + 1e-4; z += GRID_STEP) {
    points.push(new THREE.Vector3(xStart, y, z), new THREE.Vector3(xEnd, y, z));
  }

  const geo = new THREE.BufferGeometry().setFromPoints(points);
  const mat = new THREE.LineBasicMaterial({ color: 0x2563eb, transparent: true, opacity: 0.42 });
  return new THREE.LineSegments(geo, mat);
}

function makeMeasurementLabelTex(text, subText = null) {
  const c = document.createElement('canvas');
  c.width = subText ? 512 : 256;
  c.height = subText ? 160 : 88;
  const ctx = c.getContext('2d');

  ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.9)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(6, 6, c.width - 12, c.height - 12, subText ? 26 : 18);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (subText) {
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 34px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText(text, c.width / 2, 54);
    ctx.fillStyle = '#7dd3fc';
    ctx.font = 'bold 38px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText(subText, c.width / 2, 110);
  } else {
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 44px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText(text, c.width / 2, c.height / 2 + 2);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildRoomMeasurements() {
  const group = new THREE.Group();
  group.name = 'RoomMeasurementsGroup';
  const linePts = [];
  const lineY = 0.024;
  const labelY = 0.027;
  const inset = 0.22;
  const trim = 0.16;

  for (const room of ROOMS) {
    const m = getRoomMeasurements(room);
    if (!m) continue;

    for (const edge of m.edges) {
      const usableLen = edge.lengthM - trim * 2;
      if (usableLen < 0.35) continue;

      const ox = edge.nx * inset;
      const oz = edge.nz * inset;
      const ax = edge.p1[0] + edge.ux * trim + ox;
      const az = edge.p1[1] + edge.uz * trim + oz;
      const bx = edge.p2[0] - edge.ux * trim + ox;
      const bz = edge.p2[1] - edge.uz * trim + oz;

      // Dimension line & end ticks parallel to wall face
      linePts.push(new THREE.Vector3(ax, lineY, az), new THREE.Vector3(bx, lineY, bz));
      for (const [ex, ez] of [[ax, az], [bx, bz]]) {
        linePts.push(
          new THREE.Vector3(ex - edge.nx * 0.075, lineY, ez - edge.nz * 0.075),
          new THREE.Vector3(ex + edge.nx * 0.075, lineY, ez + edge.nz * 0.075)
        );
      }

      // Flat floor meter badge aligned along the wall
      const tex = makeMeasurementLabelTex(`${edge.lengthM.toFixed(2)} m`);
      const mat = new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      });
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.21), mat);
      plane.position.set((ax + bx) * 0.5, labelY, (az + bz) * 0.5);
      plane.rotation.order = 'YXZ';
      let rotY = Math.atan2(-edge.uz, edge.ux);
      if (edge.ux < -0.1 || (Math.abs(edge.ux) <= 0.1 && edge.uz < 0)) {
        rotY += Math.PI;
      }
      plane.rotation.y = rotY;
      plane.rotation.x = -Math.PI / 2;
      group.add(plane);
    }

    // Overhead room dimension summary badge readable above furniture
    const shortTitle = (room.shortName || room.name).replace(/\n/g, ' ');
    const dimsText = `${m.widthM.toFixed(2)} × ${m.depthM.toFixed(2)} m · ${m.areaSqm.toFixed(1)} m²`;
    const spriteTex = makeMeasurementLabelTex(shortTitle, dimsText);
    const spriteMat = new THREE.SpriteMaterial({
      map: spriteTex,
      transparent: true,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(spriteMat);
    const smallRoom = room.id === 'wc' || room.id === 'entre' || room.id === 'balkong' || room.id === 'sovrum-r';
    sprite.scale.set(smallRoom ? 1.15 : 1.58, smallRoom ? 0.36 : 0.49, 1);
    sprite.position.set(room.labelPos[0], 2.66, room.labelPos[1]);
    group.add(sprite);
  }

  const lineGeo = new THREE.BufferGeometry().setFromPoints(linePts);
  const lineMat = new THREE.LineBasicMaterial({ color: 0x0284c7, transparent: true, opacity: 0.92 });
  group.add(new THREE.LineSegments(lineGeo, lineMat));
  return group;
}

function buildWindowCurtains(mats) {
  const group = new THREE.Group();
  group.name = 'WindowCurtainsGroup';

  // Soft sheer Nordic linen fabric — completely non-reflective
  const curtainMat = createTextileMaterial({
    style: 'linen',
    color: '#f9f6ef',
    repeatX: 2.2,
    repeatY: 7.5,
    bumpScale: 0.0055,
    transparent: true,
    opacity: 0.90,
    side: THREE.DoubleSide,
  });

  const makePleatedPanelGeo = (panelW, panelH) => {
    const geo = new THREE.PlaneGeometry(panelW, panelH, 24, 1);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i);
      const t = (px + panelW / 2) / panelW;
      const py = pos.getY(i);
      const heightFactor = 0.75 + 0.25 * (1 - (py + panelH / 2) / panelH);
      pos.setZ(i, Math.sin(t * Math.PI * 7) * 0.032 * heightFactor);
    }
    geo.computeVertexNormals();
    return geo;
  };

  const trackMat = new THREE.MeshStandardMaterial({ color: 0xf1f0ec, roughness: 0.35, metalness: 0.25 });
  const rodH = CEILING_HEIGHT - 0.016;
  const curtainH = CEILING_HEIGHT - 0.028;

  for (const wall of WALLS) {
    // Exclude bathroom window (ext-wc-east) and all doors (including door-balcony)
    if (wall.id === 'ext-wc-east') continue;
    const windows = (wall.openings || []).filter((op) => op.type === 'window');
    if (windows.length === 0) continue;

    const [x1, z1] = wall.p1;
    const [x2, z2] = wall.p2;
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 1e-4) continue;
    const ux = dx / len;
    const uz = dz / len;
    const angle = Math.atan2(-uz, ux);
    const zInRoom = wall.thickness / 2 + 0.135;

    for (const op of windows) {
      const w = op.end - op.start;
      const mid = (op.start + op.end) / 2;
      const cg = new THREE.Group();
      cg.position.set(x1 + ux * mid, 0, z1 + uz * mid);
      cg.rotation.y = angle;

      const panelW = Math.min(0.40, Math.max(0.28, w * 0.27));
      const overhang = 0.12;
      const trackW = w + overhang * 2;

      // Slim ceiling curtain track spanning across window
      const track = new THREE.Mesh(new THREE.BoxGeometry(trackW, 0.022, 0.026), trackMat);
      track.position.set(0, rodH, zInRoom);
      cg.add(track);

      // Left & right full ceiling-to-floor pleated curtain panels
      const panelGeo = makePleatedPanelGeo(panelW, curtainH);
      const panelCenterOffset = w / 2 + overhang - panelW / 2;
      for (const sx of [-1, 1]) {
        const panel = new THREE.Mesh(panelGeo, curtainMat);
        panel.position.set(sx * panelCenterOffset, curtainH / 2 + 0.004, zInRoom);
        panel.receiveShadow = true;
        cg.add(panel);
      }

      group.add(cg);
    }
  }

  return group;
}

function buildWallContactAO(root) {
  const aoCanvas = document.createElement('canvas');
  aoCanvas.width = 64;
  aoCanvas.height = 4;
  const ctx = aoCanvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 64, 0);
  grad.addColorStop(0, 'rgba(18, 16, 14, 0.22)');
  grad.addColorStop(0.5, 'rgba(18, 16, 14, 0.08)');
  grad.addColorStop(1, 'rgba(18, 16, 14, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 4);

  const aoTex = new THREE.CanvasTexture(aoCanvas);
  const aoMat = new THREE.MeshBasicMaterial({
    map: aoTex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });

  const stripDepth = 0.24;
  for (const wall of WALLS) {
    const [x1, z1] = wall.p1;
    const [x2, z2] = wall.p2;
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 0.2) continue;
    const ux = dx / len;
    const uz = dz / len;
    const nx = -uz;
    const nz = ux;
    const halfT = wall.thickness / 2;
    const ang = Math.atan2(dz, dx);

    const ops = [...(wall.openings || [])].sort((a, b) => a.start - b.start);
    let cur = 0;
    const segs = [];
    for (const op of ops) {
      if (op.type === 'door') {
        if (op.start > cur) segs.push([cur, op.start]);
        cur = Math.max(cur, op.end);
      }
    }
    if (cur < len) segs.push([cur, len]);

    for (const [s, e] of segs) {
      const segLen = e - s;
      if (segLen < 0.15) continue;
      const mid = (s + e) / 2;
      const mx = x1 + ux * mid;
      const mz = z1 + uz * mid;
      for (const side of [-1, 1]) {
        const geo = new THREE.PlaneGeometry(segLen, stripDepth);
        const mesh = new THREE.Mesh(geo, aoMat);
        mesh.rotation.order = 'YXZ';
        mesh.rotation.x = -Math.PI / 2;
        mesh.rotation.z = side === 1 ? -ang + Math.PI / 2 : -ang - Math.PI / 2;
        const offset = halfT + stripDepth / 2 - 0.01;
        mesh.position.set(mx + nx * side * offset, 0.004, mz + nz * side * offset);
        root.add(mesh);
      }
    }
  }
}

function makeSkyTexture(stops, withStars = false) {
  const c = document.createElement('canvas');
  c.width = withStars ? 512 : 4;
  c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  for (const [pos, col] of stops) g.addColorStop(pos, col);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, c.width, c.height);
  if (withStars) {
    for (let i = 0; i < 220; i++) {
      const x = (i * 197) % 512;
      const y = (i * 89) % 135;
      ctx.fillStyle = `rgba(240, 248, 255, ${0.35 + (i % 5) * 0.14})`;
      ctx.fillRect(x, y, i % 7 === 0 ? 2 : 1, i % 7 === 0 ? 2 : 1);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildExteriorEnvironment(root, mats, lightingRefs = null) {
  const skyTextures = {
    day: makeSkyTexture([
      [0.0, '#5d93c9'],
      [0.45, '#9ec3e5'],
      [0.62, '#dfebf5'],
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
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(110, 28, 18), skyDomeMat);
  skyDome.position.set(-5, -2, -5);
  root.add(skyDome);

  if (lightingRefs) {
    lightingRefs.skyDomeMat = skyDomeMat;
    lightingRefs.skyTextures = skyTextures;
  }

  // Ground is 11.4m below floor level -> apartment sits authentically on the 4th floor!
  const groundY = -11.4;
  const streetMat = new THREE.MeshStandardMaterial({ color: 0x767a7e, roughness: 0.92 });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(180, 180), streetMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(-10, groundY, -5);
  ground.receiveShadow = true;
  root.add(ground);

  // Lower 3 stories of our own historic building drop cleanly from y = 0 down to street (y = -11.4)
  const plinthMat = new THREE.MeshStandardMaterial({ color: 0x6f706b, roughness: 0.9 });
  const lowerWinMat = new THREE.MeshStandardMaterial({ color: 0x26313c, roughness: 0.22, metalness: 0.45 });
  const winLitMat = new THREE.MeshStandardMaterial({
    color: 0x2b3642,
    emissive: new THREE.Color(0xffca7a),
    emissiveIntensity: 0,
    roughness: 0.25,
    metalness: 0.35,
  });
  if (lightingRefs) lightingRefs.streetWinLitMat = winLitMat;

  const corniceMat = new THREE.MeshStandardMaterial({ color: 0xcab68f, roughness: 0.85 });

  // Lower facade under West & South wings (stop at y = -0.08 cleanly underneath interior floor slab)
  const lowerFacadeH = 11.32;
  const ownLowerWest = new THREE.Mesh(new THREE.BoxGeometry(13.2, lowerFacadeH, 10.6), mats.walls.exterior);
  ownLowerWest.position.set(6.2, groundY + lowerFacadeH / 2, -5.0);
  ownLowerWest.receiveShadow = true;
  root.add(ownLowerWest);

  const ownLowerEast = new THREE.Mesh(new THREE.BoxGeometry(8.2, lowerFacadeH, 6.6), mats.walls.exterior);
  ownLowerEast.position.set(16.6, groundY + lowerFacadeH / 2, -3.1);
  ownLowerEast.receiveShadow = true;
  root.add(ownLowerEast);

  // Granite basement plinth + horizontal belt cornices along lower stories
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(13.3, 1.5, 10.7), plinthMat);
  plinth.position.set(6.2, groundY + 0.75, -5.0);
  root.add(plinth);
  for (const fy of [-3.8, -7.6]) {
    const belt = new THREE.Mesh(new THREE.BoxGeometry(13.36, 0.16, 10.76), corniceMat);
    belt.position.set(6.2, fy, -5.0);
    root.add(belt);
  }
  // Lower-story West windows + lower balconies below our 4th-floor balcony
  for (const wy of [-2.0, -5.8, -9.4]) {
    for (const wz of [-9.0, -7.0, -4.3, -1.9]) {
      const lw = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.9, 1.3), (wy + wz) % 2 === 0 ? winLitMat : lowerWinMat);
      lw.position.set(-0.42, wy, wz);
      root.add(lw);
    }
    if (wy > -8.0) {
      const lb = new THREE.Mesh(new THREE.BoxGeometry(1.54, 0.14, 2.69), mats.floors.balcony);
      lb.position.set(-1.17, wy - 1.15, -9.05);
      root.add(lb);
      const lrail = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.0, 2.69), mats.balconyRail);
      lrail.position.set(-1.92, wy - 0.65, -9.05);
      root.add(lrail);
    }
  }

  // --- LUSH CITY PARK OUTSIDE THE BALCONY (WEST SIDE) ---
  // Paved sidewalk promenade along apartment West front
  const curb = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.14, 90), streetMat);
  curb.position.set(-1.8, groundY + 0.07, -5);
  curb.receiveShadow = true;
  root.add(curb);

  // Expansive park lawn (x = -8 to -58)
  const parkLawn = new THREE.Mesh(
    new THREE.PlaneGeometry(52, 92),
    new THREE.MeshStandardMaterial({ color: 0x4f7842, roughness: 0.96 })
  );
  parkLawn.rotation.x = -Math.PI / 2;
  parkLawn.position.set(-34, groundY + 0.04, -5);
  parkLawn.receiveShadow = true;
  root.add(parkLawn);

  // Winding gravel park paths + central plaza
  const gravelMat = new THREE.MeshStandardMaterial({ color: 0xc9beaa, roughness: 0.94 });
  const mainPath = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 86), gravelMat);
  mainPath.rotation.x = -Math.PI / 2;
  mainPath.position.set(-16.5, groundY + 0.06, -5);
  mainPath.receiveShadow = true;
  root.add(mainPath);

  const crossPath = new THREE.Mesh(new THREE.PlaneGeometry(48, 2.8), gravelMat);
  crossPath.rotation.x = -Math.PI / 2;
  crossPath.rotation.z = 0.12;
  crossPath.position.set(-32, groundY + 0.065, -6.5);
  crossPath.receiveShadow = true;
  root.add(crossPath);

  // Reflective park pond visible down & across from balcony
  const pondRing = new THREE.Mesh(new THREE.RingGeometry(4.6, 5.2, 32), gravelMat);
  pondRing.rotation.x = -Math.PI / 2;
  pondRing.position.set(-29, groundY + 0.07, -8);
  root.add(pondRing);

  const pondWater = new THREE.Mesh(
    new THREE.CircleGeometry(4.6, 32),
    new THREE.MeshPhysicalMaterial({
      color: 0x386675,
      roughness: 0.08,
      metalness: 0.15,
      clearcoat: 0.9,
      envMapIntensity: 1.6,
    })
  );
  pondWater.rotation.x = -Math.PI / 2;
  pondWater.position.set(-29, groundY + 0.08, -8);
  root.add(pondWater);

  // Wooden park benches along path + warm street/park lanterns (glow at evening/night!)
  const benchWood = new THREE.MeshStandardMaterial({ color: 0x7b5334, roughness: 0.8 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x222926, roughness: 0.45, metalness: 0.7 });
  for (const bz of [-16, -9, -1, 6]) {
    const bench = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.48, 1.8), benchWood);
    bench.position.set(-14.2, groundY + 0.24, bz);
    root.add(bench);

    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 4.2, 8), ironMat);
    pole.position.set(-14.6, groundY + 2.1, bz + 2.4);
    root.add(pole);

    const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 10), winLitMat);
    lantern.position.set(-14.6, groundY + 4.3, bz + 2.4);
    root.add(lantern);
  }

  // Distant historic townhouses on far side of park (x = -66)
  const parkFarBuildings = new THREE.Mesh(new THREE.BoxGeometry(14, 24, 92), mats.walls.exterior);
  parkFarBuildings.position.set(-67, groundY + 12, -5);
  parkFarBuildings.receiveShadow = true;
  root.add(parkFarBuildings);
  for (const wy of [groundY + 3, groundY + 7.5, groundY + 12, groundY + 16.5]) {
    for (let wz = -38; wz <= 28; wz += 4.2) {
      const fw = new THREE.Mesh(new THREE.BoxGeometry(0.15, 2.0, 1.3), (Math.round(wy) + Math.round(wz)) % 3 === 0 ? winLitMat : lowerWinMat);
      fw.position.set(-59.9, wy, wz);
      root.add(fw);
    }
  }

  // Courtyard facade behind North courtyard windows
  const facadeCourtyard = new THREE.Mesh(
    new THREE.BoxGeometry(38, 22, 10),
    new THREE.MeshStandardMaterial({ color: 0xdccda9, roughness: 0.9 })
  );
  facadeCourtyard.position.set(15, groundY + 11, -26);
  facadeCourtyard.receiveShadow = true;
  root.add(facadeCourtyard);

  // Tall leafy park & courtyard trees rising cleanly up to 3rd/4th floor canopy height!
  const leafMats = [
    new THREE.MeshStandardMaterial({ color: 0x456b3f, roughness: 0.86 }),
    new THREE.MeshStandardMaterial({ color: 0x547d47, roughness: 0.86 }),
    new THREE.MeshStandardMaterial({ color: 0x3b5e36, roughness: 0.88 }),
  ];
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4b3c, roughness: 0.9 });
  const treeCoords = [
    // Balcony Park avenue & interior trees (crowns rise to y = -2..+4!)
    [-11.5, -18, 1.35], [-12.0, -7.5, 1.25], [-11.5, 2.0, 1.4],
    [-21.5, -22, 1.5], [-21.0, -12, 1.3], [-21.5, -2.5, 1.45], [-22.0, 7.5, 1.35],
    [-29.0, -18, 1.4], [-35.5, -11, 1.55], [-34.0, 1.0, 1.45],
    [-42.0, -20, 1.6], [-44.0, -6.0, 1.5], [-43.0, 8.0, 1.55],
    // North courtyard trees
    [12.0, -16, 1.3], [19.0, -15, 1.2],
  ];
  treeCoords.forEach(([tx, tz, scale], idx) => {
    const trunkH = 9.0 * scale;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * scale, 0.30 * scale, trunkH, 8), trunkMat);
    trunk.position.set(tx, groundY + trunkH / 2, tz);
    root.add(trunk);
    const lMat = leafMats[idx % leafMats.length];
    const crownBaseY = groundY + trunkH;
    for (const [ox, oy, oz, r] of [[0, 2.2, 0, 2.5], [-1.3, 1.2, 1.0, 1.9], [1.4, 1.4, -0.9, 2.0], [0.4, 3.2, 0.6, 1.7]]) {
      const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(r * scale, 1), lMat);
      crown.position.set(tx + ox * scale, crownBaseY + oy * scale, tz + oz * scale);
      crown.castShadow = true;
      crown.receiveShadow = true;
      root.add(crown);
    }
  });
}
