import * as THREE from 'three';

export type HazardKind = 'toxic_waste' | 'barrel_fire';

export interface HazardSpawnDef {
  kind: HazardKind;
  x: number;
  y: number;
  z: number;
  radius: number;
  /** Duration in seconds; undefined or <= 0 means permanent environmental hazard */
  duration?: number;
}

export interface HazardSampleResult {
  inHazard: boolean;
  kind: 'none' | 'toxic' | 'fire';
  damagePerTick: number;
  tickInterval: number;
  sourceX: number;
  sourceZ: number;
  intensity: number;
}

interface HazardBubble {
  mesh: THREE.Mesh;
  angle: number;
  distRatio: number;
  phase: number;
  speed: number;
  maxScale: number;
}

interface HazardZoneEntity {
  id: number;
  kind: HazardKind;
  x: number;
  y: number;
  z: number;
  radius: number;
  height: number;
  damagePerTick: number;
  tickInterval: number;
  age: number;
  duration: number; // 0 = permanent
  seed: number;
  particleTimer: number;
  group: THREE.Group;
  surfaceMesh: THREE.Mesh;
  surfaceMat: THREE.MeshStandardMaterial;
  haloMesh: THREE.Mesh;
  haloMat: THREE.MeshBasicMaterial;
  bubbles: HazardBubble[];
  flames: THREE.Mesh[];
  light?: THREE.PointLight;
  baseLightIntensity: number;
}

function createProceduralHazardTexture(kind: HazardKind): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const cx = size / 2;
    const cy = size / 2;
    ctx.clearRect(0, 0, size, size);

    if (kind === 'toxic_waste') {
      // Base radioactive slime puddle with dark crust outer rim & bright chartreuse core
      const baseGrad = ctx.createRadialGradient(cx, cy, size * 0.06, cx, cy, size * 0.49);
      baseGrad.addColorStop(0.0, 'rgba(190, 255, 64, 0.98)');
      baseGrad.addColorStop(0.32, 'rgba(92, 230, 42, 0.95)');
      baseGrad.addColorStop(0.68, 'rgba(26, 132, 34, 0.92)');
      baseGrad.addColorStop(0.88, 'rgba(12, 48, 18, 0.85)');
      baseGrad.addColorStop(1.0, 'rgba(8, 22, 10, 0.0)');
      ctx.fillStyle = baseGrad;
      ctx.fillRect(0, 0, size, size);

      // Organic swirling acid veins (1996 Build-Engine pixelated slime look)
      for (let i = 0; i < 34; i++) {
        const a = (i / 34) * Math.PI * 2 + (i % 3) * 0.4;
        const r = 18 + ((i * 37) % 86);
        const bx = cx + Math.cos(a) * r;
        const by = cy + Math.sin(a) * r;
        const rad = 6 + (i % 5) * 3.5;
        const g = ctx.createRadialGradient(bx, by, 1, bx, by, rad);
        g.addColorStop(0, i % 2 === 0 ? 'rgba(235, 255, 130, 0.78)' : 'rgba(22, 84, 24, 0.55)');
        g.addColorStop(1, 'rgba(40, 170, 40, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(bx, by, rad, 0, Math.PI * 2);
        ctx.fill();
      }

      // Crisp retro bubble rings
      ctx.strokeStyle = 'rgba(225, 255, 145, 0.65)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 14; i++) {
        const a = i * 2.399;
        const r = 14 + ((i * 29) % 72);
        const bx = cx + Math.cos(a) * r;
        const by = cy + Math.sin(a) * r;
        const br = 3 + (i % 4) * 2.2;
        ctx.beginPath();
        ctx.arc(bx, by, br, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else {
      // Scorched crater + blazing molten barrel fuel & toxic embers
      const baseGrad = ctx.createRadialGradient(cx, cy, size * 0.05, cx, cy, size * 0.49);
      baseGrad.addColorStop(0.0, 'rgba(255, 236, 128, 0.98)');
      baseGrad.addColorStop(0.24, 'rgba(255, 122, 24, 0.95)');
      baseGrad.addColorStop(0.55, 'rgba(184, 42, 16, 0.9)');
      baseGrad.addColorStop(0.78, 'rgba(34, 22, 18, 0.88)');
      baseGrad.addColorStop(1.0, 'rgba(14, 10, 10, 0.0)');
      ctx.fillStyle = baseGrad;
      ctx.fillRect(0, 0, size, size);

      // Glowing ember cracks radiating outward
      ctx.strokeStyle = 'rgba(255, 210, 74, 0.72)';
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2 + (i % 3) * 0.17;
        ctx.lineWidth = i % 2 === 0 ? 3 : 1.8;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * 10, cy + Math.sin(a) * 10);
        const midR = 44 + (i % 4) * 12;
        ctx.lineTo(cx + Math.cos(a + 0.14) * midR, cy + Math.sin(a + 0.14) * midR);
        ctx.lineTo(cx + Math.cos(a - 0.08) * (midR + 28), cy + Math.sin(a - 0.08) * (midR + 28));
        ctx.stroke();
      }

      // Radioactive chemical splatter flecks mixed into barrel spill
      for (let i = 0; i < 18; i++) {
        const a = i * 1.91;
        const r = 24 + ((i * 23) % 68);
        const bx = cx + Math.cos(a) * r;
        const by = cy + Math.sin(a) * r;
        ctx.fillStyle = i % 3 === 0 ? 'rgba(163, 230, 53, 0.65)' : 'rgba(255, 180, 40, 0.7)';
        ctx.beginPath();
        ctx.arc(bx, by, 3 + (i % 4) * 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  return tex;
}

function createHaloTexture(kind: HazardKind): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const cx = size / 2;
    const grad = ctx.createRadialGradient(cx, cx, 8, cx, cx, cx);
    if (kind === 'toxic_waste') {
      grad.addColorStop(0.0, 'rgba(140, 255, 64, 0.52)');
      grad.addColorStop(0.55, 'rgba(64, 210, 40, 0.24)');
      grad.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
    } else {
      grad.addColorStop(0.0, 'rgba(255, 145, 36, 0.58)');
      grad.addColorStop(0.55, 'rgba(235, 64, 18, 0.25)');
      grad.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createOrganicPuddleGeometry(seed: number): THREE.BufferGeometry {
  const geo = new THREE.CircleGeometry(1, 22);
  const pos = geo.attributes.position;
  for (let i = 1; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const angle = Math.atan2(vy, vx);
    const wobble =
      1 +
      Math.sin(angle * 3 + seed * 1.7) * 0.14 +
      Math.cos(angle * 5 - seed * 2.3) * 0.08 +
      Math.sin(angle * 7 + seed * 0.9) * 0.04;
    pos.setXY(i, vx * wobble, vy * wobble);
  }
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

export class HazardZoneManager {
  private readonly parent: THREE.Group;
  private zones: HazardZoneEntity[] = [];
  private nextId = 1;

  private readonly toxicTex: THREE.CanvasTexture;
  private readonly fireTex: THREE.CanvasTexture;
  private readonly toxicHaloTex: THREE.CanvasTexture;
  private readonly fireHaloTex: THREE.CanvasTexture;
  private readonly bubbleGeo: THREE.SphereGeometry;
  private readonly flameGeo: THREE.ConeGeometry;
  private readonly haloGeo: THREE.PlaneGeometry;
  private readonly toxicBubbleMat: THREE.MeshBasicMaterial;
  private readonly fireFlameMat: THREE.MeshBasicMaterial;
  private readonly fireCoreMat: THREE.MeshBasicMaterial;
  private readonly organicGeos: THREE.BufferGeometry[];

  constructor(parent: THREE.Group) {
    this.parent = parent;
    this.toxicTex = createProceduralHazardTexture('toxic_waste');
    this.fireTex = createProceduralHazardTexture('barrel_fire');
    this.toxicHaloTex = createHaloTexture('toxic_waste');
    this.fireHaloTex = createHaloTexture('barrel_fire');

    this.bubbleGeo = new THREE.SphereGeometry(0.11, 7, 6);
    this.flameGeo = new THREE.ConeGeometry(0.24, 0.95, 5);
    this.flameGeo.translate(0, 0.45, 0);
    this.haloGeo = new THREE.PlaneGeometry(2.55, 2.55);
    this.haloGeo.rotateX(-Math.PI / 2);

    this.toxicBubbleMat = new THREE.MeshBasicMaterial({
      color: 0xc8ff4d,
      transparent: true,
      opacity: 0.88,
    });
    this.fireFlameMat = new THREE.MeshBasicMaterial({
      color: 0xff7b1c,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.fireCoreMat = new THREE.MeshBasicMaterial({
      color: 0xffe46b,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    // Pool 4 organic puddle silhouettes to reuse across all puddles & barrel spills
    this.organicGeos = [
      createOrganicPuddleGeometry(1.1),
      createOrganicPuddleGeometry(2.7),
      createOrganicPuddleGeometry(4.3),
      createOrganicPuddleGeometry(6.9),
    ];
  }

  public spawnZone(def: HazardSpawnDef, allowPointLight = false): void {
    // Cap dynamic temporary barrel fire zones to avoid unbounded clutter
    if ((def.duration ?? 0) > 0) {
      const tempZones = this.zones.filter((z) => z.duration > 0);
      if (tempZones.length >= 10) {
        this.removeZone(tempZones[0]);
      }
    }

    const id = this.nextId++;
    const seed = id * 1.618 + def.x * 0.31 + def.z * 0.17;
    const isToxic = def.kind === 'toxic_waste';

    const group = new THREE.Group();
    group.position.set(def.x, def.y, def.z);

    const surfaceGeo = this.organicGeos[id % this.organicGeos.length];
    const surfaceMat = new THREE.MeshStandardMaterial({
      map: isToxic ? this.toxicTex : this.fireTex,
      emissive: isToxic ? 0x58e61e : 0xff5a12,
      emissiveMap: isToxic ? this.toxicTex : this.fireTex,
      emissiveIntensity: isToxic ? 1.05 : 1.35,
      roughness: isToxic ? 0.22 : 0.72,
      metalness: isToxic ? 0.08 : 0.02,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });

    const surfaceMesh = new THREE.Mesh(surfaceGeo, surfaceMat);
    surfaceMesh.position.y = 0.036 + (id % 5) * 0.002;
    surfaceMesh.scale.set(def.radius, 1, def.radius);
    surfaceMesh.rotation.y = (seed * 2.1) % (Math.PI * 2);
    surfaceMesh.receiveShadow = true;
    group.add(surfaceMesh);

    // Soft glowing spill aura hugging the floor
    const haloMat = new THREE.MeshBasicMaterial({
      map: isToxic ? this.toxicHaloTex : this.fireHaloTex,
      transparent: true,
      opacity: isToxic ? 0.65 : 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
    const haloMesh = new THREE.Mesh(this.haloGeo, haloMat);
    haloMesh.position.y = 0.048 + (id % 5) * 0.002;
    haloMesh.scale.set(def.radius, 1, def.radius);
    group.add(haloMesh);

    // Rising toxic bubbles or dancing fire tongues
    const bubbles: HazardBubble[] = [];
    const flames: THREE.Mesh[] = [];

    if (isToxic) {
      const bubbleCount = 6;
      for (let i = 0; i < bubbleCount; i++) {
        const bMesh = new THREE.Mesh(this.bubbleGeo, this.toxicBubbleMat);
        const angle = (i / bubbleCount) * Math.PI * 2 + seed;
        const distRatio = 0.18 + ((i * 37) % 58) / 100;
        bMesh.position.set(
          Math.cos(angle) * def.radius * distRatio,
          0.04,
          Math.sin(angle) * def.radius * distRatio,
        );
        group.add(bMesh);
        bubbles.push({
          mesh: bMesh,
          angle,
          distRatio,
          phase: (i / bubbleCount) * Math.PI * 2,
          speed: 1.5 + (i % 3) * 0.45,
          maxScale: 0.75 + (i % 3) * 0.4,
        });
      }
    } else {
      const flameCount = 5;
      for (let i = 0; i < flameCount; i++) {
        const mat = i === 0 ? this.fireCoreMat : this.fireFlameMat;
        const fMesh = new THREE.Mesh(this.flameGeo, mat);
        const angle = (i / flameCount) * Math.PI * 2 + seed;
        const dist = i === 0 ? 0.15 : def.radius * (0.28 + (i % 2) * 0.24);
        fMesh.position.set(Math.cos(angle) * dist, 0.04, Math.sin(angle) * dist);
        const baseScale = i === 0 ? 1.25 : 0.75 + (i % 3) * 0.22;
        fMesh.scale.set(baseScale, baseScale, baseScale);
        group.add(fMesh);
        flames.push(fMesh);
      }
    }

    let light: THREE.PointLight | undefined;
    let baseLightIntensity = 0;
    if (allowPointLight) {
      baseLightIntensity = isToxic ? 4.2 : 6.5;
      light = new THREE.PointLight(isToxic ? 0x65ff2e : 0xff6b1a, baseLightIntensity, def.radius * 3.8, 1.8);
      light.position.set(0, 0.75, 0);
      group.add(light);
    }

    this.parent.add(group);

    this.zones.push({
      id,
      kind: def.kind,
      x: def.x,
      y: def.y,
      z: def.z,
      radius: def.radius,
      height: isToxic ? 1.05 : 1.75,
      damagePerTick: isToxic ? 6 : 8,
      tickInterval: isToxic ? 0.48 : 0.4,
      age: 0,
      duration: def.duration && def.duration > 0 ? def.duration : 0,
      seed,
      particleTimer: Math.random() * 0.25,
      group,
      surfaceMesh,
      surfaceMat,
      haloMesh,
      haloMat,
      bubbles,
      flames,
      light,
      baseLightIntensity,
    });
  }

  public update(
    dt: number,
    onSpawnVapor?: (x: number, y: number, z: number, colorHex: number, count: number, speed: number) => void,
  ): void {
    for (let i = this.zones.length - 1; i >= 0; i--) {
      const z = this.zones[i];
      z.age += dt;

      // Remove expired temporary barrel spill zones
      if (z.duration > 0 && z.age >= z.duration) {
        this.removeZoneAt(i);
        continue;
      }

      // Fade-in quickly on spawn, fade-out smoothly in final 2.6 seconds of temporary zones
      let lifeAlpha = Math.min(1, z.age / 0.22);
      if (z.duration > 0) {
        const remaining = z.duration - z.age;
        if (remaining < 2.6) {
          lifeAlpha *= Math.max(0, remaining / 2.6);
        }
      }

      const pulse = 0.88 + 0.14 * Math.sin(z.age * (z.kind === 'toxic_waste' ? 3.2 : 9.4) + z.seed);
      const shrinkScale = z.duration > 0 ? 0.65 + 0.35 * lifeAlpha : 1;

      z.surfaceMesh.rotation.y += dt * (z.kind === 'toxic_waste' ? 0.12 : -0.18);
      z.surfaceMesh.scale.set(z.radius * shrinkScale, 1, z.radius * shrinkScale);
      z.surfaceMat.opacity = 0.94 * lifeAlpha;
      z.surfaceMat.emissiveIntensity = (z.kind === 'toxic_waste' ? 1.0 : 1.38) * pulse * lifeAlpha;

      z.haloMesh.scale.set(
        z.radius * shrinkScale * (0.96 + 0.08 * pulse),
        1,
        z.radius * shrinkScale * (0.96 + 0.08 * pulse),
      );
      z.haloMat.opacity = (z.kind === 'toxic_waste' ? 0.6 : 0.74) * lifeAlpha * pulse;

      if (z.light) {
        z.light.intensity = z.baseLightIntensity * pulse * lifeAlpha;
      }

      // Animate bubbling toxic spheres
      if (z.kind === 'toxic_waste') {
        for (const b of z.bubbles) {
          b.phase += dt * b.speed;
          const cyc = b.phase % 1;
          // Swell on surface then pop sharply at end of cycle
          const s = cyc < 0.82 ? Math.sin((cyc / 0.82) * Math.PI * 0.5) * b.maxScale : (1 - (cyc - 0.82) / 0.18) * b.maxScale * 1.18;
          b.mesh.scale.setScalar(Math.max(0.01, s * lifeAlpha));
          b.mesh.position.y = 0.03 + cyc * 0.22;
        }
      } else {
        // Animate flickering fire cones on barrel spill craters
        for (let fIdx = 0; fIdx < z.flames.length; fIdx++) {
          const flame = z.flames[fIdx];
          const flick =
            0.72 +
            0.35 * Math.sin(z.age * (13 + fIdx * 2.7) + z.seed) +
            0.18 * Math.cos(z.age * (21 + fIdx * 3.1));
          const baseW = fIdx === 0 ? 1.15 : 0.72;
          flame.scale.set(
            baseW * shrinkScale * (0.85 + 0.2 * flick),
            baseW * lifeAlpha * Math.max(0.25, flick * 1.15),
            baseW * shrinkScale * (0.85 + 0.2 * flick),
          );
          flame.rotation.y += dt * (fIdx % 2 === 0 ? 2.4 : -2.1);
        }
      }

      // Periodically emit rising toxic fumes or glowing embers
      if (onSpawnVapor && lifeAlpha > 0.25) {
        z.particleTimer -= dt;
        if (z.particleTimer <= 0) {
          z.particleTimer = z.kind === 'toxic_waste' ? 0.32 + Math.random() * 0.25 : 0.16 + Math.random() * 0.16;
          const a = Math.random() * Math.PI * 2;
          const r = Math.random() * z.radius * 0.72 * shrinkScale;
          const px = z.x + Math.cos(a) * r;
          const pz = z.z + Math.sin(a) * r;
          const colorHex =
            z.kind === 'toxic_waste'
              ? Math.random() < 0.65
                ? 0x84ff2e
                : 0xd9ff66
              : Math.random() < 0.75
                ? 0xff7b1c
                : 0xfacc15;
          onSpawnVapor(px, z.y + 0.16, pz, colorHex, 1, z.kind === 'toxic_waste' ? 1.4 : 2.8);
        }
      }
    }
  }

  /**
   * Evaluates whether a world position (player or enemy feet) is inside any active hazard zone.
   */
  public sampleAt(x: number, y: number, z: number, entityRadius = 0.45): HazardSampleResult {
    let best: HazardZoneEntity | null = null;
    let bestSeverity = 0;

    for (const hz of this.zones) {
      // Fade out damage gently during the final 1.2s of expiring temporary spills
      let lifeFactor = 1;
      if (hz.duration > 0) {
        const rem = hz.duration - hz.age;
        if (rem <= 0.4) continue;
        if (rem < 1.8) lifeFactor = rem / 1.8;
      }

      // Elevation band check — jumping or jetpacking clear of the pool avoids damage!
      if (y < hz.y - 0.35 || y > hz.y + hz.height) continue;

      const effectiveRadius = hz.radius * (hz.duration > 0 ? 0.65 + 0.35 * lifeFactor : 1) + entityRadius * 0.55;
      const dist = Math.hypot(x - hz.x, z - hz.z);
      if (dist <= effectiveRadius) {
        const proximity = Math.max(0.35, 1 - (dist / Math.max(0.1, effectiveRadius)) * 0.55);
        const severity = proximity * lifeFactor * (hz.kind === 'barrel_fire' ? 1.15 : 1.0);
        if (severity > bestSeverity) {
          bestSeverity = severity;
          best = hz;
        }
      }
    }

    if (!best) {
      return {
        inHazard: false,
        kind: 'none',
        damagePerTick: 0,
        tickInterval: 0.5,
        sourceX: x,
        sourceZ: z,
        intensity: 0,
      };
    }

    return {
      inHazard: true,
      kind: best.kind === 'toxic_waste' ? 'toxic' : 'fire',
      damagePerTick: best.damagePerTick,
      tickInterval: best.tickInterval,
      sourceX: best.x,
      sourceZ: best.z,
      intensity: Math.min(1, bestSeverity),
    };
  }

  private removeZone(zone: HazardZoneEntity): void {
    const idx = this.zones.indexOf(zone);
    if (idx !== -1) this.removeZoneAt(idx);
  }

  private removeZoneAt(index: number): void {
    const z = this.zones[index];
    this.parent.remove(z.group);
    z.surfaceMat.dispose();
    z.haloMat.dispose();
    this.zones.splice(index, 1);
  }

  public clear(): void {
    for (let i = this.zones.length - 1; i >= 0; i--) {
      this.removeZoneAt(i);
    }
  }

  public dispose(): void {
    this.clear();
    this.toxicTex.dispose();
    this.fireTex.dispose();
    this.toxicHaloTex.dispose();
    this.fireHaloTex.dispose();
    this.bubbleGeo.dispose();
    this.flameGeo.dispose();
    this.haloGeo.dispose();
    this.toxicBubbleMat.dispose();
    this.fireFlameMat.dispose();
    this.fireCoreMat.dispose();
    for (const geo of this.organicGeos) {
      geo.dispose();
    }
  }
}
