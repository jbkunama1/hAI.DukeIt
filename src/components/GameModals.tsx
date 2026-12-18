import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import {
  Volume2,
  VolumeX,
  Upload,
  X,
  RotateCcw,
  Play,
  Square,
  Save,
  Download,
  Settings,
  Sliders,
  Trophy,
  Skull,
  Film,
  Keyboard,
  Monitor,
  AlertTriangle,
  Users,
} from 'lucide-react';
import { CustomAudioSlot, DIFFICULTIES, Difficulty, HudSnapshot } from '../game/types';
import { SECTORS } from '../game/sectors';
import { getBestTime } from '../game/save';
import {
  CrosshairStyle,
  GAME_ACTION_LIST,
  GameAction,
  GameSettings,
  LightmapQuality,
  cloneSettings,
  formatKeyCode,
} from '../game/settings';

const AudioPackModal = lazy(() => import('./AudioPackModal'));

interface GameModalsProps {
  hud: HudSnapshot;
  onStartMission: (sectorIndex?: number) => void;
  onSelectSector: (sectorIndex: number) => void;
  onSelectDifficulty: (diff: Difficulty) => void;
  onResume: () => void;
  onNextSector: () => void;
  onRestart: () => void;
  onReturnTitle: () => void;
  onToggleMute: () => void;
  onToggleThemeSong: () => void;
  onLoadAudioFiles: (files: FileList | File[]) => Promise<number>;
  onLoadAudioSlot: (slot: CustomAudioSlot, file: File) => Promise<boolean>;
  onClearAudio: () => void;
  onSaveGame: (slotId: number | 'quick' | 'auto') => void;
  onLoadGame: (slotId: number | 'quick' | 'auto') => void;
  onLoadLastSave: () => void;
  onOpenSaveLoad: () => void;
  onOpenSettings: () => void;
  onOpenCredits: () => void;
  onUpdateSettings: (next: GameSettings) => void;
  onResetSettings: () => void;
  onResetKeyBindings: () => void;
  onPreviewAudio: (kind: 'sfx' | 'music' | 'voice') => void;
  onTallyTick: (final?: boolean) => void;
  onSetRebindCaptureActive: (active: boolean) => void;
  onSetCrosshairStyle: (style: CrosshairStyle) => void;
  onConnectMultiplayer: (url: string, roomCode: string, playerName: string) => void;
  onDisconnectMultiplayer: () => void;
}

type SettingsTab = 'audio' | 'controls' | 'graphics';

interface KeyConflictState {
  targetAction: GameAction;
  targetLabel: string;
  existingAction: GameAction;
  existingLabel: string;
  newCode: string;
}

function formatTime(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatDate(timestamp?: number): string {
  if (!timestamp) return 'Empty Slot';
  const d = new Date(timestamp);
  return `${d.toLocaleDateString()} ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
}

const ACTION_CATEGORIES: Array<'Movement' | 'Combat & Action' | 'Inventory & System' | 'Arsenal'> = [
  'Movement',
  'Combat & Action',
  'Inventory & System',
  'Arsenal',
];

export const GameModals: React.FC<GameModalsProps> = ({
  hud,
  onStartMission,
  onSelectSector,
  onSelectDifficulty,
  onResume,
  onNextSector,
  onRestart,
  onReturnTitle,
  onToggleMute,
  onToggleThemeSong,
  onLoadAudioFiles,
  onLoadAudioSlot,
  onClearAudio,
  onSaveGame,
  onLoadGame,
  onLoadLastSave,
  onOpenSaveLoad,
  onOpenSettings,
  onOpenCredits,
  onUpdateSettings,
  onResetSettings,
  onResetKeyBindings,
  onPreviewAudio,
  onTallyTick,
  onSetRebindCaptureActive,
  onSetCrosshairStyle,
  onConnectMultiplayer,
  onDisconnectMultiplayer,
}) => {
  const [showAudioPack, setShowAudioPack] = useState(false);
  const [showMultiplayerModal, setShowMultiplayerModal] = useState(false);
  const [mpUrl, setMpUrl] = useState<string>(
    () => (import.meta.env.VITE_NETCODE_URL as string | undefined) || 'ws://localhost:3001',
  );
  const [mpRoom, setMpRoom] = useState('ARENA1');
  const [mpName, setMpName] = useState('Duke');
  const [saveLoadMode, setSaveLoadMode] = useState<'save' | 'load'>('save');
  const [settingsTab, setSettingsTab] = useState<SettingsTab>('audio');
  const [listeningAction, setListeningAction] = useState<GameAction | null>(null);
  const [conflictPrompt, setConflictPrompt] = useState<KeyConflictState | null>(null);
  const [statProgress, setStatProgress] = useState(1);
  const statSkippedRef = useRef(false);

  const skipStatsTally = () => {
    if (statSkippedRef.current) return;
    statSkippedRef.current = true;
    setStatProgress(1);
    onTallyTick(true);
  };

  // Sync key-rebind capture lock cleanly with GameInputController
  useEffect(() => {
    const active = hud.phase === 'settings' && listeningAction !== null;
    onSetRebindCaptureActive(active);
    return () => {
      onSetRebindCaptureActive(false);
    };
  }, [hud.phase, listeningAction, onSetRebindCaptureActive]);

  // Reset listening state if user exits settings
  useEffect(() => {
    if (hud.phase !== 'settings') {
      setListeningAction(null);
      setConflictPrompt(null);
    }
  }, [hud.phase]);

  // Keyboard listener when rebinding an action in Settings -> Controls
  useEffect(() => {
    if (hud.phase !== 'settings' || !listeningAction) return;

    const onKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.code === 'Escape') {
        setListeningAction(null);
        return;
      }

      const code = e.code;
      const bindings = hud.settings.controls.bindings;
      const collidingAction = (Object.keys(bindings) as GameAction[]).find(
        (act) => act !== listeningAction && bindings[act] === code,
      );

      if (collidingAction) {
        const targetMeta = GAME_ACTION_LIST.find((m) => m.action === listeningAction);
        const existingMeta = GAME_ACTION_LIST.find((m) => m.action === collidingAction);
        setConflictPrompt({
          targetAction: listeningAction,
          targetLabel: targetMeta?.label ?? listeningAction,
          existingAction: collidingAction,
          existingLabel: existingMeta?.label ?? collidingAction,
          newCode: code,
        });
        setListeningAction(null);
        return;
      }

      const next = cloneSettings(hud.settings);
      next.controls.bindings[listeningAction] = code;
      onUpdateSettings(next);
      setListeningAction(null);
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [hud.phase, listeningAction, hud.settings, onUpdateSettings]);

  // Sequential animated tally for Sector Clear & Victory screens (skippable via Click/Enter/Space)
  useEffect(() => {
    if (hud.phase !== 'sector_clear' && hud.phase !== 'victory') {
      statSkippedRef.current = true;
      setStatProgress(1);
      return;
    }
    statSkippedRef.current = false;
    setStatProgress(0);
    let rafId = 0;
    let lastBucket = -1;
    const start = performance.now();
    const durationMs = 2100;

    const finishTally = () => {
      if (statSkippedRef.current) return;
      statSkippedRef.current = true;
      cancelAnimationFrame(rafId);
      setStatProgress(1);
      onTallyTick(true);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Enter' || e.code === 'Space') {
        if (!statSkippedRef.current) {
          e.preventDefault();
          finishTally();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);

    const step = (now: number) => {
      if (statSkippedRef.current) return;
      const p = Math.min(1, (now - start) / durationMs);
      setStatProgress(p);
      const bucket = Math.floor(p * 14);
      if (bucket > lastBucket && p < 1) {
        lastBucket = bucket;
        onTallyTick(false);
      }
      if (p < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        statSkippedRef.current = true;
        onTallyTick(true);
      }
    };
    rafId = requestAnimationFrame(step);
    return () => {
      statSkippedRef.current = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [hud.phase, hud.sectorIndex, onTallyTick]);

  if (hud.phase === 'playing' || hud.phase === 'credits') return null;

  const loadedCount = Object.keys(hud.customAudioMap).length;
  const hasAnySave = hud.saveSlots.some((s) => s.exists);

  const renderAudioPackOverlay = () => {
    if (!showAudioPack) return null;
    return (
      <Suspense
        fallback={
          <div
            className="fixed inset-0 z-40 flex items-center justify-center text-xs font-mono-hud text-amber-300"
            style={{ backgroundColor: 'rgba(5, 7, 12, 0.88)' }}
          >
            Loading Audio Pack Console...
          </div>
        }
      >
        <AudioPackModal
          customAudioMap={hud.customAudioMap}
          onLoadAudioFiles={onLoadAudioFiles}
          onLoadAudioSlot={onLoadAudioSlot}
          onClearAudio={onClearAudio}
          onClose={() => setShowAudioPack(false)}
        />
      </Suspense>
    );
  };

  // =========================================================================
  // SAVE / LOAD MANAGER MODAL
  // =========================================================================
  if (hud.phase === 'save_load') {
    return (
      <div
        className="fixed inset-0 z-30 flex items-center justify-center p-4"
        style={{ backgroundColor: 'rgba(7, 9, 14, 0.84)' }}
      >
        <div
          className="w-full max-w-xl flex flex-col rounded-xl border border-zinc-700/90 p-7 shadow-2xl"
          style={{ backgroundColor: 'rgba(13, 16, 24, 0.98)' }}
        >
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-2xl font-bold text-amber-400">
                {saveLoadMode === 'save' ? 'Save Mission' : 'Load Mission'}
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Manage your tactical checkpoints and quicksaves across 5 manual slots.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSaveLoadMode('save')}
                className={`px-3 py-1.5 rounded text-xs font-display font-bold cursor-pointer transition-colors ${
                  saveLoadMode === 'save' ? 'bg-amber-500 text-zinc-950' : 'border border-zinc-700 text-zinc-300'
                }`}
              >
                Save
              </button>
              <button
                type="button"
                onClick={() => setSaveLoadMode('load')}
                className={`px-3 py-1.5 rounded text-xs font-display font-bold cursor-pointer transition-colors ${
                  saveLoadMode === 'load' ? 'bg-amber-500 text-zinc-950' : 'border border-zinc-700 text-zinc-300'
                }`}
              >
                Load
              </button>
            </div>
          </div>

          <div className="mt-5 space-y-2.5 max-h-[56vh] overflow-y-auto pr-1">
            {hud.saveSlots.map((slot) => {
              const label =
                slot.slotId === 'quick'
                  ? `Quicksave (${formatKeyCode(hud.settings.controls.bindings.quickSave)})`
                  : slot.slotId === 'auto'
                    ? 'Autosave (Level Entry)'
                    : `Slot ${slot.slotId}`;

              return (
                <div
                  key={String(slot.slotId)}
                  className="flex items-center justify-between p-3.5 rounded-lg border border-zinc-800 bg-[#11141e] hover:border-zinc-700 transition-colors"
                >
                  <div className="min-w-0 pr-4">
                    <div className="text-sm font-bold text-zinc-100 flex items-center gap-2">
                      <span>{label}</span>
                      {slot.exists && (
                        <span className="text-xs px-2 py-0.5 rounded bg-zinc-800 text-amber-300 font-mono-hud">
                          Score: {slot.score ?? 0}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-zinc-400 mt-0.5 truncate">
                      {slot.exists
                        ? `${slot.sectorTitle} · ${formatDate(slot.timestamp)}`
                        : 'Empty tactical slot'}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {saveLoadMode === 'save' ? (
                      <button
                        type="button"
                        onClick={() => onSaveGame(slot.slotId)}
                        className="px-3.5 py-1.5 rounded bg-amber-500 hover:bg-amber-400 text-zinc-950 font-display font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>Save Here</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={!slot.exists}
                        onClick={() => onLoadGame(slot.slotId)}
                        className={`px-3.5 py-1.5 rounded font-display font-bold text-xs flex items-center gap-1.5 ${
                          slot.exists
                            ? 'bg-amber-500 hover:bg-amber-400 text-zinc-950 cursor-pointer'
                            : 'bg-zinc-800 text-zinc-500 cursor-not-allowed'
                        }`}
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Load</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-6 flex justify-between items-center pt-4 border-t border-zinc-800">
            <span className="text-xs text-zinc-400">
              Quicksave / Quickload:{' '}
              <kbd className="px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-300 font-mono">
                {formatKeyCode(hud.settings.controls.bindings.quickSave)}
              </kbd>{' '}
              &amp;{' '}
              <kbd className="px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-300 font-mono">
                {formatKeyCode(hud.settings.controls.bindings.quickLoad)}
              </kbd>
            </span>
            <button
              type="button"
              onClick={onResume}
              className="px-5 py-2 rounded-lg border border-zinc-700 text-zinc-200 hover:text-white hover:border-zinc-500 text-xs font-semibold cursor-pointer"
            >
              Back
            </button>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // SETTINGS MODAL (Audio / Controls + Rebinding / Graphics)
  // =========================================================================
  if (hud.phase === 'settings') {
    const s = hud.settings;

    const patchSettings = (mutator: (draft: GameSettings) => void) => {
      const next = cloneSettings(s);
      mutator(next);
      onUpdateSettings(next);
    };

    const confirmSwapConflict = () => {
      if (!conflictPrompt) return;
      const next = cloneSettings(s);
      const prevCodeForTarget = next.controls.bindings[conflictPrompt.targetAction];
      next.controls.bindings[conflictPrompt.targetAction] = conflictPrompt.newCode;
      next.controls.bindings[conflictPrompt.existingAction] = prevCodeForTarget;
      onUpdateSettings(next);
      setConflictPrompt(null);
    };

    return (
      <>
        <div
          className="fixed inset-0 z-30 flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(7, 9, 14, 0.84)' }}
        >
          <div
            className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-xl border border-zinc-700/90 p-6 sm:p-7 shadow-2xl"
            style={{ backgroundColor: 'rgba(13, 16, 24, 0.98)' }}
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-2xl font-bold text-amber-400 flex items-center gap-2">
                  <Sliders className="w-6 h-6 text-amber-400" />
                  <span>System Settings</span>
                </h2>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Audio levels, custom keybindings, and rendering options (saved automatically).
                </p>
              </div>
              <button
                type="button"
                onClick={onResume}
                aria-label="Close Settings"
                className="h-8 w-8 flex items-center justify-center rounded border border-zinc-700 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* 3 Tabs */}
            <div className="mt-4 grid grid-cols-3 gap-1.5 p-1 rounded-lg border border-zinc-800 bg-[#0d1017]">
              <button
                type="button"
                onClick={() => setSettingsTab('audio')}
                className={`py-2 px-3 rounded-md text-xs font-display font-bold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer ${
                  settingsTab === 'audio' ? 'bg-amber-500 text-zinc-950' : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>Audio</span>
              </button>
              <button
                type="button"
                onClick={() => setSettingsTab('controls')}
                className={`py-2 px-3 rounded-md text-xs font-display font-bold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer ${
                  settingsTab === 'controls' ? 'bg-amber-500 text-zinc-950' : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                <Keyboard className="w-3.5 h-3.5" />
                <span>Controls</span>
              </button>
              <button
                type="button"
                onClick={() => setSettingsTab('graphics')}
                className={`py-2 px-3 rounded-md text-xs font-display font-bold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer ${
                  settingsTab === 'graphics' ? 'bg-amber-500 text-zinc-950' : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                <Monitor className="w-3.5 h-3.5" />
                <span>Graphics</span>
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="mt-5 flex-1 overflow-y-auto pr-1 space-y-5">
              {settingsTab === 'audio' && (
                <>
                  {/* Master Volume */}
                  <div>
                    <div className="flex items-center justify-between text-xs font-semibold text-zinc-200 mb-1.5">
                      <span>Master Volume</span>
                      <div className="flex items-center gap-2">
                        <span className="font-mono-hud text-amber-400 tabular-nums">
                          {Math.round(s.audio.masterVolume * 100)}%
                        </span>
                        <button
                          type="button"
                          onClick={() => onPreviewAudio('sfx')}
                          className="px-2 py-0.5 rounded border border-zinc-700 text-[11px] text-zinc-300 hover:border-amber-400 hover:text-amber-300 cursor-pointer"
                        >
                          Preview
                        </button>
                      </div>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.05"
                      value={s.audio.masterVolume}
                      onChange={(e) =>
                        patchSettings((d) => {
                          d.audio.masterVolume = parseFloat(e.target.value);
                        })
                      }
                      className="w-full accent-amber-500 cursor-pointer"
                    />
                  </div>

                  {/* Music Volume */}
                  <div>
                    <div className="flex items-center justify-between text-xs font-semibold text-zinc-200 mb-1.5">
                      <span>Music Volume (Synth &amp; Soundtrack)</span>
                      <div className="flex items-center gap-2">
                        <span className="font-mono-hud text-amber-400 tabular-nums">
                          {Math.round(s.audio.musicVolume * 100)}%
                        </span>
                        <button
                          type="button"
                          onClick={() => onPreviewAudio('music')}
                          className="px-2 py-0.5 rounded border border-zinc-700 text-[11px] text-zinc-300 hover:border-amber-400 hover:text-amber-300 cursor-pointer"
                        >
                          Preview Synth
                        </button>
                      </div>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.05"
                      value={s.audio.musicVolume}
                      onChange={(e) =>
                        patchSettings((d) => {
                          d.audio.musicVolume = parseFloat(e.target.value);
                        })
                      }
                      className="w-full accent-amber-500 cursor-pointer"
                    />
                  </div>

                  {/* SFX Volume */}
                  <div>
                    <div className="flex items-center justify-between text-xs font-semibold text-zinc-200 mb-1.5">
                      <span>Sound Effects Volume (Weapons, Explosions, Enemies)</span>
                      <div className="flex items-center gap-2">
                        <span className="font-mono-hud text-amber-400 tabular-nums">
                          {Math.round(s.audio.sfxVolume * 100)}%
                        </span>
                        <button
                          type="button"
                          onClick={() => onPreviewAudio('sfx')}
                          className="px-2 py-0.5 rounded border border-zinc-700 text-[11px] text-zinc-300 hover:border-amber-400 hover:text-amber-300 cursor-pointer"
                        >
                          Test Shot
                        </button>
                      </div>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.05"
                      value={s.audio.sfxVolume}
                      onChange={(e) =>
                        patchSettings((d) => {
                          d.audio.sfxVolume = parseFloat(e.target.value);
                        })
                      }
                      className="w-full accent-amber-500 cursor-pointer"
                    />
                  </div>

                  {/* Voice Synthesis Toggle */}
                  <div className="p-3.5 rounded-lg border border-zinc-800 bg-[#11141e] flex items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-bold text-zinc-100">Hero Voice One-Liners (Speech Synthesis)</div>
                      <div className="text-xs text-zinc-400 mt-0.5">
                        {hud.speechSupported
                          ? 'Speak classic action-hero one-liners using browser speech synthesis.'
                          : 'Browser does not support Web Speech synthesis — text toasts remain active.'}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={!hud.speechSupported || !s.audio.voiceEnabled}
                        onClick={() => onPreviewAudio('voice')}
                        className={`px-2.5 py-1.5 rounded border text-xs font-semibold ${
                          hud.speechSupported && s.audio.voiceEnabled
                            ? 'border-zinc-700 text-zinc-200 hover:border-amber-400 cursor-pointer'
                            : 'border-zinc-800 text-zinc-600 cursor-not-allowed'
                        }`}
                      >
                        Test Voice
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          patchSettings((d) => {
                            d.audio.voiceEnabled = !d.audio.voiceEnabled;
                          })
                        }
                        className={`px-3.5 py-1.5 rounded font-display font-bold text-xs cursor-pointer ${
                          s.audio.voiceEnabled
                            ? 'bg-amber-500 text-zinc-950'
                            : 'border border-zinc-700 text-zinc-400'
                        }`}
                      >
                        {s.audio.voiceEnabled ? 'ON' : 'OFF'}
                      </button>
                    </div>
                  </div>

                  {!hud.speechSupported && (
                    <div className="p-3 rounded-lg border border-amber-500/40 bg-amber-500/10 text-xs text-amber-200 flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                      <span>Web Speech API (`speechSynthesis`) is unavailable in this browser.</span>
                    </div>
                  )}

                  {/* Custom Audio Pack */}
                  <div className="pt-3 border-t border-zinc-800 flex items-center justify-between">
                    <div>
                      <div className="text-sm font-bold text-zinc-100">Original Audio Pack</div>
                      <div className="text-xs text-zinc-400">
                        {loadedCount > 0 ? `${loadedCount} custom files loaded` : 'Using built-in 1996 synth'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowAudioPack(true)}
                      className="px-4 py-2 rounded-lg border border-zinc-700 text-xs font-semibold text-zinc-200 hover:text-white hover:border-amber-400 cursor-pointer flex items-center gap-2"
                    >
                      <Upload className="w-3.5 h-3.5 text-amber-400" />
                      <span>Configure Audio Pack</span>
                    </button>
                  </div>
                </>
              )}

              {settingsTab === 'controls' && (
                <>
                  {/* Mouse Sensitivity & Invert Y */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <div className="flex items-center justify-between text-xs font-semibold text-zinc-200 mb-1.5">
                        <span>Mouse Sensitivity</span>
                        <span className="font-mono-hud text-amber-400 tabular-nums">
                          {s.controls.mouseSensitivity.toFixed(2)}x
                        </span>
                      </div>
                      <input
                        type="range"
                        min="0.2"
                        max="3.0"
                        step="0.1"
                        value={s.controls.mouseSensitivity}
                        onChange={(e) =>
                          patchSettings((d) => {
                            d.controls.mouseSensitivity = parseFloat(e.target.value);
                          })
                        }
                        className="w-full accent-amber-500 cursor-pointer"
                      />
                    </div>

                    <div className="p-3 rounded-lg border border-zinc-800 bg-[#11141e] flex items-center justify-between">
                      <div>
                        <div className="text-xs font-bold text-zinc-100">Invert Mouse Y-Axis</div>
                        <div className="text-[11px] text-zinc-400">Flight-stick pitch control</div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          patchSettings((d) => {
                            d.controls.invertY = !d.controls.invertY;
                          })
                        }
                        className={`px-3 py-1.5 rounded font-display font-bold text-xs cursor-pointer ${
                          s.controls.invertY
                            ? 'bg-amber-500 text-zinc-950'
                            : 'border border-zinc-700 text-zinc-400'
                        }`}
                      >
                        {s.controls.invertY ? 'INVERTED' : 'NORMAL'}
                      </button>
                    </div>
                  </div>

                  {/* Crosshair Style */}
                  <div>
                    <div className="text-xs font-semibold text-zinc-200 mb-2">Crosshair Reticle</div>
                    <div className="grid grid-cols-5 gap-2">
                      {(['classic', 'cross', 'dot', 'circle', 'minimal'] as CrosshairStyle[]).map((style) => (
                        <button
                          key={style}
                          type="button"
                          onClick={() => onSetCrosshairStyle(style)}
                          className={`py-2 rounded-lg border text-xs font-display font-bold uppercase transition-colors cursor-pointer ${
                            s.controls.crosshairStyle === style
                              ? 'border-amber-400 bg-amber-500/12 text-amber-400'
                              : 'border-zinc-800 bg-[#11141e] text-zinc-400 hover:text-zinc-200'
                          }`}
                        >
                          {style}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Key Conflict Alert + Swap Dialog */}
                  {conflictPrompt && (
                    <div className="p-3.5 rounded-lg border-2 border-amber-400 bg-amber-500/10">
                      <div className="flex items-start gap-2.5">
                        <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                        <div className="flex-1 text-xs text-zinc-200">
                          <span className="font-bold text-amber-300">Key Conflict Detected:</span>{' '}
                          <kbd className="px-1.5 py-0.5 rounded bg-zinc-900 border border-zinc-700 font-mono text-amber-300">
                            {formatKeyCode(conflictPrompt.newCode)}
                          </kbd>{' '}
                          is already bound to <strong>{conflictPrompt.existingLabel}</strong>. Swap bindings between{' '}
                          <strong>{conflictPrompt.targetLabel}</strong> and <strong>{conflictPrompt.existingLabel}</strong>?
                        </div>
                      </div>
                      <div className="mt-2.5 flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setConflictPrompt(null)}
                          className="px-3 py-1 rounded border border-zinc-700 text-xs text-zinc-300 hover:text-white cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={confirmSwapConflict}
                          className="px-3 py-1 rounded bg-amber-500 hover:bg-amber-400 text-zinc-950 font-display font-bold text-xs cursor-pointer"
                        >
                          Swap Keys
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Full Rebindable Keybindings */}
                  <div className="pt-2 border-t border-zinc-800 space-y-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-sm font-bold text-zinc-100">Key Bindings</div>
                        <div className="text-xs text-zinc-400">
                          Click any action button and press a new key (Esc cancels).
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setListeningAction(null);
                          setConflictPrompt(null);
                          onResetKeyBindings();
                        }}
                        className="px-3 py-1.5 rounded border border-zinc-700 text-xs font-semibold text-zinc-300 hover:border-amber-400 hover:text-amber-300 flex items-center gap-1.5 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Reset Keys</span>
                      </button>
                    </div>

                    {ACTION_CATEGORIES.map((category) => {
                      const items = GAME_ACTION_LIST.filter((m) => m.category === category);
                      return (
                        <div key={category} className="space-y-1.5">
                          <div className="text-[11px] font-mono-hud font-bold uppercase tracking-widest text-amber-400/90">
                            {category}
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                            {items.map((meta) => {
                              const isListening = listeningAction === meta.action;
                              const boundCode = s.controls.bindings[meta.action];
                              return (
                                <div
                                  key={meta.action}
                                  className="flex items-center justify-between px-3 py-1.5 rounded border border-zinc-800 bg-[#10131c]"
                                >
                                  <span className="text-xs text-zinc-200 truncate pr-2">{meta.label}</span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setConflictPrompt(null);
                                      setListeningAction(isListening ? null : meta.action);
                                    }}
                                    className={`min-w-[84px] px-2.5 py-1 rounded border text-[11px] font-mono-hud font-bold uppercase cursor-pointer shrink-0 ${
                                      isListening
                                        ? 'border-amber-400 bg-amber-500/20 text-amber-300 animate-pulse'
                                        : 'border-zinc-700 bg-zinc-900 text-zinc-200 hover:border-amber-400/70'
                                    }`}
                                  >
                                    {isListening ? 'PRESS KEY...' : formatKeyCode(boundCode)}
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}

              {settingsTab === 'graphics' && (
                <>
                  {/* View Distance */}
                  <div>
                    <div className="flex items-center justify-between text-xs font-semibold text-zinc-200 mb-1.5">
                      <span>View Distance &amp; Fog Horizon</span>
                      <span className="font-mono-hud text-amber-400 tabular-nums">
                        {Math.round(s.graphics.viewDistance)} m
                      </span>
                    </div>
                    <input
                      type="range"
                      min="50"
                      max="180"
                      step="10"
                      value={s.graphics.viewDistance}
                      onChange={(e) =>
                        patchSettings((d) => {
                          d.graphics.viewDistance = parseFloat(e.target.value);
                        })
                      }
                      className="w-full accent-amber-500 cursor-pointer"
                    />
                  </div>

                  {/* Particle Intensity */}
                  <div>
                    <div className="flex items-center justify-between text-xs font-semibold text-zinc-200 mb-1.5">
                      <span>Particle &amp; Spark Intensity</span>
                      <span className="font-mono-hud text-amber-400 tabular-nums">
                        {Math.round(s.graphics.particleIntensity * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="1.5"
                      step="0.1"
                      value={s.graphics.particleIntensity}
                      onChange={(e) =>
                        patchSettings((d) => {
                          d.graphics.particleIntensity = parseFloat(e.target.value);
                        })
                      }
                      className="w-full accent-amber-500 cursor-pointer"
                    />
                  </div>

                  {/* Blood Intensity */}
                  <div>
                    <div className="flex items-center justify-between text-xs font-semibold text-zinc-200 mb-1.5">
                      <span>Gore &amp; Blood Decal Intensity</span>
                      <span className="font-mono-hud text-amber-400 tabular-nums">
                        {Math.round(s.graphics.bloodIntensity * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="1.5"
                      step="0.1"
                      value={s.graphics.bloodIntensity}
                      onChange={(e) =>
                        patchSettings((d) => {
                          d.graphics.bloodIntensity = parseFloat(e.target.value);
                        })
                      }
                      className="w-full accent-amber-500 cursor-pointer"
                    />
                  </div>

                  {/* Lightmap Quality */}
                  <div>
                    <div className="text-xs font-semibold text-zinc-200 mb-2">Dynamic Lightmap Quality</div>
                    <div className="grid grid-cols-3 gap-2">
                      {(['off', 'low', 'high'] as LightmapQuality[]).map((q) => (
                        <button
                          key={q}
                          type="button"
                          onClick={() =>
                            patchSettings((d) => {
                              d.graphics.lightmapQuality = q;
                            })
                          }
                          className={`py-2 rounded-lg border text-xs font-display font-bold uppercase cursor-pointer ${
                            s.graphics.lightmapQuality === q
                              ? 'border-amber-400 bg-amber-500/12 text-amber-400'
                              : 'border-zinc-800 bg-[#11141e] text-zinc-400 hover:text-zinc-200'
                          }`}
                        >
                          {q === 'off' ? 'Off (Fastest)' : q === 'low' ? 'Low (6 Hz)' : 'High (22 Hz)'}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* FPS & CRT Filter Toggles */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div className="p-3.5 rounded-lg border border-zinc-800 bg-[#11141e] flex items-center justify-between">
                      <div>
                        <div className="text-xs font-bold text-zinc-100">Show FPS Counter</div>
                        <div className="text-[11px] text-zinc-400">Live frame rate &amp; ms readout</div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          patchSettings((d) => {
                            d.graphics.showFps = !d.graphics.showFps;
                          })
                        }
                        className={`px-3 py-1.5 rounded font-display font-bold text-xs cursor-pointer ${
                          s.graphics.showFps
                            ? 'bg-amber-500 text-zinc-950'
                            : 'border border-zinc-700 text-zinc-400'
                        }`}
                      >
                        {s.graphics.showFps ? 'ON' : 'OFF'}
                      </button>
                    </div>

                    <div className="p-3.5 rounded-lg border border-zinc-800 bg-[#11141e] flex items-center justify-between">
                      <div>
                        <div className="text-xs font-bold text-zinc-100">Retro CRT Filter</div>
                        <div className="text-[11px] text-zinc-400">Subtle scanlines &amp; vignette</div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          patchSettings((d) => {
                            d.graphics.crtFilter = !d.graphics.crtFilter;
                          })
                        }
                        className={`px-3 py-1.5 rounded font-display font-bold text-xs cursor-pointer ${
                          s.graphics.crtFilter
                            ? 'bg-amber-500 text-zinc-950'
                            : 'border border-zinc-700 text-zinc-400'
                        }`}
                      >
                        {s.graphics.crtFilter ? 'ON' : 'OFF'}
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Footer */}
            <div className="mt-6 pt-4 border-t border-zinc-800 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={onResetSettings}
                className="px-4 py-2 rounded-lg border border-zinc-700 text-xs font-semibold text-zinc-300 hover:border-red-400/70 hover:text-red-300 flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset All Defaults</span>
              </button>
              <button
                type="button"
                onClick={onResume}
                className="px-6 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 font-display font-bold text-sm cursor-pointer"
              >
                Apply &amp; Return
              </button>
            </div>
          </div>
        </div>
        {renderAudioPackOverlay()}
      </>
    );
  }

  // =========================================================================
  // TITLE SCREEN / MAIN MENU OVERLAY
  // =========================================================================
  if (hud.phase === 'title') {
    const diffList: Difficulty[] = ['pieceOfCake', 'letsRock', 'comeGetSome'];
    const maxUnlocked = hud.unlockedMaxSector;
    const b = hud.settings.controls.bindings;

    return (
      <>
        <div
          className="fixed inset-0 z-20 flex flex-col justify-between px-8 py-8 sm:px-14 sm:py-10"
          style={{
            background:
              'linear-gradient(95deg, rgba(9,11,16,0.92) 0%, rgba(9,11,16,0.74) 40%, rgba(9,11,16,0.12) 76%, rgba(9,11,16,0.02) 100%)',
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="text-xs font-medium text-zinc-400 flex items-center gap-2">
              <span>Episode 1</span>
              <span aria-hidden="true">·</span>
              <span>L.A. Meltdown</span>
              <span aria-hidden="true">·</span>
              <span>Hollywood Rooftops, Metro &amp; Stadium</span>
              {hud.loadingSector && (
                <span className="ml-2 px-2 py-0.5 rounded border border-amber-500/60 text-amber-300 font-mono-hud text-[10px]">
                  LOADING SECTOR...
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onOpenSaveLoad}
                className="h-9 px-3.5 flex items-center gap-2 rounded-lg border border-zinc-700/80 text-xs font-semibold text-zinc-200 hover:border-amber-400/70 hover:text-amber-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                style={{ backgroundColor: 'rgba(11, 14, 20, 0.84)' }}
              >
                <Save className="w-3.5 h-3.5 text-amber-400" />
                <span>Save / Load</span>
              </button>
              <button
                type="button"
                onClick={onOpenSettings}
                className="h-9 px-3.5 flex items-center gap-2 rounded-lg border border-zinc-700/80 text-xs font-semibold text-zinc-200 hover:border-amber-400/70 hover:text-amber-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                style={{ backgroundColor: 'rgba(11, 14, 20, 0.84)' }}
              >
                <Settings className="w-3.5 h-3.5 text-amber-400" />
                <span>Settings</span>
              </button>
              <button
                type="button"
                onClick={onOpenCredits}
                className="h-9 px-3.5 flex items-center gap-2 rounded-lg border border-zinc-700/80 text-xs font-semibold text-zinc-200 hover:border-amber-400/70 hover:text-amber-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                style={{ backgroundColor: 'rgba(11, 14, 20, 0.84)' }}
              >
                <Film className="w-3.5 h-3.5 text-amber-400" />
                <span>Credits</span>
              </button>
              <button
                type="button"
                onClick={onToggleThemeSong}
                title="Play or stop Heavy Caliber theme song"
                className={`h-9 px-3.5 flex items-center gap-2 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  hud.themeSongPlaying
                    ? 'border-red-500/80 text-red-300 hover:border-red-400'
                    : 'border-zinc-700/80 text-zinc-200 hover:border-amber-400/70 hover:text-amber-300'
                }`}
                style={{ backgroundColor: 'rgba(11, 14, 20, 0.84)' }}
              >
                {hud.themeSongPlaying ? (
                  <Square className="w-3 h-3 fill-current text-red-400" />
                ) : (
                  <Play className="w-3 h-3 fill-current text-amber-400" />
                )}
                <span>{hud.themeSongPlaying ? 'Stop Theme' : 'Play Theme'}</span>
              </button>
              <button
                type="button"
                onClick={onToggleMute}
                className="h-9 px-3.5 flex items-center gap-2 rounded-lg border border-zinc-700/80 text-xs font-semibold text-zinc-200 hover:border-amber-400/70 hover:text-amber-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                style={{ backgroundColor: 'rgba(11, 14, 20, 0.84)' }}
              >
                {hud.muted ? (
                  <VolumeX className="w-4 h-4 text-red-400" />
                ) : (
                  <Volume2 className="w-4 h-4 text-amber-400" />
                )}
                <span>{hud.muted ? 'Sound Muted' : 'Sound On'}</span>
              </button>
            </div>
          </div>

          <div className="max-w-xl my-auto">
            <svg
              viewBox="0 0 540 148"
              className="w-full max-w-[490px] h-auto"
              role="img"
              aria-label="NUKE EM 3D"
            >
              <defs>
                <linearGradient id="nukeGold" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#fef08a" />
                  <stop offset="48%" stopColor="#f59e0b" />
                  <stop offset="100%" stopColor="#b45309" />
                </linearGradient>
                <linearGradient id="nukeRed" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#f87171" />
                  <stop offset="55%" stopColor="#dc2626" />
                  <stop offset="100%" stopColor="#7f1d1d" />
                </linearGradient>
              </defs>

              <g transform="translate(56, 72)">
                <circle cx="0" cy="0" r="44" fill="#18181b" stroke="#f59e0b" strokeWidth="4" />
                <path d="M0,0 L-18,-31 A36,36 0 0,1 18,-31 Z" fill="#facc15" />
                <path d="M0,0 L35,0 A36,36 0 0,1 18,31 Z" fill="#facc15" />
                <path d="M0,0 L-18,31 A36,36 0 0,1 -35,0 Z" fill="#facc15" />
                <circle cx="0" cy="0" r="11" fill="#18181b" />
                <circle cx="0" cy="0" r="6" fill="#dc2626" />
              </g>

              <text
                x="120"
                y="80"
                fontFamily="'Chakra Petch', sans-serif"
                fontWeight="700"
                fontSize="68"
                letterSpacing="2"
                fill="#090b10"
                transform="translate(3, 4)"
              >
                NUKE EM
              </text>
              <text
                x="120"
                y="80"
                fontFamily="'Chakra Petch', sans-serif"
                fontWeight="700"
                fontSize="68"
                letterSpacing="2"
                fill="url(#nukeGold)"
                stroke="#451a03"
                strokeWidth="1.5"
              >
                NUKE EM
              </text>

              <text
                x="426"
                y="80"
                fontFamily="'Chakra Petch', sans-serif"
                fontWeight="700"
                fontSize="62"
                fill="url(#nukeRed)"
                stroke="#450a0a"
                strokeWidth="1.5"
              >
                3D
              </text>
              <rect x="122" y="96" width="384" height="3" fill="#f59e0b" fillOpacity="0.65" />
              <text
                x="122"
                y="124"
                fontFamily="'Chakra Petch', sans-serif"
                fontWeight="600"
                fontSize="20"
                letterSpacing="4.5"
                fill="#e4e4e7"
              >
                HOLLYWOOD ROOFTOPS TRIBUTE
              </text>
            </svg>

            <p className="mt-4 text-base text-zinc-300 leading-relaxed max-w-md">
              {hud.sectorIndex === 3
                ? 'Infiltrate L.A. Memorial Stadium, power the floodlight grid, collect both Blue and Red Keycards, clear the rooftop bleachers, and topple the Stadium Overlord.'
                : hud.sectorIndex === 2
                  ? 'Storm the toxic Red Light Metro & Bio-Foundry, cross elevated catwalks above radioactive sludge, breach secret reactor vaults, and confront the Bio-Reactor Overlord.'
                  : 'Drop onto the neon-lit rooftops of downtown Los Angeles, uncover hidden vents, cracked walls, and secret backstage stashes to claim the Pipe Bombs, Freezethrower, and Dual Devastator, and purge monstrous Pig Cops, horned Assault Troopers, and Octabrains.'}
            </p>

            {/* Level / Sector Selector with Unlocked Check + Best Time */}
            <div className="mt-5">
              <div className="text-xs font-medium text-zinc-400 mb-2">Mission Sector</div>
              <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg border border-zinc-800 bg-[#10131c]">
                {SECTORS.map((sec, idx) => {
                  const selected = hud.sectorIndex === sec.index;
                  const unlocked = idx <= maxUnlocked;
                  const best = getBestTime(idx, hud.difficulty);
                  return (
                    <button
                      key={sec.index}
                      type="button"
                      disabled={!unlocked}
                      onClick={() => onSelectSector(idx)}
                      className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                        !unlocked
                          ? 'opacity-40 cursor-not-allowed text-zinc-600'
                          : selected
                            ? 'bg-amber-500 text-zinc-950 cursor-pointer'
                            : 'text-zinc-300 hover:text-zinc-100 cursor-pointer'
                      }`}
                    >
                      E1L{sec.index} · {sec.title}
                      {best ? ` (${formatTime(best.bestTimeSeconds)})` : ''}
                      {!unlocked && ' 🔒'}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Difficulty Segmented Selector */}
            <div className="mt-4">
              <div className="text-xs font-medium text-zinc-400 mb-2">Difficulty</div>
              <div className="inline-flex items-center gap-1 p-1 rounded-lg border border-zinc-800 bg-[#10131c]">
                {diffList.map((dKey) => {
                  const d = DIFFICULTIES[dKey];
                  const selected = hud.difficulty === dKey;
                  return (
                    <button
                      key={dKey}
                      type="button"
                      onClick={() => onSelectDifficulty(dKey)}
                      className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        selected
                          ? 'bg-amber-500 text-zinc-950'
                          : 'text-zinc-400 hover:text-zinc-100'
                      }`}
                    >
                      {d.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Primary Start & Continue CTAs */}
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onStartMission(Math.max(0, hud.sectorIndex - 1))}
                className="px-7 py-3.5 rounded-lg bg-amber-500 hover:bg-amber-400 active:bg-amber-600 text-zinc-950 font-display font-bold text-base tracking-wide transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Start Level {hud.sectorIndex}
              </button>
              <button
                type="button"
                onClick={onOpenSaveLoad}
                className="px-5 py-3.5 rounded-lg border border-zinc-700 text-zinc-200 hover:text-white hover:border-amber-400 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Continue / Load
              </button>
              <button
                type="button"
                onClick={() => setShowMultiplayerModal(true)}
                className="px-5 py-3.5 rounded-lg border border-cyan-500/70 bg-cyan-950/30 text-cyan-200 hover:text-white hover:border-cyan-400 text-sm font-semibold flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Users className="w-4 h-4 text-cyan-400" />
                <span>Multiplayer Arena</span>
              </button>
            </div>
          </div>

          <div className="text-xs text-zinc-400 flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <span>
              {formatKeyCode(b.moveForward)}/{formatKeyCode(b.moveLeft)}/{formatKeyCode(b.moveBackward)}/{formatKeyCode(b.moveRight)} Move
            </span>
            <span aria-hidden="true">·</span>
            <span>Mouse Aim &amp; Fire</span>
            <span aria-hidden="true">·</span>
            <span>{formatKeyCode(b.kick)} / Right-Click Mighty Boot</span>
            <span aria-hidden="true">·</span>
            <span>1–9 Weapons</span>
            <span aria-hidden="true">·</span>
            <span>{formatKeyCode(b.pipebombThrow)} Pipe Bomb</span>
            <span aria-hidden="true">·</span>
            <span>{formatKeyCode(b.jump)} Jump &amp; Jetpack</span>
            <span aria-hidden="true">·</span>
            <span>{formatKeyCode(b.crouchHold)} / {formatKeyCode(b.crouchToggle)} Crouch</span>
            <span aria-hidden="true">·</span>
            <span>{formatKeyCode(b.automap)} Automap</span>
            <span aria-hidden="true">·</span>
            <span>{formatKeyCode(b.interact)} Interact</span>
            <span aria-hidden="true">·</span>
            <span>{formatKeyCode(b.quickSave)}/{formatKeyCode(b.quickLoad)} Quick Save/Load</span>
            <span aria-hidden="true">·</span>
            <span>{formatKeyCode(b.pause)} Pause</span>
          </div>
        </div>
        {renderAudioPackOverlay()}
        {showMultiplayerModal && (
          <div
            className="fixed inset-0 z-40 flex items-center justify-center p-4"
            style={{ backgroundColor: 'rgba(7, 9, 14, 0.86)' }}
          >
            <div
              className="w-full max-w-md rounded-xl border border-cyan-500/60 p-6 shadow-2xl"
              style={{ backgroundColor: 'rgba(13, 16, 24, 0.98)' }}
            >
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-[11px] font-mono-hud font-bold uppercase tracking-widest text-cyan-400">
                    AUTHORITATIVE WEBSOCKET ARENA
                  </div>
                  <h2 className="font-display text-2xl font-bold text-zinc-100">
                    Multiplayer Lobby
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setShowMultiplayerModal(false)}
                  className="p-1.5 rounded-lg border border-zinc-700 text-zinc-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="mt-4 space-y-3">
                <label className="block">
                  <span className="text-xs font-semibold text-zinc-300">Server WebSocket URL</span>
                  <input
                    type="text"
                    value={mpUrl}
                    onChange={(e) => setMpUrl(e.target.value)}
                    placeholder="ws://localhost:3001"
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-zinc-700 bg-[#0b0e16] text-sm font-mono-hud text-zinc-100 focus:outline-none focus:border-cyan-400"
                  />
                </label>

                <div className="grid grid-cols-2 gap-3">
                  <label className="block">
                    <span className="text-xs font-semibold text-zinc-300">Room Code</span>
                    <input
                      type="text"
                      value={mpRoom}
                      maxLength={12}
                      onChange={(e) => setMpRoom(e.target.value.toUpperCase())}
                      placeholder="ARENA1"
                      className="mt-1 w-full px-3 py-2 rounded-lg border border-zinc-700 bg-[#0b0e16] text-sm font-mono-hud text-zinc-100 uppercase focus:outline-none focus:border-cyan-400"
                    />
                  </label>

                  <label className="block">
                    <span className="text-xs font-semibold text-zinc-300">Callsign</span>
                    <input
                      type="text"
                      value={mpName}
                      maxLength={16}
                      onChange={(e) => setMpName(e.target.value)}
                      placeholder="Duke"
                      className="mt-1 w-full px-3 py-2 rounded-lg border border-zinc-700 bg-[#0b0e16] text-sm font-mono-hud text-zinc-100 focus:outline-none focus:border-cyan-400"
                    />
                  </label>
                </div>

                {hud.netError && (
                  <div className="px-3 py-2 rounded-lg border border-red-500/60 bg-red-950/40 text-xs font-mono-hud text-red-300">
                    {hud.netError}
                  </div>
                )}

                <p className="text-[11px] text-zinc-400 leading-relaxed">
                  Arena: <strong className="text-zinc-200">E1L1 Hollywood Rooftops DM</strong> · 60 Hz Server Tick / 30 Hz Snapshots · Client Prediction &amp; 100 ms Interpolation.
                </p>
              </div>

              <div className="mt-5 flex items-center justify-end gap-2.5">
                {hud.netStatus && hud.netStatus !== 'offline' && (
                  <button
                    type="button"
                    onClick={() => onDisconnectMultiplayer()}
                    className="px-4 py-2 rounded-lg border border-red-500/70 text-red-300 hover:bg-red-950/40 text-xs font-semibold cursor-pointer"
                  >
                    Disconnect
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowMultiplayerModal(false)}
                  className="px-4 py-2 rounded-lg border border-zinc-700 text-zinc-300 hover:text-white text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowMultiplayerModal(false);
                    onConnectMultiplayer(mpUrl, mpRoom, mpName);
                  }}
                  className="px-5 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-zinc-950 font-display font-bold text-sm cursor-pointer"
                >
                  Join Arena
                </button>
              </div>
            </div>
          </div>
        )}
      </>
    );
  }

  // =========================================================================
  // LEVEL STATISTICS SCREEN (SECTOR CLEAR) & BOSS ENDSCREEN (VICTORY)
  // =========================================================================
  const accuracy =
    hud.shotsFired > 0 ? Math.min(100, Math.round((hud.shotsHit / hud.shotsFired) * 100)) : 0;

  if (hud.phase === 'sector_clear' || hud.phase === 'victory') {
    const isVictory = hud.phase === 'victory';
    const animDone = statProgress >= 0.995;

    const rowFactor = (idx: number) => {
      const start = idx * 0.14;
      const span = 0.28;
      return Math.max(0, Math.min(1, (statProgress - start) / span));
    };

    const killsPct =
      hud.enemiesTotal > 0 ? Math.round((hud.kills / hud.enemiesTotal) * 100) : 100;
    const secretsPct =
      hud.secretsTotal > 0 ? Math.round((hud.secretsFound / hud.secretsTotal) * 100) : 100;

    const f0 = rowFactor(0);
    const f1 = rowFactor(1);
    const f2 = rowFactor(2);
    const f3 = rowFactor(3);
    const f4 = rowFactor(4);
    const f5 = rowFactor(5);

    const campAcc =
      hud.campaignStats.shotsFired > 0
        ? Math.min(100, Math.round((hud.campaignStats.shotsHit / hud.campaignStats.shotsFired) * 100))
        : 0;

    return (
      <div
        className="fixed inset-0 z-20 flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
        style={{ backgroundColor: 'rgba(7, 9, 14, 0.86)' }}
        onClick={() => {
          if (!animDone) skipStatsTally();
        }}
      >
        <div
          className="w-full max-w-xl rounded-xl border border-zinc-700/90 p-6 sm:p-7 shadow-2xl"
          style={{ backgroundColor: 'rgba(13, 16, 24, 0.98)' }}
          onClick={(e) => {
            e.stopPropagation();
            if (!animDone) skipStatsTally();
          }}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-xs font-mono-hud font-bold uppercase tracking-widest text-amber-400 mb-1">
                {isVictory
                  ? 'EPISODE 1 COMPLETED · L.A. MELTDOWN PURGED'
                  : `E1L${hud.sectorIndex} · ${hud.sectorTitle.toUpperCase()}`}
              </div>
              <h2 className="font-display text-3xl font-extrabold text-zinc-100 tracking-tight flex items-center gap-2.5">
                {isVictory && <Trophy className="w-7 h-7 text-amber-400 shrink-0" />}
                <span>{isVictory ? 'L.A. Saved — Hail to the King' : `Sector ${hud.sectorIndex} Cleared`}</span>
              </h2>
            </div>
            {!animDone && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  skipStatsTally();
                }}
                className="px-3 py-1 rounded border border-zinc-700 text-[11px] font-mono-hud text-zinc-300 hover:border-amber-400 hover:text-amber-300 cursor-pointer shrink-0"
              >
                Skip Tally
              </button>
            )}
          </div>

          {/* Sequential Counting-Up Level Statistics */}
          <div className="mt-5 border-y border-zinc-800 py-4 space-y-2.5 font-mono-hud">
            <div className="flex items-center justify-between text-sm">
              <span className="text-zinc-400 uppercase text-xs tracking-wider">Hostiles Eliminated</span>
              <span className="font-bold text-zinc-100 tabular-nums">
                {Math.round(hud.kills * f0)} / {hud.enemiesTotal}{' '}
                <span className="text-amber-400">({Math.round(killsPct * f0)}%)</span>
              </span>
            </div>

            <div className="flex items-center justify-between text-sm">
              <span className="text-zinc-400 uppercase text-xs tracking-wider">Secrets Discovered</span>
              <span className="font-bold text-emerald-400 tabular-nums">
                {Math.round(hud.secretsFound * f1)} / {hud.secretsTotal}{' '}
                <span className="text-emerald-300">({Math.round(secretsPct * f1)}%)</span>
              </span>
            </div>

            <div className="flex items-center justify-between text-sm">
              <span className="text-zinc-400 uppercase text-xs tracking-wider">Combat Accuracy</span>
              <span className="font-bold text-zinc-100 tabular-nums">
                {Math.round(accuracy * f2)}%{' '}
                <span className="text-zinc-400 text-xs">
                  ({Math.round(hud.shotsHit * f2)} / {hud.shotsFired} hits)
                </span>
              </span>
            </div>

            <div className="flex items-center justify-between text-sm">
              <span className="text-zinc-400 uppercase text-xs tracking-wider">Damage Taken</span>
              <span className="font-bold text-red-400 tabular-nums">
                {Math.round(hud.damageTaken * f3)} HP
              </span>
            </div>

            <div className="flex items-center justify-between text-sm">
              <span className="text-zinc-400 uppercase text-xs tracking-wider">Completion Time</span>
              <div className="flex items-center gap-2 tabular-nums">
                <span className="font-bold text-zinc-100">
                  {formatTime(Math.round(hud.elapsedSeconds * f4))}
                </span>
                {f4 >= 0.99 && hud.isNewBestTime && (
                  <span className="px-2 py-0.5 rounded bg-amber-500 text-zinc-950 text-[10px] font-black uppercase tracking-wider">
                    NEW BEST!
                  </span>
                )}
                {f4 >= 0.99 && hud.bestTimeSeconds !== null && (
                  <span className="text-xs text-zinc-400">
                    (Best {formatTime(hud.bestTimeSeconds)})
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between text-sm pt-1 border-t border-zinc-800/70">
              <span className="text-zinc-400 uppercase text-xs tracking-wider">Sector Score</span>
              <span className="text-lg font-black text-amber-400 tabular-nums">
                {Math.round(hud.score * f5)}
              </span>
            </div>
          </div>

          {/* Performance Quip Revealed at End of Tally */}
          {animDone && hud.completionQuip && (
            <div
              className={`mt-4 p-3.5 rounded-lg border ${
                hud.completionQuipGrade === 'good'
                  ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-200'
                  : 'border-amber-500/50 bg-amber-500/10 text-amber-200'
              }`}
            >
              <div className="text-[10px] font-mono-hud font-bold uppercase tracking-widest opacity-80">
                {hud.completionQuipGrade === 'good' ? 'FIELD ASSESSMENT · EXEMPLARY' : 'FIELD ASSESSMENT · ROOM FOR IMPROVEMENT'}
              </div>
              <div className="mt-1 font-display text-sm font-bold">
                &ldquo;{hud.completionQuip}&rdquo;
              </div>
            </div>
          )}

          {/* Boss Level Campaign Total Summary & Thank You */}
          {isVictory && animDone && (
            <div className="mt-4 p-4 rounded-lg border border-amber-500/40 bg-[#0d111a]">
              <div className="flex items-center justify-between text-xs font-mono-hud font-bold uppercase tracking-wider text-amber-400 mb-2">
                <span>Episode 1 Cumulative Totals</span>
                <span>{DIFFICULTIES[hud.difficulty].label}</span>
              </div>
              <div className="grid grid-cols-3 gap-3 text-xs font-mono-hud">
                <div>
                  <div className="text-zinc-500">Total Kills</div>
                  <div className="font-bold text-zinc-100 tabular-nums">
                    {hud.campaignStats.kills} / {hud.campaignStats.enemiesTotal}
                  </div>
                </div>
                <div>
                  <div className="text-zinc-500">Total Secrets</div>
                  <div className="font-bold text-emerald-400 tabular-nums">
                    {hud.campaignStats.secretsFound} / {hud.campaignStats.secretsTotal}
                  </div>
                </div>
                <div>
                  <div className="text-zinc-500">Total Time</div>
                  <div className="font-bold text-zinc-100 tabular-nums">
                    {formatTime(hud.campaignStats.elapsedSeconds)}
                  </div>
                </div>
                <div>
                  <div className="text-zinc-500">Accuracy</div>
                  <div className="font-bold text-zinc-100 tabular-nums">{campAcc}%</div>
                </div>
                <div>
                  <div className="text-zinc-500">Damage Taken</div>
                  <div className="font-bold text-red-400 tabular-nums">{hud.campaignStats.damageTaken} HP</div>
                </div>
                <div>
                  <div className="text-zinc-500">Final Score</div>
                  <div className="font-bold text-amber-400 tabular-nums">{hud.campaignStats.score}</div>
                </div>
              </div>
              <p className="mt-3 pt-2.5 border-t border-zinc-800 text-xs text-zinc-300 leading-relaxed">
                Thank you for playing <strong className="text-amber-300">NUKE EM 3D</strong>! Los Angeles can breathe easy again — until the next alien invasion.
              </p>
            </div>
          )}

          <div className="mt-6 flex flex-wrap items-center gap-3">
            {!isVictory && (
              <button
                type="button"
                onClick={onNextSector}
                className="px-5 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 font-display font-bold text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Next Level (E1L{hud.sectorIndex + 1})
              </button>
            )}
            {isVictory && (
              <button
                type="button"
                onClick={onOpenCredits}
                className="px-5 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 font-display font-bold text-sm flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Film className="w-4 h-4" />
                <span>Roll Credits</span>
              </button>
            )}
            <button
              type="button"
              onClick={onRestart}
              className="px-4 py-2.5 rounded-lg border border-zinc-700 text-zinc-200 hover:border-amber-400/70 hover:text-amber-300 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isVictory ? 'Play Again' : 'Restart Level'}
            </button>
            <button
              type="button"
              onClick={onReturnTitle}
              className="px-4 py-2.5 rounded-lg border border-zinc-700 text-zinc-300 hover:border-zinc-500 hover:text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Title Screen
            </button>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // DEATH SCREEN (GAME OVER)
  // =========================================================================
  if (hud.phase === 'gameover') {
    return (
      <div
        className="fixed inset-0 z-20 flex items-center justify-center p-6"
        style={{ backgroundColor: 'rgba(18, 4, 6, 0.86)' }}
      >
        <div
          className="w-full max-w-md rounded-xl border-2 border-red-700/80 p-7 shadow-2xl"
          style={{ backgroundColor: 'rgba(14, 10, 14, 0.97)' }}
        >
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-lg border border-red-500/60 bg-red-500/15 flex items-center justify-center shrink-0">
              <Skull className="w-6 h-6 text-red-400" />
            </div>
            <div>
              <div className="text-xs font-mono-hud font-bold uppercase tracking-widest text-red-400">
                E1L{hud.sectorIndex} · {hud.sectorTitle}
              </div>
              <h2 className="font-display text-3xl font-extrabold text-zinc-100 tracking-tight">
                Mission Failed
              </h2>
            </div>
          </div>

          <div className="mt-4 px-3.5 py-2.5 rounded-lg border border-red-500/40 bg-red-950/35">
            <div className="text-[10px] font-mono-hud font-bold uppercase tracking-widest text-red-300">
              Cause of Death
            </div>
            <div className="mt-0.5 font-display text-base font-bold text-zinc-100">
              {hud.deathCause ?? 'Overwhelmed by Alien Forces'}
            </div>
          </div>

          {hud.deathQuip && (
            <div className="mt-3 px-3.5 py-2.5 rounded-lg border border-zinc-800 bg-[#121018] text-xs font-display font-semibold text-amber-300">
              &ldquo;{hud.deathQuip}&rdquo;
            </div>
          )}

          <div className="mt-5 grid grid-cols-2 gap-x-6 gap-y-3 border-y border-zinc-800 py-4 font-mono-hud">
            <div>
              <div className="text-xs text-zinc-400">Kills</div>
              <div className="text-lg font-bold text-zinc-100 tabular-nums">
                {hud.kills} / {hud.enemiesTotal}
              </div>
            </div>
            <div>
              <div className="text-xs text-zinc-400">Secrets</div>
              <div className="text-lg font-bold text-emerald-400 tabular-nums">
                {hud.secretsFound} / {hud.secretsTotal}
              </div>
            </div>
            <div>
              <div className="text-xs text-zinc-400">Time Survived</div>
              <div className="text-lg font-bold text-zinc-100 tabular-nums">
                {formatTime(hud.elapsedSeconds)}
              </div>
            </div>
            <div>
              <div className="text-xs text-zinc-400">Score</div>
              <div className="text-lg font-bold text-amber-400 tabular-nums">{hud.score}</div>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={!hasAnySave}
              onClick={onLoadLastSave}
              className={`px-5 py-2.5 rounded-lg font-display font-bold text-sm transition-colors whitespace-nowrap shrink-0 ${
                hasAnySave
                  ? 'bg-amber-500 hover:bg-amber-400 text-zinc-950 cursor-pointer'
                  : 'bg-zinc-800 text-zinc-500 cursor-not-allowed'
              }`}
            >
              Load Last Save
            </button>
            <button
              type="button"
              onClick={onRestart}
              className="px-4 py-2.5 rounded-lg border border-zinc-700 text-zinc-200 hover:border-amber-400/70 hover:text-amber-300 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Restart Level
            </button>
            <button
              type="button"
              onClick={onReturnTitle}
              className="px-4 py-2.5 rounded-lg border border-zinc-700 text-zinc-300 hover:border-zinc-500 hover:text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Main Menu
            </button>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // PAUSE MODAL
  // =========================================================================
  return (
    <>
      <div
        className="fixed inset-0 z-20 flex items-center justify-center p-6"
        style={{ backgroundColor: 'rgba(7, 9, 14, 0.82)' }}
      >
        <div
          className="w-full max-w-md rounded-xl border border-zinc-700/80 p-7 shadow-2xl"
          style={{ backgroundColor: 'rgba(13, 16, 24, 0.96)' }}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-xs font-medium text-amber-400 mb-1">
                Level {hud.sectorIndex} · {hud.sectorTitle}
              </div>
              <h2 className="font-display text-3xl font-bold text-zinc-100 tracking-tight">
                Mission Paused
              </h2>
            </div>
            <button
              type="button"
              onClick={onToggleThemeSong}
              title="Play or stop Heavy Caliber theme song"
              className={`h-8 px-3 flex items-center gap-1.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                hud.themeSongPlaying
                  ? 'border-red-500/80 text-red-300 hover:border-red-400'
                  : 'border-zinc-700 text-zinc-200 hover:border-amber-400/70 hover:text-amber-300'
              }`}
            >
              {hud.themeSongPlaying ? (
                <Square className="w-3 h-3 fill-current text-red-400" />
              ) : (
                <Play className="w-3 h-3 fill-current text-amber-400" />
              )}
              <span>{hud.themeSongPlaying ? 'Stop Theme' : 'Play Theme'}</span>
            </button>
          </div>

          <div className="mt-6 grid grid-cols-2 gap-x-6 gap-y-4 border-y border-zinc-800 py-5 font-mono-hud">
            <div>
              <div className="text-xs text-zinc-400">Hostiles Eliminated</div>
              <div className="text-xl font-bold text-zinc-100 mt-0.5 tabular-nums">
                {hud.kills} / {hud.enemiesTotal}
              </div>
            </div>
            <div>
              <div className="text-xs text-zinc-400">Score</div>
              <div className="text-xl font-bold text-amber-400 mt-0.5 tabular-nums">
                {hud.score}
              </div>
            </div>
            <div>
              <div className="text-xs text-zinc-400">Accuracy</div>
              <div className="text-xl font-bold text-zinc-100 mt-0.5 tabular-nums">
                {accuracy}%
              </div>
            </div>
            <div>
              <div className="text-xs text-zinc-400">Damage Taken</div>
              <div className="text-xl font-bold text-red-400 mt-0.5 tabular-nums">
                {hud.damageTaken} HP
              </div>
            </div>
            <div>
              <div className="text-xs text-zinc-400">Secrets Found</div>
              <div className="text-xl font-bold text-emerald-400 mt-0.5 tabular-nums">
                {hud.secretsFound} / {hud.secretsTotal}
              </div>
            </div>
            <div>
              <div className="text-xs text-zinc-400">Time</div>
              <div className="text-xl font-bold text-zinc-100 mt-0.5 tabular-nums">
                {formatTime(hud.elapsedSeconds)}
              </div>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onResume}
              className="px-5 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 font-display font-bold text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Resume Mission
            </button>
            <button
              type="button"
              onClick={onOpenSaveLoad}
              className="px-4 py-2.5 rounded-lg border border-zinc-700 text-zinc-200 hover:border-amber-400/70 hover:text-amber-300 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Save / Load
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              className="px-4 py-2.5 rounded-lg border border-zinc-700 text-zinc-200 hover:border-amber-400/70 hover:text-amber-300 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Settings
            </button>
            <button
              type="button"
              onClick={onRestart}
              className="px-4 py-2.5 rounded-lg border border-zinc-700 text-zinc-300 hover:border-zinc-500 hover:text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Restart Mission
            </button>
            <button
              type="button"
              onClick={onReturnTitle}
              className="px-4 py-2.5 rounded-lg border border-zinc-700 text-zinc-300 hover:border-zinc-500 hover:text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Main Menu
            </button>
          </div>
        </div>
      </div>
      {renderAudioPackOverlay()}
    </>
  );
};
