import { SharedAABB, SharedBounds, SharedFloorZone, SharedLevelCollision, SharedWaterZone } from './physics';
import { CustomArenaPayload } from './protocol';

export interface ArenaSpawnPoint {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export interface ArenaPickupSpawn {
  type: string;
  x: number;
  y: number;
  z: number;
}

export interface CoopEnemySpawn {
  type: 'trooper' | 'pigcop' | 'enforcer' | 'octabrain' | 'commander' | 'sentry' | 'boss';
  x: number;
  y: number;
  z: number;
  hp: number;
  speed: number;
  damage: number;
  range: number;
}

export interface SharedArenaConfig {
  id: string;
  name: string;
  sectorIndex: number;
  collision: SharedLevelCollision;
  spawns: ArenaSpawnPoint[];
  pickups: ArenaPickupSpawn[];
  coopEnemies: CoopEnemySpawn[];
  blueKeyPos?: { x: number; y: number; z: number };
  redKeyPos?: { x: number; y: number; z: number };
  doorPos?: { x: number; y: number; z: number };
  nukeSwitchPos?: { x: number; y: number; z: number };
  exitDoorKeyColor?: 'blue' | 'red';
  requireBossDead?: boolean;
}

function makeBoxCollider(
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  tag?: string,
): SharedAABB {
  return {
    minX: x - w / 2,
    maxX: x + w / 2,
    minY: y - h / 2,
    maxY: y + h / 2,
    minZ: z - d / 2,
    maxZ: z + d / 2,
    tag,
  };
}

function makeCoopEnemy(
  type: CoopEnemySpawn['type'],
  x: number,
  y: number,
  z: number,
): CoopEnemySpawn {
  switch (type) {
    case 'pigcop':
      return { type, x, y, z, hp: 115, speed: 3.3, damage: 14, range: 16 };
    case 'enforcer':
      return { type, x, y, z, hp: 140, speed: 3.6, damage: 15, range: 20 };
    case 'octabrain':
      return { type, x, y, z, hp: 160, speed: 3.0, damage: 18, range: 18 };
    case 'commander':
      return { type, x, y, z, hp: 220, speed: 3.2, damage: 22, range: 22 };
    case 'sentry':
      return { type, x, y, z, hp: 85, speed: 3.8, damage: 11, range: 18 };
    case 'boss':
      return { type, x, y, z, hp: 1200, speed: 2.9, damage: 28, range: 26 };
    case 'trooper':
    default:
      return { type: 'trooper', x, y, z, hp: 75, speed: 3.1, damage: 10, range: 18 };
  }
}

// ---------------- E1L1: Hollywood Rooftops ----------------
const E1L1_COLLIDERS: SharedAABB[] = [
  makeBoxCollider(1.5, 12, 64, -27.5, 6, -4),
  makeBoxCollider(1.5, 12, 64, 27.5, 6, -4),
  makeBoxCollider(56, 12, 1.5, 0, 6, 26.5),
  makeBoxCollider(56, 12, 1.5, 0, 6, -34.5),
  // West Rooftop
  makeBoxCollider(10, 3.2, 26, -21, 1.6, 2),
  makeBoxCollider(1.0, 1.4, 26, -25.8, 3.9, 2),
  makeBoxCollider(1.0, 1.4, 9.5, -16.2, 3.9, 10.25),
  makeBoxCollider(1.0, 1.4, 11.5, -16.2, 3.9, -5.25),
  makeBoxCollider(2.2, 1.8, 2.2, -23.0, 4.1, 6.0),
  makeBoxCollider(2.2, 1.8, 2.2, -23.0, 4.1, -4.0),
  // East Arcade Wing
  makeBoxCollider(11, 1.4, 22, 20.5, 0.7, 3),
  makeBoxCollider(3.0, 1.4, 2.0, 22.0, 2.1, -4.0),
  // Cinema
  makeBoxCollider(13.5, 6.5, 1.2, -9.25, 3.25, -11),
  makeBoxCollider(13.5, 6.5, 1.2, 9.25, 3.25, -11),
  makeBoxCollider(6.0, 3.0, 1.2, 0, 5.0, -11),
  makeBoxCollider(1.2, 6.5, 22, -15.5, 3.25, -22),
  makeBoxCollider(1.2, 6.5, 22, 15.5, 3.25, -22),
  makeBoxCollider(32, 6.5, 1.2, 0, 3.25, -33),
  makeBoxCollider(1.6, 1.8, 1.6, -9.5, 0.9, -15.5),
  makeBoxCollider(1.6, 1.8, 1.6, 9.5, 0.9, -15.5),
  makeBoxCollider(29.8, 0.4, 10.0, 0, 2.8, -27.5),
  // Crates & Car
  makeBoxCollider(2.6, 1.4, 2.6, -5.5, 0.7, 2.0),
  makeBoxCollider(2.6, 1.4, 2.6, 5.5, 0.7, -3.5),
  makeBoxCollider(4.6, 1.35, 2.3, 4.2, 0.68, 13.5),
];

const E1L1_FLOORS: SharedFloorZone[] = [
  { minX: -27, maxX: 27, minZ: -34, maxZ: 26, y: 0 },
  { minX: -26.2, maxX: -15.8, minZ: -11, maxZ: 15, y: 3.2 },
  { minX: -16.0, maxX: -10.5, minZ: 1.5, maxZ: 5.5, y: 3.2, rampAxis: 'x', yStart: 3.2, yEnd: 0 },
  { minX: 14.8, maxX: 26.2, minZ: -8.2, maxZ: 14.2, y: 1.4 },
  { minX: -14.8, maxX: 14.8, minZ: -32.4, maxZ: -22.5, y: 3.0 },
  { minX: -13.5, maxX: -9.5, minZ: -22.6, maxZ: -16.5, y: 3.0, rampAxis: 'z', yStart: 3.0, yEnd: 0 },
  { minX: 9.5, maxX: 13.5, minZ: -22.6, maxZ: -16.5, y: 3.0, rampAxis: 'z', yStart: 3.0, yEnd: 0 },
];

const E1L1_BOUNDS: SharedBounds = { minX: -26.0, maxX: 26.0, minZ: -33.2, maxZ: 25.0 };

// ---------------- E1L2: Red Light Metro ----------------
const E1L2_COLLIDERS: SharedAABB[] = [
  makeBoxCollider(1.5, 10, 68, -27.2, 5, -4),
  makeBoxCollider(1.5, 10, 68, 27.2, 5, -4),
  makeBoxCollider(56, 10, 1.5, 0, 5, 27.2),
  makeBoxCollider(56, 10, 1.5, 0, 5, -36.2),
  // Reactor core & pillars
  makeBoxCollider(2.5, 8, 2.5, 1.0, 4, -20.5),
  makeBoxCollider(2.2, 6, 2.2, -9.5, 3, -2.0),
  makeBoxCollider(2.2, 6, 2.2, 11.5, 3, -2.0),
  makeBoxCollider(2.2, 6, 2.2, -9.5, 3, 12.0),
  makeBoxCollider(2.2, 6, 2.2, 11.5, 3, 12.0),
  // Dividing bulkheads with central passageways
  makeBoxCollider(19.0, 6.5, 1.2, -16.5, 3.25, -15.0),
  makeBoxCollider(19.0, 6.5, 1.2, 16.5, 3.25, -15.0),
  makeBoxCollider(1.2, 6.5, 18.0, 19.5, 3.25, 6.0),
  makeBoxCollider(1.2, 6.5, 16.0, 19.5, 3.25, -20.0),
  // Crates
  makeBoxCollider(2.5, 1.4, 2.5, -4.0, 0.7, 5.0),
  makeBoxCollider(2.5, 1.4, 2.5, 6.0, 0.7, -8.0),
];

const E1L2_FLOORS: SharedFloorZone[] = [
  { minX: -27.0, maxX: 27.0, minZ: -35.8, maxZ: 27.0, y: 0 },
  { minX: -27.0, maxX: -15.5, minZ: 6.0, maxZ: 27.0, y: 2.0 },
  { minX: -15.6, maxX: -11.0, minZ: 8.0, maxZ: 14.0, y: 2.0, rampAxis: 'x', yStart: 2.0, yEnd: 0 },
  { minX: -27.0, maxX: -15.5, minZ: -27.0, maxZ: -10.0, y: 0.45 },
  { minX: -3.5, maxX: 6.5, minZ: -10.0, maxZ: 10.0, y: 2.4 },
  { minX: -7.5, maxX: -3.5, minZ: -3.0, maxZ: 3.0, y: 2.4, rampAxis: 'x', yStart: 0, yEnd: 2.4 },
  { minX: -11.5, maxX: 13.5, minZ: -35.8, maxZ: -31.8, y: 2.6 },
  { minX: -13.5, maxX: -9.5, minZ: -32.0, maxZ: -26.5, y: 2.6, rampAxis: 'z', yStart: 2.6, yEnd: 0 },
];

const E1L2_WATER: SharedWaterZone[] = [
  { minX: -14.5, maxX: -5.5, minZ: -26.5, maxZ: -19.0, floorY: -1.1, surfaceY: -0.15 },
];

const E1L2_BOUNDS: SharedBounds = { minX: -26.4, maxX: 26.4, minZ: -35.2, maxZ: 26.4 };

// ---------------- E1L3: L.A. Memorial Stadium ----------------
const E1L3_COLLIDERS: SharedAABB[] = [
  makeBoxCollider(1.5, 14, 96, -23.5, 7, -20),
  makeBoxCollider(1.5, 14, 96, 23.5, 7, -20),
  makeBoxCollider(48, 14, 1.5, 0, 7, 26.5),
  makeBoxCollider(48, 14, 1.5, 0, 7, -66.2),
  // Stadium floodlight poles
  makeBoxCollider(0.9, 14, 0.9, -12.5, 7, -14.0),
  makeBoxCollider(0.9, 14, 0.9, 12.5, 7, -14.0),
  makeBoxCollider(0.9, 14, 0.9, -12.5, 7, -38.0),
  makeBoxCollider(0.9, 14, 0.9, 12.5, 7, -38.0),
  // Press booth / dugouts
  makeBoxCollider(0.7, 3.8, 3.2, -9.6, 1.9, -29.8),
  makeBoxCollider(0.7, 3.8, 3.2, -2.4, 1.9, -29.8),
  makeBoxCollider(7.8, 3.8, 0.7, -6.0, 1.9, -31.2),
  // Rooftop walls & columns
  makeBoxCollider(0.8, 5.5, 19.5, -18.2, 8.75, -55.5),
  makeBoxCollider(0.8, 5.5, 19.5, 18.2, 8.75, -55.5),
  makeBoxCollider(16.0, 5.5, 1.0, -10.0, 8.75, -46.0),
  makeBoxCollider(16.0, 5.5, 1.0, 10.0, 8.75, -46.0),
  makeBoxCollider(2.2, 3.2, 2.2, -7.5, 7.6, -52.5),
  makeBoxCollider(2.2, 3.2, 2.2, 7.5, 7.6, -52.5),
  makeBoxCollider(16.0, 3.8, 1.0, -10.0, 7.9, -63.2),
  makeBoxCollider(16.0, 3.8, 1.0, 10.0, 7.9, -63.2),
];

const E1L3_FLOORS: SharedFloorZone[] = [
  { minX: -23, maxX: 23, minZ: -65.5, maxZ: 25.5, y: 0 },
  { minX: -22, maxX: -14, minZ: -44, maxZ: -12, y: 6.0, rampAxis: 'z', yStart: 6.0, yEnd: 0 },
  { minX: 14, maxX: 22, minZ: -44, maxZ: -12, y: 6.0, rampAxis: 'z', yStart: 6.0, yEnd: 0 },
  { minX: -22, maxX: 22, minZ: -46, maxZ: -42.5, y: 6.0 },
  { minX: -18, maxX: 18, minZ: -65, maxZ: -46, y: 6.0 },
];

const E1L3_BOUNDS: SharedBounds = { minX: -22.5, maxX: 22.5, minZ: -65.2, maxZ: 25.0 };

export const MULTIPLAYER_ARENAS: Record<string, SharedArenaConfig> = {
  e1l1_dm: {
    id: 'e1l1_dm',
    name: 'E1L1 · Hollywood Rooftops',
    sectorIndex: 0,
    collision: {
      colliders: E1L1_COLLIDERS,
      floorZones: E1L1_FLOORS,
      bounds: E1L1_BOUNDS,
    },
    spawns: [
      { x: -19.5, y: 3.2, z: 5.5, yaw: -Math.PI * 0.45 },
      { x: 18.5, y: 1.4, z: 6.0, yaw: Math.PI * 0.45 },
      { x: 0.0, y: 0.0, z: 16.0, yaw: 0.0 },
      { x: 0.0, y: 3.0, z: -26.5, yaw: Math.PI },
      { x: -9.0, y: 0.0, z: -4.0, yaw: -Math.PI * 0.25 },
      { x: 9.0, y: 0.0, z: -6.0, yaw: Math.PI * 0.25 },
      { x: -11.0, y: 0.0, z: 14.0, yaw: -0.4 },
      { x: 11.0, y: 0.0, z: -18.0, yaw: 2.7 },
    ],
    pickups: [
      { type: 'shotgun', x: -7.5, y: 0, z: 8.5 },
      { type: 'chaingun', x: 7.5, y: 0, z: 7.5 },
      { type: 'rpg', x: 0.0, y: 3.0, z: -25.0 },
      { type: 'weapon_freezer', x: -21.5, y: 3.2, z: -7.0 },
      { type: 'weapon_pipebomb', x: 17.6, y: 1.4, z: -5.5 },
      { type: 'weapon_devastator', x: -6.0, y: 0, z: 20.5 },
      { type: 'weapon_shrinker', x: 22.0, y: 1.4, z: 9.0 },
      { type: 'weapon_tripbomb', x: -21.5, y: 3.2, z: 2.0 },
      { type: 'medkit', x: 0.0, y: 0, z: 1.0 },
      { type: 'medkit', x: -12.0, y: 0, z: -16.0 },
      { type: 'armor', x: 12.0, y: 0, z: -16.0 },
      { type: 'atomic', x: 0.0, y: 0, z: -20.0 },
      { type: 'shells', x: -3.5, y: 0, z: 12.0 },
      { type: 'chaingun_ammo', x: 3.5, y: 0, z: -13.0 },
      { type: 'rockets', x: -18.0, y: 3.2, z: 9.5 },
    ],
    coopEnemies: [
      makeCoopEnemy('trooper', -8, 0, 10),
      makeCoopEnemy('trooper', 4, 0, 8),
      makeCoopEnemy('trooper', -2, 0, -8),
      makeCoopEnemy('pigcop', 10, 0, -2),
      makeCoopEnemy('trooper', -8, 0, -20),
      makeCoopEnemy('pigcop', 7, 0, -21),
      makeCoopEnemy('trooper', 0, 3.0, -24),
      makeCoopEnemy('pigcop', 18, 1.4, 6),
      makeCoopEnemy('enforcer', 16.5, 1.4, -5),
      makeCoopEnemy('sentry', -11, 0, -6),
      makeCoopEnemy('commander', 0, 0, -19.5),
    ],
    blueKeyPos: { x: 0, y: 3.0, z: -26.2 },
    doorPos: { x: 19.5, y: 0, z: 0 },
    nukeSwitchPos: { x: 25.4, y: 1.25, z: 0 },
    exitDoorKeyColor: 'blue',
    requireBossDead: false,
  },

  e1l2_dm: {
    id: 'e1l2_dm',
    name: 'E1L2 · Red Light Metro',
    sectorIndex: 1,
    collision: {
      colliders: E1L2_COLLIDERS,
      floorZones: E1L2_FLOORS,
      waterZones: E1L2_WATER,
      bounds: E1L2_BOUNDS,
    },
    spawns: [
      { x: -22.0, y: 2.0, z: 18.0, yaw: -Math.PI * 0.68 },
      { x: 14.0, y: 0.0, z: 18.0, yaw: 0.4 },
      { x: 1.5, y: 2.4, z: 0.0, yaw: Math.PI },
      { x: 1.0, y: 2.6, z: -33.5, yaw: 0.0 },
      { x: -21.0, y: 0.45, z: -18.0, yaw: -1.4 },
      { x: 15.0, y: 0.0, z: -24.0, yaw: 2.4 },
      { x: -8.0, y: 0.0, z: -6.0, yaw: -0.5 },
      { x: 22.0, y: 0.0, z: 2.0, yaw: 1.5 },
    ],
    pickups: [
      { type: 'shotgun', x: -16.5, y: 2.0, z: 16.0 },
      { type: 'chaingun', x: 1.5, y: 2.4, z: 5.0 },
      { type: 'rpg', x: 1.0, y: 2.6, z: -33.0 },
      { type: 'weapon_freezer', x: -20.5, y: 0.45, z: -20.0 },
      { type: 'weapon_pipebomb', x: 12.0, y: 0, z: -8.0 },
      { type: 'weapon_devastator', x: -10.0, y: 0, z: -28.0 },
      { type: 'weapon_shrinker', x: 14.0, y: 0, z: 10.0 },
      { type: 'weapon_tripbomb', x: 1.5, y: 2.4, z: -5.0 },
      { type: 'medkit', x: -5.0, y: 0, z: 4.0 },
      { type: 'medkit', x: 12.0, y: 0, z: -22.0 },
      { type: 'armor', x: -12.0, y: 0, z: -10.0 },
      { type: 'atomic', x: 1.0, y: 0, z: -16.0 },
      { type: 'shells', x: 5.0, y: 0, z: 14.0 },
      { type: 'rockets', x: -6.0, y: 0, z: -30.0 },
    ],
    coopEnemies: [
      makeCoopEnemy('trooper', -13.5, 0, 4.0),
      makeCoopEnemy('trooper', -19.8, 0.45, -1.5),
      makeCoopEnemy('pigcop', -7.5, 0, -4.0),
      makeCoopEnemy('trooper', 2.0, 2.4, 6.0),
      makeCoopEnemy('pigcop', 12.2, 0, 2.5),
      makeCoopEnemy('octabrain', 2.0, 2.4, -5.0),
      makeCoopEnemy('pigcop', -6.5, 0, -18.5),
      makeCoopEnemy('trooper', 7.5, 0, -18.5),
      makeCoopEnemy('octabrain', -3.5, 2.6, -33.6),
      makeCoopEnemy('pigcop', 16.2, 0, -6.0),
      makeCoopEnemy('octabrain', 23.0, 0, -2.0),
      makeCoopEnemy('enforcer', -8.0, 0, 6.5),
      makeCoopEnemy('enforcer', 14.5, 0, 8.0),
      makeCoopEnemy('enforcer', -3.5, 0, -24.0),
      makeCoopEnemy('sentry', -14.0, 0, 0.0),
      makeCoopEnemy('sentry', 8.0, 2.4, 6.0),
      makeCoopEnemy('commander', 2.0, 0, -10.5),
      makeCoopEnemy('boss', 1.0, 0, -28.0),
    ],
    blueKeyPos: { x: 1.0, y: 2.6, z: -33.8 },
    doorPos: { x: 19.5, y: 0, z: -6.0 },
    nukeSwitchPos: { x: 26.2, y: 1.4, z: -6.0 },
    exitDoorKeyColor: 'blue',
    requireBossDead: true,
  },

  e1l3_dm: {
    id: 'e1l3_dm',
    name: 'E1L3 · L.A. Memorial Stadium',
    sectorIndex: 2,
    collision: {
      colliders: E1L3_COLLIDERS,
      floorZones: E1L3_FLOORS,
      bounds: E1L3_BOUNDS,
    },
    spawns: [
      { x: 0.0, y: 0.0, z: 20.0, yaw: 0.0 },
      { x: -16.0, y: 0.0, z: 10.0, yaw: -0.6 },
      { x: 16.0, y: 0.0, z: 10.0, yaw: 0.6 },
      { x: 0.0, y: 0.0, z: -20.0, yaw: Math.PI },
      { x: -18.0, y: 6.0, z: -44.5, yaw: -0.8 },
      { x: 18.0, y: 6.0, z: -44.5, yaw: 0.8 },
      { x: -12.0, y: 6.0, z: -56.0, yaw: 2.5 },
      { x: 12.0, y: 6.0, z: -56.0, yaw: -2.5 },
    ],
    pickups: [
      { type: 'shotgun', x: -6.0, y: 0, z: 12.0 },
      { type: 'chaingun', x: 6.5, y: 0, z: -14.0 },
      { type: 'rpg', x: 2.0, y: 0, z: -18.0 },
      { type: 'weapon_devastator', x: 20.0, y: 0, z: -4.0 },
      { type: 'weapon_shrinker', x: -6.8, y: 0, z: -29.8 },
      { type: 'weapon_tripbomb', x: -15.8, y: 0, z: -32.8 },
      { type: 'weapon_pipebomb', x: 10.5, y: 0, z: -3.5 },
      { type: 'weapon_freezer', x: -18.0, y: 6.0, z: -45.0 },
      { type: 'medkit', x: -7.5, y: 6.0, z: -50.2 },
      { type: 'armor', x: 7.5, y: 6.0, z: -50.2 },
      { type: 'atomic', x: 12.5, y: 6.0, z: -51.0 },
      { type: 'medkit', x: -10.5, y: 0, z: -10.5 },
      { type: 'armor', x: 11.5, y: 0, z: -22.5 },
      { type: 'rockets', x: 13.0, y: 6.0, z: -59.5 },
    ],
    coopEnemies: [
      makeCoopEnemy('trooper', -9.5, 0, 15.5),
      makeCoopEnemy('pigcop', 7.5, 0, 15.0),
      makeCoopEnemy('enforcer', 14.5, 0, 17.5),
      makeCoopEnemy('trooper', -4.0, 0, 7.5),
      makeCoopEnemy('pigcop', 5.5, 0, 6.0),
      makeCoopEnemy('sentry', -15.5, 0, 9.5),
      makeCoopEnemy('enforcer', -8.0, 0, -2.5),
      makeCoopEnemy('enforcer', 12.5, 0, -2.5),
      makeCoopEnemy('octabrain', 2.0, 0, -13.0),
      makeCoopEnemy('pigcop', -8.5, 0, -18.0),
      makeCoopEnemy('commander', 8.5, 0, -22.0),
      makeCoopEnemy('octabrain', 8.5, 0, -29.0),
      makeCoopEnemy('octabrain', -4.0, 0, -37.0),
      makeCoopEnemy('sentry', 8.5, 0, -38.0),
      makeCoopEnemy('pigcop', -8.5, 6.0, -44.2),
      makeCoopEnemy('commander', 0.0, 6.0, -44.2),
      makeCoopEnemy('boss', 0.0, 6.0, -57.5),
    ],
    blueKeyPos: { x: -12.5, y: 0, z: 4.5 },
    redKeyPos: { x: 17.0, y: 1.02, z: -4.5 },
    doorPos: { x: 0, y: 6.0, z: -63.2 },
    nukeSwitchPos: { x: 0, y: 7.4, z: -64.7 },
    exitDoorKeyColor: 'red',
    requireBossDead: true,
  },
};

export function buildSharedArenaFromCustomPayload(custom: CustomArenaPayload): SharedArenaConfig {
  return {
    id: custom.id,
    name: custom.name,
    sectorIndex: -1,
    collision: {
      colliders: custom.colliders.map((c) => ({ ...c })),
      floorZones: custom.floorZones.map((f) => ({ ...f })),
      bounds: { ...custom.bounds },
    },
    spawns: custom.spawns.length > 0
      ? custom.spawns.map((s) => ({ ...s }))
      : [{ x: 0, y: 0, z: 0, yaw: 0 }],
    pickups: custom.pickups.map((p) => ({ ...p })),
    coopEnemies: [],
  };
}

export function getMultiplayerArena(
  arenaId?: string,
  customArena?: CustomArenaPayload | null,
): SharedArenaConfig {
  if (customArena && (arenaId === customArena.id || arenaId?.startsWith('custom:'))) {
    return buildSharedArenaFromCustomPayload(customArena);
  }
  if (arenaId && MULTIPLAYER_ARENAS[arenaId]) {
    return MULTIPLAYER_ARENAS[arenaId];
  }
  return MULTIPLAYER_ARENAS.e1l1_dm;
}
