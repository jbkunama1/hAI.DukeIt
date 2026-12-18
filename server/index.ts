import http from 'node:http';
import { WebSocketServer, type WebSocket } from 'ws';
import {
  MAX_WS_PAYLOAD_BYTES,
  NET_PROTOCOL_VERSION,
  parseClientMessage,
} from '../shared/protocol.ts';
import { RoomManager } from './roomManager.ts';

const PORT = Math.max(1, Math.min(65535, Number(process.env.NETCODE_PORT || process.env.PORT || 3001)));
const HOST = process.env.NETCODE_HOST || '0.0.0.0';
const MAX_ROOMS = Math.max(1, Number(process.env.NETCODE_MAX_ROOMS || 64));
const RATE_LIMIT_PER_SEC = Math.max(30, Number(process.env.NETCODE_RATE_LIMIT || 120));
const ALLOWED_ORIGINS = (process.env.NETCODE_ALLOWED_ORIGINS || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

function log(level: 'info' | 'warn', message: string): void {
  const ts = new Date().toISOString();
  console.log(`${ts} [netcode-server] [${level.toUpperCase()}] ${message}`);
}

const roomManager = new RoomManager({
  maxRooms: MAX_ROOMS,
  rateLimitPerSec: RATE_LIMIT_PER_SEC,
  log,
});

const server = http.createServer((req, res) => {
  if (req.url === '/health' && req.method === 'GET') {
    const metrics = roomManager.getMetrics();
    const body = JSON.stringify({ status: 'ok', protocolVersion: NET_PROTOCOL_VERSION, ...metrics });
    res.writeHead(200, {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    });
    res.end(body);
    return;
  }

  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ error: 'Not found' }));
});

const wss = new WebSocketServer({
  server,
  maxPayload: MAX_WS_PAYLOAD_BYTES,
  verifyClient: (info, done) => {
    if (ALLOWED_ORIGINS.length > 0) {
      const origin = info.origin || '';
      if (!ALLOWED_ORIGINS.includes(origin)) {
        log('warn', `Rejected WebSocket connection from disallowed origin: ${origin}`);
        done(false, 403, 'Origin not allowed');
        return;
      }
    }
    done(true);
  },
});

wss.on('connection', (ws: WebSocket) => {
  ws.on('message', (data, isBinary) => {
    if (isBinary) {
      roomManager.sendJson(ws, {
        v: NET_PROTOCOL_VERSION,
        type: 'error',
        code: 'UNSUPPORTED_FRAME',
        message: 'Binary frames are not supported in protocol v2.',
      });
      return;
    }

    const rawText = typeof data === 'string' ? data : data.toString('utf8');
    roomManager.recordBytesReceived(Buffer.byteLength(rawText, 'utf8'));

    if (!roomManager.checkRateLimit(ws)) {
      roomManager.sendJson(ws, {
        v: NET_PROTOCOL_VERSION,
        type: 'error',
        code: 'RATE_LIMIT',
        message: 'Input rate limit exceeded.',
      });
      return;
    }

    const msg = parseClientMessage(rawText);
    if (!msg) {
      roomManager.sendJson(ws, {
        v: NET_PROTOCOL_VERSION,
        type: 'error',
        code: 'INVALID_MESSAGE',
        message: 'Malformed or unsupported message payload.',
      });
      return;
    }

    switch (msg.type) {
      case 'ping':
        roomManager.sendJson(ws, {
          v: NET_PROTOCOL_VERSION,
          type: 'pong',
          clientTime: msg.clientTime,
          serverTime: Date.now(),
        });
        break;
      case 'joinRoom':
        roomManager.joinRoom(ws, msg.roomCode, msg.playerName, msg.arenaId, msg.customArena ?? null);
        break;
      case 'input':
        roomManager.enqueueInput(ws, msg);
        break;
      case 'updateRoomSettings':
        roomManager.updateRoomSettings(ws, msg.settings);
        break;
      case 'startMatch':
        roomManager.startMatch(ws);
        break;
      case 'returnToLobby':
        roomManager.returnToLobby(ws);
        break;
      case 'chat':
        roomManager.handleChat(ws, msg.text);
        break;
      case 'kickPlayer':
        roomManager.kickPlayer(ws, msg.targetId);
        break;
      case 'mutePlayer':
        roomManager.mutePlayer(ws, msg.targetId, msg.muted);
        break;
      case 'detonatePipeBombs':
        roomManager.detonatePlayerPipeBombs(ws);
        break;
      case 'interact':
        roomManager.handleInteract(ws);
        break;
    }
  });

  ws.on('close', () => {
    roomManager.removeSocket(ws);
  });

  ws.on('error', (err) => {
    log('warn', `WebSocket error: ${err.message}`);
    roomManager.removeSocket(ws);
  });
});

roomManager.start();

server.listen(PORT, HOST, () => {
  log('info', `Listening on http://${HOST}:${PORT} (WS + /health, protocol v${NET_PROTOCOL_VERSION})`);
});

function shutdown(signal: string): void {
  log('info', `Received ${signal}, shutting down cleanly...`);
  roomManager.stop();
  wss.close(() => {
    server.close(() => {
      process.exit(0);
    });
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
