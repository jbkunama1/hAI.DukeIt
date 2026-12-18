import {
  FIXED_SIM_DT,
  SimInputState,
  SimPlayerState,
  stepPlayerSimulation,
} from '../../shared/physics';
import { getMultiplayerArena, SharedArenaConfig } from '../../shared/arenaGeometry';
import {
  CustomArenaPayload,
  INTERPOLATION_BUFFER_MS,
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
  ServerChatMessage,
  ServerLobbyStateMessage,
  ServerMatchEndedMessage,
  ServerMatchStartedMessage,
  ServerSnapshotMessage,
  ServerToClientMessage,
} from '../../shared/protocol';

export type NetConnectionStatus =
  | 'offline'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'error';

export interface InterpolatedRemotePlayer {
  id: string;
  name: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  pitch: number;
  hp: number;
  alive: boolean;
  invuln: boolean;
  shrunk: boolean;
  weapon: string;
  kills: number;
  deaths: number;
  isHost: boolean;
  muted: boolean;
  pingMs: number;
}

interface BufferedRemoteFrame {
  serverTime: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  pitch: number;
  hp: number;
  alive: boolean;
  invuln: boolean;
  shrunk: boolean;
  weapon: string;
  name: string;
  kills: number;
  deaths: number;
  isHost: boolean;
  muted: boolean;
  pingMs: number;
}

export interface NetClientCallbacks {
  onStatusChange?: (status: NetConnectionStatus, errorMessage?: string | null) => void;
  onWelcome?: (
    playerId: string,
    roomCode: string,
    arena: SharedArenaConfig,
    phase: NetRoomPhase,
    settings: NetRoomSettings,
    players: NetLobbyPlayer[],
    isHost: boolean,
  ) => void;
  onLobbyState?: (msg: ServerLobbyStateMessage) => void;
  onMatchStarted?: (msg: ServerMatchStartedMessage, arena: SharedArenaConfig) => void;
  onMatchEnded?: (msg: ServerMatchEndedMessage) => void;
  onChat?: (msg: ServerChatMessage) => void;
  onKicked?: (reason: string) => void;
  onEvents?: (events: readonly NetSnapshotEvent[]) => void;
  onServerHealthUpdate?: (
    hp: number,
    armor: number,
    alive: boolean,
    invuln: boolean,
    shrunk: boolean,
    respawnTimer: number,
  ) => void;
}

export class NetClient {
  private ws: WebSocket | null = null;
  private status: NetConnectionStatus = 'offline';
  private url = '';
  private roomCode = 'ARENA1';
  private playerName = 'Duke';
  private initialArenaId = 'e1l1_dm';
  private initialCustomArena: CustomArenaPayload | null = null;
  private playerId: string | null = null;
  private arena: SharedArenaConfig = getMultiplayerArena('e1l1_dm');

  private phase: NetRoomPhase = 'lobby';
  private hostId = '';
  private settings: NetRoomSettings = {
    mode: 'deathmatch',
    arenaId: 'e1l1_dm',
    fragLimit: 15,
    timeLimitSec: 300,
    weaponRespawn: true,
    allowLateJoin: true,
    customArena: null,
  };
  private lobbyPlayers: NetLobbyPlayer[] = [];
  private matchTimeRemainingSec: number | null = null;

  private seq = 1;
  private pendingInputs: NetInputPacket[] = [];
  private remoteBuffers = new Map<string, BufferedRemoteFrame[]>();
  private latestProjectiles: NetProjectileSnapshot[] = [];
  private latestPickups: NetPickupSnapshot[] = [];
  private latestPipeBombs: NetPipeBombSnapshot[] = [];
  private latestTripbombs: NetTripbombSnapshot[] = [];
  private latestCoopEnemies: NetCoopEnemySnapshot[] = [];
  private latestCoopProgress: NetCoopProgress | null = null;
  private latestStandings: NetPlayerSnapshot[] = [];
  private interpolatedScratch: InterpolatedRemotePlayer[] = [];

  private serverClockOffsetMs = 0;
  private hasClockSync = false;
  private pingMs = 0;
  private lastPacketRecvAt = 0;
  private lastSnapshotTick = 0;
  private expectedSnapshotPackets = 0;
  private lostSnapshotPackets = 0;
  private packetLossPct = 0;

  private pingTimer: number | null = null;
  private reconnectTimer: number | null = null;
  private reconnectAttempt = 0;
  private intentionalClose = false;
  private playerCount = 0;
  private lastError: string | null = null;

  public predictedState: SimPlayerState = {
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: 0,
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
    invulnTimer: 0,
    shrunkTimer: 0,
  };

  private simInputScratch: SimInputState = {
    seq: 0,
    moveForward: 0,
    moveRight: 0,
    yaw: 0,
    pitch: 0,
    sprint: false,
    jump: false,
    crouch: false,
    fire: false,
    weapon: 'shotgun',
  };

  private callbacks: NetClientCallbacks;

  constructor(callbacks: NetClientCallbacks = {}) {
    this.callbacks = callbacks;
  }

  public getStatus(): NetConnectionStatus {
    return this.status;
  }

  public getPingMs(): number {
    return Math.round(this.pingMs);
  }

  public getPacketLossPct(): number {
    return Math.round(this.packetLossPct);
  }

  public getRoomCode(): string {
    return this.roomCode;
  }

  public getPlayerCount(): number {
    return this.playerCount || this.lobbyPlayers.length;
  }

  public getPlayerId(): string | null {
    return this.playerId;
  }

  public getIsHost(): boolean {
    return Boolean(this.playerId && this.hostId && this.playerId === this.hostId);
  }

  public getHostId(): string {
    return this.hostId;
  }

  public getPhase(): NetRoomPhase {
    return this.phase;
  }

  public getSettings(): NetRoomSettings {
    return this.settings;
  }

  public getArena(): SharedArenaConfig {
    return this.arena;
  }

  public getLobbyPlayers(): readonly NetLobbyPlayer[] {
    return this.lobbyPlayers;
  }

  public getMatchTimeRemainingSec(): number | null {
    return this.matchTimeRemainingSec;
  }

  public getLastError(): string | null {
    return this.lastError;
  }

  public getProjectiles(): readonly NetProjectileSnapshot[] {
    return this.latestProjectiles;
  }

  public getPickups(): readonly NetPickupSnapshot[] {
    return this.latestPickups;
  }

  public getPipeBombs(): readonly NetPipeBombSnapshot[] {
    return this.latestPipeBombs;
  }

  public getTripbombs(): readonly NetTripbombSnapshot[] {
    return this.latestTripbombs;
  }

  public getCoopEnemies(): readonly NetCoopEnemySnapshot[] {
    return this.latestCoopEnemies;
  }

  public getCoopProgress(): NetCoopProgress | null {
    return this.latestCoopProgress;
  }

  public getStandings(): readonly NetPlayerSnapshot[] {
    return this.latestStandings;
  }

  public connect(
    url: string,
    roomCode: string,
    playerName: string,
    arenaId = 'e1l1_dm',
    customArena: CustomArenaPayload | null = null,
  ): void {
    this.disconnect();
    this.intentionalClose = false;
    this.url = url.trim() || 'ws://localhost:3001';
    this.roomCode = roomCode.trim().toUpperCase() || 'ARENA1';
    this.playerName = playerName.trim() || 'Duke';
    this.initialArenaId = arenaId || 'e1l1_dm';
    this.initialCustomArena = customArena;
    this.reconnectAttempt = 0;
    this.lastError = null;
    this.openSocket(false);
  }

  public disconnect(): void {
    this.intentionalClose = true;
    this.stopTimers();
    if (this.ws) {
      try {
        this.ws.close(1000, 'Client disconnect');
      } catch {
        // Ignore
      }
      this.ws = null;
    }
    this.pendingInputs.length = 0;
    this.remoteBuffers.clear();
    this.latestProjectiles = [];
    this.latestPickups = [];
    this.latestPipeBombs = [];
    this.latestTripbombs = [];
    this.latestCoopEnemies = [];
    this.latestCoopProgress = null;
    this.latestStandings = [];
    this.lobbyPlayers = [];
    this.playerId = null;
    this.hostId = '';
    this.phase = 'lobby';
    this.playerCount = 0;
    this.hasClockSync = false;
    this.lastSnapshotTick = 0;
    this.expectedSnapshotPackets = 0;
    this.lostSnapshotPackets = 0;
    this.packetLossPct = 0;
    this.setStatus('offline', null);
  }

  public sendUpdateSettings(settings: NetRoomSettings): void {
    this.sendJson({
      v: NET_PROTOCOL_VERSION,
      type: 'updateRoomSettings',
      settings,
    });
  }

  public sendStartMatch(): void {
    this.sendJson({
      v: NET_PROTOCOL_VERSION,
      type: 'startMatch',
    });
  }

  public sendReturnToLobby(): void {
    this.sendJson({
      v: NET_PROTOCOL_VERSION,
      type: 'returnToLobby',
    });
  }

  public sendChat(text: string): void {
    const trimmed = text.trim();
    if (!trimmed) return;
    this.sendJson({
      v: NET_PROTOCOL_VERSION,
      type: 'chat',
      text: trimmed,
    });
  }

  public sendKickPlayer(targetId: string): void {
    this.sendJson({
      v: NET_PROTOCOL_VERSION,
      type: 'kickPlayer',
      targetId,
    });
  }

  public sendMutePlayer(targetId: string, muted: boolean): void {
    this.sendJson({
      v: NET_PROTOCOL_VERSION,
      type: 'mutePlayer',
      targetId,
      muted,
    });
  }

  public sendDetonatePipeBombs(): void {
    this.sendJson({
      v: NET_PROTOCOL_VERSION,
      type: 'detonatePipeBombs',
    });
  }

  public sendInteract(): void {
    this.sendJson({
      v: NET_PROTOCOL_VERSION,
      type: 'interact',
    });
  }

  private setStatus(status: NetConnectionStatus, errorMsg: string | null = null): void {
    this.status = status;
    this.lastError = errorMsg;
    this.callbacks.onStatusChange?.(status, errorMsg);
  }

  private openSocket(isReconnect: boolean): void {
    this.setStatus(isReconnect ? 'reconnecting' : 'connecting', null);
    let socket: WebSocket;
    try {
      socket = new WebSocket(this.url);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Invalid WebSocket URL';
      this.setStatus('error', msg);
      return;
    }
    this.ws = socket;

    socket.onopen = () => {
      if (this.ws !== socket) return;
      this.reconnectAttempt = 0;
      this.lastPacketRecvAt = performance.now();
      this.sendJson({
        v: NET_PROTOCOL_VERSION,
        type: 'joinRoom',
        roomCode: this.roomCode,
        playerName: this.playerName,
        arenaId: this.initialArenaId,
        customArena: this.initialCustomArena,
      });
      this.sendPing();
      this.startPingAndTimeoutLoop();
    };

    socket.onmessage = (evt) => {
      if (this.ws !== socket || typeof evt.data !== 'string') return;
      this.lastPacketRecvAt = performance.now();
      let msg: ServerToClientMessage;
      try {
        msg = JSON.parse(evt.data) as ServerToClientMessage;
      } catch {
        return;
      }
      if (!msg || msg.v !== NET_PROTOCOL_VERSION) return;

      if (msg.type === 'welcome') {
        this.playerId = msg.playerId;
        this.roomCode = msg.roomCode;
        this.phase = msg.phase;
        this.settings = msg.settings;
        this.lobbyPlayers = msg.players;
        const hostPlayer = msg.players.find((p) => p.isHost);
        this.hostId = hostPlayer ? hostPlayer.id : msg.isHost ? msg.playerId : '';
        this.arena = getMultiplayerArena(msg.settings.arenaId, msg.settings.customArena);
        this.pendingInputs.length = 0;
        this.remoteBuffers.clear();
        this.setStatus('connected', null);
        this.callbacks.onWelcome?.(
          msg.playerId,
          msg.roomCode,
          this.arena,
          msg.phase,
          msg.settings,
          msg.players,
          msg.isHost,
        );
      } else if (msg.type === 'lobbyState') {
        this.roomCode = msg.roomCode;
        this.phase = msg.phase;
        this.hostId = msg.hostId;
        this.settings = msg.settings;
        this.lobbyPlayers = msg.players;
        this.arena = getMultiplayerArena(msg.settings.arenaId, msg.settings.customArena);
        this.callbacks.onLobbyState?.(msg);
      } else if (msg.type === 'matchStarted') {
        this.phase = 'playing';
        this.settings = msg.settings;
        this.arena = getMultiplayerArena(msg.settings.arenaId, msg.settings.customArena);
        this.pendingInputs.length = 0;
        this.remoteBuffers.clear();
        this.lastSnapshotTick = 0;
        this.expectedSnapshotPackets = 0;
        this.lostSnapshotPackets = 0;
        this.packetLossPct = 0;
        this.predictedState.x = msg.spawn.x;
        this.predictedState.y = msg.spawn.y;
        this.predictedState.z = msg.spawn.z;
        this.predictedState.vx = 0;
        this.predictedState.vy = 0;
        this.predictedState.vz = 0;
        this.predictedState.yaw = msg.spawn.yaw;
        this.predictedState.pitch = 0;
        this.predictedState.hp = 100;
        this.predictedState.armor = 50;
        this.predictedState.alive = true;
        this.callbacks.onMatchStarted?.(msg, this.arena);
      } else if (msg.type === 'matchEnded') {
        this.phase = 'ended';
        this.callbacks.onMatchEnded?.(msg);
      } else if (msg.type === 'chat') {
        this.callbacks.onChat?.(msg);
      } else if (msg.type === 'kicked') {
        this.intentionalClose = true;
        this.callbacks.onKicked?.(msg.reason);
        this.disconnect();
      } else if (msg.type === 'pong') {
        const rtt = Math.max(1, performance.now() - msg.clientTime);
        this.pingMs = this.pingMs === 0 ? rtt : this.pingMs * 0.75 + rtt * 0.25;
        const estimatedServerNow = msg.serverTime + rtt * 0.5;
        const offset = estimatedServerNow - Date.now();
        this.serverClockOffsetMs = this.hasClockSync
          ? this.serverClockOffsetMs * 0.8 + offset * 0.2
          : offset;
        this.hasClockSync = true;
      } else if (msg.type === 'snapshot') {
        this.handleSnapshot(msg);
      } else if (msg.type === 'error') {
        this.setStatus('error', msg.message);
      }
    };

    socket.onerror = () => {
      if (this.ws !== socket) return;
      if (!this.intentionalClose && this.status === 'connecting') {
        this.setStatus('error', `Could not connect to ${this.url}`);
      }
    };

    socket.onclose = () => {
      if (this.ws !== socket) return;
      this.ws = null;
      this.stopTimers();
      if (this.intentionalClose) return;
      this.scheduleReconnect();
    };
  }

  private startPingAndTimeoutLoop(): void {
    this.stopTimers();
    this.pingTimer = window.setInterval(() => {
      if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
      if (performance.now() - this.lastPacketRecvAt > 6500) {
        this.ws.close(4000, 'Connection timeout');
        return;
      }
      this.sendPing();
    }, 1500);
  }

  private stopTimers(): void {
    if (this.pingTimer !== null) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private scheduleReconnect(): void {
    if (this.reconnectAttempt >= 5) {
      this.setStatus('error', 'Connection lost — max reconnect attempts reached.');
      return;
    }
    const delayMs = Math.min(8000, 1000 * Math.pow(2, this.reconnectAttempt));
    this.reconnectAttempt += 1;
    this.setStatus('reconnecting', `Reconnecting (${this.reconnectAttempt}/5)...`);
    this.reconnectTimer = window.setTimeout(() => {
      if (!this.intentionalClose) {
        this.openSocket(true);
      }
    }, delayMs);
  }

  private sendPing(): void {
    this.sendJson({
      v: NET_PROTOCOL_VERSION,
      type: 'ping',
      clientTime: performance.now(),
    });
  }

  private sendJson(payload: object): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  public sendAndPredictInput(params: {
    moveForward: number;
    moveRight: number;
    yaw: number;
    pitch: number;
    sprint: boolean;
    jump: boolean;
    crouch: boolean;
    fire: boolean;
    weapon: string;
  }): void {
    const seq = this.seq++;
    const packet: NetInputPacket = {
      v: NET_PROTOCOL_VERSION,
      type: 'input',
      seq,
      clientTime: Date.now(),
      moveForward: params.moveForward,
      moveRight: params.moveRight,
      yaw: params.yaw,
      pitch: params.pitch,
      sprint: params.sprint,
      jump: params.jump,
      crouch: params.crouch,
      fire: params.fire,
      weapon: params.weapon,
    };

    this.sendJson(packet);

    if (this.pendingInputs.length > 120) {
      this.pendingInputs.shift();
    }
    this.pendingInputs.push(packet);

    this.simInputScratch.seq = packet.seq;
    this.simInputScratch.moveForward = packet.moveForward;
    this.simInputScratch.moveRight = packet.moveRight;
    this.simInputScratch.yaw = packet.yaw;
    this.simInputScratch.pitch = packet.pitch;
    this.simInputScratch.sprint = packet.sprint;
    this.simInputScratch.jump = packet.jump;
    this.simInputScratch.crouch = packet.crouch;
    this.simInputScratch.fire = packet.fire;
    this.simInputScratch.weapon = packet.weapon;

    stepPlayerSimulation(
      this.predictedState,
      this.simInputScratch,
      this.arena.collision,
      FIXED_SIM_DT,
    );
  }

  private handleSnapshot(msg: ServerSnapshotMessage): void {
    const stride = Math.max(1, Math.round(SERVER_TICK_HZ / SNAPSHOT_HZ));
    if (this.lastSnapshotTick > 0 && msg.tick > this.lastSnapshotTick) {
      const tickDelta = msg.tick - this.lastSnapshotTick;
      const expected = Math.max(1, Math.round(tickDelta / stride));
      const lost = Math.max(0, expected - 1);
      this.expectedSnapshotPackets += expected;
      this.lostSnapshotPackets += lost;
      if (this.expectedSnapshotPackets >= 15) {
        this.packetLossPct = Math.min(100, (this.lostSnapshotPackets / this.expectedSnapshotPackets) * 100);
        if (this.expectedSnapshotPackets > 120) {
          this.expectedSnapshotPackets = Math.round(this.expectedSnapshotPackets * 0.5);
          this.lostSnapshotPackets = Math.round(this.lostSnapshotPackets * 0.5);
        }
      }
    }
    this.lastSnapshotTick = msg.tick;

    this.phase = msg.phase;
    this.matchTimeRemainingSec = msg.matchTimeRemainingSec;
    this.playerCount = msg.players.length;
    this.latestProjectiles = msg.projectiles;
    this.latestPickups = msg.pickups;
    this.latestPipeBombs = msg.pipeBombs;
    this.latestTripbombs = msg.tripbombs;
    this.latestCoopEnemies = msg.coopEnemies ?? [];
    this.latestCoopProgress = msg.coopProgress ?? null;
    this.latestStandings = msg.players;

    if (!this.hasClockSync) {
      this.serverClockOffsetMs = msg.serverTime - Date.now();
      this.hasClockSync = true;
    }

    const seenIds = new Set<string>();
    for (let i = 0; i < msg.players.length; i++) {
      const sp = msg.players[i];
      seenIds.add(sp.id);
      if (sp.id === this.playerId) {
        this.reconcileLocalPlayer(sp);
      } else {
        let buf = this.remoteBuffers.get(sp.id);
        if (!buf) {
          buf = [];
          this.remoteBuffers.set(sp.id, buf);
        }
        buf.push({
          serverTime: msg.serverTime,
          x: sp.x,
          y: sp.y,
          z: sp.z,
          vx: sp.vx,
          vz: sp.vz,
          yaw: sp.yaw,
          pitch: sp.pitch,
          hp: sp.hp,
          alive: sp.alive,
          invuln: sp.invuln,
          shrunk: sp.shrunk,
          weapon: sp.weapon,
          name: sp.name,
          kills: sp.kills,
          deaths: sp.deaths,
          isHost: sp.isHost,
          muted: sp.muted,
          pingMs: sp.pingMs,
        });
        if (buf.length > 20) {
          buf.shift();
        }
      }
    }

    for (const key of this.remoteBuffers.keys()) {
      if (!seenIds.has(key)) {
        this.remoteBuffers.delete(key);
      }
    }

    if (msg.events.length > 0) {
      this.callbacks.onEvents?.(msg.events);
    }
  }

  private reconcileLocalPlayer(auth: NetPlayerSnapshot): void {
    this.callbacks.onServerHealthUpdate?.(
      auth.hp,
      auth.armor,
      auth.alive,
      auth.invuln,
      auth.shrunk,
      auth.respawnTimer,
    );

    while (this.pendingInputs.length > 0 && this.pendingInputs[0].seq <= auth.lastAckSeq) {
      this.pendingInputs.shift();
    }

    const prevX = this.predictedState.x;
    const prevY = this.predictedState.y;
    const prevZ = this.predictedState.z;

    this.predictedState.x = auth.x;
    this.predictedState.y = auth.y;
    this.predictedState.z = auth.z;
    this.predictedState.vx = auth.vx;
    this.predictedState.vy = auth.vy;
    this.predictedState.vz = auth.vz;
    this.predictedState.grounded = auth.grounded;
    this.predictedState.crouchBlend = auth.crouchBlend;
    this.predictedState.hp = auth.hp;
    this.predictedState.armor = auth.armor;
    this.predictedState.alive = auth.alive;
    this.predictedState.lastProcessedSeq = auth.lastAckSeq;

    for (let i = 0; i < this.pendingInputs.length; i++) {
      const pkt = this.pendingInputs[i];
      this.simInputScratch.seq = pkt.seq;
      this.simInputScratch.moveForward = pkt.moveForward;
      this.simInputScratch.moveRight = pkt.moveRight;
      this.simInputScratch.yaw = pkt.yaw;
      this.simInputScratch.pitch = pkt.pitch;
      this.simInputScratch.sprint = pkt.sprint;
      this.simInputScratch.jump = pkt.jump;
      this.simInputScratch.crouch = pkt.crouch;
      this.simInputScratch.fire = pkt.fire;
      this.simInputScratch.weapon = pkt.weapon;
      stepPlayerSimulation(
        this.predictedState,
        this.simInputScratch,
        this.arena.collision,
        FIXED_SIM_DT,
      );
    }

    const errX = this.predictedState.x - prevX;
    const errY = this.predictedState.y - prevY;
    const errZ = this.predictedState.z - prevZ;
    const errDist = Math.hypot(errX, errY, errZ);
    if (errDist > 0.001 && errDist < 0.35) {
      this.predictedState.x = prevX + errX * 0.35;
      this.predictedState.y = prevY + errY * 0.35;
      this.predictedState.z = prevZ + errZ * 0.35;
    }
  }

  public getInterpolatedRemotePlayers(): readonly InterpolatedRemotePlayer[] {
    const renderTime = Date.now() + this.serverClockOffsetMs - INTERPOLATION_BUFFER_MS;
    let outCount = 0;

    for (const [id, buf] of this.remoteBuffers.entries()) {
      if (buf.length === 0) continue;

      let chosen = buf[buf.length - 1];
      let x = chosen.x;
      let y = chosen.y;
      let z = chosen.z;
      let yaw = chosen.yaw;
      let pitch = chosen.pitch;

      if (buf.length >= 2) {
        let f0 = buf[0];
        let f1 = buf[buf.length - 1];
        if (renderTime <= f0.serverTime) {
          chosen = f0;
          x = f0.x;
          y = f0.y;
          z = f0.z;
          yaw = f0.yaw;
          pitch = f0.pitch;
        } else if (renderTime < f1.serverTime) {
          for (let i = 0; i < buf.length - 1; i++) {
            if (buf[i].serverTime <= renderTime && buf[i + 1].serverTime >= renderTime) {
              f0 = buf[i];
              f1 = buf[i + 1];
              break;
            }
          }
          const span = Math.max(1, f1.serverTime - f0.serverTime);
          const alpha = Math.max(0, Math.min(1, (renderTime - f0.serverTime) / span));
          x = f0.x + (f1.x - f0.x) * alpha;
          y = f0.y + (f1.y - f0.y) * alpha;
          z = f0.z + (f1.z - f0.z) * alpha;
          let dyaw = ((f1.yaw - f0.yaw + Math.PI) % (Math.PI * 2)) - Math.PI;
          if (dyaw < -Math.PI) dyaw += Math.PI * 2;
          yaw = f0.yaw + dyaw * alpha;
          pitch = f0.pitch + (f1.pitch - f0.pitch) * alpha;
          chosen = f1;
        }
      }

      let entry = this.interpolatedScratch[outCount];
      if (!entry) {
        entry = {
          id: '',
          name: '',
          x: 0,
          y: 0,
          z: 0,
          vx: 0,
          vz: 0,
          yaw: 0,
          pitch: 0,
          hp: 100,
          alive: true,
          invuln: false,
          shrunk: false,
          weapon: 'shotgun',
          kills: 0,
          deaths: 0,
          isHost: false,
          muted: false,
          pingMs: 0,
        };
        this.interpolatedScratch[outCount] = entry;
      }
      entry.id = id;
      entry.name = chosen.name;
      entry.x = x;
      entry.y = y;
      entry.z = z;
      entry.vx = chosen.vx;
      entry.vz = chosen.vz;
      entry.yaw = yaw;
      entry.pitch = pitch;
      entry.hp = chosen.hp;
      entry.alive = chosen.alive;
      entry.invuln = chosen.invuln;
      entry.shrunk = chosen.shrunk;
      entry.weapon = chosen.weapon;
      entry.kills = chosen.kills;
      entry.deaths = chosen.deaths;
      entry.isHost = chosen.isHost;
      entry.muted = chosen.muted;
      entry.pingMs = chosen.pingMs;
      outCount += 1;
    }

    this.interpolatedScratch.length = outCount;
    return this.interpolatedScratch;
  }
}
