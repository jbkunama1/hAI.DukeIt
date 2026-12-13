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
  skyDome: THREE.CanvasTexture;
  brickBump: THREE.CanvasTexture;
  concreteBump: THREE.CanvasTexture;
  asphaltBump: THREE.CanvasTexture;
  posterB: THREE.CanvasTexture;
  posterC: THREE.CanvasTexture;
  dispose: () => void;
}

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

  // 24. Authentic 1996 Hand-Painted Enemy Sprite Textures (Border Flood-Fill Chroma-Key + Despill!)
  const makeChromaSpriteTexture = (
    imgUrl: string,
    keyMode: 'green' | 'magenta',
    outW: number,
    outH: number,
  ): THREE.CanvasTexture => {
    const [sc, sctx] = makeCanvas(outW, outH);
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
    };
    img.src = imgUrl;
    return track(tex);
  };

  const enemySprites: Record<EnemyType, THREE.CanvasTexture> = {
    pigcop: makeChromaSpriteTexture(pigCopSpriteUrl, 'green', 384, 512),
    trooper: makeChromaSpriteTexture(trooperSpriteUrl, 'magenta', 384, 512),
    octabrain: makeChromaSpriteTexture(octabrainSpriteUrl, 'green', 420, 420),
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
