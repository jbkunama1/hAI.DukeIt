import * as THREE from 'three';
import { DIFFICULTIES, Difficulty, EnemyType } from './types';
import { EnemyRig } from './models';
import { RetroAudioEngine } from './audio';
import { PipeBombEntity, ProjectileEntity, SharedProjectileAssets } from './projectiles';
import { BarrelEntity } from './interactables';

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
  damagePlayer: (amount: number, sourceX?: number, sourceZ?: number, heavyBonus?: number) => void;
  shatterFrozenEnemy: (enemy: EnemyEntity) => void;
  flashEnemyMuzzle: (x: number, y: number, z: number, colorHex: number) => void;
  spawnParticles: (x: number, y: number, z: number, colorHex: number, count: number, speed: number) => void;
  spawnTracer: (start: THREE.Vector3, end: THREE.Vector3, colorHex?: number) => void;
}

const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _projDir = new THREE.Vector3();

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

  const dashSpeed = e.type === 'trooper' ? 11.2 : e.type === 'pigcop' ? 9.8 : 9.6;
  const dirX = perpX * chosenSide * 0.88 + awayX * 0.42;
  const dirZ = perpZ * chosenSide * 0.88 + awayZ * 0.42;
  const norm = Math.max(0.01, Math.hypot(dirX, dirZ));

  e.evadeVx = (dirX / norm) * dashSpeed;
  e.evadeVz = (dirZ / norm) * dashSpeed;
  e.vx = e.evadeVx;
  e.vz = e.evadeVz;
  e.state = 'evade';
  e.stateTimer = e.type === 'trooper' ? 0.46 : e.type === 'pigcop' ? 0.38 : 0.48;
  e.dodgeCooldown = e.type === 'trooper' ? 1.85 : e.type === 'pigcop' ? 2.2 : 1.7;
  e.crouching = e.type === 'pigcop';
  e.rig.chargeOrb.visible = false;

  if (e.type === 'trooper' && (jetHop || Math.random() < 0.55)) {
    e.vy = 7.4;
    e.jetpackTimer = 0.42;
    ctx.audio.playEnemyJetpack(Math.hypot(ctx.playerX - e.x, ctx.playerZ - e.z));
    ctx.spawnParticles(e.x, e.y + 0.5, e.z, 0xf97316, 6, 4.5);
  } else if (e.type === 'octabrain') {
    e.targetHoverY = THREE.MathUtils.clamp(
      ctx.playerY + 1.8 + (Math.random() < 0.5 ? 1.45 : -0.35),
      1.45,
      5.4,
    );
  }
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

  const offsets = [
    0,
    0.45 * e.avoidSign,
    -0.45 * e.avoidSign,
    0.95 * e.avoidSign,
    -0.95 * e.avoidSign,
    1.45 * e.avoidSign,
    -1.45 * e.avoidSign,
  ];
  const probeDist = Math.min(2.4, Math.max(1.1, dist * 0.6));
  let bestAngle = baseAngle;
  let foundClear = false;

  for (const off of offsets) {
    const ang = baseAngle + off;
    const px = e.x + Math.cos(ang) * probeDist;
    const pz = e.z + Math.sin(ang) * probeDist;
    const [rx, rz] = ctx.resolveHorizontalCollision(px, pz, e.y, e.radius + 0.08, e.height);
    if (Math.hypot(rx - px, rz - pz) < 0.16) {
      bestAngle = ang;
      foundClear = true;
      break;
    }
  }
  if (!foundClear) {
    e.avoidSign = e.avoidSign === 1 ? -1 : 1;
  }

  let vx = Math.cos(bestAngle) * desiredSpeed;
  let vz = Math.sin(bestAngle) * desiredSpeed;

  for (const other of ctx.enemies) {
    if (other.id === e.id || other.state === 'dead') continue;
    const sdx = e.x - other.x;
    const sdz = e.z - other.z;
    const sd = Math.hypot(sdx, sdz);
    if (sd > 0.01 && sd < 2.2) {
      const push = ((2.2 - sd) / 2.2) * 3.8;
      vx += (sdx / sd) * push;
      vz += (sdz / sd) * push;
    }
  }

  for (const b of ctx.barrels) {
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

  return [vx, vz];
}

function computeLeadAim(
  ctx: EnemyAIContext,
  e: EnemyEntity,
  originY: number,
  projSpeed: number,
  leadFactor: number,
): { dx: number; dy: number; dz: number } {
  const rawDx = ctx.playerX - e.x;
  const rawDy = ctx.playerY + 1.12 - originY;
  const rawDz = ctx.playerZ - e.z;
  const dist = Math.max(0.1, Math.hypot(rawDx, rawDy, rawDz));
  const flightTime = Math.min(0.68, dist / Math.max(8, projSpeed)) * leadFactor;
  return {
    dx: rawDx + ctx.playerVx * flightTime,
    dy: rawDy + ctx.playerVy * flightTime * 0.4,
    dz: rawDz + ctx.playerVz * flightTime,
  };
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
  } else {
    e.attackMode = 'primary';
    e.stateTimer = 0.26;
  }
  e.rig.chargeOrb.visible = true;
}

function enterEnemyRecover(e: EnemyEntity): void {
  e.state = 'recover';
  e.stateTimer = e.type === 'pigcop' ? 0.32 : 0.24;
  e.attackCooldown =
    e.type === 'trooper'
      ? 1.15 + Math.random() * 0.45
      : e.type === 'pigcop'
        ? 1.05 + Math.random() * 0.4
        : 1.35 + Math.random() * 0.5;
  if (Math.random() < 0.45) {
    e.flankSide = e.flankSide === 1 ? -1 : 1;
  }
}

function fireEnemyAttack(ctx: EnemyAIContext, e: EnemyEntity, dmgMult: number): void {
  const distToPlayer = Math.hypot(ctx.playerX - e.x, ctx.playerZ - e.z);
  const crouchDrop = e.crouching ? 0.26 : 0;
  const originY =
    e.type === 'octabrain'
      ? e.y + e.rig.bodyGroup.position.y - 0.15
      : e.y + 1.38 - crouchDrop;
  const yaw = e.rig.root.rotation.y;
  const fwdX = Math.sin(yaw);
  const fwdZ = Math.cos(yaw);
  const sideX = Math.cos(yaw);
  const sideZ = -Math.sin(yaw);
  const sx = e.x + fwdX * 0.85 + sideX * (e.type === 'octabrain' ? 0 : 0.28);
  const sz = e.z + fwdZ * 0.85 + sideZ * (e.type === 'octabrain' ? 0 : 0.28);

  e.weaponRecoil = 1.0;

  if (e.type === 'pigcop') {
    if (e.attackMode === 'primary') {
      const speed = 52;
      const aim = computeLeadAim(ctx, e, originY, speed, 0.45);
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
          kind: 'buckshot',
          bouncesLeft: Math.random() < 0.42 ? 1 : 0,
          gravity: 1.8,
          homing: 0,
          whizzed: false,
          age: 0,
          damage: Math.max(2, Math.round(3.5 * dmgMult)),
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
      const aim = computeLeadAim(ctx, e, originY, speed, 0.72);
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
        kind: 'slug',
        bouncesLeft: 0,
        gravity,
        homing: 0,
        whizzed: false,
        age: 0,
        damage: Math.round(13 * dmgMult),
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
    const aim = computeLeadAim(ctx, e, originY, speed, 0.78);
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
      kind: 'laser_bolt',
      bouncesLeft: 0,
      gravity: 0,
      homing: 0,
      whizzed: false,
      age: 0,
      damage: Math.round(6 * dmgMult),
      life: 2.3,
    });

    _vecA.set(sx, originY, sz);
    _vecB.set(sx + _projDir.x * 8.5, originY + _projDir.y * 8.5, sz + _projDir.z * 8.5);
    ctx.spawnTracer(_vecA, _vecB, 0xf87171);
    return;
  }

  if (e.attackMode === 'primary') {
    const speed = 22;
    const aim = computeLeadAim(ctx, e, originY, speed, 0.55);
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
      kind: 'psi_ring',
      bouncesLeft: 0,
      gravity: 0,
      homing: 2.1,
      whizzed: false,
      age: 0,
      damage: Math.round(17 * dmgMult),
      life: 3.4,
    });
  } else {
    const speed = 37;
    const aim = computeLeadAim(ctx, e, originY, speed, 0.75);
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
      kind: 'bio_spike',
      bouncesLeft: 0,
      gravity: 0,
      homing: 0,
      whizzed: false,
      age: 0,
      damage: Math.round(9 * dmgMult),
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
      const fall = Math.min(1, e.deadTimer * 5.2);
      e.rig.root.rotation.y = Math.atan2(ctx.camera.position.x - e.x, ctx.camera.position.z - e.z);
      e.rig.bodyGroup.rotation.x = -fall * 0.35;
      e.rig.bodyGroup.rotation.z = fall * 0.16;
      e.rig.bodyGroup.scale.y = Math.max(0.22, 1 - fall * 0.78);
      e.rig.bodyGroup.scale.x = 1 + fall * 0.26;
      e.rig.bodyGroup.position.y = e.type === 'octabrain' ? 1.55 * (1 - fall) : 0;
      if (e.deadTimer > 4.2) {
        e.rig.root.visible = false;
      }
      continue;
    }

    if (e.state === 'frozen') {
      e.frozenTimer -= dt;
      e.rig.root.rotation.y = Math.atan2(ctx.camera.position.x - e.x, ctx.camera.position.z - e.z);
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

    e.dodgeCooldown = Math.max(0, e.dodgeCooldown - dt);
    e.memoryTimer = Math.max(0, e.memoryTimer - dt);
    e.weaponRecoil = THREE.MathUtils.damp(e.weaponRecoil, 0, 14, dt);
    e.flankTimer -= dt;
    if (e.flankTimer <= 0) {
      e.flankSide = e.flankSide === 1 ? -1 : 1;
      e.flankTimer = 1.6 + Math.random() * 2.1;
    }

    if (e.type === 'octabrain' && e.rig.tentacles) {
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

    const dx = ctx.playerX - e.x;
    const dz = ctx.playerZ - e.z;
    const distXZ = Math.hypot(dx, dz);
    const canSee =
      distXZ < 38 &&
      ctx.hasLineOfSight(
        e.x,
        e.y + 1.45,
        e.z,
        ctx.playerX,
        ctx.playerY + Math.max(0.7, ctx.playerEyeHeight * 0.85),
        ctx.playerZ,
      );

    if (canSee) {
      e.lastSeenX = ctx.playerX;
      e.lastSeenY = ctx.playerY;
      e.lastSeenZ = ctx.playerZ;
      e.memoryTimer = 7.5;
    }

    e.rig.root.rotation.y = Math.atan2(ctx.camera.position.x - e.x, ctx.camera.position.z - e.z);
    e.attackCooldown = Math.max(0, e.attackCooldown - dt * diff.enemyFireRateMult);

    if (e.state !== 'idle' && e.state !== 'evade' && e.dodgeCooldown <= 0) {
      const threat = findIncomingThreat(ctx, e);
      if (threat) {
        triggerEnemyEvade(ctx, e, threat.x, threat.z, true);
      } else if (canSee && e.state === 'chase' && isPlayerAimingAt(ctx, e) && Math.random() < dt * 2.8) {
        triggerEnemyEvade(ctx, e, ctx.playerX, ctx.playerZ, e.type === 'trooper');
      }
    }

    if (e.type === 'octabrain' && canSee && distXZ < 2.65 && Math.abs(ctx.playerY - e.y) < 2.5 && e.attackCooldown <= 0) {
      ctx.damagePlayer(Math.round(16 * diff.enemyDmgMult), e.x, e.z, 0.28);
      ctx.audio.playEnemyVocal('octabrain', 'alert');
      e.attackCooldown = 1.1;
      triggerEnemyEvade(ctx, e, ctx.playerX, ctx.playerZ, false);
    }

    if (e.state === 'idle') {
      e.crouching = false;
      if (canSee || distXZ < 13.5) {
        e.state = 'chase';
        e.lastSeenX = ctx.playerX;
        e.lastSeenY = ctx.playerY;
        e.lastSeenZ = ctx.playerZ;
        e.memoryTimer = 7.5;
        ctx.audio.playEnemyVocal(e.type, 'alert');
        alertNearbyEnemies(ctx, e, 15);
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
        if (canSee && e.attackCooldown <= 0.25 && distXZ < 30) {
          beginEnemyWindup(e, distXZ);
        } else {
          e.state = 'chase';
        }
      }
    } else if (e.state === 'chase') {
      e.crouching = false;
      const preferredMin = e.type === 'pigcop' ? 4.8 : e.type === 'octabrain' ? 7.5 : 8.5;
      const preferredMax = e.type === 'pigcop' ? 11.5 : e.type === 'octabrain' ? 15.5 : 17.5;

      let desiredVx = 0;
      let desiredVz = 0;

      if (canSee) {
        if (distXZ > preferredMax) {
          const sprintMult = e.type === 'pigcop' ? 1.28 : 1.12;
          [desiredVx, desiredVz] = steerAroundObstacles(
            ctx,
            e,
            ctx.playerX,
            ctx.playerZ,
            e.speed * sprintMult,
            0.32,
          );
        } else if (distXZ < preferredMin) {
          const backX = e.x - (dx / Math.max(0.1, distXZ)) * 4.5;
          const backZ = e.z - (dz / Math.max(0.1, distXZ)) * 4.5;
          [desiredVx, desiredVz] = steerAroundObstacles(ctx, e, backX, backZ, e.speed * 0.92, 0.55);
        } else {
          const inv = 1 / Math.max(0.01, distXZ);
          const strafeX = e.x + (-dz * inv * e.flankSide) * 5.0;
          const strafeZ = e.z + (dx * inv * e.flankSide) * 5.0;
          [desiredVx, desiredVz] = steerAroundObstacles(ctx, e, strafeX, strafeZ, e.speed * 0.88, 0);
        }

        if (
          e.type === 'trooper' &&
          e.dodgeCooldown <= 0 &&
          ctx.playerY > e.y + 1.6 &&
          distXZ < 18 &&
          Math.random() < dt * 1.4
        ) {
          e.vy = 9.2;
          e.jetpackTimer = 0.55;
          e.dodgeCooldown = 2.6;
          ctx.audio.playEnemyJetpack(distXZ);
        }

        if (e.type === 'octabrain') {
          e.targetHoverY = THREE.MathUtils.clamp(
            ctx.playerY + 2.15 + Math.sin(ctx.titleTime * 1.6 + e.id) * 0.85,
            1.6,
            5.6,
          );
        }

        if (e.attackCooldown <= 0 && distXZ < 32) {
          beginEnemyWindup(e, distXZ);
        }
      } else if (e.memoryTimer > 0) {
        const lkpDist = Math.hypot(e.lastSeenX - e.x, e.lastSeenZ - e.z);
        if (lkpDist > 1.35) {
          [desiredVx, desiredVz] = steerAroundObstacles(
            ctx,
            e,
            e.lastSeenX,
            e.lastSeenZ,
            e.speed * 1.15,
            0.12,
          );
        } else {
          e.flankTimer = Math.min(e.flankTimer, 0.5);
          [desiredVx, desiredVz] = steerAroundObstacles(
            ctx,
            e,
            ctx.playerX,
            ctx.playerZ,
            e.speed * 0.8,
            0.7,
          );
        }
      }

      e.vx = THREE.MathUtils.damp(e.vx, desiredVx, 8.5, dt);
      e.vz = THREE.MathUtils.damp(e.vz, desiredVz, 8.5, dt);
    } else if (e.state === 'windup') {
      if (e.type === 'pigcop') {
        e.crouching = true;
        e.vx = THREE.MathUtils.damp(e.vx, 0, 12, dt);
        e.vz = THREE.MathUtils.damp(e.vz, 0, 12, dt);
      } else {
        const inv = 1 / Math.max(0.01, distXZ);
        const strafeSpd = e.type === 'octabrain' ? e.speed * 0.72 : e.speed * 0.58;
        e.vx = THREE.MathUtils.damp(e.vx, -dz * inv * e.flankSide * strafeSpd, 7, dt);
        e.vz = THREE.MathUtils.damp(e.vz, dx * inv * e.flankSide * strafeSpd, 7, dt);
      }

      e.stateTimer -= dt;
      const pulse = 0.72 + Math.sin(ctx.titleTime * 38) * 0.32;
      e.rig.chargeOrb.scale.setScalar(pulse * (e.type === 'octabrain' ? 1.45 : 0.95));

      if (e.stateTimer <= 0) {
        e.rig.chargeOrb.visible = false;
        if (!canSee) {
          e.state = 'chase';
          e.attackCooldown = 0.35;
        } else if (e.type === 'trooper') {
          e.state = 'burst';
          e.burstLeft = 3;
          e.burstTimer = 0;
        } else if (e.type === 'octabrain' && e.attackMode === 'secondary') {
          e.state = 'burst';
          e.burstLeft = 2;
          e.burstTimer = 0;
        } else {
          fireEnemyAttack(ctx, e, diff.enemyDmgMult);
          enterEnemyRecover(e);
        }
      }
    } else if (e.state === 'burst') {
      const inv = 1 / Math.max(0.01, distXZ);
      const strafeSpd = e.type === 'trooper' ? e.speed * 0.65 : e.speed * 0.8;
      e.vx = THREE.MathUtils.damp(e.vx, -dz * inv * e.flankSide * strafeSpd, 8, dt);
      e.vz = THREE.MathUtils.damp(e.vz, dx * inv * e.flankSide * strafeSpd, 8, dt);

      e.burstTimer -= dt;
      if (e.burstTimer <= 0) {
        fireEnemyAttack(ctx, e, diff.enemyDmgMult);
        e.burstLeft--;
        if (e.burstLeft <= 0) {
          enterEnemyRecover(e);
        } else {
          e.burstTimer = e.type === 'trooper' ? 0.11 : 0.16;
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

    const nx = e.x + e.vx * dt;
    const nz = e.z + e.vz * dt;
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

    if (e.type === 'octabrain') {
      const hoverBob = Math.sin(ctx.titleTime * 4.2 + e.id) * 0.24;
      const desiredBodyY = e.targetHoverY - e.y + hoverBob;
      e.rig.bodyGroup.position.y = THREE.MathUtils.damp(e.rig.bodyGroup.position.y, desiredBodyY, 4.5, dt);
    } else {
      const fy = ctx.getFloorHeightAt(e.x, e.z, e.y);
      if (e.y > fy + 0.04 || e.vy > 0) {
        e.vy -= 20.5 * dt;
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

      if (horizSpeed > 0.5 && e.y <= fy + 0.15) {
        e.walkCycle += dt * (4.8 + horizSpeed * 1.35);
        strideBounce = Math.abs(Math.sin(e.walkCycle)) * 0.11;
        if (e.rig.spriteMesh) {
          e.rig.spriteMesh.scale.x = Math.sin(e.walkCycle) >= 0 ? 1 : -1;
        }
      } else if (e.rig.spriteMesh) {
        e.rig.spriteMesh.scale.x = 1;
      }

      const recoilPop = e.weaponRecoil * 0.06;
      e.rig.bodyGroup.scale.x = 1 + e.crouchAmount * 0.08 + recoilPop;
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
