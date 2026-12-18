import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { NukeGameEngine } from './game/engine';
import { CustomAudioSlot, Difficulty, HudSnapshot } from './game/types';
import {
  CrosshairStyle,
  GameSettings,
  cloneSettings,
  DEFAULT_SETTINGS,
  loadSettings,
} from './game/settings';
import { GameHud } from './components/GameHud';
import { GameModals } from './components/GameModals';
import { RetroWeaponOverlay, RetroWeaponOverlayHandle } from './components/RetroWeaponOverlay';
import { BloodSplatterOverlay, BloodSplatterOverlayHandle } from './components/BloodSplatterOverlay';

const CreditsScreen = lazy(() => import('./components/CreditsScreen'));
const DebugMenu = lazy(() => import('./components/DebugMenu'));

function detectWebGLSupport(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return !!(
      window.WebGLRenderingContext &&
      (canvas.getContext('webgl2') || canvas.getContext('webgl') || canvas.getContext('experimental-webgl'))
    );
  } catch {
    return false;
  }
}

const INITIAL_SETTINGS = typeof window !== 'undefined' ? loadSettings() : cloneSettings(DEFAULT_SETTINGS);

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  sectorIndex: 1,
  sectorTitle: 'Hollywood Rooftops',
  sectorSubtitle: 'E1L1 · Starlite Cinema Block',
  objectiveText: 'LOCATE BLUE ACCESS CARD IN STARLITE CINEMA',
  health: 100,
  maxHealth: 100,
  armor: 50,
  maxArmor: 100,
  jetpackFuel: 100,
  jetpackActive: false,
  jetpackArmed: false,
  activeItem: 'medkit',
  inventoryItems: [
    { id: 'medkit', name: 'Portable Medkit', shortTag: 'MEDKIT', charge: 50, maxCharge: 100, isCount: false, active: false },
    { id: 'holo_decoy', name: 'Holo-Duke Decoy', shortTag: 'HOLO', charge: 1, maxCharge: 5, isCount: true, active: false },
    { id: 'night_vision', name: 'Night Vision Goggles', shortTag: 'NVG', charge: 100, maxCharge: 100, isCount: false, active: false },
    { id: 'jetpack', name: 'Jetpack Thruster', shortTag: 'JETPK', charge: 100, maxCharge: 100, isCount: false, active: false },
    { id: 'scuba', name: 'Scuba Gear', shortTag: 'SCUBA', charge: 0, maxCharge: 100, isCount: false, active: false },
  ],
  nightVisionActive: false,
  nightVisionBattery: 100,
  holoDecoyRemaining: 0,
  underwater: false,
  headSubmerged: false,
  oxygen: 100,
  scubaActive: false,
  scubaCharge: 0,
  crouching: false,
  automapOpen: false,
  automap: null,
  weapon: 'shotgun',
  ownedWeapons: {
    pistol: true,
    shotgun: true,
    chaingun: true,
    rpg: true,
    pipebomb: false,
    freezer: false,
    devastator: false,
    shrinker: false,
    tripbomb: false,
  },
  ammo: {
    pistol: 999,
    shotgun: 20,
    chaingun: 90,
    rpg: 6,
    pipebomb: 0,
    freezer: 0,
    devastator: 0,
    shrinker: 0,
    tripbomb: 0,
  },
  activePipeBombs: 0,
  hasBlueKey: false,
  hasRedKey: false,
  doorUnlocked: false,
  redDoorUnlocked: false,
  enemiesRemaining: 11,
  enemiesTotal: 11,
  secretsFound: 0,
  secretsTotal: 5,
  score: 0,
  kills: 0,
  shotsFired: 0,
  shotsHit: 0,
  damageTaken: 0,
  barrelsBlown: 0,
  elapsedSeconds: 0,
  pointerLocked: false,
  interactPrompt: null,
  toastMessage: null,
  toastKey: 0,
  secretBanner: null,
  secretBannerKey: 0,
  hitMarker: 'none',
  damageFlash: 0,
  pickupFlash: 0,
  activeHazard: 'none',
  rampageActive: false,
  rampageStreak: 0,
  rampageRatio: 0,
  themeSongPlaying: false,
  muted: false,
  musicEnabled: true,
  difficulty: 'letsRock',
  customAudioMap: {},
  boss: null,
  volume: INITIAL_SETTINGS.audio.masterVolume,
  mouseSensitivity: INITIAL_SETTINGS.controls.mouseSensitivity,
  crosshairStyle: INITIAL_SETTINGS.controls.crosshairStyle,
  settings: INITIAL_SETTINGS,
  deathCause: null,
  deathQuip: null,
  completionQuip: null,
  completionQuipGrade: null,
  isNewBestTime: false,
  bestTimeSeconds: null,
  previousBestTimeSeconds: null,
  campaignStats: {
    kills: 0,
    enemiesTotal: 0,
    secretsFound: 0,
    secretsTotal: 0,
    shotsFired: 0,
    shotsHit: 0,
    damageTaken: 0,
    barrelsBlown: 0,
    elapsedSeconds: 0,
    score: 0,
  },
  fps: 60,
  frameMs: 0,
  debugEnabled: false,
  debugMenuOpen: false,
  godMode: false,
  speechSupported: typeof window !== 'undefined' && 'speechSynthesis' in window,
  pointerLockSupported:
    typeof document !== 'undefined' && typeof document.documentElement?.requestPointerLock === 'function',
  pointerLockBlocked: false,
  loadingSector: false,
  saveSlots: [],
  unlockedMaxSector: 0,
  netStatus: 'offline',
  netPingMs: 0,
  netRoomCode: null,
  netPlayerCount: 0,
  netError: null,
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<NukeGameEngine | null>(null);
  const weaponOverlayRef = useRef<RetroWeaponOverlayHandle | null>(null);
  const bloodOverlayRef = useRef<BloodSplatterOverlayHandle | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [webglContextLost, setWebglContextLost] = useState(false);

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    if (!detectWebGLSupport()) {
      setWebglError(
        'WebGL is not available in this browser or hardware context. Please enable hardware acceleration or use a WebGL-compatible browser.',
      );
      return;
    }

    let engine: NukeGameEngine;
    try {
      engine = new NukeGameEngine(mount, (snapshot) => {
        setHud(snapshot);
        bloodOverlayRef.current?.syncState(
          snapshot.phase,
          snapshot.health / Math.max(1, snapshot.maxHealth),
        );
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unknown WebGL initialization error.';
      setWebglError(`Failed to initialize 3D WebGL renderer: ${msg}`);
      return;
    }

    engine.setWeaponOverlayHandler((state) => {
      weaponOverlayRef.current?.update(state);
    });
    engine.setPlayerDamageHandler((event) => {
      bloodOverlayRef.current?.triggerHit(event);
    });
    engine.setWebglContextHandler((lost) => {
      setWebglContextLost(lost);
    });
    engineRef.current = engine;

    return () => {
      engine.setWeaponOverlayHandler(null);
      engine.setPlayerDamageHandler(null);
      engine.setWebglContextHandler(null);
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleStartMission = (sectorIndex?: number) => {
    bloodOverlayRef.current?.clear();
    engineRef.current?.startNewMission(sectorIndex ?? Math.max(0, hud.sectorIndex - 1));
  };
  const handleSelectSector = (sectorIndex: number) => {
    engineRef.current?.previewSector(sectorIndex);
  };
  const handleSelectDifficulty = (diff: Difficulty) => engineRef.current?.setDifficulty(diff);
  const handleResume = () => engineRef.current?.resumeGame();
  const handleNextSector = () => {
    bloodOverlayRef.current?.clear();
    engineRef.current?.startNextSector();
  };
  const handleRestart = () => {
    bloodOverlayRef.current?.clear();
    engineRef.current?.startNewMission(Math.max(0, hud.sectorIndex - 1));
  };
  const handleReturnTitle = () => {
    bloodOverlayRef.current?.clear();
    engineRef.current?.returnToTitle();
  };
  const handleToggleMute = () => engineRef.current?.toggleMute();
  const handleToggleMusic = () => engineRef.current?.toggleMusic();
  const handleToggleThemeSong = () => engineRef.current?.toggleThemeSong();
  const handlePause = () => engineRef.current?.pauseGame();
  const handleSaveGame = (slotId: number | 'quick' | 'auto') => engineRef.current?.saveGame(slotId);
  const handleLoadGame = (slotId: number | 'quick' | 'auto') => {
    bloodOverlayRef.current?.clear();
    engineRef.current?.loadGame(slotId);
  };
  const handleLoadLastSave = () => {
    bloodOverlayRef.current?.clear();
    engineRef.current?.loadLastSave();
  };
  const handleOpenSaveLoad = () => engineRef.current?.openSaveLoadMenu();
  const handleOpenSettings = () => engineRef.current?.openSettingsMenu();
  const handleOpenCredits = () => engineRef.current?.openCredits();
  const handleCloseCredits = useCallback(() => engineRef.current?.closeCredits(), []);
  const handleUpdateSettings = useCallback(
    (next: GameSettings) => engineRef.current?.updateSettings(next),
    [],
  );
  const handleResetSettings = () => engineRef.current?.resetSettings();
  const handleResetKeyBindings = () => engineRef.current?.resetKeyBindings();
  const handlePreviewAudio = (kind: 'sfx' | 'music' | 'voice') =>
    engineRef.current?.previewAudioSetting(kind);
  const handleTallyTick = useCallback((final = false) => {
    engineRef.current?.playTallyTick(final);
  }, []);
  const handleSetRebindCaptureActive = useCallback(
    (active: boolean) => engineRef.current?.setRebindCaptureActive(active),
    [],
  );
  const handleSetCrosshairStyle = (style: CrosshairStyle) =>
    engineRef.current?.setCrosshairStyle(style);
  const handleCycleCrosshairStyle = () => engineRef.current?.cycleCrosshairStyle();
  const handleLoadAudioFiles = async (files: FileList | File[]) =>
    (await engineRef.current?.loadCustomAudioFiles(files)) ?? 0;
  const handleLoadAudioSlot = async (slot: CustomAudioSlot, file: File) =>
    (await engineRef.current?.loadCustomAudioSlot(slot, file)) ?? false;
  const handleClearAudio = () => engineRef.current?.clearCustomAudio();
  const handleConnectMultiplayer = (url: string, roomCode: string, playerName: string) => {
    bloodOverlayRef.current?.clear();
    engineRef.current?.connectMultiplayer(url, roomCode, playerName);
  };
  const handleDisconnectMultiplayer = () => {
    engineRef.current?.disconnectMultiplayer();
  };

  if (webglError || webglContextLost) {
    return (
      <main className="relative w-screen h-screen bg-[#090b10] flex items-center justify-center p-6">
        <div className="w-full max-w-md rounded-xl border-2 border-red-600/80 bg-[#121016] p-7 text-center shadow-2xl">
          <div className="text-xs font-mono-hud font-bold uppercase tracking-widest text-red-400">
            GRAPHICS SUBSYSTEM ALERT
          </div>
          <h1 className="mt-2 font-display text-2xl font-extrabold text-zinc-100">
            {webglContextLost ? 'WebGL Context Lost' : 'WebGL Unavailable'}
          </h1>
          <p className="mt-3 text-sm text-zinc-300 leading-relaxed">
            {webglError ??
              'Your GPU or browser reset the 3D rendering context. Reload the page to restore the game.'}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-5 px-5 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 font-display font-bold text-sm cursor-pointer"
          >
            Reload Application
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#090b10]">
      {/* Isolated WebGL mount container — never re-rendered by HUD state */}
      <div ref={canvasMountRef} className="absolute inset-0 w-full h-full" />

      {/* Authentic 1996 Duke Nukem 3D pixel-art first-person weapon sprite layer */}
      <RetroWeaponOverlay ref={weaponOverlayRef} />

      {/* Directional screen-space blood splatter overlay on incoming damage */}
      <BloodSplatterOverlay ref={bloodOverlayRef} />

      {/* Optional Retro CRT Scanline & Light Vignette Overlay (no backdrop-filter) */}
      {hud.settings.graphics.crtFilter && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-[15]"
          style={{
            backgroundImage:
              'repeating-linear-gradient(to bottom, rgba(0, 0, 0, 0.22) 0px, rgba(0, 0, 0, 0.22) 1px, transparent 1px, transparent 3px), radial-gradient(ellipse at center, transparent 58%, rgba(0, 0, 0, 0.48) 100%)',
          }}
        />
      )}

      <GameHud
        hud={hud}
        onToggleMute={handleToggleMute}
        onToggleMusic={handleToggleMusic}
        onPause={handlePause}
        onSetCrosshairStyle={handleSetCrosshairStyle}
        onCycleCrosshairStyle={handleCycleCrosshairStyle}
      />

      <GameModals
        hud={hud}
        onStartMission={handleStartMission}
        onSelectSector={handleSelectSector}
        onSelectDifficulty={handleSelectDifficulty}
        onResume={handleResume}
        onNextSector={handleNextSector}
        onRestart={handleRestart}
        onReturnTitle={handleReturnTitle}
        onToggleMute={handleToggleMute}
        onToggleThemeSong={handleToggleThemeSong}
        onLoadAudioFiles={handleLoadAudioFiles}
        onLoadAudioSlot={handleLoadAudioSlot}
        onClearAudio={handleClearAudio}
        onSaveGame={handleSaveGame}
        onLoadGame={handleLoadGame}
        onLoadLastSave={handleLoadLastSave}
        onOpenSaveLoad={handleOpenSaveLoad}
        onOpenSettings={handleOpenSettings}
        onOpenCredits={handleOpenCredits}
        onUpdateSettings={handleUpdateSettings}
        onResetSettings={handleResetSettings}
        onResetKeyBindings={handleResetKeyBindings}
        onPreviewAudio={handlePreviewAudio}
        onTallyTick={handleTallyTick}
        onSetRebindCaptureActive={handleSetRebindCaptureActive}
        onSetCrosshairStyle={handleSetCrosshairStyle}
        onConnectMultiplayer={handleConnectMultiplayer}
        onDisconnectMultiplayer={handleDisconnectMultiplayer}
      />

      {hud.phase === 'credits' && (
        <Suspense fallback={null}>
          <CreditsScreen
            themeSongPlaying={hud.themeSongPlaying}
            onToggleThemeSong={handleToggleThemeSong}
            onClose={handleCloseCredits}
          />
        </Suspense>
      )}

      {hud.debugEnabled && hud.debugMenuOpen && (
        <Suspense fallback={null}>
          <DebugMenu
            hud={hud}
            onToggleGodMode={() => engineRef.current?.toggleGodMode()}
            onGiveAllWeapons={() => engineRef.current?.giveAllWeaponsAndAmmo()}
            onRestoreFullSupplies={() => engineRef.current?.restoreFullSupplies()}
            onKillAllEnemies={() => engineRef.current?.killAllEnemiesDebug()}
            onUnlockExitDoor={() => engineRef.current?.unlockExitDoorDebug()}
            onJumpToSector={(idx) => engineRef.current?.debugJumpToSector(idx)}
            onTriggerSectorClear={() => engineRef.current?.debugTriggerSectorClear()}
            onClose={() => engineRef.current?.closeDebugMenu()}
          />
        </Suspense>
      )}
    </main>
  );
}
