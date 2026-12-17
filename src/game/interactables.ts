import * as THREE from 'three';
import { AABBCollider, PickupType, WEAPONS, WeaponId } from './types';
import { LevelData, SecretPanelEntity } from './level';
import { ProceduralTextureSet } from './textures';
import { RetroAudioEngine } from './audio';
import { CameraShakeSystem } from './cameraShake';
import { HazardZoneManager } from './hazardZones';
import { HeroQuipSystem } from './quips';

import type { InteractivePropKind } from './quips';
import type { DynamicNeonLightMapSystem } from './dynamicLightmap';
import { isPlayerNearPlatformControl, triggerPlatform } from './platforms';

export interface InteractivePropEntity {
  id: string;
  kind: InteractivePropKind;
  pos: THREE.Vector3;
  radius?: number;
  maxDeltaY?: number;
  cooldown: number;
  cooldownTimer: number;
  usesLeft: number;
  maxUses: number;
  toggleState: boolean;
  prompt: string;
  getPrompt?: (prop: InteractivePropEntity, ctx: InteractablesContext) => string | null;
  onUse: (prop: InteractivePropEntity, ctx: InteractablesContext) => void;
  onReset?: (prop: InteractivePropEntity, level: LevelData) => void;
  targetLight?: THREE.PointLight;
  baseIntensity?: number;
  indicatorMesh?: THREE.Mesh;
}

export function createLightSwitchProp(params: {
  id: string;
  pos: THREE.Vector3;
  prompt: string;
  targetLight: THREE.PointLight;
  baseIntensity: number;
  indicatorMesh: THREE.Mesh;
  initialOn?: boolean;
  onToggle?: (enabled: boolean, ctx: InteractablesContext) => void;
  onResetState?: (enabled: boolean, level: LevelData) => void;
  onToggleLightMap?: (enabled: boolean, lightMaps: DynamicNeonLightMapSystem) => void;
}): InteractivePropEntity {
  const startOn = params.initialOn ?? true;
  return {
    id: params.id,
    kind: 'light',
    pos: params.pos,
    cooldown: 0.25,
    cooldownTimer: 0,
    usesLeft: 999,
    maxUses: 999,
    toggleState: startOn,
    prompt: params.prompt,
    getPrompt: (prop) => `${params.prompt} (${prop.toggleState ? 'ON' : 'OFF'})`,
    targetLight: params.targetLight,
    baseIntensity: params.baseIntensity,
    indicatorMesh: params.indicatorMesh,
    onUse: (prop, ctx) => {
      prop.toggleState = !prop.toggleState;
      if (prop.targetLight) {
        prop.targetLight.intensity = prop.toggleState ? (prop.baseIntensity ?? 15) : (startOn ? 0.4 : 0);
      }
      if (params.onToggleLightMap) {
        params.onToggleLightMap(prop.toggleState, ctx.level.neonLightMaps);
        ctx.level.neonLightMaps.forceRedraw();
      }
      params.onToggle?.(prop.toggleState, ctx);
      if (prop.indicatorMesh) {
        (prop.indicatorMesh.material as THREE.MeshBasicMaterial).color.setHex(
          prop.toggleState ? 0x4ade80 : 0xef4444,
        );
      }
      ctx.audio.playWeaponSwitch();
      ctx.quips.triggerProp('light', { force: true });
    },
    onReset: (prop, level) => {
      prop.toggleState = startOn;
      if (prop.targetLight) {
        prop.targetLight.intensity = startOn ? (prop.baseIntensity ?? 15) : 0;
      }
      if (params.onToggleLightMap) {
        params.onToggleLightMap(startOn, level.neonLightMaps);
        level.neonLightMaps.forceRedraw();
      }
      params.onResetState?.(startOn, level);
      if (prop.indicatorMesh) {
        (prop.indicatorMesh.material as THREE.MeshBasicMaterial).color.setHex(
          startOn ? 0x4ade80 : 0xef4444,
        );
      }
    },
  };
}

export function createColaMachineProp(params: {
  id: string;
  pos: THREE.Vector3;
  prompt: string;
  maxUses?: number;
  healAmount?: number;
  indicatorMesh?: THREE.Mesh;
}): InteractivePropEntity {
  const maxUses = params.maxUses ?? 3;
  const healAmount = params.healAmount ?? 5;
  return {
    id: params.id,
    kind: 'cola',
    pos: params.pos,
    cooldown: 0.35,
    cooldownTimer: 0,
    usesLeft: maxUses,
    maxUses,
    toggleState: false,
    prompt: params.prompt,
    getPrompt: (prop) =>
      prop.usesLeft <= 0
        ? 'Cola Machine Empty [0/' + prop.maxUses + ']'
        : `${params.prompt} (${prop.usesLeft}/${prop.maxUses})`,
    indicatorMesh: params.indicatorMesh,
    onUse: (prop, ctx) => {
      if (prop.usesLeft <= 0) {
        ctx.audio.playEmptyClick();
        ctx.showToast('Cola machine is empty!');
        return;
      }
      prop.usesLeft--;
      if (ctx.health < ctx.maxHealth) {
        ctx.setHealth(Math.min(ctx.maxHealth, ctx.health + healAmount));
      }
      ctx.setPickupFlash(0.28);
      ctx.audio.playPickup(false);
      if (prop.usesLeft <= 0 && prop.indicatorMesh) {
        (prop.indicatorMesh.material as THREE.MeshBasicMaterial).color.setHex(0x334155);
      }
      ctx.quips.triggerProp('cola', { force: true });
      ctx.emitHud();
    },
    onReset: (prop) => {
      prop.usesLeft = prop.maxUses;
      prop.toggleState = false;
      if (prop.indicatorMesh) {
        (prop.indicatorMesh.material as THREE.MeshBasicMaterial).color.setHex(0x38bdf8);
      }
    },
  };
}

export function createCameraTerminalProp(params: {
  id: string;
  pos: THREE.Vector3;
  prompt: string;
  scanDuration?: number;
  indicatorMesh?: THREE.Mesh;
}): InteractivePropEntity {
  const scanDuration = params.scanDuration ?? 25;
  return {
    id: params.id,
    kind: 'camera',
    pos: params.pos,
    cooldown: 0.9,
    cooldownTimer: 0,
    usesLeft: 999,
    maxUses: 999,
    toggleState: false,
    prompt: params.prompt,
    getPrompt: (_prop, ctx) =>
      ctx.isCameraRadarActive()
        ? `${params.prompt} · Radar Active [TAB]`
        : params.prompt,
    indicatorMesh: params.indicatorMesh,
    onUse: (prop, ctx) => {
      prop.toggleState = true;
      ctx.activateCameraRadar(scanDuration);
      ctx.audio.playWeaponSwitch();
      if (prop.indicatorMesh) {
        (prop.indicatorMesh.material as THREE.MeshBasicMaterial).color.setHex(0x38bdf8);
      }
      ctx.quips.triggerProp('camera', { force: true });
    },
    onReset: (prop) => {
      prop.toggleState = false;
      if (prop.indicatorMesh) {
        (prop.indicatorMesh.material as THREE.MeshBasicMaterial).color.setHex(0x22c55e);
      }
    },
  };
}

export function createMirrorProp(params: {
  id: string;
  pos: THREE.Vector3;
  prompt: string;
}): InteractivePropEntity {
  return {
    id: params.id,
    kind: 'mirror',
    pos: params.pos,
    cooldown: 0.65,
    cooldownTimer: 0,
    usesLeft: 999,
    maxUses: 999,
    toggleState: false,
    prompt: params.prompt,
    onUse: (_prop, ctx) => {
      ctx.audio.playPickup(false);
      ctx.quips.triggerProp('mirror', { force: true });
    },
    onReset: (prop) => {
      prop.toggleState = false;
    },
  };
}

export function createWaterSourceProp(params: {
  id: string;
  pos: THREE.Vector3;
  prompt: string;
  emptyPrompt?: string;
  emptyToast?: string;
  maxUses?: number;
  healAmount?: number;
}): InteractivePropEntity {
  const maxUses = params.maxUses ?? 3;
  const healAmount = params.healAmount ?? 2;
  return {
    id: params.id,
    kind: 'water',
    pos: params.pos,
    cooldown: 0.35,
    cooldownTimer: 0,
    usesLeft: maxUses,
    maxUses,
    toggleState: false,
    prompt: params.prompt,
    getPrompt: (prop) =>
      prop.usesLeft <= 0
        ? (params.emptyPrompt ?? 'Water Source Dry')
        : `${params.prompt} (${prop.usesLeft}/${prop.maxUses})`,
    onUse: (prop, ctx) => {
      if (prop.usesLeft <= 0) {
        ctx.audio.playEmptyClick();
        ctx.showToast(params.emptyToast ?? 'Water pipes ran dry!');
        return;
      }
      prop.usesLeft--;
      if (ctx.health < ctx.maxHealth) {
        ctx.setHealth(Math.min(ctx.maxHealth, ctx.health + healAmount));
      }
      ctx.setPickupFlash(0.2);
      ctx.audio.playPickup(false);
      ctx.spawnParticles(prop.pos.x, prop.pos.y + 0.15, prop.pos.z, 0x38bdf8, 8, 3.6);
      ctx.quips.triggerProp('water', { force: true });
      ctx.emitHud();
    },
    onReset: (prop) => {
      prop.usesLeft = prop.maxUses;
      prop.toggleState = false;
    },
  };
}

export type DestructiblePropKind =
  | 'glass'
  | 'hydrant'
  | 'crate'
  | 'lamp'
  | 'target'
  | 'scoreboard'
  | 'flood_pylon';

export interface DestructiblePropEntity {
  id: string;
  kind: DestructiblePropKind;
  bounds: AABBCollider;
  collider?: AABBCollider;
  colliderBaseMinY?: number;
  colliderBaseMaxY?: number;
  meshes: THREE.Object3D[];
  hideMeshesOnDestroy: boolean;
  hp: number;
  maxHp: number;
  destroyed: boolean;
  centerX: number;
  centerY: number;
  centerZ: number;
  waterJetTimer: number;
  waterJetAccum: number;
  pointLight?: THREE.PointLight;
  baseLightIntensity?: number;
  lightMapChannelId?: string;
  emissiveMat?: THREE.MeshBasicMaterial;
  baseEmissiveColorHex?: number;
  onDestroy?: (prop: DestructiblePropEntity, ctx: InteractablesContext) => void;
  onReset?: (prop: DestructiblePropEntity) => void;
}

export function createDestructibleProp(params: {
  id: string;
  kind: DestructiblePropKind;
  bounds: AABBCollider;
  hp: number;
  meshes: THREE.Object3D[];
  hideMeshesOnDestroy?: boolean;
  collider?: AABBCollider;
  pointLight?: THREE.PointLight;
  baseLightIntensity?: number;
  lightMapChannelId?: string;
  emissiveMat?: THREE.MeshBasicMaterial;
  baseEmissiveColorHex?: number;
  onDestroy?: (prop: DestructiblePropEntity, ctx: InteractablesContext) => void;
  onReset?: (prop: DestructiblePropEntity) => void;
}): DestructiblePropEntity {
  const b = params.bounds;
  return {
    id: params.id,
    kind: params.kind,
    bounds: { ...b },
    collider: params.collider,
    colliderBaseMinY: params.collider ? params.collider.minY : undefined,
    colliderBaseMaxY: params.collider ? params.collider.maxY : undefined,
    meshes: params.meshes,
    hideMeshesOnDestroy: params.hideMeshesOnDestroy ?? true,
    hp: params.hp,
    maxHp: params.hp,
    destroyed: false,
    centerX: (b.minX + b.maxX) * 0.5,
    centerY: (b.minY + b.maxY) * 0.5,
    centerZ: (b.minZ + b.maxZ) * 0.5,
    waterJetTimer: 0,
    waterJetAccum: 0,
    pointLight: params.pointLight,
    baseLightIntensity: params.baseLightIntensity,
    lightMapChannelId: params.lightMapChannelId,
    emissiveMat: params.emissiveMat,
    baseEmissiveColorHex: params.baseEmissiveColorHex,
    onDestroy: params.onDestroy,
    onReset: params.onReset,
  };
}

export function resetDestructibleProps(level: LevelData): void {
  for (let i = 0; i < level.destructibles.length; i++) {
    const d = level.destructibles[i];
    d.hp = d.maxHp;
    d.destroyed = false;
    d.waterJetTimer = 0;
    d.waterJetAccum = 0;
    if (d.hideMeshesOnDestroy) {
      for (let m = 0; m < d.meshes.length; m++) {
        d.meshes[m].visible = true;
      }
    }
    if (d.collider && d.colliderBaseMinY !== undefined && d.colliderBaseMaxY !== undefined) {
      d.collider.minY = d.colliderBaseMinY;
      d.collider.maxY = d.colliderBaseMaxY;
    }
    if (d.emissiveMat && d.baseEmissiveColorHex !== undefined) {
      d.emissiveMat.color.setHex(d.baseEmissiveColorHex);
    }
    if (d.pointLight && d.baseLightIntensity !== undefined) {
      d.pointLight.intensity = d.baseLightIntensity;
    }
    if (d.lightMapChannelId) {
      level.neonLightMaps.setChannelEnabled(d.lightMapChannelId, true);
    }
    d.onReset?.(d);
  }
}

export interface BarrelEntity {
  id: number;
  mesh: THREE.Group;
  x: number;
  y: number;
  z: number;
  hp: number;
  alive: boolean;
  chainTimer: number;
}

export interface PickupEntity {
  id: number;
  type: PickupType;
  mesh: THREE.Group;
  x: number;
  baseY: number;
  z: number;
  collected: boolean;
}

export interface InteractablesContext {
  level: LevelData;
  textures: ProceduralTextureSet;
  audio: RetroAudioEngine;
  cameraShake: CameraShakeSystem;
  hazardZones: HazardZoneManager;
  quips: HeroQuipSystem;
  isSoftwareGl: boolean;
  barrels: BarrelEntity[];
  pickups: PickupEntity[];
  playerX: number;
  playerY: number;
  playerZ: number;
  health: number;
  maxHealth: number;
  armor: number;
  maxArmor: number;
  hasBlueKey: boolean;
  hasRedKey: boolean;
  doorUnlocked: boolean;
  redDoorUnlocked: boolean;
  doorOpenAmount: number;
  activeWeapon: WeaponId;
  activePipeBombsCount: number;
  ownedWeapons: Record<WeaponId, boolean>;
  ammo: Record<WeaponId, number>;
  interactPrompt: string | null;

  setHealth: (v: number) => void;
  setArmor: (v: number) => void;
  setHasBlueKey: (v: boolean) => void;
  setHasRedKey: (v: boolean) => void;
  setDoorUnlocked: (v: boolean) => void;
  setRedDoorUnlocked: (v: boolean) => void;
  setDoorOpenAmount: (v: number) => void;
  addScore: (delta: number) => void;
  incrementSecretsFound: () => void;
  incrementBarrelsBlown: () => void;
  setPickupFlash: (v: number) => void;
  setInteractPrompt: (v: string | null) => void;
  setSecretBanner: (msg: string) => void;
  selectWeapon: (id: WeaponId) => void;
  showToast: (msg: string) => void;
  emitHud: () => void;
  spawnParticles: (x: number, y: number, z: number, colorHex: number, count: number, speed: number) => void;
  triggerExplosion: (
    x: number,
    y: number,
    z: number,
    radius: number,
    maxDamage: number,
    fromPlayer?: boolean,
  ) => void;
  triggerSectorComplete: () => void;
  activateCameraRadar: (durationSeconds: number) => number;
  isCameraRadarActive: () => boolean;
  collectInventoryItem?: (
    type: 'item_medkit' | 'item_holo' | 'item_nightvision' | 'item_jetpack' | 'item_scuba',
  ) => string | null;
  isExitLockedByBoss?: () => boolean;
  bossDisplayName?: string;
  damageBossInArena?: (amount: number, x: number, y: number, z: number, reason: string) => void;
}

export function resolvePropPrompt(
  prop: InteractivePropEntity,
  ctx: InteractablesContext,
): string | null {
  if (prop.getPrompt) {
    return prop.getPrompt(prop, ctx);
  }
  return prop.prompt;
}

export function updateInteractables(ctx: InteractablesContext, dt: number): void {
  const props = ctx.level.interactiveProps;
  for (let i = 0; i < props.length; i++) {
    const prop = props[i];
    if (prop.cooldownTimer > 0) {
      prop.cooldownTimer = Math.max(0, prop.cooldownTimer - dt);
    }
  }

  const destructibles = ctx.level.destructibles;
  for (let i = 0; i < destructibles.length; i++) {
    const d = destructibles[i];
    if (d.destroyed && d.kind === 'hydrant' && d.waterJetTimer > 0) {
      d.waterJetTimer = Math.max(0, d.waterJetTimer - dt);
      d.waterJetAccum += dt;
      if (d.waterJetAccum >= 0.085) {
        d.waterJetAccum = 0;
        ctx.spawnParticles(d.centerX, d.centerY + 0.45, d.centerZ, 0x38bdf8, 4, 5.4);
        ctx.spawnParticles(d.centerX, d.centerY + 0.55, d.centerZ, 0xe0f2fe, 2, 4.2);
      }
    }
  }
}

function applyDestructibleBreak(
  ctx: InteractablesContext,
  prop: DestructiblePropEntity,
  hitX: number,
  hitY: number,
  hitZ: number,
): void {
  prop.destroyed = true;

  if (prop.hideMeshesOnDestroy) {
    for (let i = 0; i < prop.meshes.length; i++) {
      prop.meshes[i].visible = false;
    }
  }

  if (prop.collider) {
    prop.collider.minY = 99;
    prop.collider.maxY = 99;
  }

  if (prop.kind === 'glass') {
    ctx.audio.playGlassShatter();
    ctx.spawnParticles(hitX, hitY, hitZ, 0xbae6fd, 14, 7.2);
    ctx.spawnParticles(prop.centerX, prop.centerY, prop.centerZ, 0xffffff, 8, 5.6);
    ctx.cameraShake.addImpact(0.18);
  } else if (prop.kind === 'crate') {
    ctx.audio.playWoodBreak(true);
    ctx.spawnParticles(prop.centerX, prop.centerY, prop.centerZ, 0xb45309, 14, 6.8);
    ctx.spawnParticles(prop.centerX, prop.centerY + 0.2, prop.centerZ, 0xd97706, 8, 5.2);
    ctx.addScore(25);
    ctx.emitHud();
  } else if (prop.kind === 'hydrant') {
    prop.waterJetTimer = 10.5;
    prop.waterJetAccum = 0.09;
    ctx.audio.playHydrantBurst();
    ctx.spawnParticles(prop.centerX, prop.centerY + 0.5, prop.centerZ, 0x38bdf8, 16, 7.6);
    ctx.spawnParticles(prop.centerX, prop.centerY + 0.6, prop.centerZ, 0xe0f2fe, 10, 6.2);
  } else if (prop.kind === 'lamp') {
    ctx.audio.playGlassShatter();
    ctx.spawnParticles(prop.centerX, prop.centerY, prop.centerZ, 0xfef08a, 12, 6.5);
    ctx.spawnParticles(prop.centerX, prop.centerY, prop.centerZ, 0x38bdf8, 6, 4.8);
    if (prop.emissiveMat) {
      prop.emissiveMat.color.setHex(0x1f2937);
    }
    if (prop.pointLight) {
      prop.pointLight.intensity = 0;
    }
    if (prop.lightMapChannelId) {
      ctx.level.neonLightMaps.setChannelEnabled(prop.lightMapChannelId, false);
      ctx.level.neonLightMaps.forceRedraw();
    }
  } else if (prop.kind === 'target') {
    ctx.audio.playWoodBreak(true);
    ctx.spawnParticles(prop.centerX, prop.centerY, prop.centerZ, 0xfbbf24, 12, 6.5);
    ctx.spawnParticles(prop.centerX, prop.centerY, prop.centerZ, 0x4ade80, 8, 5.2);
    ctx.addScore(100);
    ctx.emitHud();
  } else if (prop.kind === 'scoreboard') {
    ctx.audio.playExplosion(0.8);
    ctx.spawnParticles(prop.centerX, prop.centerY, prop.centerZ, 0xef4444, 18, 8.5);
    ctx.spawnParticles(prop.centerX, prop.centerY, prop.centerZ, 0xfef08a, 14, 7.2);
    ctx.cameraShake.addImpact(0.65);
    ctx.addScore(250);
    ctx.emitHud();
  } else if (prop.kind === 'flood_pylon') {
    ctx.audio.playExplosion(0.75);
    ctx.spawnParticles(prop.centerX, prop.centerY + 1.0, prop.centerZ, 0x38bdf8, 20, 9.5);
    ctx.spawnParticles(prop.centerX, prop.centerY + 1.0, prop.centerZ, 0xfde047, 16, 8.0);
    ctx.cameraShake.addImpact(0.55);
    if (prop.emissiveMat) {
      prop.emissiveMat.color.setHex(0x1f2937);
    }
    if (prop.pointLight) {
      prop.pointLight.intensity = 0;
    }
    ctx.emitHud();
  }

  prop.onDestroy?.(prop, ctx);
}

export function damageDestructibleProp(
  ctx: InteractablesContext,
  prop: DestructiblePropEntity,
  amount: number,
  hitX = prop.centerX,
  hitY = prop.centerY,
  hitZ = prop.centerZ,
): boolean {
  if (prop.destroyed) return false;
  prop.hp -= amount;
  if (prop.hp <= 0) {
    applyDestructibleBreak(ctx, prop, hitX, hitY, hitZ);
    return true;
  }

  if (prop.kind === 'crate') {
    ctx.audio.playWoodBreak(false);
    ctx.spawnParticles(hitX, hitY, hitZ, 0xd97706, 5, 4.4);
  } else if (prop.kind === 'glass') {
    ctx.spawnParticles(hitX, hitY, hitZ, 0xbae6fd, 4, 4.0);
  }
  return false;
}

export function discoverSecret(ctx: InteractablesContext, sec: SecretPanelEntity): void {
  if (sec.discovered) return;
  sec.discovered = true;
  ctx.incrementSecretsFound();
  ctx.addScore(250);
  ctx.setPickupFlash(0.55);
  ctx.setSecretBanner(sec.name);
  ctx.audio.playSecretFound();
  ctx.quips.trigger('secret', { force: true });
  ctx.emitHud();
}

export function openSecretPanel(
  ctx: InteractablesContext,
  sec: SecretPanelEntity,
  shattered: boolean,
): void {
  if (sec.opened) return;
  sec.opened = true;
  sec.collider.minY = 99;
  sec.collider.maxY = 99;
  if (shattered) {
    sec.mesh.visible = false;
    sec.openProgress = 1;
    ctx.audio.playWallShatter();
    ctx.spawnParticles(
      sec.interactPos.x,
      sec.interactPos.y,
      sec.interactPos.z,
      sec.mode === 'vent' ? 0x67e8f9 : 0xb45309,
      18,
      8.5,
    );
    ctx.cameraShake.addImpact(0.65);
  } else {
    ctx.audio.playDoorSlide();
  }
  discoverSecret(ctx, sec);
}

export function damageSecretBarrier(
  ctx: InteractablesContext,
  sec: SecretPanelEntity,
  amount: number,
): void {
  if (sec.opened) return;
  sec.hp -= amount;
  if (sec.hp <= 0) {
    openSecretPanel(ctx, sec, true);
  } else {
    ctx.spawnParticles(sec.interactPos.x, sec.interactPos.y, sec.interactPos.z, 0xd97706, 8, 5);
    ctx.showToast('Masonry cracking! Hit it again or blast it!');
  }
}

export function unlockSecurityDoor(ctx: InteractablesContext): void {
  ctx.setDoorUnlocked(true);
  ctx.audio.playPickup(true);
  ctx.audio.playDoorSlide();
  const doorMat = ctx.level.doorMesh.material as THREE.MeshStandardMaterial;
  doorMat.map = ctx.textures.securityDoorOpen;
  doorMat.emissive.setHex(0x10b981);
  doorMat.needsUpdate = true;
  ctx.level.doorLight.color.setHex(0x10b981);
  ctx.level.doorCollider.minY = 99;
  ctx.level.doorCollider.maxY = 99;
  ctx.showToast('Security door unlocked! Hit the NUKE switch!');
  ctx.emitHud();
}

export function tryInteract(ctx: InteractablesContext): void {
  for (const sec of ctx.level.secrets) {
    if (sec.opened) continue;
    const dist = Math.hypot(ctx.playerX - sec.interactPos.x, ctx.playerZ - sec.interactPos.z);
    if (dist < 3.6 && Math.abs(ctx.playerY + 1.1 - sec.interactPos.y) < 2.6) {
      if (sec.mode === 'push') {
        openSecretPanel(ctx, sec, false);
        return;
      } else if (sec.mode === 'vent') {
        openSecretPanel(ctx, sec, true);
        return;
      } else {
        ctx.audio.playEmptyClick();
        ctx.showToast('Cracked brickwork! Shoot the barrel, RPG, Pipe Bomb, or Kick [F] it!');
        return;
      }
    }
  }

  const bossName = ctx.bossDisplayName ?? 'BIO-REACTOR OVERLORD';
  const distDoor = Math.hypot(
    ctx.playerX - ctx.level.doorPos.x,
    ctx.playerZ - ctx.level.doorPos.z,
  );
  if (distDoor < 4.0 && !ctx.doorUnlocked) {
    if (ctx.isExitLockedByBoss?.()) {
      ctx.audio.playEmptyClick();
      ctx.showToast(`DEFEAT ${bossName} FIRST!`);
      return;
    }
    const needRed = ctx.level.exitDoorKeyColor === 'red';
    const hasReqKey = needRed ? ctx.hasRedKey : ctx.hasBlueKey;
    if (hasReqKey) {
      unlockSecurityDoor(ctx);
    } else {
      ctx.audio.playEmptyClick();
      ctx.showToast(ctx.level.doorLockToast);
    }
    return;
  }

  if (ctx.level.keyDoors) {
    for (let i = 0; i < ctx.level.keyDoors.length; i++) {
      const kd = ctx.level.keyDoors[i];
      if (kd.unlocked) continue;
      const distKd = Math.hypot(ctx.playerX - kd.interactPos.x, ctx.playerZ - kd.interactPos.z);
      if (distKd < 4.0 && Math.abs(ctx.playerY + 1.1 - kd.interactPos.y) < 3.0) {
        const hasKey = kd.keyColor === 'red' ? ctx.hasRedKey : ctx.hasBlueKey;
        if (hasKey) {
          kd.unlocked = true;
          kd.collider.minY = 99;
          kd.collider.maxY = 99;
          const kMat = kd.mesh.material as THREE.MeshStandardMaterial;
          kMat.emissive.setHex(0x10b981);
          kMat.needsUpdate = true;
          if (kd.light) kd.light.color.setHex(0x10b981);
          if (kd.keyColor === 'red') ctx.setRedDoorUnlocked(true);
          ctx.audio.playPickup(true);
          ctx.audio.playDoorSlide();
          ctx.showToast(kd.unlockedToast);
          ctx.emitHud();
        } else {
          ctx.audio.playEmptyClick();
          ctx.showToast(kd.lockedToast);
        }
        return;
      }
    }
  }

  const distNuke = Math.hypot(
    ctx.playerX - ctx.level.nukeSwitchPos.x,
    ctx.playerZ - ctx.level.nukeSwitchPos.z,
  );
  if (distNuke < 3.4 && ctx.doorUnlocked) {
    if (ctx.isExitLockedByBoss?.()) {
      ctx.audio.playEmptyClick();
      ctx.showToast(`DEFEAT ${bossName} FIRST!`);
      return;
    }
    ctx.triggerSectorComplete();
    return;
  }

  const props = ctx.level.interactiveProps;
  for (let i = 0; i < props.length; i++) {
    const prop = props[i];
    const radius = prop.radius ?? 3.4;
    const maxDeltaY = prop.maxDeltaY ?? 2.6;
    const dist = Math.hypot(ctx.playerX - prop.pos.x, ctx.playerZ - prop.pos.z);
    if (dist < radius && Math.abs(ctx.playerY + 1.1 - prop.pos.y) < maxDeltaY) {
      if (prop.cooldownTimer > 0) return;
      prop.cooldownTimer = prop.cooldown;
      prop.onUse(prop, ctx);
      return;
    }
  }

  const plats = ctx.level.platforms;
  for (let i = 0; i < plats.length; i++) {
    const plat = plats[i];
    if (plat.trigger !== 'interact') continue;
    const near = isPlayerNearPlatformControl(ctx.playerX, ctx.playerY, ctx.playerZ, plat);
    if (near) {
      if (triggerPlatform(plat)) {
        ctx.audio.playWeaponSwitch();
        ctx.audio.playElevatorMove();
        ctx.emitHud();
      } else {
        ctx.audio.playEmptyClick();
      }
      return;
    }
  }
}

export function updateDoorAndSecrets(ctx: InteractablesContext, dt: number): void {
  if (ctx.doorUnlocked && ctx.doorOpenAmount < 1) {
    const next = Math.min(1, ctx.doorOpenAmount + dt * 1.4);
    ctx.setDoorOpenAmount(next);
    ctx.level.doorMesh.position.y = ctx.level.doorPos.baseY + next * 3.7;
  }

  if (ctx.level.keyDoors) {
    for (let i = 0; i < ctx.level.keyDoors.length; i++) {
      const kd = ctx.level.keyDoors[i];
      if (kd.unlocked && kd.openAmount < 1) {
        kd.openAmount = Math.min(1, kd.openAmount + dt * 1.4);
        kd.mesh.position.y = kd.baseY + kd.openAmount * kd.slideHeight;
      }
    }
  }

  for (const sec of ctx.level.secrets) {
    if (sec.opened && sec.mode === 'push' && sec.openProgress < 1) {
      sec.openProgress = Math.min(1, sec.openProgress + dt * 1.45);
      sec.mesh.position.y = sec.baseY + sec.openProgress * sec.slideHeight;
    }
    if (!sec.discovered) {
      const b = sec.triggerBounds;
      if (
        ctx.playerX >= b.minX &&
        ctx.playerX <= b.maxX &&
        ctx.playerY >= b.minY &&
        ctx.playerY <= b.maxY &&
        ctx.playerZ >= b.minZ &&
        ctx.playerZ <= b.maxZ
      ) {
        discoverSecret(ctx, sec);
      }
    }
  }
}

export function updateInteractPrompt(ctx: InteractablesContext): void {
  const bossName = ctx.bossDisplayName ?? 'BIO-REACTOR OVERLORD';
  const distDoor = Math.hypot(
    ctx.playerX - ctx.level.doorPos.x,
    ctx.playerZ - ctx.level.doorPos.z,
  );
  const distNuke = Math.hypot(
    ctx.playerX - ctx.level.nukeSwitchPos.x,
    ctx.playerZ - ctx.level.nukeSwitchPos.z,
  );

  let prompt: string | null = null;
  const needRedExit = ctx.level.exitDoorKeyColor === 'red';
  const hasExitKey = needRedExit ? ctx.hasRedKey : ctx.hasBlueKey;
  if (distDoor < 3.8 && !ctx.doorUnlocked) {
    prompt = ctx.isExitLockedByBoss?.()
      ? `Locked — Defeat ${bossName} First!`
      : hasExitKey
        ? '[E] Unlock Exit Security Door'
        : ctx.level.doorPromptLocked;
  } else if (distNuke < 3.2 && ctx.doorUnlocked) {
    prompt = ctx.isExitLockedByBoss?.()
      ? `NUKE Switch Sealed — Defeat ${bossName}!`
      : '[E] Smash NUKE Switch to Clear Sector';
  } else {
    if (ctx.level.keyDoors) {
      for (let i = 0; i < ctx.level.keyDoors.length; i++) {
        const kd = ctx.level.keyDoors[i];
        if (kd.unlocked) continue;
        const d = Math.hypot(ctx.playerX - kd.interactPos.x, ctx.playerZ - kd.interactPos.z);
        if (d < 3.8 && Math.abs(ctx.playerY + 1.1 - kd.interactPos.y) < 3.0) {
          const hasKey = kd.keyColor === 'red' ? ctx.hasRedKey : ctx.hasBlueKey;
          prompt = hasKey
            ? `[E] Unlock ${kd.label}`
            : `Locked (${kd.keyColor.toUpperCase()} KEYCARD REQUIRED) — ${kd.label}`;
          break;
        }
      }
    }
    if (!prompt) {
      for (const sec of ctx.level.secrets) {
        if (sec.opened) continue;
        const d = Math.hypot(ctx.playerX - sec.interactPos.x, ctx.playerZ - sec.interactPos.z);
        if (d < 3.6 && Math.abs(ctx.playerY + 1.1 - sec.interactPos.y) < 2.6) {
          prompt = sec.cluePrompt;
          break;
        }
      }
    }
    if (!prompt) {
      const props = ctx.level.interactiveProps;
      for (let i = 0; i < props.length; i++) {
        const prop = props[i];
        const radius = prop.radius ?? 3.4;
        const maxDeltaY = prop.maxDeltaY ?? 2.6;
        const d = Math.hypot(ctx.playerX - prop.pos.x, ctx.playerZ - prop.pos.z);
        if (d < radius && Math.abs(ctx.playerY + 1.1 - prop.pos.y) < maxDeltaY) {
          prompt = resolvePropPrompt(prop, ctx);
          if (prompt) break;
        }
      }
    }
    if (!prompt) {
      const plats = ctx.level.platforms;
      for (let i = 0; i < plats.length; i++) {
        const plat = plats[i];
        if (plat.trigger !== 'interact') continue;
        const near = isPlayerNearPlatformControl(ctx.playerX, ctx.playerY, ctx.playerZ, plat);
        if (near) {
          if (plat.state === 'idle_start') {
            prompt = near === 'onboard' ? `[E] ${plat.label} — Ride Up` : `[E] Call ${plat.label}`;
          } else if (plat.state === 'idle_end') {
            prompt = near === 'onboard' ? `[E] ${plat.label} — Ride Down` : `[E] Call ${plat.label}`;
          } else {
            prompt = `${plat.label} in Motion...`;
          }
          break;
        }
      }
    }
  }

  if (!prompt && ctx.activeWeapon === 'pipebomb' && ctx.activePipeBombsCount > 0) {
    prompt = `Pipe Bomb Armed (${ctx.activePipeBombsCount}) · Left-Click to DETONATE · [R] Throw Another`;
  }

  if (prompt !== ctx.interactPrompt) {
    ctx.setInteractPrompt(prompt);
    ctx.emitHud();
  }
}

export function updatePickups(ctx: InteractablesContext): void {
  for (const p of ctx.pickups) {
    if (p.collected) continue;
    const d = Math.hypot(ctx.playerX - p.x, ctx.playerZ - p.z);
    if (d < 1.38 && Math.abs(ctx.playerY - (p.baseY - 0.55)) < 1.8) {
      let taken = false;
      let msg = '';
      let quipShown = false;
      if (p.type === 'blue_key') {
        ctx.setHasBlueKey(true);
        ctx.addScore(300);
        taken = true;
        msg = 'BLUE KEYCARD ACQUIRED!';
        ctx.audio.playPickup(true);
      } else if (p.type === 'red_key') {
        ctx.setHasRedKey(true);
        ctx.addScore(300);
        taken = true;
        msg = 'RED KEYCARD ACQUIRED! Rooftop Boss Arena Gate Unlocked!';
        ctx.audio.playPickup(true);
      } else if (p.type === 'weapon_pipebomb') {
        const isNew = !ctx.ownedWeapons.pipebomb;
        if (isNew || ctx.ammo.pipebomb < WEAPONS.pipebomb.maxAmmo) {
          ctx.ownedWeapons.pipebomb = true;
          ctx.ammo.pipebomb = Math.min(WEAPONS.pipebomb.maxAmmo, ctx.ammo.pipebomb + 6);
          taken = true;
          ctx.addScore(200);
          msg = isNew ? 'WEAPON COLLECTED: PIPE BOMBS [5]! Click to throw & detonate!' : '+6 Pipe Bombs';
          ctx.audio.playPickup(true);
          if (isNew) {
            ctx.selectWeapon('pipebomb');
            quipShown = ctx.quips.trigger('pickup_weapon', { force: true }) !== null;
          }
        }
      } else if (p.type === 'weapon_freezer') {
        const isNew = !ctx.ownedWeapons.freezer;
        if (isNew || ctx.ammo.freezer < WEAPONS.freezer.maxAmmo) {
          ctx.ownedWeapons.freezer = true;
          ctx.ammo.freezer = Math.min(WEAPONS.freezer.maxAmmo, ctx.ammo.freezer + 35);
          taken = true;
          ctx.addScore(250);
          msg = isNew ? 'WEAPON COLLECTED: FREEZETHROWER [6]! Freeze & Kick [F] to shatter!' : '+35 Cryo Cells';
          ctx.audio.playPickup(true);
          if (isNew) {
            ctx.selectWeapon('freezer');
            quipShown = ctx.quips.trigger('pickup_weapon', { force: true }) !== null;
          }
        }
      } else if (p.type === 'weapon_devastator') {
        const isNew = !ctx.ownedWeapons.devastator;
        if (isNew || ctx.ammo.devastator < WEAPONS.devastator.maxAmmo) {
          ctx.ownedWeapons.devastator = true;
          ctx.ammo.devastator = Math.min(WEAPONS.devastator.maxAmmo, ctx.ammo.devastator + 44);
          taken = true;
          ctx.addScore(300);
          msg = isNew ? 'WEAPON COLLECTED: DUAL DEVASTATOR [7]! Unleash micro-rocket hell!' : '+44 Devastator Rockets';
          ctx.audio.playPickup(true);
          if (isNew) {
            ctx.selectWeapon('devastator');
            quipShown = ctx.quips.trigger('pickup_weapon', { force: true }) !== null;
          }
        }
      } else if (p.type === 'weapon_shrinker') {
        const isNew = !ctx.ownedWeapons.shrinker;
        if (isNew || ctx.ammo.shrinker < WEAPONS.shrinker.maxAmmo) {
          ctx.ownedWeapons.shrinker = true;
          ctx.ammo.shrinker = Math.min(WEAPONS.shrinker.maxAmmo, ctx.ammo.shrinker + 20);
          taken = true;
          ctx.addScore(300);
          msg = isNew ? 'WEAPON COLLECTED: MICROWAVE SHRINKER [8]! Shrink and stomp em!' : '+20 Shrinker Core Cells';
          ctx.audio.playPickup(true);
          if (isNew) {
            ctx.selectWeapon('shrinker');
            quipShown = ctx.quips.trigger('pickup_weapon', { force: true }) !== null;
          }
        }
      } else if (p.type === 'weapon_tripbomb') {
        const isNew = !ctx.ownedWeapons.tripbomb;
        if (isNew || ctx.ammo.tripbomb < WEAPONS.tripbomb.maxAmmo) {
          ctx.ownedWeapons.tripbomb = true;
          ctx.ammo.tripbomb = Math.min(WEAPONS.tripbomb.maxAmmo, ctx.ammo.tripbomb + 5);
          taken = true;
          ctx.addScore(300);
          msg = isNew ? 'WEAPON COLLECTED: LASER TRIPBOMBS [9]! Plant on walls!' : '+5 Laser Tripbombs';
          ctx.audio.playPickup(true);
          if (isNew) {
            ctx.selectWeapon('tripbomb');
            quipShown = ctx.quips.trigger('pickup_weapon', { force: true }) !== null;
          }
        }
      } else if (p.type === 'medkit' && ctx.health < ctx.maxHealth) {
        ctx.setHealth(Math.min(ctx.maxHealth, ctx.health + 25));
        taken = true;
        msg = '+25 Health (Portable Medkit)';
        ctx.audio.playPickup(false);
        quipShown = ctx.quips.trigger('pickup_health') !== null;
      } else if (p.type === 'atomic' && ctx.health < 150) {
        ctx.setHealth(Math.min(150, ctx.health + 40));
        taken = true;
        msg = 'ATOMIC HEALTH +40! Overcharged!';
        ctx.audio.playPickup(true);
        quipShown = ctx.quips.trigger('pickup_health') !== null;
      } else if (p.type === 'armor' && ctx.armor < ctx.maxArmor) {
        ctx.setArmor(Math.min(ctx.maxArmor, ctx.armor + 50));
        taken = true;
        msg = '+50 Ballistic Armor';
        ctx.audio.playPickup(false);
      } else if (p.type === 'shells' && ctx.ammo.shotgun < WEAPONS.shotgun.maxAmmo) {
        ctx.ammo.shotgun = Math.min(WEAPONS.shotgun.maxAmmo, ctx.ammo.shotgun + 10);
        taken = true;
        msg = '+10 Shotgun Shells';
        ctx.audio.playPickup(false);
      } else if (p.type === 'chaingun_ammo' && ctx.ammo.chaingun < WEAPONS.chaingun.maxAmmo) {
        ctx.ammo.chaingun = Math.min(WEAPONS.chaingun.maxAmmo, ctx.ammo.chaingun + 50);
        taken = true;
        msg = '+50 Ripper Rounds';
        ctx.audio.playPickup(false);
      } else if (p.type === 'rockets' && ctx.ammo.rpg < WEAPONS.rpg.maxAmmo) {
        ctx.ammo.rpg = Math.min(WEAPONS.rpg.maxAmmo, ctx.ammo.rpg + 5);
        taken = true;
        msg = '+5 RPG Warheads';
        ctx.audio.playPickup(false);
      } else if (p.type === 'pipebomb_ammo' && ctx.ammo.pipebomb < WEAPONS.pipebomb.maxAmmo) {
        ctx.ammo.pipebomb = Math.min(WEAPONS.pipebomb.maxAmmo, ctx.ammo.pipebomb + 4);
        taken = true;
        msg = '+4 Pipe Bombs';
        ctx.audio.playPickup(false);
      } else if (p.type === 'freezer_ammo' && ctx.ammo.freezer < WEAPONS.freezer.maxAmmo) {
        ctx.ammo.freezer = Math.min(WEAPONS.freezer.maxAmmo, ctx.ammo.freezer + 25);
        taken = true;
        msg = '+25 Freezethrower Cryo Cells';
        ctx.audio.playPickup(false);
      } else if (p.type === 'devastator_ammo' && ctx.ammo.devastator < WEAPONS.devastator.maxAmmo) {
        ctx.ammo.devastator = Math.min(WEAPONS.devastator.maxAmmo, ctx.ammo.devastator + 30);
        taken = true;
        msg = '+30 Devastator Micro-Rockets';
        ctx.audio.playPickup(false);
      } else if (p.type === 'shrinker_ammo' && ctx.ammo.shrinker < WEAPONS.shrinker.maxAmmo) {
        ctx.ammo.shrinker = Math.min(WEAPONS.shrinker.maxAmmo, ctx.ammo.shrinker + 15);
        taken = true;
        msg = '+15 Shrinker Core Cells';
        ctx.audio.playPickup(false);
      } else if (p.type === 'tripbomb_ammo' && ctx.ammo.tripbomb < WEAPONS.tripbomb.maxAmmo) {
        ctx.ammo.tripbomb = Math.min(WEAPONS.tripbomb.maxAmmo, ctx.ammo.tripbomb + 3);
        taken = true;
        msg = '+3 Laser Tripbombs';
        ctx.audio.playPickup(false);
      } else if (
        p.type === 'item_medkit' ||
        p.type === 'item_holo' ||
        p.type === 'item_nightvision' ||
        p.type === 'item_jetpack' ||
        p.type === 'item_scuba'
      ) {
        const resMsg = ctx.collectInventoryItem?.(p.type) ?? null;
        if (resMsg) {
          taken = true;
          msg = resMsg;
          ctx.audio.playPickup(p.type === 'item_holo' || p.type === 'item_jetpack' || p.type === 'item_scuba');
        }
      }

      if (taken) {
        p.collected = true;
        p.mesh.visible = false;
        ctx.setPickupFlash(0.45);
        if (!quipShown) {
          ctx.showToast(msg);
        }
        ctx.emitHud();
      }
    }
  }
}

export function damageBarrel(ctx: InteractablesContext, barrel: BarrelEntity, amount: number): void {
  if (!barrel.alive) return;
  barrel.hp -= amount;
  if (barrel.hp <= 0) {
    barrel.alive = false;
    barrel.mesh.visible = false;
    ctx.incrementBarrelsBlown();
    ctx.addScore(75);
    ctx.triggerExplosion(barrel.x, barrel.y + 0.6, barrel.z, 6.8, 135, true);
    ctx.hazardZones.spawnZone(
      {
        kind: 'barrel_fire',
        x: barrel.x,
        y: barrel.y,
        z: barrel.z,
        radius: 2.8,
        duration: 9.5,
      },
      !ctx.isSoftwareGl,
    );
  }
}

export function updateBarrels(ctx: InteractablesContext, dt: number): void {
  for (const b of ctx.barrels) {
    if (!b.alive) continue;
    if (b.chainTimer > 0) {
      b.chainTimer -= dt;
      if (b.chainTimer <= 0) {
        damageBarrel(ctx, b, 999);
      }
    }
  }
}
