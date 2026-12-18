import type { CrosshairStyle, GameSettings } from './settings';

export type GamePhase =
  | 'title'
  | 'playing'
  | 'paused'
  | 'sector_clear'
  | 'gameover'
  | 'victory'
  | 'save_load'
  | 'settings'
  | 'credits';

export type Difficulty = 'pieceOfCake' | 'letsRock' | 'comeGetSome';

export type WeaponId =
  | 'pistol'
  | 'shotgun'
  | 'chaingun'
  | 'rpg'
  | 'pipebomb'
  | 'freezer'
  | 'devastator'
  | 'shrinker'
  | 'tripbomb';

export type EnemyType =
  | 'trooper'
  | 'pigcop'
  | 'octabrain'
  | 'enforcer'
  | 'commander'
  | 'sentry'
  | 'boss';

export type CustomAudioSlot =
  | 'music'
  | 'pistol'
  | 'shotgun'
  | 'chaingun'
  | 'rpg'
  | 'pipebomb'
  | 'freezer'
  | 'devastator'
  | 'explosion'
  | 'kick'
  | 'pigcop'
  | 'trooper'
  | 'octabrain'
  | 'enforcer'
  | 'commander'
  | 'sentry'
  | 'boss'
  | 'pickup'
  | 'secret'
  | 'oneliner';

export type PickupType =
  | 'medkit'
  | 'atomic'
  | 'armor'
  | 'shells'
  | 'chaingun_ammo'
  | 'rockets'
  | 'pipebomb_ammo'
  | 'freezer_ammo'
  | 'devastator_ammo'
  | 'shrinker_ammo'
  | 'tripbomb_ammo'
  | 'weapon_pipebomb'
  | 'weapon_freezer'
  | 'weapon_devastator'
  | 'weapon_shrinker'
  | 'weapon_tripbomb'
  | 'item_medkit'
  | 'item_holo'
  | 'item_nightvision'
  | 'item_jetpack'
  | 'item_scuba'
  | 'blue_key'
  | 'red_key';

export type InventoryItemId = 'medkit' | 'holo_decoy' | 'night_vision' | 'jetpack' | 'scuba';

export interface InventoryItemSnapshot {
  id: InventoryItemId;
  name: string;
  shortTag: string;
  charge: number;
  maxCharge: number;
  isCount: boolean;
  active: boolean;
}

export interface WeaponDef {
  id: WeaponId;
  slot: number;
  name: string;
  fireRate: number; // shots per second
  damage: number;
  pellets: number;
  spread: number;
  ammoPerShot: number;
  maxAmmo: number;
  recoilKick: number;
  shake: number;
  isProjectile?: boolean;
  infiniteAmmo?: boolean;
  collectible?: boolean;
}

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  pistol: {
    id: 'pistol',
    slot: 1,
    name: 'M1911 Pistol',
    fireRate: 4.5,
    damage: 18,
    pellets: 1,
    spread: 0.012,
    ammoPerShot: 0,
    maxAmmo: 999,
    recoilKick: 0.14,
    shake: 0.08,
    infiniteAmmo: true,
  },
  shotgun: {
    id: 'shotgun',
    slot: 2,
    name: 'Riot Shotgun',
    fireRate: 1.25,
    damage: 16,
    pellets: 7,
    spread: 0.075,
    ammoPerShot: 1,
    maxAmmo: 50,
    recoilKick: 0.34,
    shake: 0.28,
  },
  chaingun: {
    id: 'chaingun',
    slot: 3,
    name: 'Ripper Cannon',
    fireRate: 11.5,
    damage: 13,
    pellets: 1,
    spread: 0.038,
    ammoPerShot: 1,
    maxAmmo: 200,
    recoilKick: 0.09,
    shake: 0.11,
  },
  rpg: {
    id: 'rpg',
    slot: 4,
    name: 'RPG Launcher',
    fireRate: 1.05,
    damage: 125,
    pellets: 1,
    spread: 0.008,
    ammoPerShot: 1,
    maxAmmo: 24,
    recoilKick: 0.42,
    shake: 0.45,
    isProjectile: true,
  },
  pipebomb: {
    id: 'pipebomb',
    slot: 5,
    name: 'Pipe Bombs',
    fireRate: 2.2,
    damage: 185,
    pellets: 1,
    spread: 0.01,
    ammoPerShot: 1,
    maxAmmo: 16,
    recoilKick: 0.22,
    shake: 0.14,
    isProjectile: true,
    collectible: true,
  },
  freezer: {
    id: 'freezer',
    slot: 6,
    name: 'Freezethrower',
    fireRate: 6.2,
    damage: 24,
    pellets: 1,
    spread: 0.022,
    ammoPerShot: 1,
    maxAmmo: 80,
    recoilKick: 0.13,
    shake: 0.1,
    isProjectile: true,
    collectible: true,
  },
  devastator: {
    id: 'devastator',
    slot: 7,
    name: 'Devastator',
    fireRate: 7.4,
    damage: 54,
    pellets: 1,
    spread: 0.026,
    ammoPerShot: 1,
    maxAmmo: 99,
    recoilKick: 0.21,
    shake: 0.22,
    isProjectile: true,
    collectible: true,
  },
  shrinker: {
    id: 'shrinker',
    slot: 8,
    name: 'Microwave Shrinker',
    fireRate: 3.5,
    damage: 10,
    pellets: 1,
    spread: 0.015,
    ammoPerShot: 1,
    maxAmmo: 50,
    recoilKick: 0.12,
    shake: 0.1,
    isProjectile: true,
    collectible: true,
  },
  tripbomb: {
    id: 'tripbomb',
    slot: 9,
    name: 'Laser Tripbomb',
    fireRate: 1.5,
    damage: 250,
    pellets: 1,
    spread: 0.01,
    ammoPerShot: 1,
    maxAmmo: 10,
    recoilKick: 0.15,
    shake: 0.12,
    collectible: true,
  },
};

export const WEAPON_ORDER: WeaponId[] = [
  'pistol',
  'shotgun',
  'chaingun',
  'rpg',
  'pipebomb',
  'freezer',
  'devastator',
  'shrinker',
  'tripbomb',
];

export interface DifficultyConfig {
  id: Difficulty;
  label: string;
  enemyHpMult: number;
  enemyDmgMult: number;
  enemyFireRateMult: number;
}

export const DIFFICULTIES: Record<Difficulty, DifficultyConfig> = {
  pieceOfCake: {
    id: 'pieceOfCake',
    label: 'Piece of Cake',
    enemyHpMult: 0.78,
    enemyDmgMult: 0.65,
    enemyFireRateMult: 0.78,
  },
  letsRock: {
    id: 'letsRock',
    label: "Let's Rock",
    enemyHpMult: 1.0,
    enemyDmgMult: 1.0,
    enemyFireRateMult: 1.0,
  },
  comeGetSome: {
    id: 'comeGetSome',
    label: 'Come Get Some',
    enemyHpMult: 1.28,
    enemyDmgMult: 1.35,
    enemyFireRateMult: 1.25,
  },
};

export interface SectorConfig {
  index: number;
  title: string;
  subtitle: string;
  spawns: Array<{ type: EnemyType; x: number; y: number; z: number }>;
}

export interface AutomapRect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  kind: 'wall' | 'low' | 'crawl' | 'secret';
}

export interface AutomapEnemyMarker {
  x: number;
  z: number;
  type: EnemyType;
}

export interface AutomapElevatorMarker {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  y: number;
  minY: number;
  maxY: number;
  moving: boolean;
}

export interface AutomapTrainMarker {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  moving: boolean;
  warning: boolean;
}

export interface AutomapWaterMarker {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  label: string;
}

export interface AutomapKeyDoorMarker {
  id: string;
  color: 'blue' | 'red';
  label: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  unlocked: boolean;
}

export interface AutomapKeyMarker {
  color: 'blue' | 'red';
  x: number;
  z: number;
  collected: boolean;
}

export interface AutomapSnapshot {
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  playerX: number;
  playerZ: number;
  playerYaw: number;
  door: { minX: number; maxX: number; minZ: number; maxZ: number; unlocked: boolean; keyColor?: 'blue' | 'red' };
  nukeSwitch: { x: number; z: number };
  walls: AutomapRect[];
  discoveredSecrets: Array<{
    name: string;
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
  }>;
  elevators?: AutomapElevatorMarker[];
  train?: AutomapTrainMarker | null;
  waterZones?: AutomapWaterMarker[];
  keyDoors?: AutomapKeyDoorMarker[];
  keyMarkers?: AutomapKeyMarker[];
  hasBlueKey?: boolean;
  hasRedKey?: boolean;
  enemies?: AutomapEnemyMarker[];
  enemyScanRemaining?: number;
}

export interface BossHudSnapshot {
  active: boolean;
  name: string;
  hp: number;
  maxHp: number;
  phase: 1 | 2 | 3;
}

export interface CampaignStatsSnapshot {
  kills: number;
  enemiesTotal: number;
  secretsFound: number;
  secretsTotal: number;
  shotsFired: number;
  shotsHit: number;
  damageTaken: number;
  barrelsBlown: number;
  elapsedSeconds: number;
  score: number;
}

export interface HudSnapshot {
  phase: GamePhase;
  sectorIndex: number;
  sectorTitle: string;
  sectorSubtitle: string;
  objectiveText: string;
  health: number;
  maxHealth: number;
  armor: number;
  maxArmor: number;
  jetpackFuel: number;
  jetpackActive: boolean;
  jetpackArmed: boolean;
  activeItem: InventoryItemId;
  inventoryItems: InventoryItemSnapshot[];
  nightVisionActive: boolean;
  nightVisionBattery: number;
  holoDecoyRemaining: number;
  underwater: boolean;
  headSubmerged: boolean;
  oxygen: number;
  scubaActive: boolean;
  scubaCharge: number;
  crouching: boolean;
  automapOpen: boolean;
  automap: AutomapSnapshot | null;
  weapon: WeaponId;
  ownedWeapons: Record<WeaponId, boolean>;
  ammo: Record<WeaponId, number>;
  activePipeBombs: number;
  hasBlueKey: boolean;
  hasRedKey: boolean;
  doorUnlocked: boolean;
  redDoorUnlocked: boolean;
  enemiesRemaining: number;
  enemiesTotal: number;
  secretsFound: number;
  secretsTotal: number;
  score: number;
  kills: number;
  shotsFired: number;
  shotsHit: number;
  damageTaken: number;
  barrelsBlown: number;
  elapsedSeconds: number;
  pointerLocked: boolean;
  interactPrompt: string | null;
  toastMessage: string | null;
  toastKey: number;
  secretBanner: string | null;
  secretBannerKey: number;
  hitMarker: 'none' | 'hit' | 'kill';
  damageFlash: number;
  pickupFlash: number;
  activeHazard: 'none' | 'toxic' | 'fire';
  rampageActive: boolean;
  rampageStreak: number;
  rampageRatio: number;
  themeSongPlaying: boolean;
  muted: boolean;
  musicEnabled: boolean;
  difficulty: Difficulty;
  customAudioMap: Partial<Record<CustomAudioSlot, string>>;
  boss?: BossHudSnapshot | null;
  volume: number;
  mouseSensitivity: number;
  crosshairStyle: CrosshairStyle;
  settings: GameSettings;
  deathCause: string | null;
  deathQuip: string | null;
  completionQuip: string | null;
  completionQuipGrade: 'good' | 'bad' | null;
  isNewBestTime: boolean;
  bestTimeSeconds: number | null;
  previousBestTimeSeconds: number | null;
  campaignStats: CampaignStatsSnapshot;
  fps: number;
  frameMs: number;
  debugEnabled: boolean;
  debugMenuOpen: boolean;
  godMode: boolean;
  speechSupported: boolean;
  pointerLockSupported: boolean;
  pointerLockBlocked: boolean;
  loadingSector: boolean;
  saveSlots: Array<{
    slotId: number | 'quick' | 'auto';
    exists: boolean;
    sectorIndex?: number;
    sectorTitle?: string;
    timestamp?: number;
    score?: number;
  }>;
  unlockedMaxSector: number;
  netStatus?: 'offline' | 'connecting' | 'connected' | 'reconnecting' | 'error';
  netPingMs?: number;
  netRoomCode?: string | null;
  netPlayerCount?: number;
  netError?: string | null;
  mpPlayerId?: string | null;
  mpIsHost?: boolean;
  mpHostId?: string;
  mpPhase?: 'lobby' | 'playing' | 'ended';
  mpSettings?: {
    mode: 'deathmatch' | 'coop';
    arenaId: string;
    fragLimit: number;
    timeLimitSec: number;
    weaponRespawn: boolean;
    allowLateJoin: boolean;
  };
  mpLobbyPlayers?: Array<{
    id: string;
    name: string;
    isHost: boolean;
    muted: boolean;
    kills: number;
    deaths: number;
    pingMs: number;
  }>;
  mpStandings?: Array<{
    id: string;
    name: string;
    isHost: boolean;
    muted: boolean;
    kills: number;
    deaths: number;
    pingMs: number;
  }>;
  mpMatchEndReason?: 'fragLimit' | 'timeLimit' | 'coopVictory' | 'hostEnded' | null;
  mpWinnerName?: string | null;
  mpTimeRemainingSec?: number | null;
  mpKillFeed?: Array<{
    id: number;
    attackerName: string;
    victimName: string;
    weapon: string;
    quip?: string;
    ts: number;
  }>;
  mpChatMessages?: Array<{
    id: number;
    senderName: string;
    text: string;
    system?: boolean;
    ts: number;
  }>;
  mpChatOpen?: boolean;
  mpScoreboardOpen?: boolean;
  mpDamageArcs?: Array<{
    id: number;
    angleRad: number;
    alpha: number;
  }>;
  mpPacketLossPct?: number;
  mpRespawnTimer?: number;
  mpInvuln?: boolean;
  mpShrunk?: boolean;
  mpCoopProgress?: {
    blueKey: boolean;
    redKey: boolean;
    doorUnlocked: boolean;
    secretsFound: number;
    enemiesKilled: number;
    enemiesTotal: number;
  } | null;
  mpKickedReason?: string | null;
}

export interface AABBCollider {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  tag?: string;
}

export interface FloorZone {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  y: number;
  // Optional ramp interpolation along axis
  rampAxis?: 'x' | 'z';
  yStart?: number;
  yEnd?: number;
  // Allows recessed basins below y=0 (e.g., drainage canals)
  recessedFloor?: boolean;
}
