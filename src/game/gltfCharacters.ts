import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { Team } from './types';

export type CharacterGltfKey =
  | 'cop_officer'
  | 'cop_swat'
  | 'robber_heist'
  | 'robber_jacket'
  | 'vip_suit'
  | 'civ_male'
  | 'civ_female';

interface CharacterGltfSpec {
  url: string;
  /** True if the raw GLB faces +Z (rotated PI around Y to face game forward -Z). */
  frontPlusZ: boolean;
  /** Full standing height in meters. */
  standingHeight: number;
  /** Waist-up seated height in meters (from lower torso to crown of head). */
  seatedHeight: number;
  /** Normalized height cutoff (0..1) where upper body begins for seated cabin clones. */
  waistCutYn: number;
  /** Subtle interior bounce so real 3D faces/uniforms read crisply through car windows. */
  seatedEmissiveBoost: number;
  standingEmissiveBoost: number;
}

const CHARACTER_GLTF_SPECS: Record<CharacterGltfKey, CharacterGltfSpec> = {
  cop_officer: {
    url: '/models/cop_officer.glb',
    frontPlusZ: true,
    standingHeight: 1.80,
    seatedHeight: 0.82,
    waistCutYn: 0.50,
    seatedEmissiveBoost: 0.48,
    standingEmissiveBoost: 0.22,
  },
  cop_swat: {
    url: '/models/cop_swat.glb',
    frontPlusZ: true,
    standingHeight: 1.82,
    seatedHeight: 0.83,
    waistCutYn: 0.50,
    seatedEmissiveBoost: 0.48,
    standingEmissiveBoost: 0.24,
  },
  robber_heist: {
    url: '/models/robber_heist.glb',
    frontPlusZ: true,
    standingHeight: 1.79,
    seatedHeight: 0.82,
    waistCutYn: 0.50,
    seatedEmissiveBoost: 0.46,
    standingEmissiveBoost: 0.22,
  },
  robber_jacket: {
    url: '/models/robber_jacket.glb',
    frontPlusZ: true,
    standingHeight: 1.80,
    seatedHeight: 0.82,
    waistCutYn: 0.50,
    seatedEmissiveBoost: 0.46,
    standingEmissiveBoost: 0.22,
  },
  vip_suit: {
    url: '/models/vip_suit.glb',
    frontPlusZ: true,
    standingHeight: 1.81,
    seatedHeight: 0.83,
    waistCutYn: 0.50,
    seatedEmissiveBoost: 0.50,
    standingEmissiveBoost: 0.22,
  },
  civ_male: {
    url: '/models/civ_male.glb',
    frontPlusZ: true,
    standingHeight: 1.78,
    seatedHeight: 0.79,
    waistCutYn: 0.50,
    seatedEmissiveBoost: 0.42,
    standingEmissiveBoost: 0.18,
  },
  civ_female: {
    url: '/models/civ_female.glb',
    frontPlusZ: true,
    standingHeight: 1.72,
    seatedHeight: 0.77,
    waistCutYn: 0.50,
    seatedEmissiveBoost: 0.42,
    standingEmissiveBoost: 0.18,
  },
};

export interface LoadedCharacterTemplate {
  standing: THREE.Group;
  seated: THREE.Group;
}

const loadedCharacters = new Map<CharacterGltfKey, LoadedCharacterTemplate>();
let charPreloadPromise: Promise<void> | null = null;

function tuneCharacterMaterial(
  mat: THREE.Material,
  maxAnisotropy: number,
  emissiveBoost: number
): THREE.Material {
  if (!(mat instanceof THREE.MeshStandardMaterial)) return mat;
  const m = mat.clone();
  m.side = THREE.FrontSide;
  m.envMapIntensity = 0.9;
  if (m.roughness < 0.55) m.roughness = 0.68;
  if (m.map) {
    m.map.colorSpace = THREE.SRGBColorSpace;
    m.map.anisotropy = Math.min(4, Math.max(1, maxAnisotropy));
    m.map.needsUpdate = true;
    // Subtle self-bounce keeps real 3D faces, uniforms & heist masks vivid inside tinted cars
    m.emissiveMap = m.map;
    m.emissive = new THREE.Color(0xffffff);
    m.emissiveIntensity = emissiveBoost;
  } else {
    m.emissive = m.color.clone();
    m.emissiveIntensity = emissiveBoost * 0.55;
  }
  if (m.normalMap) {
    m.normalMap.anisotropy = Math.min(4, Math.max(1, maxAnisotropy));
  }
  m.needsUpdate = true;
  return m;
}

/**
 * Extracts waist-up geometry from a baked human character mesh so seated drivers/passengers
 * sit naturally inside car cabins without legs protruding beneath chassis floors.
 * Supports both indexed and non-indexed BufferGeometry.
 */
function extractUpperBodyGeometry(
  geo: THREE.BufferGeometry,
  waistCutYn: number
): THREE.BufferGeometry {
  const posAttr = geo.attributes.position as THREE.BufferAttribute | undefined;
  if (!posAttr) return geo.clone();

  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  if (!bb) return geo.clone();

  const minY = bb.min.y;
  const height = Math.max(0.001, bb.max.y - minY);
  const cutY = minY + height * waistCutYn;

  const idxAttr = geo.index;
  const kept: number[] = [];

  if (idxAttr) {
    const count = idxAttr.count;
    for (let i = 0; i < count; i += 3) {
      const i0 = idxAttr.getX(i);
      const i1 = idxAttr.getX(i + 1);
      const i2 = idxAttr.getX(i + 2);
      const cy = (posAttr.getY(i0) + posAttr.getY(i1) + posAttr.getY(i2)) / 3;
      if (cy >= cutY) {
        kept.push(i0, i1, i2);
      }
    }
    if (kept.length >= 24) {
      const out = geo.clone();
      out.setIndex(kept);
      out.computeBoundingBox();
      return out;
    }
  } else {
    // Non-indexed fallback: copy kept triangle attributes into a fresh geometry
    const triCount = Math.floor(posAttr.count / 3);
    const keepTris: number[] = [];
    for (let t = 0; t < triCount; t++) {
      const b = t * 3;
      const cy = (posAttr.getY(b) + posAttr.getY(b + 1) + posAttr.getY(b + 2)) / 3;
      if (cy >= cutY) keepTris.push(t);
    }
    if (keepTris.length >= 8) {
      const out = new THREE.BufferGeometry();
      for (const attrName of Object.keys(geo.attributes)) {
        const src = geo.attributes[attrName] as THREE.BufferAttribute;
        const itemSize = src.itemSize;
        const arr = new Float32Array(keepTris.length * 3 * itemSize);
        let dstOff = 0;
        for (const t of keepTris) {
          const srcBase = t * 3 * itemSize;
          for (let k = 0; k < 3 * itemSize; k++) {
            arr[dstOff++] = src.array[srcBase + k];
          }
        }
        out.setAttribute(attrName, new THREE.BufferAttribute(arr, itemSize));
      }
      out.computeBoundingBox();
      return out;
    }
  }

  return geo.clone();
}

function buildNormalizedCharacter(
  sourceScene: THREE.Group,
  spec: CharacterGltfSpec,
  maxAnisotropy: number,
  seated: boolean
): THREE.Group {
  const holder = new THREE.Group();
  const model = sourceScene.clone(true);

  model.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (seated) {
      obj.geometry = extractUpperBodyGeometry(obj.geometry, spec.waistCutYn);
    }
    const boost = seated ? spec.seatedEmissiveBoost : spec.standingEmissiveBoost;
    obj.material = Array.isArray(obj.material)
      ? obj.material.map((m) => tuneCharacterMaterial(m, maxAnisotropy, boost))
      : tuneCharacterMaterial(obj.material, maxAnisotropy, boost);
    obj.castShadow = !seated;
    obj.receiveShadow = !seated;
  });

  if (spec.frontPlusZ) {
    model.rotation.y = Math.PI;
  }

  model.updateMatrixWorld(true);
  const rawBox = new THREE.Box3().setFromObject(model);
  const rawSize = new THREE.Vector3();
  const rawCenter = new THREE.Vector3();
  rawBox.getSize(rawSize);
  rawBox.getCenter(rawCenter);

  const targetH = seated ? spec.seatedHeight : spec.standingHeight;
  const scale = targetH / Math.max(0.01, rawSize.y);

  // Subtle horizontal width polish when seated so shoulders fill side/front windows cleanly
  const widthScale = seated ? scale * 1.05 : scale;
  model.scale.set(widthScale, scale, scale);
  model.position.set(
    -rawCenter.x * widthScale,
    -rawBox.min.y * scale,
    -rawCenter.z * scale
  );

  holder.add(model);
  return holder;
}

/**
 * Loads all CC0 local GLB human character models once from `/models/*.glb`.
 * Generates both a full-body standing template and a waist-up seated template per character.
 */
export function preloadCharacterModels(
  maxAnisotropy: number,
  onLoaded?: (key: CharacterGltfKey) => void
): Promise<void> {
  if (charPreloadPromise) return charPreloadPromise;

  THREE.Cache.enabled = true;
  const loader = new GLTFLoader();
  const keys = Object.keys(CHARACTER_GLTF_SPECS) as CharacterGltfKey[];

  charPreloadPromise = Promise.all(
    keys.map(
      (key) =>
        new Promise<void>((resolve) => {
          const spec = CHARACTER_GLTF_SPECS[key];
          loader.load(
            spec.url,
            (gltf) => {
              const standing = buildNormalizedCharacter(gltf.scene, spec, maxAnisotropy, false);
              const seated = buildNormalizedCharacter(gltf.scene, spec, maxAnisotropy, true);
              loadedCharacters.set(key, { standing, seated });
              onLoaded?.(key);
              resolve();
            },
            undefined,
            (err) => {
              console.warn(`[Heatline] Could not load character ${spec.url}; keeping fallback.`, err);
              resolve();
            }
          );
        })
    )
  ).then(() => undefined);

  return charPreloadPromise;
}

export function cloneSeatedCharacterGltf(key: CharacterGltfKey): THREE.Group | null {
  const entry = loadedCharacters.get(key);
  if (!entry) return null;
  return entry.seated.clone(true);
}

export function cloneStandingCharacterGltf(key: CharacterGltfKey): THREE.Group | null {
  const entry = loadedCharacters.get(key);
  if (!entry) return null;
  return entry.standing.clone(true);
}

export function getCharacterKeyForBot(
  botId: string,
  team: Team,
  isVip: boolean
): CharacterGltfKey {
  if (isVip) return 'vip_suit';
  if (team === 'cops') {
    // Escort cops alternate uniformed patrol officer & tactical SWAT
    return botId === 'cop_bot_2' || botId === 'cop_bot_3' ? 'cop_swat' : 'cop_officer';
  }
  return botId === 'rob_bot_2' ? 'robber_jacket' : 'robber_heist';
}

export function getCharacterKeyForCivilian(variantIndex: number): CharacterGltfKey {
  return variantIndex % 2 === 0 ? 'civ_male' : 'civ_female';
}
