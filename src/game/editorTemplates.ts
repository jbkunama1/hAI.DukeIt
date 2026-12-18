import { LevelJsonSchema } from './levelSchema';

export const EDITOR_TEMPLATES: Record<string, LevelJsonSchema> = {
  tutorial: {
    schemaVersion: 1,
    meta: {
      id: 'template_tutorial',
      title: 'Tutorial Room',
      subtitle: 'E1L-T · Basic Movement & Shooting',
      author: 'Nuke Team',
      difficulty: 'letsRock',
    },
    geometry: {
      spawn: { x: 0, y: 0, z: 12, yaw: 0 },
      dmSpawns: [
        { x: 0, y: 0, z: 12, yaw: 0 },
        { x: 0, y: 0, z: -24, yaw: Math.PI },
        { x: -7, y: 0, z: -6, yaw: -Math.PI * 0.5 },
        { x: 7, y: 0, z: -6, yaw: Math.PI * 0.5 },
      ],
      exitDoor: { x: 0, z: -25, baseY: 0 },
      floors: [
        { minX: -10, maxX: 10, minZ: -30, maxZ: 15, y: 0 },
      ],
      walls: [
        { width: 20, height: 4, depth: 1, x: 0, y: 2, z: -30 },
        { width: 20, height: 4, depth: 1, x: 0, y: 2, z: 15 },
        { width: 1, height: 4, depth: 45, x: -10, y: 2, z: -7.5 },
        { width: 1, height: 4, depth: 45, x: 10, y: 2, z: -7.5 },
      ],
    },
    entities: {
      enemies: [
        { type: 'trooper', x: 0, y: 0, z: -10 },
        { type: 'pigcop', x: 4, y: 0, z: -18 },
      ],
      pickups: [
        { type: 'medkit', x: -4, y: 0, z: 4 },
        { type: 'shells', x: 4, y: 0, z: 4 },
        { type: 'blue_key', x: 0, y: 0, z: -14 },
      ],
      barrels: [
        { x: -5, y: 0, z: -5 },
      ],
      props: [
        { id: 'cola_1', kind: 'cola', x: -6, y: 0, z: 8 },
      ],
    },
  },
  arena: {
    schemaVersion: 1,
    meta: {
      id: 'template_arena',
      title: 'Combat Arena',
      subtitle: 'E1L-A · Heavy Firefight',
      author: 'Nuke Team',
      difficulty: 'comeGetSome',
    },
    geometry: {
      spawn: { x: 0, y: 0, z: 18, yaw: 0 },
      dmSpawns: [
        { x: 0, y: 0, z: 16, yaw: 0 },
        { x: 0, y: 0, z: -33, yaw: Math.PI },
        { x: -12, y: 0, z: -9, yaw: -Math.PI * 0.5 },
        { x: 12, y: 0, z: -9, yaw: Math.PI * 0.5 },
        { x: -12, y: 0, z: 12, yaw: -Math.PI * 0.25 },
        { x: 12, y: 0, z: -28, yaw: Math.PI * 0.75 },
      ],
      exitDoor: { x: 0, z: -35, baseY: 0 },
      floors: [
        { minX: -16, maxX: 16, minZ: -38, maxZ: 20, y: 0 },
      ],
      walls: [
        { width: 32, height: 4, depth: 1, x: 0, y: 2, z: -38 },
        { width: 32, height: 4, depth: 1, x: 0, y: 2, z: 20 },
        { width: 1, height: 4, depth: 58, x: -16, y: 2, z: -9 },
        { width: 1, height: 4, depth: 58, x: 16, y: 2, z: -9 },
      ],
    },
    entities: {
      enemies: [
        { type: 'trooper', x: -8, y: 0, z: -10 },
        { type: 'trooper', x: 8, y: 0, z: -10 },
        { type: 'pigcop', x: -6, y: 0, z: -22 },
        { type: 'pigcop', x: 6, y: 0, z: -22 },
        { type: 'enforcer', x: 0, y: 0, z: -28 },
      ],
      pickups: [
        { type: 'medkit', x: 0, y: 0, z: 10 },
        { type: 'armor', x: 0, y: 0, z: 5 },
        { type: 'rockets', x: -10, y: 0, z: -15 },
        { type: 'chaingun_ammo', x: 10, y: 0, z: -15 },
        { type: 'red_key', x: 0, y: 0, z: -30 },
      ],
      barrels: [
        { x: -10, y: 0, z: -5 },
        { x: 10, y: 0, z: -5 },
        { x: -8, y: 0, z: -25 },
        { x: 8, y: 0, z: -25 },
      ],
      props: [],
    },
  },
  puzzle: {
    schemaVersion: 1,
    meta: {
      id: 'template_puzzle',
      title: 'Keycard Maze',
      subtitle: 'E1L-P · Locked Doors & Secrets',
      author: 'Nuke Team',
      difficulty: 'damnImGood',
    },
    geometry: {
      spawn: { x: 0, y: 0, z: 18, yaw: 0 },
      dmSpawns: [
        { x: 0, y: 0, z: 16, yaw: 0 },
        { x: 0, y: 0, z: -33, yaw: Math.PI },
        { x: -8, y: 0, z: -4, yaw: 0 },
        { x: 8, y: 0, z: -25, yaw: Math.PI },
      ],
      exitDoor: { x: 0, z: -35, baseY: 0 },
      floors: [
        { minX: -12, maxX: 12, minZ: -38, maxZ: 20, y: 0 },
      ],
      walls: [
        { width: 24, height: 4, depth: 1, x: 0, y: 2, z: -38 },
        { width: 24, height: 4, depth: 1, x: 0, y: 2, z: 20 },
        { width: 1, height: 4, depth: 58, x: -12, y: 2, z: -9 },
        { width: 1, height: 4, depth: 58, x: 12, y: 2, z: -9 },
        { width: 16, height: 4, depth: 1, x: -4, y: 2, z: -15 },
      ],
    },
    entities: {
      enemies: [
        { type: 'sentry', x: -8, y: 0, z: -22 },
        { type: 'octabrain', x: 6, y: 0, z: -28 },
      ],
      pickups: [
        { type: 'blue_key', x: -8, y: 0, z: 5 },
        { type: 'red_key', x: 8, y: 0, z: -22 },
        { type: 'medkit', x: 0, y: 0, z: 12 },
      ],
      barrels: [],
      props: [],
    },
    triggers: [
      {
        id: 'trigger_hint',
        on: 'enterZone',
        bounds: { minX: -3, maxX: 3, minY: 0, maxY: 3, minZ: -2, maxZ: 2 },
        actions: [
          { action: 'showText', message: 'Find the Blue Keycard to proceed past the inner wall!' }
        ]
      }
    ]
  },
};
