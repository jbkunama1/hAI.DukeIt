import * as THREE from 'three';
import { EnemyType } from './types';
import pigCopSpriteUrl from '../assets/images/enemy_pigcop_sprite_1796334787164.jpg';
import trooperSpriteUrl from '../assets/images/enemy_trooper_sprite_1796334787697.jpg';
import octabrainSpriteUrl from '../assets/images/enemy_octabrain_sprite_1796334792224.jpg';
import skyboxLaUrl from '../assets/images/skybox_la_meltdown_1796334792151.jpg';
import hollywoodBrickUrl from '../assets/images/tex_hollywood_brick_1796334793920.jpg';
import cinemaFacadeUrl from '../assets/images/tex_cinema_facade_1796334792697.jpg';

export interface ProceduralTextureSet {
  asphalt: THREE.CanvasTexture;
  concrete: THREE.CanvasTexture;
  brick: THREE.CanvasTexture;
  carpet: THREE.CanvasTexture;
  cinemaWall: THREE.CanvasTexture;
  skyscraper: THREE.CanvasTexture;
  marquee: THREE.CanvasTexture;
  billboard: THREE.CanvasTexture;
  barrel: THREE.CanvasTexture;
  crate: THREE.CanvasTexture;
  securityDoorLocked: THREE.CanvasTexture;
  securityDoorOpen: THREE.CanvasTexture;
  nukeButton: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  pigSkin: THREE.CanvasTexture;
  lizardScales: THREE.CanvasTexture;
  brainFolds: THREE.CanvasTexture;
  crackedWall: THREE.CanvasTexture;
  secretVentGrate: THREE.CanvasTexture;
  secretPoster: THREE.CanvasTexture;
  secretPanel: THREE.CanvasTexture;
  bloodFloorDecals: THREE.CanvasTexture[];
  bloodWallDecals: THREE.CanvasTexture[];
  enemySprites: Record<EnemyType, THREE.CanvasTexture>;
  enemySpriteAtlas: THREE.CanvasTexture;
  skyDome: THREE.CanvasTexture;
  brickBump: THREE.CanvasTexture;
  concreteBump: THREE.CanvasTexture;
  asphaltBump: THREE.CanvasTexture;
  posterB: THREE.CanvasTexture;
  posterC: THREE.CanvasTexture;
  dispose: () => void;
}

export const ENEMY_ATLAS_COLS = 16; // 8 facing angles x 2 stride frames
export const ENEMY_ATLAS_ROWS = 8;  // 7 enemy types + 1 spare power-of-2 row
export const ENEMY_ATLAS_CELL = 128;

export const ENEMY_ATLAS_ROW: Record<EnemyType, number> = {
  trooper: 0,
  pigcop: 1,
  octabrain: 2,
  enforcer: 3,
  commander: 4,
  sentry: 5,
  boss: 6,
};
export const HERO_ATLAS_ROW = 7;

function finalizeTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
  isColor = true,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

export function createProceduralTextures(renderer: THREE.WebGLRenderer): ProceduralTextureSet {
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const all: THREE.CanvasTexture[] = [];
  const track = (t: THREE.CanvasTexture) => {
    all.push(t);
    return t;
  };

  // 1. Hollywood Asphalt Street + Matching Tactile Bump Map
  const [cAsph, ctxAsph] = makeCanvas(512, 512);
  const [cAsphB, ctxAsphB] = makeCanvas(512, 512);
  ctxAsph.fillStyle = '#1d1f27';
  ctxAsph.fillRect(0, 0, 512, 512);
  ctxAsphB.fillStyle = '#808080';
  ctxAsphB.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 8200; i++) {
    const px = Math.random() * 512;
    const py = Math.random() * 512;
    const sz = 1.5 + Math.random() * 2.5;
    const v = 20 + Math.floor(Math.random() * 34);
    ctxAsph.fillStyle = `rgb(${v},${v},${v + 5})`;
    ctxAsph.fillRect(px, py, sz, sz);
    const bv = 95 + Math.floor(Math.random() * 68);
    ctxAsphB.fillStyle = `rgb(${bv},${bv},${bv})`;
    ctxAsphB.fillRect(px, py, sz, sz);
  }
  // Weathered tar-sealed road cracks
  ctxAsph.strokeStyle = 'rgba(10, 11, 15, 0.72)';
  ctxAsphB.strokeStyle = '#383838';
  ctxAsph.lineWidth = 2.5;
  ctxAsphB.lineWidth = 3;
  for (let c = 0; c < 7; c++) {
    let cx = Math.random() * 512;
    let cy = Math.random() * 512;
    ctxAsph.beginPath();
    ctxAsphB.beginPath();
    ctxAsph.moveTo(cx, cy);
    ctxAsphB.moveTo(cx, cy);
    for (let s = 0; s < 6; s++) {
      cx += (Math.random() - 0.5) * 72;
      cy += (Math.random() - 0.5) * 72;
      ctxAsph.lineTo(cx, cy);
      ctxAsphB.lineTo(cx, cy);
    }
    ctxAsph.stroke();
    ctxAsphB.stroke();
  }
  // Subtle oil & tire track stains
  const stain = ctxAsph.createRadialGradient(256, 256, 12, 256, 256, 136);
  stain.addColorStop(0, 'rgba(7,8,12,0.52)');
  stain.addColorStop(1, 'rgba(7,8,12,0)');
  ctxAsph.fillStyle = stain;
  ctxAsph.fillRect(0, 0, 512, 512);
  ctxAsph.fillStyle = 'rgba(12, 13, 18, 0.24)';
  ctxAsph.fillRect(112, 0, 38, 512);
  ctxAsph.fillRect(362, 0, 38, 512);
  // Weathered double yellow road stripes along center
  ctxAsph.fillStyle = '#cf9219';
  ctxAsph.fillRect(243, 0, 8, 512);
  ctxAsph.fillRect(261, 0, 8, 512);
  // Subtle paint wear over stripes
  for (let i = 0; i < 160; i++) {
    ctxAsph.fillStyle = 'rgba(26,28,35,0.45)';
    ctxAsph.fillRect(242 + Math.random() * 28, Math.random() * 512, 4, 6);
  }
  // Concrete curb gutter edges
  ctxAsph.fillStyle = '#383c48';
  ctxAsph.fillRect(0, 0, 16, 512);
  ctxAsph.fillRect(496, 0, 16, 512);
  const asphalt = track(finalizeTexture(cAsph, maxAniso, 2, 6));
  const asphaltBump = track(finalizeTexture(cAsphB, maxAniso, 2, 6, false));

  // 2. Rooftop Concrete Slabs + Matching Bump Map
  const [cConc, ctxConc] = makeCanvas(512, 512);
  const [cConcB, ctxConcB] = makeCanvas(512, 512);
  ctxConc.fillStyle = '#424650';
  ctxConc.fillRect(0, 0, 512, 512);
  ctxConcB.fillStyle = '#888888';
  ctxConcB.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 6200; i++) {
    const px = Math.random() * 512;
    const py = Math.random() * 512;
    const v = 46 + Math.floor(Math.random() * 42);
    ctxConc.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    ctxConc.fillRect(px, py, 2.5, 2.5);
    const bv = 102 + Math.floor(Math.random() * 56);
    ctxConcB.fillStyle = `rgb(${bv},${bv},${bv})`;
    ctxConcB.fillRect(px, py, 3, 3);
  }
  // Weathering rain stains
  for (let s = 0; s < 14; s++) {
    const sx = Math.random() * 512;
    const sy = Math.random() * 512;
    const r = 24 + Math.random() * 54;
    const rg = ctxConc.createRadialGradient(sx, sy, 4, sx, sy, r);
    rg.addColorStop(0, 'rgba(20,22,26,0.28)');
    rg.addColorStop(1, 'rgba(20,22,26,0)');
    ctxConc.fillStyle = rg;
    ctxConc.fillRect(sx - r, sy - r, r * 2, r * 2);
  }
  ctxConc.strokeStyle = '#1f222a';
  ctxConc.lineWidth = 4;
  ctxConcB.strokeStyle = '#202020';
  ctxConcB.lineWidth = 6;
  for (let x = 0; x <= 512; x += 128) {
    ctxConc.beginPath();
    ctxConc.moveTo(x, 0);
    ctxConc.lineTo(x, 512);
    ctxConc.stroke();
    ctxConc.beginPath();
    ctxConc.moveTo(0, x);
    ctxConc.lineTo(512, x);
    ctxConc.stroke();

    ctxConcB.beginPath();
    ctxConcB.moveTo(x, 0);
    ctxConcB.lineTo(x, 512);
    ctxConcB.stroke();
    ctxConcB.beginPath();
    ctxConcB.moveTo(0, x);
    ctxConcB.lineTo(512, x);
    ctxConcB.stroke();
  }
  // Yellow helipad corner markings
  ctxConc.fillStyle = 'rgba(234, 179, 8, 0.34)';
  ctxConc.fillRect(10, 10, 44, 9);
  ctxConc.fillRect(10, 10, 9, 44);
  const concrete = track(finalizeTexture(cConc, maxAniso, 3, 3));
  const concreteBump = track(finalizeTexture(cConcB, maxAniso, 3, 3, false));

  // 3. LA Gritty 1996 Brick Wall + Matching Deep Mortar Bump Map
  const [cBrick, ctxBrick] = makeCanvas(512, 512);
  const [cBrickB, ctxBrickB] = makeCanvas(512, 512);
  ctxBrick.fillStyle = '#1f1816';
  ctxBrick.fillRect(0, 0, 512, 512);
  ctxBrickB.fillStyle = '#242424';
  ctxBrickB.fillRect(0, 0, 512, 512);
  const rows = 16;
  const cols = 8;
  const bh = 512 / rows;
  const bw = 512 / cols;
  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (bw / 2);
    for (let c = -1; c <= cols; c++) {
      const shade = 78 + Math.floor(Math.random() * 52);
      const rCol = shade + 28;
      const gCol = Math.floor(shade * 0.5);
      const bCol = Math.floor(shade * 0.39);
      const bx = c * bw + offset + 2.5;
      const by = r * bh + 2.5;
      ctxBrick.fillStyle = `rgb(${rCol},${gCol},${bCol})`;
      ctxBrick.fillRect(bx, by, bw - 5, bh - 5);
      // Top bevel highlight & bottom lip shadow for 1996 Build-engine tactile brick look
      ctxBrick.fillStyle = 'rgba(255, 200, 160, 0.14)';
      ctxBrick.fillRect(bx, by, bw - 5, 3);
      ctxBrick.fillStyle = 'rgba(12, 6, 6, 0.32)';
      ctxBrick.fillRect(bx, by + bh - 8, bw - 5, 3);

      const bv = 175 + Math.floor(Math.random() * 55);
      ctxBrickB.fillStyle = `rgb(${bv},${bv},${bv})`;
      ctxBrickB.fillRect(bx, by, bw - 5, bh - 5);
    }
  }
  // Fine grit speckle over bricks
  for (let i = 0; i < 2600; i++) {
    ctxBrick.fillStyle = Math.random() > 0.5 ? 'rgba(0,0,0,0.16)' : 'rgba(255,220,190,0.08)';
    ctxBrick.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }
  // Vertical soot & grime drip bands (classic L.A. alley weathering)
  const grime = ctxBrick.createLinearGradient(0, 320, 0, 512);
  grime.addColorStop(0, 'rgba(12,10,10,0)');
  grime.addColorStop(1, 'rgba(10,8,8,0.74)');
  ctxBrick.fillStyle = grime;
  ctxBrick.fillRect(0, 320, 512, 192);
  const topGrime = ctxBrick.createLinearGradient(0, 0, 0, 72);
  topGrime.addColorStop(0, 'rgba(10,8,8,0.48)');
  topGrime.addColorStop(1, 'rgba(10,8,8,0)');
  ctxBrick.fillStyle = topGrime;
  ctxBrick.fillRect(0, 0, 512, 72);
  const brick = track(finalizeTexture(cBrick, maxAniso, 3, 1.5));
  const brickBump = track(finalizeTexture(cBrickB, maxAniso, 3, 1.5, false));

  // 4. Cinema Red Carpet (Classic Starlite Ornate Art-Deco Plush)
  const [cCarp, ctxCarp] = makeCanvas(256, 256);
  ctxCarp.fillStyle = '#631222';
  ctxCarp.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2400; i++) {
    ctxCarp.fillStyle = Math.random() > 0.5 ? 'rgba(0,0,0,0.12)' : 'rgba(255,140,150,0.06)';
    ctxCarp.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  ctxCarp.strokeStyle = '#d4a33d';
  ctxCarp.lineWidth = 3;
  for (let y = 0; y < 256; y += 64) {
    for (let x = 0; x < 256; x += 64) {
      ctxCarp.beginPath();
      ctxCarp.moveTo(x + 32, y + 6);
      ctxCarp.lineTo(x + 58, y + 32);
      ctxCarp.lineTo(x + 32, y + 58);
      ctxCarp.lineTo(x + 6, y + 32);
      ctxCarp.closePath();
      ctxCarp.stroke();
      ctxCarp.fillStyle = '#991b2e';
      ctxCarp.beginPath();
      ctxCarp.arc(x + 32, y + 32, 8, 0, Math.PI * 2);
      ctxCarp.fill();
    }
  }
  const carpet = track(finalizeTexture(cCarp, maxAniso, 4, 4));

  // 5. Art Deco Cinema Facade (Classic 1996 Burgundy/Plum Plaster & Brass Molding)
  const [cCin, ctxCin] = makeCanvas(512, 512);
  ctxCin.fillStyle = '#241a2b';
  ctxCin.fillRect(0, 0, 512, 512);
  for (let x = 0; x < 512; x += 64) {
    const pilGrad = ctxCin.createLinearGradient(x + 6, 0, x + 58, 0);
    pilGrad.addColorStop(0, '#191220');
    pilGrad.addColorStop(0.25, '#352742');
    pilGrad.addColorStop(0.5, '#423052');
    pilGrad.addColorStop(0.75, '#2b2036');
    pilGrad.addColorStop(1, '#16101c');
    ctxCin.fillStyle = pilGrad;
    ctxCin.fillRect(x + 6, 0, 52, 512);
  }
  // Ornate brass Art-Deco crown & wainscot moldings
  ctxCin.fillStyle = '#d4a138';
  ctxCin.fillRect(0, 28, 512, 12);
  ctxCin.fillRect(0, 46, 512, 4);
  ctxCin.fillRect(0, 456, 512, 6);
  ctxCin.fillRect(0, 470, 512, 14);
  // Subtle Art-Deco chevron motif along frieze
  ctxCin.strokeStyle = '#f5ca60';
  ctxCin.lineWidth = 3;
  for (let x = 0; x < 512; x += 32) {
    ctxCin.beginPath();
    ctxCin.moveTo(x, 78);
    ctxCin.lineTo(x + 16, 58);
    ctxCin.lineTo(x + 32, 78);
    ctxCin.stroke();
  }
  const cinGrime = ctxCin.createLinearGradient(0, 390, 0, 512);
  cinGrime.addColorStop(0, 'rgba(0,0,0,0)');
  cinGrime.addColorStop(1, 'rgba(0,0,0,0.45)');
  ctxCin.fillStyle = cinGrime;
  ctxCin.fillRect(0, 390, 512, 122);
  const cinemaWall = track(finalizeTexture(cCin, maxAniso, 2, 1));

  // 6. Distant LA Skyscraper Window Grid (Classic 1996 Dusk High-Rise Facades)
  const [cSky, ctxSky] = makeCanvas(256, 512);
  const skyBldGrad = ctxSky.createLinearGradient(0, 0, 0, 512);
  skyBldGrad.addColorStop(0, '#1a1c30');
  skyBldGrad.addColorStop(1, '#101222');
  ctxSky.fillStyle = skyBldGrad;
  ctxSky.fillRect(0, 0, 256, 512);
  // Subtle concrete floor spandrel bands
  ctxSky.fillStyle = '#0d0f1c';
  for (let y = 0; y < 512; y += 22) {
    ctxSky.fillRect(0, y, 256, 5);
  }
  for (let y = 10; y < 498; y += 22) {
    for (let x = 10; x < 246; x += 18) {
      const lit = Math.random();
      if (lit > 0.58) {
        ctxSky.fillStyle =
          lit > 0.91 ? '#ffe082' : lit > 0.8 ? '#ff9f5a' : lit > 0.7 ? '#7ce2ff' : '#d6c29b';
        ctxSky.fillRect(x, y, 11, 12);
      } else {
        ctxSky.fillStyle = '#1b2138';
        ctxSky.fillRect(x, y, 11, 12);
      }
    }
  }
  const skyscraper = track(finalizeTexture(cSky, maxAniso, 1, 2));

  // 7. STARLITE CINEMA Classic 1996 Backlit Plastic Marquee Board
  const [cMarq, ctxMarq] = makeCanvas(1024, 256);
  ctxMarq.fillStyle = '#1c0b16';
  ctxMarq.fillRect(0, 0, 1024, 256);
  // Warm glowing cream backlit theater letter board
  const boardGrad = ctxMarq.createLinearGradient(0, 44, 0, 220);
  boardGrad.addColorStop(0, '#fff5d6');
  boardGrad.addColorStop(0.5, '#ffe8b0');
  boardGrad.addColorStop(1, '#f4cf84');
  ctxMarq.fillStyle = boardGrad;
  ctxMarq.fillRect(28, 126, 968, 92);
  // Horizontal track lines on letter board
  ctxMarq.fillStyle = 'rgba(70, 40, 20, 0.25)';
  ctxMarq.fillRect(28, 155, 968, 3);
  ctxMarq.fillRect(28, 188, 968, 3);
  // Crimson & gold Art-Deco marquee header
  ctxMarq.strokeStyle = '#fbbf24';
  ctxMarq.lineWidth = 10;
  ctxMarq.strokeRect(10, 10, 1004, 236);
  // Warm perimeter chase bulbs
  for (let x = 28; x <= 996; x += 32) {
    ctxMarq.fillStyle = '#fff1a8';
    ctxMarq.beginPath();
    ctxMarq.arc(x, 24, 6, 0, Math.PI * 2);
    ctxMarq.arc(x, 232, 6, 0, Math.PI * 2);
    ctxMarq.fill();
  }
  ctxMarq.fillStyle = '#ff2a55';
  ctxMarq.font = '700 80px "Chakra Petch", sans-serif';
  ctxMarq.textAlign = 'center';
  ctxMarq.textBaseline = 'middle';
  ctxMarq.fillText('STARLITE CINEMA', 512, 78);
  ctxMarq.fillStyle = '#1b1116';
  ctxMarq.font = '700 38px "JetBrains Mono", monospace';
  ctxMarq.fillText('NOW SHOWING: L.A. MELTDOWN 3D', 512, 174);
  const marquee = track(finalizeTexture(cMarq, maxAniso, 1, 1));

  // 8. Rooftop Neon Billboard
  const [cBill, ctxBill] = makeCanvas(1024, 384);
  const bgGrad = ctxBill.createLinearGradient(0, 0, 1024, 384);
  bgGrad.addColorStop(0, '#171020');
  bgGrad.addColorStop(1, '#31131f');
  ctxBill.fillStyle = bgGrad;
  ctxBill.fillRect(0, 0, 1024, 384);
  ctxBill.strokeStyle = '#f59e0b';
  ctxBill.lineWidth = 14;
  ctxBill.strokeRect(14, 14, 996, 356);
  ctxBill.fillStyle = '#facc15';
  ctxBill.font = '700 92px "Chakra Petch", sans-serif';
  ctxBill.textAlign = 'center';
  ctxBill.fillText('ATOMIC COLA', 512, 154);
  ctxBill.fillStyle = '#38bdf8';
  ctxBill.font = '700 44px "Chakra Petch", sans-serif';
  ctxBill.fillText('HAIL TO THE THIRST · HOLLYWOOD', 512, 260);
  const billboard = track(finalizeTexture(cBill, maxAniso, 1, 1));

  // 9. Explosive Nuke Barrel
  const [cBar, ctxBar] = makeCanvas(512, 512);
  ctxBar.fillStyle = '#b91c1c';
  ctxBar.fillRect(0, 0, 512, 512);
  // Hazard yellow middle band
  ctxBar.fillStyle = '#eab308';
  ctxBar.fillRect(0, 150, 512, 212);
  // Black diagonal hazard stripes top/bottom of yellow band
  ctxBar.fillStyle = '#18181b';
  for (let x = -64; x < 576; x += 48) {
    ctxBar.beginPath();
    ctxBar.moveTo(x, 150);
    ctxBar.lineTo(x + 24, 150);
    ctxBar.lineTo(x + 4, 186);
    ctxBar.lineTo(x - 20, 186);
    ctxBar.closePath();
    ctxBar.fill();

    ctxBar.beginPath();
    ctxBar.moveTo(x, 326);
    ctxBar.lineTo(x + 24, 326);
    ctxBar.lineTo(x + 4, 362);
    ctxBar.lineTo(x - 20, 362);
    ctxBar.closePath();
    ctxBar.fill();
  }
  // Radioactive trefoil symbol in center
  const drawTrefoil = (cx: number, cy: number, r: number) => {
    ctxBar.fillStyle = '#18181b';
    for (let a = 0; a < 3; a++) {
      const start = (a * Math.PI * 2) / 3 - Math.PI / 6;
      ctxBar.beginPath();
      ctxBar.moveTo(cx, cy);
      ctxBar.arc(cx, cy, r, start, start + Math.PI / 3);
      ctxBar.closePath();
      ctxBar.fill();
    }
    ctxBar.fillStyle = '#eab308';
    ctxBar.beginPath();
    ctxBar.arc(cx, cy, r * 0.28, 0, Math.PI * 2);
    ctxBar.fill();
    ctxBar.fillStyle = '#18181b';
    ctxBar.beginPath();
    ctxBar.arc(cx, cy, r * 0.16, 0, Math.PI * 2);
    ctxBar.fill();
  };
  drawTrefoil(128, 256, 52);
  drawTrefoil(384, 256, 52);
  const barrel = track(finalizeTexture(cBar, maxAniso, 1, 1));

  // 10. Industrial Cargo Crate
  const [cCrate, ctxCrate] = makeCanvas(256, 256);
  ctxCrate.fillStyle = '#6c5136';
  ctxCrate.fillRect(0, 0, 256, 256);
  ctxCrate.strokeStyle = '#3b2b1a';
  ctxCrate.lineWidth = 18;
  ctxCrate.strokeRect(9, 9, 238, 238);
  ctxCrate.beginPath();
  ctxCrate.moveTo(16, 16);
  ctxCrate.lineTo(240, 240);
  ctxCrate.moveTo(240, 16);
  ctxCrate.lineTo(16, 240);
  ctxCrate.stroke();
  ctxCrate.fillStyle = '#f59e0b';
  ctxCrate.font = '700 28px "JetBrains Mono", monospace';
  ctxCrate.textAlign = 'center';
  ctxCrate.fillText('EDF SUPPLY', 128, 138);
  const crate = track(finalizeTexture(cCrate, maxAniso, 1, 1));

  // 11. Security Door (Locked Blue Keycard)
  const makeDoor = (unlocked: boolean) => {
    const [cD, ctxD] = makeCanvas(512, 512);
    ctxD.fillStyle = '#272c36';
    ctxD.fillRect(0, 0, 512, 512);
    ctxD.strokeStyle = '#475569';
    ctxD.lineWidth = 16;
    ctxD.strokeRect(12, 12, 488, 488);
    // Hazard footer
    ctxD.fillStyle = unlocked ? '#10b981' : '#2563eb';
    ctxD.fillRect(40, 200, 432, 112);
    ctxD.fillStyle = '#ffffff';
    ctxD.font = '700 44px "Chakra Petch", sans-serif';
    ctxD.textAlign = 'center';
    ctxD.textBaseline = 'middle';
    ctxD.fillText(unlocked ? 'ACCESS GRANTED' : 'BLUE KEY REQUIRED', 256, 256);
    ctxD.fillStyle = '#facc15';
    ctxD.font = '700 26px "JetBrains Mono", monospace';
    ctxD.fillText('SECTOR EXIT CHAMBER', 256, 130);
    return track(finalizeTexture(cD, maxAniso, 1, 1));
  };
  const securityDoorLocked = makeDoor(false);
  const securityDoorOpen = makeDoor(true);

  // 12. Radioactive NUKE Exit Switch Console
  const [cNuke, ctxNuke] = makeCanvas(512, 512);
  ctxNuke.fillStyle = '#18181b';
  ctxNuke.fillRect(0, 0, 512, 512);
  ctxNuke.fillStyle = '#facc15';
  ctxNuke.beginPath();
  ctxNuke.arc(256, 256, 210, 0, Math.PI * 2);
  ctxNuke.fill();
  ctxNuke.fillStyle = '#18181b';
  for (let a = 0; a < 3; a++) {
    const start = (a * Math.PI * 2) / 3 - Math.PI / 6;
    ctxNuke.beginPath();
    ctxNuke.moveTo(256, 256);
    ctxNuke.arc(256, 256, 175, start, start + Math.PI / 3);
    ctxNuke.closePath();
    ctxNuke.fill();
  }
  ctxNuke.fillStyle = '#facc15';
  ctxNuke.beginPath();
  ctxNuke.arc(256, 256, 54, 0, Math.PI * 2);
  ctxNuke.fill();
  ctxNuke.fillStyle = '#dc2626';
  ctxNuke.beginPath();
  ctxNuke.arc(256, 256, 36, 0, Math.PI * 2);
  ctxNuke.fill();
  const nukeButton = track(finalizeTexture(cNuke, maxAniso, 1, 1));

  // 13. Soft radial contact shadow
  const [cShad, ctxShad] = makeCanvas(128, 128);
  const grad = ctxShad.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0,0,0,0.65)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.28)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctxShad.fillStyle = grad;
  ctxShad.fillRect(0, 0, 128, 128);
  const contactShadow = track(finalizeTexture(cShad, 1, 1, 1, false));

  // 14. Pig Cop — Scarred, Bruised, Blistered Mutant Hog Hide (Cruel & Ugly 1996 Vibe)
  const [cPig, ctxPig] = makeCanvas(256, 256);
  ctxPig.fillStyle = '#9c5a4f';
  ctxPig.fillRect(0, 0, 256, 256);
  // Blotchy raw flesh, bruises & necrotic dark patches
  for (let i = 0; i < 95; i++) {
    const r = Math.random();
    ctxPig.fillStyle =
      r < 0.36
        ? 'rgba(84, 30, 32, 0.36)'
        : r < 0.72
          ? 'rgba(182, 98, 86, 0.28)'
          : 'rgba(58, 36, 38, 0.34)';
    ctxPig.beginPath();
    ctxPig.arc(Math.random() * 256, Math.random() * 256, 6 + Math.random() * 22, 0, Math.PI * 2);
    ctxPig.fill();
  }
  // Jagged battle scars & ugly stitched gashes
  ctxPig.strokeStyle = 'rgba(56, 10, 14, 0.72)';
  ctxPig.lineWidth = 2.4;
  for (let s = 0; s < 9; s++) {
    const sx = Math.random() * 220 + 18;
    const sy = Math.random() * 220 + 18;
    ctxPig.beginPath();
    ctxPig.moveTo(sx, sy);
    ctxPig.lineTo(sx + (Math.random() - 0.5) * 44, sy + (Math.random() - 0.5) * 44);
    ctxPig.stroke();
  }
  // Warty bumps & dark coarse hog bristles
  for (let w = 0; w < 38; w++) {
    const wx = Math.random() * 256;
    const wy = Math.random() * 256;
    ctxPig.fillStyle = 'rgba(64, 28, 26, 0.65)';
    ctxPig.beginPath();
    ctxPig.arc(wx, wy, 2 + Math.random() * 3.5, 0, Math.PI * 2);
    ctxPig.fill();
  }
  ctxPig.strokeStyle = 'rgba(32, 14, 12, 0.62)';
  ctxPig.lineWidth = 1.4;
  for (let i = 0; i < 520; i++) {
    const px = Math.random() * 256;
    const py = Math.random() * 256;
    ctxPig.beginPath();
    ctxPig.moveTo(px, py);
    ctxPig.lineTo(px + (Math.random() - 0.5) * 5, py + 5 + Math.random() * 4);
    ctxPig.stroke();
  }
  const pigSkin = track(finalizeTexture(cPig, maxAniso, 1, 1));

  // 15. Assault Trooper — Dark Scarred Demonic Reptilian Scutes
  const [cLiz, ctxLiz] = makeCanvas(256, 256);
  ctxLiz.fillStyle = '#1b2b18';
  ctxLiz.fillRect(0, 0, 256, 256);
  const sSize = 20;
  for (let row = 0; row < 16; row++) {
    const offX = (row % 2) * (sSize / 2);
    for (let col = -1; col < 15; col++) {
      const cx = col * sSize + offX;
      const cy = row * (sSize * 0.82);
      const tone = 42 + Math.floor(Math.random() * 38);
      ctxLiz.fillStyle = `rgb(${Math.floor(tone * 0.65)}, ${tone + 26}, ${Math.floor(tone * 0.35)})`;
      ctxLiz.beginPath();
      ctxLiz.moveTo(cx, cy - sSize * 0.5);
      ctxLiz.lineTo(cx + sSize * 0.48, cy + sSize * 0.1);
      ctxLiz.lineTo(cx, cy + sSize * 0.52);
      ctxLiz.lineTo(cx - sSize * 0.48, cy + sSize * 0.1);
      ctxLiz.closePath();
      ctxLiz.fill();
      ctxLiz.strokeStyle = '#0c150b';
      ctxLiz.lineWidth = 2.0;
      ctxLiz.stroke();
    }
  }
  // Sinister crimson-brown war scars & grime cracks
  ctxLiz.strokeStyle = 'rgba(92, 18, 16, 0.55)';
  ctxLiz.lineWidth = 3;
  for (let i = 0; i < 8; i++) {
    ctxLiz.beginPath();
    const x0 = Math.random() * 256;
    const y0 = Math.random() * 256;
    ctxLiz.moveTo(x0, y0);
    ctxLiz.lineTo(x0 + (Math.random() - 0.5) * 60, y0 + 25 + Math.random() * 40);
    ctxLiz.stroke();
  }
  const lizardScales = track(finalizeTexture(cLiz, maxAniso, 2, 2));

  // 16. Octabrain — Grotesque Veiny Blood-Soaked Demonic Brain Tissue
  const [cBrn, ctxBrn] = makeCanvas(256, 256);
  ctxBrn.fillStyle = '#4e132b';
  ctxBrn.fillRect(0, 0, 256, 256);
  for (let y = 10; y < 256; y += 22) {
    ctxBrn.strokeStyle = '#1b030c';
    ctxBrn.lineWidth = 9;
    ctxBrn.lineCap = 'round';
    ctxBrn.beginPath();
    ctxBrn.moveTo(0, y);
    for (let x = 0; x <= 256; x += 28) {
      ctxBrn.quadraticCurveTo(x + 14, y + (x % 56 === 0 ? 13 : -13), x + 28, y);
    }
    ctxBrn.stroke();

    // Pulsing sickly crimson/veiny wet brain ridge
    ctxBrn.strokeStyle = 'rgba(186, 62, 102, 0.55)';
    ctxBrn.lineWidth = 4.5;
    ctxBrn.beginPath();
    ctxBrn.moveTo(0, y - 5);
    for (let x = 0; x <= 256; x += 28) {
      ctxBrn.quadraticCurveTo(x + 14, y - 5 + (x % 56 === 0 ? 11 : -11), x + 28, y - 5);
    }
    ctxBrn.stroke();

    // Fine dark blood capillaries
    ctxBrn.strokeStyle = 'rgba(220, 38, 38, 0.45)';
    ctxBrn.lineWidth = 1.5;
    ctxBrn.beginPath();
    ctxBrn.moveTo(0, y + 3);
    for (let x = 0; x <= 256; x += 32) {
      ctxBrn.lineTo(x + 16, y + (Math.random() - 0.5) * 14);
    }
    ctxBrn.stroke();
  }
  const brainFolds = track(finalizeTexture(cBrn, maxAniso, 2, 2));

  // 17. Secret Clue #1: Cracked Explosive-Breachable Brick Wall
  const [cCrack, ctxCrack] = makeCanvas(512, 512);
  ctxCrack.drawImage(cBrick, 0, 0);
  // Subtle dark fissure cavity + faint ember/amber dust along fracture lines so observant players spot it!
  ctxCrack.lineCap = 'round';
  ctxCrack.lineJoin = 'round';
  const drawCrackBranch = (pts: Array<[number, number]>, width: number) => {
    ctxCrack.strokeStyle = 'rgba(251, 146, 60, 0.42)';
    ctxCrack.lineWidth = width + 7;
    ctxCrack.beginPath();
    pts.forEach(([px, py], i) => (i === 0 ? ctxCrack.moveTo(px, py) : ctxCrack.lineTo(px, py)));
    ctxCrack.stroke();

    ctxCrack.strokeStyle = '#090707';
    ctxCrack.lineWidth = width;
    ctxCrack.beginPath();
    pts.forEach(([px, py], i) => (i === 0 ? ctxCrack.moveTo(px, py) : ctxCrack.lineTo(px, py)));
    ctxCrack.stroke();
  };
  drawCrackBranch(
    [
      [256, 256],
      [212, 188],
      [158, 128],
      [122, 58],
    ],
    14,
  );
  drawCrackBranch(
    [
      [256, 256],
      [314, 198],
      [372, 142],
      [428, 72],
    ],
    12,
  );
  drawCrackBranch(
    [
      [256, 256],
      [292, 336],
      [364, 412],
      [404, 474],
    ],
    13,
  );
  drawCrackBranch(
    [
      [256, 256],
      [196, 326],
      [142, 398],
      [96, 468],
    ],
    12,
  );
  drawCrackBranch(
    [
      [256, 256],
      [150, 260],
      [74, 240],
    ],
    8,
  );
  drawCrackBranch(
    [
      [256, 256],
      [352, 266],
      [438, 294],
    ],
    8,
  );
  const crackedWall = track(finalizeTexture(cCrack, maxAniso, 1, 1));

  // 18. Secret Clue #2: Breakable Rooftop HVAC Vent Grate (Classic Duke 3D Duct!)
  const [cVent, ctxVent] = makeCanvas(512, 512);
  ctxVent.fillStyle = '#0c1522';
  ctxVent.fillRect(0, 0, 512, 512);
  // Subtle cryo-cyan glow leaking from the secret Freezethrower behind the grate
  const ventGlow = ctxVent.createRadialGradient(256, 256, 30, 256, 256, 230);
  ventGlow.addColorStop(0, 'rgba(34, 211, 238, 0.52)');
  ventGlow.addColorStop(1, 'rgba(12, 21, 34, 0.05)');
  ctxVent.fillStyle = ventGlow;
  ctxVent.fillRect(28, 28, 456, 456);
  // Heavy riveted metal frame
  ctxVent.strokeStyle = '#64748b';
  ctxVent.lineWidth = 34;
  ctxVent.strokeRect(17, 17, 478, 478);
  // Horizontal angled metal louver slats
  for (let y = 56; y < 464; y += 38) {
    ctxVent.fillStyle = '#334155';
    ctxVent.fillRect(34, y, 444, 18);
    ctxVent.fillStyle = '#94a3b8';
    ctxVent.fillRect(34, y, 444, 4);
  }
  // Warning hazard strip along bottom frame
  ctxVent.fillStyle = '#eab308';
  ctxVent.fillRect(34, 468, 444, 26);
  ctxVent.fillStyle = '#18181b';
  ctxVent.font = '700 20px "JetBrains Mono", monospace';
  ctxVent.textAlign = 'center';
  ctxVent.fillText('DUCT ACCESS · BREAK OR PRY', 256, 487);
  const secretVentGrate = track(finalizeTexture(cVent, maxAniso, 1, 1));

  // 19. Secret Clue #3: Retro "L.A. RUMBLE" Cinema Poster Hiding a Secret Vault!
  const [cPost, ctxPost] = makeCanvas(512, 512);
  ctxPost.fillStyle = '#1e1b29';
  ctxPost.fillRect(0, 0, 512, 512);
  // Brass poster frame with subtle crooked seam
  ctxPost.fillStyle = '#271222';
  ctxPost.fillRect(54, 34, 404, 444);
  ctxPost.strokeStyle = '#f59e0b';
  ctxPost.lineWidth = 12;
  ctxPost.strokeRect(54, 34, 404, 444);
  const pGrad = ctxPost.createLinearGradient(54, 34, 458, 478);
  pGrad.addColorStop(0, '#581c87');
  pGrad.addColorStop(0.5, '#be123c');
  pGrad.addColorStop(1, '#1c1917');
  ctxPost.fillStyle = pGrad;
  ctxPost.fillRect(66, 46, 380, 420);
  // Stylized retro action explosion star
  ctxPost.fillStyle = '#facc15';
  ctxPost.beginPath();
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const r = i % 2 === 0 ? 110 : 54;
    const px = 256 + Math.cos(a) * r;
    const py = 225 + Math.sin(a) * r;
    if (i === 0) ctxPost.moveTo(px, py);
    else ctxPost.lineTo(px, py);
  }
  ctxPost.closePath();
  ctxPost.fill();
  ctxPost.fillStyle = '#18181b';
  ctxPost.font = '700 48px "Chakra Petch", sans-serif';
  ctxPost.textAlign = 'center';
  ctxPost.fillText('L.A. RUMBLE', 256, 236);
  ctxPost.fillStyle = '#fef08a';
  ctxPost.font = '700 32px "Chakra Petch", sans-serif';
  ctxPost.fillText('VIP BACKSTAGE', 256, 386);
  ctxPost.fillStyle = '#38bdf8';
  ctxPost.font = '700 22px "JetBrains Mono", monospace';
  ctxPost.fillText('PRESS [E] TO INSPECT', 256, 434);
  const secretPoster = track(finalizeTexture(cPost, maxAniso, 1, 1));

  // 20. Secret Clue #4/#5: Concealed Push-Panel / Projection Booth / EDF Stash Door
  const [cPan, ctxPan] = makeCanvas(512, 512);
  ctxPan.fillStyle = '#242936';
  ctxPan.fillRect(0, 0, 512, 512);
  ctxPan.strokeStyle = '#475569';
  ctxPan.lineWidth = 14;
  ctxPan.strokeRect(18, 18, 476, 476);
  // Recessed industrial ribs
  ctxPan.fillStyle = '#1b202b';
  for (let y = 60; y < 440; y += 56) {
    ctxPan.fillRect(46, y, 420, 26);
  }
  // Subtle glowing amber key-pad / seam clue on right edge
  ctxPan.fillStyle = '#f59e0b';
  ctxPan.fillRect(408, 224, 42, 68);
  ctxPan.fillStyle = '#fef08a';
  ctxPan.fillRect(418, 236, 22, 16);
  ctxPan.fillStyle = '#10b981';
  ctxPan.fillRect(418, 260, 22, 20);
  // Subtle stencil
  ctxPan.fillStyle = 'rgba(250, 204, 21, 0.72)';
  ctxPan.font = '700 26px "JetBrains Mono", monospace';
  ctxPan.textAlign = 'center';
  ctxPan.fillText('STAFF / EDF CACHE', 236, 266);
  const secretPanel = track(finalizeTexture(cPan, maxAniso, 1, 1));

  // 21. Procedural Realistic Blood Splatter Decals (4 Floor Pools + 3 Dripping Wall Splatters)
  const makeBloodDecal = (seed: number, withWallDrips: boolean): THREE.CanvasTexture => {
    const [c, ctx] = makeCanvas(256, 256);
    let s = seed * 16807 % 2147483647;
    const rand = () => {
      s = (s * 48271) % 2147483647;
      return (s - 1) / 2147483646;
    };

    const cx = 128 + (rand() - 0.5) * 16;
    const cy = withWallDrips ? 96 + (rand() - 0.5) * 18 : 128 + (rand() - 0.5) * 16;

    // 1. Soft dark arterial under-stain
    const baseGrad = ctx.createRadialGradient(cx, cy, 6, cx, cy, withWallDrips ? 74 : 88);
    baseGrad.addColorStop(0, 'rgba(62, 4, 7, 0.96)');
    baseGrad.addColorStop(0.45, 'rgba(118, 9, 14, 0.9)');
    baseGrad.addColorStop(0.82, 'rgba(150, 14, 18, 0.45)');
    baseGrad.addColorStop(1, 'rgba(120, 8, 12, 0)');
    ctx.fillStyle = baseGrad;
    ctx.beginPath();
    const lobes = 18;
    for (let i = 0; i <= lobes; i++) {
      const a = (i / lobes) * Math.PI * 2;
      const rad = (withWallDrips ? 34 : 44) + rand() * 34 + Math.sin(a * 3 + seed) * 10;
      const px = cx + Math.cos(a) * rad;
      const py = cy + Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();

    // 2. Organic overlapping coagulated core blobs
    const blobCount = withWallDrips ? 12 : 16;
    for (let i = 0; i < blobCount; i++) {
      const ang = rand() * Math.PI * 2;
      const dist = rand() * (withWallDrips ? 34 : 46);
      const bx = cx + Math.cos(ang) * dist;
      const by = cy + Math.sin(ang) * dist;
      const r = 10 + rand() * 24;
      const g = ctx.createRadialGradient(bx - r * 0.15, by - r * 0.15, r * 0.1, bx, by, r);
      const dark = rand() < 0.48;
      g.addColorStop(0, dark ? 'rgba(54, 3, 6, 0.96)' : 'rgba(136, 10, 15, 0.92)');
      g.addColorStop(0.7, dark ? 'rgba(92, 6, 11, 0.88)' : 'rgba(164, 14, 20, 0.78)');
      g.addColorStop(1, 'rgba(110, 8, 12, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(bx, by, r * (0.75 + rand() * 0.5), r * (0.75 + rand() * 0.5), rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. High-velocity radial impact streaks / spikes
    const streakCount = withWallDrips ? 20 : 24;
    for (let i = 0; i < streakCount; i++) {
      const ang = rand() * Math.PI * 2;
      const startR = 14 + rand() * 24;
      const len = 20 + rand() * 68;
      const sx = cx + Math.cos(ang) * startR;
      const sy = cy + Math.sin(ang) * startR;
      const ex = cx + Math.cos(ang) * (startR + len);
      const ey = cy + Math.sin(ang) * (startR + len);
      const wStart = 2.4 + rand() * 5.2;
      const px = -Math.sin(ang) * wStart;
      const py = Math.cos(ang) * wStart;

      ctx.fillStyle = rand() < 0.45 ? 'rgba(98, 7, 12, 0.88)' : 'rgba(148, 12, 18, 0.84)';
      ctx.beginPath();
      ctx.moveTo(sx + px, sy + py);
      ctx.lineTo(ex, ey);
      ctx.lineTo(sx - px, sy - py);
      ctx.closePath();
      ctx.fill();

      // Elongated satellite droplet at tip of streak
      const dropDist = startR + len + 4 + rand() * 14;
      if (dropDist < 118) {
        const dx = cx + Math.cos(ang) * dropDist;
        const dy = cy + Math.sin(ang) * dropDist;
        const dr = 1.6 + rand() * 4.4;
        ctx.fillStyle = 'rgba(132, 10, 16, 0.9)';
        ctx.beginPath();
        ctx.ellipse(dx, dy, dr * 1.45, dr * 0.82, ang, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 4. Wall gravity drips running downward (+Y on canvas = down on upright wall!)
    if (withWallDrips) {
      const dripCount = 5 + Math.floor(rand() * 5);
      for (let i = 0; i < dripCount; i++) {
        const dripX = cx + (rand() - 0.5) * 92;
        const startY = cy + (rand() - 0.25) * 28;
        const dripLen = 36 + rand() * 105;
        const endY = Math.min(246, startY + dripLen);
        const w = 1.6 + rand() * 3.4;

        const dGrad = ctx.createLinearGradient(dripX, startY, dripX, endY);
        dGrad.addColorStop(0, 'rgba(90, 6, 10, 0.92)');
        dGrad.addColorStop(0.75, 'rgba(142, 11, 17, 0.88)');
        dGrad.addColorStop(1, 'rgba(72, 4, 8, 0.95)');
        ctx.strokeStyle = dGrad;
        ctx.lineWidth = w;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(dripX, startY);
        const midX = dripX + (rand() - 0.5) * 5;
        ctx.quadraticCurveTo(midX, (startY + endY) * 0.5, dripX + (rand() - 0.5) * 3, endY);
        ctx.stroke();

        // Bulbous droplet bead at bottom of drip
        ctx.fillStyle = 'rgba(102, 7, 12, 0.96)';
        ctx.beginPath();
        ctx.ellipse(dripX, endY, w * 0.95, w * 1.35, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 5. Fine atomized blood mist speckles around impact perimeter
    for (let i = 0; i < 65; i++) {
      const ang = rand() * Math.PI * 2;
      const dist = 26 + rand() * 94;
      const mx = cx + Math.cos(ang) * dist;
      const my = cy + Math.sin(ang) * dist;
      if (mx < 4 || mx > 252 || my < 4 || my > 252) continue;
      const r = 0.8 + rand() * 2.5;
      ctx.fillStyle = `rgba(${105 + Math.floor(rand() * 55)}, ${6 + Math.floor(rand() * 10)}, ${10 + Math.floor(rand() * 10)}, ${0.55 + rand() * 0.38})`;
      ctx.beginPath();
      ctx.arc(mx, my, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 6. Subtle wet arterial glossy highlight fleck in core
    ctx.fillStyle = 'rgba(225, 48, 56, 0.24)';
    ctx.beginPath();
    ctx.ellipse(cx - 8, cy - 10, 14, 7, -0.4, 0, Math.PI * 2);
    ctx.fill();

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.anisotropy = maxAniso;
    tex.needsUpdate = true;
    return track(tex);
  };

  const bloodFloorDecals = [
    makeBloodDecal(101, false),
    makeBloodDecal(237, false),
    makeBloodDecal(419, false),
    makeBloodDecal(673, false),
  ];
  const bloodWallDecals = [
    makeBloodDecal(811, true),
    makeBloodDecal(953, true),
    makeBloodDecal(1129, true),
  ];

  // 22. Iconic 1996 Duke Nukem 3D E1L1 Hollywood Dusk/Night L.A. Sky Dome
  const [cDome, ctxDome] = makeCanvas(1024, 512);
  const domeGrad = ctxDome.createLinearGradient(0, 0, 0, 512);
  domeGrad.addColorStop(0.0, '#070818');
  domeGrad.addColorStop(0.24, '#111232');
  domeGrad.addColorStop(0.42, '#2d1642');
  domeGrad.addColorStop(0.51, '#6e2144');
  domeGrad.addColorStop(0.56, '#c44b2b');
  domeGrad.addColorStop(0.60, '#2a1228');
  domeGrad.addColorStop(1.0, '#090912');
  ctxDome.fillStyle = domeGrad;
  ctxDome.fillRect(0, 0, 1024, 512);
  // Subtle twinkling L.A. night stars above smog layer
  for (let i = 0; i < 190; i++) {
    const sx = Math.random() * 1024;
    const sy = Math.random() * 215;
    const a = 0.25 + Math.random() * 0.7;
    ctxDome.fillStyle = `rgba(235, 240, 255, ${a})`;
    const sz = Math.random() > 0.85 ? 2.2 : 1.3;
    ctxDome.fillRect(sx, sy, sz, sz);
  }
  // Atmospheric purple/orange dusk cloud streaks
  for (let c = 0; c < 18; c++) {
    const cx = Math.random() * 1024;
    const cy = 175 + Math.random() * 90;
    const cw = 90 + Math.random() * 180;
    const ch = 12 + Math.random() * 26;
    const cg = ctxDome.createRadialGradient(cx, cy, 4, cx, cy, cw * 0.55);
    cg.addColorStop(0, c % 2 === 0 ? 'rgba(230, 92, 58, 0.22)' : 'rgba(130, 52, 138, 0.25)');
    cg.addColorStop(1, 'rgba(30, 10, 35, 0)');
    ctxDome.fillStyle = cg;
    ctxDome.fillRect(cx - cw, cy - ch, cw * 2, ch * 2);
  }
  // Glowing crescent/full smog moon
  const moonGlow = ctxDome.createRadialGradient(740, 118, 6, 740, 118, 72);
  moonGlow.addColorStop(0, 'rgba(255, 240, 200, 0.95)');
  moonGlow.addColorStop(0.22, 'rgba(255, 210, 150, 0.45)');
  moonGlow.addColorStop(1, 'rgba(120, 60, 110, 0)');
  ctxDome.fillStyle = moonGlow;
  ctxDome.beginPath();
  ctxDome.arc(740, 118, 72, 0, Math.PI * 2);
  ctxDome.fill();
  ctxDome.fillStyle = '#fff5d6';
  ctxDome.beginPath();
  ctxDome.arc(740, 118, 16, 0, Math.PI * 2);
  ctxDome.fill();
  // Distant Hollywood Hills ridge silhouette along horizon (y ~ 260-300)
  ctxDome.fillStyle = '#120b1d';
  ctxDome.beginPath();
  ctxDome.moveTo(0, 330);
  for (let x = 0; x <= 1024; x += 16) {
    const hill =
      Math.sin((x / 1024) * Math.PI * 6) * 18 +
      Math.cos((x / 1024) * Math.PI * 14) * 9 +
      Math.sin((x / 1024) * Math.PI * 2 + 1.2) * 14;
    ctxDome.lineTo(x, 286 - Math.abs(hill));
  }
  ctxDome.lineTo(1024, 340);
  ctxDome.closePath();
  ctxDome.fill();
  // Subtle iconic "HOLLYWOOD" hillside letters on the northern horizon ridge!
  ctxDome.fillStyle = 'rgba(255, 240, 210, 0.48)';
  ctxDome.font = '700 13px "Chakra Petch", sans-serif';
  ctxDome.textAlign = 'center';
  ctxDome.fillText('H O L L Y W O O D', 260, 276);
  const skyDome = track(finalizeTexture(cDome, maxAniso, 1, 1));
  skyDome.wrapT = THREE.ClampToEdgeWrapping;

  // 23. Extra 1990s Hollywood Cinema Display Posters
  const makeMoviePoster = (title: string, sub: string, c1: string, c2: string, accent: string) => {
    const [cp, ctxp] = makeCanvas(256, 384);
    const g = ctxp.createLinearGradient(0, 0, 256, 384);
    g.addColorStop(0, c1);
    g.addColorStop(1, c2);
    ctxp.fillStyle = g;
    ctxp.fillRect(0, 0, 256, 384);
    ctxp.strokeStyle = '#d4a138';
    ctxp.lineWidth = 10;
    ctxp.strokeRect(5, 5, 246, 374);
    // Retro sunburst emblem
    ctxp.fillStyle = accent;
    ctxp.beginPath();
    ctxp.arc(128, 170, 68, 0, Math.PI * 2);
    ctxp.fill();
    ctxp.fillStyle = '#140c18';
    ctxp.beginPath();
    ctxp.moveTo(96, 232);
    ctxp.lineTo(128, 108);
    ctxp.lineTo(160, 232);
    ctxp.closePath();
    ctxp.fill();
    ctxp.fillStyle = '#fef08a';
    ctxp.font = '700 28px "Chakra Petch", sans-serif';
    ctxp.textAlign = 'center';
    ctxp.fillText(title, 128, 66);
    ctxp.fillStyle = '#ffffff';
    ctxp.font = '700 18px "JetBrains Mono", monospace';
    ctxp.fillText(sub, 128, 326);
    return track(finalizeTexture(cp, maxAniso, 1, 1));
  };
  const posterB = makeMoviePoster('CYBER COP 96', 'RATED R · 70MM', '#0f172a', '#7c2d12', '#f97316');
  const posterC = makeMoviePoster('MARS ATTACK!', 'NOW PLAYING', '#3b0764', '#881337', '#22d3ee');

  // 24. Authentic 1996 Hand-Painted Enemy Sprite Textures + Shared 8-Angle GPU Atlas
  const [atlasCanvas, atlasCtx] = makeCanvas(
    ENEMY_ATLAS_COLS * ENEMY_ATLAS_CELL,
    ENEMY_ATLAS_ROWS * ENEMY_ATLAS_CELL,
  );
  atlasCtx.clearRect(0, 0, atlasCanvas.width, atlasCanvas.height);
  const enemySpriteAtlas = new THREE.CanvasTexture(atlasCanvas);
  enemySpriteAtlas.colorSpace = THREE.SRGBColorSpace;
  enemySpriteAtlas.wrapS = THREE.ClampToEdgeWrapping;
  enemySpriteAtlas.wrapT = THREE.ClampToEdgeWrapping;
  enemySpriteAtlas.magFilter = THREE.NearestFilter;
  enemySpriteAtlas.minFilter = THREE.LinearFilter;
  enemySpriteAtlas.generateMipmaps = false;
  enemySpriteAtlas.anisotropy = 1;
  track(enemySpriteAtlas);

  const [atlasPoseCanvas, atlasPoseCtx] = makeCanvas(ENEMY_ATLAS_CELL, ENEMY_ATLAS_CELL);
  const [atlasRearCanvas, atlasRearCtx] = makeCanvas(ENEMY_ATLAS_CELL, ENEMY_ATLAS_CELL);

  const drawRearSilhouetteOverlay = (
    ctx: CanvasRenderingContext2D,
    type: EnemyType | 'hero',
    isOblique: boolean,
  ): void => {
    const cx = ENEMY_ATLAS_CELL * 0.5 + (isOblique ? -4 : 0);
    ctx.save();
    if (type === 'hero') {
      // Red bandana tails & armored tactical vest backplate
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(cx - 10, 14, 20, 12);
      ctx.fillRect(cx + 2, 24, 6, 12);
      ctx.fillStyle = '#334155';
      ctx.fillRect(cx - 18, 34, 36, 38);
      ctx.fillStyle = '#eab308';
      ctx.fillRect(cx - 14, 40, 28, 6);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(cx - 10, 48, 20, 18);
    } else if (type === 'trooper') {
      // Twin rocket jetpack canisters & dark lizard helmet shell
      ctx.fillStyle = '#334155';
      ctx.fillRect(cx - 18, 34, 36, 38);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(cx - 16, 36, 12, 34);
      ctx.fillRect(cx + 4, 36, 12, 34);
      ctx.fillStyle = '#f97316';
      ctx.fillRect(cx - 14, 68, 8, 6);
      ctx.fillRect(cx + 6, 68, 8, 6);
      ctx.fillStyle = '#15803d';
      ctx.fillRect(cx - 11, 14, 22, 20);
    } else if (type === 'pigcop') {
      // LARD tactical vest backplate + brass shotgun shell bandolier + curly tail
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(cx - 22, 34, 44, 42);
      ctx.fillStyle = '#facc15';
      ctx.font = 'bold 9px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('LARD', cx, 50);
      ctx.fillStyle = '#dc2626';
      for (let i = -2; i <= 2; i++) {
        ctx.fillRect(cx + i * 7 - 2, 56, 4, 9);
      }
      ctx.strokeStyle = '#fb7185';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, 82, 6, 0, Math.PI * 1.5);
      ctx.stroke();
    } else if (type === 'octabrain') {
      // Dorsal brain ridges & dark spine ridge (occludes front face/eyes)
      ctx.fillStyle = '#4c1d95';
      ctx.beginPath();
      ctx.ellipse(cx, 44, 28, 28, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#a78bfa';
      ctx.lineWidth = 3;
      for (let r = -1; r <= 1; r++) {
        ctx.beginPath();
        ctx.moveTo(cx + r * 9, 20);
        ctx.lineTo(cx + r * 11, 68);
        ctx.stroke();
      }
    } else if (type === 'enforcer') {
      // Reptilian dorsal spine & shoulder launcher backplate
      ctx.fillStyle = '#18181b';
      ctx.fillRect(cx - 20, 38, 40, 40);
      ctx.fillStyle = '#b45309';
      for (let s = 0; s < 4; s++) {
        ctx.fillRect(cx - 4, 22 + s * 14, 8, 10);
      }
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(cx - 12, 48, 24, 6);
    } else if (type === 'commander') {
      // Imperial rear cape carapace & glowing antigrav thruster core
      ctx.fillStyle = '#2e1065';
      ctx.fillRect(cx - 26, 26, 52, 62);
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 3;
      ctx.strokeRect(cx - 20, 32, 40, 48);
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(cx, 66, 9, 0, Math.PI * 2);
      ctx.fill();
    } else if (type === 'sentry') {
      // Rear exhaust vent grille & dual amber thrusters (no front scanner eye)
      ctx.fillStyle = '#1c1917';
      ctx.fillRect(cx - 28, 50, 56, 38);
      ctx.fillStyle = '#f97316';
      ctx.fillRect(cx - 22, 62, 14, 12);
      ctx.fillRect(cx + 8, 62, 14, 12);
      ctx.fillStyle = '#71717a';
      ctx.fillRect(cx - 2, 24, 4, 26);
    } else if (type === 'boss') {
      // Colossal twin bio-coolant exhaust stacks & dorsal titanium spine
      ctx.fillStyle = '#18181b';
      ctx.fillRect(cx - 32, 32, 64, 56);
      ctx.fillStyle = '#52525b';
      ctx.fillRect(cx - 28, 22, 16, 44);
      ctx.fillRect(cx + 12, 22, 16, 44);
      ctx.fillStyle = '#22c55e';
      ctx.fillRect(cx - 24, 28, 8, 30);
      ctx.fillRect(cx + 16, 28, 8, 30);
      ctx.fillStyle = '#eab308';
      ctx.fillRect(cx - 8, 38, 16, 44);
    }
    ctx.restore();
  };

  const populateAtlasRow = (
    row: number,
    type: EnemyType | 'hero',
    srcCanvas: HTMLCanvasElement,
  ): void => {
    const cell = ENEMY_ATLAS_CELL;
    const pad = 2;
    const inner = cell - pad * 2;
    const sw = srcCanvas.width;
    const sh = srcCanvas.height;
    const splitY = Math.round(sh * 0.62);

    // Clear entire row before stamping all 16 directional + stride cells
    atlasCtx.clearRect(0, row * cell, ENEMY_ATLAS_COLS * cell, cell);

    for (let dirBin = 0; dirBin < 8; dirBin++) {
      // Symmetry mapping: bins 5,6,7 mirror bins 3,2,1 horizontally
      const baseBin = dirBin > 4 ? 8 - dirBin : dirBin;
      const mirrorX = dirBin > 4;
      const isBack = baseBin === 4;
      const isRearOblique = baseBin === 3;
      const isProfile = baseBin === 2;
      const isFrontOblique = baseBin === 1;

      const widthScale = isProfile ? 0.68 : isFrontOblique || isRearOblique ? 0.86 : 1.0;
      const drawW = inner * widthScale;
      const drawX = (cell - drawW) * 0.5;

      for (let stride = 0; stride < 2; stride++) {
        atlasPoseCtx.clearRect(0, 0, cell, cell);

        // Build stride-animated sprite pose in cell space (upper bob + alternating lower stride)
        const bobY = stride === 1 ? -2.5 : 0;
        const leftLegY = stride === 0 ? -3.5 : 2.5;
        const rightLegY = stride === 0 ? 2.5 : -3.5;
        const leftLegX = stride === 0 ? -2.5 : 1.5;
        const rightLegX = stride === 0 ? 1.5 : -2.5;

        const destSplitY = pad + inner * 0.62;
        const upperH = inner * 0.62;
        const lowerH = inner * 0.38;

        atlasPoseCtx.save();
        if (mirrorX) {
          atlasPoseCtx.translate(cell, 0);
          atlasPoseCtx.scale(-1, 1);
        }

        // Upper torso/head
        atlasPoseCtx.drawImage(
          srcCanvas,
          0,
          0,
          sw,
          splitY,
          drawX,
          pad + bobY,
          drawW,
          upperH + 1,
        );

        if (type === 'sentry') {
          // Sentry crawler track shift
          const trackShift = stride === 1 ? 2 : 0;
          atlasPoseCtx.drawImage(
            srcCanvas,
            0,
            splitY,
            sw,
            sh - splitY,
            drawX + (stride === 1 ? 1.5 : -1.5),
            destSplitY + trackShift,
            drawW,
            lowerH - 2,
          );
        } else {
          // Alternating left & right half legs/tentacles
          atlasPoseCtx.drawImage(
            srcCanvas,
            0,
            splitY,
            sw * 0.5,
            sh - splitY,
            drawX + leftLegX,
            destSplitY + leftLegY,
            drawW * 0.5,
            lowerH - 2,
          );
          atlasPoseCtx.drawImage(
            srcCanvas,
            sw * 0.5,
            splitY,
            sw * 0.5,
            sh - splitY,
            drawX + drawW * 0.5 + rightLegX,
            destSplitY + rightLegY,
            drawW * 0.5,
            lowerH - 2,
          );
        }

        // Directional shading so angles read clearly in 3D space
        if (isFrontOblique || isProfile) {
          atlasPoseCtx.globalCompositeOperation = 'source-atop';
          const grad = atlasPoseCtx.createLinearGradient(drawX, 0, drawX + drawW, 0);
          grad.addColorStop(0, isProfile ? 'rgba(0,0,0,0.42)' : 'rgba(0,0,0,0.22)');
          grad.addColorStop(0.65, 'rgba(0,0,0,0)');
          grad.addColorStop(1, 'rgba(255,255,255,0.06)');
          atlasPoseCtx.fillStyle = grad;
          atlasPoseCtx.fillRect(0, 0, cell, cell);
          atlasPoseCtx.globalCompositeOperation = 'source-over';
        } else if (isBack || isRearOblique) {
          atlasPoseCtx.globalCompositeOperation = 'source-atop';
          atlasPoseCtx.fillStyle = isBack ? 'rgba(8, 10, 18, 0.48)' : 'rgba(8, 10, 18, 0.34)';
          atlasPoseCtx.fillRect(0, 0, cell, cell);
          atlasPoseCtx.globalCompositeOperation = 'source-over';

          // Stamp type-specific backpack / vest / dorsal spine overlay clipped inside sprite alpha
          atlasRearCtx.clearRect(0, 0, cell, cell);
          atlasRearCtx.drawImage(atlasPoseCanvas, 0, 0);
          atlasRearCtx.globalCompositeOperation = 'source-atop';
          drawRearSilhouetteOverlay(atlasRearCtx, type, isRearOblique);
          atlasRearCtx.globalCompositeOperation = 'source-over';
          atlasPoseCtx.clearRect(0, 0, cell, cell);
          atlasPoseCtx.drawImage(atlasRearCanvas, 0, 0);
        }

        atlasPoseCtx.restore();

        const col = dirBin * 2 + stride;
        atlasCtx.drawImage(atlasPoseCanvas, col * cell, row * cell);
      }
    }
    enemySpriteAtlas.needsUpdate = true;
  };

  const populateAtlasEnemyRow = (type: EnemyType, srcCanvas: HTMLCanvasElement): void => {
    populateAtlasRow(ENEMY_ATLAS_ROW[type], type, srcCanvas);
  };

  const makeChromaSpriteTexture = (
    enemyType: EnemyType,
    imgUrl: string,
    keyMode: 'green' | 'magenta',
    outW: number,
    outH: number,
  ): THREE.CanvasTexture => {
    const [sc, sctx] = makeCanvas(outW, outH);
    // Pre-populate synchronous fallback silhouette in atlas until async sprite image finishes loading
    sctx.fillStyle = enemyType === 'pigcop' ? '#334155' : enemyType === 'octabrain' ? '#6b21a8' : '#15803d';
    sctx.fillRect(outW * 0.25, outH * 0.14, outW * 0.5, outH * 0.78);
    populateAtlasEnemyRow(enemyType, sc);
    sctx.clearRect(0, 0, outW, outH);
    const tex = new THREE.CanvasTexture(sc);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.anisotropy = maxAniso;

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      sctx.clearRect(0, 0, outW, outH);
      sctx.drawImage(img, 0, 0, outW, outH);
      const imgData = sctx.getImageData(0, 0, outW, outH);
      const data = imgData.data;
      const total = outW * outH;

      // Pixel predicate: matches bright chroma background
      const isBgColor = (idx4: number, strict: boolean): boolean => {
        const r = data[idx4];
        const g = data[idx4 + 1];
        const b = data[idx4 + 2];
        if (keyMode === 'green') {
          const margin = strict ? 1.32 : 1.15;
          const minG = strict ? 120 : 88;
          return g >= minG && g > r * margin && g > b * margin && g - Math.max(r, b) > (strict ? 45 : 22);
        } else {
          // Magenta (#FF00FF): high R & B, low G
          const minRB = strict ? 120 : 88;
          const rbMin = Math.min(r, b);
          return rbMin >= minRB && rbMin - g > (strict ? 50 : 24) && Math.abs(r - b) < 90;
        }
      };

      // BFS flood-fill from all 4 edges so interior pixels are NEVER accidentally erased!
      const visited = new Uint8Array(total);
      const isBg = new Uint8Array(total);
      const queue = new Int32Array(total);
      let qHead = 0;
      let qTail = 0;

      const pushIfBg = (x: number, y: number) => {
        const p = y * outW + x;
        if (visited[p]) return;
        if (isBgColor(p * 4, false)) {
          visited[p] = 1;
          isBg[p] = 1;
          queue[qTail++] = p;
        }
      };

      for (let x = 0; x < outW; x++) {
        pushIfBg(x, 0);
        pushIfBg(x, outH - 1);
      }
      for (let y = 0; y < outH; y++) {
        pushIfBg(0, y);
        pushIfBg(outW - 1, y);
      }

      while (qHead < qTail) {
        const p = queue[qHead++];
        const x = p % outW;
        const y = (p - x) / outW;
        if (x > 0) pushIfBg(x - 1, y);
        if (x + 1 < outW) pushIfBg(x + 1, y);
        if (y > 0) pushIfBg(x, y - 1);
        if (y + 1 < outH) pushIfBg(x, y + 1);
      }

      // Also catch enclosed holes between legs/arms/tentacles that are strictly pure chroma background
      for (let p = 0; p < total; p++) {
        if (!isBg[p] && isBgColor(p * 4, true)) {
          isBg[p] = 1;
        }
      }

      // Clear background pixels & despill 2px border halo so dark outlines stay razor crisp!
      for (let p = 0; p < total; p++) {
        const i4 = p * 4;
        if (isBg[p]) {
          data[i4 + 3] = 0;
        } else {
          // Check if adjacent to background -> remove green/magenta edge spill
          const x = p % outW;
          const y = (p - x) / outW;
          let nearBg = false;
          for (let dy = -2; dy <= 2 && !nearBg; dy++) {
            const ny = y + dy;
            if (ny < 0 || ny >= outH) continue;
            for (let dx = -2; dx <= 2; dx++) {
              const nx = x + dx;
              if (nx >= 0 && nx < outW && isBg[ny * outW + nx]) {
                nearBg = true;
                break;
              }
            }
          }
          if (nearBg) {
            if (keyMode === 'green') {
              const maxRB = Math.max(data[i4], data[i4 + 2]);
              if (data[i4 + 1] > maxRB + 12) {
                data[i4 + 1] = Math.min(data[i4 + 1], maxRB);
              }
            } else {
              const g = data[i4 + 1];
              if (data[i4] > g + 35 && data[i4 + 2] > g + 35) {
                data[i4] = Math.min(data[i4], g + 22);
                data[i4 + 2] = Math.min(data[i4 + 2], g + 22);
              }
            }
          }
        }
      }

      sctx.putImageData(imgData, 0, 0);
      tex.needsUpdate = true;
      populateAtlasEnemyRow(enemyType, sc);
    };
    img.src = imgUrl;
    return track(tex);
  };

  const makeProceduralEnemySprite = (
    kind: 'enforcer' | 'commander' | 'sentry' | 'boss',
    outW: number,
    outH: number,
  ): THREE.CanvasTexture => {
    const [sc, sctx] = makeCanvas(outW, outH);
    sctx.clearRect(0, 0, outW, outH);

    if (kind === 'enforcer') {
      // 1. Shadow beneath feet
      sctx.fillStyle = 'rgba(0,0,0,0.55)';
      sctx.beginPath();
      sctx.ellipse(outW * 0.5, outH * 0.94, outW * 0.35, 18, 0, 0, Math.PI * 2);
      sctx.fill();

      // 2. Heavy armored cyber-reptilian legs & clawed combat boots
      sctx.fillStyle = '#1c1917';
      sctx.fillRect(118, 330, 52, 130);
      sctx.fillRect(214, 330, 52, 130);
      // Copper/steel armor greaves
      sctx.fillStyle = '#78350f';
      sctx.fillRect(114, 350, 56, 85);
      sctx.fillRect(214, 350, 56, 85);
      sctx.fillStyle = '#b45309';
      sctx.fillRect(118, 360, 48, 65);
      sctx.fillRect(218, 360, 48, 65);
      // Steel clawed boots
      sctx.fillStyle = '#3f3f46';
      sctx.fillRect(100, 455, 76, 26);
      sctx.fillRect(208, 455, 76, 26);
      sctx.fillStyle = '#71717a';
      sctx.fillRect(100, 455, 76, 8);
      sctx.fillRect(208, 455, 76, 8);

      // 3. Torso & Cyber-Armor
      sctx.fillStyle = '#14532d'; // Scaled muscular reptilian flesh
      sctx.fillRect(124, 175, 136, 175);
      // Heavy tactical gunmetal plate
      sctx.fillStyle = '#27272a';
      sctx.fillRect(132, 185, 120, 135);
      sctx.fillStyle = '#52525b';
      sctx.fillRect(138, 195, 108, 115);
      // Hazard/rank red chevrons on chest plate
      sctx.fillStyle = '#dc2626';
      sctx.fillRect(152, 225, 80, 12);
      sctx.fillRect(162, 245, 60, 10);
      // Cybernetic power core valve
      sctx.fillStyle = '#f59e0b';
      sctx.beginPath();
      sctx.arc(192, 280, 14, 0, Math.PI * 2);
      sctx.fill();
      sctx.fillStyle = '#fef08a';
      sctx.beginPath();
      sctx.arc(192, 280, 6, 0, Math.PI * 2);
      sctx.fill();

      // 4. Left Arm with Shoulder Grenade Launcher Pod
      sctx.fillStyle = '#1e293b';
      sctx.fillRect(68, 165, 64, 52); // Pod box
      sctx.fillStyle = '#dc2626'; // Grenade warheads loaded in tubes
      sctx.beginPath();
      sctx.arc(84, 185, 8, 0, Math.PI * 2);
      sctx.arc(104, 185, 8, 0, Math.PI * 2);
      sctx.arc(94, 202, 8, 0, Math.PI * 2);
      sctx.fill();
      // Arm & cybernetic claw
      sctx.fillStyle = '#14532d';
      sctx.fillRect(78, 218, 42, 95);
      sctx.fillStyle = '#52525b';
      sctx.fillRect(72, 305, 48, 38);

      // 5. Right Arm with Heavy Rotary Assault Cannon
      sctx.fillStyle = '#14532d';
      sctx.fillRect(260, 180, 48, 85);
      sctx.fillStyle = '#18181b';
      sctx.fillRect(270, 245, 65, 85); // Receiver
      sctx.fillStyle = '#71717a';
      sctx.fillRect(290, 310, 18, 105); // Triple barrels
      sctx.fillRect(310, 310, 18, 105);
      sctx.fillRect(300, 325, 18, 95);
      // Muzzle shroud clamp
      sctx.fillStyle = '#eab308';
      sctx.fillRect(285, 380, 48, 16);

      // 6. Brutal Horned Alien Head & Glowing Cyber Visor
      sctx.fillStyle = '#15803d';
      sctx.fillRect(152, 78, 80, 102);
      // Horns
      sctx.fillStyle = '#78350f';
      sctx.beginPath();
      sctx.moveTo(152, 95);
      sctx.lineTo(125, 45);
      sctx.lineTo(162, 78);
      sctx.closePath();
      sctx.fill();
      sctx.beginPath();
      sctx.moveTo(232, 95);
      sctx.lineTo(259, 45);
      sctx.lineTo(222, 78);
      sctx.closePath();
      sctx.fill();
      // Jagged teeth snarl
      sctx.fillStyle = '#18181b';
      sctx.fillRect(166, 145, 52, 22);
      sctx.fillStyle = '#fef08a';
      for (let t = 0; t < 5; t++) {
        sctx.fillRect(170 + t * 9, 146, 4, 8);
        sctx.fillRect(174 + t * 9, 157, 4, 8);
      }
      // Glowing Cyan/Red Cyber Visor
      sctx.fillStyle = '#06b6d4';
      sctx.fillRect(158, 106, 68, 16);
      sctx.fillStyle = '#67e8f9';
      sctx.fillRect(164, 110, 56, 8);
      sctx.fillStyle = '#ffffff';
      sctx.fillRect(176, 112, 16, 4);

      // 7. Dark 1996 retro pixel outline stroke
      sctx.strokeStyle = '#000000';
      sctx.lineWidth = 4;
      sctx.strokeRect(124, 175, 136, 175);
      sctx.strokeRect(152, 78, 80, 102);
      sctx.strokeRect(118, 330, 52, 130);
      sctx.strokeRect(214, 330, 52, 130);
    } else if (kind === 'commander') {
      // 1. Floating Psionic Overlord Thruster / Energy Plume
      const plume = sctx.createRadialGradient(outW * 0.5, 340, 12, outW * 0.5, 360, 68);
      plume.addColorStop(0, 'rgba(56, 189, 248, 0.95)');
      plume.addColorStop(0.4, 'rgba(168, 85, 247, 0.65)');
      plume.addColorStop(1, 'rgba(147, 51, 234, 0)');
      sctx.fillStyle = plume;
      sctx.beginPath();
      sctx.ellipse(outW * 0.5, 350, 78, 48, 0, 0, Math.PI * 2);
      sctx.fill();

      // Lower antigrav repulsor coils & hanging sensory tendrils
      sctx.fillStyle = '#1e1b4b';
      sctx.fillRect(165, 275, 90, 48);
      sctx.fillStyle = '#38bdf8';
      sctx.fillRect(175, 290, 70, 14);
      sctx.strokeStyle = '#818cf8';
      sctx.lineWidth = 5;
      for (let t = 0; t < 6; t++) {
        sctx.beginPath();
        sctx.moveTo(160 + t * 20, 315);
        sctx.quadraticCurveTo(150 + t * 22, 350, 162 + t * 19, 395);
        sctx.stroke();
      }

      // 2. Imperial Royal Violet & Gold Body Carapace
      sctx.fillStyle = '#3b0764';
      sctx.fillRect(145, 115, 130, 168);
      sctx.fillStyle = '#581c87';
      sctx.fillRect(155, 125, 110, 148);
      // Gold ornate chest glyphs & power conduits
      sctx.strokeStyle = '#fbbf24';
      sctx.lineWidth = 6;
      sctx.strokeRect(165, 140, 90, 115);
      sctx.fillStyle = '#ef4444';
      sctx.beginPath();
      sctx.arc(210, 195, 18, 0, Math.PI * 2);
      sctx.fill();
      sctx.fillStyle = '#fef08a';
      sctx.beginPath();
      sctx.arc(210, 195, 8, 0, Math.PI * 2);
      sctx.fill();

      // 3. Curved Floating Pauldrons
      sctx.fillStyle = '#b45309';
      sctx.fillRect(72, 100, 76, 70);
      sctx.fillRect(272, 100, 76, 70);
      sctx.fillStyle = '#f59e0b';
      sctx.fillRect(80, 110, 60, 50);
      sctx.fillRect(280, 110, 60, 50);

      // 4. Twin Plasma Cannon Gauntlets
      sctx.fillStyle = '#18181b';
      sctx.fillRect(85, 175, 52, 95);
      sctx.fillRect(283, 175, 52, 95);
      sctx.fillStyle = '#38bdf8';
      sctx.fillRect(95, 260, 32, 28);
      sctx.fillRect(293, 260, 32, 28);
      sctx.fillStyle = '#a855f7';
      sctx.fillRect(99, 270, 24, 14);
      sctx.fillRect(297, 270, 24, 14);

      // 5. Majestic Horned Alien Cranium & Triple Crimson Psionic Eyes
      sctx.fillStyle = '#4c1d95';
      sctx.fillRect(165, 38, 90, 85);
      // Triple gold horns
      sctx.fillStyle = '#f59e0b';
      sctx.beginPath();
      sctx.moveTo(170, 45);
      sctx.lineTo(135, 12);
      sctx.lineTo(185, 38);
      sctx.closePath();
      sctx.fill();
      sctx.beginPath();
      sctx.moveTo(250, 45);
      sctx.lineTo(285, 12);
      sctx.lineTo(235, 38);
      sctx.closePath();
      sctx.fill();
      sctx.beginPath();
      sctx.moveTo(200, 38);
      sctx.lineTo(210, 5);
      sctx.lineTo(220, 38);
      sctx.closePath();
      sctx.fill();

      // Triple Psionic Eyes
      sctx.fillStyle = '#ef4444';
      sctx.beginPath();
      sctx.arc(190, 80, 7, 0, Math.PI * 2);
      sctx.arc(230, 80, 7, 0, Math.PI * 2);
      sctx.arc(210, 64, 8, 0, Math.PI * 2);
      sctx.fill();
      sctx.fillStyle = '#fef08a';
      sctx.beginPath();
      sctx.arc(190, 80, 3, 0, Math.PI * 2);
      sctx.arc(230, 80, 3, 0, Math.PI * 2);
      sctx.arc(210, 64, 4, 0, Math.PI * 2);
      sctx.fill();
    } else if (kind === 'sentry') {
      // Sentry Drone (320x240): Low wedge hover/crawler drone
      sctx.fillStyle = 'rgba(0,0,0,0.6)';
      sctx.beginPath();
      sctx.ellipse(outW * 0.5, 215, 110, 16, 0, 0, Math.PI * 2);
      sctx.fill();

      // Armored Tracked Flanks
      sctx.fillStyle = '#1c1917';
      sctx.fillRect(36, 138, 62, 70);
      sctx.fillRect(222, 138, 62, 70);
      sctx.fillStyle = '#44403c';
      sctx.fillRect(42, 144, 50, 58);
      sctx.fillRect(228, 144, 50, 58);
      // Track wheels & sprockets
      sctx.fillStyle = '#a8a29e';
      for (let w = 0; w < 3; w++) {
        sctx.beginPath();
        sctx.arc(54 + w * 14, 185, 5, 0, Math.PI * 2);
        sctx.arc(240 + w * 14, 185, 5, 0, Math.PI * 2);
        sctx.fill();
      }

      // Main Wedge Armored Chassis
      sctx.fillStyle = '#292524';
      sctx.fillRect(82, 118, 156, 82);
      sctx.fillStyle = '#3f3f46';
      sctx.fillRect(92, 128, 136, 64);
      // Yellow/Black Hazard Warning Stripe along front bumper
      sctx.fillStyle = '#eab308';
      sctx.fillRect(86, 186, 148, 16);
      sctx.fillStyle = '#18181b';
      for (let s = 0; s < 7; s++) {
        sctx.beginPath();
        sctx.moveTo(92 + s * 20, 186);
        sctx.lineTo(102 + s * 20, 186);
        sctx.lineTo(94 + s * 20, 202);
        sctx.lineTo(84 + s * 20, 202);
        sctx.closePath();
        sctx.fill();
      }

      // Twin Micro-Chain Guns protruding from flanks
      sctx.fillStyle = '#71717a';
      sctx.fillRect(68, 162, 18, 28);
      sctx.fillRect(234, 162, 18, 28);
      sctx.fillStyle = '#18181b';
      sctx.fillRect(65, 188, 22, 14);
      sctx.fillRect(233, 188, 22, 14);

      // Hemispherical Scanner Turret Dome
      sctx.fillStyle = '#18181b';
      sctx.beginPath();
      sctx.arc(160, 122, 36, Math.PI, 0, false);
      sctx.fill();
      // Glowing Red/Amber Optical Eye
      sctx.fillStyle = '#dc2626';
      sctx.beginPath();
      sctx.arc(160, 115, 18, 0, Math.PI * 2);
      sctx.fill();
      sctx.fillStyle = '#fbbf24';
      sctx.beginPath();
      sctx.arc(160, 115, 8, 0, Math.PI * 2);
      sctx.fill();

      // Top Warning Siren/Beacon (blinks during self-destruct windup!)
      sctx.fillStyle = '#ef4444';
      sctx.fillRect(152, 68, 16, 18);
      sctx.fillStyle = '#fef08a';
      sctx.fillRect(155, 72, 10, 10);
      sctx.fillStyle = '#71717a';
      sctx.fillRect(148, 86, 24, 6);
    } else if (kind === 'boss') {
      // 512x512 CYBER-OVERLORD BIO-REACTOR BOSS
      sctx.fillStyle = 'rgba(0,0,0,0.65)';
      sctx.beginPath();
      sctx.ellipse(256, 480, 210, 28, 0, 0, Math.PI * 2);
      sctx.fill();

      // Colossal Hydraulic Armored Greaves & Steel Stompers
      sctx.fillStyle = '#18181b';
      sctx.fillRect(138, 330, 84, 138);
      sctx.fillRect(290, 330, 84, 138);
      sctx.fillStyle = '#27272a';
      sctx.fillRect(144, 342, 72, 116);
      sctx.fillRect(296, 342, 72, 116);
      sctx.fillStyle = '#52525b';
      sctx.fillRect(120, 452, 115, 34);
      sctx.fillRect(278, 452, 115, 34);

      // Colossal Cyber-Plated Torso
      sctx.fillStyle = '#1c1917';
      sctx.fillRect(140, 135, 232, 210);
      sctx.fillStyle = '#292524';
      sctx.fillRect(152, 148, 208, 185);

      // Giant Glowing Bio-Reactor Core in Chest!
      const coreGrad = sctx.createRadialGradient(256, 230, 12, 256, 230, 68);
      coreGrad.addColorStop(0, '#ecfccb');
      coreGrad.addColorStop(0.3, '#84cc16');
      coreGrad.addColorStop(0.7, '#15803d');
      coreGrad.addColorStop(1, '#052e16');
      sctx.fillStyle = coreGrad;
      sctx.beginPath();
      sctx.arc(256, 230, 58, 0, Math.PI * 2);
      sctx.fill();
      // Heavy Steel Containment Grille over reactor core
      sctx.fillStyle = '#18181b';
      sctx.fillRect(250, 172, 12, 116);
      sctx.fillRect(198, 224, 116, 12);
      sctx.strokeStyle = '#facc15';
      sctx.lineWidth = 6;
      sctx.strokeRect(196, 170, 120, 120);

      // Massive Heavy Dual Shoulder Plasma Autocannons
      sctx.fillStyle = '#27272a';
      sctx.fillRect(52, 115, 96, 108);
      sctx.fillRect(364, 115, 96, 108);
      sctx.fillStyle = '#dc2626';
      sctx.fillRect(64, 175, 48, 120);
      sctx.fillRect(400, 175, 48, 120);
      sctx.fillStyle = '#18181b';
      sctx.fillRect(60, 275, 56, 38);
      sctx.fillRect(396, 275, 56, 38);
      sctx.fillStyle = '#38bdf8';
      sctx.fillRect(72, 298, 32, 12);
      sctx.fillRect(408, 298, 32, 12);

      // Horned Demonic Cyber-Skull & Spiked Titanium Crown
      sctx.fillStyle = '#7f1d1d';
      sctx.fillRect(196, 42, 120, 102);
      sctx.fillStyle = '#991b1b';
      sctx.fillRect(206, 52, 100, 82);
      // Titanium Spiked Crown
      sctx.fillStyle = '#71717a';
      for (let k = 0; k < 5; k++) {
        sctx.beginPath();
        sctx.moveTo(196 + k * 24, 48);
        sctx.lineTo(208 + k * 24, 12);
        sctx.lineTo(220 + k * 24, 48);
        sctx.closePath();
        sctx.fill();
      }
      // Giant curved horns
      sctx.fillStyle = '#451a03';
      sctx.beginPath();
      sctx.moveTo(196, 75);
      sctx.lineTo(135, 20);
      sctx.lineTo(208, 62);
      sctx.closePath();
      sctx.fill();
      sctx.beginPath();
      sctx.moveTo(316, 75);
      sctx.lineTo(377, 20);
      sctx.lineTo(304, 62);
      sctx.closePath();
      sctx.fill();

      // Glowing Demonic Yellow/Red Eyes
      sctx.fillStyle = '#ef4444';
      sctx.fillRect(220, 82, 24, 14);
      sctx.fillRect(268, 82, 24, 14);
      sctx.fillStyle = '#fef08a';
      sctx.fillRect(224, 85, 14, 8);
      sctx.fillRect(272, 85, 14, 8);

      // Steel Hydraulics & Titanium Jaw
      sctx.fillStyle = '#18181b';
      sctx.fillRect(218, 112, 76, 28);
      sctx.fillStyle = '#f43f5e';
      for (let t = 0; t < 6; t++) {
        sctx.fillRect(224 + t * 11, 114, 5, 10);
      }
    }

    const tex = new THREE.CanvasTexture(sc);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.anisotropy = maxAniso;
    tex.needsUpdate = true;
    populateAtlasEnemyRow(kind, sc);
    return track(tex);
  };

  const populateHeroAtlasSprite = (): void => {
    const [hc, hctx] = makeCanvas(384, 512);
    // Ground shadow
    hctx.fillStyle = 'rgba(0,0,0,0.48)';
    hctx.beginPath();
    hctx.ellipse(192, 488, 92, 18, 0, 0, Math.PI * 2);
    hctx.fill();
    // Boots
    hctx.fillStyle = '#1e293b';
    hctx.fillRect(122, 422, 54, 62);
    hctx.fillRect(208, 422, 54, 62);
    hctx.fillStyle = '#475569';
    hctx.fillRect(120, 462, 58, 22);
    hctx.fillRect(206, 462, 58, 22);
    // Jeans / Tactical Pants
    hctx.fillStyle = '#1d4ed8';
    hctx.fillRect(126, 294, 48, 134);
    hctx.fillRect(210, 294, 48, 134);
    // Utility belt + gold buckle
    hctx.fillStyle = '#451a03';
    hctx.fillRect(118, 268, 148, 28);
    hctx.fillStyle = '#facc15';
    hctx.fillRect(172, 270, 40, 24);
    // Red tank & Kevlar vest
    hctx.fillStyle = '#dc2626';
    hctx.fillRect(116, 136, 152, 136);
    hctx.fillStyle = '#1f2937';
    hctx.fillRect(128, 148, 128, 108);
    hctx.fillStyle = '#eab308';
    hctx.fillRect(142, 166, 24, 54);
    hctx.fillRect(218, 166, 24, 54);
    // Muscular arms & assault rifle
    hctx.fillStyle = '#f59e0b';
    hctx.fillRect(82, 146, 36, 98);
    hctx.fillRect(266, 146, 36, 98);
    hctx.fillStyle = '#0f172a';
    hctx.fillRect(156, 200, 128, 26);
    hctx.fillStyle = '#94a3b8';
    hctx.fillRect(256, 204, 48, 12);
    // Head + Blonde flattop + Red headband + Dark shades
    hctx.fillStyle = '#f59e0b';
    hctx.fillRect(152, 56, 80, 82);
    hctx.fillStyle = '#fde047';
    hctx.fillRect(148, 26, 88, 36);
    hctx.fillStyle = '#dc2626';
    hctx.fillRect(148, 52, 88, 14);
    hctx.fillStyle = '#09090b';
    hctx.fillRect(158, 76, 68, 20);
    hctx.fillStyle = '#94a3b8';
    hctx.fillRect(162, 79, 26, 5);
    hctx.fillRect(198, 79, 26, 5);
    populateAtlasRow(HERO_ATLAS_ROW, 'hero', hc);
  };
  populateHeroAtlasSprite();

  const enemySprites: Record<EnemyType, THREE.CanvasTexture> = {
    pigcop: makeChromaSpriteTexture('pigcop', pigCopSpriteUrl, 'green', 384, 512),
    trooper: makeChromaSpriteTexture('trooper', trooperSpriteUrl, 'magenta', 384, 512),
    octabrain: makeChromaSpriteTexture('octabrain', octabrainSpriteUrl, 'green', 420, 420),
    enforcer: makeProceduralEnemySprite('enforcer', 384, 512),
    commander: makeProceduralEnemySprite('commander', 420, 420),
    sentry: makeProceduralEnemySprite('sentry', 320, 240),
    boss: makeProceduralEnemySprite('boss', 512, 512),
  };

  // 25. Upgrade Wall, Cinema, Cracked-Secret & L.A. Meltdown Skybox with Authentic Generated 1996 Artwork!
  const applyLuminanceBump = (
    srcCtx: CanvasRenderingContext2D,
    bumpCtx: CanvasRenderingContext2D,
    bumpTex: THREE.CanvasTexture,
    w: number,
    h: number,
  ) => {
    const src = srcCtx.getImageData(0, 0, w, h).data;
    const dst = bumpCtx.createImageData(w, h);
    for (let i = 0; i < src.length; i += 4) {
      const lum = Math.min(255, Math.max(0, Math.round(src[i] * 0.35 + src[i + 1] * 0.45 + src[i + 2] * 0.2)));
      dst.data[i] = lum;
      dst.data[i + 1] = lum;
      dst.data[i + 2] = lum;
      dst.data[i + 3] = 255;
    }
    bumpCtx.putImageData(dst, 0, 0);
    bumpTex.needsUpdate = true;
  };

  // Upgrade Hollywood Brick + Cracked Secret Brick + Brick Bump Map
  const brickImg = new Image();
  brickImg.crossOrigin = 'anonymous';
  brickImg.onload = () => {
    ctxBrick.drawImage(brickImg, 0, 0, 512, 512);
    // Subtle bottom alley grime shadow
    const bGrime = ctxBrick.createLinearGradient(0, 360, 0, 512);
    bGrime.addColorStop(0, 'rgba(0,0,0,0)');
    bGrime.addColorStop(1, 'rgba(8,6,6,0.52)');
    ctxBrick.fillStyle = bGrime;
    ctxBrick.fillRect(0, 360, 512, 152);
    brick.needsUpdate = true;
    applyLuminanceBump(ctxBrick, ctxBrickB, brickBump, 512, 512);

    // Re-composite Secret #3 Cracked Wall onto the real 1996 brick texture!
    ctxCrack.drawImage(cBrick, 0, 0);
    ctxCrack.lineCap = 'round';
    ctxCrack.lineJoin = 'round';
    drawCrackBranch(
      [
        [256, 256],
        [212, 188],
        [158, 128],
        [122, 58],
      ],
      14,
    );
    drawCrackBranch(
      [
        [256, 256],
        [314, 198],
        [372, 142],
        [428, 72],
      ],
      12,
    );
    drawCrackBranch(
      [
        [256, 256],
        [292, 336],
        [364, 412],
        [404, 474],
      ],
      13,
    );
    drawCrackBranch(
      [
        [256, 256],
        [196, 326],
        [142, 398],
        [96, 468],
      ],
      12,
    );
    drawCrackBranch(
      [
        [256, 256],
        [150, 260],
        [74, 240],
      ],
      8,
    );
    drawCrackBranch(
      [
        [256, 256],
        [352, 266],
        [438, 294],
      ],
      8,
    );
    crackedWall.needsUpdate = true;
  };
  brickImg.src = hollywoodBrickUrl;

  // Upgrade Starlite Cinema Art-Deco Facade Texture
  const cinemaImg = new Image();
  cinemaImg.crossOrigin = 'anonymous';
  cinemaImg.onload = () => {
    ctxCin.drawImage(cinemaImg, 0, 0, 512, 512);
    cinemaWall.needsUpdate = true;
  };
  cinemaImg.src = cinemaFacadeUrl;

  // Upgrade 360° Seamless L.A. Meltdown Dusk Sky Dome Panorama (2x mirrored seamless horizon band!)
  const skyImg = new Image();
  skyImg.crossOrigin = 'anonymous';
  skyImg.onload = () => {
    // Deep indigo zenith above + mirrored 1996 L.A. Meltdown panorama along horizon for zero seam!
    const topGrad = ctxDome.createLinearGradient(0, 0, 0, 145);
    topGrad.addColorStop(0, '#090616');
    topGrad.addColorStop(1, '#1a0c28');
    ctxDome.fillStyle = topGrad;
    ctxDome.fillRect(0, 0, 1024, 145);
    ctxDome.fillStyle = '#07050b';
    ctxDome.fillRect(0, 330, 1024, 182);

    // Draw panorama twice (second half horizontally mirrored so left & right edges match 100% seamlessly!)
    ctxDome.drawImage(skyImg, 0, 100, 512, 240);
    ctxDome.save();
    ctxDome.translate(1024, 0);
    ctxDome.scale(-1, 1);
    ctxDome.drawImage(skyImg, 0, 100, 512, 240);
    ctxDome.restore();

    // Soft top zenith blend into the painting
    const fadeTop = ctxDome.createLinearGradient(0, 95, 0, 155);
    fadeTop.addColorStop(0, 'rgba(13, 8, 28, 1)');
    fadeTop.addColorStop(1, 'rgba(13, 8, 28, 0)');
    ctxDome.fillStyle = fadeTop;
    ctxDome.fillRect(0, 95, 1024, 62);
    skyDome.needsUpdate = true;
  };
  skyImg.src = skyboxLaUrl;

  return {
    asphalt,
    concrete,
    brick,
    carpet,
    cinemaWall,
    skyscraper,
    marquee,
    billboard,
    barrel,
    crate,
    securityDoorLocked,
    securityDoorOpen,
    nukeButton,
    contactShadow,
    pigSkin,
    lizardScales,
    brainFolds,
    crackedWall,
    secretVentGrate,
    secretPoster,
    secretPanel,
    bloodFloorDecals,
    bloodWallDecals,
    enemySprites,
    enemySpriteAtlas,
    skyDome,
    brickBump,
    concreteBump,
    asphaltBump,
    posterB,
    posterC,
    dispose: () => {
      all.forEach((t) => t.dispose());
    },
  };
}
