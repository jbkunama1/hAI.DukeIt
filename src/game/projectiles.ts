import * as THREE from 'three';

export type ProjectileKind =
  | 'buckshot'
  | 'slug'
  | 'laser_bolt'
  | 'psi_ring'
  | 'bio_spike'
  | 'rpg'
  | 'freezer'
  | 'devastator';

export interface ProjectileEntity {
  mesh: THREE.Object3D;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  fromPlayer: boolean;
  kind: ProjectileKind;
  bouncesLeft: number;
  gravity: number;
  homing: number;
  whizzed: boolean;
  age: number;
  damage: number;
  life: number;
}

export interface PipeBombEntity {
  mesh: THREE.Group;
  ledMesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  grounded: boolean;
  life: number;
}

export interface SharedProjectileAssets {
  // Enemy ballistic assets
  buckshotCoreGeo: THREE.CylinderGeometry;
  buckshotGlowGeo: THREE.CylinderGeometry;
  buckshotCoreMat: THREE.MeshBasicMaterial;
  buckshotGlowMat: THREE.MeshBasicMaterial;
  slugBodyGeo: THREE.CylinderGeometry;
  slugTailGeo: THREE.ConeGeometry;
  slugBodyMat: THREE.MeshStandardMaterial;
  slugTailMat: THREE.MeshBasicMaterial;
  laserCoreGeo: THREE.CylinderGeometry;
  laserSheathGeo: THREE.CylinderGeometry;
  laserCoreMat: THREE.MeshBasicMaterial;
  laserSheathMat: THREE.MeshBasicMaterial;
  psiOuterGeo: THREE.TorusGeometry;
  psiInnerGeo: THREE.TorusGeometry;
  psiCoreGeo: THREE.SphereGeometry;
  psiOuterMat: THREE.MeshBasicMaterial;
  psiInnerMat: THREE.MeshBasicMaterial;
  psiCoreMat: THREE.MeshBasicMaterial;
  spikeGeo: THREE.ConeGeometry;
  spikeMat: THREE.MeshBasicMaterial;

  // Player projectile & pipe bomb assets
  rpgGeo: THREE.CylinderGeometry;
  rpgMat: THREE.MeshStandardMaterial;
  freezerGeo: THREE.OctahedronGeometry;
  freezerMat: THREE.MeshBasicMaterial;
  devastatorGeo: THREE.CylinderGeometry;
  devastatorMat: THREE.MeshStandardMaterial;
  pipeBodyGeo: THREE.CylinderGeometry;
  pipeBodyMat: THREE.MeshStandardMaterial;
  pipeCapGeo: THREE.CylinderGeometry;
  pipeCapMat: THREE.MeshStandardMaterial;
  pipeLedGeo: THREE.SphereGeometry;
  pipeLedOnMat: THREE.MeshBasicMaterial;
  pipeLedOffMat: THREE.MeshBasicMaterial;

  sharedGeos: Set<THREE.BufferGeometry>;
  sharedMats: Set<THREE.Material>;
}

export function createSharedProjectileAssets(): SharedProjectileAssets {
  const buckshotCoreGeo = new THREE.CylinderGeometry(0.018, 0.024, 0.42, 6);
  const buckshotGlowGeo = new THREE.CylinderGeometry(0.042, 0.016, 0.58, 6);
  const buckshotCoreMat = new THREE.MeshBasicMaterial({ color: 0xfff3b0 });
  const buckshotGlowMat = new THREE.MeshBasicMaterial({ color: 0xff7b00, transparent: true, opacity: 0.72 });

  const slugBodyGeo = new THREE.CylinderGeometry(0.036, 0.044, 0.44, 8);
  const slugTailGeo = new THREE.ConeGeometry(0.052, 0.56, 6);
  const slugBodyMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    emissive: 0xff6b00,
    emissiveIntensity: 1.2,
    metalness: 0.85,
    roughness: 0.25,
  });
  const slugTailMat = new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.82 });

  const laserCoreGeo = new THREE.CylinderGeometry(0.022, 0.022, 1.05, 6);
  const laserSheathGeo = new THREE.CylinderGeometry(0.054, 0.054, 1.18, 6);
  const laserCoreMat = new THREE.MeshBasicMaterial({ color: 0xfefce8 });
  const laserSheathMat = new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.65 });

  const psiOuterGeo = new THREE.TorusGeometry(0.32, 0.055, 8, 18);
  const psiInnerGeo = new THREE.TorusGeometry(0.18, 0.036, 6, 14);
  const psiCoreGeo = new THREE.SphereGeometry(0.11, 8, 8);
  const psiOuterMat = new THREE.MeshBasicMaterial({ color: 0xa855f7, transparent: true, opacity: 0.88 });
  const psiInnerMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.9 });
  const psiCoreMat = new THREE.MeshBasicMaterial({ color: 0xf5d0fe });

  const spikeGeo = new THREE.ConeGeometry(0.055, 0.58, 5);
  const spikeMat = new THREE.MeshBasicMaterial({ color: 0xe879f9 });

  const rpgGeo = new THREE.CylinderGeometry(0.09, 0.11, 0.6, 8);
  const rpgMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    emissive: 0xff6b00,
    emissiveIntensity: 1.5,
    roughness: 0.3,
  });

  const freezerGeo = new THREE.OctahedronGeometry(0.17, 1);
  const freezerMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });

  const devastatorGeo = new THREE.CylinderGeometry(0.055, 0.068, 0.42, 8);
  const devastatorMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xf97316,
    emissiveIntensity: 1.8,
    roughness: 0.25,
  });

  const pipeBodyGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.42, 10);
  const pipeBodyMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.35, metalness: 0.85 });
  const pipeCapGeo = new THREE.CylinderGeometry(0.13, 0.13, 0.08, 10);
  const pipeCapMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4 });
  const pipeLedGeo = new THREE.SphereGeometry(0.055, 8, 8);
  const pipeLedOnMat = new THREE.MeshBasicMaterial({ color: 0xff2233 });
  const pipeLedOffMat = new THREE.MeshBasicMaterial({ color: 0x450a0a });

  const sharedGeos = new Set<THREE.BufferGeometry>([
    buckshotCoreGeo,
    buckshotGlowGeo,
    slugBodyGeo,
    slugTailGeo,
    laserCoreGeo,
    laserSheathGeo,
    psiOuterGeo,
    psiInnerGeo,
    psiCoreGeo,
    spikeGeo,
    rpgGeo,
    freezerGeo,
    devastatorGeo,
    pipeBodyGeo,
    pipeCapGeo,
    pipeLedGeo,
  ]);

  const sharedMats = new Set<THREE.Material>([
    buckshotCoreMat,
    buckshotGlowMat,
    slugBodyMat,
    slugTailMat,
    laserCoreMat,
    laserSheathMat,
    psiOuterMat,
    psiInnerMat,
    psiCoreMat,
    spikeMat,
    rpgMat,
    freezerMat,
    devastatorMat,
    pipeBodyMat,
    pipeCapMat,
    pipeLedOnMat,
    pipeLedOffMat,
  ]);

  return {
    buckshotCoreGeo,
    buckshotGlowGeo,
    buckshotCoreMat,
    buckshotGlowMat,
    slugBodyGeo,
    slugTailGeo,
    slugBodyMat,
    slugTailMat,
    laserCoreGeo,
    laserSheathGeo,
    laserCoreMat,
    laserSheathMat,
    psiOuterGeo,
    psiInnerGeo,
    psiCoreGeo,
    psiOuterMat,
    psiInnerMat,
    psiCoreMat,
    spikeGeo,
    spikeMat,
    rpgGeo,
    rpgMat,
    freezerGeo,
    freezerMat,
    devastatorGeo,
    devastatorMat,
    pipeBodyGeo,
    pipeBodyMat,
    pipeCapGeo,
    pipeCapMat,
    pipeLedGeo,
    pipeLedOnMat,
    pipeLedOffMat,
    sharedGeos,
    sharedMats,
  };
}

export function disposeSharedProjectileAssets(assets: SharedProjectileAssets): void {
  for (const geo of assets.sharedGeos) {
    geo.dispose();
  }
  for (const mat of assets.sharedMats) {
    mat.dispose();
  }
  assets.sharedGeos.clear();
  assets.sharedMats.clear();
}

export function disposeDynamicObject(
  root: THREE.Object3D,
  sharedAssets?: SharedProjectileAssets,
): void {
  const disposedGeos = new Set<THREE.BufferGeometry>();
  const disposedMats = new Set<THREE.Material>();

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry && !sharedAssets?.sharedGeos.has(mesh.geometry) && !disposedGeos.has(mesh.geometry)) {
      disposedGeos.add(mesh.geometry);
      mesh.geometry.dispose();
    }
    const mats = Array.isArray(mesh.material)
      ? mesh.material
      : mesh.material
        ? [mesh.material]
        : [];
    for (const m of mats) {
      if (!m || sharedAssets?.sharedMats.has(m) || disposedMats.has(m)) continue;
      disposedMats.add(m);
      m.dispose();
    }
  });
}
