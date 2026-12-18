import http from 'node:http';
import WebSocket, { WebSocketServer } from 'ws';
import {
  FIXED_SIM_DT,
  SimInputState,
  SimPlayerState,
  stepPlayerSimulation,
} from '../shared/physics.ts';
import { getMultiplayerArena } from '../shared/arenaGeometry.ts';
import {
  MAX_WS_PAYLOAD_BYTES,
  NET_PROTOCOL_VERSION,
  NetInputPacket,
  ServerSnapshotMessage,
  ServerToClientMessage,
  parseClientMessage,
} from '../shared/protocol.ts';
import { RoomManager } from './roomManager.ts';

const BOT_COUNT = 4;
const ONE_WAY_LATENCY_MS = 50; // 100 ms RTT total
const PACKET_LOSS_PROB = 0.03; // 3% packet loss
const TEST_DURATION_MS = 5000;

interface BotState {
  name: string;
  ws: WebSocket;
  playerId: string | null;
  seq: number;
  pendingInputs: NetInputPacket[];
  predicted: SimPlayerState;
  snapshotsReceived: number;
  snapshotsDroppedSim: number;
  inputsSent: number;
  inputsDroppedSim: number;
  rttSamples: number[];
  reconCorrections: number[];
  lastKillCount: number;
}

function createInitialSimState(): SimPlayerState {
  return {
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
  };
}

async function runStressTest(): Promise<void> {
  const roomManager = new RoomManager({
    maxRooms: 16,
    rateLimitPerSec: 200,
    log: () => {
      // Quiet during automated benchmark
    },
  });

  const server = http.createServer((req, res) => {
    if (req.url === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(roomManager.getMetrics()));
      return;
    }
    res.writeHead(404);
    res.end();
  });

  const wss = new WebSocketServer({ server, maxPayload: MAX_WS_PAYLOAD_BYTES });

  wss.on('connection', (ws) => {
    ws.on('message', (data, isBinary) => {
      if (isBinary) return;
      const rawText = typeof data === 'string' ? data : data.toString('utf8');
      roomManager.recordBytesReceived(Buffer.byteLength(rawText, 'utf8'));
      if (!roomManager.checkRateLimit(ws)) return;
      const msg = parseClientMessage(rawText);
      if (!msg) return;
      if (msg.type === 'ping') {
        roomManager.sendJson(ws, {
          v: NET_PROTOCOL_VERSION,
          type: 'pong',
          clientTime: msg.clientTime,
          serverTime: Date.now(),
        });
      } else if (msg.type === 'joinRoom') {
        roomManager.joinRoom(ws, msg.roomCode, msg.playerName, msg.arenaId);
      } else if (msg.type === 'input') {
        roomManager.enqueueInput(ws, msg);
      }
    });
    ws.on('close', () => roomManager.removeSocket(ws));
    ws.on('error', () => roomManager.removeSocket(ws));
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') {
    throw new Error('Failed to bind ephemeral port');
  }
  const url = `ws://127.0.0.1:${address.port}`;
  const arena = getMultiplayerArena('e1l1_dm');

  const bots: BotState[] = [];
  const timers = new Set<NodeJS.Timeout>();

  const scheduleDelayed = (fn: () => void, ms: number) => {
    const t = setTimeout(() => {
      timers.delete(t);
      fn();
    }, ms);
    timers.add(t);
  };

  // Connect 4 bots
  await Promise.all(
    Array.from({ length: BOT_COUNT }, (_, idx) => {
      return new Promise<void>((resolve, reject) => {
        const name = `Bot_${idx + 1}`;
        const ws = new WebSocket(url);
        const bot: BotState = {
          name,
          ws,
          playerId: null,
          seq: 1,
          pendingInputs: [],
          predicted: createInitialSimState(),
          snapshotsReceived: 0,
          snapshotsDroppedSim: 0,
          inputsSent: 0,
          inputsDroppedSim: 0,
          rttSamples: [],
          reconCorrections: [],
          lastKillCount: 0,
        };
        bots.push(bot);

        const timeout = setTimeout(() => reject(new Error(`${name} join timeout`)), 4000);

        ws.on('open', () => {
          ws.send(
            JSON.stringify({
              v: NET_PROTOCOL_VERSION,
              type: 'joinRoom',
              roomCode: 'BOTTEST',
              playerName: name,
              arenaId: 'e1l1_dm',
            }),
          );
        });

        ws.on('message', (raw) => {
          const text = typeof raw === 'string' ? raw : raw.toString('utf8');
          let msg: ServerToClientMessage;
          try {
            msg = JSON.parse(text) as ServerToClientMessage;
          } catch {
            return;
          }

          // Welcome is reliable handshake; simulate latency+loss on snapshots & pongs
          if (msg.type === 'welcome') {
            bot.playerId = msg.playerId;
            clearTimeout(timeout);
            resolve();
            return;
          }

          if (Math.random() < PACKET_LOSS_PROB) {
            if (msg.type === 'snapshot') bot.snapshotsDroppedSim += 1;
            return;
          }

          scheduleDelayed(() => {
            if (msg.type === 'pong') {
              bot.rttSamples.push(performance.now() - msg.clientTime);
            } else if (msg.type === 'snapshot') {
              handleBotSnapshot(bot, msg, arena.collision);
            }
          }, ONE_WAY_LATENCY_MS);
        });

        ws.on('error', reject);
      });
    }),
  );

  // Start server simulation & CPU measurement window
  roomManager.start();
  const cpuStart = process.cpuUsage();
  const wallStart = performance.now();

  let tickCounter = 0;
  const inputInterval = setInterval(() => {
    tickCounter += 1;
    for (let i = 0; i < bots.length; i++) {
      const bot = bots[i];
      if (bot.ws.readyState !== WebSocket.OPEN) continue;

      const angle = tickCounter * 0.04 + i * (Math.PI * 0.5);
      const pkt: NetInputPacket = {
        v: NET_PROTOCOL_VERSION,
        type: 'input',
        seq: bot.seq++,
        clientTime: Date.now(),
        moveForward: Math.sin(angle * 0.7) > -0.3 ? 1 : -1,
        moveRight: Math.cos(angle) > 0 ? 0.6 : -0.6,
        yaw: angle,
        pitch: 0,
        sprint: tickCounter % 120 < 80,
        jump: tickCounter % 90 === i * 15,
        crouch: false,
        fire: tickCounter % 20 === i * 3,
        weapon: i % 2 === 0 ? 'chaingun' : 'shotgun',
      };

      // Client prediction
      bot.pendingInputs.push(pkt);
      if (bot.pendingInputs.length > 120) bot.pendingInputs.shift();
      const simIn: SimInputState = {
        seq: pkt.seq,
        moveForward: pkt.moveForward,
        moveRight: pkt.moveRight,
        yaw: pkt.yaw,
        pitch: pkt.pitch,
        sprint: pkt.sprint,
        jump: pkt.jump,
        crouch: pkt.crouch,
        fire: pkt.fire,
        weapon: pkt.weapon,
      };
      stepPlayerSimulation(bot.predicted, simIn, arena.collision, FIXED_SIM_DT);

      // Outbound simulated 50 ms delay + 3% packet loss
      if (Math.random() < PACKET_LOSS_PROB) {
        bot.inputsDroppedSim += 1;
      } else {
        bot.inputsSent += 1;
        const encoded = JSON.stringify(pkt);
        scheduleDelayed(() => {
          if (bot.ws.readyState === WebSocket.OPEN) {
            bot.ws.send(encoded);
          }
        }, ONE_WAY_LATENCY_MS);
      }

      if (tickCounter % 30 === 0) {
        const pingStr = JSON.stringify({
          v: NET_PROTOCOL_VERSION,
          type: 'ping',
          clientTime: performance.now(),
        });
        scheduleDelayed(() => {
          if (bot.ws.readyState === WebSocket.OPEN) {
            bot.ws.send(pingStr);
          }
        }, ONE_WAY_LATENCY_MS);
      }
    }
  }, 1000 / 60);

  await new Promise<void>((resolve) => setTimeout(resolve, TEST_DURATION_MS));
  clearInterval(inputInterval);

  const cpuDelta = process.cpuUsage(cpuStart);
  const wallElapsedMs = performance.now() - wallStart;
  const metrics = roomManager.getMetrics();

  // Cleanup sockets & timers
  for (const t of timers) clearTimeout(t);
  timers.clear();
  for (const b of bots) {
    try {
      b.ws.close(1000, 'Test finished');
    } catch {
      // Ignore
    }
  }
  roomManager.stop();
  await new Promise<void>((resolve) => wss.close(() => server.close(() => resolve())));

  const elapsedSec = wallElapsedMs / 1000;
  const processCpuMs = (cpuDelta.user + cpuDelta.system) / 1000;
  const processCpuPct = (processCpuMs / wallElapsedMs) * 100;
  const downlinkPerPlayerKBs = metrics.bytesSentTotal / BOT_COUNT / 1024 / elapsedSec;
  const uplinkPerPlayerKBs = metrics.bytesRecvTotal / BOT_COUNT / 1024 / elapsedSec;

  const allRtt = bots.flatMap((b) => b.rttSamples);
  const avgRtt = allRtt.length > 0 ? allRtt.reduce((a, b) => a + b, 0) / allRtt.length : 0;
  const allRecon = bots.flatMap((b) => b.reconCorrections);
  const avgRecon = allRecon.length > 0 ? allRecon.reduce((a, b) => a + b, 0) / allRecon.length : 0;
  const totalSnapshots = bots.reduce((s, b) => s + b.snapshotsReceived, 0);
  const totalDrops = bots.reduce((s, b) => s + b.snapshotsDroppedSim + b.inputsDroppedSim, 0);

  console.log('\n=== NUKE EM 3D — 4-Bot Netcode Stress Test Report ===');
  console.log(`Simulation Profile   : ${BOT_COUNT} bots | ${TEST_DURATION_MS} ms | ${ONE_WAY_LATENCY_MS * 2} ms RTT | ${(PACKET_LOSS_PROB * 100).toFixed(1)}% Loss`);
  console.log(`Server Avg Tick Time : ${metrics.avgTickMs.toFixed(3)} ms / 16.67 ms budget`);
  console.log(`Total Process CPU    : ${processCpuPct.toFixed(2)}% (includes 4 bots + server)`);
  console.log(`Downlink / Player    : ${downlinkPerPlayerKBs.toFixed(2)} KB/s (30 Hz JSON snapshots)`);
  console.log(`Uplink / Player      : ${uplinkPerPlayerKBs.toFixed(2)} KB/s (60 Hz JSON inputs)`);
  console.log(`Measured Bot RTT     : ${avgRtt.toFixed(1)} ms`);
  console.log(`Snapshots Received   : ${totalSnapshots} (simulated drops: ${totalDrops})`);
  console.log(`Avg Recon Divergence : ${(avgRecon * 100).toFixed(2)} cm`);
  console.log('======================================================\n');

  if (bots.some((b) => !b.playerId) || totalSnapshots < 40) {
    process.exitCode = 1;
  }
}

function handleBotSnapshot(
  bot: BotState,
  msg: ServerSnapshotMessage,
  collision: ReturnType<typeof getMultiplayerArena>['collision'],
): void {
  bot.snapshotsReceived += 1;
  const me = msg.players.find((p) => p.id === bot.playerId);
  if (!me) return;

  bot.lastKillCount = me.kills;
  while (bot.pendingInputs.length > 0 && bot.pendingInputs[0].seq <= me.lastAckSeq) {
    bot.pendingInputs.shift();
  }

  const prevX = bot.predicted.x;
  const prevY = bot.predicted.y;
  const prevZ = bot.predicted.z;

  bot.predicted.x = me.x;
  bot.predicted.y = me.y;
  bot.predicted.z = me.z;
  bot.predicted.vx = me.vx;
  bot.predicted.vy = me.vy;
  bot.predicted.vz = me.vz;
  bot.predicted.grounded = me.grounded;
  bot.predicted.crouchBlend = me.crouchBlend;

  for (let i = 0; i < bot.pendingInputs.length; i++) {
    const pkt = bot.pendingInputs[i];
    stepPlayerSimulation(
      bot.predicted,
      {
        seq: pkt.seq,
        moveForward: pkt.moveForward,
        moveRight: pkt.moveRight,
        yaw: pkt.yaw,
        pitch: pkt.pitch,
        sprint: pkt.sprint,
        jump: pkt.jump,
        crouch: pkt.crouch,
        fire: pkt.fire,
        weapon: pkt.weapon,
      },
      collision,
      FIXED_SIM_DT,
    );
  }

  const diff = Math.hypot(bot.predicted.x - prevX, bot.predicted.y - prevY, bot.predicted.z - prevZ);
  bot.reconCorrections.push(diff);
}

runStressTest().catch((err) => {
  console.error('Bot stress test failed:', err);
  process.exit(1);
});
