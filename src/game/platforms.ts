import * as THREE from 'three';
import { AABBCollider, FloorZone } from './types';
import type { DestructiblePropEntity } from './interactables';

export type PlatformTriggerMode = 'interact' | 'switch' | 'zone' | 'interval';

export type PlatformState =
  | 'idle_start'
  | 'warning_to_end'
  | 'moving_to_end'
  | 'idle_end'
  | 'warning_to_start'
  | 'moving_to_start';

export interface PlatformCallSwitch {
  x: number;
  y: number;
  z: number;
  radius: number;
}

export interface MovingPlatformEntity {
  id: string;
  label: string;
  trigger: PlatformTriggerMode;
  state: PlatformState;
  startX: number;
  startY: number;
  startZ: number;
  endX: number;
  endY: number;
  endZ: number;
  x: number;
  y: number;
  z: number;
  prevX: number;
  prevY: number;
  prevZ: number;
  dx: number;
  dy: number;
  dz: number;
  vx: number;
  vy: number;
  vz: number;
  speed: number;
  waitDuration: number;
  waitTimer: number;
  warningDuration: number;
  warningTimer: number;
  halfW: number;
  halfD: number;
  thickness: number;
  deckCollider: AABBCollider;
  deckFloorZone: FloorZone;
  meshGroup: THREE.Group;
  extraColliders: AABBCollider[];
  extraFloorZones: FloorZone[];
  extraDestructibles: DestructiblePropEntity[];
  callSwitches: PlatformCallSwitch[];
  indicatorMats: THREE.MeshBasicMaterial[];
  beaconLights: THREE.PointLight[];
  headlightFront?: THREE.PointLight;
  headlightRear?: THREE.PointLight;
  isTrain?: boolean;
  bumperHalfW?: number;
  bumperHalfD?: number;
  bumperMinY?: number;
  bumperMaxY?: number;
}

export interface PlatformUpdateCallbacks {
  playerX: number;
  playerY: number;
  playerZ: number;
  playerGrounded: boolean;
  time: number;
  onStartMoving?: (plat: MovingPlatformEntity) => void;
  onStopMoving?: (plat: MovingPlatformEntity) => void;
  onEnterWarning?: (plat: MovingPlatformEntity) => void;
}

function applyDeltaToPlatformGeometry(
  plat: MovingPlatformEntity,
  dx: number,
  dy: number,
  dz: number,
): void {
  if (dx === 0 && dy === 0 && dz === 0) return;

  plat.meshGroup.position.x += dx;
  plat.meshGroup.position.y += dy;
  plat.meshGroup.position.z += dz;

  const dc = plat.deckCollider;
  dc.minX += dx;
  dc.maxX += dx;
  dc.minY += dy;
  dc.maxY += dy;
  dc.minZ += dz;
  dc.maxZ += dz;

  const df = plat.deckFloorZone;
  df.minX += dx;
  df.maxX += dx;
  df.minZ += dz;
  df.maxZ += dz;
  df.y += dy;

  for (let i = 0; i < plat.extraColliders.length; i++) {
    const c = plat.extraColliders[i];
    c.minX += dx;
    c.maxX += dx;
    c.minY += dy;
    c.maxY += dy;
    c.minZ += dz;
    c.maxZ += dz;
  }

  for (let i = 0; i < plat.extraFloorZones.length; i++) {
    const f = plat.extraFloorZones[i];
    f.minX += dx;
    f.maxX += dx;
    f.minZ += dz;
    f.maxZ += dz;
    f.y += dy;
  }

  for (let i = 0; i < plat.extraDestructibles.length; i++) {
    const d = plat.extraDestructibles[i];
    d.centerX += dx;
    d.centerY += dy;
    d.centerZ += dz;
  }
}

export function resetPlatforms(platforms: MovingPlatformEntity[]): void {
  for (let i = 0; i < platforms.length; i++) {
    const p = platforms[i];
    const dx = p.startX - p.x;
    const dy = p.startY - p.y;
    const dz = p.startZ - p.z;
    applyDeltaToPlatformGeometry(p, dx, dy, dz);
    p.x = p.startX;
    p.y = p.startY;
    p.z = p.startZ;
    p.prevX = p.startX;
    p.prevY = p.startY;
    p.prevZ = p.startZ;
    p.dx = 0;
    p.dy = 0;
    p.dz = 0;
    p.vx = 0;
    p.vy = 0;
    p.vz = 0;
    p.state = 'idle_start';
    p.waitTimer = p.trigger === 'interval' ? p.waitDuration * 0.65 : 0;
    p.warningTimer = 0;

    for (let m = 0; m < p.indicatorMats.length; m++) {
      p.indicatorMats[m].color.setHex(p.isTrain ? 0x22c55e : 0x38bdf8);
    }
    for (let l = 0; l < p.beaconLights.length; l++) {
      p.beaconLights[l].intensity = p.isTrain ? 1.5 : 4.0;
    }
    if (p.headlightFront) p.headlightFront.intensity = 6;
    if (p.headlightRear) p.headlightRear.intensity = 2;
  }
}

export function triggerPlatform(plat: MovingPlatformEntity): boolean {
  if (plat.state === 'idle_start') {
    if (plat.warningDuration > 0) {
      plat.state = 'warning_to_end';
      plat.warningTimer = plat.warningDuration;
    } else {
      plat.state = 'moving_to_end';
    }
    return true;
  }
  if (plat.state === 'idle_end') {
    if (plat.warningDuration > 0) {
      plat.state = 'warning_to_start';
      plat.warningTimer = plat.warningDuration;
    } else {
      plat.state = 'moving_to_start';
    }
    return true;
  }
  return false;
}

export function reversePlatform(plat: MovingPlatformEntity): void {
  if (plat.state === 'moving_to_end' || plat.state === 'warning_to_end') {
    plat.state = 'moving_to_start';
  } else if (plat.state === 'moving_to_start' || plat.state === 'warning_to_start') {
    plat.state = 'moving_to_end';
  }
}

export function isEntityOnPlatform(
  ex: number,
  ey: number,
  ez: number,
  plat: MovingPlatformEntity,
): boolean {
  const df = plat.deckFloorZone;
  if (
    ex >= df.minX - 0.16 &&
    ex <= df.maxX + 0.16 &&
    ez >= df.minZ - 0.16 &&
    ez <= df.maxZ + 0.16 &&
    Math.abs(ey - df.y) <= 0.24
  ) {
    return true;
  }
  for (let i = 0; i < plat.extraFloorZones.length; i++) {
    const f = plat.extraFloorZones[i];
    if (
      ex >= f.minX - 0.16 &&
      ex <= f.maxX + 0.16 &&
      ez >= f.minZ - 0.16 &&
      ez <= f.maxZ + 0.16 &&
      Math.abs(ey - f.y) <= 0.24
    ) {
      return true;
    }
  }
  return false;
}

export function isPlayerNearPlatformControl(
  px: number,
  py: number,
  pz: number,
  plat: MovingPlatformEntity,
): 'onboard' | 'switch' | null {
  if (isEntityOnPlatform(px, py, pz, plat)) {
    return 'onboard';
  }
  for (let i = 0; i < plat.callSwitches.length; i++) {
    const sw = plat.callSwitches[i];
    const d = Math.hypot(px - sw.x, pz - sw.z);
    if (d < sw.radius && Math.abs(py + 1.0 - sw.y) < 2.3) {
      return 'switch';
    }
  }
  return null;
}

export function updatePlatforms(
  platforms: MovingPlatformEntity[],
  dt: number,
  cb: PlatformUpdateCallbacks,
): void {
  for (let i = 0; i < platforms.length; i++) {
    const p = platforms[i];
    p.prevX = p.x;
    p.prevY = p.y;
    p.prevZ = p.z;
    p.dx = 0;
    p.dy = 0;
    p.dz = 0;
    p.vx = 0;
    p.vy = 0;
    p.vz = 0;

    if (p.state === 'idle_start') {
      if (p.trigger === 'interval') {
        p.waitTimer -= dt;
        if (p.waitTimer <= 0) {
          if (p.warningDuration > 0) {
            p.state = 'warning_to_end';
            p.warningTimer = p.warningDuration;
            cb.onEnterWarning?.(p);
          } else {
            p.state = 'moving_to_end';
            cb.onStartMoving?.(p);
          }
        }
      } else if (
        p.trigger === 'zone' &&
        cb.playerGrounded &&
        isEntityOnPlatform(cb.playerX, cb.playerY, cb.playerZ, p)
      ) {
        p.state = 'moving_to_end';
        cb.onStartMoving?.(p);
      }
    } else if (p.state === 'idle_end') {
      if (p.trigger === 'interval' || (p.trigger === 'zone' && p.waitDuration > 0)) {
        p.waitTimer -= dt;
        if (p.waitTimer <= 0) {
          if (p.warningDuration > 0) {
            p.state = 'warning_to_start';
            p.warningTimer = p.warningDuration;
            cb.onEnterWarning?.(p);
          } else {
            p.state = 'moving_to_start';
            cb.onStartMoving?.(p);
          }
        }
      }
    } else if (p.state === 'warning_to_end' || p.state === 'warning_to_start') {
      p.warningTimer -= dt;
      if (p.warningTimer <= 0) {
        p.state = p.state === 'warning_to_end' ? 'moving_to_end' : 'moving_to_start';
        cb.onStartMoving?.(p);
      }
    }

    if (p.state === 'moving_to_end' || p.state === 'moving_to_start') {
      const tx = p.state === 'moving_to_end' ? p.endX : p.startX;
      const ty = p.state === 'moving_to_end' ? p.endY : p.startY;
      const tz = p.state === 'moving_to_end' ? p.endZ : p.startZ;
      const rx = tx - p.x;
      const ry = ty - p.y;
      const rz = tz - p.z;
      const dist = Math.hypot(rx, ry, rz);
      const step = p.speed * dt;

      if (dist <= step || dist < 0.0005) {
        p.x = tx;
        p.y = ty;
        p.z = tz;
        p.state = p.state === 'moving_to_end' ? 'idle_end' : 'idle_start';
        p.waitTimer = p.waitDuration;
        cb.onStopMoving?.(p);
      } else {
        const inv = step / dist;
        p.x += rx * inv;
        p.y += ry * inv;
        p.z += rz * inv;
      }

      p.dx = p.x - p.prevX;
      p.dy = p.y - p.prevY;
      p.dz = p.z - p.prevZ;
      if (dt > 0.0001) {
        p.vx = p.dx / dt;
        p.vy = p.dy / dt;
        p.vz = p.dz / dt;
      }

      applyDeltaToPlatformGeometry(p, p.dx, p.dy, p.dz);
    }

    // Visual beacon / indicator feedback (zero allocations)
    const isWarning = p.state === 'warning_to_end' || p.state === 'warning_to_start';
    const isMoving = p.state === 'moving_to_end' || p.state === 'moving_to_start';
    const blinkOn = Math.sin(cb.time * (isWarning ? 18 : 8)) > 0;

    if (p.indicatorMats.length > 0) {
      const colHex = isWarning
        ? blinkOn
          ? 0xf59e0b
          : 0xef4444
        : isMoving
          ? 0xfacc15
          : 0x38bdf8;
      for (let m = 0; m < p.indicatorMats.length; m++) {
        p.indicatorMats[m].color.setHex(colHex);
      }
    }

    if (p.beaconLights.length > 0) {
      const lum = isWarning ? (blinkOn ? 14 : 1.5) : isMoving ? (blinkOn ? 9 : 2.5) : p.isTrain ? 1.5 : 4.0;
      for (let l = 0; l < p.beaconLights.length; l++) {
        p.beaconLights[l].intensity = lum;
      }
    }

    if (p.headlightFront && p.headlightRear) {
      if (p.state === 'moving_to_end' || p.state === 'warning_to_end') {
        p.headlightFront.intensity = 18;
        p.headlightRear.intensity = 2;
      } else if (p.state === 'moving_to_start' || p.state === 'warning_to_start') {
        p.headlightFront.intensity = 2;
        p.headlightRear.intensity = 18;
      } else {
        p.headlightFront.intensity = 7;
        p.headlightRear.intensity = 7;
      }
    }
  }
}
