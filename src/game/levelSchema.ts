export type TriggerActionType =
  | 'openDoor'
  | 'spawnEnemy'
  | 'setLight'
  | 'showText'
  | 'playSound'
  | 'endLevel';

export interface LevelTriggerAction {
  action: TriggerActionType;
  targetId?: string;
  value?: number | string | boolean;
  message?: string;
}

export interface LevelTriggerDef {
  id: string;
  on: 'use' | 'enterZone' | 'kill' | 'allEnemiesDead';
  bounds?: { minX: number; maxX: number; minY: number; maxY: number; minZ: number; maxZ: number };
  actions: LevelTriggerAction[];
}

export interface LevelSpawnPoint {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export interface LevelJsonSchema {
  schemaVersion: number;
  meta: {
    id: string;
    title: string;
    subtitle: string;
    author?: string;
    difficulty: 'letsRock' | 'comeGetSome' | 'damnImGood';
  };
  geometry: {
    spawn: LevelSpawnPoint;
    dmSpawns?: LevelSpawnPoint[];
    exitDoor: { x: number; z: number; baseY: number };
    floors: Array<{
      minX: number;
      maxX: number;
      minZ: number;
      maxZ: number;
      y: number;
      recessedFloor?: boolean;
    }>;
    walls: Array<{
      width: number;
      height: number;
      depth: number;
      x: number;
      y: number;
      z: number;
      color?: string;
    }>;
  };
  entities: {
    enemies: Array<{ type: string; x: number; y: number; z: number }>;
    pickups: Array<{ type: string; x: number; y: number; z: number }>;
    barrels: Array<{ x: number; y: number; z: number }>;
    props: Array<{ id: string; kind: string; x: number; y: number; z: number }>;
  };
  triggers?: LevelTriggerDef[];
  behaviorHook?: 'e1l1_cinema' | 'e1l2_metro' | 'e1l3_stadium';
}

export function validateLevelJson(raw: unknown): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!raw || typeof raw !== 'object') {
    return { valid: false, errors: ['Level data must be a JSON object.'] };
  }
  const data = raw as Record<string, unknown>;
  if (typeof data.schemaVersion !== 'number' || data.schemaVersion < 1) {
    errors.push('Missing or invalid "schemaVersion" (must be >= 1).');
  }
  if (!data.meta || typeof data.meta !== 'object') {
    errors.push('Missing "meta" object with title and subtitle.');
  } else {
    const meta = data.meta as Record<string, unknown>;
    if (typeof meta.title !== 'string') errors.push('Missing "meta.title" string.');
  }
  if (!data.geometry || typeof data.geometry !== 'object') {
    errors.push('Missing "geometry" object with spawn and geometry definitions.');
  } else {
    const geom = data.geometry as Record<string, unknown>;
    if (geom.dmSpawns !== undefined) {
      if (!Array.isArray(geom.dmSpawns)) {
        errors.push('"geometry.dmSpawns" must be an array of { x, y, z, yaw }.');
      } else {
        for (let i = 0; i < geom.dmSpawns.length; i++) {
          const sp = geom.dmSpawns[i] as Record<string, unknown> | null;
          if (
            !sp ||
            typeof sp.x !== 'number' ||
            typeof sp.y !== 'number' ||
            typeof sp.z !== 'number' ||
            typeof sp.yaw !== 'number'
          ) {
            errors.push(`Invalid "geometry.dmSpawns[${i}]": expected numeric x, y, z, yaw.`);
            break;
          }
        }
      }
    }
  }
  return { valid: errors.length === 0, errors };
}
