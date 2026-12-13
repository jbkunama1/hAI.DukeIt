import React, { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX, Music, Pause, Crosshair } from 'lucide-react';
import { HudSnapshot, WEAPON_ORDER, WEAPONS, WeaponId } from '../game/types';
import { AutomapOverlay } from './AutomapOverlay';

export type CrosshairStyle = 'cross' | 'dot' | 'circle' | 'minimal';

const CROSSHAIR_STYLES: Array<{ id: CrosshairStyle; label: string }> = [
  { id: 'cross', label: 'CROSS' },
  { id: 'dot', label: 'DOT' },
  { id: 'circle', label: 'CIRCLE' },
  { id: 'minimal', label: 'MINIMAL' },
];

const CROSSHAIR_STORAGE_KEY = 'nuke3d_crosshair_style';

function loadSavedCrosshair(): CrosshairStyle {
  try {
    const saved = window.localStorage.getItem(CROSSHAIR_STORAGE_KEY);
    if (saved === 'cross' || saved === 'dot' || saved === 'circle' || saved === 'minimal') {
      return saved;
    }
  } catch {
    // Ignore storage access errors
  }
  return 'cross';
}

interface GameHudProps {
  hud: HudSnapshot;
  onToggleMute: () => void;
  onToggleMusic: () => void;
  onPause: () => void;
}

const WEAPON_SHORT: Record<WeaponId, string> = {
  pistol: 'PISTOL',
  shotgun: 'SHOTGUN',
  chaingun: 'RIPPER',
  rpg: 'RPG',
  pipebomb: 'PIPE',
  freezer: 'FREEZE',
  devastator: 'DEVAST',
};

const WEAPON_GAUGE_TAG: Record<WeaponId, string> = {
  pistol: 'PIS',
  shotgun: 'SHG',
  chaingun: 'RIP',
  rpg: 'RPG',
  pipebomb: 'PIP',
  freezer: 'FRZ',
  devastator: 'DEV',
};

const WEAPON_BAR_COLOR: Record<WeaponId, string> = {
  pistol: '#facc15',
  shotgun: '#f97316',
  chaingun: '#eab308',
  rpg: '#ef4444',
  pipebomb: '#fbbf24',
  freezer: '#38bdf8',
  devastator: '#a855f7',
};

function renderCrosshairGlyph(style: CrosshairStyle): React.ReactNode {
  switch (style) {
    case 'dot':
      return (
        <>
          <rect x="13" y="13" width="6" height="6" fill="#000000" fillOpacity="0.78" />
          <rect x="14" y="14" width="4" height="4" fill="#ef4444" />
          <rect x="15" y="15" width="2" height="2" fill="#fef08a" />
        </>
      );
    case 'circle':
      return (
        <>
          <circle
            cx="16"
            cy="16"
            r="8.5"
            fill="none"
            stroke="#000000"
            strokeOpacity="0.72"
            strokeWidth="3.2"
          />
          <circle cx="16" cy="16" r="8.5" fill="none" stroke="#fde047" strokeWidth="1.6" />
          <rect x="14.5" y="14.5" width="3" height="3" fill="#000000" fillOpacity="0.75" />
          <rect x="15" y="15" width="2" height="2" fill="#ef4444" />
        </>
      );
    case 'minimal':
      return (
        <>
          <path
            d="M15 9h2v3h-2zM15 20h2v3h-2zM9 15h3v2H9zM20 15h3v2h-3z"
            fill="#000000"
            fillOpacity="0.65"
            transform="translate(1 1)"
          />
          <rect x="15" y="9" width="2" height="3" fill="#4ade80" />
          <rect x="15" y="20" width="2" height="3" fill="#4ade80" />
          <rect x="9" y="15" width="3" height="2" fill="#4ade80" />
          <rect x="20" y="15" width="3" height="2" fill="#4ade80" />
        </>
      );
    case 'cross':
    default:
      return (
        <>
          <path
            d="M15 4h2v7h-2zM15 21h2v7h-2zM4 15h7v2H4zM21 15h7v2h-7z"
            fill="#000000"
            fillOpacity="0.65"
            transform="translate(1 1)"
          />
          <rect x="15" y="4" width="2" height="7" fill="#fde047" />
          <rect x="15" y="21" width="2" height="7" fill="#fde047" />
          <rect x="4" y="15" width="7" height="2" fill="#fde047" />
          <rect x="21" y="15" width="7" height="2" fill="#fde047" />
          <rect x="15" y="15" width="2" height="2" fill="#ef4444" />
        </>
      );
  }
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  onToggleMute,
  onToggleMusic,
  onPause,
}) => {
  const [crosshairStyle, setCrosshairStyle] = useState<CrosshairStyle>(loadSavedCrosshair);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const selectCrosshair = (next: CrosshairStyle) => {
    setCrosshairStyle(next);
    try {
      window.localStorage.setItem(CROSSHAIR_STORAGE_KEY, next);
    } catch {
      // Ignore storage access errors
    }
  };

  const cycleCrosshair = () => {
    setCrosshairStyle((prev) => {
      const idx = CROSSHAIR_STYLES.findIndex((s) => s.id === prev);
      const next = CROSSHAIR_STYLES[(idx + 1) % CROSSHAIR_STYLES.length].id;
      try {
        window.localStorage.setItem(CROSSHAIR_STORAGE_KEY, next);
      } catch {
        // Ignore storage access errors
      }
      return next;
    });
  };

  // Close crosshair menu automatically if pointer lock engages or phase leaves playing
  useEffect(() => {
    if (hud.pointerLocked || hud.phase !== 'playing') {
      setMenuOpen(false);
    }
  }, [hud.pointerLocked, hud.phase]);

  // Quick X hotkey to cycle retro crosshair styles during active gameplay
  useEffect(() => {
    if (hud.phase !== 'playing') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'KeyX' && !e.repeat) {
        cycleCrosshair();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [hud.phase]);

  // Dismiss dropdown when clicking outside the crosshair menu
  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [menuOpen]);

  if (hud.phase !== 'playing') return null;

  const activeCrosshairLabel =
    CROSSHAIR_STYLES.find((s) => s.id === crosshairStyle)?.label ?? 'CROSS';

  const activeDef = WEAPONS[hud.weapon];
  const ammoText = activeDef.infiniteAmmo ? 'INF' : String(hud.ammo[hud.weapon]);
  const objectiveText = hud.objectiveText;

  const steelPlateStyle: React.CSSProperties = {
    background:
      'linear-gradient(180deg, #525965 0%, #3d434e 18%, #2e333c 82%, #20242b 100%)',
    boxShadow:
      'inset 0 2px 0 rgba(203, 213, 225, 0.35), inset 0 -2px 0 rgba(0, 0, 0, 0.78), inset 2px 0 0 rgba(148, 163, 184, 0.25), inset -2px 0 0 rgba(0, 0, 0, 0.65), 0 4px 14px rgba(0,0,0,0.75)',
  };

  const wellStyle: React.CSSProperties = {
    backgroundColor: '#0c0d10',
    boxShadow:
      'inset 0 2px 4px rgba(0, 0, 0, 0.95), inset 0 -1px 0 rgba(148, 163, 184, 0.22)',
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden select-none">
      {/* Persistent Environmental Hazard Edge Glow (Toxic Waste / Barrel Fire) */}
      {hud.activeHazard !== 'none' && (
        <div
          className="absolute inset-0"
          style={{
            boxShadow:
              hud.activeHazard === 'toxic'
                ? 'inset 0 0 115px 34px rgba(101, 255, 46, 0.48)'
                : 'inset 0 0 115px 34px rgba(255, 115, 24, 0.52)',
          }}
        />
      )}

      {/* Damage / Pickup Edge Flash */}
      {hud.damageFlash > 0.01 && (
        <div
          className="absolute inset-0"
          style={{
            opacity: Math.min(0.68, hud.damageFlash * 0.68),
            boxShadow: 'inset 0 0 110px 40px rgba(220, 38, 38, 0.95)',
          }}
        />
      )}
      {hud.pickupFlash > 0.01 && (
        <div
          className="absolute inset-0"
          style={{
            opacity: Math.min(0.42, hud.pickupFlash * 0.48),
            boxShadow: 'inset 0 0 90px 24px rgba(250, 204, 21, 0.85)',
          }}
        />
      )}

      {/* Top Retro Arcade Mission Strip & Steel Utility Buttons */}
      <div className="absolute top-3 left-4 right-4 flex items-start justify-between gap-4">
        <div
          className="px-3 py-1.5 border-2 border-[#16191f]"
          style={{
            backgroundColor: 'rgba(14, 16, 20, 0.88)',
            boxShadow: 'inset 0 1px 0 rgba(148,163,184,0.28), 0 2px 8px rgba(0,0,0,0.6)',
          }}
        >
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono-hud tracking-wider uppercase text-zinc-400">
            <span className="font-bold text-amber-400">
              E1L{hud.sectorIndex}: {hud.sectorTitle}
            </span>
            <span aria-hidden="true">|</span>
            <span className="text-red-400 font-bold">
              ALIENS {hud.enemiesRemaining}/{hud.enemiesTotal}
            </span>
            <span aria-hidden="true">|</span>
            <span className="text-emerald-400 font-bold">
              SECRETS {hud.secretsFound}/{hud.secretsTotal}
            </span>
            <span aria-hidden="true">|</span>
            <span className="text-amber-300 font-bold">SCORE {hud.score}</span>
          </div>
          <div className="mt-0.5 text-xs font-mono-hud font-bold tracking-wide text-amber-200">
            {objectiveText}
          </div>
        </div>

        {/* Classic Beveled Steel Control Buttons */}
        <div className="pointer-events-auto flex items-center gap-1.5">
          {/* Retro Crosshair Selector Menu */}
          <div ref={menuRef} className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen((open) => !open)}
              title="Crosshair Style Menu (Press X to cycle)"
              aria-label="Crosshair Style Menu"
              aria-expanded={menuOpen}
              className={`h-8 px-2.5 flex items-center gap-1.5 text-[11px] font-mono-hud font-bold uppercase tracking-wider border-2 cursor-pointer ${
                menuOpen
                  ? 'border-amber-400 text-amber-300'
                  : 'border-[#171a20] text-amber-200 hover:text-amber-300'
              }`}
              style={steelPlateStyle}
            >
              <Crosshair className="w-3.5 h-3.5" />
              <span className="whitespace-nowrap">{activeCrosshairLabel}</span>
            </button>

            {menuOpen && (
              <div
                className="absolute right-0 mt-1.5 w-[178px] p-1.5 border-2 border-[#12151b] z-30"
                style={steelPlateStyle}
              >
                <div className="px-1.5 pb-1 mb-1 border-b border-[#1b1f27] flex items-center justify-between text-[10px] font-mono-hud font-extrabold tracking-widest text-zinc-300 uppercase">
                  <span>CROSSHAIR</span>
                  <span className="text-amber-400">[X]</span>
                </div>
                <div className="flex flex-col gap-1">
                  {CROSSHAIR_STYLES.map((style) => {
                    const active = style.id === crosshairStyle;
                    return (
                      <button
                        key={style.id}
                        type="button"
                        onClick={() => {
                          selectCrosshair(style.id);
                          setMenuOpen(false);
                        }}
                        className={`w-full px-2 py-1.5 flex items-center justify-between border text-[11px] font-mono-hud font-bold uppercase tracking-wider cursor-pointer ${
                          active
                            ? 'border-amber-400 text-amber-300'
                            : 'border-[#191d24] text-zinc-300 hover:border-zinc-500 hover:text-amber-200'
                        }`}
                        style={wellStyle}
                      >
                        <span className="flex items-center gap-2">
                          <svg
                            width="20"
                            height="20"
                            viewBox="0 0 32 32"
                            className="shrink-0 overflow-visible"
                            aria-hidden="true"
                          >
                            {renderCrosshairGlyph(style.id)}
                          </svg>
                          <span>{style.label}</span>
                        </span>
                        {active && <span className="text-[10px] text-red-400 font-black">ON</span>}
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={cycleCrosshair}
                  className="mt-1.5 w-full py-1 border border-[#191d24] text-[10px] font-mono-hud font-extrabold uppercase tracking-widest text-amber-300 hover:text-amber-200 cursor-pointer"
                  style={wellStyle}
                >
                  CYCLE NEXT [X]
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onToggleMusic}
            title={hud.musicEnabled ? 'Disable Music' : 'Enable Music'}
            aria-label={hud.musicEnabled ? 'Disable Music' : 'Enable Music'}
            className="h-8 px-2.5 flex items-center gap-1.5 text-[11px] font-mono-hud font-bold uppercase tracking-wider border-2 border-[#171a20] text-amber-200 hover:text-amber-300 cursor-pointer"
            style={steelPlateStyle}
          >
            <Music className="w-3.5 h-3.5" />
            <span className="whitespace-nowrap">{hud.musicEnabled ? 'BGM ON' : 'BGM OFF'}</span>
          </button>
          <button
            type="button"
            onClick={onToggleMute}
            title={hud.muted ? 'Unmute Audio (M)' : 'Mute Audio (M)'}
            aria-label={hud.muted ? 'Unmute Audio' : 'Mute Audio'}
            className="h-8 w-8 flex items-center justify-center border-2 border-[#171a20] text-amber-200 hover:text-amber-300 cursor-pointer"
            style={steelPlateStyle}
          >
            {hud.muted ? <VolumeX className="w-4 h-4 text-red-400" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={onPause}
            title="Pause Game (Esc)"
            aria-label="Pause Game"
            className="h-8 px-2.5 flex items-center gap-1.5 text-[11px] font-mono-hud font-bold uppercase tracking-wider border-2 border-[#171a20] text-amber-200 hover:text-amber-300 cursor-pointer"
            style={steelPlateStyle}
          >
            <Pause className="w-3.5 h-3.5" />
            <span className="whitespace-nowrap">ESC</span>
          </button>
        </div>
      </div>

      {/* Iconic 1996 "A SECRET PLACE!" Banner */}
      {hud.secretBanner && (
        <div
          key={hud.secretBannerKey}
          className="absolute top-20 left-1/2 -translate-x-1/2 px-6 py-2 border-2 border-amber-400 text-center whitespace-nowrap"
          style={{
            backgroundColor: 'rgba(18, 12, 6, 0.94)',
            boxShadow: '0 4px 16px rgba(0,0,0,0.85)',
          }}
        >
          <div className="font-display text-lg font-extrabold tracking-widest text-amber-300 uppercase">
            A SECRET PLACE!
          </div>
          <div className="text-xs font-mono-hud font-bold text-emerald-300 mt-0.5 uppercase">
            {hud.secretBanner} · {hud.secretsFound}/{hud.secretsTotal}
          </div>
        </div>
      )}

      {/* Top-Center Classic Duke One-Liner / Pickup Message */}
      {hud.toastMessage && !hud.secretBanner && (
        <div
          key={hud.toastKey}
          className="absolute top-16 left-1/2 -translate-x-1/2 px-4 py-1 text-sm font-mono-hud font-bold uppercase tracking-wider text-amber-300 text-center whitespace-nowrap"
          style={{
            textShadow: '2px 2px 0 #000, -1px -1px 0 #000, 1px -1px 0 #000, -1px 1px 0 #000',
          }}
        >
          {hud.toastMessage}
        </div>
      )}

      {/* Retro Green Vector Automap (Tab) */}
      {hud.automapOpen && hud.automap && (
        <AutomapOverlay
          automap={hud.automap}
          sectorIndex={hud.sectorIndex}
          sectorTitle={hud.sectorTitle}
          secretsFound={hud.secretsFound}
          secretsTotal={hud.secretsTotal}
        />
      )}

      {/* Authentic 1996 Duke Nukem 3D Crisp Pixel Crosshair */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2">
        <svg width="32" height="32" viewBox="0 0 32 32" className="overflow-visible">
          {renderCrosshairGlyph(crosshairStyle)}

          {/* Hitmarker X on impact / kill */}
          {hud.hitMarker !== 'none' && (
            <g
              stroke={hud.hitMarker === 'kill' ? '#ef4444' : '#facc15'}
              strokeWidth={hud.hitMarker === 'kill' ? '2.5' : '2'}
            >
              <line x1="9" y1="9" x2="13" y2="13" />
              <line x1="23" y1="9" x2="19" y2="13" />
              <line x1="9" y1="23" x2="13" y2="19" />
              <line x1="23" y1="23" x2="19" y2="19" />
            </g>
          )}
        </svg>
      </div>

      {/* Contextual Hazard Alert, Interact Prompt, or Unlocked Pointer Hint */}
      <div className="absolute bottom-[82px] left-1/2 -translate-x-1/2 flex flex-col items-center gap-1">
        {hud.activeHazard !== 'none' && (
          <div
            className={`px-4 py-1 border-2 text-xs font-mono-hud font-black uppercase tracking-widest whitespace-nowrap ${
              hud.activeHazard === 'toxic'
                ? 'border-lime-400 text-lime-300'
                : 'border-orange-400 text-orange-300'
            }`}
            style={{
              backgroundColor:
                hud.activeHazard === 'toxic'
                  ? 'rgba(10, 24, 8, 0.92)'
                  : 'rgba(28, 12, 6, 0.92)',
              boxShadow:
                hud.activeHazard === 'toxic'
                  ? '0 0 14px rgba(132, 255, 46, 0.35)'
                  : '0 0 14px rgba(255, 123, 28, 0.38)',
            }}
          >
            {hud.activeHazard === 'toxic'
              ? 'RADIATION HAZARD — TOXIC WASTE'
              : 'THERMAL HAZARD — BURNING BARREL SPILL'}
          </div>
        )}
        {hud.interactPrompt && (
          <div
            className="px-4 py-1.5 border-2 border-amber-400 text-xs font-mono-hud font-bold uppercase tracking-wider text-amber-200 whitespace-nowrap"
            style={{ backgroundColor: 'rgba(12, 14, 18, 0.92)' }}
          >
            {hud.interactPrompt}
          </div>
        )}
        {hud.crouching && (
          <div
            className="px-3 py-0.5 border border-cyan-400/80 text-[11px] font-mono-hud font-extrabold uppercase tracking-widest text-cyan-300 whitespace-nowrap"
            style={{ backgroundColor: 'rgba(8, 22, 30, 0.88)' }}
          >
            CROUCHING
          </div>
        )}
        {!hud.pointerLocked && (
          <div
            className="px-3 py-1 border border-zinc-600 text-[11px] font-mono-hud text-zinc-200 whitespace-nowrap"
            style={{ backgroundColor: 'rgba(10, 12, 16, 0.85)' }}
          >
            CLICK SCENE FOR MOUSE AIM · WASD MOVE · CTRL/C CROUCH · TAB MAP · 1-7 WEAPONS · X CROSSHAIR · F BOOT · SPACE JUMP
          </div>
        )}
      </div>

      {/* =================================================================== */}
      {/* ICONIC 1996 DUKE NUKEM 3D RIVETED GUNMETAL STEEL STATUS BAR        */}
      {/* =================================================================== */}
      <div className="absolute bottom-0 inset-x-0 flex justify-center">
        <div
          className="relative w-full max-w-[1040px] h-[72px] px-2.5 sm:px-4 border-t-2 border-x-2 border-[#12151b] flex items-center justify-between gap-2 sm:gap-2.5"
          style={steelPlateStyle}
        >
          {/* Corner Steel Rivets */}
          <span className="absolute top-1.5 left-1.5 w-1.5 h-1.5 bg-[#1b1f27] border border-[#8e98a8]/45" />
          <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 bg-[#1b1f27] border border-[#8e98a8]/45" />
          <span className="absolute bottom-1.5 left-1.5 w-1.5 h-1.5 bg-[#1b1f27] border border-[#8e98a8]/45" />
          <span className="absolute bottom-1.5 right-1.5 w-1.5 h-1.5 bg-[#1b1f27] border border-[#8e98a8]/45" />

          {/* 1. HEALTH WELL */}
          <div className="flex flex-col items-center shrink-0">
            <div
              className="w-[74px] sm:w-[86px] h-[42px] border border-[#191d24] flex items-center justify-center"
              style={wellStyle}
            >
              <span
                className={`font-mono-hud text-3xl font-black tracking-tight leading-none ${
                  hud.health <= 30
                    ? 'text-red-500'
                    : hud.health > 100
                      ? 'text-emerald-400'
                      : 'text-red-500'
                }`}
                style={{
                  textShadow:
                    hud.health > 100
                      ? '0 0 8px rgba(52,211,153,0.55)'
                      : '0 0 8px rgba(239,68,68,0.65)',
                }}
              >
                {hud.health}
              </span>
            </div>
            <span className="mt-0.5 text-[10px] font-mono-hud font-extrabold tracking-[0.18em] text-[#d4dbe6] uppercase">
              HEALTH
            </span>
          </div>

          {/* 2. ARMOR WELL */}
          <div className="flex flex-col items-center shrink-0">
            <div
              className="w-[70px] sm:w-[82px] h-[42px] border border-[#191d24] flex items-center justify-center"
              style={wellStyle}
            >
              <span
                className="font-mono-hud text-3xl font-black tracking-tight leading-none text-amber-400"
                style={{ textShadow: '0 0 8px rgba(251,191,36,0.55)' }}
              >
                {hud.armor}
              </span>
            </div>
            <span className="mt-0.5 text-[10px] font-mono-hud font-extrabold tracking-[0.18em] text-[#d4dbe6] uppercase">
              ARMOR
            </span>
          </div>

          {/* 3. ACTIVE WEAPON & AMMO WELL */}
          <div className="flex flex-col items-center shrink-0">
            <div
              className="w-[96px] sm:w-[116px] h-[42px] px-2 border border-[#191d24] flex flex-col items-center justify-center"
              style={wellStyle}
            >
              <span
                className="font-mono-hud text-3xl font-black tracking-tight leading-none text-red-500"
                style={{ textShadow: '0 0 8px rgba(239,68,68,0.6)' }}
              >
                {ammoText}
              </span>
              {hud.weapon === 'pipebomb' && hud.activePipeBombs > 0 && (
                <span className="text-[9px] font-mono-hud font-bold text-amber-300 leading-none">
                  DET:{hud.activePipeBombs} [R:THROW]
                </span>
              )}
            </div>
            <span className="mt-0.5 text-[10px] font-mono-hud font-extrabold tracking-[0.12em] text-amber-300 uppercase whitespace-nowrap">
              {WEAPON_SHORT[hud.weapon]} AMMO
            </span>
          </div>

          {/* 4. VISUAL AMMO GAUGE — GRAPHICAL RESERVE BARS FOR ALL 7 WEAPON TYPES */}
          <div className="hidden md:flex flex-col items-center shrink-0">
            <div
              className="h-[44px] px-2 py-1 border border-[#191d24] flex items-end gap-1.5"
              style={wellStyle}
              aria-label="Weapon Ammo Reserves Gauge"
            >
              {WEAPON_ORDER.map((wid) => {
                const def = WEAPONS[wid];
                const owned = hud.ownedWeapons[wid];
                const active = hud.weapon === wid;
                const count = hud.ammo[wid];
                const ratio = !owned
                  ? 0
                  : def.infiniteAmmo
                    ? 1
                    : Math.max(0, Math.min(1, count / Math.max(1, def.maxAmmo)));
                const isLow = owned && !def.infiniteAmmo && ratio > 0 && ratio <= 0.25;
                const fillColor = !owned
                  ? '#27272a'
                  : isLow
                    ? '#ef4444'
                    : WEAPON_BAR_COLOR[wid];

                return (
                  <div
                    key={wid}
                    title={
                      owned
                        ? `${def.slot}: ${def.name} (${def.infiniteAmmo ? 'INF' : `${count}/${def.maxAmmo}`})`
                        : `${def.slot}: ${def.name} (Locked)`
                    }
                    className={`w-[36px] flex flex-col items-center px-0.5 py-0.5 border ${
                      active
                        ? 'border-amber-400 bg-amber-500/12'
                        : owned
                          ? 'border-[#252a34] bg-[#101218]'
                          : 'border-[#191c24] bg-[#0a0b0e] opacity-45'
                    }`}
                  >
                    {/* Top row: Slot + Numeric Count */}
                    <div className="w-full flex items-center justify-between text-[8px] font-mono-hud leading-none">
                      <span className={active ? 'font-black text-amber-300' : 'font-bold text-zinc-400'}>
                        {def.slot}
                      </span>
                      <span
                        className={
                          !owned
                            ? 'text-zinc-600'
                            : isLow
                              ? 'font-black text-red-400'
                              : active
                                ? 'font-black text-amber-200'
                                : 'font-bold text-zinc-300'
                        }
                      >
                        {!owned ? '--' : def.infiniteAmmo ? '∞' : count}
                      </span>
                    </div>

                    {/* Graphical Segmented Ammo Reserve Bar */}
                    <div className="relative mt-0.5 w-full h-[14px] bg-[#161922] border border-[#2a303d] overflow-hidden flex items-end">
                      <div
                        className="w-full origin-bottom transition-transform duration-150"
                        style={{
                          height: '100%',
                          transform: `scaleY(${ratio})`,
                          backgroundColor: fillColor,
                          boxShadow:
                            owned && ratio > 0
                              ? `0 0 6px ${fillColor}88`
                              : undefined,
                        }}
                      />
                      {/* Retro LED horizontal meter tick lines */}
                      <div
                        className="pointer-events-none absolute inset-0"
                        style={{
                          backgroundImage:
                            'repeating-linear-gradient(to top, rgba(0,0,0,0.55) 0px, rgba(0,0,0,0.55) 1px, transparent 1px, transparent 3.5px)',
                        }}
                      />
                    </div>

                    {/* Bottom Short Weapon Tag */}
                    <span
                      className={`mt-0.5 text-[8px] font-mono-hud font-extrabold tracking-tight leading-none ${
                        active ? 'text-amber-300' : owned ? 'text-zinc-400' : 'text-zinc-700'
                      }`}
                    >
                      {WEAPON_GAUGE_TAG[wid]}
                    </span>
                  </div>
                );
              })}
            </div>
            <span className="mt-0.5 text-[10px] font-mono-hud font-extrabold tracking-[0.16em] text-[#d4dbe6] uppercase">
              ARSENAL RESERVES
            </span>
          </div>

          {/* 5. JETPACK FUEL GAUGE */}
          <div className="flex flex-col items-center shrink-0">
            <div
              className="w-[82px] sm:w-[96px] h-[42px] px-2 border border-[#191d24] flex flex-col items-center justify-center gap-1"
              style={wellStyle}
            >
              <span
                className={`font-mono-hud text-sm font-black leading-none ${
                  hud.jetpackActive ? 'text-emerald-400' : 'text-amber-300'
                }`}
              >
                {hud.jetpackFuel}%
              </span>
              <div className="w-full h-2.5 bg-[#191b22] border border-[#2f3542] p-[1px]">
                <div
                  className={`h-full origin-left ${
                    hud.jetpackActive ? 'bg-emerald-400' : 'bg-amber-500'
                  }`}
                  style={{
                    transform: `scaleX(${Math.max(0, Math.min(1, hud.jetpackFuel / 100))})`,
                  }}
                />
              </div>
            </div>
            <span className="mt-0.5 text-[10px] font-mono-hud font-extrabold tracking-[0.14em] text-[#d4dbe6] uppercase">
              JETPACK
            </span>
          </div>

          {/* 6. ACCESS KEYCARD SLOT */}
          <div className="flex flex-col items-center shrink-0">
            <div
              className="w-[54px] sm:w-[62px] h-[42px] border border-[#191d24] flex items-center justify-center"
              style={wellStyle}
            >
              <div
                className={`w-9 h-6 border flex flex-col items-center justify-center ${
                  hud.hasBlueKey
                    ? 'border-sky-300 bg-sky-500 text-white'
                    : 'border-zinc-800 bg-zinc-950 text-zinc-700'
                }`}
                style={
                  hud.hasBlueKey
                    ? { boxShadow: '0 0 10px rgba(56, 189, 248, 0.75)' }
                    : undefined
                }
              >
                <span className="text-[9px] font-mono-hud font-black leading-none">
                  {hud.hasBlueKey ? 'BLUE' : '---'}
                </span>
              </div>
            </div>
            <span className="mt-0.5 text-[10px] font-mono-hud font-extrabold tracking-[0.14em] text-[#d4dbe6] uppercase">
              KEY
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
