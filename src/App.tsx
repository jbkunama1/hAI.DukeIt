import { useEffect, useRef, useState } from 'react';
import { NukeGameEngine } from './game/engine';
import { CustomAudioSlot, Difficulty, HudSnapshot } from './game/types';
import { GameHud } from './components/GameHud';
import { GameModals } from './components/GameModals';
import { RetroWeaponOverlay, RetroWeaponOverlayHandle } from './components/RetroWeaponOverlay';
import { BloodSplatterOverlay, BloodSplatterOverlayHandle } from './components/BloodSplatterOverlay';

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
  doorUnlocked: false,
  enemiesRemaining: 8,
  enemiesTotal: 8,
  secretsFound: 0,
  secretsTotal: 5,
  score: 0,
  kills: 0,
  shotsFired: 0,
  shotsHit: 0,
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
  volume: 1.0,
  mouseSensitivity: 1.0,
  crosshairStyle: 'classic',
  saveSlots: [],
  unlockedMaxSector: 0,
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<NukeGameEngine | null>(null);
  const weaponOverlayRef = useRef<RetroWeaponOverlayHandle | null>(null);
  const bloodOverlayRef = useRef<BloodSplatterOverlayHandle | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;
    const engine = new NukeGameEngine(mount, (snapshot) => {
      setHud(snapshot);
      bloodOverlayRef.current?.syncState(
        snapshot.phase,
        snapshot.health / Math.max(1, snapshot.maxHealth),
      );
    });
    engine.setWeaponOverlayHandler((state) => {
      weaponOverlayRef.current?.update(state);
    });
    engine.setPlayerDamageHandler((event) => {
      bloodOverlayRef.current?.triggerHit(event);
    });
    engineRef.current = engine;
    return () => {
      engine.setWeaponOverlayHandler(null);
      engine.setPlayerDamageHandler(null);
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
  const handleLoadGame = (slotId: number | 'quick' | 'auto') => engineRef.current?.loadGame(slotId);
  const handleOpenSaveLoad = () => engineRef.current?.openSaveLoadMenu();
  const handleOpenSettings = () => engineRef.current?.openSettingsMenu();
  const handleSetVolume = (v: number) => engineRef.current?.setVolume(v);
  const handleSetMouseSensitivity = (s: number) => engineRef.current?.setMouseSensitivity(s);
  const handleSetCrosshairStyle = (style: 'classic' | 'dot' | 'cross') => engineRef.current?.setCrosshairStyle(style);
  const handleLoadAudioFiles = async (files: FileList | File[]) =>
    (await engineRef.current?.loadCustomAudioFiles(files)) ?? 0;
  const handleLoadAudioSlot = async (slot: CustomAudioSlot, file: File) =>
    (await engineRef.current?.loadCustomAudioSlot(slot, file)) ?? false;
  const handleClearAudio = () => engineRef.current?.clearCustomAudio();

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#090b10]">
      {/* Isolated WebGL mount container — never re-rendered by HUD state */}
      <div ref={canvasMountRef} className="absolute inset-0 w-full h-full" />

      {/* Authentic 1996 Duke Nukem 3D pixel-art first-person weapon sprite layer */}
      <RetroWeaponOverlay ref={weaponOverlayRef} />

      {/* Directional screen-space blood splatter overlay on incoming damage */}
      <BloodSplatterOverlay ref={bloodOverlayRef} />

      <GameHud
        hud={hud}
        onToggleMute={handleToggleMute}
        onToggleMusic={handleToggleMusic}
        onPause={handlePause}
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
        onOpenSaveLoad={handleOpenSaveLoad}
        onOpenSettings={handleOpenSettings}
        onSetVolume={handleSetVolume}
        onSetMouseSensitivity={handleSetMouseSensitivity}
        onSetCrosshairStyle={handleSetCrosshairStyle}
      />
    </main>
  );
}
