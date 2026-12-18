import React, { useEffect, useRef } from 'react';
import { AutomapSnapshot } from '../game/types';

interface AutomapOverlayProps {
  automap: AutomapSnapshot;
  sectorIndex: number;
  sectorTitle: string;
  secretsFound: number;
  secretsTotal: number;
  isMultiplayer?: boolean;
}

export const AutomapOverlay: React.FC<AutomapOverlayProps> = ({
  automap,
  sectorIndex,
  sectorTitle,
  secretsFound,
  secretsTotal,
  isMultiplayer = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssW = Math.max(320, Math.round(rect.width));
    const cssH = Math.max(220, Math.round(rect.height));
    const targetW = Math.round(cssW * dpr);
    const targetH = Math.round(cssH * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Clear dark CRT phosphor backdrop
    ctx.fillStyle = 'rgba(3, 12, 6, 0.88)';
    ctx.fillRect(0, 0, cssW, cssH);

    // Compute world -> screen transform preserving aspect ratio
    const pad = 22;
    const b = automap.bounds;
    const worldW = Math.max(10, b.maxX - b.minX);
    const worldH = Math.max(10, b.maxZ - b.minZ);
    const scale = Math.min((cssW - pad * 2) / worldW, (cssH - pad * 2) / worldH);
    const offsetX = (cssW - worldW * scale) * 0.5 - b.minX * scale;
    const offsetY = (cssH - worldH * scale) * 0.5 - b.minZ * scale;

    const toX = (wx: number) => wx * scale + offsetX;
    const toY = (wz: number) => wz * scale + offsetY;

    // Subtle 5m tactical grid
    ctx.save();
    ctx.strokeStyle = 'rgba(22, 163, 74, 0.16)';
    ctx.lineWidth = 1;
    const gridStartX = Math.ceil(b.minX / 5) * 5;
    for (let gx = gridStartX; gx <= b.maxX; gx += 5) {
      const sx = toX(gx);
      ctx.beginPath();
      ctx.moveTo(sx, toY(b.minZ));
      ctx.lineTo(sx, toY(b.maxZ));
      ctx.stroke();
    }
    const gridStartZ = Math.ceil(b.minZ / 5) * 5;
    for (let gz = gridStartZ; gz <= b.maxZ; gz += 5) {
      const sy = toY(gz);
      ctx.beginPath();
      ctx.moveTo(toX(b.minX), sy);
      ctx.lineTo(toX(b.maxX), sy);
      ctx.stroke();
    }

    // Outer playable perimeter wireframe
    ctx.strokeStyle = 'rgba(34, 197, 94, 0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(toX(b.minX), toY(b.minZ), worldW * scale, worldH * scale);
    ctx.restore();

    // Underwater Water Zones (translucent cyan/blue basins)
    if (automap.waterZones && automap.waterZones.length > 0) {
      ctx.save();
      for (const wz of automap.waterZones) {
        const wx = toX(wz.minX);
        const wy = toY(wz.minZ);
        const ww = Math.max(4, (wz.maxX - wz.minX) * scale);
        const wh = Math.max(4, (wz.maxZ - wz.minZ) * scale);
        ctx.fillStyle = 'rgba(14, 165, 233, 0.24)';
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1.4;
        ctx.fillRect(wx, wy, ww, wh);
        ctx.strokeRect(wx, wy, ww, wh);
        ctx.fillStyle = '#7dd3fc';
        ctx.font = 'bold 8px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(wz.label || 'WATER', wx + ww * 0.5, wy + wh * 0.5);
      }
      ctx.restore();
    }

    // Discovered Secrets (highlighted emerald/lime regions)
    for (const sec of automap.discoveredSecrets) {
      const sx = toX(sec.minX);
      const sy = toY(sec.minZ);
      const sw = (sec.maxX - sec.minX) * scale;
      const sh = (sec.maxZ - sec.minZ) * scale;

      ctx.save();
      ctx.fillStyle = 'rgba(74, 222, 128, 0.16)';
      ctx.fillRect(sx, sy, sw, sh);
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = '#86efac';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(sx, sy, sw, sh);
      ctx.setLineDash([]);
      ctx.fillStyle = '#bef264';
      ctx.font = 'bold 9px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('SECRET', sx + sw * 0.5, sy + sh * 0.5);
      ctx.restore();
    }

    // Low geometry (crates, catwalks, cruisers, railings)
    ctx.save();
    ctx.strokeStyle = 'rgba(34, 197, 94, 0.48)';
    ctx.fillStyle = 'rgba(21, 128, 61, 0.10)';
    ctx.lineWidth = 1;
    for (const w of automap.walls) {
      if (w.kind !== 'low') continue;
      const x = toX(w.minX);
      const y = toY(w.minZ);
      const rw = Math.max(1.5, (w.maxX - w.minX) * scale);
      const rh = Math.max(1.5, (w.maxZ - w.minZ) * scale);
      ctx.fillRect(x, y, rw, rh);
      ctx.strokeRect(x, y, rw, rh);
    }
    ctx.restore();

    // Full structural walls (bright phosphor green vector lines)
    ctx.save();
    ctx.strokeStyle = '#22ff66';
    ctx.fillStyle = 'rgba(34, 255, 102, 0.08)';
    ctx.lineWidth = 1.4;
    ctx.shadowColor = 'rgba(34, 255, 102, 0.55)';
    ctx.shadowBlur = 4;
    for (const w of automap.walls) {
      if (w.kind !== 'wall') continue;
      const x = toX(w.minX);
      const y = toY(w.minZ);
      const rw = Math.max(2, (w.maxX - w.minX) * scale);
      const rh = Math.max(2, (w.maxZ - w.minZ) * scale);
      ctx.fillRect(x, y, rw, rh);
      ctx.strokeRect(x, y, rw, rh);
    }
    ctx.restore();

    // Crawl-shaft shortcuts (dashed passage framing so vents/ducts read as passable gaps)
    ctx.save();
    ctx.setLineDash([3, 3]);
    ctx.strokeStyle = '#6ee7b7';
    ctx.lineWidth = 1.2;
    for (const w of automap.walls) {
      if (w.kind !== 'crawl') continue;
      const x = toX(w.minX);
      const y = toY(w.minZ);
      const rw = Math.max(2, (w.maxX - w.minX) * scale);
      const rh = Math.max(2, (w.maxZ - w.minZ) * scale);
      ctx.strokeRect(x, y, rw, rh);
    }
    ctx.restore();

    // Discovered secret doors
    ctx.save();
    ctx.strokeStyle = '#a3e635';
    ctx.fillStyle = 'rgba(163, 230, 53, 0.25)';
    ctx.lineWidth = 1.6;
    for (const w of automap.walls) {
      if (w.kind !== 'secret') continue;
      const x = toX(w.minX);
      const y = toY(w.minZ);
      const rw = Math.max(2, (w.maxX - w.minX) * scale);
      const rh = Math.max(2, (w.maxZ - w.minZ) * scale);
      ctx.fillRect(x, y, rw, rh);
      ctx.strokeRect(x, y, rw, rh);
    }
    ctx.restore();

    // Keyed Internal Doors (Blue / Red Security Doors)
    if (automap.keyDoors && automap.keyDoors.length > 0) {
      for (const kd of automap.keyDoors) {
        const dx = toX(kd.minX);
        const dy = toY(kd.minZ);
        const dw = Math.max(3, (kd.maxX - kd.minX) * scale);
        const dh = Math.max(3, (kd.maxZ - kd.minZ) * scale);
        const isRed = kd.color === 'red';
        const lockedColor = isRed ? '#ef4444' : '#38bdf8';
        const lockedFill = isRed ? 'rgba(239, 68, 68, 0.42)' : 'rgba(56, 189, 248, 0.42)';
        ctx.save();
        ctx.strokeStyle = kd.unlocked ? '#4ade80' : lockedColor;
        ctx.fillStyle = kd.unlocked ? 'rgba(74, 222, 128, 0.22)' : lockedFill;
        ctx.lineWidth = 2;
        ctx.shadowColor = kd.unlocked ? '#4ade80' : lockedColor;
        ctx.shadowBlur = 6;
        if (kd.unlocked) ctx.setLineDash([3, 2]);
        ctx.fillRect(dx, dy, dw, dh);
        ctx.strokeRect(dx, dy, dw, dh);
        ctx.setLineDash([]);
        ctx.fillStyle = kd.unlocked ? '#bbf7d0' : isRed ? '#fecaca' : '#bae6fd';
        ctx.font = 'bold 8px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText(
          kd.unlocked ? 'OPEN' : isRed ? 'RED DOOR' : 'BLUE DOOR',
          dx + dw * 0.5,
          dy - 3,
        );
        ctx.restore();
      }
    }

    // Keycard Pickups (Blue / Red Keycards)
    if (automap.keyMarkers && automap.keyMarkers.length > 0) {
      ctx.save();
      for (const km of automap.keyMarkers) {
        if (km.collected) continue;
        const kx = toX(km.x);
        const ky = toY(km.z);
        const isRed = km.color === 'red';
        const color = isRed ? '#f87171' : '#60a5fa';
        ctx.fillStyle = isRed ? 'rgba(239, 68, 68, 0.35)' : 'rgba(59, 130, 246, 0.35)';
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.6;
        ctx.shadowColor = color;
        ctx.shadowBlur = 7;
        ctx.fillRect(kx - 5, ky - 3.5, 10, 7);
        ctx.strokeRect(kx - 5, ky - 3.5, 10, 7);
        ctx.fillStyle = isRed ? '#fecaca' : '#dbeafe';
        ctx.font = 'bold 8px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText(isRed ? 'RED KEY' : 'BLUE KEY', kx, ky + 6);
      }
      ctx.restore();
    }

    // Security Door (blue or red when locked, bright lime-green open bars when unlocked)
    {
      const d = automap.door;
      const dx = toX(d.minX);
      const dy = toY(d.minZ);
      const dw = Math.max(3, (d.maxX - d.minX) * scale);
      const dh = Math.max(3, (d.maxZ - d.minZ) * scale);
      const isRed = d.keyColor === 'red';
      const lockedColor = isRed ? '#ef4444' : '#38bdf8';
      ctx.save();
      ctx.strokeStyle = d.unlocked ? '#4ade80' : lockedColor;
      ctx.fillStyle = d.unlocked
        ? 'rgba(74, 222, 128, 0.24)'
        : isRed
          ? 'rgba(239, 68, 68, 0.42)'
          : 'rgba(56, 189, 248, 0.42)';
      ctx.lineWidth = 2;
      ctx.shadowColor = d.unlocked ? '#4ade80' : lockedColor;
      ctx.shadowBlur = 6;
      if (d.unlocked) {
        ctx.setLineDash([3, 2]);
      }
      ctx.fillRect(dx, dy, dw, dh);
      ctx.strokeRect(dx, dy, dw, dh);
      ctx.setLineDash([]);
      ctx.fillStyle = d.unlocked ? '#bbf7d0' : isRed ? '#fecaca' : '#bae6fd';
      ctx.font = 'bold 9px monospace';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        d.unlocked ? 'DOOR OPEN' : isRed ? 'RED EXIT DOOR' : 'LOCKED DOOR',
        dx - 5,
        dy + dh * 0.5,
      );
      ctx.restore();
    }

    // NUKE Exit Switch marker
    {
      const ex = toX(automap.nukeSwitch.x);
      const ey = toY(automap.nukeSwitch.z);
      ctx.save();
      ctx.strokeStyle = '#fde047';
      ctx.fillStyle = 'rgba(250, 204, 21, 0.25)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(ex, ey - 5);
      ctx.lineTo(ex + 5, ey);
      ctx.lineTo(ex, ey + 5);
      ctx.lineTo(ex - 5, ey);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fef08a';
      ctx.font = 'bold 9px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText('EXIT', ex, ey + 7);
      ctx.restore();
    }

    // Elevators (cyan/amber LIFT shaft icons with up/down indicator)
    if (automap.elevators && automap.elevators.length > 0) {
      ctx.save();
      for (const el of automap.elevators) {
        const x = toX(el.minX);
        const y = toY(el.minZ);
        const w = Math.max(8, (el.maxX - el.minX) * scale);
        const h = Math.max(8, (el.maxZ - el.minZ) * scale);
        const cx = x + w * 0.5;
        const cy = y + h * 0.5;
        ctx.fillStyle = el.moving ? 'rgba(250, 204, 21, 0.28)' : 'rgba(56, 189, 248, 0.24)';
        ctx.strokeStyle = el.moving ? '#facc15' : '#38bdf8';
        ctx.lineWidth = 1.6;
        ctx.fillRect(x, y, w, h);
        ctx.strokeRect(x, y, w, h);
        ctx.fillStyle = el.moving ? '#fef08a' : '#bae6fd';
        ctx.font = 'bold 8px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('⇅LIFT', cx, cy);
      }
      ctx.restore();
    }

    // Moving Metro Express Train (live position + warning highlight)
    if (automap.train) {
      const tr = automap.train;
      const x = toX(tr.minX);
      const y = toY(tr.minZ);
      const w = Math.max(6, (tr.maxX - tr.minX) * scale);
      const h = Math.max(12, (tr.maxZ - tr.minZ) * scale);
      ctx.save();
      ctx.fillStyle = tr.warning
        ? 'rgba(239, 68, 68, 0.42)'
        : tr.moving
          ? 'rgba(251, 191, 36, 0.34)'
          : 'rgba(249, 115, 22, 0.26)';
      ctx.strokeStyle = tr.warning ? '#ef4444' : tr.moving ? '#facc15' : '#fb923c';
      ctx.lineWidth = 2;
      ctx.fillRect(x, y, w, h);
      ctx.strokeRect(x, y, w, h);
      ctx.fillStyle = tr.warning ? '#fecaca' : '#fed7aa';
      ctx.font = 'bold 8px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('METRO', x + w * 0.5, y + h * 0.5);
      ctx.restore();
    }

    // Scanned Hostiles (when Security Camera Radar is active)
    if (automap.enemies && automap.enemies.length > 0) {
      ctx.save();
      for (const en of automap.enemies) {
        const mx = toX(en.x);
        const my = toY(en.z);
        if (en.type === 'boss') {
          ctx.fillStyle = '#ef4444';
          ctx.strokeStyle = '#fde047';
          ctx.lineWidth = 1.6;
          ctx.shadowColor = '#ef4444';
          ctx.shadowBlur = 8;
          ctx.beginPath();
          ctx.moveTo(mx, my - 6.5);
          ctx.lineTo(mx + 6.5, my);
          ctx.lineTo(mx, my + 6.5);
          ctx.lineTo(mx - 6.5, my);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#fef08a';
          ctx.font = 'bold 8px monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'bottom';
          ctx.fillText('BOSS', mx, my - 8);
          continue;
        }
        const color =
          en.type === 'commander'
            ? '#d946ef'
            : en.type === 'octabrain'
              ? '#e879f9'
              : en.type === 'enforcer'
                ? '#fbbf24'
                : en.type === 'sentry'
                  ? '#f43f5e'
                  : en.type === 'pigcop'
                    ? '#f87171'
                    : '#fb923c';
        const rad = en.type === 'commander' ? 4.6 : en.type === 'sentry' ? 3.1 : 4.0;
        ctx.fillStyle = color;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1;
        ctx.shadowColor = color;
        ctx.shadowBlur = 5;
        ctx.beginPath();
        ctx.arc(mx, my, rad, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    // Player Directional Arrow & View Cone
    {
      const px = toX(automap.playerX);
      const py = toY(automap.playerZ);
      const fx = -Math.sin(automap.playerYaw);
      const fy = -Math.cos(automap.playerYaw);
      const rx = Math.cos(automap.playerYaw);
      const ry = -Math.sin(automap.playerYaw);

      ctx.save();
      // View cone
      const coneLen = 28;
      const coneSpread = 16;
      ctx.fillStyle = 'rgba(74, 222, 128, 0.16)';
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px + fx * coneLen - rx * coneSpread, py + fy * coneLen - ry * coneSpread);
      ctx.lineTo(px + fx * coneLen + rx * coneSpread, py + fy * coneLen + ry * coneSpread);
      ctx.closePath();
      ctx.fill();

      // Vector player arrow
      const tipX = px + fx * 9.5;
      const tipY = py + fy * 9.5;
      const leftX = px - fx * 6 + rx * 6;
      const leftY = py - fy * 6 + ry * 6;
      const tailX = px - fx * 2.8;
      const tailY = py - fy * 2.8;
      const rightX = px - fx * 6 - rx * 6;
      const rightY = py - fy * 6 - ry * 6;

      ctx.fillStyle = '#4ade80';
      ctx.strokeStyle = '#ecfccb';
      ctx.lineWidth = 1.8;
      ctx.shadowColor = '#4ade80';
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.moveTo(tipX, tipY);
      ctx.lineTo(leftX, leftY);
      ctx.lineTo(tailX, tailY);
      ctx.lineTo(rightX, rightY);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }, [automap]);

  return (
    <div className="pointer-events-none fixed inset-x-0 top-16 bottom-[82px] z-20 flex items-center justify-center px-4">
      <div
        className="w-[min(90vw,700px)] h-[min(64vh,460px)] border-2 border-[#22ff66]/80 flex flex-col"
        style={{
          backgroundColor: 'rgba(2, 10, 5, 0.90)',
          boxShadow: '0 0 28px rgba(34, 255, 102, 0.22), inset 0 0 18px rgba(34, 255, 102, 0.10)',
        }}
      >
        <div className="px-3 py-1.5 border-b border-[#22ff66]/40 flex items-center justify-between gap-3 text-[11px] font-mono-hud font-bold uppercase tracking-wider text-[#4ade80]">
          <span>
            AUTOMAP · E1L{sectorIndex}: {sectorTitle}
          </span>
          <span className="text-[#86efac]">
            {automap.enemyScanRemaining && automap.enemyScanRemaining > 0
              ? `RADAR ${automap.enemyScanRemaining}s · `
              : ''}
            SECRETS {secretsFound}/{secretsTotal} · {isMultiplayer ? '[M]' : '[TAB]'} CLOSE
          </span>
        </div>

        <div className="relative flex-1 min-h-0">
          <canvas ref={canvasRef} className="w-full h-full block" />
        </div>

        <div className="px-3 py-1 border-t border-[#22ff66]/30 flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono-hud uppercase tracking-wider text-[#86efac]/85">
          <div className="flex flex-wrap items-center gap-3">
            <span className="flex items-center gap-1">
              <span className="inline-block w-2.5 h-2.5 border border-[#22ff66]" /> WALL
            </span>
            <span className="flex items-center gap-1">
              <span className="inline-block w-2.5 h-2.5 border border-dashed border-[#6ee7b7]" /> DUCT
            </span>
            <span className="flex items-center gap-1">
              <span className="inline-block w-2.5 h-2.5 bg-[#38bdf8]/60 border border-[#38bdf8]" /> DOOR
            </span>
            {((automap.keyDoors && automap.keyDoors.some((kd) => kd.color === 'red')) ||
              automap.door.keyColor === 'red' ||
              automap.hasRedKey) && (
              <span className="flex items-center gap-1 text-[#fca5a5]">
                <span className="inline-block w-2.5 h-2.5 bg-[#ef4444]/60 border border-[#ef4444]" /> RED DOOR
              </span>
            )}
            <span className="flex items-center gap-1">
              <span className="inline-block w-2.5 h-2.5 bg-[#4ade80]/30 border border-dashed border-[#86efac]" /> SECRET
            </span>
            <span className="flex items-center gap-1 text-[#7dd3fc]">
              <span className="inline-block w-2.5 h-2.5 bg-[#38bdf8]/25 border border-[#38bdf8]" /> LIFT
            </span>
            {automap.waterZones && automap.waterZones.length > 0 && (
              <span className="flex items-center gap-1 text-[#38bdf8]">
                <span className="inline-block w-2.5 h-2.5 bg-[#0ea5e9]/30 border border-[#38bdf8]" /> WATER
              </span>
            )}
            {automap.train && (
              <span className="flex items-center gap-1 text-[#fdba74]">
                <span className="inline-block w-2.5 h-2.5 bg-[#fb923c]/30 border border-[#fb923c]" /> METRO
              </span>
            )}
            {automap.enemies && automap.enemies.length > 0 && (
              <span className="flex items-center gap-1 text-[#fca5a5]">
                <span className="inline-block w-2 h-2 rounded-full bg-[#f87171]" /> HOSTILE
              </span>
            )}
          </div>
          <div className="flex items-center gap-2.5">
            {automap.hasBlueKey && (
              <span className="text-[#60a5fa] font-bold">■ BLUE KEY</span>
            )}
            {automap.hasRedKey && (
              <span className="text-[#f87171] font-bold">■ RED KEY</span>
            )}
            <span className="text-[#fde047]">◆ EXIT</span>
          </div>
        </div>
      </div>
    </div>
  );
};
