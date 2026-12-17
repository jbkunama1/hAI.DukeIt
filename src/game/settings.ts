export type CrosshairStyle = 'classic' | 'dot' | 'cross' | 'circle' | 'minimal';
export type LightmapQuality = 'off' | 'low' | 'high';

export type GameAction =
  | 'moveForward'
  | 'moveBackward'
  | 'moveLeft'
  | 'moveRight'
  | 'turnLeft'
  | 'turnRight'
  | 'sprint'
  | 'jump'
  | 'crouchToggle'
  | 'crouchHold'
  | 'fireKey'
  | 'kick'
  | 'interact'
  | 'pipebombThrow'
  | 'inventoryPrev'
  | 'inventoryNext'
  | 'inventoryUse'
  | 'automap'
  | 'pause'
  | 'mute'
  | 'quickSave'
  | 'quickLoad'
  | 'crosshairCycle'
  | 'weapon1'
  | 'weapon2'
  | 'weapon3'
  | 'weapon4'
  | 'weapon5'
  | 'weapon6'
  | 'weapon7'
  | 'weapon8'
  | 'weapon9';

export type KeyBindings = Record<GameAction, string>;

export interface GameSettings {
  version: number;
  audio: {
    masterVolume: number;
    musicVolume: number;
    sfxVolume: number;
    voiceEnabled: boolean;
  };
  controls: {
    mouseSensitivity: number;
    invertY: boolean;
    crosshairStyle: CrosshairStyle;
    bindings: KeyBindings;
  };
  graphics: {
    viewDistance: number;
    particleIntensity: number;
    bloodIntensity: number;
    lightmapQuality: LightmapQuality;
    showFps: boolean;
    crtFilter: boolean;
  };
}

export const SETTINGS_STORAGE_KEY = 'nuke_em_3d_settings_v1';
export const SETTINGS_VERSION = 1;

export const DEFAULT_BINDINGS: KeyBindings = {
  moveForward: 'KeyW',
  moveBackward: 'KeyS',
  moveLeft: 'KeyA',
  moveRight: 'KeyD',
  turnLeft: 'ArrowLeft',
  turnRight: 'ArrowRight',
  sprint: 'ShiftLeft',
  jump: 'Space',
  crouchToggle: 'KeyC',
  crouchHold: 'ControlLeft',
  fireKey: 'KeyJ',
  kick: 'KeyF',
  interact: 'KeyE',
  pipebombThrow: 'KeyR',
  inventoryPrev: 'BracketLeft',
  inventoryNext: 'BracketRight',
  inventoryUse: 'KeyG',
  automap: 'Tab',
  pause: 'Escape',
  mute: 'KeyM',
  quickSave: 'F5',
  quickLoad: 'F9',
  crosshairCycle: 'KeyX',
  weapon1: 'Digit1',
  weapon2: 'Digit2',
  weapon3: 'Digit3',
  weapon4: 'Digit4',
  weapon5: 'Digit5',
  weapon6: 'Digit6',
  weapon7: 'Digit7',
  weapon8: 'Digit8',
  weapon9: 'Digit9',
};

export const DEFAULT_SETTINGS: GameSettings = {
  version: SETTINGS_VERSION,
  audio: {
    masterVolume: 0.92,
    musicVolume: 0.5,
    sfxVolume: 1.0,
    voiceEnabled: true,
  },
  controls: {
    mouseSensitivity: 1.0,
    invertY: false,
    crosshairStyle: 'classic',
    bindings: { ...DEFAULT_BINDINGS },
  },
  graphics: {
    viewDistance: 120,
    particleIntensity: 1.0,
    bloodIntensity: 1.0,
    lightmapQuality: 'high',
    showFps: false,
    crtFilter: false,
  },
};

export interface GameActionMeta {
  action: GameAction;
  label: string;
  category: 'Movement' | 'Combat & Action' | 'Inventory & System' | 'Arsenal';
}

export const GAME_ACTION_LIST: GameActionMeta[] = [
  { action: 'moveForward', label: 'Move Forward', category: 'Movement' },
  { action: 'moveBackward', label: 'Move Backward', category: 'Movement' },
  { action: 'moveLeft', label: 'Strafe Left', category: 'Movement' },
  { action: 'moveRight', label: 'Strafe Right', category: 'Movement' },
  { action: 'turnLeft', label: 'Turn Left', category: 'Movement' },
  { action: 'turnRight', label: 'Turn Right', category: 'Movement' },
  { action: 'sprint', label: 'Sprint', category: 'Movement' },
  { action: 'jump', label: 'Jump / Swim Up', category: 'Movement' },
  { action: 'crouchToggle', label: 'Crouch (Toggle)', category: 'Movement' },
  { action: 'crouchHold', label: 'Crouch / Dive (Hold)', category: 'Movement' },

  { action: 'fireKey', label: 'Fire Weapon (Keyboard)', category: 'Combat & Action' },
  { action: 'kick', label: 'Mighty Boot Kick', category: 'Combat & Action' },
  { action: 'interact', label: 'Interact / Use Switch', category: 'Combat & Action' },
  { action: 'pipebombThrow', label: 'Throw Extra Pipe Bomb', category: 'Combat & Action' },

  { action: 'inventoryPrev', label: 'Previous Item', category: 'Inventory & System' },
  { action: 'inventoryNext', label: 'Next Item', category: 'Inventory & System' },
  { action: 'inventoryUse', label: 'Use Active Item', category: 'Inventory & System' },
  { action: 'automap', label: 'Toggle Automap', category: 'Inventory & System' },
  { action: 'crosshairCycle', label: 'Cycle Crosshair', category: 'Inventory & System' },
  { action: 'pause', label: 'Pause Menu', category: 'Inventory & System' },
  { action: 'mute', label: 'Mute / Unmute Audio', category: 'Inventory & System' },
  { action: 'quickSave', label: 'Quicksave', category: 'Inventory & System' },
  { action: 'quickLoad', label: 'Quickload', category: 'Inventory & System' },

  { action: 'weapon1', label: 'Slot 1 · M1911 Pistol', category: 'Arsenal' },
  { action: 'weapon2', label: 'Slot 2 · Riot Shotgun', category: 'Arsenal' },
  { action: 'weapon3', label: 'Slot 3 · Ripper Cannon', category: 'Arsenal' },
  { action: 'weapon4', label: 'Slot 4 · RPG Launcher', category: 'Arsenal' },
  { action: 'weapon5', label: 'Slot 5 · Pipe Bombs', category: 'Arsenal' },
  { action: 'weapon6', label: 'Slot 6 · Freezethrower', category: 'Arsenal' },
  { action: 'weapon7', label: 'Slot 7 · Devastator', category: 'Arsenal' },
  { action: 'weapon8', label: 'Slot 8 · Shrinker', category: 'Arsenal' },
  { action: 'weapon9', label: 'Slot 9 · Laser Tripbomb', category: 'Arsenal' },
];

export function formatKeyCode(code: string): string {
  if (!code) return '---';
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code === 'Space') return 'SPACE';
  if (code === 'ShiftLeft' || code === 'ShiftRight') return code === 'ShiftLeft' ? 'L-SHIFT' : 'R-SHIFT';
  if (code === 'ControlLeft' || code === 'ControlRight') return code === 'ControlLeft' ? 'L-CTRL' : 'R-CTRL';
  if (code === 'AltLeft' || code === 'AltRight') return code === 'AltLeft' ? 'L-ALT' : 'R-ALT';
  if (code === 'BracketLeft') return '[';
  if (code === 'BracketRight') return ']';
  if (code === 'ArrowUp') return 'UP';
  if (code === 'ArrowDown') return 'DOWN';
  if (code === 'ArrowLeft') return 'LEFT';
  if (code === 'ArrowRight') return 'RIGHT';
  if (code === 'Escape') return 'ESC';
  return code.toUpperCase();
}

function clamp(n: number, min: number, max: number, fallback: number): number {
  return typeof n === 'number' && Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

export function cloneSettings(s: GameSettings): GameSettings {
  return {
    version: s.version,
    audio: { ...s.audio },
    controls: {
      ...s.controls,
      bindings: { ...s.controls.bindings },
    },
    graphics: { ...s.graphics },
  };
}

export function loadSettings(): GameSettings {
  const base = cloneSettings(DEFAULT_SETTINGS);
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    if (!parsed || typeof parsed !== 'object') return base;

    if (parsed.audio) {
      base.audio.masterVolume = clamp(parsed.audio.masterVolume, 0, 1, base.audio.masterVolume);
      base.audio.musicVolume = clamp(parsed.audio.musicVolume, 0, 1, base.audio.musicVolume);
      base.audio.sfxVolume = clamp(parsed.audio.sfxVolume, 0, 1, base.audio.sfxVolume);
      if (typeof parsed.audio.voiceEnabled === 'boolean') {
        base.audio.voiceEnabled = parsed.audio.voiceEnabled;
      }
    }

    if (parsed.controls) {
      base.controls.mouseSensitivity = clamp(
        parsed.controls.mouseSensitivity,
        0.2,
        3.0,
        base.controls.mouseSensitivity,
      );
      if (typeof parsed.controls.invertY === 'boolean') {
        base.controls.invertY = parsed.controls.invertY;
      }
      if (
        parsed.controls.crosshairStyle === 'classic' ||
        parsed.controls.crosshairStyle === 'dot' ||
        parsed.controls.crosshairStyle === 'cross' ||
        parsed.controls.crosshairStyle === 'circle' ||
        parsed.controls.crosshairStyle === 'minimal'
      ) {
        base.controls.crosshairStyle = parsed.controls.crosshairStyle;
      }
      if (parsed.controls.bindings && typeof parsed.controls.bindings === 'object') {
        for (const key of Object.keys(DEFAULT_BINDINGS) as GameAction[]) {
          const val = parsed.controls.bindings[key];
          if (typeof val === 'string' && val.length > 0) {
            base.controls.bindings[key] = val;
          }
        }
      }
    }

    if (parsed.graphics) {
      base.graphics.viewDistance = clamp(parsed.graphics.viewDistance, 50, 180, base.graphics.viewDistance);
      base.graphics.particleIntensity = clamp(
        parsed.graphics.particleIntensity,
        0,
        1.5,
        base.graphics.particleIntensity,
      );
      base.graphics.bloodIntensity = clamp(
        parsed.graphics.bloodIntensity,
        0,
        1.5,
        base.graphics.bloodIntensity,
      );
      if (
        parsed.graphics.lightmapQuality === 'off' ||
        parsed.graphics.lightmapQuality === 'low' ||
        parsed.graphics.lightmapQuality === 'high'
      ) {
        base.graphics.lightmapQuality = parsed.graphics.lightmapQuality;
      }
      if (typeof parsed.graphics.showFps === 'boolean') {
        base.graphics.showFps = parsed.graphics.showFps;
      }
      if (typeof parsed.graphics.crtFilter === 'boolean') {
        base.graphics.crtFilter = parsed.graphics.crtFilter;
      }
    }
  } catch {
    return base;
  }
  return base;
}

export function saveSettings(settings: GameSettings): void {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}
