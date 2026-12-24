import * as THREE from 'three';
import type { Team, WeaponId } from './types';

export interface CarVisual {
  root: THREE.Group;
  bodyTilt: THREE.Group;
  wheels: {
    pivot: THREE.Group;
    spin: THREE.Object3D;
    tireMesh: THREE.Mesh;
    hitbox: THREE.Mesh;
    front: boolean;
    baseY: number;
  }[];
  steeringWheel: THREE.Group;
  lightRedMat?: THREE.MeshStandardMaterial;
  lightBlueMat?: THREE.MeshStandardMaterial;
  beaconRed?: THREE.PointLight;
  beaconBlue?: THREE.PointLight;
  brakeLightMat: THREE.MeshStandardMaterial;
  cockpitGroup: THREE.Group;
  exteriorRoof: THREE.Object3D;
  bodyHitbox: THREE.Mesh;
  driverGroup: THREE.Group;
  driverHeadHitbox: THREE.Mesh;
  driverBodyHitbox: THREE.Mesh;
  passengerGroup: THREE.Group;
  passengerHeadHitbox: THREE.Mesh;
  passengerBodyHitbox: THREE.Mesh;
  markerSprite: THREE.Sprite;
  /** Optional real 3D GLB car body mesh attached once loaded. */
  gltfRoot?: THREE.Group;
  /** Per-car translucent window material so player's active windshield clears cleanly in cockpit view. */
  gltfGlassMat?: THREE.MeshPhysicalMaterial;
  /** Normalized GLB cabin offsets used for exact cockpit camera & seated occupant alignment. */
  gltfCabin?: {
    eyeX: number;
    eyeY: number;
    eyeZ: number;
    paxEyeX: number;
    paxEyeY: number;
    paxEyeZ: number;
    dashOffsetY: number;
    dashOffsetZ: number;
  };
  /** Procedural exterior children hidden once gltfRoot is attached. */
  proceduralExterior?: THREE.Object3D[];
  /** Attached 3D GLB character keys inside driver/passenger seats (prevents duplicates). */
  gltfDriverKey?: string;
  gltfPassengerKey?: string;
}

export type CarKind = 'cop_cruiser' | 'vip_suv' | 'robber_coupe';

export interface CarDetailTextures {
  tireTread: THREE.CanvasTexture;
  tireTreadBump: THREE.CanvasTexture;
  grilleMesh: THREE.CanvasTexture;
  modernGrille?: THREE.CanvasTexture;
  headlightLens: THREE.CanvasTexture;
  headlightModern?: THREE.CanvasTexture;
  taillightLens: THREE.CanvasTexture;
  licensePlate: THREE.CanvasTexture;
  brakeRotor: THREE.CanvasTexture;
  copQuarterDecal?: THREE.CanvasTexture;
  leatherDash?: THREE.CanvasTexture;
  leatherBump?: THREE.CanvasTexture;
}

/**
 * Helper: build a smooth beveled car lower-body silhouette extruded along X (centered at X=0).
 * Profile coordinates use (x = forward -Z→+Z, y = height up). After rotateY(-PI/2), +x → -Z (front) or +Z.
 * Specifically: profile uses localX = -z so after rotateY(Math.PI/2), localX becomes -z (front = -Z)!
 */
function buildSculptedBodyGeometry(
  profile: Array<[number, number]>,
  width: number,
  bevel = 0.08
): THREE.BufferGeometry {
  // Round polygon corners automatically with quadratic curves so vehicles look sleek & automotive, never boxy!
  const n = profile.length;
  const shape = new THREE.Shape();
  for (let i = 0; i < n; i++) {
    const prev = profile[(i - 1 + n) % n];
    const curr = profile[i];
    const next = profile[(i + 1) % n];
    const dx1 = prev[0] - curr[0];
    const dy1 = prev[1] - curr[1];
    const dx2 = next[0] - curr[0];
    const dy2 = next[1] - curr[1];
    const len1 = Math.hypot(dx1, dy1) || 1;
    const len2 = Math.hypot(dx2, dy2) || 1;
    const r = Math.min(0.11, len1 * 0.28, len2 * 0.28);
    const p1x = curr[0] + (dx1 / len1) * r;
    const p1y = curr[1] + (dy1 / len1) * r;
    const p2x = curr[0] + (dx2 / len2) * r;
    const p2y = curr[1] + (dy2 / len2) * r;
    if (i === 0) shape.moveTo(p1x, p1y);
    else shape.lineTo(p1x, p1y);
    shape.quadraticCurveTo(curr[0], curr[1], p2x, p2y);
  }
  shape.closePath();

  const innerW = Math.max(0.2, width - bevel * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: innerW,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel * 0.78,
    bevelSegments: 5,
    curveSegments: 12,
  });
  // Center extrusion along Z, then rotate so profile's +X faces -Z (car front)!
  geo.translate(0, 0, -innerW / 2);
  geo.rotateY(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function buildMultiSpokeWheel(
  wheelR: number,
  tireWidth: number,
  matTire: THREE.Material,
  matRim: THREE.Material,
  matDark: THREE.Material,
  matCaliper?: THREE.Material,
  matRotor?: THREE.Material
): { spin: THREE.Group; tireMesh: THREE.Mesh } {
  const spin = new THREE.Group();
  // Main chamfered rubber tire with grooved tread texture
  const tireMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(wheelR, wheelR, tireWidth, 26),
    matTire
  );
  tireMesh.rotation.z = Math.PI / 2;
  tireMesh.castShadow = true;
  spin.add(tireMesh);

  // Subtle curved tire sidewall shoulder rings for rounded automotive profile
  [-tireWidth * 0.44, tireWidth * 0.44].forEach((ox) => {
    const wall = new THREE.Mesh(
      new THREE.TorusGeometry(wheelR * 0.86, tireWidth * 0.14, 10, 26),
      matTire
    );
    wall.rotation.y = Math.PI / 2;
    wall.position.x = ox;
    spin.add(wall);
  });

  // Recessed dark barrel inside wheel
  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(wheelR * 0.65, wheelR * 0.65, tireWidth * 0.94, 20),
    matDark
  );
  barrel.rotation.z = Math.PI / 2;
  spin.add(barrel);

  // Cross-drilled metallic brake rotor visible behind the alloy spokes
  if (matRotor) {
    const rotor = new THREE.Mesh(
      new THREE.CylinderGeometry(wheelR * 0.54, wheelR * 0.54, 0.055, 22),
      matRotor
    );
    rotor.rotation.z = Math.PI / 2;
    rotor.position.x = 0.02;
    spin.add(rotor);
    const rotorMirror = rotor.clone();
    rotorMirror.position.x = -0.02;
    spin.add(rotorMirror);
  }

  // Outer alloy lip ring
  [-tireWidth * 0.46, tireWidth * 0.46].forEach((ox) => {
    const lip = new THREE.Mesh(
      new THREE.TorusGeometry(wheelR * 0.63, 0.026, 10, 24),
      matRim
    );
    lip.rotation.y = Math.PI / 2;
    lip.position.x = ox;
    spin.add(lip);
  });

  // Twin 5-spoke sculpted forged alloy rim
  for (let s = 0; s < 5; s++) {
    const ang = (s / 5) * Math.PI * 2;
    const sp = new THREE.Mesh(new THREE.BoxGeometry(tireWidth + 0.025, 0.044, wheelR * 1.22), matRim);
    sp.rotation.x = ang;
    spin.add(sp);
    const sp2 = new THREE.Mesh(new THREE.BoxGeometry(tireWidth + 0.022, 0.036, wheelR * 1.2), matRim);
    sp2.rotation.x = ang + 0.17;
    spin.add(sp2);
  }
  const hub = new THREE.Mesh(
    new THREE.CylinderGeometry(wheelR * 0.18, wheelR * 0.18, tireWidth + 0.045, 14),
    matRim
  );
  hub.rotation.z = Math.PI / 2;
  spin.add(hub);
  // Subtle lug nut collar
  const lug = new THREE.Mesh(
    new THREE.CylinderGeometry(wheelR * 0.11, wheelR * 0.11, tireWidth + 0.056, 5),
    matDark
  );
  lug.rotation.z = Math.PI / 2;
  spin.add(lug);

  if (matCaliper) {
    const cal = new THREE.Mesh(new THREE.BoxGeometry(0.18, wheelR * 0.38, wheelR * 0.28), matCaliper);
    cal.position.set(0, 0.04, wheelR * 0.34);
    spin.add(cal);
  }
  return { spin, tireMesh };
}

/**
 * Iconic Police Interceptor pressed-steel black wheel with round perimeter vent holes & bright chrome dog-dish center cap!
 */
function buildPoliceSteelieWheel(
  wheelR: number,
  tireWidth: number,
  matTire: THREE.Material,
  matChrome: THREE.Material,
  matSteelBlack: THREE.Material
): { spin: THREE.Group; tireMesh: THREE.Mesh } {
  const spin = new THREE.Group();
  const tireMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(wheelR, wheelR, tireWidth, 28),
    matTire
  );
  tireMesh.rotation.z = Math.PI / 2;
  tireMesh.castShadow = true;
  spin.add(tireMesh);

  // Thick rounded rubber sidewall shoulder rings
  [-tireWidth * 0.44, tireWidth * 0.44].forEach((ox) => {
    const wall = new THREE.Mesh(
      new THREE.TorusGeometry(wheelR * 0.84, tireWidth * 0.16, 12, 28),
      matTire
    );
    wall.rotation.y = Math.PI / 2;
    wall.position.x = ox;
    spin.add(wall);
  });

  // Gloss black pressed-steel dish
  const steelDish = new THREE.Mesh(
    new THREE.CylinderGeometry(wheelR * 0.64, wheelR * 0.64, tireWidth * 0.96, 26),
    matSteelBlack
  );
  steelDish.rotation.z = Math.PI / 2;
  spin.add(steelDish);

  // Rolled outer steel rim lip
  [-tireWidth * 0.47, tireWidth * 0.47].forEach((ox) => {
    const lip = new THREE.Mesh(
      new THREE.TorusGeometry(wheelR * 0.62, 0.024, 10, 26),
      matSteelBlack
    );
    lip.rotation.y = Math.PI / 2;
    lip.position.x = ox;
    spin.add(lip);
  });

  // Subtle recessed dark cooling vent slots around perimeter
  const matHole = new THREE.MeshBasicMaterial({ color: 0x050608 });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, tireWidth + 0.015, 8), matHole);
    hole.rotation.z = Math.PI / 2;
    hole.position.set(0, Math.sin(a) * wheelR * 0.48, Math.cos(a) * wheelR * 0.48);
    spin.add(hole);
  }

  // Iconic bright mirror-chrome domed dog-dish center hubcap!
  const cap = new THREE.Mesh(
    new THREE.CylinderGeometry(wheelR * 0.3, wheelR * 0.34, tireWidth + 0.055, 22),
    matChrome
  );
  cap.rotation.z = Math.PI / 2;
  spin.add(cap);
  const capDome = new THREE.Mesh(
    new THREE.SphereGeometry(wheelR * 0.25, 16, 10),
    matChrome
  );
  capDome.scale.set(0.32, 1.0, 1.0);
  capDome.position.x = tireWidth * 0.51;
  const capDomeL = capDome.clone();
  capDomeL.position.x = -tireWidth * 0.51;
  spin.add(capDome, capDomeL);

  return { spin, tireMesh };
}

export function buildSculptedSeatedDriver(
  drvX: number,
  drvBaseY: number,
  drvZ: number,
  isCop: boolean,
  isVip: boolean,
  civilianPalette?: { shirt: number; skin: number; hair: number }
): THREE.Group {
  const g = new THREE.Group();
  const isCiv = Boolean(civilianPalette);
  const matSuit = new THREE.MeshStandardMaterial({
    color: civilianPalette ? civilianPalette.shirt : isVip ? 0x2a3342 : isCop ? 0x2f6cb0 : 0xa33228,
    roughness: 0.72,
    emissive: civilianPalette ? civilianPalette.shirt : isVip ? 0x1b2330 : isCop ? 0x16385d : 0x45120e,
    emissiveIntensity: 0.22,
  });
  const matVest = new THREE.MeshStandardMaterial({
    color: civilianPalette ? civilianPalette.shirt : isVip ? 0xf8fafc : isCop ? 0x1e293b : 0xeab308,
    roughness: 0.62,
    emissive: isVip ? 0x475569 : isCop ? 0x0b1220 : isCiv ? 0x111827 : 0x422e04,
    emissiveIntensity: 0.16,
  });
  const matSkin = new THREE.MeshStandardMaterial({
    color: civilianPalette ? civilianPalette.skin : isCop || isVip ? 0xf2c9a0 : 0xe0b48a,
    roughness: 0.68,
    emissive: 0x3b2a1c,
    emissiveIntensity: 0.2,
  });
  const matHeadgear = new THREE.MeshStandardMaterial({
    color: civilianPalette ? civilianPalette.hair : isVip ? 0x3d2e20 : isCop ? 0x1e3a5f : 0x242830,
    roughness: 0.56,
    metalness: isCop && !isCiv ? 0.18 : 0.05,
  });

  // Smooth rounded capsule torso & shoulders
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.21, 0.32, 6, 12), matSuit);
  torso.scale.set(1.08, 1.0, 0.74);
  torso.position.set(drvX, drvBaseY + 0.3, drvZ);
  const vest = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.22, 6, 12), matVest);
  vest.scale.set(1.08, 1.0, 0.76);
  vest.position.set(drvX, drvBaseY + 0.32, drvZ);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.08, 0.12, 10), matSkin);
  neck.position.set(drvX, drvBaseY + 0.56, drvZ);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.148, 14, 12), matSkin);
  head.scale.set(0.94, 1.0, 0.98);
  head.position.set(drvX, drvBaseY + 0.68, drvZ - 0.02);

  // Rounded helmet / cap / hair dome with visor brim (sized to sit cleanly under car roofs)
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(0.156, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
    matHeadgear
  );
  dome.position.set(drvX, drvBaseY + 0.695, drvZ - 0.02);
  g.add(torso, vest, neck, head, dome);

  if (isCop && !isCiv) {
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.152, 0.026, 12, 1, false, -0.9, 1.8), matHeadgear);
    brim.position.set(drvX, drvBaseY + 0.705, drvZ - 0.13);
    brim.rotation.x = 0.16;
    g.add(brim);
  }
  if (isVip && !isCiv) {
    const tie = new THREE.Mesh(
      new THREE.BoxGeometry(0.055, 0.26, 0.03),
      new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.35 })
    );
    tie.position.set(drvX, drvBaseY + 0.35, drvZ - 0.16);
    g.add(tie);
  }

  // Smooth rounded arms gripping steering wheel
  [-0.23, 0.23].forEach((ax) => {
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.34, 4, 8), matSuit);
    arm.rotation.x = Math.PI / 2 - 0.26;
    arm.rotation.z = ax > 0 ? 0.12 : -0.12;
    arm.position.set(drvX + ax, drvBaseY + 0.42, drvZ - 0.22);
    g.add(arm);
  });

  return g;
}

export function createCarModel(
  kind: CarKind,
  variantIndex: number,
  contactShadowTex: THREE.CanvasTexture,
  gaugeClusterTex?: THREE.CanvasTexture,
  copLiveryTex?: THREE.CanvasTexture,
  carTex?: CarDetailTextures
): CarVisual {
  const root = new THREE.Group();
  const bodyTilt = new THREE.Group();
  root.add(bodyTilt);

  const isCop = kind === 'cop_cruiser';
  const isVip = kind === 'vip_suv';

  // Classic Black & White Interceptor (Crown Vic) + Sleek Metallic Deep Navy/Crimson/Graphite Modern Sedan (Malibu style)
  const primaryColor = isVip
    ? 0x0d1117
    : isCop
      ? 0x0c1016
      : variantIndex % 3 === 0
        ? 0x1c365c
        : variantIndex % 3 === 1
          ? 0x7d1c22
          : 0x26303d;
  const secondaryColor = isVip
    ? 0xd4af37
    : isCop
      ? 0xf1f5f9
      : 0xd6dee8;

  const matBody = new THREE.MeshPhysicalMaterial({
    color: primaryColor,
    metalness: isVip ? 0.84 : isCop ? 0.72 : 0.8,
    roughness: isVip ? 0.12 : isCop ? 0.13 : 0.15,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    reflectivity: 1.0,
    envMapIntensity: isCop ? 1.55 : 1.65,
  });
  const matAccent = new THREE.MeshPhysicalMaterial({
    color: secondaryColor,
    metalness: isVip ? 0.92 : isCop ? 0.14 : 0.9,
    roughness: isVip ? 0.16 : isCop ? 0.17 : 0.14,
    clearcoat: 0.98,
    clearcoatRoughness: 0.04,
    envMapIntensity: isCop ? 1.28 : 1.55,
  });
  const matCopDoor =
    isCop && copLiveryTex
      ? new THREE.MeshPhysicalMaterial({
          map: copLiveryTex,
          roughness: 0.2,
          metalness: 0.12,
          clearcoat: 0.96,
          clearcoatRoughness: 0.045,
          envMapIntensity: 1.25,
          polygonOffset: true,
          polygonOffsetFactor: -1,
        })
      : matAccent;
  const matQuarterDecal =
    isCop && carTex?.copQuarterDecal
      ? new THREE.MeshStandardMaterial({
          map: carTex.copQuarterDecal,
          transparent: true,
          roughness: 0.28,
          metalness: 0.1,
          polygonOffset: true,
          polygonOffsetFactor: -2,
        })
      : undefined;
  const matTrim = new THREE.MeshStandardMaterial({
    color: 0x11151b,
    roughness: 0.48,
    metalness: 0.45,
    envMapIntensity: 1.15,
  });
  const matSteelWheel = new THREE.MeshStandardMaterial({
    color: 0x12151a,
    roughness: 0.34,
    metalness: 0.72,
    envMapIntensity: 1.25,
  });
  const matSilverAlloy = new THREE.MeshStandardMaterial({
    color: 0xd0d6de,
    roughness: 0.18,
    metalness: 0.9,
    envMapIntensity: 1.5,
  });
  const matChrome = new THREE.MeshStandardMaterial({
    color: 0xeef3f8,
    roughness: 0.07,
    metalness: 0.98,
    envMapIntensity: 1.7,
  });
  const matGlass = new THREE.MeshPhysicalMaterial({
    color: isVip ? 0x0e1824 : 0x142436,
    roughness: 0.025,
    metalness: 0.38,
    clearcoat: 1.0,
    clearcoatRoughness: 0.015,
    envMapIntensity: 1.75,
    transparent: true,
    opacity: isVip ? 0.44 : 0.34,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const matTire = new THREE.MeshStandardMaterial({
    color: carTex ? 0xffffff : 0x15181c,
    map: carTex?.tireTread,
    bumpMap: carTex?.tireTreadBump,
    bumpScale: 0.032,
    roughness: 0.9,
    metalness: 0.04,
  });
  const matRotor = carTex
    ? new THREE.MeshStandardMaterial({
        map: carTex.brakeRotor,
        roughness: 0.28,
        metalness: 0.88,
      })
    : undefined;
  const matGrille = new THREE.MeshStandardMaterial({
    color: carTex ? 0xffffff : 0x14171c,
    map: carTex?.grilleMesh,
    roughness: 0.46,
    metalness: 0.62,
  });
  const matModernGrille = new THREE.MeshStandardMaterial({
    color: carTex?.modernGrille ? 0xffffff : 0x181c22,
    map: carTex?.modernGrille || carTex?.grilleMesh,
    roughness: 0.22,
    metalness: 0.82,
  });
  const matPlate = carTex
    ? new THREE.MeshStandardMaterial({
        map: carTex.licensePlate,
        roughness: 0.32,
        metalness: 0.28,
      })
    : matChrome;
  const matCaliper = new THREE.MeshStandardMaterial({
    color: isCop ? 0x1e293b : isVip ? 0xd97706 : 0x64748b,
    roughness: 0.34,
    metalness: 0.52,
  });
  const useModernHl = !isCop && !isVip && carTex?.headlightModern;
  const matHeadlight = carTex
    ? new THREE.MeshStandardMaterial({
        map: useModernHl ? carTex.headlightModern : carTex.headlightLens,
        emissiveMap: useModernHl ? carTex.headlightModern : carTex.headlightLens,
        emissive: useModernHl ? 0xf0f9ff : 0xfff3d4,
        emissiveIntensity: 1.35,
        roughness: 0.06,
        metalness: 0.28,
      })
    : new THREE.MeshStandardMaterial({
        color: 0xfffbe8,
        emissive: 0xffe6a6,
        emissiveIntensity: 2.2,
        roughness: 0.1,
      });
  const brakeLightMat = carTex
    ? new THREE.MeshStandardMaterial({
        map: carTex.taillightLens,
        emissiveMap: carTex.taillightLens,
        emissive: 0xff2b2b,
        emissiveIntensity: 0.95,
        roughness: 0.14,
        metalness: 0.22,
      })
    : new THREE.MeshStandardMaterial({
        color: 0x991b1b,
        emissive: 0xff2020,
        emissiveIntensity: 0.95,
        roughness: 0.18,
      });
  const matDash = new THREE.MeshStandardMaterial({
    color: carTex?.leatherDash ? 0xffffff : 0x1c2128,
    map: carTex?.leatherDash,
    bumpMap: carTex?.leatherBump,
    bumpScale: 0.018,
    roughness: 0.64,
    metalness: 0.14,
  });
  const matGauge = gaugeClusterTex
    ? new THREE.MeshStandardMaterial({
        map: gaugeClusterTex,
        emissiveMap: gaugeClusterTex,
        emissive: 0xffffff,
        emissiveIntensity: 0.78,
        roughness: 0.28,
      })
    : new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 1.15,
      });

  const width = isVip ? 2.28 : 2.08;
  const length = isVip ? 5.2 : 4.72;
  const roofY = isVip ? 1.98 : 1.66;

  // Soft ground contact shadow
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(width + 1.25, length + 1.25),
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.62,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  root.add(shadow);

  // --- REAL HOLLOW CABIN TUB (front hood + rear deck + floor pan + sculpted outer door panels!) ---
  // Previously a solid extrusion filled the entire interior up to y=1.40, burying drivers & blocking cockpit view!
  const matCarpet = new THREE.MeshStandardMaterial({ color: 0x16191e, roughness: 0.94, metalness: 0.04 });
  const hoodEndZ = isVip ? -0.92 : -0.76;
  const trunkStartZ = isVip ? 1.72 : 1.08;
  const beltY = isVip ? 1.24 : 0.98;

  // Front hood & sculpted engine bay (positive X rotates to -Z = car FRONT!)
  const hoodProfile: Array<[number, number]> = isVip
    ? [
        [0.92, 0.36],
        [2.54, 0.36],
        [2.6, 0.56],
        [2.56, 0.96],
        [2.24, 1.14],
        [1.08, 1.24],
        [0.92, 1.18],
      ]
    : [
        [0.76, 0.3],
        [2.32, 0.3],
        [2.36, 0.44],
        [2.36, 0.68],
        [2.12, 0.88],
        [1.04, 1.0],
        [0.76, 0.96],
      ];
  const hoodMesh = new THREE.Mesh(buildSculptedBodyGeometry(hoodProfile, width - 0.04, 0.095), matBody);
  hoodMesh.castShadow = true;
  hoodMesh.receiveShadow = true;
  bodyTilt.add(hoodMesh);

  // Rear cargo/trunk deck (negative X rotates to +Z = car REAR!)
  const trunkProfile: Array<[number, number]> = isVip
    ? [
        [-2.52, 0.36],
        [-1.72, 0.36],
        [-1.72, 1.18],
        [-2.18, 1.18],
        [-2.52, 1.04],
        [-2.56, 0.56],
      ]
    : [
        [-2.38, 0.46],
        [-2.22, 0.3],
        [-1.08, 0.3],
        [-1.08, 1.0],
        [-1.92, 0.99],
        [-2.32, 0.88],
      ];
  const trunkMesh = new THREE.Mesh(buildSculptedBodyGeometry(trunkProfile, width - 0.04, 0.088), matBody);
  trunkMesh.castShadow = true;
  trunkMesh.receiveShadow = true;
  bodyTilt.add(trunkMesh);

  // Low dark interior floor pan spanning the hollowed cabin
  const floorPan = new THREE.Mesh(
    new THREE.BoxGeometry(width - 0.16, 0.16, length - 0.45),
    matCarpet
  );
  floorPan.position.set(0, 0.44, 0.05);
  floorPan.receiveShadow = true;
  bodyTilt.add(floorPan);

  // Smoothly contoured beveled left & right outer door/fender panels framing the hollow cabin cleanly
  const sideLen = trunkStartZ - hoodEndZ + 0.18;
  const sideZ = (trunkStartZ + hoodEndZ) * 0.5;
  const doorH = beltY - 0.38;
  const doorProfile: Array<[number, number]> = [
    [-sideLen * 0.5, -doorH * 0.5],
    [sideLen * 0.5, -doorH * 0.5],
    [sideLen * 0.5, doorH * 0.5],
    [-sideLen * 0.5, doorH * 0.5],
  ];
  const doorGeo = buildSculptedBodyGeometry(doorProfile, 0.19, 0.052);
  [-1, 1].forEach((side) => {
    // Classic black-and-white police interceptor: white doors contrast against glossy black fenders & rear quarters!
    const outerDoor = new THREE.Mesh(doorGeo, isCop ? matAccent : matBody);
    outerDoor.position.set(side * (width / 2 - 0.075), 0.38 + doorH * 0.5, sideZ);
    outerDoor.castShadow = true;
    outerDoor.receiveShadow = true;
    const innerCard = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, doorH - 0.08, sideLen - 0.08),
      matCarpet
    );
    innerCard.position.set(side * (width / 2 - 0.175), 0.42 + (doorH - 0.08) * 0.5, sideZ);
    bodyTilt.add(outerDoor, innerCard);
  });

  // Low rear cargo bench lip for VIP SUV so rear view feels open & authentic
  if (isVip) {
    const consoleBox = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.44, 2.2), matTrim);
    consoleBox.position.set(0, 0.72, 0.35);
    bodyTilt.add(consoleBox);
  }

  // Subtle sculpted lower rocker skirts & wheel-arch fender flares!
  const wheelX = width / 2 + 0.02;
  const wheelZ = length * 0.31;
  const wheelR = isVip ? 0.44 : 0.38;
  [-1, 1].forEach((side) => {
    const skirt = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.14, wheelZ * 1.48),
      isCop ? matTrim : matBody
    );
    skirt.position.set(side * (width / 2 - 0.04), 0.36, 0);
    bodyTilt.add(skirt);

    [-wheelZ, wheelZ].forEach((wz) => {
      const arch = new THREE.Mesh(
        new THREE.TorusGeometry(wheelR + 0.11, 0.088, 10, 20, Math.PI),
        matBody
      );
      arch.rotation.y = Math.PI / 2;
      arch.position.set(side * (width / 2 - 0.03), wheelR + 0.02, wz);
      bodyTilt.add(arch);
    });
  });

  // --- ROLE-SPECIFIC SCULPTED TRIM, LIVERY & AERODYNAMICS ---
  if (isVip) {
    [-1, 1].forEach((side) => {
      const chromeStrip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, 4.78), matChrome);
      chromeStrip.position.set(side * (width / 2 + 0.01), 0.92, 0);
      const goldLine = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.04, 4.72), matAccent);
      goldLine.position.set(side * (width / 2 + 0.012), 1.0, 0);
      bodyTilt.add(chromeStrip, goldLine);
      // Diplomatic front fender flags
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.34, 8), matChrome);
      mast.position.set(side * 0.96, 1.38, -2.14);
      const pennant = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.13, 0.22), matAccent);
      pennant.position.set(side * 0.96, 1.48, -2.02);
      bodyTilt.add(mast, pennant);
    });
    const suvGrille = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.42, 0.1), matChrome);
    suvGrille.position.set(0, 0.84, -length / 2 + 0.01);
    const bullBar = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, width - 0.36, 10), matTrim);
    bullBar.rotation.z = Math.PI / 2;
    bullBar.position.set(0, 0.62, -length / 2 - 0.12);
    bodyTilt.add(suvGrille, bullBar);
  } else if (isCop) {
    // Classic Black-and-White Police Interceptor: white shield+POLICE doors & black rear quarter 911 decal
    [-1, 1].forEach((side) => {
      const decal = new THREE.Mesh(new THREE.PlaneGeometry(sideLen - 0.06, doorH - 0.02), matCopDoor);
      decal.position.set(side * (width / 2 + 0.022), 0.38 + doorH * 0.5, sideZ);
      decal.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
      bodyTilt.add(decal);

      if (matQuarterDecal) {
        const qDecal = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.28), matQuarterDecal);
        qDecal.position.set(side * (width / 2 + 0.018), 0.82, 1.88);
        qDecal.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
        bodyTilt.add(qDecal);
      }

      // Iconic dual A-pillar mounted police spotlights!
      const spArm = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.22, 8), matTrim);
      spArm.rotation.z = side * 0.9;
      spArm.position.set(side * (width / 2 - 0.06), 1.18, -0.94);
      const spHead = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.088, 0.11, 14), matTrim);
      spHead.rotation.x = Math.PI / 2;
      spHead.position.set(side * (width / 2 + 0.05), 1.24, -0.98);
      const spLens = new THREE.Mesh(
        new THREE.CircleGeometry(0.074, 14),
        new THREE.MeshBasicMaterial({ color: 0xe2e8f0 })
      );
      spLens.rotation.y = Math.PI;
      spLens.position.set(side * (width / 2 + 0.05), 1.24, -1.038);
      bodyTilt.add(spArm, spHead, spLens);
    });

    // Authentic heavy-duty rounded black Crown Vic pushbar / bullbar wrapping the grille
    [-0.48, 0.48].forEach((px) => {
      const upright = new THREE.Mesh(
        buildSculptedBodyGeometry(
          [[-0.08, 0.42], [0.1, 0.42], [0.14, 0.72], [0.06, 0.98], [-0.08, 0.98]],
          0.075,
          0.018
        ),
        matTrim
      );
      upright.position.set(px, 0, -length / 2 - 0.09);
      upright.castShadow = true;
      bodyTilt.add(upright);
    });
    const pushTop = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 1.06, 12), matTrim);
    pushTop.rotation.z = Math.PI / 2;
    pushTop.position.set(0, 0.89, -length / 2 - 0.17);
    const pushMid = pushTop.clone();
    pushMid.position.set(0, 0.65, -length / 2 - 0.19);
    bodyTilt.add(pushTop, pushMid);
  } else {
    // Sleek Modern Metallic Sedan (Malibu-inspired): clean curved sheetmetal, NO bulky wing or hood scoop!
    // Subtle sculpted side character crease + chrome lower bumper fog pockets
    [-1, 1].forEach((side) => {
      const crease = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.028, 3.65), matBody);
      crease.position.set(side * (width / 2 + 0.008), 0.88, -0.05);
      // Lower bumper sculpted fog-light air pocket trim
      const fogBezel = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.06), matTrim);
      fogBezel.position.set(side * (width * 0.35), 0.45, -length / 2 + 0.015);
      const fogTrim = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.022, 0.065), matChrome);
      fogTrim.position.set(side * (width * 0.35), 0.51, -length / 2 + 0.01);
      bodyTilt.add(crease, fogBezel, fogTrim);
    });
    // Subtle integrated rear trunk lip spoiler (sleek, painted body color)
    const trunkLip = new THREE.Mesh(
      buildSculptedBodyGeometry([[-0.1, 0], [0.08, 0], [0.02, 0.055], [-0.08, 0.05]], width - 0.28, 0.018),
      matBody
    );
    trunkLip.position.set(0, 1.03, 2.18);
    bodyTilt.add(trunkLip);
  }

  // Sculpted headlights & LED taillights (Crown Vic wide rectangular chrome lamps vs sleek modern swept lamps)
  const lightX = width * 0.34;
  const hlW = isCop ? 0.52 : 0.48;
  const hlH = isCop ? 0.2 : 0.14;
  const hlBezelGeo = buildSculptedBodyGeometry([[-0.05, -hlH * 0.54], [0.05, -hlH * 0.54], [0.05, hlH * 0.54], [-0.05, hlH * 0.54]], hlW + 0.04, 0.024);
  const hlGeo = buildSculptedBodyGeometry([[-0.055, -hlH * 0.44], [0.055, -hlH * 0.44], [0.055, hlH * 0.44], [-0.055, hlH * 0.44]], hlW, 0.018);
  const tlBezelGeo = buildSculptedBodyGeometry([[-0.05, -0.09], [0.05, -0.09], [0.05, 0.09], [-0.05, 0.09]], 0.58, 0.024);
  const tlGeo = buildSculptedBodyGeometry([[-0.055, -0.065], [0.055, -0.065], [0.055, 0.065], [-0.055, 0.065]], 0.52, 0.02);
  [-lightX, lightX].forEach((hx) => {
    const hlBezel = new THREE.Mesh(hlBezelGeo, matTrim);
    hlBezel.position.set(hx, isVip ? 0.92 : 0.72, -length / 2 + 0.015);
    const hl = new THREE.Mesh(hlGeo, matHeadlight);
    hl.position.set(hx, isVip ? 0.92 : 0.72, -length / 2 + 0.004);
    const tlBezel = new THREE.Mesh(tlBezelGeo, matTrim);
    tlBezel.position.set(hx, isVip ? 0.96 : 0.78, length / 2 - 0.02);
    const tl = new THREE.Mesh(tlGeo, brakeLightMat);
    tl.position.set(hx, isVip ? 0.96 : 0.78, length / 2 - 0.008);
    bodyTilt.add(hlBezel, hl, tlBezel, tl);
  });

  // Front Grille (Crown Vic black honeycomb oval grille vs Malibu dual-tier chrome-louvered trapezoid grille!)
  if (isCop || isVip) {
    const mainGrille = new THREE.Mesh(
      new THREE.BoxGeometry(isVip ? 1.44 : 1.02, isVip ? 0.38 : 0.24, 0.09),
      matGrille
    );
    mainGrille.position.set(0, isVip ? 0.84 : 0.72, -length / 2 + 0.012);
    const grilleFrame = new THREE.Mesh(
      new THREE.BoxGeometry(isVip ? 1.48 : 1.06, isVip ? 0.41 : 0.27, 0.06),
      isCop ? matTrim : matChrome
    );
    grilleFrame.position.set(0, isVip ? 0.84 : 0.72, -length / 2 + 0.02);
    // Subtle front blue oval badge on Crown Vic grille
    if (isCop) {
      const emblem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055, 0.055, 0.03, 14),
        new THREE.MeshStandardMaterial({ color: 0x1d4ed8, metalness: 0.6, roughness: 0.2 })
      );
      emblem.rotation.x = Math.PI / 2;
      emblem.scale.set(1.5, 1.0, 0.85);
      emblem.position.set(0, 0.72, -length / 2 - 0.038);
      bodyTilt.add(emblem);
    }
    const lowerIntake = new THREE.Mesh(
      new THREE.BoxGeometry(width * 0.62, 0.13, 0.08),
      matGrille
    );
    lowerIntake.position.set(0, isVip ? 0.48 : 0.43, -length / 2 + 0.015);
    bodyTilt.add(grilleFrame, mainGrille, lowerIntake);
  } else {
    // Sleek modern dual-tier split chrome-trimmed fascia (exact silhouette from user reference photo!)
    const upperSlot = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.095, 0.08), matTrim);
    upperSlot.position.set(0, 0.71, -length / 2 + 0.01);
    const upperChrome = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.02, 0.088), matChrome);
    upperChrome.position.set(0, 0.665, -length / 2 + 0.008);
    // Gold bowtie-inspired centered emblem bar
    const bowtie = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.042, 0.04),
      new THREE.MeshStandardMaterial({ color: 0xd4a43f, metalness: 0.88, roughness: 0.18 })
    );
    bowtie.position.set(0, 0.71, -length / 2 - 0.036);
    const lowerChromeGrille = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.26, 0.09), matModernGrille);
    lowerChromeGrille.position.set(0, 0.51, -length / 2 + 0.012);
    bodyTilt.add(upperSlot, upperChrome, bowtie, lowerChromeGrille);
  }

  const diffuser = new THREE.Mesh(
    new THREE.BoxGeometry(width * 0.72, 0.16, 0.12),
    matTrim
  );
  diffuser.position.set(0, isVip ? 0.42 : 0.36, length / 2 - 0.01);
  // Subtle glowing full-width rear light strip accent on VIP SUV
  if (isVip) {
    const rearBar = new THREE.Mesh(
      new THREE.BoxGeometry(width * 0.68, 0.032, 0.04),
      brakeLightMat
    );
    rearBar.position.set(0, 0.96, length / 2 + 0.012);
    bodyTilt.add(rearBar);
  }
  // Front & rear stamped license plates
  const plateFront = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.03), matPlate);
  plateFront.position.set(0, isVip ? 0.56 : 0.46, -length / 2 - 0.01);
  const plateRear = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.2, 0.03), matPlate);
  plateRear.position.set(0, isVip ? 0.7 : 0.62, length / 2 + 0.015);
  bodyTilt.add(diffuser, plateFront, plateRear);

  // Recessed side door handles, vertical panel seam lines, and fuel filler cap for unmistakable realism
  [-1, 1].forEach((side) => {
    const sx = side * (width / 2 + 0.014);
    [isVip ? 0.04 : 0.12, isVip ? 0.96 : undefined].forEach((hz) => {
      if (hz === undefined) return;
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.045, 0.2), matChrome);
      handle.position.set(sx, beltY - 0.12, hz);
      bodyTilt.add(handle);
    });
    // Crisp door shut-lines
    [hoodEndZ + 0.12, isVip ? 0.48 : trunkStartZ - 0.08, trunkStartZ - 0.02].forEach((sz) => {
      const seam = new THREE.Mesh(new THREE.BoxGeometry(0.012, doorH - 0.04, 0.018), matTrim);
      seam.position.set(sx, 0.38 + doorH * 0.5, sz);
      bodyTilt.add(seam);
    });
  });

  [-0.58, 0.58].forEach((ex) => {
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.075, 0.28, 14), matChrome);
    tip.rotation.x = Math.PI / 2;
    tip.position.set(ex, 0.36, length / 2 + 0.02);
    const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.06, 12), matTrim);
    hole.rotation.x = Math.PI / 2;
    hole.position.set(ex, 0.36, length / 2 + 0.14);
    bodyTilt.add(tip, hole);
  });

  // --- SLEEK ENCLOSED AUTOMOTIVE ROOF, A/B/C PILLARS & TINTED SIDE/FRONT/REAR GLASS ---
  const exteriorRoof = new THREE.Group();
  const roofProfile: Array<[number, number]> = isVip
    ? [[-2.04, 0], [0.82, 0], [0.74, 0.12], [-1.96, 0.12]]
    : [[-0.92, 0], [0.62, 0], [0.5, 0.11], [-0.78, 0.11]];
  const roof = new THREE.Mesh(
    buildSculptedBodyGeometry(roofProfile, width - 0.24, 0.048),
    isCop ? matAccent : matBody
  );
  roof.position.y = roofY - 0.05;
  roof.castShadow = true;
  roof.receiveShadow = true;
  exteriorRoof.add(roof);

  // Aero shark-fin roof antenna
  const fin = new THREE.Mesh(
    buildSculptedBodyGeometry([[-0.08, 0], [0.08, 0], [-0.04, 0.13]], 0.055, 0.012),
    matTrim
  );
  fin.position.set(0, roofY + 0.06, isVip ? 1.52 : 0.72);
  exteriorRoof.add(fin);

  if (isVip) {
    [-0.86, 0.86].forEach((rx) => {
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 2.55, 10), matChrome);
      rail.rotation.x = Math.PI / 2;
      rail.position.set(rx, roofY + 0.09, 0.58);
      exteriorRoof.add(rail);
    });
  }

  const makePillar = (x: number, y: number, z: number, tiltX: number, h = 0.74, w = 0.08) => {
    const p = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.11), isCop ? matAccent : matBody);
    p.position.set(x, y, z);
    p.rotation.x = tiltX;
    p.castShadow = true;
    exteriorRoof.add(p);
  };
  const px = width / 2 - 0.16;
  const frontGlassH = isVip ? 0.76 : 0.78;
  const rearGlassH = isVip ? 0.78 : 0.8;
  const frontGlassY = isVip ? 1.64 : 1.36;
  const rearGlassY = isVip ? 1.61 : 1.36;
  const frontGlassZ = isVip ? -0.94 : -0.82;
  const rearGlassZ = isVip ? 2.12 : 1.12;
  const frontTilt = isVip ? 0.42 : 0.62;
  const rearTilt = isVip ? -0.26 : -0.66;
  // A-pillars (windshield leans rearward toward +Z as y rises -> positive rotation.x)
  makePillar(-px, frontGlassY, frontGlassZ, frontTilt, frontGlassH, 0.085);
  makePillar(px, frontGlassY, frontGlassZ, frontTilt, frontGlassH, 0.085);
  // B-pillars (center door divider — makes the car read immediately as a solid enclosed sedan/SUV!)
  makePillar(-px, rearGlassY, isVip ? 0.44 : 0.18, 0.0, isVip ? 0.74 : 0.66, 0.09);
  makePillar(px, rearGlassY, isVip ? 0.44 : 0.18, 0.0, isVip ? 0.74 : 0.66, 0.09);
  // C-pillars (rear glass leans forward toward -Z as y rises -> negative rotation.x)
  makePillar(-px, rearGlassY, rearGlassZ, rearTilt, rearGlassH, 0.14);
  makePillar(px, rearGlassY, rearGlassZ, rearTilt, rearGlassH, 0.14);
  // Upper door window frame rails & glossy side glass (clear enough to see drivers/VIP inside!)
  const matSideGlass = new THREE.MeshPhysicalMaterial({
    color: isVip ? 0x111c29 : 0x17293a,
    roughness: 0.03,
    metalness: 0.36,
    clearcoat: 1.0,
    clearcoatRoughness: 0.02,
    envMapIntensity: 1.65,
    transparent: true,
    opacity: isVip ? 0.46 : 0.33,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  [-1, 1].forEach((side) => {
    const sx = side * (width / 2 - 0.14);
    const sideWinLen = isVip ? 2.75 : 1.56;
    const sideWinZ = isVip ? 0.62 : 0.14;
    const sideWinH = isVip ? 0.68 : 0.62;
    const sideGlass = new THREE.Mesh(new THREE.PlaneGeometry(sideWinLen, sideWinH), matSideGlass);
    sideGlass.position.set(sx, beltY + sideWinH * 0.48, sideWinZ);
    sideGlass.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
    exteriorRoof.add(sideGlass);
    // Modern chrome greenhouse window-surround trim on Robber Sedan (and black rubber trim on Cop Cruiser)
    const sillMat = !isCop && !isVip ? matChrome : matTrim;
    const sillTrim = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.036, sideWinLen + 0.14), sillMat);
    sillTrim.position.set(sx + side * 0.022, beltY + 0.012, sideWinZ);
    const upperWinTrim = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.032, sideWinLen - 0.08), sillMat);
    upperWinTrim.position.set(sx + side * 0.015, roofY - 0.075, sideWinZ);
    exteriorRoof.add(sillTrim, upperWinTrim);
  });

  const windshield = new THREE.Mesh(new THREE.PlaneGeometry(width - 0.34, frontGlassH), matGlass);
  windshield.position.set(0, frontGlassY, frontGlassZ);
  windshield.rotation.x = frontTilt;
  exteriorRoof.add(windshield);

  const rearGlass = new THREE.Mesh(new THREE.PlaneGeometry(width - 0.34, rearGlassH), matGlass);
  rearGlass.position.set(0, rearGlassY, rearGlassZ);
  rearGlass.rotation.x = rearTilt;
  exteriorRoof.add(rearGlass);

  // Aero sculpted side mirrors anchored firmly with stalks to both outer door shoulders
  [-1, 1].forEach((side) => {
    const my = isVip ? 1.26 : 1.02;
    const mz = isVip ? -0.68 : -0.58;
    const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.045, 0.065), matTrim);
    stalk.position.set(side * (width / 2 + 0.02), my - 0.02, mz);
    const housing = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), matBody);
    housing.scale.set(1.22, 0.68, 0.62);
    housing.position.set(side * (width / 2 + 0.14), my, mz);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.075), matChrome);
    glass.position.set(side * (width / 2 + 0.14), my, mz + 0.062);
    bodyTilt.add(stalk, housing, glass);
  });

  // Sleek curved emergency lightbar
  let lightRedMat: THREE.MeshStandardMaterial | undefined;
  let lightBlueMat: THREE.MeshStandardMaterial | undefined;
  let beaconRed: THREE.PointLight | undefined;
  let beaconBlue: THREE.PointLight | undefined;

  if (isCop || isVip) {
    const barBase = new THREE.Mesh(
      buildSculptedBodyGeometry([[-0.13, 0], [0.13, 0], [0.09, 0.07], [-0.09, 0.07]], isVip ? 0.94 : 1.28, 0.02),
      matTrim
    );
    barBase.position.set(0, roofY + 0.04, isVip ? -0.25 : 0.04);
    exteriorRoof.add(barBase);

    lightRedMat = new THREE.MeshStandardMaterial({
      color: isVip ? 0xfbbf24 : 0xff2b2b,
      emissive: isVip ? 0xf59e0b : 0xff1e1e,
      emissiveIntensity: 0.45,
      roughness: 0.18,
    });
    lightBlueMat = new THREE.MeshStandardMaterial({
      color: 0x2b7fff,
      emissive: 0x1e6fff,
      emissiveIntensity: 0.45,
      roughness: 0.18,
    });
    const redPod = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.36, 4, 8), lightRedMat);
    redPod.rotation.z = Math.PI / 2;
    redPod.position.set(-0.28, roofY + 0.13, isVip ? -0.25 : 0.04);
    const bluePod = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.36, 4, 8), lightBlueMat);
    bluePod.rotation.z = Math.PI / 2;
    bluePod.position.set(0.28, roofY + 0.13, isVip ? -0.25 : 0.04);
    exteriorRoof.add(redPod, bluePod);

    beaconRed = new THREE.PointLight(isVip ? 0xf59e0b : 0xff2222, 0, 20, 1.5);
    beaconRed.position.set(-0.35, roofY + 0.45, isVip ? -0.25 : 0.04);
    beaconBlue = new THREE.PointLight(0x2277ff, 0, 20, 1.5);
    beaconBlue.position.set(0.35, roofY + 0.45, isVip ? -0.25 : 0.04);
    exteriorRoof.add(beaconRed, beaconBlue);
  }
  bodyTilt.add(exteriorRoof);

  // --- INTERIOR COCKPIT (sleek low-profile rounded dash & recessed gauge binnacle) ---
  const cockpitGroup = new THREE.Group();
  const dashY = isVip ? 1.07 : 0.86;
  const dash = new THREE.Mesh(
    buildSculptedBodyGeometry(
      [
        [-0.3, -0.14],
        [0.3, -0.14],
        [0.24, 0.1],
        [0.14, 0.14],
        [-0.22, 0.12],
        [-0.3, 0.02],
      ],
      width - 0.26,
      0.065
    ),
    matDash
  );
  dash.position.set(0, dashY, isVip ? -0.78 : -0.58);
  cockpitGroup.add(dash);

  // Curved anti-glare gauge binnacle cowl wrapping cleanly around the recessed instrument dials
  const cowlGeo = new THREE.CylinderGeometry(0.18, 0.2, 0.62, 14, 1, true, 0, Math.PI);
  cowlGeo.rotateZ(Math.PI / 2);
  const cowl = new THREE.Mesh(cowlGeo, matDash);
  cowl.scale.set(1, 0.62, 0.82);
  cowl.position.set(-0.42, dashY + 0.125, isVip ? -0.56 : -0.38);
  cockpitGroup.add(cowl);

  const cluster = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.135, 0.03), matGauge);
  cluster.position.set(-0.42, dashY + 0.135, isVip ? -0.54 : -0.36);
  cluster.rotation.x = -0.18;
  cockpitGroup.add(cluster);

  const steeringWheel = new THREE.Group();
  steeringWheel.position.set(-0.42, dashY + 0.055, isVip ? -0.36 : -0.18);
  steeringWheel.rotation.x = -0.38;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.02, 12, 32), matTrim);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.058, 0.035, 18), matDash);
  hub.rotation.x = Math.PI / 2;
  const spokeH = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.022, 0.016), matChrome);
  const spokeV = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.15, 0.016), matChrome);
  spokeV.position.y = -0.075;
  steeringWheel.add(rim, hub, spokeH, spokeV);
  cockpitGroup.add(steeringWheel);

  // Smooth factory-clean panoramic hood, side mirrors, slim A-pillars & top roof header for first-person cockpit view
  // (replaces the close-up GLB mesh triangles so the windshield is crystal-clear with zero jagged edges!)
  const matCockpitPaint = isCop
    ? new THREE.MeshPhysicalMaterial({ color: 0x12161d, metalness: 0.35, roughness: 0.44, clearcoat: 0.18, clearcoatRoughness: 0.28, envMapIntensity: 0.38 })
    : isVip
      ? new THREE.MeshPhysicalMaterial({ color: 0x11151b, metalness: 0.38, roughness: 0.44, clearcoat: 0.18, clearcoatRoughness: 0.28, envMapIntensity: 0.38 })
      : new THREE.MeshPhysicalMaterial({
          color: variantIndex % 2 === 0 ? 0x182b48 : 0x181c23, // Deep metallic navy / matte charcoal without blinding sky glare!
          metalness: 0.38,
          roughness: 0.44,
          clearcoat: 0.18,
          clearcoatRoughness: 0.28,
          envMapIntensity: 0.38,
        });
  const matCockpitTrim = new THREE.MeshStandardMaterial({ color: 0x11151b, roughness: 0.85, metalness: 0.15 });
  const matCockpitMirror = new THREE.MeshStandardMaterial({ color: 0x9fb0c4, roughness: 0.1, metalness: 0.92 });
  const matCockpitGlass = new THREE.MeshPhysicalMaterial({
    color: 0x9cc7e8,
    transparent: true,
    opacity: 0.07,
    roughness: 0.04,
    metalness: 0.05,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  // Sculpted smooth hood visible right ahead of the wiper cowl (gentle power-dome slope down to front nose)
  const cpHoodW = isVip ? 2.02 : 1.88;
  const cpHoodLen = isVip ? 1.55 : 1.62;
  const cpHoodY = dashY + (isVip ? 0.02 : 0.05);
  const cpHood = new THREE.Mesh(
    buildSculptedBodyGeometry(
      [
        [0, 0.0],
        [cpHoodLen, -0.14],
        [cpHoodLen + 0.06, -0.22],
        [0, -0.12],
      ],
      cpHoodW,
      0.06
    ),
    matCockpitPaint
  );
  cpHood.position.set(0, cpHoodY, isVip ? -0.96 : -0.78);
  cockpitGroup.add(cpHood);

  // Subtle hood character creases so the hood reads unmistakably automotive
  [-0.52, 0.52].forEach((cx) => {
    const crease = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.018, cpHoodLen - 0.18), matCockpitPaint);
    crease.position.set(cx, cpHoodY - 0.045, (isVip ? -0.96 : -0.78) - cpHoodLen * 0.48);
    crease.rotation.x = -0.085;
    cockpitGroup.add(crease);
  });

  // Wiper cowl & subtle twin wiper blades parked neatly at base of windshield
  const wiperCowl = new THREE.Mesh(new THREE.BoxGeometry(cpHoodW - 0.04, 0.045, 0.14), matCockpitTrim);
  wiperCowl.position.set(0, cpHoodY + 0.01, isVip ? -0.92 : -0.74);
  cockpitGroup.add(wiperCowl);
  [-0.38, 0.24].forEach((wx) => {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.014, 0.022), matCockpitTrim);
    blade.position.set(wx, cpHoodY + 0.036, isVip ? -0.90 : -0.72);
    blade.rotation.y = 0.09;
    cockpitGroup.add(blade);
  });

  // Slim beveled A-pillars tucked cleanly to the far left/right sides (wide open tactical windshield!)
  const pillarBottomY = dashY + 0.05;
  const pillarTopY = dashY + (isVip ? 0.78 : 0.72);
  const pillarBotZ = isVip ? -0.82 : -0.66;
  const pillarTopZ = isVip ? -0.34 : -0.14;
  const pillarLen = Math.hypot(pillarTopY - pillarBottomY, pillarTopZ - pillarBotZ);
  const pillarTilt = Math.atan2(pillarTopZ - pillarBotZ, pillarTopY - pillarBottomY);
  const pillarX = isVip ? 0.96 : 0.88;
  [-1, 1].forEach((side) => {
    const aPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.046, pillarLen, 10), matCockpitTrim);
    aPillar.position.set(side * (pillarX - 0.02), (pillarBottomY + pillarTopY) * 0.5, (pillarBotZ + pillarTopZ) * 0.5);
    aPillar.rotation.x = pillarTilt;
    aPillar.rotation.z = side * 0.16;
    cockpitGroup.add(aPillar);

    // Side-view mirrors mounted smoothly at base of A-pillars
    const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.04, 0.06), matCockpitTrim);
    stalk.position.set(side * (pillarX + 0.08), pillarBottomY + 0.06, pillarBotZ + 0.16);
    const housing = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 10), matCockpitPaint);
    housing.scale.set(1.25, 0.72, 0.65);
    housing.position.set(side * (pillarX + 0.18), pillarBottomY + 0.08, pillarBotZ + 0.15);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 0.085), matCockpitMirror);
    glass.position.set(side * (pillarX + 0.18), pillarBottomY + 0.08, pillarBotZ + 0.215);
    cockpitGroup.add(stalk, housing, glass);
  });

  // Thin curved upper roof header + slim rear-view mirror stalk (no crushed roof overhang!)
  const header = new THREE.Mesh(new THREE.BoxGeometry((pillarX - 0.12) * 2, 0.075, 0.22), matCockpitTrim);
  header.position.set(0, pillarTopY + 0.025, pillarTopZ + 0.06);
  cockpitGroup.add(header);

  const rvStalk = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.075, 0.022), matCockpitTrim);
  rvStalk.position.set(0, pillarTopY - 0.03, pillarTopZ + 0.02);
  const rvMirror = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.062, 0.028), matCockpitTrim);
  rvMirror.position.set(0, pillarTopY - 0.07, pillarTopZ + 0.03);
  cockpitGroup.add(rvStalk, rvMirror);

  // Subtle panoramic windshield glass plane (zero jagged triangles!)
  const wsPlane = new THREE.Mesh(new THREE.PlaneGeometry((pillarX - 0.04) * 2, pillarLen), matCockpitGlass);
  wsPlane.position.set(0, (pillarBottomY + pillarTopY) * 0.5, (pillarBotZ + pillarTopZ) * 0.5);
  wsPlane.rotation.x = pillarTilt;
  cockpitGroup.add(wsPlane);

  // --- COMPLETE 360° CABIN SHELL (full doors, floor, console, B/C pillars, roof headliner, rear deck & trunk!) ---
  const matDoorCard = new THREE.MeshStandardMaterial({ color: 0x161a20, roughness: 0.88, metalness: 0.1 });
  const matArmrest = new THREE.MeshStandardMaterial({ color: 0x222832, roughness: 0.72, metalness: 0.12 });
  const matHeadliner = new THREE.MeshStandardMaterial({ color: 0x1b2028, roughness: 0.94, metalness: 0.04 });
  const matCpCarpet = new THREE.MeshStandardMaterial({ color: 0x0f1216, roughness: 0.98, metalness: 0.02 });
  const matChromeHandle = new THREE.MeshStandardMaterial({ color: 0xc2cdd8, roughness: 0.25, metalness: 0.88 });

  const cabinRearZ = isVip ? 1.88 : 1.38;
  const cabinFrontZ = pillarBotZ - 0.06;
  const cabinLen = cabinRearZ - cabinFrontZ;
  const cabinMidZ = (cabinFrontZ + cabinRearZ) * 0.5;
  const floorY = isVip ? 0.44 : 0.34;
  const sillY = pillarBottomY - 0.04;
  const cpDoorH = Math.max(0.45, sillY - floorY);
  const sideX = pillarX - 0.01;
  const bPillarZ = isVip ? 0.36 : 0.26;
  const rearTopZ = isVip ? 1.72 : 0.96;

  // Solid cabin floor pan + lower front firewall bulkhead + raised center console tunnel
  const cpFloorPan = new THREE.Mesh(new THREE.BoxGeometry(sideX * 2.04, 0.08, cabinLen + 0.24), matCpCarpet);
  cpFloorPan.position.set(0, floorY, cabinMidZ);
  cockpitGroup.add(cpFloorPan);

  const firewall = new THREE.Mesh(new THREE.BoxGeometry(sideX * 2.04, sillY - floorY + 0.08, 0.12), matCpCarpet);
  firewall.position.set(0, (floorY + sillY) * 0.5, cabinFrontZ - 0.02);
  cockpitGroup.add(firewall);

  const consoleTunnel = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, cabinLen * 0.72), matDoorCard);
  consoleTunnel.position.set(0, floorY + 0.20, cabinFrontZ + cabinLen * 0.38);
  cockpitGroup.add(consoleTunnel);
  const shifterStalk = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 0.16, 8), matChromeHandle);
  shifterStalk.position.set(0, floorY + 0.42, -0.18);
  shifterStalk.rotation.x = -0.12;
  const shifterKnob = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), matTrim);
  shifterKnob.position.set(0, floorY + 0.50, -0.19);
  cockpitGroup.add(shifterStalk, shifterKnob);

  // Solid left & right front + rear doors (inner upholstered card + outer painted beltline lip + armrests + chrome handles + side windows)
  const sideWinH = pillarTopY - sillY;
  const sideWinLen = rearTopZ - pillarTopZ;
  [-1, 1].forEach((side) => {
    const innerX = side * (sideX - 0.04);
    const outerX = side * (sideX + 0.035);

    // Lower door panel (inner trim)
    const doorInner = new THREE.Mesh(new THREE.BoxGeometry(0.09, cpDoorH + 0.08, cabinLen + 0.08), matDoorCard);
    doorInner.position.set(innerX, floorY + (cpDoorH + 0.08) * 0.5, cabinMidZ);
    cockpitGroup.add(doorInner);

    // Painted exterior upper door shoulder & sill cap
    const doorTopLip = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.075, cabinLen + 0.12), matCockpitPaint);
    doorTopLip.position.set(outerX - side * 0.03, sillY + 0.02, cabinMidZ);
    cockpitGroup.add(doorTopLip);

    // Padded door armrest & front/rear chrome interior handles
    const armrest = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.055, cabinLen * 0.82), matArmrest);
    armrest.position.set(innerX - side * 0.045, sillY - 0.18, cabinMidZ + 0.04);
    cockpitGroup.add(armrest);

    [bPillarZ - 0.34, bPillarZ + 0.44].forEach((hz) => {
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.032, 0.12), matChromeHandle);
      handle.position.set(innerX - side * 0.052, sillY - 0.08, hz);
      cockpitGroup.add(handle);
    });

    // Slim beveled B-pillar between front & rear side windows
    const bPillar = new THREE.Mesh(new THREE.BoxGeometry(0.085, sideWinH + 0.08, 0.11), matCockpitTrim);
    bPillar.position.set(side * (sideX - 0.02), (sillY + pillarTopY) * 0.5 + 0.02, bPillarZ);
    bPillar.rotation.z = side * 0.10;
    cockpitGroup.add(bPillar);

    // Sloped C-pillar framing rear quarter & rear window
    const cLen = Math.hypot(sideWinH, cabinRearZ - rearTopZ);
    const cTilt = -Math.atan2(cabinRearZ - rearTopZ, sideWinH);
    const cPillar = new THREE.Mesh(new THREE.BoxGeometry(0.11, cLen + 0.06, 0.16), matCockpitPaint);
    cPillar.position.set(side * (sideX - 0.03), (sillY + pillarTopY) * 0.5 + 0.02, (rearTopZ + cabinRearZ) * 0.5);
    cPillar.rotation.x = cTilt;
    cPillar.rotation.z = side * 0.12;
    cockpitGroup.add(cPillar);

    // Subtle upper door roof rail connecting A-pillar header to C-pillar
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.07, sideWinLen + 0.24), matCockpitTrim);
    rail.position.set(side * (sideX - 0.06), pillarTopY + 0.03, (pillarTopZ + rearTopZ) * 0.5);
    cockpitGroup.add(rail);

    // Crystal-clear tinted side glass pane shaped precisely between A-pillar, roof rail, C-pillar & door sill
    const sgShape = new THREE.Shape();
    sgShape.moveTo(pillarBotZ + 0.03, sillY);
    sgShape.lineTo(cabinRearZ - 0.04, sillY);
    sgShape.lineTo(rearTopZ + 0.02, pillarTopY);
    sgShape.lineTo(pillarTopZ + 0.02, pillarTopY);
    sgShape.closePath();
    const sgGeo = new THREE.ShapeGeometry(sgShape);
    sgGeo.rotateY(-Math.PI / 2);
    const sideGlass = new THREE.Mesh(sgGeo, matCockpitGlass);
    sideGlass.position.set(side * (sideX - 0.015), 0, 0);
    cockpitGroup.add(sideGlass);
  });

  // Full solid ceiling headliner panel spanning seamlessly from front header to rear header
  const roofLen = rearTopZ - pillarTopZ + 0.22;
  const roofPanel = new THREE.Mesh(new THREE.BoxGeometry((sideX - 0.04) * 2, 0.065, roofLen), matHeadliner);
  roofPanel.position.set(0, pillarTopY + 0.04, (pillarTopZ + rearTopZ) * 0.5 + 0.04);
  cockpitGroup.add(roofPanel);

  // Rear header bar framing top of rear window
  const rearHeader = new THREE.Mesh(new THREE.BoxGeometry((sideX - 0.06) * 2, 0.08, 0.14), matCockpitTrim);
  rearHeader.position.set(0, pillarTopY + 0.02, rearTopZ);
  cockpitGroup.add(rearHeader);

  // Rear bulkhead wall + parcel shelf + painted trunk decklid behind rear window (closes the entire back of the car!)
  const rearBulkhead = new THREE.Mesh(new THREE.BoxGeometry(sideX * 2.02, cpDoorH + 0.10, 0.14), matDoorCard);
  rearBulkhead.position.set(0, floorY + (cpDoorH + 0.10) * 0.5, cabinRearZ);
  cockpitGroup.add(rearBulkhead);

  if (!isVip) {
    const parcelShelf = new THREE.Mesh(new THREE.BoxGeometry(sideX * 1.9, 0.06, 0.48), matCpCarpet);
    parcelShelf.position.set(0, sillY + 0.01, cabinRearZ + 0.18);
    const trunkLid = new THREE.Mesh(
      buildSculptedBodyGeometry([[0, 0], [1.14, -0.06], [1.18, -0.20], [0, -0.16]], cpHoodW * 0.96, 0.05),
      matCockpitPaint
    );
    trunkLid.rotation.y = Math.PI;
    trunkLid.position.set(0, sillY + 0.02, cabinRearZ + 0.06);
    cockpitGroup.add(parcelShelf, trunkLid);
  }

  // Subtle tinted rear window glass closing the rear greenhouse cleanly
  const rGlassLen = Math.hypot(sideWinH, cabinRearZ - rearTopZ);
  const rGlassTilt = -Math.atan2(cabinRearZ - rearTopZ, sideWinH);
  const cpRearGlass = new THREE.Mesh(new THREE.PlaneGeometry((sideX - 0.08) * 2, rGlassLen), matCockpitGlass);
  cpRearGlass.position.set(0, (sillY + pillarTopY) * 0.5, (rearTopZ + cabinRearZ) * 0.5);
  cpRearGlass.rotation.x = rGlassTilt;
  cockpitGroup.add(cpRearGlass);

  // Sculpted front bucket seats + headrests
  [-0.44, 0.44].forEach((sx) => {
    const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.11, 0.48), matArmrest);
    cushion.position.set(sx, floorY + 0.18, 0.28);
    const seatBack = new THREE.Mesh(new THREE.CapsuleGeometry(0.20, 0.34, 6, 12), matTrim);
    seatBack.scale.set(1.12, 1.0, 0.38);
    seatBack.position.set(sx, dashY - 0.10, 0.50);
    seatBack.rotation.x = 0.18;
    const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.10), matArmrest);
    headrest.position.set(sx, dashY + 0.28, 0.56);
    cockpitGroup.add(cushion, seatBack, headrest);
  });

  // Sculpted rear bench seat + backrest + headrests
  const rearCushion = new THREE.Mesh(new THREE.BoxGeometry(sideX * 1.72, 0.14, 0.48), matArmrest);
  rearCushion.position.set(0, floorY + 0.20, cabinRearZ - 0.42);
  const rearBack = new THREE.Mesh(new THREE.BoxGeometry(sideX * 1.72, 0.52, 0.16), matTrim);
  rearBack.position.set(0, floorY + 0.48, cabinRearZ - 0.14);
  rearBack.rotation.x = 0.16;
  cockpitGroup.add(rearCushion, rearBack);
  [-0.48, 0.48].forEach((hx) => {
    const rh = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.15, 0.10), matArmrest);
    rh.position.set(hx, sillY + 0.08, cabinRearZ - 0.08);
    cockpitGroup.add(rh);
  });

  bodyTilt.add(cockpitGroup);

  // --- VISIBLE SCULPTED SEATED HUMAN DRIVER (uniformed Cop chauffeur drives the VIP SUV!) ---
  const drvX = -0.42;
  const drvZ = isVip ? 0.18 : 0.28;
  const drvBaseY = isVip ? 0.72 : 0.56;
  const driverGroup = buildSculptedSeatedDriver(drvX, drvBaseY, drvZ, isCop || isVip, false);
  bodyTilt.add(driverGroup);

  // Shootable driver head & body hitboxes aligned to visible driver
  const driverHeadHitbox = new THREE.Mesh(
    new THREE.SphereGeometry(0.32, 8, 8),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  driverHeadHitbox.position.set(drvX, drvBaseY + 0.68, drvZ - 0.02);
  bodyTilt.add(driverHeadHitbox);

  const driverBodyHitbox = new THREE.Mesh(
    new THREE.BoxGeometry(0.68, 0.72, 0.56),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  driverBodyHitbox.position.set(drvX, drvBaseY + 0.3, drvZ);
  bodyTilt.add(driverBodyHitbox);

  // --- VISIBLE SEATED VIP PASSENGER (rear-right seat inside Armored VIP SUV) ---
  const paxX = 0.44;
  const paxZ = isVip ? 1.02 : 0.95;
  const passengerGroup = buildSculptedSeatedDriver(paxX, drvBaseY, paxZ, true, true);
  passengerGroup.visible = isVip;
  bodyTilt.add(passengerGroup);

  const passengerHeadHitbox = new THREE.Mesh(
    new THREE.SphereGeometry(0.33, 8, 8),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  passengerHeadHitbox.position.set(paxX, drvBaseY + 0.68, paxZ - 0.02);
  bodyTilt.add(passengerHeadHitbox);

  const passengerBodyHitbox = new THREE.Mesh(
    new THREE.BoxGeometry(0.7, 0.74, 0.58),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  passengerBodyHitbox.position.set(paxX, drvBaseY + 0.3, paxZ);
  bodyTilt.add(passengerBodyHitbox);

  // --- 4 SCULPTED MULTI-SPOKE ALLOY WHEELS + TIRE HITBOXES ---
  const wheelCoords: Array<[number, number, boolean]> = [
    [-wheelX, -wheelZ, true],
    [wheelX, -wheelZ, true],
    [-wheelX, wheelZ, false],
    [wheelX, wheelZ, false],
  ];
  const wheels: CarVisual['wheels'] = [];

  wheelCoords.forEach(([wx, wz, front]) => {
    const pivot = new THREE.Group();
    pivot.position.set(wx, wheelR, wz);
    const { spin, tireMesh } = isCop
      ? buildPoliceSteelieWheel(wheelR, 0.32, matTire, matChrome, matSteelWheel)
      : buildMultiSpokeWheel(wheelR, 0.32, matTire, isVip ? matChrome : matSilverAlloy, matTrim, matCaliper, matRotor);
    pivot.add(spin);

    const hitbox = new THREE.Mesh(
      new THREE.SphereGeometry(wheelR * 1.04, 8, 8),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    pivot.add(hitbox);

    root.add(pivot);
    wheels.push({ pivot, spin, tireMesh, hitbox, front, baseY: wheelR });
  });

  const bodyHitbox = new THREE.Mesh(
    new THREE.BoxGeometry(width + 0.14, roofY, length + 0.15),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  bodyHitbox.position.set(0, roofY / 2, 0);
  root.add(bodyHitbox);

  // Fog-immune 3D fallback marker sprite (main razor-sharp arrows are rendered via 2D screen projection!)
  const markerMat = new THREE.SpriteMaterial({
    transparent: true,
    depthTest: false,
    depthWrite: false,
    fog: false,
    toneMapped: false,
  });
  const markerSprite = new THREE.Sprite(markerMat);
  markerSprite.position.set(0, roofY + 2.0, 0);
  markerSprite.renderOrder = 25;
  markerSprite.visible = false;
  root.add(markerSprite);

  return {
    root,
    bodyTilt,
    wheels,
    steeringWheel,
    lightRedMat,
    lightBlueMat,
    beaconRed,
    beaconBlue,
    brakeLightMat,
    cockpitGroup,
    exteriorRoof,
    bodyHitbox,
    driverGroup,
    driverHeadHitbox,
    driverBodyHitbox,
    passengerGroup,
    passengerHeadHitbox,
    passengerBodyHitbox,
    markerSprite,
  };
}

export type CivilianKind = 'car' | 'truck_ramp' | 'motorcycle';

export interface CivilianCarVisual {
  root: THREE.Group;
  body: THREE.Group;
  wheels: THREE.Object3D[];
  bodyHitbox: THREE.Mesh;
  kind: CivilianKind;
  /** Procedural cab sub-group for truck_ramp so semi_tractor.glb swaps only the cab while keeping the steel ramp trailer. */
  cabGroup?: THREE.Group;
  /** Tracked flag so GLB models are only attached once per civilian vehicle. */
  gltfAttached?: boolean;
  /** Optional procedural rider/body group to preserve (used for motorcycle rider silhouette on top of motorcycle.glb). */
  riderGroup?: THREE.Group;
  /** Seated occupant slot metadata so real 3D civilian GLB models can swap in cleanly once loaded. */
  civDriverSlot?: { x: number; y: number; z: number };
  civDriverGltfAttached?: boolean;
  civDriverFallback?: THREE.Group;
}

const CIV_COLORS = [
  0xeef2f5, // pearl white
  0x9aa4ae, // metallic silver
  0x8f2424, // burgundy
  0x24496e, // slate blue
  0x3d5945, // pine green
  0xc7b296, // champagne beige
  0x333940, // graphite
];

export function createCivilianCarModel(
  variantIndex: number,
  contactShadowTex: THREE.CanvasTexture,
  kind: CivilianKind = 'car',
  carTex?: CarDetailTextures
): CivilianCarVisual {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const color = CIV_COLORS[variantIndex % CIV_COLORS.length];
  const matTrim = new THREE.MeshStandardMaterial({ color: 0x1d2228, roughness: 0.72 });
  const matTire = new THREE.MeshStandardMaterial({
    color: carTex ? 0xffffff : 0x16181c,
    map: carTex?.tireTread,
    bumpMap: carTex?.tireTreadBump,
    bumpScale: 0.028,
    roughness: 0.9,
  });
  const matRotor = carTex
    ? new THREE.MeshStandardMaterial({ map: carTex.brakeRotor, roughness: 0.3, metalness: 0.85 })
    : undefined;
  const matGrille = new THREE.MeshStandardMaterial({
    color: carTex ? 0xffffff : 0x14171c,
    map: carTex?.grilleMesh,
    roughness: 0.5,
    metalness: 0.6,
  });
  const matPlate = carTex
    ? new THREE.MeshStandardMaterial({ map: carTex.licensePlate, roughness: 0.34, metalness: 0.28 })
    : new THREE.MeshStandardMaterial({ color: 0xe6ecf2, metalness: 0.7, roughness: 0.24 });
  const matRim = new THREE.MeshStandardMaterial({ color: 0xd0d6dc, metalness: 0.85, roughness: 0.2 });
  const matChrome = new THREE.MeshStandardMaterial({ color: 0xe6ecf2, metalness: 0.94, roughness: 0.14 });
  const matHead = carTex
    ? new THREE.MeshStandardMaterial({
        map: carTex.headlightLens,
        emissiveMap: carTex.headlightLens,
        emissive: 0xffe9b0,
        emissiveIntensity: 1.25,
        roughness: 0.08,
      })
    : new THREE.MeshStandardMaterial({
        color: 0xfff8dc,
        emissive: 0xffe4a0,
        emissiveIntensity: 1.6,
      });
  const matTail = carTex
    ? new THREE.MeshStandardMaterial({
        map: carTex.taillightLens,
        emissiveMap: carTex.taillightLens,
        emissive: 0xff2b2b,
        emissiveIntensity: 0.95,
        roughness: 0.14,
      })
    : new THREE.MeshStandardMaterial({
        color: 0xaa2222,
        emissive: 0xff2b2b,
        emissiveIntensity: 1.0,
      });
  const matAmber = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.9,
  });
  const matGlass = new THREE.MeshPhysicalMaterial({
    color: 0x22364a,
    roughness: 0.08,
    metalness: 0.3,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
  });

  const wheels: THREE.Object3D[] = [];

  if (kind === 'truck_ramp') {
    // --- 18-WHEELER CAR-HAULER WITH RIDEABLE REAR STUNT RAMP! ---
    // Orientation: front of cab faces -Z, rear ramp drops to ground at +Z!
    const cabColor = variantIndex % 2 === 0 ? 0x1e3a5f : 0x7f1d1d;
    const matCab = new THREE.MeshPhysicalMaterial({
      color: cabColor,
      metalness: 0.55,
      roughness: 0.3,
      clearcoat: 0.8,
    });
    const matSteelDeck = new THREE.MeshStandardMaterial({
      color: 0x454c54,
      metalness: 0.65,
      roughness: 0.55,
    });
    const matHazardRail = new THREE.MeshStandardMaterial({
      color: 0xeab308,
      roughness: 0.5,
      metalness: 0.2,
    });

    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(3.8, 15.8),
      new THREE.MeshBasicMaterial({
        map: contactShadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.54,
      })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.set(0, 0.03, 0);
    root.add(shadow);

    const cabGroup = new THREE.Group();
    body.add(cabGroup);

    // Sculpted aerodynamic tractor hood, rounded sleeper cab & sloped wind fairing (no stacked cubes!)
    const hood = new THREE.Mesh(
      buildSculptedBodyGeometry(
        [[4.9, 0.62], [6.98, 0.62], [6.98, 1.72], [6.76, 1.9], [4.9, 1.96]],
        2.36,
        0.12
      ),
      matCab
    );
    hood.castShadow = true;
    hood.receiveShadow = true;
    const grilleBezel = new THREE.Mesh(new THREE.BoxGeometry(1.88, 1.16, 0.12), matChrome);
    grilleBezel.position.set(0, 1.22, -6.96);
    const grille = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.96, 0.14), matGrille);
    grille.position.set(0, 1.22, -6.98);
    const bumper = new THREE.Mesh(
      buildSculptedBodyGeometry([[-0.18, -0.22], [0.18, -0.22], [0.18, 0.22], [-0.18, 0.22]], 2.58, 0.06),
      matChrome
    );
    bumper.position.set(0, 0.62, -6.98);
    const truckPlate = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.22, 0.04), matPlate);
    truckPlate.position.set(0, 0.62, -7.15);
    const cab = new THREE.Mesh(
      buildSculptedBodyGeometry(
        [[2.82, 1.1], [5.08, 1.1], [5.04, 2.95], [4.76, 3.22], [2.88, 3.22]],
        2.48,
        0.14
      ),
      matCab
    );
    cab.castShadow = true;
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(2.18, 0.72, 0.1), matGlass);
    windshield.position.set(0, 2.48, -5.06);
    // Heavy chrome trucker side mirrors & twin polished side diesel tanks
    [-1, 1].forEach((side) => {
      const mArm = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, 0.06), matChrome);
      mArm.position.set(side * 1.38, 2.38, -4.78);
      const mHousing = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.56, 0.12), matChrome);
      mHousing.position.set(side * 1.54, 2.36, -4.78);
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 1.65, 16), matChrome);
      tank.rotation.x = Math.PI / 2;
      tank.position.set(side * 1.15, 0.72, -3.95);
      cabGroup.add(mArm, mHousing, tank);
    });
    cabGroup.add(grilleBezel, truckPlate);
    const deflector = new THREE.Mesh(
      buildSculptedBodyGeometry(
        [[3.55, 3.16], [4.88, 3.16], [4.4, 3.55], [3.55, 3.74]],
        2.32,
        0.08
      ),
      matCab
    );
    // Dual vertical chrome exhaust stacks
    [-1.28, 1.28].forEach((ex) => {
      const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.4, 8), matChrome);
      stack.position.set(ex, 2.35, -3.15);
      cabGroup.add(stack);
    });
    // Headlights & roof marker lights
    [-0.86, 0.86].forEach((lx) => {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.22, 0.1), matHead);
      hl.position.set(lx, 0.96, -7.0);
      cabGroup.add(hl);
    });
    [-0.85, 0, 0.85].forEach((lx) => {
      const mk = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.12), matAmber);
      mk.position.set(lx, 3.24, -5.0);
      cabGroup.add(mk);
    });
    cabGroup.add(hood, grille, bumper, cab, windshield, deflector);

    // Steel chassis frame under cab & trailer
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.36, 9.4), matTrim);
    frame.position.set(0, 0.78, -2.1);
    body.add(frame);

    // Flatbed upper deck (z = -2.8 .. +2.5, height y = 1.48)
    const deck = new THREE.Mesh(new THREE.BoxGeometry(2.68, 0.24, 5.4), matSteelDeck);
    deck.position.set(0, 1.36, -0.1);
    deck.castShadow = true;
    deck.receiveShadow = true;
    body.add(deck);

    // Rear angled stunt ramp (flush with road y=0.04 at z=+7.3, rises smoothly to y=1.48 at z=+2.5!)
    const rampLen = 4.8;
    const rampH = 1.44;
    const rampHyp = Math.hypot(rampLen, rampH);
    const rampAngle = Math.atan2(rampH, rampLen);
    const rampDeck = new THREE.Mesh(new THREE.BoxGeometry(2.68, 0.18, rampHyp), matSteelDeck);
    rampDeck.position.set(0, rampH * 0.5 + 0.04, 2.55 + rampLen * 0.5);
    rampDeck.rotation.x = rampAngle;
    rampDeck.castShadow = true;
    rampDeck.receiveShadow = true;
    body.add(rampDeck);

    // High-visibility amber hazard side rails & chevron lip so players read the ramp instantly!
    [-1.32, 1.32].forEach((rx) => {
      const flatRail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 5.4), matHazardRail);
      flatRail.position.set(rx, 1.56, -0.1);
      const rampRail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, rampHyp), matHazardRail);
      rampRail.position.set(rx, rampH * 0.5 + 0.14, 2.55 + rampLen * 0.5);
      rampRail.rotation.x = rampAngle;
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.12), matTail);
      tail.position.set(rx * 0.85, 0.55, 7.25);
      const amberTip = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.24), matAmber);
      amberTip.position.set(rx, 0.26, 7.22);
      body.add(flatRail, rampRail, tail, amberTip);
    });
    // Glowing amber edge beacons at the top launch lip of the deck
    [-1.08, 0, 1.08].forEach((lx) => {
      const lip = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 0.25), matAmber);
      lip.position.set(lx, 1.52, -2.7);
      body.add(lip);
    });

    // Truck wheels (10 axles feel — steer front + dual drive + dual trailer)
    const wr = 0.52;
    [
      [-1.18, -6.1],
      [1.18, -6.1],
      [-1.18, -3.5],
      [1.18, -3.5],
      [-1.18, -2.2],
      [1.18, -2.2],
      [-1.18, 1.2],
      [1.18, 1.2],
      [-1.18, 2.4],
      [1.18, 2.4],
    ].forEach(([wx, wz]) => {
      const wGrp = new THREE.Group();
      wGrp.position.set(wx, wr, wz);
      const { spin } = buildMultiSpokeWheel(wr, 0.36, matTire, matChrome, matTrim);
      wGrp.add(spin);
      body.add(wGrp);
      wheels.push(wGrp);
    });

    const bodyHitbox = new THREE.Mesh(
      new THREE.BoxGeometry(2.75, 2.9, 13.8),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    bodyHitbox.position.set(0, 1.5, -0.2);
    root.add(bodyHitbox);

    return { root, body, wheels, bodyHitbox, kind, cabGroup };
  }

  if (kind === 'motorcycle') {
    // --- NIMBLE CIVILIAN SPORT MOTORCYCLE + VISIBLE RIDER ---
    const bikeColor = variantIndex % 3 === 0 ? 0xdc2626 : variantIndex % 3 === 1 ? 0x2563eb : 0xf59e0b;
    const matFairing = new THREE.MeshPhysicalMaterial({
      color: bikeColor,
      metalness: 0.62,
      roughness: 0.24,
      clearcoat: 0.9,
    });
    const matJacket = new THREE.MeshStandardMaterial({
      color: variantIndex % 2 === 0 ? 0x1f2937 : 0x451a03,
      roughness: 0.85,
    });
    const matHelmet = new THREE.MeshPhysicalMaterial({
      color: variantIndex % 2 === 0 ? 0xf8fafc : 0x111827,
      roughness: 0.16,
      metalness: 0.3,
      clearcoat: 1.0,
    });

    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.15, 2.75),
      new THREE.MeshBasicMaterial({
        map: contactShadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.44,
      })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.03;
    root.add(shadow);

    // Sleek chassis, tank, front fairing & exhaust
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.46, 1.15), matTrim);
    chassis.position.set(0, 0.56, 0.05);
    const tank = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.32, 0.68), matFairing);
    tank.position.set(0, 0.86, -0.18);
    const cowl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.45), matFairing);
    cowl.position.set(0, 0.94, -0.58);
    cowl.rotation.x = 0.35;
    const windscreen = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.28, 0.06), matGlass);
    windscreen.position.set(0, 1.18, -0.55);
    windscreen.rotation.x = -0.55;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.14, 0.62), matTrim);
    seat.position.set(0, 0.82, 0.36);
    const bars = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.06, 0.08), matChrome);
    bars.position.set(0, 1.02, -0.44);
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.72, 8), matChrome);
    pipe.rotation.x = Math.PI / 2 - 0.15;
    pipe.position.set(0.22, 0.44, 0.48);
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.08), matHead);
    hl.position.set(0, 0.9, -0.82);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.1, 0.08), matTail);
    tl.position.set(0, 0.86, 0.76);
    body.add(chassis, tank, cowl, windscreen, seat, bars, pipe, hl, tl);

    // Visible crouched rider with jacket, jeans, boots & glossy helmet
    const riderGroup = new THREE.Group();
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.34, 4, 8), matJacket);
    torso.position.set(0, 1.24, 0.12);
    torso.rotation.x = -0.35;
    torso.castShadow = true;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.155, 10, 10), matHelmet);
    head.position.set(0, 1.62, -0.02);
    head.castShadow = true;
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.1, 0.1), matTrim);
    visor.position.set(0, 1.63, -0.14);
    riderGroup.add(torso, head, visor);
    body.add(riderGroup);

    const wr = 0.33;
    [
      [0, -0.78],
      [0, 0.78],
    ].forEach(([wx, wz]) => {
      const wGrp = new THREE.Group();
      wGrp.position.set(wx, wr, wz);
      const { spin } = buildMultiSpokeWheel(wr, 0.16, matTire, matRim, matTrim);
      wGrp.add(spin);
      body.add(wGrp);
      wheels.push(wGrp);
    });

    const bodyHitbox = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 1.75, 2.25),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    bodyHitbox.position.set(0, 0.9, 0);
    root.add(bodyHitbox);

    return { root, body, wheels, bodyHitbox, kind, riderGroup };
  }

  // --- STANDARD CIVILIAN SEDAN / MINIVAN ---
  const isVan = variantIndex % 4 === 0;
  const matBody = new THREE.MeshPhysicalMaterial({
    color,
    metalness: 0.58,
    roughness: 0.2,
    clearcoat: 0.98,
    clearcoatRoughness: 0.05,
    envMapIntensity: 1.4,
  });

  const width = isVan ? 2.04 : 1.94;
  const len = isVan ? 4.82 : 4.44;

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(width + 1.0, len + 1.0),
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.48,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  root.add(shadow);

  // Sculpted beveled sedan / minivan lower silhouette
  const profile: Array<[number, number]> = isVan
    ? [
        [-2.32, 0.34],
        [2.26, 0.34],
        [2.42, 0.56],
        [2.38, 1.08],
        [1.82, 1.18],
        [-2.2, 1.2],
        [-2.42, 1.0],
        [-2.42, 0.5],
      ]
    : [
        [-2.14, 0.32],
        [2.08, 0.32],
        [2.24, 0.48],
        [2.2, 0.84],
        [1.64, 0.96],
        [-1.98, 0.98],
        [-2.2, 0.78],
        [-2.2, 0.46],
      ];
  const hull = new THREE.Mesh(buildSculptedBodyGeometry(profile, width, 0.09), matBody);
  hull.castShadow = true;
  hull.receiveShadow = true;
  body.add(hull);

  // Sculpted rounded cabin greenhouse with sloped front & rear glass
  const cabProfile: Array<[number, number]> = isVan
    ? [[-1.98, 1.12], [1.48, 1.12], [1.1, 1.88], [-1.92, 1.88]]
    : [[-1.16, 0.9], [1.02, 0.9], [0.58, 1.54], [-0.88, 1.54]];
  const cabinGlass = new THREE.Mesh(buildSculptedBodyGeometry(cabProfile, width - 0.16, 0.06), matGlass);
  body.add(cabinGlass);

  const roofCapProfile: Array<[number, number]> = isVan
    ? [[-1.92, 1.84], [1.1, 1.84], [1.02, 1.94], [-1.84, 1.94]]
    : [[-0.88, 1.5], [0.58, 1.5], [0.5, 1.58], [-0.8, 1.58]];
  const roofCap = new THREE.Mesh(buildSculptedBodyGeometry(roofCapProfile, width - 0.22, 0.04), matBody);
  body.add(roofCap);

  // Visible casual human driver inside every traffic car (seated cleanly below roof)
  const civShirt = new THREE.MeshStandardMaterial({
    color: variantIndex % 2 === 0 ? 0x64748b : 0xa16207,
    roughness: 0.84,
  });
  const civSkin = new THREE.MeshStandardMaterial({ color: 0xd9b391, roughness: 0.76 });
  const civTorso = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.26, 4, 8), civShirt);
  civTorso.position.set(-0.38, isVan ? 1.24 : 0.92, 0.06);
  const civHead = new THREE.Mesh(new THREE.SphereGeometry(0.142, 10, 10), civSkin);
  civHead.position.set(-0.38, isVan ? 1.54 : 1.22, 0.05);
  body.add(civTorso, civHead);

  [-width * 0.35, width * 0.35].forEach((lx) => {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.15, 0.08), matHead);
    hl.position.set(lx, isVan ? 0.84 : 0.72, -len / 2 + 0.02);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.15, 0.08), matTail);
    tl.position.set(lx, isVan ? 0.86 : 0.76, len / 2 - 0.02);
    body.add(hl, tl);
  });
  // Honeycomb grille, front/rear license plates, side mirrors & sculpted window pillars
  const civGrille = new THREE.Mesh(new THREE.BoxGeometry(width * 0.52, isVan ? 0.26 : 0.2, 0.08), matGrille);
  civGrille.position.set(0, isVan ? 0.74 : 0.62, -len / 2 + 0.02);
  const civPlateF = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.16, 0.03), matPlate);
  civPlateF.position.set(0, isVan ? 0.54 : 0.46, -len / 2 - 0.01);
  const civPlateR = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.17, 0.03), matPlate);
  civPlateR.position.set(0, isVan ? 0.68 : 0.58, len / 2 + 0.015);
  body.add(civGrille, civPlateF, civPlateR);

  [-1, 1].forEach((side) => {
    const sx = side * (width / 2 - 0.12);
    const bPillar = new THREE.Mesh(new THREE.BoxGeometry(0.08, isVan ? 0.76 : 0.62, 0.1), matTrim);
    bPillar.position.set(sx, isVan ? 1.5 : 1.24, isVan ? -0.15 : 0.04);
    const cPillar = new THREE.Mesh(new THREE.BoxGeometry(0.11, isVan ? 0.78 : 0.66, 0.13), matBody);
    cPillar.position.set(sx, isVan ? 1.5 : 1.24, isVan ? 1.18 : 0.88);
    cPillar.rotation.x = isVan ? -0.25 : -0.52;
    const mStalk = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.04, 0.06), matTrim);
    mStalk.position.set(side * (width / 2 + 0.02), isVan ? 1.16 : 0.96, isVan ? -0.82 : -0.68);
    const mCap = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), matBody);
    mCap.scale.set(1.2, 0.65, 0.6);
    mCap.position.set(side * (width / 2 + 0.12), isVan ? 1.18 : 0.98, isVan ? -0.82 : -0.68);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.04, 0.18), matChrome);
    handle.position.set(side * (width / 2 + 0.015), isVan ? 1.05 : 0.84, 0.15);
    body.add(bPillar, cPillar, mStalk, mCap, handle);
  });

  const wr = 0.35;
  [
    [-width / 2, -len * 0.31],
    [width / 2, -len * 0.31],
    [-width / 2, len * 0.31],
    [width / 2, len * 0.31],
  ].forEach(([wx, wz]) => {
    const wGrp = new THREE.Group();
    wGrp.position.set(wx, wr, wz);
    const { spin } = buildMultiSpokeWheel(wr, 0.25, matTire, matRim, matTrim, undefined, matRotor);
    wGrp.add(spin);
    body.add(wGrp);
    wheels.push(wGrp);
  });

  const bodyHitbox = new THREE.Mesh(
    new THREE.BoxGeometry(width + 0.12, isVan ? 2.0 : 1.5, len + 0.12),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  bodyHitbox.position.set(0, 0.9, 0);
  root.add(bodyHitbox);

  return { root, body, wheels, bodyHitbox, kind };
}

export interface HelicopterVisual {
  root: THREE.Group;
  mainRotor: THREE.Group;
  tailRotor: THREE.Group;
  beaconLight: THREE.PointLight;
  beaconMat: THREE.MeshStandardMaterial;
}

export function createHelicopterModel(contactShadowTex: THREE.CanvasTexture): HelicopterVisual {
  const root = new THREE.Group();

  const matHull = new THREE.MeshPhysicalMaterial({
    color: 0x1b2b3e,
    metalness: 0.68,
    roughness: 0.24,
    clearcoat: 0.92,
  });
  const matStripe = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.34,
    metalness: 0.25,
  });
  const matTrim = new THREE.MeshStandardMaterial({
    color: 0x1c2026,
    roughness: 0.5,
    metalness: 0.72,
  });
  const matGlass = new THREE.MeshPhysicalMaterial({
    color: 0x26415c,
    roughness: 0.06,
    metalness: 0.5,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.68,
  });
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0x10b981,
    emissive: 0x10b981,
    emissiveIntensity: 2.2,
    roughness: 0.2,
  });

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 14),
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.5,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.05;
  root.add(shadow);

  // Curved landing skids
  [-1.35, 1.35].forEach((sx) => {
    const skid = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 6.2, 10), matTrim);
    skid.rotation.x = Math.PI / 2;
    skid.position.set(sx, 0.14, 0.1);
    root.add(skid);
    [-1.4, 1.4].forEach((sz) => {
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 1.05, 8), matTrim);
      strut.position.set(sx * 0.86, 0.62, sz);
      strut.rotation.z = sx > 0 ? 0.22 : -0.22;
      root.add(strut);
    });
  });

  // Sculpted beveled fuselage silhouette
  const fuseProfile: Array<[number, number]> = [
    [-2.8, 1.35],
    [2.1, 0.95],
    [3.5, 1.1],
    [3.8, 1.75],
    [2.6, 2.75],
    [0.8, 3.05],
    [-2.3, 2.95],
    [-3.1, 2.3],
  ];
  const cabin = new THREE.Mesh(buildSculptedBodyGeometry(fuseProfile, 2.6, 0.22), matHull);
  cabin.castShadow = true;
  root.add(cabin);

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.68, 0.3, 4.9), matStripe);
  stripe.position.set(0, 1.62, 0.2);
  root.add(stripe);

  const canopy = new THREE.Mesh(new THREE.SphereGeometry(1.22, 14, 10), matGlass);
  canopy.scale.set(1.0, 0.72, 1.15);
  canopy.position.set(0, 2.15, -2.55);
  root.add(canopy);

  const turbine = new THREE.Mesh(new THREE.CapsuleGeometry(0.62, 1.8, 6, 12), matTrim);
  turbine.rotation.x = Math.PI / 2;
  turbine.position.set(0, 3.12, 0.45);
  root.add(turbine);

  // Tapered tubular tail boom
  const tailBoom = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.48, 6.4, 12), matHull);
  tailBoom.rotation.x = Math.PI / 2;
  tailBoom.position.set(0, 2.25, 5.4);
  root.add(tailBoom);

  const tailFin = new THREE.Mesh(
    buildSculptedBodyGeometry([[-0.6, 0], [0.6, 0], [0.1, 2.0], [-0.8, 2.0]], 0.22, 0.04),
    matStripe
  );
  tailFin.position.set(0, 2.1, 8.2);
  root.add(tailFin);

  const beaconMesh = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 10), beaconMat);
  beaconMesh.position.set(0, 4.2, 8.4);
  root.add(beaconMesh);
  const beaconLight = new THREE.PointLight(0x10b981, 6, 30, 1.4);
  beaconLight.position.set(0, 4.5, 8.4);
  root.add(beaconLight);

  const mainRotor = new THREE.Group();
  mainRotor.position.set(0, 3.85, 0.2);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.7, 12), matTrim);
  mast.position.y = -0.25;
  const blade1 = new THREE.Mesh(new THREE.BoxGeometry(12.6, 0.07, 0.42), matTrim);
  const blade2 = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.07, 12.6), matTrim);
  mainRotor.add(mast, blade1, blade2);
  root.add(mainRotor);

  const tailRotor = new THREE.Group();
  tailRotor.position.set(0.28, 3.0, 8.35);
  const tb1 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 2.3, 0.2), matTrim);
  const tb2 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.2, 2.3), matTrim);
  tailRotor.add(tb1, tb2);
  root.add(tailRotor);

  return { root, mainRotor, tailRotor, beaconLight, beaconMat };
}

export interface BotVisual {
  root: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  gunArm: THREE.Group;
  headHitbox: THREE.Mesh;
  bodyHitbox: THREE.Mesh;
  muzzlePoint: THREE.Object3D;
  gltfAttached?: boolean;
  shadowMesh?: THREE.Mesh;
}

export function createBotModel(
  team: Team,
  contactShadowTex: THREE.CanvasTexture,
  entityId: string,
  isVip = false
): BotVisual {
  const root = new THREE.Group();
  const isCop = team === 'cops';

  const matUniform = new THREE.MeshStandardMaterial({
    color: isVip ? 0x262930 : isCop ? 0x1e3a5f : 0x3b3532,
    roughness: isVip ? 0.56 : 0.8,
  });
  const matVest = new THREE.MeshStandardMaterial({
    color: isVip ? 0xe5e7eb : isCop ? 0x151e29 : 0x926843,
    roughness: 0.7,
    metalness: 0.14,
  });
  const matSkin = new THREE.MeshStandardMaterial({
    color: isCop || isVip ? 0xd9b391 : 0x22252a,
    roughness: 0.72,
  });
  const matHelmet = new THREE.MeshStandardMaterial({
    color: isVip ? 0xf59e0b : isCop ? 0x1c2836 : 0x992620,
    roughness: 0.48,
    metalness: isVip ? 0.35 : 0.18,
  });
  const matGun = new THREE.MeshStandardMaterial({
    color: 0x22262c,
    roughness: 0.32,
    metalness: 0.85,
  });
  const matBoot = new THREE.MeshStandardMaterial({
    color: 0x15181c,
    roughness: 0.85,
  });

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.15, 1.15),
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.5,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  root.add(shadow);

  const makeLeg = (x: number) => {
    const leg = new THREE.Group();
    leg.position.set(x, 0.82, 0);
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.105, 0.52, 4, 8), matUniform);
    thigh.position.y = -0.36;
    thigh.castShadow = true;
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.15, 0.28), matBoot);
    boot.position.set(0, -0.74, -0.04);
    leg.add(thigh, boot);
    return leg;
  };
  const leftLeg = makeLeg(-0.15);
  const rightLeg = makeLeg(0.15);
  root.add(leftLeg, rightLeg);

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.23, 0.34, 6, 10), matUniform);
  torso.scale.set(1.1, 1, 0.72);
  torso.position.y = 1.14;
  torso.castShadow = true;
  root.add(torso);

  const vest = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.22, 6, 10), matVest);
  vest.scale.set(1.12, 1, 0.76);
  vest.position.y = 1.16;
  root.add(vest);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), matSkin);
  head.position.y = 1.65;
  head.castShadow = true;
  root.add(head);

  const helmet = new THREE.Mesh(
    new THREE.SphereGeometry(0.176, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.56),
    matHelmet
  );
  helmet.position.set(0, 1.67, 0);
  root.add(helmet);

  const leftArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.36, 4, 8), matUniform);
  leftArm.position.set(-0.34, 1.2, -0.14);
  leftArm.rotation.x = 0.65;
  root.add(leftArm);

  const gunArm = new THREE.Group();
  gunArm.position.set(0.3, 1.32, -0.05);
  const armMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.34, 4, 8), matUniform);
  armMesh.rotation.x = Math.PI / 2;
  armMesh.position.set(0, -0.04, -0.18);
  const gunBody = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.13, 0.68), matGun);
  gunBody.position.set(-0.04, -0.02, -0.44);
  const gunMag = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.17, 0.085), matGun);
  gunMag.position.set(-0.04, -0.14, -0.34);
  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.position.set(-0.04, 0.01, -0.82);
  gunArm.add(armMesh, gunBody, gunMag, muzzlePoint);
  root.add(gunArm);

  const headHitbox = new THREE.Mesh(
    new THREE.SphereGeometry(0.24, 8, 8),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  headHitbox.position.set(0, 1.66, 0);
  headHitbox.userData = { botId: entityId, hitbox: 'head' };
  root.add(headHitbox);

  const bodyHitbox = new THREE.Mesh(
    new THREE.BoxGeometry(0.76, 1.44, 0.56),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  bodyHitbox.position.set(0, 0.78, 0);
  bodyHitbox.userData = { botId: entityId, hitbox: 'body' };
  root.add(bodyHitbox);

  return { root, leftLeg, rightLeg, gunArm, headHitbox, bodyHitbox, muzzlePoint, shadowMesh: shadow };
}

export interface ViewmodelHandle {
  group: THREE.Group;
  muzzle: THREE.Object3D;
  restPos: THREE.Vector3;
  adsPos: THREE.Vector3;
}

export function createWeaponViewmodel(weapon: WeaponId, team: Team): ViewmodelHandle {
  const group = new THREE.Group();
  const isCop = team === 'cops';

  // High-contrast PBR weapon material palette (reads crisp under viewmodel studio lighting!)
  const matGunmetal = new THREE.MeshStandardMaterial({
    color: 0x363d46,
    roughness: 0.28,
    metalness: 0.88,
  });
  const matReceiver = new THREE.MeshStandardMaterial({
    color: isCop ? 0x262c35 : 0x2f3136,
    roughness: 0.38,
    metalness: 0.78,
  });
  const matChrome = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.2,
    metalness: 0.94,
  });
  const matPolymer = new THREE.MeshStandardMaterial({
    color: 0x1c2026,
    roughness: 0.78,
    metalness: 0.12,
  });
  const matWood = new THREE.MeshStandardMaterial({
    color: 0x8b4a26,
    roughness: 0.46,
    metalness: 0.08,
  });
  const matTan = new THREE.MeshStandardMaterial({
    color: isCop ? 0x4b535e : 0x6b5b47,
    roughness: 0.62,
    metalness: 0.18,
  });
  const matBrass = new THREE.MeshStandardMaterial({
    color: 0xd4a43f,
    roughness: 0.28,
    metalness: 0.88,
  });
  const matShellRed = new THREE.MeshStandardMaterial({
    color: 0xb91c1c,
    roughness: 0.44,
    metalness: 0.12,
  });
  const matLens = new THREE.MeshPhysicalMaterial({
    color: 0x38bdf8,
    roughness: 0.04,
    metalness: 0.12,
    transparent: true,
    opacity: 0.07,
    depthWrite: false,
  });
  const matSight = new THREE.MeshBasicMaterial({
    color: isCop ? 0x4ade80 : 0xff4d3b,
  });
  const matSleeve = new THREE.MeshStandardMaterial({
    color: isCop ? 0x1e3a5f : 0x3f3734,
    roughness: 0.86,
  });
  const matCuff = new THREE.MeshStandardMaterial({
    color: 0x14181f,
    roughness: 0.82,
  });
  const matGlove = new THREE.MeshStandardMaterial({
    color: 0x1e2126,
    roughness: 0.76,
    metalness: 0.08,
  });
  const matKnuckle = new THREE.MeshStandardMaterial({
    color: 0x323842,
    roughness: 0.48,
    metalness: 0.4,
  });
  const matSkin = new THREE.MeshStandardMaterial({
    color: 0xd6ad8d,
    roughness: 0.72,
  });

  // Helper: contoured side-profile extruded along X (length along Z, height along Y)
  const makeSideExtrude = (
    pts: Array<[number, number]>,
    width: number,
    bevel: number,
    mat: THREE.Material
  ) => {
    const sh = new THREE.Shape();
    sh.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) sh.lineTo(pts[i][0], pts[i][1]);
    sh.closePath();
    const geo = new THREE.ExtrudeGeometry(sh, {
      depth: width,
      bevelEnabled: bevel > 0,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 2,
    });
    geo.translate(0, 0, -width / 2);
    geo.rotateY(Math.PI / 2);
    return new THREE.Mesh(geo, mat);
  };

  // Helper: machined Picatinny top rail strip
  const addPicatinnyRail = (y: number, zStart: number, zEnd: number, width = 0.024) => {
    const len = Math.abs(zEnd - zStart);
    const zMid = (zStart + zEnd) * 0.5;
    const base = new THREE.Mesh(new THREE.BoxGeometry(width, 0.008, len), matPolymer);
    base.position.set(0, y, zMid);
    group.add(base);
    const count = Math.max(3, Math.floor(len / 0.018));
    for (let i = 0; i < count; i++) {
      const z = zStart + (i + 0.5) * ((zEnd - zStart) / count);
      const lug = new THREE.Mesh(new THREE.BoxGeometry(width + 0.003, 0.006, 0.008), matGunmetal);
      lug.position.set(0, y + 0.005, z);
      group.add(lug);
    }
  };

  // Helper: wide open-top tactical reflex sight with crystal-clear glass & pinpoint red/green dot
  const addReflexOptic = (y: number, z: number, wide = false) => {
    const w = wide ? 0.056 : 0.048;
    const h = wide ? 0.038 : 0.034;
    const l = wide ? 0.052 : 0.044;
    const mount = new THREE.Mesh(new THREE.BoxGeometry(w * 0.78, 0.008, l * 0.85), matReceiver);
    mount.position.set(0, y, z);
    const base = new THREE.Mesh(new THREE.BoxGeometry(w, 0.006, l), matGunmetal);
    base.position.set(0, y + 0.006, z);
    // Razor-thin side posts & open top so nothing covers the enemy car or head during ADS!
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.0024, h, l * 0.42), matPolymer);
    leftWall.position.set(-w * 0.48, y + 0.009 + h * 0.5, z);
    const rightWall = leftWall.clone();
    rightWall.position.x = w * 0.48;
    const topL = new THREE.Mesh(new THREE.BoxGeometry(w * 0.22, 0.002, l * 0.34), matPolymer);
    topL.position.set(-w * 0.38, y + 0.009 + h, z);
    const topR = topL.clone();
    topR.position.x = w * 0.38;
    const lens = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.92, h * 0.92), matLens);
    lens.position.set(0, y + 0.009 + h * 0.5, z + l * 0.04);
    const reticle = new THREE.Mesh(new THREE.CircleGeometry(0.0012, 10), matSight);
    reticle.position.set(0, y + 0.009 + h * 0.5, z + l * 0.05);
    const turretR = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.006, 10), matGunmetal);
    turretR.rotation.z = Math.PI / 2;
    turretR.position.set(w * 0.5 + 0.002, y + 0.007 + h * 0.25, z);
    group.add(mount, base, leftWall, rightWall, topL, topR, lens, reticle, turretR);
  };

  // Helper: articulated tactical gloved hand & forearm sleeve
  const addDetailedArm = (
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
    wrapLeft = false
  ) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.set(rx, ry, rz);
    // Palm with carbon-knuckle plate
    const palm = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.044, 0.082), matGlove);
    const knuckle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.012, 0.022), matKnuckle);
    knuckle.position.set(wrapLeft ? 0.004 : -0.004, 0.022, -0.014);
    // Curled fingers gripping handle/forend
    const fingers = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.036, 4, 8), matGlove);
    fingers.position.set(wrapLeft ? 0.024 : -0.024, 0.004, -0.026);
    fingers.rotation.z = wrapLeft ? -0.35 : 0.35;
    // Thumb wrap
    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.028, 4, 6), matGlove);
    thumb.position.set(wrapLeft ? -0.022 : 0.022, 0.018, -0.02);
    thumb.rotation.x = Math.PI * 0.42;
    // Wrist skin peek + ribbed cuff + tapered sleeve
    const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.031, 0.032, 10), matSkin);
    wrist.rotation.x = Math.PI / 2;
    wrist.position.set(0, -0.004, 0.052);
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.038, 0.042, 10), matCuff);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.set(0, -0.006, 0.086);
    const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.32, 6, 10), matSleeve);
    sleeve.rotation.x = Math.PI / 2;
    sleeve.position.set(0, -0.012, 0.26);
    g.add(palm, knuckle, fingers, thumb, wrist, cuff, sleeve);
    group.add(g);
  };

  const muzzle = new THREE.Object3D();
  let restPos = new THREE.Vector3(0.22, -0.195, -0.32);
  let adsPos = new THREE.Vector3(0, -0.118, -0.22);

  if (weapon === 'pistol') {
    // Contoured tactical 9mm pistol (USP / Glock-inspired)
    const slide = makeSideExtrude(
      [[-0.08, 0.018], [0.21, 0.018], [0.215, 0.046], [0.2, 0.056], [-0.075, 0.056], [-0.082, 0.046]],
      0.034,
      0.003,
      matGunmetal
    );
    // Rear slide serrations
    for (let i = 0; i < 5; i++) {
      const groove = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.026, 0.004), matPolymer);
      groove.position.set(0, 0.037, 0.02 + i * 0.01);
      group.add(groove);
    }
    // Stainless chamber ejection port
    const port = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.016, 0.058), matChrome);
    port.position.set(0.004, 0.042, -0.065);
    const frame = makeSideExtrude(
      [[-0.045, -0.006], [0.195, -0.006], [0.195, 0.018], [-0.065, 0.018]],
      0.032,
      0.002,
      matPolymer
    );
    // Contoured stippled pistol grip + magwell baseplate
    const grip = makeSideExtrude(
      [[-0.022, -0.128], [0.034, -0.118], [0.056, -0.005], [-0.002, -0.005]],
      0.03,
      0.003,
      matPolymer
    );
    const magPlate = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.014, 0.062), matReceiver);
    magPlate.position.set(0, -0.128, -0.005);
    // Trigger guard & trigger
    const tgBottom = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.007, 0.068), matPolymer);
    tgBottom.position.set(0, -0.044, -0.055);
    const tgFront = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.04, 0.007), matPolymer);
    tgFront.position.set(0, -0.025, -0.088);
    const trigger = new THREE.Mesh(new THREE.BoxGeometry(0.007, 0.028, 0.009), matChrome);
    trigger.position.set(0, -0.022, -0.045);
    trigger.rotation.x = 0.25;
    // Threaded barrel + underbarrel tactical light
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.0085, 0.0085, 0.06, 12), matChrome);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.039, -0.228);
    const tacLight = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.068, 12), matReceiver);
    tacLight.rotation.x = Math.PI / 2;
    tacLight.position.set(0, -0.02, -0.145);
    const lightLens = new THREE.Mesh(new THREE.CircleGeometry(0.011, 10), matLens);
    lightLens.position.set(0, -0.02, -0.18);
    // Three-dot fiber optic sights
    const rearL = new THREE.Mesh(new THREE.BoxGeometry(0.007, 0.011, 0.012), matPolymer);
    rearL.position.set(-0.011, 0.062, 0.066);
    const rearR = rearL.clone();
    rearR.position.x = 0.011;
    const rearDotL = new THREE.Mesh(new THREE.CircleGeometry(0.0022, 8), matSight);
    rearDotL.position.set(-0.011, 0.062, 0.073);
    const rearDotR = rearDotL.clone();
    rearDotR.position.x = 0.011;
    const frontPost = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.012, 0.01), matPolymer);
    frontPost.position.set(0, 0.062, -0.195);
    const frontDot = new THREE.Mesh(new THREE.CircleGeometry(0.0026, 8), matSight);
    frontDot.position.set(0, 0.063, -0.189);
    muzzle.position.set(0, 0.04, -0.27);
    group.add(
      slide, port, frame, grip, magPlate, tgBottom, tgFront, trigger,
      barrel, tacLight, lightLens, rearL, rearR, rearDotL, rearDotR, frontPost, frontDot, muzzle
    );
    addDetailedArm(0.006, -0.072, 0.055, 0.14, -0.02, 0, false);
    addDetailedArm(-0.028, -0.088, 0.04, 0.12, 0.25, 0.2, true);
    restPos = new THREE.Vector3(0.19, -0.18, -0.34);
    adsPos = new THREE.Vector3(0, -0.062, -0.26);
  } else if (weapon === 'smg') {
    // Sleek MP5/UMP-inspired Tactical SMG with suppressor, curved mag & holographic optic
    const upper = makeSideExtrude(
      [[-0.14, 0.012], [0.22, 0.012], [0.24, 0.046], [0.21, 0.06], [-0.14, 0.06]],
      0.046,
      0.004,
      matReceiver
    );
    const lower = makeSideExtrude(
      [[-0.08, -0.016], [0.16, -0.016], [0.16, 0.014], [-0.11, 0.014]],
      0.042,
      0.003,
      matPolymer
    );
    const shroud = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.16, 12), matGunmetal);
    shroud.rotation.x = Math.PI / 2;
    shroud.position.set(0, 0.032, -0.27);
    // Machined suppressor with fluted end cap
    const suppressor = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.17, 16), matPolymer);
    suppressor.rotation.x = Math.PI / 2;
    suppressor.position.set(0, 0.032, -0.43);
    const suppRing = new THREE.Mesh(new THREE.CylinderGeometry(0.0205, 0.0205, 0.022, 16), matGunmetal);
    suppRing.rotation.x = Math.PI / 2;
    suppRing.position.set(0, 0.032, -0.36);
    // Brushed bolt / ejection port
    const bolt = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.018, 0.066), matChrome);
    bolt.position.set(0.004, 0.036, -0.07);
    // Charging handle left side
    const chargeBar = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.042, 8), matGunmetal);
    chargeBar.rotation.z = Math.PI / 2;
    chargeBar.position.set(-0.036, 0.052, -0.25);
    // Curved 30-rd magazine with baseplate
    const mag = makeSideExtrude(
      [[0.07, -0.01], [0.125, -0.01], [0.16, -0.17], [0.11, -0.178]],
      0.026,
      0.002,
      matGunmetal
    );
    // Vertical angled foregrip
    const vfg = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.017, 0.095, 10), matPolymer);
    vfg.position.set(0, -0.042, -0.26);
    vfg.rotation.x = -0.12;
    // Ergonomic rear pistol grip
    const grip = makeSideExtrude(
      [[-0.032, -0.122], [0.02, -0.116], [0.038, -0.012], [-0.018, -0.012]],
      0.032,
      0.003,
      matPolymer
    );
    // Collapsible dual-rail wire stock
    [-0.022, 0.022].forEach((sx) => {
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.22, 8), matGunmetal);
      rod.rotation.x = Math.PI / 2;
      rod.position.set(sx, 0.018, 0.23);
      group.add(rod);
    });
    const buttPad = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.092, 0.022), matPolymer);
    buttPad.position.set(0, 0.012, 0.34);

    addPicatinnyRail(0.064, -0.19, 0.11);
    addReflexOptic(0.068, -0.01, false);
    muzzle.position.set(0, 0.032, -0.53);
    group.add(upper, lower, shroud, suppressor, suppRing, bolt, chargeBar, mag, vfg, grip, buttPad, muzzle);
    addDetailedArm(0.01, -0.075, 0.07, 0.1, 0, 0, false);
    addDetailedArm(-0.022, -0.065, -0.22, 0.08, -0.34, 0.12, true);
    restPos = new THREE.Vector3(0.21, -0.185, -0.32);
    adsPos = new THREE.Vector3(0, -0.105, -0.2);
  } else if (weapon === 'shotgun') {
    // Tactical Pump-Action 12-Gauge with heat shield, side-saddle shells & ribbed pump
    const rec = makeSideExtrude(
      [[-0.14, 0.0], [0.22, 0.0], [0.23, 0.048], [0.19, 0.06], [-0.14, 0.056]],
      0.046,
      0.005,
      matReceiver
    );
    const port = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.022, 0.075), matChrome);
    port.position.set(0.004, 0.034, -0.04);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.019, 0.56, 16), matGunmetal);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.044, -0.44);
    // Heat shield over top half of barrel
    const shield = new THREE.Mesh(
      new THREE.CylinderGeometry(0.023, 0.023, 0.36, 14, 1, true, -Math.PI * 0.6, Math.PI * 1.2),
      matPolymer
    );
    shield.rotation.x = Math.PI / 2;
    shield.rotation.z = Math.PI;
    shield.position.set(0, 0.045, -0.36);
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.0155, 0.0155, 0.48, 14), matReceiver);
    tube.rotation.x = Math.PI / 2;
    tube.position.set(0, 0.002, -0.4);
    const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.074, 0.026), matChrome);
    clamp.position.set(0, 0.022, -0.58);
    // Ribbed ergonomic pump forend
    const pump = new THREE.Mesh(new THREE.CylinderGeometry(0.031, 0.03, 0.19, 12), matPolymer);
    pump.rotation.x = Math.PI / 2;
    pump.scale.set(0.92, 1.0, 1.0);
    pump.position.set(0, -0.002, -0.37);
    for (let i = 0; i < 6; i++) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(0.031, 0.004, 6, 12), matGunmetal);
      rib.position.set(0, -0.002, -0.44 + i * 0.028);
      group.add(rib);
    }
    // Side-saddle rack holding 4 visible red brass-capped 12-gauge shells!
    const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.046, 0.145), matPolymer);
    saddle.position.set(-0.03, 0.028, -0.01);
    for (let i = 0; i < 4; i++) {
      const sz = -0.062 + i * 0.034;
      const hull = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.056, 8), matShellRed);
      hull.position.set(-0.04, 0.028, sz);
      const brass = new THREE.Mesh(new THREE.CylinderGeometry(0.0094, 0.0094, 0.016, 8), matBrass);
      brass.position.set(-0.04, 0.006, sz);
      group.add(hull, brass);
    }
    // Tactical stock & pistol grip
    const stock = makeSideExtrude(
      [[0.12, -0.02], [0.36, -0.07], [0.36, 0.03], [0.12, 0.038]],
      0.042,
      0.004,
      matPolymer
    );
    const grip = makeSideExtrude(
      [[0.07, -0.11], [0.125, -0.105], [0.145, 0.0], [0.09, 0.0]],
      0.032,
      0.003,
      matPolymer
    );
    // Wide open ghost-ring rear sight & tiny crisp fiber-optic front bead
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.0018, 8, 16), matGunmetal);
    ring.position.set(0, 0.075, 0.08);
    const frontPost = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.012, 0.01), matGunmetal);
    frontPost.position.set(0, 0.066, -0.68);
    const bead = new THREE.Mesh(new THREE.SphereGeometry(0.0024, 8, 8), matSight);
    bead.position.set(0, 0.074, -0.68);
    muzzle.position.set(0, 0.044, -0.74);
    group.add(rec, port, barrel, shield, tube, clamp, pump, saddle, stock, grip, ring, frontPost, bead, muzzle);
    addDetailedArm(0.012, -0.085, 0.12, 0.12, 0, 0, false);
    addDetailedArm(-0.024, -0.06, -0.32, 0.06, -0.28, 0.1, true);
    restPos = new THREE.Vector3(0.22, -0.19, -0.31);
    adsPos = new THREE.Vector3(0, -0.088, -0.21);
  } else {
    // --- RIFLE: Cops M4A1 Tactical Carbine / Robbers Modernized AK-47 ---
    if (isCop) {
      const upper = makeSideExtrude(
        [[-0.14, 0.012], [0.18, 0.012], [0.19, 0.056], [-0.14, 0.058]],
        0.046,
        0.004,
        matReceiver
      );
      const lower = makeSideExtrude(
        [[-0.08, -0.018], [0.17, -0.018], [0.17, 0.014], [-0.11, 0.014]],
        0.042,
        0.003,
        matReceiver
      );
      const deflector = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.02, 0.028), matGunmetal);
      deflector.position.set(0.028, 0.036, 0.02);
      const port = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.018, 0.068), matChrome);
      port.position.set(0.005, 0.038, -0.045);
      // Quad-rail tactical handguard with anodized contrast panels
      const handguard = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.054, 0.28), matTan);
      handguard.position.set(0, 0.03, -0.28);
      [-0.028, 0.028].forEach((sx) => {
        const railCover = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.024, 0.2), matPolymer);
        railCover.position.set(sx, 0.03, -0.28);
        group.add(railCover);
      });
      // Free-float stepped barrel + A2 birdcage flash hider
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.34, 14), matGunmetal);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(0, 0.034, -0.52);
      const flashHider = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.015, 0.056, 10), matPolymer);
      flashHider.rotation.x = Math.PI / 2;
      flashHider.position.set(0, 0.034, -0.69);
      const gasBlock = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.052, 0.03), matGunmetal);
      gasBlock.position.set(0, 0.046, -0.45);
      // Angled foregrip
      const afg = makeSideExtrude(
        [[0.0, -0.022], [0.09, -0.002], [0.1, 0.016], [-0.01, 0.016]],
        0.034,
        0.002,
        matPolymer
      );
      afg.position.set(0, -0.004, -0.28);
      // Curved STANAG magazine
      const mag = makeSideExtrude(
        [[0.08, -0.014], [0.145, -0.014], [0.165, -0.18], [0.105, -0.186]],
        0.03,
        0.002,
        matGunmetal
      );
      const grip = makeSideExtrude(
        [[-0.03, -0.125], [0.022, -0.118], [0.042, -0.014], [-0.016, -0.014]],
        0.032,
        0.003,
        matPolymer
      );
      // Buffer tube & adjustable crane buttstock
      const bufferTube = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.2, 12), matGunmetal);
      bufferTube.rotation.x = Math.PI / 2;
      bufferTube.position.set(0, 0.026, 0.26);
      const crane = makeSideExtrude(
        [[0.18, -0.04], [0.36, -0.06], [0.36, 0.048], [0.18, 0.042]],
        0.046,
        0.004,
        matTan
      );
      addPicatinnyRail(0.062, -0.41, 0.14);
      addReflexOptic(0.066, -0.02, true);
      muzzle.position.set(0, 0.034, -0.73);
      group.add(upper, lower, deflector, port, handguard, barrel, flashHider, gasBlock, afg, mag, grip, bufferTube, crane, muzzle);
    } else {
      // Modernized AK-47 with glossy walnut wood contrast, curved banana mag & slanted muzzle brake
      const receiver = makeSideExtrude(
        [[-0.14, -0.01], [0.22, -0.01], [0.22, 0.05], [-0.14, 0.052]],
        0.046,
        0.004,
        matReceiver
      );
      const dustCover = new THREE.Mesh(new THREE.CylinderGeometry(0.023, 0.024, 0.28, 12, 1, false, 0, Math.PI), matGunmetal);
      dustCover.rotation.z = Math.PI / 2;
      dustCover.rotation.y = Math.PI / 2;
      dustCover.position.set(0, 0.046, 0.04);
      const boltHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.007, 0.04, 8), matBrass);
      boltHandle.rotation.z = Math.PI / 2;
      boltHandle.position.set(0.034, 0.034, -0.04);
      // Warm walnut handguard (lower & upper)
      const lowerWood = makeSideExtrude(
        [[0.08, -0.008], [0.34, 0.004], [0.34, 0.034], [0.08, 0.034]],
        0.044,
        0.005,
        matWood
      );
      lowerWood.position.set(0, 0, -0.0);
      const upperWood = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.019, 0.21, 10), matWood);
      upperWood.rotation.x = Math.PI / 2;
      upperWood.position.set(0, 0.052, -0.24);
      // Gas tube + barrel + iconic front sight tower + slanted AK brake
      const gasTube = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.14, 10), matGunmetal);
      gasTube.rotation.x = Math.PI / 2;
      gasTube.position.set(0, 0.052, -0.39);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.38, 14), matGunmetal);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(0, 0.026, -0.52);
      const fsTower = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.06, 0.026), matGunmetal);
      fsTower.position.set(0, 0.052, -0.63);
      const brake = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.014, 0.05, 10), matPolymer);
      brake.rotation.x = Math.PI / 2 + 0.1;
      brake.position.set(0, 0.026, -0.72);
      // Iconic deeply curved banana magazine!
      const mag = makeSideExtrude(
        [[0.07, -0.008], [0.14, -0.008], [0.215, -0.175], [0.155, -0.19]],
        0.032,
        0.003,
        matGunmetal
      );
      const grip = makeSideExtrude(
        [[-0.032, -0.125], [0.022, -0.118], [0.044, -0.008], [-0.014, -0.008]],
        0.032,
        0.003,
        matWood
      );
      const stock = makeSideExtrude(
        [[0.16, -0.016], [0.42, -0.068], [0.42, 0.034], [0.16, 0.04]],
        0.042,
        0.005,
        matWood
      );
      addPicatinnyRail(0.068, -0.09, 0.09);
      addReflexOptic(0.072, 0.0, false);
      muzzle.position.set(0, 0.026, -0.76);
      group.add(receiver, dustCover, boltHandle, lowerWood, upperWood, gasTube, barrel, fsTower, brake, mag, grip, stock, muzzle);
    }
    addDetailedArm(0.012, -0.082, 0.08, 0.1, 0, 0, false);
    addDetailedArm(-0.024, -0.064, -0.26, 0.07, -0.3, 0.1, true);
    restPos = new THREE.Vector3(0.22, -0.19, -0.31);
    adsPos = new THREE.Vector3(0, -0.106, -0.19);
  }

  group.position.copy(restPos);
  return { group, muzzle, restPos, adsPos };
}
