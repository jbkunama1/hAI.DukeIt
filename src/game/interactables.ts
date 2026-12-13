import * as THREE from 'three';
import { PickupType, WEAPONS, WeaponId } from './types';
import { InteractivePropEntity, LevelData, SecretPanelEntity } from './level';
import { ProceduralTextureSet } from './textures';
import { RetroAudioEngine } from './audio';
import { CameraShakeSystem } from './cameraShake';
import { HazardZoneManager } from './hazardZones';
import { HeroQuipSystem } from './quips';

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
  doorUnlocked: boolean;
  doorOpenAmount: number;
  activeWeapon: WeaponId;
  activePipeBombsCount: number;
  ownedWeapons: Record<WeaponId, boolean>;
  ammo: Record<WeaponId, number>;
  interactPrompt: string | null;

  setHealth: (v: number) => void;
  setArmor: (v: number) => void;
  setHasBlueKey: (v: boolean) => void;
  setDoorUnlocked: (v: boolean) => void;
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
}

export function discoverSecret(ctx: InteractablesContext, sec: SecretPanelEntity): void {
  if (sec.discovered) return;
  sec.discovered = true;
  ctx.incrementSecretsFound();
  ctx.addScore(250);
  ctx.setPickupFlash(0.55);
  ctx.setSecretBanner(`A SECRET PLACE! · ${sec.name}`);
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

function interactWithProp(ctx: InteractablesContext, prop: InteractivePropEntity): void {
  if (prop.kind === 'light') {
    prop.toggleState = !prop.toggleState;
    if (prop.targetLight) {
      prop.targetLight.intensity = prop.toggleState ? (prop.baseIntensity ?? 15) : 0.7;
    }
    if (prop.indicatorMesh) {
      const mat = prop.indicatorMesh.material as THREE.MeshBasicMaterial;
      mat.color.setHex(prop.toggleState ? 0x4ade80 : 0xef4444);
    }
    ctx.audio.playWeaponSwitch();
    ctx.quips.triggerProp('light', { force: true });
    return;
  }

  if (prop.kind === 'cola') {
    if (prop.usesLeft <= 0) {
      ctx.audio.playEmptyClick();
      ctx.showToast('Cola machine is empty!');
      return;
    }
    prop.usesLeft--;
    if (ctx.health < ctx.maxHealth) {
      ctx.setHealth(Math.min(ctx.maxHealth, ctx.health + 5));
    }
    ctx.setPickupFlash(0.28);
    ctx.audio.playPickup(false);
    if (prop.usesLeft <= 0 && prop.indicatorMesh) {
      (prop.indicatorMesh.material as THREE.MeshBasicMaterial).color.setHex(0x334155);
    }
    ctx.quips.triggerProp('cola', { force: true });
    ctx.emitHud();
    return;
  }

  if (prop.kind === 'water') {
    if (prop.usesLeft <= 0) {
      ctx.audio.playEmptyClick();
      ctx.showToast('Water pipes ran dry!');
      return;
    }
    prop.usesLeft--;
    if (ctx.health < ctx.maxHealth) {
      ctx.setHealth(Math.min(ctx.maxHealth, ctx.health + 2));
    }
    ctx.setPickupFlash(0.2);
    ctx.audio.playPickup(false);
    ctx.spawnParticles(prop.pos.x, prop.pos.y + 0.15, prop.pos.z, 0x38bdf8, 8, 3.6);
    ctx.quips.triggerProp('water', { force: true });
    ctx.emitHud();
    return;
  }

  if (prop.kind === 'mirror') {
    ctx.audio.playPickup(false);
    ctx.quips.triggerProp('mirror', { force: true });
    return;
  }

  if (prop.kind === 'camera') {
    prop.toggleState = !prop.toggleState;
    ctx.audio.playWeaponSwitch();
    if (prop.indicatorMesh) {
      (prop.indicatorMesh.material as THREE.MeshBasicMaterial).color.setHex(
        prop.toggleState ? 0x38bdf8 : 0x22c55e,
      );
    }
    ctx.quips.triggerProp('camera', { force: true });
  }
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

  const distDoor = Math.hypot(
    ctx.playerX - ctx.level.doorPos.x,
    ctx.playerZ - ctx.level.doorPos.z,
  );
  if (distDoor < 4.0 && !ctx.doorUnlocked) {
    if (ctx.hasBlueKey) {
      unlockSecurityDoor(ctx);
    } else {
      ctx.audio.playEmptyClick();
      ctx.showToast(ctx.level.doorLockToast);
    }
    return;
  }

  const distNuke = Math.hypot(
    ctx.playerX - ctx.level.nukeSwitchPos.x,
    ctx.playerZ - ctx.level.nukeSwitchPos.z,
  );
  if (distNuke < 3.4 && ctx.doorUnlocked) {
    ctx.triggerSectorComplete();
    return;
  }

  for (const prop of ctx.level.interactiveProps) {
    const dist = Math.hypot(ctx.playerX - prop.pos.x, ctx.playerZ - prop.pos.z);
    if (dist < 3.4 && Math.abs(ctx.playerY + 1.1 - prop.pos.y) < 2.6) {
      interactWithProp(ctx, prop);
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
  const distDoor = Math.hypot(
    ctx.playerX - ctx.level.doorPos.x,
    ctx.playerZ - ctx.level.doorPos.z,
  );
  const distNuke = Math.hypot(
    ctx.playerX - ctx.level.nukeSwitchPos.x,
    ctx.playerZ - ctx.level.nukeSwitchPos.z,
  );

  let prompt: string | null = null;
  if (distDoor < 3.8 && !ctx.doorUnlocked) {
    prompt = ctx.hasBlueKey ? '[E] Unlock Exit Security Door' : ctx.level.doorPromptLocked;
  } else if (distNuke < 3.2 && ctx.doorUnlocked) {
    prompt = '[E] Smash NUKE Switch to Clear Sector';
  } else {
    for (const sec of ctx.level.secrets) {
      if (sec.opened) continue;
      const d = Math.hypot(ctx.playerX - sec.interactPos.x, ctx.playerZ - sec.interactPos.z);
      if (d < 3.6 && Math.abs(ctx.playerY + 1.1 - sec.interactPos.y) < 2.6) {
        prompt = sec.cluePrompt;
        break;
      }
    }
    if (!prompt) {
      for (const prop of ctx.level.interactiveProps) {
        const d = Math.hypot(ctx.playerX - prop.pos.x, ctx.playerZ - prop.pos.z);
        if (d < 3.4 && Math.abs(ctx.playerY + 1.1 - prop.pos.y) < 2.6) {
          if ((prop.kind === 'cola' || prop.kind === 'water') && prop.usesLeft <= 0) {
            prompt = prop.kind === 'cola' ? 'Cola Machine Empty' : 'Water Source Dry';
          } else {
            prompt = prop.prompt;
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
        msg = 'BLUE KEYCARD ACQUIRED! Head to the East Alley Exit!';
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
