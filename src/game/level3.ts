import * as THREE from 'three';
import { AABBCollider, FloorZone, PickupType } from './types';
import { ProceduralTextureSet } from './textures';
import { DynamicNeonLightMapSystem } from './dynamicLightmap';
import { HazardSpawnDef } from './hazardZones';
import {
  createCinemaTicketBoothModel,
  createGooseneckLampModel,
  createPalmTreeModel,
  createPoliceCruiserModel,
} from './models';
import {
  disposeLevelResources,
  KeyDoorEntity,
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
  openSecretPanel,
} from './interactables';
import type { MovingPlatformEntity } from './platforms';
import type { WaterZoneDef } from './waterZones';

function drawScoreboardCanvas(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  state: 'locked' | 'breached' | 'victory',
): void {
  ctx.fillStyle = '#090d16';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = state === 'locked' ? '#ef4444' : '#22c55e';
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, w - 20, h - 20);

  ctx.fillStyle = 'rgba(255,255,255,0.04)';
  for (let y = 16; y < h - 16; y += 6) {
    ctx.fillRect(16, y, w - 32, 2);
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 26px "Courier New", monospace';
  ctx.fillStyle = '#facc15';
  ctx.fillText('L.A. MEMORIAL STADIUM · CHAMPIONSHIP', w * 0.5, 44);

  ctx.font = '900 54px "Arial Black", Impact, sans-serif';
  if (state === 'locked') {
    ctx.fillStyle = '#ef4444';
    ctx.fillText('ALIENS 99  :  DUKE 00', w * 0.5, 118);
    ctx.font = 'bold 24px "Courier New", monospace';
    ctx.fillStyle = '#fca5a5';
    ctx.fillText('SCOREBOARD SHIELD ACTIVE · DEFEAT OVERLORD', w * 0.5, 188);
  } else if (state === 'breached') {
    ctx.fillStyle = '#38bdf8';
    ctx.fillText('DUKE 500  :  ALIENS 00', w * 0.5, 118);
    ctx.font = 'bold 24px "Courier New", monospace';
    ctx.fillStyle = '#fde047';
    ctx.fillText('POWER CORE SHATTERED · FINISH THE OVERLORD!', w * 0.5, 188);
  } else {
    ctx.fillStyle = '#4ade80';
    ctx.fillText('DUKE 999  :  ALIENS 00', w * 0.5, 118);
    ctx.font = 'bold 26px "Courier New", monospace';
    ctx.fillStyle = '#bbf7d0';
    ctx.fillText('CHAMPION CROWNED · NUKE EXIT OPEN!', w * 0.5, 188);
  }
}

export function buildStadiumLevel(textures: ProceduralTextureSet): LevelData {
  const levelGroup = new THREE.Group();
  const colliders: AABBCollider[] = [];
  const floorZones: FloorZone[] = [];
  const rotatingFans: THREE.Object3D[] = [];
  const policeLights: THREE.PointLight[] = [];
  const secrets: SecretPanelEntity[] = [];
  const keyDoors: KeyDoorEntity[] = [];
  const interactiveProps: InteractivePropEntity[] = [];
  const destructibles: DestructiblePropEntity[] = [];
  const platforms: MovingPlatformEntity[] = [];
  const waterZones: WaterZoneDef[] = [];
  const hazardSpawns: HazardSpawnDef[] = [];
  const pickupSpawns: Array<{ type: PickupType; x: number; y: number; z: number }> = [];
  const barrelSpawns: Array<{ x: number; y: number; z: number }> = [];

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

  // Shared Stadium Materials
  const asphaltMat = new THREE.MeshStandardMaterial({
    map: textures.asphalt,
    bumpMap: textures.asphaltBump,
    bumpScale: 0.045,
    lightMap: neonLightMaps.streetLightMap,
    lightMapIntensity: 2.2,
    roughness: 0.88,
    metalness: 0.08,
  });

  const turfMat = new THREE.MeshStandardMaterial({
    color: 0x15803d,
    lightMap: neonLightMaps.streetLightMap,
    lightMapIntensity: 1.85,
    roughness: 0.86,
    metalness: 0.04,
  });

  const yardLineMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.82,
    metalness: 0.02,
  });

  const concreteMat = new THREE.MeshStandardMaterial({
    map: textures.concrete,
    bumpMap: textures.concreteBump,
    bumpScale: 0.055,
    roughness: 0.86,
    metalness: 0.08,
  });

  const brickMat = new THREE.MeshStandardMaterial({
    map: textures.brick,
    bumpMap: textures.brickBump,
    bumpScale: 0.08,
    lightMap: neonLightMaps.brickLightMap,
    lightMapIntensity: 1.5,
    roughness: 0.92,
    metalness: 0.04,
  });

  const tileFloorMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.42,
    metalness: 0.25,
  });

  const metalMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.35, metalness: 0.78 });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.4, metalness: 0.75 });
  const redTrimMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.45, metalness: 0.45 });
  const amberTrimMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.42, metalness: 0.35 });
  const crateMat = new THREE.MeshStandardMaterial({ map: textures.crate, roughness: 0.72, metalness: 0.12 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    roughness: 0.1,
    metalness: 0.9,
    transparent: true,
    opacity: 0.56,
  });

  const ventSecretMat = new THREE.MeshStandardMaterial({
    map: textures.secretVentGrate,
    emissive: 0x06b6d4,
    emissiveMap: textures.secretVentGrate,
    emissiveIntensity: 0.45,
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
    hp = 55,
  ): SecretPanelEntity => {
    const tag = `secret:${id}`;
    const mesh = addBox(w, h, d, x, y, z, mat, true, true, tag);
    const col = colliders[colliders.length - 1];
    const entity: SecretPanelEntity = {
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
    };
    secrets.push(entity);
    return entity;
  };

  // Perimeter Walls framing the entire stadium complex (-22.5..+22.5, -65.5..+25.5)
  addBox(46, 12, 1, 0, 6, 25.5, brickMat);
  addBox(46, 14, 1, 0, 7, -65.5, brickMat);
  addBox(1, 12, 92, -22.5, 6, -20, brickMat);
  addBox(1, 12, 92, 22.5, 6, -20, brickMat);

  // =========================================================================
  // 1. PARKING LOT & STADIUM ENTRANCE TURNSTILES (z: +12 .. +25)
  // =========================================================================
  floorZones.push({ minX: -22, maxX: 22, minZ: 12, maxZ: 25, y: 0 });
  addBox(44, 0.4, 13, 0, -0.2, 18.5, asphaltMat, true, false);

  // Parked Police Cruiser + Palm Trees + Gooseneck Lamps
  const cruiser = createPoliceCruiserModel(textures);
  cruiser.position.set(-12.5, 0, 19.5);
  cruiser.rotation.y = 0.42;
  levelGroup.add(cruiser);
  colliders.push({ minX: -14.8, maxX: -10.2, minY: 0, maxY: 1.5, minZ: 17.8, maxZ: 21.2, tag: 'cruiser' });

  const palm1 = createPalmTreeModel(1);
  palm1.position.set(-19, 0, 22);
  const palm2 = createPalmTreeModel(2);
  palm2.position.set(19, 0, 22);
  levelGroup.add(palm1, palm2);

  const lamp1 = createGooseneckLampModel(1);
  lamp1.position.set(-7.5, 0, 22.5);
  const lamp2 = createGooseneckLampModel(-1);
  lamp2.position.set(7.5, 0, 22.5);
  levelGroup.add(lamp1, lamp2);

  // Secret #1: Parking Security Kiosk Stash (Push Panel)
  addBox(4, 3.8, 0.6, 18.5, 1.9, 15.0, concreteMat);
  addBox(0.6, 3.8, 4.6, 16.5, 1.9, 17.0, concreteMat);
  addBox(0.6, 3.8, 0.6, 16.9, 1.9, 19.0, concreteMat);
  addBox(2.4, 3.8, 0.6, 21.0, 1.9, 19.0, concreteMat);
  registerSecret(
    'sec_stadium_parking',
    'Parking Security Kiosk',
    'push',
    2.6,
    3.2,
    0.5,
    18.5,
    1.6,
    19.0,
    secretPanelMat,
    '[E] Push Security Kiosk Panel',
    { minX: 17.0, maxX: 21.8, minY: -0.5, maxY: 3.5, minZ: 15.4, maxZ: 18.6 },
  );
  pickupSpawns.push({ type: 'weapon_pipebomb', x: 19.0, y: 0, z: 16.8 });
  pickupSpawns.push({ type: 'armor', x: 20.5, y: 0, z: 16.8 });

  // Stadium Entrance Wall & Turnstiles (z = 12)
  addBox(18.5, 5.5, 1.0, -12.75, 2.75, 12, brickMat);
  addBox(18.5, 5.5, 1.0, 12.75, 2.75, 12, brickMat);
  addBox(7.2, 2.0, 1.0, 0, 4.5, 12, concreteMat); // Entrance Arch Lintel

  // Turnstile Gate Barrier Bars (blocking until toggled)
  const turnstileBarMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.3, metalness: 0.8 });
  const turnstileGateMesh = addBox(6.8, 1.4, 0.35, 0, 1.0, 12, turnstileBarMat, true, true, 'turnstile');
  const turnstileCollider = colliders[colliders.length - 1];
  addBox(0.3, 2.2, 0.6, -2.2, 1.1, 12, metalMat, false);
  addBox(0.3, 2.2, 0.6, 0.0, 1.1, 12, metalMat, false);
  addBox(0.3, 2.2, 0.6, 2.2, 1.1, 12, metalMat, false);

  const turnstileLed = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.18, 0.18),
    new THREE.MeshBasicMaterial({ color: 0xef4444 }),
  );
  turnstileLed.position.set(3.8, 2.15, 12.6);
  levelGroup.add(turnstileLed);
  addBox(0.5, 1.5, 0.5, 3.8, 0.75, 12.6, metalMat, true);
  const turnstileLight = new THREE.PointLight(0xef4444, 2.5, 6);
  turnstileLight.position.set(3.8, 2.3, 13.0);
  levelGroup.add(turnstileLight);

  interactiveProps.push({
    id: 'turnstile_gate',
    kind: 'stadium',
    pos: new THREE.Vector3(3.8, 1.4, 12.8),
    cooldown: 0.35,
    cooldownTimer: 0,
    usesLeft: 999,
    maxUses: 999,
    toggleState: false,
    prompt: '[E] Activate Stadium Turnstiles',
    getPrompt: (prop) =>
      prop.toggleState ? '[E] Close Stadium Turnstiles' : '[E] Open Stadium Turnstiles',
    onUse: (prop, ctx) => {
      prop.toggleState = !prop.toggleState;
      turnstileGateMesh.position.y = prop.toggleState ? 2.9 : 1.0;
      turnstileCollider.minY = prop.toggleState ? 99 : 0.3;
      turnstileCollider.maxY = prop.toggleState ? 99 : 1.7;
      (turnstileLed.material as THREE.MeshBasicMaterial).color.setHex(
        prop.toggleState ? 0x4ade80 : 0xef4444,
      );
      turnstileLight.color.setHex(prop.toggleState ? 0x4ade80 : 0xef4444);
      ctx.audio.playDoorSlide();
      ctx.quips.triggerProp('stadium', { force: true });
      ctx.showToast(
        prop.toggleState
          ? 'STADIUM TURNSTILES UNLOCKED!'
          : 'STADIUM TURNSTILES LOCKED.',
      );
      ctx.emitHud();
    },
    onReset: (prop) => {
      prop.toggleState = false;
      turnstileGateMesh.position.y = 1.0;
      turnstileCollider.minY = 0.3;
      turnstileCollider.maxY = 1.7;
      (turnstileLed.material as THREE.MeshBasicMaterial).color.setHex(0xef4444);
      turnstileLight.color.setHex(0xef4444);
    },
  });

  pickupSpawns.push({ type: 'shells', x: -5.5, y: 0, z: 16.5 });
  pickupSpawns.push({ type: 'chaingun_ammo', x: 5.5, y: 0, z: 16.5 });
  barrelSpawns.push({ x: -8.5, y: 0, z: 14.5 });
  barrelSpawns.push({ x: 8.5, y: 0, z: 14.5 });

  // =========================================================================
  // 2. FAN SHOP, TICKET BOOTH & CONCOURSE (z: +2 .. +12)
  // =========================================================================
  floorZones.push({ minX: -22, maxX: 22, minZ: 2, maxZ: 12, y: 0 });
  addBox(44, 0.4, 10, 0, -0.2, 7, concreteMat, true, false);

  // Ticket Booth in West Concourse
  const ticketBooth = createCinemaTicketBoothModel();
  ticketBooth.position.set(-8.5, 0, 7.2);
  levelGroup.add(ticketBooth);
  colliders.push({ minX: -9.8, maxX: -7.2, minY: 0, maxY: 2.8, minZ: 6.2, maxZ: 8.2, tag: 'ticket_booth' });

  // Breakable Fan Shop Display Crate
  const fanCrate = addBox(1.4, 1.4, 1.4, -15.5, 0.7, 6.0, crateMat, true, true, 'destructible:fan_shop_crate');
  const fanCrateCol = colliders[colliders.length - 1];
  destructibles.push(
    createDestructibleProp({
      id: 'fan_shop_crate',
      kind: 'crate',
      bounds: fanCrateCol,
      collider: fanCrateCol,
      hp: 30,
      meshes: [fanCrate],
    }),
  );

  // Blue Keycard in Fan Shop
  pickupSpawns.push({ type: 'blue_key', x: -12.5, y: 0, z: 4.5 });
  pickupSpawns.push({ type: 'item_nightvision', x: 0, y: 0, z: 5.0 });
  pickupSpawns.push({ type: 'medkit', x: 4.5, y: 0, z: 9.0 });

  // Cola Machine in Fan Shop
  addBox(1.1, 2.2, 0.9, -19.5, 1.1, 9.2, redTrimMat, true);
  const colaGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.65, 1.05),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
  );
  colaGlow.rotation.y = Math.PI / 2;
  colaGlow.position.set(-18.93, 1.35, 9.2);
  levelGroup.add(colaGlow);
  interactiveProps.push(
    createColaMachineProp({
      id: 'fan_shop_soda',
      pos: new THREE.Vector3(-18.8, 1.3, 9.2),
      prompt: '[E] Buy Stadium Cola (+5 HP)',
      indicatorMesh: colaGlow,
    }),
  );

  // Würstchenstand (Hotdog Stand) in East Concourse
  addBox(2.8, 1.1, 1.4, 11.5, 0.55, 8.2, metalMat, true);
  addBox(3.0, 0.25, 1.6, 11.5, 2.4, 8.2, redTrimMat, false);
  addBox(0.14, 1.4, 0.14, 10.2, 1.7, 7.6, metalMat, false);
  addBox(0.14, 1.4, 0.14, 12.8, 1.7, 7.6, metalMat, false);
  const hotdogLed = new THREE.Mesh(
    new THREE.BoxGeometry(0.7, 0.18, 0.15),
    new THREE.MeshBasicMaterial({ color: 0xfacc15 }),
  );
  hotdogLed.position.set(11.5, 2.4, 9.05);
  levelGroup.add(hotdogLed);

  interactiveProps.push({
    id: 'stadium_hotdog',
    kind: 'stadium',
    pos: new THREE.Vector3(11.5, 1.2, 8.5),
    cooldown: 0.45,
    cooldownTimer: 0,
    usesLeft: 3,
    maxUses: 3,
    toggleState: false,
    prompt: '[E] Grab Stadium Hotdog (+8 HP)',
    getPrompt: (prop) =>
      prop.usesLeft <= 0
        ? 'Hotdog Stand Sold Out [0/3]'
        : `[E] Grab Stadium Hotdog (+8 HP) (${prop.usesLeft}/${prop.maxUses})`,
    onUse: (prop, ctx) => {
      if (prop.usesLeft <= 0) {
        ctx.audio.playEmptyClick();
        ctx.showToast('Hotdog stand is sold out!');
        return;
      }
      prop.usesLeft--;
      ctx.setHealth(Math.min(ctx.maxHealth, ctx.health + 8));
      ctx.setPickupFlash(0.28);
      ctx.audio.playPickup(false);
      ctx.quips.triggerProp('stadium', { force: true });
      if (prop.usesLeft <= 0) {
        (hotdogLed.material as THREE.MeshBasicMaterial).color.setHex(0x334155);
      }
      ctx.emitHud();
    },
    onReset: (prop) => {
      prop.usesLeft = prop.maxUses;
      (hotdogLed.material as THREE.MeshBasicMaterial).color.setHex(0xfacc15);
    },
  });

  // Security Camera Terminal in East Concourse
  addBox(1.2, 1.6, 0.9, 18.5, 0.8, 5.2, darkMetalMat, true);
  const camScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.85, 0.45),
    new THREE.MeshBasicMaterial({ color: 0x22c55e }),
  );
  camScreen.position.set(18.5, 1.55, 5.67);
  levelGroup.add(camScreen);
  interactiveProps.push(
    createCameraTerminalProp({
      id: 'ticket_booth_cam',
      pos: new THREE.Vector3(18.5, 1.5, 5.6),
      prompt: '[E] Scan Stadium Hostiles via Security Console',
      indicatorMesh: camScreen,
    }),
  );

  // Concourse North Wall at z = 2 (Locker Room Open Door [-15..-11], Center Tunnel [-3.2..+3.2], VIP Blue Door [+10..+14])
  addBox(7.0, 5.2, 0.9, -18.5, 2.6, 2.0, brickMat);
  addBox(7.8, 5.2, 0.9, -7.1, 2.6, 2.0, brickMat);
  addBox(4.2, 1.6, 0.9, -13.0, 4.4, 2.0, concreteMat); // Locker door lintel
  addBox(6.8, 5.2, 0.9, 6.6, 2.6, 2.0, brickMat);
  addBox(8.0, 5.2, 0.9, 18.0, 2.6, 2.0, brickMat);
  addBox(4.2, 1.6, 0.9, 12.0, 4.4, 2.0, concreteMat); // VIP door lintel
  addBox(6.6, 1.6, 0.9, 0, 4.4, 2.0, concreteMat); // Center tunnel lintel

  // BLUE KEYCARD DOOR -> VIP Lounge & Press Box at (12, 0, 2.0)
  const blueDoorMat = new THREE.MeshStandardMaterial({
    map: textures.securityDoorLocked,
    color: 0x60a5fa,
    emissive: 0x1d4ed8,
    emissiveIntensity: 0.95,
    roughness: 0.35,
    metalness: 0.6,
  });
  const blueDoorMesh = addBox(4.0, 3.6, 0.6, 12.0, 1.8, 2.0, blueDoorMat, true, true, 'keydoor:vip_blue');
  const blueDoorCol = colliders[colliders.length - 1];
  const blueDoorLight = new THREE.PointLight(0x3b82f6, 2.5, 7);
  blueDoorLight.position.set(12.0, 3.2, 3.0);
  levelGroup.add(blueDoorLight);
  keyDoors.push({
    id: 'vip_blue_door',
    keyColor: 'blue',
    label: 'VIP Lounge Blue Security Door',
    mesh: blueDoorMesh,
    collider: blueDoorCol,
    light: blueDoorLight,
    baseY: 1.8,
    minY: 0,
    maxY: 3.6,
    slideHeight: 3.5,
    interactPos: new THREE.Vector3(12.0, 1.8, 2.0),
    unlocked: false,
    openAmount: 0,
    lockedToast: 'VIP LOUNGE LOCKED! FIND THE BLUE KEYCARD IN THE FAN SHOP!',
    unlockedToast: 'VIP LOUNGE UNLOCKED! CHECK THE PRESS BOX & FLOODLIGHT FUSEBOX!',
  });

  // =========================================================================
  // 3. LOCKER ROOM & SHOWER HALLWAY (WATER ZONE) (x: -22..-4.5, z: -8..+2)
  // =========================================================================
  // Separating walls
  addBox(0.8, 5.2, 3.5, -4.6, 2.6, 0.25, concreteMat);
  addBox(0.8, 5.2, 3.0, -4.6, 2.6, -6.5, concreteMat); // leaves 3.5m doorway at z: -5..-1.5 onto pitch!
  addBox(17.5, 5.2, 0.8, -13.25, 2.6, -8.0, concreteMat);

  // Dry locker walkway floor + recessed shower basin (-20..-11, z: -7..-1.5, floorY: -2.1)
  floorZones.push({ minX: -11, maxX: -4.5, minZ: -8, maxZ: 2, y: 0 });
  floorZones.push({ minX: -22, maxX: -11, minZ: -1.5, maxZ: 2, y: 0 });
  addBox(6.5, 0.4, 10, -7.75, -0.2, -3, tileFloorMat, true, false);
  addBox(11, 0.4, 3.5, -16.5, -0.2, 0.25, tileFloorMat, true, false);

  // Recessed Shower Basin
  floorZones.push({ minX: -20, maxX: -11, minZ: -7.2, maxZ: -1.5, y: -2.1, recessedFloor: true });
  // Smooth access ramp/steps from locker hall down into shower pool at East end (-12.5..-11)
  floorZones.push({
    minX: -13.0,
    maxX: -11.0,
    minZ: -7.2,
    maxZ: -1.5,
    y: 0,
    rampAxis: 'x',
    yStart: -2.1,
    yEnd: 0,
    recessedFloor: true,
  });
  addBox(9.0, 0.4, 5.7, -15.5, -2.3, -4.35, tileFloorMat, true, false);
  addBox(2.2, 0.3, 5.7, -12.0, -1.05, -4.35, tileFloorMat, false, false);

  waterZones.push({
    id: 'stadium_showers',
    label: 'SHOWER DRAIN',
    minX: -20.0,
    maxX: -11.0,
    minZ: -7.2,
    maxZ: -1.5,
    floorY: -2.1,
    surfaceY: -0.25,
    colorHex: 0x0ea5e9,
  });

  // Trikot-Spind (Jersey Locker) in Locker Room
  addBox(1.8, 2.5, 0.8, -16.0, 1.25, 1.1, metalMat, true);
  const lockerDoorMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  const lockerAccent = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.6), lockerDoorMat);
  lockerAccent.position.set(-16.0, 1.3, 0.68);
  levelGroup.add(lockerAccent);

  interactiveProps.push({
    id: 'jersey_locker',
    kind: 'stadium',
    pos: new THREE.Vector3(-16.0, 1.2, 0.5),
    cooldown: 0.4,
    cooldownTimer: 0,
    usesLeft: 1,
    maxUses: 1,
    toggleState: false,
    prompt: '[E] Search Home Team Jersey Locker (+20 Armor, +8 Shells)',
    getPrompt: (prop) =>
      prop.usesLeft <= 0 ? 'Jersey Locker Empty' : '[E] Search Home Team Jersey Locker (+20 Armor, +8 Shells)',
    onUse: (prop, ctx) => {
      if (prop.usesLeft <= 0) {
        ctx.audio.playEmptyClick();
        return;
      }
      prop.usesLeft = 0;
      ctx.setArmor(Math.min(ctx.maxArmor, ctx.armor + 20));
      ctx.ammo.shotgun = Math.min(50, ctx.ammo.shotgun + 8);
      lockerDoorMat.color.setHex(0x334155);
      ctx.setPickupFlash(0.32);
      ctx.audio.playPickup(true);
      ctx.quips.triggerProp('stadium', { force: true });
      ctx.showToast('TEAM LOCKER LOOTED: +20 ARMOR, +8 SHELLS!');
      ctx.emitHud();
    },
    onReset: (prop) => {
      prop.usesLeft = 1;
      lockerDoorMat.color.setHex(0x38bdf8);
    },
  });

  // Shower Tap & Destructible Sprinkler Valve
  addBox(0.3, 0.35, 0.35, -7.0, 1.6, 1.4, metalMat, false);
  interactiveProps.push(
    createWaterSourceProp({
      id: 'shower_tap',
      pos: new THREE.Vector3(-7.0, 1.6, 1.2),
      prompt: '[E] Drink from Locker Tap (+2 HP)',
    }),
  );

  const sprinklerMesh = addBox(0.55, 1.1, 0.55, -8.5, 0.55, -5.8, redTrimMat, true, true, 'destructible:locker_sprinkler');
  const sprinklerCol = colliders[colliders.length - 1];
  destructibles.push(
    createDestructibleProp({
      id: 'locker_sprinkler',
      kind: 'hydrant',
      bounds: sprinklerCol,
      collider: sprinklerCol,
      hp: 25,
      meshes: [sprinklerMesh],
    }),
  );

  pickupSpawns.push({ type: 'item_scuba', x: -9.5, y: 0, z: -0.5 });

  // Secret #2: Underwater Shower Maintenance Vent (x = -20.2)
  addBox(0.6, 2.4, 2.0, -20.3, -1.0, -6.4, concreteMat);
  addBox(0.6, 2.4, 2.0, -20.3, -1.0, -2.6, concreteMat);
  floorZones.push({ minX: -22.2, maxX: -20.0, minZ: -6.0, maxZ: -3.0, y: -2.1, recessedFloor: true });
  addBox(2.2, 0.4, 3.0, -21.1, -2.3, -4.5, tileFloorMat, true, false);
  registerSecret(
    'sec_stadium_showers',
    'Submerged Shower Drain Duct',
    'vent',
    0.45,
    1.9,
    1.8,
    -20.3,
    -1.0,
    -4.5,
    ventSecretMat,
    'Shoot or Kick [F] Underwater Drain Grate!',
    { minX: -22.2, maxX: -20.5, minY: -2.3, maxY: 0.4, minZ: -5.9, maxZ: -3.1 },
  );
  pickupSpawns.push({ type: 'weapon_freezer', x: -21.2, y: -2.1, z: -4.8 });
  pickupSpawns.push({ type: 'atomic', x: -21.2, y: -2.1, z: -4.0 });

  // =========================================================================
  // 4. VIP LOUNGE & PRESS BOX (RED KEYCARD + FLOODLIGHT FUSEBOX) (x: +4.5..+22, z: -8..+2)
  // =========================================================================
  floorZones.push({ minX: 4.5, maxX: 22, minZ: -8, maxZ: 2, y: 0 });
  addBox(17.5, 0.4, 10, 13.25, -0.2, -3, concreteMat, true, false);
  addBox(0.8, 5.2, 10, 4.6, 2.6, -3, concreteMat);
  // North VIP window wall overlooking Turf Pitch (smashable glass!)
  addBox(6.0, 5.2, 0.8, 7.6, 2.6, -8.0, concreteMat);
  addBox(4.4, 5.2, 0.8, 20.0, 2.6, -8.0, concreteMat);
  addBox(7.2, 1.1, 0.8, 14.2, 0.55, -8.0, concreteMat); // Low sill
  addBox(7.2, 1.6, 0.8, 14.2, 4.4, -8.0, concreteMat); // Top lintel
  const vipWindowMesh = addBox(7.2, 2.2, 0.25, 14.2, 2.2, -8.0, glassMat, true, false, 'destructible:vip_glass');
  const vipWindowCol = colliders[colliders.length - 1];
  destructibles.push(
    createDestructibleProp({
      id: 'vip_glass',
      kind: 'glass',
      bounds: vipWindowCol,
      collider: vipWindowCol,
      hp: 20,
      meshes: [vipWindowMesh],
    }),
  );

  // VIP Mirror
  const mirrorFrame = addBox(0.12, 1.4, 1.7, 21.8, 1.7, -1.0, metalMat, false);
  const mirrorGlass = new THREE.Mesh(
    new THREE.PlaneGeometry(1.5, 1.2),
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.95, roughness: 0.08 }),
  );
  mirrorGlass.rotation.y = -Math.PI / 2;
  mirrorGlass.position.set(21.72, 1.7, -1.0);
  levelGroup.add(mirrorFrame, mirrorGlass);
  interactiveProps.push(
    createMirrorProp({
      id: 'vip_mirror',
      pos: new THREE.Vector3(21.4, 1.6, -1.0),
      prompt: '[E] Check VIP Mirror',
    }),
  );

  // Press Box Microphone
  addBox(1.4, 1.1, 0.9, 14.5, 0.55, -6.5, amberTrimMat, true);
  const micStand = addBox(0.08, 0.5, 0.08, 14.5, 1.35, -6.5, metalMat, false);
  const micLed = new THREE.Mesh(
    new THREE.SphereGeometry(0.1, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xef4444 }),
  );
  micLed.position.set(14.5, 1.65, -6.5);
  levelGroup.add(micStand, micLed);

  interactiveProps.push({
    id: 'press_microphone',
    kind: 'stadium',
    pos: new THREE.Vector3(14.5, 1.3, -6.2),
    cooldown: 0.75,
    cooldownTimer: 0,
    usesLeft: 999,
    maxUses: 999,
    toggleState: false,
    prompt: '[E] Speak into Press Box Microphone',
    onUse: (prop, ctx) => {
      if (!prop.toggleState) {
        prop.toggleState = true;
        ctx.addScore(100);
        (micLed.material as THREE.MeshBasicMaterial).color.setHex(0x4ade80);
      }
      ctx.audio.playWeaponSwitch();
      ctx.quips.triggerProp('stadium', { force: true });
      ctx.emitHud();
    },
    onReset: (prop) => {
      prop.toggleState = false;
      (micLed.material as THREE.MeshBasicMaterial).color.setHex(0xef4444);
    },
  });

  // VIP Bar & Red Keycard (placed along accessible West front edge of counter)
  addBox(1.2, 1.0, 4.6, 17.6, 0.5, -4.5, amberTrimMat, true);
  pickupSpawns.push({ type: 'red_key', x: 17.0, y: 1.02, z: -4.5 });
  pickupSpawns.push({ type: 'medkit', x: 8.5, y: 0, z: -5.5 });
  pickupSpawns.push({ type: 'pipebomb_ammo', x: 10.5, y: 0, z: -3.5 });

  // Secret #3: VIP Trophy Wall Stash (x = 19.8..22.0, z = -6.5..-2.5)
  addBox(0.6, 4.2, 2.0, 19.8, 2.1, -2.5, concreteMat);
  addBox(0.6, 4.2, 2.0, 19.8, 2.1, -6.5, concreteMat);
  addBox(2.4, 4.2, 0.6, 21.0, 2.1, -1.6, concreteMat);
  registerSecret(
    'sec_stadium_vip_bar',
    'VIP Trophy Vault',
    'push',
    0.5,
    3.4,
    2.2,
    19.8,
    1.7,
    -4.5,
    secretPanelMat,
    '[E] Push VIP Trophy Wall',
    { minX: 20.1, maxX: 22.0, minY: -0.5, maxY: 3.5, minZ: -6.2, maxZ: -2.2 },
  );
  pickupSpawns.push({ type: 'weapon_devastator', x: 21.0, y: 0, z: -4.0 });
  pickupSpawns.push({ type: 'item_jetpack', x: 21.0, y: 0, z: -5.2 });

  // =========================================================================
  // 5. TURF PITCH, FLOODLIGHT MASTS & TORWAND MINIGAME (x: -14..+14, z: -46..-8)
  // =========================================================================
  floorZones.push({ minX: -14, maxX: 14, minZ: -46, maxZ: -8, y: 0 });
  addBox(28, 0.4, 38, 0, -0.2, -27, turfMat, true, false);

  // Crisp White Yard Lines
  for (let lz = -12; lz >= -44; lz -= 8) {
    addBox(26, 0.04, 0.25, 0, 0.01, lz, yardLineMat, false, false);
  }
  addBox(0.25, 0.04, 36, -13.0, 0.01, -27, yardLineMat, false, false);
  addBox(0.25, 0.04, 36, 13.0, 0.01, -27, yardLineMat, false, false);

  // Stadium Floodlight System (Starts OFF — VIP Fusebox or Rooftop Breaker toggles ON/OFF)
  const floodBulbMat = new THREE.MeshBasicMaterial({ color: 0x1e293b });
  const floodPitchLight = new THREE.PointLight(0xfef08a, 0, 56);
  floodPitchLight.position.set(0, 15, -24);
  levelGroup.add(floodPitchLight);

  const floodRoofLight = new THREE.PointLight(0xfef08a, 0, 48);
  floodRoofLight.position.set(0, 16, -54);
  levelGroup.add(floodRoofLight);

  const floodTowerCoords: Array<[number, number]> = [
    [-13.5, -10.5],
    [13.5, -10.5],
    [-13.5, -43.5],
    [13.5, -43.5],
  ];
  for (const [fx, fz] of floodTowerCoords) {
    addBox(0.9, 14, 0.9, fx, 7, fz, metalMat, true);
    addBox(3.4, 1.5, 0.6, fx, 14.2, fz, darkMetalMat, false);
    const bulbFace = addBox(3.0, 1.1, 0.25, fx, 14.2, fz + (fz > -25 ? -0.35 : 0.35), floodBulbMat, false, false);
    bulbFace.castShadow = false;
  }

  let floodlightsOn = false;
  const fuseboxLed = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.18, 0.14),
    new THREE.MeshBasicMaterial({ color: 0xef4444 }),
  );
  fuseboxLed.position.set(6.5, 1.75, -1.6);
  levelGroup.add(fuseboxLed);
  addBox(0.6, 1.2, 0.35, 6.5, 1.4, -1.75, metalMat, false);

  const roofBreakerLed = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.18, 0.14),
    new THREE.MeshBasicMaterial({ color: 0xef4444 }),
  );
  roofBreakerLed.position.set(-14.8, 7.6, -48.5);
  levelGroup.add(roofBreakerLed);
  addBox(0.45, 1.1, 0.45, -15.0, 7.1, -48.5, metalMat, true);

  const applyFloodlightsState = (enabled: boolean) => {
    floodlightsOn = enabled;
    floodPitchLight.intensity = enabled ? 32 : 0;
    floodRoofLight.intensity = enabled ? 26 : 0;
    floodBulbMat.color.setHex(enabled ? 0xfef08a : 0x1e293b);
    neonLightMaps.setChannelEnabled('stadium_floods', enabled);
    neonLightMaps.setStreetAmbientScale(enabled ? 1.15 : 0.32);
    neonLightMaps.setBrickAmbientScale(enabled ? 1.05 : 0.4);
    neonLightMaps.forceRedraw();
    (fuseboxLed.material as THREE.MeshBasicMaterial).color.setHex(enabled ? 0x4ade80 : 0xef4444);
    (roofBreakerLed.material as THREE.MeshBasicMaterial).color.setHex(enabled ? 0x4ade80 : 0xef4444);
  };

  interactiveProps.push(
    createLightSwitchProp({
      id: 'floodlight_fusebox',
      pos: new THREE.Vector3(6.6, 1.4, -1.4),
      prompt: '[E] Main Stadium Floodlight Fusebox',
      targetLight: floodPitchLight,
      baseIntensity: 32,
      indicatorMesh: fuseboxLed,
      initialOn: false,
      onToggle: (enabled, ctx) => {
        applyFloodlightsState(enabled);
        // Sync rooftop switch toggleState
        for (const p of interactiveProps) {
          if (p.id === 'roof_flood_breaker') p.toggleState = enabled;
        }
        ctx.showToast(
          enabled
            ? 'STADIUM FLOODLIGHTS ONLINE! ARENA ILLUMINATED!'
            : 'STADIUM FLOODLIGHTS SHUT DOWN — USE NIGHT VISION!',
        );
      },
      onResetState: () => {
        applyFloodlightsState(false);
      },
    }),
  );

  interactiveProps.push(
    createLightSwitchProp({
      id: 'roof_flood_breaker',
      pos: new THREE.Vector3(-14.6, 7.2, -48.5),
      prompt: '[E] Rooftop Floodlight Grid Switch',
      targetLight: floodRoofLight,
      baseIntensity: 26,
      indicatorMesh: roofBreakerLed,
      initialOn: false,
      onToggle: (enabled, ctx) => {
        applyFloodlightsState(enabled);
        for (const p of interactiveProps) {
          if (p.id === 'floodlight_fusebox') p.toggleState = enabled;
        }
        ctx.showToast(
          enabled ? 'ROOFTOP FLOODLIGHTS ENGAGED!' : 'ROOFTOP FLOODLIGHTS BLACKED OUT!',
        );
      },
    }),
  );

  // Pitch Sprinkler Valve (Hydrant)
  const pitchSprinklerMesh = addBox(0.55, 1.0, 0.55, 9.0, 0.5, -18.0, redTrimMat, true, true, 'destructible:pitch_sprinkler');
  const pitchSprinklerCol = colliders[colliders.length - 1];
  destructibles.push(
    createDestructibleProp({
      id: 'pitch_sprinkler',
      kind: 'hydrant',
      bounds: pitchSprinklerCol,
      collider: pitchSprinklerCol,
      hp: 25,
      meshes: [pitchSprinklerMesh],
    }),
  );

  // TORWAND (Goal Wall) Minigame & Secret #4 Weapon Stash (x: -6, z: -28)
  // Frame left wing, right wing, and top lintel around the center sliding secret doorway
  addBox(2.9, 4.2, 0.7, -8.85, 2.1, -28.0, concreteMat, true);
  addBox(2.9, 4.2, 0.7, -3.15, 2.1, -28.0, concreteMat, true);
  addBox(2.8, 1.0, 0.7, -6.0, 3.7, -28.0, concreteMat, true);
  addBox(8.8, 0.3, 0.9, -6.0, 4.35, -28.0, amberTrimMat, false);

  // Secret #4 Stash Alcove right behind Goal Wall center doorway
  addBox(0.7, 3.8, 3.2, -9.6, 1.9, -29.8, concreteMat);
  addBox(0.7, 3.8, 3.2, -2.4, 1.9, -29.8, concreteMat);
  addBox(7.8, 3.8, 0.7, -6.0, 1.9, -31.2, concreteMat);
  addBox(7.8, 0.4, 3.4, -6.0, 4.0, -29.7, concreteMat);
  const goalStashSecret = registerSecret(
    'sec_goal_stash',
    'Goal Wall Championship Stash',
    'push',
    2.8,
    3.2,
    0.5,
    -6.0,
    1.6,
    -28.0,
    secretPanelMat,
    'Shoot all 3 Goal Wall Targets to unlock Stash!',
    { minX: -9.0, maxX: -3.0, minY: -0.5, maxY: 3.5, minZ: -30.8, maxZ: -28.4 },
  );
  pickupSpawns.push({ type: 'weapon_shrinker', x: -6.8, y: 0, z: -29.8 });
  pickupSpawns.push({ type: 'atomic', x: -5.2, y: 0, z: -29.8 });
  pickupSpawns.push({ type: 'devastator_ammo', x: -6.0, y: 0, z: -30.1 });

  const goalTargets: DestructiblePropEntity[] = [];
  const targetOffsets = [-2.85, 0, 2.85];
  for (let ti = 0; ti < targetOffsets.length; ti++) {
    const tx = -6.0 + targetOffsets[ti];
    const tid = `goal_target_${ti + 1}`;
    const tMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    const tMesh = addBox(1.1, 1.1, 0.28, tx, 2.1, -27.55, tMat, true, false, `destructible:${tid}`);
    const tCol = colliders[colliders.length - 1];
    const targetEntity = createDestructibleProp({
      id: tid,
      kind: 'target',
      bounds: tCol,
      collider: tCol,
      hp: 20,
      meshes: [tMesh],
      emissiveMat: tMat,
      baseEmissiveColorHex: 0xfacc15,
      onDestroy: (_prop, ctx) => {
        let cleared = 0;
        for (let k = 0; k < goalTargets.length; k++) {
          if (goalTargets[k].destroyed) cleared++;
        }
        if (cleared === goalTargets.length && !goalStashSecret.opened) {
          openSecretPanel(ctx, goalStashSecret, false);
          ctx.quips.triggerProp('stadium', { force: true });
          ctx.showToast('GOAL WALL 3/3! SECRET WEAPON STASH UNLOCKED!');
        } else {
          ctx.showToast(`GOAL TARGET ${cleared}/3 HIT!`);
        }
      },
    });
    goalTargets.push(targetEntity);
    destructibles.push(targetEntity);
  }

  pickupSpawns.push({ type: 'chaingun_ammo', x: 6.5, y: 0, z: -14.0 });
  pickupSpawns.push({ type: 'rockets', x: 2.0, y: 0, z: -18.0 });
  pickupSpawns.push({ type: 'shells', x: -11.0, y: 0, z: -22.0 });
  pickupSpawns.push({ type: 'armor', x: 11.5, y: 0, z: -22.5 });
  pickupSpawns.push({ type: 'shells', x: -2.0, y: 0, z: -35.0 });
  pickupSpawns.push({ type: 'medkit', x: -10.5, y: 0, z: -10.5 });
  barrelSpawns.push({ x: 4.5, y: 0, z: -23.0 });
  barrelSpawns.push({ x: -3.5, y: 0, z: -38.0 });

  // =========================================================================
  // 6. BLEACHER TIERS & STADIUM ASCENT (x: -22..-14 & +14..+22, z: -46..-8, y: 0 -> 6.0)
  // =========================================================================
  // Smooth Bleacher Ramps + Stepped Seating Benches rising South (-12, y=0) -> North (-44, y=6.0)
  const buildBleacherWing = (side: -1 | 1) => {
    const minX = side < 0 ? -22 : 14;
    const maxX = side < 0 ? -14 : 22;
    const cx = side < 0 ? -18 : 18;

    // Entry approach apron at z: -12 .. -8 (y = 0)
    floorZones.push({ minX, maxX, minZ: -12, maxZ: -8, y: 0 });
    addBox(8, 0.4, 4, cx, -0.2, -10, concreteMat, true, false);

    // Smooth climbable ramp floorZone from z=-12 (y=0) up to z=-44 (y=6.0)
    floorZones.push({
      minX,
      maxX,
      minZ: -44,
      maxZ: -12,
      y: 0,
      rampAxis: 'z',
      yStart: 6.0,
      yEnd: 0,
    });

    // 10 visual stepped bleacher tiers + solid pitch-side retaining walls (with Secret #5 alcove opening on West step 6)
    const stepCount = 10;
    const totalD = 32;
    const stepD = totalD / stepCount;
    for (let s = 0; s < stepCount; s++) {
      const sy = ((s + 1) / stepCount) * 6.0;
      const sz = -12 - s * stepD - stepD * 0.5;
      addBox(8, sy, stepD + 0.1, cx, sy * 0.5, sz, concreteMat, false, true);
      const isWestSecretGap = side < 0 && s === 6; // z around -32.8 where sy = 4.2m
      if (!isWestSecretGap) {
        addBox(0.6, sy, stepD + 0.05, side < 0 ? -14.0 : 14.0, sy * 0.5, sz, concreteMat, true, true);
      } else {
        // Lintel above Secret #5 doorway (y = 3.0..4.2)
        addBox(0.6, 1.2, stepD + 0.05, -14.0, 3.6, sz, concreteMat, true, true);
      }
      // Side retaining cover blocks on top of tiers
      if (s >= 2 && s % 3 === 0) {
        addBox(0.5, 0.85, 2.2, side < 0 ? -14.4 : 14.4, sy + 0.42, sz, redTrimMat, true);
      }
    }

    // Upper bleacher landing z: -46 .. -44 at y = 6.0
    floorZones.push({ minX, maxX, minZ: -46, maxZ: -44, y: 6.0 });
    addBox(8, 6.0, 2.2, cx, 3.0, -45.0, concreteMat, true);
  };

  buildBleacherWing(-1);
  buildBleacherWing(1);

  // Upper Skywalk Bridge connecting West & East Bleachers in front of Red Key Door (z: -46 .. -42.5, y: 6.0)
  floorZones.push({ minX: -14, maxX: 14, minZ: -46, maxZ: -42.5, y: 6.0 });
  addBox(28, 0.6, 3.5, 0, 5.7, -44.25, concreteMat, true);
  addBox(28, 1.0, 0.35, 0, 6.5, -42.6, metalMat, true); // Front safety rail overlooking pitch

  // Secret #5: Cracked Masonry under West Bleacher Landing (x = -17.5..-14.0, z = -34.4..-31.2, y = 0)
  floorZones.push({ minX: -17.5, maxX: -14.0, minZ: -34.4, maxZ: -31.2, y: 0 });
  addBox(3.5, 0.4, 3.2, -15.75, -0.2, -32.8, concreteMat, true, false);
  addBox(3.5, 0.4, 3.2, -15.75, 3.1, -32.8, concreteMat, true);
  addBox(0.6, 3.2, 3.2, -17.5, 1.6, -32.8, concreteMat, true);
  addBox(3.5, 3.2, 0.6, -15.75, 1.6, -34.4, concreteMat, true);
  addBox(3.5, 3.2, 0.6, -15.75, 1.6, -31.2, concreteMat, true);
  registerSecret(
    'sec_stadium_bleachers',
    'Under-Bleacher Munitions Alcove',
    'cracked',
    0.6,
    3.0,
    2.8,
    -14.0,
    1.5,
    -32.8,
    crackedWallMat,
    'Cracked Masonry! Blast with RPG / Pipe Bomb or Boot [F]!',
    { minX: -17.2, maxX: -14.3, minY: -0.5, maxY: 2.9, minZ: -34.1, maxZ: -31.5 },
    70,
  );
  barrelSpawns.push({ x: -12.6, y: 0, z: -32.8 });
  pickupSpawns.push({ type: 'weapon_tripbomb', x: -15.8, y: 0, z: -32.8 });
  pickupSpawns.push({ type: 'armor', x: -15.8, y: 0, z: -31.9 });

  pickupSpawns.push({ type: 'freezer_ammo', x: -18, y: 6.0, z: -45 });
  pickupSpawns.push({ type: 'shrinker_ammo', x: 7.5, y: 6.0, z: -44.2 });
  pickupSpawns.push({ type: 'tripbomb_ammo', x: 10.5, y: 6.0, z: -44.2 });
  pickupSpawns.push({ type: 'rockets', x: 18, y: 6.0, z: -45 });

  // =========================================================================
  // 7. ROOFTOP BOSS ARENA, SCOREBOARD & STADIUM OVERLORD FINALE (z: -65..-46, y: 6.0)
  // =========================================================================
  floorZones.push({ minX: -18, maxX: 18, minZ: -65, maxZ: -46, y: 6.0 });
  addBox(36, 0.8, 19, 0, 5.6, -55.5, concreteMat, true, false);
  // Rooftop Arena side guard walls so neither player nor boss drops off sides
  addBox(0.8, 5.5, 19.5, -18.2, 8.75, -55.5, brickMat, true);
  addBox(0.8, 5.5, 19.5, 18.2, 8.75, -55.5, brickMat, true);

  // Rooftop Arena Separating Wall at z = -46 with Red Keycard Door at x = 0
  addBox(16.0, 5.5, 1.0, -10.0, 8.75, -46.0, brickMat);
  addBox(16.0, 5.5, 1.0, 10.0, 8.75, -46.0, brickMat);
  addBox(4.4, 1.8, 1.0, 0, 10.6, -46.0, concreteMat); // Red door lintel

  // RED KEYCARD DOOR -> Rooftop Boss Arena
  const redDoorMat = new THREE.MeshStandardMaterial({
    map: textures.securityDoorLocked,
    color: 0xf87171,
    emissive: 0xb91c1c,
    emissiveIntensity: 1.05,
    roughness: 0.35,
    metalness: 0.6,
  });
  const redDoorMesh = addBox(4.0, 3.8, 0.6, 0, 7.9, -46.0, redDoorMat, true, true, 'keydoor:roof_red');
  const redDoorCol = colliders[colliders.length - 1];
  const redDoorLight = new THREE.PointLight(0xef4444, 3.0, 8);
  redDoorLight.position.set(0, 9.2, -44.8);
  levelGroup.add(redDoorLight);
  keyDoors.push({
    id: 'roof_red_door',
    keyColor: 'red',
    label: 'Rooftop Arena Red Security Door',
    mesh: redDoorMesh,
    collider: redDoorCol,
    light: redDoorLight,
    baseY: 7.9,
    minY: 6.0,
    maxY: 9.8,
    slideHeight: 3.7,
    interactPos: new THREE.Vector3(0, 7.9, -46.0),
    unlocked: false,
    openAmount: 0,
    lockedToast: 'ROOFTOP ARENA LOCKED! FIND THE RED KEYCARD IN THE VIP LOUNGE!',
    unlockedToast: 'ROOFTOP ARENA UNLOCKED! PREPARE FOR THE STADIUM OVERLORD!',
  });

  // Rooftop Arena Cover Pillars
  addBox(2.2, 3.2, 2.2, -7.5, 7.6, -52.5, concreteMat, true);
  addBox(2.2, 3.2, 2.2, 7.5, 7.6, -52.5, concreteMat, true);
  pickupSpawns.push({ type: 'medkit', x: -7.5, y: 6.0, z: -50.2 });
  pickupSpawns.push({ type: 'armor', x: 7.5, y: 6.0, z: -50.2 });
  pickupSpawns.push({ type: 'atomic', x: 12.5, y: 6.0, z: -51.0 });
  pickupSpawns.push({ type: 'devastator_ammo', x: -13.0, y: 6.0, z: -59.5 });
  pickupSpawns.push({ type: 'rockets', x: 13.0, y: 6.0, z: -59.5 });
  barrelSpawns.push({ x: -5.0, y: 6.0, z: -56.5 });
  barrelSpawns.push({ x: 5.0, y: 6.0, z: -56.5 });

  // 2 Floodlight Overload Pylons on Rooftop (Shoot to arc-stun & damage Stadium Overlord!)
  const createRoofFloodPylon = (id: string, px: number, pz: number) => {
    addBox(1.4, 2.4, 1.4, px, 7.2, pz, darkMetalMat, true);
    const coreMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const coreMesh = addBox(1.0, 1.2, 1.0, px, 8.8, pz, coreMat, true, true, `destructible:${id}`);
    const coreCol = colliders[colliders.length - 1];
    const pLight = new THREE.PointLight(0x38bdf8, 4, 10);
    pLight.position.set(px, 9.2, pz);
    levelGroup.add(pLight);

    destructibles.push(
      createDestructibleProp({
        id,
        kind: 'flood_pylon',
        bounds: coreCol,
        collider: coreCol,
        hp: 55,
        meshes: [coreMesh],
        pointLight: pLight,
        baseLightIntensity: 4,
        emissiveMat: coreMat,
        baseEmissiveColorHex: 0x38bdf8,
        onDestroy: (prop, ctx) => {
          ctx.damageBossInArena?.(
            240,
            prop.centerX,
            prop.centerY,
            prop.centerZ,
            'FLOODLIGHT OVERLOAD ARC! STADIUM OVERLORD STUNNED (-240 HP)!',
          );
        },
      }),
    );
  };
  createRoofFloodPylon('roof_flood_pylon_L', -13.5, -55.5);
  createRoofFloodPylon('roof_flood_pylon_R', 13.5, -55.5);

  // Giant Animated Scoreboard at North Rooftop (z = -63.0, y = 6..13.5)
  const sbCanvas = document.createElement('canvas');
  sbCanvas.width = 512;
  sbCanvas.height = 256;
  const sbCtx = sbCanvas.getContext('2d')!;
  drawScoreboardCanvas(sbCtx, 512, 256, 'locked');
  const sbTexture = new THREE.CanvasTexture(sbCanvas);
  sbTexture.colorSpace = THREE.SRGBColorSpace;
  const sbFaceMat = new THREE.MeshBasicMaterial({ map: sbTexture });

  // Scoreboard Backing Frame & Screen
  addBox(16.4, 5.2, 1.0, 0, 12.0, -63.6, darkMetalMat, true);
  const sbScreen = new THREE.Mesh(new THREE.PlaneGeometry(15.2, 4.4), sbFaceMat);
  sbScreen.position.set(0, 12.0, -63.05);
  levelGroup.add(sbScreen);

  // Scoreboard Breach Wall & Exit Chamber Side Framing (seals north arena cleanly)
  addBox(16.0, 3.8, 1.0, -10.0, 7.9, -63.2, redTrimMat, true);
  addBox(16.0, 3.8, 1.0, 10.0, 7.9, -63.2, redTrimMat, true);
  addBox(4.4, 0.8, 1.0, 0, 10.1, -63.2, darkMetalMat, true);

  // Destructible Scoreboard Power Core (on right pillar of scoreboard)
  const sbCoreMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const sbCoreMesh = addBox(1.1, 1.3, 0.5, 4.2, 8.0, -62.5, sbCoreMat, true, true, 'destructible:scoreboard_core');
  const sbCoreCol = colliders[colliders.length - 1];
  let scoreboardHazardActive = true;
  let bossAlreadyDefeated = false;

  destructibles.push(
    createDestructibleProp({
      id: 'scoreboard_core',
      kind: 'scoreboard',
      bounds: sbCoreCol,
      collider: sbCoreCol,
      hp: 80,
      meshes: [sbCoreMesh],
      emissiveMat: sbCoreMat,
      baseEmissiveColorHex: 0xef4444,
      onDestroy: (_prop, ctx) => {
        scoreboardHazardActive = false;
        drawScoreboardCanvas(sbCtx, 512, 256, bossAlreadyDefeated ? 'victory' : 'breached');
        sbTexture.needsUpdate = true;
        ctx.quips.triggerProp('stadium', { force: true });
        ctx.showToast(
          bossAlreadyDefeated
            ? 'SCOREBOARD CORE DESTROYED! EXIT OPEN!'
            : 'SCOREBOARD POWER CORE DESTROYED! HAZARD DISABLED!',
        );
      },
      onReset: () => {
        scoreboardHazardActive = true;
        bossAlreadyDefeated = false;
        drawScoreboardCanvas(sbCtx, 512, 256, 'locked');
        sbTexture.needsUpdate = true;
      },
    }),
  );

  // Exit Security Door & NUKE Switch inside Scoreboard Chamber (z = -63.2 .. -64.8)
  const exitDoorMat = new THREE.MeshStandardMaterial({
    map: textures.securityDoorLocked,
    emissive: 0x1d4ed8,
    emissiveIntensity: 0.9,
    roughness: 0.4,
    metalness: 0.5,
  });
  const doorMesh = addBox(4.0, 3.8, 0.6, 0, 7.9, -63.2, exitDoorMat, true, true, 'security_door');
  const doorCollider = colliders[colliders.length - 1];
  const doorLight = new THREE.PointLight(0xef4444, 3, 9);
  doorLight.position.set(0, 9.2, -62.2);
  levelGroup.add(doorLight);

  const nukeButtonMesh = addBox(
    1.1,
    1.1,
    0.35,
    0,
    7.4,
    -64.7,
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 1.2,
    }),
  );

  // Register Stadium Floodlights dynamic lightmap channel
  neonLightMaps.registerExistingSign({
    id: 'stadium_floods',
    worldX: 0,
    worldZ: -24,
    streetRadius: 34,
    colorHex: '#fde047',
    brokenness: 0.12,
    pointLight: floodPitchLight,
  });
  applyFloodlightsState(false);

  return {
    levelGroup,
    colliders,
    floorZones,
    doorMesh,
    doorCollider,
    doorLight,
    doorPos: { x: 0, z: -63.2, baseY: 7.9 },
    bounds: { minX: -23, maxX: 23, minZ: -66, maxZ: 26 },
    nukeSwitchPos: new THREE.Vector3(0, 7.4, -64.7),
    nukeButtonMesh,
    rotatingFans,
    marqueeLight: floodPitchLight,
    policeLights,
    neonLightMaps,
    secrets,
    keyDoors,
    interactiveProps,
    destructibles,
    platforms,
    waterZones,
    barrelSpawns,
    hazardSpawns,
    pickupSpawns,
    playerSpawn: { x: 0, y: 0, z: 21.5, yaw: 0 },
    objectiveNeedKey: 'OPEN TURNSTILES & LOCATE BLUE + RED KEYCARDS',
    objectiveNeedDoor: 'UNLOCK ROOFTOP ARENA & DEFEAT STADIUM OVERLORD',
    objectiveNeedNuke: 'SMASH THE NUKE SWITCH BEHIND THE SCOREBOARD',
    doorLockToast: 'Needs the Red Keycard from the VIP Lounge and Overlord defeat!',
    doorPromptLocked: 'Locked — Red Keycard & Overlord Defeat Required',
    exitDoorKeyColor: 'red',
    scoreboardHazardBounds: {
      minX: -6.5,
      maxX: 6.5,
      minY: 5.5,
      maxY: 11.0,
      minZ: -63.2,
      maxZ: -59.8,
      isActive: () => scoreboardHazardActive,
    },
    onBossDefeated: () => {
      bossAlreadyDefeated = true;
      scoreboardHazardActive = false;
      drawScoreboardCanvas(sbCtx, 512, 256, 'victory');
      sbTexture.needsUpdate = true;
    },
    titleCamOrbit: { centerX: 0, centerZ: -20, radiusX: 20, radiusZ: 22, baseY: 10 },
    titleCamTarget: { x: 0, y: 3, z: -30 },
    dispose: () => {
      sbTexture.dispose();
      sbFaceMat.dispose();
      disposeLevelResources(levelGroup, neonLightMaps, textures);
    },
  };
}
