export function pushCircleFromSegment(px, pz, radius, ax, az, bx, bz, halfThick) {
  const vx = bx - ax;
  const vz = bz - az;
  const lenSq = vx * vx + vz * vz;
  if (lenSq < 1e-8) return { x: px, z: pz };

  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / lenSq));
  const cx = ax + t * vx;
  const cz = az + t * vz;
  const dx = px - cx;
  const dz = pz - cz;
  const minDist = radius + halfThick;
  const distSq = dx * dx + dz * dz;

  if (distSq < minDist * minDist) {
    const dist = Math.sqrt(distSq);
    if (dist > 1e-6) {
      const push = minDist - dist;
      return { x: px + (dx / dist) * push, z: pz + (dz / dist) * push };
    }
    const segLen = Math.sqrt(lenSq);
    const nx = -vz / segLen;
    const nz = vx / segLen;
    return { x: px + nx * minDist, z: pz + nz * minDist };
  }
  return { x: px, z: pz };
}

export function pushCircleFromBox(px, pz, radius, box) {
  const closestX = Math.max(box.minX, Math.min(px, box.maxX));
  const closestZ = Math.max(box.minZ, Math.min(pz, box.maxZ));
  const dx = px - closestX;
  const dz = pz - closestZ;
  const distSq = dx * dx + dz * dz;
  if (distSq >= radius * radius) return { x: px, z: pz };

  const dist = Math.sqrt(distSq);
  if (dist > 1e-6) {
    const push = radius - dist;
    return { x: px + (dx / dist) * push, z: pz + (dz / dist) * push };
  }

  const dLeft = Math.abs(px - box.minX);
  const dRight = Math.abs(box.maxX - px);
  const dTop = Math.abs(pz - box.minZ);
  const dBot = Math.abs(box.maxZ - pz);
  const m = Math.min(dLeft, dRight, dTop, dBot);
  if (m === dLeft) return { x: box.minX - radius, z: pz };
  if (m === dRight) return { x: box.maxX + radius, z: pz };
  if (m === dTop) return { x: px, z: box.minZ - radius };
  return { x: px, z: box.maxZ + radius };
}

export function pushCircleFromObb(px, pz, radius, obb) {
  const dx = px - obb.cx;
  const dz = pz - obb.cz;
  if (obb.round) {
    const minDist = obb.halfW + radius;
    const distSq = dx * dx + dz * dz;
    if (distSq >= minDist * minDist) return { x: px, z: pz };
    const dist = Math.sqrt(distSq);
    if (dist > 1e-6) {
      const push = minDist - dist;
      return { x: px + (dx / dist) * push, z: pz + (dz / dist) * push };
    }
    return { x: obb.cx + minDist, z: pz };
  }

  const cos = Math.cos(obb.angleRad);
  const sin = Math.sin(obb.angleRad);
  let lx = dx * cos + dz * sin;
  let lz = -dx * sin + dz * cos;
  const closestX = Math.max(-obb.halfW, Math.min(lx, obb.halfW));
  const closestZ = Math.max(-obb.halfD, Math.min(lz, obb.halfD));
  const ldx = lx - closestX;
  const ldz = lz - closestZ;
  const distSq = ldx * ldx + ldz * ldz;

  if (distSq >= radius * radius) return { x: px, z: pz };
  const dist = Math.sqrt(distSq);
  if (dist > 1e-6) {
    const push = radius - dist;
    lx += (ldx / dist) * push;
    lz += (ldz / dist) * push;
  } else {
    const dL = Math.abs(lx + obb.halfW);
    const dR = Math.abs(obb.halfW - lx);
    const dT = Math.abs(lz + obb.halfD);
    const dB = Math.abs(obb.halfD - lz);
    const m = Math.min(dL, dR, dT, dB);
    if (m === dL) lx = -obb.halfW - radius;
    else if (m === dR) lx = obb.halfW + radius;
    else if (m === dT) lz = -obb.halfD - radius;
    else lz = obb.halfD + radius;
  }
  return {
    x: obb.cx + lx * cos - lz * sin,
    z: obb.cz + lx * sin + lz * cos,
  };
}

export function pushCircleFromEnvironment(x, z, radius, wallColliders, boxColliders, obbColliders, interactiveDoors, includeFurniture = true) {
  let px = x;
  let pz = z;

  for (const seg of wallColliders) {
    const res = pushCircleFromSegment(px, pz, radius, seg.ax, seg.az, seg.bx, seg.bz, seg.halfThick);
    px = res.x;
    pz = res.z;
  }

  for (const door of interactiveDoors) {
    if (door.progress < 0.72) {
      const seg = door.closedSegment;
      const res = pushCircleFromSegment(px, pz, radius, seg.ax, seg.az, seg.bx, seg.bz, seg.halfThick);
      px = res.x;
      pz = res.z;
    }
    // Always collide with live physical door leaf panel(s) (unless retracted inside pocket wall)
    if (door.pivots && !(door.isPocket && door.progress >= 0.96)) {
      for (const p of door.pivots) {
        if (!p.leafW || !p.group) continue;
        const th = p.group.rotation.y;
        const lz = p.leafZOffset || 0;
        const ax = p.group.position.x + Math.sin(th) * lz;
        const az = p.group.position.z + Math.cos(th) * lz;
        const bx = ax + Math.cos(th) * (p.dirSign || 1) * p.leafW;
        const bz = az - Math.sin(th) * (p.dirSign || 1) * p.leafW;
        const res = pushCircleFromSegment(px, pz, radius, ax, az, bx, bz, 0.025);
        px = res.x;
        pz = res.z;
      }
    }
  }

  for (const box of boxColliders) {
    const res = pushCircleFromBox(px, pz, radius, box);
    px = res.x;
    pz = res.z;
  }

  if (includeFurniture && obbColliders) {
    for (const obb of obbColliders) {
      const res = pushCircleFromObb(px, pz, radius, obb);
      px = res.x;
      pz = res.z;
    }
  }

  return { x: px, z: pz };
}

/**
 * Clamps a dog along its oriented length (torso + snout + rump) so its head/tail cannot clip
 * partially through closed doors, walls, or furniture.
 */
function pushOrientedCapsuleFromEnv(x, z, yaw, wallColliders, boxColliders, obbColliders, interactiveDoors) {
  const sinY = Math.sin(yaw);
  const cosY = Math.cos(yaw);
  let px = x;
  let pz = z;

  const probes = [
    { off: 0.0, r: 0.24 },
    { off: 0.20, r: 0.16 },
    { off: -0.12, r: 0.16 },
  ];
  for (const pr of probes) {
    const cx = px + sinY * pr.off;
    const cz = pz + cosY * pr.off;
    const res = pushCircleFromEnvironment(
      cx,
      cz,
      pr.r,
      wallColliders,
      boxColliders,
      obbColliders,
      interactiveDoors,
      true
    );
    px += res.x - cx;
    pz += res.z - cz;
  }
  return { x: px, z: pz };
}

/**
 * Resolves solid collisions between all active characters (people), toddlers, dogs, and the player,
 * keeping seated/elevated agents anchored while smoothly separating floor-level actors around each other
 * and clamping pushed walkers against walls, fixtures, and furniture.
 */
export function resolveAllActorCollisions(
  residents,
  dogs,
  wallColliders,
  boxColliders,
  obbColliders,
  interactiveDoors,
  playerPos,
  toddlers = []
) {
  const actors = [];

  for (const r of residents) {
    if (!r.enabled) continue;
    const isSeated =
      r.mode === 'sit_down' ||
      r.mode === 'sitting' ||
      r.mode === 'stand_up';
    actors.push({
      agent: r,
      kind: 'person',
      radius: 0.28,
      y: r.pos.y,
      elevated: isSeated,
      immovable: isSeated || r.mode === 'talking' || r.mode === 'mingle',
      avoidFurniture: !isSeated,
    });
  }

  for (const d of dogs) {
    if (!d.enabled) continue;
    const onFurniture = d.mode === 'hop_on' || d.mode === 'hop_off' || (d.mode === 'sleep' && d.surfaceY > 0.08);
    actors.push({
      agent: d,
      kind: 'dog',
      radius: 0.24,
      y: d.pos.y,
      elevated: onFurniture,
      immovable: onFurniture || d.mode === 'sleep',
      avoidFurniture: !onFurniture,
    });
  }

  for (const t of toddlers) {
    if (!t.enabled) continue;
    actors.push({
      agent: t,
      kind: 'toddler',
      radius: 0.22,
      y: t.pos.y,
      elevated: false,
      immovable: t.mode === 'floor_sit',
      avoidFurniture: true,
    });
  }

  for (let pass = 0; pass < 2; pass++) {
    // Pairwise actor-actor separation (People <-> People, Dogs <-> Dogs, People <-> Dogs)
    for (let i = 0; i < actors.length; i++) {
      for (let j = i + 1; j < actors.length; j++) {
        const a = actors[i];
        const b = actors[j];
        if (Math.abs(a.y - b.y) > 0.35) continue;
        if (a.immovable && b.immovable) continue;

        const dx = b.agent.pos.x - a.agent.pos.x;
        const dz = b.agent.pos.z - a.agent.pos.z;
        const minDist = a.radius + b.radius;
        const distSq = dx * dx + dz * dz;
        if (distSq >= minDist * minDist) continue;

        const dist = Math.sqrt(distSq);
        const overlap = minDist - dist;
        let nx = 1;
        let nz = 0;
        if (dist > 1e-5) {
          nx = dx / dist;
          nz = dz / dist;
        }
        // Subtle right-hand sidestep bias prevents head-on doorway deadlock
        const tx = -nz;
        const tz = nx;
        const sideBias = a.agent.mode === 'walk' && b.agent.mode === 'walk' ? 0.28 : 0.1;

        const pushAx = -(nx + tx * sideBias) * overlap;
        const pushAz = -(nz + tz * sideBias) * overlap;
        const pushBx = (nx + tx * sideBias) * overlap;
        const pushBz = (nz + tz * sideBias) * overlap;

        if (!a.immovable && a.agent.onBump) {
          a.agent.onBump(b.agent.pos.x, b.agent.pos.z);
        }
        if (!b.immovable && b.agent.onBump) {
          b.agent.onBump(a.agent.pos.x, a.agent.pos.z);
        }

        if (a.immovable) {
          b.agent.pos.x += pushBx;
          b.agent.pos.z += pushBz;
        } else if (b.immovable) {
          a.agent.pos.x += pushAx;
          a.agent.pos.z += pushAz;
        } else {
          a.agent.pos.x += pushAx * 0.5;
          a.agent.pos.z += pushAz * 0.5;
          b.agent.pos.x += pushBx * 0.5;
          b.agent.pos.z += pushBz * 0.5;
        }
      }
    }

    // Keep floor-level actors separated from player camera & walls/doors/furniture
    for (const a of actors) {
      if (a.elevated) continue;

      if (!a.immovable && playerPos && Math.abs(a.y) < 0.35) {
        const dx = a.agent.pos.x - playerPos.x;
        const dz = a.agent.pos.z - playerPos.z;
        const minDist = a.radius + 0.20;
        const distSq = dx * dx + dz * dz;
        if (distSq < minDist * minDist) {
          const dist = Math.sqrt(distSq);
          const nx = dist > 1e-5 ? dx / dist : 1;
          const nz = dist > 1e-5 ? dz / dist : 0;
          const push = minDist - dist;
          a.agent.pos.x += nx * push;
          a.agent.pos.z += nz * push;
          if (a.agent.onBump) a.agent.onBump(playerPos.x, playerPos.z);
        }
      }

      const envRes =
        a.kind === 'dog'
          ? pushOrientedCapsuleFromEnv(
              a.agent.pos.x,
              a.agent.pos.z,
              a.agent.yaw || 0,
              wallColliders,
              boxColliders,
              obbColliders,
              interactiveDoors
            )
          : pushCircleFromEnvironment(
              a.agent.pos.x,
              a.agent.pos.z,
              a.radius,
              wallColliders,
              boxColliders,
              obbColliders,
              interactiveDoors,
              a.avoidFurniture
            );
      a.agent.pos.x = envRes.x;
      a.agent.pos.z = envRes.z;
    }
  }

  // Sync Three.js root transforms after collision resolution
  for (const a of actors) {
    a.agent.rig.root.position.x = a.agent.pos.x;
    a.agent.rig.root.position.z = a.agent.pos.z;
  }
}

/**
 * Computes a smooth detour steering direction around nearby people, dogs, and the player
 * so walkers actively curve around each other instead of pushing head-on or stalling.
 */
export function computeAvoidanceSteer(
  px,
  pz,
  selfRadius,
  goalDirX,
  goalDirZ,
  blockers,
  bumpAvoidTimer,
  bumpAvoidSign,
  wallColliders,
  boxColliders,
  interactiveDoors,
  obbColliders = null,
  avoidFurniture = true
) {
  // Right-hand perpendicular vector relative to goalDir
  const rightX = -goalDirZ;
  const rightZ = goalDirX;

  let steerRight = 0;
  let urgency = 0;

  if (bumpAvoidTimer > 0) {
    steerRight += bumpAvoidSign * Math.min(1, bumpAvoidTimer * 1.6) * 1.25;
    urgency = Math.max(urgency, 0.9);
  }

  const lookAhead = 1.25;
  let bestProj = Infinity;
  let chosenSign = bumpAvoidTimer > 0 ? bumpAvoidSign : 1;

  for (const b of blockers) {
    const dx = b.x - px;
    const dz = b.z - pz;
    const proj = dx * goalDirX + dz * goalDirZ;
    const lat = dx * rightX + dz * rightZ;
    const safeCorridor = selfRadius + b.radius + 0.24;

    if (proj > -0.15 && proj < lookAhead && Math.abs(lat) < safeCorridor) {
      if (proj < bestProj) {
        bestProj = proj;
        const sign = Math.abs(lat) > 0.08 ? (lat > 0 ? -1 : 1) : 1;
        chosenSign = sign;
        const w = Math.max(0.28, Math.min(1, 1 - proj / lookAhead));
        urgency = Math.max(urgency, w);
      }
    }
  }

  // Forward furniture probe (helps characters & dogs curve cleanly around tables/chairs/sofas)
  if (avoidFurniture && obbColliders && obbColliders.length > 0 && urgency < 0.75) {
    const probeDist = 0.52;
    const fx = px + goalDirX * probeDist;
    const fz = pz + goalDirZ * probeDist;
    const pushed = pushCircleFromEnvironment(
      fx,
      fz,
      selfRadius,
      wallColliders,
      boxColliders,
      obbColliders,
      interactiveDoors,
      true
    );
    const pushMag = Math.hypot(pushed.x - fx, pushed.z - fz);
    if (pushMag > 0.06) {
      const latPush = (pushed.x - fx) * rightX + (pushed.z - fz) * rightZ;
      const furnSign = Math.abs(latPush) > 0.03 ? Math.sign(latPush) : chosenSign;
      chosenSign = furnSign;
      urgency = Math.max(urgency, Math.min(0.9, 0.45 + pushMag * 1.5));
    }
  }

  if (urgency <= 0.01) {
    return { dirX: goalDirX, dirZ: goalDirZ, blockedPoint: null };
  }

  // Verify the chosen pass side isn't blocked by a wall or furniture; flip if needed
  const probeSide = (sign) => {
    const testX = px + (goalDirX * 0.45 + rightX * sign * 0.85) * 0.55;
    const testZ = pz + (goalDirZ * 0.45 + rightZ * sign * 0.85) * 0.55;
    const clamped = pushCircleFromEnvironment(
      testX,
      testZ,
      selfRadius,
      wallColliders,
      boxColliders,
      avoidFurniture ? obbColliders : null,
      interactiveDoors,
      avoidFurniture
    );
    return Math.hypot(clamped.x - testX, clamped.z - testZ);
  };

  if (probeSide(chosenSign) > 0.14 && probeSide(-chosenSign) < 0.10) {
    chosenSign = -chosenSign;
  }

  if (bumpAvoidTimer <= 0) {
    steerRight += chosenSign * urgency * 1.1;
  } else {
    steerRight = Math.sign(steerRight || chosenSign) * Math.max(Math.abs(steerRight), urgency * 1.0);
  }

  const sx = goalDirX * (1 - urgency * 0.38) + rightX * steerRight;
  const sz = goalDirZ * (1 - urgency * 0.38) + rightZ * steerRight;
  const len = Math.hypot(sx, sz) || 1;

  return {
    dirX: sx / len,
    dirZ: sz / len,
    blockedPoint: bestProj < Infinity,
  };
}
