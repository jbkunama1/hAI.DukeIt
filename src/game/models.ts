import * as THREE from 'three';
import { EnemyType, PickupType, WeaponId } from './types';
import {
  ENEMY_ATLAS_COLS,
  ENEMY_ATLAS_ROW,
  ENEMY_ATLAS_ROWS,
  ProceduralTextureSet,
} from './textures';

export interface FlashMatEntry {
  mat: THREE.MeshStandardMaterial;
  baseEmissiveHex: number;
  baseEmissiveIntensity: number;
}

export interface EnemyRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  leftLeg: THREE.Object3D;
  rightLeg: THREE.Object3D;
  weaponArm: THREE.Object3D;
  chargeOrb: THREE.Mesh;
  flashMaterials: FlashMatEntry[];
  freezeShell: THREE.Mesh;
  tentacles?: THREE.Object3D[];
  tail?: THREE.Object3D;
  headGroup?: THREE.Object3D;
  jaw?: THREE.Object3D;
  spriteMesh?: THREE.Mesh;
  atlasRow: number;
  lastDirBin: number;
  lastAnimFrame: number;
  angleSwitchPulse: number;
}

export function setEnemySpriteAtlasUV(
  rig: EnemyRig,
  dirBin: number,
  animFrame: number,
): void {
  const b = dirBin & 7;
  const f = animFrame & 1;
  if (rig.lastDirBin === b && rig.lastAnimFrame === f) return;
  if (!rig.spriteMesh) return;

  const uv = rig.spriteMesh.geometry.attributes.uv as THREE.BufferAttribute | undefined;
  if (!uv) return;

  const col = b * 2 + f;
  const row = rig.atlasRow;
  const padU = 0.00075;
  const padV = 0.0015;
  const u0 = col / ENEMY_ATLAS_COLS + padU;
  const u1 = (col + 1) / ENEMY_ATLAS_COLS - padU;
  const v1 = 1 - row / ENEMY_ATLAS_ROWS - padV;
  const v0 = 1 - (row + 1) / ENEMY_ATLAS_ROWS + padV;

  uv.setXY(0, u0, v1);
  uv.setXY(1, u1, v1);
  uv.setXY(2, u0, v0);
  uv.setXY(3, u1, v0);
  uv.needsUpdate = true;

  rig.lastDirBin = b;
  rig.lastAnimFrame = f;
}

export interface ViewmodelRig {
  root: THREE.Group;
  weapons: Record<WeaponId, THREE.Group>;
  muzzleFlash: THREE.Mesh;
  shotgunPump: THREE.Object3D;
  chaingunBarrels: THREE.Object3D;
  pipeBombHeld: THREE.Object3D;
  pipeDetonator: THREE.Object3D;
  pipeDetonatorPlunger: THREE.Object3D;
  freezerCoil: THREE.Object3D;
  devastatorLeft: THREE.Object3D;
  devastatorRight: THREE.Object3D;
  bootGroup: THREE.Group;
}

/**
 * Centered beveled rounded-rectangle ExtrudeGeometry (replaces sharp blocky BoxGeometry!)
 */
function createBeveledBoxGeo(
  w: number,
  h: number,
  d: number,
  radius = 0.04,
  bevel = 0.02,
  curveSegments = 5,
): THREE.ExtrudeGeometry {
  const r = Math.min(radius, w * 0.42, h * 0.42);
  const b = Math.min(bevel, d * 0.35, r * 0.85);
  const hw = Math.max(0.004, w / 2 - b);
  const hh = Math.max(0.004, h / 2 - b);
  const rr = Math.min(r, hw * 0.8, hh * 0.8);

  const shape = new THREE.Shape();
  shape.moveTo(-hw + rr, -hh);
  shape.lineTo(hw - rr, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + rr);
  shape.lineTo(hw, hh - rr);
  shape.quadraticCurveTo(hw, hh, hw - rr, hh);
  shape.lineTo(-hw + rr, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - rr);
  shape.lineTo(-hw, -hh + rr);
  shape.quadraticCurveTo(-hw, -hh, -hw + rr, -hh);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.004, d - b * 2),
    bevelEnabled: true,
    bevelThickness: b,
    bevelSize: b,
    bevelSegments: 2,
    curveSegments,
  });
  geo.center();
  return geo;
}

/**
 * Smooth tapered organic curved tube (for horns, warthog tusks, tails, tentacles, palm trunks!)
 */
function createTaperedCurveGeo(
  points: THREE.Vector3[],
  rStart: number,
  rEnd: number,
  tubularSegments = 12,
  radialSegments = 8,
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const geo = new THREE.TubeGeometry(curve, tubularSegments, 1.0, radialSegments, false);
  const pos = geo.attributes.position;
  const center = new THREE.Vector3();
  const v = new THREE.Vector3();
  const ringVerts = radialSegments + 1;

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    curve.getPointAt(t, center);
    const rad = THREE.MathUtils.lerp(rStart, rEnd, Math.pow(t, 0.85));
    for (let j = 0; j < ringVerts; j++) {
      const idx = i * ringVerts + j;
      v.fromBufferAttribute(pos, idx).sub(center).multiplyScalar(rad).add(center);
      pos.setXYZ(idx, v.x, v.y, v.z);
    }
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

function addContactShadow(parent: THREE.Group, tex: THREE.CanvasTexture, radius = 0.85): void {
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    opacity: 0.64,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2), mat);
  plane.rotation.x = -Math.PI / 2;
  plane.position.y = 0.03;
  parent.add(plane);
}

/**
 * Authentic 1996 Duke Nukem 3D Build-Engine Hand-Painted 2.5D Enemy Sprites!
 * Uses crisp chroma-keyed digitized 1996 sprites (Pig Cop, Assault Trooper, Octabrain)
 * rendered as camera-facing cylindrical billboards with dynamic lighting, grounded shadows,
 * fiery muzzle-blast telegraph flashes, hit-flash tints, stride animation, and cryo freeze shells.
 */
export function createEnemyModel(type: EnemyType, textures: ProceduralTextureSet): EnemyRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const flashMaterials: FlashMatEntry[] = [];

  const shadowRadius =
    type === 'boss'
      ? 2.35
      : type === 'commander'
        ? 1.3
        : type === 'pigcop'
          ? 1.15
          : type === 'enforcer'
            ? 1.08
            : type === 'octabrain'
              ? 0.95
              : type === 'sentry'
                ? 0.72
                : 0.92;
  addContactShadow(root, textures.contactShadow, shadowRadius);

  // Authentic 1996 Build-Engine sprite dimensions
  let spriteW = 1.78;
  let spriteH = 2.28;
  let spriteY = spriteH * 0.5 - 0.04;

  if (type === 'boss') {
    spriteW = 4.2;
    spriteH = 4.4;
    spriteY = spriteH * 0.5 - 0.06;
  } else if (type === 'commander') {
    spriteW = 2.15;
    spriteH = 2.15;
    spriteY = 0.08;
  } else if (type === 'enforcer') {
    spriteW = 1.88;
    spriteH = 2.38;
    spriteY = spriteH * 0.5 - 0.04;
  } else if (type === 'sentry') {
    spriteW = 1.45;
    spriteH = 1.05;
    spriteY = spriteH * 0.5 - 0.02;
  } else if (type === 'pigcop') {
    spriteW = 1.92;
    spriteH = 2.42;
    spriteY = spriteH * 0.5 - 0.04;
  } else if (type === 'octabrain') {
    spriteW = 1.95;
    spriteH = 1.95;
    spriteY = 0.05;
  }

  const spriteTex = textures.enemySpriteAtlas;
  const spriteMat = new THREE.MeshStandardMaterial({
    map: spriteTex,
    emissive: 0xffffff,
    emissiveMap: spriteTex,
    emissiveIntensity: 0.36,
    alphaTest: 0.42,
    transparent: false,
    side: THREE.DoubleSide,
    roughness: 0.95,
    metalness: 0.0,
    envMapIntensity: 0.08,
  });
  flashMaterials.push({
    mat: spriteMat,
    baseEmissiveHex: 0xffffff,
    baseEmissiveIntensity: 0.36,
  });

  const spriteMesh = new THREE.Mesh(new THREE.PlaneGeometry(spriteW, spriteH), spriteMat);
  spriteMesh.position.set(0, spriteY, 0);
  spriteMesh.castShadow = false;
  spriteMesh.receiveShadow = false;
  bodyGroup.add(spriteMesh);

  // Translucent faceted cryo-ice block shell when frozen by the Freezethrower!
  const iceMat = new THREE.MeshStandardMaterial({
    color: 0x67e8f9,
    emissive: 0x0891b2,
    emissiveIntensity: 0.78,
    roughness: 0.14,
    metalness: 0.15,
    transparent: true,
    opacity: 0.52,
  });
  const shellRadius =
    type === 'boss'
      ? 2.1
      : type === 'commander'
        ? 1.1
        : type === 'pigcop'
          ? 1.05
          : type === 'enforcer'
            ? 0.98
            : type === 'sentry'
              ? 0.65
              : 0.95;
  const freezeShell = new THREE.Mesh(
    new THREE.IcosahedronGeometry(shellRadius, 1),
    iceMat,
  );
  freezeShell.scale.set(
    0.95,
    type === 'octabrain' || type === 'commander' ? 1.0 : type === 'sentry' ? 0.65 : 1.28,
    0.55,
  );
  freezeShell.position.y =
    type === 'octabrain' || type === 'commander'
      ? 0.05
      : type === 'boss'
        ? 2.2
        : type === 'sentry'
          ? 0.52
          : 1.18;
  freezeShell.visible = false;
  bodyGroup.add(freezeShell);

  // Classic spiky 1996 muzzle-blast / psi-charge telegraph sprite positioned at barrel/mouth
  const chargeGeo = new THREE.IcosahedronGeometry(0.28, 0);
  const cPos = chargeGeo.attributes.position;
  for (let i = 0; i < cPos.count; i++) {
    const m = i % 2 === 0 ? 1.38 : 0.62;
    cPos.setXYZ(i, cPos.getX(i) * m, cPos.getY(i) * m, cPos.getZ(i) * m);
  }
  chargeGeo.computeVertexNormals();
  const chargeColor =
    type === 'boss'
      ? 0x22c55e
      : type === 'commander'
        ? 0x38bdf8
        : type === 'enforcer'
          ? 0xf97316
          : type === 'sentry'
            ? 0xef4444
            : type === 'trooper'
              ? 0xff4422
              : type === 'pigcop'
                ? 0xffc233
                : 0xe879f9;
  const chargeMat = new THREE.MeshBasicMaterial({
    color: chargeColor,
    transparent: true,
    opacity: 0.95,
  });
  const chargeOrb = new THREE.Mesh(chargeGeo, chargeMat);
  chargeOrb.visible = false;

  const weaponArm = new THREE.Group();
  if (type === 'boss') {
    chargeOrb.position.set(0, 2.2, 0.45);
  } else if (type === 'commander') {
    chargeOrb.position.set(0, 0, 0.35);
  } else if (type === 'enforcer') {
    chargeOrb.position.set(0.48, 1.45, 0.28);
  } else if (type === 'sentry') {
    chargeOrb.position.set(0, 0.72, 0.22);
  } else if (type === 'pigcop') {
    chargeOrb.position.set(0.56, 1.36, 0.24);
  } else if (type === 'trooper') {
    chargeOrb.position.set(0.46, 1.24, 0.24);
  } else {
    chargeOrb.position.set(0, -0.05, 0.28);
  }
  weaponArm.add(chargeOrb);
  bodyGroup.add(weaponArm);

  const leftLeg = new THREE.Group();
  const rightLeg = new THREE.Group();
  bodyGroup.add(leftLeg, rightLeg);

  const rig: EnemyRig = {
    root,
    bodyGroup,
    leftLeg,
    rightLeg,
    weaponArm,
    chargeOrb,
    flashMaterials,
    freezeShell,
    spriteMesh,
    atlasRow: ENEMY_ATLAS_ROW[type],
    lastDirBin: -1,
    lastAnimFrame: -1,
    angleSwitchPulse: 0,
  };
  setEnemySpriteAtlasUV(rig, 0, 0);
  return rig;
}

/**
 * Detailed Explosive Radioactive Nuke Barrel (Ribbed Rolling Hoops + Bungs + Contact Shadow)
 */
export function createExplosiveBarrelModel(textures: ProceduralTextureSet): THREE.Group {
  const group = new THREE.Group();
  addContactShadow(group, textures.contactShadow, 0.72);

  const bodyMat = new THREE.MeshStandardMaterial({
    map: textures.barrel,
    roughness: 0.4,
    metalness: 0.48,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0x27272a,
    roughness: 0.34,
    metalness: 0.85,
  });
  const lidMat = new THREE.MeshStandardMaterial({
    color: 0x7f1d1d,
    roughness: 0.42,
    metalness: 0.55,
  });

  const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 1.32, 20), bodyMat);
  cyl.position.y = 0.66;
  cyl.castShadow = true;
  cyl.receiveShadow = true;

  [0.06, 0.42, 0.9, 1.28].forEach((ry) => {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.028, 8, 22), rimMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = ry;
    group.add(ring);
  });

  const topCap = new THREE.Mesh(new THREE.CylinderGeometry(0.43, 0.43, 0.04, 18), lidMat);
  topCap.position.y = 1.31;
  const bung = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.06, 10), rimMat);
  bung.position.set(0.2, 1.34, 0.1);
  const bung2 = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.05, 8), rimMat);
  bung2.position.set(-0.22, 1.34, -0.08);
  group.add(cyl, topCap, bung, bung2);
  return group;
}

/**
 * Authentic Contoured 1990s LAPD Crown Victoria Police Cruiser (ExtrudeGeometry Sedan Profile, Zero Boxy Stacks!)
 */
export function createPoliceCruiserModel(textures: ProceduralTextureSet): THREE.Group {
  const group = new THREE.Group();
  addContactShadow(group, textures.contactShadow, 2.35);

  const blackPaint = new THREE.MeshPhysicalMaterial({
    color: 0x11141c,
    roughness: 0.24,
    metalness: 0.48,
    clearcoat: 0.85,
    clearcoatRoughness: 0.16,
  });
  const whitePaint = new THREE.MeshPhysicalMaterial({
    color: 0xe8edf4,
    roughness: 0.28,
    metalness: 0.2,
    clearcoat: 0.75,
    clearcoatRoughness: 0.2,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x162436,
    roughness: 0.08,
    metalness: 0.55,
    clearcoat: 1.0,
  });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xdbe4f0, roughness: 0.14, metalness: 0.94 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x111216, roughness: 0.92, metalness: 0.05 });

  // True 1990s 4-door Sedan Side Silhouette Profile (Extruded along X, rotated so length runs along Z!)
  const bodyShape = new THREE.Shape();
  bodyShape.moveTo(-2.3, 0.34); // Rear bumper bottom
  bodyShape.lineTo(2.3, 0.34); // Front bumper bottom
  bodyShape.quadraticCurveTo(2.42, 0.38, 2.4, 0.62); // Front valance
  bodyShape.lineTo(2.32, 0.86); // Front grille top
  bodyShape.quadraticCurveTo(2.26, 0.94, 1.98, 0.98); // Sloped hood lip
  bodyShape.lineTo(0.95, 1.04); // Base of windshield
  bodyShape.lineTo(0.45, 1.54); // Sloped A-pillar!
  bodyShape.lineTo(-0.92, 1.54); // Roofline
  bodyShape.lineTo(-1.46, 1.04); // Sloped C-pillar!
  bodyShape.lineTo(-2.18, 0.96); // Trunk deck
  bodyShape.quadraticCurveTo(-2.38, 0.9, -2.38, 0.62); // Rear fascia
  bodyShape.closePath();

  const bodyGeo = new THREE.ExtrudeGeometry(bodyShape, {
    depth: 1.72,
    bevelEnabled: true,
    bevelThickness: 0.12,
    bevelSize: 0.09,
    bevelSegments: 3,
    curveSegments: 8,
  });
  bodyGeo.center();
  // Extrude runs along Z; rotate Y so car length (was X) aligns with Z!
  bodyGeo.rotateY(Math.PI / 2);
  const chassis = new THREE.Mesh(bodyGeo, blackPaint);
  chassis.position.set(0, 0.96, 0);
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  group.add(chassis);

  // Iconic LAPD White Doors & White Roof Panel (contoured beveled shells)
  const doorWhite = new THREE.Mesh(createBeveledBoxGeo(1.98, 0.56, 1.96, 0.06, 0.03), whitePaint);
  doorWhite.position.set(0, 0.72, -0.05);
  const roofWhite = new THREE.Mesh(createBeveledBoxGeo(1.52, 0.09, 1.38, 0.06, 0.03), whitePaint);
  roofWhite.position.set(0, 1.59, -0.2);

  // Sloped tinted windshield & rear glass & side window band
  const glassMeshes: THREE.Mesh[] = [];
  const windFront = new THREE.Mesh(new THREE.PlaneGeometry(1.52, 0.66), glassMat);
  windFront.position.set(0, 1.33, 0.78);
  windFront.rotation.x = -0.82;
  glassMeshes.push(windFront);
  const windRear = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.64), glassMat);
  windRear.position.set(0, 1.33, -1.24);
  windRear.rotation.x = 0.8;
  windRear.rotation.y = Math.PI;
  glassMeshes.push(windRear);
  [-0.95, 0.95].forEach((sx) => {
    const sideGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.62, 0.36), glassMat);
    sideGlass.position.set(sx, 1.28, -0.22);
    sideGlass.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
    group.add(sideGlass);
    glassMeshes.push(sideGlass);
  });
  group.userData.glassMeshes = glassMeshes;

  // Rounded Chrome Bumpers & Front Grille with LAPD Push Bar!
  const frontBumper = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 1.84, 6, 10), chromeMat);
  frontBumper.rotation.z = Math.PI / 2;
  frontBumper.position.set(0, 0.44, 2.44);
  const rearBumper = frontBumper.clone();
  rearBumper.position.z = -2.44;
  const grille = new THREE.Mesh(createBeveledBoxGeo(0.92, 0.24, 0.08, 0.04, 0.02), chromeMat);
  grille.position.set(0, 0.74, 2.42);
  // Heavy black LAPD bullbar push-bumper struts
  [-0.36, 0.36].forEach((bx) => {
    const strut = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.42, 4, 8), tireMat);
    strut.position.set(bx, 0.62, 2.52);
    group.add(strut);
  });

  // Warm glowing Headlights & Crimson Taillights
  const headMat = new THREE.MeshBasicMaterial({ color: 0xfff0c2 });
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xff2233 });
  [-0.68, 0.68].forEach((lx) => {
    const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.06, 12), headMat);
    hl.rotation.x = Math.PI / 2;
    hl.position.set(lx, 0.74, 2.42);
    const tl = new THREE.Mesh(createBeveledBoxGeo(0.36, 0.14, 0.08, 0.04, 0.02), tailMat);
    tl.position.set(lx, 0.76, -2.4);
    group.add(hl, tl);
  });

  // Aerodynamic Domed Red & Blue LAPD Emergency Lightbar with Chrome Speaker
  const barBase = new THREE.Mesh(createBeveledBoxGeo(1.32, 0.07, 0.28, 0.04, 0.02), chromeMat);
  barBase.position.set(0, 1.66, -0.14);
  const sirenSpeaker = new THREE.Mesh(createBeveledBoxGeo(0.24, 0.13, 0.24, 0.04, 0.02), chromeMat);
  sirenSpeaker.position.set(0, 1.74, -0.14);
  const redBeacon = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.09, 0.32, 6, 10),
    new THREE.MeshBasicMaterial({ color: 0xff2244 }),
  );
  redBeacon.rotation.z = Math.PI / 2;
  redBeacon.position.set(-0.38, 1.75, -0.14);
  const blueBeacon = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.09, 0.32, 6, 10),
    new THREE.MeshBasicMaterial({ color: 0x2288ff }),
  );
  blueBeacon.rotation.z = Math.PI / 2;
  blueBeacon.position.set(0.38, 1.75, -0.14);

  group.add(doorWhite, roofWhite, windFront, windRear, frontBumper, rearBumper, grille, barBase, sirenSpeaker, redBeacon, blueBeacon);

  // Sculpted Tires + Chrome Dog-Dish Police Hubcaps
  const tireGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.26, 18);
  tireGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.28, 14);
  rimGeo.rotateZ(Math.PI / 2);
  const capGeo = new THREE.SphereGeometry(0.14, 10, 8);
  capGeo.scale(0.35, 1, 1);

  [
    [-0.98, 0.38, 1.44],
    [0.98, 0.38, 1.44],
    [-0.98, 0.38, -1.42],
    [0.98, 0.38, -1.42],
  ].forEach(([wx, wy, wz]) => {
    const w = new THREE.Mesh(tireGeo, tireMat);
    w.position.set(wx, wy, wz);
    const rim = new THREE.Mesh(rimGeo, chromeMat);
    rim.position.set(wx, wy, wz);
    const cap = new THREE.Mesh(capGeo, chromeMat);
    cap.position.set(wx + (wx > 0 ? 0.14 : -0.14), wy, wz);
    group.add(w, rim, cap);
  });

  return group;
}

/**
 * Multi-part Non-Blocky Pickups (Health, Atomic Health, Armor, Ammo, Blue Keycard, 3 Collectible Weapons)
 */
export function createPickupModel(type: PickupType): THREE.Group {
  const group = new THREE.Group();

  const addWeaponBeacon = (colorHex: number) => {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.56, 0.032, 8, 24),
      new THREE.MeshBasicMaterial({ color: colorHex }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = -0.32;
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.34, 2.6, 12, 1, true),
      new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.18,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    beam.position.y = 0.95;
    group.add(ring, beam);
  };

  if (type === 'weapon_pipebomb') {
    const ironMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.3, metalness: 0.86 });
    const redMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: 0x991b1b,
      emissiveIntensity: 0.7,
      roughness: 0.32,
      metalness: 0.4,
    });
    const yellowMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.3, metalness: 0.5 });
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.62, 16), ironMat);
    pipe.rotation.z = Math.PI / 2;
    const capL = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.12, 16), redMat);
    capL.rotation.z = Math.PI / 2;
    capL.position.x = -0.32;
    const capR = capL.clone();
    capR.position.x = 0.32;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.16, 16), yellowMat);
    band.rotation.z = Math.PI / 2;
    const det = new THREE.Mesh(createBeveledBoxGeo(0.18, 0.28, 0.12, 0.04, 0.02), ironMat);
    det.position.set(0.0, 0.24, 0.12);
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 10), new THREE.MeshBasicMaterial({ color: 0xff2233 }));
    led.position.set(0, 0.34, 0.18);
    group.add(pipe, capL, capR, band, det, led);
    addWeaponBeacon(0xef4444);
    return group;
  }

  if (type === 'weapon_freezer') {
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x5b21b6, roughness: 0.3, metalness: 0.62 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xdbe4f0, roughness: 0.16, metalness: 0.94 });
    const cryoMat = new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x06b6d4,
      emissiveIntensity: 1.9,
      roughness: 0.14,
    });
    const hull = new THREE.Mesh(createBeveledBoxGeo(0.26, 0.24, 0.84, 0.08, 0.04), bodyMat);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.098, 0.64, 14), chromeMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.04, -0.44);
    const tank = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.32, 8, 12), cryoMat);
    tank.rotation.x = Math.PI / 2;
    tank.position.set(0, 0.16, -0.05);
    const nozzle = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.026, 8, 16), cryoMat);
    nozzle.position.set(0, 0.04, -0.74);
    group.add(hull, barrel, tank, nozzle);
    addWeaponBeacon(0x22d3ee);
    return group;
  }

  if (type === 'weapon_devastator') {
    const yellowMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.34, metalness: 0.55 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.26, metalness: 0.88 });
    const warheadMat = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0xea580c,
      emissiveIntensity: 1.2,
      roughness: 0.28,
    });
    [-0.21, 0.21].forEach((px) => {
      const pod = new THREE.Mesh(createBeveledBoxGeo(0.24, 0.26, 0.72, 0.07, 0.035), yellowMat);
      pod.position.set(px, 0, 0);
      const muzzle = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.18, 14), steelMat);
      muzzle.rotation.x = Math.PI / 2;
      muzzle.position.set(px, 0, -0.4);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.16, 10), warheadMat);
      tip.rotation.x = -Math.PI / 2;
      tip.position.set(px, 0.04, -0.52);
      group.add(pod, muzzle, tip);
    });
    const bridge = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.44, 10), steelMat);
    bridge.rotation.z = Math.PI / 2;
    group.add(bridge);
    addWeaponBeacon(0xf59e0b);
    return group;
  }

  if (type === 'weapon_shrinker') {
    const greenMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.3, metalness: 0.6 });
    const tealMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x059669,
      emissiveIntensity: 1.8,
      roughness: 0.15,
    });
    const body = new THREE.Mesh(createBeveledBoxGeo(0.24, 0.22, 0.78, 0.08, 0.03), greenMat);
    const coil = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.52, 14), tealMat);
    coil.rotation.x = Math.PI / 2;
    group.add(body, coil);
    addWeaponBeacon(0x10b981);
    return group;
  }

  if (type === 'weapon_tripbomb') {
    const yellowMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.32, metalness: 0.5 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.4, metalness: 0.8 });
    const box = new THREE.Mesh(createBeveledBoxGeo(0.42, 0.32, 0.22, 0.06, 0.02), yellowMat);
    const lens = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 10), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
    lens.position.set(0, 0, 0.12);
    group.add(box, lens);
    addWeaponBeacon(0xeab308);
    return group;
  }

  if (type === 'blue_key') {
    const cardMat = new THREE.MeshStandardMaterial({
      color: 0x3b82f6,
      emissive: 0x1d4ed8,
      emissiveIntensity: 1.8,
      roughness: 0.18,
      metalness: 0.72,
    });
    const chipMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.2, metalness: 0.9 });
    const card = new THREE.Mesh(createBeveledBoxGeo(0.56, 0.36, 0.06, 0.05, 0.015), cardMat);
    const chip = new THREE.Mesh(createBeveledBoxGeo(0.14, 0.12, 0.08, 0.02, 0.01), chipMat);
    chip.position.set(-0.14, 0.02, 0);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.48, 0.032, 10, 26),
      new THREE.MeshBasicMaterial({ color: 0x60a5fa }),
    );
    const beacon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.28, 3.2, 12, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0x3b82f6,
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    beacon.position.y = 1.4;
    group.add(card, chip, ring, beacon);
    return group;
  }

  if (type === 'red_key') {
    const cardMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xb91c1c,
      emissiveIntensity: 1.8,
      roughness: 0.18,
      metalness: 0.72,
    });
    const chipMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.2, metalness: 0.9 });
    const card = new THREE.Mesh(createBeveledBoxGeo(0.56, 0.36, 0.06, 0.05, 0.015), cardMat);
    const chip = new THREE.Mesh(createBeveledBoxGeo(0.14, 0.12, 0.08, 0.02, 0.01), chipMat);
    chip.position.set(-0.14, 0.02, 0);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.48, 0.032, 10, 26),
      new THREE.MeshBasicMaterial({ color: 0xf87171 }),
    );
    const beacon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.28, 3.2, 12, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xef4444,
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    beacon.position.y = 1.4;
    group.add(card, chip, ring, beacon);
    return group;
  }

  if (type === 'atomic') {
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 16, 16),
      new THREE.MeshStandardMaterial({
        color: 0x4ade80,
        emissive: 0x22c55e,
        emissiveIntensity: 1.65,
        roughness: 0.18,
        metalness: 0.3,
      }),
    );
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xd97706,
      emissiveIntensity: 0.85,
      roughness: 0.22,
      metalness: 0.88,
    });
    for (let i = 0; i < 3; i++) {
      const r = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.036, 10, 24), ringMat);
      r.rotation.set(i * 1.05, i * 0.85, 0);
      group.add(r);
    }
    group.add(core);
    return group;
  }

  if (type === 'medkit') {
    const box = new THREE.Mesh(
      createBeveledBoxGeo(0.58, 0.38, 0.44, 0.07, 0.03),
      new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.36, metalness: 0.18 }),
    );
    const crossMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    const c1 = new THREE.Mesh(createBeveledBoxGeo(0.26, 0.08, 0.46, 0.015, 0.01), crossMat);
    const c2 = new THREE.Mesh(createBeveledBoxGeo(0.08, 0.26, 0.46, 0.015, 0.01), crossMat);
    const handle = new THREE.Mesh(
      new THREE.TorusGeometry(0.11, 0.025, 8, 14, Math.PI),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.28, metalness: 0.82 }),
    );
    handle.position.y = 0.18;
    group.add(box, c1, c2, handle);
    return group;
  }

  if (type === 'item_medkit') {
    const caseMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.28, metalness: 0.35 });
    const crossMat = new THREE.MeshBasicMaterial({ color: 0x10b981 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.3, metalness: 0.75 });
    const pack = new THREE.Mesh(createBeveledBoxGeo(0.54, 0.44, 0.32, 0.08, 0.03), caseMat);
    const c1 = new THREE.Mesh(createBeveledBoxGeo(0.24, 0.08, 0.35, 0.015, 0.01), crossMat);
    const c2 = new THREE.Mesh(createBeveledBoxGeo(0.08, 0.24, 0.35, 0.015, 0.01), crossMat);
    const latch = new THREE.Mesh(createBeveledBoxGeo(0.22, 0.09, 0.34, 0.02, 0.01), trimMat);
    latch.position.y = 0.22;
    group.add(pack, c1, c2, latch);
    addWeaponBeacon(0x10b981);
    return group;
  }

  if (type === 'item_holo') {
    const discMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.28, metalness: 0.86 });
    const holoMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee, wireframe: true, transparent: true, opacity: 0.85 });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.14, 16), discMat);
    base.position.y = -0.18;
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 0), holoMat);
    core.position.y = 0.18;
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.03, 8, 22), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
    halo.rotation.x = Math.PI / 2;
    halo.position.y = -0.09;
    group.add(base, core, halo);
    addWeaponBeacon(0x22d3ee);
    return group;
  }

  if (type === 'item_nightvision') {
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.36, metalness: 0.72 });
    const lensMat = new THREE.MeshBasicMaterial({ color: 0x4ade80 });
    const bridge = new THREE.Mesh(createBeveledBoxGeo(0.5, 0.14, 0.24, 0.04, 0.02), bodyMat);
    [-0.14, 0.14].forEach((lx) => {
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.095, 0.32, 12), bodyMat);
      tube.rotation.x = Math.PI / 2;
      tube.position.set(lx, -0.02, 0.12);
      const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.04, 12), lensMat);
      lens.rotation.x = Math.PI / 2;
      lens.position.set(lx, -0.02, 0.28);
      group.add(tube, lens);
    });
    group.add(bridge);
    addWeaponBeacon(0x4ade80);
    return group;
  }

  if (type === 'item_jetpack') {
    const tankMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.22, metalness: 0.88 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.35, metalness: 0.55 });
    const flameMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });
    [-0.15, 0.15].forEach((tx) => {
      const tank = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.36, 8, 12), tankMat);
      tank.position.set(tx, 0.04, 0);
      const nozzle = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.16, 10), trimMat);
      nozzle.position.set(tx, -0.26, 0);
      const ember = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), flameMat);
      ember.position.set(tx, -0.34, 0);
      group.add(tank, nozzle, ember);
    });
    const strap = new THREE.Mesh(createBeveledBoxGeo(0.42, 0.14, 0.18, 0.03, 0.015), trimMat);
    group.add(strap);
    addWeaponBeacon(0xf59e0b);
    return group;
  }

  if (type === 'item_scuba') {
    const tankMat = new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      emissive: 0x0369a1,
      emissiveIntensity: 0.48,
      roughness: 0.22,
      metalness: 0.8,
    });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.34, metalness: 0.45 });
    const glassMat = new THREE.MeshBasicMaterial({ color: 0x67e8f9 });
    [-0.13, 0.13].forEach((tx) => {
      const tank = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.38, 8, 12), tankMat);
      tank.position.set(tx, 0.04, 0);
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.09, 10), trimMat);
      collar.position.set(tx, 0.28, 0);
      group.add(tank, collar);
    });
    const mask = new THREE.Mesh(createBeveledBoxGeo(0.32, 0.14, 0.14, 0.04, 0.02), glassMat);
    mask.position.set(0, 0.18, 0.14);
    const manifold = new THREE.Mesh(createBeveledBoxGeo(0.36, 0.09, 0.14, 0.02, 0.01), trimMat);
    manifold.position.set(0, 0.32, 0);
    group.add(mask, manifold);
    addWeaponBeacon(0x38bdf8);
    return group;
  }

  if (type === 'armor') {
    const vestMat = new THREE.MeshStandardMaterial({
      color: 0x2563eb,
      emissive: 0x1e3a8a,
      emissiveIntensity: 0.48,
      roughness: 0.34,
      metalness: 0.52,
    });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.24, metalness: 0.86 });
    const chest = new THREE.Mesh(createBeveledBoxGeo(0.56, 0.56, 0.28, 0.12, 0.05), vestMat);
    const belt = new THREE.Mesh(createBeveledBoxGeo(0.58, 0.1, 0.3, 0.03, 0.015), trimMat);
    belt.position.y = -0.16;
    const strapL = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.04, 8, 12, Math.PI), trimMat);
    strapL.rotation.y = Math.PI / 2;
    strapL.position.set(-0.18, 0.28, 0);
    const strapR = strapL.clone();
    strapR.position.x = 0.18;
    group.add(chest, belt, strapL, strapR);
    return group;
  }

  if (type === 'freezer_ammo') {
    const cryoMat = new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x0891b2,
      emissiveIntensity: 1.45,
      roughness: 0.16,
    });
    const capMat = new THREE.MeshStandardMaterial({ color: 0x4c1d95, roughness: 0.34, metalness: 0.72 });
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.48, 16), cryoMat);
    const topCap = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.09, 16), capMat);
    topCap.position.y = 0.24;
    const botCap = topCap.clone();
    botCap.position.y = -0.24;
    group.add(cyl, topCap, botCap);
    return group;
  }

  if (type === 'pipebomb_ammo') {
    const ironMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.34, metalness: 0.85 });
    const redMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.38, metalness: 0.32 });
    [-0.12, 0.12].forEach((px) => {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.48, 14), ironMat);
      pipe.position.set(px, 0, 0);
      const c1 = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.08, 14), redMat);
      c1.position.set(px, 0.24, 0);
      const c2 = c1.clone();
      c2.position.y = -0.24;
      group.add(pipe, c1, c2);
    });
    return group;
  }

  const colorMap: Record<string, number> = {
    shells: 0xdc2626,
    chaingun_ammo: 0xd97706,
    rockets: 0x4d7c0f,
    devastator_ammo: 0xeab308,
  };
  const crateMat = new THREE.MeshStandardMaterial({
    color: colorMap[type] ?? 0xd97706,
    roughness: 0.42,
    metalness: 0.44,
  });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.24, metalness: 0.86 });
  const base = new THREE.Mesh(createBeveledBoxGeo(0.62, 0.36, 0.42, 0.06, 0.025), crateMat);
  const stripe = new THREE.Mesh(createBeveledBoxGeo(0.64, 0.09, 0.44, 0.03, 0.015), metalMat);
  const lid = new THREE.Mesh(createBeveledBoxGeo(0.66, 0.08, 0.46, 0.04, 0.02), metalMat);
  lid.position.y = 0.19;
  group.add(base, stripe, lid);
  return group;
}

/**
 * Iconic 1996 Duke Nukem 3D First-Person Weapon Viewmodels + Sculpted Fingerless Leather-Gloved Hands!
 * Every single weapon uses sculpted beveled profiles, cylindrical barrels, heat shields, and Duke's muscular hands.
 */
export function createViewmodelRig(): ViewmodelRig {
  const root = new THREE.Group();

  const gunMetal = new THREE.MeshStandardMaterial({ color: 0x262a34, roughness: 0.24, metalness: 0.9 });
  const bluedSteel = new THREE.MeshStandardMaterial({ color: 0x1a202c, roughness: 0.28, metalness: 0.86 });
  const chromeMetal = new THREE.MeshStandardMaterial({ color: 0xd8e0ea, roughness: 0.14, metalness: 0.95 });
  const gripMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.86, metalness: 0.1 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x734124, roughness: 0.58, metalness: 0.08 });
  const oliveMat = new THREE.MeshStandardMaterial({ color: 0x4b5c36, roughness: 0.52, metalness: 0.36 });
  const hazardYellow = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.34, metalness: 0.52 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xe0b038, roughness: 0.22, metalness: 0.9 });
  const redCapMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.36, metalness: 0.35 });
  const purpleAlienMat = new THREE.MeshStandardMaterial({ color: 0x581c87, roughness: 0.28, metalness: 0.64 });
  const cryoGlowMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x06b6d4,
    emissiveIntensity: 1.85,
    roughness: 0.12,
  });

  // Duke's iconic tanned skin + black fingerless leather combat gloves!
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xd99b72, roughness: 0.62, metalness: 0.04 });
  const gloveMat = new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.54, metalness: 0.22 });
  const cuffMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.72, metalness: 0.05 });

  // Helper: Sculpted muscular forearm + black fingerless combat glove gripping weapon!
  const makeDukeHand = (side: -1 | 1, withForearm = true): THREE.Group => {
    const hand = new THREE.Group();
    // Leather glove palm
    const palm = new THREE.Mesh(new THREE.SphereGeometry(0.052, 12, 10), gloveMat);
    palm.scale.set(0.88, 1.05, 1.18);
    hand.add(palm);

    // 4 curled fingerless gloved fingers with tanned fingertips & brass knuckle studs!
    for (let f = 0; f < 4; f++) {
      const fy = 0.028 - f * 0.022;
      const knuckle = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 6), brassMat);
      knuckle.position.set(side * 0.028, fy, -0.042);
      const fingerBase = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.022, 4, 6), gloveMat);
      fingerBase.rotation.z = Math.PI / 2;
      fingerBase.position.set(-side * 0.008, fy, -0.044);
      const fingerTip = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 6), skinMat);
      fingerTip.position.set(-side * 0.026, fy, -0.036);
      hand.add(knuckle, fingerBase, fingerTip);
    }

    // Opposable thumb wrapping over side
    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.013, 0.032, 5, 8), skinMat);
    thumb.rotation.x = Math.PI / 2 - 0.35;
    thumb.rotation.z = side * 0.4;
    thumb.position.set(-side * 0.034, 0.034, -0.018);
    hand.add(thumb);

    if (withForearm) {
      const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.042, 0.055, 10), gloveMat);
      wrist.rotation.x = Math.PI / 2 - 0.25;
      wrist.position.set(side * 0.02, -0.04, 0.075);
      const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.24, 8, 12), skinMat);
      forearm.rotation.x = Math.PI / 2 - 0.28;
      forearm.rotation.z = -side * 0.14;
      forearm.position.set(side * 0.06, -0.095, 0.22);
      const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.06, 0.08, 10), cuffMat);
      sleeve.rotation.x = Math.PI / 2 - 0.28;
      sleeve.position.set(side * 0.09, -0.14, 0.35);
      hand.add(wrist, forearm, sleeve);
    }
    return hand;
  };

  // Star-burst muzzle flash
  const flashGeo = new THREE.IcosahedronGeometry(0.115, 0);
  const fPos = flashGeo.attributes.position;
  for (let i = 0; i < fPos.count; i++) {
    const mult = i % 2 === 0 ? 1.45 : 0.62;
    fPos.setXYZ(i, fPos.getX(i) * mult, fPos.getY(i) * mult, fPos.getZ(i) * mult);
  }
  flashGeo.computeVertexNormals();
  const muzzleFlash = new THREE.Mesh(
    flashGeo,
    new THREE.MeshBasicMaterial({ color: 0xffd76a, transparent: true, opacity: 0.96 }),
  );
  muzzleFlash.visible = false;
  root.add(muzzleFlash);

  // =========================================================================
  // 1. M1911 PISTOL — Contoured Rounded-Top Slide, Bore, Hammer, Sights & Duke's Gloved Hand!
  // =========================================================================
  const pistol = new THREE.Group();
  // Rounded-top M1911 slide profile
  const slideShape = new THREE.Shape();
  slideShape.moveTo(-0.032, -0.03);
  slideShape.lineTo(0.032, -0.03);
  slideShape.lineTo(0.032, 0.015);
  slideShape.absarc(0, 0.015, 0.032, 0, Math.PI, false);
  slideShape.closePath();
  const slideGeo = new THREE.ExtrudeGeometry(slideShape, {
    depth: 0.42,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.006,
    bevelSegments: 2,
    curveSegments: 10,
  });
  slideGeo.center();
  const pSlide = new THREE.Mesh(slideGeo, chromeMetal);
  pSlide.position.set(0, 0.025, -0.06);

  const pFrame = new THREE.Mesh(createBeveledBoxGeo(0.056, 0.048, 0.38, 0.014, 0.008), gunMetal);
  pFrame.position.set(0, -0.024, -0.03);
  const pBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.08, 12), bluedSteel);
  pBarrel.rotation.x = Math.PI / 2;
  pBarrel.position.set(0, 0.02, -0.28);
  const pBore = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.02, 10), gripMat);
  pBore.rotation.x = Math.PI / 2;
  pBore.position.set(0, 0.02, -0.315);

  const pGrip = new THREE.Mesh(createBeveledBoxGeo(0.054, 0.18, 0.095, 0.018, 0.01), woodMat);
  pGrip.position.set(0, -0.11, 0.1);
  pGrip.rotation.x = 0.24;

  // Curved trigger guard & hammer
  const pGuard = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.006, 6, 12, Math.PI * 1.15), gunMetal);
  pGuard.rotation.y = Math.PI / 2;
  pGuard.rotation.x = Math.PI;
  pGuard.position.set(0, -0.055, 0.01);
  const pHammer = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 8), bluedSteel);
  pHammer.scale.set(0.6, 1.1, 1.3);
  pHammer.position.set(0, 0.03, 0.165);
  const pFrontSight = new THREE.Mesh(createBeveledBoxGeo(0.012, 0.018, 0.022, 0.003, 0.002), hazardYellow);
  pFrontSight.position.set(0, 0.062, -0.255);
  const pRearSight = new THREE.Mesh(createBeveledBoxGeo(0.036, 0.016, 0.018, 0.003, 0.002), gunMetal);
  pRearSight.position.set(0, 0.06, 0.13);

  const pistolHand = makeDukeHand(1, true);
  pistolHand.position.set(0.018, -0.11, 0.11);
  pistolHand.rotation.set(0.15, -0.08, 0);

  pistol.add(pSlide, pFrame, pBarrel, pBore, pGrip, pGuard, pHammer, pFrontSight, pRearSight, pistolHand);
  pistol.position.set(0.24, -0.24, -0.46);

  // =========================================================================
  // 2. PUMP-ACTION RIOT SHOTGUN — Twin Tubes, Ribbed Lathe Forend + Duke's Pumping Hand!
  // =========================================================================
  const shotgun = new THREE.Group();
  const sBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.027, 0.028, 0.74, 16), gunMetal);
  sBarrel.rotation.x = Math.PI / 2;
  sBarrel.position.set(0, 0.042, -0.22);
  const sHeatShield = new THREE.Mesh(
    new THREE.CylinderGeometry(0.033, 0.033, 0.42, 14, 1, true, -Math.PI * 0.65, Math.PI * 1.3),
    bluedSteel,
  );
  sHeatShield.rotation.x = Math.PI / 2;
  sHeatShield.position.set(0, 0.044, -0.24);
  const sTube = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.64, 14), chromeMetal);
  sTube.rotation.x = Math.PI / 2;
  sTube.position.set(0, -0.004, -0.18);
  const sClamp = new THREE.Mesh(createBeveledBoxGeo(0.046, 0.082, 0.036, 0.012, 0.005), gunMetal);
  sClamp.position.set(0, 0.018, -0.46);
  const sBead = new THREE.Mesh(new THREE.SphereGeometry(0.009, 8, 8), brassMat);
  sBead.position.set(0, 0.072, -0.57);

  // Rounded contoured shotgun receiver + side ejection port with brass shell glint
  const sReceiver = new THREE.Mesh(createBeveledBoxGeo(0.076, 0.11, 0.34, 0.026, 0.014), gunMetal);
  sReceiver.position.set(0, 0.012, 0.12);
  const sPort = new THREE.Mesh(createBeveledBoxGeo(0.012, 0.042, 0.11, 0.004, 0.002), chromeMetal);
  sPort.position.set(0.036, 0.025, 0.09);

  // Ribbed LatheGeometry Wooden Pump Forend + Duke's Left Gloved Hand gripping it!
  const shotgunPump = new THREE.Group();
  shotgunPump.position.set(0, -0.01, -0.22);
  const pumpPts: THREE.Vector2[] = [];
  for (let i = 0; i <= 14; i++) {
    const t = i / 14;
    const y = -0.13 + t * 0.26;
    const rib = Math.sin(t * Math.PI * 10) * 0.0035;
    const taper = Math.sin(t * Math.PI) * 0.012;
    pumpPts.push(new THREE.Vector2(0.031 + taper + rib, y));
  }
  const pumpGeo = new THREE.LatheGeometry(pumpPts, 16);
  pumpGeo.rotateX(Math.PI / 2);
  const pumpWood = new THREE.Mesh(pumpGeo, woodMat);
  const leftPumpHand = makeDukeHand(-1, true);
  leftPumpHand.position.set(-0.02, -0.032, 0.02);
  leftPumpHand.rotation.set(0.15, 0.25, -0.35);
  shotgunPump.add(pumpWood, leftPumpHand);

  // Contoured curved wooden stock + right trigger hand
  const sStock = new THREE.Mesh(createBeveledBoxGeo(0.064, 0.125, 0.3, 0.024, 0.014), woodMat);
  sStock.position.set(0, -0.058, 0.33);
  sStock.rotation.x = 0.2;
  const rightShotHand = makeDukeHand(1, false);
  rightShotHand.position.set(0.016, -0.075, 0.23);
  rightShotHand.rotation.set(0.25, -0.1, 0);

  shotgun.add(sBarrel, sHeatShield, sTube, sClamp, sBead, sReceiver, sPort, shotgunPump, sStock, rightShotHand);
  shotgun.position.set(0.22, -0.25, -0.48);
  shotgun.visible = false;

  // =========================================================================
  // 3. RIPPER TRIPLE-BARREL CHAINGUN — Cylindrical Drum Housing, Spinning Barrels, Brass Ammo Belt!
  // =========================================================================
  const chaingun = new THREE.Group();
  const cHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.105, 0.36, 18), gunMetal);
  cHousing.rotation.x = Math.PI / 2;
  cHousing.position.set(0, -0.01, 0.08);
  const cStripe = new THREE.Mesh(new THREE.CylinderGeometry(0.101, 0.101, 0.075, 18), hazardYellow);
  cStripe.rotation.x = Math.PI / 2;
  cStripe.position.set(0, -0.01, 0.04);
  const cTopRail = new THREE.Mesh(
    new THREE.TorusGeometry(0.085, 0.016, 8, 16, Math.PI),
    bluedSteel,
  );
  cTopRail.rotation.y = Math.PI / 2;
  cTopRail.position.set(0, 0.075, 0.04);

  // Brass ammo belt links feeding into side drum
  for (let b = 0; b < 5; b++) {
    const bullet = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.038, 4, 8), brassMat);
    bullet.rotation.z = Math.PI / 2;
    bullet.position.set(-0.115 - b * 0.016, -0.035 - b * 0.018, 0.08);
    chaingun.add(bullet);
  }

  const chaingunBarrels = new THREE.Group();
  chaingunBarrels.position.set(0, 0.01, -0.34);
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3;
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.66, 12), chromeMetal);
    b.rotation.x = Math.PI / 2;
    b.position.set(Math.cos(a) * 0.044, Math.sin(a) * 0.044, 0);
    const muzzle = new THREE.Mesh(new THREE.CylinderGeometry(0.023, 0.023, 0.06, 12), bluedSteel);
    muzzle.rotation.x = Math.PI / 2;
    muzzle.position.set(Math.cos(a) * 0.044, Math.sin(a) * 0.044, -0.31);
    chaingunBarrels.add(b, muzzle);
  }
  [-0.2, 0.04].forEach((cz) => {
    const clamp = new THREE.Mesh(new THREE.CylinderGeometry(0.074, 0.074, 0.042, 16), gunMetal);
    clamp.rotation.x = Math.PI / 2;
    clamp.position.z = cz;
    chaingunBarrels.add(clamp);
  });

  const cHand = makeDukeHand(1, true);
  cHand.position.set(0.04, -0.1, 0.14);
  chaingun.add(cHousing, cStripe, cTopRail, chaingunBarrels, cHand);
  chaingun.position.set(0.21, -0.26, -0.5);
  chaingun.visible = false;

  // =========================================================================
  // 4. OLIVE-DRAB RPG LAUNCHER — Flared Blast Cone, Optical Sight, Sculpted Warhead & Hand!
  // =========================================================================
  const rpg = new THREE.Group();
  const rTube = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.88, 18), oliveMat);
  rTube.rotation.x = Math.PI / 2;
  rTube.position.set(0, 0.02, -0.14);
  const rGripSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.074, 0.074, 0.28, 18), woodMat);
  rGripSleeve.rotation.x = Math.PI / 2;
  rGripSleeve.position.set(0, 0.02, 0.02);
  const rCone = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.068, 0.18, 18), gunMetal);
  rCone.rotation.x = Math.PI / 2;
  rCone.position.set(0, 0.02, -0.58);
  const rBand = new THREE.Mesh(new THREE.CylinderGeometry(0.074, 0.074, 0.075, 18), hazardYellow);
  rBand.rotation.x = Math.PI / 2;
  rBand.position.set(0, 0.02, -0.36);

  // Cylindrical optical sight + glass lens
  const rScope = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.22, 14), gunMetal);
  rScope.rotation.x = Math.PI / 2;
  rScope.position.set(-0.085, 0.088, -0.18);
  const rLens = new THREE.Mesh(
    new THREE.CylinderGeometry(0.022, 0.022, 0.015, 12),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
  );
  rLens.rotation.x = Math.PI / 2;
  rLens.position.set(-0.085, 0.088, -0.07);
  const rScopeMount = new THREE.Mesh(createBeveledBoxGeo(0.04, 0.06, 0.08, 0.01, 0.004), bluedSteel);
  rScopeMount.position.set(-0.055, 0.06, -0.18);

  // Sculpted RPG warhead protruding from nose
  const rWarhead = new THREE.Mesh(new THREE.ConeGeometry(0.054, 0.19, 14), redCapMat);
  rWarhead.rotation.x = -Math.PI / 2;
  rWarhead.position.set(0, 0.02, -0.7);
  const rTip = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.022, 0.06, 10), chromeMetal);
  rTip.rotation.x = Math.PI / 2;
  rTip.position.set(0, 0.02, -0.8);

  const rpgHand = makeDukeHand(1, true);
  rpgHand.position.set(0.02, -0.095, 0.02);
  rpg.add(rTube, rGripSleeve, rCone, rBand, rScope, rLens, rScopeMount, rWarhead, rTip, rpgHand);
  rpg.position.set(0.27, -0.23, -0.45);
  rpg.visible = false;

  // =========================================================================
  // 5. PIPE BOMB + REMOTE DETONATOR CLACKER — Held in Duke's Gloved Hand!
  // =========================================================================
  const pipebomb = new THREE.Group();
  const pipeBombHeld = new THREE.Group();
  const pbCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.34, 16), gunMetal);
  pbCyl.rotation.z = 0.24;
  const pbCapTop = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.065, 16), redCapMat);
  pbCapTop.position.set(-0.04, 0.16, 0);
  pbCapTop.rotation.z = 0.24;
  const pbCapBot = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.065, 16), redCapMat);
  pbCapBot.position.set(0.04, -0.16, 0);
  pbCapBot.rotation.z = 0.24;
  const pbStripe = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.08, 16), hazardYellow);
  pbStripe.rotation.z = 0.24;
  const pbLed = new THREE.Mesh(new THREE.SphereGeometry(0.019, 10, 10), new THREE.MeshBasicMaterial({ color: 0xff2233 }));
  pbLed.position.set(0, 0.02, 0.062);
  const pbHand = makeDukeHand(1, true);
  pbHand.position.set(0.035, -0.04, 0.04);
  pbHand.rotation.set(0.15, -0.2, 0.2);
  pipeBombHeld.add(pbCyl, pbCapTop, pbCapBot, pbStripe, pbLed, pbHand);
  pipeBombHeld.position.set(0.24, -0.24, -0.46);

  const pipeDetonator = new THREE.Group();
  const detBody = new THREE.Mesh(createBeveledBoxGeo(0.115, 0.22, 0.078, 0.024, 0.012), gunMetal);
  const detPlate = new THREE.Mesh(createBeveledBoxGeo(0.095, 0.09, 0.082, 0.014, 0.006), hazardYellow);
  detPlate.position.set(0, 0.015, 0);
  const detAntenna = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.011, 0.2, 10), chromeMetal);
  detAntenna.position.set(-0.036, 0.2, 0);
  const detBall = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 8), chromeMetal);
  detBall.position.set(-0.036, 0.3, 0);
  const pipeDetonatorPlunger = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.08, 14), redCapMat);
  pipeDetonatorPlunger.position.set(0.015, 0.14, 0);
  const detLed = new THREE.Mesh(
    new THREE.SphereGeometry(0.016, 10, 10),
    new THREE.MeshBasicMaterial({ color: 0xff2233 }),
  );
  detLed.position.set(-0.022, 0.08, 0.044);
  const detHand = makeDukeHand(1, true);
  detHand.position.set(0.02, -0.05, 0.035);
  pipeDetonator.add(detBody, detPlate, detAntenna, detBall, pipeDetonatorPlunger, detLed, detHand);
  pipeDetonator.position.set(0.22, -0.24, -0.45);
  pipeDetonator.visible = false;

  pipebomb.add(pipeBombHeld, pipeDetonator);
  pipebomb.visible = false;

  // =========================================================================
  // 6. FREEZETHROWER CRYO-PLASMA CANNON — Sleek Rounded Alien Hull & Orbiting Cryo Rings!
  // =========================================================================
  const freezer = new THREE.Group();
  const fBody = new THREE.Mesh(createBeveledBoxGeo(0.16, 0.15, 0.56, 0.055, 0.028), purpleAlienMat);
  fBody.position.set(0, -0.01, -0.04);
  const fShroud = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.078, 0.44, 16), chromeMetal);
  fShroud.rotation.x = Math.PI / 2;
  fShroud.position.set(0, 0.01, -0.44);
  const freezerCoil = new THREE.Group();
  freezerCoil.position.set(0, 0.01, -0.44);
  for (let i = 0; i < 3; i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.084, 0.015, 8, 18), cryoGlowMat);
    ring.position.z = -0.14 + i * 0.13;
    freezerCoil.add(ring);
  }
  const fTank = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.22, 8, 14), cryoGlowMat);
  fTank.rotation.x = Math.PI / 2;
  fTank.position.set(0, 0.1, -0.08);
  const fNozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.065, 0.14, 14), gunMetal);
  fNozzle.rotation.x = Math.PI / 2;
  fNozzle.position.set(0, 0.01, -0.68);
  const fHand = makeDukeHand(1, true);
  fHand.position.set(0.03, -0.1, 0.12);
  freezer.add(fBody, fShroud, freezerCoil, fTank, fNozzle, fHand);
  freezer.position.set(0.24, -0.25, -0.48);
  freezer.visible = false;

  // =========================================================================
  // 7. DUAL-POD DEVASTATOR — Contoured Rounded Micro-Rocket Gauntlets!
  // =========================================================================
  const devastator = new THREE.Group();
  const makeDevPod = (xPos: number, side: -1 | 1) => {
    const pod = new THREE.Group();
    const housing = new THREE.Mesh(createBeveledBoxGeo(0.155, 0.17, 0.56, 0.048, 0.025), hazardYellow);
    housing.position.set(0, 0, -0.14);
    const guard = new THREE.Mesh(createBeveledBoxGeo(0.168, 0.08, 0.32, 0.024, 0.012), gunMetal);
    guard.position.set(0, -0.03, 0.0);
    const face = new THREE.Mesh(createBeveledBoxGeo(0.144, 0.16, 0.08, 0.032, 0.014), gunMetal);
    face.position.set(0, 0, -0.44);
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 2; c++) {
        const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.16, 12), chromeMetal);
        tube.rotation.x = Math.PI / 2;
        tube.position.set((c - 0.5) * 0.068, (r - 0.5) * 0.068, -0.48);
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.021, 0.065, 10), redCapMat);
        tip.rotation.x = -Math.PI / 2;
        tip.position.set((c - 0.5) * 0.068, (r - 0.5) * 0.068, -0.57);
        pod.add(tube, tip);
      }
    }
    const devHand = makeDukeHand(side, true);
    devHand.position.set(side * 0.015, -0.1, 0.06);
    pod.add(housing, guard, face, devHand);
    pod.position.set(xPos, -0.26, -0.46);
    return pod;
  };
  const devastatorLeft = makeDevPod(-0.34, -1);
  const devastatorRight = makeDevPod(0.34, 1);
  devastator.add(devastatorLeft, devastatorRight);
  devastator.visible = false;

  // 8. MICROWAVE SHRINKER
  const shrinker = new THREE.Group();
  const shrBody = new THREE.Mesh(createBeveledBoxGeo(0.18, 0.16, 0.58, 0.05, 0.025), new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.3, metalness: 0.6 }));
  const shrCoil = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.44, 14), new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x059669, emissiveIntensity: 1.6, roughness: 0.15 }));
  shrCoil.rotation.x = Math.PI / 2;
  shrCoil.position.set(0, 0.02, -0.32);
  const shrHand = makeDukeHand(1, true);
  shrHand.position.set(0.03, -0.1, 0.1);
  shrinker.add(shrBody, shrCoil, shrHand);
  shrinker.position.set(0.24, -0.24, -0.48);
  shrinker.visible = false;

  // 9. LASER TRIPBOMB
  const tripbomb = new THREE.Group();
  const tbBox = new THREE.Mesh(createBeveledBoxGeo(0.22, 0.18, 0.14, 0.04, 0.02), hazardYellow);
  const tbLens = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 10), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
  tbLens.position.set(0, 0, 0.08);
  const tbHand = makeDukeHand(1, true);
  tbHand.position.set(0.02, -0.08, 0.06);
  tripbomb.add(tbBox, tbLens, tbHand);
  tripbomb.position.set(0.22, -0.25, -0.45);
  tripbomb.visible = false;

  // =========================================================================
  // 8. ICONIC MIGHTY BOOT QUICK-KICK — Contoured Jeans, Rounded Leather Boot & Steel Toe!
  // =========================================================================
  const bootGroup = new THREE.Group();
  const jeansMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.86, metalness: 0.04 });
  const leatherMat = new THREE.MeshStandardMaterial({ color: 0x1a1715, roughness: 0.48, metalness: 0.25 });
  const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.088, 0.36, 8, 14), jeansMat);
  shin.position.set(0, -0.16, 0.14);
  shin.rotation.x = 0.85;
  const ankle = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.095, 0.18, 14), leatherMat);
  ankle.position.set(0, -0.02, -0.04);
  const foot = new THREE.Mesh(new THREE.SphereGeometry(0.115, 14, 12), leatherMat);
  foot.scale.set(0.84, 0.62, 1.56);
  foot.position.set(0, -0.042, -0.17);
  const steelToe = new THREE.Mesh(new THREE.SphereGeometry(0.092, 14, 10), chromeMetal);
  steelToe.scale.set(0.95, 0.62, 0.9);
  steelToe.position.set(0, -0.048, -0.31);
  const tread = new THREE.Mesh(createBeveledBoxGeo(0.185, 0.042, 0.34, 0.04, 0.015), gripMat);
  tread.position.set(0, -0.105, -0.18);
  bootGroup.add(shin, ankle, foot, steelToe, tread);
  bootGroup.position.set(-0.22, -0.68, -0.45);
  bootGroup.visible = false;

  root.add(pistol, shotgun, chaingun, rpg, pipebomb, freezer, devastator, shrinker, tripbomb, bootGroup);

  return {
    root,
    weapons: { pistol, shotgun, chaingun, rpg, pipebomb, freezer, devastator, shrinker, tripbomb },
    muzzleFlash,
    shotgunPump,
    chaingunBarrels,
    pipeBombHeld,
    pipeDetonator,
    pipeDetonatorPlunger,
    freezerCoil,
    devastatorLeft,
    devastatorRight,
    bootGroup,
  };
}

// ============================================================================
// AUTHENTIC 1996 HOLLYWOOD HOLOCAUST ARCHITECTURAL & STREET PROPS (NON-BLOCKY!)
// ============================================================================

/**
 * Curved Gooseneck Los Angeles Sodium Streetlamp (Fluted Cast-Iron Post + Arched Tube Neck + Domed Shade)
 */
export function createGooseneckLampModel(facingSign: -1 | 1): THREE.Group {
  const g = new THREE.Group();
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x1e2530, roughness: 0.42, metalness: 0.78 });
  const glowMat = new THREE.MeshBasicMaterial({ color: 0xffd685 });

  // Sculpted cast-iron plinth base (LatheGeometry)
  const basePts = [
    new THREE.Vector2(0.28, 0),
    new THREE.Vector2(0.26, 0.25),
    new THREE.Vector2(0.18, 0.42),
    new THREE.Vector2(0.16, 0.72),
    new THREE.Vector2(0.12, 0.9),
  ];
  const base = new THREE.Mesh(new THREE.LatheGeometry(basePts, 12), ironMat);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.12, 4.7, 12), ironMat);
  pole.position.y = 3.2;

  // Curved gooseneck arm
  const armCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 5.45, 0),
    new THREE.Vector3(facingSign * 0.28, 6.08, 0),
    new THREE.Vector3(facingSign * 0.95, 6.18, 0),
    new THREE.Vector3(facingSign * 1.28, 5.82, 0),
  ]);
  const arm = new THREE.Mesh(new THREE.TubeGeometry(armCurve, 14, 0.055, 8, false), ironMat);

  // Domed metal hood + glowing sodium glass diffuser
  const hood = new THREE.Mesh(
    new THREE.SphereGeometry(0.26, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
    ironMat,
  );
  hood.position.set(facingSign * 1.28, 5.74, 0);
  const globe = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), glowMat);
  globe.scale.set(1.1, 0.65, 1.1);
  globe.position.set(facingSign * 1.28, 5.66, 0);

  g.userData.globeMesh = globe;
  g.userData.globeMat = glowMat;
  g.add(base, pole, arm, hood, globe);
  return g;
}

/**
 * Iconic Hollywood Boulevard California Palm Tree (Curved Tapered Trunk + 9 Arched Palm Fronds!)
 */
export function createPalmTreeModel(seed = 1): THREE.Group {
  const g = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4636, roughness: 0.9, metalness: 0.04 });
  const frondMat = new THREE.MeshStandardMaterial({
    color: 0x2f5e2c,
    roughness: 0.72,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });

  const leanX = Math.sin(seed * 3.1) * 0.75;
  const leanZ = Math.cos(seed * 2.3) * 0.75;
  const h = 7.4 + (seed % 3) * 1.1;

  const trunkGeo = createTaperedCurveGeo(
    [
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(leanX * 0.35, h * 0.35, leanZ * 0.35),
      new THREE.Vector3(leanX * 0.85, h * 0.72, leanZ * 0.85),
      new THREE.Vector3(leanX, h, leanZ),
    ],
    0.34,
    0.16,
    14,
    9,
  );
  const trunk = new THREE.Mesh(trunkGeo, trunkMat);
  trunk.castShadow = true;
  g.add(trunk);

  // Crown cluster of 9 gracefully arched sculpted palm fronds!
  const crown = new THREE.Group();
  crown.position.set(leanX, h, leanZ);
  const coconut = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), trunkMat);
  crown.add(coconut);

  const frondShape = new THREE.Shape();
  frondShape.moveTo(0, 0);
  frondShape.quadraticCurveTo(0.42, 0.9, 0.32, 1.9);
  frondShape.quadraticCurveTo(0.16, 2.5, 0, 2.85);
  frondShape.quadraticCurveTo(-0.16, 2.5, -0.32, 1.9);
  frondShape.quadraticCurveTo(-0.42, 0.9, 0, 0);
  const frondGeo = new THREE.ShapeGeometry(frondShape, 6);
  // Bend the frond gracefully downward along its length!
  const fPos = frondGeo.attributes.position;
  for (let i = 0; i < fPos.count; i++) {
    const fy = fPos.getY(i);
    const t = fy / 2.85;
    const droop = -t * t * 1.15;
    const arch = Math.sin(t * Math.PI) * 0.42;
    fPos.setXYZ(i, fPos.getX(i), arch + droop, fy);
  }
  frondGeo.computeVertexNormals();

  const frondCount = 9;
  for (let i = 0; i < frondCount; i++) {
    const ang = (i / frondCount) * Math.PI * 2 + seed * 0.4;
    const frond = new THREE.Mesh(frondGeo, frondMat);
    frond.rotation.y = ang;
    frond.rotation.x = i % 2 === 0 ? -0.18 : 0.14;
    crown.add(frond);
  }
  g.add(crown);
  return g;
}

/**
 * Classic Sculpted Red Cast-Iron Fire Hydrant (LatheGeometry + Side Nozzles)
 */
export function createFireHydrantModel(): THREE.Group {
  const g = new THREE.Group();
  const redMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.44, metalness: 0.42 });
  const silverMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.28, metalness: 0.85 });

  const pts = [
    new THREE.Vector2(0.24, 0.0),
    new THREE.Vector2(0.23, 0.08),
    new THREE.Vector2(0.16, 0.14),
    new THREE.Vector2(0.15, 0.66),
    new THREE.Vector2(0.2, 0.72),
    new THREE.Vector2(0.17, 0.82),
    new THREE.Vector2(0.08, 0.9),
    new THREE.Vector2(0.04, 0.98),
    new THREE.Vector2(0.0, 0.98),
  ];
  const body = new THREE.Mesh(new THREE.LatheGeometry(pts, 14), redMat);
  body.castShadow = true;
  const sideNozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.44, 10), silverMat);
  sideNozzle.rotation.z = Math.PI / 2;
  sideNozzle.position.y = 0.56;
  const frontNozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.16, 10), silverMat);
  frontNozzle.rotation.x = Math.PI / 2;
  frontNozzle.position.set(0, 0.52, 0.14);
  g.add(body, sideNozzle, frontNozzle);
  return g;
}

/**
 * Classic 1996 Rooftop Wooden Water Tower on Steel Legs (Hollywood Skyline Landmark!)
 */
export function createWaterTowerModel(): THREE.Group {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x5c4030, roughness: 0.86, metalness: 0.05 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x2d2a32, roughness: 0.76, metalness: 0.18 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x262c36, roughness: 0.4, metalness: 0.8 });

  // 4 angled steel legs + cross braces
  [
    [-0.95, -0.95],
    [0.95, -0.95],
    [-0.95, 0.95],
    [0.95, 0.95],
  ].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 2.7, 8), ironMat);
    leg.position.set(lx, 1.35, lz);
    leg.rotation.z = lx > 0 ? 0.08 : -0.08;
    leg.rotation.x = lz > 0 ? -0.08 : 0.08;
    g.add(leg);
  });

  // Wooden tank drum + iron tension hoops + conical roof
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.38, 1.42, 2.4, 18), woodMat);
  tank.position.y = 3.85;
  tank.castShadow = true;
  [3.0, 3.6, 4.2, 4.8].forEach((hy) => {
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(1.42, 0.032, 6, 20), ironMat);
    hoop.rotation.x = Math.PI / 2;
    hoop.position.y = hy;
    g.add(hoop);
  });
  const roof = new THREE.Mesh(new THREE.ConeGeometry(1.64, 1.18, 18), roofMat);
  roof.position.y = 5.62;
  const finial = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 0.55, 8), ironMat);
  finial.position.y = 6.38;

  g.add(tank, roof, finial);
  return g;
}

/**
 * Iconic 1996 Starlite Cinema Art-Deco Octagonal Brass & Glass Ticket Booth!
 */
export function createCinemaTicketBoothModel(): THREE.Group {
  const g = new THREE.Group();
  const baseMat = new THREE.MeshStandardMaterial({ color: 0x3b1322, roughness: 0.45, metalness: 0.25 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd9a638, roughness: 0.22, metalness: 0.9 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x8ad8ff,
    roughness: 0.1,
    metalness: 0.25,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const warmGlowMat = new THREE.MeshBasicMaterial({ color: 0xffe094 });

  // Octagonal Art-Deco base counter
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.08, 1.15, 1.05, 8), baseMat);
  plinth.position.y = 0.525;
  plinth.castShadow = true;
  const counterLip = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.16, 0.1, 8), brassMat);
  counterLip.position.y = 1.08;

  // Translucent glass booth enclosure + brass corner mullions
  const glassCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.96, 0.96, 1.45, 8, 1, true), glassMat);
  glassCyl.position.y = 1.84;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 1.5, 8), brassMat);
    post.position.set(Math.cos(a) * 0.98, 1.84, Math.sin(a) * 0.98);
    g.add(post);
  }

  // Ornate stepped Art-Deco domed brass roof + warm glowing interior ceiling lamp
  const roofBand = new THREE.Mesh(new THREE.CylinderGeometry(1.16, 1.12, 0.24, 8), brassMat);
  roofBand.position.y = 2.66;
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(0.95, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5),
    brassMat,
  );
  dome.scale.set(1, 0.6, 1);
  dome.position.y = 2.76;
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), warmGlowMat);
  bulb.position.y = 2.38;

  g.userData.glassMesh = glassCyl;
  g.add(plinth, counterLip, glassCyl, roofBand, dome, bulb);
  return g;
}

/**
 * Curved Sheet-Metal Rooftop HVAC Exhaust Duct Pipe (TubeGeometry Elbow!)
 */
export function createRooftopVentPipeModel(): THREE.Group {
  const g = new THREE.Group();
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x526071, roughness: 0.36, metalness: 0.78 });
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 1.15, 0),
    new THREE.Vector3(0.45, 1.52, 0),
    new THREE.Vector3(0.92, 1.18, 0),
  ]);
  const pipe = new THREE.Mesh(new THREE.TubeGeometry(curve, 14, 0.24, 12, false), metalMat);
  pipe.castShadow = true;
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 0.14, 12), metalMat);
  collar.position.y = 0.07;
  g.add(pipe, collar);
  return g;
}

/**
 * Glowing Holographic Hero Decoy rig that attracts alien AI fire for 10 seconds
 */
export function createHoloDecoyModel(): THREE.Group {
  const root = new THREE.Group();
  const holoBodyMat = new THREE.MeshBasicMaterial({
    color: 0x22d3ee,
    transparent: true,
    opacity: 0.52,
    wireframe: false,
    depthWrite: false,
  });
  const holoWireMat = new THREE.MeshBasicMaterial({
    color: 0x67e8f9,
    transparent: true,
    opacity: 0.82,
    wireframe: true,
  });
  const shadesMat = new THREE.MeshBasicMaterial({
    color: 0x0f172a,
    transparent: true,
    opacity: 0.85,
  });

  const baseRing = new THREE.Mesh(new THREE.TorusGeometry(0.54, 0.04, 8, 24), holoWireMat);
  baseRing.rotation.x = Math.PI / 2;
  baseRing.position.y = 0.06;

  const legL = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.11, 0.78, 8), holoBodyMat);
  legL.position.set(-0.18, 0.4, 0);
  const legR = legL.clone();
  legR.position.x = 0.18;

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.72, 0.36), holoBodyMat);
  torso.position.set(0, 1.16, 0);
  const torsoWire = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.74, 0.38), holoWireMat);
  torsoWire.position.copy(torso.position);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.36, 0.34), holoBodyMat);
  head.position.set(0, 1.72, 0);
  const hair = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.12, 0.36), holoWireMat);
  hair.position.set(0, 1.94, 0);
  const shades = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 0.08), shadesMat);
  shades.position.set(0, 1.74, 0.16);

  const armR = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.62), holoBodyMat);
  armR.position.set(0.42, 1.28, 0.25);

  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.38, 0.56, 2.1, 14, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0x06b6d4,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  beam.position.y = 1.05;

  root.userData.baseRing = baseRing;
  root.add(baseRing, legL, legR, torso, torsoWire, head, hair, shades, armR, beam);
  return root;
}

export interface MultiplayerPlayerRig {
  root: THREE.Group;
  spriteMesh: THREE.Mesh;
  spriteMat: THREE.MeshStandardMaterial;
  spriteGeo: THREE.PlaneGeometry;
  nameplateSprite: THREE.Sprite;
  nameplateMat: THREE.SpriteMaterial;
  nameplateTex: THREE.CanvasTexture;
  callsign: string;
}

function drawNameplateCanvas(name: string, isHost: boolean): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 56;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, c.width, c.height);
  ctx.fillStyle = 'rgba(9, 13, 22, 0.78)';
  ctx.fillRect(8, 8, 240, 40);
  ctx.strokeStyle = isHost ? '#facc15' : '#38bdf8';
  ctx.lineWidth = 3;
  ctx.strokeRect(8, 8, 240, 40);
  ctx.font = 'bold 20px "Courier New", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = isHost ? '#fde047' : '#f8fafc';
  const label = isHost ? `★ ${name}` : name;
  ctx.fillText(label.slice(0, 18), 128, 29);
  return c;
}

export function createMultiplayerPlayerSprite(
  textures: ProceduralTextureSet,
  callsign: string,
  isHost: boolean,
): MultiplayerPlayerRig {
  const root = new THREE.Group();
  const spriteGeo = new THREE.PlaneGeometry(1.75, 2.25);
  const spriteMat = new THREE.MeshStandardMaterial({
    map: textures.enemySpriteAtlas,
    emissive: 0xffffff,
    emissiveMap: textures.enemySpriteAtlas,
    emissiveIntensity: 0.42,
    alphaTest: 0.4,
    transparent: false,
    side: THREE.DoubleSide,
    roughness: 0.9,
    metalness: 0.0,
  });
  const spriteMesh = new THREE.Mesh(spriteGeo, spriteMat);
  spriteMesh.position.set(0, 1.08, 0);
  root.add(spriteMesh);

  const npCanvas = drawNameplateCanvas(callsign, isHost);
  const nameplateTex = new THREE.CanvasTexture(npCanvas);
  nameplateTex.colorSpace = THREE.SRGBColorSpace;
  const nameplateMat = new THREE.SpriteMaterial({
    map: nameplateTex,
    transparent: true,
    depthWrite: false,
  });
  const nameplateSprite = new THREE.Sprite(nameplateMat);
  nameplateSprite.position.set(0, 2.38, 0);
  nameplateSprite.scale.set(1.7, 0.38, 1);
  root.add(nameplateSprite);

  return {
    root,
    spriteMesh,
    spriteMat,
    spriteGeo,
    nameplateSprite,
    nameplateMat,
    nameplateTex,
    callsign,
  };
}

export function updateMultiplayerPlayerSprite(
  rig: MultiplayerPlayerRig,
  camX: number,
  camZ: number,
  yaw: number,
  speedSq: number,
  animTime: number,
  shrunk: boolean,
  invuln: boolean,
): void {
  const dx = camX - rig.root.position.x;
  const dz = camZ - rig.root.position.z;
  const viewAngle = Math.atan2(dx, dz);
  let relAngle = viewAngle - yaw;
  relAngle = ((relAngle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  const dirBin = Math.floor((relAngle + Math.PI / 8) / (Math.PI / 4)) % 8;
  const stride = speedSq > 0.25 ? (Math.floor(animTime * 8) % 2) : 0;
  const col = dirBin * 2 + stride;

  const uMin = (col * ENEMY_ATLAS_CELL + 2) / (ENEMY_ATLAS_COLS * ENEMY_ATLAS_CELL);
  const uMax = ((col + 1) * ENEMY_ATLAS_CELL - 2) / (ENEMY_ATLAS_COLS * ENEMY_ATLAS_CELL);
  const vMax = 1 - (HERO_ATLAS_ROW * ENEMY_ATLAS_CELL + 2) / (ENEMY_ATLAS_ROWS * ENEMY_ATLAS_CELL);
  const vMin = 1 - ((HERO_ATLAS_ROW + 1) * ENEMY_ATLAS_CELL - 2) / (ENEMY_ATLAS_ROWS * ENEMY_ATLAS_CELL);

  const uv = rig.spriteGeo.attributes.uv as THREE.BufferAttribute;
  uv.setXY(0, uMin, vMax);
  uv.setXY(1, uMax, vMax);
  uv.setXY(2, uMin, vMin);
  uv.setXY(3, uMax, vMin);
  uv.needsUpdate = true;

  // Billboard sprite plane toward camera horizontally
  rig.spriteMesh.rotation.y = Math.atan2(dx, dz);

  // Scale for Shrinker + blink highlight for spawn invulnerability
  const s = shrunk ? 0.42 : 1.0;
  rig.spriteMesh.scale.setScalar(s);
  rig.spriteMesh.position.y = shrunk ? 0.48 : 1.08;
  rig.nameplateSprite.position.y = shrunk ? 1.2 : 2.38;

  if (invuln && Math.floor(animTime * 12) % 2 === 0) {
    rig.spriteMat.emissive.setHex(0x38bdf8);
    rig.spriteMat.emissiveIntensity = 0.85;
  } else {
    rig.spriteMat.emissive.setHex(0xffffff);
    rig.spriteMat.emissiveIntensity = 0.42;
  }
}
