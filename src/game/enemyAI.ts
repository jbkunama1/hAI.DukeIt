import * as THREE from 'three';
import { DIFFICULTIES, Difficulty, EnemyType } from './types';
import { EnemyRig, setEnemySpriteAtlasUV } from './models';
import { RetroAudioEngine } from './audio';
import { PipeBombEntity, ProjectileEntity, SharedProjectileAssets } from './projectiles';
import { BarrelEntity } from './interactables';
import { WaterSampleResult } from './waterZones';

export interface EnemyBaseStats {
  hp: number;
  radius: number;
  height: number;
  speed: number;
  score: number;
  hoverHeight: number;
}

export function getEnemyBaseStats(type: EnemyType): EnemyBaseStats {
  switch (type) {
    case 'trooper':
      return { hp: 56, radius: 0.56, height: 2.15, speed: 6.2, score: 120, hoverHeight: 0 };
    case 'pigcop':
      return { hp: 120, radius: 0.68, height: 2.15, speed: 5.6, score: 200, hoverHeight: 0 };
    case 'octabrain':
      return { hp: 155, radius: 0.56, height: 2.6, speed: 5.0, score: 350, hoverHeight: 1.98 };
    case 'enforcer':
      return { hp: 95, radius: 0.58, height: 2.15, speed: 6.8, score: 220, hoverHeight: 0 };
    case 'commander':
      return { hp: 210, radius: 0.72, height: 2.55, speed: 4.5, score: 400, hoverHeight: 2.3 };
    case 'sentry':
      return { hp: 45, radius: 0.44, height: 1.05, speed: 7.8, score: 150, hoverHeight: 0 };
    case 'boss':
      return { hp: 1800, radius: 1.55, height: 4.2, speed: 4.8, score: 5000, hoverHeight: 0 };
  }
}

export interface EnemyEntity {
  id: number;
  type: EnemyType;
  rig: EnemyRig;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  hp: number;
  maxHp: number;
  radius: number;
  height: number;
  speed: number;
  state: 'idle' | 'chase' | 'evade' | 'windup' | 'burst' | 'recover' | 'frozen' | 'dead';
  stateTimer: number;
  frozenTimer: number;
  attackCooldown: number;
  hitFlashTimer: number;
  walkCycle: number;
  deadTimer: number;
  flankSide: -1 | 1;
  flankTimer: number;
  dodgeCooldown: number;
  evadeVx: number;
  evadeVz: number;
  crouching: boolean;
  crouchAmount: number;
  jetpackTimer: number;
  burstLeft: number;
  burstTimer: number;
  attackMode: 'primary' | 'secondary';
  lastSeenX: number;
  lastSeenY: number;
  lastSeenZ: number;
  memoryTimer: number;
  stuckTimer: number;
  lastPosX: number;
  lastPosZ: number;
  avoidSign: -1 | 1;
  weaponRecoil: number;
  targetHoverY: number;
  infightTargetId: number | null;
  infightTimer: number;
  infightCooldown: number;
  shrunk?: boolean;
  shrinkTimer?: number;
  squished?: boolean;
  fuseTimer?: number;
  summonCooldown?: number;
  bossPhase?: 1 | 2 | 3;
  bossSpecialCooldown?: number;
  bossVariant?: 'reactor' | 'stadium';
  floodStunTimer?: number;
  warningTimer?: number;
  facingYaw: number;
  spriteDirBin: number;
  waterDamageTimer: number;
}

export interface EnemyAIContext {
  enemies: EnemyEntity[];
  barrels: BarrelEntity[];
  projectiles: ProjectileEntity[];
  pipeBombs: PipeBombEntity[];
  projAssets: SharedProjectileAssets;
  dynamicGroup: THREE.Group;
  camera: THREE.Camera;
  audio: RetroAudioEngine;
  difficulty: Difficulty;
  titleTime: number;
  playerX: number;
  playerY: number;
  playerZ: number;
  playerEyeHeight: number;
  playerVx: number;
  playerVy: number;
  playerVz: number;
  hasLineOfSight: (x1: number, y1: number, z1: number, x2: number, y2: number, z2: number) => boolean;
  resolveHorizontalCollision: (
    x: number,
    z: number,
    footY: number,
    radius: number,
    height: number,
  ) => [number, number];
  getFloorHeightAt: (x: number, z: number, currentFootY: number) => number;
  damagePlayer: (amount: number, sourceX?: number, sourceZ?: number, heavyBonus?: number, cause?: string) => void;
  shatterFrozenEnemy: (enemy: EnemyEntity) => void;
  flashEnemyMuzzle: (x: number, y: number, z: number, colorHex: number) => void;
  spawnParticles: (x: number, y: number, z: number, colorHex: number, count: number, speed: number) => void;
  spawnTracer: (start: THREE.Vector3, end: THREE.Vector3, colorHex?: number) => void;
  damageEnemyFromInfight?: (victim: EnemyEntity, attacker: EnemyEntity, amount: number) => void;
  damageEnemyByWater?: (enemy: EnemyEntity, amount: number) => boolean;
  sampleWaterAt?: (x: number, footY: number, z: number, eyeHeight: number) => WaterSampleResult;
  isDeepWaterAt?: (x: number, z: number, minDepth?: number) => boolean;
  decoyTarget?: { active: boolean; x: number; y: number; z: number };
  spawnEnemy?: (type: EnemyType, x: number, y: number, z: number) => EnemyEntity | null;
  triggerExplosion?: (
    x: number,
    y: number,
    z: number,
    radius: number,
    maxDamage: number,
    fromPlayer?: boolean,
    ownerEnemyId?: number,
  ) => void;
  spawnShockwave?: (x: number, y: number, z: number, maxRadius: number) => void;
  showToast?: (msg: string) => void;
  areFloodlightsActive?: () => boolean;
}

const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _projDir = new THREE.Vector3();
const _leadAim = { dx: 0, dy: 0, dz: 0 };

const MAX_ACTIVE_INFIGHTERS = 3;

export function findEnemyById(enemies: EnemyEntity[], id: number): EnemyEntity | null {
  for (let i = 0; i < enemies.length; i++) {
    if (enemies[i].id === id) return enemies[i];
  }
  return null;
}

export function provokeEnemyInfight(
  enemies: EnemyEntity[],
  victim: EnemyEntity,
  attackerId: number,
): boolean {
  if (victim.state === 'dead' || victim.state === 'frozen') return false;
  if (victim.id === attackerId) return false;

  const attacker = findEnemyById(enemies, attackerId);
  if (!attacker || attacker.state === 'dead' || attacker.state === 'frozen') return false;

  if (victim.infightTargetId === attackerId) {
    victim.infightTimer = Math.max(victim.infightTimer, 5.5);
    return true;
  }

  if (victim.infightCooldown > 0 || victim.infightTargetId !== null) return false;

  let activeInfighters = 0;
  for (let i = 0; i < enemies.length; i++) {
    const other = enemies[i];
    if (other.state !== 'dead' && other.state !== 'frozen' && other.infightTargetId !== null) {
      activeInfighters++;
    }
  }
  if (activeInfighters >= MAX_ACTIVE_INFIGHTERS) return false;

  victim.infightTargetId = attackerId;
  victim.infightTimer = 5.5 + Math.random() * 2.5;
  victim.lastSeenX = attacker.x;
  victim.lastSeenY = attacker.y;
  victim.lastSeenZ = attacker.z;
  victim.memoryTimer = 6.5;
  if (victim.state === 'idle') {
    victim.state = 'chase';
  }
  return true;
}

export function alertNearbyEnemies(ctx: EnemyAIContext, source: EnemyEntity, radius: number): void {
  for (const ally of ctx.enemies) {
    if (ally.id === source.id || ally.state === 'dead' || ally.state === 'frozen') continue;
    const d = Math.hypot(ally.x - source.x, ally.z - source.z);
    if (d <= radius) {
      ally.lastSeenX = ctx.playerX;
      ally.lastSeenY = ctx.playerY;
      ally.lastSeenZ = ctx.playerZ;
      ally.memoryTimer = Math.max(ally.memoryTimer, 7.5);
      if (ally.state === 'idle') {
        ally.state = 'chase';
        ally.flankSide = source.flankSide === 1 ? -1 : 1;
      }
    }
  }
}

function isPlayerAimingAt(ctx: EnemyAIContext, e: EnemyEntity): boolean {
  ctx.camera.getWorldDirection(_dir);
  const dx = e.x - ctx.playerX;
  const dy = e.y + 1.2 - (ctx.playerY + ctx.playerEyeHeight);
  const dz = e.z - ctx.playerZ;
  const dist = Math.hypot(dx, dy, dz);
  if (dist > 24 || dist < 1.2) return false;
  const dot = (dx * _dir.x + dy * _dir.y + dz * _dir.z) / dist;
  return dot > 0.965;
}

function findIncomingThreat(ctx: EnemyAIContext, e: EnemyEntity): { x: number; z: number } | null {
  for (const p of ctx.projectiles) {
    if (!p.fromPlayer) continue;
    const dx = e.x - p.x;
    const dz = e.z - p.z;
    const d = Math.hypot(dx, dz);
    if (d < 8.5 && Math.abs(p.y - (e.y + 1.1)) < 2.6) {
      const approach = dx * p.vx + dz * p.vz;
      if (approach > 0) {
        return { x: p.x, z: p.z };
      }
    }
  }
  for (const pb of ctx.pipeBombs) {
    if (Math.hypot(e.x - pb.x, e.z - pb.z) < 6.4 && Math.abs(pb.y - e.y) < 3.0) {
      return { x: pb.x, z: pb.z };
    }
  }
  return null;
}

export function triggerEnemyEvade(
  ctx: EnemyAIContext,
  e: EnemyEntity,
  threatX: number,
  threatZ: number,
  jetHop = false,
): void {
  const dx = e.x - threatX;
  const dz = e.z - threatZ;
  const dist = Math.max(0.01, Math.hypot(dx, dz));
  const side = Math.random() < 0.72 ? e.flankSide : ((-e.flankSide) as -1 | 1);
  e.flankSide = side;
  const perpX = -dz / dist;
  const perpZ = dx / dist;
  const awayX = dx / dist;
  const awayZ = dz / dist;

  const testPosX = e.x + perpX * side * 2.2;
  const testPosZ = e.z + perpZ * side * 2.2;
  const [cx, cz] = ctx.resolveHorizontalCollision(testPosX, testPosZ, e.y, e.radius, e.height);
  const chosenSide = Math.hypot(cx - testPosX, cz - testPosZ) > 0.35 ? ((-side) as -1 | 1) : side;

  const dashSpeed =
    e.type === 'trooper'
      ? 11.2
      : e.type === 'enforcer'
        ? 11.8
        : e.type === 'sentry'
          ? 10.5
          : e.type === 'pigcop'
            ? 9.8
            : e.type === 'boss'
              ? 8.5
              : 9.6;
  let dirX = perpX * chosenSide * 0.88 + awayX * 0.42;
  let dirZ = perpZ * chosenSide * 0.88 + awayZ * 0.42;
  let norm = Math.max(0.01, Math.hypot(dirX, dirZ));

  const isFlying = e.type === 'octabrain' || e.type === 'commander';
  if (!isFlying && ctx.isDeepWaterAt && !ctx.isDeepWaterAt(e.x, e.z, 1.35)) {
    const testEx = e.x + (dirX / norm) * 2.0;
    const testEz = e.z + (dirZ / norm) * 2.0;
    if (ctx.isDeepWaterAt(testEx, testEz, 1.35)) {
      const altSide = -chosenSide as -1 | 1;
      dirX = perpX * altSide * 0.88 + awayX * 0.42;
      dirZ = perpZ * altSide * 0.88 + awayZ * 0.42;
      norm = Math.max(0.01, Math.hypot(dirX, dirZ));
    }
  }

  e.evadeVx = (dirX / norm) * dashSpeed;
  e.evadeVz = (dirZ / norm) * dashSpeed;
  e.vx = e.evadeVx;
  e.vz = e.evadeVz;
  e.state = 'evade';
  e.stateTimer = e.type === 'trooper' || e.type === 'enforcer' ? 0.46 : e.type === 'pigcop' ? 0.38 : 0.48;
  e.dodgeCooldown =
    e.type === 'enforcer'
      ? 1.6
      : e.type === 'trooper'
        ? 1.85
        : e.type === 'boss'
          ? 3.2
          : e.type === 'pigcop'
            ? 2.2
            : 1.7;
  e.crouching = e.type === 'pigcop';
  e.rig.chargeOrb.visible = false;

  if ((e.type === 'trooper' || e.type === 'enforcer') && (jetHop || Math.random() < 0.58)) {
    e.vy = e.type === 'enforcer' ? 8.2 : 7.4;
    e.jetpackTimer = 0.42;
    ctx.audio.playEnemyJetpack(Math.hypot(ctx.playerX - e.x, ctx.playerZ - e.z));
    ctx.spawnParticles(e.x, e.y + 0.5, e.z, e.type === 'enforcer' ? 0xf59e0b : 0xf97316, 6, 4.5);
  } else if (e.type === 'octabrain' || e.type === 'commander') {
    e.targetHoverY = THREE.MathUtils.clamp(
      ctx.playerY + 2.0 + (Math.random() < 0.5 ? 1.45 : -0.35),
      -1.8,
      5.6,
    );
  }
}

const STEER_OFFSETS = [0, 0.45, -0.45, 0.95, -0.95, 1.45, -1.45, 2.05, -2.05] as const;
const _steerOut: [number, number] = [0, 0];

function wrapAngleSigned(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function updateEnemySpriteView(
  e: EnemyEntity,
  camX: number,
  camZ: number,
  animFrame: number,
  dt: number,
): void {
  const camYaw = Math.atan2(camX - e.x, camZ - e.z);
  e.rig.root.rotation.y = camYaw;

  const rel = wrapAngleSigned(camYaw - e.facingYaw);
  const step = Math.PI / 4; // 8 directional bins (45 deg each)
  const curCenter = wrapAngleSigned(e.spriteDirBin * step);
  if (Math.abs(wrapAngleSigned(rel - curCenter)) > step * 0.5 + 0.12) {
    const wrappedPos = ((rel % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    const nextBin = Math.round(wrappedPos / step) & 7;
    if (nextBin !== e.spriteDirBin) {
      e.spriteDirBin = nextBin;
      e.rig.angleSwitchPulse = 0.085;
    }
  }

  e.rig.angleSwitchPulse = THREE.MathUtils.damp(e.rig.angleSwitchPulse, 0, 22, dt);
  setEnemySpriteAtlasUV(e.rig, e.spriteDirBin, animFrame);
}

function steerAroundObstacles(
  ctx: EnemyAIContext,
  e: EnemyEntity,
  goalX: number,
  goalZ: number,
  desiredSpeed: number,
  flankBlend: number,
): [number, number] {
  const toX = goalX - e.x;
  const toZ = goalZ - e.z;
  const dist = Math.max(0.01, Math.hypot(toX, toZ));
  const baseAngle = Math.atan2(toZ, toX) + flankBlend * e.flankSide;

  const probeDist = Math.min(2.4, Math.max(1.1, dist * 0.6));
  const isFlying = e.type === 'octabrain' || e.type === 'commander';
  const currentlyInDeepWater =
    !isFlying && ctx.isDeepWaterAt ? ctx.isDeepWaterAt(e.x, e.z, 1.35) : false;

  let bestAngle = baseAngle;
  let foundClear = false;

  for (let i = 0; i < STEER_OFFSETS.length; i++) {
    const ang = baseAngle + STEER_OFFSETS[i] * e.avoidSign;
    const px = e.x + Math.cos(ang) * probeDist;
    const pz = e.z + Math.sin(ang) * probeDist;
    if (!isFlying && !currentlyInDeepWater && ctx.isDeepWaterAt?.(px, pz, 1.35)) {
      continue;
    }
    const [rx, rz] = ctx.resolveHorizontalCollision(px, pz, e.y, e.radius + 0.08, e.height);
    if (Math.hypot(rx - px, rz - pz) < 0.16) {
      bestAngle = ang;
      foundClear = true;
      break;
    }
  }
  if (!foundClear) {
    e.avoidSign = e.avoidSign === 1 ? -1 : 1;
    if (
      !isFlying &&
      !currentlyInDeepWater &&
      ctx.isDeepWaterAt?.(e.x + Math.cos(baseAngle) * probeDist, e.z + Math.sin(baseAngle) * probeDist, 1.35)
    ) {
      _steerOut[0] = 0;
      _steerOut[1] = 0;
      return _steerOut;
    }
  }

  let vx = Math.cos(bestAngle) * desiredSpeed;
  let vz = Math.sin(bestAngle) * desiredSpeed;

  for (let i = 0; i < ctx.enemies.length; i++) {
    const other = ctx.enemies[i];
    if (other.id === e.id || other.state === 'dead') continue;
    const sdx = e.x - other.x;
    const sdz = e.z - other.z;
    const sd = Math.hypot(sdx, sdz);
    const minSep = e.type === 'boss' || other.type === 'boss' ? 3.2 : 2.2;
    if (sd > 0.01 && sd < minSep) {
      const push = ((minSep - sd) / minSep) * 3.8;
      vx += (sdx / sd) * push;
      vz += (sdz / sd) * push;
    }
  }

  for (let i = 0; i < ctx.barrels.length; i++) {
    const b = ctx.barrels[i];
    if (!b.alive) continue;
    const bdx = e.x - b.x;
    const bdz = e.z - b.z;
    const bd = Math.hypot(bdx, bdz);
    if (bd > 0.01 && bd < 2.5) {
      const push = ((2.5 - bd) / 2.5) * 3.4;
      vx += (bdx / bd) * push;
      vz += (bdz / bd) * push;
    }
  }

  _steerOut[0] = vx;
  _steerOut[1] = vz;
  return _steerOut;
}

function computeLeadAim(
  e: EnemyEntity,
  originY: number,
  targetX: number,
  targetAimY: number,
  targetZ: number,
  targetVx: number,
  targetVy: number,
  targetVz: number,
  projSpeed: number,
  leadFactor: number,
): { dx: number; dy: number; dz: number } {
  const rawDx = targetX - e.x;
  const rawDy = targetAimY - originY;
  const rawDz = targetZ - e.z;
  const dist = Math.max(0.1, Math.hypot(rawDx, rawDy, rawDz));
  const flightTime = Math.min(0.68, dist / Math.max(8, projSpeed)) * leadFactor;
  _leadAim.dx = rawDx + targetVx * flightTime;
  _leadAim.dy = rawDy + targetVy * flightTime * 0.4;
  _leadAim.dz = rawDz + targetVz * flightTime;
  return _leadAim;
}

function beginEnemyWindup(e: EnemyEntity, distXZ: number): void {
  e.state = 'windup';
  if (e.type === 'pigcop') {
    e.attackMode = distXZ > 14.5 ? 'secondary' : 'primary';
    e.stateTimer = e.attackMode === 'secondary' ? 0.34 : 0.28;
    e.crouching = true;
  } else if (e.type === 'octabrain') {
    e.attackMode = distXZ < 12 && Math.random() < 0.5 ? 'secondary' : 'primary';
    e.stateTimer = e.attackMode === 'secondary' ? 0.32 : 0.48;
  } else if (e.type === 'enforcer') {
    e.attackMode = distXZ < 10.5 && Math.random() < 0.5 ? 'secondary' : 'primary';
    e.stateTimer = e.attackMode === 'secondary' ? 0.32 : 0.22;
  } else if (e.type === 'commander') {
    e.attackMode = distXZ < 14 && Math.random() < 0.45 ? 'secondary' : 'primary';
    e.stateTimer = 0.34;
  } else if (e.type === 'sentry') {
    e.attackMode = 'primary';
    e.stateTimer = 1.15;
    e.warningTimer = 0;
  } else if (e.type === 'boss') {
    const phase = e.bossPhase ?? 1;
    if (phase === 3) {
      e.attackMode = Math.random() < 0.4 ? 'secondary' : 'primary';
      e.stateTimer = 0.22;
    } else if (phase === 2) {
      e.attackMode = Math.random() < 0.45 ? 'secondary' : 'primary';
      e.stateTimer = 0.32;
    } else {
      e.attackMode = Math.random() < 0.35 ? 'secondary' : 'primary';
      e.stateTimer = 0.38;
    }
  } else {
    e.attackMode = 'primary';
    e.stateTimer = 0.26;
  }
  e.rig.chargeOrb.visible = true;
}

function enterEnemyRecover(e: EnemyEntity): void {
  e.state = 'recover';
  e.stateTimer = e.type === 'pigcop' ? 0.32 : e.type === 'boss' ? 0.28 : 0.24;
  if (e.type === 'boss') {
    const phase = e.bossPhase ?? 1;
    e.attackCooldown = phase === 3 ? 0.65 + Math.random() * 0.25 : phase === 2 ? 0.95 + Math.random() * 0.35 : 1.25 + Math.random() * 0.35;
  } else if (e.type === 'enforcer') {
    e.attackCooldown = 1.0 + Math.random() * 0.35;
  } else if (e.type === 'commander') {
    e.attackCooldown = 1.35 + Math.random() * 0.45;
  } else if (e.type === 'trooper') {
    e.attackCooldown = 1.15 + Math.random() * 0.45;
  } else if (e.type === 'pigcop') {
    e.attackCooldown = 1.05 + Math.random() * 0.4;
  } else {
    e.attackCooldown = 1.35 + Math.random() * 0.5;
  }
  if (Math.random() < 0.45) {
    e.flankSide = e.flankSide === 1 ? -1 : 1;
  }
}

function fireEnemyAttack(
  ctx: EnemyAIContext,
  e: EnemyEntity,
  dmgMult: number,
  targetEnemy: EnemyEntity | null,
  useDecoy: boolean,
): void {
  const distToPlayer = Math.hypot(ctx.playerX - e.x, ctx.playerZ - e.z);
  const crouchDrop = e.crouching ? 0.26 : 0;
  const effectiveDmgMult = dmgMult * (e.shrunk ? 0.35 : 1);
  const originY = e.shrunk
    ? e.y + 0.42
    : e.type === 'octabrain' || e.type === 'commander'
      ? e.y + e.rig.bodyGroup.position.y - 0.15
      : e.type === 'boss'
        ? e.y + 2.45
        : e.y + 1.38 - crouchDrop;

  const decoy = useDecoy ? ctx.decoyTarget : undefined;
  const targetX = targetEnemy ? targetEnemy.x : decoy ? decoy.x : ctx.playerX;
  const targetAimY = targetEnemy
    ? targetEnemy.y + (targetEnemy.type === 'octabrain' || targetEnemy.type === 'commander' ? 1.55 : targetEnemy.type === 'boss' ? 2.2 : 1.15)
    : decoy
      ? decoy.y + 1.15
      : ctx.playerY + 1.12;
  const targetZ = targetEnemy ? targetEnemy.z : decoy ? decoy.z : ctx.playerZ;
  const targetVx = targetEnemy ? targetEnemy.vx : decoy ? 0 : ctx.playerVx;
  const targetVy = targetEnemy ? targetEnemy.vy : decoy ? 0 : ctx.playerVy;
  const targetVz = targetEnemy ? targetEnemy.vz : decoy ? 0 : ctx.playerVz;

  const yaw = targetEnemy || decoy
    ? Math.atan2(targetX - e.x, targetZ - e.z)
    : e.rig.root.rotation.y;
  const fwdX = Math.sin(yaw);
  const fwdZ = Math.cos(yaw);
  const sideX = Math.cos(yaw);
  const sideZ = -Math.sin(yaw);
  const fwdDist = e.type === 'boss' ? 1.55 : 0.85;
  const sideOffset = e.type === 'octabrain' || e.type === 'commander' || e.type === 'boss' ? 0 : 0.28;
  const sx = e.x + fwdX * fwdDist + sideX * sideOffset;
  const sz = e.z + fwdZ * fwdDist + sideZ * sideOffset;

  e.weaponRecoil = 1.0;

  if (e.type === 'pigcop') {
    if (e.attackMode === 'primary') {
      const speed = 52;
      const aim = computeLeadAim(
        e,
        originY,
        targetX,
        targetAimY,
        targetZ,
        targetVx,
        targetVy,
        targetVz,
        speed,
        0.45,
      );
      const aimLen = Math.max(0.01, Math.hypot(aim.dx, aim.dy, aim.dz));
      const baseDx = aim.dx / aimLen;
      const baseDy = aim.dy / aimLen;
      const baseDz = aim.dz / aimLen;

      ctx.audio.playEnemyShotgun(distToPlayer);
      ctx.flashEnemyMuzzle(sx, originY, sz, 0xffaa33);
      ctx.spawnParticles(sx, originY, sz, 0xfde047, 5, 4.2);
      ctx.spawnParticles(sx, originY, sz, 0x9ca3af, 4, 2.2);

      const pelletCount = 6;
      const spreadCone = e.crouching ? 0.085 : 0.115;
      for (let i = 0; i < pelletCount; i++) {
        const sxOff = (Math.random() - 0.5) * spreadCone;
        const syOff = (Math.random() - 0.5) * spreadCone * 0.72;
        const szOff = (Math.random() - 0.5) * spreadCone;
        _projDir.set(baseDx + sxOff, baseDy + syOff, baseDz + szOff).normalize();

        const grp = new THREE.Group();
        const core = new THREE.Mesh(ctx.projAssets.buckshotCoreGeo, ctx.projAssets.buckshotCoreMat);
        const glow = new THREE.Mesh(ctx.projAssets.buckshotGlowGeo, ctx.projAssets.buckshotGlowMat);
        grp.add(core, glow);
        grp.position.set(sx, originY, sz);
        grp.quaternion.setFromUnitVectors(_up, _projDir);
        ctx.dynamicGroup.add(grp);

        const pSpeed = speed * (0.94 + Math.random() * 0.12);
        ctx.projectiles.push({
          mesh: grp,
          x: sx,
          y: originY,
          z: sz,
          vx: _projDir.x * pSpeed,
          vy: _projDir.y * pSpeed,
          vz: _projDir.z * pSpeed,
          fromPlayer: false,
          ownerEnemyId: e.id,
          kind: 'buckshot',
          bouncesLeft: Math.random() < 0.42 ? 1 : 0,
          gravity: 1.8,
          homing: 0,
          whizzed: false,
          age: 0,
          damage: Math.max(2, Math.round(3.5 * effectiveDmgMult)),
          life: 1.4,
        });

        if (i < 3) {
          _vecA.set(sx, originY, sz);
          _vecB.set(sx + _projDir.x * 7.5, originY + _projDir.y * 7.5, sz + _projDir.z * 7.5);
          ctx.spawnTracer(_vecA, _vecB, 0xffb347);
        }
      }
    } else {
      const speed = 49;
      const aim = computeLeadAim(
        e,
        originY,
        targetX,
        targetAimY,
        targetZ,
        targetVx,
        targetVy,
        targetVz,
        speed,
        0.72,
      );
      const dist = Math.max(0.1, Math.hypot(aim.dx, aim.dy, aim.dz));
      const tFlight = dist / speed;
      const gravity = 3.8;
      _projDir.set(aim.dx, aim.dy + 0.5 * gravity * tFlight * tFlight, aim.dz).normalize();

      ctx.audio.playEnemySlug(distToPlayer);
      ctx.flashEnemyMuzzle(sx, originY, sz, 0xfbbf24);
      ctx.spawnParticles(sx, originY, sz, 0xfef08a, 6, 4.5);
      ctx.spawnParticles(sx, originY, sz, 0xa1a1aa, 3, 2.0);

      const grp = new THREE.Group();
      const body = new THREE.Mesh(ctx.projAssets.slugBodyGeo, ctx.projAssets.slugBodyMat);
      const tail = new THREE.Mesh(ctx.projAssets.slugTailGeo, ctx.projAssets.slugTailMat);
      tail.position.y = -0.34;
      tail.rotation.x = Math.PI;
      grp.add(body, tail);
      grp.position.set(sx, originY, sz);
      grp.quaternion.setFromUnitVectors(_up, _projDir);
      ctx.dynamicGroup.add(grp);

      ctx.projectiles.push({
        mesh: grp,
        x: sx,
        y: originY,
        z: sz,
        vx: _projDir.x * speed,
        vy: _projDir.y * speed,
        vz: _projDir.z * speed,
        fromPlayer: false,
        ownerEnemyId: e.id,
        kind: 'slug',
        bouncesLeft: 0,
        gravity,
        homing: 0,
        whizzed: false,
        age: 0,
        damage: Math.round(13 * effectiveDmgMult),
        life: 2.2,
      });

      _vecA.set(sx, originY, sz);
      _vecB.set(sx + _projDir.x * 10, originY + _projDir.y * 10, sz + _projDir.z * 10);
      ctx.spawnTracer(_vecA, _vecB, 0xfde047);
    }
    return;
  }

  if (e.type === 'trooper') {
    const speed = 44;
    const aim = computeLeadAim(
      e,
      originY,
      targetX,
      targetAimY,
      targetZ,
      targetVx,
      targetVy,
      targetVz,
      speed,
      0.78,
    );
    _projDir
      .set(
        aim.dx + (Math.random() - 0.5) * 0.45,
        aim.dy + (Math.random() - 0.5) * 0.25,
        aim.dz + (Math.random() - 0.5) * 0.45,
      )
      .normalize();

    ctx.audio.playEnemyLaserBolt(distToPlayer);
    ctx.flashEnemyMuzzle(sx, originY, sz, 0xef4444);
    ctx.spawnParticles(sx, originY, sz, 0xf87171, 3, 3.2);

    const grp = new THREE.Group();
    const core = new THREE.Mesh(ctx.projAssets.laserCoreGeo, ctx.projAssets.laserCoreMat);
    const sheath = new THREE.Mesh(ctx.projAssets.laserSheathGeo, ctx.projAssets.laserSheathMat);
    grp.add(core, sheath);
    grp.position.set(sx, originY, sz);
    grp.quaternion.setFromUnitVectors(_up, _projDir);
    ctx.dynamicGroup.add(grp);

    ctx.projectiles.push({
      mesh: grp,
      x: sx,
      y: originY,
      z: sz,
      vx: _projDir.x * speed,
      vy: _projDir.y * speed,
      vz: _projDir.z * speed,
      fromPlayer: false,
      ownerEnemyId: e.id,
      kind: 'laser_bolt',
      bouncesLeft: 0,
      gravity: 0,
      homing: 0,
      whizzed: false,
      age: 0,
      damage: Math.round(6 * effectiveDmgMult),
      life: 2.3,
    });

    _vecA.set(sx, originY, sz);
    _vecB.set(sx + _projDir.x * 8.5, originY + _projDir.y * 8.5, sz + _projDir.z * 8.5);
    ctx.spawnTracer(_vecA, _vecB, 0xf87171);
    return;
  }

  if (e.type === 'enforcer') {
    if (e.attackMode === 'secondary') {
      // Throw bouncing hand grenade toward player!
      const dxG = targetX - sx;
      const dyG = targetAimY - originY;
      const dzG = targetZ - sz;
      const distG = Math.max(0.5, Math.hypot(dxG, dzG));
      const horizSpeed = Math.min(18, Math.max(7.5, distG * 1.15));
      const vyG = 5.8 + Math.max(0, dyG) * 0.55;

      ctx.audio.playPipeBombThrow();
      ctx.flashEnemyMuzzle(sx, originY, sz, 0xf59e0b);
      ctx.spawnParticles(sx, originY, sz, 0xfbbf24, 5, 3.8);

      const grp = new THREE.Group();
      const body = new THREE.Mesh(ctx.projAssets.grenadeGeo, ctx.projAssets.grenadeMat);
      const cap = new THREE.Mesh(ctx.projAssets.grenadeGeo, ctx.projAssets.grenadeCapMat);
      cap.scale.set(0.6, 0.35, 0.6);
      cap.position.y = 0.2;
      grp.add(body, cap);
      grp.position.set(sx, originY, sz);
      ctx.dynamicGroup.add(grp);

      ctx.projectiles.push({
        mesh: grp,
        x: sx,
        y: originY,
        z: sz,
        vx: (dxG / distG) * horizSpeed,
        vy: vyG,
        vz: (dzG / distG) * horizSpeed,
        fromPlayer: false,
        ownerEnemyId: e.id,
        kind: 'enemy_grenade',
        bouncesLeft: 3,
        gravity: 17.5,
        homing: 0,
        whizzed: false,
        age: 0,
        fuseTimer: 1.35,
        damage: Math.round(36 * effectiveDmgMult),
        life: 3.0,
      });
      return;
    }

    const speed = 48;
    const aim = computeLeadAim(
      e,
      originY,
      targetX,
      targetAimY,
      targetZ,
      targetVx,
      targetVy,
      targetVz,
      speed,
      0.82,
    );
    _projDir
      .set(
        aim.dx + (Math.random() - 0.5) * 0.55,
        aim.dy + (Math.random() - 0.5) * 0.3,
        aim.dz + (Math.random() - 0.5) * 0.55,
      )
      .normalize();

    ctx.audio.playEnemyLaserBolt(distToPlayer);
    ctx.flashEnemyMuzzle(sx, originY, sz, 0xf59e0b);
    ctx.spawnParticles(sx, originY, sz, 0xfbbf24, 4, 3.6);

    const grp = new THREE.Group();
    const core = new THREE.Mesh(ctx.projAssets.laserCoreGeo, ctx.projAssets.laserCoreMat);
    const sheath = new THREE.Mesh(ctx.projAssets.laserSheathGeo, ctx.projAssets.laserSheathMat);
    grp.add(core, sheath);
    grp.position.set(sx, originY, sz);
    grp.quaternion.setFromUnitVectors(_up, _projDir);
    ctx.dynamicGroup.add(grp);

    ctx.projectiles.push({
      mesh: grp,
      x: sx,
      y: originY,
      z: sz,
      vx: _projDir.x * speed,
      vy: _projDir.y * speed,
      vz: _projDir.z * speed,
      fromPlayer: false,
      ownerEnemyId: e.id,
      kind: 'laser_bolt',
      bouncesLeft: 0,
      gravity: 0,
      homing: 0,
      whizzed: false,
      age: 0,
      damage: Math.round(7 * effectiveDmgMult),
      life: 2.3,
    });

    _vecA.set(sx, originY, sz);
    _vecB.set(sx + _projDir.x * 8.5, originY + _projDir.y * 8.5, sz + _projDir.z * 8.5);
    ctx.spawnTracer(_vecA, _vecB, 0xf59e0b);
    return;
  }

  if (e.type === 'commander') {
    if (e.attackMode === 'primary') {
      // Twin laser-plasma volley
      const speed = 38;
      const aim = computeLeadAim(
        e,
        originY,
        targetX,
        targetAimY,
        targetZ,
        targetVx,
        targetVy,
        targetVz,
        speed,
        0.78,
      );
      _projDir.set(aim.dx, aim.dy, aim.dz).normalize();
      ctx.audio.playOctabrainSpikes(distToPlayer);
      ctx.flashEnemyMuzzle(sx, originY, sz, 0xd946ef);

      for (let s = -1; s <= 1; s += 2) {
        const bx = sx + sideX * s * 0.42;
        const bz = sz + sideZ * s * 0.42;
        const grp = new THREE.Group();
        const core = new THREE.Mesh(ctx.projAssets.laserCoreGeo, ctx.projAssets.laserCoreMat);
        const sheath = new THREE.Mesh(ctx.projAssets.laserSheathGeo, ctx.projAssets.laserSheathMat);
        grp.add(core, sheath);
        grp.position.set(bx, originY, bz);
        grp.quaternion.setFromUnitVectors(_up, _projDir);
        ctx.dynamicGroup.add(grp);

        ctx.projectiles.push({
          mesh: grp,
          x: bx,
          y: originY,
          z: bz,
          vx: _projDir.x * speed,
          vy: _projDir.y * speed,
          vz: _projDir.z * speed,
          fromPlayer: false,
          ownerEnemyId: e.id,
          kind: 'laser_bolt',
          bouncesLeft: 0,
          gravity: 0,
          homing: 0,
          whizzed: false,
          age: 0,
          damage: Math.round(9 * effectiveDmgMult),
          life: 2.5,
        });
      }
    } else {
      // Homing psychic command ring
      const speed = 24;
      const aim = computeLeadAim(
        e,
        originY,
        targetX,
        targetAimY,
        targetZ,
        targetVx,
        targetVy,
        targetVz,
        speed,
        0.65,
      );
      _projDir.set(aim.dx, aim.dy, aim.dz).normalize();
      ctx.audio.playOctabrainBlast(distToPlayer);
      ctx.flashEnemyMuzzle(sx, originY, sz, 0xe879f9);

      const grp = new THREE.Group();
      const outerRing = new THREE.Mesh(ctx.projAssets.psiOuterGeo, ctx.projAssets.psiOuterMat);
      const innerRing = new THREE.Mesh(ctx.projAssets.psiInnerGeo, ctx.projAssets.psiInnerMat);
      innerRing.rotation.x = Math.PI * 0.35;
      const core = new THREE.Mesh(ctx.projAssets.psiCoreGeo, ctx.projAssets.psiCoreMat);
      grp.add(outerRing, innerRing, core);
      grp.position.set(sx, originY, sz);
      grp.lookAt(sx + _projDir.x, originY + _projDir.y, sz + _projDir.z);
      ctx.dynamicGroup.add(grp);

      ctx.projectiles.push({
        mesh: grp,
        x: sx,
        y: originY,
        z: sz,
        vx: _projDir.x * speed,
        vy: _projDir.y * speed,
        vz: _projDir.z * speed,
        fromPlayer: false,
        ownerEnemyId: e.id,
        kind: 'psi_ring',
        bouncesLeft: 0,
        gravity: 0,
        homing: 1.8,
        whizzed: false,
        age: 0,
        damage: Math.round(14 * effectiveDmgMult),
        life: 3.2,
      });
    }
    return;
  }

  if (e.type === 'boss') {
    const phase = e.bossPhase ?? 1;
    if (e.attackMode === 'secondary' && phase >= 2) {
      // Lob twin bio-grenades in Phase 2+
      const dxG = targetX - sx;
      const dyG = targetAimY - originY;
      const dzG = targetZ - sz;
      const distG = Math.max(0.5, Math.hypot(dxG, dzG));
      const baseAngle = Math.atan2(dzG, dxG);
      ctx.audio.playPipeBombThrow();
      ctx.flashEnemyMuzzle(sx, originY, sz, 0x10b981);

      for (let s = -1; s <= 1; s += 2) {
        const ang = baseAngle + s * 0.16;
        const horizSpeed = Math.min(20, Math.max(9, distG * 1.1));
        const grp = new THREE.Group();
        const body = new THREE.Mesh(ctx.projAssets.grenadeGeo, ctx.projAssets.grenadeMat);
        const cap = new THREE.Mesh(ctx.projAssets.grenadeGeo, ctx.projAssets.grenadeCapMat);
        cap.scale.set(0.6, 0.35, 0.6);
        cap.position.y = 0.2;
        grp.add(body, cap);
        grp.position.set(sx, originY, sz);
        ctx.dynamicGroup.add(grp);

        ctx.projectiles.push({
          mesh: grp,
          x: sx,
          y: originY,
          z: sz,
          vx: Math.cos(ang) * horizSpeed,
          vy: 6.4 + Math.max(0, dyG) * 0.45,
          vz: Math.sin(ang) * horizSpeed,
          fromPlayer: false,
          ownerEnemyId: e.id,
          kind: 'enemy_grenade',
          bouncesLeft: 3,
          gravity: 17.5,
          homing: 0,
          whizzed: false,
          age: 0,
          fuseTimer: 1.25,
          damage: Math.round(34 * effectiveDmgMult),
          life: 3.0,
        });
      }
      return;
    }

    // Spread barrage of glowing Bio-Reactor / Stadium Overlord Plasma orbs!
    const floodsOn = e.bossVariant === 'stadium' ? (ctx.areFloodlightsActive?.() ?? false) : true;
    const speed = (phase === 3 ? 34 : phase === 2 ? 29 : 25) * (e.bossVariant === 'stadium' && !floodsOn ? 0.88 : 1);
    const count: number = phase === 3 ? 3 : phase === 2 ? 6 : 5;
    const spreadArc = (phase === 3 ? 0.24 : 0.46) + (e.bossVariant === 'stadium' && !floodsOn ? 0.12 : 0);
    const aim = computeLeadAim(
      e,
      originY,
      targetX,
      targetAimY,
      targetZ,
      targetVx,
      targetVy,
      targetVz,
      speed,
      0.55,
    );
    const baseLen = Math.max(0.01, Math.hypot(aim.dx, aim.dy, aim.dz));
    const baseYaw = Math.atan2(aim.dx, aim.dz);
    const basePitch = Math.asin(THREE.MathUtils.clamp(aim.dy / baseLen, -0.85, 0.85));

    ctx.audio.playOctabrainBlast(distToPlayer);
    ctx.flashEnemyMuzzle(sx, originY, sz, 0xef4444);
    ctx.spawnParticles(sx, originY, sz, 0xfbbf24, 9, 5.5);

    for (let i = 0; i < count; i++) {
      const t = count === 1 ? 0 : i / (count - 1) - 0.5;
      const yawOff = baseYaw + t * spreadArc;
      const vx = Math.sin(yawOff) * Math.cos(basePitch) * speed;
      const vy = Math.sin(basePitch) * speed;
      const vz = Math.cos(yawOff) * Math.cos(basePitch) * speed;

      const grp = new THREE.Group();
      const core = new THREE.Mesh(ctx.projAssets.bossPlasmaCoreGeo, ctx.projAssets.bossPlasmaCoreMat);
      const outer = new THREE.Mesh(ctx.projAssets.bossPlasmaOuterGeo, ctx.projAssets.bossPlasmaOuterMat);
      grp.add(core, outer);
      grp.position.set(sx, originY, sz);
      ctx.dynamicGroup.add(grp);

      ctx.projectiles.push({
        mesh: grp,
        x: sx,
        y: originY,
        z: sz,
        vx,
        vy,
        vz,
        fromPlayer: false,
        ownerEnemyId: e.id,
        kind: 'boss_plasma',
        bouncesLeft: 0,
        gravity: 0,
        homing: phase === 1 && i === Math.floor(count / 2) ? 0.9 : 0,
        whizzed: false,
        age: 0,
        damage: Math.round((phase === 3 ? 13 : 11) * effectiveDmgMult),
        life: 3.2,
      });
    }
    return;
  }

  if (e.attackMode === 'primary') {
    const speed = 22;
    const aim = computeLeadAim(
      e,
      originY,
      targetX,
      targetAimY,
      targetZ,
      targetVx,
      targetVy,
      targetVz,
      speed,
      0.55,
    );
    _projDir.set(aim.dx, aim.dy, aim.dz).normalize();

    ctx.audio.playOctabrainBlast(distToPlayer);
    ctx.flashEnemyMuzzle(sx, originY, sz, 0xa855f7);
    ctx.spawnParticles(sx, originY, sz, 0xc084fc, 7, 4.0);

    const grp = new THREE.Group();
    const outerRing = new THREE.Mesh(ctx.projAssets.psiOuterGeo, ctx.projAssets.psiOuterMat);
    const innerRing = new THREE.Mesh(ctx.projAssets.psiInnerGeo, ctx.projAssets.psiInnerMat);
    innerRing.rotation.x = Math.PI * 0.35;
    const core = new THREE.Mesh(ctx.projAssets.psiCoreGeo, ctx.projAssets.psiCoreMat);
    grp.add(outerRing, innerRing, core);
    grp.position.set(sx, originY, sz);
    grp.lookAt(sx + _projDir.x, originY + _projDir.y, sz + _projDir.z);
    ctx.dynamicGroup.add(grp);

    ctx.projectiles.push({
      mesh: grp,
      x: sx,
      y: originY,
      z: sz,
      vx: _projDir.x * speed,
      vy: _projDir.y * speed,
      vz: _projDir.z * speed,
      fromPlayer: false,
      ownerEnemyId: e.id,
      kind: 'psi_ring',
      bouncesLeft: 0,
      gravity: 0,
      homing: 2.1,
      whizzed: false,
      age: 0,
      damage: Math.round(17 * effectiveDmgMult),
      life: 3.4,
    });
  } else {
    const speed = 37;
    const aim = computeLeadAim(
      e,
      originY,
      targetX,
      targetAimY,
      targetZ,
      targetVx,
      targetVy,
      targetVz,
      speed,
      0.75,
    );
    const sideOffset = e.burstLeft % 2 === 0 ? 0.38 : -0.38;
    const bx = sx + sideX * sideOffset;
    const bz = sz + sideZ * sideOffset;
    _projDir.set(aim.dx, aim.dy, aim.dz).normalize();

    ctx.audio.playOctabrainSpikes(distToPlayer);
    ctx.flashEnemyMuzzle(bx, originY, bz, 0xe879f9);

    const spike = new THREE.Mesh(ctx.projAssets.spikeGeo, ctx.projAssets.spikeMat);
    spike.position.set(bx, originY, bz);
    spike.quaternion.setFromUnitVectors(_up, _projDir);
    ctx.dynamicGroup.add(spike);

    ctx.projectiles.push({
      mesh: spike,
      x: bx,
      y: originY,
      z: bz,
      vx: _projDir.x * speed,
      vy: _projDir.y * speed,
      vz: _projDir.z * speed,
      fromPlayer: false,
      ownerEnemyId: e.id,
      kind: 'bio_spike',
      bouncesLeft: 0,
      gravity: 0,
      homing: 0,
      whizzed: false,
      age: 0,
      damage: Math.round(9 * effectiveDmgMult),
      life: 2.2,
    });
  }
}

export function updateEnemiesAI(ctx: EnemyAIContext, dt: number): void {
  const diff = DIFFICULTIES[ctx.difficulty];

  for (const e of ctx.enemies) {
    if (e.hitFlashTimer > 0) {
      e.hitFlashTimer -= dt;
      if (e.hitFlashTimer <= 0 && e.state !== 'frozen') {
        e.rig.flashMaterials.forEach((fm) => {
          fm.mat.emissive.setHex(fm.baseEmissiveHex);
          fm.mat.emissiveIntensity = fm.baseEmissiveIntensity;
        });
      }
    }

    if (e.state === 'dead') {
      e.deadTimer += dt;
      if (e.squished) {
        e.rig.root.scale.set(0.52, 0.1, 0.52);
        e.rig.bodyGroup.rotation.set(0, 0, 0);
        e.rig.bodyGroup.scale.set(1.25, 0.2, 1.25);
        e.rig.bodyGroup.position.y = 0;
      } else {
        const fall = Math.min(1, e.deadTimer * 5.2);
        updateEnemySpriteView(e, ctx.camera.position.x, ctx.camera.position.z, 0, dt);
        e.rig.bodyGroup.rotation.x = -fall * 0.35;
        e.rig.bodyGroup.rotation.z = fall * 0.16;
        e.rig.bodyGroup.scale.y = Math.max(0.22, 1 - fall * 0.78);
        e.rig.bodyGroup.scale.x = 1 + fall * 0.26;
        e.rig.bodyGroup.position.y =
          e.type === 'octabrain' || e.type === 'commander' ? 1.55 * (1 - fall) : 0;
      }
      if (e.deadTimer > 4.2) {
        e.rig.root.visible = false;
      }
      continue;
    }

    if (e.state === 'frozen') {
      e.frozenTimer -= dt;
      updateEnemySpriteView(e, ctx.camera.position.x, ctx.camera.position.z, 0, dt);
      e.rig.freezeShell.rotation.y += dt * 0.4;
      if (e.frozenTimer <= 0) {
        if (e.hp <= 0) {
          ctx.shatterFrozenEnemy(e);
        } else {
          e.state = 'chase';
          e.rig.freezeShell.visible = false;
          e.rig.flashMaterials.forEach((fm) => {
            fm.mat.emissive.setHex(fm.baseEmissiveHex);
            fm.mat.emissiveIntensity = fm.baseEmissiveIntensity;
          });
        }
      }
      continue;
    }

    const baseStats = getEnemyBaseStats(e.type);

    if (e.shrunk) {
      e.shrinkTimer = (e.shrinkTimer ?? 9.0) - dt;
      e.rig.root.scale.setScalar(0.3);
      if (e.shrinkTimer <= 0) {
        e.shrunk = false;
        e.rig.root.scale.setScalar(1.0);
        e.radius = baseStats.radius;
        e.height = baseStats.height;
        e.speed = baseStats.speed;
      } else {
        e.radius = 0.22;
        e.height = baseStats.height * 0.35;
        e.speed = baseStats.speed * 0.55;
      }
    }

    e.dodgeCooldown = Math.max(0, e.dodgeCooldown - dt);
    e.infightCooldown = Math.max(0, e.infightCooldown - dt);
    e.memoryTimer = Math.max(0, e.memoryTimer - dt);
    e.weaponRecoil = THREE.MathUtils.damp(e.weaponRecoil, 0, 14, dt);
    e.flankTimer -= dt;
    if (e.flankTimer <= 0) {
      e.flankSide = e.flankSide === 1 ? -1 : 1;
      e.flankTimer = 1.6 + Math.random() * 2.1;
    }

    let targetEnemy: EnemyEntity | null = null;
    if (e.infightTargetId !== null) {
      e.infightTimer -= dt;
      const candidate = findEnemyById(ctx.enemies, e.infightTargetId);
      if (
        e.infightTimer <= 0 ||
        !candidate ||
        candidate.state === 'dead' ||
        candidate.state === 'frozen'
      ) {
        e.infightTargetId = null;
        e.infightTimer = 0;
        e.infightCooldown = 6.0;
        e.lastSeenX = ctx.playerX;
        e.lastSeenY = ctx.playerY;
        e.lastSeenZ = ctx.playerZ;
        e.memoryTimer = 5.5;
      } else {
        targetEnemy = candidate;
      }
    }

    if ((e.type === 'octabrain' || e.type === 'commander') && e.rig.tentacles) {
      e.rig.tentacles.forEach((tent, idx) => {
        tent.rotation.x = Math.sin(ctx.titleTime * 6.8 + idx * 1.2) * 0.44;
        tent.rotation.z = Math.cos(ctx.titleTime * 5.6 + idx) * 0.36;
      });
    }
    if (e.rig.tail) {
      e.rig.tail.rotation.y =
        Math.sin(ctx.titleTime * (e.type === 'pigcop' ? 11.5 : 6.4) + e.id) *
        (e.type === 'pigcop' ? 0.3 : 0.54);
    }
    if (e.rig.headGroup && e.type === 'pigcop') {
      e.rig.headGroup.rotation.x = Math.sin(ctx.titleTime * 8.2 + e.id) * 0.11;
    }
    if (e.rig.jaw) {
      const snarlSpeed = e.state === 'windup' || e.state === 'burst' ? 24 : e.state === 'chase' ? 13 : 4.5;
      const snarlAmp = e.state === 'windup' || e.state === 'burst' ? 0.24 : e.state === 'chase' ? 0.15 : 0.06;
      e.rig.jaw.rotation.x = 0.2 + Math.abs(Math.sin(ctx.titleTime * snarlSpeed + e.id)) * snarlAmp;
    }
    e.rig.weaponArm.rotation.x = -e.weaponRecoil * 0.48;

    const decoy = ctx.decoyTarget;
    let useDecoy = false;
    if (!targetEnemy && decoy && decoy.active) {
      const decoyDist = Math.hypot(decoy.x - e.x, decoy.z - e.z);
      if (
        decoyDist < 34 &&
        (ctx.hasLineOfSight(e.x, e.y + 1.45, e.z, decoy.x, decoy.y + 1.15, decoy.z) ||
          decoyDist < 18)
      ) {
        useDecoy = true;
      }
    }

    const targetX = targetEnemy ? targetEnemy.x : useDecoy && decoy ? decoy.x : ctx.playerX;
    const targetY = targetEnemy ? targetEnemy.y : useDecoy && decoy ? decoy.y : ctx.playerY;
    const targetZ = targetEnemy ? targetEnemy.z : useDecoy && decoy ? decoy.z : ctx.playerZ;
    const targetAimY = targetEnemy
      ? targetEnemy.y + (targetEnemy.type === 'octabrain' || targetEnemy.type === 'commander' ? 1.55 : targetEnemy.type === 'boss' ? 2.2 : 1.15)
      : useDecoy && decoy
        ? decoy.y + 1.15
        : ctx.playerY + Math.max(0.7, ctx.playerEyeHeight * 0.85);

    const dx = targetX - e.x;
    const dz = targetZ - e.z;
    const distXZ = Math.hypot(dx, dz);
    const eyeCheckY = e.type === 'boss' ? e.y + 2.4 : e.type === 'sentry' ? e.y + 0.65 : e.y + 1.45;
    const canSee =
      distXZ < (e.type === 'boss' ? 45 : 38) &&
      ctx.hasLineOfSight(
        e.x,
        eyeCheckY,
        e.z,
        targetX,
        targetAimY,
        targetZ,
      );

    if (canSee) {
      e.lastSeenX = targetX;
      e.lastSeenY = targetY;
      e.lastSeenZ = targetZ;
      e.memoryTimer = 7.5;
    }

    e.attackCooldown = Math.max(0, e.attackCooldown - dt * diff.enemyFireRateMult);

    // Boss phase progression & special abilities (Phase 2 shockwave/drones, Phase 3 berserker)
    if (e.type === 'boss') {
      const isStadium = e.bossVariant === 'stadium';
      const bossLabel = isStadium ? 'STADIUM OVERLORD' : 'BIO-OVERLORD';
      const floodsOn = isStadium ? (ctx.areFloodlightsActive?.() ?? false) : false;

      if ((e.floodStunTimer ?? 0) > 0) {
        e.floodStunTimer = Math.max(0, (e.floodStunTimer ?? 0) - dt);
        e.vx *= 0.72;
        e.vz *= 0.72;
        e.attackCooldown = Math.max(e.attackCooldown, 0.35);
        if (Math.random() < dt * 12) {
          ctx.spawnParticles(e.x, e.y + 2.2, e.z, 0x38bdf8, 2, 5.5);
        }
      }

      const hpRatio = e.hp / Math.max(1, e.maxHp);
      const nextPhase: 1 | 2 | 3 = hpRatio <= 0.2 ? 3 : hpRatio <= 0.5 ? 2 : 1;
      if ((e.bossPhase ?? 1) !== nextPhase) {
        e.bossPhase = nextPhase;
        ctx.audio.playEnemyVocal('boss', 'alert');
        if (nextPhase === 2) {
          e.speed = baseStats.speed * 1.3;
          ctx.spawnShockwave?.(e.x, e.y + 0.25, e.z, 9.5);
          ctx.audio.playBossShockwave();
          ctx.showToast?.(
            isStadium
              ? 'STADIUM OVERLORD PHASE 2: GRID SURGE & DRONES!'
              : 'BIO-OVERLORD PHASE 2: SHOCKWAVE & DRONES!',
          );
        } else if (nextPhase === 3) {
          e.speed = baseStats.speed * 1.75;
          ctx.spawnShockwave?.(e.x, e.y + 0.25, e.z, 11.0);
          ctx.audio.playBossShockwave();
          ctx.showToast?.(`${bossLabel} BERSERK MODE!`);
        }
      }

      if (e.state !== 'idle' && (e.bossPhase ?? 1) >= 2 && (e.floodStunTimer ?? 0) <= 0) {
        const specialRate = isStadium && floodsOn ? 1.25 : 1.0;
        e.bossSpecialCooldown = Math.max(0, (e.bossSpecialCooldown ?? 4.0) - dt * specialRate);
        if (e.bossSpecialCooldown <= 0) {
          e.bossSpecialCooldown = e.bossPhase === 3 ? 7.5 : 11.0;
          // Seismic Shockwave AoE
          ctx.audio.playBossShockwave();
          ctx.spawnShockwave?.(e.x, e.y + 0.2, e.z, 9.2);
          ctx.spawnParticles(e.x, e.y + 0.4, e.z, isStadium ? 0xfbbf24 : 0x34d399, 16, 8.5);
          const pDist = Math.hypot(ctx.playerX - e.x, ctx.playerZ - e.z);
          if (pDist < 9.0 && Math.abs(ctx.playerY - e.y) < 2.2) {
            const shockDmg = Math.round(22 * diff.enemyDmgMult * (1 - pDist / 11));
            ctx.damagePlayer(
              Math.max(6, shockDmg),
              e.x,
              e.z,
              0.55,
              isStadium ? 'Stadium Overlord Grid Shockwave' : 'Bio-Reactor Overlord Shockwave',
            );
          }
          // Summon up to 2 Sentry Drones in Phase 2
          if (e.bossPhase === 2 && ctx.spawnEnemy) {
            for (let s = -1; s <= 1; s += 2) {
              const sxSpawn = e.x + s * 2.8;
              const szSpawn = e.z + 2.4;
              const [rx, rz] = ctx.resolveHorizontalCollision(sxSpawn, szSpawn, e.y, 0.46, 1.05);
              ctx.spawnEnemy('sentry', rx, e.y, rz);
            }
          }
        }
      }

      // Boss melee slam (especially devastating in Phase 3 Berserk!)
      const meleeDist = e.bossPhase === 3 ? 3.8 : 3.0;
      if (canSee && distXZ < meleeDist && Math.abs(targetY - e.y) < 3.2 && e.attackCooldown <= 0) {
        const meleeDmg = Math.round((e.bossPhase === 3 ? 30 : 22) * diff.enemyDmgMult);
        if (targetEnemy) {
          ctx.damageEnemyFromInfight?.(targetEnemy, e, meleeDmg);
        } else if (useDecoy) {
          ctx.spawnParticles(targetX, targetY + 1.1, targetZ, 0x22d3ee, 8, 5.0);
        } else {
          ctx.damagePlayer(
            meleeDmg,
            e.x,
            e.z,
            0.65,
            isStadium ? 'Stadium Overlord Slam' : 'Bio-Reactor Overlord Slam',
          );
        }
        ctx.audio.playEnemyVocal('boss', 'alert');
        e.attackCooldown = e.bossPhase === 3 ? 0.75 : 1.25;
      }
    }

    // Commander periodic reinforcement summoning
    if (e.type === 'commander' && e.state !== 'idle' && !e.shrunk && ctx.spawnEnemy) {
      e.summonCooldown = Math.max(0, (e.summonCooldown ?? 5.0) - dt);
      if (e.summonCooldown <= 0 && (canSee || distXZ < 22)) {
        const angle = Math.atan2(targetZ - e.z, targetX - e.x);
        const sxRaw = e.x + Math.cos(angle) * 2.2;
        const szRaw = e.z + Math.sin(angle) * 2.2;
        const [rx, rz] = ctx.resolveHorizontalCollision(sxRaw, szRaw, e.y, 0.58, 2.15);
        const summonedType: EnemyType = Math.random() < 0.58 ? 'sentry' : 'trooper';
        const spawned = ctx.spawnEnemy(summonedType, rx, e.y, rz);
        if (spawned) {
          ctx.audio.playCommanderSummon();
          ctx.spawnParticles(rx, e.y + 1.0, rz, 0xd946ef, 12, 5.2);
        }
        e.summonCooldown = 9.5 + Math.random() * 3.0;
      }
    }

    if (e.state !== 'idle' && e.state !== 'evade' && e.type !== 'sentry' && e.dodgeCooldown <= 0) {
      const threat = !targetEnemy ? findIncomingThreat(ctx, e) : null;
      if (threat) {
        triggerEnemyEvade(ctx, e, threat.x, threat.z, true);
      } else if (!targetEnemy && !useDecoy && canSee && e.state === 'chase' && isPlayerAimingAt(ctx, e) && Math.random() < dt * 2.8) {
        triggerEnemyEvade(ctx, e, ctx.playerX, ctx.playerZ, e.type === 'trooper' || e.type === 'enforcer');
      }
    }

    if (e.type === 'octabrain' && canSee && distXZ < 2.65 && Math.abs(targetY - e.y) < 2.5 && e.attackCooldown <= 0) {
      const meleeMult = diff.enemyDmgMult * (e.shrunk ? 0.35 : 1);
      if (targetEnemy) {
        ctx.damageEnemyFromInfight?.(targetEnemy, e, Math.round(16 * meleeMult));
      } else if (useDecoy) {
        ctx.spawnParticles(targetX, targetY + 1.1, targetZ, 0x22d3ee, 6, 4.0);
      } else {
        ctx.damagePlayer(Math.round(16 * meleeMult), e.x, e.z, 0.28, 'Octabrain Psychic Bite');
      }
      ctx.audio.playEnemyVocal('octabrain', 'alert');
      e.attackCooldown = 1.1;
      triggerEnemyEvade(ctx, e, targetX, targetZ, false);
    }

    if (e.state === 'idle') {
      e.crouching = false;
      const alertRange = e.type === 'boss' ? 24.0 : 13.5;
      if (canSee || distXZ < alertRange) {
        e.state = 'chase';
        e.lastSeenX = targetX;
        e.lastSeenY = targetY;
        e.lastSeenZ = targetZ;
        e.memoryTimer = 7.5;
        ctx.audio.playEnemyVocal(e.type, 'alert');
        if (!targetEnemy) {
          alertNearbyEnemies(ctx, e, 15);
        }
      }
    } else if (e.state === 'evade') {
      e.stateTimer -= dt;
      e.vx = THREE.MathUtils.damp(e.vx, e.evadeVx, 10, dt);
      e.vz = THREE.MathUtils.damp(e.vz, e.evadeVz, 10, dt);

      if (e.jetpackTimer > 0) {
        e.jetpackTimer -= dt;
        if (Math.random() < 0.65) {
          ctx.spawnParticles(e.x, e.y + 0.65, e.z, 0xfb923c, 1, 2.5);
        }
      }

      if (e.stateTimer <= 0) {
        e.crouching = false;
        if (canSee && e.attackCooldown <= 0.25 && distXZ < 30 && e.type !== 'sentry') {
          beginEnemyWindup(e, distXZ);
        } else {
          e.state = 'chase';
        }
      }
    } else if (e.state === 'chase') {
      e.crouching = false;
      const preferredMin =
        e.type === 'sentry'
          ? 1.0
          : e.type === 'boss'
            ? (e.bossPhase === 3 ? 1.8 : 6.5)
            : e.type === 'pigcop'
              ? 4.8
              : e.type === 'enforcer'
                ? 5.5
                : e.type === 'octabrain' || e.type === 'commander'
                  ? 7.5
                  : 8.5;
      const preferredMax =
        e.type === 'sentry'
          ? 2.8
          : e.type === 'boss'
            ? (e.bossPhase === 3 ? 3.5 : 13.5)
            : e.type === 'pigcop'
              ? 11.5
              : e.type === 'enforcer'
                ? 13.5
                : e.type === 'octabrain' || e.type === 'commander'
                  ? 15.5
                  : 17.5;

      let desiredVx = 0;
      let desiredVz = 0;

      if (canSee || (e.type === 'sentry' && distXZ < 14)) {
        if (distXZ > preferredMax) {
          const sprintMult =
            e.type === 'pigcop' || e.type === 'sentry'
              ? 1.28
              : e.type === 'boss' && e.bossPhase === 3
                ? 1.3
                : 1.12;
          const steer = steerAroundObstacles(
            ctx,
            e,
            targetX,
            targetZ,
            e.speed * sprintMult,
            e.type === 'sentry' ? 0.1 : 0.32,
          );
          desiredVx = steer[0];
          desiredVz = steer[1];
        } else if (distXZ < preferredMin) {
          const backX = e.x - (dx / Math.max(0.1, distXZ)) * 4.5;
          const backZ = e.z - (dz / Math.max(0.1, distXZ)) * 4.5;
          const steer = steerAroundObstacles(ctx, e, backX, backZ, e.speed * 0.92, 0.55);
          desiredVx = steer[0];
          desiredVz = steer[1];
        } else {
          const inv = 1 / Math.max(0.01, distXZ);
          const strafeX = e.x + (-dz * inv * e.flankSide) * 5.0;
          const strafeZ = e.z + (dx * inv * e.flankSide) * 5.0;
          const steer = steerAroundObstacles(ctx, e, strafeX, strafeZ, e.speed * 0.88, 0);
          desiredVx = steer[0];
          desiredVz = steer[1];
        }

        if (
          (e.type === 'trooper' || e.type === 'enforcer') &&
          e.dodgeCooldown <= 0 &&
          (e.type === 'enforcer' || targetY > e.y + 1.6) &&
          distXZ < 18 &&
          Math.random() < dt * (e.type === 'enforcer' ? 1.15 : 1.4)
        ) {
          e.vy = e.type === 'enforcer' ? 7.8 : 9.2;
          e.jetpackTimer = 0.5;
          e.dodgeCooldown = e.type === 'enforcer' ? 2.1 : 2.6;
          ctx.audio.playEnemyJetpack(distXZ);
        }

        if (e.type === 'octabrain' || e.type === 'commander') {
          e.targetHoverY = THREE.MathUtils.clamp(
            targetY + (e.type === 'commander' ? 2.45 : 2.15) + Math.sin(ctx.titleTime * 1.6 + e.id) * 0.85,
            -2.1,
            5.8,
          );
        }

        if (e.type === 'sentry') {
          if (distXZ < 3.4 && Math.abs(targetY - e.y) < 2.2) {
            beginEnemyWindup(e, distXZ);
          }
        } else if (e.attackCooldown <= 0 && distXZ < (e.type === 'boss' ? 38 : 32)) {
          beginEnemyWindup(e, distXZ);
        }
      } else if (e.memoryTimer > 0) {
        const lkpDist = Math.hypot(e.lastSeenX - e.x, e.lastSeenZ - e.z);
        if (lkpDist > 1.35) {
          const steer = steerAroundObstacles(
            ctx,
            e,
            e.lastSeenX,
            e.lastSeenZ,
            e.speed * 1.15,
            0.12,
          );
          desiredVx = steer[0];
          desiredVz = steer[1];
        } else {
          e.flankTimer = Math.min(e.flankTimer, 0.5);
          const steer = steerAroundObstacles(
            ctx,
            e,
            targetX,
            targetZ,
            e.speed * 0.8,
            0.7,
          );
          desiredVx = steer[0];
          desiredVz = steer[1];
        }
      }

      e.vx = THREE.MathUtils.damp(e.vx, desiredVx, 8.5, dt);
      e.vz = THREE.MathUtils.damp(e.vz, desiredVz, 8.5, dt);
    } else if (e.state === 'windup') {
      if (e.type === 'sentry') {
        // Sentry self-destruct countdown with blinking red warning & beeps!
        e.vx = THREE.MathUtils.damp(e.vx, 0, 10, dt);
        e.vz = THREE.MathUtils.damp(e.vz, 0, 10, dt);
        e.stateTimer -= dt;
        e.warningTimer = (e.warningTimer ?? 0) - dt;
        if (e.warningTimer <= 0) {
          e.warningTimer = 0.24;
          ctx.audio.playSentryWarningBeep();
          const blink = Math.floor(e.stateTimer * 8) % 2 === 0;
          for (let fi = 0; fi < e.rig.flashMaterials.length; fi++) {
            const fm = e.rig.flashMaterials[fi];
            fm.mat.emissive.setHex(blink ? 0xef4444 : fm.baseEmissiveHex);
            fm.mat.emissiveIntensity = blink ? 1.2 : fm.baseEmissiveIntensity;
          }
        }
        const pulse = 0.9 + Math.sin(ctx.titleTime * 44) * 0.45;
        e.rig.chargeOrb.scale.setScalar(pulse);

        if (distXZ > 5.4) {
          // Target escaped warning radius — cancel back to chase!
          e.state = 'chase';
          e.rig.chargeOrb.visible = false;
          for (let fi = 0; fi < e.rig.flashMaterials.length; fi++) {
            const fm = e.rig.flashMaterials[fi];
            fm.mat.emissive.setHex(fm.baseEmissiveHex);
            fm.mat.emissiveIntensity = fm.baseEmissiveIntensity;
          }
        } else if (e.stateTimer <= 0) {
          // Detonate!
          e.state = 'dead';
          e.hp = 0;
          e.deadTimer = 4.2;
          e.rig.chargeOrb.visible = false;
          e.rig.root.visible = false;
          const boomDmg = Math.round(46 * diff.enemyDmgMult * (e.shrunk ? 0.35 : 1));
          ctx.triggerExplosion?.(e.x, e.y + 0.5, e.z, 5.6, boomDmg, false, e.id);
          continue;
        }
      } else {
        if (e.type === 'pigcop') {
          e.crouching = true;
          e.vx = THREE.MathUtils.damp(e.vx, 0, 12, dt);
          e.vz = THREE.MathUtils.damp(e.vz, 0, 12, dt);
        } else {
          const inv = 1 / Math.max(0.01, distXZ);
          const strafeSpd =
            e.type === 'octabrain' || e.type === 'commander'
              ? e.speed * 0.72
              : e.type === 'boss'
                ? e.speed * 0.45
                : e.speed * 0.58;
          e.vx = THREE.MathUtils.damp(e.vx, -dz * inv * e.flankSide * strafeSpd, 7, dt);
          e.vz = THREE.MathUtils.damp(e.vz, dx * inv * e.flankSide * strafeSpd, 7, dt);
        }

        e.stateTimer -= dt;
        const pulse = 0.72 + Math.sin(ctx.titleTime * 38) * 0.32;
        e.rig.chargeOrb.scale.setScalar(
          pulse * (e.type === 'boss' ? 1.8 : e.type === 'octabrain' || e.type === 'commander' ? 1.45 : 0.95),
        );

        if (e.stateTimer <= 0) {
          e.rig.chargeOrb.visible = false;
          if (!canSee) {
            e.state = 'chase';
            e.attackCooldown = 0.35;
          } else if (e.type === 'trooper' || (e.type === 'enforcer' && e.attackMode === 'primary')) {
            e.state = 'burst';
            e.burstLeft = 3;
            e.burstTimer = 0;
          } else if (e.type === 'boss' && e.bossPhase === 3 && e.attackMode === 'primary') {
            e.state = 'burst';
            e.burstLeft = 3;
            e.burstTimer = 0;
          } else if (e.type === 'octabrain' && e.attackMode === 'secondary') {
            e.state = 'burst';
            e.burstLeft = 2;
            e.burstTimer = 0;
          } else {
            fireEnemyAttack(ctx, e, diff.enemyDmgMult, targetEnemy, useDecoy);
            enterEnemyRecover(e);
          }
        }
      }
    } else if (e.state === 'burst') {
      const inv = 1 / Math.max(0.01, distXZ);
      const strafeSpd =
        e.type === 'trooper' || e.type === 'enforcer' ? e.speed * 0.65 : e.speed * 0.8;
      e.vx = THREE.MathUtils.damp(e.vx, -dz * inv * e.flankSide * strafeSpd, 8, dt);
      e.vz = THREE.MathUtils.damp(e.vz, dx * inv * e.flankSide * strafeSpd, 8, dt);

      e.burstTimer -= dt;
      if (e.burstTimer <= 0) {
        fireEnemyAttack(ctx, e, diff.enemyDmgMult, targetEnemy, useDecoy);
        e.burstLeft--;
        if (e.burstLeft <= 0) {
          enterEnemyRecover(e);
        } else {
          e.burstTimer = e.type === 'trooper' || e.type === 'enforcer' ? 0.11 : 0.16;
        }
      }
    } else if (e.state === 'recover') {
      e.crouching = false;
      const inv = 1 / Math.max(0.01, distXZ);
      const jukeSpd = e.speed * 0.72;
      e.vx = THREE.MathUtils.damp(e.vx, -dz * inv * e.flankSide * jukeSpd, 8, dt);
      e.vz = THREE.MathUtils.damp(e.vz, dx * inv * e.flankSide * jukeSpd, 8, dt);
      e.stateTimer -= dt;
      if (e.stateTimer <= 0) {
        e.state = 'chase';
      }
    }

    const isFlying = e.type === 'octabrain' || e.type === 'commander';
    const waterSample = ctx.sampleWaterAt
      ? ctx.sampleWaterAt(e.x, e.y, e.z, Math.max(0.6, e.height * 0.85))
      : null;

    if (waterSample && waterSample.inWater) {
      const drag = Math.max(0.35, 1 - (isFlying ? 1.2 : 2.4) * dt);
      e.vx *= drag;
      e.vz *= drag;
      if (Math.random() < dt * 4.0) {
        ctx.spawnParticles(
          e.x + (Math.random() - 0.5) * 0.4,
          e.y + e.height * 0.65,
          e.z + (Math.random() - 0.5) * 0.4,
          0xbae6fd,
          1,
          1.4,
        );
      }
      if (!isFlying && waterSample.submersionDepth > e.height * 0.68) {
        e.waterDamageTimer += dt;
        if (e.waterDamageTimer >= 0.95) {
          e.waterDamageTimer = 0;
          if (ctx.damageEnemyByWater?.(e, 8)) {
            continue;
          }
        }
      } else {
        e.waterDamageTimer = 0;
      }
    } else {
      e.waterDamageTimer = 0;
    }

    let nx = e.x + e.vx * dt;
    let nz = e.z + e.vz * dt;
    if (
      !isFlying &&
      e.hitFlashTimer <= 0 &&
      ctx.isDeepWaterAt &&
      !ctx.isDeepWaterAt(e.x, e.z, 1.35) &&
      ctx.isDeepWaterAt(nx, nz, 1.35)
    ) {
      if (!ctx.isDeepWaterAt(nx, e.z, 1.35)) {
        nz = e.z;
        e.vz = 0;
      } else if (!ctx.isDeepWaterAt(e.x, nz, 1.35)) {
        nx = e.x;
        e.vx = 0;
      } else {
        nx = e.x;
        nz = e.z;
        e.vx = 0;
        e.vz = 0;
      }
    }
    const [rx, rz] = ctx.resolveHorizontalCollision(nx, nz, e.y, e.radius, e.height);
    e.x = rx;
    e.z = rz;

    const movedDist = Math.hypot(e.x - e.lastPosX, e.z - e.lastPosZ);
    e.lastPosX = e.x;
    e.lastPosZ = e.z;
    const horizSpeed = Math.hypot(e.vx, e.vz);
    if (horizSpeed > 1.2 && movedDist < dt * 0.35) {
      e.stuckTimer += dt;
      if (e.stuckTimer > 0.38) {
        e.avoidSign = e.avoidSign === 1 ? -1 : 1;
        e.flankSide = e.flankSide === 1 ? -1 : 1;
        e.stuckTimer = 0;
      }
    } else {
      e.stuckTimer = 0;
    }

    // Smoothly orient enemy facing yaw toward combat target or movement vector
    let desiredFacingYaw = e.facingYaw;
    if (e.state === 'windup' || e.state === 'burst' || (e.state !== 'idle' && canSee)) {
      desiredFacingYaw = Math.atan2(targetX - e.x, targetZ - e.z);
    } else if (horizSpeed > 0.45) {
      desiredFacingYaw = Math.atan2(e.vx, e.vz);
    }
    const yawDiff = wrapAngleSigned(desiredFacingYaw - e.facingYaw);
    e.facingYaw = wrapAngleSigned(e.facingYaw + yawDiff * (1 - Math.exp(-10 * dt)));

    if (isFlying) {
      const hoverBob = Math.sin(ctx.titleTime * 4.2 + e.id) * 0.24;
      const desiredBodyY = e.targetHoverY - e.y + hoverBob;
      e.rig.bodyGroup.position.y = THREE.MathUtils.damp(e.rig.bodyGroup.position.y, desiredBodyY, 4.5, dt);

      e.walkCycle += dt * (4.2 + horizSpeed * 0.65);
      const flyFrame = Math.sin(e.walkCycle) >= 0 ? 0 : 1;
      updateEnemySpriteView(e, ctx.camera.position.x, ctx.camera.position.z, flyFrame, dt);
      e.rig.bodyGroup.scale.x = 1 + e.rig.angleSwitchPulse * 0.45;
    } else {
      const fy = ctx.getFloorHeightAt(e.x, e.z, e.y);
      const grav = waterSample && waterSample.inWater ? 7.5 : 20.5;
      if (e.y > fy + 0.04 || e.vy > 0) {
        e.vy -= grav * dt;
        e.y += e.vy * dt;
        if (e.y <= fy) {
          e.y = fy;
          e.vy = 0;
        }
      } else {
        e.y = THREE.MathUtils.damp(e.y, fy, 14, dt);
        e.vy = 0;
      }

      const targetCrouch = e.crouching ? 1 : 0;
      e.crouchAmount = THREE.MathUtils.damp(e.crouchAmount, targetCrouch, 14, dt);
      let strideBounce = 0;
      let animFrame = 0;

      // Couple walk animation frame direction to forward vs backward velocity relative to facingYaw
      const fwdX = Math.sin(e.facingYaw);
      const fwdZ = Math.cos(e.facingYaw);
      const forwardVel = e.vx * fwdX + e.vz * fwdZ;
      const walkSign = forwardVel >= -0.25 ? 1 : -1;

      if (horizSpeed > 0.45 && e.y <= fy + 0.18) {
        e.walkCycle += walkSign * dt * (4.8 + horizSpeed * 1.35);
        strideBounce = Math.abs(Math.sin(e.walkCycle)) * 0.11;
        animFrame = Math.sin(e.walkCycle) >= 0 ? 0 : 1;
      }

      updateEnemySpriteView(e, ctx.camera.position.x, ctx.camera.position.z, animFrame, dt);

      const recoilPop = e.weaponRecoil * 0.06;
      const anglePulse = e.rig.angleSwitchPulse * 0.45;
      e.rig.bodyGroup.scale.x = 1 + e.crouchAmount * 0.08 + recoilPop + anglePulse;
      e.rig.bodyGroup.scale.y = 1 - e.crouchAmount * 0.22 - recoilPop * 0.5;
      e.rig.bodyGroup.position.y = strideBounce - e.crouchAmount * 0.08;
    }

    const yaw = e.rig.root.rotation.y;
    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);
    const lateralVel = e.vx * rightX + e.vz * rightZ;
    const targetLean = THREE.MathUtils.clamp(-lateralVel * 0.022, -0.18, 0.18);
    e.rig.bodyGroup.rotation.z = THREE.MathUtils.damp(e.rig.bodyGroup.rotation.z, targetLean, 10, dt);

    e.rig.root.position.set(e.x, e.y, e.z);
  }
}
