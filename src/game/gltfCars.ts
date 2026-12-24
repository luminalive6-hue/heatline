import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { CarKind, CivilianKind } from './models';

export type CarGltfKey =
  | 'police_car'
  | 'navy_sedan'
  | 'black_sedan'
  | 'black_suv'
  | 'silver_sedan'
  | 'red_sedan'
  | 'white_suv'
  | 'blue_pickup'
  | 'taxi_cab'
  | 'box_truck'
  | 'motorcycle'
  | 'semi_tractor';

interface WindowSplitSpec {
  /** Normalized height (0..1) where side windows start (above door beltline). */
  beltY: number;
  /** Normalized height (0..1) where glass stops (below roof rail & lightbar). */
  topY: number;
  /** Raw GLB normalized Z range for front windshield. */
  wsMinZ: number;
  wsMaxZ: number;
  /** Raw GLB normalized Z range for rear window. */
  rgMinZ: number;
  rgMaxZ: number;
  /** Raw GLB normalized Z range for side door/quarter windows. */
  sideMinZ: number;
  sideMaxZ: number;
  /** Optional B-pillar divider Z (in raw normalized Z) kept solid between front & rear doors. */
  bPillarZ?: number;
  /** Optional C-pillar divider Z kept solid on SUVs. */
  cPillarZ?: number;
  /** Whether to also require dark/low-saturation texel color (true for light/colored cars; false for dark cars where geometry insets frame pillars). */
  checkColor: boolean;
  /** True for box_truck whose cab faces raw -Z. */
  boxTruckCab?: boolean;
}

export interface CabinMetrics {
  seatY: number;
  drvX: number;
  drvZ: number;
  paxX: number;
  paxZ: number;
  eyeX: number;
  eyeY: number;
  eyeZ: number;
  paxEyeX: number;
  paxEyeY: number;
  paxEyeZ: number;
  dashOffsetY: number;
  dashOffsetZ: number;
  /** True if vehicle has a cabin windshield/windows to seat a visible driver inside. */
  hasCabin: boolean;
}

interface CarGltfSpec {
  url: string;
  /** True if the raw GLB model's front faces +Z (rotated PI to face game forward -Z). */
  frontPlusZ: boolean;
  /** Target longitudinal length in meters (used for uniform scaling). */
  targetLength: number;
  /** Optional subtle width cap so tall/wide vehicles fit cleanly inside highway lanes. */
  maxWidth?: number;
  /** Optional height cap so SUVs keep realistic sleek proportions. */
  maxHeight?: number;
  /** Optional Y offset applied after grounding bottom to y = 0. */
  yOffset?: number;
  /** Extra Z offset for sub-assemblies like the semi tractor cab mounted in front of the ramp trailer. */
  zOffset?: number;
  /** PBR envMapIntensity boost for realistic automotive clearcoat reflections. */
  envIntensity?: number;
  /** Window extraction bounds for real see-through tinted glass + interior cabin. */
  windows?: WindowSplitSpec;
  /** Normalized driver seating & first-person cockpit eye placement (game coords: -Z forward, -X driver). */
  cabin?: Partial<CabinMetrics>;
}

const CAR_GLTF_SPECS: Record<CarGltfKey, CarGltfSpec> = {
  police_car: {
    url: '/models/police_car.glb',
    frontPlusZ: true,
    targetLength: 4.86,
    maxWidth: 2.08,
    envIntensity: 1.25,
    windows: {
      beltY: 0.60,
      topY: 0.85,
      wsMinZ: 0.52,
      wsMaxZ: 0.67,
      rgMinZ: 0.17,
      rgMaxZ: 0.32,
      sideMinZ: 0.24,
      sideMaxZ: 0.58,
      bPillarZ: 0.41,
      checkColor: false,
    },
    cabin: {
      seatY: 0.56,
      drvX: -0.39,
      drvZ: 0.22,
      eyeX: -0.38,
      eyeY: 1.24,
      eyeZ: 0.08,
      dashOffsetY: -0.02,
      dashOffsetZ: -0.06,
    },
  },
  navy_sedan: {
    url: '/models/navy_sedan.glb',
    frontPlusZ: true,
    targetLength: 4.78,
    maxWidth: 2.1,
    envIntensity: 1.25,
    windows: {
      beltY: 0.61,
      topY: 0.87,
      wsMinZ: 0.58,
      wsMaxZ: 0.70,
      rgMinZ: 0.15,
      rgMaxZ: 0.28,
      sideMinZ: 0.23,
      sideMaxZ: 0.62,
      bPillarZ: 0.43,
      checkColor: true,
    },
    cabin: {
      seatY: 0.54,
      drvX: -0.39,
      drvZ: 0.18,
      eyeX: -0.38,
      eyeY: 1.15,
      eyeZ: 0.04,
      dashOffsetY: -0.10,
      dashOffsetZ: -0.08,
    },
  },
  black_sedan: {
    url: '/models/black_sedan.glb',
    frontPlusZ: true,
    targetLength: 4.78,
    maxWidth: 2.08,
    envIntensity: 1.25,
    windows: {
      beltY: 0.61,
      topY: 0.87,
      wsMinZ: 0.58,
      wsMaxZ: 0.70,
      rgMinZ: 0.15,
      rgMaxZ: 0.28,
      sideMinZ: 0.23,
      sideMaxZ: 0.62,
      bPillarZ: 0.43,
      checkColor: false,
    },
    cabin: {
      seatY: 0.56,
      drvX: -0.39,
      drvZ: 0.18,
      eyeX: -0.38,
      eyeY: 1.20,
      eyeZ: 0.04,
      dashOffsetY: -0.06,
      dashOffsetZ: -0.08,
    },
  },
  black_suv: {
    url: '/models/black_suv.glb',
    frontPlusZ: true,
    targetLength: 4.98,
    maxWidth: 2.24,
    maxHeight: 2.02,
    envIntensity: 1.2,
    windows: {
      beltY: 0.56,
      topY: 0.91,
      wsMinZ: 0.58,
      wsMaxZ: 0.73,
      rgMinZ: 0.01,
      rgMaxZ: 0.14,
      sideMinZ: 0.11,
      sideMaxZ: 0.63,
      bPillarZ: 0.44,
      cPillarZ: 0.26,
      checkColor: false,
    },
    cabin: {
      seatY: 0.86,
      drvX: -0.43,
      drvZ: 0.12,
      paxX: 0.43,
      paxZ: 0.96,
      eyeX: -0.40,
      eyeY: 1.50,
      eyeZ: -0.02,
      paxEyeX: 0.42,
      paxEyeY: 1.50,
      paxEyeZ: 0.84,
      dashOffsetY: -0.04,
      dashOffsetZ: -0.05,
    },
  },
  silver_sedan: {
    url: '/models/silver_sedan.glb',
    frontPlusZ: true,
    targetLength: 4.72,
    maxWidth: 2.08,
    envIntensity: 1.0,
    windows: {
      beltY: 0.57,
      topY: 0.90,
      wsMinZ: 0.54,
      wsMaxZ: 0.72,
      rgMinZ: 0.12,
      rgMaxZ: 0.31,
      sideMinZ: 0.20,
      sideMaxZ: 0.64,
      bPillarZ: 0.43,
      checkColor: true,
    },
    cabin: { seatY: 0.56, drvX: -0.39, drvZ: 0.18 },
  },
  red_sedan: {
    url: '/models/red_sedan.glb',
    frontPlusZ: true,
    targetLength: 4.72,
    maxWidth: 2.14,
    envIntensity: 1.15,
    windows: {
      beltY: 0.57,
      topY: 0.90,
      wsMinZ: 0.54,
      wsMaxZ: 0.72,
      rgMinZ: 0.12,
      rgMaxZ: 0.31,
      sideMinZ: 0.20,
      sideMaxZ: 0.64,
      bPillarZ: 0.43,
      checkColor: true,
    },
    cabin: { seatY: 0.56, drvX: -0.39, drvZ: 0.18 },
  },
  white_suv: {
    url: '/models/white_suv.glb',
    frontPlusZ: true,
    targetLength: 4.76,
    maxWidth: 2.2,
    maxHeight: 1.94,
    envIntensity: 0.85,
    windows: {
      beltY: 0.56,
      topY: 0.91,
      wsMinZ: 0.56,
      wsMaxZ: 0.72,
      rgMinZ: 0.01,
      rgMaxZ: 0.15,
      sideMinZ: 0.12,
      sideMaxZ: 0.63,
      bPillarZ: 0.43,
      cPillarZ: 0.26,
      checkColor: true,
    },
    cabin: { seatY: 0.82, drvX: -0.42, drvZ: 0.14 },
  },
  blue_pickup: {
    url: '/models/blue_pickup.glb',
    frontPlusZ: true,
    targetLength: 5.18,
    maxWidth: 2.18,
    maxHeight: 1.98,
    envIntensity: 1.05,
    windows: {
      beltY: 0.58,
      topY: 0.92,
      wsMinZ: 0.57,
      wsMaxZ: 0.73,
      rgMinZ: 0.29,
      rgMaxZ: 0.41,
      sideMinZ: 0.38,
      sideMaxZ: 0.64,
      bPillarZ: 0.51,
      checkColor: true,
    },
    cabin: { seatY: 0.88, drvX: -0.42, drvZ: -0.10 },
  },
  taxi_cab: {
    url: '/models/taxi_cab.glb',
    frontPlusZ: true,
    targetLength: 4.72,
    maxWidth: 2.08,
    envIntensity: 1.05,
    windows: {
      beltY: 0.56,
      topY: 0.86,
      wsMinZ: 0.50,
      wsMaxZ: 0.69,
      rgMinZ: 0.14,
      rgMaxZ: 0.34,
      sideMinZ: 0.22,
      sideMaxZ: 0.60,
      bPillarZ: 0.41,
      checkColor: true,
    },
    cabin: { seatY: 0.56, drvX: -0.39, drvZ: 0.20 },
  },
  box_truck: {
    url: '/models/box_truck.glb',
    frontPlusZ: false, // Verified via vertex profile: cab is -Z, tall cargo box is +Z!
    targetLength: 6.45,
    maxWidth: 2.48,
    envIntensity: 0.9,
    windows: {
      beltY: 0.42,
      topY: 0.68,
      wsMinZ: 0.04,
      wsMaxZ: 0.17,
      rgMinZ: 0.99, // No rear glass behind solid cargo box
      rgMaxZ: 0.99,
      sideMinZ: 0.11,
      sideMaxZ: 0.31,
      checkColor: true,
      boxTruckCab: true,
    },
    cabin: { seatY: 1.15, drvX: -0.48, drvZ: -1.85 },
  },
  motorcycle: {
    url: '/models/motorcycle.glb',
    frontPlusZ: true,
    targetLength: 2.32,
    envIntensity: 1.35,
  },
  semi_tractor: {
    url: '/models/semi_tractor.glb',
    frontPlusZ: true,
    targetLength: 6.2,
    maxWidth: 2.6,
    zOffset: -4.25,
    envIntensity: 1.15,
  },
};

export interface LoadedCarTemplate {
  template: THREE.Group;
  size: THREE.Vector3;
  cabin: CabinMetrics;
}

const loadedTemplates = new Map<CarGltfKey, LoadedCarTemplate>();
let preloadPromise: Promise<void> | null = null;

function sampleTexturePixel(
  imgData: ImageData | null,
  u: number,
  v: number
): { lum: number; sat: number } | null {
  if (!imgData) return null;
  const { width, height, data } = imgData;
  // glTF uses flipY = false so v = 0 is top row
  const cu = ((u % 1) + 1) % 1;
  const cv = ((v % 1) + 1) % 1;
  const px = Math.min(width - 1, Math.max(0, Math.floor(cu * width)));
  const py = Math.min(height - 1, Math.max(0, Math.floor(cv * height)));
  const idx = (py * width + px) * 4;
  const r = data[idx] / 255;
  const g = data[idx + 1] / 255;
  const b = data[idx + 2] / 255;
  const maxC = Math.max(r, g, b);
  const minC = Math.min(r, g, b);
  const lum = 0.299 * r + 0.587 * g + 0.114 * b;
  const sat = maxC > 0.001 ? (maxC - minC) / maxC : 0;
  return { lum, sat };
}

function rasterizeTexture(tex: THREE.Texture | null): ImageData | null {
  if (!tex || !tex.image || typeof document === 'undefined') return null;
  try {
    const img = tex.image as HTMLImageElement | ImageBitmap | HTMLCanvasElement;
    const sw = (img as { width?: number }).width || 256;
    const sh = (img as { height?: number }).height || 256;
    const size = Math.min(512, Math.max(128, Math.max(sw, sh)));
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(img as CanvasImageSource, 0, 0, size, size);
    return ctx.getImageData(0, 0, size, size);
  } catch {
    return null;
  }
}

/**
 * Splits true windshield, rear window, and side window triangles out of a baked single-mesh GLB
 * into a separate glossy translucent MeshPhysicalMaterial glass mesh so players can see cleanly
 * through every car's windows into the interior & seated drivers/passengers.
 */
function splitMeshWindows(
  mesh: THREE.Mesh,
  winSpec: WindowSplitSpec,
  envIntensity: number
): THREE.Mesh | null {
  const geo = mesh.geometry;
  const posAttr = geo.attributes.position as THREE.BufferAttribute | undefined;
  const idxAttr = geo.index;
  if (!posAttr || !idxAttr) return null;

  const uvAttr = geo.attributes.uv as THREE.BufferAttribute | undefined;
  const stdMat = mesh.material instanceof THREE.MeshStandardMaterial ? mesh.material : null;
  const imgData = winSpec.checkColor && stdMat ? rasterizeTexture(stdMat.map) : null;

  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  if (!bb) return null;

  const minY = bb.min.y;
  const H = Math.max(0.001, bb.max.y - minY);
  const minZ = bb.min.z;
  const L = Math.max(0.001, bb.max.z - minZ);
  const halfW = Math.max(0.001, Math.max(Math.abs(bb.min.x), Math.abs(bb.max.x)));

  const bodyIndices: number[] = [];
  const glassIndices: number[] = [];

  const pA = new THREE.Vector3();
  const pB = new THREE.Vector3();
  const pC = new THREE.Vector3();
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const fNorm = new THREE.Vector3();

  const totalIdx = idxAttr.count;
  for (let i = 0; i < totalIdx; i += 3) {
    const i0 = idxAttr.getX(i);
    const i1 = idxAttr.getX(i + 1);
    const i2 = idxAttr.getX(i + 2);

    pA.fromBufferAttribute(posAttr, i0);
    pB.fromBufferAttribute(posAttr, i1);
    pC.fromBufferAttribute(posAttr, i2);

    const cx = (pA.x + pB.x + pC.x) / 3;
    const cy = (pA.y + pB.y + pC.y) / 3;
    const cz = (pA.z + pB.z + pC.z) / 3;

    ab.subVectors(pB, pA);
    ac.subVectors(pC, pA);
    fNorm.crossVectors(ab, ac).normalize();

    const yn = (cy - minY) / H;
    const zn = (cz - minZ) / L;
    const absXn = Math.abs(cx) / halfW;

    let inWindowZone = false;
    if (yn >= winSpec.beltY && yn <= winSpec.topY) {
      if (winSpec.boxTruckCab) {
        const isWs = zn >= winSpec.wsMinZ && zn <= winSpec.wsMaxZ && fNorm.z < -0.25 && absXn < 0.80;
        const isSide =
          zn >= winSpec.sideMinZ &&
          zn <= winSpec.sideMaxZ &&
          Math.abs(fNorm.x) > 0.60 &&
          absXn > 0.62;
        inWindowZone = isWs || isSide;
      } else {
        // Front windshield (raw +Z forward, sloped upward)
        const isWindshield =
          zn >= winSpec.wsMinZ &&
          zn <= winSpec.wsMaxZ &&
          fNorm.z > 0.28 &&
          fNorm.y > 0.10 &&
          absXn < 0.77;

        // Rear window (raw -Z backward, covers sloped sedan glass & vertical SUV tailgate glass)
        const isRearGlass =
          zn >= winSpec.rgMinZ &&
          zn <= winSpec.rgMaxZ &&
          fNorm.z < -0.26 &&
          fNorm.y > -0.15 &&
          absXn < 0.74;

        // Side door & quarter windows (keep crisp A/B/C pillars solid!)
        const nearBPillar = winSpec.bPillarZ !== undefined && Math.abs(zn - winSpec.bPillarZ) < 0.017;
        const nearCPillar = winSpec.cPillarZ !== undefined && Math.abs(zn - winSpec.cPillarZ) < 0.018;
        const isSideGlass =
          zn >= winSpec.sideMinZ &&
          zn <= winSpec.sideMaxZ &&
          !nearBPillar &&
          !nearCPillar &&
          Math.abs(fNorm.x) > 0.58 &&
          absXn > 0.54 &&
          yn <= winSpec.topY - 0.015;

        inWindowZone = isWindshield || isRearGlass || isSideGlass;
      }
    }

    let isGlass = inWindowZone;
    if (isGlass && winSpec.checkColor && imgData && uvAttr) {
      const u = (uvAttr.getX(i0) + uvAttr.getX(i1) + uvAttr.getX(i2)) / 3;
      const v = (uvAttr.getY(i0) + uvAttr.getY(i1) + uvAttr.getY(i2)) / 3;
      const px = sampleTexturePixel(imgData, u, v);
      if (px) {
        // Reject bright painted body panels, white doors, chrome window trim & saturated red/blue/yellow paint
        if (px.lum > 0.42 || (px.sat > 0.34 && px.lum > 0.16)) {
          isGlass = false;
        }
      }
    }

    if (isGlass) {
      glassIndices.push(i0, i1, i2);
    } else {
      bodyIndices.push(i0, i1, i2);
    }
  }

  if (glassIndices.length < 24) return null;

  const glassGeo = geo.clone();
  glassGeo.setIndex(glassIndices);
  geo.setIndex(bodyIndices);

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xb6daf7,
    roughness: 0.36,
    metalness: 0.0,
    clearcoat: 0.04,
    clearcoatRoughness: 0.45,
    transparent: true,
    opacity: 0.08,
    depthWrite: false,
    envMapIntensity: Math.min(0.16, envIntensity * 0.14),
    side: THREE.DoubleSide,
  });

  const glassMesh = new THREE.Mesh(glassGeo, glassMat);
  glassMesh.name = 'car_glass';
  glassMesh.userData.isCarGlass = true;
  glassMesh.renderOrder = 3;
  glassMesh.castShadow = false;
  glassMesh.receiveShadow = false;
  return glassMesh;
}

/**
 * Adds a sleek dark matte interior tub (floor pan, lower seat cushions, front & rear seatbacks)
 * tucked cleanly inside the GLB car body so looking through transparent windows shows a real cabin.
 */
function buildInteriorTub(size: THREE.Vector3, isBoxTruck: boolean): THREE.Group {
  const g = new THREE.Group();
  const matFloor = new THREE.MeshStandardMaterial({ color: 0x1a2029, roughness: 0.94, metalness: 0.04 });
  const matSeat = new THREE.MeshStandardMaterial({ color: 0x2f3846, roughness: 0.86, metalness: 0.04 });

  if (isBoxTruck) {
    const floor = new THREE.Mesh(new THREE.BoxGeometry(size.x * 0.78, 0.14, 1.55), matFloor);
    floor.position.set(0, size.y * 0.26, -1.9);
    g.add(floor);
    [-0.48, 0.48].forEach((sx) => {
      const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.56, 0.16), matSeat);
      seatBack.position.set(sx, size.y * 0.44, -1.55);
      g.add(seatBack);
    });
    return g;
  }

  const tubW = size.x * 0.72;
  const tubLen = size.z * 0.46;
  const floorY = size.y * 0.24;
  const floor = new THREE.Mesh(new THREE.BoxGeometry(tubW, 0.12, tubLen), matFloor);
  floor.position.set(0, floorY, 0.28);
  g.add(floor);

  // Dark inner lower bulkhead under windshield so you never see through engine bay
  const firewall = new THREE.Mesh(new THREE.BoxGeometry(tubW, size.y * 0.34, 0.14), matFloor);
  firewall.position.set(0, floorY + size.y * 0.17, -0.68);
  g.add(firewall);

  // Front bucket seatbacks + headrests
  [-0.40, 0.40].forEach((sx) => {
    const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.46, size.y * 0.30, 0.14), matSeat);
    seatBack.position.set(sx, floorY + size.y * 0.25, 0.36);
    seatBack.rotation.x = 0.18;
    const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.17, 0.10), matSeat);
    headrest.position.set(sx, floorY + size.y * 0.44, 0.42);
    g.add(seatBack, headrest);
  });

  // Rear bench seatback
  const rearBench = new THREE.Mesh(new THREE.BoxGeometry(tubW * 0.92, size.y * 0.30, 0.18), matSeat);
  rearBench.position.set(0, floorY + size.y * 0.24, 1.15);
  rearBench.rotation.x = 0.16;
  g.add(rearBench);

  return g;
}

function tuneGltfMaterials(root: THREE.Object3D, maxAnisotropy: number, envIntensity: number): void {
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || obj.userData.isCarGlass) return;
    obj.castShadow = true;
    obj.receiveShadow = true;

    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of mats) {
      if (mat instanceof THREE.MeshStandardMaterial) {
        mat.envMapIntensity = envIntensity;
        if (mat.map) {
          mat.map.colorSpace = THREE.SRGBColorSpace;
          mat.map.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
          mat.map.needsUpdate = true;
        }
        if (mat.normalMap) {
          mat.normalMap.anisotropy = Math.min(4, Math.max(1, maxAnisotropy));
        }
        if (mat.roughnessMap) {
          mat.roughnessMap.anisotropy = Math.min(4, Math.max(1, maxAnisotropy));
        }
        // DoubleSide ensures solid interior pillars/headliner/doors when viewed from inside the cockpit!
        mat.side = THREE.DoubleSide;
        mat.needsUpdate = true;
      }
    }
  });
}

function normalizeCarGltf(scene: THREE.Group, spec: CarGltfSpec, maxAnisotropy: number): LoadedCarTemplate {
  const holder = new THREE.Group();
  const model = scene;

  // Split transparent glass panes out in raw model space before scaling/rotating
  const glassMeshes: Array<{ parent: THREE.Object3D; mesh: THREE.Mesh }> = [];
  if (spec.windows) {
    model.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.parent && !obj.userData.isCarGlass) {
        const gMesh = splitMeshWindows(obj, spec.windows!, spec.envIntensity ?? 1.2);
        if (gMesh) glassMeshes.push({ parent: obj.parent, mesh: gMesh });
      }
    });
    for (const entry of glassMeshes) {
      entry.parent.add(entry.mesh);
    }
  }

  if (spec.frontPlusZ) {
    model.rotation.y = Math.PI;
  }

  model.updateMatrixWorld(true);
  const rawBox = new THREE.Box3().setFromObject(model);
  const rawSize = new THREE.Vector3();
  const rawCenter = new THREE.Vector3();
  rawBox.getSize(rawSize);
  rawBox.getCenter(rawCenter);

  const lenZ = Math.max(0.01, rawSize.z);
  const uniformScale = spec.targetLength / lenZ;
  let scaleX = uniformScale;
  let scaleY = uniformScale;
  const scaleZ = uniformScale;

  if (spec.maxWidth && rawSize.x * scaleX > spec.maxWidth) {
    scaleX = spec.maxWidth / rawSize.x;
  }
  if (spec.maxHeight && rawSize.y * scaleY > spec.maxHeight) {
    scaleY = spec.maxHeight / rawSize.y;
  }

  model.scale.set(scaleX, scaleY, scaleZ);
  model.position.set(
    -rawCenter.x * scaleX,
    -rawBox.min.y * scaleY + (spec.yOffset ?? 0),
    -rawCenter.z * scaleZ + (spec.zOffset ?? 0)
  );

  tuneGltfMaterials(model, maxAnisotropy, spec.envIntensity ?? 1.2);
  holder.add(model);
  holder.updateMatrixWorld(true);

  const finalBox = new THREE.Box3().setFromObject(holder);
  const finalSize = new THREE.Vector3();
  finalBox.getSize(finalSize);

  // Add dark interior cabin tub inside windowed cars so transparent glass shows a real cabin
  if (spec.windows && glassMeshes.length > 0) {
    holder.add(buildInteriorTub(finalSize, Boolean(spec.windows.boxTruckCab)));
  }

  const c = spec.cabin;
  const cabin: CabinMetrics = {
    seatY: c?.seatY ?? Math.max(0.42, finalSize.y * 0.28),
    drvX: c?.drvX ?? -0.39,
    drvZ: c?.drvZ ?? 0.18,
    paxX: c?.paxX ?? 0.42,
    paxZ: c?.paxZ ?? 0.96,
    eyeX: c?.eyeX ?? -0.38,
    eyeY: c?.eyeY ?? finalSize.y * 0.77,
    eyeZ: c?.eyeZ ?? 0.05,
    paxEyeX: c?.paxEyeX ?? 0.42,
    paxEyeY: c?.paxEyeY ?? finalSize.y * 0.76,
    paxEyeZ: c?.paxEyeZ ?? 0.85,
    dashOffsetY: c?.dashOffsetY ?? 0,
    dashOffsetZ: c?.dashOffsetZ ?? 0,
    hasCabin: Boolean(spec.windows && glassMeshes.length > 0),
  };

  return { template: holder, size: finalSize, cabin };
}

/**
 * Loads all CC0 local GLB car models once from `/models/*.glb` (zero external CDN requests).
 * Safe to call repeatedly — shares a single in-flight promise and caches parsed templates.
 */
export function preloadCarModels(
  maxAnisotropy: number,
  onModelLoaded?: (key: CarGltfKey, loaded: LoadedCarTemplate) => void
): Promise<void> {
  if (preloadPromise) return preloadPromise;

  THREE.Cache.enabled = true;
  const loader = new GLTFLoader();
  const keys = Object.keys(CAR_GLTF_SPECS) as CarGltfKey[];

  preloadPromise = Promise.all(
    keys.map(
      (key) =>
        new Promise<void>((resolve) => {
          const spec = CAR_GLTF_SPECS[key];
          loader.load(
            spec.url,
            (gltf) => {
              const normalized = normalizeCarGltf(gltf.scene, spec, maxAnisotropy);
              loadedTemplates.set(key, normalized);
              onModelLoaded?.(key, normalized);
              resolve();
            },
            undefined,
            (err) => {
              console.warn(`[Heatline] Could not load 3D model ${spec.url}; keeping procedural fallback.`, err);
              resolve();
            }
          );
        })
    )
  ).then(() => undefined);

  return preloadPromise;
}

export function getLoadedCarTemplate(key: CarGltfKey): LoadedCarTemplate | undefined {
  return loadedTemplates.get(key);
}

/**
 * Clones a normalized GLB car template with its own lightweight glass material clone so the
 * player's active windshield can clear seamlessly in cockpit mode without affecting other cars.
 */
export function cloneCarGltf(
  key: CarGltfKey
): { group: THREE.Group; size: THREE.Vector3; cabin: CabinMetrics; glassMat?: THREE.MeshPhysicalMaterial } | null {
  const entry = loadedTemplates.get(key);
  if (!entry) return null;
  const group = entry.template.clone(true);
  let glassMat: THREE.MeshPhysicalMaterial | undefined;
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.userData.isCarGlass && obj.material instanceof THREE.MeshPhysicalMaterial) {
      if (!glassMat) {
        glassMat = obj.material.clone();
      }
      obj.material = glassMat;
    }
  });
  return { group, size: entry.size.clone(), cabin: entry.cabin, glassMat };
}

export function getCarGltfKeyForVehicle(kind: CarKind, variantIndex: number): CarGltfKey {
  if (kind === 'cop_cruiser') return 'police_car';
  if (kind === 'vip_suv') return 'black_suv';
  // Robber sedans alternate deep metallic navy (matching the reference photo) & stealth black
  return variantIndex % 2 === 0 ? 'navy_sedan' : 'black_sedan';
}

const CIV_CAR_KEYS: CarGltfKey[] = [
  'silver_sedan',
  'white_suv',
  'red_sedan',
  'blue_pickup',
  'navy_sedan',
  'taxi_cab',
  'black_sedan',
  'box_truck',
];

export function getCarGltfKeyForCivilian(kind: CivilianKind, variantIndex: number): CarGltfKey {
  if (kind === 'motorcycle') return 'motorcycle';
  if (kind === 'truck_ramp') return 'semi_tractor';
  return CIV_CAR_KEYS[((variantIndex % CIV_CAR_KEYS.length) + CIV_CAR_KEYS.length) % CIV_CAR_KEYS.length];
}
