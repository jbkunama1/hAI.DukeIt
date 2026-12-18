# NUKE EM 3D — Netcode Architecture (Sprint 9A)

## 1. Architecture Overview

NUKE EM 3D uses an **authoritative dedicated WebSocket server** (`server/`) sharing deterministic 60 Hz simulation modules (`shared/`) with the browser client (`src/`). Singleplayer levels (E1L1–E1L3) continue to run locally without network overhead.

```
+-----------------------------------------------------------------------+
|                         CLIENT (Browser / Vite)                       |
|                                                                       |
|  GameInputController ──► NukeGameEngine (Three.js + Fixed 60 Hz Loop) |
|                                │                                      |
|            ┌───────────────────┴───────────────────┐                  |
|            ▼                                       ▼                  |
|   [Singleplayer Mode]                    [Multiplayer Mode]           |
|   Local AI, Doors, Pickups              NetClient (src/net/netClient) |
|   (E1L1–E1L3 unchanged)                  - 60 Hz Client Prediction    |
|                                          - Pending Input Queue +      |
|                                            Server Reconciliation      |
|                                          - 100 ms Snapshot Buffer     |
|                                            for Remote Interpolation   |
+-----------------------------------------------------------------------+
            │                                       ▲
            │ WS JSON v1 (60 Hz inputs, seq)        │ WS JSON v1 (30 Hz snapshots)
            ▼                                       │
+-----------------------------------------------------------------------+
|                     SHARED SIMULATION (shared/)                       |
|  - shared/physics.ts       : 60 Hz player movement, AABB/ramp/ceiling |
|                              collision, raycasts, projectiles         |
|  - shared/protocol.ts      : Protocol v1 types, payload sanitizer     |
|  - shared/arenaGeometry.ts : Headless collision & spawns (e1l1_dm)    |
+-----------------------------------------------------------------------+
            ▲                                       │
            │                                       ▼
+-----------------------------------------------------------------------+
|                AUTHORITATIVE SERVER (server/ · Node + ws)             |
|                                                                       |
|  server/index.ts         : HTTP /health, WS maxPayload (4 KB),        |
|                            Origin allowlist, Rate-Limiting            |
|  server/roomManager.ts   : Lobby Rooms, 60 Hz Fixed Tick Loop,        |
|                            Authoritative Hitscan/Projectile Damage,   |
|                            Respawns, 30 Hz Snapshot Broadcast         |
+-----------------------------------------------------------------------+
```

## 2. Protocol v1 & Security Safeguards

All frames use UTF-8 JSON tagged with `v: 1` (`NET_PROTOCOL_VERSION = 1`), ready for future binary packing.

### Client → Server
| Message | Rate | Purpose |
| :--- | :--- | :--- |
| `joinRoom` | On connect | Join or create lobby room (`roomCode`, `playerName`, `arenaId`) |
| `input` | 60 Hz | Sequenced movement/look/weapon input (`seq`, `moveForward`, `moveRight`, `yaw`, `pitch`, `sprint`, `jump`, `crouch`, `fire`, `weapon`) |
| `ping` | Every 1.5 s | Clock sync & RTT calculation (`clientTime`) |

### Server → Client
| Message | Rate | Purpose |
| :--- | :--- | :--- |
| `welcome` | Once | Assigns `playerId`, confirmed `roomCode`, `tickRate` (60), `snapshotRate` (30) |
| `snapshot` | 30 Hz | Authoritative player states (`lastAckSeq`, `x/y/z`, `vx/vy/vz`, `hp`, `armor`, `alive`, `kills`, `deaths`), projectiles, and `hit`/`kill` events |
| `pong` | Reply | Returns `clientTime` + `serverTime` |
| `error` | On fault | Structured error code (`ROOM_FULL`, `RATE_LIMIT`, `INVALID_MESSAGE`, etc.) |

### Security Hardening (`server/index.ts` & `shared/protocol.ts`)
- **Max Payload Cap**: WebSocket `maxPayload` locked to `4096` bytes; oversized frames are rejected before JSON parsing.
- **Rate Limiting**: Per-socket sliding-window limiter (`NETCODE_RATE_LIMIT`, default `120 msg/s`).
- **Strict Input Sanitization**: `parseClientMessage()` rejects non-v1 messages, non-finite numbers, invalid weapons, and sanitizes `roomCode`/`playerName`.
- **Origin Guard**: Optional `NETCODE_ALLOWED_ORIGINS` comma-separated allowlist verified during WS upgrade.
- **Health Monitoring**: `GET /health` returns active rooms, connected players, average tick CPU ms, uptime, and byte counters.

## 3. Prediction, Reconciliation & Interpolation

1. **Client Prediction (60 Hz)**: On every fixed step, `NetClient.sendAndPredictInput()` attaches an incrementing `seq`, transmits the input to the server, pushes it to `pendingInputs`, and immediately steps `predictedState` via `stepPlayerSimulation()`.
2. **Server Reconciliation**: When a `snapshot` arrives with `lastAckSeq`, `NetClient.reconcileLocalPlayer()` discards acknowledged inputs (`seq <= lastAckSeq`), resets `predictedState` to the authoritative server position/velocity, and replays all unacknowledged inputs. Micro-divergences (`< 0.35 m`) are smoothed cleanly; teleports/respawns snap immediately.
3. **Remote Entity Interpolation (`100 ms` Buffer)**: Remote players render at `serverTime - 100 ms`, linearly interpolating positions and shortest-angle yaw between bracketing snapshots.
4. **Timeout & Reconnect**: Silence exceeding `6.5 s` closes the stale socket and triggers exponential backoff reconnect (`1 s` to `8 s`, up to 5 attempts). Live ping and room player count appear in the HUD utility bar.

## 4. Benchmark Report (4 Bots @ 100 ms RTT, 3% Packet Loss)

Measured via `npm run test:bots` (`server/test-bots.ts`):

| Metric | Measured Result | Notes |
| :--- | :--- | :--- |
| Simulation Profile | 4 Bots · 5000 ms · 100 ms RTT · 3.0% Loss | Simulated loss on both uplink & downlink |
| Server Avg Tick Time | **0.308 ms** (16.67 ms budget) | ~1.85% single-core budget for 4-player room |
| Combined Process CPU | **14.39%** | Server + 4 headless bot prediction loops |
| Downlink / Player | **29.38 KB/s** | 30 Hz JSON snapshots |
| Uplink / Player | **11.21 KB/s** | 60 Hz JSON sequenced inputs |
| Measured Bot RTT | **104.1 ms** | Target 100 ms + framing overhead |
| Avg Recon Divergence | **16.34 cm** | Replay compensation under 3% input drops |

## 5. Running & Testing

### Local Server & Client
1. Start the authoritative multiplayer server:
   ```bash
   npm run server
   ```
   Verify health endpoint: `curl http://localhost:3001/health`
2. Start or open the Vite client (`npm run dev`), click **Multiplayer Arena** on the title screen, confirm `ws://localhost:3001` and room code (e.g., `ARENA1`), and click **Join Arena**.
3. Open a second browser tab/window to the same URL and join the same room code (`ARENA1`) to see live remote movement, prediction, and PvP hitscan/projectile combat.

### Automated 4-Bot Stress Test
```bash
npm run test:bots
```

### Docker / Compose Deployment
```bash
cd server
docker compose up --build -d
```
Environment variables are documented in `.env.example` (`NETCODE_PORT`, `NETCODE_HOST`, `NETCODE_MAX_ROOMS`, `NETCODE_RATE_LIMIT`, `NETCODE_ALLOWED_ORIGINS`, `VITE_NETCODE_URL`).
