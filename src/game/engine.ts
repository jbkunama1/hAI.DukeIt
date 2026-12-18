import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  AABBCollider,
  AutomapElevatorMarker,
  AutomapEnemyMarker,
  AutomapKeyDoorMarker,
  AutomapKeyMarker,
  AutomapRect,
  AutomapSnapshot,
  AutomapTrainMarker,
  AutomapWaterMarker,
  BossHudSnapshot,
  CampaignStatsSnapshot,
  CustomAudioSlot,
  DIFFICULTIES,
  Difficulty,
  EnemyType,
  GamePhase,
  HudSnapshot,
  PickupType,
  WEAPON_ORDER,
  WEAPONS,
  WeaponId,
} from './types';
import { RetroAudioEngine } from './audio';
import { createProceduralTextures, ProceduralTextureSet } from './textures';
import {
  createEnemyModel,
  createExplosiveBarrelModel,
  createHoloDecoyModel,
  createMultiplayerPlayerSprite,
  createPickupModel,
  createViewmodelRig,
  MultiplayerPlayerRig,
  updateMultiplayerPlayerSprite,
  ViewmodelRig,
} from './models';
import type { LevelData, SecretPanelEntity } from './level';
import { SECTORS } from './sectors';
import { DynamicNeonLightMapSystem } from './dynamicLightmap';
import { WeaponOverlayState } from '../components/RetroWeaponOverlay';
import { PlayerDamageVisualEvent } from '../components/BloodSplatterOverlay';
import { CameraShakeSystem } from './cameraShake';
import { HazardZoneManager } from './hazardZones';
import { WaterZoneManager } from './waterZones';
import { clampPitch, GameInputController } from './input';
import {
  cloneSettings,
  CrosshairStyle,
  DEFAULT_BINDINGS,
  DEFAULT_SETTINGS,
  GameSettings,
  loadSettings,
  saveSettings,
} from './settings';
import {
  alertNearbyEnemies,
  EnemyAIContext,
  EnemyEntity,
  getEnemyBaseStats,
  provokeEnemyInfight,
  triggerEnemyEvade,
  updateEnemiesAI,
  updateEnemySpriteView,
} from './enemyAI';
import {
  BarrelEntity,
  damageBarrel,
  damageDestructibleProp,
  damageSecretBarrier,
  DestructiblePropEntity,
  InteractablesContext,
  PickupEntity,
  resetDestructibleProps,
  tryInteract,
  unlockSecurityDoor,
  updateBarrels,
  updateDoorAndSecrets,
  updateInteractables,
  updateInteractPrompt,
  updatePickups,
} from './interactables';
import {
  createSharedProjectileAssets,
  disposeDynamicObject,
  disposeSharedProjectileAssets,
  PipeBombEntity,
  ProjectileEntity,
  SharedProjectileAssets,
  TripbombEntity,
} from './projectiles';
import { FREEZE_QUIPS, HeroQuipSystem, KILL_QUIPS, SECRET_QUIPS } from './quips';
import { InventorySystem } from './inventory';
import {
  isEntityOnPlatform,
  MovingPlatformEntity,
  PlatformUpdateCallbacks,
  resetPlatforms,
  reversePlatform,
  updatePlatforms,
} from './platforms';
import {
  loadGameFromSlot,
  saveGameToSlot,
  getSaveSlotSummaries,
  getUnlockedMaxSector,
  setUnlockedMaxSector,
  serializeGame,
  recordBestTime,
  getMostRecentSaveSlot,
} from './save';
import {
  FIXED_SIM_DT,
  PLAYER_CROUCH_EYE,
  PLAYER_CROUCH_HEIGHT,
  PLAYER_RADIUS,
  PLAYER_STAND_EYE,
  PLAYER_STAND_HEIGHT,
  getCeilingHeightAtShared,
  getFloorHeightAtShared,
  rayIntersectsAABBShared,
  resolveHorizontalCollisionShared,
} from '../../shared/physics';
import { getMultiplayerArena, SharedArenaConfig } from '../../shared/arenaGeometry';
import {
  CustomArenaPayload,
  NetLobbyPlayer,
  NetRoomPhase,
  NetRoomSettings,
} from '../../shared/protocol';
import {
  buildArenaPayloadFromLevelJson,
  buildRuntimeLevelFromJson,
  loadSavedCustomLevels,
} from './customLevels';
import { NetClient, NetConnectionStatus } from '../net/netClient';

export { KILL_QUIPS, FREEZE_QUIPS, SECRET_QUIPS };

interface ParticleItem {
  mesh: THREE.Mesh;
  active: boolean;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  gravity: number;
  baseScale: number;
}

interface TracerItem {
  line: THREE.Line;
  active: boolean;
  life: number;
}

interface ShockwaveItem {
  mesh: THREE.Mesh;
  active: boolean;
  life: number;
  maxLife: number;
  maxRadius: number;
}

interface DecalItem {
  mesh: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
  active: boolean;
  age: number;
  maxAge: number;
  startScale: number;
  targetScale: number;
  growDuration: number;
  baseOpacity: number;
}

// Pre-allocated scratch math helpers (zero GC inside animation loop)
const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _vecC = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _projDir = new THREE.Vector3();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const _tripbombBox: AABBCollider = { minX: 0, maxX: 0, minY: 0, maxY: 0, minZ: 0, maxZ: 0 };
const _decoyTarget = { active: false, x: 0, y: 0, z: 0 };
const _collPairOut: [number, number] = [0, 0];

function detectSoftwareWebGL(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createPlaceholderLevel(): LevelData {
  const levelGroup = new THREE.Group();
  const neonLightMaps = new DynamicNeonLightMapSystem();
  const dummyGeo = new THREE.BoxGeometry(0.1, 0.1, 0.1);
  const dummyMat = new THREE.MeshStandardMaterial();
  const doorMesh = new THREE.Mesh(dummyGeo, dummyMat);
  const nukeButtonMesh = new THREE.Mesh(dummyGeo, dummyMat);
  const doorLight = new THREE.PointLight(0x3b82f6, 0, 1);
  const marqueeLight = new THREE.PointLight(0xffaa33, 0, 1);
  return {
    levelGroup,
    colliders: [],
    floorZones: [],
    doorMesh,
    doorCollider: { minX: 0, maxX: 0, minY: 0, maxY: 0, minZ: 0, maxZ: 0 },
    doorLight,
    doorPos: { x: 0, z: 0, baseY: 0 },
    bounds: { minX: -28, maxX: 28, minZ: -36, maxZ: 22 },
    nukeSwitchPos: new THREE.Vector3(0, 0, -30),
    nukeButtonMesh,
    rotatingFans: [],
    marqueeLight,
    policeLights: [],
    neonLightMaps,
    secrets: [],
    interactiveProps: [],
    destructibles: [],
    platforms: [],
    waterZones: [],
    barrelSpawns: [],
    hazardSpawns: [],
    pickupSpawns: [],
    playerSpawn: { x: -19.5, y: 3.2, z: 5.5, yaw: -Math.PI * 0.45 },
    objectiveNeedKey: 'LOCATE BLUE ACCESS CARD',
    objectiveNeedDoor: 'UNLOCK EXIT DOOR',
    objectiveNeedNuke: 'HIT NUKE EXIT SWITCH',
    doorLockToast: 'Requires Blue Keycard!',
    doorPromptLocked: 'BLUE KEYCARD REQUIRED',
    titleCamOrbit: { centerX: 0, centerZ: -5, radiusX: 20, radiusZ: 18, baseY: 11 },
    titleCamTarget: { x: 0, y: 2, z: -5 },
    dispose: () => {
      dummyGeo.dispose();
      dummyMat.dispose();
      neonLightMaps.dispose();
    },
  };
}

export class NukeGameEngine {
  private container: HTMLElement;
  private onHudUpdate: (hud: HudSnapshot) => void;
  private onWeaponOverlay: ((state: WeaponOverlayState) => void) | null = null;
  private onPlayerDamage: ((event: PlayerDamageVisualEvent) => void) | null = null;
  private onWebglContextChange: ((lost: boolean) => void) | null = null;
  private chaingunSpinAngle = 0;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: ProceduralTextureSet;
  private audio: RetroAudioEngine;
  private quips: HeroQuipSystem;
  private level: LevelData;
  private loadedLevelMapIndex = -1;
  private sectorLoadToken = 0;
  private loadingSector = false;
  private viewmodel: ViewmodelRig;
  private dynamicGroup: THREE.Group;
  private hazardGroup: THREE.Group;
  private hazardZones: HazardZoneManager;
  private waterZones: WaterZoneManager;

  // Dynamic lights
  private muzzleLight: THREE.PointLight;
  private enemyMuzzleLight: THREE.PointLight;
  private enemyMuzzleLightLife = 0;
  private explosionLight: THREE.PointLight;
  private explosionLightLife = 0;
  private hemiLight!: THREE.HemisphereLight;
  private holoDecoyMesh: THREE.Group | null = null;

  // Shared realistic ballistic & player projectile geometries/materials (zero per-shot GPU alloc)
  private projAssets: SharedProjectileAssets;

  // Loop management
  private disposed = false;
  private frameId = 0;
  private lastTimestamp = 0;
  private titleTime = 0;
  private hudEmitAccum = 0;
  private simAccum = 0;

  // Multiplayer Netcode (Sprint 9A + 9B)
  private netClient: NetClient | null = null;
  private isMultiplayer = false;
  private netStatus: NetConnectionStatus = 'offline';
  private netError: string | null = null;
  private mpFireQueued = false;
  private mpPrevAlive = true;
  private mpPhase: NetRoomPhase = 'lobby';
  private mpIsHost = false;
  private mpHostId = '';
  private mpSettings: NetRoomSettings = {
    mode: 'deathmatch',
    arenaId: 'e1l1_dm',
    fragLimit: 15,
    timeLimitSec: 300,
    weaponRespawn: true,
    allowLateJoin: true,
    customArena: null,
  };
  private mpLobbyPlayers: NetLobbyPlayer[] = [];
  private mpStandings: NetLobbyPlayer[] = [];
  private mpMatchEndReason: 'fragLimit' | 'timeLimit' | 'coopVictory' | 'hostEnded' | null = null;
  private mpWinnerName: string | null = null;
  private mpKillFeed: Array<{
    id: number;
    attackerName: string;
    victimName: string;
    weapon: string;
    quip?: string;
    ts: number;
  }> = [];
  private mpChatMessages: Array<{
    id: number;
    senderName: string;
    text: string;
    system?: boolean;
    ts: number;
  }> = [];
  private mpNextUiEventId = 1;
  private mpChatOpen = false;
  private mpScoreboardOpen = false;
  private mpDamageArcs: Array<{ id: number; angleRad: number; alpha: number }> = [];
  private mpRespawnTimer = 0;
  private mpInvuln = false;
  private mpShrunk = false;
  private mpKickedReason: string | null = null;
  private mpActiveCustomArena: CustomArenaPayload | null = null;

  private remotePlayerGroup: THREE.Group;
  private remotePlayerMeshes = new Map<string, MultiplayerPlayerRig>();
  private remoteProjMeshes = new Map<number, THREE.Mesh>();
  private remotePickupMeshes = new Map<number, { mesh: THREE.Group; type: string }>();
  private remotePipeBombMeshes = new Map<number, THREE.Group>();
  private remoteTripbombMeshes = new Map<
    number,
    { group: THREE.Group; box: THREE.Mesh; beam: THREE.Mesh }
  >();
  private remoteCoopEnemyMeshes = new Map<number, ReturnType<typeof createEnemyModel>>();

  private remoteProjGeo: THREE.SphereGeometry | null = null;
  private remoteProjMat: THREE.MeshBasicMaterial | null = null;
  private remotePipeGeo: THREE.CylinderGeometry | null = null;
  private remotePipeMat: THREE.MeshStandardMaterial | null = null;
  private remoteTripBoxGeo: THREE.BoxGeometry | null = null;
  private remoteTripBoxMat: THREE.MeshStandardMaterial | null = null;
  private remoteTripBeamGeo: THREE.CylinderGeometry | null = null;
  private remoteTripBeamMat: THREE.MeshBasicMaterial | null = null;

  // Game state
  private phase: GamePhase = 'title';
  private difficulty: Difficulty = 'letsRock';
  private sectorIdx = 0; // 0-based into SECTORS
  private elapsedSeconds = 0;
  private hitstopTimer = 0;

  // Player state
  private playerX = -19.5;
  private playerY = 3.2;
  private playerZ = 5.5;
  private playerVx = 0;
  private playerVy = 0;
  private playerVz = 0;
  private playerYaw = -Math.PI * 0.45;
  private playerPitch = 0;
  private grounded = true;
  private health = 100;
  private maxHealth = 100;
  private armor = 50;
  private maxArmor = 100;
  private inventory = new InventorySystem();
  private jetpackActive = false;
  private underwater = false;
  private headSubmerged = false;
  private oxygen = 100;
  private drowningTickTimer = 0.35;
  private drowningQuipArmed = true;
  private underwaterBubbleTimer = 0;
  private perfFrameMsAvg = 0;
  private perfSampleCount = 0;
  private fpsSmoothed = 60;
  private crouchToggled = false;
  private crouchBlend = 0;
  private currentPlayerHeight = PLAYER_STAND_HEIGHT;
  private currentEyeHeight = PLAYER_STAND_EYE;
  private automapOpen = false;
  private hasBlueKey = false;
  private hasRedKey = false;
  private doorUnlocked = false;
  private redDoorUnlocked = false;
  private doorOpenAmount = 0;
  private bossPreTriggered = false;
  private scoreboardHazardTimer = 0;

  // Settings & Sprint 5B state
  private settings: GameSettings = loadSettings();
  private volume = 0.92;
  private mouseSensitivity = 1.0;
  private crosshairStyle: CrosshairStyle = 'classic';
  private phaseBeforeSubmenu: GamePhase = 'title';
  private phaseBeforeCredits: GamePhase = 'title';
  private pointerLockBlocked = false;
  private debugEnabled = false;
  private debugMenuOpen = false;
  private godMode = false;
  private damageTaken = 0;
  private deathCause: string | null = null;
  private deathQuip: string | null = null;
  private completionQuip: string | null = null;
  private completionQuipGrade: 'good' | 'bad' | null = null;
  private isNewBestTime = false;
  private bestTimeSeconds: number | null = null;
  private previousBestTimeSeconds: number | null = null;
  private sectorCompletionRecorded = false;
  private campaignStats: CampaignStatsSnapshot = {
    kills: 0,
    enemiesTotal: 0,
    secretsFound: 0,
    secretsTotal: 0,
    shotsFired: 0,
    shotsHit: 0,
    damageTaken: 0,
    barrelsBlown: 0,
    elapsedSeconds: 0,
    score: 0,
  };

  public saveGame(slotId: number | 'quick' | 'auto'): void {
    const playerState = {
      x: this.playerX,
      y: this.playerY,
      z: this.playerZ,
      yaw: this.playerYaw,
      pitch: this.playerPitch,
      health: this.health,
      maxHealth: this.maxHealth,
      armor: this.armor,
      maxArmor: this.maxArmor,
      jetpackFuel: this.inventory.jetpackFuel,
      activeWeapon: this.activeWeapon,
      ownedWeapons: { ...this.ownedWeapons },
      ammo: { ...this.ammo },
      inventoryItems: this.inventory.itemsSnapshot,
      hasBlueKey: this.hasBlueKey,
      hasRedKey: this.hasRedKey,
      doorUnlocked: this.doorUnlocked,
      redDoorUnlocked: this.redDoorUnlocked,
      score: this.score,
      kills: this.kills,
      shotsFired: this.shotsFired,
      shotsHit: this.shotsHit,
      barrelsBlown: this.barrelsBlown,
      secretsFound: this.secretsFound,
      elapsedSeconds: this.elapsedSeconds,
    };

    const unlockedKeyDoorIds = this.level.keyDoors
      ? this.level.keyDoors.filter((kd) => kd.unlocked).map((kd) => kd.id)
      : undefined;

    const payload = serializeGame(
      this.sectorIdx,
      this.difficulty,
      playerState,
      this.enemies,
      this.barrels,
      [],
      this.level.platforms,
      this.level.secrets.filter((s) => s.discovered).map((s) => s.name),
      this.doorOpenAmount,
      unlockedKeyDoorIds,
    );

    const ok = saveGameToSlot(slotId, payload);
    if (ok) {
      const slotName =
        slotId === 'quick' ? 'Quicksave' : slotId === 'auto' ? 'Autosave' : `Slot ${slotId}`;
      this.showToast(`${slotName} saved successfully!`);
      this.audio.playNukeSwitch();
      this.quips.trigger('save');
      setUnlockedMaxSector(this.sectorIdx);
      this.emitHud();
    } else {
      this.showToast('Failed to save game.');
    }
  }

  public loadGame(slotId: number | 'quick' | 'auto'): void {
    void this.loadGameAsync(slotId);
  }

  private async loadGameAsync(slotId: number | 'quick' | 'auto'): Promise<void> {
    const data = loadGameFromSlot(slotId);
    if (!data) {
      this.showToast('Save file not found or corrupted.');
      this.audio.playEmptyClick();
      return;
    }

    try {
      const targetIdx = THREE.MathUtils.clamp(data.sectorIndex, 0, SECTORS.length - 1);
      const ok = await this.ensureLevelForSector(targetIdx);
      if (!ok || this.disposed) return;

      this.sectorIdx = targetIdx;
      this.difficulty = data.difficulty;
      this.loadSectorSync(this.sectorIdx);

      this.playerX = data.player.x;
      this.playerY = data.player.y;
      this.playerZ = data.player.z;
      this.playerYaw = data.player.yaw;
      this.playerPitch = data.player.pitch;
      this.health = data.player.health;
      this.maxHealth = data.player.maxHealth;
      this.armor = data.player.armor;
      this.maxArmor = data.player.maxArmor;
      this.activeWeapon = data.player.activeWeapon;
      this.ownedWeapons = { ...data.player.ownedWeapons };
      this.ammo = { ...data.player.ammo };
      this.hasBlueKey = data.player.hasBlueKey;
      this.hasRedKey = data.player.hasRedKey ?? false;
      this.doorUnlocked = data.player.doorUnlocked;
      this.redDoorUnlocked = data.player.redDoorUnlocked ?? false;
      this.doorOpenAmount = data.world.doorOpenAmount;
      if (this.doorUnlocked) {
        this.level.doorCollider.minY = 99;
        this.level.doorCollider.maxY = 99;
        this.level.doorMesh.position.y = this.level.doorPos.baseY + this.doorOpenAmount * 3.7;
        const dMat = this.level.doorMesh.material as THREE.MeshStandardMaterial;
        dMat.map = this.textures.securityDoorOpen;
        dMat.emissive.setHex(0x10b981);
        dMat.needsUpdate = true;
        this.level.doorLight.color.setHex(0x10b981);
      }
      if (this.level.keyDoors && data.world.unlockedKeyDoorIds) {
        for (const kd of this.level.keyDoors) {
          if (data.world.unlockedKeyDoorIds.includes(kd.id)) {
            kd.unlocked = true;
            kd.openAmount = 1;
            kd.mesh.position.y = kd.baseY + kd.slideHeight;
            kd.collider.minY = 99;
            kd.collider.maxY = 99;
            const kMat = kd.mesh.material as THREE.MeshStandardMaterial;
            kMat.emissive.setHex(0x10b981);
            kMat.needsUpdate = true;
            if (kd.light) kd.light.color.setHex(0x10b981);
          }
        }
      }
      this.score = data.player.score;
      this.kills = data.player.kills;
      this.shotsFired = data.player.shotsFired;
      this.shotsHit = data.player.shotsHit;
      this.barrelsBlown = data.player.barrelsBlown;
      this.secretsFound = data.player.secretsFound;
      this.elapsedSeconds = data.player.elapsedSeconds;

      this.inventory.restoreFromSnapshot(data.player.inventoryItems);
      this.inventory.jetpackFuel = data.player.jetpackFuel;

      for (const se of data.world.enemies) {
        const target = this.enemies.find((e) => e.id === se.id);
        if (target) {
          target.x = se.x;
          target.y = se.y;
          target.z = se.z;
          target.vx = se.vx;
          target.vy = se.vy;
          target.vz = se.vz;
          target.hp = se.hp;
          target.state = se.state as EnemyEntity['state'];
          if (se.hp <= 0 || se.state === 'dead') {
            target.state = 'dead';
            target.rig.root.visible = false;
          }
        }
      }

      if (data.world.barrels && data.world.barrels.length > 0) {
        for (const sb of data.world.barrels) {
          const barrel = this.barrels.find((b) => b.id === sb.id);
          if (barrel) {
            barrel.alive = sb.alive;
            barrel.hp = sb.hp;
            if (!sb.alive) {
              barrel.mesh.visible = false;
            }
          }
        }
      }

      if (data.world.discoveredSecrets && data.world.discoveredSecrets.length > 0) {
        const foundNames = new Set(data.world.discoveredSecrets);
        for (const sec of this.level.secrets) {
          if (foundNames.has(sec.name)) {
            sec.discovered = true;
            sec.opened = true;
            sec.openProgress = 1;
            sec.collider.minY = 99;
            sec.collider.maxY = 99;
            if (sec.mode === 'push') {
              sec.mesh.position.y = sec.baseY + sec.slideHeight;
            } else {
              sec.mesh.visible = false;
            }
          }
        }
      }

      this.phase = 'playing';
      this.automapOpen = false;
      this.deathCause = null;
      this.deathQuip = null;
      this.audio.startMusic(true);
      this.requestPointerLockSafe();
      this.audio.playNukeSwitch();
      this.quips.trigger('load');
      const slotName =
        slotId === 'quick' ? 'Quicksave' : slotId === 'auto' ? 'Autosave' : `Slot ${slotId}`;
      this.showToast(`${slotName} loaded successfully.`);
      this.emitHud();
      this.emitWeaponOverlay(0, 0);
    } catch (err) {
      console.error('Error loading save:', err);
      this.showToast('Error loading save game file.');
    }
  }

  public loadLastSave(): void {
    const recent = getMostRecentSaveSlot();
    if (!recent) {
      this.showToast('No saved checkpoint found.');
      this.audio.playEmptyClick();
      return;
    }
    this.loadGame(recent.slotId);
  }

  public quickSave(): void {
    if (this.phase !== 'playing') return;
    this.saveGame('quick');
  }

  public quickLoad(): void {
    if (this.phase !== 'playing' && this.phase !== 'paused' && this.phase !== 'gameover') return;
    this.loadGame('quick');
  }

  private applySettingsToEngine(): void {
    const s = this.settings;
    this.volume = s.audio.masterVolume;
    this.mouseSensitivity = s.controls.mouseSensitivity;
    this.crosshairStyle = s.controls.crosshairStyle;

    this.audio.applyAudioSettings(
      s.audio.masterVolume,
      s.audio.musicVolume,
      s.audio.sfxVolume,
      s.audio.voiceEnabled,
    );
    this.input.setBindings(s.controls.bindings);
    this.input.setMouseOptions(s.controls.mouseSensitivity, s.controls.invertY);

    if (this.camera && this.scene) {
      const distNorm = THREE.MathUtils.clamp(s.graphics.viewDistance / 120, 0.42, 1.5);
      this.camera.far = Math.max(210, s.graphics.viewDistance + 95);
      this.camera.updateProjectionMatrix();
      if (this.scene.fog instanceof THREE.FogExp2) {
        this.scene.fog.density = 0.0086 / distNorm;
      }
    }
    this.level?.neonLightMaps.setQuality(s.graphics.lightmapQuality);
  }

  public updateSettings(next: GameSettings): void {
    this.settings = cloneSettings(next);
    saveSettings(this.settings);
    this.applySettingsToEngine();
    this.emitHud();
  }

  public resetSettings(): void {
    this.updateSettings(cloneSettings(DEFAULT_SETTINGS));
  }

  public resetKeyBindings(): void {
    const next = cloneSettings(this.settings);
    next.controls.bindings = { ...DEFAULT_BINDINGS };
    this.updateSettings(next);
  }

  public previewAudioSetting(kind: 'sfx' | 'music' | 'voice'): void {
    this.audio.playSettingsPreview(kind);
  }

  public playTallyTick(final = false): void {
    this.audio.playTallyTick(final);
  }

  public setRebindCaptureActive(active: boolean): void {
    this.input.setRebindCaptureActive(active);
  }

  public setVolume(v: number): void {
    const next = cloneSettings(this.settings);
    next.audio.masterVolume = THREE.MathUtils.clamp(v, 0, 1);
    this.updateSettings(next);
  }

  public setMouseSensitivity(s: number): void {
    const next = cloneSettings(this.settings);
    next.controls.mouseSensitivity = THREE.MathUtils.clamp(s, 0.2, 3.0);
    this.updateSettings(next);
  }

  public setCrosshairStyle(style: CrosshairStyle): void {
    const next = cloneSettings(this.settings);
    next.controls.crosshairStyle = style;
    this.updateSettings(next);
  }

  public cycleCrosshairStyle(): void {
    const order: CrosshairStyle[] = ['classic', 'dot', 'cross', 'circle', 'minimal'];
    const idx = order.indexOf(this.crosshairStyle);
    const nextStyle = order[(idx + 1) % order.length];
    this.setCrosshairStyle(nextStyle);
  }

  public openSaveLoadMenu(): void {
    if (this.phase === 'title' || this.phase === 'paused') {
      this.phaseBeforeSubmenu = this.phase;
    }
    this.phase = 'save_load';
    if (document.pointerLockElement) {
      document.exitPointerLock?.();
    }
    this.emitHud();
  }

  public openSettingsMenu(): void {
    if (this.phase === 'title' || this.phase === 'paused') {
      this.phaseBeforeSubmenu = this.phase;
    }
    this.phase = 'settings';
    if (document.pointerLockElement) {
      document.exitPointerLock?.();
    }
    this.emitHud();
  }

  public openCredits(): void {
    if (this.phase !== 'credits') {
      this.phaseBeforeCredits = this.phase === 'victory' ? 'victory' : 'title';
    }
    this.phase = 'credits';
    this.audio.unlock();
    this.audio.startMusic(false);
    if (document.pointerLockElement) {
      document.exitPointerLock?.();
    }
    this.emitHud();
  }

  public closeCredits(): void {
    this.phase = this.phaseBeforeCredits === 'victory' ? 'victory' : 'title';
    if (this.phase === 'title') {
      this.audio.stopMusic();
    }
    this.emitHud();
  }

  public toggleDebugMenu(): void {
    if (!this.debugEnabled) return;
    this.debugMenuOpen = !this.debugMenuOpen;
    if (this.debugMenuOpen) {
      this.input.clearMovementAndMouse();
      if (document.pointerLockElement) {
        document.exitPointerLock?.();
      }
    }
    this.emitHud();
  }

  public closeDebugMenu(): void {
    if (!this.debugMenuOpen) return;
    this.debugMenuOpen = false;
    this.emitHud();
  }

  public toggleGodMode(): void {
    if (!this.debugEnabled) return;
    this.godMode = !this.godMode;
    this.showToast(this.godMode ? 'DEBUG: GODMODE ON' : 'DEBUG: GODMODE OFF');
    this.emitHud();
  }

  public giveAllWeaponsAndAmmo(): void {
    if (!this.debugEnabled) return;
    for (const wid of WEAPON_ORDER) {
      this.ownedWeapons[wid] = true;
      this.ammo[wid] = WEAPONS[wid].maxAmmo;
    }
    this.audio.playPickup(true);
    this.showToast('DEBUG: ALL WEAPONS & MAX AMMO GRANTED');
    this.emitHud();
  }

  public restoreFullSupplies(): void {
    if (!this.debugEnabled) return;
    this.health = 200;
    this.maxHealth = 100;
    this.armor = 100;
    this.hasBlueKey = true;
    this.hasRedKey = true;
    this.inventory.collectMedkitReserve(100);
    this.inventory.collectHoloDecoy(5);
    this.inventory.collectNightVisionBattery(100);
    this.inventory.collectJetpackFuel(100);
    this.inventory.collectScuba(100);
    this.audio.playPickup(true);
    this.showToast('DEBUG: FULL HEALTH, ARMOR, ITEMS & BLUE/RED KEYS');
    this.emitHud();
  }

  public killAllEnemiesDebug(): void {
    if (!this.debugEnabled) return;
    for (const enemy of this.enemies) {
      if (enemy.state !== 'dead') {
        this.damageEnemy(enemy, 99999, 0, 0, false);
      }
    }
    this.showToast('DEBUG: ALL HOSTILES ELIMINATED');
    this.emitHud();
  }

  public unlockExitDoorDebug(): void {
    if (!this.debugEnabled) return;
    this.hasBlueKey = true;
    this.hasRedKey = true;
    if (!this.doorUnlocked) {
      unlockSecurityDoor(this.getInteractablesContext());
    }
    this.showToast('DEBUG: EXIT SECURITY DOOR UNLOCKED');
    this.emitHud();
  }

  public debugJumpToSector(sectorIndex: number): void {
    if (!this.debugEnabled) return;
    this.debugMenuOpen = false;
    this.startNewMission(sectorIndex);
  }

  public debugTriggerSectorClear(): void {
    if (!this.debugEnabled) return;
    this.debugMenuOpen = false;
    this.triggerSectorComplete();
  }

  // Arsenal & Combat feel
  private activeWeapon: WeaponId = 'pistol';
  private ownedWeapons: Record<WeaponId, boolean> = {
    pistol: true,
    shotgun: true,
    chaingun: true,
    rpg: true,
    pipebomb: false,
    freezer: false,
    devastator: false,
    shrinker: false,
    tripbomb: false,
  };
  private ammo: Record<WeaponId, number> = {
    pistol: 999,
    shotgun: 16,
    chaingun: 80,
    rpg: 6,
    pipebomb: 0,
    freezer: 0,
    devastator: 0,
    shrinker: 0,
    tripbomb: 0,
  };
  private tripbombs: TripbombEntity[] = [];
  private fireCooldown = 0;
  private weaponRecoil = 0;
  private weaponSwapOffset = 0;
  private shotgunPumpTimer = 0;
  private chaingunSpinSpeed = 0;
  private detonatorPressTimer = 0;
  private devastatorSide: -1 | 1 = 1;
  private devastatorRecoilL = 0;
  private devastatorRecoilR = 0;
  private muzzleFlashTimer = 0;
  private bootKickTimer = 0;
  private bootCooldown = 0;
  private walkBobPhase = 0;
  private lastStepPhase = 0;
  private headBobAmount = 0;
  private headBobX = 0;
  private headBobY = 0;
  private headBobRoll = 0;
  private cameraLandDip = 0;
  private stepImpactPulse = 0;
  private weaponHeadBobX = 0;
  private weaponHeadBobY = 0;
  private weaponBobTilt = 0;
  private weaponBobZoom = 1;
  private wasGrounded = true;
  private weaponMoveBlend = 0;
  private weaponStrafeTilt = 0;
  private weaponForwardShift = 0;
  private weaponAirOffset = 0;
  private weaponLandDip = 0;
  private weaponLookSwayX = 0;
  private weaponLookSwayY = 0;
  private pendingLookDeltaX = 0;
  private pendingLookDeltaY = 0;
  private cameraShake = new CameraShakeSystem();
  private currentFov = 76;

  // Score & stats
  private score = 0;
  private kills = 0;
  private totalEnemiesInSector = 0;
  private secretsFound = 0;
  private shotsFired = 0;
  private shotsHit = 0;
  private barrelsBlown = 0;

  // Visual feedback
  private hitMarker: 'none' | 'hit' | 'kill' = 'none';
  private hitMarkerTimer = 0;
  private damageFlash = 0;
  private pickupFlash = 0;
  private toastMessage: string | null = null;
  private toastTimer = 0;
  private toastKey = 0;
  private secretBanner: string | null = null;
  private secretBannerTimer = 0;
  private secretBannerKey = 0;
  private interactPrompt: string | null = null;
  private activeHazard: 'none' | 'toxic' | 'fire' = 'none';
  private hazardTickTimer = 0;
  private lowHealthQuipArmed = true;
  private wasJetpackActive = false;
  private wasInCrawlDuct = false;
  private rampageStreak = 0;
  private rampageWindowTimer = 0;
  private rampageActive = false;
  private rampageTimer = 0;
  private rampageMaxTimer = 14;
  private enemyScanTimer = 0;
  private automapEnemiesBuffer: AutomapEnemyMarker[] = [];
  private automapElevatorsBuffer: AutomapElevatorMarker[] = [];
  private automapWaterBuffer: AutomapWaterMarker[] = [];
  private automapKeyDoorsBuffer: AutomapKeyDoorMarker[] = [];
  private automapKeyMarkersBuffer: AutomapKeyMarker[] = [];
  private automapTrainBuffer: AutomapTrainMarker = {
    minX: 0,
    maxX: 0,
    minZ: 0,
    maxZ: 0,
    moving: false,
    warning: false,
  };
  private enemyRidingPlatformBuffer = new Int8Array(128);
  private trainHazardCooldown = 0;
  private platformCallbacks: PlatformUpdateCallbacks = {
    playerX: 0,
    playerY: 0,
    playerZ: 0,
    playerGrounded: true,
    time: 0,
    onEnterWarning: (plat) => {
      if (plat.isTrain) {
        this.audio.playTrainWarningHorn();
        this.showToast('WARNING: Metro Express departing!');
      }
    },
    onStartMoving: (plat) => {
      if (!plat.isTrain) {
        this.audio.playElevatorMove();
      }
    },
    onStopMoving: (plat) => {
      if (!plat.isTrain) {
        this.audio.playElevatorStop();
      }
    },
  };

  // Entities & Pools
  private nextEntityId = 1;
  private enemies: EnemyEntity[] = [];
  private barrels: BarrelEntity[] = [];
  private pickups: PickupEntity[] = [];
  private projectiles: ProjectileEntity[] = [];
  private pipeBombs: PipeBombEntity[] = [];
  private particles: ParticleItem[] = [];
  private tracers: TracerItem[] = [];
  private shockwaves: ShockwaveItem[] = [];
  private decals: DecalItem[] = [];
  private decalGeo!: THREE.PlaneGeometry;
  private poolParticleGeo!: THREE.BoxGeometry;
  private poolShockwaveGeo!: THREE.RingGeometry;
  private skyDomeMesh!: THREE.Mesh;
  private starfieldPoints!: THREE.Points;
  private decalCursor = 0;
  private decalLayer = 0;

  // Input state
  private input: GameInputController;
  private jumpHeldPrev = false;

  constructor(container: HTMLElement, onHudUpdate: (hud: HudSnapshot) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.isSoftwareGl = detectSoftwareWebGL();
    this.audio = new RetroAudioEngine();
    this.quips = new HeroQuipSystem(
      (msg) => this.showToast(msg),
      (text, force) => this.audio.speakOneLiner(text, force),
      4000,
    );

    // Renderer setup (modern color pipeline + software WebGL guard)
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    // Scene & Iconic 1996 E1L1 Hollywood Dusk/Night Atmosphere
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x191026);
    this.scene.fog = new THREE.FogExp2(0x1b1128, 0.0086);

    // Mandatory studio environment reflections (RoomEnvironment)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Camera + First-person viewmodel rig
    const aspect = (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(76, aspect, 0.08, 260);
    this.scene.add(this.camera);

    this.viewmodel = createViewmodelRig();
    this.viewmodel.root.visible = false;
    this.camera.add(this.viewmodel.root);

    this.muzzleLight = new THREE.PointLight(0xffb84d, 0, 12, 2);
    this.muzzleLight.position.set(0.22, -0.1, -0.85);
    this.camera.add(this.muzzleLight);

    this.enemyMuzzleLight = new THREE.PointLight(0xffaa33, 0, 11, 2);
    this.scene.add(this.enemyMuzzleLight);

    this.explosionLight = new THREE.PointLight(0xff6b1a, 0, 26, 1.5);
    this.scene.add(this.explosionLight);

    this.projAssets = createSharedProjectileAssets();

    // Warm Sunset-Sodium / Cool Violet-Night Hollywood Lighting Rig
    const hemi = new THREE.HemisphereLight(0x8878e8, 0x361f22, 0.92);
    this.hemiLight = hemi;
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xffcb96, 1.65);
    keyLight.position.set(-22, 38, 24);
    keyLight.castShadow = !this.isSoftwareGl;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.camera.near = 5;
    keyLight.shadow.camera.far = 110;
    const d = 34;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.025;
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xe85a98, 0.58);
    rimLight.position.set(28, 18, -30);
    this.scene.add(rimLight);

    // Night Starfield Dome
    this.buildStarfield();

    // Procedural Textures + Iconic E1L1 Hollywood Dusk Sky Dome + Level
    this.textures = createProceduralTextures(this.renderer);
    this.skyDomeMesh = new THREE.Mesh(
      new THREE.SphereGeometry(190, 28, 18),
      new THREE.MeshBasicMaterial({
        map: this.textures.skyDome,
        side: THREE.BackSide,
        fog: false,
        depthWrite: false,
      }),
    );
    this.skyDomeMesh.position.set(0, 8, 0);
    this.scene.add(this.skyDomeMesh);

    this.level = createPlaceholderLevel();
    this.scene.add(this.level.levelGroup);
    this.waterZones = new WaterZoneManager(this.scene, this.level.waterZones);

    // Dynamic entity & hazard zone containers
    this.dynamicGroup = new THREE.Group();
    this.scene.add(this.dynamicGroup);
    this.remotePlayerGroup = new THREE.Group();
    this.scene.add(this.remotePlayerGroup);
    this.hazardGroup = new THREE.Group();
    this.scene.add(this.hazardGroup);
    this.hazardZones = new HazardZoneManager(this.hazardGroup);

    // Pre-allocate pools (particles, tracers, shockwaves)
    this.initPools();

    this.input = new GameInputController({
      getPhase: () => this.phase,
      getSectorIndex: () => this.sectorIdx,
      getActiveWeapon: () => this.activeWeapon,
      isWeaponOwned: (id) => this.ownedWeapons[id],
      getDomElement: () => this.renderer.domElement,
      unlockAudio: () => this.audio.unlock(),
      setJetpackSound: (active) => this.audio.setJetpackSound(active),
      toggleMute: () => this.toggleMute(),
      startNewMission: (sectorIndex) => this.startNewMission(sectorIndex),
      pauseGame: () => this.pauseGame(),
      resumeGame: () => this.resumeGame(),
      selectWeapon: (id) => this.selectWeapon(id),
      tryThrowExtraPipeBomb: () => this.tryThrowExtraPipeBomb(),
      triggerMightyBoot: () => this.triggerMightyBoot(),
      tryInteract: () => {
        if (this.isMultiplayer && this.netClient) {
          this.netClient.sendInteract();
        } else {
          tryInteract(this.getInteractablesContext());
        }
      },
      tryFireWeapon: () => this.tryFireWeapon(),
      toggleCrouch: () => {
        this.crouchToggled = !this.crouchToggled;
      },
      toggleAutomap: () => this.toggleAutomap(),
      cycleInventory: (dir) => this.cycleInventoryItem(dir),
      useActiveInventoryItem: () => this.useActiveInventoryItem(),
      cycleCrosshair: () => this.cycleCrosshairStyle(),
      onLookDelta: (dx, dy) => {
        this.playerYaw -= dx;
        this.playerPitch = clampPitch(this.playerPitch - dy);
        this.pendingLookDeltaX += dx;
        this.pendingLookDeltaY += dy;
      },
      onPointerLockChange: (locked) => {
        if (locked) {
          this.pointerLockBlocked = false;
        }
        this.emitHud();
      },
      onPointerLockError: () => {
        this.pointerLockBlocked = true;
        this.emitHud();
      },
      quickSave: () => this.quickSave(),
      quickLoad: () => this.quickLoad(),
      toggleDebugMenu: () => this.toggleDebugMenu(),
      isMultiplayerActive: () => this.isMultiplayer,
      isChatOpen: () => this.mpChatOpen,
      onScoreboardHold: (held) => {
        if (this.mpScoreboardOpen !== held) {
          this.mpScoreboardOpen = held;
          this.emitHud();
        }
      },
      onOpenChat: () => {
        if (this.isMultiplayer && this.phase === 'playing') {
          this.mpChatOpen = true;
          this.emitHud();
        }
      },
      onDetonatePipeBombs: () => {
        if (this.isMultiplayer && this.netClient) {
          this.netClient.sendDetonatePipeBombs();
          this.audio.playDetonatorClick();
        }
      },
    });

    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('debug') === '1') {
        this.debugEnabled = true;
      }
      (window as unknown as { nukeDebug?: () => string }).nukeDebug = () => {
        this.debugEnabled = true;
        this.debugMenuOpen = true;
        this.input.clearMovementAndMouse();
        if (document.pointerLockElement) {
          document.exitPointerLock?.();
        }
        this.emitHud();
        return 'NUKE EM 3D Debug Menu opened (F10 toggles).';
      };
    }

    this.applySettingsToEngine();
    this.bindEvents();
    this.emitHud();
    void this.initInitialSector();
    this.lastTimestamp = performance.now();
    this.scheduleNextFrame();
  }

  private async initInitialSector(): Promise<void> {
    const ok = await this.ensureLevelForSector(0);
    if (!ok || this.disposed) return;
    if (this.phase === 'title') {
      this.populateSectorEntities(0);
    }
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
    this.emitHud();
  }

  private buildStarfield(): void {
    const count = 320;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.42;
      const r = 135;
      positions[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
      positions[i * 3 + 1] = Math.cos(phi) * r + 10;
      positions[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * r;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({ color: 0xdbeafe, size: 0.9, sizeAttenuation: true, fog: false });
    this.starfieldPoints = new THREE.Points(geo, mat);
    this.scene.add(this.starfieldPoints);
  }

  private initPools(): void {
    this.poolParticleGeo = new THREE.BoxGeometry(0.16, 0.16, 0.16);
    for (let i = 0; i < 90; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffaa22 });
      const mesh = new THREE.Mesh(this.poolParticleGeo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        active: false,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        gravity: 12,
        baseScale: 1,
      });
    }

    for (let i = 0; i < 16; i++) {
      const geo = new THREE.BufferGeometry();
      const pts = new Float32Array(6);
      geo.setAttribute('position', new THREE.BufferAttribute(pts, 3));
      const mat = new THREE.LineBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.9 });
      const line = new THREE.Line(geo, mat);
      line.visible = false;
      line.frustumCulled = false;
      this.scene.add(line);
      this.tracers.push({ line, active: false, life: 0 });
    }

    this.poolShockwaveGeo = new THREE.RingGeometry(0.4, 0.85, 24);
    this.poolShockwaveGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 6; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffa726,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.poolShockwaveGeo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.shockwaves.push({ mesh, active: false, life: 0, maxLife: 0.35, maxRadius: 6 });
    }

    // Ring-buffer pool for procedural blood splatter decals (floors, ramps & walls)
    this.decalGeo = new THREE.PlaneGeometry(1, 1);
    for (let i = 0; i < 110; i++) {
      const mat = new THREE.MeshStandardMaterial({
        map: this.textures.bloodFloorDecals[0],
        color: 0xffffff,
        roughness: 0.16,
        metalness: 0.05,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      const mesh = new THREE.Mesh(this.decalGeo, mat);
      mesh.visible = false;
      mesh.receiveShadow = !this.isSoftwareGl;
      this.scene.add(mesh);
      this.decals.push({
        mesh,
        mat,
        active: false,
        age: 0,
        maxAge: 65,
        startScale: 1,
        targetScale: 1,
        growDuration: 0,
        baseOpacity: 0.92,
      });
    }
  }

  // ===========================================================================
  // PUBLIC CONTROLS FOR REACT UI
  // ===========================================================================
  public setDifficulty(diff: Difficulty): void {
    this.difficulty = diff;
    this.emitHud();
  }

  public previewSector(sectorIndex: number): void {
    void this.previewSectorAsync(sectorIndex);
  }

  private async previewSectorAsync(sectorIndex: number): Promise<void> {
    const safeIdx = THREE.MathUtils.clamp(sectorIndex, 0, SECTORS.length - 1);
    if (this.phase !== 'title') return;
    if (this.sectorIdx === safeIdx && this.loadedLevelMapIndex === safeIdx) return;
    this.sectorIdx = safeIdx;
    this.audio.setMusicSector(safeIdx);
    const ok = await this.ensureLevelForSector(safeIdx);
    if (!ok || this.disposed || this.phase !== 'title') return;
    this.populateSectorEntities(safeIdx);
    this.emitHud();
  }

  public startNewMission(sectorIndex = 0): void {
    void this.startNewMissionAsync(sectorIndex);
  }

  private async startNewMissionAsync(sectorIndex = 0): Promise<void> {
    this.disconnectMultiplayerInternal();
    const safeIdx = THREE.MathUtils.clamp(sectorIndex, 0, SECTORS.length - 1);
    this.audio.unlock();
    this.audio.setMusicSector(safeIdx);
    this.audio.startMusic(true);
    const ok = await this.ensureLevelForSector(safeIdx);
    if (!ok || this.disposed) return;

    this.sectorIdx = safeIdx;
    this.health = 100;
    this.armor = 50;
    this.inventory.resetForNewMission();
    this.setNightVisionVisual(false);
    this.activeWeapon = 'shotgun';
    this.ownedWeapons = {
      pistol: true,
      shotgun: true,
      chaingun: true,
      rpg: true,
      pipebomb: false,
      freezer: false,
      devastator: false,
      shrinker: false,
      tripbomb: false,
    };
    this.ammo = {
      pistol: 999,
      shotgun: 20,
      chaingun: 90,
      rpg: 6,
      pipebomb: 0,
      freezer: 0,
      devastator: 0,
      shrinker: 0,
      tripbomb: 0,
    };
    this.score = 0;
    this.campaignStats = {
      kills: 0,
      enemiesTotal: 0,
      secretsFound: 0,
      secretsTotal: 0,
      shotsFired: 0,
      shotsHit: 0,
      damageTaken: 0,
      barrelsBlown: 0,
      elapsedSeconds: 0,
      score: 0,
    };
    this.loadSectorSync(safeIdx);
    this.phase = 'playing';
    this.viewmodel.root.visible = false;
    this.quips.trigger(safeIdx === 2 ? 'stadium_enter' : 'enter_level', { force: true });
    this.requestPointerLockSafe();
    this.emitHud();
    this.emitWeaponOverlay(0, 0);
  }

  public setWeaponOverlayHandler(handler: ((state: WeaponOverlayState) => void) | null): void {
    this.onWeaponOverlay = handler;
    this.emitWeaponOverlay(0, 0);
  }

  public setPlayerDamageHandler(handler: ((event: PlayerDamageVisualEvent) => void) | null): void {
    this.onPlayerDamage = handler;
  }

  public setWebglContextHandler(handler: ((lost: boolean) => void) | null): void {
    this.onWebglContextChange = handler;
  }

  private emitWeaponOverlay(swayX = 0, swayY = 0): void {
    if (!this.onWeaponOverlay) return;
    this.onWeaponOverlay({
      phase: this.phase,
      weapon: this.activeWeapon,
      swayX,
      swayY,
      headBobX: this.weaponHeadBobX,
      headBobY: this.weaponHeadBobY,
      bobTilt: this.weaponBobTilt,
      bobZoom: this.weaponBobZoom,
      recoil: this.weaponRecoil,
      muzzleFlash: Math.max(0, this.muzzleFlashTimer / 0.065),
      shotgunPump: this.shotgunPumpTimer > 0 ? 1 - this.shotgunPumpTimer / 0.44 : 0,
      chaingunSpin: this.chaingunSpinAngle,
      pipeArmed: this.pipeBombs.length > 0,
      detonatorPress: this.detonatorPressTimer > 0 ? Math.sin((1 - this.detonatorPressTimer / 0.22) * Math.PI) : 0,
      devastatorRecoilL: this.devastatorRecoilL,
      devastatorRecoilR: this.devastatorRecoilR,
      bootKick: this.bootKickTimer > 0 ? 1 - this.bootKickTimer / 0.28 : 0,
      swapOffset: this.weaponSwapOffset,
      time: this.titleTime,
    });
  }

  public startNextSector(): void {
    void this.startNextSectorAsync();
  }

  private async startNextSectorAsync(): Promise<void> {
    const next = this.sectorIdx + 1;
    if (next >= SECTORS.length) {
      this.startNewMission(0);
      return;
    }
    this.audio.unlock();
    const ok = await this.ensureLevelForSector(next);
    if (!ok || this.disposed) return;

    this.sectorIdx = next;
    this.inventory.resetForNextSector();
    this.setNightVisionVisual(false);
    // Carry over collected weapons & ammo with a generous resupply bonus + heal floor
    this.health = Math.max(this.health, 85);
    this.armor = Math.max(this.armor, 40);
    this.ammo.shotgun = Math.min(WEAPONS.shotgun.maxAmmo, this.ammo.shotgun + 10);
    this.ammo.chaingun = Math.min(WEAPONS.chaingun.maxAmmo, this.ammo.chaingun + 50);
    this.ammo.rpg = Math.min(WEAPONS.rpg.maxAmmo, this.ammo.rpg + 4);
    if (this.ownedWeapons.pipebomb) {
      this.ammo.pipebomb = Math.min(WEAPONS.pipebomb.maxAmmo, this.ammo.pipebomb + 3);
    }
    if (this.ownedWeapons.freezer) {
      this.ammo.freezer = Math.min(WEAPONS.freezer.maxAmmo, this.ammo.freezer + 20);
    }
    if (this.ownedWeapons.devastator) {
      this.ammo.devastator = Math.min(WEAPONS.devastator.maxAmmo, this.ammo.devastator + 24);
    }
    if (this.ownedWeapons.shrinker) {
      this.ammo.shrinker = Math.min(WEAPONS.shrinker.maxAmmo, this.ammo.shrinker + 12);
    }
    if (this.ownedWeapons.tripbomb) {
      this.ammo.tripbomb = Math.min(WEAPONS.tripbomb.maxAmmo, this.ammo.tripbomb + 2);
    }
    this.loadSectorSync(next);
    this.phase = 'playing';
    this.viewmodel.root.visible = false;
    this.quips.trigger(next === 2 ? 'stadium_enter' : 'enter_level', { force: true });
    this.requestPointerLockSafe();
    this.emitHud();
    this.emitWeaponOverlay(0, 0);
  }

  public resumeGame(): void {
    if (this.phase === 'save_load' || this.phase === 'settings') {
      this.phase = this.phaseBeforeSubmenu === 'paused' ? 'paused' : 'title';
      this.emitHud();
      this.emitWeaponOverlay(0, 0);
      return;
    }
    if (this.phase !== 'paused') return;
    this.phase = 'playing';
    this.input.keysHeld.clear();
    this.requestPointerLockSafe();
    this.emitHud();
    this.emitWeaponOverlay(0, 0);
  }

  public pauseGame(): void {
    if (this.phase !== 'playing') return;
    this.phase = 'paused';
    this.automapOpen = false;
    this.input.clearMovementAndMouse();
    this.audio.setJetpackSound(false);
    this.audio.setUnderwater(false);
    if (document.pointerLockElement) {
      document.exitPointerLock?.();
    }
    this.emitHud();
    this.emitWeaponOverlay(0, 0);
  }

  public returnToTitle(): void {
    void this.returnToTitleAsync();
  }

  private async returnToTitleAsync(): Promise<void> {
    this.disconnectMultiplayerInternal();
    this.phase = 'title';
    this.automapOpen = false;
    this.debugMenuOpen = false;
    this.input.clearMovementAndMouse();
    this.crouchToggled = false;
    this.crouchBlend = 0;
    this.currentPlayerHeight = PLAYER_STAND_HEIGHT;
    this.currentEyeHeight = PLAYER_STAND_EYE;
    this.activeHazard = 'none';
    this.hazardTickTimer = 0;
    this.underwater = false;
    this.headSubmerged = false;
    this.oxygen = 100;
    this.drowningTickTimer = 0.35;
    this.drowningQuipArmed = true;
    this.deathCause = null;
    this.deathQuip = null;
    this.resetRampage();
    this.inventory.nightVisionActive = false;
    this.inventory.jetpackArmed = false;
    this.inventory.scubaActive = false;
    this.inventory.holoDecoy.active = false;
    this.inventory.syncSnapshots();
    this.setNightVisionVisual(false);
    this.viewmodel.root.visible = false;
    this.audio.setJetpackSound(false);
    this.audio.setUnderwater(false);
    this.audio.stopMusic();
    if (document.pointerLockElement) {
      document.exitPointerLock?.();
    }
    const ok = await this.ensureLevelForSector(this.sectorIdx);
    if (!ok || this.disposed) return;
    resetPlatforms(this.level.platforms);
    this.populateSectorEntities(this.sectorIdx);
    this.emitHud();
    this.emitWeaponOverlay(0, 0);
  }

  public connectMultiplayer(
    url: string,
    roomCode: string,
    playerName: string,
    arenaId = 'e1l1_dm',
    customArena: CustomArenaPayload | null = null,
  ): void {
    void this.connectMultiplayerAsync(url, roomCode, playerName, arenaId, customArena);
  }

  public updateMpRoomSettings(settings: NetRoomSettings): void {
    if (!this.netClient) return;
    if (settings.arenaId.startsWith('custom:') && !settings.customArena) {
      const saved = loadSavedCustomLevels().find((l) => `custom:${l.meta.id}` === settings.arenaId);
      if (saved) {
        settings = { ...settings, customArena: buildArenaPayloadFromLevelJson(saved) };
      }
    }
    this.netClient.sendUpdateSettings(settings);
  }

  public startMpMatch(): void {
    this.netClient?.sendStartMatch();
  }

  public returnMpToLobby(): void {
    if (!this.netClient) return;
    this.netClient.sendReturnToLobby();
  }

  public sendMpChat(text: string): void {
    if (!this.netClient) return;
    this.netClient.sendChat(text);
    this.mpChatOpen = false;
    this.emitHud();
  }

  public setMpChatOpen(open: boolean): void {
    this.mpChatOpen = open;
    if (!open && this.isMultiplayer && this.phase === 'playing') {
      this.requestPointerLockSafe();
    }
    this.emitHud();
  }

  public kickMpPlayer(targetId: string): void {
    this.netClient?.sendKickPlayer(targetId);
  }

  public muteMpPlayer(targetId: string, muted: boolean): void {
    this.netClient?.sendMutePlayer(targetId, muted);
  }

  public clearMpKickedReason(): void {
    this.mpKickedReason = null;
    this.emitHud();
  }

  public disconnectMultiplayer(): void {
    this.disconnectMultiplayerInternal();
    if (this.phase === 'playing') {
      this.returnToTitle();
    } else {
      this.emitHud();
    }
  }

  private disconnectMultiplayerInternal(): void {
    this.isMultiplayer = false;
    this.mpFireQueued = false;
    this.mpPrevAlive = true;
    this.mpPhase = 'lobby';
    this.mpIsHost = false;
    this.mpHostId = '';
    this.mpLobbyPlayers = [];
    this.mpStandings = [];
    this.mpMatchEndReason = null;
    this.mpWinnerName = null;
    this.mpKillFeed = [];
    this.mpChatMessages = [];
    this.mpChatOpen = false;
    this.mpScoreboardOpen = false;
    this.mpDamageArcs = [];
    this.mpRespawnTimer = 0;
    this.mpInvuln = false;
    this.mpShrunk = false;
    this.mpActiveCustomArena = null;
    if (this.netClient) {
      this.netClient.disconnect();
      this.netClient = null;
    }
    this.netStatus = 'offline';
    this.netError = null;
    this.clearRemoteEntities();
  }

  private clearRemoteEntities(): void {
    for (const rig of this.remotePlayerMeshes.values()) {
      this.remotePlayerGroup.remove(rig.root);
      rig.spriteGeo.dispose();
      rig.spriteMat.dispose();
      rig.nameplateMat.dispose();
      rig.nameplateTex.dispose();
    }
    this.remotePlayerMeshes.clear();
    for (const mesh of this.remoteProjMeshes.values()) {
      this.remotePlayerGroup.remove(mesh);
    }
    this.remoteProjMeshes.clear();
    for (const pk of this.remotePickupMeshes.values()) {
      this.remotePlayerGroup.remove(pk.mesh);
      disposeDynamicObject(pk.mesh, this.projAssets);
    }
    this.remotePickupMeshes.clear();
    for (const pb of this.remotePipeBombMeshes.values()) {
      this.remotePlayerGroup.remove(pb);
    }
    this.remotePipeBombMeshes.clear();
    for (const tb of this.remoteTripbombMeshes.values()) {
      this.remotePlayerGroup.remove(tb.group);
    }
    this.remoteTripbombMeshes.clear();
    for (const ce of this.remoteCoopEnemyMeshes.values()) {
      this.remotePlayerGroup.remove(ce.root);
      disposeDynamicObject(ce.root, this.projAssets);
    }
    this.remoteCoopEnemyMeshes.clear();
  }

  private ensureRemoteSharedAssets(): void {
    if (this.remoteProjGeo) return;
    this.remoteProjGeo = new THREE.SphereGeometry(0.18, 8, 8);
    this.remoteProjMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });
    this.remotePipeGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.34, 8);
    this.remotePipeMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.3 });
    this.remoteTripBoxGeo = new THREE.BoxGeometry(0.22, 0.22, 0.14);
    this.remoteTripBoxMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, emissive: 0xef4444, emissiveIntensity: 0.7 });
    this.remoteTripBeamGeo = new THREE.CylinderGeometry(0.02, 0.02, 1, 6);
    this.remoteTripBeamGeo.rotateX(Math.PI / 2);
    this.remoteTripBeamMat = new THREE.MeshBasicMaterial({
      color: 0xff1e1e,
      transparent: true,
      opacity: 0.78,
    });
  }

  private async connectMultiplayerAsync(
    url: string,
    roomCode: string,
    playerName: string,
    arenaId = 'e1l1_dm',
    customArena: CustomArenaPayload | null = null,
  ): Promise<void> {
    this.disconnectMultiplayerInternal();
    this.mpKickedReason = null;
    this.mpActiveCustomArena = customArena;
    this.isMultiplayer = true;
    this.mpPhase = 'lobby';

    const client = new NetClient({
      onStatusChange: (status, errMsg) => {
        this.netStatus = status;
        this.netError = errMsg ?? null;
        if (status === 'error' && errMsg) {
          this.showToast(`NET: ${errMsg}`);
        }
        this.emitHud();
      },
      onWelcome: (playerId, joinedCode, _arena, phase, settings, players, isHost) => {
        this.mpPhase = phase;
        this.mpIsHost = isHost;
        this.mpSettings = settings;
        this.mpLobbyPlayers = players;
        const hostPlayer = players.find((p) => p.isHost);
        this.mpHostId = hostPlayer ? hostPlayer.id : isHost ? playerId : '';
        this.showToast(`JOINED LOBBY ${joinedCode}`);
        this.emitHud();
      },
      onLobbyState: (msg) => {
        const myId = this.netClient?.getPlayerId();
        this.mpPhase = msg.phase;
        this.mpHostId = msg.hostId;
        this.mpIsHost = Boolean(myId && msg.hostId === myId);
        this.mpSettings = msg.settings;
        this.mpLobbyPlayers = msg.players;
        if (msg.phase === 'lobby' && this.phase === 'playing') {
          this.phase = 'title';
          this.automapOpen = false;
          this.mpScoreboardOpen = false;
          this.mpChatOpen = false;
          this.viewmodel.root.visible = false;
          this.audio.stopMusic();
          if (document.pointerLockElement) {
            document.exitPointerLock?.();
          }
          this.clearRemoteEntities();
        }
        this.emitHud();
      },
      onMatchStarted: (msg, arena) => {
        void this.beginMultiplayerMatchAsync(arena, msg.settings, msg.spawn);
      },
      onMatchEnded: (msg) => {
        this.mpPhase = 'ended';
        this.mpMatchEndReason = msg.reason;
        this.mpWinnerName = msg.winnerName;
        this.mpStandings = msg.standings;
        this.mpScoreboardOpen = false;
        this.mpChatOpen = false;
        this.input.clearMovementAndMouse();
        this.audio.setJetpackSound(false);
        this.audio.playNukeSwitch();
        if (document.pointerLockElement) {
          document.exitPointerLock?.();
        }
        this.emitHud();
      },
      onChat: (msg) => {
        this.mpChatMessages = [
          ...this.mpChatMessages.slice(-29),
          {
            id: this.mpNextUiEventId++,
            senderName: msg.senderName,
            text: msg.text,
            system: msg.system,
            ts: msg.ts,
          },
        ];
        if (!msg.system) {
          this.audio.playWeaponSwitch();
        }
        this.emitHud();
      },
      onKicked: (reason) => {
        this.mpKickedReason = reason;
        this.disconnectMultiplayerInternal();
        if (this.phase === 'playing') {
          this.returnToTitle();
        } else {
          this.emitHud();
        }
      },
      onEvents: (events) => {
        const myId = this.netClient?.getPlayerId();
        const now = Date.now();
        for (let i = 0; i < events.length; i++) {
          const ev = events[i];
          if (ev.type === 'hit') {
            this.spawnParticles(ev.x, ev.y, ev.z, 0xef4444, 6, 4.5);
            if (ev.attackerId === myId) {
              this.hitMarker = 'hit';
              this.hitMarkerTimer = 0.16;
              this.audio.playEnemyVocal('trooper', 'hurt');
            } else if (ev.victimId === myId) {
              this.damageFlash = Math.min(1, this.damageFlash + 0.55);
              this.audio.playPlayerHurt();
              const dx = ev.sourceX - this.playerX;
              const dz = ev.sourceZ - this.playerZ;
              if (Math.hypot(dx, dz) > 0.1) {
                const worldAngle = Math.atan2(dx, dz);
                const forwardAngle = Math.atan2(-Math.sin(this.playerYaw), -Math.cos(this.playerYaw));
                this.mpDamageArcs.push({
                  id: this.mpNextUiEventId++,
                  angleRad: worldAngle - forwardAngle,
                  alpha: 1.0,
                });
                if (this.mpDamageArcs.length > 6) this.mpDamageArcs.shift();
              }
            }
          } else if (ev.type === 'kill') {
            this.mpKillFeed = [
              ...this.mpKillFeed.slice(-4),
              {
                id: this.mpNextUiEventId++,
                attackerName: ev.attackerName,
                victimName: ev.victimName,
                weapon: ev.weapon,
                quip: ev.quip,
                ts: now,
              },
            ];
            if (ev.attackerId === myId) {
              this.kills += 1;
              this.score += 250;
              this.hitMarker = 'kill';
              this.hitMarkerTimer = 0.28;
              this.audio.playEnemyVocal('trooper', 'death');
              if (ev.weapon === 'stomp') this.audio.playSquish();
            } else if (ev.weapon === 'stomp') {
              this.audio.playSquish();
            }
          } else if (ev.type === 'pickup' && ev.playerId === myId) {
            this.handleLocalMpPickup(ev.pickupType);
          } else if (ev.type === 'quip') {
            const dist = Math.hypot(ev.x - this.playerX, ev.y - this.playerY, ev.z - this.playerZ);
            if (ev.playerId === myId) {
              this.showToast(ev.line);
              this.audio.speakOneLiner(ev.line, false, 1.0);
            } else if (dist < 28) {
              const scale = THREE.MathUtils.clamp(1 / (1 + dist * 0.08), 0.14, 0.85);
              if (dist < 15) {
                this.showToast(`${ev.playerName}: ${ev.line}`);
              }
              this.audio.speakOneLiner(ev.line, false, scale);
            }
          }
        }
      },
      onServerHealthUpdate: (hp, armor, alive, invuln, shrunk, respawnTimer) => {
        this.health = hp;
        this.armor = armor;
        this.mpInvuln = invuln;
        this.mpShrunk = shrunk;
        this.mpRespawnTimer = respawnTimer;
        if (this.mpPrevAlive && !alive) {
          this.damageFlash = 1.0;
          this.showToast('FRAGGED — RESPAWNING...');
        } else if (!this.mpPrevAlive && alive) {
          this.damageFlash = 0;
          this.showToast('RESPAWNED IN ARENA!');
        }
        this.mpPrevAlive = alive;
      },
    });

    this.netClient = client;
    client.connect(url, roomCode, playerName, arenaId, customArena);
    this.emitHud();
  }

  private async beginMultiplayerMatchAsync(
    arena: SharedArenaConfig,
    settings: NetRoomSettings,
    spawn: { x: number; y: number; z: number; yaw: number },
  ): Promise<void> {
    if (!this.isMultiplayer || this.disposed) return;
    this.clearRemoteEntities();
    this.mpPhase = 'playing';
    this.mpMatchEndReason = null;
    this.mpWinnerName = null;
    this.mpKillFeed = [];
    this.mpDamageArcs = [];
    this.mpScoreboardOpen = false;
    this.mpChatOpen = false;
    this.audio.unlock();

    if (arena.sectorIndex >= 0) {
      const sectorIdx = THREE.MathUtils.clamp(arena.sectorIndex, 0, SECTORS.length - 1);
      this.audio.setMusicSector(sectorIdx);
      this.audio.startMusic(true);
      const ok = await this.ensureLevelForSector(sectorIdx);
      if (!ok || this.disposed) return;
      this.sectorIdx = sectorIdx;
      this.loadSectorSync(sectorIdx);
    } else {
      // Custom JSON arena
      this.audio.setMusicSector(0);
      this.audio.startMusic(true);
      const customId = arena.id.replace(/^custom:/, '');
      const schema = loadSavedCustomLevels().find((l) => l.meta.id === customId);
      if (schema) {
        const built = buildRuntimeLevelFromJson(schema, this.textures);
        this.waterZones.dispose(this.scene);
        this.scene.remove(this.level.levelGroup);
        this.level.dispose();
        this.level = built;
        this.loadedLevelMapIndex = -1;
        this.scene.add(this.level.levelGroup);
        this.waterZones = new WaterZoneManager(this.scene, this.level.waterZones);
        this.clearDynamicEntities();
      }
    }

    // Clear local SP enemies & SP pickups — server snapshots drive MP pickups and Co-op enemies
    for (const e of this.enemies) {
      this.dynamicGroup.remove(e.rig.root);
      disposeDynamicObject(e.rig.root, this.projAssets);
    }
    this.enemies = [];
    for (const p of this.pickups) {
      this.dynamicGroup.remove(p.mesh);
      disposeDynamicObject(p.mesh, this.projAssets);
    }
    this.pickups = [];
    this.totalEnemiesInSector = settings.mode === 'coop' ? arena.coopEnemies.length : 0;

    this.health = 100;
    this.armor = 50;
    this.kills = 0;
    this.score = 0;
    this.inventory.resetForNewMission();
    this.setNightVisionVisual(false);
    this.activeWeapon = 'shotgun';
    this.ownedWeapons = {
      pistol: true,
      shotgun: true,
      chaingun: true,
      rpg: false,
      pipebomb: true,
      freezer: false,
      devastator: false,
      shrinker: false,
      tripbomb: true,
    };
    this.ammo = {
      pistol: 999,
      shotgun: 40,
      chaingun: 120,
      rpg: 0,
      pipebomb: 3,
      freezer: 0,
      devastator: 0,
      shrinker: 0,
      tripbomb: 2,
    };
    this.selectWeapon('shotgun', true);

    if (this.netClient) {
      this.netClient.predictedState.x = spawn.x;
      this.netClient.predictedState.y = spawn.y;
      this.netClient.predictedState.z = spawn.z;
      this.netClient.predictedState.yaw = spawn.yaw;
      this.playerX = spawn.x;
      this.playerY = spawn.y;
      this.playerZ = spawn.z;
      this.playerYaw = spawn.yaw;
      this.playerPitch = 0;
    }

    this.mpPrevAlive = true;
    this.phase = 'playing';
    this.viewmodel.root.visible = false;
    this.requestPointerLockSafe();
    this.emitHud();
    this.emitWeaponOverlay(0, 0);
  }

  private handleLocalMpPickup(type: string): void {
    this.pickupFlash = 0.35;
    const isWeapon = type === 'shotgun' || type === 'chaingun' || type === 'rpg' || type.startsWith('weapon_');
    this.audio.playPickup(isWeapon || type === 'atomic');
    if (type === 'shotgun') {
      this.ownedWeapons.shotgun = true;
      this.ammo.shotgun = Math.min(WEAPONS.shotgun.maxAmmo, this.ammo.shotgun + 12);
    } else if (type === 'chaingun') {
      this.ownedWeapons.chaingun = true;
      this.ammo.chaingun = Math.min(WEAPONS.chaingun.maxAmmo, this.ammo.chaingun + 50);
    } else if (type === 'rpg') {
      this.ownedWeapons.rpg = true;
      this.ammo.rpg = Math.min(WEAPONS.rpg.maxAmmo, this.ammo.rpg + 6);
      this.selectWeapon('rpg');
    } else if (type === 'weapon_freezer') {
      this.ownedWeapons.freezer = true;
      this.ammo.freezer = Math.min(WEAPONS.freezer.maxAmmo, this.ammo.freezer + 40);
      this.selectWeapon('freezer');
    } else if (type === 'weapon_devastator') {
      this.ownedWeapons.devastator = true;
      this.ammo.devastator = Math.min(WEAPONS.devastator.maxAmmo, this.ammo.devastator + 40);
      this.selectWeapon('devastator');
    } else if (type === 'weapon_shrinker') {
      this.ownedWeapons.shrinker = true;
      this.ammo.shrinker = Math.min(WEAPONS.shrinker.maxAmmo, this.ammo.shrinker + 20);
      this.selectWeapon('shrinker');
    } else if (type === 'weapon_pipebomb' || type === 'pipebomb_ammo') {
      this.ownedWeapons.pipebomb = true;
      this.ammo.pipebomb = Math.min(WEAPONS.pipebomb.maxAmmo, this.ammo.pipebomb + 4);
      if (type === 'weapon_pipebomb') this.selectWeapon('pipebomb');
    } else if (type === 'weapon_tripbomb' || type === 'tripbomb_ammo') {
      this.ownedWeapons.tripbomb = true;
      this.ammo.tripbomb = Math.min(WEAPONS.tripbomb.maxAmmo, this.ammo.tripbomb + 3);
      if (type === 'weapon_tripbomb') this.selectWeapon('tripbomb');
    } else if (type === 'shells') {
      this.ammo.shotgun = Math.min(WEAPONS.shotgun.maxAmmo, this.ammo.shotgun + 10);
    } else if (type === 'chaingun_ammo') {
      this.ammo.chaingun = Math.min(WEAPONS.chaingun.maxAmmo, this.ammo.chaingun + 50);
    } else if (type === 'rockets') {
      this.ammo.rpg = Math.min(WEAPONS.rpg.maxAmmo, this.ammo.rpg + 5);
    } else if (type === 'freezer_ammo') {
      this.ammo.freezer = Math.min(WEAPONS.freezer.maxAmmo, this.ammo.freezer + 25);
    } else if (type === 'devastator_ammo') {
      this.ammo.devastator = Math.min(WEAPONS.devastator.maxAmmo, this.ammo.devastator + 24);
    } else if (type === 'shrinker_ammo') {
      this.ammo.shrinker = Math.min(WEAPONS.shrinker.maxAmmo, this.ammo.shrinker + 12);
    }
    this.showToast(`COLLECTED ${type.replace('weapon_', '').replace('_', ' ').toUpperCase()}`);
    this.emitHud();
  }

  public toggleMute(): void {
    const nextMute = !this.audio.isMuted();
    this.audio.setMuted(nextMute);
    if (!nextMute) {
      this.audio.playPickup(false);
    }
    this.emitHud();
  }

  public toggleAutomap(): void {
    if (this.phase !== 'playing') return;
    this.automapOpen = !this.automapOpen;
    this.emitHud();
  }

  public toggleMusic(): void {
    const nextMusic = !this.audio.isMusicEnabled();
    this.audio.setMusicEnabled(nextMusic);
    if (nextMusic && this.phase === 'playing') {
      this.audio.startMusic();
    }
    this.emitHud();
  }

  public toggleThemeSong(): void {
    this.audio.toggleManualThemeSong();
    this.emitHud();
  }

  public async loadCustomAudioFiles(files: FileList | File[]): Promise<number> {
    const count = await this.audio.loadAutoMatchedFiles(files);
    if (count > 0) {
      this.audio.playPickup(true);
    }
    this.emitHud();
    return count;
  }

  public async loadCustomAudioSlot(slot: CustomAudioSlot, file: File): Promise<boolean> {
    const ok = await this.audio.loadCustomSlot(slot, file);
    if (ok) {
      this.audio.playPickup(false);
    }
    this.emitHud();
    return ok;
  }

  public clearCustomAudio(): void {
    this.audio.clearCustomAudio();
    this.emitHud();
  }

  public requestPointerLockSafe(): void {
    this.input.requestPointerLockSafe();
  }

  // ===========================================================================
  // SECTOR LOADING (DYNAMIC CODE-SPLIT LEVEL IMPORTS)
  // ===========================================================================
  private async ensureLevelForSector(index: number): Promise<boolean> {
    const mapIdx = index >= 2 ? 2 : index >= 1 ? 1 : 0;
    if (this.loadedLevelMapIndex === mapIdx) return true;

    const token = ++this.sectorLoadToken;
    this.loadingSector = true;
    this.emitHud();

    try {
      const built =
        mapIdx === 2
          ? (await import('./level3')).buildStadiumLevel(this.textures)
          : mapIdx === 1
            ? (await import('./level2')).buildMetroBioLevel(this.textures)
            : (await import('./level')).buildHollywoodLevel(this.textures);

      if (this.disposed || token !== this.sectorLoadToken) {
        built.dispose();
        return false;
      }

      this.waterZones.dispose(this.scene);
      this.scene.remove(this.level.levelGroup);
      this.level.dispose();

      this.level = built;
      this.loadedLevelMapIndex = mapIdx;
      this.scene.add(this.level.levelGroup);
      this.waterZones = new WaterZoneManager(this.scene, this.level.waterZones);
      this.level.neonLightMaps.setQuality(this.settings.graphics.lightmapQuality);
      this.loadingSector = false;
      return true;
    } catch (err) {
      console.error('Failed to load sector level module:', err);
      this.loadingSector = false;
      this.showToast('Failed to load level data.');
      this.emitHud();
      return false;
    }
  }

  private loadSectorSync(index: number): void {
    this.audio.setMusicSector(index);
    this.simAccum = 0;
    this.elapsedSeconds = 0;
    this.kills = 0;
    this.secretsFound = 0;
    this.shotsFired = 0;
    this.shotsHit = 0;
    this.damageTaken = 0;
    this.barrelsBlown = 0;
    this.deathCause = null;
    this.deathQuip = null;
    this.completionQuip = null;
    this.completionQuipGrade = null;
    this.isNewBestTime = false;
    this.bestTimeSeconds = null;
    this.previousBestTimeSeconds = null;
    this.sectorCompletionRecorded = false;
    this.hasBlueKey = false;
    this.hasRedKey = false;
    this.doorUnlocked = false;
    this.redDoorUnlocked = false;
    this.doorOpenAmount = 0;
    this.bossPreTriggered = false;
    this.scoreboardHazardTimer = 0;
    this.secretBanner = null;
    this.secretBannerTimer = 0;

    // Reset door position, texture, & collider (preserving baseY elevation)
    this.level.doorMesh.position.y = this.level.doorPos.baseY;
    const doorMat = this.level.doorMesh.material as THREE.MeshStandardMaterial;
    doorMat.map = this.textures.securityDoorLocked;
    doorMat.emissive.setHex(0x1d4ed8);
    doorMat.needsUpdate = true;
    this.level.doorLight.color.setHex(0x3b82f6);
    this.level.doorCollider.minY = this.level.doorPos.baseY - 1.9;
    this.level.doorCollider.maxY = this.level.doorPos.baseY + 1.9;

    if (this.level.keyDoors) {
      for (const kd of this.level.keyDoors) {
        kd.unlocked = false;
        kd.openAmount = 0;
        kd.mesh.position.y = kd.baseY;
        kd.collider.minY = kd.minY;
        kd.collider.maxY = kd.maxY;
        const kMat = kd.mesh.material as THREE.MeshStandardMaterial;
        kMat.emissive.setHex(kd.keyColor === 'red' ? 0xb91c1c : 0x1d4ed8);
        kMat.needsUpdate = true;
        if (kd.light) {
          kd.light.color.setHex(kd.keyColor === 'red' ? 0xef4444 : 0x3b82f6);
        }
      }
    }

    // Reset all 5 Secret Rooms, Breakable Vents & Cracked Walls
    for (const sec of this.level.secrets) {
      sec.opened = false;
      sec.openProgress = 0;
      sec.discovered = false;
      sec.hp = sec.maxHp;
      sec.mesh.visible = true;
      sec.mesh.position.y = sec.baseY;
      sec.collider.minY = sec.minY;
      sec.collider.maxY = sec.maxY;
    }

    // Reset interactive & destructible props generically via prop callbacks
    for (const prop of this.level.interactiveProps) {
      prop.cooldownTimer = 0;
      prop.onReset?.(prop, this.level);
    }
    resetDestructibleProps(this.level);
    resetPlatforms(this.level.platforms);
    this.trainHazardCooldown = 0;
    this.level.neonLightMaps.forceRedraw();
    this.enemyScanTimer = 0;

    for (const tb of this.tripbombs) {
      this.dynamicGroup.remove(tb.mesh);
      this.dynamicGroup.remove(tb.beamMesh);
    }
    this.tripbombs = [];

    this.quips.reset();
    this.lowHealthQuipArmed = true;
    this.wasJetpackActive = false;
    this.wasInCrawlDuct = false;
    this.resetRampage();

    // Reset player spawn on Hollywood Rooftop overlooking Starlite Cinema
    const sp = this.level.playerSpawn;
    this.playerX = sp.x;
    this.playerY = sp.y;
    this.playerZ = sp.z;
    this.playerVx = 0;
    this.playerVy = 0;
    this.playerVz = 0;
    this.playerYaw = sp.yaw;
    this.playerPitch = -0.08;
    this.grounded = true;
    this.crouchToggled = false;
    this.crouchBlend = 0;
    this.currentPlayerHeight = PLAYER_STAND_HEIGHT;
    this.currentEyeHeight = PLAYER_STAND_EYE;
    this.automapOpen = false;
    this.damageFlash = 0;
    this.pickupFlash = 0;
    this.activeHazard = 'none';
    this.hazardTickTimer = 0;
    this.underwater = false;
    this.headSubmerged = false;
    this.oxygen = 100;
    this.drowningTickTimer = 0.35;
    this.drowningQuipArmed = true;
    this.underwaterBubbleTimer = 0;
    this.audio.setUnderwater(false);
    this.cameraShake.reset();
    this.weaponMoveBlend = 0;
    this.weaponStrafeTilt = 0;
    this.weaponForwardShift = 0;
    this.weaponAirOffset = 0;
    this.weaponLandDip = 0;
    this.weaponLookSwayX = 0;
    this.weaponLookSwayY = 0;
    this.pendingLookDeltaX = 0;
    this.pendingLookDeltaY = 0;
    this.walkBobPhase = 0;
    this.lastStepPhase = 0;
    this.headBobAmount = 0;
    this.headBobX = 0;
    this.headBobY = 0;
    this.headBobRoll = 0;
    this.cameraLandDip = 0;
    this.stepImpactPulse = 0;
    this.weaponHeadBobX = 0;
    this.weaponHeadBobY = 0;
    this.weaponBobTilt = 0;
    this.weaponBobZoom = 1;

    this.selectWeapon(this.activeWeapon, true);
    this.populateSectorEntities(index);
  }

  private clearDynamicEntities(): void {
    while (this.dynamicGroup.children.length > 0) {
      const child = this.dynamicGroup.children[0];
      this.dynamicGroup.remove(child);
      disposeDynamicObject(child, this.projAssets);
    }
    this.hazardZones.clear();
    this.enemies = [];
    this.barrels = [];
    this.pickups = [];
    this.projectiles = [];
    this.pipeBombs = [];
    this.tripbombs = [];
    this.holoDecoyMesh = null;
    this.clearDecals();
  }

  private clearDecals(): void {
    for (const d of this.decals) {
      d.active = false;
      d.mesh.visible = false;
    }
    this.decalCursor = 0;
    this.decalLayer = 0;
  }

  private createEnemyEntity(type: EnemyType, x: number, y: number, z: number): EnemyEntity {
    const diff = DIFFICULTIES[this.difficulty];
    const base = getEnemyBaseStats(type);
    const rig = createEnemyModel(type, this.textures);
    rig.root.position.set(x, y, z);
    this.dynamicGroup.add(rig.root);

    const variantHpMult = type === 'boss' && this.sectorIdx === 2 ? 2100 / 1800 : 1;
    const maxHp = Math.round(base.hp * variantHpMult * diff.enemyHpMult);
    return {
      id: this.nextEntityId++,
      type,
      rig,
      x,
      y,
      z,
      vx: 0,
      vy: 0,
      vz: 0,
      hp: maxHp,
      maxHp,
      radius: base.radius,
      height: base.height,
      speed: base.speed,
      state: 'idle',
      stateTimer: 0.35 + Math.random() * 0.45,
      frozenTimer: 0,
      attackCooldown: 0.65 + Math.random() * 0.85,
      hitFlashTimer: 0,
      walkCycle: Math.random() * 6,
      deadTimer: 0,
      flankSide: Math.random() < 0.5 ? -1 : 1,
      flankTimer: 1.8 + Math.random() * 2.2,
      dodgeCooldown: 0.5 + Math.random() * 1.1,
      evadeVx: 0,
      evadeVz: 0,
      crouching: false,
      crouchAmount: 0,
      jetpackTimer: 0,
      burstLeft: 0,
      burstTimer: 0,
      attackMode: 'primary',
      lastSeenX: x,
      lastSeenY: y,
      lastSeenZ: z,
      memoryTimer: 0,
      stuckTimer: 0,
      lastPosX: x,
      lastPosZ: z,
      avoidSign: Math.random() < 0.5 ? -1 : 1,
      weaponRecoil: 0,
      targetHoverY: y + base.hoverHeight,
      infightTargetId: null,
      infightTimer: 0,
      infightCooldown: 0,
      summonCooldown: type === 'commander' ? 5.0 + Math.random() * 2.5 : undefined,
      bossPhase: type === 'boss' ? 1 : undefined,
      bossSpecialCooldown: type === 'boss' ? 5.5 : undefined,
      bossVariant: type === 'boss' ? (this.sectorIdx === 2 ? 'stadium' : 'reactor') : undefined,
      floodStunTimer: type === 'boss' ? 0 : undefined,
      warningTimer: 0,
      facingYaw: Math.atan2(this.playerX - x, this.playerZ - z),
      spriteDirBin: 0,
      waterDamageTimer: 0,
    };
  }

  private spawnEnemyInstance(type: EnemyType, x: number, y: number, z: number): EnemyEntity | null {
    const MAX_ACTIVE_ENEMIES = 26;
    let aliveCount = 0;
    for (let i = 0; i < this.enemies.length; i++) {
      if (this.enemies[i].state !== 'dead') aliveCount++;
    }
    if (aliveCount >= MAX_ACTIVE_ENEMIES) return null;

    const entity = this.createEnemyEntity(type, x, y, z);
    entity.state = 'chase';
    entity.lastSeenX = this.playerX;
    entity.lastSeenY = this.playerY;
    entity.lastSeenZ = this.playerZ;
    entity.memoryTimer = 8.0;
    this.enemies.push(entity);
    this.totalEnemiesInSector++;
    return entity;
  }

  private getBossDisplayName(): string {
    return this.sectorIdx === 2 ? 'STADIUM OVERLORD' : 'BIO-REACTOR OVERLORD';
  }

  private isStadiumFloodlightsActive(): boolean {
    const props = this.level.interactiveProps;
    for (let i = 0; i < props.length; i++) {
      if (props[i].id === 'floodlight_fusebox') {
        return props[i].toggleState;
      }
    }
    return false;
  }

  private isBossAlive(): boolean {
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (e.type === 'boss' && e.state !== 'dead') return true;
    }
    return false;
  }

  private populateSectorEntities(index: number): void {
    this.clearDynamicEntities();
    const cfg = SECTORS[index] ?? SECTORS[0];

    // Enemies
    cfg.spawns.forEach((sp) => {
      this.enemies.push(this.createEnemyEntity(sp.type, sp.x, sp.y, sp.z));
    });
    this.totalEnemiesInSector = this.enemies.length;

    // Explosive Nuke Barrels
    this.level.barrelSpawns.forEach((bs) => {
      const mesh = createExplosiveBarrelModel(this.textures);
      mesh.position.set(bs.x, bs.y, bs.z);
      this.dynamicGroup.add(mesh);
      this.barrels.push({
        id: this.nextEntityId++,
        mesh,
        x: bs.x,
        y: bs.y,
        z: bs.z,
        hp: 30,
        alive: true,
        chainTimer: 0,
      });
    });

    // Environmental Toxic Waste Puddles (persistent DoT hazard zones)
    this.level.hazardSpawns.forEach((hs, idx) => {
      this.hazardZones.spawnZone(hs, idx < 3 && !this.isSoftwareGl);
    });

    // Pickups + Blue Keycard
    this.level.pickupSpawns.forEach((ps) => {
      const mesh = createPickupModel(ps.type);
      const baseY = ps.y + 0.55;
      mesh.position.set(ps.x, baseY, ps.z);
      this.dynamicGroup.add(mesh);
      this.pickups.push({
        id: this.nextEntityId++,
        type: ps.type,
        mesh,
        x: ps.x,
        baseY,
        z: ps.z,
        collected: false,
      });
    });
  }

  // ===========================================================================
  // INPUT & WINDOW EVENTS
  // ===========================================================================
  private onResize = () => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private onContextLost = (e: Event) => {
    e.preventDefault();
    this.onWebglContextChange?.(true);
  };

  private onContextRestored = () => {
    this.onWebglContextChange?.(false);
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  };

  private bindEvents(): void {
    this.input.bind();
    window.addEventListener('resize', this.onResize);
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onContextRestored);
  }

  // ===========================================================================
  // WEAPON & COMBAT SYSTEM (7 Iconic Arsenal Weapons + Mighty Boot)
  // ===========================================================================
  private selectWeapon(id: WeaponId, instant = false): void {
    if (!this.ownedWeapons[id]) {
      this.audio.playEmptyClick();
      this.showToast(`${WEAPONS[id].name} not collected yet — search secret stashes!`);
      this.emitHud();
      return;
    }
    if (this.activeWeapon === id && !instant) return;
    this.activeWeapon = id;
    WEAPON_ORDER.forEach((wid) => {
      this.viewmodel.weapons[wid].visible = wid === id;
    });
    if (!instant) {
      this.weaponSwapOffset = 0.28;
      this.audio.playWeaponSwitch();
    }
    this.emitHud();
  }

  private tryThrowExtraPipeBomb(): void {
    if (this.fireCooldown > 0 || this.phase !== 'playing') return;
    if (this.ammo.pipebomb <= 0) {
      this.audio.playEmptyClick();
      this.quips.trigger('reload_empty');
      return;
    }
    this.ammo.pipebomb = Math.max(0, this.ammo.pipebomb - 1);
    this.fireCooldown = 1 / WEAPONS.pipebomb.fireRate;
    this.weaponRecoil = Math.min(0.42, this.weaponRecoil + 0.22);
    this.shotsFired++;
    this.audio.playPipeBombThrow();
    if (this.isMultiplayer) {
      this.mpFireQueued = true;
    } else {
      this.spawnPipeBomb();
    }
    this.emitHud();
  }

  private detonateAllPipeBombs(): void {
    if (this.pipeBombs.length === 0) return;
    this.audio.playDetonatorClick();
    this.detonatorPressTimer = 0.22;
    this.fireCooldown = 0.35;
    const bombs = [...this.pipeBombs];
    this.pipeBombs = [];
    for (const pb of bombs) {
      this.dynamicGroup.remove(pb.mesh);
      disposeDynamicObject(pb.mesh, this.projAssets);
      this.triggerExplosion(pb.x, pb.y + 0.25, pb.z, 8.2, WEAPONS.pipebomb.damage, true);
    }
    this.emitHud();
  }

  private tryFireWeapon(): void {
    if (this.fireCooldown > 0 || this.phase !== 'playing') return;
    if (this.isMultiplayer) {
      if (this.netClient && !this.netClient.predictedState.alive) return;
      const myId = this.netClient?.getPlayerId();
      if (this.activeWeapon === 'pipebomb') {
        const hasOwnPipe =
          this.netClient?.getPipeBombs().some((pb) => pb.ownerId === myId) ?? false;
        if (hasOwnPipe && this.netClient) {
          this.netClient.sendDetonatePipeBombs();
          this.audio.playDetonatorClick();
          this.detonatorPressTimer = 0.22;
          this.fireCooldown = 0.3;
          return;
        }
        if (this.ammo.pipebomb <= 0) {
          this.audio.playEmptyClick();
          return;
        }
        this.ammo.pipebomb = Math.max(0, this.ammo.pipebomb - 1);
      } else if (this.activeWeapon === 'tripbomb') {
        if (this.ammo.tripbomb <= 0) {
          this.audio.playEmptyClick();
          return;
        }
        this.ammo.tripbomb = Math.max(0, this.ammo.tripbomb - 1);
      }
      const mpDef = WEAPONS[this.activeWeapon];
      this.fireCooldown = 1 / mpDef.fireRate;
      this.weaponRecoil = Math.min(0.45, this.weaponRecoil + mpDef.recoilKick);
      this.cameraShake.addWeaponFire(this.activeWeapon, mpDef.shake, this.devastatorSide);
      this.muzzleFlashTimer = 0.055;
      this.shotsFired++;
      this.mpFireQueued = true;
      if (this.activeWeapon === 'pistol') this.audio.playPistol();
      else if (this.activeWeapon === 'shotgun') {
        this.audio.playShotgun();
        this.shotgunPumpTimer = 0.44;
      } else if (this.activeWeapon === 'chaingun') {
        this.audio.playChaingun();
        this.chaingunSpinAngle += 0.9;
      } else if (this.activeWeapon === 'rpg') this.audio.playRpgLaunch();
      else if (this.activeWeapon === 'freezer') this.audio.playFreezerShot();
      else if (this.activeWeapon === 'devastator') {
        this.audio.playDevastatorShot();
        this.devastatorSide = this.devastatorSide === -1 ? 1 : -1;
      } else if (this.activeWeapon === 'shrinker') this.audio.playShrinkerShot();
      else if (this.activeWeapon === 'pipebomb') this.audio.playPipeBombThrow();
      else if (this.activeWeapon === 'tripbomb') this.audio.playTripbombPlace();
      return;
    }
    const def = WEAPONS[this.activeWeapon];

    // Pipe Bomb special flow: click while bombs are planted -> DETONATE!
    if (this.activeWeapon === 'pipebomb') {
      if (this.pipeBombs.length > 0) {
        this.detonateAllPipeBombs();
        return;
      }
      if (this.ammo.pipebomb < def.ammoPerShot) {
        this.audio.playEmptyClick();
        this.quips.trigger('reload_empty');
        this.fireCooldown = 0.22;
        this.selectWeapon('pistol');
        return;
      }
      this.ammo.pipebomb = Math.max(0, this.ammo.pipebomb - def.ammoPerShot);
      this.fireCooldown = 1 / def.fireRate;
      this.weaponRecoil = Math.min(0.45, this.weaponRecoil + def.recoilKick);
      this.cameraShake.addWeaponFire('pipebomb', def.shake);
      this.shotsFired++;
      this.audio.playPipeBombThrow();
      this.spawnPipeBomb();
      this.emitHud();
      return;
    }

    // Laser Tripbomb special flow: place on solid wall first before consuming ammo
    if (this.activeWeapon === 'tripbomb') {
      if (this.ammo.tripbomb < def.ammoPerShot) {
        this.audio.playEmptyClick();
        this.quips.trigger('reload_empty');
        this.fireCooldown = 0.22;
        this.selectWeapon('pistol');
        return;
      }
      if (this.tripbombs.length >= 6) {
        this.audio.playEmptyClick();
        this.showToast('Max 6 active Laser Tripbombs!');
        this.fireCooldown = 0.25;
        return;
      }
      const placed = this.tryPlaceTripbomb();
      if (!placed) {
        this.fireCooldown = 0.22;
        return;
      }
      this.ammo.tripbomb = Math.max(0, this.ammo.tripbomb - def.ammoPerShot);
      this.fireCooldown = 1 / def.fireRate;
      this.weaponRecoil = Math.min(0.45, this.weaponRecoil + def.recoilKick);
      this.cameraShake.addWeaponFire('tripbomb', def.shake);
      this.shotsFired++;
      this.emitHud();
      return;
    }

    if (!def.infiniteAmmo && this.ammo[this.activeWeapon] < def.ammoPerShot) {
      this.audio.playEmptyClick();
      this.quips.trigger('reload_empty');
      this.fireCooldown = 0.22;
      this.selectWeapon('pistol');
      return;
    }

    if (!def.infiniteAmmo) {
      this.ammo[this.activeWeapon] = Math.max(0, this.ammo[this.activeWeapon] - def.ammoPerShot);
    }

    this.fireCooldown = 1 / def.fireRate;
    this.weaponRecoil = Math.min(0.45, this.weaponRecoil + def.recoilKick);
    this.cameraShake.addWeaponFire(this.activeWeapon, def.shake, this.devastatorSide);
    this.muzzleFlashTimer = 0.055;
    this.shotsFired++;

    // Sound & weapon-specific animation
    if (this.activeWeapon === 'pistol') {
      this.audio.playPistol();
    } else if (this.activeWeapon === 'shotgun') {
      this.audio.playShotgun();
      this.shotgunPumpTimer = 0.44;
    } else if (this.activeWeapon === 'chaingun') {
      this.audio.playChaingun();
      this.chaingunSpinSpeed = 24;
    } else if (this.activeWeapon === 'rpg') {
      this.audio.playRpgLaunch();
    } else if (this.activeWeapon === 'freezer') {
      this.audio.playFreezerShot();
    } else if (this.activeWeapon === 'devastator') {
      this.audio.playDevastatorShot();
      if (this.devastatorSide < 0) this.devastatorRecoilL = 0.14;
      else this.devastatorRecoilR = 0.14;
    } else if (this.activeWeapon === 'shrinker') {
      this.audio.playShrinkerShot();
    }

    // Muzzle flash placement & color
    const muzzleOffsets: Record<WeaponId, [number, number, number]> = {
      pistol: [0.26, -0.2, -0.76],
      shotgun: [0.24, -0.21, -0.96],
      chaingun: [0.22, -0.24, -1.04],
      rpg: [0.28, -0.21, -0.98],
      pipebomb: [0.24, -0.22, -0.6],
      freezer: [0.25, -0.22, -1.06],
      devastator: [this.devastatorSide * 0.34, -0.24, -0.96],
      shrinker: [0.24, -0.22, -0.98],
      tripbomb: [0.22, -0.24, -0.8],
    };
    const [mx, my, mz] = muzzleOffsets[this.activeWeapon];
    const flashMat = this.viewmodel.muzzleFlash.material as THREE.MeshBasicMaterial;
    if (this.activeWeapon === 'freezer') {
      flashMat.color.setHex(0x22d3ee);
      this.muzzleLight.color.setHex(0x22d3ee);
    } else if (this.activeWeapon === 'shrinker') {
      flashMat.color.setHex(0x10b981);
      this.muzzleLight.color.setHex(0x10b981);
    } else {
      flashMat.color.setHex(0xffd15c);
      this.muzzleLight.color.setHex(0xffb84d);
    }
    this.viewmodel.muzzleFlash.position.set(mx, my, mz);
    this.viewmodel.muzzleFlash.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    this.viewmodel.muzzleFlash.visible = true;
    this.muzzleLight.intensity = 10;

    if (def.isProjectile) {
      if (this.activeWeapon === 'rpg') {
        this.spawnPlayerRocket();
      } else if (this.activeWeapon === 'freezer') {
        this.spawnFreezerBolt();
      } else if (this.activeWeapon === 'devastator') {
        this.spawnDevastatorRocket(this.devastatorSide);
        this.devastatorSide = this.devastatorSide === 1 ? -1 : 1;
      } else if (this.activeWeapon === 'shrinker') {
        this.spawnShrinkerProjectile();
      }
      this.emitHud();
      return;
    }

    // Hitscan fire (supports shotgun multi-pellet spread + breakable vent grates!)
    let landedAny = false;
    let killedAny = false;
    const eyeY = this.playerY + this.currentEyeHeight;
    this.camera.getWorldDirection(_dir);

    for (let p = 0; p < def.pellets; p++) {
      _vecA.copy(_dir);
      if (def.spread > 0) {
        _vecA.x += (Math.random() - 0.5) * def.spread;
        _vecA.y += (Math.random() - 0.5) * def.spread;
        _vecA.z += (Math.random() - 0.5) * def.spread;
        _vecA.normalize();
      }
      const res = this.castBulletRay(this.playerX, eyeY, this.playerZ, _vecA, 85);
      if (res.hitEnemy) {
        landedAny = true;
        const died = this.damageEnemy(
          res.hitEnemy,
          def.damage,
          _vecA.x * 4.5,
          _vecA.z * 4.5,
          false,
          res.point.x,
          res.point.y,
          res.point.z,
          false,
        );
        if (died) killedAny = true;
        this.spawnParticles(
          res.point.x,
          res.point.y,
          res.point.z,
          res.hitEnemy.state === 'frozen' ? 0x67e8f9 : 0xb91c1c,
          6,
          4.8,
        );
      } else if (res.hitTripbomb) {
        landedAny = true;
        this.detonateTripbomb(res.hitTripbomb);
        this.spawnParticles(res.point.x, res.point.y, res.point.z, 0xff4444, 6, 4.5);
      } else if (res.hitBarrel) {
        landedAny = true;
        damageBarrel(this.getInteractablesContext(), res.hitBarrel, def.damage);
        this.spawnParticles(res.point.x, res.point.y, res.point.z, 0xfacc15, 7, 5);
      } else if (res.hitSecret && res.hitSecret.mode === 'vent') {
        landedAny = true;
        damageSecretBarrier(this.getInteractablesContext(), res.hitSecret, def.damage);
        this.spawnParticles(res.point.x, res.point.y, res.point.z, 0x38bdf8, 6, 4.5);
      } else if (res.hitDestructible) {
        damageDestructibleProp(
          this.getInteractablesContext(),
          res.hitDestructible,
          def.damage,
          res.point.x,
          res.point.y,
          res.point.z,
        );
        this.spawnParticles(res.point.x, res.point.y, res.point.z, 0xfde047, 4, 3.8);
      } else {
        this.spawnParticles(res.point.x, res.point.y, res.point.z, 0xfde047, 4, 3.8);
      }

      if (p < 3) {
        _vecB.set(mx, my, mz).applyMatrix4(this.camera.matrixWorld);
        this.spawnTracer(_vecB, res.point);
      }
    }

    if (landedAny) {
      this.shotsHit++;
      this.hitMarker = killedAny ? 'kill' : 'hit';
      this.hitMarkerTimer = killedAny ? 0.24 : 0.14;
      if (killedAny && this.activeWeapon === 'shotgun') {
        this.hitstopTimer = 0.045;
      }
    }

    this.emitHud();
  }

  private triggerMightyBoot(): void {
    if (this.bootCooldown > 0 || this.phase !== 'playing') return;
    this.bootCooldown = 0.45;
    this.bootKickTimer = 0.28;
    this.viewmodel.bootGroup.visible = true;

    this.camera.getWorldDirection(_dir);
    let connected = false;
    let killed = false;

    // Check enemies in melee cone (3.4m) — instantly SHATTERS frozen enemies!
    for (const enemy of this.enemies) {
      if (enemy.state === 'dead') continue;
      const dx = enemy.x - this.playerX;
      const dy = enemy.y + 1.0 - (this.playerY + 1.2);
      const dz = enemy.z - this.playerZ;
      const dist = Math.hypot(dx, dy, dz);
      if (dist <= 3.5) {
        const dot = (dx * _dir.x + dz * _dir.z) / Math.max(0.001, Math.hypot(dx, dz));
        if (dot > 0.45) {
          connected = true;
          if (enemy.state === 'frozen') {
            this.shatterFrozenEnemy(enemy);
            killed = true;
          } else {
            const died = this.damageEnemy(
              enemy,
              58,
              _dir.x * 13,
              _dir.z * 13,
              false,
              enemy.x,
              enemy.y + 1.15,
              enemy.z,
              false,
            );
            if (died) killed = true;
            this.spawnParticles(enemy.x, enemy.y + 1.2, enemy.z, 0xdc2626, 10, 6.2);
          }
        }
      }
    }

    // Check explosive barrels in melee cone
    for (const barrel of this.barrels) {
      if (!barrel.alive) continue;
      const dx = barrel.x - this.playerX;
      const dz = barrel.z - this.playerZ;
      const dist = Math.hypot(dx, dz);
      if (dist <= 3.1 && Math.abs(barrel.y - this.playerY) < 2.2) {
        const dot = (dx * _dir.x + dz * _dir.z) / Math.max(0.001, dist);
        if (dot > 0.45) {
          connected = true;
          damageBarrel(this.getInteractablesContext(), barrel, 40);
        }
      }
    }

    // Check breakable secret vents & cracked brick walls in melee cone!
    for (const sec of this.level.secrets) {
      if (sec.opened || sec.mode === 'push') continue;
      const dx = sec.interactPos.x - this.playerX;
      const dz = sec.interactPos.z - this.playerZ;
      const dist = Math.hypot(dx, dz);
      if (dist <= 3.6 && Math.abs(sec.interactPos.y - (this.playerY + 1.2)) < 2.6) {
        const dot = (dx * _dir.x + dz * _dir.z) / Math.max(0.001, dist);
        if (dot > 0.4) {
          connected = true;
          damageSecretBarrier(this.getInteractablesContext(), sec, 42);
        }
      }
    }

    // Check destructible props (glass, crates, hydrants, lamps) in melee cone
    const interactCtx = this.getInteractablesContext();
    for (let i = 0; i < this.level.destructibles.length; i++) {
      const d = this.level.destructibles[i];
      if (d.destroyed) continue;
      const dx = d.centerX - this.playerX;
      const dz = d.centerZ - this.playerZ;
      const dist = Math.hypot(dx, dz);
      if (dist <= 3.6 && Math.abs(d.centerY - (this.playerY + 1.1)) < 2.6) {
        const dot = (dx * _dir.x + dz * _dir.z) / Math.max(0.001, dist);
        if (dot > 0.4) {
          connected = true;
          damageDestructibleProp(interactCtx, d, 42, d.centerX, d.centerY, d.centerZ);
        }
      }
    }

    // Check active Laser Tripbombs in melee cone
    for (let i = this.tripbombs.length - 1; i >= 0; i--) {
      const tb = this.tripbombs[i];
      const dx = tb.x - this.playerX;
      const dz = tb.z - this.playerZ;
      const dist = Math.hypot(dx, dz);
      if (dist <= 3.2 && Math.abs(tb.y - (this.playerY + 1.1)) < 2.2) {
        const dot = (dx * _dir.x + dz * _dir.z) / Math.max(0.001, dist);
        if (dot > 0.4) {
          connected = true;
          this.detonateTripbomb(tb);
        }
      }
    }

    this.audio.playBootKick(connected);
    if (connected) {
      this.cameraShake.addImpact(0.48);
      this.hitstopTimer = 0.04;
      this.hitMarker = killed ? 'kill' : 'hit';
      this.hitMarkerTimer = 0.2;
      this.quips.trigger('kick');
      this.emitHud();
    }
  }

  private spawnPipeBomb(): void {
    this.camera.getWorldDirection(_dir);
    const sx = this.playerX + _dir.x * 0.7;
    const sy = this.playerY + Math.max(0.55, this.currentEyeHeight - 0.14) + _dir.y * 0.5;
    const sz = this.playerZ + _dir.z * 0.7;

    const grp = new THREE.Group();
    const cyl = new THREE.Mesh(this.projAssets.pipeBodyGeo, this.projAssets.pipeBodyMat);
    cyl.rotation.z = Math.PI / 2;
    const c1 = new THREE.Mesh(this.projAssets.pipeCapGeo, this.projAssets.pipeCapMat);
    c1.rotation.z = Math.PI / 2;
    c1.position.x = -0.21;
    const c2 = new THREE.Mesh(this.projAssets.pipeCapGeo, this.projAssets.pipeCapMat);
    c2.rotation.z = Math.PI / 2;
    c2.position.x = 0.21;
    const ledMesh = new THREE.Mesh(this.projAssets.pipeLedGeo, this.projAssets.pipeLedOnMat);
    ledMesh.position.y = 0.12;
    grp.add(cyl, c1, c2, ledMesh);
    grp.position.set(sx, sy, sz);
    this.dynamicGroup.add(grp);

    const throwSpeed = 16.5;
    this.pipeBombs.push({
      mesh: grp,
      ledMesh,
      x: sx,
      y: sy,
      z: sz,
      vx: _dir.x * throwSpeed + this.playerVx * 0.35,
      vy: _dir.y * throwSpeed + 4.4,
      vz: _dir.z * throwSpeed + this.playerVz * 0.35,
      grounded: false,
      life: 60,
    });
  }

  private spawnFreezerBolt(): void {
    this.camera.getWorldDirection(_dir);
    const sx = this.playerX + _dir.x * 0.85;
    const sy = this.playerY + Math.max(0.58, this.currentEyeHeight - 0.12) + _dir.y * 0.85;
    const sz = this.playerZ + _dir.z * 0.85;

    const bolt = new THREE.Mesh(this.projAssets.freezerGeo, this.projAssets.freezerMat);
    bolt.position.set(sx, sy, sz);
    this.dynamicGroup.add(bolt);

    const speed = 34;
    this.projectiles.push({
      mesh: bolt,
      x: sx,
      y: sy,
      z: sz,
      vx: _dir.x * speed,
      vy: _dir.y * speed,
      vz: _dir.z * speed,
      fromPlayer: true,
      kind: 'freezer',
      bouncesLeft: 2,
      gravity: 0,
      homing: 0,
      whizzed: true,
      age: 0,
      damage: WEAPONS.freezer.damage,
      life: 2.8,
    });
  }

  private spawnDevastatorRocket(side: -1 | 1): void {
    this.camera.getWorldDirection(_dir);
    _right.set(Math.cos(this.playerYaw), 0, -Math.sin(this.playerYaw));
    const sx = this.playerX + _dir.x * 0.85 + _right.x * side * 0.32;
    const sy = this.playerY + Math.max(0.55, this.currentEyeHeight - 0.16) + _dir.y * 0.85;
    const sz = this.playerZ + _dir.z * 0.85 + _right.z * side * 0.32;

    const mesh = new THREE.Mesh(this.projAssets.devastatorGeo, this.projAssets.devastatorMat);
    mesh.position.set(sx, sy, sz);
    mesh.quaternion.setFromUnitVectors(_up, _dir);
    this.dynamicGroup.add(mesh);

    const speed = 40;
    const spread = WEAPONS.devastator.spread;
    _vecA.copy(_dir);
    _vecA.x += (Math.random() - 0.5) * spread;
    _vecA.y += (Math.random() - 0.5) * spread;
    _vecA.z += (Math.random() - 0.5) * spread;
    _vecA.normalize();

    this.projectiles.push({
      mesh,
      x: sx,
      y: sy,
      z: sz,
      vx: _vecA.x * speed,
      vy: _vecA.y * speed,
      vz: _vecA.z * speed,
      fromPlayer: true,
      kind: 'devastator',
      bouncesLeft: 0,
      gravity: 0,
      homing: 0,
      whizzed: true,
      age: 0,
      damage: WEAPONS.devastator.damage,
      life: 3.4,
    });
  }

  private spawnPlayerRocket(): void {
    this.camera.getWorldDirection(_dir);
    const sx = this.playerX + _dir.x * 0.8;
    const sy = this.playerY + Math.max(0.58, this.currentEyeHeight - 0.12) + _dir.y * 0.8;
    const sz = this.playerZ + _dir.z * 0.8;

    const rocketMesh = new THREE.Mesh(this.projAssets.rpgGeo, this.projAssets.rpgMat);
    rocketMesh.position.set(sx, sy, sz);
    rocketMesh.quaternion.setFromUnitVectors(_up, _dir);
    this.dynamicGroup.add(rocketMesh);

    const speed = 32;
    this.projectiles.push({
      mesh: rocketMesh,
      x: sx,
      y: sy,
      z: sz,
      vx: _dir.x * speed,
      vy: _dir.y * speed,
      vz: _dir.z * speed,
      fromPlayer: true,
      kind: 'rpg',
      bouncesLeft: 0,
      gravity: 0,
      homing: 0,
      whizzed: true,
      age: 0,
      damage: WEAPONS.rpg.damage,
      life: 4.5,
    });
  }

  private spawnShrinkerProjectile(): void {
    this.camera.getWorldDirection(_dir);
    const sx = this.playerX + _dir.x * 0.85;
    const sy = this.playerY + Math.max(0.58, this.currentEyeHeight - 0.12) + _dir.y * 0.85;
    const sz = this.playerZ + _dir.z * 0.85;

    const grp = new THREE.Group();
    const ring = new THREE.Mesh(this.projAssets.shrinkerRingGeo, this.projAssets.shrinkerRingMat);
    const core = new THREE.Mesh(this.projAssets.shrinkerCoreGeo, this.projAssets.shrinkerCoreMat);
    grp.add(ring, core);
    grp.position.set(sx, sy, sz);
    grp.lookAt(sx + _dir.x, sy + _dir.y, sz + _dir.z);
    this.dynamicGroup.add(grp);

    const speed = 30;
    this.projectiles.push({
      mesh: grp,
      x: sx,
      y: sy,
      z: sz,
      vx: _dir.x * speed,
      vy: _dir.y * speed,
      vz: _dir.z * speed,
      fromPlayer: true,
      kind: 'shrinker',
      bouncesLeft: 0,
      gravity: 0,
      homing: 0,
      whizzed: true,
      age: 0,
      damage: WEAPONS.shrinker.damage,
      life: 2.8,
    });
  }

  private tryPlaceTripbomb(): boolean {
    const ox = this.playerX;
    const oy = this.playerY + this.currentEyeHeight;
    const oz = this.playerZ;
    this.camera.getWorldDirection(_dir);

    let bestT = 3.8;
    let hitCol: AABBCollider | null = null;
    for (let i = 0; i < this.level.colliders.length; i++) {
      const col = this.level.colliders[i];
      if (col.maxY - col.minY < 1.2) continue;
      if (
        col === this.level.doorCollider ||
        (col.tag &&
          (col.tag.startsWith('secret:') ||
            col.tag.startsWith('destructible:') ||
            col.tag === 'security_door'))
      ) {
        continue;
      }
      const t = this.rayIntersectsAABB(ox, oy, oz, _dir.x, _dir.y, _dir.z, col, bestT);
      if (t > 0.25 && t < bestT) {
        bestT = t;
        hitCol = col;
      }
    }

    if (!hitCol) {
      this.showToast('Aim closer at a solid wall to place a Tripbomb!');
      return false;
    }

    const hx = ox + _dir.x * bestT;
    const hy = oy + _dir.y * bestT;
    const hz = oz + _dir.z * bestT;

    const dMinX = Math.abs(hx - hitCol.minX);
    const dMaxX = Math.abs(hx - hitCol.maxX);
    const dMinZ = Math.abs(hz - hitCol.minZ);
    const dMaxZ = Math.abs(hz - hitCol.maxZ);
    const dMinY = Math.abs(hy - hitCol.minY);
    const dMaxY = Math.abs(hy - hitCol.maxY);
    const minAll = Math.min(dMinX, dMaxX, dMinZ, dMaxZ, dMinY, dMaxY);

    if (minAll === dMinY || minAll === dMaxY) {
      this.showToast('Tripbombs must be placed on a vertical wall!');
      return false;
    }

    let nx = 0;
    let nz = 0;
    if (minAll === dMinX) nx = -1;
    else if (minAll === dMaxX) nx = 1;
    else if (minAll === dMinZ) nz = -1;
    else nz = 1;

    const placeY = THREE.MathUtils.clamp(hy, Math.max(hitCol.minY + 0.25, 0.35), hitCol.maxY - 0.2);
    const bx = hx + nx * 0.08;
    const bz = hz + nz * 0.08;

    // Cast opposite laser ray along (nx, 0, nz) up to 24m
    const rayStartX = bx + nx * 0.14;
    const rayStartZ = bz + nz * 0.14;
    let oppT = 24;
    for (let i = 0; i < this.level.colliders.length; i++) {
      const col = this.level.colliders[i];
      if (col.maxY <= col.minY || col === hitCol) continue;
      const t = this.rayIntersectsAABB(rayStartX, placeY, rayStartZ, nx, 0, nz, col, oppT);
      if (t > 0.05 && t < oppT) {
        oppT = t;
      }
    }

    const startOffset = 0.11;
    const endDist = Math.min(24, 0.14 + oppT);
    const beamLength = Math.max(0.25, endDist - startOffset);
    const targetX = bx + nx * endDist;
    const targetZ = bz + nz * endDist;

    const grp = new THREE.Group();
    const box = new THREE.Mesh(this.projAssets.tripbombBoxGeo, this.projAssets.tripbombBoxMat);
    const emitter = new THREE.Mesh(this.projAssets.tripbombEmitterGeo, this.projAssets.tripbombEmitterMat);
    emitter.rotation.x = Math.PI / 2;
    emitter.position.z = 0.09;
    grp.add(box, emitter);
    grp.position.set(bx, placeY, bz);
    grp.rotation.y = Math.atan2(nx, nz);
    this.dynamicGroup.add(grp);

    const beamMesh = new THREE.Mesh(this.projAssets.tripbombBeamGeo, this.projAssets.tripbombBeamMat);
    _vecA.set(nx, 0, nz);
    beamMesh.quaternion.setFromUnitVectors(_up, _vecA);
    beamMesh.scale.set(1, beamLength, 1);
    const midDist = startOffset + beamLength * 0.5;
    beamMesh.position.set(bx + nx * midDist, placeY, bz + nz * midDist);
    beamMesh.visible = false;
    this.dynamicGroup.add(beamMesh);

    this.audio.playTripbombPlace();
    this.tripbombs.push({
      mesh: grp,
      beamMesh,
      x: bx,
      y: placeY,
      z: bz,
      normalX: nx,
      normalZ: nz,
      targetX,
      targetY: placeY,
      targetZ,
      beamLength,
      armTimer: 0.65,
      armed: false,
    });
    return true;
  }

  private detonateTripbomb(tb: TripbombEntity): void {
    const idx = this.tripbombs.indexOf(tb);
    if (idx === -1) return;
    this.tripbombs.splice(idx, 1);
    this.dynamicGroup.remove(tb.mesh);
    this.dynamicGroup.remove(tb.beamMesh);
    disposeDynamicObject(tb.mesh, this.projAssets);
    disposeDynamicObject(tb.beamMesh, this.projAssets);
    this.triggerExplosion(tb.x, tb.y, tb.z, 7.2, WEAPONS.tripbomb.damage, true);
    this.emitHud();
  }

  private updateTripbombs(dt: number): void {
    for (let i = this.tripbombs.length - 1; i >= 0; i--) {
      const tb = this.tripbombs[i];
      if (!tb) continue;

      const pulse = 0.85 + Math.sin(this.titleTime * 16 + i * 1.7) * 0.3;
      tb.beamMesh.scale.set(pulse, tb.beamLength, pulse);

      if (!tb.armed) {
        tb.armTimer -= dt;
        tb.beamMesh.visible = Math.sin(this.titleTime * 28) > 0;
        if (tb.armTimer <= 0) {
          tb.armed = true;
          tb.beamMesh.visible = true;
        }
        continue;
      }

      const segDx = tb.targetX - tb.x;
      const segDz = tb.targetZ - tb.z;
      const segLenSq = segDx * segDx + segDz * segDz;
      let triggered = false;

      // Check player crossing the laser beam
      if (tb.y >= this.playerY - 0.15 && tb.y <= this.playerY + this.currentPlayerHeight + 0.15) {
        const proj =
          segLenSq > 0.0001
            ? THREE.MathUtils.clamp(((this.playerX - tb.x) * segDx + (this.playerZ - tb.z) * segDz) / segLenSq, 0, 1)
            : 0;
        const cx = tb.x + segDx * proj;
        const cz = tb.z + segDz * proj;
        if (Math.hypot(this.playerX - cx, this.playerZ - cz) < PLAYER_RADIUS + 0.12) {
          triggered = true;
        }
      }

      // Check alive enemies crossing the laser beam
      if (!triggered) {
        for (let ei = 0; ei < this.enemies.length; ei++) {
          const e = this.enemies[ei];
          if (e.state === 'dead') continue;
          if (tb.y < e.y - 0.15 || tb.y > e.y + e.height + 0.15) continue;
          const proj =
            segLenSq > 0.0001
              ? THREE.MathUtils.clamp(((e.x - tb.x) * segDx + (e.z - tb.z) * segDz) / segLenSq, 0, 1)
              : 0;
          const cx = tb.x + segDx * proj;
          const cz = tb.z + segDz * proj;
          if (Math.hypot(e.x - cx, e.z - cz) < e.radius + 0.18) {
            triggered = true;
            break;
          }
        }
      }

      if (triggered) {
        this.detonateTripbomb(tb);
      }
    }
  }

  private triggerExplosion(
    x: number,
    y: number,
    z: number,
    radius: number,
    maxDamage: number,
    fromPlayer = true,
    ownerEnemyId?: number,
  ): void {
    this.audio.playExplosion(1.0);
    this.explosionLight.position.set(x, y + 0.8, z);
    this.explosionLight.intensity = 34;
    this.explosionLightLife = 0.32;

    this.spawnParticles(x, y + 0.5, z, 0xff6b00, 16, 10.5);
    this.spawnParticles(x, y + 0.6, z, 0xfacc15, 12, 8.5);
    this.spawnParticles(x, y + 0.4, z, 0x3f3f46, 8, 6.5);
    this.spawnShockwave(x, y + 0.15, z, radius);

    // Distance-scaled directional explosion shockwave shake & hitstop
    const distToPlayer = Math.hypot(this.playerX - x, this.playerY + 1 - y, this.playerZ - z);
    this.cameraShake.addExplosion(
      x,
      y,
      z,
      this.playerX,
      this.playerY,
      this.playerZ,
      this.playerYaw,
      radius,
    );
    this.hitstopTimer = Math.max(this.hitstopTimer, 0.055);

    // Splash damage to enemies
    let killsFromBlast = 0;
    for (const enemy of this.enemies) {
      if (enemy.state === 'dead') continue;
      if (ownerEnemyId !== undefined && enemy.id === ownerEnemyId) continue;
      const dx = enemy.x - x;
      const dy = enemy.y + 1.0 - y;
      const dz = enemy.z - z;
      const d = Math.hypot(dx, dy, dz);
      if (d < radius) {
        const falloff = 1 - d / radius;
        const dmg = Math.round(maxDamage * (0.35 + 0.65 * falloff));
        const inv = 1 / Math.max(0.2, Math.hypot(dx, dz));
        const died = this.damageEnemy(
          enemy,
          dmg,
          dx * inv * 12 * falloff,
          dz * inv * 12 * falloff,
          false,
          enemy.x,
          enemy.y + 1.1,
          enemy.z,
          true,
        );
        if (died) killsFromBlast++;
        else if (ownerEnemyId !== undefined && enemy.type !== 'boss') {
          provokeEnemyInfight(this.enemies, enemy, ownerEnemyId);
        }
      }
    }

    if (killsFromBlast > 0 && fromPlayer) {
      this.hitMarker = 'kill';
      this.hitMarkerTimer = 0.3;
      if (killsFromBlast >= 2) {
        this.quips.trigger('big_kill', { force: true });
      }
    }

    // Chain-reaction nearby Nuke Barrels!
    for (const barrel of this.barrels) {
      if (!barrel.alive || barrel.chainTimer > 0) continue;
      const d = Math.hypot(barrel.x - x, barrel.y + 0.5 - y, barrel.z - z);
      if (d < radius * 0.95) {
        barrel.chainTimer = 0.11 + Math.random() * 0.08;
      }
    }

    // Breach Cracked Secret Walls & Vent Grates with explosives!
    const interactCtx = this.getInteractablesContext();
    for (const sec of this.level.secrets) {
      if (sec.opened || sec.mode === 'push') continue;
      const d = Math.hypot(sec.interactPos.x - x, sec.interactPos.y - y, sec.interactPos.z - z);
      if (d < radius + 1.4) {
        damageSecretBarrier(interactCtx, sec, maxDamage);
      }
    }

    // Shatter/damage destructible world props in explosion radius
    for (let i = 0; i < this.level.destructibles.length; i++) {
      const prop = this.level.destructibles[i];
      if (prop.destroyed) continue;
      const d = Math.hypot(prop.centerX - x, prop.centerY - y, prop.centerZ - z);
      if (d < radius + 0.9) {
        damageDestructibleProp(interactCtx, prop, maxDamage, prop.centerX, prop.centerY, prop.centerZ);
      }
    }

    // Detonate nearby Laser Tripbombs in blast radius
    for (let ti = this.tripbombs.length - 1; ti >= 0; ti--) {
      const tb = this.tripbombs[ti];
      if (!tb) continue;
      const d = Math.hypot(tb.x - x, tb.y - y, tb.z - z);
      if (d < radius * 0.9) {
        this.detonateTripbomb(tb);
      }
    }

    // Player splash damage (self-damage capped for player explosions; full blast for enemy grenades/drones)
    if (fromPlayer) {
      if (distToPlayer < radius * 0.72) {
        const selfDmg = Math.round(28 * (1 - distToPlayer / (radius * 0.72)));
        if (selfDmg > 2) {
          this.damagePlayer(selfDmg, x, z, 0.24, 'Explosive Blast Backfire');
        }
      }
    } else if (distToPlayer < radius) {
      const blastDmg = Math.round(maxDamage * (0.3 + 0.7 * (1 - distToPlayer / radius)));
      if (blastDmg > 2) {
        const cause = ownerEnemyId !== undefined ? 'Sentry / Grenade Blast' : 'Nuke Barrel Explosion';
        this.damagePlayer(blastDmg, x, z, 0.45, cause);
      }
    }
  }

  private freezeEnemy(enemy: EnemyEntity): void {
    if (enemy.state === 'dead' || enemy.state === 'frozen' || enemy.type === 'boss') return;
    enemy.state = 'frozen';
    enemy.frozenTimer = 6.5;
    enemy.vx = 0;
    enemy.vz = 0;
    enemy.rig.chargeOrb.visible = false;
    enemy.rig.freezeShell.visible = true;
    enemy.rig.flashMaterials.forEach((fm) => {
      fm.mat.emissive.setHex(0x06b6d4);
      fm.mat.emissiveIntensity = 0.65;
    });
    this.spawnParticles(enemy.x, enemy.y + 1.2, enemy.z, 0x67e8f9, 12, 5.5);
    const quip = this.quips.trigger('freeze');
    if (!quip) {
      this.showToast('FROZEN! Kick [F] or shoot to SHATTER!');
    }
    this.emitHud();
  }

  private shatterFrozenEnemy(enemy: EnemyEntity): void {
    if (enemy.state === 'dead') return;
    enemy.state = 'dead';
    enemy.hp = 0;
    enemy.deadTimer = 4.2;
    enemy.rig.freezeShell.visible = false;
    enemy.rig.root.visible = false;
    this.kills++;
    this.score += getEnemyBaseStats(enemy.type).score + 150;
    this.audio.playIceShatter();
    this.spawnParticles(enemy.x, enemy.y + 1.1, enemy.z, 0x67e8f9, 22, 9.5);
    this.spawnParticles(enemy.x, enemy.y + 1.2, enemy.z, 0xe0f2fe, 12, 7.5);
    this.hitstopTimer = Math.max(this.hitstopTimer, 0.055);
    this.cameraShake.addImpact(0.55);
    this.showToast('SHATTERED! +150 Cryo Bonus!');
    this.recordKillForRampage();
    this.emitHud();
  }

  private shrinkEnemy(enemy: EnemyEntity): void {
    if (enemy.state === 'dead' || enemy.state === 'frozen' || enemy.type === 'boss') return;
    const alreadyShrunk = !!enemy.shrunk;
    const base = getEnemyBaseStats(enemy.type);
    enemy.shrunk = true;
    enemy.shrinkTimer = 9.0;
    enemy.radius = 0.22;
    enemy.height = base.height * 0.35;
    enemy.speed = base.speed * 0.55;
    enemy.rig.root.scale.setScalar(0.3);
    this.spawnParticles(enemy.x, enemy.y + 0.5, enemy.z, 0x10b981, 14, 5.5);
    if (!alreadyShrunk) {
      const quip = this.quips.trigger('shrink');
      if (!quip) {
        this.showToast('SHRUNK! Step on them to SQUISH!');
      }
    }
    this.emitHud();
  }

  private squishEnemy(enemy: EnemyEntity): void {
    if (enemy.state === 'dead') return;
    enemy.state = 'dead';
    enemy.squished = true;
    enemy.shrunk = false;
    enemy.shrinkTimer = 0;
    enemy.hp = 0;
    enemy.deadTimer = 0;
    enemy.crouching = false;
    enemy.rig.chargeOrb.visible = false;
    enemy.rig.freezeShell.visible = false;
    enemy.rig.root.scale.set(0.52, 0.1, 0.52);
    this.kills++;
    this.score += getEnemyBaseStats(enemy.type).score + 100;
    this.audio.playSquish();
    this.spawnParticles(enemy.x, enemy.y + 0.25, enemy.z, 0x991b1b, 16, 7.2);
    this.spawnParticles(enemy.x, enemy.y + 0.2, enemy.z, 0x10b981, 8, 4.5);
    this.spawnBloodFloorDecal(enemy.x, enemy.z, enemy.y, 1.45, 0x991b1b, 0.5, 0.45);
    this.hitMarker = 'kill';
    this.hitMarkerTimer = 0.28;
    this.hitstopTimer = Math.max(this.hitstopTimer, 0.04);
    this.cameraShake.addImpact(0.3);
    const quip = this.quips.trigger('squish', { force: true });
    if (!quip) {
      this.showToast('SQUISHED! +100 Stomp Bonus!');
    }
    this.recordKillForRampage();
    this.emitHud();
  }

  private updateShrunkStomp(): void {
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (!e.shrunk || e.state === 'dead' || e.state === 'frozen') continue;
      const distXZ = Math.hypot(this.playerX - e.x, this.playerZ - e.z);
      if (distXZ < 0.95 && this.playerY <= e.y + 1.05 && this.playerY + this.currentPlayerHeight >= e.y) {
        this.squishEnemy(e);
      }
    }
  }

  private resetRampage(): void {
    const wasActive = this.rampageActive;
    this.rampageStreak = 0;
    this.rampageWindowTimer = 0;
    this.rampageTimer = 0;
    this.rampageActive = false;
    if (wasActive) {
      this.audio.setRampageMode(false);
    }
  }

  private recordKillForRampage(): void {
    this.rampageStreak++;
    this.rampageWindowTimer = 7.0;

    if (this.rampageActive) {
      this.rampageTimer = Math.min(20, this.rampageTimer + 4.5);
      this.rampageMaxTimer = Math.max(this.rampageMaxTimer, this.rampageTimer);
    } else if (this.rampageStreak >= 3) {
      this.rampageActive = true;
      this.rampageTimer = 14.0;
      this.rampageMaxTimer = 14.0;
      this.audio.setRampageMode(true);
      this.quips.trigger('big_kill', { force: true });
    }
  }

  private damageEnemy(
    enemy: EnemyEntity,
    amount: number,
    kbX: number,
    kbZ: number,
    isCryo = false,
    impactX?: number,
    impactY?: number,
    impactZ?: number,
    isExplosive = false,
  ): boolean {
    if (enemy.state === 'dead') return false;

    // Any hit on a frozen enemy shatters them immediately!
    if (enemy.state === 'frozen') {
      this.shatterFrozenEnemy(enemy);
      return true;
    }

    enemy.hp -= amount;
    enemy.hitFlashTimer = 0.095;
    enemy.vx += kbX;
    enemy.vz += kbZ;

    // Alert enemy + nearby squadmates & update last-known player coordinates
    enemy.lastSeenX = this.playerX;
    enemy.lastSeenY = this.playerY;
    enemy.lastSeenZ = this.playerZ;
    enemy.memoryTimer = 8.5;
    if (enemy.state === 'idle') {
      enemy.state = 'chase';
    }
    alertNearbyEnemies(this.getEnemyAIContext(), enemy, 16);

    // Freezethrower turns weakened/defeated foes into solid ice statues!
    if (isCryo && enemy.hp <= enemy.maxHp * 0.3) {
      this.freezeEnemy(enemy);
      return false;
    }

    // Apply hit flash emissive spike
    enemy.rig.flashMaterials.forEach((fm) => {
      fm.mat.emissive.setHex(isCryo ? 0x22d3ee : 0xffffff);
      fm.mat.emissiveIntensity = 0.9;
    });

    // Compute splatter impact origin & directional vector (bullet/kick/blast direction)
    const hx = impactX ?? enemy.x;
    const hy = impactY ?? enemy.y + (enemy.type === 'octabrain' ? 1.75 : 1.25);
    const hz = impactZ ?? enemy.z;
    const kbLen = Math.hypot(kbX, kbZ);
    let sprayDirX: number;
    let sprayDirZ: number;
    if (kbLen > 0.05) {
      sprayDirX = kbX / kbLen;
      sprayDirZ = kbZ / kbLen;
    } else {
      const fromPlX = enemy.x - this.playerX;
      const fromPlZ = enemy.z - this.playerZ;
      const dPl = Math.max(0.01, Math.hypot(fromPlX, fromPlZ));
      sprayDirX = fromPlX / dPl;
      sprayDirZ = fromPlZ / dPl;
    }

    if (enemy.hp <= 0) {
      enemy.state = 'dead';
      enemy.shrunk = false;
      enemy.shrinkTimer = 0;
      enemy.deadTimer = 0;
      enemy.crouching = false;
      enemy.rig.chargeOrb.visible = false;
      enemy.rig.freezeShell.visible = false;
      this.kills++;
      this.score += getEnemyBaseStats(enemy.type).score;
      this.audio.playEnemyVocal(enemy.type, 'death');
      this.spawnParticles(enemy.x, enemy.y + 1.1, enemy.z, 0x991b1b, 14, 7.5);
      this.spawnParticles(enemy.x, enemy.y + 1.0, enemy.z, 0xdc2626, 10, 6.2);

      // Visceral kill blood pool + multi-directional wall & floor splatters!
      if (!isCryo) {
        this.spawnBloodSplatter(enemy, hx, hy, hz, sprayDirX, -0.08, sprayDirZ, true, isExplosive);
      }

      if (enemy.type === 'boss') {
        this.audio.playExplosion(1.0);
        this.audio.playBossShockwave();
        this.explosionLight.position.set(enemy.x, enemy.y + 2.0, enemy.z);
        this.explosionLight.intensity = 42;
        this.explosionLightLife = 0.45;
        this.spawnParticles(enemy.x, enemy.y + 2.0, enemy.z, 0x34d399, 28, 11.5);
        this.spawnParticles(enemy.x, enemy.y + 1.5, enemy.z, 0xfbbf24, 24, 10.0);
        this.spawnShockwave(enemy.x, enemy.y + 0.3, enemy.z, 14.0);
        this.cameraShake.addImpact(1.2);
        this.hitstopTimer = Math.max(this.hitstopTimer, 0.085);
        this.quips.trigger('boss_kill', { force: true });
        this.level.onBossDefeated?.();
        if (!this.doorUnlocked) {
          unlockSecurityDoor(this.getInteractablesContext());
        }
        this.showToast(`${this.getBossDisplayName()} DESTROYED! EXIT UNLOCKED!`);
        this.recordKillForRampage();
        this.emitHud();
        return true;
      }

      const wasRampage = this.rampageActive;
      this.recordKillForRampage();
      if (!wasRampage && !this.rampageActive) {
        if (enemy.type === 'octabrain' || enemy.type === 'commander') {
          this.quips.trigger('big_kill');
        } else {
          this.quips.trigger('kill');
        }
      } else if (wasRampage) {
        if (enemy.type === 'octabrain' || enemy.type === 'commander') {
          this.quips.trigger('big_kill');
        } else {
          this.quips.trigger('kill');
        }
      }
      this.emitHud();
      return true;
    }

    // Visceral non-lethal hit splatter onto behind-wall & floor
    if (!isCryo) {
      this.spawnBloodSplatter(enemy, hx, hy, hz, sprayDirX, -0.1, sprayDirZ, false, isExplosive);
    }

    // Smart pain-reflex dodge: agile enemies evade sideways when shot!
    if (
      enemy.type !== 'sentry' &&
      enemy.type !== 'boss' &&
      enemy.dodgeCooldown <= 0 &&
      enemy.state !== 'evade' &&
      Math.random() < 0.65
    ) {
      triggerEnemyEvade(
        this.getEnemyAIContext(),
        enemy,
        this.playerX,
        this.playerZ,
        enemy.type === 'trooper' || enemy.type === 'enforcer',
      );
    }

    this.audio.playEnemyVocal(enemy.type, 'hurt');
    return false;
  }

  private damagePlayer(
    amount: number,
    sourceX?: number,
    sourceZ?: number,
    heavyBonus = 0,
    cause = 'Alien Firepower',
  ): void {
    if (this.phase !== 'playing' || amount <= 0 || this.godMode) return;
    // Armor absorbs 55% of incoming damage
    const armorAbsorb = Math.min(this.armor, Math.ceil(amount * 0.55));
    this.armor -= armorAbsorb;
    const hpLoss = Math.max(1, amount - armorAbsorb);
    this.health = Math.max(0, this.health - hpLoss);
    this.damageTaken += hpLoss;

    const flashBoost = THREE.MathUtils.clamp(0.32 + amount * 0.024, 0.35, 0.92);
    this.damageFlash = Math.min(1, this.damageFlash + flashBoost);
    this.cameraShake.addDamage(
      amount,
      this.playerX,
      this.playerZ,
      this.playerYaw,
      sourceX,
      sourceZ,
      heavyBonus,
    );

    // Emit directional screen-space blood splatter burst
    if (this.onPlayerDamage) {
      let hitSide = 0;
      if (sourceX !== undefined && sourceZ !== undefined) {
        const dx = sourceX - this.playerX;
        const dz = sourceZ - this.playerZ;
        const len = Math.hypot(dx, dz);
        if (len > 0.05) {
          const rightX = Math.cos(this.playerYaw);
          const rightZ = -Math.sin(this.playerYaw);
          hitSide = THREE.MathUtils.clamp((dx * rightX + dz * rightZ) / len, -1, 1);
        }
      }
      const severity = THREE.MathUtils.clamp(amount / 22 + heavyBonus * 0.65, 0.25, 1.45);
      this.onPlayerDamage({
        severity,
        hitSide,
        healthRatio: this.health / Math.max(1, this.maxHealth),
      });
    }

    this.audio.playPlayerHurt();

    if (this.health <= 0) {
      this.phase = 'gameover';
      this.deathCause = cause;
      this.deathQuip =
        this.quips.trigger('player_death', { force: true }) ?? this.quips.pick('player_death');
      this.input.clearMovementAndMouse();
      this.activeHazard = 'none';
      this.underwater = false;
      this.headSubmerged = false;
      this.resetRampage();
      this.audio.setJetpackSound(false);
      this.audio.setUnderwater(false);
      if (document.pointerLockElement) {
        document.exitPointerLock?.();
      }
    } else if (this.health <= 30 && this.lowHealthQuipArmed) {
      this.lowHealthQuipArmed = false;
      this.quips.trigger('low_health');
    }
    this.emitHud();
  }

  private applyHazardDamage(
    amount: number,
    kind: 'toxic' | 'fire',
    sourceX: number,
    sourceZ: number,
  ): void {
    if (this.phase !== 'playing' || amount <= 0 || this.godMode) return;
    // Armor partially shields against acid/heat (35%) while health still ticks down steadily
    const armorAbsorb = Math.min(this.armor, Math.floor(amount * 0.35));
    this.armor -= armorAbsorb;
    const hpLoss = Math.max(1, amount - armorAbsorb);
    this.health = Math.max(0, this.health - hpLoss);
    this.damageTaken += hpLoss;

    this.damageFlash = Math.min(0.65, this.damageFlash + 0.24);
    this.cameraShake.addDamage(
      amount * 0.45,
      this.playerX,
      this.playerZ,
      this.playerYaw,
      sourceX,
      sourceZ,
      0.04,
    );

    if (this.onPlayerDamage) {
      const dx = sourceX - this.playerX;
      const dz = sourceZ - this.playerZ;
      const len = Math.hypot(dx, dz);
      let hitSide = 0;
      if (len > 0.05) {
        const rightX = Math.cos(this.playerYaw);
        const rightZ = -Math.sin(this.playerYaw);
        hitSide = THREE.MathUtils.clamp((dx * rightX + dz * rightZ) / len, -1, 1);
      }
      this.onPlayerDamage({
        severity: kind === 'fire' ? 0.34 : 0.28,
        hitSide,
        healthRatio: this.health / Math.max(1, this.maxHealth),
      });
    }

    this.audio.playHazardTick(kind);

    if (this.health <= 0) {
      this.phase = 'gameover';
      this.deathCause =
        kind === 'toxic' ? 'Melted by Radioactive Waste' : 'Burned in Barrel Wreckage';
      this.deathQuip =
        this.quips.trigger('player_death', { force: true }) ?? this.quips.pick('player_death');
      this.input.clearMovementAndMouse();
      this.activeHazard = 'none';
      this.underwater = false;
      this.headSubmerged = false;
      this.resetRampage();
      this.audio.setJetpackSound(false);
      this.audio.setUnderwater(false);
      if (document.pointerLockElement) {
        document.exitPointerLock?.();
      }
      this.showToast(kind === 'toxic' ? 'Melted by radioactive waste!' : 'Burned in barrel wreckage!');
    } else if (this.health <= 30 && this.lowHealthQuipArmed) {
      this.lowHealthQuipArmed = false;
      this.quips.trigger('low_health');
    }
    this.emitHud();
  }

  private applyDrowningDamage(amount: number): void {
    if (this.phase !== 'playing' || amount <= 0 || this.godMode) return;
    // Drowning bypasses ballistic armor directly to health
    this.health = Math.max(0, this.health - amount);
    this.damageTaken += amount;
    this.damageFlash = Math.min(0.68, this.damageFlash + 0.28);
    this.cameraShake.addImpact(0.18);
    this.audio.playDrowningGasp();

    if (this.onPlayerDamage) {
      this.onPlayerDamage({
        severity: 0.32,
        hitSide: 0,
        healthRatio: this.health / Math.max(1, this.maxHealth),
      });
    }

    if (this.health <= 0) {
      this.phase = 'gameover';
      this.deathCause = 'Drowned in the Deep';
      this.deathQuip =
        this.quips.trigger('player_death', { force: true }) ?? this.quips.pick('player_death');
      this.input.clearMovementAndMouse();
      this.activeHazard = 'none';
      this.underwater = false;
      this.headSubmerged = false;
      this.resetRampage();
      this.audio.setJetpackSound(false);
      this.audio.setUnderwater(false);
      if (document.pointerLockElement) {
        document.exitPointerLock?.();
      }
      this.showToast('Drowned in the deep!');
    }
    this.emitHud();
  }

  // ===========================================================================
  // ANALYTICAL FAST RAYCASTING (Enemies, Barrels, AABB Walls)
  // ===========================================================================
  private rayIntersectsAABB(
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    b: AABBCollider,
    maxDist: number,
  ): number {
    return rayIntersectsAABBShared(ox, oy, oz, dx, dy, dz, b, maxDist);
  }

  private castBulletRay(
    ox: number,
    oy: number,
    oz: number,
    dir: THREE.Vector3,
    maxDist: number,
  ): {
    point: THREE.Vector3;
    hitEnemy?: EnemyEntity;
    hitBarrel?: BarrelEntity;
    hitSecret?: SecretPanelEntity;
    hitDestructible?: DestructiblePropEntity;
    hitTripbomb?: TripbombEntity;
  } {
    let bestT = maxDist;
    let hitEnemy: EnemyEntity | undefined;
    let hitBarrel: BarrelEntity | undefined;
    let hitSecret: SecretPanelEntity | undefined;
    let hitDestructible: DestructiblePropEntity | undefined;
    let hitTripbomb: TripbombEntity | undefined;

    // Ground plane check
    if (dir.y < -0.001) {
      const tg = -oy / dir.y;
      if (tg > 0 && tg < bestT) bestT = tg;
    }

    // Wall colliders (detect secret vent & destructible hits cleanly)
    for (const col of this.level.colliders) {
      if (col.maxY <= col.minY) continue;
      const t = this.rayIntersectsAABB(ox, oy, oz, dir.x, dir.y, dir.z, col, bestT);
      if (t > 0 && t < bestT) {
        bestT = t;
        hitSecret = undefined;
        hitDestructible = undefined;
        if (col.tag) {
          if (col.tag.startsWith('secret:')) {
            const sid = col.tag.slice(7);
            for (let si = 0; si < this.level.secrets.length; si++) {
              const s = this.level.secrets[si];
              if (s.id === sid && !s.opened) {
                hitSecret = s;
                break;
              }
            }
          } else if (col.tag.startsWith('destructible:')) {
            const did = col.tag.slice(13);
            for (let di = 0; di < this.level.destructibles.length; di++) {
              const d = this.level.destructibles[di];
              if (d.id === did && !d.destroyed) {
                hitDestructible = d;
                break;
              }
            }
          }
        }
      }
    }

    // Non-collider destructibles (fire hydrants, streetlamp globes)
    for (let di = 0; di < this.level.destructibles.length; di++) {
      const d = this.level.destructibles[di];
      if (d.destroyed || d.collider) continue;
      const t = this.rayIntersectsAABB(ox, oy, oz, dir.x, dir.y, dir.z, d.bounds, bestT);
      if (t > 0 && t < bestT) {
        bestT = t;
        hitDestructible = d;
        hitSecret = undefined;
      }
    }

    // Active Laser Tripbombs
    for (let ti = 0; ti < this.tripbombs.length; ti++) {
      const tb = this.tripbombs[ti];
      _tripbombBox.minX = tb.x - 0.24;
      _tripbombBox.maxX = tb.x + 0.24;
      _tripbombBox.minY = tb.y - 0.22;
      _tripbombBox.maxY = tb.y + 0.22;
      _tripbombBox.minZ = tb.z - 0.24;
      _tripbombBox.maxZ = tb.z + 0.24;
      const t = this.rayIntersectsAABB(ox, oy, oz, dir.x, dir.y, dir.z, _tripbombBox, bestT);
      if (t > 0 && t < bestT) {
        bestT = t;
        hitTripbomb = tb;
        hitBarrel = undefined;
        hitEnemy = undefined;
        hitSecret = undefined;
        hitDestructible = undefined;
      }
    }

    // Explosive Barrels
    for (const b of this.barrels) {
      if (!b.alive) continue;
      const box: AABBCollider = {
        minX: b.x - 0.5,
        maxX: b.x + 0.5,
        minY: b.y,
        maxY: b.y + 1.25,
        minZ: b.z - 0.5,
        maxZ: b.z + 0.5,
      };
      const t = this.rayIntersectsAABB(ox, oy, oz, dir.x, dir.y, dir.z, box, bestT);
      if (t > 0 && t < bestT) {
        bestT = t;
        hitBarrel = b;
        hitTripbomb = undefined;
        hitEnemy = undefined;
        hitSecret = undefined;
        hitDestructible = undefined;
      }
    }

    // Enemies (generous boomer-shooter hitbox!)
    for (const e of this.enemies) {
      if (e.state === 'dead') continue;
      const r = e.radius + 0.16;
      const box: AABBCollider = {
        minX: e.x - r,
        maxX: e.x + r,
        minY: e.y + (e.type === 'octabrain' || e.type === 'commander' ? 0.9 : 0),
        maxY: e.y + e.height + 0.15,
        minZ: e.z - r,
        maxZ: e.z + r,
      };
      const t = this.rayIntersectsAABB(ox, oy, oz, dir.x, dir.y, dir.z, box, bestT);
      if (t > 0 && t < bestT) {
        bestT = t;
        hitEnemy = e;
        hitBarrel = undefined;
        hitTripbomb = undefined;
        hitSecret = undefined;
        hitDestructible = undefined;
      }
    }

    _vecC.set(ox + dir.x * bestT, oy + dir.y * bestT, oz + dir.z * bestT);
    return { point: _vecC.clone(), hitEnemy, hitBarrel, hitSecret, hitDestructible, hitTripbomb };
  }

  private hasLineOfSight(x1: number, y1: number, z1: number, x2: number, y2: number, z2: number): boolean {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const dz = z2 - z1;
    const dist = Math.hypot(dx, dy, dz);
    if (dist < 0.01) return true;
    const nx = dx / dist;
    const ny = dy / dist;
    const nz = dz / dist;
    for (const col of this.level.colliders) {
      if (col.maxY <= col.minY) continue;
      const t = this.rayIntersectsAABB(x1, y1, z1, nx, ny, nz, col, dist - 0.3);
      if (t > 0.2) return false;
    }
    return true;
  }

  // ===========================================================================
  // MODULE CONTEXT ADAPTERS (Enemy AI & Interactables)
  // ===========================================================================
  private getInteractablesContext(): InteractablesContext {
    return {
      level: this.level,
      textures: this.textures,
      audio: this.audio,
      cameraShake: this.cameraShake,
      hazardZones: this.hazardZones,
      quips: this.quips,
      isSoftwareGl: this.isSoftwareGl,
      barrels: this.barrels,
      pickups: this.pickups,
      playerX: this.playerX,
      playerY: this.playerY,
      playerZ: this.playerZ,
      health: this.health,
      maxHealth: this.maxHealth,
      armor: this.armor,
      maxArmor: this.maxArmor,
      hasBlueKey: this.hasBlueKey,
      hasRedKey: this.hasRedKey,
      doorUnlocked: this.doorUnlocked,
      redDoorUnlocked: this.redDoorUnlocked,
      doorOpenAmount: this.doorOpenAmount,
      activeWeapon: this.activeWeapon,
      activePipeBombsCount: this.pipeBombs.length,
      ownedWeapons: this.ownedWeapons,
      ammo: this.ammo,
      interactPrompt: this.interactPrompt,
      setHealth: (v) => {
        this.health = v;
        if (v > 45) {
          this.lowHealthQuipArmed = true;
        }
      },
      setArmor: (v) => {
        this.armor = v;
      },
      setHasBlueKey: (v: boolean) => {
        this.hasBlueKey = v;
      },
      setHasRedKey: (v: boolean) => {
        this.hasRedKey = v;
      },
      setDoorUnlocked: (v) => {
        this.doorUnlocked = v;
      },
      setRedDoorUnlocked: (v: boolean) => {
        this.redDoorUnlocked = v;
      },
      setDoorOpenAmount: (v) => {
        this.doorOpenAmount = v;
      },
      addScore: (delta) => {
        this.score += delta;
      },
      incrementSecretsFound: () => {
        this.secretsFound++;
      },
      incrementBarrelsBlown: () => {
        this.barrelsBlown++;
      },
      setPickupFlash: (v) => {
        this.pickupFlash = v;
      },
      setInteractPrompt: (v) => {
        this.interactPrompt = v;
      },
      setSecretBanner: (msg) => {
        this.secretBanner = msg;
        this.secretBannerTimer = 3.8;
        this.secretBannerKey++;
      },
      selectWeapon: (id) => this.selectWeapon(id),
      showToast: (msg) => this.showToast(msg),
      emitHud: () => this.emitHud(),
      spawnParticles: (x, y, z, colorHex, count, speed) =>
        this.spawnParticles(x, y, z, colorHex, count, speed),
      triggerExplosion: (x, y, z, radius, maxDamage, fromPlayer) =>
        this.triggerExplosion(x, y, z, radius, maxDamage, fromPlayer),
      triggerSectorComplete: () => this.triggerSectorComplete(),
      activateCameraRadar: (durationSeconds) => this.activateCameraRadar(durationSeconds),
      isCameraRadarActive: () => this.enemyScanTimer > 0,
      collectInventoryItem: (type) => this.collectInventoryItem(type),
      isExitLockedByBoss: () => this.isBossAlive(),
      bossDisplayName: this.getBossDisplayName(),
      damageBossInArena: (amount, x, y, z, reason) => {
        this.spawnParticles(x, y, z, 0x38bdf8, 16, 8.5);
        for (let i = 0; i < this.enemies.length; i++) {
          const boss = this.enemies[i];
          if (boss.type === 'boss' && boss.state !== 'dead') {
            boss.floodStunTimer = 3.2;
            this.spawnParticles(boss.x, boss.y + 2.0, boss.z, 0x38bdf8, 22, 9.5);
            this.spawnParticles(boss.x, boss.y + 1.8, boss.z, 0xfef08a, 14, 7.5);
            this.spawnShockwave(boss.x, boss.y + 0.3, boss.z, 8.5);
            this.damageEnemy(boss, amount, 0, 0, false, boss.x, boss.y + 1.8, boss.z, true);
            this.showToast(reason);
            this.emitHud();
            return;
          }
        }
        this.showToast('FLOODLIGHT PYLON SHATTERED!');
      },
    };
  }

  private setNightVisionVisual(active: boolean): void {
    this.renderer.toneMappingExposure = active ? 1.95 : 1.12;
    if (this.hemiLight) {
      this.hemiLight.intensity = active ? 1.75 : 0.92;
    }
  }

  private cycleInventoryItem(dir: -1 | 1): void {
    if (this.phase !== 'playing') return;
    this.inventory.cycle(dir);
    this.audio.playInventoryCycle();
    this.emitHud();
  }

  private useActiveInventoryItem(): void {
    if (this.phase !== 'playing') return;
    const outcome = this.inventory.useActive({
      health: this.health,
      maxHealth: this.maxHealth,
      playerX: this.playerX,
      playerY: this.playerY,
      playerZ: this.playerZ,
      playerYaw: this.playerYaw,
      healPlayer: (newHealth) => {
        this.health = newHealth;
        this.pickupFlash = 0.45;
        if (newHealth > 45) {
          this.lowHealthQuipArmed = true;
        }
        this.audio.playPickup(false);
      },
      onDeployHolo: (x, y, z, yaw) => {
        if (!this.holoDecoyMesh) {
          this.holoDecoyMesh = createHoloDecoyModel();
          this.dynamicGroup.add(this.holoDecoyMesh);
        }
        this.holoDecoyMesh.position.set(x, y, z);
        this.holoDecoyMesh.rotation.y = yaw;
        this.holoDecoyMesh.visible = true;
        this.audio.playHoloDeploy();
        this.spawnParticles(x, y + 1.0, z, 0x22d3ee, 14, 5.2);
      },
      onNightVisionChanged: (active) => {
        this.setNightVisionVisual(active);
        this.audio.playNightVisionToggle(active);
      },
      onJetpackToggled: (armed) => {
        this.audio.playWeaponSwitch();
        if (!armed) {
          this.jetpackActive = false;
          this.audio.setJetpackSound(false);
        }
      },
      onScubaToggled: () => {
        this.audio.playWeaponSwitch();
      },
      showToast: (msg) => this.showToast(msg),
    });

    if (outcome === 'empty') {
      this.audio.playEmptyClick();
      this.quips.trigger('item_empty');
    } else if (outcome === 'used' || outcome === 'toggled_on') {
      this.quips.trigger('item_use');
    }
    this.emitHud();
  }

  private collectInventoryItem(type: PickupType): string | null {
    if (type === 'item_medkit') {
      if (this.inventory.medkitCharge >= 100) return null;
      const added = this.inventory.collectMedkitReserve(50);
      return `Portable Medkit Reserve +${Math.round(added)}% (Use: ENT / G)`;
    }
    if (type === 'item_holo') {
      if (this.inventory.holoCount >= 5) return null;
      this.inventory.collectHoloDecoy(1);
      return `Holo-Duke Decoy acquired! (${this.inventory.holoCount}/5)`;
    }
    if (type === 'item_nightvision') {
      if (this.inventory.nightVisionBattery >= 100) return null;
      const added = this.inventory.collectNightVisionBattery(60);
      return `Night Vision Battery +${Math.round(added)}%`;
    }
    if (type === 'item_jetpack') {
      if (this.inventory.jetpackFuel >= 100) return null;
      const added = this.inventory.collectJetpackFuel(60);
      return `Jetpack Fuel Tank +${Math.round(added)}% (Toggle: ENT / G)`;
    }
    if (type === 'item_scuba') {
      if (this.inventory.scubaCharge >= 100) return null;
      const added = this.inventory.collectScuba(100);
      return `Scuba Gear Tank +${Math.round(added)}% O2 (Auto/Toggle: ENT / G)`;
    }
    return null;
  }

  private onNightVisionDepleted = (): void => {
    this.setNightVisionVisual(false);
    this.audio.playNightVisionToggle(false);
    this.showToast('Night Vision battery depleted!');
    this.quips.trigger('item_empty');
  };

  private onHoloExpired = (): void => {
    if (this.holoDecoyMesh) {
      this.holoDecoyMesh.visible = false;
      this.spawnParticles(
        this.inventory.holoDecoy.x,
        this.inventory.holoDecoy.y + 1.0,
        this.inventory.holoDecoy.z,
        0x22d3ee,
        10,
        4.2,
      );
    }
  };

  private onJetpackDepleted = (): void => {
    this.jetpackActive = false;
    this.audio.setJetpackSound(false);
    this.showToast('Jetpack fuel tank depleted!');
    this.quips.trigger('item_empty');
  };

  private onScubaDepleted = (): void => {
    this.showToast('Scuba tank depleted — surface for air!');
    this.quips.trigger('drowning', { force: true });
  };

  private activateCameraRadar(durationSeconds: number): number {
    this.enemyScanTimer = Math.max(this.enemyScanTimer, durationSeconds);
    let aliveCount = 0;
    for (let i = 0; i < this.enemies.length; i++) {
      if (this.enemies[i].state !== 'dead') aliveCount++;
    }
    this.emitHud();
    return aliveCount;
  }

  private getEnemyAIContext(): EnemyAIContext {
    _decoyTarget.active = this.inventory.holoDecoy.active;
    _decoyTarget.x = this.inventory.holoDecoy.x;
    _decoyTarget.y = this.inventory.holoDecoy.y;
    _decoyTarget.z = this.inventory.holoDecoy.z;

    return {
      enemies: this.enemies,
      barrels: this.barrels,
      projectiles: this.projectiles,
      pipeBombs: this.pipeBombs,
      projAssets: this.projAssets,
      dynamicGroup: this.dynamicGroup,
      camera: this.camera,
      audio: this.audio,
      difficulty: this.difficulty,
      titleTime: this.titleTime,
      playerX: this.playerX,
      playerY: this.playerY,
      playerZ: this.playerZ,
      playerEyeHeight: this.currentEyeHeight,
      playerVx: this.playerVx,
      playerVy: this.playerVy,
      playerVz: this.playerVz,
      decoyTarget: _decoyTarget,
      hasLineOfSight: (x1, y1, z1, x2, y2, z2) => this.hasLineOfSight(x1, y1, z1, x2, y2, z2),
      resolveHorizontalCollision: (x, z, footY, radius, height) =>
        this.resolveHorizontalCollision(x, z, footY, radius, height),
      getFloorHeightAt: (x, z, currentFootY) => this.getFloorHeightAt(x, z, currentFootY),
      damagePlayer: (amount, sourceX, sourceZ, heavyBonus, cause) =>
        this.damagePlayer(amount, sourceX, sourceZ, heavyBonus, cause),
      shatterFrozenEnemy: (enemy) => this.shatterFrozenEnemy(enemy),
      flashEnemyMuzzle: (x, y, z, colorHex) => this.flashEnemyMuzzle(x, y, z, colorHex),
      spawnParticles: (x, y, z, colorHex, count, speed) =>
        this.spawnParticles(x, y, z, colorHex, count, speed),
      spawnTracer: (start, end, colorHex) => this.spawnTracer(start, end, colorHex),
      damageEnemyFromInfight: (victim, attacker, amount) => {
        this.damageEnemy(victim, amount, 0, 0, false);
        if (victim.type !== 'boss') {
          provokeEnemyInfight(this.enemies, victim, attacker.id);
        }
      },
      damageEnemyByWater: (enemy, amount) => {
        return this.damageEnemy(enemy, amount, 0, 0, false);
      },
      sampleWaterAt: (x, footY, z, eyeHeight) =>
        this.waterZones.sampleAt(x, footY, z, eyeHeight),
      isDeepWaterAt: (x, z, minDepth = 1.35) =>
        this.waterZones.isDeepWaterAt(x, z, minDepth),
      spawnEnemy: (type, x, y, z) => this.spawnEnemyInstance(type, x, y, z),
      triggerExplosion: (x, y, z, radius, maxDamage, fromPlayer, ownerEnemyId) =>
        this.triggerExplosion(x, y, z, radius, maxDamage, fromPlayer, ownerEnemyId),
      spawnShockwave: (x, y, z, maxRadius) => this.spawnShockwave(x, y, z, maxRadius),
      showToast: (msg) => this.showToast(msg),
      areFloodlightsActive: () => this.isStadiumFloodlightsActive(),
    };
  }

  private triggerSectorComplete(): void {
    this.audio.playNukeSwitch();
    this.score += 500 + this.health * 5;
    this.automapOpen = false;
    this.resetRampage();
    this.input.clearMovementAndMouse();
    this.audio.setJetpackSound(false);
    this.audio.setUnderwater(false);
    if (document.pointerLockElement) {
      document.exitPointerLock?.();
    }

    const elapsed = Math.floor(this.elapsedSeconds);
    const bestRes = recordBestTime(this.sectorIdx, this.difficulty, elapsed, this.score);
    this.isNewBestTime = bestRes.isNewBest;
    this.bestTimeSeconds = bestRes.bestTime;
    this.previousBestTimeSeconds = bestRes.previousBest;

    const killRatio = this.totalEnemiesInSector > 0 ? this.kills / this.totalEnemiesInSector : 1;
    const secretRatio =
      this.level.secrets.length > 0 ? this.secretsFound / this.level.secrets.length : 1;
    const accuracyRatio = this.shotsFired > 0 ? this.shotsHit / this.shotsFired : 1;
    const isGood = killRatio >= 0.7 && (accuracyRatio >= 0.25 || secretRatio >= 0.4);
    this.completionQuipGrade = isGood ? 'good' : 'bad';
    const cat = isGood ? 'stats_good' : 'stats_bad';
    this.completionQuip =
      this.quips.trigger(cat, { force: true }) ?? this.quips.pick(cat);

    if (!this.sectorCompletionRecorded) {
      this.sectorCompletionRecorded = true;
      this.campaignStats.kills += this.kills;
      this.campaignStats.enemiesTotal += this.totalEnemiesInSector;
      this.campaignStats.secretsFound += this.secretsFound;
      this.campaignStats.secretsTotal += this.level.secrets.length;
      this.campaignStats.shotsFired += this.shotsFired;
      this.campaignStats.shotsHit += this.shotsHit;
      this.campaignStats.damageTaken += this.damageTaken;
      this.campaignStats.barrelsBlown += this.barrelsBlown;
      this.campaignStats.elapsedSeconds += elapsed;
      this.campaignStats.score = this.score;
    }

    if (this.sectorIdx + 1 < SECTORS.length) {
      setUnlockedMaxSector(this.sectorIdx + 1);
    }

    this.phase = this.sectorIdx + 1 >= SECTORS.length ? 'victory' : 'sector_clear';
    this.emitHud();
  }

  // ===========================================================================
  // PHYSICS & COLLISION
  // ===========================================================================
  private getFloorHeightAt(x: number, z: number, currentFootY: number): number {
    return getFloorHeightAtShared(this.level.floorZones, x, z, currentFootY);
  }

  private getCeilingHeightAt(x: number, z: number, footY: number, radius = 0.5): number {
    return getCeilingHeightAtShared(this.level.colliders, x, z, footY, radius);
  }

  private resolveHorizontalCollision(x: number, z: number, footY: number, radius: number, height: number): [number, number] {
    return resolveHorizontalCollisionShared(
      this.level.colliders,
      this.level.bounds,
      x,
      z,
      footY,
      radius,
      height,
      _collPairOut,
    );
  }

  // ===========================================================================
  // PER-FRAME SIMULATION
  // ===========================================================================
  private update(dt: number): void {
    // Animate ambient world props in both Title and Playing states
    this.titleTime += dt;
    for (const fan of this.level.rotatingFans) {
      fan.rotation.y += dt * 4.5;
    }
    // Dynamic flickering neon light map system (broken 90s signs, marquee & asphalt spill) + LAPD lightbars
    this.level.neonLightMaps.update(dt, (pos, hex) => {
      this.spawnParticles(pos.x, pos.y - 0.35, pos.z, hex, 5, 4.2);
    });
    // Bubbling toxic waste puddles & burning barrel spill zones
    this.hazardZones.update(dt, (x, y, z, colorHex, count, speed) => {
      this.spawnParticles(x, y, z, colorHex, count, speed);
    });
    // Animated water volumes & rising underwater bubbles
    this.waterZones.update(dt);
    const flash = Math.sin(this.titleTime * 11) > 0;
    if (this.level.policeLights[0]) this.level.policeLights[0].intensity = flash ? 11 : 1.5;
    if (this.level.policeLights[1]) this.level.policeLights[1].intensity = flash ? 1.5 : 11;

    // Bob & rotate pickups
    for (const p of this.pickups) {
      if (p.collected) continue;
      p.mesh.rotation.y += dt * 2.1;
      p.mesh.position.y = p.baseY + Math.sin(this.titleTime * 3.2 + p.id) * 0.14;
    }

    if (this.phase === 'title' || this.phase === 'credits') {
      // Smooth atmospheric Title/Credits camera pan overlooking the active sector
      const orb = this.level.titleCamOrbit;
      const tgt = this.level.titleCamTarget;
      const angle = this.titleTime * 0.16;
      const cx = Math.cos(angle) * orb.radiusX + orb.centerX;
      const cz = Math.sin(angle) * orb.radiusZ + orb.centerZ;
      const cy = orb.baseY + Math.sin(this.titleTime * 0.35) * 1.1;
      this.camera.position.set(cx, cy, cz);
      this.camera.lookAt(tgt.x, tgt.y, tgt.z);
      // Keep 2.5D enemy sprites facing the panning title camera cleanly with 8-way atlas views
      for (const e of this.enemies) {
        if (e.state !== 'dead') {
          updateEnemySpriteView(e, cx, cz, 0, dt);
        }
      }
      this.emitWeaponOverlay(0, 0);
      return;
    }

    if (this.phase !== 'playing') {
      this.emitWeaponOverlay(0, 0);
      return;
    }

    // Hitstop freeze-frame on heavy impacts
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      this.updateCameraTransform(dt);
      return;
    }

    this.elapsedSeconds += dt;
    this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    this.bootCooldown = Math.max(0, this.bootCooldown - dt);
    this.damageFlash = Math.max(0, this.damageFlash - dt * 2.2);
    this.pickupFlash = Math.max(0, this.pickupFlash - dt * 2.5);

    if (this.hitMarkerTimer > 0) {
      this.hitMarkerTimer -= dt;
      if (this.hitMarkerTimer <= 0) {
        this.hitMarker = 'none';
      }
    }
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) {
        this.toastMessage = null;
      }
    }
    if (this.secretBannerTimer > 0) {
      this.secretBannerTimer -= dt;
      if (this.secretBannerTimer <= 0) {
        this.secretBanner = null;
      }
    }
    if (this.rampageActive) {
      this.rampageTimer -= dt;
      if (this.rampageTimer <= 0) {
        this.resetRampage();
        this.emitHud();
      }
    } else if (this.rampageWindowTimer > 0) {
      this.rampageWindowTimer -= dt;
      if (this.rampageWindowTimer <= 0) {
        this.rampageStreak = 0;
      }
    }

    if (this.enemyScanTimer > 0) {
      this.enemyScanTimer = Math.max(0, this.enemyScanTimer - dt);
    }

    // Continuous fire for held mouse / J key (skip continuous auto-retrigger for Pipe Bomb detonator)
    if ((this.input.mouseDownLeft || this.input.keysHeld.has('KeyJ')) && this.activeWeapon !== 'pipebomb') {
      this.tryFireWeapon();
    }

    const interactCtx = this.getInteractablesContext();
    updateDoorAndSecrets(interactCtx, dt);
    updateInteractables(interactCtx, dt);

    // Fixed 60 Hz deterministic simulation accumulator (platforms, player physics, AI, projectiles)
    this.simAccum = Math.min(this.simAccum + dt, FIXED_SIM_DT * 4);
    while (this.simAccum >= FIXED_SIM_DT) {
      this.simAccum -= FIXED_SIM_DT;
      if (this.phase !== 'playing') break;
      this.stepSimulationFixed(FIXED_SIM_DT);
    }

    this.updateViewmodel(dt);
    this.updateFX(dt);
    this.updateCameraTransform(dt);

    // Throttled HUD sync (25 Hz while Automap is open for smooth player arrow, 12.5 Hz otherwise)
    this.hudEmitAccum += dt;
    const hudInterval = this.automapOpen ? 0.04 : 0.08;
    if (this.hudEmitAccum >= hudInterval) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }
  }

  private stepSimulationFixed(dt: number): void {
    if (this.isMultiplayer && this.netClient) {
      this.stepMultiplayerFixed(dt);
      return;
    }
    const interactCtx = this.getInteractablesContext();
    this.updateMovingPlatformsAndRiders(dt);
    this.updatePlayerMovement(dt);
    this.inventory.update(
      dt,
      this.grounded,
      this.jetpackActive,
      this.headSubmerged,
      this.onNightVisionDepleted,
      this.onHoloExpired,
      this.onJetpackDepleted,
      this.onScubaDepleted,
    );
    this.updateUnderwaterOxygen(dt);
    if (this.holoDecoyMesh && this.inventory.holoDecoy.active) {
      this.holoDecoyMesh.rotation.y += dt * 1.45;
      this.holoDecoyMesh.position.y =
        this.inventory.holoDecoy.y + Math.sin(this.titleTime * 4.5) * 0.04;
    }
    this.updateShrunkStomp();
    updateEnemiesAI(this.getEnemyAIContext(), dt);
    updateBarrels(interactCtx, dt);
    this.updateHazardZones(dt);
    if (this.sectorIdx === 2 && !this.bossPreTriggered && this.playerZ < -46.5 && this.playerY >= 5.2) {
      this.bossPreTriggered = true;
      this.quips.trigger('boss_pre', { force: true });
    }
    const sbHazard = this.level.scoreboardHazardBounds;
    if (
      sbHazard &&
      sbHazard.isActive() &&
      this.playerX >= sbHazard.minX &&
      this.playerX <= sbHazard.maxX &&
      this.playerY >= sbHazard.minY &&
      this.playerY <= sbHazard.maxY &&
      this.playerZ >= sbHazard.minZ &&
      this.playerZ <= sbHazard.maxZ
    ) {
      this.scoreboardHazardTimer -= dt;
      if (this.scoreboardHazardTimer <= 0) {
        this.scoreboardHazardTimer = 0.55;
        this.spawnParticles(this.playerX, this.playerY + 1.0, this.playerZ, 0x38bdf8, 8, 5.2);
        this.spawnParticles(this.playerX, this.playerY + 1.0, this.playerZ, 0xfef08a, 5, 4.4);
        this.damagePlayer(9, 0, sbHazard.minZ, 0.25, 'Scoreboard High-Voltage Grid');
      }
    } else {
      this.scoreboardHazardTimer = 0;
    }
    this.updateProjectiles(dt);
    this.updatePipeBombs(dt);
    this.updateTripbombs(dt);
    updatePickups(interactCtx);
    updateInteractPrompt(interactCtx);
  }

  private stepMultiplayerFixed(dt: number): void {
    const client = this.netClient;
    if (!client) return;

    const keys = this.input.keysHeld;
    const turnSpeed = 2.15;
    if (this.input.isActionHeld('turnLeft') || keys.has('KeyQ')) {
      const step = turnSpeed * dt;
      this.playerYaw += step;
      this.pendingLookDeltaX -= step;
    }
    if (this.input.isActionHeld('turnRight')) {
      const step = turnSpeed * dt;
      this.playerYaw -= step;
      this.pendingLookDeltaX += step;
    }

    let moveForward = 0;
    let moveRight = 0;
    if (this.input.isActionHeld('moveForward')) moveForward += 1;
    if (this.input.isActionHeld('moveBackward')) moveForward -= 1;
    if (this.input.isActionHeld('moveRight')) moveRight += 1;
    if (this.input.isActionHeld('moveLeft')) moveRight -= 1;

    const crouchHeld = this.input.isActionHeld('crouchHold') || keys.has('ControlRight');
    const wantsCrouch = crouchHeld || this.crouchToggled;
    const sprint =
      (this.input.isActionHeld('sprint') || keys.has('ShiftRight')) && !wantsCrouch;
    const jump = this.input.isActionHeld('jump');
    const fire = this.mpFireQueued || this.input.mouseDownLeft || keys.has('KeyJ');
    this.mpFireQueued = false;

    client.sendAndPredictInput({
      moveForward,
      moveRight,
      yaw: this.playerYaw,
      pitch: this.playerPitch,
      sprint,
      jump,
      crouch: wantsCrouch,
      fire,
      weapon: this.activeWeapon,
    });

    const ps = client.predictedState;
    this.playerX = ps.x;
    this.playerY = ps.y;
    this.playerZ = ps.z;
    this.playerVx = ps.vx;
    this.playerVy = ps.vy;
    this.playerVz = ps.vz;
    this.grounded = ps.grounded;
    this.crouchBlend = ps.crouchBlend;
    this.currentPlayerHeight = this.mpShrunk ? 0.72 : ps.currentHeight;
    this.currentEyeHeight = this.mpShrunk ? 0.56 : ps.currentEyeHeight;
    this.underwater = ps.underwater;
    this.headSubmerged = ps.headSubmerged;

    // Sync Co-op door open state from server progress
    const coopProg = client.getCoopProgress();
    if (coopProg) {
      this.hasBlueKey = coopProg.blueKey;
      this.hasRedKey = coopProg.redKey;
      if (coopProg.doorUnlocked && !this.doorUnlocked) {
        this.doorUnlocked = true;
        this.audio.playDoorSlide();
        const doorMat = this.level.doorMesh.material as THREE.MeshStandardMaterial;
        doorMat.map = this.textures.securityDoorOpen;
        doorMat.emissive.setHex(0x16a34a);
        doorMat.needsUpdate = true;
        this.level.doorLight.color.setHex(0x22c55e);
        this.level.doorCollider.minY = -20;
        this.level.doorCollider.maxY = -19;
      }
      if (this.doorUnlocked && this.doorOpenAmount < 1) {
        this.doorOpenAmount = Math.min(1, this.doorOpenAmount + dt * 2.2);
        this.level.doorMesh.position.y = this.level.doorPos.baseY + this.doorOpenAmount * 3.8;
      }
    }

    const speedHoriz = Math.hypot(this.playerVx, this.playerVz);
    const speedRatio = THREE.MathUtils.clamp(speedHoriz / 8.6, 0, 1.42);
    const targetFov = sprint && speedHoriz > 0.5 ? 82 : 76;
    this.currentFov = THREE.MathUtils.damp(this.currentFov, targetFov, 9, dt);
    const targetBobAmp = this.grounded && speedHoriz > 0.35 ? speedRatio : 0;
    this.headBobAmount = THREE.MathUtils.damp(this.headBobAmount, targetBobAmp, 11, dt);
    this.cameraLandDip = THREE.MathUtils.damp(this.cameraLandDip, 0, 13, dt);
    this.stepImpactPulse = THREE.MathUtils.damp(this.stepImpactPulse, 0, 16, dt);

    if (this.grounded && speedHoriz > 0.35) {
      const cadence = 4.6 + speedRatio * 5.9;
      this.walkBobPhase += dt * cadence;
      if (this.walkBobPhase - this.lastStepPhase >= Math.PI) {
        this.lastStepPhase = this.walkBobPhase;
        this.stepImpactPulse = Math.min(1, 0.45 + speedRatio * 0.42);
        this.audio.playFootstep();
      }
    }
    const stepWaveY =
      -Math.abs(Math.sin(this.walkBobPhase)) * 0.072 + Math.sin(this.walkBobPhase * 2) * 0.022;
    this.headBobY = stepWaveY * this.headBobAmount - this.stepImpactPulse * 0.02;
    this.headBobX = Math.cos(this.walkBobPhase) * 0.042 * this.headBobAmount;
    this.headBobRoll = Math.cos(this.walkBobPhase) * 0.012 * this.headBobAmount;

    this.syncRemoteEntities();
  }

  private syncRemoteEntities(): void {
    const client = this.netClient;
    if (!client) return;
    this.ensureRemoteSharedAssets();

    // 1. Remote players (8-angle Hero sprite + Nameplate)
    const remotes = client.getInterpolatedRemotePlayers();
    const seenIds = new Set<string>();
    for (let i = 0; i < remotes.length; i++) {
      const rp = remotes[i];
      seenIds.add(rp.id);
      let rig = this.remotePlayerMeshes.get(rp.id);
      if (!rig) {
        rig = createMultiplayerPlayerSprite(this.textures, rp.name, rp.isHost);
        this.remotePlayerGroup.add(rig.root);
        this.remotePlayerMeshes.set(rp.id, rig);
      }
      rig.root.visible = rp.alive;
      rig.root.position.set(rp.x, rp.y, rp.z);
      if (rp.alive) {
        updateMultiplayerPlayerSprite(
          rig,
          this.camera.position.x,
          this.camera.position.z,
          rp.yaw,
          rp.vx * rp.vx + rp.vz * rp.vz,
          this.titleTime,
          rp.shrunk,
          rp.invuln,
        );
      }
    }
    for (const [id, rig] of this.remotePlayerMeshes.entries()) {
      if (!seenIds.has(id)) {
        this.remotePlayerGroup.remove(rig.root);
        rig.spriteGeo.dispose();
        rig.spriteMat.dispose();
        rig.nameplateMat.dispose();
        rig.nameplateTex.dispose();
        this.remotePlayerMeshes.delete(id);
      }
    }

    // 2. Projectiles
    const projs = client.getProjectiles();
    const seenProjIds = new Set<number>();
    for (let i = 0; i < projs.length; i++) {
      const pr = projs[i];
      seenProjIds.add(pr.id);
      let mesh = this.remoteProjMeshes.get(pr.id);
      if (!mesh) {
        mesh = new THREE.Mesh(this.remoteProjGeo!, this.remoteProjMat!);
        this.remotePlayerGroup.add(mesh);
        this.remoteProjMeshes.set(pr.id, mesh);
      }
      mesh.position.set(pr.x, pr.y, pr.z);
    }
    for (const [pid, mesh] of this.remoteProjMeshes.entries()) {
      if (!seenProjIds.has(pid)) {
        this.remotePlayerGroup.remove(mesh);
        this.remoteProjMeshes.delete(pid);
      }
    }

    // 3. Pickups
    const serverPickups = client.getPickups();
    const seenPickupIds = new Set<number>();
    for (let i = 0; i < serverPickups.length; i++) {
      const pk = serverPickups[i];
      seenPickupIds.add(pk.id);
      let entry = this.remotePickupMeshes.get(pk.id);
      if (!entry) {
        const mesh = createPickupModel(pk.type as PickupType);
        this.remotePlayerGroup.add(mesh);
        entry = { mesh, type: pk.type };
        this.remotePickupMeshes.set(pk.id, entry);
      }
      entry.mesh.visible = pk.active;
      if (pk.active) {
        entry.mesh.position.set(
          pk.x,
          pk.y + 0.55 + Math.sin(this.titleTime * 3.2 + pk.id) * 0.08,
          pk.z,
        );
        entry.mesh.rotation.y = this.titleTime * 2.1;
      }
    }
    for (const [pkId, entry] of this.remotePickupMeshes.entries()) {
      if (!seenPickupIds.has(pkId)) {
        this.remotePlayerGroup.remove(entry.mesh);
        disposeDynamicObject(entry.mesh, this.projAssets);
        this.remotePickupMeshes.delete(pkId);
      }
    }

    // 4. Pipe Bombs
    const pipes = client.getPipeBombs();
    const seenPipeIds = new Set<number>();
    for (let i = 0; i < pipes.length; i++) {
      const pb = pipes[i];
      seenPipeIds.add(pb.id);
      let g = this.remotePipeBombMeshes.get(pb.id);
      if (!g) {
        g = new THREE.Group();
        const cyl = new THREE.Mesh(this.remotePipeGeo!, this.remotePipeMat!);
        const led = new THREE.Mesh(this.remoteProjGeo!, this.remoteProjMat!);
        led.scale.setScalar(0.35);
        led.position.y = 0.2;
        g.add(cyl, led);
        this.remotePlayerGroup.add(g);
        this.remotePipeBombMeshes.set(pb.id, g);
      }
      g.position.set(pb.x, pb.y, pb.z);
      g.rotation.y += 0.04;
    }
    for (const [pbId, g] of this.remotePipeBombMeshes.entries()) {
      if (!seenPipeIds.has(pbId)) {
        this.remotePlayerGroup.remove(g);
        this.remotePipeBombMeshes.delete(pbId);
      }
    }

    // 5. Laser Tripbombs
    const trips = client.getTripbombs();
    const seenTripIds = new Set<number>();
    for (let i = 0; i < trips.length; i++) {
      const tb = trips[i];
      seenTripIds.add(tb.id);
      let entry = this.remoteTripbombMeshes.get(tb.id);
      if (!entry) {
        const group = new THREE.Group();
        const box = new THREE.Mesh(this.remoteTripBoxGeo!, this.remoteTripBoxMat!);
        const beam = new THREE.Mesh(this.remoteTripBeamGeo!, this.remoteTripBeamMat!);
        group.add(box, beam);
        this.remotePlayerGroup.add(group);
        entry = { group, box, beam };
        this.remoteTripbombMeshes.set(tb.id, entry);
      }
      entry.box.position.set(tb.x, tb.y, tb.z);
      const midX = (tb.x + tb.endX) * 0.5;
      const midY = (tb.y + tb.endY) * 0.5;
      const midZ = (tb.z + tb.endZ) * 0.5;
      const dist = Math.hypot(tb.endX - tb.x, tb.endY - tb.y, tb.endZ - tb.z);
      entry.beam.visible = tb.armed;
      entry.beam.position.set(midX, midY, midZ);
      entry.beam.scale.set(1, 1, Math.max(0.1, dist));
      entry.beam.lookAt(tb.endX, tb.endY, tb.endZ);
    }
    for (const [tbId, entry] of this.remoteTripbombMeshes.entries()) {
      if (!seenTripIds.has(tbId)) {
        this.remotePlayerGroup.remove(entry.group);
        this.remoteTripbombMeshes.delete(tbId);
      }
    }

    // 6. Co-op Enemies
    const coopEnemies = client.getCoopEnemies();
    const seenEnemyIds = new Set<number>();
    for (let i = 0; i < coopEnemies.length; i++) {
      const ce = coopEnemies[i];
      seenEnemyIds.add(ce.id);
      let rig = this.remoteCoopEnemyMeshes.get(ce.id);
      if (!rig) {
        rig = createEnemyModel(ce.type as EnemyType, this.textures);
        this.remotePlayerGroup.add(rig.root);
        this.remoteCoopEnemyMeshes.set(ce.id, rig);
      }
      rig.root.visible = ce.alive;
      rig.root.position.set(ce.x, ce.y, ce.z);
      if (ce.alive) {
        rig.root.scale.setScalar(ce.shrunk ? 0.35 : 1.0);
        rig.freezeShell.visible = ce.frozen;
        updateEnemySpriteView(
          rig,
          ce.type as EnemyType,
          this.camera.position.x,
          this.camera.position.z,
          ce.yaw,
          this.titleTime,
          true,
          false,
          ce.frozen,
        );
      }
    }
    for (const [eid, rig] of this.remoteCoopEnemyMeshes.entries()) {
      if (!seenEnemyIds.has(eid)) {
        this.remotePlayerGroup.remove(rig.root);
        disposeDynamicObject(rig.root, this.projAssets);
        this.remoteCoopEnemyMeshes.delete(eid);
      }
    }
  }

  private updateMovingPlatformsAndRiders(dt: number): void {
    const plats = this.level.platforms;
    if (plats.length === 0) return;

    if (this.trainHazardCooldown > 0) {
      this.trainHazardCooldown = Math.max(0, this.trainHazardCooldown - dt);
    }

    let playerRidingIdx = -1;
    for (let i = 0; i < plats.length; i++) {
      if (isEntityOnPlatform(this.playerX, this.playerY, this.playerZ, plats[i])) {
        playerRidingIdx = i;
        break;
      }
    }

    const enemyCount = Math.min(this.enemies.length, this.enemyRidingPlatformBuffer.length);
    for (let j = 0; j < enemyCount; j++) {
      this.enemyRidingPlatformBuffer[j] = -1;
      const e = this.enemies[j];
      if (e.state === 'dead' || e.type === 'octabrain' || e.type === 'commander') continue;
      for (let i = 0; i < plats.length; i++) {
        if (isEntityOnPlatform(e.x, e.y, e.z, plats[i])) {
          this.enemyRidingPlatformBuffer[j] = i;
          break;
        }
      }
    }

    this.platformCallbacks.playerX = this.playerX;
    this.platformCallbacks.playerY = this.playerY;
    this.platformCallbacks.playerZ = this.playerZ;
    this.platformCallbacks.playerGrounded = this.grounded;
    this.platformCallbacks.time = this.titleTime;

    updatePlatforms(plats, dt, this.platformCallbacks);

    if (playerRidingIdx >= 0) {
      const rp = plats[playerRidingIdx];
      if (rp.dy > 0) {
        const ceilCheck = this.getCeilingHeightAt(
          this.playerX,
          this.playerZ,
          this.playerY + rp.dy,
          0.48,
        );
        if (this.playerY + rp.dy + this.currentPlayerHeight > ceilCheck - 0.04) {
          reversePlatform(rp);
          this.playerY = Math.max(0, ceilCheck - this.currentPlayerHeight - 0.04);
          this.audio.playEmptyClick();
        } else {
          this.playerY += rp.dy;
        }
      } else {
        this.playerY += rp.dy;
      }
      this.playerX += rp.dx;
      this.playerZ += rp.dz;
      if (rp.dx !== 0 || rp.dz !== 0) {
        const [rx, rz] = this.resolveHorizontalCollision(
          this.playerX,
          this.playerZ,
          this.playerY,
          PLAYER_RADIUS,
          this.currentPlayerHeight,
        );
        this.playerX = rx;
        this.playerZ = rz;
      }
    }

    // Crush / obstruction safety for descending elevators & moving train impact hazard
    for (let i = 0; i < plats.length; i++) {
      const plat = plats[i];
      if (!plat.isTrain && plat.dy < 0 && i !== playerRidingIdx) {
        const dc = plat.deckCollider;
        if (
          this.playerX >= dc.minX - PLAYER_RADIUS * 0.85 &&
          this.playerX <= dc.maxX + PLAYER_RADIUS * 0.85 &&
          this.playerZ >= dc.minZ - PLAYER_RADIUS * 0.85 &&
          this.playerZ <= dc.maxZ + PLAYER_RADIUS * 0.85 &&
          dc.minY >= this.playerY + 0.3 &&
          dc.minY <= this.playerY + this.currentPlayerHeight + 0.12
        ) {
          reversePlatform(plat);
          this.audio.playEmptyClick();
          this.showToast('Lift obstructed — step clear!');
        }
      }

      if (
        plat.isTrain &&
        i !== playerRidingIdx &&
        Math.abs(plat.vz) > 1.2 &&
        this.trainHazardCooldown <= 0
      ) {
        const hw = (plat.bumperHalfW ?? 2.65) + PLAYER_RADIUS * 0.7;
        const hd = (plat.bumperHalfD ?? 5.65) + PLAYER_RADIUS * 0.7;
        const minY = plat.bumperMinY ?? 0.1;
        const maxY = plat.bumperMaxY ?? 3.45;
        if (
          Math.abs(this.playerX - plat.x) <= hw &&
          Math.abs(this.playerZ - plat.z) <= hd &&
          this.playerY < maxY &&
          this.playerY + this.currentPlayerHeight > minY
        ) {
          this.trainHazardCooldown = 0.75;
          this.audio.playTrainImpact();
          const pushDirX = this.playerX >= plat.x ? 1 : -1;
          const pushDirZ = plat.vz >= 0 ? 1 : -1;
          this.playerVx += pushDirX * 11.5;
          this.playerVz += pushDirZ * 9.5;
          this.playerVy = Math.max(this.playerVy, 4.5);
          this.grounded = false;
          this.damagePlayer(35, plat.x, plat.z, 0.55, 'Struck by Metro Express');
          this.showToast('STRUCK BY METRO EXPRESS!');
        }
      }
    }

    // Sync riding enemies
    for (let j = 0; j < enemyCount; j++) {
      const pIdx = this.enemyRidingPlatformBuffer[j];
      if (pIdx < 0) continue;
      const e = this.enemies[j];
      const ep = plats[pIdx];
      e.x += ep.dx;
      e.y += ep.dy;
      e.z += ep.dz;
      if (ep.dx !== 0 || ep.dz !== 0) {
        const [ex, ez] = this.resolveHorizontalCollision(e.x, e.z, e.y, e.radius, e.height);
        e.x = ex;
        e.z = ez;
      }
      e.rig.root.position.set(e.x, e.y, e.z);
    }
  }

  private updatePlayerMovement(dt: number): void {
    const keys = this.input.keysHeld;
    // Keyboard look support (bound turnLeft/turnRight or fallback KeyQ)
    const turnSpeed = 2.15;
    if (this.input.isActionHeld('turnLeft') || keys.has('KeyQ')) {
      const step = turnSpeed * dt;
      this.playerYaw += step;
      this.pendingLookDeltaX -= step;
    }
    if (this.input.isActionHeld('turnRight')) {
      const step = turnSpeed * dt;
      this.playerYaw -= step;
      this.pendingLookDeltaX += step;
    }

    let moveForward = 0;
    let moveRight = 0;
    if (this.input.isActionHeld('moveForward')) moveForward += 1;
    if (this.input.isActionHeld('moveBackward')) moveForward -= 1;
    if (this.input.isActionHeld('moveRight')) moveRight += 1;
    if (this.input.isActionHeld('moveLeft')) moveRight -= 1;

    // Crouch state & smooth eye/collider height transition with ceiling headroom check
    const crouchHeld = this.input.isActionHeld('crouchHold') || keys.has('ControlRight');
    const wantsCrouch = crouchHeld || this.crouchToggled;
    const ceilBefore = this.getCeilingHeightAt(this.playerX, this.playerZ, this.playerY, 0.5);
    const hasStandingHeadroom = ceilBefore >= this.playerY + PLAYER_STAND_HEIGHT + 0.04;
    const targetCrouch = wantsCrouch || !hasStandingHeadroom ? 1 : 0;

    this.crouchBlend = THREE.MathUtils.damp(this.crouchBlend, targetCrouch, 14, dt);
    const inLowDuct = !hasStandingHeadroom && this.crouchBlend > 0.45;
    if (inLowDuct && !this.wasInCrawlDuct) {
      this.quips.trigger('duck_vent');
    }
    this.wasInCrawlDuct = inLowDuct;

    const maxFitHeight = Number.isFinite(ceilBefore)
      ? Math.max(PLAYER_CROUCH_HEIGHT, ceilBefore - this.playerY - 0.04)
      : PLAYER_STAND_HEIGHT;
    this.currentPlayerHeight = Math.min(
      maxFitHeight,
      THREE.MathUtils.lerp(PLAYER_STAND_HEIGHT, PLAYER_CROUCH_HEIGHT, this.crouchBlend),
    );
    this.currentEyeHeight = Math.min(
      this.currentPlayerHeight - 0.14,
      THREE.MathUtils.lerp(PLAYER_STAND_EYE, PLAYER_CROUCH_EYE, this.crouchBlend),
    );

    // Sample water volume before movement integration
    const waterSample = this.waterZones.sampleAt(
      this.playerX,
      this.playerY,
      this.playerZ,
      this.currentEyeHeight,
    );
    const wasInWater = this.underwater;
    this.underwater = waterSample.inWater;
    this.headSubmerged = waterSample.headSubmerged;
    this.audio.setUnderwater(this.headSubmerged);

    if (!wasInWater && this.underwater && Math.abs(this.playerVy) > 1.4) {
      this.audio.playSplash(Math.abs(this.playerVy) > 4.5);
      this.spawnParticles(this.playerX, waterSample.surfaceY + 0.08, this.playerZ, 0xbae6fd, 12, 4.6);
    }

    const sprinting =
      (this.input.isActionHeld('sprint') || keys.has('ShiftRight')) && this.crouchBlend < 0.35;
    const baseStandSpeed = this.underwater ? (sprinting ? 6.6 : 5.4) : sprinting ? 12.2 : 8.6;
    const maxSpeed = THREE.MathUtils.lerp(baseStandSpeed, this.underwater ? 4.2 : 5.0, this.crouchBlend);

    // Forward & right vectors in XZ plane
    _dir.set(-Math.sin(this.playerYaw), 0, -Math.cos(this.playerYaw));
    _right.set(Math.cos(this.playerYaw), 0, -Math.sin(this.playerYaw));

    let wishX = _dir.x * moveForward + _right.x * moveRight;
    let wishZ = _dir.z * moveForward + _right.z * moveRight;
    const wishLen = Math.hypot(wishX, wishZ);
    if (wishLen > 0.001) {
      wishX = (wishX / wishLen) * maxSpeed;
      wishZ = (wishZ / wishLen) * maxSpeed;
    }

    const accel = this.underwater ? 7.5 : this.grounded ? 14 : 6;
    this.playerVx = THREE.MathUtils.damp(this.playerVx, wishX, accel, dt);
    this.playerVz = THREE.MathUtils.damp(this.playerVz, wishZ, accel, dt);

    // Jump, Swimming Ascend/Descend, & Jetpack Boost
    const jumpHeld = this.input.isActionHeld('jump');
    const jumpJustPressed = jumpHeld && !this.jumpHeldPrev;
    this.jumpHeldPrev = jumpHeld;

    const headroomGap = ceilBefore - (this.playerY + this.currentPlayerHeight);

    if (this.underwater) {
      this.jetpackActive = false;
      this.audio.setJetpackSound(false);
      this.wasJetpackActive = false;

      if (jumpHeld && headroomGap > 0.14) {
        // Near water surface, give a crisp boost to hop out onto ledges/steps
        const nearSurface = this.playerY + 0.55 >= waterSample.surfaceY;
        const targetClimb = nearSurface ? 6.4 : 4.5;
        this.playerVy = THREE.MathUtils.damp(this.playerVy, targetClimb, 10, dt);
      } else if (crouchHeld) {
        this.playerVy = THREE.MathUtils.damp(this.playerVy, -4.5, 10, dt);
      } else {
        // Gentle sink/buoyancy & reduced water gravity
        this.playerVy -= 3.6 * dt;
        this.playerVy = THREE.MathUtils.damp(this.playerVy, -0.55, 3.2, dt);
      }

      if (this.headSubmerged) {
        this.underwaterBubbleTimer -= dt;
        if (this.underwaterBubbleTimer <= 0) {
          this.underwaterBubbleTimer = 0.85 + Math.random() * 0.55;
          this.audio.playUnderwaterBubble();
        }
      }
    } else {
      if (jumpJustPressed && this.grounded && headroomGap > 0.25) {
        if (this.crouchToggled && hasStandingHeadroom) {
          this.crouchToggled = false;
        }
        this.playerVy = 8.4;
        this.grounded = false;
        this.audio.playJump();
      }

      if (
        jumpHeld &&
        !this.grounded &&
        this.inventory.jetpackArmed &&
        this.playerVy < 5.5 &&
        this.inventory.jetpackFuel > 2 &&
        headroomGap > 0.18
      ) {
        this.jetpackActive = true;
        this.playerVy = Math.min(7.0, this.playerVy + 28 * dt);
        this.audio.setJetpackSound(true);
      } else {
        this.jetpackActive = false;
        this.audio.setJetpackSound(false);
      }
      if (this.jetpackActive && !this.wasJetpackActive) {
        this.quips.trigger('jetpack');
      }
      this.wasJetpackActive = this.jetpackActive;

      // Gravity
      this.playerVy -= 22.0 * dt;
    }

    this.playerY += this.playerVy * dt;

    // Horizontal move + smooth wall sliding
    const nextX = this.playerX + this.playerVx * dt;
    const nextZ = this.playerZ + this.playerVz * dt;
    const [rx, rz] = this.resolveHorizontalCollision(
      nextX,
      nextZ,
      this.playerY,
      PLAYER_RADIUS,
      this.currentPlayerHeight,
    );
    this.playerX = rx;
    this.playerZ = rz;

    // Ceiling clamp on upward movement (prevents head clipping under crawl shafts & catwalks)
    const ceilAfter = this.getCeilingHeightAt(this.playerX, this.playerZ, this.playerY, 0.5);
    if (this.playerVy > 0 && this.playerY + this.currentPlayerHeight > ceilAfter - 0.02) {
      const floorSafe = this.getFloorHeightAt(this.playerX, this.playerZ, this.playerY);
      this.playerY = Math.max(floorSafe, ceilAfter - this.currentPlayerHeight - 0.02);
      this.playerVy = 0;
    }

    // Ground & Ramp snap + synced camera & weapon landing compression
    const floorY = this.getFloorHeightAt(this.playerX, this.playerZ, this.playerY);
    if (this.playerY <= floorY) {
      if (!this.wasGrounded && !this.underwater && this.playerVy < -3.5) {
        this.audio.playLand();
        const impact = THREE.MathUtils.clamp(-this.playerVy / 16, 0.2, 1.0);
        this.weaponLandDip = Math.max(this.weaponLandDip, impact * 0.095);
        this.cameraLandDip = Math.max(this.cameraLandDip, impact * 0.22);
      }
      this.playerY = floorY;
      this.playerVy = 0;
      this.grounded = true;
    } else if (this.grounded && !this.underwater && this.playerY - floorY < 0.35 && this.playerVy <= 0) {
      // Smoothly glue to downward ramps
      this.playerY = floorY;
      this.playerVy = 0;
    } else {
      this.grounded = false;
    }
    this.wasGrounded = this.grounded;

    // Dynamic sprint FOV boost (composed with combat shake FOV punch in updateCameraTransform)
    const targetFov = sprinting && wishLen > 0.1 ? 82 : 76;
    this.currentFov = THREE.MathUtils.damp(this.currentFov, targetFov, 9, dt);

    // Authentic 90s physics-driven head-bob oscillator & synced footsteps
    const speedHoriz = Math.hypot(this.playerVx, this.playerVz);
    const speedRatio = THREE.MathUtils.clamp(speedHoriz / 8.6, 0, 1.42);
    const targetBobAmp = this.grounded && speedHoriz > 0.35 ? speedRatio : 0;
    this.headBobAmount = THREE.MathUtils.damp(this.headBobAmount, targetBobAmp, 11, dt);
    this.cameraLandDip = THREE.MathUtils.damp(this.cameraLandDip, 0, 13, dt);
    this.stepImpactPulse = THREE.MathUtils.damp(this.stepImpactPulse, 0, 16, dt);

    if (this.grounded && speedHoriz > 0.35) {
      // Cadence scales directly with actual ground speed (walk -> run -> sprint)
      const cadence = 4.6 + speedRatio * 5.9;
      this.walkBobPhase += dt * cadence;
      if (this.walkBobPhase - this.lastStepPhase >= Math.PI) {
        this.lastStepPhase = this.walkBobPhase;
        this.stepImpactPulse = Math.min(1, 0.45 + speedRatio * 0.42);
        this.audio.playFootstep();
      }
    } else if (this.headBobAmount < 0.04) {
      // Gently align phase to neutral stance once stopped so the next stride starts cleanly
      const nearestStep = Math.round(this.walkBobPhase / Math.PI) * Math.PI;
      this.walkBobPhase = THREE.MathUtils.damp(this.walkBobPhase, nearestStep, 8, dt);
      this.lastStepPhase = this.walkBobPhase;
    }

    // Shared 90s Build-Engine figure-8 head-bob wave (consumed by both camera & weapon!)
    const stepWaveY = -Math.abs(Math.sin(this.walkBobPhase)) * 0.072 + Math.sin(this.walkBobPhase * 2) * 0.022;
    this.headBobY = stepWaveY * this.headBobAmount - this.stepImpactPulse * 0.02;
    this.headBobX = Math.cos(this.walkBobPhase) * 0.042 * this.headBobAmount;
    this.headBobRoll = Math.cos(this.walkBobPhase) * 0.012 * this.headBobAmount;
  }

  private updateUnderwaterOxygen(dt: number): void {
    if (this.headSubmerged) {
      if (!this.inventory.scubaActive && this.inventory.scubaCharge > 1) {
        this.inventory.scubaActive = true;
        this.inventory.syncSnapshots();
        this.audio.playWeaponSwitch();
        this.showToast(`Scuba Gear AUTO-ENGAGED (${Math.round(this.inventory.scubaCharge)}% O2)`);
      }

      if (this.inventory.scubaActive && this.inventory.scubaCharge > 0) {
        this.oxygen = Math.min(100, this.oxygen + 14 * dt);
        this.drowningTickTimer = 0.35;
      } else {
        this.oxygen = Math.max(0, this.oxygen - 8.5 * dt);
        if (this.oxygen <= 28 && this.drowningQuipArmed) {
          this.drowningQuipArmed = false;
          this.quips.trigger('drowning', { force: true });
        }
        if (this.oxygen <= 0) {
          this.drowningTickTimer -= dt;
          if (this.drowningTickTimer <= 0) {
            this.drowningTickTimer = 0.95;
            this.applyDrowningDamage(8);
          }
        }
      }
    } else {
      this.oxygen = Math.min(100, this.oxygen + 30 * dt);
      if (this.oxygen > 55) {
        this.drowningQuipArmed = true;
      }
      this.drowningTickTimer = 0.35;
    }
  }

  private updateViewmodel(dt: number): void {
    this.weaponRecoil = THREE.MathUtils.damp(this.weaponRecoil, 0, 14, dt);
    this.weaponSwapOffset = THREE.MathUtils.damp(this.weaponSwapOffset, 0, 12, dt);
    this.weaponLandDip = THREE.MathUtils.damp(this.weaponLandDip, 0, 11, dt);

    // Per-weapon weight multiplier for distinct 90s handling feel
    const weightMap: Record<WeaponId, number> = {
      pistol: 0.85,
      shotgun: 1.08,
      chaingun: 1.2,
      rpg: 1.32,
      pipebomb: 0.9,
      freezer: 1.12,
      devastator: 1.26,
      shrinker: 1.05,
      tripbomb: 0.85,
    };
    const weight = weightMap[this.activeWeapon];

    // Project horizontal velocity into camera-local forward & strafe axes
    _dir.set(-Math.sin(this.playerYaw), 0, -Math.cos(this.playerYaw));
    _right.set(Math.cos(this.playerYaw), 0, -Math.sin(this.playerYaw));
    const localForward = this.playerVx * _dir.x + this.playerVz * _dir.z;
    const localStrafe = this.playerVx * _right.x + this.playerVz * _right.z;
    const speedHoriz = Math.hypot(this.playerVx, this.playerVz);

    // Smooth locomotion blend (0 when idle, 1 at run, ~1.35 at sprint)
    const targetMoveBlend = this.grounded ? THREE.MathUtils.clamp(speedHoriz / 8.4, 0, 1.35) : 0;
    this.weaponMoveBlend = THREE.MathUtils.damp(this.weaponMoveBlend, targetMoveBlend, 10, dt);

    // Directional strafe banking & forward/back momentum shift
    const targetStrafeTilt = THREE.MathUtils.clamp(localStrafe / 8.6, -1.2, 1.2);
    const targetForwardShift = THREE.MathUtils.clamp(localForward / 10.0, -1.0, 1.2);
    this.weaponStrafeTilt = THREE.MathUtils.damp(this.weaponStrafeTilt, targetStrafeTilt, 10, dt);
    this.weaponForwardShift = THREE.MathUtils.damp(this.weaponForwardShift, targetForwardShift, 9, dt);

    // Airborne vertical lag & jetpack vibration
    const targetAir = this.grounded ? 0 : THREE.MathUtils.clamp(-this.playerVy * 0.0065, -0.055, 0.065);
    this.weaponAirOffset = THREE.MathUtils.damp(this.weaponAirOffset, targetAir, 9, dt);
    const jetJitterX = this.jetpackActive ? Math.sin(this.titleTime * 54) * 0.006 : 0;
    const jetJitterY = this.jetpackActive ? Math.cos(this.titleTime * 48) * 0.005 : 0;

    // Turn / mouse-look rotational weapon inertia lag
    const lookTargetX = THREE.MathUtils.clamp(-this.pendingLookDeltaX * 1.15 * weight, -0.095, 0.095);
    const lookTargetY = THREE.MathUtils.clamp(this.pendingLookDeltaY * 0.95 * weight, -0.07, 0.07);
    this.pendingLookDeltaX = 0;
    this.pendingLookDeltaY = 0;
    this.weaponLookSwayX = THREE.MathUtils.damp(this.weaponLookSwayX, lookTargetX, 11, dt);
    this.weaponLookSwayY = THREE.MathUtils.damp(this.weaponLookSwayY, lookTargetY, 11, dt);

    // Classic 90s Build-Engine / Doom U-arc pendulum stride synced with player head-bob!
    // Uses a slight inertial phase lag (-0.28 rad) behind the camera's step cycle for heavy gun weight.
    const laggedPhase = this.walkBobPhase - 0.28;
    const bobAmp = this.headBobAmount * weight;
    const arcX = Math.cos(laggedPhase) * 0.052 * bobAmp;
    const arcY =
      (-Math.abs(Math.sin(laggedPhase)) * 0.044 + Math.sin(laggedPhase * 2) * 0.012) * bobAmp -
      this.stepImpactPulse * 0.014 * weight;
    const stridePumpZ = Math.sin(laggedPhase * 2) * 0.018 * bobAmp;
    const strideRoll = Math.cos(laggedPhase) * 0.032 * bobAmp;

    // Counter-phase vertical head-bob coupling: gun settles into hand as head rises & drops on footplant
    const headCoupledX = -this.headBobX * 0.55 * weight;
    const headCoupledY = -this.headBobY * 0.42 * weight - this.cameraLandDip * 0.18;
    this.weaponHeadBobX = arcX + headCoupledX;
    this.weaponHeadBobY = arcY + headCoupledY;
    this.weaponBobTilt = THREE.MathUtils.clamp(
      strideRoll * 0.72 - this.weaponStrafeTilt * 0.026 * weight + this.weaponLookSwayX * 0.25,
      -0.065,
      0.065,
    );
    this.weaponBobZoom =
      1 +
      Math.sin(laggedPhase * 2) * 0.016 * bobAmp +
      this.weaponForwardShift * 0.012 * weight -
      this.weaponLandDip * 0.14;

    // Subtle idle breathing drift so weapon feels alive when stationary
    const idleFactor = Math.max(0, 1 - this.headBobAmount);
    const idleX = Math.sin(this.titleTime * 1.6) * 0.004 * idleFactor;
    const idleY = Math.cos(this.titleTime * 2.4) * 0.0045 * idleFactor;

    const posX = idleX - this.weaponStrafeTilt * 0.028 * weight + this.weaponLookSwayX + jetJitterX;
    const posY =
      idleY +
      this.weaponAirOffset -
      this.weaponLandDip -
      this.weaponSwapOffset +
      this.weaponLookSwayY +
      jetJitterY;
    const posZ =
      this.weaponRecoil * 0.24 +
      stridePumpZ +
      this.weaponForwardShift * 0.022 * weight;

    this.viewmodel.root.position.set(
      posX + this.weaponHeadBobX,
      posY + this.weaponHeadBobY,
      posZ,
    );

    // Combined rotational sway: recoil kick + look pitch/yaw lag + strafe & stride roll
    const rotX =
      this.weaponRecoil * 0.42 -
      this.weaponLandDip * 1.35 +
      this.weaponLookSwayY * 1.15 -
      this.weaponForwardShift * 0.028 * weight;
    const rotY = this.weaponLookSwayX * 1.45 - this.weaponStrafeTilt * 0.032 * weight;
    const rotZ =
      strideRoll -
      this.weaponStrafeTilt * 0.068 * weight +
      this.weaponLookSwayX * 0.85;
    this.viewmodel.root.rotation.set(rotX, rotY, rotZ);

    // Shotgun pump animation
    if (this.shotgunPumpTimer > 0) {
      this.shotgunPumpTimer = Math.max(0, this.shotgunPumpTimer - dt);
      const t = 1 - this.shotgunPumpTimer / 0.44;
      const pull = Math.sin(t * Math.PI) * 0.14;
      this.viewmodel.shotgunPump.position.z = -0.22 + pull;
    } else {
      this.viewmodel.shotgunPump.position.z = -0.22;
    }

    // Ripper chaingun barrel spin
    if (this.chaingunSpinSpeed > 0.1) {
      this.chaingunSpinAngle += this.chaingunSpinSpeed * dt;
      this.viewmodel.chaingunBarrels.rotation.z += this.chaingunSpinSpeed * dt;
      this.chaingunSpinSpeed = THREE.MathUtils.damp(this.chaingunSpinSpeed, 0, 5, dt);
    }

    // Pipe Bomb vs Remote Detonator Clacker viewmodel toggle + plunger press
    if (this.activeWeapon === 'pipebomb') {
      const armed = this.pipeBombs.length > 0;
      this.viewmodel.pipeBombHeld.visible = !armed;
      this.viewmodel.pipeDetonator.visible = armed;
      if (this.detonatorPressTimer > 0) {
        this.detonatorPressTimer = Math.max(0, this.detonatorPressTimer - dt);
        const p = Math.sin((1 - this.detonatorPressTimer / 0.22) * Math.PI);
        this.viewmodel.pipeDetonatorPlunger.position.y = 0.14 - p * 0.045;
      } else {
        this.viewmodel.pipeDetonatorPlunger.position.y = 0.14;
      }
    }

    // Freezethrower pulsing rotating cryo coils
    if (this.activeWeapon === 'freezer') {
      this.viewmodel.freezerCoil.rotation.z += dt * 3.8;
    }

    // Dual-Pod Devastator alternating left/right pod recoil
    this.devastatorRecoilL = THREE.MathUtils.damp(this.devastatorRecoilL, 0, 15, dt);
    this.devastatorRecoilR = THREE.MathUtils.damp(this.devastatorRecoilR, 0, 15, dt);
    this.viewmodel.devastatorLeft.position.z = -0.46 + this.devastatorRecoilL;
    this.viewmodel.devastatorRight.position.z = -0.46 + this.devastatorRecoilR;

    // Muzzle flash decay
    if (this.muzzleFlashTimer > 0) {
      this.muzzleFlashTimer -= dt;
      if (this.muzzleFlashTimer <= 0) {
        this.viewmodel.muzzleFlash.visible = false;
        this.muzzleLight.intensity = 0;
      }
    }

    // Mighty Boot quick-kick swing
    if (this.bootKickTimer > 0) {
      this.bootKickTimer = Math.max(0, this.bootKickTimer - dt);
      const p = 1 - this.bootKickTimer / 0.28;
      const thrust = Math.sin(p * Math.PI);
      this.viewmodel.bootGroup.position.set(
        -0.22 + thrust * 0.18,
        -0.68 + thrust * 0.44,
        -0.42 - thrust * 0.42,
      );
      this.viewmodel.bootGroup.rotation.x = thrust * 0.25;
      if (this.bootKickTimer <= 0) {
        this.viewmodel.bootGroup.visible = false;
      }
    }

    // Drive authentic 1996 pixel-art first-person weapon overlay smoothly at 60fps
    this.emitWeaponOverlay(posX, posY);
  }

  private updateCameraTransform(dt: number): void {
    // Project lateral head-bob & directional camera shake along player-local axes
    _dir.set(-Math.sin(this.playerYaw), 0, -Math.cos(this.playerYaw));
    _right.set(Math.cos(this.playerYaw), 0, -Math.sin(this.playerYaw));

    const shake = this.cameraShake.update(dt);

    this.camera.position.set(
      this.playerX + _right.x * (this.headBobX + shake.offsetRight) + _dir.x * shake.offsetForward,
      this.playerY + this.currentEyeHeight + this.headBobY - this.cameraLandDip + shake.offsetUp,
      this.playerZ + _right.z * (this.headBobX + shake.offsetRight) + _dir.z * shake.offsetForward,
    );

    // Smooth physics-synced strafe banking + gait roll + trauma/impulse camera kick
    const strafeRoll = -this.weaponStrafeTilt * 0.018;
    _euler.set(
      this.playerPitch - this.cameraLandDip * 0.16 + shake.pitch,
      this.playerYaw + shake.yaw,
      strafeRoll + this.headBobRoll + shake.roll,
      'YXZ',
    );
    this.camera.quaternion.setFromEuler(_euler);

    // Apply sprint FOV + concussive combat FOV punch cleanly
    const finalFov = THREE.MathUtils.clamp(this.currentFov + shake.fovDelta, 68, 90);
    if (Math.abs(this.camera.fov - finalFov) > 0.05) {
      this.camera.fov = finalFov;
      this.camera.updateProjectionMatrix();
    }
  }

  private flashEnemyMuzzle(x: number, y: number, z: number, colorHex: number): void {
    this.enemyMuzzleLight.color.setHex(colorHex);
    this.enemyMuzzleLight.position.set(x, y, z);
    this.enemyMuzzleLight.intensity = 13;
    this.enemyMuzzleLightLife = 0.085;
  }

  private updateHazardZones(dt: number): void {
    const sample = this.hazardZones.sampleAt(this.playerX, this.playerY, this.playerZ, 0.45);
    if (sample.inHazard && sample.kind !== 'none') {
      const entered = this.activeHazard !== sample.kind;
      if (entered) {
        this.activeHazard = sample.kind;
        // Brief 0.1s contact delay on initial entry, then steady persistent DoT ticks
        this.hazardTickTimer = 0.1;
        this.emitHud();
      } else {
        this.hazardTickTimer -= dt;
      }

      if (this.hazardTickTimer <= 0) {
        this.hazardTickTimer = sample.tickInterval;
        const dmg = Math.max(2, Math.round(sample.damagePerTick * (0.65 + 0.45 * sample.intensity)));
        this.applyHazardDamage(dmg, sample.kind, sample.sourceX, sample.sourceZ);
      }
    } else if (this.activeHazard !== 'none') {
      this.activeHazard = 'none';
      this.hazardTickTimer = 0;
      this.emitHud();
    }
  }

  private updateProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      p.age += dt;
      const prevX = p.x;
      const prevY = p.y;
      const prevZ = p.z;

      // Realistic ballistic gravity drop (rifled slugs & buckshot pellets)
      if (p.gravity !== 0) {
        p.vy -= p.gravity * dt;
      }

      // Gentle psychic homing curve for Octabrain Psi-Rings
      if (p.homing > 0 && !p.fromPlayer && p.age < 1.9) {
        const speed = Math.max(1, Math.hypot(p.vx, p.vy, p.vz));
        const tx = this.playerX - p.x;
        const ty = this.playerY + this.currentEyeHeight * 0.72 - p.y;
        const tz = this.playerZ - p.z;
        const td = Math.max(0.1, Math.hypot(tx, ty, tz));
        const steer = p.homing * dt;
        p.vx += (tx / td) * speed * steer;
        p.vy += (ty / td) * speed * steer;
        p.vz += (tz / td) * speed * steer;
        const newSpd = Math.max(1, Math.hypot(p.vx, p.vy, p.vz));
        p.vx = (p.vx / newSpd) * speed;
        p.vy = (p.vy / newSpd) * speed;
        p.vz = (p.vz / newSpd) * speed;
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.mesh.position.set(p.x, p.y, p.z);

      // Projectile-specific visual orientation, trails & expansion
      if (p.kind === 'rpg' && Math.random() < 0.7) {
        this.spawnParticles(p.x, p.y, p.z, 0xd4d4d8, 1, 1.2);
      } else if (p.kind === 'devastator' && Math.random() < 0.65) {
        this.spawnParticles(p.x, p.y, p.z, 0xf97316, 1, 1.4);
      } else if (p.kind === 'freezer') {
        p.mesh.rotation.x += dt * 11;
        p.mesh.rotation.y += dt * 9;
      } else if (p.kind === 'slug') {
        _projDir.set(p.vx, p.vy, p.vz).normalize();
        p.mesh.quaternion.setFromUnitVectors(_up, _projDir);
        if (Math.random() < 0.55) {
          this.spawnParticles(p.x, p.y, p.z, 0xa1a1aa, 1, 0.9);
        }
      } else if (p.kind === 'buckshot') {
        _projDir.set(p.vx, p.vy, p.vz).normalize();
        p.mesh.quaternion.setFromUnitVectors(_up, _projDir);
      } else if (p.kind === 'psi_ring') {
        // Iconic expanding pulsing psychic shockwave ring!
        const expand = 1.0 + Math.min(1.65, p.age * 1.15);
        p.mesh.scale.setScalar(expand);
        p.mesh.rotation.z += dt * 9.5;
        if (Math.random() < 0.5) {
          this.spawnParticles(p.x, p.y, p.z, 0xc084fc, 1, 1.8);
        }
      } else if (p.kind === 'bio_spike') {
        p.mesh.rotation.y += dt * 16;
      } else if (p.kind === 'shrinker') {
        p.mesh.rotation.z += dt * 12;
        p.mesh.rotation.x += dt * 5;
        if (Math.random() < 0.6) {
          this.spawnParticles(p.x, p.y, p.z, 0x10b981, 1, 1.5);
        }
      } else if (p.kind === 'enemy_grenade') {
        p.mesh.rotation.x += dt * 9;
        p.mesh.rotation.z += dt * 6;
        if (p.fuseTimer !== undefined) {
          p.fuseTimer -= dt;
        }
      } else if (p.kind === 'boss_plasma') {
        p.mesh.rotation.y += dt * 10;
        if (Math.random() < 0.55) {
          this.spawnParticles(p.x, p.y, p.z, 0xf59e0b, 1, 1.8);
        }
      }

      let hit = p.life <= 0 || (p.kind === 'enemy_grenade' && (p.fuseTimer ?? 1) <= 0);
      let hitEnemy: EnemyEntity | undefined;
      let hitBarrel: BarrelEntity | undefined;
      let hitDestructible: DestructiblePropEntity | undefined;
      let hitTripbomb: TripbombEntity | undefined;

      // Ground bounce (Freezethrower cryo bolts, buckshot ricochets & bouncing enemy grenades)
      if (!hit && p.y <= 0.08) {
        if ((p.kind === 'freezer' || p.kind === 'buckshot') && p.bouncesLeft > 0) {
          p.y = 0.09;
          p.vy = Math.abs(p.vy) * (p.kind === 'freezer' ? 0.92 : 0.65);
          p.bouncesLeft--;
          this.spawnParticles(p.x, p.y, p.z, p.kind === 'freezer' ? 0x67e8f9 : 0xfde047, 4, 3.2);
          if (p.kind === 'buckshot') {
            this.audio.playRicochet(Math.hypot(this.playerX - p.x, this.playerZ - p.z));
          }
        } else if (p.kind === 'enemy_grenade') {
          p.y = 0.09;
          if (p.bouncesLeft > 0 && Math.abs(p.vy) > 1.8) {
            p.vy = Math.abs(p.vy) * 0.45;
            p.vx *= 0.68;
            p.vz *= 0.68;
            p.bouncesLeft--;
            this.audio.playGrenadeBounce();
          } else {
            p.vy = 0;
            p.vx *= 0.88;
            p.vz *= 0.88;
          }
        } else {
          hit = true;
        }
      }

      // Wall collision (with bounce reflection & destructible prop hits)
      if (!hit) {
        for (const col of this.level.colliders) {
          if (col.maxY <= col.minY) continue;
          if (
            p.x >= col.minX &&
            p.x <= col.maxX &&
            p.y >= col.minY &&
            p.y <= col.maxY &&
            p.z >= col.minZ &&
            p.z <= col.maxZ
          ) {
            if (col.tag && col.tag.startsWith('destructible:')) {
              const did = col.tag.slice(13);
              for (let di = 0; di < this.level.destructibles.length; di++) {
                const d = this.level.destructibles[di];
                if (d.id === did && !d.destroyed) {
                  hitDestructible = d;
                  break;
                }
              }
            }

            if (
              (p.kind === 'freezer' || p.kind === 'buckshot' || p.kind === 'enemy_grenade') &&
              p.bouncesLeft > 0 &&
              !(hitDestructible && hitDestructible.kind === 'glass')
            ) {
              const damp =
                p.kind === 'freezer' ? 1.0 : p.kind === 'enemy_grenade' ? 0.52 : 0.72;
              if (prevX < col.minX || prevX > col.maxX) {
                p.vx = -p.vx * damp;
                p.x = prevX;
              } else if (prevZ < col.minZ || prevZ > col.maxZ) {
                p.vz = -p.vz * damp;
                p.z = prevZ;
              } else {
                p.vy = -p.vy * damp;
                p.y = prevY;
              }
              p.bouncesLeft--;
              if (hitDestructible && !hitDestructible.destroyed) {
                damageDestructibleProp(
                  this.getInteractablesContext(),
                  hitDestructible,
                  Math.max(8, p.damage),
                  p.x,
                  p.y,
                  p.z,
                );
                hitDestructible = undefined;
              }
              this.spawnParticles(
                p.x,
                p.y,
                p.z,
                p.kind === 'freezer' ? 0x22d3ee : p.kind === 'enemy_grenade' ? 0xf59e0b : 0xfacc15,
                5,
                4.2,
              );
              if (p.kind === 'buckshot') {
                this.audio.playRicochet(Math.hypot(this.playerX - p.x, this.playerZ - p.z));
              } else if (p.kind === 'enemy_grenade') {
                this.audio.playGrenadeBounce();
              }
            } else {
              hit = true;
            }
            break;
          }
        }
      }

      // Non-collider destructibles (hydrants & streetlamp globes)
      if (!hit) {
        for (let di = 0; di < this.level.destructibles.length; di++) {
          const d = this.level.destructibles[di];
          if (d.destroyed || d.collider) continue;
          const b = d.bounds;
          if (
            p.x >= b.minX - 0.12 &&
            p.x <= b.maxX + 0.12 &&
            p.y >= b.minY - 0.12 &&
            p.y <= b.maxY + 0.12 &&
            p.z >= b.minZ - 0.12 &&
            p.z <= b.maxZ + 0.12
          ) {
            hit = true;
            hitDestructible = d;
            break;
          }
        }
      }

      // Active Laser Tripbombs (can be triggered/detonated by gunfire or projectiles)
      if (!hit) {
        for (let ti = 0; ti < this.tripbombs.length; ti++) {
          const tb = this.tripbombs[ti];
          if (Math.hypot(p.x - tb.x, p.y - tb.y, p.z - tb.z) < 0.36) {
            hit = true;
            hitTripbomb = tb;
            break;
          }
        }
      }

      if (p.fromPlayer && !hit) {
        for (const e of this.enemies) {
          if (e.state === 'dead') continue;
          const d = Math.hypot(p.x - e.x, p.z - e.z);
          if (d < e.radius + 0.38 && p.y >= e.y && p.y <= e.y + e.height + 0.3) {
            hit = true;
            hitEnemy = e;
            break;
          }
        }
        if (!hit) {
          for (const b of this.barrels) {
            if (!b.alive) continue;
            if (Math.hypot(p.x - b.x, p.z - b.z) < 0.72 && p.y >= b.y && p.y <= b.y + 1.3) {
              hit = true;
              hitBarrel = b;
              break;
            }
          }
        }
      } else if (!p.fromPlayer && !hit) {
        const hd = this.inventory.holoDecoy;
        if (hd.active) {
          const dHolo = Math.hypot(p.x - hd.x, p.z - hd.z);
          if (dHolo < 0.72 && p.y >= hd.y && p.y <= hd.y + 1.95) {
            hit = true;
            this.spawnParticles(p.x, p.y, p.z, 0x22d3ee, 6, 4.8);
          }
        }
        if (!hit && p.ownerEnemyId !== undefined && p.kind !== 'enemy_grenade') {
          for (let ei = 0; ei < this.enemies.length; ei++) {
            const e = this.enemies[ei];
            if (e.state === 'dead' || e.id === p.ownerEnemyId) continue;
            const dE = Math.hypot(p.x - e.x, p.z - e.z);
            if (dE < e.radius + 0.32 && p.y >= e.y && p.y <= e.y + e.height + 0.2) {
              hit = true;
              this.damageEnemy(e, p.damage, p.vx * 0.08, p.vz * 0.08, false, p.x, p.y, p.z);
              if (e.type !== 'boss') {
                provokeEnemyInfight(this.enemies, e, p.ownerEnemyId);
              }
              break;
            }
          }
        }
        if (!hit) {
          const dPlayer = Math.hypot(p.x - this.playerX, p.z - this.playerZ);
          const hitRad = p.kind === 'psi_ring' ? 0.92 : p.kind === 'boss_plasma' ? 0.85 : 0.68;
          if (dPlayer < hitRad && p.y >= this.playerY && p.y <= this.playerY + this.currentPlayerHeight) {
            hit = true;
            if (p.kind !== 'enemy_grenade') {
              const heavyBonus =
                p.kind === 'psi_ring' || p.kind === 'boss_plasma'
                  ? 0.42
                  : p.kind === 'slug'
                    ? 0.28
                    : 0;
              const projCause =
                p.kind === 'buckshot'
                  ? 'Pig Cop Buckshot'
                  : p.kind === 'slug'
                    ? 'Enforcer Heavy Slug'
                    : p.kind === 'psi_ring'
                      ? 'Octabrain Psychic Blast'
                      : p.kind === 'boss_plasma'
                        ? `${this.getBossDisplayName()} Plasma`
                        : p.kind === 'bio_spike'
                          ? 'Alien Commander Bio-Spike'
                          : 'Alien Laser Bolt';
              this.damagePlayer(
                p.damage,
                p.x - p.vx * 0.08,
                p.z - p.vz * 0.08,
                heavyBonus,
                projCause,
              );
            }
          } else if (
            !p.whizzed &&
            dPlayer < 1.95 &&
            Math.abs(p.y - (this.playerY + this.currentEyeHeight * 0.9)) < 1.3 &&
            (p.kind === 'buckshot' || p.kind === 'slug' || p.kind === 'laser_bolt' || p.kind === 'bio_spike')
          ) {
            // Supersonic near-miss bullet whiz past the player's ears!
            p.whizzed = true;
            this.audio.playBulletWhiz();
          }
        }
      }

      if (hit) {
        if (hitTripbomb) {
          this.detonateTripbomb(hitTripbomb);
        }
        if (p.kind === 'rpg') {
          this.triggerExplosion(p.x, p.y, p.z, 6.4, p.damage, true);
        } else if (p.kind === 'devastator') {
          this.triggerExplosion(p.x, p.y, p.z, 3.8, p.damage, true);
        } else if (p.kind === 'enemy_grenade') {
          this.triggerExplosion(p.x, p.y + 0.15, p.z, 5.4, p.damage, false, p.ownerEnemyId);
        } else {
          if (hitDestructible && !hitDestructible.destroyed) {
            damageDestructibleProp(
              this.getInteractablesContext(),
              hitDestructible,
              Math.max(8, p.damage),
              p.x,
              p.y,
              p.z,
            );
          }
          if (p.kind === 'freezer') {
            this.spawnParticles(p.x, p.y, p.z, 0x22d3ee, 8, 5);
            if (hitEnemy) {
              this.shotsHit++;
              const died = this.damageEnemy(hitEnemy, p.damage, p.vx * 0.12, p.vz * 0.12, true);
              this.hitMarker = died ? 'kill' : 'hit';
              this.hitMarkerTimer = died ? 0.24 : 0.14;
            } else if (hitBarrel) {
              this.shotsHit++;
              damageBarrel(this.getInteractablesContext(), hitBarrel, p.damage);
            }
          } else if (p.kind === 'shrinker') {
            this.spawnParticles(p.x, p.y, p.z, 0x10b981, 10, 5.5);
            if (hitEnemy) {
              this.shotsHit++;
              const died = this.damageEnemy(
                hitEnemy,
                p.damage,
                p.vx * 0.08,
                p.vz * 0.08,
                false,
                p.x,
                p.y,
                p.z,
                false,
              );
              if (!died && hitEnemy.state !== 'dead' && hitEnemy.state !== 'frozen') {
                this.shrinkEnemy(hitEnemy);
              }
              this.hitMarker = died ? 'kill' : 'hit';
              this.hitMarkerTimer = died ? 0.24 : 0.14;
            } else if (hitBarrel) {
              this.shotsHit++;
              damageBarrel(this.getInteractablesContext(), hitBarrel, p.damage);
            }
          } else if (p.kind === 'buckshot' || p.kind === 'slug') {
            this.spawnParticles(p.x, p.y, p.z, 0xfde047, p.kind === 'slug' ? 8 : 4, 4.8);
            this.spawnParticles(p.x, p.y, p.z, 0x71717a, 3, 2.2);
          } else if (p.kind === 'laser_bolt') {
            this.spawnParticles(p.x, p.y, p.z, 0xef4444, 6, 4.2);
          } else if (p.kind === 'boss_plasma') {
            this.spawnParticles(p.x, p.y, p.z, 0xef4444, 10, 5.8);
            this.spawnParticles(p.x, p.y, p.z, 0xfbbf24, 5, 4.2);
          } else if (p.kind === 'psi_ring' || p.kind === 'bio_spike') {
            this.spawnParticles(p.x, p.y, p.z, 0xc084fc, 9, 5.2);
            this.spawnParticles(p.x, p.y, p.z, 0x38bdf8, 4, 3.8);
          }
        }
        this.dynamicGroup.remove(p.mesh);
        disposeDynamicObject(p.mesh, this.projAssets);
        this.projectiles.splice(i, 1);
      }
    }
  }

  private updatePipeBombs(dt: number): void {
    for (let i = this.pipeBombs.length - 1; i >= 0; i--) {
      const pb = this.pipeBombs[i];
      pb.life -= dt;
      // Blink armed red LED using shared materials
      const blink = Math.sin(this.titleTime * 14 + i) > 0;
      pb.ledMesh.material = blink ? this.projAssets.pipeLedOnMat : this.projAssets.pipeLedOffMat;

      if (!pb.grounded) {
        pb.vy -= 20.0 * dt;
        const nx = pb.x + pb.vx * dt;
        const nz = pb.z + pb.vz * dt;
        const ny = pb.y + pb.vy * dt;

        // Horizontal bounce off walls
        let hitWallX = false;
        let hitWallZ = false;
        for (const col of this.level.colliders) {
          if (col.maxY <= col.minY) continue;
          if (ny >= col.minY - 0.15 && ny <= col.maxY + 0.15) {
            if (nx >= col.minX - 0.22 && nx <= col.maxX + 0.22 && pb.z >= col.minZ - 0.22 && pb.z <= col.maxZ + 0.22) {
              hitWallX = true;
            }
            if (pb.x >= col.minX - 0.22 && pb.x <= col.maxX + 0.22 && nz >= col.minZ - 0.22 && nz <= col.maxZ + 0.22) {
              hitWallZ = true;
            }
          }
        }
        if (hitWallX) {
          pb.vx = -pb.vx * 0.45;
          this.audio.playPipeBombBounce();
        } else {
          pb.x = nx;
        }
        if (hitWallZ) {
          pb.vz = -pb.vz * 0.45;
          this.audio.playPipeBombBounce();
        } else {
          pb.z = nz;
        }

        const floorY = this.getFloorHeightAt(pb.x, pb.z, pb.y) + 0.15;
        if (ny <= floorY) {
          pb.y = floorY;
          if (Math.abs(pb.vy) > 2.4) {
            pb.vy = -pb.vy * 0.36;
            pb.vx *= 0.62;
            pb.vz *= 0.62;
            this.audio.playPipeBombBounce();
          } else {
            pb.vy = 0;
            pb.vx = 0;
            pb.vz = 0;
            pb.grounded = true;
          }
        } else {
          pb.y = ny;
          pb.mesh.rotation.x += dt * 7;
          pb.mesh.rotation.z += dt * 5;
        }
        pb.mesh.position.set(pb.x, pb.y, pb.z);
      }

      if (pb.life <= 0) {
        this.dynamicGroup.remove(pb.mesh);
        disposeDynamicObject(pb.mesh, this.projAssets);
        this.pipeBombs.splice(i, 1);
      }
    }
  }

  // ===========================================================================
  // POOLED VISUAL EFFECTS
  // ===========================================================================
  private spawnParticles(x: number, y: number, z: number, colorHex: number, count: number, speed: number): void {
    const intensity = this.settings.graphics.particleIntensity;
    if (intensity <= 0.02) return;
    const targetCount = Math.max(1, Math.round(count * intensity));
    let spawned = 0;
    for (const p of this.particles) {
      if (p.active) continue;
      p.active = true;
      p.mesh.visible = true;
      p.mesh.position.set(x, y, z);
      (p.mesh.material as THREE.MeshBasicMaterial).color.setHex(colorHex);
      p.vx = (Math.random() - 0.5) * speed * 2;
      p.vy = Math.random() * speed * 1.15 + 1.2;
      p.vz = (Math.random() - 0.5) * speed * 2;
      p.maxLife = 0.28 + Math.random() * 0.35;
      p.life = p.maxLife;
      p.baseScale = 0.7 + Math.random() * 1.0;
      p.mesh.scale.setScalar(p.baseScale);
      spawned++;
      if (spawned >= targetCount) break;
    }
  }

  private spawnTracer(start: THREE.Vector3, end: THREE.Vector3, colorHex = 0xffe066): void {
    for (const tr of this.tracers) {
      if (tr.active) continue;
      tr.active = true;
      tr.life = 0.065;
      tr.line.visible = true;
      (tr.line.material as THREE.LineBasicMaterial).color.setHex(colorHex);
      const posAttr = tr.line.geometry.getAttribute('position') as THREE.BufferAttribute;
      posAttr.setXYZ(0, start.x, start.y, start.z);
      posAttr.setXYZ(1, end.x, end.y, end.z);
      posAttr.needsUpdate = true;
      break;
    }
  }

  private spawnShockwave(x: number, y: number, z: number, maxRadius: number): void {
    for (const sw of this.shockwaves) {
      if (sw.active) continue;
      sw.active = true;
      sw.life = sw.maxLife;
      sw.maxRadius = maxRadius;
      sw.mesh.position.set(x, y, z);
      sw.mesh.scale.setScalar(0.3);
      sw.mesh.visible = true;
      break;
    }
  }

  private updateFX(dt: number): void {
    if (this.enemyMuzzleLightLife > 0) {
      this.enemyMuzzleLightLife -= dt;
      this.enemyMuzzleLight.intensity = Math.max(0, (this.enemyMuzzleLightLife / 0.085) * 13);
    }
    if (this.explosionLightLife > 0) {
      this.explosionLightLife -= dt;
      this.explosionLight.intensity = Math.max(0, (this.explosionLightLife / 0.32) * 34);
    }

    for (const p of this.particles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      p.vy -= p.gravity * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y = Math.max(0.06, p.mesh.position.y + p.vy * dt);
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.x += dt * 7;
      p.mesh.rotation.y += dt * 5;
      p.mesh.scale.setScalar(p.baseScale * (p.life / p.maxLife));
    }

    for (const tr of this.tracers) {
      if (!tr.active) continue;
      tr.life -= dt;
      if (tr.life <= 0) {
        tr.active = false;
        tr.line.visible = false;
      }
    }

    for (const sw of this.shockwaves) {
      if (!sw.active) continue;
      sw.life -= dt;
      if (sw.life <= 0) {
        sw.active = false;
        sw.mesh.visible = false;
        continue;
      }
      const progress = 1 - sw.life / sw.maxLife;
      sw.mesh.scale.setScalar(0.3 + progress * sw.maxRadius);
      (sw.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - progress) * 0.85;
    }

    // Update blood splatter decals (seeping pool expansion & slow fade-out)
    for (const d of this.decals) {
      if (!d.active) continue;
      d.age += dt;
      if (d.age >= d.maxAge) {
        d.active = false;
        d.mesh.visible = false;
        continue;
      }
      if (d.growDuration > 0 && d.age < d.growDuration) {
        const t = d.age / d.growDuration;
        const ease = 1 - (1 - t) * (1 - t);
        const sc = THREE.MathUtils.lerp(d.startScale, d.targetScale, ease);
        d.mesh.scale.setScalar(sc);
      }
      const remaining = d.maxAge - d.age;
      if (remaining < 6.0) {
        d.mat.opacity = d.baseOpacity * (remaining / 6.0);
      }
    }

    // Decay MP directional damage indicator arcs & expire old kill-feed lines
    if (this.mpDamageArcs.length > 0) {
      for (let i = this.mpDamageArcs.length - 1; i >= 0; i--) {
        this.mpDamageArcs[i].alpha -= dt * 1.45;
        if (this.mpDamageArcs[i].alpha <= 0) {
          this.mpDamageArcs.splice(i, 1);
        }
      }
    }
    if (this.mpKillFeed.length > 0) {
      const cutoff = Date.now() - 6500;
      if (this.mpKillFeed[0].ts < cutoff) {
        this.mpKillFeed = this.mpKillFeed.filter((k) => k.ts >= cutoff);
      }
    }
  }

  // ===========================================================================
  // PROCEDURAL BLOOD SPLATTER DECAL SYSTEM (Floors, Ramps & Walls)
  // ===========================================================================
  private allocateDecal(): DecalItem {
    const item = this.decals[this.decalCursor];
    this.decalCursor = (this.decalCursor + 1) % this.decals.length;
    this.decalLayer = (this.decalLayer + 1) % 16;
    item.active = true;
    item.age = 0;
    item.maxAge = 58 + Math.random() * 18;
    item.mesh.visible = true;
    return item;
  }

  private getFloorSurfaceAt(
    x: number,
    z: number,
    refY: number,
  ): { y: number; nx: number; ny: number; nz: number } {
    let bestY = 0;
    let nx = 0;
    let ny = 1;
    let nz = 0;

    for (const f of this.level.floorZones) {
      if (x >= f.minX && x <= f.maxX && z >= f.minZ && z <= f.maxZ) {
        let fy = f.y;
        let fnx = 0;
        let fny = 1;
        let fnz = 0;
        if (f.rampAxis === 'x' && f.yStart !== undefined && f.yEnd !== undefined) {
          const span = Math.max(0.001, f.maxX - f.minX);
          const t = THREE.MathUtils.clamp((x - f.minX) / span, 0, 1);
          fy = THREE.MathUtils.lerp(f.yStart, f.yEnd, t);
          const slope = (f.yEnd - f.yStart) / span;
          const inv = 1 / Math.hypot(-slope, 1);
          fnx = -slope * inv;
          fny = inv;
        } else if (f.rampAxis === 'z' && f.yStart !== undefined && f.yEnd !== undefined) {
          const span = Math.max(0.001, f.maxZ - f.minZ);
          const t = THREE.MathUtils.clamp((z - f.minZ) / span, 0, 1);
          fy = THREE.MathUtils.lerp(f.yStart, f.yEnd, t);
          const slope = (f.yEnd - f.yStart) / span;
          const inv = 1 / Math.hypot(-slope, 1);
          fnz = -slope * inv;
          fny = inv;
        }
        if (fy <= refY + 1.25 && fy >= bestY) {
          bestY = fy;
          nx = fnx;
          ny = fny;
          nz = fnz;
        }
      }
    }
    return { y: bestY, nx, ny, nz };
  }

  private castWallDecalRay(
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    maxDist: number,
  ): { x: number; y: number; z: number; nx: number; nz: number; col: AABBCollider } | null {
    let bestT = maxDist;
    let hitCol: AABBCollider | null = null;

    for (const col of this.level.colliders) {
      if (col.maxY <= col.minY) continue;
      // Skip movable security door & breakable/sliding secret barriers so decals never float
      if (col === this.level.doorCollider || (col.tag && col.tag.startsWith('secret:'))) continue;
      const t = this.rayIntersectsAABB(ox, oy, oz, dx, dy, dz, col, bestT);
      if (t > 0.08 && t < bestT) {
        bestT = t;
        hitCol = col;
      }
    }

    if (!hitCol) return null;
    const hx = ox + dx * bestT;
    const hy = oy + dy * bestT;
    const hz = oz + dz * bestT;

    // Identify which vertical wall face was struck
    const dMinX = Math.abs(hx - hitCol.minX);
    const dMaxX = Math.abs(hx - hitCol.maxX);
    const dMinZ = Math.abs(hz - hitCol.minZ);
    const dMaxZ = Math.abs(hz - hitCol.maxZ);
    const dMinY = Math.abs(hy - hitCol.minY);
    const dMaxY = Math.abs(hy - hitCol.maxY);
    const minAll = Math.min(dMinX, dMaxX, dMinZ, dMaxZ, dMinY, dMaxY);

    // Reject top/bottom caps (those are handled by floor projection)
    if (minAll === dMinY || minAll === dMaxY) return null;

    let nx = 0;
    let nz = 0;
    if (minAll === dMinX) nx = -1;
    else if (minAll === dMaxX) nx = 1;
    else if (minAll === dMinZ) nz = -1;
    else nz = 1;

    return { x: hx, y: hy, z: hz, nx, nz, col: hitCol };
  }

  private spawnBloodFloorDecal(
    x: number,
    z: number,
    refY: number,
    targetSize: number,
    tintHex: number,
    startRatio = 1.0,
    growDuration = 0,
  ): void {
    // Keep decal cleanly within active arena floor footprint
    const b = this.level.bounds;
    const cx = THREE.MathUtils.clamp(x, b.minX + 0.8, b.maxX - 0.8);
    const cz = THREE.MathUtils.clamp(z, b.minZ + 0.8, b.maxZ - 0.8);
    const surf = this.getFloorSurfaceAt(cx, cz, refY);
    const d = this.allocateDecal();

    const texList = this.textures.bloodFloorDecals;
    d.mat.map = texList[Math.floor(Math.random() * texList.length)];
    d.mat.color.setHex(tintHex);
    d.baseOpacity = 0.84 + Math.random() * 0.14;
    d.mat.opacity = d.baseOpacity;
    d.mat.needsUpdate = true;

    const lift = 0.015 + this.decalLayer * 0.0014;
    d.mesh.position.set(cx + surf.nx * lift, surf.y + surf.ny * lift, cz + surf.nz * lift);

    // Align plane normal (+Z) to floor/ramp normal, then spin randomly in surface plane
    _vecA.set(surf.nx, surf.ny, surf.nz).normalize();
    d.mesh.quaternion.setFromUnitVectors(_vecB.set(0, 0, 1), _vecA);
    d.mesh.rotateZ(Math.random() * Math.PI * 2);

    d.startScale = targetSize * startRatio;
    d.targetScale = targetSize;
    d.growDuration = growDuration;
    d.mesh.scale.setScalar(d.startScale);
  }

  private spawnBloodWallDecal(
    hitX: number,
    hitY: number,
    hitZ: number,
    nx: number,
    nz: number,
    col: AABBCollider,
    requestedSize: number,
    tintHex: number,
  ): void {
    const faceH = col.maxY - col.minY;
    const faceW = nx !== 0 ? col.maxZ - col.minZ : col.maxX - col.minX;
    if (faceH < 0.45 || faceW < 0.45) return;

    // Clamp decal size and center strictly within the struck wall face (zero overhang!)
    const size = Math.min(requestedSize, faceH * 0.92, faceW * 0.92);
    const half = size * 0.5;
    const clampedY = THREE.MathUtils.clamp(hitY, col.minY + half + 0.03, col.maxY - half - 0.03);
    const clampedX =
      nx === 0
        ? THREE.MathUtils.clamp(hitX, col.minX + half + 0.03, col.maxX - half - 0.03)
        : hitX;
    const clampedZ =
      nz === 0
        ? THREE.MathUtils.clamp(hitZ, col.minZ + half + 0.03, col.maxZ - half - 0.03)
        : hitZ;

    const d = this.allocateDecal();
    const texList = this.textures.bloodWallDecals;
    d.mat.map = texList[Math.floor(Math.random() * texList.length)];
    d.mat.color.setHex(tintHex);
    d.baseOpacity = 0.86 + Math.random() * 0.12;
    d.mat.opacity = d.baseOpacity;
    d.mat.needsUpdate = true;

    const lift = 0.018 + this.decalLayer * 0.0014;
    d.mesh.position.set(clampedX + nx * lift, clampedY, clampedZ + nz * lift);

    // Orient facing outward along wall normal while preserving upright +Y so drips run downward!
    const yaw = Math.atan2(nx, nz);
    d.mesh.rotation.set(0, yaw, (Math.random() - 0.5) * 0.24);

    d.startScale = size * 0.72;
    d.targetScale = size;
    d.growDuration = 0.14;
    d.mesh.scale.setScalar(d.startScale);
  }

  private spawnBloodSplatter(
    enemy: EnemyEntity,
    hitX: number,
    hitY: number,
    hitZ: number,
    dirX: number,
    dirY: number,
    dirZ: number,
    isKill: boolean,
    isExplosive = false,
  ): void {
    const bloodIntensity = this.settings.graphics.bloodIntensity;
    if (bloodIntensity <= 0.02) return;
    const sizeScale = 0.72 + bloodIntensity * 0.28;

    // Rich visceral blood tone per monster (all unmistakably arterial/gore crimson)
    const tint =
      enemy.type === 'pigcop'
        ? 0xffffff
        : enemy.type === 'trooper'
          ? 0xe0bfb2
          : 0xe6b5d8;

    const baseLen = Math.max(0.01, Math.hypot(dirX, dirY, dirZ));
    const ndx = dirX / baseLen;
    const ndy = dirY / baseLen;
    const ndz = dirZ / baseLen;

    if (!isKill) {
      // Non-lethal hit: directional exit-spray toward wall behind enemy + floor splash
      const sx = ndx + (Math.random() - 0.5) * 0.35;
      const sy = ndy + (Math.random() - 0.5) * 0.28;
      const sz = ndz + (Math.random() - 0.5) * 0.35;
      const sLen = Math.max(0.01, Math.hypot(sx, sy, sz));
      const wallHit = this.castWallDecalRay(
        hitX,
        hitY,
        hitZ,
        sx / sLen,
        sy / sLen,
        sz / sLen,
        5.8,
      );
      if (wallHit) {
        const wSize = (0.65 + Math.random() * 0.55) * sizeScale;
        this.spawnBloodWallDecal(
          wallHit.x,
          wallHit.y,
          wallHit.z,
          wallHit.nx,
          wallHit.nz,
          wallHit.col,
          wSize,
          tint,
        );
      }

      // Floor splatter slightly behind hit along bullet exit trajectory
      const spreadDist = 0.55 + Math.random() * 1.15;
      this.spawnBloodFloorDecal(
        enemy.x + ndx * spreadDist + (Math.random() - 0.5) * 0.5,
        enemy.z + ndz * spreadDist + (Math.random() - 0.5) * 0.5,
        enemy.y,
        (0.58 + Math.random() * 0.52) * sizeScale,
        tint,
        0.65,
        0.16,
      );
      return;
    }

    // LETHAL KILL: Organic expanding death blood pool under fallen enemy!
    const poolSize = ((isExplosive ? 2.15 : 1.75) + Math.random() * 0.55) * sizeScale;
    this.spawnBloodFloorDecal(
      enemy.x + ndx * 0.35,
      enemy.z + ndz * 0.35,
      enemy.y,
      poolSize,
      tint,
      0.38,
      1.65,
    );

    // Multi-directional arterial burst spraying nearby walls & surrounding floor!
    const baseRayCount = isExplosive ? 6 : 4;
    const rayCount = Math.max(1, Math.round(baseRayCount * bloodIntensity));
    for (let i = 0; i < rayCount; i++) {
      let rx: number;
      let ry: number;
      let rz: number;
      if (i < 2 && !isExplosive) {
        // First 2 sprays biased strongly along lethal exit vector
        rx = ndx + (Math.random() - 0.5) * 0.55;
        ry = ndy + (Math.random() - 0.35) * 0.38;
        rz = ndz + (Math.random() - 0.5) * 0.55;
      } else {
        // Wide radial gore burst
        const ang = (i / rayCount) * Math.PI * 2 + Math.random() * 0.8;
        rx = Math.cos(ang);
        ry = -0.05 + (Math.random() - 0.5) * 0.45;
        rz = Math.sin(ang);
      }
      const rLen = Math.max(0.01, Math.hypot(rx, ry, rz));
      rx /= rLen;
      ry /= rLen;
      rz /= rLen;

      const wallHit = this.castWallDecalRay(
        hitX,
        hitY,
        hitZ,
        rx,
        ry,
        rz,
        isExplosive ? 7.5 : 6.4,
      );
      if (wallHit) {
        const wSize = (isExplosive ? 1.25 : 0.95) + Math.random() * 0.65;
        this.spawnBloodWallDecal(
          wallHit.x,
          wallHit.y,
          wallHit.z,
          wallHit.nx,
          wallHit.nz,
          wallHit.col,
          wSize,
          tint,
        );
      }

      // Surrounding satellite floor splatter splashes
      const fDist = (isExplosive ? 1.1 : 0.75) + Math.random() * (isExplosive ? 2.4 : 1.75);
      this.spawnBloodFloorDecal(
        enemy.x + rx * fDist,
        enemy.z + rz * fDist,
        enemy.y,
        (isExplosive ? 0.85 : 0.65) + Math.random() * 0.7,
        tint,
        0.55,
        0.24,
      );
    }
  }

  private showToast(message: string): void {
    this.toastMessage = message;
    this.toastTimer = 3.2;
    this.toastKey++;
  }

  private buildAutomapSnapshot(): AutomapSnapshot {
    const secretByTag = new Map(this.level.secrets.map((s) => [`secret:${s.id}`, s]));
    const walls: AutomapRect[] = [];

    for (const col of this.level.colliders) {
      if (col.tag === 'security_door') continue;
      if (col.tag && col.tag.startsWith('keydoor:')) continue;
      if (
        col.tag === 'destructible:l2_train_glass' ||
        (col.tag && (col.tag.startsWith('platform:') || col.tag.startsWith('train:')))
      ) {
        continue;
      }
      if (col.tag && col.tag.startsWith('secret:')) {
        const sec = secretByTag.get(col.tag);
        if (sec && sec.discovered) {
          walls.push({
            minX: col.minX,
            maxX: col.maxX,
            minZ: col.minZ,
            maxZ: col.maxZ,
            kind: 'secret',
          });
        } else {
          // Undiscovered secret doors stay disguised as normal walls on the automap
          walls.push({
            minX: col.minX,
            maxX: col.maxX,
            minZ: col.minZ,
            maxZ: col.maxZ,
            kind: 'wall',
          });
        }
        continue;
      }

      if (col.tag === 'crawl_lintel') {
        walls.push({
          minX: col.minX,
          maxX: col.maxX,
          minZ: col.minZ,
          maxZ: col.maxZ,
          kind: 'crawl',
        });
        continue;
      }

      const isLow = col.maxY < 2.0 || col.minY > 1.8;
      walls.push({
        minX: col.minX,
        maxX: col.maxX,
        minZ: col.minZ,
        maxZ: col.maxZ,
        kind: isLow ? 'low' : 'wall',
      });
    }

    this.automapElevatorsBuffer.length = 0;
    let hasTrain = false;
    for (let i = 0; i < this.level.platforms.length; i++) {
      const p = this.level.platforms[i];
      if (p.isTrain) {
        hasTrain = true;
        this.automapTrainBuffer.minX = p.x - p.halfW;
        this.automapTrainBuffer.maxX = p.x + p.halfW;
        this.automapTrainBuffer.minZ = p.z - p.halfD;
        this.automapTrainBuffer.maxZ = p.z + p.halfD;
        this.automapTrainBuffer.moving = p.state === 'moving_to_end' || p.state === 'moving_to_start';
        this.automapTrainBuffer.warning = p.state === 'warning_to_end' || p.state === 'warning_to_start';
      } else {
        this.automapElevatorsBuffer.push({
          id: p.id,
          minX: p.x - p.halfW,
          maxX: p.x + p.halfW,
          minZ: p.z - p.halfD,
          maxZ: p.z + p.halfD,
          y: p.y,
          minY: Math.min(p.startY, p.endY),
          maxY: Math.max(p.startY, p.endY),
          moving: p.state === 'moving_to_end' || p.state === 'moving_to_start',
        });
      }
    }

    const discoveredSecrets = this.level.secrets
      .filter((s) => s.discovered)
      .map((s) => ({
        name: s.name,
        minX: s.triggerBounds.minX,
        maxX: s.triggerBounds.maxX,
        minZ: s.triggerBounds.minZ,
        maxZ: s.triggerBounds.maxZ,
      }));

    let scannedEnemies: AutomapEnemyMarker[] | undefined;
    if (this.enemyScanTimer > 0) {
      this.automapEnemiesBuffer.length = 0;
      for (let i = 0; i < this.enemies.length; i++) {
        const e = this.enemies[i];
        if (e.state === 'dead') continue;
        this.automapEnemiesBuffer.push({ x: e.x, z: e.z, type: e.type });
      }
      scannedEnemies = this.automapEnemiesBuffer;
    }

    this.automapWaterBuffer.length = 0;
    for (let i = 0; i < this.level.waterZones.length; i++) {
      const wz = this.level.waterZones[i];
      this.automapWaterBuffer.push({
        minX: wz.minX,
        maxX: wz.maxX,
        minZ: wz.minZ,
        maxZ: wz.maxZ,
        label: wz.label,
      });
    }

    this.automapKeyDoorsBuffer.length = 0;
    if (this.level.keyDoors) {
      for (let i = 0; i < this.level.keyDoors.length; i++) {
        const kd = this.level.keyDoors[i];
        this.automapKeyDoorsBuffer.push({
          id: kd.id,
          color: kd.keyColor,
          label: kd.label,
          minX: kd.collider.minX,
          maxX: kd.collider.maxX,
          minZ: kd.collider.minZ,
          maxZ: kd.collider.maxZ,
          unlocked: kd.unlocked,
        });
      }
    }

    this.automapKeyMarkersBuffer.length = 0;
    for (let i = 0; i < this.pickups.length; i++) {
      const p = this.pickups[i];
      if (p.collected) continue;
      if (p.type === 'blue_key' || p.type === 'red_key') {
        this.automapKeyMarkersBuffer.push({
          x: p.x,
          z: p.z,
          color: p.type === 'red_key' ? 'red' : 'blue',
          collected: false,
        });
      }
    }

    return {
      bounds: { ...this.level.bounds },
      playerX: this.playerX,
      playerZ: this.playerZ,
      playerYaw: this.playerYaw,
      door: {
        minX: this.level.doorCollider.minX,
        maxX: this.level.doorCollider.maxX,
        minZ: this.level.doorCollider.minZ,
        maxZ: this.level.doorCollider.maxZ,
        unlocked: this.doorUnlocked,
        keyColor: this.level.exitDoorKeyColor,
      },
      nukeSwitch: {
        x: this.level.nukeSwitchPos.x,
        z: this.level.nukeSwitchPos.z,
      },
      walls,
      discoveredSecrets,
      elevators: this.automapElevatorsBuffer,
      train: hasTrain ? this.automapTrainBuffer : null,
      waterZones: this.automapWaterBuffer,
      keyDoors: this.automapKeyDoorsBuffer,
      keyMarkers: this.automapKeyMarkersBuffer,
      hasBlueKey: this.hasBlueKey,
      hasRedKey: this.hasRedKey,
      enemies: scannedEnemies,
      enemyScanRemaining: this.enemyScanTimer > 0 ? Math.ceil(this.enemyScanTimer) : 0,
    };
  }

  private emitHud(): void {
    const aliveEnemies = this.enemies.reduce((acc, e) => acc + (e.state !== 'dead' ? 1 : 0), 0);
    let bossSnapshot: BossHudSnapshot | null = null;
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (e.type === 'boss' && e.state !== 'dead') {
        const active =
          e.state !== 'idle' ||
          (this.sectorIdx === 2 ? this.playerZ < -46.5 && this.playerY >= 5.0 : this.playerZ < -12);
        if (active) {
          bossSnapshot = {
            name: this.getBossDisplayName(),
            hp: Math.max(0, Math.ceil(e.hp)),
            maxHp: e.maxHp,
            phase: e.bossPhase ?? 1,
            active: true,
          };
        }
        break;
      }
    }

    const sector = SECTORS[this.sectorIdx] ?? SECTORS[0];
    const needBothKeys = this.level.keyDoors && this.level.keyDoors.some((kd) => kd.keyColor === 'red');
    const hasKeysForObjective = needBothKeys ? this.hasBlueKey && this.hasRedKey : this.hasBlueKey;
    const objectiveText = !hasKeysForObjective
      ? this.level.objectiveNeedKey
      : (this.sectorIdx === 2 && this.isBossAlive()) || !this.doorUnlocked
        ? this.level.objectiveNeedDoor
        : this.level.objectiveNeedNuke;
    this.onHudUpdate({
      phase: this.phase,
      sectorIndex: sector.index,
      sectorTitle: sector.title,
      sectorSubtitle: sector.subtitle,
      objectiveText,
      health: Math.ceil(this.health),
      maxHealth: this.maxHealth,
      armor: Math.ceil(this.armor),
      maxArmor: this.maxArmor,
      jetpackFuel: Math.round(this.inventory.jetpackFuel),
      jetpackActive: this.jetpackActive,
      jetpackArmed: this.inventory.jetpackArmed,
      activeItem: this.inventory.getActiveId(),
      inventoryItems: this.inventory.itemsSnapshot,
      nightVisionActive: this.inventory.nightVisionActive,
      nightVisionBattery: Math.round(this.inventory.nightVisionBattery),
      holoDecoyRemaining: this.inventory.holoDecoy.active ? this.inventory.holoDecoy.timer : 0,
      underwater: this.underwater,
      headSubmerged: this.headSubmerged,
      oxygen: Math.round(this.oxygen),
      scubaActive: this.inventory.scubaActive,
      scubaCharge: Math.round(this.inventory.scubaCharge),
      crouching: this.crouchBlend > 0.4,
      automapOpen: this.automapOpen,
      automap: this.automapOpen ? this.buildAutomapSnapshot() : null,
      weapon: this.activeWeapon,
      ownedWeapons: { ...this.ownedWeapons },
      ammo: { ...this.ammo },
      activePipeBombs: this.pipeBombs.length,
      hasBlueKey: this.hasBlueKey,
      hasRedKey: this.hasRedKey,
      doorUnlocked: this.doorUnlocked,
      redDoorUnlocked: this.redDoorUnlocked,
      enemiesRemaining: aliveEnemies,
      enemiesTotal: this.totalEnemiesInSector,
      secretsFound: this.secretsFound,
      secretsTotal: this.level.secrets.length,
      score: this.score,
      kills: this.kills,
      shotsFired: this.shotsFired,
      shotsHit: this.shotsHit,
      damageTaken: this.damageTaken,
      barrelsBlown: this.barrelsBlown,
      elapsedSeconds: Math.floor(this.elapsedSeconds),
      pointerLocked: this.input.pointerLocked,
      interactPrompt: this.interactPrompt,
      toastMessage: this.toastMessage,
      toastKey: this.toastKey,
      secretBanner: this.secretBanner,
      secretBannerKey: this.secretBannerKey,
      hitMarker: this.hitMarker,
      damageFlash: this.damageFlash,
      pickupFlash: this.pickupFlash,
      activeHazard: this.activeHazard,
      rampageActive: this.rampageActive,
      rampageStreak: this.rampageStreak,
      rampageRatio: this.rampageActive
        ? THREE.MathUtils.clamp(this.rampageTimer / Math.max(1, this.rampageMaxTimer), 0, 1)
        : 0,
      themeSongPlaying: this.audio.isThemeSongPlaying(),
      muted: this.audio.isMuted(),
      musicEnabled: this.audio.isMusicEnabled(),
      difficulty: this.difficulty,
      customAudioMap: this.audio.getCustomAudioMap(),
      boss: bossSnapshot,
      volume: this.volume,
      mouseSensitivity: this.mouseSensitivity,
      crosshairStyle: this.crosshairStyle,
      settings: cloneSettings(this.settings),
      deathCause: this.deathCause,
      deathQuip: this.deathQuip,
      completionQuip: this.completionQuip,
      completionQuipGrade: this.completionQuipGrade,
      isNewBestTime: this.isNewBestTime,
      bestTimeSeconds: this.bestTimeSeconds,
      previousBestTimeSeconds: this.previousBestTimeSeconds,
      campaignStats: { ...this.campaignStats },
      fps: Math.round(this.fpsSmoothed),
      frameMs: Number(this.perfFrameMsAvg.toFixed(1)),
      debugEnabled: this.debugEnabled,
      debugMenuOpen: this.debugMenuOpen,
      godMode: this.godMode,
      speechSupported: RetroAudioEngine.isSpeechSupported(),
      pointerLockSupported: this.input.pointerLockSupported,
      pointerLockBlocked: this.pointerLockBlocked,
      loadingSector: this.loadingSector,
      saveSlots: getSaveSlotSummaries(SECTORS.map((s) => s.title)),
      unlockedMaxSector: getUnlockedMaxSector(),
      netStatus: this.netStatus,
      netPingMs: this.netClient?.getPingMs() ?? 0,
      netRoomCode: this.isMultiplayer && this.netClient ? this.netClient.getRoomCode() : null,
      netPlayerCount: this.isMultiplayer && this.netClient ? this.netClient.getPlayerCount() : 0,
      netError: this.netError,
      mpPlayerId: this.netClient?.getPlayerId() ?? null,
      mpIsHost: this.mpIsHost,
      mpHostId: this.mpHostId,
      mpPhase: this.mpPhase,
      mpSettings: {
        mode: this.mpSettings.mode,
        arenaId: this.mpSettings.arenaId,
        fragLimit: this.mpSettings.fragLimit,
        timeLimitSec: this.mpSettings.timeLimitSec,
        weaponRespawn: this.mpSettings.weaponRespawn,
        allowLateJoin: this.mpSettings.allowLateJoin,
      },
      mpLobbyPlayers: this.mpLobbyPlayers,
      mpStandings:
        this.mpPhase === 'ended'
          ? this.mpStandings
          : (this.netClient?.getStandings() ?? []).map((s) => ({
              id: s.id,
              name: s.name,
              isHost: s.isHost,
              muted: s.muted,
              kills: s.kills,
              deaths: s.deaths,
              pingMs: s.pingMs,
            })),
      mpMatchEndReason: this.mpMatchEndReason,
      mpWinnerName: this.mpWinnerName,
      mpTimeRemainingSec: this.netClient?.getMatchTimeRemainingSec() ?? null,
      mpKillFeed: this.mpKillFeed,
      mpChatMessages: this.mpChatMessages,
      mpChatOpen: this.mpChatOpen,
      mpScoreboardOpen: this.mpScoreboardOpen,
      mpDamageArcs: this.mpDamageArcs,
      mpPacketLossPct: this.netClient?.getPacketLossPct() ?? 0,
      mpRespawnTimer: this.mpRespawnTimer,
      mpInvuln: this.mpInvuln,
      mpShrunk: this.mpShrunk,
      mpCoopProgress: this.netClient?.getCoopProgress() ?? null,
      mpKickedReason: this.mpKickedReason,
    });
  }

  // ===========================================================================
  // RENDER LOOP (GPU rAF + Software-WebGL afterDraw Pacing)
  // ===========================================================================
  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = () => {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = (now - this.lastTimestamp) / 1000;
    this.lastTimestamp = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    if (rawDt > 0.0005 && rawDt < 1.0) {
      const instFps = 1 / rawDt;
      this.fpsSmoothed = this.perfSampleCount === 0 ? instFps : this.fpsSmoothed * 0.9 + instFps * 0.1;
    }

    this.update(dt);
    this.renderer.render(this.scene, this.camera);

    const frameMs = performance.now() - now;
    this.perfFrameMsAvg =
      this.perfSampleCount === 0 ? frameMs : this.perfFrameMsAvg * 0.94 + frameMs * 0.06;
    this.perfSampleCount++;

    this.scheduleNextFrame();
  };

  public getPerfMetrics(): {
    avgFrameMs: number;
    drawCalls: number;
    texturesCount: number;
  } {
    return {
      avgFrameMs: Number(this.perfFrameMsAvg.toFixed(2)),
      drawCalls: this.renderer.info.render.calls,
      texturesCount: this.renderer.info.memory.textures,
    };
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.disconnectMultiplayerInternal();

    this.input.dispose();
    window.removeEventListener('resize', this.onResize);
    const dom = this.renderer.domElement;
    dom.removeEventListener('webglcontextlost', this.onContextLost);
    dom.removeEventListener('webglcontextrestored', this.onContextRestored);
    if (typeof window !== 'undefined') {
      const win = window as unknown as { nukeDebug?: () => string };
      if (win.nukeDebug) delete win.nukeDebug;
    }

    this.clearDynamicEntities();
    this.remoteHeadGeo?.dispose();
    this.remoteTorsoGeo?.dispose();
    this.remoteLimbGeo?.dispose();
    this.remoteGunGeo?.dispose();
    this.remoteHeadMat?.dispose();
    this.remoteBootMat?.dispose();
    this.remoteGunMat?.dispose();
    this.remoteProjGeo?.dispose();
    this.remoteProjMat?.dispose();
    disposeSharedProjectileAssets(this.projAssets);
    disposeDynamicObject(this.viewmodel.root);

    this.poolParticleGeo?.dispose();
    for (const p of this.particles) {
      (p.mesh.material as THREE.Material).dispose();
    }
    for (const tr of this.tracers) {
      tr.line.geometry.dispose();
      (tr.line.material as THREE.Material).dispose();
    }
    this.poolShockwaveGeo?.dispose();
    for (const sw of this.shockwaves) {
      (sw.mesh.material as THREE.Material).dispose();
    }
    this.decalGeo?.dispose();
    for (const d of this.decals) {
      d.mat.dispose();
    }
    if (this.skyDomeMesh) {
      this.skyDomeMesh.geometry.dispose();
      (this.skyDomeMesh.material as THREE.Material).dispose();
    }
    if (this.starfieldPoints) {
      this.starfieldPoints.geometry.dispose();
      (this.starfieldPoints.material as THREE.Material).dispose();
    }
    this.scene.environment?.dispose();

    this.waterZones.dispose(this.scene);
    this.hazardZones.dispose();
    this.level.dispose();
    this.audio.dispose();
    this.textures.dispose();
    this.renderer.dispose();
    if (dom.parentNode === this.container) {
      this.container.removeChild(dom);
    }
  }
}
