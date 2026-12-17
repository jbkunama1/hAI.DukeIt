import * as THREE from 'three';

interface NeonFlickerChannel {
  id: string;
  /** World X/Z center of light pool projected onto street dynamic light map */
  worldX: number;
  worldZ: number;
  /** World radius of asphalt light spill */
  streetRadius: number;
  /** RGB 0..255 primary & secondary (broken-tube) neon colors */
  r: number;
  g: number;
  b: number;
  /** Current normalized brightness (0 = dead outage, 1 = normal, 1.35 = arc surge) */
  intensity: number;
  /** Ballast state machine */
  mode: 'steady' | 'stutter' | 'outage' | 'surge';
  timer: number;
  stutterSeed: number;
  brokenness: number; // 0.1 = rare hiccup, 0.9 = heavily broken sign
  /** Optional physical meshes/materials synced with this channel */
  signMat?: THREE.MeshStandardMaterial;
  signMeshPos?: THREE.Vector3;
  baseEmissiveIntensity: number;
  tubeMat?: THREE.MeshBasicMaterial;
  baseTubeColor?: THREE.Color;
  wallSpillMat?: THREE.MeshBasicMaterial;
  baseSpillOpacity: number;
  pointLight?: THREE.PointLight;
  baseLightIntensity: number;
  /** Fired once when a broken ballast snaps back on with an electrical arc */
  justArced: boolean;
  /** Allows light switches or broken streetlamps to switch off a lightmap channel */
  enabled: boolean;
}

export interface BrokenSignSpec {
  id: string;
  topText: string;
  bottomText: string;
  primaryHex: string;
  secondaryHex: string;
  worldPos: [number, number, number];
  /** Rotation around Y in radians (0 = +Z, PI = -Z, PI/2 = +X, -PI/2 = -X) */
  rotY: number;
  width: number;
  height: number;
  streetPoolOffset: [number, number];
  streetRadius: number;
  brokenness: number;
}

const STREET_SIZE = 76;
const STREET_HALF = STREET_SIZE * 0.5;
const STREET_LM_RES = 256;
const WALL_LM_RES = 128;

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function createBrokenNeonSignTexture(
  topText: string,
  bottomText: string,
  primaryHex: string,
  secondaryHex: string,
): THREE.CanvasTexture {
  const w = 256;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Dark weathered 90s metal sign backing box
  ctx.fillStyle = '#0c0b12';
  ctx.fillRect(0, 0, w, h);

  // Subtle horizontal corrugated metal scanlines
  ctx.fillStyle = 'rgba(255,255,255,0.03)';
  for (let y = 0; y < h; y += 4) {
    ctx.fillRect(0, y, w, 1);
  }

  // Outer riveted neon tube frame (with a slight broken-tube gap on bottom-right)
  ctx.strokeStyle = primaryHex;
  ctx.lineWidth = 4;
  ctx.shadowColor = primaryHex;
  ctx.shadowBlur = 14;
  ctx.strokeRect(8, 8, w - 16, h - 16);

  // Simulated dead dark gap along bottom-right tube segment
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#27272a';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(w - 64, h - 8);
  ctx.lineTo(w - 22, h - 8);
  ctx.stroke();

  // Top primary neon lettering
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 42px "Arial Black", Impact, sans-serif';
  ctx.shadowColor = primaryHex;
  ctx.shadowBlur = 18;
  ctx.fillStyle = primaryHex;
  ctx.fillText(topText, w * 0.5, 48);
  ctx.shadowBlur = 4;
  ctx.fillStyle = '#ffffff';
  ctx.globalAlpha = 0.72;
  ctx.fillText(topText, w * 0.5, 47);
  ctx.globalAlpha = 1;

  // Bottom secondary neon subtitle
  ctx.font = 'bold 26px "Courier New", monospace';
  ctx.shadowColor = secondaryHex;
  ctx.shadowBlur = 14;
  ctx.fillStyle = secondaryHex;
  ctx.fillText(bottomText, w * 0.5, 92);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#ffffff';
  ctx.globalAlpha = 0.65;
  ctx.fillText(bottomText, w * 0.5, 91);
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createSoftGlowSpillTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.32, 'rgba(255, 255, 255, 0.55)');
  grad.addColorStop(0.68, 'rgba(255, 255, 255, 0.16)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Dynamic Light Map System for 1996 Hollywood Boulevard city textures.
 * Renders real-time flickering neon light maps onto street asphalt, cinema walls,
 * and brick façades, driven by authentic failing-ballast neon transformer physics.
 */
export class DynamicNeonLightMapSystem {
  public readonly streetLightMap: THREE.CanvasTexture;
  public readonly brickLightMap: THREE.CanvasTexture;
  public readonly cinemaLightMap: THREE.CanvasTexture;

  private streetCanvas: HTMLCanvasElement;
  private streetCtx: CanvasRenderingContext2D;
  private brickCanvas: HTMLCanvasElement;
  private brickCtx: CanvasRenderingContext2D;
  private cinemaCanvas: HTMLCanvasElement;
  private cinemaCtx: CanvasRenderingContext2D;

  private spillTexture: THREE.CanvasTexture;
  private signTextures: THREE.CanvasTexture[] = [];
  private disposableMaterials: THREE.Material[] = [];
  private disposableGeometries: THREE.BufferGeometry[] = [];
  private channels: NeonFlickerChannel[] = [];
  private updateAccum = 0;
  private clock = 0;
  private cinemaLightScale = 1;
  private streetAmbientScale = 1;
  private brickAmbientScale = 1;
  private quality: 'off' | 'low' | 'high' = 'high';

  // Scratch color for zero-GC updates
  private readonly tmpColor = new THREE.Color();

  constructor() {
    this.streetCanvas = document.createElement('canvas');
    this.streetCanvas.width = STREET_LM_RES;
    this.streetCanvas.height = STREET_LM_RES;
    this.streetCtx = this.streetCanvas.getContext('2d')!;

    this.brickCanvas = document.createElement('canvas');
    this.brickCanvas.width = WALL_LM_RES;
    this.brickCanvas.height = WALL_LM_RES;
    this.brickCtx = this.brickCanvas.getContext('2d')!;

    this.cinemaCanvas = document.createElement('canvas');
    this.cinemaCanvas.width = WALL_LM_RES;
    this.cinemaCanvas.height = WALL_LM_RES;
    this.cinemaCtx = this.cinemaCanvas.getContext('2d')!;

    this.streetLightMap = new THREE.CanvasTexture(this.streetCanvas);
    this.streetLightMap.colorSpace = THREE.SRGBColorSpace;
    this.streetLightMap.minFilter = THREE.LinearFilter;
    this.streetLightMap.magFilter = THREE.LinearFilter;

    this.brickLightMap = new THREE.CanvasTexture(this.brickCanvas);
    this.brickLightMap.colorSpace = THREE.SRGBColorSpace;
    this.brickLightMap.minFilter = THREE.LinearFilter;
    this.brickLightMap.magFilter = THREE.LinearFilter;

    this.cinemaLightMap = new THREE.CanvasTexture(this.cinemaCanvas);
    this.cinemaLightMap.colorSpace = THREE.SRGBColorSpace;
    this.cinemaLightMap.minFilter = THREE.LinearFilter;
    this.cinemaLightMap.magFilter = THREE.LinearFilter;

    this.spillTexture = createSoftGlowSpillTexture();
  }

  /**
   * Registers an existing illuminated sign/marquee/billboard into the flickering
   * neon lightmap pipeline.
   */
  public registerExistingSign(params: {
    id: string;
    worldX: number;
    worldZ: number;
    streetRadius: number;
    colorHex: string;
    brokenness: number;
    signMat?: THREE.MeshStandardMaterial;
    tubeMat?: THREE.MeshBasicMaterial;
    pointLight?: THREE.PointLight;
    sparkPos?: THREE.Vector3;
  }): void {
    const [r, g, b] = hexToRgb(params.colorHex);
    this.channels.push({
      id: params.id,
      worldX: params.worldX,
      worldZ: params.worldZ,
      streetRadius: params.streetRadius,
      r,
      g,
      b,
      intensity: 1,
      mode: 'steady',
      timer: 1.0 + Math.random() * 2.5,
      stutterSeed: Math.random() * 100,
      brokenness: params.brokenness,
      signMat: params.signMat,
      signMeshPos: params.sparkPos,
      baseEmissiveIntensity: params.signMat ? params.signMat.emissiveIntensity : 1,
      tubeMat: params.tubeMat,
      baseTubeColor: params.tubeMat ? params.tubeMat.color.clone() : undefined,
      baseSpillOpacity: 0,
      pointLight: params.pointLight,
      baseLightIntensity: params.pointLight ? params.pointLight.intensity : 0,
      justArced: false,
      enabled: true,
    });
  }

  /**
   * Builds a 3D weathered 90s broken neon sign mounted flush against a city wall,
   * complete with an additive wall lightmap spill halo and street asphalt glow pool.
   */
  public mountBrokenNeonSign(parent: THREE.Group, spec: BrokenSignSpec): void {
    const group = new THREE.Group();
    group.position.set(spec.worldPos[0], spec.worldPos[1], spec.worldPos[2]);
    group.rotation.y = spec.rotY;

    const signTex = createBrokenNeonSignTexture(
      spec.topText,
      spec.bottomText,
      spec.primaryHex,
      spec.secondaryHex,
    );
    this.signTextures.push(signTex);

    // Dark iron sign cabinet frame
    const frameGeo = new THREE.BoxGeometry(spec.width + 0.24, spec.height + 0.24, 0.18);
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x181a22,
      roughness: 0.72,
      metalness: 0.65,
    });
    const frameMesh = new THREE.Mesh(frameGeo, frameMat);
    group.add(frameMesh);

    // Glowing neon face panel
    const faceGeo = new THREE.PlaneGeometry(spec.width, spec.height);
    const signMat = new THREE.MeshStandardMaterial({
      map: signTex,
      emissive: new THREE.Color(spec.primaryHex),
      emissiveMap: signTex,
      emissiveIntensity: 1.55,
      roughness: 0.28,
      metalness: 0.1,
    });
    const faceMesh = new THREE.Mesh(faceGeo, signMat);
    faceMesh.position.z = 0.105;
    group.add(faceMesh);

    // Top broken glass neon tube bar
    const tubeGeo = new THREE.CylinderGeometry(0.04, 0.04, spec.width * 0.96, 8);
    const tubeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(spec.secondaryHex) });
    const topTube = new THREE.Mesh(tubeGeo, tubeMat);
    topTube.rotation.z = Math.PI / 2;
    topTube.position.set(0, spec.height * 0.5 + 0.14, 0.12);
    group.add(topTube);

    // Additive localized wall light-spill wash painted across the brick behind the sign
    const spillGeo = new THREE.PlaneGeometry(spec.width * 2.55, spec.height * 2.65);
    const wallSpillMat = new THREE.MeshBasicMaterial({
      map: this.spillTexture,
      color: new THREE.Color(spec.primaryHex),
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const wallSpill = new THREE.Mesh(spillGeo, wallSpillMat);
    wallSpill.position.z = -0.05;
    group.add(wallSpill);

    parent.add(group);
    this.disposableGeometries.push(frameGeo, faceGeo, tubeGeo, spillGeo);
    this.disposableMaterials.push(frameMat, signMat, tubeMat, wallSpillMat);

    const [r, g, b] = hexToRgb(spec.primaryHex);
    this.channels.push({
      id: spec.id,
      worldX: spec.worldPos[0] + spec.streetPoolOffset[0],
      worldZ: spec.worldPos[2] + spec.streetPoolOffset[1],
      streetRadius: spec.streetRadius,
      r,
      g,
      b,
      intensity: 1,
      mode: 'steady',
      timer: 0.6 + Math.random() * 2.4,
      stutterSeed: Math.random() * 100,
      brokenness: spec.brokenness,
      signMat,
      signMeshPos: new THREE.Vector3(spec.worldPos[0], spec.worldPos[1], spec.worldPos[2]),
      baseEmissiveIntensity: 1.55,
      tubeMat,
      baseTubeColor: new THREE.Color(spec.secondaryHex),
      wallSpillMat,
      baseSpillOpacity: 0.42,
      baseLightIntensity: 0,
      justArced: false,
      enabled: true,
    });
  }

  public setChannelEnabled(id: string, enabled: boolean): void {
    for (let i = 0; i < this.channels.length; i++) {
      const ch = this.channels[i];
      if (ch.id === id) {
        ch.enabled = enabled;
        if (!enabled) {
          ch.intensity = 0;
        } else {
          ch.intensity = 1;
          ch.mode = 'steady';
        }
      }
    }
  }

  public setCinemaLightScale(scale: number): void {
    this.cinemaLightScale = THREE.MathUtils.clamp(scale, 0.05, 1.25);
  }

  public setStreetAmbientScale(scale: number): void {
    this.streetAmbientScale = THREE.MathUtils.clamp(scale, 0.2, 1.25);
  }

  public setBrickAmbientScale(scale: number): void {
    this.brickAmbientScale = THREE.MathUtils.clamp(scale, 0.15, 1.25);
  }

  public forceRedraw(): void {
    this.syncChannelVisuals();
    this.redrawLightMaps();
  }

  private syncChannelVisuals(): void {
    for (let i = 0; i < this.channels.length; i++) {
      const ch = this.channels[i];
      const eff = ch.enabled ? ch.intensity : 0;
      if (ch.signMat) {
        ch.signMat.emissiveIntensity = ch.baseEmissiveIntensity * eff;
      }
      if (ch.tubeMat && ch.baseTubeColor) {
        this.tmpColor
          .copy(ch.baseTubeColor)
          .multiplyScalar(ch.enabled ? Math.min(1.3, 0.12 + eff * 0.88) : 0.05);
        ch.tubeMat.color.copy(this.tmpColor);
      }
      if (ch.wallSpillMat) {
        ch.wallSpillMat.opacity = ch.enabled
          ? Math.min(0.68, ch.baseSpillOpacity * eff)
          : 0;
      }
      if (ch.pointLight) {
        ch.pointLight.intensity = ch.enabled
          ? ch.baseLightIntensity * (0.28 + eff * 0.72)
          : 0;
      }
    }
  }

  /**
   * Advances failing-ballast neon flicker physics and repaints the dynamic street
   * & city-wall light map textures (~22 Hz throttled for silky performance).
   * Optionally invokes `onSpark(pos, hex)` whenever a broken sign arcs back on.
   */
  public setQuality(q: 'off' | 'low' | 'high'): void {
    if (this.quality === q) return;
    this.quality = q;
    if (q === 'off') {
      for (let i = 0; i < this.channels.length; i++) {
        this.channels[i].intensity = this.channels[i].enabled ? 0.92 : 0;
      }
      this.syncChannelVisuals();
      this.redrawLightMaps();
    } else {
      this.updateAccum = 1;
    }
  }

  public update(dt: number, onSpark?: (pos: THREE.Vector3, colorHex: number) => void): void {
    if (this.quality === 'off') return;
    this.clock += dt;

    for (const ch of this.channels) {
      ch.justArced = false;
      if (!ch.enabled) {
        ch.intensity = 0;
        continue;
      }
      ch.timer -= dt;

      if (ch.timer <= 0) {
        if (ch.mode === 'steady') {
          const roll = Math.random();
          if (roll < ch.brokenness) {
            ch.mode = 'stutter';
            ch.timer = 0.22 + Math.random() * 0.55;
            ch.stutterSeed = Math.random() * 50;
          } else {
            ch.timer = 1.2 + Math.random() * 2.2;
          }
        } else if (ch.mode === 'stutter') {
          if (Math.random() < 0.52 * ch.brokenness) {
            ch.mode = 'outage';
            ch.timer = 0.18 + Math.random() * 0.68;
          } else {
            ch.mode = 'surge';
            ch.timer = 0.08 + Math.random() * 0.09;
            ch.justArced = true;
          }
        } else if (ch.mode === 'outage') {
          ch.mode = 'surge';
          ch.timer = 0.09 + Math.random() * 0.1;
          ch.justArced = true;
        } else {
          // Return from brief white-hot arc surge to steady hum
          ch.mode = 'steady';
          ch.timer = 0.9 + Math.random() * (3.6 - ch.brokenness * 2.2);
        }
      }

      // Evaluate authentic transformer brightness curve
      if (ch.mode === 'steady') {
        // Subtle 60Hz AC neon buzz
        ch.intensity = 0.92 + Math.sin(this.clock * 46 + ch.stutterSeed) * 0.05;
      } else if (ch.mode === 'stutter') {
        // Rapid irregular neon tube dropout bursts
        const wave =
          Math.sin(this.clock * 64 + ch.stutterSeed) *
          Math.cos(this.clock * 29 + ch.stutterSeed * 1.7);
        ch.intensity = wave > -0.15 ? 0.85 + wave * 0.35 : 0.12;
      } else if (ch.mode === 'outage') {
        // Dying filament dull ember glow
        ch.intensity = 0.07 + Math.max(0, Math.sin(this.clock * 18)) * 0.05;
      } else {
        // Arc re-ignition flare!
        ch.intensity = 1.38;
      }

      if (ch.justArced && onSpark && ch.signMeshPos && Math.random() < 0.45) {
        const hex = (ch.r << 16) | (ch.g << 8) | ch.b;
        onSpark(ch.signMeshPos, hex);
      }
    }

    this.syncChannelVisuals();

    // Repaint dynamic CanvasTexture light maps (22 Hz high, ~6 Hz low)
    const interval = this.quality === 'low' ? 0.16 : 0.045;
    this.updateAccum += dt;
    if (this.updateAccum >= interval) {
      this.updateAccum = 0;
      this.redrawLightMaps();
    }
  }

  public forceInitialRender(): void {
    this.syncChannelVisuals();
    this.redrawLightMaps();
  }

  private redrawLightMaps(): void {
    // 1. World-space Street Asphalt Dynamic Neon Light Map (256x256)
    const sCtx = this.streetCtx;
    sCtx.globalCompositeOperation = 'source-over';
    // Subtle dark nighttime city ambient floor so unlit asphalt stays moody
    const sr = Math.round(36 * this.streetAmbientScale);
    const sg = Math.round(37 * this.streetAmbientScale);
    const sb = Math.round(48 * this.streetAmbientScale);
    sCtx.fillStyle = `rgb(${sr}, ${sg}, ${sb})`;
    sCtx.fillRect(0, 0, STREET_LM_RES, STREET_LM_RES);

    sCtx.globalCompositeOperation = 'lighter';
    for (const ch of this.channels) {
      if (!ch.enabled || ch.intensity <= 0.03) continue;
      const u = (ch.worldX + STREET_HALF) / STREET_SIZE;
      const v = (ch.worldZ + STREET_HALF) / STREET_SIZE;
      const cx = u * STREET_LM_RES;
      const cy = v * STREET_LM_RES;
      const rad = (ch.streetRadius / STREET_SIZE) * STREET_LM_RES;
      const alpha = Math.min(0.92, ch.intensity * 0.56);

      const grad = sCtx.createRadialGradient(cx, cy, 1, cx, cy, rad);
      grad.addColorStop(0, `rgba(${ch.r}, ${ch.g}, ${ch.b}, ${alpha})`);
      grad.addColorStop(0.42, `rgba(${ch.r}, ${ch.g}, ${ch.b}, ${alpha * 0.45})`);
      grad.addColorStop(1, `rgba(${ch.r}, ${ch.g}, ${ch.b}, 0)`);
      sCtx.fillStyle = grad;
      sCtx.beginPath();
      sCtx.arc(cx, cy, rad, 0, Math.PI * 2);
      sCtx.fill();
    }
    this.streetLightMap.needsUpdate = true;

    // 2. Cinema Façade Dynamic Neon Light Map (warm marquee amber + flickering pink bleed)
    const cCtx = this.cinemaCtx;
    cCtx.globalCompositeOperation = 'source-over';
    const cr = Math.round(56 * this.cinemaLightScale);
    const cg = Math.round(52 * this.cinemaLightScale);
    const cb = Math.round(64 * this.cinemaLightScale);
    cCtx.fillStyle = `rgb(${cr}, ${cg}, ${cb})`;
    cCtx.fillRect(0, 0, WALL_LM_RES, WALL_LM_RES);

    const marqueeCh = this.channels[0];
    const mInt = marqueeCh && marqueeCh.enabled ? marqueeCh.intensity * this.cinemaLightScale : 0;
    if (mInt > 0.02) {
      cCtx.globalCompositeOperation = 'lighter';
      const cGrad1 = cCtx.createRadialGradient(
        WALL_LM_RES * 0.5,
        WALL_LM_RES * 0.36,
        4,
        WALL_LM_RES * 0.5,
        WALL_LM_RES * 0.36,
        WALL_LM_RES * 0.68,
      );
      cGrad1.addColorStop(0, `rgba(255, 80, 130, ${Math.min(0.85, mInt * 0.42)})`);
      cGrad1.addColorStop(0.55, `rgba(255, 168, 70, ${Math.min(0.65, mInt * 0.24)})`);
      cGrad1.addColorStop(1, 'rgba(0, 0, 0, 0)');
      cCtx.fillStyle = cGrad1;
      cCtx.fillRect(0, 0, WALL_LM_RES, WALL_LM_RES);
    }
    this.cinemaLightMap.needsUpdate = true;

    // 3. City Brick Walls Dynamic Neon Wash Light Map (blends active broken street signs)
    const bCtx = this.brickCtx;
    bCtx.globalCompositeOperation = 'source-over';
    const br = Math.round(45 * this.brickAmbientScale);
    const bg = Math.round(42 * this.brickAmbientScale);
    const bb = Math.round(52 * this.brickAmbientScale);
    bCtx.fillStyle = `rgb(${br}, ${bg}, ${bb})`;
    bCtx.fillRect(0, 0, WALL_LM_RES, WALL_LM_RES);

    bCtx.globalCompositeOperation = 'lighter';
    const wallChannels = this.channels.slice(1, 5);
    wallChannels.forEach((ch, idx) => {
      if (!ch.enabled || ch.intensity <= 0.05) return;
      const wx = idx % 2 === 0 ? WALL_LM_RES * 0.28 : WALL_LM_RES * 0.72;
      const wy = idx < 2 ? WALL_LM_RES * 0.32 : WALL_LM_RES * 0.68;
      const a = Math.min(0.75, ch.intensity * 0.34 * this.brickAmbientScale);
      const g = bCtx.createRadialGradient(wx, wy, 2, wx, wy, WALL_LM_RES * 0.58);
      g.addColorStop(0, `rgba(${ch.r}, ${ch.g}, ${ch.b}, ${a})`);
      g.addColorStop(0.6, `rgba(${ch.r}, ${ch.g}, ${ch.b}, ${a * 0.32})`);
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      bCtx.fillStyle = g;
      bCtx.fillRect(0, 0, WALL_LM_RES, WALL_LM_RES);
    });
    this.brickLightMap.needsUpdate = true;
  }

  public dispose(): void {
    this.streetLightMap.dispose();
    this.brickLightMap.dispose();
    this.cinemaLightMap.dispose();
    this.spillTexture.dispose();
    for (const tex of this.signTextures) tex.dispose();
    for (const mat of this.disposableMaterials) mat.dispose();
    for (const geo of this.disposableGeometries) geo.dispose();
  }
}
