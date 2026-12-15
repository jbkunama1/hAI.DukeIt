import * as THREE from 'three';
import { AABBCollider, FloorZone, PickupType, SectorConfig } from './types';
import { ProceduralTextureSet } from './textures';
import {
  createCinemaTicketBoothModel,
  createFireHydrantModel,
  createGooseneckLampModel,
  createPalmTreeModel,
  createPoliceCruiserModel,
  createRooftopVentPipeModel,
  createWaterTowerModel,
} from './models';
import { DynamicNeonLightMapSystem } from './dynamicLightmap';
import { HazardSpawnDef } from './hazardZones';
import {
  createCameraTerminalProp,
  createColaMachineProp,
  createDestructibleProp,
  createLightSwitchProp,
  createMirrorProp,
  createWaterSourceProp,
  DestructiblePropEntity,
  InteractivePropEntity,
} from './interactables';
import type { MovingPlatformEntity } from './platforms';
import type { WaterZoneDef } from './waterZones';

export type { DestructiblePropEntity, InteractivePropEntity, WaterZoneDef };

export type SecretUnlockMode = 'push' | 'vent' | 'cracked';

export interface SecretPanelEntity {
  id: string;
  name: string;
  mode: SecretUnlockMode;
  mesh: THREE.Mesh;
  collider: AABBCollider;
  baseY: number;
  maxY: number;
  minY: number;
  slideHeight: number;
  interactPos: THREE.Vector3;
  cluePrompt: string;
  triggerBounds: { minX: number; maxX: number; minY: number; maxY: number; minZ: number; maxZ: number };
  hp: number;
  maxHp: number;
  opened: boolean;
  openProgress: number;
  discovered: boolean;
}

export interface LevelData {
  levelGroup: THREE.Group;
  colliders: AABBCollider[];
  floorZones: FloorZone[];
  doorMesh: THREE.Mesh;
  doorCollider: AABBCollider;
  doorLight: THREE.PointLight;
  doorPos: { x: number; z: number; baseY: number };
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  nukeSwitchPos: THREE.Vector3;
  nukeButtonMesh: THREE.Mesh;
  rotatingFans: THREE.Object3D[];
  marqueeLight: THREE.PointLight;
  policeLights: THREE.PointLight[];
  neonLightMaps: DynamicNeonLightMapSystem;
  secrets: SecretPanelEntity[];
  interactiveProps: InteractivePropEntity[];
  destructibles: DestructiblePropEntity[];
  platforms: MovingPlatformEntity[];
  waterZones: WaterZoneDef[];
  barrelSpawns: Array<{ x: number; y: number; z: number }>;
  hazardSpawns: HazardSpawnDef[];
  pickupSpawns: Array<{ type: PickupType; x: number; y: number; z: number }>;
  playerSpawn: { x: number; y: number; z: number; yaw: number };
  objectiveNeedKey: string;
  objectiveNeedDoor: string;
  objectiveNeedNuke: string;
  doorLockToast: string;
  doorPromptLocked: string;
  titleCamOrbit: { centerX: number; centerZ: number; radiusX: number; radiusZ: number; baseY: number };
  titleCamTarget: { x: number; y: number; z: number };
  dispose: () => void;
}

export function disposeLevelResources(
  levelGroup: THREE.Group,
  neonLightMaps: DynamicNeonLightMapSystem,
  textures: ProceduralTextureSet,
): void {
  const sharedTextures = new Set<THREE.Texture>([
    textures.asphalt,
    textures.concrete,
    textures.brick,
    textures.carpet,
    textures.cinemaWall,
    textures.skyscraper,
    textures.marquee,
    textures.billboard,
    textures.barrel,
    textures.crate,
    textures.securityDoorLocked,
    textures.securityDoorOpen,
    textures.nukeButton,
    textures.contactShadow,
    textures.pigSkin,
    textures.lizardScales,
    textures.brainFolds,
    textures.crackedWall,
    textures.secretVentGrate,
    textures.secretPoster,
    textures.secretPanel,
    textures.skyDome,
    textures.brickBump,
    textures.concreteBump,
    textures.asphaltBump,
    textures.posterB,
    textures.posterC,
    ...textures.bloodFloorDecals,
    ...textures.bloodWallDecals,
    ...Object.values(textures.enemySprites),
    textures.enemySpriteAtlas,
  ]);
  const disposedGeos = new Set<THREE.BufferGeometry>();
  const disposedMats = new Set<THREE.Material>();

  levelGroup.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry && !disposedGeos.has(mesh.geometry)) {
      disposedGeos.add(mesh.geometry);
      mesh.geometry.dispose();
    }
    const mats = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
    for (const m of mats) {
      if (!m || disposedMats.has(m)) continue;
      disposedMats.add(m);
      const std = m as THREE.MeshStandardMaterial;
      if (std.map && !sharedTextures.has(std.map)) std.map.dispose();
      if (std.emissiveMap && !sharedTextures.has(std.emissiveMap)) std.emissiveMap.dispose();
      if (std.bumpMap && !sharedTextures.has(std.bumpMap)) std.bumpMap.dispose();
      m.dispose();
    }
  });

  neonLightMaps.dispose();
}

export const SECTORS: SectorConfig[] = [
  {
    index: 1,
    title: 'Hollywood Rooftops',
    subtitle: 'E1L1 · Starlite Cinema Block',
    spawns: [
      { type: 'trooper', x: -8, y: 0, z: 10 },
      { type: 'trooper', x: 4, y: 0, z: 8 },
      { type: 'trooper', x: -2, y: 0, z: -8 },
      { type: 'pigcop', x: 10, y: 0, z: -2 },
      { type: 'trooper', x: -8, y: 0, z: -20 },
      { type: 'pigcop', x: 7, y: 0, z: -21 },
      { type: 'trooper', x: 0, y: 3.0, z: -24 },
      { type: 'pigcop', x: 18, y: 0, z: 6 },
      { type: 'enforcer', x: 16.5, y: 0, z: -8 },
      { type: 'sentry', x: -11, y: 0, z: -6 },
      { type: 'commander', x: 0, y: 0, z: -19.5 },
    ],
  },
  {
    index: 2,
    title: 'Red Light Metro',
    subtitle: 'E1L2 · Toxic Subway & Bio-Foundry',
    spawns: [
      { type: 'trooper', x: -13.5, y: 0, z: 4.0 },
      { type: 'trooper', x: -19.8, y: 0.45, z: -1.5 },
      { type: 'pigcop', x: -7.5, y: 0, z: -4.0 },
      { type: 'trooper', x: 2.0, y: 2.4, z: 6.0 },
      { type: 'pigcop', x: 12.2, y: 0, z: 2.5 },
      { type: 'octabrain', x: 2.0, y: 2.4, z: -5.0 },
      { type: 'pigcop', x: -6.5, y: 0, z: -18.5 },
      { type: 'trooper', x: 7.5, y: 0, z: -18.5 },
      { type: 'octabrain', x: -3.5, y: 2.6, z: -33.6 },
      { type: 'pigcop', x: 16.2, y: 0, z: -6.0 },
      { type: 'octabrain', x: 23.0, y: 0, z: -2.0 },
      { type: 'enforcer', x: -8.0, y: 0, z: 6.5 },
      { type: 'enforcer', x: 14.5, y: 0, z: 8.0 },
      { type: 'enforcer', x: -3.5, y: 0, z: -24.0 },
      { type: 'sentry', x: -14.0, y: 0, z: 0.0 },
      { type: 'sentry', x: 8.0, y: 2.4, z: 6.0 },
      { type: 'sentry', x: 16.5, y: 0, z: -10.5 },
      { type: 'sentry', x: 5.5, y: 0, z: -22.5 },
      { type: 'commander', x: 15.5, y: 0, z: 0.5 },
      { type: 'commander', x: 2.0, y: 0, z: -10.5 },
      { type: 'boss', x: 1.0, y: 0, z: -28.0 },
    ],
  },
];

export function buildHollywoodLevel(textures: ProceduralTextureSet): LevelData {
  const levelGroup = new THREE.Group();
  const colliders: AABBCollider[] = [];
  const floorZones: FloorZone[] = [];
  const rotatingFans: THREE.Object3D[] = [];
  const policeLights: THREE.PointLight[] = [];
  const secrets: SecretPanelEntity[] = [];
  const interactiveProps: InteractivePropEntity[] = [];
  const destructibles: DestructiblePropEntity[] = [];
  const platforms: MovingPlatformEntity[] = [];
  const neonLightMaps = new DynamicNeonLightMapSystem();

  const addBox = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    collide = true,
    castShadow = true,
    tag?: string,
  ): THREE.Mesh => {
    const geo = new THREE.BoxGeometry(w, h, d);
    // Provide uv1 coordinates so Three.js dynamic lightMap samples cleanly on city walls
    geo.setAttribute('uv1', geo.attributes.uv);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    levelGroup.add(mesh);
    if (collide) {
      colliders.push({
        minX: x - w / 2,
        maxX: x + w / 2,
        minY: y - h / 2,
        maxY: y + h / 2,
        minZ: z - d / 2,
        maxZ: z + d / 2,
        tag,
      });
    }
    return mesh;
  };

  // Materials (authentic gritty matte 1996 Build-engine surfaces + dynamic flickering neon lightMaps!)
  const asphaltMat = new THREE.MeshStandardMaterial({
    map: textures.asphalt,
    bumpMap: textures.asphaltBump,
    bumpScale: 0.045,
    lightMap: neonLightMaps.streetLightMap,
    lightMapIntensity: 2.65,
    roughness: 0.94,
    metalness: 0.04,
    envMapIntensity: 0.16,
  });
  const concreteMat = new THREE.MeshStandardMaterial({
    map: textures.concrete,
    bumpMap: textures.concreteBump,
    bumpScale: 0.05,
    roughness: 0.92,
    metalness: 0.04,
    envMapIntensity: 0.16,
  });
  const brickMat = new THREE.MeshStandardMaterial({
    map: textures.brick,
    bumpMap: textures.brickBump,
    bumpScale: 0.08,
    lightMap: neonLightMaps.brickLightMap,
    lightMapIntensity: 1.65,
    roughness: 0.94,
    metalness: 0.02,
    envMapIntensity: 0.12,
  });
  const carpetMat = new THREE.MeshStandardMaterial({
    map: textures.carpet,
    roughness: 0.96,
    metalness: 0.0,
    envMapIntensity: 0.08,
  });
  const cinemaMat = new THREE.MeshStandardMaterial({
    map: textures.cinemaWall,
    bumpMap: textures.concreteBump,
    bumpScale: 0.03,
    lightMap: neonLightMaps.cinemaLightMap,
    lightMapIntensity: 1.75,
    roughness: 0.82,
    metalness: 0.12,
    envMapIntensity: 0.22,
  });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.34, metalness: 0.78 });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.7 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd4a138, roughness: 0.24, metalness: 0.88 });
  const crateMat = new THREE.MeshStandardMaterial({ map: textures.crate, roughness: 0.72, metalness: 0.1 });
  const skyscraperMat = new THREE.MeshStandardMaterial({
    map: textures.skyscraper,
    emissive: 0x26213d,
    emissiveMap: textures.skyscraper,
    emissiveIntensity: 0.95,
    roughness: 0.5,
    metalness: 0.4,
  });

  // Secret clue materials
  const ventSecretMat = new THREE.MeshStandardMaterial({
    map: textures.secretVentGrate,
    emissive: 0x06b6d4,
    emissiveMap: textures.secretVentGrate,
    emissiveIntensity: 0.45,
    roughness: 0.38,
    metalness: 0.75,
  });
  const posterSecretMat = new THREE.MeshStandardMaterial({
    map: textures.secretPoster,
    emissive: 0xd97706,
    emissiveMap: textures.secretPoster,
    emissiveIntensity: 0.38,
    roughness: 0.45,
    metalness: 0.18,
  });
  const crackedWallMat = new THREE.MeshStandardMaterial({
    map: textures.crackedWall,
    emissive: 0x9a3412,
    emissiveMap: textures.crackedWall,
    emissiveIntensity: 0.28,
    roughness: 0.88,
    metalness: 0.05,
  });
  const secretPanelMat = new THREE.MeshStandardMaterial({
    map: textures.secretPanel,
    emissive: 0xb45309,
    emissiveMap: textures.secretPanel,
    emissiveIntensity: 0.24,
    roughness: 0.42,
    metalness: 0.65,
  });

  const registerSecret = (
    id: string,
    name: string,
    mode: SecretUnlockMode,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    cluePrompt: string,
    triggerBounds: SecretPanelEntity['triggerBounds'],
    hp: number,
  ) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    levelGroup.add(mesh);
    const collider: AABBCollider = {
      minX: x - w / 2,
      maxX: x + w / 2,
      minY: y - h / 2,
      maxY: y + h / 2,
      minZ: z - d / 2,
      maxZ: z + d / 2,
      tag: `secret:${id}`,
    };
    colliders.push(collider);
    secrets.push({
      id,
      name,
      mode,
      mesh,
      collider,
      baseY: y,
      minY: y - h / 2,
      maxY: y + h / 2,
      slideHeight: h - 0.1,
      interactPos: new THREE.Vector3(x, y, z),
      cluePrompt,
      triggerBounds,
      hp,
      maxHp: hp,
      opened: false,
      openProgress: 0,
      discovered: false,
    });
  };

  // =========================================================================
  // 1. GROUND & SIDEWALKS (Main Hollywood Boulevard Street y = 0)
  // =========================================================================
  const streetGeo = new THREE.PlaneGeometry(76, 76);
  streetGeo.setAttribute('uv1', streetGeo.attributes.uv);
  const street = new THREE.Mesh(streetGeo, asphaltMat);
  street.rotation.x = -Math.PI / 2;
  street.receiveShadow = true;
  levelGroup.add(street);

  const outerGround = new THREE.Mesh(
    new THREE.PlaneGeometry(260, 260),
    new THREE.MeshStandardMaterial({ color: 0x11131b, roughness: 0.95, metalness: 0.05 }),
  );
  outerGround.rotation.x = -Math.PI / 2;
  outerGround.position.y = -0.05;
  levelGroup.add(outerGround);

  // =========================================================================
  // 2. WEST ROOFTOP HELIPAD SPAWN DECK + SECRET #1 (HVAC VENT DUCT)
  // =========================================================================
  addBox(12, 3.2, 22, -20, 1.6, 1, concreteMat, true, true);
  floorZones.push({ minX: -26, maxX: -14, minZ: -10, maxZ: 12, y: 3.2 });

  // Low rooftop parapet walls (west & south edges — split at x: -22..-18 for open Water Tank access!)
  addBox(0.8, 1.2, 22, -25.6, 3.8, 1, concreteMat, true);
  addBox(4.0, 1.2, 0.8, -24.0, 3.8, 11.6, concreteMat, true);
  addBox(4.0, 1.2, 0.8, -16.0, 3.8, 11.6, concreteMat, true);

  // =========================================================================
  // 2B. OPEN ROOFTOP WATER TOWER TANK (z: 12..23) + UNDERWATER SECRET #6
  // =========================================================================
  const waterZones: WaterZoneDef[] = [];
  {
    const waterWallMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      map: textures.concrete,
      roughness: 0.78,
      metalness: 0.18,
    });
    // Entry catwalk bridge from West Rooftop (y = 3.2) to Water Tank rim
    addBox(4.0, 3.2, 1.4, -20.0, 1.6, 12.6, concreteMat, true);
    floorZones.push({ minX: -22.2, maxX: -17.8, minZ: 11.8, maxZ: 13.4, y: 3.2 });

    // Basin floor slab (top = 0.5)
    addBox(8.6, 0.5, 6.4, -20.4, 0.25, 16.2, waterWallMat, true);
    floorZones.push({ minX: -24.4, maxX: -16.4, minZ: 13.2, maxZ: 19.2, y: 0.5 });

    // Submerged concrete exit steps at North entry (swim/walk out cleanly back to y=3.2)
    addBox(2.8, 2.1, 0.55, -20.0, 1.55, 13.6, waterWallMat, true);
    floorZones.push({ minX: -21.5, maxX: -18.5, minZ: 13.3, maxZ: 13.9, y: 2.6 });
    addBox(2.8, 1.2, 0.55, -20.0, 1.1, 14.15, waterWallMat, true);
    floorZones.push({ minX: -21.5, maxX: -18.5, minZ: 13.85, maxZ: 14.45, y: 1.7 });

    // Perimeter tank containment walls (top at y = 3.6)
    addBox(0.8, 3.6, 6.8, -24.8, 1.8, 16.2, waterWallMat, true);
    addBox(0.8, 3.6, 6.8, -16.0, 1.8, 16.2, waterWallMat, true);
    addBox(2.8, 3.6, 0.8, -23.4, 1.8, 13.0, waterWallMat, true);
    addBox(1.8, 3.6, 0.8, -17.1, 1.8, 13.0, waterWallMat, true);

    // South tank wall (z = 19.6) split around Underwater Secret #6 ('rooftop_cistern', x: -21.8..-19.0)
    addBox(2.6, 3.6, 0.8, -23.5, 1.8, 19.6, waterWallMat, true);
    addBox(3.0, 3.6, 0.8, -17.5, 1.8, 19.6, waterWallMat, true);
    addBox(3.4, 0.7, 0.8, -20.4, 3.25, 19.6, waterWallMat, true);

    registerSecret(
      'rooftop_cistern',
      'Submerged Tower Cistern',
      'vent',
      2.8,
      2.4,
      0.35,
      -20.4,
      1.7,
      19.6,
      ventSecretMat,
      '[E] Pry Submerged Cistern Grate · or Kick [F] / Shoot',
      { minX: -22.4, maxX: -18.4, minY: 0.3, maxY: 3.4, minZ: 19.9, maxZ: 22.8 },
      24,
    );

    // Underwater Secret #6 flooded alcove behind South tank wall (z: 19.6..22.8)
    addBox(4.2, 0.5, 3.4, -20.4, 0.25, 21.2, waterWallMat, true);
    floorZones.push({ minX: -22.2, maxX: -18.6, minZ: 19.3, maxZ: 22.8, y: 0.5 });
    addBox(0.6, 3.6, 3.4, -22.5, 1.8, 21.2, waterWallMat, true);
    addBox(0.6, 3.6, 3.4, -18.3, 1.8, 21.2, waterWallMat, true);
    addBox(4.6, 3.6, 0.6, -20.4, 1.8, 22.8, waterWallMat, true);
    addBox(4.8, 0.4, 3.6, -20.4, 3.7, 21.2, darkMetalMat, false, false);
    const cisLight = new THREE.PointLight(0x38bdf8, 8.5, 8, 1.5);
    cisLight.position.set(-20.4, 2.7, 21.2);
    levelGroup.add(cisLight);

    // Overhead open truss struts framing the Rooftop Water Tank
    [
      [-24.8, 13.0],
      [-16.0, 13.0],
      [-24.8, 19.6],
      [-16.0, 19.6],
    ].forEach(([px, pz]) => {
      addBox(0.28, 2.2, 0.28, px, 4.7, pz, darkMetalMat, false);
    });
    addBox(9.2, 0.24, 0.28, -20.4, 5.7, 19.6, darkMetalMat, false);

    waterZones.push({
      id: 'l1_water_tower',
      label: 'WATER TANK',
      minX: -24.4,
      maxX: -16.4,
      minZ: 13.2,
      maxZ: 22.6,
      floorY: 0.5,
      surfaceY: 3.25,
      colorHex: 0x0ea5e9,
    });
  }

  // North Rooftop HVAC Housing Wall (z = -9.6) split for SECRET #1 Breakable Vent Grate!
  addBox(2.6, 2.9, 0.8, -24.7, 4.65, -9.6, concreteMat, true);
  addBox(6.6, 2.9, 0.8, -17.3, 4.65, -9.6, concreteMat, true);
  addBox(3.0, 0.55, 0.8, -22.0, 5.85, -9.6, steelMat, false);

  registerSecret(
    'rooftop_vent',
    'Rooftop Cryo Duct',
    'vent',
    2.8,
    2.4,
    0.35,
    -22.0,
    4.4,
    -9.6,
    ventSecretMat,
    '[E] Pry Vent Grate · or Kick [F] / Shoot to Breach',
    { minX: -25.4, maxX: -18.6, minY: 2.8, maxY: 6.2, minZ: -15.6, maxZ: -10.1 },
    20,
  );

  // Enclosed Secret #1 Duct Chamber behind vent (x: -25.6..-18.4, z: -15.6..-9.8, y = 3.2)
  addBox(7.2, 3.2, 6.0, -22.0, 1.6, -12.8, concreteMat, true);
  floorZones.push({ minX: -25.4, maxX: -18.6, minZ: -15.6, maxZ: -9.2, y: 3.2 });
  addBox(0.7, 3.0, 6.2, -25.6, 4.7, -12.8, steelMat, true);
  addBox(0.7, 3.0, 6.2, -18.4, 4.7, -12.8, steelMat, true);
  addBox(7.6, 3.0, 0.7, -22.0, 4.7, -15.6, steelMat, true);
  addBox(7.8, 0.4, 6.4, -22.0, 6.2, -12.8, darkMetalMat, false, false);
  const secret1Light = new THREE.PointLight(0x22d3ee, 10, 10, 1.6);
  secret1Light.position.set(-22.0, 5.2, -12.8);
  levelGroup.add(secret1Light);

  // Sloped exterior ramp connecting Rooftop (x=-14, y=3.2) down to Street (x=-8, y=0) at z: 2..8
  const rampLen = Math.hypot(6, 3.2);
  const rampAngle = Math.atan2(3.2, 6);
  const rampMesh = new THREE.Mesh(new THREE.BoxGeometry(rampLen, 0.35, 5.6), steelMat);
  rampMesh.position.set(-11, 1.5, 5);
  rampMesh.rotation.z = -rampAngle;
  rampMesh.receiveShadow = true;
  rampMesh.castShadow = true;
  levelGroup.add(rampMesh);
  floorZones.push({
    minX: -14.2,
    maxX: -7.8,
    minZ: 2.1,
    maxZ: 7.9,
    y: 0,
    rampAxis: 'x',
    yStart: 3.2,
    yEnd: 0,
  });

  // Cargo Service Elevator connecting Street (y=0.06) <-> West Rooftop (y=3.2) at x=-12.5, z=-7.4
  {
    const liftX = -12.5;
    const liftStartY = 0.06;
    const liftEndY = 3.2;
    const liftZ = -7.4;
    const halfW = 1.35;
    const halfD = 1.3;
    const thick = 0.28;
    const liftGroup = new THREE.Group();
    liftGroup.position.set(liftX, liftStartY, liftZ);

    const deckMesh = new THREE.Mesh(
      new THREE.BoxGeometry(halfW * 2, thick, halfD * 2),
      steelMat,
    );
    deckMesh.position.set(0, -thick / 2, 0);
    deckMesh.castShadow = true;
    deckMesh.receiveShadow = true;
    liftGroup.add(deckMesh);

    const trimMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.45, metalness: 0.3 });
    const trimE = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, halfD * 2), trimMat);
    trimE.position.set(halfW - 0.06, -0.05, 0);
    const trimN = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2, 0.14, 0.12), trimMat);
    trimN.position.set(0, -0.05, -halfD + 0.06);
    const trimS = trimN.clone();
    trimS.position.z = halfD - 0.06;
    liftGroup.add(trimE, trimN, trimS);

    const ledMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const padLed = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, 0.22), ledMat);
    padLed.position.set(halfW - 0.25, 0.04, -halfD + 0.25);
    liftGroup.add(padLed);
    levelGroup.add(liftGroup);

    // Stationary guide rails & upper gantry beam
    addBox(0.18, 4.6, 0.18, liftX + halfW - 0.08, 2.3, liftZ - halfD + 0.08, darkMetalMat, true);
    addBox(0.18, 4.6, 0.18, liftX + halfW - 0.08, 2.3, liftZ + halfD - 0.08, darkMetalMat, true);
    addBox(0.24, 0.24, halfD * 2 + 0.1, liftX + halfW - 0.08, 4.65, liftZ, darkMetalMat, false);

    // Bottom & Top call switch posts
    addBox(0.26, 1.1, 0.26, -10.8, 0.55, -8.85, darkMetalMat, false);
    const botLed = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.08), ledMat);
    botLed.position.set(-10.8, 0.95, -8.72);
    levelGroup.add(botLed);

    addBox(0.26, 1.1, 0.26, -14.25, 3.75, -8.85, darkMetalMat, false);
    const topLed = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.08), ledMat);
    topLed.position.set(-14.25, 4.15, -8.72);
    levelGroup.add(topLed);

    const deckCollider: AABBCollider = {
      minX: liftX - halfW,
      maxX: liftX + halfW,
      minY: liftStartY - thick,
      maxY: liftStartY,
      minZ: liftZ - halfD,
      maxZ: liftZ + halfD,
      tag: 'platform:l1_rooftop_lift',
    };
    colliders.push(deckCollider);

    const deckFloorZone: FloorZone = {
      minX: liftX - halfW - 0.1,
      maxX: liftX + halfW + 0.1,
      minZ: liftZ - halfD - 0.1,
      maxZ: liftZ + halfD + 0.1,
      y: liftStartY,
    };
    floorZones.push(deckFloorZone);

    platforms.push({
      id: 'l1_rooftop_lift',
      label: 'Rooftop Cargo Lift',
      trigger: 'interact',
      state: 'idle_start',
      startX: liftX,
      startY: liftStartY,
      startZ: liftZ,
      endX: liftX,
      endY: liftEndY,
      endZ: liftZ,
      x: liftX,
      y: liftStartY,
      z: liftZ,
      prevX: liftX,
      prevY: liftStartY,
      prevZ: liftZ,
      dx: 0,
      dy: 0,
      dz: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      speed: 2.6,
      waitDuration: 0,
      waitTimer: 0,
      warningDuration: 0,
      warningTimer: 0,
      halfW,
      halfD,
      thickness: thick,
      deckCollider,
      deckFloorZone,
      meshGroup: liftGroup,
      extraColliders: [],
      extraFloorZones: [],
      extraDestructibles: [],
      callSwitches: [
        { x: -10.8, y: 0.9, z: -8.85, radius: 2.5 },
        { x: -14.25, y: 4.1, z: -8.85, radius: 2.5 },
      ],
      indicatorMats: [ledMat],
      beaconLights: [],
    });
  }

  // Rooftop HVAC Fan Unit with Cylindrical Shroud Ring + Iconic Wooden Water Tower + Curved Vent Pipes!
  const fanHousing = new THREE.Mesh(new THREE.CylinderGeometry(1.38, 1.46, 1.05, 18), steelMat);
  fanHousing.position.set(-22.5, 3.72, -5.5);
  fanHousing.castShadow = true;
  const fanRim = new THREE.Mesh(new THREE.TorusGeometry(1.38, 0.09, 8, 22), darkMetalMat);
  fanRim.rotation.x = Math.PI / 2;
  fanRim.position.set(-22.5, 4.26, -5.5);
  levelGroup.add(fanHousing, fanRim);
  colliders.push({ minX: -23.9, maxX: -21.1, minY: 3.2, maxY: 4.35, minZ: -6.9, maxZ: -4.1 });
  const fanHub = new THREE.Group();
  fanHub.position.set(-22.5, 4.3, -5.5);
  const fanCenter = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.18, 12), brassMat);
  fanHub.add(fanCenter);
  for (let i = 0; i < 4; i++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.05, 0.3), darkMetalMat);
    blade.rotation.y = (i * Math.PI) / 4;
    blade.rotation.x = 0.2;
    fanHub.add(blade);
  }
  levelGroup.add(fanHub);
  rotatingFans.push(fanHub);

  // Classic 1996 Rooftop Wooden Water Tower on SW corner of rooftop!
  const waterTower = createWaterTowerModel();
  waterTower.position.set(-23.6, 3.2, 9.6);
  levelGroup.add(waterTower);
  colliders.push({ minX: -24.9, maxX: -22.3, minY: 3.2, maxY: 8.8, minZ: 8.3, maxZ: 10.9 });

  // Curved Sheet-Metal HVAC Duct Elbows on rooftop
  const ventPipe1 = createRooftopVentPipeModel();
  ventPipe1.position.set(-24.4, 3.2, -1.6);
  const ventPipe2 = createRooftopVentPipeModel();
  ventPipe2.position.set(-24.4, 3.2, -8.2);
  ventPipe2.rotation.y = 0.65;
  levelGroup.add(ventPipe1, ventPipe2);

  // Iconic Neon Rooftop Billboard ("ATOMIC COLA")
  addBox(0.4, 4.2, 0.4, -24.6, 5.3, -2, steelMat, false);
  addBox(0.4, 4.2, 0.4, -24.6, 5.3, 6, steelMat, false);
  const billboardMat = new THREE.MeshStandardMaterial({
    map: textures.billboard,
    emissive: 0xffaa33,
    emissiveMap: textures.billboard,
    emissiveIntensity: 0.9,
    roughness: 0.35,
  });
  const billboardMesh = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.6, 9.6), billboardMat);
  billboardMesh.position.set(-24.4, 6.2, 2);
  levelGroup.add(billboardMesh);
  neonLightMaps.registerExistingSign({
    id: 'rooftop_billboard',
    worldX: -19.5,
    worldZ: 2.0,
    streetRadius: 12.0,
    colorHex: '#ffaa33',
    brokenness: 0.35,
    signMat: billboardMat,
    sparkPos: new THREE.Vector3(-24.0, 5.8, 2.0),
  });

  // =========================================================================
  // 3. NORTH "STARLITE CINEMA", MEZZANINE + SECRET #2 (POSTER) & #4 (BOOTH)
  // =========================================================================
  const lobbyFloor = new THREE.Mesh(new THREE.PlaneGeometry(27.6, 13.4), carpetMat);
  lobbyFloor.rotation.x = -Math.PI / 2;
  lobbyFloor.position.set(0, 0.03, -22.5);
  lobbyFloor.receiveShadow = true;
  levelGroup.add(lobbyFloor);

  // Cinema Front Facade (with 2 low 1.40m crouch-only HVAC intake crawl-ducts!)
  // West Wing (-14..-4) split around West Intake Crawl-Duct at x = -11.0 (x: -12.2..-9.8)
  addBox(1.8, 7.6, 1.0, -13.1, 3.8, -16, cinemaMat, true);
  addBox(5.8, 7.6, 1.0, -6.9, 3.8, -16, cinemaMat, true);
  addBox(2.4, 6.2, 1.0, -11.0, 4.5, -16, cinemaMat, true, true, 'crawl_lintel');

  // East Wing (4..14) split around East Intake Crawl-Duct at x = 10.6 (x: 9.4..11.8)
  addBox(5.4, 7.6, 1.0, 6.7, 3.8, -16, cinemaMat, true);
  addBox(2.2, 7.6, 1.0, 12.9, 3.8, -16, cinemaMat, true);
  addBox(2.4, 6.2, 1.0, 10.6, 4.5, -16, cinemaMat, true, true, 'crawl_lintel');

  // Center Cinema Entrance Lintel
  addBox(8.2, 3.2, 1.0, 0, 6.0, -16, cinemaMat, false);

  // Sheet-metal framing & duct lights for both Starlite Cinema crawl-shaft shortcuts
  const ductWarnMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.45, metalness: 0.35 });
  [-11.0, 10.6].forEach((dx) => {
    addBox(2.6, 0.24, 2.2, dx, 1.52, -16.0, steelMat, true, true, 'crawl_lintel');
    addBox(0.14, 1.4, 2.2, dx - 1.13, 0.7, -16.0, darkMetalMat, false);
    addBox(0.14, 1.4, 2.2, dx + 1.13, 0.7, -16.0, darkMetalMat, false);
    addBox(2.4, 0.1, 0.14, dx, 1.42, -14.88, ductWarnMat, false, false);
    addBox(2.4, 0.1, 0.14, dx, 1.42, -17.12, ductWarnMat, false, false);
    const ductLight = new THREE.PointLight(0x22d3ee, 4.5, 6.5, 1.6);
    ductLight.position.set(dx, 1.18, -16.0);
    levelGroup.add(ductLight);
  });
  // West Cinema Wall
  addBox(1.0, 7.6, 13.5, -14, 3.8, -22.5, cinemaMat, true);

  // East Cinema Wall (x = 14) split for SECRET #2 ("L.A. RUMBLE" Poster Vault!)
  addBox(1.0, 7.6, 2.55, 14, 3.8, -17.025, cinemaMat, true);
  addBox(1.0, 7.6, 7.55, 14, 3.8, -25.475, cinemaMat, true);
  addBox(1.0, 4.0, 3.5, 14, 5.6, -20.0, cinemaMat, false);

  registerSecret(
    'cinema_poster',
    'Starlite VIP Backstage',
    'push',
    0.45,
    3.6,
    3.4,
    14.0,
    1.8,
    -20.0,
    posterSecretMat,
    '[E] Push Suspicious "L.A. Rumble" Poster',
    { minX: 14.4, maxX: 19.4, minY: -0.2, maxY: 4.0, minZ: -22.8, maxZ: -17.2 },
    9999,
  );

  // Secret #2 Enclosed VIP Vault behind East Cinema Wall
  const vaultFloor = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 5.8), carpetMat);
  vaultFloor.rotation.x = -Math.PI / 2;
  vaultFloor.position.set(17.0, 0.03, -20.0);
  vaultFloor.receiveShadow = true;
  levelGroup.add(vaultFloor);
  addBox(0.8, 4.2, 6.2, 19.6, 2.1, -20.0, cinemaMat, true);
  addBox(5.6, 4.2, 0.8, 17.0, 2.1, -23.0, cinemaMat, true);
  addBox(5.6, 4.2, 0.8, 17.0, 2.1, -17.0, cinemaMat, true);
  addBox(6.0, 0.4, 6.4, 17.0, 4.3, -20.0, darkMetalMat, false, false);
  const secret2Light = new THREE.PointLight(0xf59e0b, 10, 10, 1.6);
  secret2Light.position.set(17.2, 3.2, -20.0);
  levelGroup.add(secret2Light);

  // Rear Cinema Wall (z = -29) split at Mezzanine level for SECRET #4 (Projection Booth!)
  addBox(19.9, 7.6, 1.0, -4.55, 3.8, -29, cinemaMat, true);
  addBox(5.9, 7.6, 1.0, 11.55, 3.8, -29, cinemaMat, true);
  addBox(3.4, 3.0, 1.0, 7.0, 1.5, -29, cinemaMat, true);
  addBox(3.4, 1.4, 1.0, 7.0, 6.9, -29, cinemaMat, false);

  registerSecret(
    'projection_booth',
    'Hidden Projection Booth',
    'push',
    3.2,
    3.2,
    0.45,
    7.0,
    4.6,
    -29.0,
    secretPanelMat,
    '[E] Open Concealed Projection Booth Panel',
    { minX: 4.5, maxX: 9.5, minY: 2.5, maxY: 6.5, minZ: -33.2, maxZ: -29.3 },
    9999,
  );

  // Secret #4 Enclosed Projection Booth behind Rear Cinema Wall (y = 3.0)
  addBox(5.4, 3.0, 4.4, 7.0, 1.5, -31.3, concreteMat, true);
  floorZones.push({ minX: 4.5, maxX: 9.5, minZ: -33.2, maxZ: -28.4, y: 3.0 });
  addBox(0.6, 3.6, 4.6, 4.4, 4.8, -31.3, cinemaMat, true);
  addBox(0.6, 3.6, 4.6, 9.6, 4.8, -31.3, cinemaMat, true);
  addBox(5.8, 3.6, 0.6, 7.0, 4.8, -33.4, cinemaMat, true);
  addBox(6.0, 0.4, 4.8, 7.0, 6.7, -31.3, darkMetalMat, false, false);
  const secret4Light = new THREE.PointLight(0xfacc15, 9, 9, 1.6);
  secret4Light.position.set(7.0, 5.4, -31.3);
  levelGroup.add(secret4Light);

  // Cinema Roof
  addBox(29, 0.6, 14, 0, 7.6, -22.5, darkMetalMat, false, false);

  // Glowing "STARLITE CINEMA" Art-Deco Neon Marquee Canopy + Chase Bulbs + Ticket Booth + Movie Posters!
  addBox(14.6, 0.48, 3.6, 0, 4.4, -14.0, darkMetalMat, false);
  const marqueeMat = new THREE.MeshStandardMaterial({
    map: textures.marquee,
    emissive: 0xffc864,
    emissiveMap: textures.marquee,
    emissiveIntensity: 1.28,
    roughness: 0.24,
  });
  const marqueeFace = new THREE.Mesh(new THREE.BoxGeometry(14.2, 1.85, 0.26), marqueeMat);
  marqueeFace.position.set(0, 5.2, -12.25);
  levelGroup.add(marqueeFace);

  // Rounded Art-Deco neon accent tubes framing the marquee + warm chase bulbs underneath
  const neonPinkMat = new THREE.MeshBasicMaterial({ color: 0xff3b6e });
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffe89e });
  const topNeon = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 14.5, 10), neonPinkMat);
  topNeon.rotation.z = Math.PI / 2;
  topNeon.position.set(0, 6.2, -12.16);
  const botNeon = topNeon.clone();
  botNeon.position.y = 4.22;
  levelGroup.add(topNeon, botNeon);
  const bulbGeo = new THREE.SphereGeometry(0.085, 8, 8);
  for (let bx = -6.5; bx <= 6.5; bx += 1.3) {
    const bulb = new THREE.Mesh(bulbGeo, bulbMat);
    bulb.position.set(bx, 4.12, -12.9);
    levelGroup.add(bulb);
  }

  // Vintage 1990s Movie Poster Brass Display Cases flanking the Starlite entrance!
  [
    [-7.6, textures.posterB],
    [7.6, textures.posterC],
  ].forEach(([px, tex]) => {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(2.15, 2.95, 0.16), brassMat);
    frame.position.set(px as number, 2.25, -15.44);
    const posterMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1.9, 2.7),
      new THREE.MeshStandardMaterial({
        map: tex as THREE.CanvasTexture,
        emissive: 0xffc878,
        emissiveMap: tex as THREE.CanvasTexture,
        emissiveIntensity: 0.45,
        roughness: 0.3,
      }),
    );
    posterMesh.position.set(px as number, 2.25, -15.35);
    levelGroup.add(frame, posterMesh);
  });

  // Iconic 1996 Art-Deco Octagonal Glass & Brass Cinema Ticket Booth (shatterable glass enclosure!)
  const ticketBooth = createCinemaTicketBoothModel();
  ticketBooth.position.set(-4.6, 0, -13.6);
  levelGroup.add(ticketBooth);
  // Solid lower base counter & roof cap remain solid; middle glass enclosure breaks on hit
  colliders.push({ minX: -5.75, maxX: -3.45, minY: 0, maxY: 1.12, minZ: -14.75, maxZ: -12.45 });
  colliders.push({ minX: -5.75, maxX: -3.45, minY: 2.55, maxY: 3.3, minZ: -14.75, maxZ: -12.45 });
  const boothGlassCollider: AABBCollider = {
    minX: -5.58,
    maxX: -3.62,
    minY: 1.12,
    maxY: 2.55,
    minZ: -14.58,
    maxZ: -12.62,
    tag: 'destructible:l1_booth_glass',
  };
  colliders.push(boothGlassCollider);
  const boothGlassMesh = ticketBooth.userData.glassMesh as THREE.Object3D | undefined;
  destructibles.push(
    createDestructibleProp({
      id: 'l1_booth_glass',
      kind: 'glass',
      bounds: boothGlassCollider,
      collider: boothGlassCollider,
      hp: 15,
      meshes: boothGlassMesh ? [boothGlassMesh] : [],
    }),
  );

  // Raised Cinema Sidewalk Apron Curb
  const sidewalkMat = new THREE.MeshStandardMaterial({
    map: textures.concrete,
    bumpMap: textures.concreteBump,
    bumpScale: 0.03,
    roughness: 0.82,
  });
  const northCurb = new THREE.Mesh(new THREE.BoxGeometry(28.5, 0.12, 3.8), sidewalkMat);
  northCurb.position.set(0, 0.02, -13.8);
  northCurb.receiveShadow = true;
  levelGroup.add(northCurb);

  const marqueeLight = new THREE.PointLight(0xff7d44, 20, 24, 1.5);
  marqueeLight.position.set(0, 4.0, -12.0);
  levelGroup.add(marqueeLight);

  // Register Starlite Cinema Marquee & Neon Tubes into the Dynamic Neon Light Map System
  neonLightMaps.registerExistingSign({
    id: 'starlite_marquee',
    worldX: 0,
    worldZ: -10.5,
    streetRadius: 16.5,
    colorHex: '#ff427b',
    brokenness: 0.55,
    signMat: marqueeMat,
    tubeMat: neonPinkMat,
    pointLight: marqueeLight,
    sparkPos: new THREE.Vector3(4.8, 5.1, -12.0),
  });

  // Mount 4 weathered 1990s broken flickering neon signs around Hollywood Boulevard
  neonLightMaps.mountBrokenNeonSign(levelGroup, {
    id: 'east_arcade',
    topText: 'ARCADE',
    bottomText: 'LIVE · 25¢',
    primaryHex: '#22d3ee',
    secondaryHex: '#ff3b82',
    worldPos: [18.92, 4.5, -7.8],
    rotY: -Math.PI / 2,
    width: 4.8,
    height: 2.1,
    streetPoolOffset: [-3.2, 0],
    streetRadius: 13.5,
    brokenness: 0.85,
  });

  neonLightMaps.mountBrokenNeonSign(levelGroup, {
    id: 'east_club66',
    topText: 'CLUB 66',
    bottomText: 'OPEN LATE',
    primaryHex: '#d946ef',
    secondaryHex: '#facc15',
    worldPos: [18.92, 4.2, 8.4],
    rotY: -Math.PI / 2,
    width: 4.6,
    height: 2.0,
    streetPoolOffset: [-3.2, 0],
    streetRadius: 13.0,
    brokenness: 0.78,
  });

  neonLightMaps.mountBrokenNeonSign(levelGroup, {
    id: 'south_hotel',
    topText: 'HOTEL',
    bottomText: 'NO VACANCY',
    primaryHex: '#ff2e4c',
    secondaryHex: '#fbbf24',
    worldPos: [5.5, 3.6, 16.42],
    rotY: Math.PI,
    width: 5.2,
    height: 2.1,
    streetPoolOffset: [0, -3.4],
    streetRadius: 14.5,
    brokenness: 0.88,
  });

  neonLightMaps.mountBrokenNeonSign(levelGroup, {
    id: 'west_video24',
    topText: 'VIDEO',
    bottomText: '24 HR XXX',
    primaryHex: '#38bdf8',
    secondaryHex: '#fb923c',
    worldPos: [-13.92, 2.15, -3.6],
    rotY: Math.PI / 2,
    width: 4.4,
    height: 1.8,
    streetPoolOffset: [3.2, 0],
    streetRadius: 12.5,
    brokenness: 0.75,
  });

  neonLightMaps.forceInitialRender();

  // Ornate Art-Deco Fluted Lobby Columns (with Brass Plinth Bases & Stepped Capitals + Velvet Stanchions!)
  const velvetMat = new THREE.MeshStandardMaterial({ color: 0x991b2e, roughness: 0.78 });
  [-7.5, 7.5].forEach((cx) => {
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.76, 0.45, 16), darkMetalMat);
    plinth.position.set(cx, 0.225, -19.5);
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.5, 6.4, 18), brassMat);
    col.position.set(cx, 3.6, -19.5);
    col.castShadow = true;
    const collarRing = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.07, 8, 18), darkMetalMat);
    collarRing.rotation.x = Math.PI / 2;
    collarRing.position.set(cx, 6.65, -19.5);
    const capital = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.5, 0.48, 16), brassMat);
    capital.position.set(cx, 7.02, -19.5);
    levelGroup.add(plinth, col, collarRing, capital);
    colliders.push({
      minX: cx - 0.62,
      maxX: cx + 0.62,
      minY: 0,
      maxY: 7.2,
      minZ: -20.12,
      maxZ: -18.88,
    });
  });

  // Red Velvet Rope Stanchions framing the Starlite Cinema Entry Carpet
  [-3.8, 3.8].forEach((sx) => {
    const post1 = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.95, 10), brassMat);
    post1.position.set(sx, 0.475, -16.8);
    const post2 = post1.clone();
    post2.position.z = -19.2;
    const knob1 = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), brassMat);
    knob1.position.set(sx, 0.98, -16.8);
    const knob2 = knob1.clone();
    knob2.position.z = -19.2;
    const ropeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx, 0.85, -16.8),
      new THREE.Vector3(sx, 0.58, -18.0),
      new THREE.Vector3(sx, 0.85, -19.2),
    ]);
    const rope = new THREE.Mesh(new THREE.TubeGeometry(ropeCurve, 12, 0.032, 8, false), velvetMat);
    levelGroup.add(post1, post2, knob1, knob2, rope);
  });

  // Cinema Mezzanine Balcony (y = 3.0)
  addBox(26.5, 0.45, 5.5, 0, 2.78, -25.8, concreteMat, false);
  floorZones.push({ minX: -13.2, maxX: 13.2, minZ: -28.6, maxZ: -23.0, y: 3.0 });
  addBox(14, 0.9, 0.25, 0, 3.45, -23.2, brassMat, true);

  // Interior Cinema Ramp
  const cinRampLen = Math.hypot(5.7, 3.0);
  const cinRampAng = Math.atan2(3.0, 5.7);
  const cinRamp = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.3, cinRampLen), carpetMat);
  cinRamp.position.set(-11, 1.45, -20.35);
  cinRamp.rotation.x = cinRampAng;
  cinRamp.receiveShadow = true;
  levelGroup.add(cinRamp);
  floorZones.push({
    minX: -12.9,
    maxX: -9.1,
    minZ: -23.2,
    maxZ: -17.4,
    y: 0,
    rampAxis: 'z',
    yStart: 3.0,
    yEnd: 0,
  });

  // =========================================================================
  // 4. EAST ALLEY, SOUTH WALL + SECRET #3 (CRACKED BUNKER) & #5 (EDF ARMORY)
  // =========================================================================
  addBox(1.0, 7.0, 36, 28, 3.5, 0, brickMat, true); // Far East brick wall
  addBox(1.0, 7.0, 14, -26, 3.5, -16, brickMat, true); // NW connector wall
  addBox(12, 7.0, 1.0, -20, 3.5, -23, brickMat, true); // NW alley closure

  // South Street Perimeter Wall (z = 17) split for SECRET #3 (Explosive Cracked Brick Bunker!)
  addBox(20, 5.2, 1.0, -18.0, 2.6, 17, brickMat, true);
  addBox(32, 5.2, 1.0, 12.0, 2.6, 17, brickMat, true);
  addBox(4.2, 1.6, 1.0, -6.0, 4.4, 17, brickMat, false);

  registerSecret(
    'cracked_bunker',
    'Smuggler Contraband Bunker',
    'cracked',
    4.0,
    3.6,
    0.72,
    -6.0,
    1.8,
    17.0,
    crackedWallMat,
    'Cracked Masonry — Blast with Explosive / Barrel or Kick [F]',
    { minX: -9.4, maxX: -2.6, minY: -0.2, maxY: 4.0, minZ: 17.5, maxZ: 22.5 },
    65,
  );

  // Secret #3 Enclosed Contraband Bunker behind South Wall
  const bunkerFloor = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 5.6), concreteMat);
  bunkerFloor.rotation.x = -Math.PI / 2;
  bunkerFloor.position.set(-6.0, 0.03, 20.0);
  bunkerFloor.receiveShadow = true;
  levelGroup.add(bunkerFloor);
  addBox(0.8, 4.2, 6.0, -9.6, 2.1, 20.0, brickMat, true);
  addBox(0.8, 4.2, 6.0, -2.4, 2.1, 20.0, brickMat, true);
  addBox(7.8, 4.2, 0.8, -6.0, 2.1, 22.8, brickMat, true);
  addBox(8.0, 0.4, 6.2, -6.0, 4.3, 20.0, darkMetalMat, false, false);
  const secret3Light = new THREE.PointLight(0xf97316, 11, 11, 1.5);
  secret3Light.position.set(-6.0, 3.2, 20.2);
  levelGroup.add(secret3Light);

  // NE Alley Wall (z = -16) split for SECRET #5 (Hidden EDF Armory Locker!)
  addBox(8.0, 7.0, 1.0, 18.0, 3.5, -16, brickMat, true);
  addBox(2.8, 7.0, 1.0, 26.6, 3.5, -16, brickMat, true);
  addBox(3.4, 3.4, 1.0, 23.6, 5.3, -16, brickMat, false);

  registerSecret(
    'edf_armory',
    'Hidden EDF Armory Cache',
    'push',
    3.2,
    3.6,
    0.45,
    23.6,
    1.8,
    -16.0,
    secretPanelMat,
    '[E] Unlock Concealed EDF Armory Panel',
    { minX: 21.2, maxX: 26.8, minY: -0.2, maxY: 4.0, minZ: -21.0, maxZ: -16.4 },
    9999,
  );

  // Secret #5 Enclosed EDF Armory behind NE Alley Wall
  const armoryFloor = new THREE.Mesh(new THREE.PlaneGeometry(5.8, 5.2), concreteMat);
  armoryFloor.rotation.x = -Math.PI / 2;
  armoryFloor.position.set(24.0, 0.03, -18.7);
  armoryFloor.receiveShadow = true;
  levelGroup.add(armoryFloor);
  addBox(0.6, 4.2, 5.4, 21.0, 2.1, -18.7, brickMat, true);
  addBox(0.6, 4.2, 5.4, 27.0, 2.1, -18.7, brickMat, true);
  addBox(6.4, 4.2, 0.6, 24.0, 2.1, -21.2, brickMat, true);
  addBox(6.6, 0.4, 5.6, 24.0, 4.3, -18.7, darkMetalMat, false, false);
  const secret5Light = new THREE.PointLight(0x10b981, 10, 10, 1.5);
  secret5Light.position.set(24.0, 3.2, -18.7);
  levelGroup.add(secret5Light);

  // Partition wall between Street and Exit Chamber (x = 19.5)
  addBox(1.0, 6.2, 11.5, 19.5, 3.1, -10.0, brickMat, true);
  addBox(1.0, 6.2, 11.5, 19.5, 3.1, 10.0, brickMat, true);
  addBox(1.0, 2.4, 4.6, 19.5, 5.0, 0, steelMat, false);

  // Locked Blue Keycard Security Door at x = 19.5, z = 0
  const doorMat = new THREE.MeshStandardMaterial({
    map: textures.securityDoorLocked,
    emissive: 0x1d4ed8,
    emissiveIntensity: 0.35,
    roughness: 0.35,
    metalness: 0.65,
  });
  const doorMesh = new THREE.Mesh(new THREE.BoxGeometry(0.45, 3.8, 4.4), doorMat);
  doorMesh.position.set(19.5, 1.9, 0);
  doorMesh.castShadow = true;
  levelGroup.add(doorMesh);
  const doorCollider: AABBCollider = {
    minX: 19.1,
    maxX: 19.9,
    minY: 0,
    maxY: 3.8,
    minZ: -2.2,
    maxZ: 2.2,
    tag: 'security_door',
  };
  colliders.push(doorCollider);

  const doorLight = new THREE.PointLight(0x3b82f6, 10, 11, 1.6);
  doorLight.position.set(18.2, 3.2, 0);
  levelGroup.add(doorLight);

  // Exit Chamber Roof & Radioactive NUKE EXIT SWITCH Pedestal
  addBox(9.5, 0.5, 10, 23.8, 6.1, 0, darkMetalMat, false, false);
  const nukeSwitchPos = new THREE.Vector3(25.4, 1.25, 0);
  addBox(1.2, 1.4, 1.4, 25.6, 0.7, 0, steelMat, true);
  const nukeButtonMat = new THREE.MeshStandardMaterial({
    map: textures.nukeButton,
    emissive: 0xfacc15,
    emissiveMap: textures.nukeButton,
    emissiveIntensity: 1.1,
    roughness: 0.25,
    metalness: 0.4,
  });
  const nukeButtonMesh = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.95, 0.95), nukeButtonMat);
  nukeButtonMesh.position.set(24.92, 1.45, 0);
  levelGroup.add(nukeButtonMesh);

  const nukeGlow = new THREE.PointLight(0xfacc15, 14, 12, 1.5);
  nukeGlow.position.set(23.8, 2.4, 0);
  levelGroup.add(nukeGlow);

  // Loading Dock platform in SE alley (y = 1.4) + ramp
  addBox(5.5, 1.4, 7.0, 15.8, 0.7, 12.0, concreteMat, true);
  floorZones.push({ minX: 13.0, maxX: 18.6, minZ: 8.5, maxZ: 15.5, y: 1.4 });
  const dockRamp = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.25, 3.0), steelMat);
  dockRamp.position.set(11.6, 0.65, 12.0);
  dockRamp.rotation.z = Math.atan2(1.4, 3.0);
  levelGroup.add(dockRamp);
  floorZones.push({
    minX: 10.1,
    maxX: 13.1,
    minZ: 10.5,
    maxZ: 13.5,
    y: 0,
    rampAxis: 'x',
    yStart: 0,
    yEnd: 1.4,
  });

  // =========================================================================
  // 5. STREET COVER: LAPD POLICE CRUISERS, CRATES, STREETLAMPS (DESTRUCTIBLE)
  // =========================================================================
  const cruiser1 = createPoliceCruiserModel(textures);
  cruiser1.position.set(-2.5, 0, 7.2);
  cruiser1.rotation.y = 0.28;
  levelGroup.add(cruiser1);
  colliders.push({ minX: -4.2, maxX: -0.8, minY: 0, maxY: 1.06, minZ: 4.8, maxZ: 9.6 });
  const cruiser1GlassCol: AABBCollider = {
    minX: -3.65,
    maxX: -1.35,
    minY: 1.06,
    maxY: 1.66,
    minZ: 5.7,
    maxZ: 8.4,
    tag: 'destructible:l1_cruiser1_glass',
  };
  colliders.push(cruiser1GlassCol);
  destructibles.push(
    createDestructibleProp({
      id: 'l1_cruiser1_glass',
      kind: 'glass',
      bounds: cruiser1GlassCol,
      collider: cruiser1GlassCol,
      hp: 15,
      meshes: (cruiser1.userData.glassMeshes as THREE.Object3D[]) ?? [],
    }),
  );

  const cruiser2 = createPoliceCruiserModel(textures);
  cruiser2.position.set(7.5, 0, -5.5);
  cruiser2.rotation.y = -0.35;
  levelGroup.add(cruiser2);
  colliders.push({ minX: 5.8, maxX: 9.2, minY: 0, maxY: 1.06, minZ: -8.0, maxZ: -3.0 });
  const cruiser2GlassCol: AABBCollider = {
    minX: 6.35,
    maxX: 8.65,
    minY: 1.06,
    maxY: 1.66,
    minZ: -6.9,
    maxZ: -4.2,
    tag: 'destructible:l1_cruiser2_glass',
  };
  colliders.push(cruiser2GlassCol);
  destructibles.push(
    createDestructibleProp({
      id: 'l1_cruiser2_glass',
      kind: 'glass',
      bounds: cruiser2GlassCol,
      collider: cruiser2GlassCol,
      hp: 15,
      meshes: (cruiser2.userData.glassMeshes as THREE.Object3D[]) ?? [],
    }),
  );

  const polLight1 = new THREE.PointLight(0xff2244, 8, 12, 1.8);
  polLight1.position.set(-2.5, 2.1, 7.2);
  const polLight2 = new THREE.PointLight(0x2288ff, 8, 12, 1.8);
  polLight2.position.set(7.5, 2.1, -5.5);
  levelGroup.add(polLight1, polLight2);
  policeLights.push(polLight1, polLight2);

  // Stacked/ground EDF Supply Crates (destructible cover with wood splinters!)
  const cratePositions: Array<[number, number, number, number]> = [
    [-8.5, 0.75, -6.5, 1.5],
    [-7.0, 0.75, -6.8, 1.5],
    [-7.8, 0.75, -8.4, 1.4],
    [12.5, 0.75, 2.5, 1.5],
    [12.5, 0.75, -10.5, 1.5],
    [1.8, 0.75, 13.5, 1.5],
    [3.4, 0.75, 13.5, 1.5],
    [-16.8, 3.85, -4.5, 1.3],
  ];
  cratePositions.forEach(([cx, cy, cz, s], idx) => {
    const id = `l1_crate_${idx}`;
    const mesh = addBox(s, s, s, cx, cy, cz, crateMat, true, true, `destructible:${id}`);
    const col = colliders[colliders.length - 1];
    destructibles.push(
      createDestructibleProp({
        id,
        kind: 'crate',
        bounds: col,
        collider: col,
        hp: 35,
        meshes: [mesh],
      }),
    );
  });

  // Curved Gooseneck Los Angeles Sodium Streetlamps along Hollywood Blvd (shootable bulbs!)
  const lampCoords: Array<[number, number]> = [
    [-11.2, 13.0],
    [11.2, 13.0],
    [-11.2, -11.0],
    [11.2, -11.0],
  ];
  lampCoords.forEach(([lx, lz], idx) => {
    const facingSign: -1 | 1 = lx < 0 ? 1 : -1;
    const lamp = createGooseneckLampModel(facingSign);
    lamp.position.set(lx, 0, lz);
    levelGroup.add(lamp);
    const globeX = lx + facingSign * 1.28;
    const globeY = 5.66;
    const channelId = `l1_streetlamp_${idx}`;
    const globeMat = lamp.userData.globeMat as THREE.MeshBasicMaterial | undefined;
    neonLightMaps.registerExistingSign({
      id: channelId,
      worldX: globeX,
      worldZ: lz,
      streetRadius: 9.5,
      colorHex: '#ffd685',
      brokenness: 0,
      tubeMat: globeMat,
    });
    destructibles.push(
      createDestructibleProp({
        id: channelId,
        kind: 'lamp',
        bounds: {
          minX: globeX - 0.55,
          maxX: globeX + 0.55,
          minY: globeY - 0.45,
          maxY: globeY + 0.45,
          minZ: lz - 0.55,
          maxZ: lz + 0.55,
          tag: `destructible:${channelId}`,
        },
        hp: 10,
        meshes: [],
        hideMeshesOnDestroy: false,
        lightMapChannelId: channelId,
        emissiveMat: globeMat,
        baseEmissiveColorHex: 0xffd685,
      }),
    );
  });
  neonLightMaps.forceInitialRender();

  // Sculpted Red Cast-Iron Fire Hydrants along Hollywood Blvd Curb (shootable water geysers!)
  [
    [-12.2, 9.6],
    [12.2, -8.8],
  ].forEach(([hx, hz], idx) => {
    const hydrant = createFireHydrantModel();
    hydrant.position.set(hx, 0, hz);
    levelGroup.add(hydrant);
    const id = `l1_hydrant_${idx}`;
    destructibles.push(
      createDestructibleProp({
        id,
        kind: 'hydrant',
        bounds: {
          minX: hx - 0.4,
          maxX: hx + 0.4,
          minY: 0,
          maxY: 1.05,
          minZ: hz - 0.4,
          maxZ: hz + 0.4,
          tag: `destructible:${id}`,
        },
        hp: 18,
        meshes: [],
        hideMeshesOnDestroy: false,
      }),
    );
  });
  interactiveProps.push(
    createWaterSourceProp({
      id: 'l1_water_hydrant',
      pos: new THREE.Vector3(-12.2, 0.7, 9.6),
      prompt: '[E] Drink from Hydrant (+2 HP)',
      emptyPrompt: 'Hydrant Dry',
      emptyToast: 'Hydrant pressure is dry!',
    }),
  );

  // 1. Atomic Cola Machine outside Starlite Cinema East Entry
  addBox(0.9, 2.0, 0.65, 5.4, 1.0, -15.1, new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.35, metalness: 0.4 }), true);
  const colaGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.68, 1.15),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
  );
  colaGlow.position.set(5.4, 1.22, -14.76);
  levelGroup.add(colaGlow);
  interactiveProps.push(
    createColaMachineProp({
      id: 'l1_cola',
      pos: new THREE.Vector3(5.4, 1.1, -14.8),
      prompt: '[E] Buy Atomic Cola (+5 HP)',
      indicatorMesh: colaGlow,
    }),
  );

  // 2. Starlite Cinema Lobby Light Switch + Overhead Lobby Light + Dynamic LightMap Link
  const lobbyCeilingLight = new THREE.PointLight(0xffcf77, 15, 22, 1.4);
  lobbyCeilingLight.position.set(0, 5.4, -20.5);
  levelGroup.add(lobbyCeilingLight);
  const lightSwPlate = addBox(0.24, 0.38, 0.1, 4.35, 1.35, -16.56, steelMat, false, false);
  const lightSwLed = new THREE.Mesh(
    new THREE.BoxGeometry(0.1, 0.14, 0.04),
    new THREE.MeshBasicMaterial({ color: 0x4ade80 }),
  );
  lightSwLed.position.set(4.35, 1.35, -16.62);
  levelGroup.add(lightSwPlate, lightSwLed);
  interactiveProps.push(
    createLightSwitchProp({
      id: 'l1_light_switch',
      pos: new THREE.Vector3(4.35, 1.35, -16.6),
      prompt: '[E] Toggle Cinema Lights',
      targetLight: lobbyCeilingLight,
      baseIntensity: 15,
      indicatorMesh: lightSwLed,
      onToggleLightMap: (enabled, lightMaps) => {
        lightMaps.setCinemaLightScale(enabled ? 1.0 : 0.14);
        lightMaps.setChannelEnabled('starlite_marquee', enabled);
      },
    }),
  );

  // 3. Cinema VIP Wall Mirror (East Lobby Wall)
  const mirrorFrame = addBox(0.08, 1.4, 1.7, 13.46, 1.75, -24.0, brassMat, false, false);
  const mirrorGlass = new THREE.Mesh(
    new THREE.PlaneGeometry(1.5, 1.2),
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.95, roughness: 0.08, emissive: 0x1e293b, emissiveIntensity: 0.45 }),
  );
  mirrorGlass.rotation.y = -Math.PI / 2;
  mirrorGlass.position.set(13.4, 1.75, -24.0);
  levelGroup.add(mirrorFrame, mirrorGlass);
  interactiveProps.push(
    createMirrorProp({
      id: 'l1_mirror',
      pos: new THREE.Vector3(13.4, 1.6, -24.0),
      prompt: '[E] Check Mirror',
    }),
  );

  // 4. East Alley Security Camera Terminal (marks enemies on Automap)
  addBox(0.7, 1.35, 0.95, 18.6, 0.675, -3.4, darkMetalMat, true);
  const camScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.72, 0.46),
    new THREE.MeshBasicMaterial({ color: 0x22c55e }),
  );
  camScreen.rotation.y = -Math.PI / 2;
  camScreen.position.set(18.24, 1.08, -3.4);
  levelGroup.add(camScreen);
  interactiveProps.push(
    createCameraTerminalProp({
      id: 'l1_camera',
      pos: new THREE.Vector3(18.2, 1.1, -3.4),
      prompt: '[E] Scan Hostiles via Security Camera',
      indicatorMesh: camScreen,
    }),
  );

  // Iconic California Palm Trees framing Hollywood Boulevard & Perimeter Skyline!
  const palmSpots: Array<[number, number, number]> = [
    [-12.8, 14.5, 1],
    [12.8, 14.5, 2],
    [13.4, -13.6, 3],
    [-13.4, -13.6, 4],
    [-29.0, 14.0, 5],
    [29.8, 16.5, 6],
    [30.2, -18.0, 7],
    [-28.5, -24.0, 8],
  ];
  palmSpots.forEach(([px, pz, seed]) => {
    const palm = createPalmTreeModel(seed);
    palm.position.set(px, 0, pz);
    levelGroup.add(palm);
  });

  // =========================================================================
  // 6. DISTANT LOS ANGELES SKYLINE (28 Tiered Art-Deco Illuminated Towers!)
  // =========================================================================
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff2233 });
  for (let i = 0; i < 28; i++) {
    const angle = (i / 28) * Math.PI * 2 + 0.11;
    const dist = 50 + (i % 3) * 14 + Math.sin(i * 2.7) * 6;
    const bw = 9 + (i % 4) * 3.5;
    const bd = 9 + ((i + 2) % 3) * 4;
    const bh = 22 + ((i * 7) % 34);
    const bx = Math.cos(angle) * dist;
    const bz = Math.sin(angle) * dist;

    // Lower main tower body
    const baseH = bh * 0.72;
    const tower = new THREE.Mesh(new THREE.BoxGeometry(bw, baseH, bd), skyscraperMat);
    tower.position.set(bx, baseH / 2 - 0.1, bz);
    levelGroup.add(tower);

    // Upper Art-Deco setback tier (breaks boxy rectangle silhouette!)
    const upperH = bh * 0.28;
    const upper = new THREE.Mesh(
      new THREE.BoxGeometry(bw * 0.68, upperH, bd * 0.68),
      skyscraperMat,
    );
    upper.position.set(bx, baseH + upperH / 2 - 0.15, bz);
    levelGroup.add(upper);

    // Crown cap or pyramid/dome rooftop penthouse
    if (i % 3 === 0) {
      const crown = new THREE.Mesh(new THREE.ConeGeometry(Math.min(bw, bd) * 0.42, 4.5, 4), darkMetalMat);
      crown.rotation.y = Math.PI / 4;
      crown.position.set(bx, bh + 2.1, bz);
      levelGroup.add(crown);
    } else if (i % 3 === 1) {
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(Math.min(bw, bd) * 0.3, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.5),
        darkMetalMat,
      );
      dome.position.set(bx, bh - 0.1, bz);
      levelGroup.add(dome);
    }

    if (bh > 34) {
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.16, 6.2, 8), darkMetalMat);
      spire.position.set(bx, bh + 3.0, bz);
      const redDot = new THREE.Mesh(new THREE.SphereGeometry(0.38, 8, 8), beaconMat);
      redDot.position.set(bx, bh + 6.2, bz);
      levelGroup.add(spire, redDot);
    }
  }

  // Explosive Nuke Barrels (including one right outside the Cracked Brick Wall Secret!)
  const barrelSpawns = [
    { x: -4.2, y: 0, z: 2.0 },
    { x: -3.2, y: 0, z: 1.4 },
    { x: 4.5, y: 0, z: 4.0 },
    { x: 1.5, y: 0, z: -7.5 },
    { x: -6.5, y: 0, z: -18.5 },
    { x: 6.5, y: 0, z: -18.5 },
    { x: 15.5, y: 0, z: -3.5 },
    { x: 16.4, y: 0, z: -2.6 },
    { x: 15.0, y: 1.4, z: 11.2 },
    // Hint barrel next to the Cracked South Wall Secret Bunker!
    { x: -6.0, y: 0, z: 15.5 },
  ];

  // Pickups + 3 Collectible Weapons + Secret Room Stashes!
  const pickupSpawns: Array<{ type: PickupType; x: number; y: number; z: number }> = [
    // Main Rooftop & Street pickups
    { type: 'shells', x: -16.5, y: 3.2, z: 6.5 },
    { type: 'armor', x: -21.5, y: 3.2, z: 8.5 },
    { type: 'medkit', x: -9.5, y: 0, z: -2.5 },
    { type: 'chaingun_ammo', x: 1.5, y: 0, z: 11.0 },
    { type: 'rockets', x: 15.5, y: 1.4, z: 13.8 },
    { type: 'shells', x: 10.5, y: 0, z: -13.0 },
    { type: 'medkit', x: 10.5, y: 0, z: -20.5 },
    { type: 'atomic', x: -10.5, y: 3.0, z: -26.5 },
    { type: 'rockets', x: 10.5, y: 3.0, z: -26.5 },
    // Objective: Blue Access Keycard on Cinema Mezzanine!
    { type: 'blue_key', x: 0, y: 3.0, z: -26.2 },

    // SECRET #1 STASH — Rooftop Cryo Duct (Collectible Weapon: Freezethrower!)
    { type: 'weapon_freezer', x: -22.0, y: 3.2, z: -13.6 },
    { type: 'armor', x: -23.8, y: 3.2, z: -12.4 },
    { type: 'freezer_ammo', x: -20.2, y: 3.2, z: -12.4 },

    // SECRET #2 STASH — Starlite VIP Backstage Poster Vault (Collectible Weapon: Pipe Bombs!)
    { type: 'weapon_pipebomb', x: 17.6, y: 0, z: -20.0 },
    { type: 'atomic', x: 16.8, y: 0, z: -21.4 },
    { type: 'pipebomb_ammo', x: 16.8, y: 0, z: -18.6 },

    // SECRET #3 STASH — Cracked South Brick Contraband Bunker (Collectible Weapon: Dual Devastator!)
    { type: 'weapon_devastator', x: -6.0, y: 0, z: 21.0 },
    { type: 'devastator_ammo', x: -7.6, y: 0, z: 19.6 },
    { type: 'armor', x: -4.4, y: 0, z: 19.6 },
    { type: 'medkit', x: -6.0, y: 0, z: 18.8 },

    // SECRET #4 STASH — Cinema Mezzanine Projection Booth
    { type: 'atomic', x: 7.0, y: 3.0, z: -31.8 },
    { type: 'pipebomb_ammo', x: 5.7, y: 3.0, z: -31.0 },
    { type: 'freezer_ammo', x: 8.3, y: 3.0, z: -31.0 },

    // SECRET #5 STASH — NE Alley Hidden EDF Armory Cache
    { type: 'weapon_shrinker', x: 23.5, y: 0, z: -21.0 },
    { type: 'shrinker_ammo', x: 24.8, y: 0, z: -20.0 },
    { type: 'devastator_ammo', x: 24.0, y: 0, z: -19.6 },
    { type: 'rockets', x: 22.4, y: 0, z: -18.4 },
    { type: 'weapon_tripbomb', x: -22.5, y: 3.2, z: 2.0 },
    { type: 'tripbomb_ammo', x: -21.0, y: 3.2, z: 2.0 },
    { type: 'armor', x: 25.4, y: 0, z: -18.4 },
    { type: 'pipebomb_ammo', x: 24.0, y: 0, z: -17.6 },

    // Sprint 3B Inventory Items in Level 1
    { type: 'item_jetpack', x: -17.5, y: 3.2, z: 2.5 },
    { type: 'item_nightvision', x: -2.5, y: 0, z: -18.5 },
    { type: 'item_holo', x: 3.5, y: 0, z: 2.5 },
    { type: 'item_medkit', x: 15.8, y: 1.4, z: 9.8 },
    // Sprint 4B Scuba Gear + Underwater Secret #6 Cistern Loot
    { type: 'item_scuba', x: -18.5, y: 3.2, z: 9.8 },
    { type: 'atomic', x: -20.4, y: 0.5, z: 21.5 },
    { type: 'armor', x: -21.4, y: 0.5, z: 20.6 },
    { type: 'devastator_ammo', x: -19.4, y: 0.5, z: 20.6 },
    { type: 'freezer_ammo', x: -20.4, y: 0.5, z: 17.8 },
  ];

  // Radioactive Toxic Waste Puddles (persistent environmental DoT hazard zones)
  const hazardSpawns: HazardSpawnDef[] = [
    // West gutter bio-waste leak near overturned LAPD cruiser
    { kind: 'toxic_waste', x: -7.5, y: 0, z: 3.0, radius: 2.35 },
    // Chemical sludge spill outside Starlite Cinema east flank
    { kind: 'toxic_waste', x: 5.5, y: 0, z: -12.0, radius: 2.2 },
    // East Alley leaking toxic drum puddle near security door approach
    { kind: 'toxic_waste', x: 16.5, y: 0, z: 4.5, radius: 2.1 },
    // Starlite Cinema lobby ruptured pipe waste pool
    { kind: 'toxic_waste', x: -1.5, y: 0, z: -20.5, radius: 1.95 },
    // Exit Chamber radioactive leak near NUKE switch
    { kind: 'toxic_waste', x: 22.8, y: 0, z: -2.8, radius: 1.75 },
  ];

  return {
    levelGroup,
    colliders,
    floorZones,
    doorMesh,
    doorCollider,
    doorLight,
    doorPos: { x: 19.5, z: 0, baseY: 1.9 },
    bounds: { minX: -27.2, maxX: 27.6, minZ: -33.6, maxZ: 23.4 },
    nukeSwitchPos,
    nukeButtonMesh,
    rotatingFans,
    marqueeLight,
    policeLights,
    neonLightMaps,
    secrets,
    interactiveProps,
    destructibles,
    platforms,
    waterZones,
    barrelSpawns,
    hazardSpawns,
    pickupSpawns,
    playerSpawn: { x: -19.5, y: 3.2, z: 5.5, yaw: -Math.PI * 0.45 },
    objectiveNeedKey: 'LOCATE BLUE ACCESS CARD IN STARLITE CINEMA',
    objectiveNeedDoor: 'UNLOCK EAST ALLEY SECURITY DOOR',
    objectiveNeedNuke: 'SMASH THE NUKE SWITCH IN EXIT CHAMBER',
    doorLockToast: 'Needs the Blue Keycard from the Starlite Cinema mezzanine!',
    doorPromptLocked: 'Locked — Find Blue Keycard in Starlite Cinema',
    titleCamOrbit: { centerX: -2.0, centerZ: 3.5, radiusX: 16.5, radiusZ: 12.5, baseY: 7.2 },
    titleCamTarget: { x: 0, y: 3.0, z: -12.5 },
    dispose: () => disposeLevelResources(levelGroup, neonLightMaps, textures),
  };
}
