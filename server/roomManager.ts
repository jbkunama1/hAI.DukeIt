import type { WebSocket } from 'ws';
import {
  FIXED_SIM_DT,
  PLAYER_RADIUS,
  RemoteTargetBox,
  SimInputState,
  SimPipeBomb,
  SimPlayerState,
  SimProjectile,
  SimTripbomb,
  castPlayerRayShared,
  castWallRayShared,
  resolveHorizontalCollisionShared,
  stepPipeBombShared,
  stepPlayerSimulation,
  stepProjectileShared,
  getFloorHeightAtShared,
} from '../shared/physics.ts';
import { SharedArenaConfig, getMultiplayerArena } from '../shared/arenaGeometry.ts';
import {
  CustomArenaPayload,
  MAX_PLAYERS_PER_ROOM,
  NET_PROTOCOL_VERSION,
  NetCoopEnemySnapshot,
  NetCoopProgress,
  NetInputPacket,
  NetLobbyPlayer,
  NetPickupSnapshot,
  NetPipeBombSnapshot,
  NetPlayerSnapshot,
  NetProjectileSnapshot,
  NetRoomPhase,
  NetRoomSettings,
  NetSnapshotEvent,
  NetTripbombSnapshot,
  SERVER_TICK_HZ,
  SNAPSHOT_HZ,
  ServerSnapshotMessage,
} from '../shared/protocol.ts';

interface ServerWeaponSpec {
  fireRate: number;
  damage: number;
  pellets: number;
  spread: number;
  isProjectile: boolean;
  projKind?: 'rpg' | 'devastator' | 'freezer' | 'shrinker';
  projSpeed?: number;
  projRadius?: number;
}

const SERVER_WEAPONS: Record<string, ServerWeaponSpec> = {
  pistol: { fireRate: 4.5, damage: 18, pellets: 1, spread: 0.012, isProjectile: false },
  shotgun: { fireRate: 1.25, damage: 16, pellets: 7, spread: 0.075, isProjectile: false },
  chaingun: { fireRate: 11.5, damage: 13, pellets: 1, spread: 0.038, isProjectile: false },
  rpg: {
    fireRate: 1.05,
    damage: 120,
    pellets: 1,
    spread: 0.008,
    isProjectile: true,
    projKind: 'rpg',
    projSpeed: 34,
    projRadius: 0.25,
  },
  freezer: {
    fireRate: 6.2,
    damage: 24,
    pellets: 1,
    spread: 0.022,
    isProjectile: true,
    projKind: 'freezer',
    projSpeed: 34,
    projRadius: 0.2,
  },
  devastator: {
    fireRate: 7.4,
    damage: 54,
    pellets: 1,
    spread: 0.026,
    isProjectile: true,
    projKind: 'devastator',
    projSpeed: 40,
    projRadius: 0.22,
  },
  shrinker: {
    fireRate: 3.0,
    damage: 25,
    pellets: 1,
    spread: 0.015,
    isProjectile: true,
    projKind: 'shrinker',
    projSpeed: 28,
    projRadius: 0.22,
  },
  pipebomb: {
    fireRate: 1.6,
    damage: 145,
    pellets: 1,
    spread: 0,
    isProjectile: false,
  },
  tripbomb: {
    fireRate: 1.4,
    damage: 210,
    pellets: 1,
    spread: 0,
    isProjectile: false,
  },
};

const QUIP_KILL = [
  'Hail to the king, baby.',
  'Come get some!',
  'Groovy.',
  'Eat lead, alien scum.',
  "Nuke 'em till they glow!",
  'Rest in pieces.',
  "Damn, I'm good.",
];
const QUIP_DEATH = [
  'Cheap shot!',
  'I was reloading!',
  'That all you got?',
  'Time for round two.',
];
const QUIP_SPAWN = [
  "It's time to kick ass and chew bubble gum.",
  "Let's rock!",
  'Back in the arena, baby!',
];
const QUIP_SQUISH = [
  'Bug squashed!',
  'Size 12 boot delivery!',
  'Watch your step, shorty.',
];
const QUIP_PICKUP_WEAPON = [
  'Blow it out your ass!',
  'New hardware. Time to break it in.',
  'Groovy! Come get some!',
  "Now we're talking.",
];
const QUIP_VICTORY = [
  'Your city just got saved. You are welcome.',
  'Hail to the champion!',
];

function pickQuip(list: readonly string[]): string {
  return list[Math.floor(Math.random() * list.length)];
}

interface ServerPickup {
  id: number;
  type: string;
  x: number;
  y: number;
  z: number;
  active: boolean;
  respawnTimer: number;
}

interface ServerCoopEnemy {
  id: number;
  type: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  range: number;
  alive: boolean;
  attackCooldown: number;
  frozenTimer: number;
  shrunkTimer: number;
}

export interface ConnectedPlayer {
  id: string;
  name: string;
  ws: WebSocket;
  roomCode: string;
  state: SimPlayerState;
  lastInput: SimInputState;
  inputQueue: NetInputPacket[];
  weapon: string;
  kills: number;
  deaths: number;
  muted: boolean;
  pingMs: number;
  lastChatAt: number;
  lastMessageWindowStart: number;
  messagesInWindow: number;
}

export interface RoomInstance {
  code: string;
  hostId: string;
  phase: NetRoomPhase;
  settings: NetRoomSettings;
  arena: SharedArenaConfig;
  players: Map<string, ConnectedPlayer>;
  projectiles: SimProjectile[];
  pipeBombs: SimPipeBomb[];
  tripbombs: SimTripbomb[];
  pickups: ServerPickup[];
  coopEnemies: ServerCoopEnemy[];
  coopProgress: NetCoopProgress;
  pendingEvents: NetSnapshotEvent[];
  tickCount: number;
  matchElapsedSec: number;
  nextProjId: number;
  nextSpawnIdx: number;
}

export interface ServerMetrics {
  roomsCount: number;
  playersCount: number;
  avgTickMs: number;
  bytesSentTotal: number;
  bytesRecvTotal: number;
  uptimeSec: number;
}

function pointToSegmentDistSq3D(
  px: number,
  py: number,
  pz: number,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
): number {
  const abx = bx - ax;
  const aby = by - ay;
  const abz = bz - az;
  const lenSq = abx * abx + aby * aby + abz * abz;
  if (lenSq < 0.0001) {
    return (px - ax) ** 2 + (py - ay) ** 2 + (pz - az) ** 2;
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby + (pz - az) * abz) / lenSq));
  const cx = ax + abx * t;
  const cy = ay + aby * t;
  const cz = az + abz * t;
  return (px - cx) ** 2 + (py - cy) ** 2 + (pz - cz) ** 2;
}

export class RoomManager {
  private rooms = new Map<string, RoomInstance>();
  private socketToPlayer = new Map<WebSocket, ConnectedPlayer>();
  private maxRooms: number;
  private rateLimitPerSec: number;
  private startedAt = Date.now();
  private tickInterval: ReturnType<typeof setInterval> | null = null;
  private avgTickMs = 0;
  private bytesSentTotal = 0;
  private bytesRecvTotal = 0;
  private nextPlayerNumericId = 1;
  private readonly log: (level: 'info' | 'warn', msg: string) => void;
  private targetScratch: RemoteTargetBox[] = [];
  private pairScratch: [number, number] = [0, 0];

  constructor(opts: {
    maxRooms?: number;
    rateLimitPerSec?: number;
    log?: (level: 'info' | 'warn', msg: string) => void;
  }) {
    this.maxRooms = opts.maxRooms ?? 64;
    this.rateLimitPerSec = opts.rateLimitPerSec ?? 120;
    this.log = opts.log ?? ((lvl, m) => console.log(`[${lvl.toUpperCase()}] ${m}`));
  }

  public start(): void {
    if (this.tickInterval) return;
    const intervalMs = Math.round(1000 / SERVER_TICK_HZ);
    this.tickInterval = setInterval(() => this.tickAllRooms(), intervalMs);
    this.log('info', `Authoritative room loop started (${SERVER_TICK_HZ} Hz sim / ${SNAPSHOT_HZ} Hz snapshots)`);
  }

  public stop(): void {
    if (this.tickInterval) {
      clearInterval(this.tickInterval);
      this.tickInterval = null;
    }
    for (const player of this.socketToPlayer.values()) {
      try {
        player.ws.close(1001, 'Server shutting down');
      } catch {
        // Ignore close errors
      }
    }
    this.socketToPlayer.clear();
    this.rooms.clear();
  }

  public recordBytesReceived(byteCount: number): void {
    this.bytesRecvTotal += byteCount;
  }

  public checkRateLimit(ws: WebSocket): boolean {
    const p = this.socketToPlayer.get(ws);
    if (!p) return true;
    const now = Date.now();
    if (now - p.lastMessageWindowStart >= 1000) {
      p.lastMessageWindowStart = now;
      p.messagesInWindow = 1;
      return true;
    }
    p.messagesInWindow += 1;
    return p.messagesInWindow <= this.rateLimitPerSec;
  }

  public joinRoom(
    ws: WebSocket,
    roomCode: string,
    playerName: string,
    arenaId?: string,
    customArena?: CustomArenaPayload | null,
  ): void {
    this.removeSocket(ws);

    let room = this.rooms.get(roomCode);
    const id = `p${this.nextPlayerNumericId++}`;

    if (!room) {
      if (this.rooms.size >= this.maxRooms) {
        this.sendJson(ws, {
          v: NET_PROTOCOL_VERSION,
          type: 'error',
          code: 'MAX_ROOMS',
          message: 'Server room capacity reached.',
        });
        return;
      }
      const settings: NetRoomSettings = {
        mode: 'deathmatch',
        arenaId: arenaId || 'e1l1_dm',
        fragLimit: 15,
        timeLimitSec: 300,
        weaponRespawn: true,
        allowLateJoin: true,
        customArena: customArena ?? null,
      };
      const arena = getMultiplayerArena(settings.arenaId, settings.customArena);
      room = {
        code: roomCode,
        hostId: id,
        phase: 'lobby',
        settings,
        arena,
        players: new Map(),
        projectiles: [],
        pipeBombs: [],
        tripbombs: [],
        pickups: [],
        coopEnemies: [],
        coopProgress: {
          blueKey: false,
          redKey: false,
          doorUnlocked: false,
          secretsFound: 0,
          enemiesKilled: 0,
          enemiesTotal: 0,
        },
        pendingEvents: [],
        tickCount: 0,
        matchElapsedSec: 0,
        nextProjId: 1,
        nextSpawnIdx: 0,
      };
      this.rooms.set(roomCode, room);
      this.log('info', `Room created: ${roomCode} (host ${id}, arena ${room.arena.id})`);
    } else if (room.phase === 'playing' && !room.settings.allowLateJoin) {
      this.sendJson(ws, {
        v: NET_PROTOCOL_VERSION,
        type: 'error',
        code: 'LATE_JOIN_DISABLED',
        message: 'Match in progress and late join is disabled by host.',
      });
      return;
    }

    if (room.players.size >= MAX_PLAYERS_PER_ROOM) {
      this.sendJson(ws, {
        v: NET_PROTOCOL_VERSION,
        type: 'error',
        code: 'ROOM_FULL',
        message: `Room ${roomCode} is full (${MAX_PLAYERS_PER_ROOM} players max).`,
      });
      return;
    }

    const spawn = this.pickBestSpawn(room, id);
    const state: SimPlayerState = {
      x: spawn.x,
      y: spawn.y,
      z: spawn.z,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: spawn.yaw,
      pitch: 0,
      grounded: true,
      crouchBlend: 0,
      currentHeight: 1.85,
      currentEyeHeight: 1.62,
      underwater: false,
      headSubmerged: false,
      jumpHeldPrev: false,
      hp: 100,
      armor: 50,
      alive: true,
      respawnTimer: 0,
      fireCooldown: 0,
      lastProcessedSeq: 0,
      invulnTimer: 1.5,
      shrunkTimer: 0,
    };

    const player: ConnectedPlayer = {
      id,
      name: playerName,
      ws,
      roomCode,
      state,
      lastInput: {
        seq: 0,
        moveForward: 0,
        moveRight: 0,
        yaw: spawn.yaw,
        pitch: 0,
        sprint: false,
        jump: false,
        crouch: false,
        fire: false,
        weapon: 'shotgun',
      },
      inputQueue: [],
      weapon: 'shotgun',
      kills: 0,
      deaths: 0,
      muted: false,
      pingMs: 0,
      lastChatAt: 0,
      lastMessageWindowStart: Date.now(),
      messagesInWindow: 1,
    };

    room.players.set(id, player);
    this.socketToPlayer.set(ws, player);

    const lobbyPlayers = this.serializeLobbyPlayers(room);
    this.sendJson(ws, {
      v: NET_PROTOCOL_VERSION,
      type: 'welcome',
      playerId: id,
      roomCode: room.code,
      isHost: room.hostId === id,
      phase: room.phase,
      settings: room.settings,
      players: lobbyPlayers,
      tickRate: SERVER_TICK_HZ,
      snapshotRate: SNAPSHOT_HZ,
    });

    if (room.phase === 'playing') {
      this.sendJson(ws, {
        v: NET_PROTOCOL_VERSION,
        type: 'matchStarted',
        roomCode: room.code,
        settings: room.settings,
        spawn,
      });
    }

    this.broadcastLobbyState(room);
    this.broadcastSystemChat(room, `${player.name} joined room ${room.code}.`);
    this.log('info', `Player ${id} (${playerName}) joined room ${roomCode} (${room.players.size} players)`);
  }

  public updateRoomSettings(ws: WebSocket, settings: NetRoomSettings): void {
    const p = this.socketToPlayer.get(ws);
    if (!p) return;
    const room = this.rooms.get(p.roomCode);
    if (!room) return;
    if (room.hostId !== p.id) {
      this.sendJson(ws, {
        v: NET_PROTOCOL_VERSION,
        type: 'error',
        code: 'NOT_HOST',
        message: 'Only the room host can modify match settings.',
      });
      return;
    }
    if (room.phase === 'playing') return;

    room.settings = {
      ...settings,
      customArena: settings.customArena ?? room.settings.customArena ?? null,
    };
    if (room.settings.mode === 'coop' && room.settings.arenaId.startsWith('custom:')) {
      room.settings.arenaId = 'e1l1_dm';
    }
    room.arena = getMultiplayerArena(room.settings.arenaId, room.settings.customArena);
    this.broadcastLobbyState(room);
  }

  public startMatch(ws: WebSocket): void {
    const p = this.socketToPlayer.get(ws);
    if (!p) return;
    const room = this.rooms.get(p.roomCode);
    if (!room) return;
    if (room.hostId !== p.id) {
      this.sendJson(ws, {
        v: NET_PROTOCOL_VERSION,
        type: 'error',
        code: 'NOT_HOST',
        message: 'Only the host can start the match.',
      });
      return;
    }
    this.beginRoomMatch(room);
  }

  private beginRoomMatch(room: RoomInstance): void {
    room.arena = getMultiplayerArena(room.settings.arenaId, room.settings.customArena);
    room.phase = 'playing';
    room.projectiles.length = 0;
    room.pipeBombs.length = 0;
    room.tripbombs.length = 0;
    room.pendingEvents.length = 0;
    room.matchElapsedSec = 0;
    room.nextSpawnIdx = 0;

    // Build pickups
    room.pickups = room.arena.pickups.map((pk, idx) => ({
      id: idx + 1,
      type: pk.type,
      x: pk.x,
      y: pk.y,
      z: pk.z,
      active: true,
      respawnTimer: 0,
    }));

    if (room.settings.mode === 'coop') {
      if (room.arena.blueKeyPos) {
        room.pickups.push({
          id: room.pickups.length + 1,
          type: 'blue_key',
          ...room.arena.blueKeyPos,
          active: true,
          respawnTimer: 0,
        });
      }
      if (room.arena.redKeyPos) {
        room.pickups.push({
          id: room.pickups.length + 1,
          type: 'red_key',
          ...room.arena.redKeyPos,
          active: true,
          respawnTimer: 0,
        });
      }
      const scale = 1 + 0.35 * Math.max(0, room.players.size - 1);
      room.coopEnemies = room.arena.coopEnemies.map((ce, idx) => {
        const scaledHp = Math.round(ce.hp * scale);
        return {
          id: idx + 1,
          type: ce.type,
          x: ce.x,
          y: ce.y,
          z: ce.z,
          yaw: 0,
          hp: scaledHp,
          maxHp: scaledHp,
          speed: ce.speed,
          damage: Math.round(ce.damage * (1 + 0.12 * Math.max(0, room.players.size - 1))),
          range: ce.range,
          alive: true,
          attackCooldown: 1.0 + (idx % 4) * 0.35,
          frozenTimer: 0,
          shrunkTimer: 0,
        };
      });
      room.coopProgress = {
        blueKey: false,
        redKey: false,
        doorUnlocked: false,
        secretsFound: 0,
        enemiesKilled: 0,
        enemiesTotal: room.coopEnemies.length,
      };
    } else {
      room.coopEnemies = [];
      room.coopProgress = {
        blueKey: false,
        redKey: false,
        doorUnlocked: false,
        secretsFound: 0,
        enemiesKilled: 0,
        enemiesTotal: 0,
      };
    }

    const startQuip = pickQuip(QUIP_SPAWN);
    for (const player of room.players.values()) {
      player.kills = 0;
      player.deaths = 0;
      const spawn = room.arena.spawns[room.nextSpawnIdx % room.arena.spawns.length];
      room.nextSpawnIdx += 1;
      player.state.x = spawn.x;
      player.state.y = spawn.y;
      player.state.z = spawn.z;
      player.state.vx = 0;
      player.state.vy = 0;
      player.state.vz = 0;
      player.state.yaw = spawn.yaw;
      player.state.pitch = 0;
      player.state.grounded = true;
      player.state.hp = 100;
      player.state.armor = 50;
      player.state.alive = true;
      player.state.respawnTimer = 0;
      player.state.invulnTimer = 1.5;
      player.state.shrunkTimer = 0;
      player.state.fireCooldown = 0;
      player.inputQueue.length = 0;

      this.sendJson(player.ws, {
        v: NET_PROTOCOL_VERSION,
        type: 'matchStarted',
        roomCode: room.code,
        settings: room.settings,
        spawn,
      });

      room.pendingEvents.push({
        type: 'quip',
        playerId: player.id,
        playerName: player.name,
        category: 'enter_level',
        line: startQuip,
        x: spawn.x,
        y: spawn.y,
        z: spawn.z,
      });
    }

    this.broadcastLobbyState(room);
    this.broadcastSystemChat(
      room,
      `Match started: ${room.settings.mode.toUpperCase()} on ${room.arena.name}!`,
    );
  }

  public returnToLobby(ws: WebSocket): void {
    const p = this.socketToPlayer.get(ws);
    if (!p) return;
    const room = this.rooms.get(p.roomCode);
    if (!room) return;
    if (room.hostId !== p.id) return;
    room.phase = 'lobby';
    room.projectiles.length = 0;
    room.pipeBombs.length = 0;
    room.tripbombs.length = 0;
    room.coopEnemies = [];
    this.broadcastLobbyState(room);
  }

  public handleChat(ws: WebSocket, text: string): void {
    const p = this.socketToPlayer.get(ws);
    if (!p) return;
    const room = this.rooms.get(p.roomCode);
    if (!room) return;
    if (p.muted) {
      this.sendJson(ws, {
        v: NET_PROTOCOL_VERSION,
        type: 'chat',
        senderId: 'system',
        senderName: 'SYSTEM',
        text: 'You are muted by the room host.',
        system: true,
        ts: Date.now(),
      });
      return;
    }
    const now = Date.now();
    if (now - p.lastChatAt < 650) return;
    p.lastChatAt = now;

    const payload = {
      v: NET_PROTOCOL_VERSION,
      type: 'chat' as const,
      senderId: p.id,
      senderName: p.name,
      text,
      ts: now,
    };
    for (const member of room.players.values()) {
      this.sendJson(member.ws, payload);
    }
  }

  public kickPlayer(ws: WebSocket, targetId: string): void {
    const host = this.socketToPlayer.get(ws);
    if (!host) return;
    const room = this.rooms.get(host.roomCode);
    if (!room || room.hostId !== host.id || targetId === host.id) return;
    const target = room.players.get(targetId);
    if (!target) return;

    this.sendJson(target.ws, {
      v: NET_PROTOCOL_VERSION,
      type: 'kicked',
      reason: `Kicked from room ${room.code} by host.`,
    });
    const kickedName = target.name;
    try {
      target.ws.close(4001, 'Kicked by host');
    } catch {
      // Ignore
    }
    this.removeSocket(target.ws);
    this.broadcastSystemChat(room, `${kickedName} was kicked by the host.`);
  }

  public mutePlayer(ws: WebSocket, targetId: string, muted: boolean): void {
    const host = this.socketToPlayer.get(ws);
    if (!host) return;
    const room = this.rooms.get(host.roomCode);
    if (!room || room.hostId !== host.id || targetId === host.id) return;
    const target = room.players.get(targetId);
    if (!target) return;
    target.muted = muted;
    this.broadcastLobbyState(room);
    this.broadcastSystemChat(room, `${target.name} has been ${muted ? 'muted' : 'unmuted'}.`);
  }

  public detonatePlayerPipeBombs(ws: WebSocket): void {
    const p = this.socketToPlayer.get(ws);
    if (!p || !p.state.alive) return;
    const room = this.rooms.get(p.roomCode);
    if (!room || room.phase !== 'playing') return;

    for (let i = room.pipeBombs.length - 1; i >= 0; i--) {
      const pb = room.pipeBombs[i];
      if (pb.ownerId !== p.id) continue;
      this.explodeArea(room, p, pb.x, pb.y + 0.25, pb.z, 145, 4.8, 'pipebomb');
      room.pipeBombs.splice(i, 1);
    }
  }

  public handleInteract(ws: WebSocket): void {
    const p = this.socketToPlayer.get(ws);
    if (!p || !p.state.alive) return;
    const room = this.rooms.get(p.roomCode);
    if (!room || room.phase !== 'playing' || room.settings.mode !== 'coop') return;

    if (!room.coopProgress.doorUnlocked && room.arena.doorPos) {
      const dDoor = Math.hypot(
        p.state.x - room.arena.doorPos.x,
        p.state.z - room.arena.doorPos.z,
      );
      if (dDoor <= 3.6) {
        const needed = room.arena.exitDoorKeyColor ?? 'blue';
        const hasKey = needed === 'red' ? room.coopProgress.redKey : room.coopProgress.blueKey;
        if (hasKey) {
          room.coopProgress.doorUnlocked = true;
          this.broadcastSystemChat(room, `${p.name} unlocked the exit door!`);
        } else {
          this.sendJson(ws, {
            v: NET_PROTOCOL_VERSION,
            type: 'chat',
            senderId: 'system',
            senderName: 'CO-OP',
            text: `Exit door requires the ${needed.toUpperCase()} Keycard!`,
            system: true,
            ts: Date.now(),
          });
        }
        return;
      }
    }

    if (room.coopProgress.doorUnlocked && room.arena.nukeSwitchPos) {
      const dSwitch = Math.hypot(
        p.state.x - room.arena.nukeSwitchPos.x,
        p.state.z - room.arena.nukeSwitchPos.z,
      );
      if (dSwitch <= 3.6) {
        if (room.arena.requireBossDead) {
          const bossAlive = room.coopEnemies.some((e) => e.alive && e.type === 'boss');
          if (bossAlive) {
            this.sendJson(ws, {
              v: NET_PROTOCOL_VERSION,
              type: 'chat',
              senderId: 'system',
              senderName: 'CO-OP',
              text: 'Defeat the Boss before activating the Nuke Switch!',
              system: true,
              ts: Date.now(),
            });
            return;
          }
        }
        this.finishMatch(room, 'coopVictory', p.name);
      }
    }
  }

  public enqueueInput(ws: WebSocket, packet: NetInputPacket): void {
    const p = this.socketToPlayer.get(ws);
    if (!p) return;
    if (packet.seq <= p.state.lastProcessedSeq) return;
    if (p.inputQueue.length >= 16) {
      p.inputQueue.shift();
    }
    p.inputQueue.push(packet);
  }

  public removeSocket(ws: WebSocket): void {
    const player = this.socketToPlayer.get(ws);
    if (!player) return;
    this.socketToPlayer.delete(ws);

    const room = this.rooms.get(player.roomCode);
    if (room) {
      room.players.delete(player.id);
      this.log('info', `Player ${player.id} left room ${room.code} (${room.players.size} left)`);
      if (room.players.size === 0) {
        this.rooms.delete(room.code);
        this.log('info', `Room closed (empty): ${room.code}`);
      } else {
        if (room.hostId === player.id) {
          const nextHost = room.players.values().next().value;
          if (nextHost) {
            room.hostId = nextHost.id;
            this.broadcastSystemChat(room, `${nextHost.name} is now room host.`);
          }
        }
        this.broadcastLobbyState(room);
      }
    }
  }

  public getMetrics(): ServerMetrics {
    return {
      roomsCount: this.rooms.size,
      playersCount: this.socketToPlayer.size,
      avgTickMs: Number(this.avgTickMs.toFixed(3)),
      bytesSentTotal: this.bytesSentTotal,
      bytesRecvTotal: this.bytesRecvTotal,
      uptimeSec: Math.floor((Date.now() - this.startedAt) / 1000),
    };
  }

  public sendJson(ws: WebSocket, payload: object): void {
    if (ws.readyState !== 1) return;
    const raw = JSON.stringify(payload);
    this.bytesSentTotal += Buffer.byteLength(raw, 'utf8');
    ws.send(raw);
  }

  private serializeLobbyPlayers(room: RoomInstance): NetLobbyPlayer[] {
    const list: NetLobbyPlayer[] = [];
    for (const p of room.players.values()) {
      list.push({
        id: p.id,
        name: p.name,
        isHost: room.hostId === p.id,
        muted: p.muted,
        kills: p.kills,
        deaths: p.deaths,
        pingMs: Math.round(p.pingMs),
      });
    }
    return list;
  }

  private broadcastLobbyState(room: RoomInstance): void {
    const msg = {
      v: NET_PROTOCOL_VERSION,
      type: 'lobbyState' as const,
      roomCode: room.code,
      phase: room.phase,
      hostId: room.hostId,
      settings: room.settings,
      players: this.serializeLobbyPlayers(room),
    };
    for (const p of room.players.values()) {
      this.sendJson(p.ws, msg);
    }
  }

  private broadcastSystemChat(room: RoomInstance, text: string): void {
    const msg = {
      v: NET_PROTOCOL_VERSION,
      type: 'chat' as const,
      senderId: 'system',
      senderName: 'SYSTEM',
      text,
      system: true,
      ts: Date.now(),
    };
    for (const p of room.players.values()) {
      this.sendJson(p.ws, msg);
    }
  }

  private tickAllRooms(): void {
    const t0 = performance.now();
    for (const room of this.rooms.values()) {
      this.stepRoom(room);
    }
    const elapsed = performance.now() - t0;
    this.avgTickMs = this.avgTickMs === 0 ? elapsed : this.avgTickMs * 0.92 + elapsed * 0.08;
  }

  private stepRoom(room: RoomInstance): void {
    room.tickCount += 1;

    if (room.phase !== 'playing') {
      const snapshotStride = Math.max(1, Math.round(SERVER_TICK_HZ / SNAPSHOT_HZ));
      if (room.tickCount % snapshotStride === 0) {
        this.broadcastSnapshot(room);
      }
      return;
    }

    room.matchElapsedSec += FIXED_SIM_DT;

    // Populate scratch target boxes (players + living co-op enemies)
    let tIdx = 0;
    for (const p of room.players.values()) {
      let box = this.targetScratch[tIdx];
      if (!box) {
        box = { id: '', x: 0, y: 0, z: 0, radius: PLAYER_RADIUS, height: 1.85, alive: true };
        this.targetScratch[tIdx] = box;
      }
      box.id = p.id;
      box.x = p.state.x;
      box.y = p.state.y;
      box.z = p.state.z;
      box.radius = (p.state.shrunkTimer ?? 0) > 0 ? 0.35 : PLAYER_RADIUS;
      box.height = (p.state.shrunkTimer ?? 0) > 0 ? 0.8 : p.state.currentHeight;
      box.alive = p.state.alive;
      tIdx += 1;
    }
    for (const e of room.coopEnemies) {
      if (!e.alive) continue;
      let box = this.targetScratch[tIdx];
      if (!box) {
        box = { id: '', x: 0, y: 0, z: 0, radius: 0.65, height: 1.9, alive: true };
        this.targetScratch[tIdx] = box;
      }
      box.id = `enemy:${e.id}`;
      box.x = e.x;
      box.y = e.y;
      box.z = e.z;
      box.radius = e.shrunkTimer > 0 ? 0.35 : e.type === 'boss' ? 1.2 : 0.65;
      box.height = e.shrunkTimer > 0 ? 0.8 : e.type === 'boss' ? 3.0 : 1.9;
      box.alive = e.alive;
      tIdx += 1;
    }
    this.targetScratch.length = tIdx;

    // 1. Step players
    for (const p of room.players.values()) {
      if ((p.state.invulnTimer ?? 0) > 0) {
        p.state.invulnTimer = Math.max(0, (p.state.invulnTimer ?? 0) - FIXED_SIM_DT);
      }
      if ((p.state.shrunkTimer ?? 0) > 0) {
        p.state.shrunkTimer = Math.max(0, (p.state.shrunkTimer ?? 0) - FIXED_SIM_DT);
      }

      if (!p.state.alive) {
        stepPlayerSimulation(p.state, p.lastInput, room.arena.collision, FIXED_SIM_DT);
        if (p.state.respawnTimer <= 0) {
          this.respawnPlayer(room, p);
        }
        continue;
      }

      if (p.inputQueue.length > 0) {
        const count = p.inputQueue.length > 3 ? 2 : 1;
        for (let k = 0; k < count; k++) {
          const pkt = p.inputQueue.shift();
          if (!pkt) break;
          p.lastInput.seq = pkt.seq;
          p.lastInput.moveForward = pkt.moveForward;
          p.lastInput.moveRight = pkt.moveRight;
          p.lastInput.yaw = pkt.yaw;
          p.lastInput.pitch = pkt.pitch;
          p.lastInput.sprint = pkt.sprint;
          p.lastInput.jump = pkt.jump;
          p.lastInput.crouch = pkt.crouch;
          p.lastInput.fire = pkt.fire;
          p.lastInput.weapon = pkt.weapon;
          p.weapon = pkt.weapon;
          if (pkt.clientTime > 0) {
            const est = Math.max(0, Math.min(999, Date.now() - pkt.clientTime));
            p.pingMs = p.pingMs === 0 ? est : p.pingMs * 0.85 + est * 0.15;
          }

          stepPlayerSimulation(p.state, p.lastInput, room.arena.collision, FIXED_SIM_DT);
          if (pkt.fire) {
            this.handleServerFire(room, p);
          }
        }
      } else {
        stepPlayerSimulation(p.state, p.lastInput, room.arena.collision, FIXED_SIM_DT);
        if (p.lastInput.fire) {
          this.handleServerFire(room, p);
        }
      }
    }

    // 1b. Stomp kills (non-shrunk living player steps onto shrunk player or shrunk co-op enemy)
    for (const p of room.players.values()) {
      if (!p.state.alive || (p.state.shrunkTimer ?? 0) > 0) continue;
      for (const victim of room.players.values()) {
        if (victim.id === p.id || !victim.state.alive || (victim.state.shrunkTimer ?? 0) <= 0) continue;
        if ((victim.state.invulnTimer ?? 0) > 0) continue;
        const dXZ = Math.hypot(p.state.x - victim.state.x, p.state.z - victim.state.z);
        if (dXZ <= 1.05 && Math.abs(p.state.y - victim.state.y) <= 0.9) {
          this.applyDamage(room, p, victim, 999, 'stomp', p.state.x, p.state.z);
          room.pendingEvents.push({
            type: 'quip',
            playerId: p.id,
            playerName: p.name,
            category: 'squish',
            line: pickQuip(QUIP_SQUISH),
            x: p.state.x,
            y: p.state.y,
            z: p.state.z,
          });
        }
      }
      for (const e of room.coopEnemies) {
        if (!e.alive || e.shrunkTimer <= 0) continue;
        const dXZ = Math.hypot(p.state.x - e.x, p.state.z - e.z);
        if (dXZ <= 1.1 && Math.abs(p.state.y - e.y) <= 0.9) {
          this.damageCoopEnemy(room, p, e, 999);
        }
      }
    }

    // 2. Step projectiles
    for (let i = room.projectiles.length - 1; i >= 0; i--) {
      const proj = room.projectiles[i];
      const res = stepProjectileShared(proj, room.arena.collision, this.targetScratch, FIXED_SIM_DT);
      if (res.exploded) {
        const attacker = room.players.get(proj.ownerId) ?? null;
        if (res.hitPlayerId) {
          if (res.hitPlayerId.startsWith('enemy:')) {
            const eid = Number(res.hitPlayerId.slice(6));
            const enemy = room.coopEnemies.find((ce) => ce.id === eid);
            if (enemy && enemy.alive) {
              if (proj.kind === 'freezer') enemy.frozenTimer = Math.max(enemy.frozenTimer, 4.0);
              if (proj.kind === 'shrinker') enemy.shrunkTimer = 6.5;
              this.damageCoopEnemy(room, attacker, enemy, proj.damage);
            }
          } else {
            const victim = room.players.get(res.hitPlayerId);
            if (victim && victim.state.alive) {
              if (proj.kind === 'shrinker' && (victim.state.invulnTimer ?? 0) <= 0) {
                victim.state.shrunkTimer = 6.5;
              }
              this.applyDamage(room, attacker, victim, proj.damage, proj.kind, proj.x, proj.z);
            }
          }
        }
        if (proj.kind === 'rpg' || proj.kind === 'devastator') {
          const splashR = proj.kind === 'rpg' ? 4.4 : 2.8;
          this.explodeArea(room, attacker, proj.x, proj.y, proj.z, proj.damage, splashR, proj.kind, res.hitPlayerId);
        }
        room.projectiles.splice(i, 1);
      }
    }

    // 3. Step Pipe Bombs
    for (let i = room.pipeBombs.length - 1; i >= 0; i--) {
      const pb = room.pipeBombs[i];
      stepPipeBombShared(pb, room.arena.collision, FIXED_SIM_DT);
      if (pb.life <= 0) {
        const attacker = room.players.get(pb.ownerId) ?? null;
        this.explodeArea(room, attacker, pb.x, pb.y + 0.25, pb.z, 145, 4.8, 'pipebomb');
        room.pipeBombs.splice(i, 1);
      }
    }

    // 4. Step Laser Tripbombs
    for (let i = room.tripbombs.length - 1; i >= 0; i--) {
      const tb = room.tripbombs[i];
      if (!tb.armed) {
        tb.armTimer -= FIXED_SIM_DT;
        if (tb.armTimer <= 0) tb.armed = true;
        continue;
      }
      let triggered = false;
      for (const p of room.players.values()) {
        if (!p.state.alive) continue;
        const distSq = pointToSegmentDistSq3D(
          p.state.x,
          p.state.y + 0.9,
          p.state.z,
          tb.x,
          tb.y,
          tb.z,
          tb.endX,
          tb.endY,
          tb.endZ,
        );
        if (distSq <= 0.65 * 0.65) {
          triggered = true;
          break;
        }
      }
      if (!triggered && room.settings.mode === 'coop') {
        for (const e of room.coopEnemies) {
          if (!e.alive) continue;
          const distSq = pointToSegmentDistSq3D(
            e.x,
            e.y + 0.9,
            e.z,
            tb.x,
            tb.y,
            tb.z,
            tb.endX,
            tb.endY,
            tb.endZ,
          );
          if (distSq <= 0.75 * 0.75) {
            triggered = true;
            break;
          }
        }
      }
      if (triggered) {
        const attacker = room.players.get(tb.ownerId) ?? null;
        this.explodeArea(room, attacker, tb.x, tb.y, tb.z, 210, 4.8, 'tripbomb');
        room.tripbombs.splice(i, 1);
      }
    }

    // 5. Step Pickups (collect + timed respawn)
    this.stepPickups(room);

    // 6. Step Co-op Enemy AI
    if (room.settings.mode === 'coop') {
      this.stepCoopEnemies(room);
    }

    // 7. Check DM match win/time limits
    if (room.settings.mode === 'deathmatch') {
      if (room.settings.fragLimit > 0) {
        for (const p of room.players.values()) {
          if (p.kills >= room.settings.fragLimit) {
            this.finishMatch(room, 'fragLimit', p.name);
            break;
          }
        }
      }
      if (room.phase === 'playing' && room.settings.timeLimitSec > 0 && room.matchElapsedSec >= room.settings.timeLimitSec) {
        let topName = 'Nobody';
        let bestKills = -1;
        for (const p of room.players.values()) {
          if (p.kills > bestKills) {
            bestKills = p.kills;
            topName = p.name;
          }
        }
        this.finishMatch(room, 'timeLimit', topName);
      }
    }

    // 8. Broadcast snapshot at 30 Hz
    const snapshotStride = Math.max(1, Math.round(SERVER_TICK_HZ / SNAPSHOT_HZ));
    if (room.tickCount % snapshotStride === 0) {
      this.broadcastSnapshot(room);
    }
  }

  private stepPickups(room: RoomInstance): void {
    const isDm = room.settings.mode === 'deathmatch';
    for (const pk of room.pickups) {
      if (!pk.active) {
        if (isDm && pk.respawnTimer > 0) {
          pk.respawnTimer -= FIXED_SIM_DT;
          if (pk.respawnTimer <= 0) {
            pk.active = true;
            pk.respawnTimer = 0;
          }
        }
        continue;
      }

      for (const p of room.players.values()) {
        if (!p.state.alive) continue;
        const dXZ = Math.hypot(p.state.x - pk.x, p.state.z - pk.z);
        if (dXZ > 1.35 || Math.abs(p.state.y - pk.y) > 1.8) continue;

        let consumed = false;
        if (pk.type === 'medkit') {
          if (p.state.hp < 100) {
            p.state.hp = Math.min(100, p.state.hp + 25);
            consumed = true;
          }
        } else if (pk.type === 'atomic') {
          if (p.state.hp < 200) {
            p.state.hp = Math.min(200, p.state.hp + 50);
            consumed = true;
          }
        } else if (pk.type === 'armor') {
          if (p.state.armor < 100) {
            p.state.armor = Math.min(100, p.state.armor + 50);
            consumed = true;
          }
        } else if (pk.type === 'blue_key') {
          room.coopProgress.blueKey = true;
          consumed = true;
          this.broadcastSystemChat(room, `${p.name} picked up the BLUE KEYCARD!`);
        } else if (pk.type === 'red_key') {
          room.coopProgress.redKey = true;
          consumed = true;
          this.broadcastSystemChat(room, `${p.name} picked up the RED KEYCARD!`);
        } else {
          // Weapon or ammo
          consumed = true;
        }

        if (!consumed) continue;

        const isWeapon =
          pk.type === 'shotgun' ||
          pk.type === 'chaingun' ||
          pk.type === 'rpg' ||
          pk.type.startsWith('weapon_');

        room.pendingEvents.push({
          type: 'pickup',
          playerId: p.id,
          pickupType: pk.type,
        });

        if (isWeapon) {
          room.pendingEvents.push({
            type: 'quip',
            playerId: p.id,
            playerName: p.name,
            category: 'pickup_weapon',
            line: pickQuip(QUIP_PICKUP_WEAPON),
            x: p.state.x,
            y: p.state.y,
            z: p.state.z,
          });
        }

        pk.active = false;
        if (isDm) {
          if (isWeapon) {
            pk.respawnTimer = room.settings.weaponRespawn ? 20 : 0;
          } else if (pk.type === 'atomic') {
            pk.respawnTimer = 30;
          } else {
            pk.respawnTimer = 15;
          }
        }
        break;
      }
    }
  }

  private stepCoopEnemies(room: RoomInstance): void {
    for (const e of room.coopEnemies) {
      if (!e.alive) continue;
      if (e.frozenTimer > 0) {
        e.frozenTimer = Math.max(0, e.frozenTimer - FIXED_SIM_DT);
        continue;
      }
      if (e.shrunkTimer > 0) {
        e.shrunkTimer = Math.max(0, e.shrunkTimer - FIXED_SIM_DT);
      }

      // Find nearest living player
      let nearest: ConnectedPlayer | null = null;
      let nearestDist = Infinity;
      for (const p of room.players.values()) {
        if (!p.state.alive) continue;
        const d = Math.hypot(p.state.x - e.x, p.state.z - e.z);
        if (d < nearestDist) {
          nearestDist = d;
          nearest = p;
        }
      }
      if (!nearest || nearestDist > 36) continue;

      const dx = nearest.state.x - e.x;
      const dz = nearest.state.z - e.z;
      e.yaw = Math.atan2(dx, dz);

      if (nearestDist > 2.6) {
        const moveStep = (e.shrunkTimer > 0 ? e.speed * 0.45 : e.speed) * FIXED_SIM_DT;
        const len = nearestDist || 1;
        const nx = e.x + (dx / len) * moveStep;
        const nz = e.z + (dz / len) * moveStep;
        resolveHorizontalCollisionShared(
          room.arena.collision.colliders,
          room.arena.collision.bounds,
          nx,
          nz,
          e.y,
          e.type === 'boss' ? 1.1 : 0.6,
          1.9,
          this.pairScratch,
        );
        e.x = this.pairScratch[0];
        e.z = this.pairScratch[1];
        e.y = getFloorHeightAtShared(room.arena.collision.floorZones, e.x, e.z, e.y);
      }

      if (e.shrunkTimer > 0) continue;

      e.attackCooldown -= FIXED_SIM_DT;
      if (e.attackCooldown <= 0 && nearestDist <= e.range) {
        e.attackCooldown = e.type === 'boss' ? 0.95 : 1.45;
        // Check wall LOS from enemy eye to player chest
        const ex = e.x;
        const ey = e.y + 1.35;
        const ez = e.z;
        const tx = nearest.state.x - ex;
        const ty = nearest.state.y + 1.0 - ey;
        const tz = nearest.state.z - ez;
        const tLen = Math.hypot(tx, ty, tz) || 1;
        const wallCheck = castWallRayShared(
          ex,
          ey,
          ez,
          tx / tLen,
          ty / tLen,
          tz / tLen,
          tLen,
          room.arena.collision.colliders,
        );
        if (!wallCheck.hit || wallCheck.dist >= tLen - 0.5) {
          this.applyDamage(room, null, nearest, e.damage, e.type, e.x, e.z);
        }
      }
    }
  }

  private damageCoopEnemy(
    room: RoomInstance,
    attacker: ConnectedPlayer | null,
    enemy: ServerCoopEnemy,
    rawDamage: number,
  ): void {
    if (!enemy.alive) return;
    enemy.hp = Math.max(0, enemy.hp - rawDamage);
    room.pendingEvents.push({
      type: 'hit',
      attackerId: attacker ? attacker.id : 'world',
      victimId: `enemy:${enemy.id}`,
      damage: rawDamage,
      x: enemy.x,
      y: enemy.y + 1.1,
      z: enemy.z,
      sourceX: enemy.x,
      sourceZ: enemy.z,
    });
    if (enemy.hp <= 0) {
      enemy.alive = false;
      room.coopProgress.enemiesKilled += 1;
      if (attacker) {
        attacker.kills += 1;
      }
      const killLine = pickQuip(QUIP_KILL);
      room.pendingEvents.push({
        type: 'kill',
        attackerId: attacker ? attacker.id : 'world',
        attackerName: attacker ? attacker.name : 'World',
        victimId: `enemy:${enemy.id}`,
        victimName: enemy.type.toUpperCase(),
        weapon: attacker ? attacker.weapon : 'coop',
        quip: killLine,
      });
    }
  }

  private handleServerFire(room: RoomInstance, shooter: ConnectedPlayer): void {
    if (!shooter.state.alive || shooter.state.fireCooldown > 0) return;
    const spec = SERVER_WEAPONS[shooter.weapon] ?? SERVER_WEAPONS.shotgun;
    shooter.state.fireCooldown = 1 / spec.fireRate;

    const cp = Math.cos(shooter.state.pitch);
    const dirX = -Math.sin(shooter.state.yaw) * cp;
    const dirY = Math.sin(shooter.state.pitch);
    const dirZ = -Math.cos(shooter.state.yaw) * cp;

    const ox = shooter.state.x;
    const oy = shooter.state.y + shooter.state.currentEyeHeight;
    const oz = shooter.state.z;

    if (shooter.weapon === 'pipebomb') {
      room.pipeBombs.push({
        id: room.nextProjId++,
        ownerId: shooter.id,
        x: ox + dirX * 0.7,
        y: oy - 0.15,
        z: oz + dirZ * 0.7,
        vx: dirX * 14.5 + shooter.state.vx * 0.35,
        vy: dirY * 14.5 + 4.5,
        vz: dirZ * 14.5 + shooter.state.vz * 0.35,
        grounded: false,
        life: 6.5,
      });
      return;
    }

    if (shooter.weapon === 'tripbomb') {
      const wall = castWallRayShared(ox, oy, oz, dirX, dirY, dirZ, 4.2, room.arena.collision.colliders);
      if (!wall.hit) return;
      const attachX = wall.x + wall.nx * 0.12;
      const attachY = Math.max(0.5, wall.y);
      const attachZ = wall.z + wall.nz * 0.12;
      const beam = castWallRayShared(
        attachX,
        attachY,
        attachZ,
        wall.nx,
        0,
        wall.nz,
        14.0,
        room.arena.collision.colliders,
      );
      room.tripbombs.push({
        id: room.nextProjId++,
        ownerId: shooter.id,
        x: attachX,
        y: attachY,
        z: attachZ,
        normalX: wall.nx,
        normalZ: wall.nz,
        endX: beam.x,
        endY: beam.y,
        endZ: beam.z,
        armTimer: 1.2,
        armed: false,
      });
      return;
    }

    if (spec.isProjectile && spec.projKind) {
      const speed = spec.projSpeed ?? 34;
      room.projectiles.push({
        id: room.nextProjId++,
        ownerId: shooter.id,
        kind: spec.projKind,
        x: ox + dirX * 0.85,
        y: oy + dirY * 0.85,
        z: oz + dirZ * 0.85,
        vx: dirX * speed,
        vy: dirY * speed,
        vz: dirZ * speed,
        damage: spec.damage,
        radius: spec.projRadius ?? 0.22,
        life: 3.5,
      });
      return;
    }

    // Hitscan pellets
    for (let p = 0; p < spec.pellets; p++) {
      const spreadAngle = spec.pellets > 1 ? ((p / (spec.pellets - 1)) - 0.5) * spec.spread : 0;
      const sx = dirX + spreadAngle * Math.cos(shooter.state.yaw);
      const sy = dirY;
      const sz = dirZ - spreadAngle * Math.sin(shooter.state.yaw);
      const len = Math.hypot(sx, sy, sz) || 1;
      const hit = castPlayerRayShared(
        ox,
        oy,
        oz,
        sx / len,
        sy / len,
        sz / len,
        85,
        room.arena.collision.colliders,
        this.targetScratch,
        shooter.id,
      );
      if (hit.hitPlayerId) {
        if (hit.hitPlayerId.startsWith('enemy:')) {
          const eid = Number(hit.hitPlayerId.slice(6));
          const enemy = room.coopEnemies.find((ce) => ce.id === eid);
          if (enemy && enemy.alive) {
            this.damageCoopEnemy(room, shooter, enemy, spec.damage);
          }
        } else {
          const victim = room.players.get(hit.hitPlayerId);
          if (victim && victim.state.alive) {
            this.applyDamage(room, shooter, victim, spec.damage, shooter.weapon, ox, oz);
          }
        }
      }
    }
  }

  private explodeArea(
    room: RoomInstance,
    attacker: ConnectedPlayer | null,
    ex: number,
    ey: number,
    ez: number,
    maxDamage: number,
    radius: number,
    weapon: string,
    skipDirectId?: string | null,
  ): void {
    for (const target of room.players.values()) {
      if (!target.state.alive || target.id === skipDirectId) continue;
      const d = Math.hypot(target.state.x - ex, target.state.y + 0.9 - ey, target.state.z - ez);
      if (d <= radius) {
        const falloff = 1 - (d / radius) * 0.72;
        const dmg = Math.max(8, Math.round(maxDamage * falloff));
        this.applyDamage(room, attacker, target, dmg, weapon, ex, ez);
      }
    }
    if (room.settings.mode === 'coop') {
      for (const e of room.coopEnemies) {
        if (!e.alive || `enemy:${e.id}` === skipDirectId) continue;
        const d = Math.hypot(e.x - ex, e.y + 0.9 - ey, e.z - ez);
        if (d <= radius) {
          const falloff = 1 - (d / radius) * 0.7;
          const dmg = Math.max(10, Math.round(maxDamage * falloff));
          this.damageCoopEnemy(room, attacker, e, dmg);
        }
      }
    }
  }

  private applyDamage(
    room: RoomInstance,
    attacker: ConnectedPlayer | null,
    victim: ConnectedPlayer,
    rawDamage: number,
    weapon: string,
    sourceX: number,
    sourceZ: number,
  ): void {
    if (!victim.state.alive) return;
    if ((victim.state.invulnTimer ?? 0) > 0) return;

    let remaining = rawDamage;
    if (victim.state.armor > 0) {
      const absorbed = Math.min(victim.state.armor, Math.round(rawDamage * 0.5));
      victim.state.armor -= absorbed;
      remaining -= absorbed;
    }
    victim.state.hp = Math.max(0, victim.state.hp - remaining);
    room.pendingEvents.push({
      type: 'hit',
      attackerId: attacker ? attacker.id : 'world',
      victimId: victim.id,
      damage: rawDamage,
      x: victim.state.x,
      y: victim.state.y + 1.0,
      z: victim.state.z,
      sourceX,
      sourceZ,
    });

    if (victim.state.hp <= 0) {
      victim.state.alive = false;
      victim.state.respawnTimer = 3.0;
      victim.state.shrunkTimer = 0;
      victim.deaths += 1;
      if (attacker && attacker.id !== victim.id) {
        attacker.kills += 1;
      }
      const killLine = attacker && attacker.id !== victim.id ? pickQuip(QUIP_KILL) : undefined;
      room.pendingEvents.push({
        type: 'kill',
        attackerId: attacker ? attacker.id : 'world',
        attackerName: attacker ? attacker.name : 'Hazard',
        victimId: victim.id,
        victimName: victim.name,
        weapon,
        quip: killLine,
      });
      if (attacker && attacker.id !== victim.id && killLine) {
        room.pendingEvents.push({
          type: 'quip',
          playerId: attacker.id,
          playerName: attacker.name,
          category: 'kill',
          line: killLine,
          x: attacker.state.x,
          y: attacker.state.y,
          z: attacker.state.z,
        });
      }
      room.pendingEvents.push({
        type: 'quip',
        playerId: victim.id,
        playerName: victim.name,
        category: 'player_death',
        line: pickQuip(QUIP_DEATH),
        x: victim.state.x,
        y: victim.state.y,
        z: victim.state.z,
      });
    }
  }

  private pickBestSpawn(room: RoomInstance, excludePlayerId: string) {
    const spawns = room.arena.spawns;
    if (spawns.length <= 1 || room.players.size === 0) {
      const s = spawns[room.nextSpawnIdx % spawns.length];
      room.nextSpawnIdx += 1;
      return s;
    }
    let bestSpawn = spawns[room.nextSpawnIdx % spawns.length];
    let bestMinDist = -1;
    for (let i = 0; i < spawns.length; i++) {
      const candidate = spawns[(room.nextSpawnIdx + i) % spawns.length];
      let minDist = Infinity;
      for (const other of room.players.values()) {
        if (other.id === excludePlayerId || !other.state.alive) continue;
        const d = Math.hypot(candidate.x - other.state.x, candidate.z - other.state.z);
        if (d < minDist) minDist = d;
      }
      if (minDist > bestMinDist) {
        bestMinDist = minDist;
        bestSpawn = candidate;
      }
    }
    room.nextSpawnIdx += 1;
    return bestSpawn;
  }

  private respawnPlayer(room: RoomInstance, player: ConnectedPlayer): void {
    const spawn = this.pickBestSpawn(room, player.id);
    player.state.x = spawn.x;
    player.state.y = spawn.y;
    player.state.z = spawn.z;
    player.state.vx = 0;
    player.state.vy = 0;
    player.state.vz = 0;
    player.state.yaw = spawn.yaw;
    player.state.pitch = 0;
    player.state.hp = 100;
    player.state.armor = 50;
    player.state.alive = true;
    player.state.respawnTimer = 0;
    player.state.invulnTimer = 1.5;
    player.state.shrunkTimer = 0;
    player.state.grounded = true;

    room.pendingEvents.push({
      type: 'quip',
      playerId: player.id,
      playerName: player.name,
      category: 'enter_level',
      line: pickQuip(QUIP_SPAWN),
      x: spawn.x,
      y: spawn.y,
      z: spawn.z,
    });
  }

  private finishMatch(
    room: RoomInstance,
    reason: 'fragLimit' | 'timeLimit' | 'coopVictory' | 'hostEnded',
    winnerName: string,
  ): void {
    if (room.phase !== 'playing') return;
    room.phase = 'ended';
    const standings = this.serializeLobbyPlayers(room).sort((a, b) => b.kills - a.kills || a.deaths - b.deaths);
    const msg = {
      v: NET_PROTOCOL_VERSION,
      type: 'matchEnded' as const,
      reason,
      winnerName,
      standings,
    };
    for (const p of room.players.values()) {
      this.sendJson(p.ws, msg);
    }
    room.pendingEvents.push({
      type: 'quip',
      playerId: room.hostId,
      playerName: winnerName,
      category: 'exit_level',
      line: pickQuip(QUIP_VICTORY),
      x: 0,
      y: 0,
      z: 0,
    });
    this.broadcastLobbyState(room);
  }

  private broadcastSnapshot(room: RoomInstance): void {
    const players: NetPlayerSnapshot[] = [];
    for (const p of room.players.values()) {
      players.push({
        id: p.id,
        name: p.name,
        x: Number(p.state.x.toFixed(3)),
        y: Number(p.state.y.toFixed(3)),
        z: Number(p.state.z.toFixed(3)),
        vx: Number(p.state.vx.toFixed(3)),
        vy: Number(p.state.vy.toFixed(3)),
        vz: Number(p.state.vz.toFixed(3)),
        yaw: Number(p.state.yaw.toFixed(4)),
        pitch: Number(p.state.pitch.toFixed(4)),
        crouchBlend: Number(p.state.crouchBlend.toFixed(2)),
        grounded: p.state.grounded,
        hp: p.state.hp,
        armor: p.state.armor,
        alive: p.state.alive,
        invuln: (p.state.invulnTimer ?? 0) > 0,
        shrunk: (p.state.shrunkTimer ?? 0) > 0,
        kills: p.kills,
        deaths: p.deaths,
        weapon: p.weapon,
        lastAckSeq: p.state.lastProcessedSeq,
        isHost: room.hostId === p.id,
        muted: p.muted,
        pingMs: Math.round(p.pingMs),
        respawnTimer: Number(p.state.respawnTimer.toFixed(1)),
      });
    }

    const projectiles: NetProjectileSnapshot[] = [];
    for (let i = 0; i < room.projectiles.length; i++) {
      const pr = room.projectiles[i];
      projectiles.push({
        id: pr.id,
        ownerId: pr.ownerId,
        kind: pr.kind,
        x: Number(pr.x.toFixed(2)),
        y: Number(pr.y.toFixed(2)),
        z: Number(pr.z.toFixed(2)),
      });
    }

    const pickups: NetPickupSnapshot[] = room.pickups.map((pk) => ({
      id: pk.id,
      type: pk.type,
      x: pk.x,
      y: pk.y,
      z: pk.z,
      active: pk.active,
    }));

    const pipeBombs: NetPipeBombSnapshot[] = room.pipeBombs.map((pb) => ({
      id: pb.id,
      ownerId: pb.ownerId,
      x: Number(pb.x.toFixed(2)),
      y: Number(pb.y.toFixed(2)),
      z: Number(pb.z.toFixed(2)),
    }));

    const tripbombs: NetTripbombSnapshot[] = room.tripbombs.map((tb) => ({
      id: tb.id,
      ownerId: tb.ownerId,
      x: Number(tb.x.toFixed(2)),
      y: Number(tb.y.toFixed(2)),
      z: Number(tb.z.toFixed(2)),
      endX: Number(tb.endX.toFixed(2)),
      endY: Number(tb.endY.toFixed(2)),
      endZ: Number(tb.endZ.toFixed(2)),
      armed: tb.armed,
    }));

    const coopEnemies: NetCoopEnemySnapshot[] | undefined =
      room.settings.mode === 'coop'
        ? room.coopEnemies.map((e) => ({
            id: e.id,
            type: e.type,
            x: Number(e.x.toFixed(2)),
            y: Number(e.y.toFixed(2)),
            z: Number(e.z.toFixed(2)),
            yaw: Number(e.yaw.toFixed(3)),
            hp: e.hp,
            maxHp: e.maxHp,
            alive: e.alive,
            frozen: e.frozenTimer > 0,
            shrunk: e.shrunkTimer > 0,
          }))
        : undefined;

    const matchTimeRemainingSec =
      room.phase === 'playing' && room.settings.mode === 'deathmatch' && room.settings.timeLimitSec > 0
        ? Math.max(0, Math.ceil(room.settings.timeLimitSec - room.matchElapsedSec))
        : null;

    const msg: ServerSnapshotMessage = {
      v: NET_PROTOCOL_VERSION,
      type: 'snapshot',
      tick: room.tickCount,
      serverTime: Date.now(),
      roomCode: room.code,
      phase: room.phase,
      matchTimeRemainingSec,
      players,
      projectiles,
      pickups,
      pipeBombs,
      tripbombs,
      coopEnemies,
      coopProgress: room.settings.mode === 'coop' ? room.coopProgress : undefined,
      events: room.pendingEvents.splice(0, room.pendingEvents.length),
    };

    const encoded = JSON.stringify(msg);
    const byteLen = Buffer.byteLength(encoded, 'utf8');
    for (const p of room.players.values()) {
      if (p.ws.readyState === 1) {
        this.bytesSentTotal += byteLen;
        p.ws.send(encoded);
      }
    }
  }
}
