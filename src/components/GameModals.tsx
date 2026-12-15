import React, { useRef, useState } from 'react';
import { Volume2, VolumeX, Upload, X, RotateCcw, Play, Square, Save, Download, Settings, Sliders } from 'lucide-react';
import { CustomAudioSlot, DIFFICULTIES, Difficulty, HudSnapshot } from '../game/types';
import { SECTORS } from '../game/level';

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
  onOpenSaveLoad: () => void;
  onOpenSettings: () => void;
  onSetVolume: (v: number) => void;
  onSetMouseSensitivity: (s: number) => void;
  onSetCrosshairStyle: (style: 'classic' | 'dot' | 'cross') => void;
}

const AUDIO_SLOTS: Array<{ slot: CustomAudioSlot; label: string; hint: string }> = [
  { slot: 'music', label: 'Soundtrack Loop', hint: 'e.g. grabbag.mp3 / stalker.ogg' },
  { slot: 'shotgun', label: 'Riot Shotgun', hint: 'shotgun.wav' },
  { slot: 'pistol', label: 'M1911 Pistol', hint: 'pistol.wav' },
  { slot: 'rpg', label: 'RPG Launch', hint: 'rpg.wav' },
  { slot: 'pipebomb', label: 'Pipe Bomb Toss', hint: 'pipebomb.wav' },
  { slot: 'freezer', label: 'Freezethrower', hint: 'freezer.wav / cryo.wav' },
  { slot: 'devastator', label: 'Dual Devastator', hint: 'devastator.wav' },
  { slot: 'explosion', label: 'Explosion / Barrel', hint: 'explode.wav' },
  { slot: 'kick', label: 'Mighty Boot', hint: 'kick.wav' },
  { slot: 'secret', label: 'Secret Room Chime', hint: 'secret.wav' },
  { slot: 'pigcop', label: 'Pig Cop Oink', hint: 'pigcop.wav' },
  { slot: 'trooper', label: 'Alien Trooper', hint: 'trooper.wav' },
  { slot: 'octabrain', label: 'Octabrain', hint: 'octabrain.wav' },
  { slot: 'oneliner', label: 'Voice One-Liners', hint: 'hail.wav, groovy.wav (multi)' },
];

function formatTime(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatDate(timestamp?: number): string {
  if (!timestamp) return 'Empty Slot';
  const d = new Date(timestamp);
  return `${d.toLocaleDateString()} ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
}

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
  onOpenSaveLoad,
  onOpenSettings,
  onSetVolume,
  onSetMouseSensitivity,
  onSetCrosshairStyle,
}) => {
  const [showAudioPack, setShowAudioPack] = useState(false);
  const [packStatus, setPackStatus] = useState<string | null>(null);
  const [saveLoadMode, setSaveLoadMode] = useState<'save' | 'load'>('save');
  const bulkInputRef = useRef<HTMLInputElement | null>(null);

  if (hud.phase === 'playing') return null;

  const loadedCount = Object.keys(hud.customAudioMap).length;

  const handleBulkFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const matched = await onLoadAudioFiles(files);
    setPackStatus(
      matched > 0
        ? `Loaded ${matched} audio file${matched > 1 ? 's' : ''} into your pack.`
        : 'No matching audio slots found — assign individual slots below.',
    );
  };

  const handleSingleSlot = async (slot: CustomAudioSlot, files: FileList | null) => {
    if (!files || files.length === 0) return;
    const ok = await onLoadAudioSlot(slot, files[0]);
    setPackStatus(ok ? `Loaded "${files[0].name}"` : `Could not decode "${files[0].name}"`);
  };

  const renderAudioPackOverlay = () => {
    if (!showAudioPack) return null;
    return (
      <div
        className="fixed inset-0 z-40 flex items-center justify-center p-4"
        style={{ backgroundColor: 'rgba(5, 7, 12, 0.88)' }}
      >
        <div
          className="w-full max-w-xl max-h-[86vh] flex flex-col rounded-xl border border-zinc-700/90 p-6 shadow-2xl"
          style={{ backgroundColor: 'rgba(13, 16, 24, 0.98)' }}
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <h3 className="font-display text-2xl font-bold text-amber-400">
                Original Sound &amp; Music Pack
              </h3>
              <p className="mt-1 text-xs text-zinc-400 leading-relaxed">
                Load your own local Duke Nukem 3D audio files (.mp3, .wav, .ogg) directly in-browser. Files stay 100% local and override the built-in 1996 SoundBlaster synth.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAudioPack(false)}
              aria-label="Close Audio Pack"
              className="h-8 w-8 flex items-center justify-center rounded border border-zinc-700 text-zinc-400 hover:text-white hover:border-zinc-500 cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-3 p-3.5 rounded-lg border border-amber-500/30 bg-zinc-900/80">
            <input
              ref={bulkInputRef}
              type="file"
              accept="audio/*"
              multiple
              className="hidden"
              onChange={(e) => {
                void handleBulkFiles(e.target.files);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => bulkInputRef.current?.click()}
              className="px-4 py-2 rounded-md bg-amber-500 hover:bg-amber-400 text-zinc-950 font-display font-bold text-xs flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Select Multiple Audio Files</span>
            </button>
            <span className="text-xs text-zinc-400">
              Auto-matches grabbag, shotgun, freezer, devastator, pipebomb, secret, pigcop, voice clips
            </span>
            {loadedCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  onClearAudio();
                  setPackStatus('Reset to built-in 1996 synth audio.');
                }}
                className="ml-auto px-3 py-1.5 rounded border border-zinc-700 text-xs font-semibold text-zinc-300 hover:text-white flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Synth</span>
              </button>
            )}
          </div>

          {packStatus && <div className="mt-2.5 text-xs font-medium text-amber-300">{packStatus}</div>}

          <div className="mt-4 overflow-y-auto pr-1 divide-y divide-zinc-800/80">
            {AUDIO_SLOTS.map(({ slot, label, hint }) => {
              const assigned = hud.customAudioMap[slot];
              return (
                <div key={slot} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-zinc-100">{label}</div>
                    <div className="text-xs text-zinc-400 truncate">
                      {assigned
                        ? `Loaded: ${assigned}`
                        : slot === 'music'
                          ? 'Built-in synth (Heavy Caliber on Rampage) · override optional'
                          : `Built-in synth · ${hint}`}
                    </div>
                  </div>
                  <label className="px-3 py-1.5 rounded border border-zinc-700 hover:border-amber-400/70 text-xs font-semibold text-zinc-200 hover:text-amber-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer">
                    <span>{assigned ? 'Replace' : 'Choose File'}</span>
                    <input
                      type="file"
                      accept="audio/*"
                      className="hidden"
                      onChange={(e) => {
                        void handleSingleSlot(slot, e.target.files);
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>
              );
            })}
          </div>

          <div className="mt-5 flex justify-end">
            <button
              type="button"
              onClick={() => setShowAudioPack(false)}
              className="px-5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 font-display font-bold text-sm cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      </div>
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

          <div className="mt-5 space-y-2.5">
            {hud.saveSlots.map((slot) => {
              const label =
                slot.slotId === 'quick'
                  ? 'Quicksave (F5)'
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
              Quicksave / Quickload available via <kbd className="px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-300 font-mono">F5</kbd> &amp; <kbd className="px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-300 font-mono">F9</kbd>
            </span>
            <button
              type="button"
              onClick={onResume}
              className="px-5 py-2 rounded-lg border border-zinc-700 text-zinc-200 hover:text-white hover:border-zinc-500 text-xs font-semibold cursor-pointer"
            >
              Back to Game
            </button>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // SETTINGS MODAL
  // =========================================================================
  if (hud.phase === 'settings') {
    return (
      <div
        className="fixed inset-0 z-30 flex items-center justify-center p-4"
        style={{ backgroundColor: 'rgba(7, 9, 14, 0.84)' }}
      >
        <div
          className="w-full max-w-lg flex flex-col rounded-xl border border-zinc-700/90 p-7 shadow-2xl"
          style={{ backgroundColor: 'rgba(13, 16, 24, 0.98)' }}
        >
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-2xl font-bold text-amber-400 flex items-center gap-2">
                <Sliders className="w-6 h-6 text-amber-400" />
                <span>Mission Settings</span>
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Customize audio levels, mouse sensitivity, and crosshair reticle.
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

          <div className="mt-6 space-y-5">
            {/* Master Volume */}
            <div>
              <div className="flex items-center justify-between text-xs font-semibold text-zinc-200 mb-2">
                <span>Master Volume</span>
                <span className="font-mono-hud text-amber-400">
                  {Math.round(hud.volume * 100)}%
                </span>
              </div>
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={hud.volume}
                onChange={(e) => onSetVolume(parseFloat(e.target.value))}
                className="w-full accent-amber-500 cursor-pointer"
              />
            </div>

            {/* Mouse Sensitivity */}
            <div>
              <div className="flex items-center justify-between text-xs font-semibold text-zinc-200 mb-2">
                <span>Mouse Sensitivity</span>
                <span className="font-mono-hud text-amber-400">
                  {hud.mouseSensitivity.toFixed(2)}x
                </span>
              </div>
              <input
                type="range"
                min="0.2"
                max="3.0"
                step="0.1"
                value={hud.mouseSensitivity}
                onChange={(e) => onSetMouseSensitivity(parseFloat(e.target.value))}
                className="w-full accent-amber-500 cursor-pointer"
              />
            </div>

            {/* Crosshair Style */}
            <div>
              <div className="text-xs font-semibold text-zinc-200 mb-2">Crosshair Reticle</div>
              <div className="grid grid-cols-3 gap-2">
                {(['classic', 'dot', 'cross'] as const).map((style) => (
                  <button
                    key={style}
                    type="button"
                    onClick={() => onSetCrosshairStyle(style)}
                    className={`py-2 rounded-lg border text-xs font-display font-bold uppercase transition-colors cursor-pointer ${
                      hud.crosshairStyle === style
                        ? 'border-amber-400 bg-amber-500/10 text-amber-400'
                        : 'border-zinc-800 bg-[#11141e] text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {style}
                  </button>
                ))}
              </div>
            </div>

            {/* Audio Pack */}
            <div className="pt-3 border-t border-zinc-800 flex items-center justify-between">
              <div>
                <div className="text-sm font-bold text-zinc-100">Original Audio Pack</div>
                <div className="text-xs text-zinc-400">
                  {loadedCount > 0 ? `${loadedCount} custom files loaded` : 'Using built-in synth'}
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
          </div>

          <div className="mt-7 flex justify-end">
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
    );
  }

  // =========================================================================
  // TITLE SCREEN / MAIN MENU OVERLAY
  // =========================================================================
  if (hud.phase === 'title') {
    const diffList: Difficulty[] = ['pieceOfCake', 'letsRock', 'comeGetSome'];
    const maxUnlocked = hud.unlockedMaxSector;

    return (
      <>
        <div
          className="fixed inset-0 z-20 flex flex-col justify-between px-8 py-8 sm:px-14 sm:py-10"
          style={{
            background:
              'linear-gradient(95deg, rgba(9,11,16,0.92) 0%, rgba(9,11,16,0.74) 40%, rgba(9,11,16,0.12) 76%, rgba(9,11,16,0.02) 100%)',
          }}
        >
          <div className="flex items-center justify-between gap-4">
            <div className="text-xs font-medium text-zinc-400 flex items-center gap-2">
              <span>Episode 1</span>
              <span aria-hidden="true">·</span>
              <span>L.A. Meltdown</span>
              <span aria-hidden="true">·</span>
              <span>Hollywood Rooftops &amp; Metro</span>
            </div>
            <div className="flex items-center gap-2">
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
              {hud.sectorIndex === 2
                ? 'Storm the toxic Red Light Metro & Bio-Foundry, cross elevated catwalks above radioactive sludge, breach secret reactor vaults, and detonate the exit NUKE switch.'
                : 'Drop onto the neon-lit rooftops of downtown Los Angeles, uncover hidden vents, cracked walls, and secret backstage stashes to claim the Pipe Bombs, Freezethrower, and Dual Devastator, and purge monstrous Pig Cops, horned Assault Troopers, and Octabrains.'}
            </p>

            {/* Level / Sector Selector with Unlocked Check */}
            <div className="mt-5">
              <div className="text-xs font-medium text-zinc-400 mb-2">Mission Sector</div>
              <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg border border-zinc-800 bg-[#10131c]">
                {SECTORS.map((sec, idx) => {
                  const selected = hud.sectorIndex === sec.index;
                  const unlocked = idx <= maxUnlocked;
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
                      E1L{sec.index} · {sec.title} {!unlocked && '🔒'}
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
            <div className="mt-6 flex items-center gap-3">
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
            </div>
          </div>

          <div className="text-xs text-zinc-400 flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <span>WASD Move</span>
            <span aria-hidden="true">·</span>
            <span>Mouse Aim &amp; Fire</span>
            <span aria-hidden="true">·</span>
            <span>F / Right-Click Mighty Boot</span>
            <span aria-hidden="true">·</span>
            <span>1–7 Weapons</span>
            <span aria-hidden="true">·</span>
            <span>R Pipe Bomb</span>
            <span aria-hidden="true">·</span>
            <span>Space Jump &amp; Jetpack</span>
            <span aria-hidden="true">·</span>
            <span>Ctrl / C Crouch</span>
            <span aria-hidden="true">·</span>
            <span>Tab Automap</span>
            <span aria-hidden="true">·</span>
            <span>E Interact</span>
            <span aria-hidden="true">·</span>
            <span>F5 Quicksave</span>
            <span aria-hidden="true">·</span>
            <span>F9 Quickload</span>
            <span aria-hidden="true">·</span>
            <span>Esc Pause</span>
          </div>
        </div>
        {renderAudioPackOverlay()}
      </>
    );
  }

  // =========================================================================
  // PAUSE / SECTOR CLEAR / VICTORY / GAME OVER MODAL
  // =========================================================================
  const accuracy =
    hud.shotsFired > 0 ? Math.min(100, Math.round((hud.shotsHit / hud.shotsFired) * 100)) : 0;

  const isPause = hud.phase === 'paused';
  const isClear = hud.phase === 'sector_clear';
  const isVictory = hud.phase === 'victory';
  const isGameOver = hud.phase === 'gameover';

  const heading = isPause
    ? 'Mission Paused'
    : isClear
      ? `Sector ${hud.sectorIndex} Cleared`
      : isVictory
        ? 'L.A. Saved — Hail to the King'
        : 'Mission Failed';

  const subtext = isPause
    ? `Level ${hud.sectorIndex} · ${hud.sectorTitle}`
    : isClear
      ? 'Nuke switch detonated. Gear up for Level 2: Red Light Metro.'
      : isVictory
        ? 'All Los Angeles sectors purged of alien invaders.'
        : 'The alien horde overwhelmed you. Lock, load, and try again.';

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
              <div className="text-xs font-medium text-amber-400 mb-1">{subtext}</div>
              <h2 className="font-display text-3xl font-bold text-zinc-100 tracking-tight">
                {heading}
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

          <div className="mt-6 grid grid-cols-2 gap-x-6 gap-y-4 border-y border-zinc-800 py-5">
            <div>
              <div className="text-xs text-zinc-400">Hostiles Eliminated</div>
              <div className="font-mono-hud text-xl font-bold text-zinc-100 mt-0.5">
                {hud.kills} / {hud.enemiesTotal}
              </div>
            </div>
            <div>
              <div className="text-xs text-zinc-400">Score</div>
              <div className="font-mono-hud text-xl font-bold text-amber-400 mt-0.5">
                {hud.score}
              </div>
            </div>
            <div>
              <div className="text-xs text-zinc-400">Accuracy</div>
              <div className="font-mono-hud text-xl font-bold text-zinc-100 mt-0.5">
                {accuracy}%
              </div>
            </div>
            <div>
              <div className="text-xs text-zinc-400">Barrels Detonated</div>
              <div className="font-mono-hud text-xl font-bold text-zinc-100 mt-0.5">
                {hud.barrelsBlown}
              </div>
            </div>
            <div>
              <div className="text-xs text-zinc-400">Secrets Found</div>
              <div className="font-mono-hud text-xl font-bold text-emerald-400 mt-0.5">
                {hud.secretsFound} / {hud.secretsTotal}
              </div>
            </div>
            <div>
              <div className="text-xs text-zinc-400">Arsenal Collected</div>
              <div className="font-mono-hud text-xl font-bold text-amber-300 mt-0.5">
                {Object.values(hud.ownedWeapons).filter(Boolean).length} / 7
              </div>
            </div>
            <div>
              <div className="text-xs text-zinc-400">Time</div>
              <div className="font-mono-hud text-xl font-bold text-zinc-100 mt-0.5">
                {formatTime(hud.elapsedSeconds)}
              </div>
            </div>
            <div>
              <div className="text-xs text-zinc-400">Blue Keycard</div>
              <div className="font-mono-hud text-xl font-bold text-sky-400 mt-0.5">
                {hud.hasBlueKey ? 'Secured' : 'Missing'}
              </div>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            {isPause && (
              <>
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
              </>
            )}
            {isClear && (
              <button
                type="button"
                onClick={onNextSector}
                className="px-5 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 font-display font-bold text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Next Level
              </button>
            )}
            {(isGameOver || isVictory || isPause) && (
              <button
                type="button"
                onClick={onRestart}
                className={`px-5 py-2.5 rounded-lg font-display font-bold text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isGameOver || isVictory
                    ? 'bg-amber-500 hover:bg-amber-400 text-zinc-950'
                    : 'border border-zinc-700 text-zinc-300 hover:border-zinc-500 hover:text-white'
                }`}
              >
                {isVictory ? 'Play Again' : 'Restart Mission'}
              </button>
            )}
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
      {renderAudioPackOverlay()}
    </>
  );
};
