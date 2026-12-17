import React from 'react';
import { Shield, Crosshair, Heart, Skull, Unlock, MapPin, FastForward, X } from 'lucide-react';
import { HudSnapshot } from '../game/types';
import { SECTORS } from '../game/sectors';

interface DebugMenuProps {
  hud: HudSnapshot;
  onToggleGodMode: () => void;
  onGiveAllWeapons: () => void;
  onRestoreFullSupplies: () => void;
  onKillAllEnemies: () => void;
  onUnlockExitDoor: () => void;
  onJumpToSector: (sectorIndex: number) => void;
  onTriggerSectorClear: () => void;
  onClose: () => void;
}

export const DebugMenu: React.FC<DebugMenuProps> = ({
  hud,
  onToggleGodMode,
  onGiveAllWeapons,
  onRestoreFullSupplies,
  onKillAllEnemies,
  onUnlockExitDoor,
  onJumpToSector,
  onTriggerSectorClear,
  onClose,
}) => {
  if (!hud.debugEnabled || !hud.debugMenuOpen) return null;

  return (
    <div
      className="fixed top-14 right-4 z-50 w-[312px] rounded-xl border-2 border-emerald-500/80 p-4 shadow-2xl select-none"
      style={{ backgroundColor: 'rgba(8, 12, 16, 0.96)' }}
    >
      <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-zinc-800">
        <div>
          <div className="text-[10px] font-mono-hud font-black uppercase tracking-widest text-emerald-400">
            DEVELOPER CONSOLE [F10]
          </div>
          <div className="text-xs font-mono-hud text-zinc-300 tabular-nums mt-0.5">
            {hud.fps} FPS · {hud.frameMs} ms · E1L{hud.sectorIndex} ({hud.phase})
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Debug Menu"
          className="h-7 w-7 flex items-center justify-center rounded border border-zinc-700 text-zinc-400 hover:text-white cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="mt-3 grid grid-cols-1 gap-1.5 text-xs font-mono-hud">
        <button
          type="button"
          onClick={onToggleGodMode}
          className={`w-full px-3 py-2 rounded border flex items-center justify-between font-bold cursor-pointer ${
            hud.godMode
              ? 'border-emerald-400 bg-emerald-500/15 text-emerald-300'
              : 'border-zinc-700 bg-zinc-900/80 text-zinc-200 hover:border-emerald-400/70'
          }`}
        >
          <span className="flex items-center gap-2">
            <Shield className="w-3.5 h-3.5" />
            <span>GODMODE</span>
          </span>
          <span>{hud.godMode ? 'ON' : 'OFF'}</span>
        </button>

        <button
          type="button"
          onClick={onGiveAllWeapons}
          className="w-full px-3 py-2 rounded border border-zinc-700 bg-zinc-900/80 text-zinc-200 hover:border-amber-400/70 hover:text-amber-300 flex items-center gap-2 font-bold cursor-pointer"
        >
          <Crosshair className="w-3.5 h-3.5 text-amber-400" />
          <span>Give All 9 Weapons + Max Ammo</span>
        </button>

        <button
          type="button"
          onClick={onRestoreFullSupplies}
          className="w-full px-3 py-2 rounded border border-zinc-700 bg-zinc-900/80 text-zinc-200 hover:border-emerald-400/70 hover:text-emerald-300 flex items-center gap-2 font-bold cursor-pointer"
        >
          <Heart className="w-3.5 h-3.5 text-emerald-400" />
          <span>200 HP / Armor / Items / Keys</span>
        </button>

        <button
          type="button"
          onClick={onKillAllEnemies}
          className="w-full px-3 py-2 rounded border border-zinc-700 bg-zinc-900/80 text-zinc-200 hover:border-red-400/70 hover:text-red-300 flex items-center gap-2 font-bold cursor-pointer"
        >
          <Skull className="w-3.5 h-3.5 text-red-400" />
          <span>Kill All Hostiles ({hud.enemiesRemaining} alive)</span>
        </button>

        <button
          type="button"
          onClick={onUnlockExitDoor}
          className="w-full px-3 py-2 rounded border border-zinc-700 bg-zinc-900/80 text-zinc-200 hover:border-sky-400/70 hover:text-sky-300 flex items-center gap-2 font-bold cursor-pointer"
        >
          <Unlock className="w-3.5 h-3.5 text-sky-400" />
          <span>Unlock Exit Security Door</span>
        </button>

        <div className="grid grid-cols-3 gap-1.5 pt-1">
          {SECTORS.map((sec, idx) => (
            <button
              key={sec.index}
              type="button"
              onClick={() => onJumpToSector(idx)}
              className="px-2 py-2 rounded border border-zinc-700 bg-zinc-900/80 text-zinc-200 hover:border-amber-400/70 hover:text-amber-300 flex items-center justify-center gap-1 font-bold cursor-pointer"
            >
              <MapPin className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span>Warp E1L{sec.index}</span>
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onTriggerSectorClear}
          className="w-full px-3 py-2 rounded border border-amber-500/60 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20 flex items-center gap-2 font-bold cursor-pointer"
        >
          <FastForward className="w-3.5 h-3.5" />
          <span>Trigger Level Exit / Clear</span>
        </button>
      </div>
    </div>
  );
};

export default DebugMenu;
