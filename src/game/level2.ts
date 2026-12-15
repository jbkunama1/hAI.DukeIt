import * as THREE from 'three';
import { AABBCollider, FloorZone, PickupType } from './types';
import { ProceduralTextureSet } from './textures';
import {
  createFireHydrantModel,
  createGooseneckLampModel,
  createRooftopVentPipeModel,
  createWaterTowerModel,
} from './models';
import { DynamicNeonLightMapSystem } from './dynamicLightmap';
import { HazardSpawnDef } from './hazardZones';
import {
  disposeLevelResources,
  LevelData,
  SecretPanelEntity,
  SecretUnlockMode,
} from './level';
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

export function buildMetroBioLevel(textures: ProceduralTextureSet): LevelData {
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

  // Industrial 1996 Build-Engine Materials + Dynamic Flickering Neon LightMaps
  const floorMat = new THREE.MeshStandardMaterial({
    map: textures.asphalt,
    bumpMap: textures.asphaltBump,
    bumpScale: 0.045,
    lightMap: neonLightMaps.streetLightMap,
    lightMapIntensity: 2.85,
    roughness: 0.9,
    metalness: 0.08,
    envMapIntensity: 0.18,
  });
  const concreteMat = new THREE.MeshStandardMaterial({
    map: textures.concrete,
    bumpMap: textures.concreteBump,
    bumpScale: 0.055,
    roughness: 0.88,
    metalness: 0.08,
    envMapIntensity: 0.18,
  });
  const brickMat = new THREE.MeshStandardMaterial({
    map: textures.brick,
    bumpMap: textures.brickBump,
    bumpScale: 0.08,
    lightMap: neonLightMaps.brickLightMap,
    lightMapIntensity: 1.75,
    roughness: 0.92,
    metalness: 0.04,
    envMapIntensity: 0.14,
  });
  const reactorWallMat = new THREE.MeshStandardMaterial({
    map: textures.cinemaWall,
    bumpMap: textures.concreteBump,
    bumpScale: 0.04,
    lightMap: neonLightMaps.cinemaLightMap,
    lightMapIntensity: 1.85,
    color: 0xb8d4e8,
    roughness: 0.72,
    metalness: 0.28,
    envMapIntensity: 0.25,
  });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.34, metalness: 0.8 });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x18212f, roughness: 0.42, metalness: 0.74 });
  const subwayRedMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.45, metalness: 0.42 });
  const hazardStripeMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.5, metalness: 0.3 });
  const crateMat = new THREE.MeshStandardMaterial({ map: textures.crate, roughness: 0.72, metalness: 0.12 });
  const skyscraperMat = new THREE.MeshStandardMaterial({
    map: textures.skyscraper,
    emissive: 0x162e36,
    emissiveMap: textures.skyscraper,
    emissiveIntensity: 0.92,
    roughness: 0.5,
    metalness: 0.45,
  });

  // Secret clue materials
  const ventSecretMat = new THREE.MeshStandardMaterial({
    map: textures.secretVentGrate,
    emissive: 0x06b6d4,
    emissiveMap: textures.secretVentGrate,
    emissiveIntensity: 0.48,
    roughness: 0.38,
    metalness: 0.75,
  });
  const crackedWallMat = new THREE.MeshStandardMaterial({
    map: textures.crackedWall,
    emissive: 0x9a3412,
    emissiveMap: textures.crackedWall,
    emissiveIntensity: 0.3,
    roughness: 0.88,
    metalness: 0.05,
  });
  const secretPanelMat = new THREE.MeshStandardMaterial({
    map: textures.secretPanel,
    emissive: 0xb45309,
    emissiveMap: textures.secretPanel,
    emissiveIntensity: 0.28,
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
    triggerBounds: { minX: number; maxX: number; minY: number; maxY: number; minZ: number; maxZ: number },
    hp = 60,
  ) => {
    const tag = `secret:${id}`;
    const mesh = addBox(w, h, d, x, y, z, mat, true, true, tag);
    const col = colliders[colliders.length - 1];
    secrets.push({
      id,
      name,
      mode,
      mesh,
      collider: col,
      baseY: y,
      minY: y - h / 2,
      maxY: y + h / 2,
      slideHeight: h + 0.15,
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
  // 1. BASE CONCOURSE FLOOR (76x76 split cleanly around Central Drainage Canal)
  // =========================================================================
  const addWorldGroundSlab = (minX: number, maxX: number, minZ: number, maxZ: number) => {
    const w = maxX - minX;
    const d = maxZ - minZ;
    const cx = (minX + maxX) * 0.5;
    const cz = (minZ + maxZ) * 0.5;
    const geo = new THREE.PlaneGeometry(w, d);
    // Align UVs & uv1 identically to the full 76x76 [-38..38] lightmap grid
    const posAttr = geo.attributes.position;
    const uvAttr = geo.attributes.uv;
    const uv1Array = new Float32Array(posAttr.count * 2);
    for (let i = 0; i < posAttr.count; i++) {
      const lx = posAttr.getX(i);
      const ly = posAttr.getY(i);
      const wx = cx + lx;
      const wz = cz - ly; // Plane rotates -PI/2 around X, so local +Y maps to -Z
      const u = (wx + 38) / 76;
      const v = 1 - (wz + 38) / 76;
      uvAttr.setXY(i, u, v);
      uv1Array[i * 2] = u;
      uv1Array[i * 2 + 1] = v;
    }
    uvAttr.needsUpdate = true;
    geo.setAttribute('uv1', new THREE.BufferAttribute(uv1Array, 2));
    const slab = new THREE.Mesh(geo, floorMat);
    slab.rotation.x = -Math.PI / 2;
    slab.position.set(cx, 0, cz);
    slab.receiveShadow = true;
    levelGroup.add(slab);
  };

  // Canal cutout spans x: -4.8..8.8, z: -2.8..3.8
  addWorldGroundSlab(-38, -4.8, -38, 38);
  addWorldGroundSlab(8.8, 38, -38, 38);
  addWorldGroundSlab(-4.8, 8.8, -38, -2.8);
  addWorldGroundSlab(-4.8, 8.8, 3.8, 38);

  // Outer Retaining Walls (x: -28..28, z: -28..28, with North Bio-Reactor Arena protruding to z=-36.5)
  addBox(1.0, 8.0, 57, -28.0, 4.0, 0, brickMat, true);
  addBox(1.0, 8.0, 57, 28.0, 4.0, 0, brickMat, true);
  addBox(16.9, 8.0, 1.0, -20.05, 4.0, -28.0, brickMat, true);
  addBox(14.9, 8.0, 1.0, 21.05, 4.0, -28.0, brickMat, true);
  addBox(27.0, 8.0, 1.0, 1.0, 4.0, -36.5, reactorWallMat, true);
  addBox(57, 8.0, 1.0, 0, 4.0, 28.0, brickMat, true);

  // Overhead industrial steel ceiling trusses spanning the central foundry trench
  [-12, -4, 4, 12].forEach((tz) => {
    addBox(55, 0.55, 0.75, 0, 7.6, tz, darkMetalMat, false, false);
  });

  // =========================================================================
  // 2. SW SUBWAY BOARDING PLATFORM (Player Spawn at y = 2.0) + RAMP
  // =========================================================================
  addBox(13.5, 2.0, 17.5, -20.75, 1.0, 14.75, concreteMat, true);
  floorZones.push({ minX: -27.5, maxX: -14.0, minZ: 6.0, maxZ: 23.5, y: 2.0 });
  // Yellow safety tactile curb along platform edge
  addBox(0.32, 0.14, 17.5, -14.15, 2.04, 14.75, hazardStripeMat, false);

  // Wide concrete ramp down to concourse (x: -14.0 -> -9.5, z: 11.0..15.0)
  const platRampLen = Math.hypot(4.5, 2.0);
  const platRampAng = Math.atan2(2.0, 4.5);
  const platRamp = new THREE.Mesh(new THREE.BoxGeometry(platRampLen, 0.3, 4.0), concreteMat);
  platRamp.position.set(-11.75, 0.92, 13.0);
  platRamp.rotation.z = -platRampAng;
  platRamp.receiveShadow = true;
  levelGroup.add(platRamp);
  floorZones.push({
    minX: -14.0,
    maxX: -9.5,
    minZ: 11.0,
    maxZ: 15.0,
    y: 0,
    rampAxis: 'x',
    yStart: 2.0,
    yEnd: 0,
  });

  // Subway platform overhead canopy & flickering warning lights
  addBox(10.0, 0.35, 14.0, -21.5, 5.8, 15.0, darkMetalMat, false);
  [9.5, 15.0, 20.5].forEach((pz) => {
    addBox(0.3, 3.8, 0.3, -15.4, 3.9, pz, steelMat, true);
  });
  const platLight = new THREE.PointLight(0xfbbf24, 14, 22, 1.4);
  platLight.position.set(-19.5, 5.1, 15.0);
  levelGroup.add(platLight);

  // =========================================================================
  // 3. SCHEDULED MOVING 90s ARMORED METRO SUBWAY CAR (West Track, x: -22.6..-17.4)
  // =========================================================================
  // Recessed steel rails extending from South Station all the way through North Tunnel Depot
  addBox(0.18, 0.12, 33.0, -21.2, 0.06, -10.5, steelMat, false);
  addBox(0.18, 0.12, 33.0, -18.8, 0.06, -10.5, steelMat, false);
  for (let rz = -26.5; rz <= 5.5; rz += 1.4) {
    addBox(3.4, 0.06, 0.25, -20.0, 0.03, rz, darkMetalMat, false);
  }

  const metroGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x7dd3fc,
    roughness: 0.12,
    metalness: 0.2,
    transparent: true,
    opacity: 0.44,
    depthWrite: false,
  });

  // Animated Armored Metro Car (cycles between South Station z=-0.3 and North Depot z=-20.8)
  {
    const trainX = -20.0;
    const trainY = 0.45;
    const trainStartZ = -0.3;
    const trainEndZ = -20.8;
    const halfW = 2.6;
    const halfD = 5.6;

    const trainGroup = new THREE.Group();
    trainGroup.position.set(trainX, trainY, trainStartZ);
    levelGroup.add(trainGroup);

    const addTrainMesh = (
      w: number,
      h: number,
      d: number,
      lx: number,
      ly: number,
      lz: number,
      mat: THREE.Material,
      castShadow = true,
    ): THREE.Mesh => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(lx, ly, lz);
      m.castShadow = castShadow;
      m.receiveShadow = true;
      trainGroup.add(m);
      return m;
    };

    const extraColliders: AABBCollider[] = [];
    const extraFloorZones: FloorZone[] = [];
    const pushTrainCol = (
      minX: number,
      maxX: number,
      minY: number,
      maxY: number,
      minZ: number,
      maxZ: number,
      tag = 'train:l2_subway_train',
    ) => {
      const col: AABBCollider = { minX, maxX, minY, maxY, minZ, maxZ, tag };
      colliders.push(col);
      extraColliders.push(col);
      return col;
    };

    // Floor Deck (y=0..0.45)
    addTrainMesh(5.2, 0.45, 11.2, 0, -0.225, 0, steelMat, true);
    const deckCollider: AABBCollider = {
      minX: trainX - halfW,
      maxX: trainX + halfW,
      minY: 0,
      maxY: trainY,
      minZ: trainStartZ - halfD,
      maxZ: trainStartZ + halfD,
      tag: 'train:l2_subway_train',
    };
    colliders.push(deckCollider);
    const deckFloorZone: FloorZone = {
      minX: trainX - halfW,
      maxX: trainX + halfW,
      minZ: trainStartZ - halfD,
      maxZ: trainStartZ + halfD,
      y: trainY,
    };
    floorZones.push(deckFloorZone);

    // West Hull (split around center crawl/depot exit hatch z_local: -1.1..+1.1)
    addTrainMesh(0.35, 2.9, 4.5, -2.42, 1.45, -3.35, subwayRedMat, true);
    pushTrainCol(-22.6, -22.24, 0.45, 3.35, trainStartZ - 5.6, trainStartZ - 1.1);
    addTrainMesh(0.35, 2.9, 4.5, -2.42, 1.45, 3.35, subwayRedMat, true);
    pushTrainCol(-22.6, -22.24, 0.45, 3.35, trainStartZ + 1.1, trainStartZ + 5.6);

    // West crawl-hatch lintel & ceiling (blocks standing, crouch passes cleanly onto North Depot!)
    addTrainMesh(0.35, 1.57, 2.2, -2.42, 2.115, 0, subwayRedMat, true);
    pushTrainCol(-22.6, -22.24, 1.78, 3.35, trainStartZ - 1.1, trainStartZ + 1.1, 'crawl_lintel');
    addTrainMesh(1.4, 0.2, 2.2, -2.42, 1.43, 0, steelMat, true);
    pushTrainCol(-23.12, -21.72, 1.78, 1.98, trainStartZ - 1.1, trainStartZ + 1.1, 'crawl_lintel');
    addTrainMesh(1.4, 1.35, 0.14, -2.42, 0.67, -1.05, darkMetalMat, false);
    addTrainMesh(1.4, 1.35, 0.14, -2.42, 0.67, 1.05, darkMetalMat, false);
    addTrainMesh(0.14, 0.1, 2.2, -3.1, 1.33, 0, hazardStripeMat, false);
    addTrainMesh(0.14, 0.1, 2.2, -1.74, 1.33, 0, hazardStripeMat, false);

    // North & South Bulkheads
    addTrainMesh(5.2, 2.9, 0.35, 0, 1.45, -5.42, subwayRedMat, true);
    pushTrainCol(-22.6, -17.4, 0.45, 3.35, trainStartZ - 5.6, trainStartZ - 5.24);
    addTrainMesh(5.2, 2.9, 0.35, 0, 1.45, 5.42, subwayRedMat, true);
    pushTrainCol(-22.6, -17.4, 0.45, 3.35, trainStartZ + 5.24, trainStartZ + 5.6);

    // East Hull (4.4m boarding doorway at z_local: -2.2..+2.2)
    addTrainMesh(0.35, 2.9, 3.4, 2.42, 1.45, -3.9, subwayRedMat, true);
    pushTrainCol(-17.76, -17.4, 0.45, 3.35, trainStartZ - 5.6, trainStartZ - 2.2);
    addTrainMesh(0.35, 2.9, 3.4, 2.42, 1.45, 3.9, subwayRedMat, true);
    pushTrainCol(-17.76, -17.4, 0.45, 3.35, trainStartZ + 2.2, trainStartZ + 5.6);
    addTrainMesh(0.35, 0.75, 4.4, 2.42, 2.525, 0, subwayRedMat, false);

    // Destructible armored glass pane in boarding doorway (moves with the train!)
    const trainDoorGlass = addTrainMesh(0.14, 2.15, 4.4, 2.42, 1.08, 0, metroGlassMat, false);
    const trainDoorGlassCol = pushTrainCol(
      -17.65,
      -17.51,
      0.45,
      2.6,
      trainStartZ - 2.2,
      trainStartZ + 2.2,
      'destructible:l2_train_glass',
    );
    const trainGlassProp = createDestructibleProp({
      id: 'l2_train_glass',
      kind: 'glass',
      bounds: trainDoorGlassCol,
      collider: trainDoorGlassCol,
      hp: 15,
      meshes: [trainDoorGlass],
    });
    destructibles.push(trainGlassProp);

    // Walkable Train Roof (y=3.7)
    addTrainMesh(5.4, 0.35, 11.4, 0, 3.075, 0, darkMetalMat, true);
    pushTrainCol(-22.7, -17.3, 3.35, 3.7, trainStartZ - 5.7, trainStartZ + 5.7);
    const roofZone: FloorZone = {
      minX: trainX - 2.7,
      maxX: trainX + 2.7,
      minZ: trainStartZ - 5.7,
      maxZ: trainStartZ + 5.7,
      y: 3.7,
    };
    floorZones.push(roofZone);
    extraFloorZones.push(roofZone);

    // Interior lights, seats, headlights & roof warning strobe
    const trainLight = new THREE.PointLight(0x38bdf8, 12, 15, 1.4);
    trainLight.position.set(0, 2.55, 0);
    trainGroup.add(trainLight);
    const stripMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe });
    addTrainMesh(0.35, 0.08, 8.6, 0, 2.85, 0, stripMat, false);
    addTrainMesh(0.65, 0.45, 3.4, -1.85, 0.225, -3.2, hazardStripeMat, false);
    addTrainMesh(0.65, 0.45, 3.4, -1.85, 0.225, 3.2, hazardStripeMat, false);

    const lampLensMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    addTrainMesh(0.55, 0.32, 0.12, -1.4, 0.85, -5.62, lampLensMat, false);
    addTrainMesh(0.55, 0.32, 0.12, 1.4, 0.85, -5.62, lampLensMat, false);
    addTrainMesh(0.55, 0.32, 0.12, -1.4, 0.85, 5.62, lampLensMat, false);
    addTrainMesh(0.55, 0.32, 0.12, 1.4, 0.85, 5.62, lampLensMat, false);

    const headlightFront = new THREE.PointLight(0xfef08a, 7, 18, 1.4);
    headlightFront.position.set(0, 1.4, -6.2);
    const headlightRear = new THREE.PointLight(0xfef08a, 7, 18, 1.4);
    headlightRear.position.set(0, 1.4, 6.2);
    trainGroup.add(headlightFront, headlightRear);

    const trainWarnMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });
    addTrainMesh(0.45, 0.26, 0.45, 0, 3.38, -4.6, trainWarnMat, false);
    addTrainMesh(0.45, 0.26, 0.45, 0, 3.38, 4.6, trainWarnMat, false);
    const trainBeacon = new THREE.PointLight(0xf59e0b, 1.5, 14, 1.5);
    trainBeacon.position.set(0, 3.85, 0);
    trainGroup.add(trainBeacon);

    // Tunnel Portal & Station Warning Beacons
    const portalBeacon = new THREE.PointLight(0xf59e0b, 2.0, 13, 1.4);
    portalBeacon.position.set(-17.4, 4.7, -14.8);
    const portalBulb = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.35, 0.35), trainWarnMat);
    portalBulb.position.set(-17.4, 4.7, -15.05);
    const stationBulb = portalBulb.clone();
    stationBulb.position.set(-14.2, 4.2, 5.8);
    levelGroup.add(portalBeacon, portalBulb, stationBulb);

    platforms.push({
      id: 'l2_subway_train',
      label: 'Metro Express Train',
      trigger: 'interval',
      state: 'idle_start',
      startX: trainX,
      startY: trainY,
      startZ: trainStartZ,
      endX: trainX,
      endY: trainY,
      endZ: trainEndZ,
      x: trainX,
      y: trainY,
      z: trainStartZ,
      prevX: trainX,
      prevY: trainY,
      prevZ: trainStartZ,
      dx: 0,
      dy: 0,
      dz: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      speed: 6.4,
      waitDuration: 4.2,
      waitTimer: 2.8,
      warningDuration: 2.1,
      warningTimer: 0,
      halfW,
      halfD,
      thickness: 0.45,
      deckCollider,
      deckFloorZone,
      meshGroup: trainGroup,
      extraColliders,
      extraFloorZones,
      extraDestructibles: [trainGlassProp],
      callSwitches: [],
      indicatorMats: [trainWarnMat],
      beaconLights: [trainBeacon, portalBeacon],
      headlightFront,
      headlightRear,
      isTrain: true,
      bumperHalfW: 2.65,
      bumperHalfD: 5.7,
      bumperMinY: 0.1,
      bumperMaxY: 3.45,
    });
  }

  // Open North Tunnel Portal Archway at z = -15.5 (height >= 5.8 clears train roof cleanly!)
  addBox(4.8, 7.0, 0.8, -25.6, 3.5, -15.5, brickMat, true);
  addBox(1.05, 7.0, 0.8, -16.425, 3.5, -15.5, brickMat, true);
  addBox(6.25, 1.8, 0.8, -20.075, 6.7, -15.5, brickMat, true);

  // North Tunnel Depot Walls & Roof (z: -27.5..-15.5, East tunnel wall separates from Cryo Secret)
  addBox(0.7, 7.0, 12.0, -16.6, 3.5, -21.5, brickMat, true);
  addBox(11.4, 0.4, 12.2, -22.2, 7.4, -21.5, darkMetalMat, false, false);

  // North Depot West Boarding Curb (y = 0.45 flush with train deck!)
  addBox(1.7, 0.45, 10.8, -23.55, 0.225, -21.4, concreteMat, true);
  floorZones.push({ minX: -24.5, maxX: -22.6, minZ: -26.8, maxZ: -16.0, y: 0.45 });
  const depotLight = new THREE.PointLight(0xf59e0b, 10, 14, 1.4);
  depotLight.position.set(-20.5, 5.2, -21.0);
  levelGroup.add(depotLight);

  // SECRET #1 — Subway Conductor Cache behind North Depot West Wall (x = -24.4)
  addBox(0.6, 7.0, 5.2, -24.4, 3.5, -24.9, brickMat, true);
  addBox(0.6, 7.0, 3.8, -24.4, 3.5, -17.4, brickMat, true);
  addBox(0.6, 3.4, 3.0, -24.4, 5.3, -20.8, brickMat, false);
  registerSecret(
    'subway_cab',
    'Subway Conductor Cache',
    'push',
    0.45,
    3.6,
    3.0,
    -24.4,
    2.25,
    -20.8,
    secretPanelMat,
    '[E] Open Subway Conductor Maintenance Hatch',
    { minX: -27.6, maxX: -24.5, minY: 0, maxY: 4.5, minZ: -24.5, maxZ: -17.5 },
    9999,
  );
  // Secret #1 Enclosed Room (x: -27.6..-24.4, z: -24.5..-17.5, floor y = 0.45)
  addBox(3.2, 0.45, 7.2, -26.0, 0.225, -21.0, concreteMat, true);
  floorZones.push({ minX: -27.6, maxX: -24.2, minZ: -24.5, maxZ: -17.5, y: 0.45 });
  addBox(3.4, 7.0, 0.6, -26.0, 3.5, -24.5, brickMat, true);
  addBox(3.4, 7.0, 0.6, -26.0, 3.5, -17.5, brickMat, true);
  addBox(3.6, 0.4, 7.2, -26.0, 5.2, -21.0, darkMetalMat, false, false);
  const sec1Light = new THREE.PointLight(0xf59e0b, 12, 11, 1.4);
  sec1Light.position.set(-26.0, 3.6, -20.8);
  levelGroup.add(sec1Light);

  // =========================================================================
  // 4. SUBMERGED METRO DRAINAGE CANAL & ELEVATED STEEL CATWALKS (y = 2.4)
  // =========================================================================
  // Recessed concrete basin (x: -4.8..8.8, z: -2.8..3.8, floorY = -2.8, surfaceY = -0.15)
  const waterZones: WaterZoneDef[] = [];
  {
    const canalMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      map: textures.concrete,
      roughness: 0.8,
      metalness: 0.14,
    });
    // Canal bottom slab
    addBox(14.4, 0.4, 7.4, 2.0, -3.0, 0.5, canalMat, true);
    floorZones.push({ minX: -4.8, maxX: 8.8, minZ: -2.8, maxZ: 3.8, y: -2.8, recessedFloor: true });

    // Canal perimeter retaining walls below street level (y: -3.0..0.0)
    addBox(0.6, 3.0, 7.4, -5.1, -1.5, 0.5, canalMat, true);
    addBox(14.4, 3.0, 0.6, 2.0, -1.5, -3.1, canalMat, true);
    addBox(14.4, 3.0, 0.6, 2.0, -1.5, 4.1, canalMat, true);

    // East Canal Wall (x = 9.1) split around Underwater Secret #5 ('metro_sump', z: -1.4..2.2)
    addBox(0.6, 3.0, 1.9, 9.1, -1.5, -2.35, canalMat, true);
    addBox(0.6, 3.0, 2.2, 9.1, -1.5, 3.3, canalMat, true);
    addBox(0.6, 0.7, 3.6, 9.1, -0.35, 0.4, canalMat, true);

    // Submerged West swim-out steps back to street y=0
    addBox(0.75, 0.9, 3.2, -4.42, -2.35, 0.5, canalMat, true);
    floorZones.push({ minX: -4.85, maxX: -4.0, minZ: -1.2, maxZ: 2.2, y: -1.9, recessedFloor: true });
    addBox(0.65, 1.7, 3.2, -4.48, -1.95, 0.5, canalMat, true);
    floorZones.push({ minX: -4.85, maxX: -4.1, minZ: -1.2, maxZ: 2.2, y: -1.1, recessedFloor: true });
    addBox(0.45, 2.45, 3.2, -4.58, -1.58, 0.5, canalMat, true);
    floorZones.push({ minX: -4.85, maxX: -4.3, minZ: -1.2, maxZ: 2.2, y: -0.35, recessedFloor: true });

    // Low safety curb edge around canal opening (walkable / jumpable)
    addBox(0.32, 0.22, 6.8, -5.0, 0.11, 0.5, hazardStripeMat, false);
    addBox(0.32, 0.22, 6.8, 9.0, 0.11, 0.5, hazardStripeMat, false);
    addBox(14.2, 0.22, 0.32, 2.0, 0.11, -2.95, hazardStripeMat, false);
    addBox(14.2, 0.22, 0.32, 2.0, 0.11, 3.95, hazardStripeMat, false);

    // Underwater Secret #5 ('metro_sump'): Breakable rusted grate at x = 9.0, z = 0.4
    registerSecret(
      'metro_sump',
      'Flooded Subway Sump',
      'vent',
      0.35,
      2.2,
      3.4,
      9.0,
      -1.65,
      0.4,
      ventSecretMat,
      '[E] Pry Flooded Sump Grate · or Kick [F] / Shoot',
      { minX: 9.2, maxX: 13.4, minY: -2.9, maxY: -0.2, minZ: -1.6, maxZ: 2.4 },
      24,
    );

    // Submerged Sump Chamber (x: 9.1..13.5, z: -1.6..2.4, floorY = -2.8, ceiling just under street slab)
    addBox(4.4, 0.4, 4.4, 11.3, -3.0, 0.4, canalMat, true);
    floorZones.push({ minX: 8.8, maxX: 13.4, minZ: -1.6, maxZ: 2.4, y: -2.8, recessedFloor: true });
    // Ground-level floor zone above sump roof so surface walking at y=0 remains solid
    floorZones.push({ minX: 8.8, maxX: 13.5, minZ: -1.7, maxZ: 2.5, y: 0 });
    addBox(4.6, 3.0, 0.6, 11.3, -1.5, -1.8, canalMat, true);
    addBox(4.6, 3.0, 0.6, 11.3, -1.5, 2.6, canalMat, true);
    addBox(0.6, 3.0, 4.6, 13.5, -1.5, 0.4, canalMat, true);
    addBox(4.6, 0.3, 4.6, 11.3, -0.16, 0.4, darkMetalMat, true, false);
    const sumpLight = new THREE.PointLight(0x22d3ee, 8.5, 8.5, 1.5);
    sumpLight.position.set(11.4, -0.7, 0.4);
    levelGroup.add(sumpLight);

    waterZones.push({
      id: 'l2_metro_canal',
      label: 'SUBWAY CANAL',
      minX: -4.8,
      maxX: 13.3,
      minZ: -2.8,
      maxZ: 3.8,
      floorY: -2.8,
      surfaceY: -0.15,
      colorHex: 0x0284c7,
    });
  }

  // Decorative trench retaining curbs framing the central foundry lane (low 0.16m, walkable)
  addBox(0.45, 0.16, 22.0, -5.8, 0.08, 0.5, hazardStripeMat, false);
  addBox(0.45, 0.16, 22.0, 9.8, 0.08, 0.5, hazardStripeMat, false);

  const buildCatwalkBridge = (cz: number) => {
    // Elevated bridge deck (minY = 2.1, maxY = 2.4 -> walk safely underneath at y=0 OR on top at y=2.4!)
    addBox(17.6, 0.3, 3.0, 2.0, 2.25, cz, steelMat, true);
    floorZones.push({ minX: -6.8, maxX: 10.8, minZ: cz - 1.5, maxZ: cz + 1.5, y: 2.4 });
    // Safety side guard rails on catwalk edges (leave x: 0.7..3.3 doorway open on South Catwalk for Lift!)
    addBox(17.4, 0.75, 0.16, 2.0, 2.78, cz - 1.42, hazardStripeMat, true);
    if (cz === 6.0) {
      addBox(7.4, 0.75, 0.16, -3.0, 2.78, cz + 1.42, hazardStripeMat, true);
      addBox(7.4, 0.75, 0.16, 7.0, 2.78, cz + 1.42, hazardStripeMat, true);
    } else {
      addBox(17.4, 0.75, 0.16, 2.0, 2.78, cz + 1.42, hazardStripeMat, true);
    }

    // West & East ramps (run 4.0m, rise 2.4m)
    const rLen = Math.hypot(4.0, 2.4);
    const rAng = Math.atan2(2.4, 4.0);
    const westRamp = new THREE.Mesh(new THREE.BoxGeometry(rLen, 0.25, 3.0), steelMat);
    westRamp.position.set(-8.8, 1.12, cz);
    westRamp.rotation.z = rAng;
    westRamp.receiveShadow = true;
    levelGroup.add(westRamp);
    floorZones.push({
      minX: -10.8,
      maxX: -6.8,
      minZ: cz - 1.5,
      maxZ: cz + 1.5,
      y: 0,
      rampAxis: 'x',
      yStart: 0,
      yEnd: 2.4,
    });

    const eastRamp = new THREE.Mesh(new THREE.BoxGeometry(rLen, 0.25, 3.0), steelMat);
    eastRamp.position.set(12.8, 1.12, cz);
    eastRamp.rotation.z = -rAng;
    eastRamp.receiveShadow = true;
    levelGroup.add(eastRamp);
    floorZones.push({
      minX: 10.8,
      maxX: 14.8,
      minZ: cz - 1.5,
      maxZ: cz + 1.5,
      y: 0,
      rampAxis: 'x',
      yStart: 2.4,
      yEnd: 0,
    });
  };

  buildCatwalkBridge(6.0);
  buildCatwalkBridge(-5.0);

  // Hydraulic Catwalk Elevator (Concourse y=0.06 <-> South Catwalk y=2.4 at x=2.0, z=8.65)
  {
    const liftX = 2.0;
    const liftStartY = 0.06;
    const liftEndY = 2.4;
    const liftZ = 8.65;
    const halfW = 1.3;
    const halfD = 1.1;
    const thick = 0.26;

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

    const trimE = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, halfD * 2), hazardStripeMat);
    trimE.position.set(halfW - 0.06, -0.05, 0);
    const trimW = trimE.clone();
    trimW.position.x = -halfW + 0.06;
    liftGroup.add(trimE, trimW);

    const ledMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const padLed = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, 0.22), ledMat);
    padLed.position.set(halfW - 0.24, 0.04, halfD - 0.24);
    liftGroup.add(padLed);
    levelGroup.add(liftGroup);

    // Corner guide rails & overhead lift beam
    addBox(0.16, 3.8, 0.16, liftX - halfW + 0.08, 1.9, liftZ + halfD - 0.08, darkMetalMat, true);
    addBox(0.16, 3.8, 0.16, liftX + halfW - 0.08, 1.9, liftZ + halfD - 0.08, darkMetalMat, true);
    addBox(halfW * 2 + 0.1, 0.22, 0.22, liftX, 3.85, liftZ + halfD - 0.08, darkMetalMat, false);

    // Bottom & Top call switch posts
    addBox(0.24, 1.1, 0.24, 3.65, 0.55, 9.65, darkMetalMat, false);
    const botLed = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 0.08), ledMat);
    botLed.position.set(3.65, 0.95, 9.78);
    levelGroup.add(botLed);

    addBox(0.24, 1.0, 0.24, 3.65, 2.9, 7.25, darkMetalMat, false);
    const topLed = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 0.08), ledMat);
    topLed.position.set(3.65, 3.25, 7.12);
    levelGroup.add(topLed);

    const deckCollider: AABBCollider = {
      minX: liftX - halfW,
      maxX: liftX + halfW,
      minY: liftStartY - thick,
      maxY: liftStartY,
      minZ: liftZ - halfD,
      maxZ: liftZ + halfD,
      tag: 'platform:l2_catwalk_lift',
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
      id: 'l2_catwalk_lift',
      label: 'Catwalk Hydraulic Lift',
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
      speed: 2.4,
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
        { x: 3.65, y: 0.9, z: 9.65, radius: 2.5 },
        { x: 3.65, y: 3.1, z: 7.25, radius: 2.5 },
      ],
      indicatorMats: [ledMat],
      beaconLights: [],
    });
  }

  // Ambient green toxic under-glow along the canal
  const canalGlow1 = new THREE.PointLight(0x84cc16, 13, 18, 1.4);
  canalGlow1.position.set(1.5, 1.8, 0.5);
  const canalGlow2 = new THREE.PointLight(0x65a30d, 10, 16, 1.4);
  canalGlow2.position.set(1.5, 1.8, -10.5);
  levelGroup.add(canalGlow1, canalGlow2);

  // =========================================================================
  // 5. NORTH BIO-REACTOR CHAMBER & CONTROL MEZZANINE (Blue Keycard!)
  // =========================================================================
  // North Dividing Wall at z = -15.0 (x: -15.5..19.5) with twin open blast arches + center 1.40m crawl-duct!
  addBox(6.0, 7.0, 0.9, -12.5, 3.5, -15.0, reactorWallMat, true);
  addBox(6.0, 2.4, 0.9, -6.5, 5.8, -15.0, reactorWallMat, false); // West arch lintel
  addBox(2.8, 7.0, 0.9, -2.1, 3.5, -15.0, reactorWallMat, true); // Center bastion (West pier)
  addBox(2.8, 7.0, 0.9, 3.1, 3.5, -15.0, reactorWallMat, true); // Center bastion (East pier)
  addBox(2.4, 5.6, 0.9, 0.5, 4.2, -15.0, reactorWallMat, true, true, 'crawl_lintel'); // Center crawl-duct upper wall
  addBox(2.6, 0.24, 2.2, 0.5, 1.52, -15.0, steelMat, true, true, 'crawl_lintel'); // Center crawl-duct ceiling (minY=1.40)
  addBox(0.14, 1.4, 2.2, -0.63, 0.7, -15.0, darkMetalMat, false);
  addBox(0.14, 1.4, 2.2, 1.63, 0.7, -15.0, darkMetalMat, false);
  addBox(2.4, 0.1, 0.14, 0.5, 1.42, -13.88, hazardStripeMat, false, false);
  addBox(2.4, 0.1, 0.14, 0.5, 1.42, -16.12, hazardStripeMat, false, false);
  const reactorDuctLight = new THREE.PointLight(0x34d399, 5.0, 6.5, 1.6);
  reactorDuctLight.position.set(0.5, 1.18, -15.0);
  levelGroup.add(reactorDuctLight);
  addBox(6.0, 2.4, 0.9, 7.5, 5.8, -15.0, reactorWallMat, false); // East arch lintel
  // Shatterable Bio-Lab Observation Safety Glass spanning the East Reactor Arch
  const labArchGlass = addBox(6.0, 4.6, 0.16, 7.5, 2.3, -15.0, metroGlassMat, true, false, 'destructible:l2_reactor_glass');
  const labArchGlassCol = colliders[colliders.length - 1];
  destructibles.push(
    createDestructibleProp({
      id: 'l2_reactor_glass',
      kind: 'glass',
      bounds: labArchGlassCol,
      collider: labArchGlassCol,
      hp: 18,
      meshes: [labArchGlass],
    }),
  );
  addBox(9.0, 7.0, 0.9, 15.0, 3.5, -15.0, reactorWallMat, true);

  // East Reactor Room Wall (x = 14.0, z: -36.5..-15.0)
  addBox(0.9, 7.0, 21.5, 14.0, 3.5, -25.75, reactorWallMat, true);

  // West Reactor Room Wall (x = -12.0, z: -36.5..-15.0) split for SECRET #2 (Cryo Vent!)
  addBox(0.9, 7.0, 4.0, -12.0, 3.5, -17.0, reactorWallMat, true);
  addBox(0.9, 7.0, 14.5, -12.0, 3.5, -29.25, reactorWallMat, true);
  addBox(0.9, 3.4, 3.0, -12.0, 5.3, -20.5, reactorWallMat, false);
  registerSecret(
    'cryo_vent',
    'Reactor Cryo Coolant Duct',
    'vent',
    0.55,
    3.6,
    3.0,
    -12.0,
    1.8,
    -20.5,
    ventSecretMat,
    'Coolant Vent Grate — Shoot, Kick [F] or Press [E] to Breach',
    { minX: -15.8, maxX: -12.3, minY: -0.2, maxY: 4.0, minZ: -24.0, maxZ: -17.0 },
    45,
  );
  // Secret #2 Cryo Chamber (x: -15.8..-12.0, z: -24.5..-16.5)
  addBox(0.6, 7.0, 8.5, -15.85, 3.5, -20.5, darkMetalMat, true);
  addBox(4.0, 7.0, 0.7, -13.9, 3.5, -24.5, darkMetalMat, true);
  addBox(4.0, 0.4, 8.5, -13.9, 5.0, -20.5, darkMetalMat, false, false);
  const cryoLight = new THREE.PointLight(0x22d3ee, 13, 12, 1.4);
  cryoLight.position.set(-13.9, 3.4, -20.5);
  levelGroup.add(cryoLight);

  // Glowing Nuclear Plasma Reactor Core in center of North Chamber (x = 1.0, z = -20.5)
  const coreBase = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.5, 0.55, 16), darkMetalMat);
  coreBase.position.set(1.0, 0.275, -20.5);
  const corePlasmaMat = new THREE.MeshStandardMaterial({
    color: 0x34d399,
    emissive: 0x10b981,
    emissiveIntensity: 1.5,
    roughness: 0.2,
    metalness: 0.1,
  });
  const coreCol = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.82, 6.2, 16), corePlasmaMat);
  coreCol.position.set(1.0, 3.4, -20.5);
  const coreCap = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.35, 0.65, 16), darkMetalMat);
  coreCap.position.set(1.0, 6.6, -20.5);
  levelGroup.add(coreBase, coreCol, coreCap);
  colliders.push({ minX: -0.25, maxX: 2.25, minY: 0, maxY: 7.0, minZ: -21.75, maxZ: -19.25 });
  // Reactor spinning containment rings
  for (let i = 0; i < 2; i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.22, 0.08, 8, 22), steelMat);
    ring.position.set(1.0, 2.2 + i * 2.1, -20.5);
    ring.rotation.x = Math.PI / 2 + (i === 0 ? 0.18 : -0.18);
    levelGroup.add(ring);
    rotatingFans.push(ring);
  }
  const reactorLight = new THREE.PointLight(0x34d399, 18, 24, 1.4);
  reactorLight.position.set(1.0, 3.8, -20.5);
  levelGroup.add(reactorLight);

  // Elevated Reactor Control Mezzanine (y = 2.6, x: -11.5..13.5, z: -35.8..-31.8)
  addBox(25.0, 0.35, 4.0, 1.0, 2.425, -33.8, concreteMat, true);
  floorZones.push({ minX: -11.5, maxX: 13.5, minZ: -35.8, maxZ: -31.8, y: 2.6 });
  addBox(14.0, 0.85, 0.2, -1.5, 3.02, -31.9, hazardStripeMat, true); // Guard rail leaving East ramp clear!

  // East Reactor Control Ramp (x: 8.5..12.5, z: -31.8..-26.3)
  const reactRampLen = Math.hypot(5.5, 2.6);
  const reactRampAng = Math.atan2(2.6, 5.5);
  const reactRamp = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.28, reactRampLen), steelMat);
  reactRamp.position.set(10.5, 1.24, -29.05);
  reactRamp.rotation.x = reactRampAng;
  reactRamp.receiveShadow = true;
  levelGroup.add(reactRamp);
  floorZones.push({
    minX: 8.5,
    maxX: 12.5,
    minZ: -31.8,
    maxZ: -26.3,
    y: 0,
    rampAxis: 'z',
    yStart: 2.6,
    yEnd: 0,
  });

  // Reactor Control Consoles flanking the Blue Keycard
  const consoleGlowMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  [-2.5, 4.5].forEach((cx) => {
    addBox(1.8, 1.15, 0.8, cx, 3.18, -34.8, darkMetalMat, true);
    addBox(1.5, 0.45, 0.1, cx, 3.55, -34.35, consoleGlowMat, false, false);
  });

  // =========================================================================
  // 6. SOUTH FOUNDRY SECRETS (#3 CRACKED SUB-STATION & #4 DEMOLITION LOCKER)
  // =========================================================================
  // Inner dividing wall along z = 20.5 (x: -10.5..27.5)
  addBox(6.0, 6.0, 0.8, -7.6, 3.0, 20.5, brickMat, true);
  addBox(19.4, 6.0, 0.8, 8.3, 3.0, 20.5, brickMat, true);
  addBox(5.5, 6.0, 0.8, 24.75, 3.0, 20.5, brickMat, true);
  addBox(3.4, 2.4, 0.8, -3.0, 4.8, 20.5, brickMat, false); // Secret #4 lintel
  addBox(4.2, 2.4, 0.8, 20.0, 4.8, 20.5, brickMat, false); // Secret #3 lintel

  // Secret #4 — Demolition Locker ('push' at x = -3.0, z = 20.5)
  registerSecret(
    'alley_breaker',
    'Foundry Demolition Locker',
    'push',
    3.2,
    3.6,
    0.45,
    -3.0,
    1.8,
    20.5,
    secretPanelMat,
    '[E] Override Breaker Door to Demolition Locker',
    { minX: -7.2, maxX: 1.2, minY: -0.2, maxY: 4.0, minZ: 21.0, maxZ: 27.4 },
    9999,
  );
  addBox(0.7, 6.0, 7.0, -7.5, 3.0, 24.0, brickMat, true);
  addBox(0.7, 6.0, 7.0, 1.5, 3.0, 24.0, brickMat, true);
  addBox(9.2, 0.4, 7.2, -3.0, 5.2, 24.0, darkMetalMat, false, false);
  const sec4Light = new THREE.PointLight(0xef4444, 11, 11, 1.4);
  sec4Light.position.set(-3.0, 3.4, 24.2);
  levelGroup.add(sec4Light);

  // Secret #3 — Cracked Reactor Sub-Station ('cracked' at x = 20.0, z = 20.5)
  registerSecret(
    'cracked_substation',
    'Cracked High-Voltage Armory',
    'cracked',
    4.0,
    3.6,
    0.7,
    20.0,
    1.8,
    20.5,
    crackedWallMat,
    'Cracked Foundry Wall — Blast with Barrel / Explosive or Kick [F]',
    { minX: 15.6, maxX: 25.8, minY: -0.2, maxY: 4.0, minZ: 21.0, maxZ: 27.4 },
    65,
  );
  addBox(0.7, 6.0, 7.0, 15.2, 3.0, 24.0, brickMat, true);
  addBox(12.2, 0.4, 7.2, 21.4, 5.2, 24.0, darkMetalMat, false, false);
  const sec3Light = new THREE.PointLight(0xf97316, 12, 12, 1.4);
  sec3Light.position.set(20.5, 3.5, 24.2);
  levelGroup.add(sec3Light);

  // =========================================================================
  // 7. EAST LOCKED SECURITY DOOR (19.5, 1.9, -6.0) & NUKE EXIT CHAMBER
  // =========================================================================
  addBox(8.2, 7.0, 0.9, 23.6, 3.5, -15.0, reactorWallMat, true); // Chamber North wall
  addBox(8.2, 7.0, 0.9, 23.6, 3.5, 3.0, reactorWallMat, true); // Chamber South wall
  addBox(8.4, 0.5, 18.2, 23.6, 6.8, -6.0, darkMetalMat, false, false); // Chamber roof

  // Security Door Wall at x = 19.5 (open gap at z: -8.2..-3.8)
  addBox(0.9, 7.0, 6.8, 19.5, 3.5, -11.6, reactorWallMat, true);
  addBox(0.9, 7.0, 6.8, 19.5, 3.5, -0.4, reactorWallMat, true);
  addBox(0.9, 3.2, 4.4, 19.5, 5.4, -6.0, reactorWallMat, false);

  const doorMat = new THREE.MeshStandardMaterial({
    map: textures.securityDoorLocked,
    emissive: 0x1d4ed8,
    emissiveMap: textures.securityDoorLocked,
    emissiveIntensity: 0.72,
    roughness: 0.35,
    metalness: 0.55,
  });
  const doorMesh = addBox(0.45, 3.8, 4.4, 19.5, 1.9, -6.0, doorMat, false, true);
  const doorCollider: AABBCollider = {
    minX: 19.2,
    maxX: 19.8,
    minY: 0,
    maxY: 3.8,
    minZ: -8.2,
    maxZ: -3.8,
    tag: 'security_door',
  };
  colliders.push(doorCollider);

  const doorLight = new THREE.PointLight(0x3b82f6, 12, 12, 1.6);
  doorLight.position.set(17.8, 3.2, -6.0);
  levelGroup.add(doorLight);

  // NUKE Exit Switch Pedestal on far East wall (26.2, 1.4, -6.0)
  const nukeSwitchPos = new THREE.Vector3(26.2, 1.4, -6.0);
  addBox(0.8, 2.2, 1.6, 26.9, 1.1, -6.0, darkMetalMat, true);
  const nukeBtnMat = new THREE.MeshStandardMaterial({
    map: textures.nukeButton,
    emissive: 0xef4444,
    emissiveMap: textures.nukeButton,
    emissiveIntensity: 0.9,
    roughness: 0.3,
  });
  const nukeButtonMesh = addBox(0.22, 1.0, 1.0, 26.42, 1.45, -6.0, nukeBtnMat, false, false);
  const exitLight = new THREE.PointLight(0xff4422, 13, 14, 1.5);
  exitLight.position.set(24.8, 3.4, -6.0);
  levelGroup.add(exitLight);

  // =========================================================================
  // 8. DYNAMIC FLICKERING NEON METRO & BIO-PLANT SIGNS
  // =========================================================================
  neonLightMaps.mountBrokenNeonSign(levelGroup, {
    id: 'metro_e1l2',
    topText: 'METRO',
    bottomText: 'RED LIGHT E1L2',
    primaryHex: '#ff2e63',
    secondaryHex: '#38bdf8',
    worldPos: [-13.5, 4.6, 15.0],
    rotY: Math.PI / 2,
    width: 5.2,
    height: 2.1,
    streetPoolOffset: [3.2, 0],
    streetRadius: 15.0,
    brokenness: 0.72,
  });

  neonLightMaps.mountBrokenNeonSign(levelGroup, {
    id: 'bio_lab_04',
    topText: 'BIO-LAB',
    bottomText: 'SECTOR 04',
    primaryHex: '#34d399',
    secondaryHex: '#facc15',
    worldPos: [0.5, 4.6, -14.48],
    rotY: 0,
    width: 5.4,
    height: 2.1,
    streetPoolOffset: [0, 3.4],
    streetRadius: 14.5,
    brokenness: 0.76,
  });

  neonLightMaps.mountBrokenNeonSign(levelGroup, {
    id: 'high_voltage',
    topText: 'DANGER',
    bottomText: 'HIGH VOLTAGE',
    primaryHex: '#f59e0b',
    secondaryHex: '#ef4444',
    worldPos: [18.95, 4.6, -6.0],
    rotY: -Math.PI / 2,
    width: 4.4,
    height: 1.9,
    streetPoolOffset: [-3.4, 0],
    streetRadius: 13.5,
    brokenness: 0.85,
  });

  neonLightMaps.mountBrokenNeonSign(levelGroup, {
    id: 'red_light_alley',
    topText: 'TOXIC',
    bottomText: 'KEEP OUT',
    primaryHex: '#a855f7',
    secondaryHex: '#84cc16',
    worldPos: [5.5, 3.9, 20.02],
    rotY: Math.PI,
    width: 4.8,
    height: 1.9,
    streetPoolOffset: [0, -3.2],
    streetRadius: 13.5,
    brokenness: 0.82,
  });

  neonLightMaps.forceInitialRender();

  // =========================================================================
  // 9. INDUSTRIAL PROPS, CRATES, VENT FANS & DISTANT NIGHT SKYLINE
  // =========================================================================
  // Destructible Cover Crates in Concourse & East Yard (clear of ramps & door lanes)
  const crateSpecs: Array<[number, number, number, number, number, number]> = [
    [-12.0, 0.7, -2.5, 1.4, 1.4, 1.4],
    [-12.0, 0.7, 0.2, 1.2, 1.4, 1.2],
    [15.8, 0.75, 11.5, 1.5, 1.5, 1.5],
    [17.5, 0.75, 11.5, 1.4, 1.5, 1.4],
    [19.2, 0.7, 11.5, 1.4, 1.4, 1.4],
    [15.5, 0.7, -11.5, 1.4, 1.4, 1.4],
    [-8.5, 0.7, -20.5, 1.4, 1.4, 1.4],
    // Bio-Reactor Boss Arena destructible cover pillars
    [-6.5, 0.9, -24.5, 1.8, 1.8, 1.8],
    [6.5, 0.9, -24.5, 1.8, 1.8, 1.8],
    [-6.5, 0.9, -29.5, 1.8, 1.8, 1.8],
    [4.8, 0.9, -29.5, 1.8, 1.8, 1.8],
  ];
  crateSpecs.forEach(([cx, cy, cz, cw, ch, cd], idx) => {
    const id = `l2_crate_${idx}`;
    const mesh = addBox(cw, ch, cd, cx, cy, cz, crateMat, true, true, `destructible:${id}`);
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

  // Curved Gooseneck Sodium Streetlamps along Concourse & Platform (shootable bulbs!)
  [
    { x: -26.2, y: 2.0, z: 9.2, rotY: 0, dir: 1 as const },
    { x: -26.2, y: 2.0, z: 21.0, rotY: 0, dir: 1 as const },
    { x: 17.8, y: 0, z: 14.5, rotY: 0, dir: -1 as const },
    { x: -9.5, y: 0, z: 18.0, rotY: 0, dir: 1 as const },
  ].forEach((s, idx) => {
    const lamp = createGooseneckLampModel(s.dir);
    lamp.position.set(s.x, s.y, s.z);
    lamp.rotation.y = s.rotY;
    levelGroup.add(lamp);
    const globeX = s.x + s.dir * 1.28;
    const globeY = s.y + 5.66;
    const channelId = `l2_streetlamp_${idx}`;
    const globeMat = lamp.userData.globeMat as THREE.MeshBasicMaterial | undefined;
    neonLightMaps.registerExistingSign({
      id: channelId,
      worldX: globeX,
      worldZ: s.z,
      streetRadius: 9.0,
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
          minZ: s.z - 0.55,
          maxZ: s.z + 0.55,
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

  // Emergency Fire/Coolant Hydrant on Metro Concourse (shootable water fountain!)
  const l2Hydrant = createFireHydrantModel();
  l2Hydrant.position.set(-13.2, 0, 5.2);
  levelGroup.add(l2Hydrant);
  destructibles.push(
    createDestructibleProp({
      id: 'l2_hydrant_0',
      kind: 'hydrant',
      bounds: {
        minX: -13.6,
        maxX: -12.8,
        minY: 0,
        maxY: 1.05,
        minZ: 4.8,
        maxZ: 5.6,
        tag: 'destructible:l2_hydrant_0',
      },
      hp: 18,
      meshes: [],
      hideMeshesOnDestroy: false,
    }),
  );

  // Industrial Coolant Tanks & Vent Ducts on perimeter ledges
  const tank1 = createWaterTowerModel();
  tank1.position.set(24.5, 0, 14.5);
  levelGroup.add(tank1);
  colliders.push({ minX: 23.0, maxX: 26.0, minY: 0, maxY: 6.0, minZ: 13.0, maxZ: 16.0 });

  const duct1 = createRooftopVentPipeModel();
  duct1.position.set(-14.5, 0, -13.0);
  levelGroup.add(duct1);

  // Rotating Industrial Exhaust Fan above Reactor Hall
  const fanGroup = new THREE.Group();
  fanGroup.position.set(1.0, 7.2, -20.5);
  for (let b = 0; b < 4; b++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.08, 4.2), steelMat);
    blade.rotation.y = (b / 4) * Math.PI;
    fanGroup.add(blade);
  }
  levelGroup.add(fanGroup);
  rotatingFans.push(fanGroup);

  // Interactive Props in Red Light Metro (Cola, Light Switch, Mirror, Camera Terminal, Water Tap)
  // 1. Atomic Cola Machine on SW Subway Boarding Platform
  addBox(0.65, 2.0, 0.95, -27.05, 3.0, 14.5, new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.35, metalness: 0.4 }), true);
  const l2ColaGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.7, 1.15),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
  );
  l2ColaGlow.rotation.y = Math.PI / 2;
  l2ColaGlow.position.set(-26.71, 3.22, 14.5);
  levelGroup.add(l2ColaGlow);
  interactiveProps.push(
    createColaMachineProp({
      id: 'l2_cola',
      pos: new THREE.Vector3(-26.7, 3.0, 14.5),
      prompt: '[E] Buy Atomic Cola (+5 HP)',
      indicatorMesh: l2ColaGlow,
    }),
  );

  // 2. Subway Platform Canopy Light Switch + Dynamic Metro LightMap Link
  const l2LightLed = new THREE.Mesh(
    new THREE.BoxGeometry(0.06, 0.14, 0.1),
    new THREE.MeshBasicMaterial({ color: 0x4ade80 }),
  );
  l2LightLed.position.set(-15.58, 3.35, 15.0);
  levelGroup.add(l2LightLed);
  interactiveProps.push(
    createLightSwitchProp({
      id: 'l2_light_switch',
      pos: new THREE.Vector3(-15.55, 3.35, 15.0),
      prompt: '[E] Toggle Platform Lights',
      targetLight: platLight,
      baseIntensity: 14,
      indicatorMesh: l2LightLed,
      onToggleLightMap: (enabled, lightMaps) => {
        lightMaps.setChannelEnabled('metro_e1l2', enabled);
        lightMaps.setStreetAmbientScale(enabled ? 1.0 : 0.42);
        lightMaps.setBrickAmbientScale(enabled ? 1.0 : 0.48);
      },
    }),
  );

  // 3. Bio-Reactor West Wall Mirror
  const l2MirrorFrame = addBox(0.08, 1.4, 1.65, -11.5, 1.75, -17.2, steelMat, false, false);
  const l2MirrorGlass = new THREE.Mesh(
    new THREE.PlaneGeometry(1.45, 1.18),
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.95, roughness: 0.08, emissive: 0x1e293b, emissiveIntensity: 0.45 }),
  );
  l2MirrorGlass.rotation.y = Math.PI / 2;
  l2MirrorGlass.position.set(-11.44, 1.75, -17.2);
  levelGroup.add(l2MirrorFrame, l2MirrorGlass);
  interactiveProps.push(
    createMirrorProp({
      id: 'l2_mirror',
      pos: new THREE.Vector3(-11.4, 1.6, -17.2),
      prompt: '[E] Check Mirror',
    }),
  );

  // 4. Bio-Reactor Control Mezzanine Surveillance Console (marks hostiles on Automap)
  const l2CamScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.8, 0.36),
    new THREE.MeshBasicMaterial({ color: 0x22c55e }),
  );
  l2CamScreen.position.set(-2.5, 3.55, -34.28);
  levelGroup.add(l2CamScreen);
  interactiveProps.push(
    createCameraTerminalProp({
      id: 'l2_camera',
      pos: new THREE.Vector3(-2.5, 3.6, -34.4),
      prompt: '[E] Scan Hostiles via Reactor Console',
      indicatorMesh: l2CamScreen,
    }),
  );

  // 5. Subway Platform Water Tap mounted on Boarding Canopy Pillar
  addBox(0.32, 0.35, 0.38, -15.25, 2.95, 9.5, steelMat, false, false);
  interactiveProps.push(
    createWaterSourceProp({
      id: 'l2_water_tap',
      pos: new THREE.Vector3(-15.2, 2.95, 9.5),
      prompt: '[E] Drink from Water Tap (+2 HP)',
      emptyPrompt: 'Water Tap Dry',
      emptyToast: 'Water pipes ran dry!',
    }),
  );

  // Distant Night Skyline Silhouette beyond Metro Foundry Walls
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0x34d399 });
  for (let i = 0; i < 24; i++) {
    const angle = (i / 24) * Math.PI * 2 + 0.2;
    const dist = 48 + (i % 3) * 14;
    const bw = 9 + (i % 4) * 3.2;
    const bd = 9 + ((i + 1) % 3) * 3.5;
    const bh = 20 + ((i * 5) % 28);
    const bx = Math.cos(angle) * dist;
    const bz = Math.sin(angle) * dist;
    const tower = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), skyscraperMat);
    tower.position.set(bx, bh / 2 - 0.1, bz);
    levelGroup.add(tower);
    if (bh > 32) {
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 5.5, 8), darkMetalMat);
      spire.position.set(bx, bh + 2.7, bz);
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 8), beaconMat);
      dot.position.set(bx, bh + 5.6, bz);
      levelGroup.add(spire, dot);
    }
  }

  // =========================================================================
  // 10. BARRELS, TOXIC WASTE HAZARDS & PICKUPS (VERIFIED CLEAR OF COLLIDERS)
  // =========================================================================
  const barrelSpawns = [
    { x: -16.0, y: 2.0, z: 17.0 },
    { x: -11.5, y: 0, z: 8.5 },
    { x: -6.5, y: 0, z: 0.5 },
    { x: 10.5, y: 0, z: 1.5 },
    { x: -1.5, y: 2.4, z: -5.0 },
    { x: -4.8, y: 0, z: -18.5 },
    { x: 6.2, y: 0, z: -18.5 },
    { x: -9.5, y: 0, z: -27.0 },
    { x: 6.8, y: 0, z: -27.2 },
    { x: 16.5, y: 0, z: -2.0 },
    // Hint barrel outside Cracked High-Voltage Armory (Secret #3)!
    { x: 20.0, y: 0, z: 18.8 },
  ];

  const hazardSpawns: HazardSpawnDef[] = [
    // Flanking Bio-Sludge Trench pools clear of the clean Drainage Canal!
    { kind: 'toxic_waste', x: -8.6, y: 0, z: 0.4, radius: 2.1 },
    { kind: 'toxic_waste', x: 12.2, y: 0, z: 0.4, radius: 2.0 },
    { kind: 'toxic_waste', x: 1.5, y: 0, z: -10.5, radius: 2.15 },
    { kind: 'toxic_waste', x: 1.5, y: 0, z: 12.2, radius: 2.05 },
    // Exit Chamber coolant spill in North corner (away from NUKE switch at z = -6.0)
    { kind: 'toxic_waste', x: 23.2, y: 0, z: -11.8, radius: 1.75 },
  ];

  const pickupSpawns: Array<{ type: PickupType; x: number; y: number; z: number }> = [
    // Platform, North Depot Curb & Concourse
    { type: 'shells', x: -17.0, y: 2.0, z: 9.0 },
    { type: 'armor', x: -24.5, y: 2.0, z: 12.0 },
    { type: 'shells', x: -23.5, y: 0.45, z: -18.2 },
    { type: 'medkit', x: -23.5, y: 0.45, z: -24.0 },
    { type: 'chaingun_ammo', x: 2.0, y: 2.4, z: 6.0 },
    { type: 'rockets', x: 16.5, y: 0, z: 7.5 },
    { type: 'medkit', x: 12.2, y: 0, z: -10.5 },
    { type: 'atomic', x: -8.5, y: 2.6, z: -33.8 },
    { type: 'rockets', x: 7.5, y: 2.6, z: -33.8 },

    // Bio-Reactor Boss Arena sustain & heavy ammo pickups
    { type: 'medkit', x: -10.2, y: 0, z: -29.5 },
    { type: 'armor', x: 12.2, y: 2.6, z: -33.8 },
    { type: 'devastator_ammo', x: -10.2, y: 0, z: -22.5 },
    { type: 'rockets', x: 7.2, y: 0, z: -22.0 },

    // OBJECTIVE: Blue Access Keycard on North Reactor Control Mezzanine!
    { type: 'blue_key', x: 1.0, y: 2.6, z: -33.8 },

    // SECRET #1 STASH — Subway Conductor Cache (inside North Depot West Secret!)
    { type: 'rockets', x: -26.0, y: 0.45, z: -20.8 },
    { type: 'atomic', x: -26.2, y: 0.45, z: -19.0 },
    { type: 'armor', x: -25.6, y: 0.45, z: -22.6 },
    { type: 'chaingun_ammo', x: -26.5, y: 0.45, z: -22.2 },

    // SECRET #2 STASH — Reactor Cryo Coolant Duct (Collectible Weapon: Freezethrower!)
    { type: 'weapon_freezer', x: -14.0, y: 0, z: -20.5 },
    { type: 'freezer_ammo', x: -14.0, y: 0, z: -18.4 },
    { type: 'armor', x: -14.0, y: 0, z: -22.6 },

    // SECRET #3 STASH — Cracked High-Voltage Armory (Collectible Weapon: Dual Devastator!)
    { type: 'weapon_devastator', x: 20.5, y: 0, z: 24.5 },
    { type: 'devastator_ammo', x: 18.2, y: 0, z: 23.5 },
    { type: 'atomic', x: 22.8, y: 0, z: 23.5 },

    // SECRET #4 STASH — Foundry Demolition Locker (Collectible Weapon: Pipe Bombs!)
    { type: 'weapon_pipebomb', x: -3.0, y: 0, z: 24.5 },
    { type: 'pipebomb_ammo', x: -5.0, y: 0, z: 23.4 },
    { type: 'medkit', x: -1.0, y: 0, z: 23.4 },
    { type: 'armor', x: -3.0, y: 0, z: 26.0 },

    // Sprint 3A Special Weapons in Level 2
    { type: 'weapon_shrinker', x: 20.0, y: 0, z: -20.5 },
    { type: 'shrinker_ammo', x: 18.5, y: 0, z: -19.5 },
    { type: 'weapon_tripbomb', x: -14.0, y: 0, z: 23.5 },
    { type: 'tripbomb_ammo', x: -15.5, y: 0, z: 23.5 },

    // Sprint 3B Inventory Items in Level 2
    { type: 'item_jetpack', x: -21.0, y: 2.0, z: 10.5 },
    { type: 'item_nightvision', x: -5.5, y: 0, z: -10.5 },
    { type: 'item_holo', x: 11.5, y: 0, z: 9.0 },
    { type: 'item_medkit', x: -2.0, y: 2.4, z: 6.0 },

    // Sprint 4B Scuba Gear & Flooded Subway Sump Underwater Secret #5 Loot
    { type: 'item_scuba', x: -6.2, y: 0, z: 3.4 },
    { type: 'atomic', x: 11.8, y: -2.8, z: 0.4 },
    { type: 'armor', x: 10.6, y: -2.8, z: -0.6 },
    { type: 'devastator_ammo', x: 10.6, y: -2.8, z: 1.4 },
    { type: 'rockets', x: 2.0, y: -2.8, z: 0.5 },
  ];

  return {
    levelGroup,
    colliders,
    floorZones,
    doorMesh,
    doorCollider,
    doorLight,
    doorPos: { x: 19.5, z: -6.0, baseY: 1.9 },
    bounds: { minX: -27.0, maxX: 27.0, minZ: -35.8, maxZ: 27.0 },
    nukeSwitchPos,
    nukeButtonMesh,
    rotatingFans,
    marqueeLight: reactorLight,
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
    playerSpawn: { x: -22.5, y: 2.0, z: 18.0, yaw: -Math.PI * 0.68 },
    objectiveNeedKey: 'LOCATE BLUE ACCESS CARD IN BIO-REACTOR CONTROL',
    objectiveNeedDoor: 'UNLOCK EAST REACTOR SECURITY DOOR',
    objectiveNeedNuke: 'SMASH THE NUKE SWITCH IN EXIT CHAMBER',
    doorLockToast: 'Needs the Blue Keycard from the Bio-Reactor Control Mezzanine!',
    doorPromptLocked: 'Locked — Find Blue Keycard in Bio-Reactor Control',
    titleCamOrbit: { centerX: 0.5, centerZ: -2.5, radiusX: 14.5, radiusZ: 12.5, baseY: 6.2 },
    titleCamTarget: { x: 1.0, y: 2.2, z: -14.5 },
    dispose: () => disposeLevelResources(levelGroup, neonLightMaps, textures),
  };
}
