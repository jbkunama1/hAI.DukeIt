export const FIXED_SIM_HZ = 60;
export const FIXED_SIM_DT = 1 / FIXED_SIM_HZ;

export const PLAYER_RADIUS = 0.55;
export const PLAYER_STAND_HEIGHT = 1.85;
export const PLAYER_CROUCH_HEIGHT = 1.05;
export const PLAYER_STAND_EYE = 1.62;
export const PLAYER_CROUCH_EYE = 0.88;
export const PLAYER_GRAVITY = 22.0;
export const PLAYER_JUMP_VELOCITY = 8.4;

export interface SharedAABB {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  tag?: string;
}

export interface SharedFloorZone {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  y: number;
  rampAxis?: 'x' | 'z';
  yStart?: number;
  yEnd?: number;
  recessedFloor?: boolean;
}

export interface SharedBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface SharedWaterZone {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  floorY: number;
  surfaceY: number;
}

export interface SharedLevelCollision {
  colliders: SharedAABB[];
  floorZones: SharedFloorZone[];
  waterZones?: SharedWaterZone[];
  bounds: SharedBounds;
}

export interface SimInputState {
  seq: number;
  moveForward: number; // -1..1
  moveRight: number; // -1..1
  yaw: number;
  pitch: number;
  sprint: boolean;
  jump: boolean;
  crouch: boolean;
  fire: boolean;
  weapon: string;
}

export interface SimPlayerState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  pitch: number;
  grounded: boolean;
  crouchBlend: number;
  currentHeight: number;
  currentEyeHeight: number;
  underwater: boolean;
  headSubmerged: boolean;
  jumpHeldPrev: boolean;
  hp: number;
  armor: number;
  alive: boolean;
  respawnTimer: number;
  fireCooldown: number;
  lastProcessedSeq: number;
  invulnTimer?: number;
  shrunkTimer?: number;
}

export interface SimProjectile {
  id: number;
  ownerId: string;
  kind: 'rpg' | 'devastator' | 'freezer' | 'shrinker';
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  damage: number;
  radius: number;
  life: number;
}

export interface SimStepEvents {
  jumped: boolean;
  landedImpact: number;
  inLowDuct: boolean;
}

export function simClamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export function simLerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function simDamp(a: number, b: number, lambda: number, dt: number): number {
  return simLerp(a, b, 1 - Math.exp(-lambda * dt));
}

export function getFloorHeightAtShared(
  floorZones: readonly SharedFloorZone[],
  x: number,
  z: number,
  currentFootY: number,
): number {
  let bestY = -Infinity;
  let hasRecessed = false;
  let hasNonRecessedAtZero = false;

  for (let i = 0; i < floorZones.length; i++) {
    const f = floorZones[i];
    if (x >= f.minX && x <= f.maxX && z >= f.minZ && z <= f.maxZ) {
      let fy = f.y;
      if (f.rampAxis === 'x' && f.yStart !== undefined && f.yEnd !== undefined) {
        const span = f.maxX - f.minX;
        const t = simClamp((x - f.minX) / (span > 0.001 ? span : 0.001), 0, 1);
        fy = simLerp(f.yStart, f.yEnd, t);
      } else if (f.rampAxis === 'z' && f.yStart !== undefined && f.yEnd !== undefined) {
        const span = f.maxZ - f.minZ;
        const t = simClamp((z - f.minZ) / (span > 0.001 ? span : 0.001), 0, 1);
        fy = simLerp(f.yStart, f.yEnd, t);
      }

      if (f.recessedFloor) {
        hasRecessed = true;
      } else if (Math.abs(fy) < 0.05) {
        hasNonRecessedAtZero = true;
      }

      if (fy <= currentFootY + 0.72 && fy > bestY) {
        bestY = fy;
      }
    }
  }

  if (!hasRecessed || hasNonRecessedAtZero) {
    if (0 <= currentFootY + 0.72 && 0 > bestY) {
      bestY = 0;
    }
  }

  return Number.isFinite(bestY) ? bestY : 0;
}

export function getCeilingHeightAtShared(
  colliders: readonly SharedAABB[],
  x: number,
  z: number,
  footY: number,
  radius = 0.5,
): number {
  let minCeiling = Infinity;
  const rSq = radius * radius;
  for (let i = 0; i < colliders.length; i++) {
    const col = colliders[i];
    if (col.maxY <= footY + 0.65 || col.minY < footY + 0.55) continue;
    const closestX = simClamp(x, col.minX, col.maxX);
    const closestZ = simClamp(z, col.minZ, col.maxZ);
    const dx = x - closestX;
    const dz = z - closestZ;
    if (dx * dx + dz * dz < rSq) {
      if (col.minY < minCeiling) {
        minCeiling = col.minY;
      }
    }
  }
  return minCeiling;
}

export function resolveHorizontalCollisionShared(
  colliders: readonly SharedAABB[],
  bounds: SharedBounds,
  x: number,
  z: number,
  footY: number,
  radius: number,
  height: number,
  out?: [number, number],
): [number, number] {
  let rx = x;
  let rz = z;
  const headY = footY + height;
  const stepClearance = footY + 0.65;
  const rSq = radius * radius;

  for (let i = 0; i < colliders.length; i++) {
    const col = colliders[i];
    if (col.maxY <= stepClearance || col.minY >= headY) continue;

    const closestX = simClamp(rx, col.minX, col.maxX);
    const closestZ = simClamp(rz, col.minZ, col.maxZ);
    const dx = rx - closestX;
    const dz = rz - closestZ;
    const distSq = dx * dx + dz * dz;

    if (distSq < rSq) {
      const dist = Math.sqrt(distSq);
      if (dist > 0.0001) {
        const push = radius - dist;
        rx += (dx / dist) * push;
        rz += (dz / dist) * push;
      } else {
        const penL = Math.abs(rx - col.minX);
        const penR = Math.abs(col.maxX - rx);
        const penT = Math.abs(rz - col.minZ);
        const penB = Math.abs(col.maxZ - rz);
        const minPen = Math.min(penL, penR, penT, penB);
        if (minPen === penL) rx = col.minX - radius;
        else if (minPen === penR) rx = col.maxX + radius;
        else if (minPen === penT) rz = col.minZ - radius;
        else rz = col.maxZ + radius;
      }
    }
  }

  rx = simClamp(rx, bounds.minX, bounds.maxX);
  rz = simClamp(rz, bounds.minZ, bounds.maxZ);
  if (out) {
    out[0] = rx;
    out[1] = rz;
    return out;
  }
  return [rx, rz];
}

export function rayIntersectsAABBShared(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  box: SharedAABB,
  maxDist: number,
): number {
  let tmin = 0;
  let tmax = maxDist;

  if (Math.abs(dx) < 1e-6) {
    if (ox < box.minX || ox > box.maxX) return -1;
  } else {
    const inv = 1 / dx;
    let t1 = (box.minX - ox) * inv;
    let t2 = (box.maxX - ox) * inv;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return -1;
  }

  if (Math.abs(dy) < 1e-6) {
    if (oy < box.minY || oy > box.maxY) return -1;
  } else {
    const inv = 1 / dy;
    let t1 = (box.minY - oy) * inv;
    let t2 = (box.maxY - oy) * inv;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return -1;
  }

  if (Math.abs(dz) < 1e-6) {
    if (oz < box.minZ || oz > box.maxZ) return -1;
  } else {
    const inv = 1 / dz;
    let t1 = (box.minZ - oz) * inv;
    let t2 = (box.maxZ - oz) * inv;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return -1;
  }

  return tmin >= 0 && tmin <= maxDist ? tmin : -1;
}

export function sampleWaterAtShared(
  waterZones: readonly SharedWaterZone[] | undefined,
  x: number,
  footY: number,
  z: number,
  eyeHeight: number,
): { inWater: boolean; headSubmerged: boolean; surfaceY: number } {
  if (!waterZones || waterZones.length === 0) {
    return { inWater: false, headSubmerged: false, surfaceY: 0 };
  }
  const eyeY = footY + eyeHeight;
  for (let i = 0; i < waterZones.length; i++) {
    const wz = waterZones[i];
    if (
      x >= wz.minX &&
      x <= wz.maxX &&
      z >= wz.minZ &&
      z <= wz.maxZ &&
      footY < wz.surfaceY &&
      footY >= wz.floorY - 0.5
    ) {
      return {
        inWater: true,
        headSubmerged: eyeY < wz.surfaceY - 0.05,
        surfaceY: wz.surfaceY,
      };
    }
  }
  return { inWater: false, headSubmerged: false, surfaceY: 0 };
}

const _pairOut: [number, number] = [0, 0];

/**
 * Pure, deterministic 60 Hz player movement & collision step shared by client prediction and server simulation.
 */
export function stepPlayerSimulation(
  state: SimPlayerState,
  input: SimInputState,
  collision: SharedLevelCollision,
  dt: number = FIXED_SIM_DT,
  outEvents?: SimStepEvents,
): void {
  if (outEvents) {
    outEvents.jumped = false;
    outEvents.landedImpact = 0;
    outEvents.inLowDuct = false;
  }

  if (!state.alive) {
    state.respawnTimer = Math.max(0, state.respawnTimer - dt);
    return;
  }

  if (state.invulnTimer !== undefined && state.invulnTimer > 0) {
    state.invulnTimer = Math.max(0, state.invulnTimer - dt);
  }
  if (state.shrunkTimer !== undefined && state.shrunkTimer > 0) {
    state.shrunkTimer = Math.max(0, state.shrunkTimer - dt);
  }

  state.fireCooldown = Math.max(0, state.fireCooldown - dt);
  state.yaw = input.yaw;
  state.pitch = simClamp(input.pitch, -1.25, 1.25);

  const ceilBefore = getCeilingHeightAtShared(collision.colliders, state.x, state.z, state.y, 0.5);
  const hasStandingHeadroom = ceilBefore >= state.y + PLAYER_STAND_HEIGHT + 0.04;
  const targetCrouch = input.crouch || !hasStandingHeadroom ? 1 : 0;

  state.crouchBlend = simDamp(state.crouchBlend, targetCrouch, 14, dt);
  if (outEvents) {
    outEvents.inLowDuct = !hasStandingHeadroom && state.crouchBlend > 0.45;
  }

  const maxFitHeight = Number.isFinite(ceilBefore)
    ? Math.max(PLAYER_CROUCH_HEIGHT, ceilBefore - state.y - 0.04)
    : PLAYER_STAND_HEIGHT;
  state.currentHeight = Math.min(
    maxFitHeight,
    simLerp(PLAYER_STAND_HEIGHT, PLAYER_CROUCH_HEIGHT, state.crouchBlend),
  );
  state.currentEyeHeight = Math.min(
    state.currentHeight - 0.14,
    simLerp(PLAYER_STAND_EYE, PLAYER_CROUCH_EYE, state.crouchBlend),
  );

  const water = sampleWaterAtShared(
    collision.waterZones,
    state.x,
    state.y,
    state.z,
    state.currentEyeHeight,
  );
  state.underwater = water.inWater;
  state.headSubmerged = water.headSubmerged;

  const sprinting = input.sprint && state.crouchBlend < 0.35;
  const baseStandSpeed = state.underwater ? (sprinting ? 6.6 : 5.4) : sprinting ? 12.2 : 8.6;
  const maxSpeed = simLerp(baseStandSpeed, state.underwater ? 4.2 : 5.0, state.crouchBlend);

  const fwdX = -Math.sin(state.yaw);
  const fwdZ = -Math.cos(state.yaw);
  const rightX = Math.cos(state.yaw);
  const rightZ = -Math.sin(state.yaw);

  const moveFwd = simClamp(input.moveForward, -1, 1);
  const moveRight = simClamp(input.moveRight, -1, 1);
  let wishX = fwdX * moveFwd + rightX * moveRight;
  let wishZ = fwdZ * moveFwd + rightZ * moveRight;
  const wishLen = Math.hypot(wishX, wishZ);
  if (wishLen > 0.001) {
    wishX = (wishX / wishLen) * maxSpeed;
    wishZ = (wishZ / wishLen) * maxSpeed;
  }

  const accel = state.underwater ? 7.5 : state.grounded ? 14 : 6;
  state.vx = simDamp(state.vx, wishX, accel, dt);
  state.vz = simDamp(state.vz, wishZ, accel, dt);

  const jumpHeld = input.jump;
  const jumpJustPressed = jumpHeld && !state.jumpHeldPrev;
  state.jumpHeldPrev = jumpHeld;

  const headroomGap = ceilBefore - (state.y + state.currentHeight);

  if (state.underwater) {
    if (jumpHeld && headroomGap > 0.14) {
      const nearSurface = state.y + 0.55 >= water.surfaceY;
      const targetClimb = nearSurface ? 6.4 : 4.5;
      state.vy = simDamp(state.vy, targetClimb, 10, dt);
    } else if (input.crouch) {
      state.vy = simDamp(state.vy, -4.5, 10, dt);
    } else {
      state.vy -= 3.6 * dt;
      state.vy = simDamp(state.vy, -0.55, 3.2, dt);
    }
  } else {
    if (jumpJustPressed && state.grounded && headroomGap > 0.25) {
      state.vy = PLAYER_JUMP_VELOCITY;
      state.grounded = false;
      if (outEvents) outEvents.jumped = true;
    }
    state.vy -= PLAYER_GRAVITY * dt;
  }

  state.y += state.vy * dt;

  const nextX = state.x + state.vx * dt;
  const nextZ = state.z + state.vz * dt;
  resolveHorizontalCollisionShared(
    collision.colliders,
    collision.bounds,
    nextX,
    nextZ,
    state.y,
    PLAYER_RADIUS,
    state.currentHeight,
    _pairOut,
  );
  state.x = _pairOut[0];
  state.z = _pairOut[1];

  const ceilAfter = getCeilingHeightAtShared(collision.colliders, state.x, state.z, state.y, 0.5);
  if (state.vy > 0 && state.y + state.currentHeight > ceilAfter - 0.02) {
    const floorSafe = getFloorHeightAtShared(collision.floorZones, state.x, state.z, state.y);
    state.y = Math.max(floorSafe, ceilAfter - state.currentHeight - 0.02);
    state.vy = 0;
  }

  const floorY = getFloorHeightAtShared(collision.floorZones, state.x, state.z, state.y);
  const wasGrounded = state.grounded;
  if (state.y <= floorY) {
    if (!wasGrounded && !state.underwater && state.vy < -3.5 && outEvents) {
      outEvents.landedImpact = simClamp(-state.vy / 16, 0.2, 1.0);
    }
    state.y = floorY;
    state.vy = 0;
    state.grounded = true;
  } else if (wasGrounded && !state.underwater && state.y - floorY < 0.35 && state.vy <= 0) {
    state.y = floorY;
    state.vy = 0;
    state.grounded = true;
  } else {
    state.grounded = false;
  }

  state.lastProcessedSeq = input.seq;
}

export interface RemoteTargetBox {
  id: string;
  x: number;
  y: number;
  z: number;
  radius: number;
  height: number;
  alive: boolean;
}

const _targetBox: SharedAABB = { minX: 0, maxX: 0, minY: 0, maxY: 0, minZ: 0, maxZ: 0 };

/**
 * Deterministic server-side hitscan check against world geometry and remote players.
 */
export function castPlayerRayShared(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  maxDist: number,
  colliders: readonly SharedAABB[],
  players: readonly RemoteTargetBox[],
  ignorePlayerId: string,
): { dist: number; hitPlayerId: string | null } {
  let bestT = maxDist;
  let hitPlayerId: string | null = null;

  if (dy < -0.001) {
    const tg = -oy / dy;
    if (tg > 0 && tg < bestT) bestT = tg;
  }

  for (let i = 0; i < colliders.length; i++) {
    const col = colliders[i];
    if (col.maxY <= col.minY) continue;
    const t = rayIntersectsAABBShared(ox, oy, oz, dx, dy, dz, col, bestT);
    if (t > 0 && t < bestT) {
      bestT = t;
    }
  }

  for (let i = 0; i < players.length; i++) {
    const p = players[i];
    if (!p.alive || p.id === ignorePlayerId) continue;
    _targetBox.minX = p.x - p.radius;
    _targetBox.maxX = p.x + p.radius;
    _targetBox.minY = p.y;
    _targetBox.maxY = p.y + p.height;
    _targetBox.minZ = p.z - p.radius;
    _targetBox.maxZ = p.z + p.radius;
    const t = rayIntersectsAABBShared(ox, oy, oz, dx, dy, dz, _targetBox, bestT);
    if (t > 0 && t < bestT) {
      bestT = t;
      hitPlayerId = p.id;
    }
  }

  return { dist: bestT, hitPlayerId };
}

export function stepProjectileShared(
  proj: SimProjectile,
  collision: SharedLevelCollision,
  players: readonly RemoteTargetBox[],
  dt: number,
): { exploded: boolean; hitPlayerId: string | null } {
  proj.life -= dt;
  if (proj.life <= 0) {
    return { exploded: true, hitPlayerId: null };
  }

  const nextX = proj.x + proj.vx * dt;
  const nextY = proj.y + proj.vy * dt;
  const nextZ = proj.z + proj.vz * dt;

  // Player collision
  for (let i = 0; i < players.length; i++) {
    const p = players[i];
    if (!p.alive || p.id === proj.ownerId) continue;
    const hitR = p.radius + proj.radius;
    const dx = nextX - p.x;
    const dz = nextZ - p.z;
    if (dx * dx + dz * dz <= hitR * hitR && nextY >= p.y && nextY <= p.y + p.height) {
      proj.x = nextX;
      proj.y = nextY;
      proj.z = nextZ;
      return { exploded: true, hitPlayerId: p.id };
    }
  }

  // Floor collision
  if (nextY <= 0.05) {
    proj.x = nextX;
    proj.y = 0.05;
    proj.z = nextZ;
    return { exploded: true, hitPlayerId: null };
  }

  // Wall collision
  for (let i = 0; i < collision.colliders.length; i++) {
    const c = collision.colliders[i];
    if (c.maxY <= c.minY) continue;
    if (
      nextX >= c.minX - proj.radius &&
      nextX <= c.maxX + proj.radius &&
      nextY >= c.minY - proj.radius &&
      nextY <= c.maxY + proj.radius &&
      nextZ >= c.minZ - proj.radius &&
      nextZ <= c.maxZ + proj.radius
    ) {
      proj.x = nextX;
      proj.y = nextY;
      proj.z = nextZ;
      return { exploded: true, hitPlayerId: null };
    }
  }

  proj.x = nextX;
  proj.y = nextY;
  proj.z = nextZ;
  return { exploded: false, hitPlayerId: null };
}

export interface SimPipeBomb {
  id: number;
  ownerId: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  grounded: boolean;
  life: number;
}

export interface SimTripbomb {
  id: number;
  ownerId: string;
  x: number;
  y: number;
  z: number;
  normalX: number;
  normalZ: number;
  endX: number;
  endY: number;
  endZ: number;
  armTimer: number;
  armed: boolean;
}

export function stepPipeBombShared(
  pb: SimPipeBomb,
  collision: SharedLevelCollision,
  dt: number,
): void {
  pb.life -= dt;
  if (pb.grounded) {
    pb.vx *= Math.exp(-8 * dt);
    pb.vz *= Math.exp(-8 * dt);
    return;
  }
  pb.vy -= 18 * dt;
  const nx = pb.x + pb.vx * dt;
  const ny = pb.y + pb.vy * dt;
  const nz = pb.z + pb.vz * dt;
  const floorY = getFloorHeightAtShared(collision.floorZones, nx, nz, pb.y);
  if (ny <= floorY + 0.14) {
    pb.y = floorY + 0.14;
    if (Math.abs(pb.vy) > 1.8) {
      pb.vy = -pb.vy * 0.42;
      pb.vx *= 0.65;
      pb.vz *= 0.65;
    } else {
      pb.vy = 0;
      pb.grounded = true;
    }
  } else {
    pb.y = ny;
  }
  resolveHorizontalCollisionShared(
    collision.colliders,
    collision.bounds,
    nx,
    nz,
    pb.y,
    0.22,
    0.3,
    _pairOut,
  );
  if (Math.abs(_pairOut[0] - nx) > 0.01) pb.vx = -pb.vx * 0.45;
  if (Math.abs(_pairOut[1] - nz) > 0.01) pb.vz = -pb.vz * 0.45;
  pb.x = _pairOut[0];
  pb.z = _pairOut[1];
}

export function castWallRayShared(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  maxDist: number,
  colliders: readonly SharedAABB[],
): { hit: boolean; dist: number; x: number; y: number; z: number; nx: number; nz: number } {
  let bestT = maxDist;
  let hitCol: SharedAABB | null = null;
  for (let i = 0; i < colliders.length; i++) {
    const col = colliders[i];
    if (col.maxY <= col.minY) continue;
    const t = rayIntersectsAABBShared(ox, oy, oz, dx, dy, dz, col, bestT);
    if (t > 0 && t < bestT) {
      bestT = t;
      hitCol = col;
    }
  }
  if (!hitCol) {
    return {
      hit: false,
      dist: maxDist,
      x: ox + dx * maxDist,
      y: oy + dy * maxDist,
      z: oz + dz * maxDist,
      nx: 0,
      nz: 0,
    };
  }
  const hx = ox + dx * bestT;
  const hy = oy + dy * bestT;
  const hz = oz + dz * bestT;
  const dMinX = Math.abs(hx - hitCol.minX);
  const dMaxX = Math.abs(hx - hitCol.maxX);
  const dMinZ = Math.abs(hz - hitCol.minZ);
  const dMaxZ = Math.abs(hz - hitCol.maxZ);
  const minD = Math.min(dMinX, dMaxX, dMinZ, dMaxZ);
  let nx = 0;
  let nz = 0;
  if (minD === dMinX) nx = -1;
  else if (minD === dMaxX) nx = 1;
  else if (minD === dMinZ) nz = -1;
  else nz = 1;
  return { hit: true, dist: bestT, x: hx, y: hy, z: hz, nx, nz };
}

