import { Difficulty, WeaponId, InventoryItemSnapshot, BossHudSnapshot } from './types';
import { EnemyEntity } from './enemyAI';
import { BarrelEntity, DestructiblePropEntity } from './interactables';
import { MovingPlatformEntity } from './platforms';

export const SAVE_FORMAT_VERSION = 1;
export const SAVE_SLOT_PREFIX = 'nuke_em_3d_save_slot_';
export const QUICKSAVE_KEY = 'nuke_em_3d_quicksave';
export const AUTOSAVE_KEY = 'nuke_em_3d_autosave';
export const SECTOR_PROGRESS_KEY = 'nuke_em_3d_unlocked_sector';

export interface SavedEnemyState {
  id: number;
  type: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  hp: number;
  maxHp: number;
  state: string;
  shrunk?: boolean;
  shrinkTimer?: number;
}

export interface SavedBarrelState {
  id: number;
  x: number;
  y: number;
  z: number;
  alive: boolean;
  hp: number;
}

export interface SavedPropState {
  id: string;
  hp: number;
  destroyed: boolean;
}

export interface SavedPlatformState {
  id: string;
  x: number;
  y: number;
  z: number;
  state: string;
  waitTimer: number;
}

export interface SaveGamePayload {
  version: number;
  timestamp: number;
  sectorIndex: number;
  difficulty: Difficulty;
  player: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    pitch: number;
    health: number;
    maxHealth: number;
    armor: number;
    maxArmor: number;
    jetpackFuel: number;
    activeWeapon: WeaponId;
    ownedWeapons: Record<WeaponId, boolean>;
    ammo: Record<WeaponId, number>;
    inventoryItems: InventoryItemSnapshot[];
    hasBlueKey: boolean;
    hasRedKey: boolean;
    doorUnlocked: boolean;
    redDoorUnlocked: boolean;
    score: number;
    kills: number;
    shotsFired: number;
    shotsHit: number;
    barrelsBlown: number;
    secretsFound: number;
    elapsedSeconds: number;
  };
  world: {
    enemies: SavedEnemyState[];
    barrels: SavedBarrelState[];
    props: SavedPropState[];
    platforms: SavedPlatformState[];
    discoveredSecrets: string[];
    doorOpenAmount: number;
    unlockedKeyDoorIds?: string[];
  };
}

export function serializeGame(
  sectorIndex: number,
  difficulty: Difficulty,
  playerState: SaveGamePayload['player'],
  enemies: EnemyEntity[],
  barrels: BarrelEntity[],
  props: DestructiblePropEntity[],
  platforms: MovingPlatformEntity[],
  discoveredSecretNames: string[],
  doorOpenAmount: number,
  unlockedKeyDoorIds?: string[],
): SaveGamePayload {
  const savedEnemies: SavedEnemyState[] = enemies.map((e) => ({
    id: e.id,
    type: e.type,
    x: e.x,
    y: e.y,
    z: e.z,
    vx: e.vx,
    vy: e.vy,
    vz: e.vz,
    hp: e.hp,
    maxHp: e.maxHp,
    state: e.state,
    shrunk: e.shrunk,
    shrinkTimer: e.shrinkTimer,
  }));

  const savedBarrels: SavedBarrelState[] = barrels.map((b) => ({
    id: b.id,
    x: b.x,
    y: b.y,
    z: b.z,
    alive: b.alive,
    hp: b.hp,
  }));

  const savedProps: SavedPropState[] = props.map((p) => ({
    id: p.id,
    hp: p.hp,
    destroyed: p.destroyed,
  }));

  const savedPlatforms: SavedPlatformState[] = platforms.map((p) => ({
    id: p.id,
    x: p.x,
    y: p.y,
    z: p.z,
    state: p.state,
    waitTimer: p.waitTimer,
  }));

  return {
    version: SAVE_FORMAT_VERSION,
    timestamp: Date.now(),
    sectorIndex,
    difficulty,
    player: playerState,
    world: {
      enemies: savedEnemies,
      barrels: savedBarrels,
      props: savedProps,
      platforms: savedPlatforms,
      discoveredSecrets: discoveredSecretNames,
      doorOpenAmount,
      unlockedKeyDoorIds,
    },
  };
}

export function saveGameToSlot(slotId: number | 'quick' | 'auto', payload: SaveGamePayload): boolean {
  try {
    const key =
      slotId === 'quick'
        ? QUICKSAVE_KEY
        : slotId === 'auto'
          ? AUTOSAVE_KEY
          : `${SAVE_SLOT_PREFIX}${slotId}`;
    localStorage.setItem(key, JSON.stringify(payload));
    return true;
  } catch (err) {
    console.error('Failed to save game:', err);
    return false;
  }
}

export function loadGameFromSlot(slotId: number | 'quick' | 'auto'): SaveGamePayload | null {
  try {
    const key =
      slotId === 'quick'
        ? QUICKSAVE_KEY
        : slotId === 'auto'
          ? AUTOSAVE_KEY
          : `${SAVE_SLOT_PREFIX}${slotId}`;
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const data = JSON.parse(raw) as SaveGamePayload;
    if (!data || typeof data.version !== 'number' || data.version !== SAVE_FORMAT_VERSION) {
      console.warn('Save game version mismatch or corrupted data.');
      return null;
    }
    return data;
  } catch (err) {
    console.error('Failed to parse save game:', err);
    return null;
  }
}

export interface SlotMetadata {
  slotId: number | 'quick' | 'auto';
  exists: boolean;
  sectorIndex?: number;
  sectorTitle?: string;
  timestamp?: number;
  score?: number;
}

export function getSaveSlotSummaries(sectorTitles: string[]): SlotMetadata[] {
  const slots: SlotMetadata[] = [];
  const targets: Array<number | 'quick' | 'auto'> = [1, 2, 3, 4, 5, 'quick', 'auto'];
  for (const s of targets) {
    const data = loadGameFromSlot(s);
    if (data) {
      slots.push({
        slotId: s,
        exists: true,
        sectorIndex: data.sectorIndex,
        sectorTitle: sectorTitles[data.sectorIndex] || `Level ${data.sectorIndex + 1}`,
        timestamp: data.timestamp,
        score: data.player.score,
      });
    } else {
      slots.push({ slotId: s, exists: false });
    }
  }
  return slots;
}

export function getUnlockedMaxSector(): number {
  try {
    const val = localStorage.getItem(SECTOR_PROGRESS_KEY);
    if (val !== null) {
      const n = parseInt(val, 10);
      if (!isNaN(n)) return Math.max(0, n);
    }
  } catch {}
  return 0;
}

export function setUnlockedMaxSector(sectorIndex: number): void {
  try {
    const current = getUnlockedMaxSector();
    if (sectorIndex > current) {
      localStorage.setItem(SECTOR_PROGRESS_KEY, String(sectorIndex));
    }
  } catch {}
}

export const BEST_TIMES_KEY = 'nuke_em_3d_best_times_v1';

export interface BestTimeEntry {
  bestTimeSeconds: number;
  score: number;
  achievedAt: number;
}

function readBestTimesMap(): Record<string, BestTimeEntry> {
  try {
    const raw = localStorage.getItem(BEST_TIMES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, BestTimeEntry>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function getBestTime(sectorIndex: number, difficulty: Difficulty): BestTimeEntry | null {
  const map = readBestTimesMap();
  const entry = map[`${sectorIndex}:${difficulty}`];
  if (!entry || typeof entry.bestTimeSeconds !== 'number') return null;
  return entry;
}

export function recordBestTime(
  sectorIndex: number,
  difficulty: Difficulty,
  elapsedSeconds: number,
  score: number,
): { isNewBest: boolean; previousBest: number | null; bestTime: number } {
  const map = readBestTimesMap();
  const key = `${sectorIndex}:${difficulty}`;
  const existing = map[key];
  const prevBest = existing && typeof existing.bestTimeSeconds === 'number' ? existing.bestTimeSeconds : null;

  if (prevBest === null || elapsedSeconds < prevBest) {
    map[key] = {
      bestTimeSeconds: elapsedSeconds,
      score: Math.max(score, existing?.score ?? 0),
      achievedAt: Date.now(),
    };
    try {
      localStorage.setItem(BEST_TIMES_KEY, JSON.stringify(map));
    } catch {}
    return { isNewBest: true, previousBest: prevBest, bestTime: elapsedSeconds };
  }

  return { isNewBest: false, previousBest: prevBest, bestTime: prevBest };
}

export function getMostRecentSaveSlot(): { slotId: number | 'quick' | 'auto'; timestamp: number; sectorIndex: number } | null {
  const targets: Array<number | 'quick' | 'auto'> = ['quick', 'auto', 1, 2, 3, 4, 5];
  let best: { slotId: number | 'quick' | 'auto'; timestamp: number; sectorIndex: number } | null = null;
  for (const s of targets) {
    const data = loadGameFromSlot(s);
    if (data && (!best || data.timestamp > best.timestamp)) {
      best = { slotId: s, timestamp: data.timestamp, sectorIndex: data.sectorIndex };
    }
  }
  return best;
}

