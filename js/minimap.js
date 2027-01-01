import {
  BALCONY,
  DOOR_JAMB_WIDTH,
  FIXTURES,
  ROOMS,
  WALLS,
  getBoundingBox,
  pointInPolygon,
} from './floorplan.js';
import { getCatalogItem } from './mioCatalog.js';

export class Minimap {
  constructor(canvas, onTeleportRoom) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.onTeleportRoom = onTeleportRoom;
    this.bbox = getBoundingBox();

    const pad = 12;
    const w = canvas.width - pad * 2;
    const h = canvas.height - pad * 2;
    const bw = this.bbox.maxX - this.bbox.minX;
    const bh = this.bbox.maxZ - this.bbox.minZ;
    this.scale = Math.min(w / bw, h / bh);
    this.offsetX = pad + (w - bw * this.scale) / 2;
    this.offsetY = pad + (h - bh * this.scale) / 2;

    this.bgFloorCanvas = document.createElement('canvas');
    this.bgFloorCanvas.width = canvas.width;
    this.bgFloorCanvas.height = canvas.height;
    this.bgFloorCtx = this.bgFloorCanvas.getContext('2d');
    this.cachedFloorRoomId = undefined;

    this.bgWallsCanvas = document.createElement('canvas');
    this.bgWallsCanvas.width = canvas.width;
    this.bgWallsCanvas.height = canvas.height;
    this.bgWallsCtx = this.bgWallsCanvas.getContext('2d');
    this.buildStaticWallsLayer();

    canvas.addEventListener('click', (e) => {
      const rect = canvas.getBoundingClientRect();
      const cx = ((e.clientX - rect.left) / rect.width) * canvas.width;
      const cy = ((e.clientY - rect.top) / rect.height) * canvas.height;
      const wx = this.bbox.minX + (cx - this.offsetX) / this.scale;
      const wz = this.bbox.minZ + (cy - this.offsetY) / this.scale;

      for (const room of ROOMS) {
        if (pointInPolygon(wx, wz, room.polygon)) {
          this.onTeleportRoom(room);
          break;
        }
      }
    });
  }

  toCanvas(x, z) {
    return [
      this.offsetX + (x - this.bbox.minX) * this.scale,
      this.offsetY + (z - this.bbox.minZ) * this.scale,
    ];
  }

  buildFloorLayer(currentRoomId) {
    const ctx = this.bgFloorCtx;
    ctx.clearRect(0, 0, this.bgFloorCanvas.width, this.bgFloorCanvas.height);

    // 1. Rooms fill
    for (const room of ROOMS) {
      ctx.beginPath();
      room.polygon.forEach(([x, z], i) => {
        const [cx, cy] = this.toCanvas(x, z);
        if (i === 0) ctx.moveTo(cx, cy);
        else ctx.lineTo(cx, cy);
      });
      ctx.closePath();
      if (room.id === currentRoomId) {
        ctx.fillStyle = '#e7f0fd';
      } else if (room.outdoor) {
        ctx.fillStyle = '#f2f4f7';
      } else {
        ctx.fillStyle = '#ffffff';
      }
      ctx.fill();
    }

    // Subtle tile grid in ENTRÉ & WC/D matching PDF
    ctx.strokeStyle = 'rgba(130, 138, 150, 0.35)';
    ctx.lineWidth = 0.6;
    const drawTileGrid = (x0, x1, z0, z1, step) => {
      ctx.beginPath();
      for (let x = x0; x <= x1 + 1e-4; x += step) {
        const [cx0, cy0] = this.toCanvas(x, z0);
        const [cx1, cy1] = this.toCanvas(x, z1);
        ctx.moveTo(cx0, cy0);
        ctx.lineTo(cx1, cy1);
      }
      for (let z = z0; z <= z1 + 1e-4; z += step) {
        const [cx0, cy0] = this.toCanvas(x0, z);
        const [cx1, cy1] = this.toCanvas(x1, z);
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
      const [bx1, by1] = this.toCanvas(BALCONY.xMin, BALCONY.zMin);
      const [bx2, by2] = this.toCanvas(BALCONY.xMax, BALCONY.zMax);
      ctx.strokeStyle = '#333';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(bx1, by1, bx2 - bx1, by2 - by1);
    }

    // 2. Fixtures (0.60m modules, wardrobes, WC)
    ctx.lineWidth = 0.9;
    ctx.strokeStyle = '#555';
    ctx.fillStyle = '#eef0f3';
    for (const fix of FIXTURES) {
      if (fix.type === 'upper_cabinets') continue;
      if (fix.type === 'coat_rack') {
        const [fx, fy] = this.toCanvas(fix.x, fix.z);
        const fw = fix.w * this.scale;
        const fd = fix.d * this.scale;
        ctx.strokeRect(fx, fy, fw, fd);
        for (let k = 1; k <= 3; k++) {
          const lx = fx + (fw * k) / 4;
          ctx.beginPath();
          ctx.moveTo(lx, fy + 1);
          ctx.lineTo(lx, fy + fd - 1);
          ctx.stroke();
        }
        continue;
      }
      if (fix.type === 'open_fireplace') {
        const cxC = fix.cornerX;
        const czC = fix.cornerZ;
        const arm = fix.arm;
        const ret = fix.returnD;
        const hOff = 0.34;
        const [hx1, hy1] = this.toCanvas(cxC - arm, czC - ret);
        const [hx2, hy2] = this.toCanvas(cxC - arm - hOff, czC - ret - hOff);
        const [hx3, hy3] = this.toCanvas(cxC - ret - hOff, czC - arm - hOff);
        const [hx4, hy4] = this.toCanvas(cxC - ret, czC - arm);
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
          const [sx, sy] = this.toCanvas(px, pz);
          if (idx === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        });
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        const faceSpan = arm - ret;
        const [fx1, fy1] = this.toCanvas(cxC - arm + faceSpan * 0.25, czC - ret - faceSpan * 0.25);
        const [fx2, fy2] = this.toCanvas(cxC - arm + faceSpan * 0.75, czC - ret - faceSpan * 0.75);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = Math.max(1.5, 0.16 * this.scale);
        ctx.beginPath();
        ctx.moveTo(fx1, fy1);
        ctx.lineTo(fx2, fy2);
        ctx.stroke();
        ctx.strokeStyle = '#555';
        ctx.lineWidth = 0.9;
        ctx.fillStyle = '#eef0f3';
        continue;
      }
      if (fix.type === 'corner_unit') {
        const [x0, y0] = this.toCanvas(fix.x, fix.z);
        const [x1, y1] = this.toCanvas(fix.x + fix.size, fix.z);
        const [x2, y2] = this.toCanvas(fix.x, fix.z - fix.size);
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        continue;
      }
      const [fx, fy] = this.toCanvas(fix.x, fix.z);
      const fw = fix.w * this.scale;
      const fd = fix.d * this.scale;
      ctx.fillRect(fx, fy, fw, fd);
      ctx.strokeRect(fx, fy, fw, fd);
      if (fix.label) {
        ctx.fillStyle = '#333';
        ctx.font = '6.5px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(fix.label, fx + fw / 2, fy + fd / 2);
        ctx.fillStyle = '#eef0f3';
      }
    }

    // Dashed counter/overhead cabinet outline in KÖK matching PDF
    {
      const [kx1, ky1] = this.toCanvas(1.41, -9.48);
      const [kx2, ky2] = this.toCanvas(6.21, -9.48);
      const [kx3, ky3] = this.toCanvas(5.61, -9.48);
      const [kx4, ky4] = this.toCanvas(5.61, -8.28);
      ctx.save();
      ctx.setLineDash([3, 2]);
      ctx.strokeStyle = '#666';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(kx1, ky1);
      ctx.lineTo(kx2, ky2);
      ctx.moveTo(kx3, ky3);
      ctx.lineTo(kx4, ky4);
      ctx.stroke();
      ctx.restore();
    }
  }

  buildStaticWallsLayer() {
    const ctx = this.bgWallsCtx;
    ctx.clearRect(0, 0, this.bgWallsCanvas.width, this.bgWallsCanvas.height);

    // Solid walls & windows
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
        const [sx, sy] = this.toCanvas(x1 + ux * s, z1 + uz * s);
        const [ex, ey] = this.toCanvas(x1 + ux * e, z1 + uz * e);
        ctx.strokeStyle = color;
        ctx.lineWidth = widthPx;
        ctx.lineCap = 'butt';
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(ex, ey);
        ctx.stroke();
      };

      const solidWidth = Math.max(1.5, wall.thickness * this.scale);
      const openings = [...(wall.openings || [])].sort((a, b) => a.start - b.start);
      let cursor = 0;

      for (const op of openings) {
        if (op.start > cursor) {
          drawSeg(cursor, op.start, wall.exterior ? '#111418' : '#2c3138', solidWidth);
        }
        if (op.type === 'window') {
          drawSeg(op.start, op.end, '#7eb4e2', Math.max(1.5, solidWidth * 0.45));
        }
        cursor = Math.max(cursor, op.end);
      }
      if (cursor < len) {
        drawSeg(cursor, len, wall.exterior ? '#111418' : '#2c3138', solidWidth);
      }
    }

    // Room labels
    ctx.fillStyle = '#4a5260';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const room of ROOMS) {
      const [lx, ly] = this.toCanvas(room.labelPos[0], room.labelPos[1]);
      const text = room.shortName || room.name;
      ctx.font = (room.id === 'balkong' || room.id === 'wc' || room.id === 'sovrum-r') ? 'bold 5.2px sans-serif' : 'bold 6.4px sans-serif';
      const lines = text.split('\n');
      lines.forEach((line, idx) => {
        ctx.fillText(line, lx, ly + (idx - (lines.length - 1) / 2) * 7.2);
      });
    }
  }

  render(playerX, playerZ, playerYaw, currentRoomId, placedItems = [], interactiveDoors = [], residentMarkers = [], dogMarkers = [], toddlerMarkers = [], vacuumMarker = null) {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    const doorProgressMap = new Map(interactiveDoors.map((d) => [d.id, d.progress]));

    if (this.cachedFloorRoomId !== currentRoomId) {
      this.cachedFloorRoomId = currentRoomId;
      this.buildFloorLayer(currentRoomId);
    }
    ctx.drawImage(this.bgFloorCanvas, 0, 0);

    // 2a. Subtle sky-blue cleaned floor coverage tint from Dreame L50 Ultra
    if (vacuumMarker && vacuumMarker.cleanedCoords && vacuumMarker.cleanedCoords.length > 0) {
      const cellPx = Math.max(2.0, (vacuumMarker.cellSize || 0.28) * this.scale * 1.08);
      const halfPx = cellPx * 0.5;
      ctx.fillStyle = 'rgba(14, 165, 233, 0.16)';
      ctx.beginPath();
      const coords = vacuumMarker.cleanedCoords;
      for (let i = 0; i < coords.length; i++) {
        const [cx, cy] = this.toCanvas(coords[i][0], coords[i][1]);
        ctx.rect(cx - halfPx, cy - halfPx, cellPx, cellPx);
      }
      ctx.fill();
    }

    // 2b. Placed Mio furniture footprints
    for (const item of placedItems) {
      const spec = getCatalogItem(item.catalogId);
      if (!spec) continue;
      const fin = spec.finishes[item.finishIndex] || spec.finishes[0];
      const [cx, cy] = this.toCanvas(item.x, item.z);
      const pw = (item.customW || spec.w) * this.scale;
      const pd = (item.customD || spec.d) * this.scale;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate((item.rotationDeg * Math.PI) / 180);
      ctx.fillStyle = fin.hex;
      ctx.globalAlpha = spec.walkable ? 0.45 : 0.85;
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 0.6;
      if (spec.shape === 'round') {
        ctx.beginPath();
        ctx.arc(0, 0, pw / 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.fillRect(-pw / 2, -pd / 2, pw, pd);
        ctx.strokeRect(-pw / 2, -pd / 2, pw, pd);
      }
      ctx.restore();
    }

    ctx.drawImage(this.bgWallsCanvas, 0, 0);

    // 3. Animated doors
    for (const wall of WALLS) {
      const openings = wall.openings || [];
      if (openings.length === 0) continue;
      const [x1, z1] = wall.p1;
      const [x2, z2] = wall.p2;
      const dx = x2 - x1;
      const dz = z2 - z1;
      const len = Math.hypot(dx, dz);
      if (len < 1e-4) continue;
      const ux = dx / len;
      const uz = dz / len;
      const solidWidth = Math.max(1.5, wall.thickness * this.scale);

      const drawSeg = (s, e, color, widthPx) => {
        const [sx, sy] = this.toCanvas(x1 + ux * s, z1 + uz * s);
        const [ex, ey] = this.toCanvas(x1 + ux * e, z1 + uz * e);
        ctx.strokeStyle = color;
        ctx.lineWidth = widthPx;
        ctx.lineCap = 'butt';
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(ex, ey);
        ctx.stroke();
      };

      for (const op of openings) {
        if (op.type !== 'door' || op.noLeaf) continue;
        const prog = doorProgressMap.has(op.id)
          ? doorProgressMap.get(op.id)
          : (op.initialOpen ? 1 : 0);
        if (op.pocketDoor) {
          const halfW = (op.end - op.start - DOOR_JAMB_WIDTH * 2) / 2;
          const slide = Math.max(0, Math.min(1, prog)) * (halfW - 0.035);
          drawSeg(op.start + DOOR_JAMB_WIDTH - slide, op.start + DOOR_JAMB_WIDTH + halfW - slide, '#94a3b8', Math.max(1.2, solidWidth * 0.35));
          drawSeg(op.end - DOOR_JAMB_WIDTH - halfW + slide, op.end - DOOR_JAMB_WIDTH + slide, '#94a3b8', Math.max(1.2, solidWidth * 0.35));
        } else {
          const baseAngle = Math.atan2(-uz, ux);
          const swingSide = -(op.swingDir || 1);
          const jambOffset = swingSide * (wall.thickness / 2 + 0.010);
          const offX = -uz * jambOffset;
          const offZ = ux * jambOffset;
          const maxDegL = Array.isArray(op.maxOpenDeg) ? op.maxOpenDeg[0] : (op.maxOpenDeg ?? 170);
          const maxDegR = Array.isArray(op.maxOpenDeg) ? op.maxOpenDeg[1] : (op.maxOpenDeg ?? 170);

          const drawSwing = (sHinge, leafLen, dirSign, a90, aMax) => {
            const hx = x1 + ux * sHinge + offX;
            const hz = z1 + uz * sHinge + offZ;
            const [chx, chy] = this.toCanvas(hx, hz);
            const r = leafLen * this.scale;
            const closedWorldAngle = Math.atan2(dirSign * uz, dirSign * ux);
            const delta = prog <= 1 ? a90 * prog : a90 + (aMax - a90) * (prog - 1);
            const curAngle = baseAngle + delta;
            const curWorldAngle = Math.atan2(-dirSign * Math.sin(curAngle), dirSign * Math.cos(curAngle));

            const arcAngle = baseAngle + a90;
            const arcWorldAngle = Math.atan2(-dirSign * Math.sin(arcAngle), dirSign * Math.cos(arcAngle));
            let diff = arcWorldAngle - closedWorldAngle;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            ctx.strokeStyle = 'rgba(107, 114, 128, 0.45)';
            ctx.lineWidth = 0.75;
            ctx.beginPath();
            ctx.arc(chx, chy, r, closedWorldAngle, arcWorldAngle, diff < 0);
            ctx.stroke();

            ctx.strokeStyle = '#6b7280';
            ctx.lineWidth = 1.05;
            ctx.beginPath();
            ctx.moveTo(chx, chy);
            ctx.lineTo(chx + Math.cos(curWorldAngle) * r, chy + Math.sin(curWorldAngle) * r);
            ctx.stroke();
          };

          const wClear = op.end - op.start - DOOR_JAMB_WIDTH * 2;
          if (op.doubleDoor) {
            const halfW = wClear / 2 - 0.002;
            const a90 = op.swingDir * (Math.PI * 0.5);
            const aMaxL = op.swingDir * ((Math.PI * maxDegL) / 180);
            const aMaxR = op.swingDir * ((Math.PI * maxDegR) / 180);
            drawSwing(op.start + DOOR_JAMB_WIDTH, halfW, 1, a90, aMaxL);
            drawSwing(op.end - DOOR_JAMB_WIDTH, halfW, -1, -a90, -aMaxR);
          } else {
            const useStart = op.hinge !== 'end';
            const sHinge = useStart ? op.start + DOOR_JAMB_WIDTH : op.end - DOOR_JAMB_WIDTH;
            const dirSign = useStart ? 1 : -1;
            const a90 = op.swingDir * (Math.PI * 0.5) * dirSign;
            const aMax = op.swingDir * ((Math.PI * maxDegL) / 180) * dirSign;
            drawSwing(sHinge, wClear - 0.004, dirSign, a90, aMax);
          }
        }
      }
    }

    // 5. Resident & dog markers
    for (const m of residentMarkers) {
      const [rx, ry] = this.toCanvas(m.x, m.z);
      ctx.beginPath();
      ctx.arc(rx, ry, 3.8, 0, Math.PI * 2);
      ctx.fillStyle = '#0d9488';
      ctx.fill();
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
    }
    for (const m of dogMarkers) {
      const [dx, dy] = this.toCanvas(m.x, m.z);
      ctx.beginPath();
      ctx.arc(dx, dy, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = '#d97706';
      ctx.fill();
      ctx.lineWidth = 1.3;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
    }
    for (const m of toddlerMarkers) {
      const [tx, ty] = this.toCanvas(m.x, m.z);
      ctx.beginPath();
      ctx.arc(tx, ty, 2.9, 0, Math.PI * 2);
      ctx.fillStyle = '#ec4899';
      ctx.fill();
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
    }

    // 5b. Dreame L50 Ultra base station & live robot vacuum marker
    if (vacuumMarker) {
      const [bx, by] = this.toCanvas(vacuumMarker.baseX, vacuumMarker.baseZ);
      ctx.fillStyle = '#f8fafc';
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 1;
      ctx.fillRect(bx - 2.6, by - 2.8, 5.2, 5.6);
      ctx.strokeRect(bx - 2.6, by - 2.8, 5.2, 5.6);

      const [vx, vy] = this.toCanvas(vacuumMarker.x, vacuumMarker.z);
      ctx.beginPath();
      ctx.arc(vx, vy, 3.0, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = vacuumMarker.state === 'emptying' ? '#d97706' : '#0284c7';
      ctx.stroke();
    }

    // 6. Player position & view cone
    const [px, py] = this.toCanvas(playerX, playerZ);
    const fx = -Math.sin(playerYaw);
    const fz = -Math.cos(playerYaw);
    const dirAngle = Math.atan2(fz, fx);

    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.arc(px, py, 20, dirAngle - 0.45, dirAngle + 0.45);
    ctx.closePath();
    ctx.fillStyle = 'rgba(37, 99, 235, 0.25)';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(px, py, 4.2, 0, Math.PI * 2);
    ctx.fillStyle = '#2563eb';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
  }
}
