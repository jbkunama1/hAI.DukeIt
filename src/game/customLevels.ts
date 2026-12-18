import * as THREE from 'three';
import { LevelJsonSchema, validateLevelJson } from './levelSchema';
import { EDITOR_TEMPLATES } from './editorTemplates';
import { LevelData } from './level';
import { ProceduralTextureSet } from './textures';
import { DynamicNeonLightMapSystem } from './dynamicLightmap';
import { AABBCollider, FloorZone, PickupType } from './types';
import { CustomArenaPayload } from '../../shared/protocol';

const CUSTOM_LEVELS_KEY = 'nuke_em_3d_custom_levels_v1';

export function loadSavedCustomLevels(): LevelJsonSchema[] {
  const defaults = Object.values(EDITOR_TEMPLATES);
  if (typeof window === 'undefined') return defaults;
  try {
    const raw = window.localStorage.getItem(CUSTOM_LEVELS_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return defaults;
    const valid = parsed.filter((item) => validateLevelJson(item).valid) as LevelJsonSchema[];
    const byId = new Map<string, LevelJsonSchema>();
    for (const d of defaults) byId.set(d.meta.id, d);
    for (const c of valid) byId.set(c.meta.id, c);
    return Array.from(byId.values());
  } catch {
    return defaults;
  }
}

export function saveCustomLevel(schema: LevelJsonSchema): LevelJsonSchema[] {
  const list = loadSavedCustomLevels().filter((l) => l.meta.id !== schema.meta.id);
  list.push(schema);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(CUSTOM_LEVELS_KEY, JSON.stringify(list));
    } catch {
      // Ignore quota errors
    }
  }
  return list;
}

export function buildArenaPayloadFromLevelJson(schema: LevelJsonSchema): CustomArenaPayload {
  const colliders = schema.geometry.walls.map((w) => ({
    minX: w.x - w.width / 2,
    maxX: w.x + w.width / 2,
    minY: w.y - w.height / 2,
    maxY: w.y + w.height / 2,
    minZ: w.z - w.depth / 2,
    maxZ: w.z + w.depth / 2,
  }));

  const floorZones = schema.geometry.floors.map((f) => ({
    minX: f.minX,
    maxX: f.maxX,
    minZ: f.minZ,
    maxZ: f.maxZ,
    y: f.y,
    recessedFloor: f.recessedFloor,
  }));

  let minX = -20;
  let maxX = 20;
  let minZ = -20;
  let maxZ = 20;
  if (floorZones.length > 0) {
    minX = Infinity;
    maxX = -Infinity;
    minZ = Infinity;
    maxZ = -Infinity;
    for (const f of floorZones) {
      if (f.minX < minX) minX = f.minX;
      if (f.maxX > maxX) maxX = f.maxX;
      if (f.minZ < minZ) minZ = f.minZ;
      if (f.maxZ > maxZ) maxZ = f.maxZ;
    }
  }

  const spawns =
    schema.geometry.dmSpawns && schema.geometry.dmSpawns.length > 0
      ? schema.geometry.dmSpawns.map((s) => ({ x: s.x, y: s.y, z: s.z, yaw: s.yaw }))
      : [
          schema.geometry.spawn,
          { x: (minX + maxX) * 0.5, y: schema.geometry.spawn.y, z: minZ + 3, yaw: Math.PI },
          { x: minX + 3, y: schema.geometry.spawn.y, z: (minZ + maxZ) * 0.5, yaw: -Math.PI * 0.5 },
          { x: maxX - 3, y: schema.geometry.spawn.y, z: (minZ + maxZ) * 0.5, yaw: Math.PI * 0.5 },
        ];

  const pickups = schema.entities.pickups.map((p) => ({
    type: p.type,
    x: p.x,
    y: p.y,
    z: p.z,
  }));

  return {
    id: `custom:${schema.meta.id}`,
    name: schema.meta.title,
    colliders,
    floorZones,
    bounds: { minX, maxX, minZ, maxZ },
    spawns,
    pickups,
  };
}

export function buildRuntimeLevelFromJson(
  schema: LevelJsonSchema,
  textures: ProceduralTextureSet,
): LevelData {
  const levelGroup = new THREE.Group();
  const neonLightMaps = new DynamicNeonLightMapSystem();
  const colliders: AABBCollider[] = [];
  const floorZones: FloorZone[] = [];
  const disposables: Array<{ dispose: () => void }> = [];

  const floorMat = new THREE.MeshStandardMaterial({
    map: textures.asphalt,
    bumpMap: textures.asphaltBump,
    bumpScale: 0.04,
    roughness: 0.85,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    map: textures.concrete,
    bumpMap: textures.concreteBump,
    bumpScale: 0.04,
    roughness: 0.78,
  });
  disposables.push(floorMat, wallMat);

  let minX = -20;
  let maxX = 20;
  let minZ = -20;
  let maxZ = 20;
  if (schema.geometry.floors.length > 0) {
    minX = Infinity;
    maxX = -Infinity;
    minZ = Infinity;
    maxZ = -Infinity;
  }

  for (const f of schema.geometry.floors) {
    minX = Math.min(minX, f.minX);
    maxX = Math.max(maxX, f.maxX);
    minZ = Math.min(minZ, f.minZ);
    maxZ = Math.max(maxZ, f.maxZ);
    floorZones.push({
      minX: f.minX,
      maxX: f.maxX,
      minZ: f.minZ,
      maxZ: f.maxZ,
      y: f.y,
      recessedFloor: f.recessedFloor,
    });
    const w = Math.max(0.5, f.maxX - f.minX);
    const d = Math.max(0.5, f.maxZ - f.minZ);
    const geo = new THREE.BoxGeometry(w, 0.3, d);
    disposables.push(geo);
    const mesh = new THREE.Mesh(geo, floorMat);
    mesh.position.set((f.minX + f.maxX) * 0.5, f.y - 0.15, (f.minZ + f.maxZ) * 0.5);
    mesh.receiveShadow = true;
    levelGroup.add(mesh);
  }

  for (const w of schema.geometry.walls) {
    const geo = new THREE.BoxGeometry(w.width, w.height, w.depth);
    disposables.push(geo);
    let mat = wallMat;
    if (w.color) {
      mat = new THREE.MeshStandardMaterial({ color: w.color, roughness: 0.75 });
      disposables.push(mat);
    }
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(w.x, w.y, w.z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    levelGroup.add(mesh);
    colliders.push({
      minX: w.x - w.width / 2,
      maxX: w.x + w.width / 2,
      minY: w.y - w.height / 2,
      maxY: w.y + w.height / 2,
      minZ: w.z - w.depth / 2,
      maxZ: w.z + w.depth / 2,
    });
  }

  // Ambient fill light so custom arenas are always crisp
  const arenaLight = new THREE.PointLight(0xfde68a, 1.8, 90, 1.1);
  arenaLight.position.set((minX + maxX) * 0.5, 9, (minZ + maxZ) * 0.5);
  levelGroup.add(arenaLight);

  const doorGeo = new THREE.BoxGeometry(2.8, 3.8, 0.45);
  const doorMat = new THREE.MeshStandardMaterial({
    map: textures.securityDoorLocked,
    emissive: 0x1d4ed8,
    emissiveIntensity: 0.45,
  });
  const doorMesh = new THREE.Mesh(doorGeo, doorMat);
  doorMesh.position.set(schema.geometry.exitDoor.x, schema.geometry.exitDoor.baseY + 1.9, schema.geometry.exitDoor.z);
  levelGroup.add(doorMesh);
  const doorLight = new THREE.PointLight(0x3b82f6, 1.5, 10);
  doorLight.position.set(schema.geometry.exitDoor.x, schema.geometry.exitDoor.baseY + 2.5, schema.geometry.exitDoor.z + 1.2);
  levelGroup.add(doorLight);

  const nukeGeo = new THREE.BoxGeometry(0.9, 1.1, 0.35);
  const nukeMat = new THREE.MeshStandardMaterial({ map: textures.nukeButton, emissive: 0xef4444, emissiveIntensity: 0.5 });
  const nukeButtonMesh = new THREE.Mesh(nukeGeo, nukeMat);
  nukeButtonMesh.position.set(schema.geometry.exitDoor.x, schema.geometry.exitDoor.baseY + 1.3, schema.geometry.exitDoor.z - 1.5);
  levelGroup.add(nukeButtonMesh);
  const marqueeLight = new THREE.PointLight(0xffaa33, 0.8, 25);
  marqueeLight.position.set(0, 6, 0);
  levelGroup.add(marqueeLight);
  disposables.push(doorGeo, doorMat, nukeGeo, nukeMat);

  const pickupSpawns = schema.entities.pickups.map((p) => ({
    type: p.type as PickupType,
    x: p.x,
    y: p.y,
    z: p.z,
  }));

  return {
    levelGroup,
    colliders,
    floorZones,
    doorMesh,
    doorCollider: { minX: 0, maxX: 0, minY: -5, maxY: -4, minZ: 0, maxZ: 0 },
    doorLight,
    doorPos: {
      x: schema.geometry.exitDoor.x,
      z: schema.geometry.exitDoor.z,
      baseY: schema.geometry.exitDoor.baseY,
    },
    bounds: { minX, maxX, minZ, maxZ },
    nukeSwitchPos: new THREE.Vector3(schema.geometry.exitDoor.x, schema.geometry.exitDoor.baseY + 1.3, schema.geometry.exitDoor.z - 1.5),
    nukeButtonMesh,
    rotatingFans: [],
    marqueeLight,
    policeLights: [],
    neonLightMaps,
    secrets: [],
    interactiveProps: [],
    destructibles: [],
    platforms: [],
    waterZones: [],
    barrelSpawns: schema.entities.barrels,
    hazardSpawns: [],
    pickupSpawns,
    playerSpawn: schema.geometry.spawn,
    objectiveNeedKey: 'DEATHMATCH ARENA ACTIVE',
    objectiveNeedDoor: 'DEATHMATCH ARENA ACTIVE',
    objectiveNeedNuke: 'ELIMINATE ALL RIVALS',
    doorLockToast: 'Arena Perimeter Sealed',
    doorPromptLocked: 'SEALED',
    titleCamOrbit: { centerX: (minX + maxX) * 0.5, centerZ: (minZ + maxZ) * 0.5, radiusX: 14, radiusZ: 14, baseY: 9 },
    titleCamTarget: { x: (minX + maxX) * 0.5, y: 1.5, z: (minZ + maxZ) * 0.5 },
    dispose: () => {
      for (const d of disposables) d.dispose();
      neonLightMaps.dispose();
    },
  };
}
