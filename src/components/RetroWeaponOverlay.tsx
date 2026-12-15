import React, { useEffect, useImperativeHandle, useRef } from 'react';
import { GamePhase, WeaponId } from '../game/types';

export interface WeaponOverlayState {
  phase: GamePhase;
  weapon: WeaponId;
  swayX: number;
  swayY: number;
  headBobX: number;
  headBobY: number;
  bobTilt: number;
  bobZoom: number;
  recoil: number;
  muzzleFlash: number;
  shotgunPump: number;
  chaingunSpin: number;
  pipeArmed: boolean;
  detonatorPress: number;
  devastatorRecoilL: number;
  devastatorRecoilR: number;
  bootKick: number;
  swapOffset: number;
  time: number;
}

export interface RetroWeaponOverlayHandle {
  update: (state: WeaponOverlayState) => void;
}

// 320x180 authentic 1996 VGA Build-Engine virtual canvas (scales crisply with pixelated rendering)
const VW = 320;
const VH = 180;

function px(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function poly(
  ctx: CanvasRenderingContext2D,
  pts: Array<[number, number]>,
  fill: string,
  stroke?: string,
): void {
  ctx.beginPath();
  ctx.moveTo(Math.round(pts[0][0]), Math.round(pts[0][1]));
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(Math.round(pts[i][0]), Math.round(pts[i][1]));
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

function drawMuzzleStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  seed: number,
  outerColor = '#ea580c',
  midColor = '#facc15',
  coreColor = '#fefce8',
): void {
  const spikes = 9;
  const ptsOuter: Array<[number, number]> = [];
  const ptsMid: Array<[number, number]> = [];
  for (let i = 0; i < spikes * 2; i++) {
    const ang = (i / (spikes * 2)) * Math.PI * 2 + seed * 1.7;
    const jitter = 0.78 + Math.abs(Math.sin(seed * 13.7 + i * 2.3)) * 0.44;
    const r = i % 2 === 0 ? radius * jitter : radius * 0.36;
    ptsOuter.push([cx + Math.cos(ang) * r, cy + Math.sin(ang) * r]);
    ptsMid.push([cx + Math.cos(ang) * r * 0.68, cy + Math.sin(ang) * r * 0.68]);
  }
  poly(ctx, ptsOuter, outerColor);
  poly(ctx, ptsMid, midColor);
  px(ctx, cx - radius * 0.24, cy - radius * 0.24, radius * 0.48, radius * 0.48, coreColor);
}

function drawGlovedHand(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  lit: boolean,
  mirror = false,
): void {
  const s = mirror ? -1 : 1;
  const skinBase = lit ? '#e5aa7a' : '#c68655';
  const skinDark = lit ? '#b87648' : '#8f5732';
  const skinHi = lit ? '#f7cfa5' : '#dfa172';
  const gloveBase = lit ? '#3a3a42' : '#222228';
  const gloveHi = lit ? '#595964' : '#3b3b44';

  // Muscular tanned forearm extending off bottom
  poly(
    ctx,
    [
      [x - 8 * s, y + 6],
      [x + 16 * s, y + 10],
      [x + 28 * s, y + 54],
      [x - 6 * s, y + 54],
    ],
    skinBase,
    '#141010',
  );
  poly(
    ctx,
    [
      [x - 6 * s, y + 10],
      [x + 4 * s, y + 12],
      [x + 8 * s, y + 52],
      [x - 4 * s, y + 52],
    ],
    skinDark,
  );
  px(ctx, x + (mirror ? -10 : 6), y + 16, 4, 24, skinHi);

  // Black tactical fingerless glove cuff & palm
  poly(
    ctx,
    [
      [x - 10 * s, y - 4],
      [x + 14 * s, y - 2],
      [x + 16 * s, y + 14],
      [x - 10 * s, y + 12],
    ],
    gloveBase,
    '#0d0d10',
  );
  px(ctx, x - (mirror ? 10 : 8), y - 2, 18, 3, gloveHi);
  // Exposed fingertips gripping
  px(ctx, x - (mirror ? 8 : 6), y - 8, 5, 5, skinBase);
  px(ctx, x - (mirror ? 2 : 0), y - 9, 5, 6, skinHi);
  px(ctx, x + (mirror ? -14 : 6), y - 7, 5, 5, skinBase);
  // Metal knuckle studs
  px(ctx, x - (mirror ? 7 : 5), y - 2, 2, 2, '#9ca3af');
  px(ctx, x - (mirror ? 1 : -1), y - 2, 2, 2, '#9ca3af');
  px(ctx, x + (mirror ? -13 : 5), y - 1, 2, 2, '#9ca3af');
}

function drawPistol(ctx: CanvasRenderingContext2D, ox: number, oy: number, s: WeaponOverlayState): void {
  const lit = s.muzzleFlash > 0.01;
  const kickY = s.recoil * 16;
  const kickX = s.recoil * 6;
  const x = 186 + ox + kickX;
  const y = 114 + oy + kickY;

  if (lit) {
    drawMuzzleStar(ctx, x - 14, y - 38, 22 + s.muzzleFlash * 10, s.time * 40);
    // Ejecting brass casing
    px(ctx, x + 16 + s.recoil * 26, y - 22 - s.recoil * 12, 5, 2, '#facc15');
    px(ctx, x + 17 + s.recoil * 26, y - 22 - s.recoil * 12, 2, 1, '#fef9c3');
  }

  // M1911 Pistol body (classic Duke angled perspective)
  const slideShift = s.recoil * 8;
  // Barrel & recoil spring under-lug
  poly(
    ctx,
    [
      [x - 16, y - 34],
      [x - 4, y - 36],
      [x + 6, y - 8],
      [x - 10, y - 6],
    ],
    lit ? '#52525b' : '#27272f',
    '#0b0b0e',
  );
  // Heavy gunmetal slide with metallic highlight
  poly(
    ctx,
    [
      [x - 18 + slideShift * 0.4, y - 34 + slideShift],
      [x - 4 + slideShift * 0.4, y - 37 + slideShift],
      [x + 12 + slideShift * 0.4, y + 6 + slideShift],
      [x - 8 + slideShift * 0.4, y + 10 + slideShift],
    ],
    lit ? '#71717a' : '#3f3f4a',
    '#09090b',
  );
  // Bright brushed-steel top ridge
  poly(
    ctx,
    [
      [x - 14 + slideShift * 0.4, y - 33 + slideShift],
      [x - 8 + slideShift * 0.4, y - 34 + slideShift],
      [x + 5 + slideShift * 0.4, y + 4 + slideShift],
      [x - 2 + slideShift * 0.4, y + 6 + slideShift],
    ],
    lit ? '#e4e4e7' : '#9ca3af',
  );
  // Rear iron sights
  px(ctx, x - 3 + slideShift * 0.4, y + 2 + slideShift, 3, 4, '#18181b');
  px(ctx, x + 5 + slideShift * 0.4, y + 1 + slideShift, 3, 4, '#18181b');
  px(ctx, x - 2 + slideShift * 0.4, y + 3 + slideShift, 1, 1, '#fef08a');
  px(ctx, x + 6 + slideShift * 0.4, y + 2 + slideShift, 1, 1, '#fef08a');
  // Slide serrations
  for (let i = 0; i < 4; i++) {
    px(ctx, x - 7 + i * 2, y - 6 + i * 2 + slideShift, 1, 7, '#18181b');
  }
  // Ejection port dark cutout
  px(ctx, x - 3, y - 16 + slideShift * 0.6, 7, 6, '#09090b');

  // Duke's gloved firing hand gripping M1911
  drawGlovedHand(ctx, x + 6, y + 14, lit, false);
}

function drawShotgun(ctx: CanvasRenderingContext2D, ox: number, oy: number, s: WeaponOverlayState): void {
  const lit = s.muzzleFlash > 0.01;
  const pump = s.shotgunPump; // 0..1 when pumping
  const isPumping = pump > 0.02;

  if (isPumping) {
    // ICONIC DUKE 3D DIAGONAL PUMP-ACTION RELOAD POSE!
    const tilt = Math.sin(pump * Math.PI);
    const rack = Math.sin(pump * Math.PI * 2) * 0.5 + 0.5;
    const x = 160 + ox - tilt * 14;
    const y = 122 + oy - tilt * 12;

    // Ejecting spinning red 12-gauge shell arcing right
    const shellX = x + 22 + pump * 62;
    const shellY = y - 24 - Math.sin(pump * Math.PI) * 28 + pump * 16;
    px(ctx, shellX, shellY, 8, 4, '#dc2626');
    px(ctx, shellX, shellY, 3, 4, '#eab308');
    px(ctx, shellX + 3, shellY + 1, 4, 1, '#f87171');

    // Angled riot shotgun receiver & heat-shield barrel
    poly(
      ctx,
      [
        [x - 36, y - 42],
        [x - 20, y - 46],
        [x + 36, y + 36],
        [x + 12, y + 44],
      ],
      '#32323c',
      '#09090b',
    );
    // Steel specular barrel edge
    poly(
      ctx,
      [
        [x - 31, y - 41],
        [x - 24, y - 43],
        [x + 24, y + 32],
        [x + 18, y + 34],
      ],
      '#94a3b8',
    );
    // Heat-shield cooling holes
    for (let i = 0; i < 6; i++) {
      px(ctx, x - 26 + i * 7, y - 32 + i * 10, 3, 3, '#0b0b0e');
    }
    // Red shell visible inside ejection port
    px(ctx, x + 2, y + 2, 11, 7, '#09090b');
    px(ctx, x + 4, y + 4, 6, 3, '#ef4444');

    // Moving pump forend + Duke's left gloved hand racking it!
    const slideOff = rack * 16;
    const pxPos = x - 14 + slideOff * 0.65;
    const pyPos = y - 14 + slideOff * 0.9;
    poly(
      ctx,
      [
        [pxPos - 10, pyPos - 8],
        [pxPos + 10, pyPos - 12],
        [pxPos + 20, pyPos + 8],
        [pxPos - 2, pyPos + 12],
      ],
      '#1e1e24',
      '#09090b',
    );
    drawGlovedHand(ctx, pxPos - 4, pyPos + 10, false, true);
    drawGlovedHand(ctx, x + 24, y + 34, false, false);
    return;
  }

  // Standard aimed 1996 Duke 3D Riot Shotgun stance
  const kickY = s.recoil * 20;
  const x = 166 + ox;
  const y = 114 + oy + kickY;

  if (lit) {
    drawMuzzleStar(ctx, x - 6, y - 48, 30 + s.muzzleFlash * 12, s.time * 52);
  }

  // Under-barrel magazine tube
  poly(
    ctx,
    [
      [x - 14, y - 34],
      [x + 4, y - 34],
      [x + 10, y + 24],
      [x - 18, y + 24],
    ],
    lit ? '#4b5563' : '#25252d',
    '#09090b',
  );
  // Main wide 12-gauge barrel + perforated heat shield
  poly(
    ctx,
    [
      [x - 16, y - 44],
      [x + 6, y - 44],
      [x + 18, y + 46],
      [x - 22, y + 46],
    ],
    lit ? '#64748b' : '#3b3c46',
    '#09090b',
  );
  // Central bright steel highlight strip
  poly(
    ctx,
    [
      [x - 9, y - 43],
      [x - 1, y - 43],
      [x + 3, y + 44],
      [x - 11, y + 44],
    ],
    lit ? '#e2e8f0' : '#8b95a5',
  );
  // Front brass bead sight
  px(ctx, x - 7, y - 47, 4, 3, '#facc15');
  px(ctx, x - 6, y - 47, 2, 1, '#fef9c3');

  // Perforated heat-shield vent slots
  for (let row = 0; row < 5; row++) {
    const ry = y - 34 + row * 8;
    const spread = 5 + row * 0.8;
    px(ctx, x - 5 - spread, ry, 3, 4, '#0f1014');
    px(ctx, x - 4 + spread, ry, 3, 4, '#0f1014');
  }

  // Ribbed black polymer fore-end grip
  poly(
    ctx,
    [
      [x - 22, y + 4],
      [x + 14, y + 4],
      [x + 20, y + 36],
      [x - 26, y + 36],
    ],
    lit ? '#33333c' : '#1b1b22',
    '#09090b',
  );
  for (let i = 0; i < 5; i++) {
    px(ctx, x - 20, y + 8 + i * 5, 34, 2, lit ? '#52525e' : '#2e2e38');
  }

  // Wide heavy steel receiver base
  poly(
    ctx,
    [
      [x - 20, y + 34],
      [x + 24, y + 34],
      [x + 34, y + 72],
      [x - 26, y + 72],
    ],
    lit ? '#52525b' : '#2d2e36',
    '#09090b',
  );
  // Subtle wood/dark stock peek + right hand
  drawGlovedHand(ctx, x + 20, y + 42, lit, false);
}

function drawChaingun(ctx: CanvasRenderingContext2D, ox: number, oy: number, s: WeaponOverlayState): void {
  const lit = s.muzzleFlash > 0.01;
  const vibX = lit ? (Math.sin(s.time * 95) * 2.5) : 0;
  const vibY = s.recoil * 12 + (lit ? Math.abs(Math.cos(s.time * 88)) * 3 : 0);
  const x = 160 + ox + vibX;
  const y = 114 + oy + vibY;

  // Triple-barrel Ripper alternating muzzle blasts!
  if (lit) {
    const barrelPhase = Math.floor(s.time * 42) % 3;
    const fx = barrelPhase === 0 ? x - 14 : barrelPhase === 1 ? x + 14 : x;
    const fy = barrelPhase === 2 ? y - 48 : y - 42;
    drawMuzzleStar(ctx, fx, fy, 26 + s.muzzleFlash * 10, s.time * 60);
    // Secondary hot spark
    drawMuzzleStar(ctx, x + (barrelPhase === 0 ? 12 : -12), y - 40, 14, s.time * 90 + 2);
  }

  // Brass ammo belt feeding in from bottom-left
  const beltShift = Math.floor(s.chaingunSpin * 4) % 6;
  for (let i = 0; i < 6; i++) {
    const bx = x - 56 + i * 7 + beltShift;
    const by = y + 38 - i * 3;
    px(ctx, bx, by, 5, 11, '#ca8a04');
    px(ctx, bx + 1, by, 2, 11, '#fde047');
    px(ctx, bx, by - 3, 5, 4, '#b45309');
    px(ctx, bx - 1, by + 4, 7, 2, '#1f2937');
  }

  // 3 Iconic Ripper Barrels (Left, Center, Right with reciprocating piston offset!)
  const spin = s.chaingunSpin;
  const offsets = [
    { dx: -16, dy: Math.sin(spin) * 4 },
    { dx: 0, dy: Math.sin(spin + 2.1) * 4 - 4 },
    { dx: 16, dy: Math.sin(spin + 4.2) * 4 },
  ];
  for (const b of offsets) {
    const bx = x + b.dx;
    const by = y - 42 + b.dy;
    // Barrel tube
    px(ctx, bx - 5, by, 10, 56, lit ? '#52525e' : '#32343e');
    px(ctx, bx - 3, by, 4, 56, lit ? '#cbd5e1' : '#7c8594');
    px(ctx, bx + 3, by, 2, 56, '#18181f');
    // Dark bore muzzle ring
    px(ctx, bx - 4, by - 2, 8, 4, '#09090b');
    px(ctx, bx - 2, by - 1, 4, 2, lit ? '#fde047' : '#27272a');
    // Cooling ribs
    for (let r = 0; r < 4; r++) {
      px(ctx, bx - 6, by + 8 + r * 9, 12, 2, '#18181f');
    }
  }

  // Heavy perforated barrel clamp & crossbar
  px(ctx, x - 25, y - 18, 50, 11, lit ? '#64748b' : '#3f424e');
  px(ctx, x - 24, y - 17, 48, 3, lit ? '#e2e8f0' : '#94a3b8');
  px(ctx, x - 25, y - 7, 50, 2, '#09090b');

  // Chunky industrial Chaingun receiver housing
  poly(
    ctx,
    [
      [x - 38, y + 8],
      [x + 38, y + 8],
      [x + 48, y + 70],
      [x - 48, y + 70],
    ],
    lit ? '#475569' : '#2a2d36',
    '#09090b',
  );
  // Metallic bevel panel & warning bolts
  px(ctx, x - 30, y + 12, 60, 4, lit ? '#cbd5e1' : '#64748b');
  px(ctx, x - 22, y + 20, 44, 22, '#181920');
  // Red rotary heat gauge indicator
  const heatW = Math.min(36, 8 + Math.round(Math.min(1, s.chaingunSpin * 0.05) * 28));
  px(ctx, x - 18, y + 26, 36, 6, '#09090b');
  px(ctx, x - 18, y + 26, heatW, 6, lit ? '#facc15' : '#ef4444');
  // Rivets
  px(ctx, x - 32, y + 22, 3, 3, '#94a3b8');
  px(ctx, x + 29, y + 22, 3, 3, '#94a3b8');
  px(ctx, x - 34, y + 40, 3, 3, '#94a3b8');
  px(ctx, x + 31, y + 40, 3, 3, '#94a3b8');
}

function drawRPG(ctx: CanvasRenderingContext2D, ox: number, oy: number, s: WeaponOverlayState): void {
  const lit = s.muzzleFlash > 0.01;
  const kickY = s.recoil * 26;
  const kickX = s.recoil * 14;
  const x = 216 + ox + kickX;
  const y = 114 + oy + kickY;

  if (lit) {
    drawMuzzleStar(ctx, x - 32, y - 34, 42 + s.muzzleFlash * 14, s.time * 48, '#dc2626', '#f97316', '#fef9c3');
  }

  // Heavy military olive-drab & gunmetal square rocket tube (iconic Duke 3D RPG)
  poly(
    ctx,
    [
      [x - 44, y - 40],
      [x + 6, y - 48],
      [x + 74, y + 66],
      [x - 10, y + 72],
    ],
    lit ? '#576340' : '#3b442b',
    '#09090b',
  );
  // Top highlight face
  poly(
    ctx,
    [
      [x - 42, y - 39],
      [x + 4, y - 46],
      [x + 28, y - 4],
      [x - 22, y + 6],
    ],
    lit ? '#7a8a59' : '#53603c',
  );
  // Thick gunmetal muzzle collar
  poly(
    ctx,
    [
      [x - 48, y - 42],
      [x + 8, y - 50],
      [x + 14, y - 30],
      [x - 42, y - 22],
    ],
    lit ? '#64748b' : '#33363f',
    '#09090b',
  );
  // Dark bore & red warhead tip visible inside when ready
  poly(
    ctx,
    [
      [x - 40, y - 38],
      [x + 2, y - 44],
      [x + 6, y - 32],
      [x - 36, y - 26],
    ],
    '#0b0c10',
  );
  if (!lit && s.recoil < 0.3) {
    poly(
      ctx,
      [
        [x - 28, y - 38],
        [x - 10, y - 40],
        [x - 6, y - 31],
        [x - 24, y - 29],
      ],
      '#dc2626',
    );
    px(ctx, x - 20, y - 37, 5, 3, '#f87171');
  }

  // Flip-up iron sight bracket on left edge
  px(ctx, x - 46, y - 56, 4, 18, '#27272f');
  px(ctx, x - 44, y - 56, 12, 3, '#94a3b8');
  px(ctx, x - 40, y - 53, 2, 7, '#ef4444');

  // Yellow-black hazard stencil band on tube side
  poly(
    ctx,
    [
      [x - 16, y + 10],
      [x + 34, y + 2],
      [x + 40, y + 14],
      [x - 10, y + 22],
    ],
    '#eab308',
    '#09090b',
  );
  for (let i = 0; i < 4; i++) {
    px(ctx, x - 8 + i * 11, y + 10 - i * 1.5, 5, 9, '#111116');
  }
  // Red stencil marking
  px(ctx, x + 2, y + 32, 24, 5, '#b91c1c');
}

function drawPipeBomb(ctx: CanvasRenderingContext2D, ox: number, oy: number, s: WeaponOverlayState): void {
  const x = 192 + ox;
  const y = 114 + oy + s.recoil * 16;

  if (s.pipeArmed) {
    // ICONIC DUKE 3D REMOTE DETONATOR CLACKER!
    const press = s.detonatorPress * 7;

    // Extending telescopic chrome antenna
    px(ctx, x + 10, y - 58, 3, 46, '#94a3b8');
    px(ctx, x + 11, y - 58, 1, 46, '#f8fafc');
    px(ctx, x + 9, y - 61, 5, 4, '#ef4444');

    // Boxy gray-steel detonator body
    poly(
      ctx,
      [
        [x - 24, y - 16],
        [x + 22, y - 16],
        [x + 26, y + 48],
        [x - 28, y + 48],
      ],
      '#475569',
      '#09090b',
    );
    px(ctx, x - 22, y - 14, 42, 4, '#cbd5e1');
    // Yellow hazard faceplate
    px(ctx, x - 18, y - 6, 34, 34, '#eab308');
    px(ctx, x - 18, y - 6, 34, 3, '#fef08a');
    px(ctx, x - 18, y + 25, 34, 3, '#a16207');
    // Recessed button well + blinking armed LED
    px(ctx, x - 12, y + 2, 22, 18, '#18181b');
    const blink = Math.sin(s.time * 16) > 0;
    px(ctx, x + 6, y - 3, 5, 4, blink ? '#ef4444' : '#7f1d1d');
    if (blink) px(ctx, x + 7, y - 2, 2, 2, '#fecaca');

    // Red plunger button on top of clacker
    px(ctx, x - 10, y - 26 + press, 16, 10 - press * 0.4, '#dc2626');
    px(ctx, x - 9, y - 26 + press, 14, 3, '#f87171');

    // Duke's gloved thumb & hand pressing the clacker
    drawGlovedHand(ctx, x - 14, y + 24, false, true);
    // Thumb hovering / pressing red button
    poly(
      ctx,
      [
        [x - 26, y - 8 + press],
        [x - 4, y - 22 + press],
        [x + 2, y - 12 + press],
        [x - 18, y + 4 + press],
      ],
      '#c68655',
      '#141010',
    );
    return;
  }

  // Chunky Pipe Bomb held diagonally in Duke's gloved hand!
  const throwDip = s.recoil * 18;
  // Iron pipe cylinder
  poly(
    ctx,
    [
      [x - 26, y - 30 + throwDip],
      [x + 12, y - 40 + throwDip],
      [x + 24, y + 18 + throwDip],
      [x - 14, y + 28 + throwDip],
    ],
    '#3f424e',
    '#09090b',
  );
  // Metallic specular ridge
  poly(
    ctx,
    [
      [x - 14, y - 30 + throwDip],
      [x - 2, y - 33 + throwDip],
      [x + 10, y + 20 + throwDip],
      [x - 2, y + 23 + throwDip],
    ],
    '#94a3b8',
  );
  // Heavy threaded red end caps
  poly(
    ctx,
    [
      [x - 30, y - 32 + throwDip],
      [x + 14, y - 44 + throwDip],
      [x + 18, y - 28 + throwDip],
      [x - 26, y - 16 + throwDip],
    ],
    '#b91c1c',
    '#09090b',
  );
  poly(
    ctx,
    [
      [x - 18, y + 14 + throwDip],
      [x + 26, y + 2 + throwDip],
      [x + 30, y + 18 + throwDip],
      [x - 14, y + 30 + throwDip],
    ],
    '#991b1b',
    '#09090b',
  );
  // Yellow explosive tape & blinking timer LED
  poly(
    ctx,
    [
      [x - 20, y - 10 + throwDip],
      [x + 18, y - 20 + throwDip],
      [x + 20, y - 8 + throwDip],
      [x - 18, y + 2 + throwDip],
    ],
    '#eab308',
  );
  const blink = Math.sin(s.time * 12) > 0;
  px(ctx, x - 4, y - 14 + throwDip, 7, 7, '#111116');
  px(ctx, x - 2, y - 12 + throwDip, 3, 3, blink ? '#ef4444' : '#7f1d1d');

  drawGlovedHand(ctx, x + 2, y + 22 + throwDip, false, false);
}

function drawFreezer(ctx: CanvasRenderingContext2D, ox: number, oy: number, s: WeaponOverlayState): void {
  const lit = s.muzzleFlash > 0.01;
  const x = 190 + ox;
  const y = 114 + oy + s.recoil * 14;
  const pulse = 0.55 + Math.sin(s.time * 9) * 0.45;

  if (lit) {
    drawMuzzleStar(ctx, x - 20, y - 46, 28 + s.muzzleFlash * 10, s.time * 55, '#0284c7', '#38bdf8', '#f0f9ff');
  }

  // Alien purple & brushed-steel Freezethrower chassis
  poly(
    ctx,
    [
      [x - 28, y - 38],
      [x + 14, y - 42],
      [x + 42, y + 66],
      [x - 24, y + 66],
    ],
    lit ? '#7e22ce' : '#581c87',
    '#09090b',
  );
  // Metallic silver side rails
  poly(
    ctx,
    [
      [x - 32, y - 32],
      [x - 20, y - 34],
      [x - 12, y + 58],
      [x - 28, y + 58],
    ],
    lit ? '#e2e8f0' : '#94a3b8',
    '#09090b',
  );
  poly(
    ctx,
    [
      [x + 8, y - 36],
      [x + 20, y - 36],
      [x + 44, y + 58],
      [x + 28, y + 58],
    ],
    lit ? '#cbd5e1' : '#64748b',
    '#09090b',
  );

  // Glowing cyan cryo crystal core & twin brass rings
  const coreColor = lit ? '#e0f2fe' : pulse > 0.65 ? '#38bdf8' : '#0284c7';
  px(ctx, x - 16, y - 24, 24, 34, '#082f49');
  px(ctx, x - 13, y - 20, 18, 26, coreColor);
  px(ctx, x - 9, y - 18, 6, 22, '#e0f2fe');
  // Animated frosty bands
  const bandOff = Math.floor(s.time * 24) % 8;
  for (let i = 0; i < 4; i++) {
    px(ctx, x - 17, y - 22 + ((i * 8 + bandOff) % 30), 26, 2, '#facc15');
  }
  // Twin cryo emitter prongs
  px(ctx, x - 26, y - 50, 7, 16, '#cbd5e1');
  px(ctx, x + 4, y - 50, 7, 16, '#cbd5e1');
  px(ctx, x - 19, y - 46, 23, 3, lit ? '#ffffff' : '#7dd3fc');
}

function drawDevastatorPod(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  mirror: boolean,
  recoil: number,
  flashing: boolean,
  time: number,
): void {
  const s = mirror ? -1 : 1;
  const rx = x + s * recoil * 12;
  const ry = y + recoil * 22;

  if (flashing) {
    drawMuzzleStar(ctx, rx - s * 10, ry - 42, 24, time * 72 + (mirror ? 3 : 0));
  }

  // Chunky iconic Duke 3D yellow & gunmetal micro-rocket launcher pod
  poly(
    ctx,
    [
      [rx - 30 * s, ry - 34],
      [rx + 26 * s, ry - 30],
      [rx + 42 * s, ry + 62],
      [rx - 22 * s, ry + 62],
    ],
    flashing ? '#eab308' : '#ca8a04',
    '#09090b',
  );
  // Top bright highlight
  poly(
    ctx,
    [
      [rx - 26 * s, ry - 32],
      [rx + 22 * s, ry - 28],
      [rx + 24 * s, ry - 18],
      [rx - 24 * s, ry - 22],
    ],
    '#fde047',
  );
  // Dark gunmetal face & 4x2 micro-rocket launch tubes
  poly(
    ctx,
    [
      [rx - 26 * s, ry - 20],
      [rx + 18 * s, ry - 16],
      [rx + 24 * s, ry + 18],
      [rx - 22 * s, ry + 14],
    ],
    '#1e2028',
    '#09090b',
  );
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 3; col++) {
      const tx = rx + (-18 + col * 12) * s - (mirror ? 7 : 0);
      const ty = ry - 14 + row * 13;
      px(ctx, tx, ty, 8, 8, '#09090b');
      px(ctx, tx + 2, ty + 2, 4, 4, flashing && col === 1 ? '#fef08a' : '#dc2626');
    }
  }
  // Black hazard stripes along base
  for (let i = 0; i < 4; i++) {
    px(ctx, rx - 18 + i * 11, ry + 26, 5, 16, '#18181b');
  }
}

function drawDevastator(ctx: CanvasRenderingContext2D, ox: number, oy: number, s: WeaponOverlayState): void {
  const flashL = s.muzzleFlash > 0.01 && s.devastatorRecoilL >= s.devastatorRecoilR;
  const flashR = s.muzzleFlash > 0.01 && s.devastatorRecoilR > s.devastatorRecoilL;
  drawDevastatorPod(ctx, 64 + ox * 0.85, 118 + oy, true, s.devastatorRecoilL * 5, flashL, s.time);
  drawDevastatorPod(ctx, 256 + ox * 0.85, 118 + oy, false, s.devastatorRecoilR * 5, flashR, s.time);
}

function drawMightyBoot(ctx: CanvasRenderingContext2D, kick: number): void {
  if (kick <= 0.01) return;
  const thrust = Math.sin(kick * Math.PI);
  const bx = 78 + thrust * 56;
  const by = 186 - thrust * 88;

  // Blue denim jeans leg
  poly(
    ctx,
    [
      [bx - 42, by + 26],
      [bx + 4, by + 10],
      [bx - 16, by + 94],
      [bx - 76, by + 94],
    ],
    '#1d4ed8',
    '#09090b',
  );
  poly(
    ctx,
    [
      [bx - 28, by + 22],
      [bx - 10, by + 16],
      [bx - 28, by + 92],
      [bx - 48, by + 92],
    ],
    '#3b82f6',
  );

  // Massive heavy black combat boot sole facing forward!
  poly(
    ctx,
    [
      [bx - 28, by - 26],
      [bx + 26, by - 22],
      [bx + 22, by + 32],
      [bx - 34, by + 26],
    ],
    '#18181f',
    '#09090b',
  );
  // Steel-toe shine & lugged tread bars
  px(ctx, bx - 22, by - 22, 42, 6, '#52525b');
  px(ctx, bx - 16, by - 21, 24, 3, '#a1a1aa');
  for (let i = 0; i < 4; i++) {
    px(ctx, bx - 24, by - 10 + i * 9, 42, 4, '#27272f');
    px(ctx, bx - 22, by - 9 + i * 9, 38, 1, '#3f3f46');
  }
}

export const RetroWeaponOverlay = React.forwardRef<RetroWeaponOverlayHandle>(function RetroWeaponOverlay(
  _props,
  ref,
) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const lastHiddenRef = useRef(true);

  useImperativeHandle(ref, () => ({
    update(s: WeaponOverlayState) {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      if (s.phase !== 'playing') {
        if (!lastHiddenRef.current) {
          ctx.clearRect(0, 0, VW, VH);
          lastHiddenRef.current = true;
        }
        return;
      }

      lastHiddenRef.current = false;
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, VW, VH);

      // Map engine 3D sway + physics-synced 90s head-bob into crisp pixel-space motion
      const ox = s.swayX * 195 + s.headBobX * 175;
      // Clamp upward lift slightly so weapon forearms stay firmly anchored behind the status bar
      const rawOy = -s.swayY * 180 - s.headBobY * 165 + s.swapOffset * 95;
      const oy = Math.max(-14, rawOy);

      // Apply subtle stride tilt & forward/back stride pump anchored below the bottom HUD edge
      ctx.save();
      const pivotX = VW * 0.5;
      const pivotY = VH + 28;
      ctx.translate(pivotX, pivotY);
      if (Math.abs(s.bobTilt) > 0.0005) {
        ctx.rotate(s.bobTilt);
      }
      const zoom = s.bobZoom > 0.5 ? s.bobZoom : 1;
      if (Math.abs(zoom - 1) > 0.0005) {
        ctx.scale(zoom, zoom);
      }
      ctx.translate(-pivotX, -pivotY);

      switch (s.weapon) {
        case 'pistol':
          drawPistol(ctx, ox, oy, s);
          break;
        case 'shotgun':
          drawShotgun(ctx, ox, oy, s);
          break;
        case 'chaingun':
          drawChaingun(ctx, ox, oy, s);
          break;
        case 'rpg':
          drawRPG(ctx, ox, oy, s);
          break;
        case 'pipebomb':
          drawPipeBomb(ctx, ox, oy, s);
          break;
        case 'freezer':
          drawFreezer(ctx, ox, oy, s);
          break;
        case 'devastator':
          drawDevastator(ctx, ox, oy, s);
          break;
        case 'shrinker':
          drawShrinker(ctx, ox, oy, s);
          break;
        case 'tripbomb':
          drawTripbomb(ctx, ox, oy, s);
          break;
      }
      ctx.restore();

      // Mighty Boot kicks over the left side of the viewport (independent of gun bob)
      if (s.bootKick > 0.01) {
        drawMightyBoot(ctx, s.bootKick);
      }
    },
  }));

function drawShrinker(ctx: CanvasRenderingContext2D, ox: number, oy: number, s: WeaponOverlayState): void {
  const lit = s.muzzleFlash > 0.01;
  const x = 188 + ox;
  const y = 114 + oy + s.recoil * 12;
  if (lit) {
    drawMuzzleStar(ctx, x - 16, y - 44, 26 + s.muzzleFlash * 10, s.time * 60, '#047857', '#10b981', '#ecfdf5');
  }
  poly(
    ctx,
    [
      [x - 24, y - 34],
      [x + 12, y - 38],
      [x + 36, y + 62],
      [x - 20, y + 62],
    ],
    lit ? '#15803d' : '#14532d',
    '#09090b',
  );
  const pulse = Math.sin(s.time * 18) * 0.5 + 0.5;
  px(ctx, x - 12, y - 22, 18, 32, lit ? '#6ee7b7' : pulse > 0.5 ? '#10b981' : '#047857');
  drawGlovedHand(ctx, x + 6, y + 26, lit, false);
}

function drawTripbomb(ctx: CanvasRenderingContext2D, ox: number, oy: number, s: WeaponOverlayState): void {
  const x = 192 + ox;
  const y = 114 + oy + s.recoil * 10;
  poly(
    ctx,
    [
      [x - 20, y - 20],
      [x + 20, y - 20],
      [x + 24, y + 36],
      [x - 24, y + 36],
    ],
    '#eab308',
    '#09090b',
  );
  const blink = Math.sin(s.time * 14) > 0;
  px(ctx, x - 6, y - 6, 12, 12, '#18181b');
  px(ctx, x - 3, y - 3, 6, 6, blink ? '#ef4444' : '#7f1d1d');
  drawGlovedHand(ctx, x + 4, y + 20, false, false);
}

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = VW;
    canvas.height = VH;
  }, []);

  return (
    <canvas
      ref={canvasRef}
      width={VW}
      height={VH}
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 bottom-[66px] z-[5] w-full h-[78vh] object-contain object-bottom"
      style={{ imageRendering: 'pixelated' }}
    />
  );
});
