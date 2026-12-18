export const NET_PROTOCOL_VERSION = 2;
export const MAX_WS_PAYLOAD_BYTES = 16384;
export const SERVER_TICK_HZ = 60;
export const SNAPSHOT_HZ = 30;
export const INTERPOLATION_BUFFER_MS = 100;
export const MAX_PLAYERS_PER_ROOM = 8;

export type NetMatchMode = 'deathmatch' | 'coop';
export type NetRoomPhase = 'lobby' | 'playing' | 'ended';

export interface CustomArenaPayload {
  id: string;
  name: string;
  colliders: Array<{
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
    minZ: number;
    maxZ: number;
  }>;
  floorZones: Array<{
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
    y: number;
    recessedFloor?: boolean;
  }>;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  spawns: Array<{ x: number; y: number; z: number; yaw: number }>;
  pickups: Array<{ type: string; x: number; y: number; z: number }>;
}

export interface NetRoomSettings {
  mode: NetMatchMode;
  arenaId: string;
  fragLimit: number;
  timeLimitSec: number;
  weaponRespawn: boolean;
  allowLateJoin: boolean;
  customArena?: CustomArenaPayload | null;
}

export interface NetLobbyPlayer {
  id: string;
  name: string;
  isHost: boolean;
  muted: boolean;
  kills: number;
  deaths: number;
  pingMs: number;
}

export interface NetInputPacket {
  v: number;
  type: 'input';
  seq: number;
  clientTime: number;
  moveForward: number;
  moveRight: number;
  yaw: number;
  pitch: number;
  sprint: boolean;
  jump: boolean;
  crouch: boolean;
  fire: boolean;
  weapon: string;
}

export interface NetJoinRoomPacket {
  v: number;
  type: 'joinRoom';
  roomCode: string;
  playerName: string;
  arenaId?: string;
  customArena?: CustomArenaPayload | null;
}

export interface NetPingPacket {
  v: number;
  type: 'ping';
  clientTime: number;
}

export interface NetUpdateRoomSettingsPacket {
  v: number;
  type: 'updateRoomSettings';
  settings: NetRoomSettings;
}

export interface NetStartMatchPacket {
  v: number;
  type: 'startMatch';
}

export interface NetReturnToLobbyPacket {
  v: number;
  type: 'returnToLobby';
}

export interface NetChatPacket {
  v: number;
  type: 'chat';
  text: string;
}

export interface NetKickPlayerPacket {
  v: number;
  type: 'kickPlayer';
  targetId: string;
}

export interface NetMutePlayerPacket {
  v: number;
  type: 'mutePlayer';
  targetId: string;
  muted: boolean;
}

export interface NetDetonatePipeBombsPacket {
  v: number;
  type: 'detonatePipeBombs';
}

export interface NetInteractPacket {
  v: number;
  type: 'interact';
}

export type ClientToServerMessage =
  | NetJoinRoomPacket
  | NetInputPacket
  | NetPingPacket
  | NetUpdateRoomSettingsPacket
  | NetStartMatchPacket
  | NetReturnToLobbyPacket
  | NetChatPacket
  | NetKickPlayerPacket
  | NetMutePlayerPacket
  | NetDetonatePipeBombsPacket
  | NetInteractPacket;

export interface NetPlayerSnapshot {
  id: string;
  name: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  pitch: number;
  crouchBlend: number;
  grounded: boolean;
  hp: number;
  armor: number;
  alive: boolean;
  invuln: boolean;
  shrunk: boolean;
  kills: number;
  deaths: number;
  weapon: string;
  lastAckSeq: number;
  isHost: boolean;
  muted: boolean;
  pingMs: number;
  respawnTimer: number;
}

export interface NetProjectileSnapshot {
  id: number;
  ownerId: string;
  kind: 'rpg' | 'devastator' | 'freezer' | 'shrinker';
  x: number;
  y: number;
  z: number;
}

export interface NetPickupSnapshot {
  id: number;
  type: string;
  x: number;
  y: number;
  z: number;
  active: boolean;
}

export interface NetPipeBombSnapshot {
  id: number;
  ownerId: string;
  x: number;
  y: number;
  z: number;
}

export interface NetTripbombSnapshot {
  id: number;
  ownerId: string;
  x: number;
  y: number;
  z: number;
  endX: number;
  endY: number;
  endZ: number;
  armed: boolean;
}

export interface NetCoopEnemySnapshot {
  id: number;
  type: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  frozen: boolean;
  shrunk: boolean;
}

export interface NetCoopProgress {
  blueKey: boolean;
  redKey: boolean;
  doorUnlocked: boolean;
  secretsFound: number;
  enemiesKilled: number;
  enemiesTotal: number;
}

export interface NetKillEvent {
  type: 'kill';
  attackerId: string;
  attackerName: string;
  victimId: string;
  victimName: string;
  weapon: string;
  quip?: string;
}

export interface NetHitEvent {
  type: 'hit';
  attackerId: string;
  victimId: string;
  damage: number;
  x: number;
  y: number;
  z: number;
  sourceX: number;
  sourceZ: number;
}

export interface NetQuipEvent {
  type: 'quip';
  playerId: string;
  playerName: string;
  category: 'kill' | 'player_death' | 'enter_level' | 'exit_level' | 'squish' | 'freeze' | 'pickup_weapon';
  line: string;
  x: number;
  y: number;
  z: number;
}

export interface NetPickupEvent {
  type: 'pickup';
  playerId: string;
  pickupType: string;
}

export type NetSnapshotEvent = NetKillEvent | NetHitEvent | NetQuipEvent | NetPickupEvent;

export interface ServerWelcomeMessage {
  v: number;
  type: 'welcome';
  playerId: string;
  roomCode: string;
  isHost: boolean;
  phase: NetRoomPhase;
  settings: NetRoomSettings;
  players: NetLobbyPlayer[];
  tickRate: number;
  snapshotRate: number;
}

export interface ServerLobbyStateMessage {
  v: number;
  type: 'lobbyState';
  roomCode: string;
  phase: NetRoomPhase;
  hostId: string;
  settings: NetRoomSettings;
  players: NetLobbyPlayer[];
}

export interface ServerMatchStartedMessage {
  v: number;
  type: 'matchStarted';
  roomCode: string;
  settings: NetRoomSettings;
  spawn: { x: number; y: number; z: number; yaw: number };
}

export interface ServerMatchEndedMessage {
  v: number;
  type: 'matchEnded';
  reason: 'fragLimit' | 'timeLimit' | 'coopVictory' | 'hostEnded';
  winnerName: string;
  standings: NetLobbyPlayer[];
}

export interface ServerChatMessage {
  v: number;
  type: 'chat';
  senderId: string;
  senderName: string;
  text: string;
  system?: boolean;
  ts: number;
}

export interface ServerKickedMessage {
  v: number;
  type: 'kicked';
  reason: string;
}

export interface ServerSnapshotMessage {
  v: number;
  type: 'snapshot';
  tick: number;
  serverTime: number;
  roomCode: string;
  phase: NetRoomPhase;
  matchTimeRemainingSec: number | null;
  players: NetPlayerSnapshot[];
  projectiles: NetProjectileSnapshot[];
  pickups: NetPickupSnapshot[];
  pipeBombs: NetPipeBombSnapshot[];
  tripbombs: NetTripbombSnapshot[];
  coopEnemies?: NetCoopEnemySnapshot[];
  coopProgress?: NetCoopProgress;
  events: NetSnapshotEvent[];
}

export interface ServerPongMessage {
  v: number;
  type: 'pong';
  clientTime: number;
  serverTime: number;
}

export interface ServerErrorMessage {
  v: number;
  type: 'error';
  code: string;
  message: string;
}

export type ServerToClientMessage =
  | ServerWelcomeMessage
  | ServerLobbyStateMessage
  | ServerMatchStartedMessage
  | ServerMatchEndedMessage
  | ServerChatMessage
  | ServerKickedMessage
  | ServerSnapshotMessage
  | ServerPongMessage
  | ServerErrorMessage;

const ALLOWED_WEAPONS = new Set([
  'pistol',
  'shotgun',
  'chaingun',
  'rpg',
  'pipebomb',
  'freezer',
  'devastator',
  'shrinker',
  'tripbomb',
]);

const ABUSE_WORD_RE = /\b(fuck|shit|bitch|asshole|cunt|nigger|faggot|retard|nazi)\b/gi;

export function filterAbuseText(input: string): string {
  return input.replace(ABUSE_WORD_RE, (m) => '*'.repeat(m.length));
}

export function sanitizeRoomCode(raw: unknown): string {
  if (typeof raw !== 'string') return 'ARENA1';
  const cleaned = raw.toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 12);
  return cleaned.length >= 2 ? cleaned : 'ARENA1';
}

export function sanitizePlayerName(raw: unknown): string {
  if (typeof raw !== 'string') return 'Duke';
  const stripped = raw.replace(/[^\w\s-]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16);
  const filtered = filterAbuseText(stripped);
  return filtered.length >= 1 ? filtered : 'Duke';
}

export function sanitizeChatText(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const cleaned = raw
    .replace(/[\u0000-\u001F\u007F<>]/g, '')
    .trim()
    .slice(0, 140);
  return filterAbuseText(cleaned);
}

function finiteOr(val: unknown, fallback: number, min: number, max: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return val < min ? min : val > max ? max : val;
}

function sanitizeCustomArena(raw: unknown): CustomArenaPayload | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.id !== 'string' || typeof obj.name !== 'string') return null;
  if (!Array.isArray(obj.colliders) || !Array.isArray(obj.floorZones) || !Array.isArray(obj.spawns)) {
    return null;
  }
  const colliders = obj.colliders.slice(0, 220).map((c) => {
    const r = (c && typeof c === 'object' ? c : {}) as Record<string, unknown>;
    return {
      minX: finiteOr(r.minX, 0, -500, 500),
      maxX: finiteOr(r.maxX, 0, -500, 500),
      minY: finiteOr(r.minY, 0, -100, 200),
      maxY: finiteOr(r.maxY, 4, -100, 200),
      minZ: finiteOr(r.minZ, 0, -500, 500),
      maxZ: finiteOr(r.maxZ, 0, -500, 500),
    };
  });
  const floorZones = obj.floorZones.slice(0, 100).map((f) => {
    const r = (f && typeof f === 'object' ? f : {}) as Record<string, unknown>;
    return {
      minX: finiteOr(r.minX, -20, -500, 500),
      maxX: finiteOr(r.maxX, 20, -500, 500),
      minZ: finiteOr(r.minZ, -20, -500, 500),
      maxZ: finiteOr(r.maxZ, 20, -500, 500),
      y: finiteOr(r.y, 0, -50, 100),
      recessedFloor: r.recessedFloor === true,
    };
  });
  const spawns = obj.spawns.slice(0, 24).map((s) => {
    const r = (s && typeof s === 'object' ? s : {}) as Record<string, unknown>;
    return {
      x: finiteOr(r.x, 0, -500, 500),
      y: finiteOr(r.y, 0, -50, 100),
      z: finiteOr(r.z, 0, -500, 500),
      yaw: finiteOr(r.yaw, 0, -100, 100),
    };
  });
  if (spawns.length === 0) return null;
  const pickups = Array.isArray(obj.pickups)
    ? obj.pickups.slice(0, 96).map((p) => {
        const r = (p && typeof p === 'object' ? p : {}) as Record<string, unknown>;
        return {
          type: typeof r.type === 'string' ? r.type.slice(0, 24) : 'medkit',
          x: finiteOr(r.x, 0, -500, 500),
          y: finiteOr(r.y, 0, -50, 100),
          z: finiteOr(r.z, 0, -500, 500),
        };
      })
    : [];
  const b = (obj.bounds && typeof obj.bounds === 'object' ? obj.bounds : {}) as Record<string, unknown>;
  return {
    id: obj.id.slice(0, 48),
    name: filterAbuseText(obj.name.slice(0, 40)),
    colliders,
    floorZones,
    bounds: {
      minX: finiteOr(b.minX, -30, -500, 500),
      maxX: finiteOr(b.maxX, 30, -500, 500),
      minZ: finiteOr(b.minZ, -30, -500, 500),
      maxZ: finiteOr(b.maxZ, 30, -500, 500),
    },
    spawns,
    pickups,
  };
}

export function sanitizeRoomSettings(raw: unknown): NetRoomSettings | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const s = raw as Record<string, unknown>;
  const mode: NetMatchMode = s.mode === 'coop' ? 'coop' : 'deathmatch';
  const arenaId = typeof s.arenaId === 'string' ? s.arenaId.slice(0, 48) : 'e1l1_dm';
  const fragLimit = Math.floor(finiteOr(s.fragLimit, 15, 0, 100));
  const timeLimitSec = Math.floor(finiteOr(s.timeLimitSec, 300, 0, 3600));
  const weaponRespawn = s.weaponRespawn !== false;
  const allowLateJoin = s.allowLateJoin !== false;
  const customArena = s.customArena ? sanitizeCustomArena(s.customArena) : null;
  return {
    mode,
    arenaId,
    fragLimit,
    timeLimitSec,
    weaponRespawn,
    allowLateJoin,
    customArena,
  };
}

export function parseClientMessage(rawJson: string): ClientToServerMessage | null {
  if (typeof rawJson !== 'string' || rawJson.length === 0 || rawJson.length > MAX_WS_PAYLOAD_BYTES) {
    return null;
  }
  let obj: Record<string, unknown>;
  try {
    const parsed = JSON.parse(rawJson);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    obj = parsed as Record<string, unknown>;
  } catch {
    return null;
  }

  if (obj.v !== NET_PROTOCOL_VERSION) return null;

  if (obj.type === 'ping') {
    return {
      v: NET_PROTOCOL_VERSION,
      type: 'ping',
      clientTime: finiteOr(obj.clientTime, Date.now(), 0, Number.MAX_SAFE_INTEGER),
    };
  }

  if (obj.type === 'joinRoom') {
    return {
      v: NET_PROTOCOL_VERSION,
      type: 'joinRoom',
      roomCode: sanitizeRoomCode(obj.roomCode),
      playerName: sanitizePlayerName(obj.playerName),
      arenaId: typeof obj.arenaId === 'string' ? obj.arenaId.slice(0, 48) : 'e1l1_dm',
      customArena: obj.customArena ? sanitizeCustomArena(obj.customArena) : null,
    };
  }

  if (obj.type === 'updateRoomSettings') {
    const settings = sanitizeRoomSettings(obj.settings);
    if (!settings) return null;
    return { v: NET_PROTOCOL_VERSION, type: 'updateRoomSettings', settings };
  }

  if (obj.type === 'startMatch') {
    return { v: NET_PROTOCOL_VERSION, type: 'startMatch' };
  }

  if (obj.type === 'returnToLobby') {
    return { v: NET_PROTOCOL_VERSION, type: 'returnToLobby' };
  }

  if (obj.type === 'chat') {
    const text = sanitizeChatText(obj.text);
    if (!text) return null;
    return { v: NET_PROTOCOL_VERSION, type: 'chat', text };
  }

  if (obj.type === 'kickPlayer' && typeof obj.targetId === 'string') {
    return { v: NET_PROTOCOL_VERSION, type: 'kickPlayer', targetId: obj.targetId.slice(0, 24) };
  }

  if (obj.type === 'mutePlayer' && typeof obj.targetId === 'string') {
    return {
      v: NET_PROTOCOL_VERSION,
      type: 'mutePlayer',
      targetId: obj.targetId.slice(0, 24),
      muted: obj.muted === true,
    };
  }

  if (obj.type === 'detonatePipeBombs') {
    return { v: NET_PROTOCOL_VERSION, type: 'detonatePipeBombs' };
  }

  if (obj.type === 'interact') {
    return { v: NET_PROTOCOL_VERSION, type: 'interact' };
  }

  if (obj.type === 'input') {
    const weapon = typeof obj.weapon === 'string' && ALLOWED_WEAPONS.has(obj.weapon) ? obj.weapon : 'shotgun';
    return {
      v: NET_PROTOCOL_VERSION,
      type: 'input',
      seq: Math.floor(finiteOr(obj.seq, 0, 0, 2_000_000_000)),
      clientTime: finiteOr(obj.clientTime, 0, 0, Number.MAX_SAFE_INTEGER),
      moveForward: finiteOr(obj.moveForward, 0, -1, 1),
      moveRight: finiteOr(obj.moveRight, 0, -1, 1),
      yaw: finiteOr(obj.yaw, 0, -1e6, 1e6),
      pitch: finiteOr(obj.pitch, 0, -1.25, 1.25),
      sprint: obj.sprint === true,
      jump: obj.jump === true,
      crouch: obj.crouch === true,
      fire: obj.fire === true,
      weapon,
    };
  }

  return null;
}
