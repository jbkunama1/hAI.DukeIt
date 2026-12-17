import React, { useRef, useState } from 'react';
import { Upload, X, RotateCcw } from 'lucide-react';
import { CustomAudioSlot } from '../game/types';

interface AudioPackModalProps {
  customAudioMap: Partial<Record<CustomAudioSlot, string>>;
  onLoadAudioFiles: (files: FileList | File[]) => Promise<number>;
  onLoadAudioSlot: (slot: CustomAudioSlot, file: File) => Promise<boolean>;
  onClearAudio: () => void;
  onClose: () => void;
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
  { slot: 'enforcer', label: 'Enforcer', hint: 'enforcer.wav' },
  { slot: 'commander', label: 'Alien Commander', hint: 'commander.wav' },
  { slot: 'boss', label: 'Bio-Reactor Overlord', hint: 'boss.wav' },
  { slot: 'oneliner', label: 'Voice One-Liners', hint: 'hail.wav, groovy.wav (multi)' },
];

export const AudioPackModal: React.FC<AudioPackModalProps> = ({
  customAudioMap,
  onLoadAudioFiles,
  onLoadAudioSlot,
  onClearAudio,
  onClose,
}) => {
  const [packStatus, setPackStatus] = useState<string | null>(null);
  const bulkInputRef = useRef<HTMLInputElement | null>(null);
  const loadedCount = Object.keys(customAudioMap).length;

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
            onClick={onClose}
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
            const assigned = customAudioMap[slot];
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
            onClick={onClose}
            className="px-5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 font-display font-bold text-sm cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};

export default AudioPackModal;
