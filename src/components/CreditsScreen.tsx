import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Pause, Play, FastForward, Music } from 'lucide-react';
import { KILL_QUIPS, QUIP_BANK, SECRET_QUIPS } from '../game/quips';

interface CreditsScreenProps {
  themeSongPlaying: boolean;
  onToggleThemeSong: () => void;
  onClose: () => void;
}

interface CreditBlock {
  section: string;
  entries: Array<{ role: string; name: string }>;
}

const CREDIT_BLOCKS: CreditBlock[] = [
  {
    section: 'NUKE EM 3D — EPISODE 1: L.A. MELTDOWN',
    entries: [
      { role: 'Tribute Direction & Engine', name: 'Three.js + WebGL2 + TypeScript Core' },
      { role: 'Episode 1 · Sector 01', name: 'Hollywood Rooftops (Starlite Cinema)' },
      { role: 'Episode 1 · Sector 02', name: 'Red Light Metro & Bio-Foundry' },
    ],
  },
  {
    section: 'ARSENAL & COMBAT SYSTEMS',
    entries: [
      { role: 'Ballistics & Ordnance', name: 'M1911 · Riot Shotgun · Ripper · RPG' },
      { role: 'Special Weapons', name: 'Pipe Bombs · Freezethrower · Dual Devastator' },
      { role: 'Experimental Tech', name: 'Microwave Shrinker · Laser Tripbomb' },
      { role: 'Close Quarters', name: 'Mighty Boot (Size 12 Stomp & Shatter)' },
    ],
  },
  {
    section: 'ALIEN BESTIARY',
    entries: [
      { role: 'Infantry', name: 'Assault Trooper & Jetpack Trooper' },
      { role: 'Law Enforcement (Corrupted)', name: 'L.A.R.D. Pig Cop' },
      { role: 'Heavy Assault', name: 'Alien Enforcer & Alien Commander' },
      { role: 'Psychic & Mechanical', name: 'Octabrain & Hover Sentry Drone' },
      { role: 'Episode Boss', name: 'Bio-Reactor Overlord (3-Phase Titan)' },
    ],
  },
  {
    section: 'AUDIO & SYNTHESIS ENGINE',
    entries: [
      { role: 'Procedural SoundBlaster Synth', name: 'Web Audio API · Low-Pass Underwater FX' },
      { role: 'Adaptive Soundtrack', name: 'Hollywood Dusk Synth & Heavy Caliber Rampage' },
      { role: 'Voice One-Liners', name: 'Web Speech API + Local Custom Audio Packs' },
    ],
  },
  {
    section: 'SPECIAL THANKS',
    entries: [
      { role: '1996 Inspiration', name: 'Classic 90s Shareware & Build-Engine Shooters' },
      { role: 'Playtesters & Explorers', name: 'Every Hunter Who Found All 5 Secrets' },
      { role: 'Thank You For Playing!', name: 'Hail to the King, Baby.' },
    ],
  },
];

const CREDITS_QUIPS = [...KILL_QUIPS, ...SECRET_QUIPS, ...QUIP_BANK.boss_kill.slice(0, 4)];

export const CreditsScreen: React.FC<CreditsScreenProps> = ({
  themeSongPlaying,
  onToggleThemeSong,
  onClose,
}) => {
  const [paused, setPaused] = useState(false);
  const [speedMult, setSpeedMult] = useState<1 | 2>(1);
  const [quipIndex, setQuipIndex] = useState(0);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const scrollContentRef = useRef<HTMLDivElement | null>(null);
  const offsetRef = useRef<number>(0);

  // Rotate Duke action quips during credits
  useEffect(() => {
    const id = window.setInterval(() => {
      setQuipIndex((prev) => (prev + 1) % CREDITS_QUIPS.length);
    }, 3600);
    return () => window.clearInterval(id);
  }, []);

  // Escape exits Credits screen cleanly
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  // Smooth rAF vertical scroll loop
  useEffect(() => {
    const container = scrollContainerRef.current;
    const content = scrollContentRef.current;
    if (!container || !content) return;

    offsetRef.current = container.clientHeight * 0.72;
    let rafId = 0;
    let lastTs = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      if (!paused) {
        offsetRef.current -= 46 * speedMult * dt;
        const contentH = content.scrollHeight;
        if (offsetRef.current < -contentH - 40) {
          offsetRef.current = container.clientHeight * 0.85;
        }
      }
      content.style.transform = `translate3d(0, ${offsetRef.current.toFixed(1)}px, 0)`;
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [paused, speedMult]);

  return (
    <div
      className="fixed inset-0 z-30 flex flex-col justify-between p-6 sm:p-10 select-none"
      style={{ backgroundColor: 'rgba(7, 9, 14, 0.78)' }}
    >
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-[11px] font-mono-hud font-bold uppercase tracking-[0.22em] text-amber-400">
            NUKE EM 3D · TRIBUTE ARCHIVE
          </div>
          <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-zinc-100 tracking-wide uppercase">
            Mission Credits
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            className="h-9 px-3.5 rounded-lg border border-zinc-700 text-xs font-semibold text-zinc-200 hover:border-amber-400/70 hover:text-amber-300 flex items-center gap-1.5 cursor-pointer"
            style={{ backgroundColor: 'rgba(13, 16, 24, 0.92)' }}
          >
            {paused ? <Play className="w-3.5 h-3.5 text-amber-400" /> : <Pause className="w-3.5 h-3.5 text-amber-400" />}
            <span>{paused ? 'Resume Scroll' : 'Pause Scroll'}</span>
          </button>

          <button
            type="button"
            onClick={() => setSpeedMult((s) => (s === 1 ? 2 : 1))}
            className={`h-9 px-3.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
              speedMult === 2
                ? 'border-amber-400 text-amber-300'
                : 'border-zinc-700 text-zinc-200 hover:border-amber-400/70'
            }`}
            style={{ backgroundColor: 'rgba(13, 16, 24, 0.92)' }}
          >
            <FastForward className="w-3.5 h-3.5" />
            <span>{speedMult}x Speed</span>
          </button>

          <button
            type="button"
            onClick={onToggleThemeSong}
            className={`h-9 px-3.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
              themeSongPlaying
                ? 'border-red-500/80 text-red-300'
                : 'border-zinc-700 text-zinc-200 hover:border-amber-400/70'
            }`}
            style={{ backgroundColor: 'rgba(13, 16, 24, 0.92)' }}
          >
            <Music className="w-3.5 h-3.5 text-amber-400" />
            <span>{themeSongPlaying ? 'Stop Synth' : 'Heavy Caliber'}</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="h-9 px-4 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 font-display font-bold text-xs flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back [ESC]</span>
          </button>
        </div>
      </div>

      {/* Scrolling Credits Viewport */}
      <div
        ref={scrollContainerRef}
        className="relative flex-1 my-4 mx-auto w-full max-w-2xl overflow-hidden rounded-xl border border-zinc-800/90"
        style={{
          backgroundColor: 'rgba(10, 13, 20, 0.84)',
          boxShadow: 'inset 0 28px 36px -18px rgba(7,9,14,0.95), inset 0 -28px 36px -18px rgba(7,9,14,0.95)',
        }}
      >
        <div ref={scrollContentRef} className="px-6 sm:px-10 py-6 text-center space-y-10 will-change-transform">
          <div className="space-y-2">
            <div className="inline-block px-3 py-1 border border-amber-500/60 text-[11px] font-mono-hud font-bold uppercase tracking-[0.2em] text-amber-300 bg-amber-500/10">
              L.A. MELTDOWN · FULL CAMPAIGN
            </div>
            <h3 className="font-display text-4xl font-black tracking-wider text-amber-400 uppercase">
              NUKE EM 3D
            </h3>
            <p className="text-xs text-zinc-400">
              Built with Three.js, Procedural WebGL Textures, Dynamic Lightmaps &amp; 1996 Synth Audio
            </p>
          </div>

          {CREDIT_BLOCKS.map((block) => (
            <div key={block.section} className="space-y-3 border-t border-zinc-800/90 pt-6">
              <div className="text-xs font-mono-hud font-black uppercase tracking-[0.22em] text-amber-400">
                {block.section}
              </div>
              <div className="space-y-2.5">
                {block.entries.map((entry) => (
                  <div key={entry.role}>
                    <div className="text-[11px] uppercase tracking-wider text-zinc-500">
                      {entry.role}
                    </div>
                    <div className="text-sm sm:text-base font-display font-bold text-zinc-100">
                      {entry.name}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Bottom Rotating Action Quip */}
      <div className="mx-auto w-full max-w-2xl px-4 py-2.5 rounded-lg border border-zinc-800 text-center" style={{ backgroundColor: 'rgba(13, 16, 24, 0.92)' }}>
        <div className="text-[10px] font-mono-hud font-bold uppercase tracking-widest text-zinc-500">
          HERO TRANSMISSION
        </div>
        <div className="mt-0.5 text-sm font-display font-bold text-amber-300">
          &ldquo;{CREDITS_QUIPS[quipIndex]}&rdquo;
        </div>
      </div>
    </div>
  );
};

export default CreditsScreen;
