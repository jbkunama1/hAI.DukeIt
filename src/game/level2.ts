import * as THREE from 'three';
import { AABBCollider, FloorZone, PickupType } from './types';
import { ProceduralTextureSet } from './textures';
import {
  createGooseneckLampModel,
  createRooftopVentPipeModel,
  createWaterTowerModel,
} from './models';
import { DynamicNeonLightMapSystem } from './dynamicLightmap';
import { HazardSpawnDef } from './hazardZones';
import {
  disposeLevelResources,
  InteractivePropEntity,
  LevelData,
  SecretPanelEntity,
  SecretUnlockMode,
} from './level';

export function buildMetroBioLevel(textures: ProceduralTextureSet): LevelData {
  const levelGroup = new THREE.Group();
  const colliders: AABBCollider[] = [];
  const floorZones: FloorZone[] = [];
  const rotatingFans: THREE.Object3D[] = [];
  const policeLights: THREE.PointLight[] = [];
  const secrets: SecretPanelEntity[] = [];
  const interactiveProps: InteractivePropEntity[] = [];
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
  // 1. BASE CONCOURSE FLOOR (76x76 aligned to DynamicNeonLightMapSystem)
  // =========================================================================
  const groundGeo = new THREE.PlaneGeometry(76, 76);
  groundGeo.setAttribute('uv1', groundGeo.attributes.uv);
  const ground = new THREE.Mesh(groundGeo, floorMat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  levelGroup.add(ground);

  // Outer Retaining Walls (x: -28..28, z: -28..28)
  addBox(1.0, 8.0, 57, -28.0, 4.0, 0, brickMat, true);
  addBox(1.0, 8.0, 57, 28.0, 4.0, 0, brickMat, true);
  addBox(57, 8.0, 1.0, 0, 4.0, -28.0, brickMat, true);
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
  // 3. PARKED 90s ARMORED METRO SUBWAY CAR (West Track, x: -22.6..-17.4, z: -13.5..1.5)
  // =========================================================================
  // Recessed steel rails extending into North tunnel
  addBox(0.18, 0.12, 22.0, -21.2, 0.06, -4.5, steelMat, false);
  addBox(0.18, 0.12, 22.0, -18.8, 0.06, -4.5, steelMat, false);
  for (let rz = -14.5; rz <= 5.5; rz += 1.4) {
    addBox(3.4, 0.06, 0.25, -20.0, 0.03, rz, darkMetalMat, false);
  }

  // Subway car floor deck (y = 0.45 <= 0.65 step clearance so player walks right in!)
  addBox(5.2, 0.45, 15.0, -20.0, 0.225, -6.0, steelMat, true);
  floorZones.push({ minX: -22.6, maxX: -17.4, minZ: -13.5, maxZ: 1.5, y: 0.45 });

  // Subway car shell walls (East wall open at z: -7.5..-2.5 for boarding; West hull has low crawl-hatch at z = -6.0!)
  addBox(0.35, 2.9, 6.4, -22.42, 1.9, -10.3, subwayRedMat, true); // West hull (North)
  addBox(0.35, 2.9, 6.4, -22.42, 1.9, -1.7, subwayRedMat, true); // West hull (South)
  addBox(0.35, 1.57, 2.2, -22.42, 2.565, -6.0, subwayRedMat, true, true, 'crawl_lintel'); // West crawl-hatch lintel
  addBox(1.4, 0.2, 2.2, -22.42, 1.88, -6.0, steelMat, true, true, 'crawl_lintel'); // Hatch ceiling (minY=1.78: block stand, pass crouch)
  addBox(1.4, 1.35, 0.14, -22.42, 1.12, -7.05, darkMetalMat, false);
  addBox(1.4, 1.35, 0.14, -22.42, 1.12, -4.95, darkMetalMat, false);
  addBox(0.14, 0.1, 2.2, -23.1, 1.78, -6.0, hazardStripeMat, false, false);
  addBox(0.14, 0.1, 2.2, -21.74, 1.78, -6.0, hazardStripeMat, false, false);
  const trainHatchLight = new THREE.PointLight(0xf59e0b, 4.5, 6.5, 1.6);
  trainHatchLight.position.set(-22.42, 1.56, -6.0);
  levelGroup.add(trainHatchLight);
  addBox(5.2, 2.9, 0.35, -20.0, 1.9, -13.32, subwayRedMat, true); // North bulkhead
  addBox(5.2, 2.9, 0.35, -20.0, 1.9, 1.32, subwayRedMat, true); // South bulkhead
  addBox(0.35, 2.9, 4.0, -17.58, 1.9, -0.5, subwayRedMat, true); // East-South panel
  addBox(0.35, 2.9, 6.0, -17.58, 1.9, -10.5, subwayRedMat, true); // East-North panel
  addBox(0.35, 0.75, 5.0, -17.58, 2.98, -5.0, subwayRedMat, false); // Doorway lintel
  addBox(5.4, 0.35, 15.2, -20.0, 3.52, -6.0, darkMetalMat, true); // Walkable train roof (jetpack)
  floorZones.push({ minX: -22.7, maxX: -17.3, minZ: -13.6, maxZ: 1.6, y: 3.7 });

  // Glowing subway interior strip lights & seats
  const trainLight = new THREE.PointLight(0x38bdf8, 12, 16, 1.4);
  trainLight.position.set(-20.0, 3.0, -6.0);
  levelGroup.add(trainLight);
  const stripMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe });
  addBox(0.35, 0.08, 11.0, -20.0, 3.3, -6.0, stripMat, false, false);
  // Subway side benches
  addBox(0.65, 0.45, 5.0, -21.85, 0.68, -10.0, hazardStripeMat, false);
  addBox(0.65, 0.45, 5.0, -21.85, 0.68, -2.0, hazardStripeMat, false);

  // SECRET #1 — Subway Conductor Cache ('push' panel at North tunnel wall z = -15.5)
  addBox(5.5, 7.0, 0.8, -24.75, 3.5, -15.5, brickMat, true);
  addBox(3.5, 7.0, 0.8, -17.25, 3.5, -15.5, brickMat, true);
  addBox(3.0, 3.4, 0.8, -20.5, 5.3, -15.5, brickMat, false);
  registerSecret(
    'subway_cab',
    'Subway Conductor Cache',
    'push',
    3.0,
    3.6,
    0.45,
    -20.5,
    1.8,
    -15.5,
    secretPanelMat,
    '[E] Open Subway Conductor Maintenance Hatch',
    { minX: -25.0, maxX: -16.0, minY: -0.2, maxY: 4.2, minZ: -24.0, maxZ: -16.0 },
    9999,
  );
  // Secret #1 Enclosed Room (x: -25..-16, z: -24.5..-15.5)
  addBox(0.7, 7.0, 9.0, -25.2, 3.5, -20.0, brickMat, true);
  addBox(0.7, 7.0, 9.0, -15.9, 3.5, -20.0, brickMat, true);
  addBox(9.8, 7.0, 0.7, -20.5, 3.5, -24.5, brickMat, true);
  addBox(9.8, 0.4, 9.2, -20.5, 5.2, -20.0, darkMetalMat, false, false);
  const sec1Light = new THREE.PointLight(0xf59e0b, 12, 12, 1.4);
  sec1Light.position.set(-20.5, 3.6, -20.0);
  levelGroup.add(sec1Light);

  // =========================================================================
  // 4. CENTRAL TOXIC CANAL & ELEVATED STEEL CATWALKS (y = 2.4, walk under & over!)
  // =========================================================================
  // Decorative trench retaining curbs framing the central bio-sludge zone (low 0.16m, walkable)
  addBox(0.45, 0.16, 22.0, -5.8, 0.08, 0.5, hazardStripeMat, false);
  addBox(0.45, 0.16, 22.0, 9.8, 0.08, 0.5, hazardStripeMat, false);

  const buildCatwalkBridge = (cz: number) => {
    // Elevated bridge deck (minY = 2.1, maxY = 2.4 -> walk safely underneath at y=0 OR on top at y=2.4!)
    addBox(17.6, 0.3, 3.0, 2.0, 2.25, cz, steelMat, true);
    floorZones.push({ minX: -6.8, maxX: 10.8, minZ: cz - 1.5, maxZ: cz + 1.5, y: 2.4 });
    // Safety side guard rails on catwalk edges (only block at catwalk height!)
    addBox(17.4, 0.75, 0.16, 2.0, 2.78, cz - 1.42, hazardStripeMat, true);
    addBox(17.4, 0.75, 0.16, 2.0, 2.78, cz + 1.42, hazardStripeMat, true);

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
  addBox(9.0, 7.0, 0.9, 15.0, 3.5, -15.0, reactorWallMat, true);

  // East Reactor Room Wall (x = 14.0, z: -27.5..-15.0)
  addBox(0.9, 7.0, 12.5, 14.0, 3.5, -21.25, reactorWallMat, true);

  // West Reactor Room Wall (x = -12.0, z: -27.5..-15.0) split for SECRET #2 (Cryo Vent!)
  addBox(0.9, 7.0, 4.0, -12.0, 3.5, -17.0, reactorWallMat, true);
  addBox(0.9, 7.0, 5.5, -12.0, 3.5, -24.75, reactorWallMat, true);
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

  // Elevated Reactor Control Mezzanine (y = 2.6, x: -11.5..13.5, z: -27.5..-23.5)
  addBox(25.0, 0.35, 4.0, 1.0, 2.425, -25.5, concreteMat, true);
  floorZones.push({ minX: -11.5, maxX: 13.5, minZ: -27.5, maxZ: -23.5, y: 2.6 });
  addBox(14.0, 0.85, 0.2, -1.5, 3.02, -23.6, hazardStripeMat, true); // Guard rail leaving East ramp clear!

  // East Reactor Control Ramp (x: 8.5..12.5, z: -23.5..-18.0)
  const reactRampLen = Math.hypot(5.5, 2.6);
  const reactRampAng = Math.atan2(2.6, 5.5);
  const reactRamp = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.28, reactRampLen), steelMat);
  reactRamp.position.set(10.5, 1.24, -20.75);
  reactRamp.rotation.x = reactRampAng;
  reactRamp.receiveShadow = true;
  levelGroup.add(reactRamp);
  floorZones.push({
    minX: 8.5,
    maxX: 12.5,
    minZ: -23.5,
    maxZ: -18.0,
    y: 0,
    rampAxis: 'z',
    yStart: 2.6,
    yEnd: 0,
  });

  // Reactor Control Consoles flanking the Blue Keycard
  const consoleGlowMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  [-2.5, 4.5].forEach((cx) => {
    addBox(1.8, 1.15, 0.8, cx, 3.18, -26.5, darkMetalMat, true);
    addBox(1.5, 0.45, 0.1, cx, 3.55, -26.05, consoleGlowMat, false, false);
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
  // Cover crates in Concourse & East Yard (clear of ramps & door lanes)
  const crateSpecs: Array<[number, number, number, number, number, number]> = [
    [-12.0, 0.7, -2.5, 1.4, 1.4, 1.4],
    [-12.0, 0.7, 0.2, 1.2, 1.4, 1.2],
    [15.8, 0.75, 11.5, 1.5, 1.5, 1.5],
    [17.5, 0.75, 11.5, 1.4, 1.5, 1.4],
    [16.6, 2.2, 11.5, 1.4, 1.4, 1.4], // stacked top crate
    [15.5, 0.7, -11.5, 1.4, 1.4, 1.4],
    [-8.5, 0.7, -20.5, 1.4, 1.4, 1.4],
  ];
  crateSpecs.forEach(([cx, cy, cz, cw, ch, cd]) => {
    addBox(cw, ch, cd, cx, cy, cz, crateMat, true);
  });

  // Curved Gooseneck Sodium Streetlamps along Concourse & Platform
  [
    { x: -26.2, y: 2.0, z: 9.2, rotY: 0, dir: 1 as const },
    { x: -26.2, y: 2.0, z: 21.0, rotY: 0, dir: 1 as const },
    { x: 17.8, y: 0, z: 14.5, rotY: 0, dir: -1 as const },
    { x: -9.5, y: 0, z: 18.0, rotY: 0, dir: 1 as const },
  ].forEach((s) => {
    const lamp = createGooseneckLampModel(s.dir);
    lamp.position.set(s.x, s.y, s.z);
    lamp.rotation.y = s.rotY;
    levelGroup.add(lamp);
  });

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
  interactiveProps.push({
    id: 'l2_cola',
    kind: 'cola',
    pos: new THREE.Vector3(-26.7, 3.0, 14.5),
    prompt: '[E] Buy Atomic Cola (+5 HP)',
    usesLeft: 3,
    maxUses: 3,
    toggleState: false,
    indicatorMesh: l2ColaGlow,
  });

  // 2. Subway Platform Canopy Light Switch
  const l2LightLed = new THREE.Mesh(
    new THREE.BoxGeometry(0.06, 0.14, 0.1),
    new THREE.MeshBasicMaterial({ color: 0x4ade80 }),
  );
  l2LightLed.position.set(-15.58, 3.35, 15.0);
  levelGroup.add(l2LightLed);
  interactiveProps.push({
    id: 'l2_light_switch',
    kind: 'light',
    pos: new THREE.Vector3(-15.55, 3.35, 15.0),
    prompt: '[E] Toggle Platform Lights',
    usesLeft: 999,
    maxUses: 999,
    toggleState: true,
    targetLight: platLight,
    baseIntensity: 14,
    indicatorMesh: l2LightLed,
  });

  // 3. Bio-Reactor West Wall Mirror
  const l2MirrorFrame = addBox(0.08, 1.4, 1.65, -11.5, 1.75, -17.2, steelMat, false, false);
  const l2MirrorGlass = new THREE.Mesh(
    new THREE.PlaneGeometry(1.45, 1.18),
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.95, roughness: 0.08, emissive: 0x1e293b, emissiveIntensity: 0.45 }),
  );
  l2MirrorGlass.rotation.y = Math.PI / 2;
  l2MirrorGlass.position.set(-11.44, 1.75, -17.2);
  levelGroup.add(l2MirrorFrame, l2MirrorGlass);
  interactiveProps.push({
    id: 'l2_mirror',
    kind: 'mirror',
    pos: new THREE.Vector3(-11.4, 1.6, -17.2),
    prompt: '[E] Check Mirror',
    usesLeft: 999,
    maxUses: 999,
    toggleState: false,
  });

  // 4. Bio-Reactor Control Mezzanine Surveillance Console
  interactiveProps.push({
    id: 'l2_camera',
    kind: 'camera',
    pos: new THREE.Vector3(-2.5, 3.6, -26.1),
    prompt: '[E] Access Reactor Security Feed',
    usesLeft: 999,
    maxUses: 999,
    toggleState: false,
  });

  // 5. Concourse Water Tap mounted on North Platform Wall
  addBox(0.45, 0.35, 0.28, -19.5, 1.15, 5.86, steelMat, false, false);
  interactiveProps.push({
    id: 'l2_water_tap',
    kind: 'water',
    pos: new THREE.Vector3(-19.5, 1.15, 5.8),
    prompt: '[E] Drink from Water Tap (+2 HP)',
    usesLeft: 3,
    maxUses: 3,
    toggleState: false,
  });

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
    { x: 16.5, y: 0, z: -2.0 },
    // Hint barrel outside Cracked High-Voltage Armory (Secret #3)!
    { x: 20.0, y: 0, z: 18.8 },
  ];

  const hazardSpawns: HazardSpawnDef[] = [
    // Central Bio-Sludge Trench pools (safely bypassed via y = 2.4 Catwalk Bridges!)
    { kind: 'toxic_waste', x: -1.8, y: 0, z: 0.5, radius: 2.45 },
    { kind: 'toxic_waste', x: 4.8, y: 0, z: 0.2, radius: 2.35 },
    { kind: 'toxic_waste', x: 1.5, y: 0, z: -10.5, radius: 2.15 },
    { kind: 'toxic_waste', x: 1.5, y: 0, z: 11.2, radius: 2.05 },
    // Exit Chamber coolant spill in North corner (away from NUKE switch at z = -6.0)
    { kind: 'toxic_waste', x: 23.2, y: 0, z: -11.8, radius: 1.75 },
  ];

  const pickupSpawns: Array<{ type: PickupType; x: number; y: number; z: number }> = [
    // Platform & Concourse
    { type: 'shells', x: -17.0, y: 2.0, z: 9.0 },
    { type: 'armor', x: -24.5, y: 2.0, z: 12.0 },
    { type: 'shells', x: -19.8, y: 0.45, z: -1.5 },
    { type: 'medkit', x: -20.4, y: 0.45, z: -11.2 },
    { type: 'chaingun_ammo', x: 2.0, y: 2.4, z: 6.0 },
    { type: 'rockets', x: 16.5, y: 0, z: 7.5 },
    { type: 'medkit', x: 12.2, y: 0, z: -10.5 },
    { type: 'atomic', x: -8.5, y: 2.6, z: -25.5 },
    { type: 'rockets', x: 7.5, y: 2.6, z: -25.5 },

    // OBJECTIVE: Blue Access Keycard on North Reactor Control Mezzanine!
    { type: 'blue_key', x: 1.0, y: 2.6, z: -25.5 },

    // SECRET #1 STASH — Subway Conductor Cache
    { type: 'rockets', x: -20.5, y: 0, z: -20.0 },
    { type: 'atomic', x: -22.4, y: 0, z: -19.2 },
    { type: 'armor', x: -18.6, y: 0, z: -19.2 },
    { type: 'chaingun_ammo', x: -20.5, y: 0, z: -21.8 },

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
  ];

  return {
    levelGroup,
    colliders,
    floorZones,
    doorMesh,
    doorCollider,
    doorLight,
    doorPos: { x: 19.5, z: -6.0, baseY: 1.9 },
    bounds: { minX: -27.0, maxX: 27.0, minZ: -27.0, maxZ: 27.0 },
    nukeSwitchPos,
    nukeButtonMesh,
    rotatingFans,
    marqueeLight: reactorLight,
    policeLights,
    neonLightMaps,
    secrets,
    interactiveProps,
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
