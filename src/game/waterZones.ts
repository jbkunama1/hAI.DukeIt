import * as THREE from 'three';

export interface WaterZoneDef {
  id: string;
  label: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  floorY: number;
  surfaceY: number;
  /** Color tint for water surface & underwater ambient */
  colorHex?: number;
  /** Optional secondary exclusion or secret gate check handled via bounds */
}

export interface WaterSampleResult {
  inWater: boolean;
  feetSubmerged: boolean;
  headSubmerged: boolean;
  surfaceY: number;
  floorY: number;
  submersionDepth: number;
  zone: WaterZoneDef | null;
}

interface WaterBubble {
  mesh: THREE.Mesh;
  zone: WaterZoneDef;
  x: number;
  y: number;
  z: number;
  speed: number;
  wobblePhase: number;
}

export class WaterZoneManager {
  public readonly zones: WaterZoneDef[];
  private readonly group = new THREE.Group();
  private readonly surfaceMeshes: Array<{
    mesh: THREE.Mesh;
    baseY: number;
    phase: number;
  }> = [];
  private readonly surfaceMats: THREE.MeshStandardMaterial[] = [];
  private readonly bubbles: WaterBubble[] = [];
  private readonly bubbleGeo: THREE.SphereGeometry;
  private readonly bubbleMat: THREE.MeshBasicMaterial;
  private readonly sharedGeos: THREE.BufferGeometry[] = [];
  private readonly sharedMats: THREE.Material[] = [];
  private elapsed = 0;

  // Pre-allocated scratch result (zero per-frame allocations)
  private readonly sampleOut: WaterSampleResult = {
    inWater: false,
    feetSubmerged: false,
    headSubmerged: false,
    surfaceY: 0,
    floorY: 0,
    submersionDepth: 0,
    zone: null,
  };

  constructor(scene: THREE.Scene, zones: WaterZoneDef[]) {
    this.zones = zones;
    this.bubbleGeo = new THREE.SphereGeometry(0.055, 6, 6);
    this.bubbleMat = new THREE.MeshBasicMaterial({
      color: 0xdbeafe,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    });
    this.sharedGeos.push(this.bubbleGeo);
    this.sharedMats.push(this.bubbleMat);

    for (let zi = 0; zi < zones.length; zi++) {
      const zDef = zones[zi];
      const w = zDef.maxX - zDef.minX;
      const d = zDef.maxZ - zDef.minZ;
      const cx = (zDef.minX + zDef.maxX) * 0.5;
      const cz = (zDef.minZ + zDef.maxZ) * 0.5;
      const tint = zDef.colorHex ?? 0x0ea5e9;

      // Translucent double-sided water surface (visible from above AND from below when diving!)
      const surfGeo = new THREE.PlaneGeometry(w, d, Math.max(4, Math.round(w * 1.5)), Math.max(4, Math.round(d * 1.5)));
      surfGeo.rotateX(-Math.PI / 2);
      this.sharedGeos.push(surfGeo);

      const surfMat = new THREE.MeshStandardMaterial({
        color: tint,
        emissive: 0x0369a1,
        emissiveIntensity: 0.42,
        roughness: 0.14,
        metalness: 0.18,
        transparent: true,
        opacity: 0.58,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      this.surfaceMats.push(surfMat);
      this.sharedMats.push(surfMat);

      const surfMesh = new THREE.Mesh(surfGeo, surfMat);
      surfMesh.position.set(cx, zDef.surfaceY, cz);
      this.group.add(surfMesh);
      this.surfaceMeshes.push({ mesh: surfMesh, baseY: zDef.surfaceY, phase: zi * 1.4 });

      // Subtle underwater caustic floor glow sheet just above basin floor
      const depth = Math.max(0.4, zDef.surfaceY - zDef.floorY);
      const causticsGeo = new THREE.PlaneGeometry(Math.max(0.4, w - 0.15), Math.max(0.4, d - 0.15));
      causticsGeo.rotateX(-Math.PI / 2);
      this.sharedGeos.push(causticsGeo);
      const causticsMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
      });
      this.sharedMats.push(causticsMat);
      const caustics = new THREE.Mesh(causticsGeo, causticsMat);
      caustics.position.set(cx, zDef.floorY + 0.03, cz);
      this.group.add(caustics);

      // Ambient underwater illumination so submerged tunnels & secrets are clearly readable
      const subLight = new THREE.PointLight(0x38bdf8, 8.5, Math.max(w, d) + 6, 1.5);
      subLight.position.set(cx, zDef.floorY + depth * 0.55, cz);
      this.group.add(subLight);

      // Ambient rising bubbles
      const bubbleCount = Math.min(18, Math.max(8, Math.round((w * d) * 0.35)));
      for (let b = 0; b < bubbleCount; b++) {
        const bx = zDef.minX + 0.35 + Math.random() * Math.max(0.2, w - 0.7);
        const bz = zDef.minZ + 0.35 + Math.random() * Math.max(0.2, d - 0.7);
        const by = zDef.floorY + 0.15 + Math.random() * Math.max(0.2, depth - 0.3);
        const bMesh = new THREE.Mesh(this.bubbleGeo, this.bubbleMat);
        bMesh.position.set(bx, by, bz);
        this.group.add(bMesh);
        this.bubbles.push({
          mesh: bMesh,
          zone: zDef,
          x: bx,
          y: by,
          z: bz,
          speed: 0.55 + Math.random() * 0.65,
          wobblePhase: Math.random() * Math.PI * 2,
        });
      }
    }

    scene.add(this.group);
  }

  public sampleAt(x: number, footY: number, z: number, eyeHeight = 1.55): WaterSampleResult {
    const out = this.sampleOut;
    out.inWater = false;
    out.feetSubmerged = false;
    out.headSubmerged = false;
    out.surfaceY = 0;
    out.floorY = 0;
    out.submersionDepth = 0;
    out.zone = null;

    const headY = footY + eyeHeight;
    for (let i = 0; i < this.zones.length; i++) {
      const zDef = this.zones[i];
      if (x < zDef.minX || x > zDef.maxX || z < zDef.minZ || z > zDef.maxZ) {
        continue;
      }
      if (footY <= zDef.surfaceY + 0.08 && footY >= zDef.floorY - 0.6) {
        const submersionDepth = Math.max(0, zDef.surfaceY - footY);
        out.inWater = submersionDepth > 0.05;
        out.feetSubmerged = submersionDepth > 0.2;
        out.headSubmerged = headY < zDef.surfaceY - 0.04;
        out.surfaceY = zDef.surfaceY;
        out.floorY = zDef.floorY;
        out.submersionDepth = submersionDepth;
        out.zone = zDef;
        return out;
      }
    }
    return out;
  }

  public isDeepWaterAt(x: number, z: number, minDepth = 1.35): boolean {
    for (let i = 0; i < this.zones.length; i++) {
      const zDef = this.zones[i];
      if (x >= zDef.minX && x <= zDef.maxX && z >= zDef.minZ && z <= zDef.maxZ) {
        if (zDef.surfaceY - zDef.floorY >= minDepth) {
          return true;
        }
      }
    }
    return false;
  }

  public update(dt: number): void {
    if (this.zones.length === 0) return;
    this.elapsed += dt;

    for (let i = 0; i < this.surfaceMeshes.length; i++) {
      const s = this.surfaceMeshes[i];
      s.mesh.position.y = s.baseY + Math.sin(this.elapsed * 2.1 + s.phase) * 0.028;
    }

    for (let i = 0; i < this.surfaceMats.length; i++) {
      this.surfaceMats[i].emissiveIntensity = 0.36 + Math.sin(this.elapsed * 2.7 + i) * 0.1;
    }

    for (let i = 0; i < this.bubbles.length; i++) {
      const b = this.bubbles[i];
      b.y += b.speed * dt;
      if (b.y >= b.zone.surfaceY - 0.06) {
        b.y = b.zone.floorY + 0.12;
      }
      const wx = Math.sin(this.elapsed * 3.1 + b.wobblePhase) * 0.06;
      const wz = Math.cos(this.elapsed * 2.6 + b.wobblePhase) * 0.06;
      b.mesh.position.set(b.x + wx, b.y, b.z + wz);
    }
  }

  public dispose(scene: THREE.Scene): void {
    scene.remove(this.group);
    for (const g of this.sharedGeos) g.dispose();
    for (const m of this.sharedMats) m.dispose();
  }
}
