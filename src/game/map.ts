import * as THREE from 'three';
import { createHelicopterModel, type CivilianKind, type HelicopterVisual } from './models';
import type { ProceduralTextures } from './textures';
import type { RadarPath, RadarPoint } from './types';

export interface TrackSample {
  s: number;
  x: number;
  y: number;
  z: number;
  tx: number;
  tz: number;
  nx: number;
  nz: number;
  yaw: number;
  slopePitch: number;
  halfWidth: number;
}

export interface ForkTrack {
  id: string;
  sideSign: number; // +1 right of main road, -1 left
  samples: TrackSample[];
  totalLength: number;
  joinStartS: number;
  joinEndS: number;
  halfWidth: number;
}

export interface SplineRamp {
  id: string;
  sStart: number;
  sEnd: number;
  latMin: number;
  latMax: number;
  height: number;
  boostY: number;
  baseY: number;
}

export interface DrawbridgeState {
  id: string;
  label: string;
  sCenter: number;
  halfSpan: number;
  leafLength: number;
  centerX: number;
  centerY: number;
  centerZ: number;
  tx: number;
  tz: number;
  nx: number;
  nz: number;
  yaw: number;
  entryPivot: THREE.Group;
  exitPivot: THREE.Group;
  warnMats: THREE.MeshStandardMaterial[];
  boatGroup: THREE.Group;
  boatOffset: number;
  boatDir: number;
  cycleOffset: number;
  cycleDuration: number;
  angle: number;
  state: 'closed' | 'warning' | 'opening' | 'open' | 'closing';
}

export interface CarSpawn {
  id: string;
  team: 'cops' | 'robbers';
  kind: 'cop_cruiser' | 'vip_suv' | 'robber_coupe';
  name: string;
  s: number;
  lat: number;
}

export interface CivilianSpawn {
  id: string;
  s: number;
  lat: number;
  dir: 1 | -1;
  speed: number;
  variant: number;
  kind?: CivilianKind;
}

export interface ClosestTrackInfo {
  sample: TrackSample;
  lateral: number;
  roadY: number;
  slopePitch: number;
  distSq: number;
  onFork: boolean;
  roadHalfWidth: number;
  clampCenterX: number;
  clampCenterZ: number;
  clampNx: number;
  clampNz: number;
  clampSideLimit: number;
  clampMinLat: number;
  clampMaxLat: number;
}

export interface RoadObstacle {
  id: string;
  s: number;
  lat: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  halfW: number;
  halfL: number;
}

export interface BoulderSpawn {
  id: string;
  s: number;
  side: -1 | 1;
  radius: number;
  rollSpeed: number;
}

export interface ForkPickup {
  id: string;
  forkId: string;
  kind: 'repair' | 'cash' | 'boost';
  x: number;
  y: number;
  z: number;
  yaw: number;
  radius: number;
  rewardCash?: number;
  label: string;
  visual: THREE.Group;
}

export interface OilTrap {
  id: string;
  s: number;
  side: -1 | 1;
  drumX: number;
  drumY: number;
  drumZ: number;
  slickX: number;
  slickZ: number;
  yaw: number;
  slickRadius: number;
  drumsGroup: THREE.Group;
  slickMesh: THREE.Mesh;
  hitbox: THREE.Mesh;
}

export interface TreeOccluder {
  x: number;
  z: number;
  r: number;
  yBase: number;
  h: number;
}

export interface MapData {
  group: THREE.Group;
  bulletMeshes: THREE.Object3D[];
  losBlockers: THREE.Object3D[];
  treeOccluders: TreeOccluder[];
  radarPaths: RadarPath[];
  heliPos: THREE.Vector3;
  heliRadius: number;
  helicopter: HelicopterVisual;
  extractRingMat: THREE.MeshBasicMaterial;
  samples: TrackSample[];
  totalLength: number;
  forks: ForkTrack[];
  ramps: SplineRamp[];
  obstacles: RoadObstacle[];
  boulderSpawns: BoulderSpawn[];
  forkPickups: ForkPickup[];
  oilTraps: OilTrap[];
  drawbridges: DrawbridgeState[];
  carSpawns: CarSpawn[];
  civilianSpawns: CivilianSpawn[];
  vipStartS: number;
  sampleAtS: (s: number) => TrackSample;
  findClosestTrackPoint: (x: number, z: number, hintS?: number) => ClosestTrackInfo;
}

const MAIN_HALF_WIDTH = 13.8; // Spacious 27.6m 4-lane alpine highway for clean flanking & fair side-by-side gunfights!
export const VIP_START_S = 310; // Convoy starts ~180-206m ahead so the chase builds tension before first shots!

function buildSamplesFromCurve(
  curve: THREE.CatmullRomCurve3,
  count: number,
  halfWidth: number
): { samples: TrackSample[]; totalLength: number } {
  const totalLength = curve.getLength();
  const samples: TrackSample[] = [];
  for (let i = 0; i <= count; i++) {
    const u = i / count;
    const p = curve.getPointAt(u);
    const t = curve.getTangentAt(u);
    const horizLen = Math.hypot(t.x, t.z) || 1;
    const tx = t.x / horizLen;
    const tz = t.z / horizLen;
    const nx = -tz;
    const nz = tx;
    const yaw = Math.atan2(-tx, -tz);
    const slopePitch = Math.atan2(t.y, horizLen);
    samples.push({
      s: u * totalLength,
      x: p.x,
      y: p.y,
      z: p.z,
      tx,
      tz,
      nx,
      nz,
      yaw,
      slopePitch,
      halfWidth,
    });
  }
  return { samples, totalLength };
}

function buildRibbonGeometry(
  samples: TrackSample[],
  latLeft: number,
  latRight: number,
  yOffset: number,
  uvRepeatPerMeter = 0.06,
  skipFn?: (s: number) => boolean
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i < samples.length; i++) {
    const sp = samples[i];
    positions.push(
      sp.x + sp.nx * latLeft,
      sp.y + yOffset,
      sp.z + sp.nz * latLeft,
      sp.x + sp.nx * latRight,
      sp.y + yOffset,
      sp.z + sp.nz * latRight
    );
    const v = sp.s * uvRepeatPerMeter;
    uvs.push(0, v, 1, v);
    if (i < samples.length - 1) {
      if (skipFn && (skipFn(sp.s) || skipFn(samples[i + 1].s))) continue;
      const a = i * 2;
      const b = i * 2 + 1;
      const c = i * 2 + 2;
      const d = i * 2 + 3;
      indices.push(a, b, c, b, d, c);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildWallRibbon(
  samples: TrackSample[],
  lat: number,
  wallHeight: number,
  thickness: number,
  yOffsetBase: number,
  skipFn?: (s: number) => boolean
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  let vertOffset = 0;

  for (let i = 0; i < samples.length - 1; i++) {
    const a = samples[i];
    const b = samples[i + 1];
    if (skipFn && (skipFn(a.s) || skipFn(b.s))) continue;

    const addFace = (p0: number[], p1: number[], p2: number[], p3: number[], uLen: number) => {
      positions.push(...p0, ...p1, ...p2, ...p3);
      uvs.push(0, 0, uLen, 0, uLen, 1, 0, 1);
      indices.push(
        vertOffset, vertOffset + 1, vertOffset + 2,
        vertOffset, vertOffset + 2, vertOffset + 3
      );
      vertOffset += 4;
    };

    const hLatIn = lat - thickness * 0.5;
    const hLatOut = lat + thickness * 0.5;
    const len = Math.max(0.1, b.s - a.s) * 0.14;

    const ay = a.y + yOffsetBase;
    const by = b.y + yOffsetBase;

    const aInB = [a.x + a.nx * hLatIn, ay, a.z + a.nz * hLatIn];
    const aInT = [a.x + a.nx * hLatIn, ay + wallHeight, a.z + a.nz * hLatIn];
    const bInB = [b.x + b.nx * hLatIn, by, b.z + b.nz * hLatIn];
    const bInT = [b.x + b.nx * hLatIn, by + wallHeight, b.z + b.nz * hLatIn];

    const aOutB = [a.x + a.nx * hLatOut, ay, a.z + a.nz * hLatOut];
    const aOutT = [a.x + a.nx * hLatOut, ay + wallHeight, a.z + a.nz * hLatOut];
    const bOutB = [b.x + b.nx * hLatOut, by, b.z + b.nz * hLatOut];
    const bOutT = [b.x + b.nx * hLatOut, by + wallHeight, b.z + b.nz * hLatOut];

    addFace(aInB, bInB, bInT, aInT, len);
    addFace(bOutB, aOutB, aOutT, bOutT, len);
    addFace(aInT, bInT, bOutT, aOutT, len);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createBoatModel(variant: 'cargo' | 'tug', tex: ProceduralTextures): THREE.Group {
  const g = new THREE.Group();
  const isCargo = variant === 'cargo';
  const hullLen = isCargo ? 36 : 24;
  const hullW = isCargo ? 8.8 : 6.6;

  const matHull = new THREE.MeshStandardMaterial({
    color: isCargo ? 0x702622 : 0x1f3b5c,
    roughness: 0.65,
    metalness: 0.25,
  });
  const matDeck = new THREE.MeshStandardMaterial({ color: 0x3b424c, roughness: 0.8 });
  const matWhite = new THREE.MeshStandardMaterial({ color: 0xe9edf2, roughness: 0.55 });
  const matStripe = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.45 });
  const matContainerA = new THREE.MeshStandardMaterial({ map: tex.containerBlue, roughness: 0.65, metalness: 0.45 });
  const matContainerB = new THREE.MeshStandardMaterial({ map: tex.containerRed, roughness: 0.65, metalness: 0.45 });

  const hull = new THREE.Mesh(new THREE.BoxGeometry(hullLen, 3.4, hullW), matHull);
  hull.position.y = -0.2;
  g.add(hull);

  const bow = new THREE.Mesh(new THREE.ConeGeometry(hullW * 0.52, 6.0, 4), matHull);
  bow.rotation.z = -Math.PI / 2;
  bow.rotation.x = Math.PI / 4;
  bow.scale.set(0.7, 1, 1);
  bow.position.set(hullLen / 2 + 2.4, -0.1, 0);
  g.add(bow);

  const deck = new THREE.Mesh(new THREE.BoxGeometry(hullLen - 0.8, 0.3, hullW - 0.6), matDeck);
  deck.position.y = 1.5;
  g.add(deck);

  const cabin = new THREE.Mesh(
    new THREE.BoxGeometry(isCargo ? 6.8 : 5.6, isCargo ? 5.2 : 4.2, hullW * 0.72),
    matWhite
  );
  cabin.position.set(isCargo ? -hullLen * 0.32 : -1.5, 4.0, 0);
  g.add(cabin);

  const funnel = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.85, 2.8, 8), matStripe);
  funnel.position.set(isCargo ? -hullLen * 0.36 : -2.6, 7.2, 0);
  g.add(funnel);

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 6.8, 6), matWhite);
  mast.position.set(isCargo ? -hullLen * 0.25 : 0.2, 8.0, 0);
  g.add(mast);

  if (isCargo) {
    [-2.5, 5.5].forEach((cx, idx) => {
      [-2.0, 2.0].forEach((cz) => {
        const cont = new THREE.Mesh(
          new THREE.BoxGeometry(7.2, 2.8, 3.0),
          (idx + (cz > 0 ? 1 : 0)) % 2 === 0 ? matContainerA : matContainerB
        );
        cont.position.set(cx, 3.1, cz);
        g.add(cont);
      });
    });
  }
  return g;
}

function createOverheadGantry(
  sp: TrackSample,
  width: number,
  signTex: THREE.CanvasTexture,
  matSteel: THREE.MeshStandardMaterial
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(sp.x, sp.y, sp.z);
  g.rotation.y = sp.yaw;

  const h = 9.2;
  const span = width + 4.4;
  [-span / 2, span / 2].forEach((px) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, h + 1.4, 8), matSteel);
    leg.position.set(px, (h + 1.4) / 2 - 0.5, 0);
    g.add(leg);
  });
  const truss = new THREE.Mesh(new THREE.BoxGeometry(span + 0.8, 0.65, 0.7), matSteel);
  truss.position.set(0, h, 0);
  g.add(truss);

  const boardW = Math.min(18.5, span * 0.62);
  const boardH = boardW * 0.31;
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(boardW, boardH, 0.35),
    new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.45, metalness: 0.1 })
  );
  board.position.set(0, h - 0.4, 0.45);
  g.add(board);

  return g;
}

function createCabin(
  w: number,
  d: number,
  h: number,
  matWood: THREE.MeshStandardMaterial,
  matRoof: THREE.MeshStandardMaterial,
  matWindow: THREE.MeshStandardMaterial
): THREE.Group {
  const g = new THREE.Group();
  const matTrim = new THREE.MeshStandardMaterial({ color: 0x2b1d12, roughness: 0.88 });
  const matStone = new THREE.MeshStandardMaterial({ color: 0x5c6064, roughness: 0.92 });

  const foundation = new THREE.Mesh(new THREE.BoxGeometry(w + 0.4, 0.7, d + 0.4), matStone);
  foundation.position.y = 0.35;
  g.add(foundation);

  const base = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), matWood);
  base.position.y = h / 2 + 0.4;
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);

  // Authentic pitched A-frame gable roof with overhanging eaves!
  const roofH = Math.max(2.6, d * 0.38);
  const eaveX = w * 0.5 + 0.9;
  const eaveZ = d * 0.5 + 0.95;
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-eaveZ, 0);
  roofShape.lineTo(eaveZ, 0);
  roofShape.lineTo(0, roofH);
  roofShape.closePath();
  const roofGeo = new THREE.ExtrudeGeometry(roofShape, {
    depth: eaveX * 2,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.12,
    bevelSegments: 2,
  });
  roofGeo.translate(0, 0, -eaveX);
  roofGeo.rotateY(Math.PI / 2);
  roofGeo.computeVertexNormals();
  const roof = new THREE.Mesh(roofGeo, matRoof);
  roof.position.y = h + 0.25;
  roof.castShadow = true;
  g.add(roof);

  // Stone chimney
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(1.3, roofH + 2.1, 1.3), matStone);
  chimney.position.set(w * 0.28, h + roofH * 0.55, -d * 0.18);
  g.add(chimney);

  // Warm lit cabin windows with timber frames
  [-w * 0.26, w * 0.26].forEach((wx) => {
    const frameF = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.55, 0.12), matTrim);
    frameF.position.set(wx, h * 0.58 + 0.35, d / 2 + 0.04);
    const winF = new THREE.Mesh(new THREE.PlaneGeometry(1.42, 1.24), matWindow);
    winF.position.set(wx, h * 0.58 + 0.35, d / 2 + 0.11);
    const frameB = frameF.clone();
    frameB.position.z = -d / 2 - 0.04;
    const winB = winF.clone();
    winB.rotation.y = Math.PI;
    winB.position.z = -d / 2 - 0.11;
    g.add(frameF, winF, frameB, winB);
  });

  // Front doorway & porch overhang
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.65, 2.55, 0.14), matTrim);
  door.position.set(0, 1.55, d / 2 + 0.05);
  const porchRoof = new THREE.Mesh(new THREE.BoxGeometry(w * 0.42, 0.22, 2.2), matRoof);
  porchRoof.position.set(0, 3.05, d / 2 + 1.0);
  porchRoof.rotation.x = 0.16;
  [-w * 0.18, w * 0.18].forEach((px) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.11, 2.95, 8), matTrim);
    post.position.set(px, 1.5, d / 2 + 1.85);
    g.add(post);
  });
  g.add(door, porchRoof);

  return g;
}

function createRedTrussBridge(
  sp: TrackSample,
  spanLen: number,
  halfWidth: number,
  matAsphalt: THREE.MeshStandardMaterial,
  matYellow: THREE.MeshStandardMaterial,
  matConcrete: THREE.MeshStandardMaterial,
  matWater: THREE.MeshPhysicalMaterial
): THREE.Group {
  // Iconic Tactical Intervention RED STEEL TRUSS BRIDGE spanning a deep mountain river gorge!
  const g = new THREE.Group();
  g.position.set(sp.x, sp.y, sp.z);
  g.rotation.y = sp.yaw;

  const matRedSteel = new THREE.MeshStandardMaterial({
    color: 0x8f2922,
    roughness: 0.46,
    metalness: 0.68,
  });
  const matDarkSteel = new THREE.MeshStandardMaterial({
    color: 0x3b2624,
    roughness: 0.52,
    metalness: 0.6,
  });

  // Deep river water flowing below gorge
  const river = new THREE.Mesh(new THREE.PlaneGeometry(420, spanLen + 36), matWater);
  river.rotation.x = -Math.PI / 2;
  river.position.y = -11.2;
  g.add(river);

  // Concrete canyon piers at both banks
  [-spanLen / 2, spanLen / 2].forEach((lz) => {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(halfWidth * 2 + 6, 15, 7.5), matConcrete);
    pier.position.set(0, -7.8, lz);
    g.add(pier);
  });

  // Bridge deck asphalt
  const deck = new THREE.Mesh(new THREE.BoxGeometry(halfWidth * 2 + 1.2, 1.1, spanLen + 2), matAsphalt);
  deck.position.y = -0.55;
  deck.receiveShadow = true;
  g.add(deck);

  // Center double yellow stripes
  [-0.35, 0.35].forEach((sx) => {
    const line = new THREE.Mesh(new THREE.PlaneGeometry(0.28, spanLen + 1), matYellow);
    line.rotation.x = -Math.PI / 2;
    line.position.set(sx, 0.04, 0);
    g.add(line);
  });

  // Heavy lower curb barriers
  [-halfWidth - 0.15, halfWidth + 0.15].forEach((rx) => {
    const curb = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.35, spanLen + 2), matRedSteel);
    curb.position.set(rx, 0.62, 0);
    g.add(curb);
  });

  // Iconic Red Lattice Truss Arches (vertical posts, top chords, X-braces, overhead portal crossbars)
  const trussH = 10.6;
  const bays = 7;
  const bayLen = spanLen / bays;
  const sideX = halfWidth + 0.4;

  [-sideX, sideX].forEach((sx) => {
    // Top longitudinal chord
    const topChord = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.85, spanLen - 1.5), matRedSteel);
    topChord.position.set(sx, trussH, 0);
    g.add(topChord);

    // Bottom steel girder
    const botChord = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.0, spanLen + 1), matDarkSteel);
    botChord.position.set(sx, 0.25, 0);
    g.add(botChord);

    for (let i = 0; i <= bays; i++) {
      const bz = -spanLen / 2 + i * bayLen;
      // Vertical post
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.68, trussH, 0.68), matRedSteel);
      post.position.set(sx, trussH / 2, bz);
      g.add(post);

      // Diagonal X braces inside each bay
      if (i < bays) {
        const midZ = bz + bayLen / 2;
        const diagLen = Math.hypot(bayLen, trussH);
        const angle = Math.atan2(bayLen, trussH);
        const d1 = new THREE.Mesh(new THREE.BoxGeometry(0.42, diagLen, 0.42), matRedSteel);
        d1.position.set(sx, trussH / 2, midZ);
        d1.rotation.x = angle;
        const d2 = d1.clone();
        d2.rotation.x = -angle;
        g.add(d1, d2);
      }
    }
  });

  // Overhead crossbeams tying left & right trusses together
  for (let i = 0; i <= bays; i++) {
    const bz = -spanLen / 2 + i * bayLen;
    const beam = new THREE.Mesh(new THREE.BoxGeometry(sideX * 2 + 0.8, 0.62, 0.62), matRedSteel);
    beam.position.set(0, trussH, bz);
    g.add(beam);

    // Corner gusset braces
    if (i === 0 || i === bays) {
      [-1, 1].forEach((side) => {
        const strut = new THREE.Mesh(new THREE.BoxGeometry(0.45, 4.4, 0.45), matRedSteel);
        strut.position.set(side * (sideX - 1.4), trussH - 1.5, bz);
        strut.rotation.z = side * 0.72;
        g.add(strut);
      });
    }
  }

  return g;
}

export function buildCurvingChaseMap(tex: ProceduralTextures): MapData {
  const group = new THREE.Group();
  const bulletMeshes: THREE.Object3D[] = [];
  const losBlockers: THREE.Object3D[] = [];
  const treeOccluders: TreeOccluder[] = [];
  const radarPaths: RadarPath[] = [];
  const ramps: SplineRamp[] = [];
  const drawbridges: DrawbridgeState[] = [];

  // --- MASTER 3D ROLLING ALPINE HIGHWAY (~2,380m) ---
  // Inspired by Tactical Intervention's Highway map: rolling hills, sweeping S-curves,
  // wide valley bends, lifting river drawbridge, iconic red steel truss bridge, and Pine Ridge Lodge!
  const mainControlPoints = [
    new THREE.Vector3(0, 0, 580),        // 0: Robber launch straight (concrete sound wall left)
    new THREE.Vector3(14, 0.2, 470),     // 1: Sweeping right bend starts — breaks long sniper sightline!
    new THREE.Vector3(88, 1.8, 365),     // 2: Convoy launch zone tucked around first S-curve
    new THREE.Vector3(165, 3.8, 255),    // 3: Tight mountain curve + Fork #1 split approaches
    new THREE.Vector3(132, 6.2, 130),    // 4: Sharp S-bend back left overlooking valley
    new THREE.Vector3(235, 5.2, -5),     // 5: Rejoin zone from Backroad Fork #1!
    new THREE.Vector3(388, 2.2, -62),    // 6: Fast industrial mill S-curve framing snow peaks
    new THREE.Vector3(522, 0.0, -172),   // 7: Approach to Drawbridge river canyon
    new THREE.Vector3(545, 0.0, -335),   // 8: DRAWBRIDGE #1 over river (boat passes below!)
    new THREE.Vector3(475, 2.2, -460),   // 9: Sweeping left bend & Fork #2 split!
    new THREE.Vector3(340, 5.2, -520),   // 10: High timberland crest heading west
    new THREE.Vector3(185, 4.5, -525),   // 11: Rejoin zone + tunnel bore left!
    new THREE.Vector3(30, 4.5, -520),    // 12: RED STEEL TRUSS BRIDGE over deep gorge!
    new THREE.Vector3(-125, 4.5, -495),  // 13: Dramatic exit bend framed by red maples
    new THREE.Vector3(-255, 6.2, -405),  // 14: Sweeping southwest mountain crest
    new THREE.Vector3(-345, 4.0, -275),  // 15: Pine valley descent toward extraction
    new THREE.Vector3(-385, 2.0, -135),  // 16: Final sprint straight framing Pine Ridge Lodge
    new THREE.Vector3(-395, 2.0, -35),   // 17: Pine Ridge Lodge & Rescue Helipad Complex!
  ];

  const mainCurve = new THREE.CatmullRomCurve3(mainControlPoints, false, 'catmullrom', 0.45);
  const { samples, totalLength } = buildSamplesFromCurve(mainCurve, 280, MAIN_HALF_WIDTH);

  const sampleAtS = (s: number): TrackSample => {
    const clamped = THREE.MathUtils.clamp(s, 0, totalLength);
    const fIdx = (clamped / totalLength) * (samples.length - 1);
    const i0 = Math.floor(fIdx);
    const i1 = Math.min(samples.length - 1, i0 + 1);
    const t = fIdx - i0;
    const a = samples[i0];
    const b = samples[i1];
    const tx = THREE.MathUtils.lerp(a.tx, b.tx, t);
    const tz = THREE.MathUtils.lerp(a.tz, b.tz, t);
    const len = Math.hypot(tx, tz) || 1;
    const ntx = tx / len;
    const ntz = tz / len;
    return {
      s: clamped,
      x: THREE.MathUtils.lerp(a.x, b.x, t),
      y: THREE.MathUtils.lerp(a.y, b.y, t),
      z: THREE.MathUtils.lerp(a.z, b.z, t),
      tx: ntx,
      tz: ntz,
      nx: -ntz,
      nz: ntx,
      yaw: Math.atan2(-ntx, -ntz),
      slopePitch: THREE.MathUtils.lerp(a.slopePitch, b.slopePitch, t),
      halfWidth: MAIN_HALF_WIDTH,
    };
  };

  // --- SHARED MATERIALS ---
  const roadTex = tex.asphalt.clone();
  roadTex.needsUpdate = true;
  roadTex.repeat.set(1, 1);
  roadTex.wrapS = THREE.RepeatWrapping;
  roadTex.wrapT = THREE.RepeatWrapping;

  const matAsphalt = new THREE.MeshStandardMaterial({
    map: roadTex,
    bumpMap: tex.asphaltBump,
    bumpScale: 0.055,
    roughnessMap: tex.asphaltRoughness,
    roughness: 0.86,
    metalness: 0.08,
    envMapIntensity: 1.15,
    side: THREE.DoubleSide,
  });
  const backroadTex = tex.asphalt.clone();
  backroadTex.needsUpdate = true;
  backroadTex.repeat.set(0.6, 1);
  const matBackroad = new THREE.MeshStandardMaterial({
    map: backroadTex,
    color: 0x7b7f82,
    bumpMap: tex.asphaltBump,
    bumpScale: 0.06,
    roughnessMap: tex.asphaltRoughness,
    roughness: 0.9,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });
  const matConcrete = new THREE.MeshStandardMaterial({
    map: tex.concreteWall,
    bumpMap: tex.rockBump,
    bumpScale: 0.08,
    roughness: 0.84,
    metalness: 0.05,
  });
  const matGuardrail = new THREE.MeshStandardMaterial({
    map: tex.guardrail,
    roughness: 0.24,
    metalness: 0.88,
    envMapIntensity: 1.35,
  });
  const matRock = new THREE.MeshStandardMaterial({
    map: tex.rockCliff,
    bumpMap: tex.rockBump,
    bumpScale: 0.42,
    roughness: 0.9,
    metalness: 0.04,
  });
  const matWood = new THREE.MeshStandardMaterial({
    map: tex.woodSiding,
    roughness: 0.88,
  });
  const matRoofDark = new THREE.MeshStandardMaterial({ color: 0x3b3532, roughness: 0.88 });
  const matSilo = new THREE.MeshStandardMaterial({
    map: tex.corrugatedMetal,
    roughness: 0.46,
    metalness: 0.62,
  });
  const matChainLink = new THREE.MeshStandardMaterial({
    map: tex.chainLink,
    transparent: true,
    alphaTest: 0.35,
    side: THREE.DoubleSide,
    roughness: 0.55,
    metalness: 0.72,
  });
  const matYellow = new THREE.MeshStandardMaterial({
    color: 0xf4c430,
    roughness: 0.78,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const matWhite = new THREE.MeshStandardMaterial({
    color: 0xedf2f7,
    roughness: 0.82,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const matHazard = new THREE.MeshStandardMaterial({
    map: tex.hazardStripe,
    roughness: 0.72,
    metalness: 0.08,
  });
  const matTowerSteel = new THREE.MeshStandardMaterial({
    color: 0x36434e,
    roughness: 0.46,
    metalness: 0.72,
  });
  const matDarkPole = new THREE.MeshStandardMaterial({ color: 0x4b3b2c, roughness: 0.94 });
  const matWater = new THREE.MeshPhysicalMaterial({
    color: 0x155d80,
    bumpMap: tex.waterBump,
    bumpScale: 0.16,
    roughness: 0.12,
    metalness: 0.34,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });
  const matWarmWin = new THREE.MeshStandardMaterial({
    color: 0xffe49e,
    emissive: 0xffb347,
    emissiveIntensity: 0.9,
    roughness: 0.25,
  });
  const matAmberGlow = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0xf59e0b,
    emissiveIntensity: 2.0,
  });

  // --- KEY LANDMARK ARC-LENGTH POSITIONS ---
  const fork1StartS = totalLength * 0.175;
  const fork1EndS = totalLength * 0.355;
  const drawbridgeEarlyS = totalLength * 0.415; // River Crossing #1: Canal Drawbridge Jump!
  const drawbridgeS = totalLength * 0.505; // River Crossing #2: Main River Lifting Drawbridge!
  const fork2StartS = totalLength * 0.565;
  const fork2EndS = totalLength * 0.685;
  const trussBridgeS = totalLength * 0.74; // River Crossing #3: Iconic Red Steel Truss Bridge!
  const trussHalfSpan = 48;

  const isInsideDrawbridge = (s: number, pad = 0) =>
    Math.abs(s - drawbridgeEarlyS) < 28 + pad || Math.abs(s - drawbridgeS) < 28 + pad;
  const isInsideTrussBridge = (s: number, pad = 0) => Math.abs(s - trussBridgeS) < trussHalfSpan + pad;
  const isInsideAnyBridge = (s: number, pad = 0) => isInsideDrawbridge(s, pad) || isInsideTrussBridge(s, pad);
  const isBridgeCut = (s: number) =>
    Math.abs(s - drawbridgeEarlyS) < 27.5 ||
    Math.abs(s - drawbridgeS) < 27.5 ||
    Math.abs(s - trussBridgeS) < trussHalfSpan - 1;

  // --- BUILD THE TWO TRUE SEPARATE FORK ROUTES FIRST (so terrain hugs BOTH!) ---
  const obstacles: RoadObstacle[] = [];
  const forks: ForkTrack[] = [];
  const buildFork = (
    id: string,
    joinStartS: number,
    joinEndS: number,
    sideSign: number,
    archWidth: number,
    forkHalfW: number,
    elevPeak = 2.6
  ): ForkTrack => {
    const p0 = sampleAtS(joinStartS);
    const p1 = sampleAtS(THREE.MathUtils.lerp(joinStartS, joinEndS, 0.2));
    const p2 = sampleAtS(THREE.MathUtils.lerp(joinStartS, joinEndS, 0.48));
    const p3 = sampleAtS(THREE.MathUtils.lerp(joinStartS, joinEndS, 0.76));
    const p4 = sampleAtS(joinEndS);

    const pts = [
      new THREE.Vector3(p0.x + p0.nx * sideSign * (MAIN_HALF_WIDTH - 4), p0.y, p0.z + p0.nz * sideSign * (MAIN_HALF_WIDTH - 4)),
      new THREE.Vector3(p1.x + p1.nx * sideSign * (MAIN_HALF_WIDTH + archWidth * 0.74), p1.y + elevPeak * 0.55, p1.z + p1.nz * sideSign * (MAIN_HALF_WIDTH + archWidth * 0.74)),
      new THREE.Vector3(p2.x + p2.nx * sideSign * (MAIN_HALF_WIDTH + archWidth), p2.y + elevPeak, p2.z + p2.nz * sideSign * (MAIN_HALF_WIDTH + archWidth)),
      new THREE.Vector3(p3.x + p3.nx * sideSign * (MAIN_HALF_WIDTH + archWidth * 0.68), p3.y + elevPeak * 0.5, p3.z + p3.nz * sideSign * (MAIN_HALF_WIDTH + archWidth * 0.68)),
      new THREE.Vector3(p4.x + p4.nx * sideSign * (MAIN_HALF_WIDTH - 4), p4.y, p4.z + p4.nz * sideSign * (MAIN_HALF_WIDTH - 4)),
    ];
    const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.48);
    const built = buildSamplesFromCurve(curve, 52, forkHalfW);

    const mesh = new THREE.Mesh(
      buildRibbonGeometry(built.samples, -forkHalfW, forkHalfW, 0.03, 0.065),
      matBackroad
    );
    mesh.receiveShadow = true;
    group.add(mesh);
    bulletMeshes.push(mesh);

    // Subtle yellow center line on secret backroad fork
    const centerLine = new THREE.Mesh(
      buildRibbonGeometry(built.samples, -0.22, 0.22, 0.055, 0.06),
      matYellow
    );
    group.add(centerLine);

    // Guardrail on outer fork edge
    const outerRail = new THREE.Mesh(
      buildWallRibbon(built.samples, sideSign * (forkHalfW + 0.4), 0.95, 0.42, 0),
      matGuardrail
    );
    group.add(outerRail);

    radarPaths.push({
      points: built.samples.filter((_, i) => i % 2 === 0).map((sp) => ({ x: sp.x, z: sp.z })),
      width: forkHalfW * 1.9,
      kind: 'fork',
    });

    const fork: ForkTrack = {
      id,
      sideSign,
      samples: built.samples,
      totalLength: built.totalLength,
      joinStartS,
      joinEndS,
      halfWidth: forkHalfW,
    };
    forks.push(fork);
    return fork;
  };

  // Fork #1: Tighter RIGHT-side "Industrial Backroad Shortcut" — bypasses the Main Hwy Toll Plaza & boulder corridor!
  const backroadFork = buildFork('fork_backroad', fork1StartS, fork1EndS, 1, 34, 8.6, 1.8);
  // Fork #2: Left-side elevated "Canyon Ridge Tunnel Bypass" — high ground flank overlooking the main highway!
  const ridgeFork = buildFork('fork_ridge', fork2StartS, fork2EndS, -1, 28, 8.2, 5.4);

  // Helper: realistic orange/white concrete Jersey barrier chicane with warning beacon
  const addBarrierChicane = (
    id: string,
    sp: TrackSample,
    lat: number,
    length = 7.6,
    width = 1.15
  ) => {
    const bx = sp.x + sp.nx * lat;
    const bz = sp.z + sp.nz * lat;
    const bGroup = new THREE.Group();
    bGroup.position.set(bx, sp.y, bz);
    bGroup.rotation.y = sp.yaw;

    const njShape = new THREE.Shape();
    njShape.moveTo(-width * 0.5, 0);
    njShape.lineTo(width * 0.5, 0);
    njShape.lineTo(width * 0.46, 0.28);
    njShape.lineTo(width * 0.24, 0.62);
    njShape.lineTo(width * 0.2, 1.18);
    njShape.lineTo(-width * 0.2, 1.18);
    njShape.lineTo(-width * 0.24, 0.62);
    njShape.lineTo(-width * 0.46, 0.28);
    njShape.closePath();
    const njGeo = new THREE.ExtrudeGeometry(njShape, {
      depth: length,
      bevelEnabled: true,
      bevelSize: 0.03,
      bevelThickness: 0.04,
      bevelSegments: 2,
    });
    njGeo.translate(0, 0, -length * 0.5);
    const base = new THREE.Mesh(njGeo, matHazard);
    base.castShadow = true;
    base.receiveShadow = true;
    const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.22, 10), matAmberGlow);
    beacon.position.set(0, 1.32, length * 0.36);
    const beacon2 = beacon.clone();
    beacon2.position.z = -length * 0.36;
    bGroup.add(base, beacon, beacon2);
    group.add(bGroup);
    bulletMeshes.push(base);
    losBlockers.push(base);
    obstacles.push({
      id,
      s: sp.s,
      lat,
      x: bx,
      y: sp.y,
      z: bz,
      yaw: sp.yaw,
      halfW: width * 0.5,
      halfL: length * 0.5,
    });
  };

  // Place rustic wooden cabin, chain-link fence, industrial grain silos & tight ambush chicanes along Backroad Fork #1!
  {
    const c1 = backroadFork.samples[14];
    const cabin = createCabin(10.5, 8.2, 5.2, matWood, matRoofDark, matWarmWin);
    cabin.position.set(c1.x + c1.nx * 18.5, c1.y - 0.1, c1.z + c1.nz * 18.5);
    cabin.rotation.y = c1.yaw - Math.PI * 0.5;
    group.add(cabin);
    losBlockers.push(cabin);

    // Tall corrugated industrial grain silos & metal barn warehouse
    const sPos = backroadFork.samples[34];
    const sx = sPos.x + sPos.nx * 19;
    const sz = sPos.z + sPos.nz * 19;
    [-4.2, 4.2].forEach((offset) => {
      const silo = new THREE.Mesh(new THREE.CylinderGeometry(4.0, 4.0, 19, 14), matSilo);
      silo.position.set(sx + sPos.tx * offset, sPos.y + 9.2, sz + sPos.tz * offset);
      silo.castShadow = true;
      const cap = new THREE.Mesh(new THREE.ConeGeometry(4.2, 3.6, 14), matSilo);
      cap.position.set(sx + sPos.tx * offset, sPos.y + 20.5, sz + sPos.tz * offset);
      group.add(silo, cap);
      losBlockers.push(silo);
    });
    const barn = new THREE.Mesh(new THREE.BoxGeometry(12, 7.5, 19), matSilo);
    barn.position.set(sPos.x - sPos.nx * 18.5, sPos.y + 3.6, sPos.z - sPos.nz * 18.5);
    barn.rotation.y = sPos.yaw;
    group.add(barn);
    losBlockers.push(barn);

    // Overhead industrial steel mill pipe gantry framing the Backroad Shortcut
    const archSp = backroadFork.samples[24];
    const pipeG = new THREE.Group();
    pipeG.position.set(archSp.x, archSp.y, archSp.z);
    pipeG.rotation.y = archSp.yaw;
    [-backroadFork.halfWidth - 0.6, backroadFork.halfWidth + 0.6].forEach((px) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.95, 8.8, 0.95), matTowerSteel);
      leg.position.set(px, 4.4, 0);
      leg.castShadow = true;
      pipeG.add(leg);
    });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, backroadFork.halfWidth * 2 + 2.2, 10), matSilo);
    beam.rotation.z = Math.PI / 2;
    beam.position.set(0, 8.4, 0);
    pipeG.add(beam);
    group.add(pipeG);

    // Tight ambush chicanes inside Backroad Shortcut (rewards skillful tight driving!)
    addBarrierChicane('backroad_chicane_1', backroadFork.samples[18], -3.6, 8.0, 1.25);
    addBarrierChicane('backroad_chicane_2', backroadFork.samples[31], 3.8, 8.0, 1.25);

    // Chain-link industrial fence running beside Backroad Fork
    const fence = new THREE.Mesh(
      buildWallRibbon(backroadFork.samples.slice(18, 42), backroadFork.halfWidth + 1.8, 2.8, 0.1, 0),
      matChainLink
    );
    group.add(fence);
  }

  // --- CONCRETE MOUNTAIN HIGHWAY TUNNEL & COVER ALONG RIDGE FORK #2 (iconic Tactical Intervention tunnel!) ---
  {
    const tunnelMatRoof = new THREE.MeshStandardMaterial({
      map: tex.concreteWall,
      color: 0x6f757c,
      roughness: 0.9,
      metalness: 0.05,
    });
    const matTunnelLight = new THREE.MeshStandardMaterial({
      color: 0xfff3c4,
      emissive: 0xf59e0b,
      emissiveIntensity: 2.4,
    });
    const tunnelSlice = ridgeFork.samples.slice(17, 34);
    const tW = ridgeFork.halfWidth + 0.5;
    const tH = 6.9;
    const leftTunWall = new THREE.Mesh(buildWallRibbon(tunnelSlice, -tW, tH, 1.4, 0), tunnelMatRoof);
    const rightTunWall = new THREE.Mesh(buildWallRibbon(tunnelSlice, tW, tH, 1.4, 0), tunnelMatRoof);
    const tunRoof = new THREE.Mesh(buildRibbonGeometry(tunnelSlice, -tW - 0.8, tW + 0.8, tH, 1.2), tunnelMatRoof);
    tunRoof.receiveShadow = true;
    tunRoof.castShadow = true;
    group.add(leftTunWall, rightTunWall, tunRoof);
    losBlockers.push(leftTunWall, rightTunWall, tunRoof);

    // Warm overhead sodium tunnel lights guiding drivers at speed
    for (let i = 19; i < 33; i += 4) {
      const lsp = ridgeFork.samples[i];
      const strip = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.18, 0.55), matTunnelLight);
      strip.position.set(lsp.x, lsp.y + tH - 0.16, lsp.z);
      strip.rotation.y = lsp.yaw;
      group.add(strip);
    }

    // Small rock ridge arch hill cap crowning the tunnel
    const midTun = ridgeFork.samples[25];
    const capRock = new THREE.Mesh(new THREE.BoxGeometry(tW * 2 + 8, 5.5, 48), matRock);
    capRock.position.set(midTun.x, midTun.y + tH + 2.8, midTun.z);
    capRock.rotation.y = midTun.yaw;
    group.add(capRock);
    losBlockers.push(capRock);

    // Staggered tactical barrier inside the ridge tunnel approach
    addBarrierChicane('ridge_chicane_1', ridgeFork.samples[13], 3.2, 7.2, 1.2);
  }

  // --- OPEN HIGHWAY FLOW (removed lane-blocking concrete roadblock & truck pileup for fair high-speed gunfights!) ---
  {
    // Subtle outer-shoulder construction marker cones opposite Ridge Tunnel Bypass (wide center lanes stay 100% open!)
    addBarrierChicane('main_merge_1', sampleAtS(totalLength * 0.605), -8.8, 9.5, 1.35);
    addBarrierChicane('main_merge_2', sampleAtS(totalLength * 0.642), 9.0, 9.5, 1.35);
  }

  // --- MAIN WINDING ASPHALT RIBBON (cut cleanly at both bridges!) ---
  const roadMesh = new THREE.Mesh(
    buildRibbonGeometry(samples, -MAIN_HALF_WIDTH, MAIN_HALF_WIDTH, 0.0, 0.055, isBridgeCut),
    matAsphalt
  );
  roadMesh.receiveShadow = true;
  group.add(roadMesh);
  bulletMeshes.push(roadMesh);

  // Double yellow center lines + crisp white shoulder lines
  group.add(
    new THREE.Mesh(buildRibbonGeometry(samples, -0.52, -0.16, 0.035, 0.05, isBridgeCut), matYellow),
    new THREE.Mesh(buildRibbonGeometry(samples, 0.16, 0.52, 0.035, 0.05, isBridgeCut), matYellow),
    new THREE.Mesh(buildRibbonGeometry(samples, -MAIN_HALF_WIDTH + 0.75, -MAIN_HALF_WIDTH + 1.15, 0.035, 0.05, isBridgeCut), matWhite),
    new THREE.Mesh(buildRibbonGeometry(samples, MAIN_HALF_WIDTH - 1.15, MAIN_HALF_WIDTH - 0.75, 0.035, 0.05, isBridgeCut), matWhite)
  );

  // Dashed lane dividers every 18m
  for (let s = 14; s < totalLength - 52; s += 19) {
    if (isInsideAnyBridge(s, 0)) continue;
    const sp = sampleAtS(s);
    [-MAIN_HALF_WIDTH * 0.5, MAIN_HALF_WIDTH * 0.5].forEach((lat) => {
      const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 7.2), matWhite);
      dash.rotation.order = 'YXZ';
      dash.rotation.y = sp.yaw;
      dash.rotation.x = -Math.PI / 2 + sp.slopePitch;
      dash.position.set(sp.x + sp.nx * lat, sp.y + 0.045, sp.z + sp.nz * lat);
      group.add(dash);
    });
  }

  // --- GUARDRAILS & START CONCRETE SOUND WALL (computed directly from real fork geometry!) ---
  const getForkMainGapRange = (f: ForkTrack) => {
    let startMin = Infinity;
    let startMax = -Infinity;
    let endMin = Infinity;
    let endMax = -Infinity;
    const midIdx = Math.floor(f.samples.length / 2);
    for (let i = 0; i < f.samples.length; i++) {
      const fs = f.samples[i];
      let bestSp = samples[0];
      let bestD = Infinity;
      for (let j = 0; j < samples.length; j++) {
        const d = Math.hypot(fs.x - samples[j].x, fs.z - samples[j].z);
        if (d < bestD) {
          bestD = d;
          bestSp = samples[j];
        }
      }
      // Open the guardrail everywhere the fork asphalt overlaps or comes within 10m of the main edge
      if (bestD < MAIN_HALF_WIDTH + f.halfWidth + 10) {
        if (i < midIdx) {
          startMin = Math.min(startMin, bestSp.s);
          startMax = Math.max(startMax, bestSp.s);
        } else {
          endMin = Math.min(endMin, bestSp.s);
          endMax = Math.max(endMax, bestSp.s);
        }
      }
    }
    return {
      s0: startMin - 10,
      s1: startMax + 16,
      e0: endMin - 16,
      e1: endMax + 10,
    };
  };
  const f1Gap = getForkMainGapRange(backroadFork);
  const f2Gap = getForkMainGapRange(ridgeFork);
  const isFork1GapRight = (s: number) => (s > f1Gap.s0 && s < f1Gap.s1) || (s > f1Gap.e0 && s < f1Gap.e1);
  const isFork2GapLeft = (s: number) => (s > f2Gap.s0 && s < f2Gap.s1) || (s > f2Gap.e0 && s < f2Gap.e1);
  const isHeliEnd = (s: number) => s > totalLength - 58;
  const isStartSoundWall = (s: number) => s < fork1StartS - 18;

  // Low sleek concrete barrier along left side of start launch (keeps alpine valley wide open!)
  const soundWall = new THREE.Mesh(
    buildWallRibbon(samples, -MAIN_HALF_WIDTH - 0.9, 1.35, 0.85, 0, (s) => !isStartSoundWall(s)),
    matConcrete
  );
  group.add(soundWall);
  bulletMeshes.push(soundWall);

  // Galvanized steel W-beam guardrails along both sides of the winding highway
  const railLeft = new THREE.Mesh(
    buildWallRibbon(
      samples,
      -MAIN_HALF_WIDTH - 0.55,
      1.05,
      0.48,
      0,
      (s) => isStartSoundWall(s) || isFork2GapLeft(s) || isInsideAnyBridge(s, 0) || isHeliEnd(s)
    ),
    matGuardrail
  );
  const railRight = new THREE.Mesh(
    buildWallRibbon(
      samples,
      MAIN_HALF_WIDTH + 0.55,
      1.05,
      0.48,
      0,
      (s) => isFork1GapRight(s) || isInsideAnyBridge(s, 0) || isHeliEnd(s)
    ),
    matGuardrail
  );
  group.add(railLeft, railRight);
  bulletMeshes.push(railLeft, railRight);

  // --- OVERHEAD GREEN HIGHWAY GANTRY SIGNS ---
  group.add(createOverheadGantry(sampleAtS(VIP_START_S + 85), MAIN_HALF_WIDTH * 2, tex.highwaySignMain, matTowerSteel));
  group.add(createOverheadGantry(sampleAtS(fork1StartS - 28), MAIN_HALF_WIDTH * 2, tex.highwaySignFork, matTowerSteel));
  group.add(createOverheadGantry(sampleAtS(fork2StartS - 26), MAIN_HALF_WIDTH * 2, tex.highwaySignFork, matTowerSteel));
  group.add(createOverheadGantry(sampleAtS(trussBridgeS - 85), MAIN_HALF_WIDTH * 2, tex.highwaySignMain, matTowerSteel));

  // --- YELLOW CHEVRON CURVE SIGNS (>) AUTO-PLACED ON SHARP OUTER BENDS (video 0:29!) ---
  const matChevron = new THREE.MeshStandardMaterial({ map: tex.chevronSign, roughness: 0.45 });
  for (let i = 4; i < samples.length - 12; i += 4) {
    const prev = samples[i - 3];
    const curr = samples[i];
    const next = samples[i + 3];
    if (isInsideAnyBridge(curr.s, 14) || isHeliEnd(curr.s)) continue;
    let dYaw = next.yaw - prev.yaw;
    while (dYaw > Math.PI) dYaw -= Math.PI * 2;
    while (dYaw < -Math.PI) dYaw += Math.PI * 2;
    if (Math.abs(dYaw) > 0.21) {
      const outerSide = dYaw > 0 ? 1 : -1;
      if (outerSide === 1 && isFork1GapRight(curr.s)) continue;
      if (outerSide === -1 && isFork2GapLeft(curr.s)) continue;
      const sx = curr.x + curr.nx * outerSide * (MAIN_HALF_WIDTH + 1.8);
      const sz = curr.z + curr.nz * outerSide * (MAIN_HALF_WIDTH + 1.8);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.8, 6), matTowerSteel);
      post.position.set(sx, curr.y + 1.4, sz);
      const plate = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.4, 0.1), matChevron);
      plate.position.set(sx, curr.y + 2.7, sz);
      plate.rotation.y = curr.yaw + (outerSide > 0 ? -0.25 : 0.25);
      group.add(post, plate);
    }
  }

  // --- WOODEN UTILITY POLES + SAGGING OVERHEAD POWER LINES (video 0:21–0:59!) ---
  const polePositions: THREE.Vector3[] = [];
  for (let s = 30; s < totalLength - 70; s += 68) {
    if (isInsideAnyBridge(s, 16) || isFork1GapRight(s)) continue;
    const sp = sampleAtS(s);
    const px = sp.x + sp.nx * (MAIN_HALF_WIDTH + 4.8);
    const pz = sp.z + sp.nz * (MAIN_HALF_WIDTH + 4.8);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 10.6, 6), matDarkPole);
    pole.position.set(px, sp.y + 5.0, pz);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.24, 0.24), matDarkPole);
    bar.position.set(px, sp.y + 9.4, pz);
    bar.rotation.y = sp.yaw;
    group.add(pole, bar);
    polePositions.push(new THREE.Vector3(px, sp.y + 9.4, pz));
  }
  const matWire = new THREE.LineBasicMaterial({ color: 0x1e2226, transparent: true, opacity: 0.65 });
  for (let i = 0; i < polePositions.length - 1; i++) {
    const a = polePositions[i];
    const b = polePositions[i + 1];
    if (a.distanceTo(b) > 95) continue;
    const mid = a.clone().lerp(b, 0.5);
    mid.y -= 1.3;
    const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
    const lineGeo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(8));
    group.add(new THREE.Line(lineGeo, matWire));
  }

  // --- RIVER CROSSINGS #1 & #2: TWO ANIMATED LIFTING DRAWBRIDGE JUMPS + PASSING BOATS ---
  const addDrawbridge = (
    id: string,
    label: string,
    bridgeS: number,
    boatVariant: 'cargo' | 'tug',
    cycleOffset: number,
    cycleDuration: number,
    boatDir: number
  ) => {
    const sp = sampleAtS(bridgeS);
    const halfSpan = 28;
    const leafLen = 28.2;

    const bGroup = new THREE.Group();
    bGroup.position.set(sp.x, sp.y, sp.z);
    bGroup.rotation.y = sp.yaw;

    const water = new THREE.Mesh(new THREE.PlaneGeometry(520, halfSpan * 2 + 16), matWater);
    water.rotation.x = -Math.PI / 2;
    water.position.y = -4.2;
    bGroup.add(water);

    [halfSpan, -halfSpan].forEach((lz) => {
      const bank = new THREE.Mesh(new THREE.BoxGeometry(200, 7.5, 3.0), matConcrete);
      bank.position.set(0, -3.5, lz);
      bGroup.add(bank);
    });

    [
      [-MAIN_HALF_WIDTH - 2.6, halfSpan + 1.8],
      [MAIN_HALF_WIDTH + 2.6, halfSpan + 1.8],
      [-MAIN_HALF_WIDTH - 2.6, -halfSpan - 1.8],
      [MAIN_HALF_WIDTH + 2.6, -halfSpan - 1.8],
    ].forEach(([tx, tz]) => {
      const tower = new THREE.Mesh(new THREE.BoxGeometry(4.6, 13.0, 4.8), matConcrete);
      tower.position.set(tx, 5.5, tz);
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(5.4, 3.8, 5.4), matTowerSteel);
      cabin.position.set(tx, 13.5, tz);
      bGroup.add(tower, cabin);
      losBlockers.push(tower);
    });

    [halfSpan + 1.8, -halfSpan - 1.8].forEach((tz) => {
      const arch = new THREE.Mesh(new THREE.BoxGeometry(MAIN_HALF_WIDTH * 2 + 5.6, 1.4, 1.4), matTowerSteel);
      arch.position.set(0, 13.4, tz);
      bGroup.add(arch);
    });

    const warnMats: THREE.MeshStandardMaterial[] = [];
    const matHousing = new THREE.MeshStandardMaterial({ color: 0x161b22, roughness: 0.55, metalness: 0.4 });
    [-11, 11, 0].forEach((lx) => {
      const wm = new THREE.MeshStandardMaterial({
        color: 0xff2b2b,
        emissive: 0xff1e1e,
        emissiveIntensity: 0.35,
      });
      warnMats.push(wm);
      const box = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.5, 0.72), matHousing);
      box.position.set(lx, 12.15, halfSpan + 2.3);
      const bulb = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.16, 12), wm);
      bulb.rotation.x = Math.PI / 2;
      bulb.position.set(lx, 12.15, halfSpan + 2.66);
      bGroup.add(box, bulb);
    });

    const makeLeaf = (pivotZ: number, dirSign: number) => {
      const pivot = new THREE.Group();
      pivot.position.set(0, 0.08, pivotZ);
      const deck = new THREE.Mesh(new THREE.BoxGeometry(MAIN_HALF_WIDTH * 2 - 0.5, 0.85, leafLen), matAsphalt);
      deck.position.set(0, -0.42, (leafLen / 2) * dirSign);
      pivot.add(deck);
      [-MAIN_HALF_WIDTH + 0.3, MAIN_HALF_WIDTH - 0.3].forEach((rx) => {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.5, leafLen), matHazard);
        rail.position.set(rx, 0.55, (leafLen / 2) * dirSign);
        pivot.add(rail);
      });
      const stripe = new THREE.Mesh(new THREE.PlaneGeometry(0.5, leafLen - 1), matYellow);
      stripe.rotation.x = -Math.PI / 2;
      stripe.position.set(0, 0.03, (leafLen / 2) * dirSign);
      pivot.add(stripe);
      bGroup.add(pivot);
      return pivot;
    };

    const entryPivot = makeLeaf(halfSpan, -1);
    const exitPivot = makeLeaf(-halfSpan, 1);

    const boatGroup = createBoatModel(boatVariant, tex);
    const boatOffset = boatDir > 0 ? -90 : 90;
    boatGroup.position.set(boatOffset, -3.5, 0);
    if (boatDir < 0) boatGroup.rotation.y = Math.PI;
    bGroup.add(boatGroup);

    group.add(bGroup);

    const rPts: RadarPoint[] = [];
    for (let ds = -halfSpan; ds <= halfSpan; ds += 14) {
      const bp = sampleAtS(bridgeS + ds);
      rPts.push({ x: bp.x, z: bp.z });
    }
    radarPaths.push({ points: rPts, width: MAIN_HALF_WIDTH * 2, kind: 'bridge' });

    drawbridges.push({
      id,
      label,
      sCenter: bridgeS,
      halfSpan,
      leafLength: leafLen,
      centerX: sp.x,
      centerY: sp.y,
      centerZ: sp.z,
      tx: sp.tx,
      tz: sp.tz,
      nx: sp.nx,
      nz: sp.nz,
      yaw: sp.yaw,
      entryPivot,
      exitPivot,
      warnMats,
      boatGroup,
      boatOffset,
      boatDir,
      cycleOffset,
      cycleDuration,
      angle: 0,
      state: 'closed',
    });
  };

  addDrawbridge('bridge_canal', 'Canal Drawbridge', drawbridgeEarlyS, 'tug', 4, 38, -1);
  addDrawbridge('bridge_river', 'River Drawbridge', drawbridgeS, 'cargo', 18, 40, 1);

  // --- RIVER CROSSING #2: ICONIC RED STEEL TRUSS BRIDGE + TUNNEL PORTAL (video 0:48–0:55!) ---
  {
    const trussSp = sampleAtS(trussBridgeS);
    const trussGroup = createRedTrussBridge(
      trussSp,
      trussHalfSpan * 2,
      MAIN_HALF_WIDTH,
      matAsphalt,
      matYellow,
      matConcrete,
      matWater
    );
    group.add(trussGroup);

    const rPts: RadarPoint[] = [];
    for (let ds = -trussHalfSpan; ds <= trussHalfSpan; ds += 16) {
      const bp = sampleAtS(trussBridgeS + ds);
      rPts.push({ x: bp.x, z: bp.z });
    }
    radarPaths.push({ points: rPts, width: MAIN_HALF_WIDTH * 2.1, kind: 'truss' });

    // Concrete mountain tunnel bore visible beside the approach (exact video 0:50 detail!)
    const tunSp = sampleAtS(trussBridgeS - 64);
    const tun = new THREE.Group();
    tun.position.set(tunSp.x - tunSp.nx * (MAIN_HALF_WIDTH + 18), tunSp.y + 1.5, tunSp.z - tunSp.nz * (MAIN_HALF_WIDTH + 18));
    tun.rotation.y = tunSp.yaw + 0.14;
    const face = new THREE.Mesh(new THREE.BoxGeometry(19, 13, 8), matRock);
    face.position.y = 6.2;
    const portal = new THREE.Mesh(new THREE.BoxGeometry(11.5, 8.2, 1.5), matConcrete);
    portal.position.set(0, 4.1, 4.2);
    const bore = new THREE.Mesh(
      new THREE.CylinderGeometry(4.4, 4.4, 1.8, 12, 1, false, 0, Math.PI),
      new THREE.MeshBasicMaterial({ color: 0x090b0f })
    );
    bore.rotation.z = Math.PI / 2;
    bore.rotation.y = Math.PI / 2;
    bore.position.set(0, 3.0, 4.4);
    tun.add(face, portal, bore);
    group.add(tun);
  }

  // --- PURPOSEFUL LOW-PROFILE HIGHWAY CONSTRUCTION / STUNT RAMPS ---
  // Sleek curved asphalt-and-steel flatbed ramps positioned on straight sightlines
  // with shoulder safety pylons and gentle launch profiles matching the drawbridge feel.
  const addSplineRamp = (id: string, sCenter: number, lat: number, width: number, len: number, height: number, boostY: number) => {
    const sp = sampleAtS(sCenter);
    const g = new THREE.Group();
    g.position.set(sp.x + sp.nx * lat, sp.y, sp.z + sp.nz * lat);
    g.rotation.y = sp.yaw;

    // Smooth curved ramp profile flush with the road at entry (no abrupt boxy step!)
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(len, 0);
    shape.lineTo(len, height);
    shape.quadraticCurveTo(len * 0.45, height * 0.22, 0, 0);
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false, curveSegments: 10 });
    geo.translate(-len / 2, 0, -width / 2);
    geo.rotateY(Math.PI / 2);

    const mesh = new THREE.Mesh(geo, matAsphalt);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    g.add(mesh);

    // Steel side skirts with crisp hazard striping (follows smooth low-profile slope)
    const slopeAngle = Math.atan2(height * 0.92, len);
    const slopeLen = Math.hypot(len * 0.96, height * 0.85);
    [-width / 2 - 0.08, width / 2 + 0.08].forEach((rx) => {
      const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.26, slopeLen), matHazard);
      skirt.position.set(rx, height * 0.42 + 0.14, 0.2);
      skirt.rotation.x = slopeAngle * 0.92;
      g.add(skirt);
    });

    // Dark steel rear support wall under the lip
    const rearWall = new THREE.Mesh(new THREE.BoxGeometry(width + 0.22, height, 0.45), matTowerSteel);
    rearWall.position.set(0, height * 0.5, -len / 2 + 0.2);
    rearWall.castShadow = true;
    g.add(rearWall);

    // Subtle recessed amber lip marker strip flush with launch edge
    const lip = new THREE.Mesh(new THREE.BoxGeometry(width, 0.12, 0.55), matAmberGlow);
    lip.position.set(0, height + 0.02, -len / 2 + 0.28);
    g.add(lip);

    // Approach guide cones/pylons flanking the entry so drivers clearly spot the ramp
    [-width / 2 - 0.75, width / 2 + 0.75].forEach((px) => {
      [6, 15, 24].forEach((ahead) => {
        const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.24, 0.85, 8), matAmberGlow);
        cone.position.set(px, 0.42, len / 2 + ahead);
        const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 0.18, 8), matWhite);
        collar.position.set(px, 0.54, len / 2 + ahead);
        g.add(cone, collar);
      });
    });

    group.add(g);

    const sStart = sCenter - len / 2;
    const sEnd = sCenter + len / 2;
    ramps.push({ id, sStart, sEnd, latMin: lat - width / 2, latMax: lat + width / 2, height, boostY, baseY: sp.y });
    const a = sampleAtS(sStart);
    const b = sampleAtS(sEnd);
    radarPaths.push({
      points: [{ x: a.x + a.nx * lat, z: a.z + a.nz * lat }, { x: b.x + b.nx * lat, z: b.z + b.nz * lat }],
      width,
      kind: 'ramp',
    });
  };

  // Single late-canyon road ramp (early left-side ramps removed)
  addSplineRamp('ramp_2', totalLength * 0.775, 3.7, 5.6, 20, 1.65, 9.6);

  // --- DYNAMIC ROLLING ALPINE BOULDERS (later mountain pass + visible scree chutes high above the road!) ---
  const boulderSpawns: BoulderSpawn[] = [
    // Mid-map right mountain pass (opposite Fork #2 LEFT tunnel bypass — never spawns on the fork!)
    { id: 'boulder_1', s: totalLength * 0.585, side: 1, radius: 1.75, rollSpeed: 12.2 },
    { id: 'boulder_2', s: totalLength * 0.625, side: 1, radius: 1.9, rollSpeed: 13.0 },
    { id: 'boulder_3', s: totalLength * 0.665, side: 1, radius: 1.7, rollSpeed: 12.4 },
    // Late alpine canyon pass (after Red Steel Truss Bridge — alternating cliff rockslides!)
    { id: 'boulder_4', s: totalLength * 0.795, side: -1, radius: 1.85, rollSpeed: 12.8 },
    { id: 'boulder_5', s: totalLength * 0.832, side: 1, radius: 2.0, rollSpeed: 13.4 },
    { id: 'boulder_6', s: totalLength * 0.868, side: -1, radius: 1.8, rollSpeed: 12.6 },
    { id: 'boulder_7', s: totalLength * 0.905, side: 1, radius: 1.95, rollSpeed: 13.2 },
    { id: 'boulder_8', s: totalLength * 0.942, side: -1, radius: 1.85, rollSpeed: 12.9 },
  ];

  // Tall rocky scree mountain chutes & warning posts so distant boulders visibly roll down real slopes
  const matScreeSlope = new THREE.MeshStandardMaterial({
    map: tex.rockCliff,
    bumpMap: tex.rockBump,
    bumpScale: 0.42,
    color: 0x857f76,
    roughness: 0.94,
    metalness: 0.04,
  });
  const matWarnDiamond = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xd97706,
    emissiveIntensity: 0.45,
    roughness: 0.4,
  });
  const chuteStartLat = MAIN_HALF_WIDTH + 2.8;
  const chuteLenX = 48.0 - chuteStartLat;
  const chuteRiseY = 18.0;
  const chuteHyp = Math.hypot(chuteLenX, chuteRiseY);
  const chuteAngle = Math.atan2(chuteRiseY, chuteLenX);
  const chuteGeo = new THREE.BoxGeometry(chuteHyp, 8.5, 16.0);
  const ridgeRockGeo = new THREE.DodecahedronGeometry(3.8, 1);

  for (const bs of boulderSpawns) {
    const spB = sampleAtS(bs.s);
    const chuteG = new THREE.Group();
    chuteG.position.set(spB.x, spB.y, spB.z);
    chuteG.rotation.y = spB.yaw;

    // Grounded hillside scree berm tucked cleanly outside the wider shoulder (no floating diagonal beams!)
    const slopeMesh = new THREE.Mesh(chuteGeo, matScreeSlope);
    slopeMesh.position.set(
      bs.side * (chuteStartLat + chuteLenX * 0.5),
      chuteRiseY * 0.5 - 4.4,
      0
    );
    slopeMesh.rotation.z = bs.side * chuteAngle;
    slopeMesh.receiveShadow = true;
    slopeMesh.castShadow = true;
    chuteG.add(slopeMesh);

    const crest1 = new THREE.Mesh(ridgeRockGeo, matScreeSlope);
    crest1.scale.set(2.8, 2.9, 2.4);
    crest1.position.set(bs.side * 50.0, chuteRiseY - 2.0, -2.5);
    const crest2 = new THREE.Mesh(ridgeRockGeo, matScreeSlope);
    crest2.scale.set(2.2, 2.5, 2.6);
    crest2.position.set(bs.side * 51.0, chuteRiseY - 3.0, 4.2);
    chuteG.add(crest1, crest2);
    group.add(chuteG);

    const sp = sampleAtS(Math.max(20, bs.s - 34));
    const postG = new THREE.Group();
    postG.position.set(
      sp.x + sp.nx * bs.side * (MAIN_HALF_WIDTH + 1.4),
      sp.y,
      sp.z + sp.nz * bs.side * (MAIN_HALF_WIDTH + 1.4)
    );
    postG.rotation.y = sp.yaw;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3.2, 6), matTowerSteel);
    pole.position.y = 1.6;
    const diamond = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.15, 0.08), matWarnDiamond);
    diamond.position.y = 3.2;
    diamond.rotation.z = Math.PI / 4;
    const rockMark = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), matDarkPole);
    rockMark.position.set(0, 3.2, 0.06);
    postG.add(pole, diamond, rockMark);
    group.add(postG);
  }

  // Fork pickup pads removed by request — forks remain clean, fast bypass routes around traffic & boulders
  const forkPickups: ForkPickup[] = [];

  // --- TACTICAL ROADSIDE OIL-SPILL DRUM TRAPS (hop out on foot [E] to kick over, or shoot!) ---
  const oilTraps: OilTrap[] = [];
  const matDrumRed = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    roughness: 0.42,
    metalness: 0.45,
    emissive: 0x7f1d1d,
    emissiveIntensity: 0.25,
  });
  const matDrumBand = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    roughness: 0.48,
    metalness: 0.2,
  });
  const matOilSlick = new THREE.MeshPhysicalMaterial({
    color: 0x0b0e12,
    roughness: 0.06,
    metalness: 0.72,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
  });

  const oilLocations: Array<{ id: string; s: number; side: -1 | 1 }> = [
    { id: 'oil_1', s: totalLength * 0.13, side: 1 },
    { id: 'oil_2', s: totalLength * 0.24, side: -1 },
    { id: 'oil_3', s: totalLength * 0.37, side: 1 },
    { id: 'oil_4', s: totalLength * 0.45, side: -1 },
    { id: 'oil_5', s: totalLength * 0.54, side: 1 },
    { id: 'oil_6', s: totalLength * 0.65, side: -1 },
    { id: 'oil_7', s: totalLength * 0.78, side: 1 },
    { id: 'oil_8', s: totalLength * 0.86, side: -1 },
  ];

  for (const loc of oilLocations) {
    const sp = sampleAtS(loc.s);
    const drumLat = loc.side * (MAIN_HALF_WIDTH - 1.35);
    const dx = sp.x + sp.nx * drumLat;
    const dz = sp.z + sp.nz * drumLat;
    const sx = sp.x + sp.nx * (loc.side * 3.1);
    const sz = sp.z + sp.nz * (loc.side * 3.1);

    const drumsGroup = new THREE.Group();
    drumsGroup.position.set(dx, sp.y, dz);
    drumsGroup.rotation.y = sp.yaw;

    // Trio of bright red hazard steel oil drums with yellow caution bands
    [
      [0, 0],
      [-0.55, 0.48],
      [0.42, 0.6],
    ].forEach(([ox, oz]) => {
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 1.05, 14), matDrumRed);
      drum.position.set(ox, 0.53, oz);
      drum.castShadow = true;
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.37, 0.37, 0.2, 14), matDrumBand);
      band.position.set(ox, 0.62, oz);
      drumsGroup.add(drum, band);
    });
    const hitbox = new THREE.Mesh(
      new THREE.BoxGeometry(1.9, 1.35, 1.9),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitbox.position.set(0, 0.68, 0.35);
    hitbox.userData = { oilTrapId: loc.id };
    drumsGroup.add(hitbox);
    group.add(drumsGroup);

    // Wide glossy black oil slick mesh (hidden until drums are kicked over or shot!)
    const slickMesh = new THREE.Mesh(new THREE.CircleGeometry(6.8, 24), matOilSlick);
    slickMesh.rotation.x = -Math.PI / 2;
    slickMesh.scale.set(1.0, 1.45, 1.0);
    slickMesh.position.set(sx, sp.y + 0.06, sz);
    slickMesh.visible = false;
    group.add(slickMesh);

    oilTraps.push({
      id: loc.id,
      s: loc.s,
      side: loc.side,
      drumX: dx,
      drumY: sp.y,
      drumZ: dz,
      slickX: sx,
      slickZ: sz,
      yaw: sp.yaw,
      slickRadius: 7.4,
      drumsGroup,
      slickMesh,
      hitbox,
    });
  }

  // --- INDUSTRIAL MILL / CABINS / GRANITE ROCK OUTCROPS ALONG MAIN VALLEY ---
  {
    const millSp = sampleAtS(totalLength * 0.365);
    [-1, 1].forEach((offset) => {
      const silo = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 4.5, 22, 14), matSilo);
      silo.position.set(
        millSp.x + millSp.nx * 36 + millSp.tx * offset * 5.2,
        millSp.y + 10.5,
        millSp.z + millSp.nz * 36 + millSp.tz * offset * 5.2
      );
      group.add(silo);
      losBlockers.push(silo);
    });
    const millHouse = new THREE.Mesh(new THREE.BoxGeometry(16, 9, 26), matSilo);
    millHouse.position.set(millSp.x + millSp.nx * 54, millSp.y + 4.2, millSp.z + millSp.nz * 54);
    millHouse.rotation.y = millSp.yaw;
    group.add(millHouse);
    losBlockers.push(millHouse);
  }

  // Sculpted displaced granite rock outcrops hugging curves (NO blocky dodecahedra!)
  const rockGeo = new THREE.SphereGeometry(1, 14, 10);
  {
    const rp = rockGeo.attributes.position as THREE.BufferAttribute;
    for (let vi = 0; vi < rp.count; vi++) {
      const vx = rp.getX(vi);
      const vy = rp.getY(vi);
      const vz = rp.getZ(vi);
      const disp =
        0.78 +
        0.18 * Math.sin(vx * 3.1 + vy * 2.4) +
        0.14 * Math.cos(vz * 3.7 - vx * 2.2) +
        0.08 * Math.sin((vx + vz) * 5.2);
      rp.setXYZ(vi, vx * disp, vy * disp * 0.85, vz * disp);
    }
    rockGeo.computeVertexNormals();
  }
  for (let s = 180; s < totalLength - 110; s += 82) {
    if (isInsideAnyBridge(s, 20) || isFork1GapRight(s) || isFork2GapLeft(s)) continue;
    const sp = sampleAtS(s);
    const side = Math.floor(s / 82) % 2 === 0 ? -1 : 1;
    const dist = MAIN_HALF_WIDTH + 11 + Math.random() * 14;
    const rock = new THREE.Mesh(rockGeo, matRock);
    const sx = 6.5 + Math.random() * 9.5;
    const sy = 5.0 + Math.random() * 8.5;
    const sz = 6.5 + Math.random() * 9.5;
    rock.scale.set(sx, sy, sz);
    rock.position.set(sp.x + sp.nx * side * dist, sp.y + sy * 0.2, sp.z + sp.nz * side * dist);
    rock.rotation.set(Math.random() * 0.3, Math.random() * Math.PI, Math.random() * 0.3);
    group.add(rock);
    losBlockers.push(rock);
  }

  // --- HELPER: DISTANCE TO NEAREST ROAD (for terrain carving & tree placement) ---
  const allRoadPoints: Array<{ x: number; y: number; z: number; hw: number; isBridge: boolean }> = [];
  for (let i = 0; i < samples.length; i += 2) {
    const sp = samples[i];
    allRoadPoints.push({
      x: sp.x,
      y: sp.y,
      z: sp.z,
      hw: sp.halfWidth,
      isBridge: isInsideAnyBridge(sp.s, -1),
    });
  }
  for (const f of forks) {
    for (let i = 0; i < f.samples.length; i += 2) {
      const sp = f.samples[i];
      allRoadPoints.push({ x: sp.x, y: sp.y, z: sp.z, hw: f.halfWidth, isBridge: false });
    }
  }

  const endSp = sampleAtS(totalLength - 4);
  const heliPos = new THREE.Vector3(endSp.x, endSp.y, endSp.z);
  const heliRadius = 38;

  // --- CONTINUOUS HIGH-RES TEXTURED ALPINE VALLEY TERRAIN ---
  {
    const tSize = 2300;
    const tSegs = 132;
    const tGeo = new THREE.PlaneGeometry(tSize, tSize, tSegs, tSegs);
    tGeo.rotateX(-Math.PI / 2);

    const pos = tGeo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    // Brighter neutral biome tints so they multiply cleanly with the rich grass/pine-needle albedo texture!
    const cLow = new THREE.Color(0x88a46c);
    const cMid = new THREE.Color(0x6b8858);
    const cRock = new THREE.Color(0xa6a8a2);
    const cRiver = new THREE.Color(0x526e72);
    const cSnow = new THREE.Color(0xf4f8fc);
    const tmpC = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i) + 90;
      const vz = pos.getZ(i) - 60;
      pos.setX(i, vx);
      pos.setZ(i, vz);

      let minDist = Infinity;
      let nearestY = 0;
      let nearestHw = MAIN_HALF_WIDTH;
      let nearBridge = false;
      for (let j = 0; j < allRoadPoints.length; j++) {
        const rp = allRoadPoints[j];
        const d = Math.hypot(vx - rp.x, vz - rp.z);
        if (d < minDist) {
          minDist = d;
          nearestY = rp.y;
          nearestHw = rp.hw;
          nearBridge = rp.isBridge;
        }
      }

      const dHeli = Math.hypot(vx - heliPos.x, vz - heliPos.z);
      if (dHeli < heliRadius + 16) {
        pos.setY(i, heliPos.y - 0.52);
        tmpC.copy(cLow).lerp(new THREE.Color(0x989d8b), 0.35);
        colors[i * 3] = tmpC.r;
        colors[i * 3 + 1] = tmpC.g;
        colors[i * 3 + 2] = tmpC.b;
        continue;
      }

      const n1 = Math.sin(vx * 0.0085) * Math.cos(vz * 0.0075);
      const n2 = Math.sin(vx * 0.021 + 1.4) * Math.sin(vz * 0.019 - 0.8);
      const n3 = Math.cos(vx * 0.044 - vz * 0.036) * 0.5;
      const hillBase = Math.max(0, (minDist - (nearestHw + 10)) * 0.24);
      const hillHeight = Math.min(
        98,
        hillBase + Math.max(0, (n1 * 18 + n2 * 7 + n3 * 3.5) * Math.min(1, hillBase / 16))
      );

      let vy: number;
      if (nearBridge && minDist < 68) {
        const t = THREE.MathUtils.clamp((minDist - 12) / 56, 0, 1);
        vy = THREE.MathUtils.lerp(nearestY - 12.2, nearestY + 2, t * t);
      } else if (minDist < nearestHw + 5.5) {
        vy = nearestY - 0.62;
      } else {
        const blend = THREE.MathUtils.clamp((minDist - (nearestHw + 5.5)) / 42, 0, 1);
        vy = nearestY - 0.62 + hillHeight * blend;
      }

      pos.setY(i, vy);

      if (vy < nearestY - 4.5 && nearBridge) {
        tmpC.copy(cRiver);
      } else if (vy > 60) {
        tmpC.copy(cRock).lerp(cSnow, THREE.MathUtils.clamp((vy - 60) / 28, 0, 1));
      } else if (vy > 26) {
        tmpC.copy(cMid).lerp(cRock, THREE.MathUtils.clamp((vy - 26) / 34, 0, 1));
      } else {
        tmpC.copy(cLow).lerp(cMid, THREE.MathUtils.clamp((vy + 2) / 28, 0, 1));
      }
      colors[i * 3] = tmpC.r;
      colors[i * 3 + 1] = tmpC.g;
      colors[i * 3 + 2] = tmpC.b;
    }

    tGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    tGeo.computeVertexNormals();

    const terrain = new THREE.Mesh(
      tGeo,
      new THREE.MeshStandardMaterial({
        map: tex.terrainGrass,
        bumpMap: tex.terrainBump,
        bumpScale: 0.35,
        vertexColors: true,
        roughness: 0.94,
        metalness: 0.01,
      })
    );
    terrain.receiveShadow = true;
    group.add(terrain);
    losBlockers.push(terrain);
  }

  // --- ORGANIC SCULPTED CASCADE MOUNTAIN MASSIFS (smooth multi-ridge domes, NO pointy pyramids!) ---
  {
    const matPeak = new THREE.MeshStandardMaterial({
      vertexColors: true,
      bumpMap: tex.rockBump,
      bumpScale: 0.72,
      roughness: 0.92,
      metalness: 0.02,
      envMapIntensity: 0.55,
    });
    const peakCount = 24;
    const cLowPine = new THREE.Color(0x3a4d42);
    const cBaseRock = new THREE.Color(0x4f5d6b);
    const cMidRock = new THREE.Color(0x73808c);
    const cPeakSnow = new THREE.Color(0xe6edf4);
    const tmpP = new THREE.Color();

    for (let i = 0; i < peakCount; i++) {
      const ang = (i / peakCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.14;
      const dist = 880 + Math.random() * 250;
      const px = 90 + Math.cos(ang) * dist;
      const pz = -60 + Math.sin(ang) * dist;
      const ph = 185 + Math.random() * 145;
      const pr = 290 + Math.random() * 145;

      // Subdivided flattened alpine dome sculpted with asymmetric multi-octave ridges & saddles
      const geo = new THREE.SphereGeometry(1, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.52);
      const pos = geo.attributes.position as THREE.BufferAttribute;
      const cols = new Float32Array(pos.count * 3);
      const phaseA = i * 1.9 + 0.7;
      const phaseB = i * 3.1 - 1.2;
      for (let v = 0; v < pos.count; v++) {
        const ux = pos.getX(v);
        const uy = pos.getY(v);
        const uz = pos.getZ(v);
        const rPlan = Math.hypot(ux, uz);
        const a = Math.atan2(uz, ux);

        // Multi-ridge glacial carving — wide organic shoulders instead of sharp cone silhouettes
        const ridge1 = 0.24 * Math.sin(a * 3 + phaseA) * Math.pow(rPlan, 0.7);
        const ridge2 = 0.14 * Math.cos(a * 6 + phaseB) * rPlan;
        const shoulder = 0.11 * Math.sin(ux * 4.5 + phaseA) * Math.cos(uz * 4.2 + phaseB);
        const hProfile = Math.pow(Math.max(0, uy), 1.32);
        const hMod = Math.max(0, hProfile * (1 + ridge1 * 0.55 + shoulder * 1.4));
        const rMod = 1 + ridge1 * 0.45 + ridge2 * 0.5;

        const vx = ux * pr * rMod;
        const vy = hMod * ph;
        const vz = uz * pr * rMod;
        pos.setXYZ(v, vx, vy, vz);

        const hNorm = THREE.MathUtils.clamp(vy / ph, 0, 1);
        const snowLine = 0.58 + 0.14 * Math.sin(a * 3 + phaseA) + 0.06 * Math.cos(a * 7 + phaseB);
        if (hNorm > snowLine) {
          tmpP.copy(cMidRock).lerp(cPeakSnow, THREE.MathUtils.smoothstep(hNorm, snowLine, Math.min(1, snowLine + 0.26)));
        } else if (hNorm > 0.28) {
          tmpP.copy(cBaseRock).lerp(cMidRock, THREE.MathUtils.smoothstep(hNorm, 0.28, snowLine));
        } else {
          tmpP.copy(cLowPine).lerp(cBaseRock, THREE.MathUtils.smoothstep(hNorm, 0.04, 0.28));
        }
        cols[v * 3] = tmpP.r;
        cols[v * 3 + 1] = tmpP.g;
        cols[v * 3 + 2] = tmpP.b;
      }
      geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
      geo.computeVertexNormals();

      const peak = new THREE.Mesh(geo, matPeak);
      peak.position.set(px, -28, pz);
      peak.rotation.y = Math.random() * Math.PI * 2;
      group.add(peak);
    }
  }

  // --- DENSE PACIFIC NORTHWEST CONIFER FOREST + CRIMSON MAPLE TREES (InstancedMesh!) ---
  {
    const pineMatrices: THREE.Matrix4[] = [];
    const mapleMatrices: THREE.Matrix4[] = [];
    const dummy = new THREE.Object3D();

    const isClearOfAllRoads = (x: number, z: number, pad: number): boolean => {
      if (Math.hypot(x - heliPos.x, z - heliPos.z) < heliRadius + 14) return false;
      for (let i = 0; i < allRoadPoints.length; i++) {
        const rp = allRoadPoints[i];
        if (Math.hypot(x - rp.x, z - rp.z) < rp.hw + pad) return false;
      }
      return true;
    };

    // Place dense evergreen pines lining every mile of the main highway & both forks
    // using actual scaled foliage-card radii so zero branches ever clip through walls/guardrails!
    for (let s = 18; s < totalLength - 55; s += 16) {
      const sp = sampleAtS(s);
      [-1, 1].forEach((side) => {
        if (isInsideAnyBridge(s, 18)) return;
        const behindSoundWall = side === -1 && isStartSoundWall(s);
        for (let row = 0; row < 2; row++) {
          const isMaple = Math.random() < 0.13;
          const scale = 0.82 + Math.random() * 0.78;
          const cardHalfW = (isMaple ? 4.3 : 5.8) * scale;
          const wallClear = behindSoundWall ? 4.6 : 2.6;
          const dist = MAIN_HALF_WIDTH + wallClear + cardHalfW + row * 17 + Math.random() * 14;
          const tx = sp.x + sp.nx * side * dist + (Math.random() - 0.5) * 6;
          const tz = sp.z + sp.nz * side * dist + (Math.random() - 0.5) * 6;
          if (!isClearOfAllRoads(tx, tz, cardHalfW + (behindSoundWall ? 3.8 : 2.4))) continue;
          const ty = sp.y - 0.2 + (behindSoundWall ? 2.4 : 0) + row * 2.0;
          dummy.position.set(tx, ty, tz);
          dummy.rotation.set(0, Math.random() * Math.PI * 2, 0);
          dummy.scale.setScalar(scale);
          dummy.updateMatrix();
          treeOccluders.push({ x: tx, z: tz, r: (isMaple ? 3.4 : 4.2) * scale, yBase: ty, h: 16 * scale });
          if (isMaple) {
            mapleMatrices.push(dummy.matrix.clone());
          } else {
            pineMatrices.push(dummy.matrix.clone());
          }
        }
      });
    }

    // Extra pine trees along both scenic fork routes with full foliage radius padding
    for (const f of forks) {
      for (let i = 4; i < f.samples.length - 4; i += 3) {
        const sp = f.samples[i];
        [-1, 1].forEach((side) => {
          const isMaple = Math.random() < 0.16;
          const scale = 0.78 + Math.random() * 0.72;
          const cardHalfW = (isMaple ? 4.3 : 5.8) * scale;
          const tx = sp.x + sp.nx * side * (f.halfWidth + 2.8 + cardHalfW + Math.random() * 11);
          const tz = sp.z + sp.nz * side * (f.halfWidth + 2.8 + cardHalfW + Math.random() * 11);
          if (!isClearOfAllRoads(tx, tz, cardHalfW + 2.2)) return;
          const ty = sp.y - 0.3;
          dummy.position.set(tx, ty, tz);
          dummy.rotation.set(0, Math.random() * Math.PI * 2, 0);
          dummy.scale.setScalar(scale);
          dummy.updateMatrix();
          treeOccluders.push({ x: tx, z: tz, r: (isMaple ? 3.4 : 4.2) * scale, yBase: ty, h: 16 * scale });
          if (isMaple) mapleMatrices.push(dummy.matrix.clone());
          else pineMatrices.push(dummy.matrix.clone());
        });
      }
    }

    // --- ORGANIC ALPHA-CUTOUT EVERGREEN CONIFER FOREST (crossed bough cards + bark trunks!) ---
    const matTrunk = new THREE.MeshStandardMaterial({
      map: tex.barkTex,
      roughness: 0.94,
    });
    const matPineCard = new THREE.MeshStandardMaterial({
      map: tex.pineBranch,
      alphaTest: 0.34,
      side: THREE.DoubleSide,
      roughness: 0.88,
      metalness: 0.01,
    });
    const matMapleCard = new THREE.MeshStandardMaterial({
      map: tex.mapleLeaf,
      alphaTest: 0.34,
      side: THREE.DoubleSide,
      roughness: 0.84,
      metalness: 0.01,
    });
    const matBushCard = new THREE.MeshStandardMaterial({
      map: tex.bushFoliage,
      alphaTest: 0.32,
      side: THREE.DoubleSide,
      roughness: 0.9,
    });

    const trunkGeo = new THREE.CylinderGeometry(0.28, 0.56, 8.2, 8);
    trunkGeo.translate(0, 4.1, 0);

    // 4 crossed pine bough silhouette cards rotated 0°/45°/90°/135° with rich varied PNW hues!
    const pineCardGeo = new THREE.PlaneGeometry(11.8, 18.2);
    pineCardGeo.translate(0, 10.7, 0);

    const pCount = pineMatrices.length;
    const iTrunk = new THREE.InstancedMesh(trunkGeo, matTrunk, pCount);
    const iPineA = new THREE.InstancedMesh(pineCardGeo, matPineCard, pCount);
    const iPineB = new THREE.InstancedMesh(pineCardGeo, matPineCard, pCount);
    const iPineC = new THREE.InstancedMesh(pineCardGeo, matPineCard, pCount);
    const iPineD = new THREE.InstancedMesh(pineCardGeo, matPineCard, pCount);

    const rot45 = new THREE.Matrix4().makeRotationY(Math.PI / 4);
    const rot60 = new THREE.Matrix4().makeRotationY(Math.PI / 3);
    const rot90 = new THREE.Matrix4().makeRotationY(Math.PI / 2);
    const rot120 = new THREE.Matrix4().makeRotationY((Math.PI * 2) / 3);
    const rot135 = new THREE.Matrix4().makeRotationY((Math.PI * 3) / 4);
    const tmpM = new THREE.Matrix4();
    const tint = new THREE.Color();
    const pnwPalette = [
      new THREE.Color(0x567052), // Douglas fir
      new THREE.Color(0x46635c), // blue spruce
      new THREE.Color(0x63724b), // olive western cedar
      new THREE.Color(0x3f5843), // deep alpine pine
    ];

    pineMatrices.forEach((m, i) => {
      iTrunk.setMatrixAt(i, m);
      iPineA.setMatrixAt(i, m);
      tmpM.multiplyMatrices(m, rot45);
      iPineB.setMatrixAt(i, tmpM);
      tmpM.multiplyMatrices(m, rot90);
      iPineC.setMatrixAt(i, tmpM);
      tmpM.multiplyMatrices(m, rot135);
      iPineD.setMatrixAt(i, tmpM);

      const base = pnwPalette[i % pnwPalette.length];
      const v = 0.78 + Math.random() * 0.34;
      tint.setRGB(base.r * v * 1.32, base.g * v * 1.28, base.b * v * 1.25);
      iPineA.setColorAt(i, tint);
      iPineB.setColorAt(i, tint);
      iPineC.setColorAt(i, tint);
      iPineD.setColorAt(i, tint);
    });
    iTrunk.computeBoundingSphere();
    iPineA.computeBoundingSphere();
    iPineB.computeBoundingSphere();
    iPineC.computeBoundingSphere();
    iPineD.computeBoundingSphere();
    group.add(iTrunk, iPineA, iPineB, iPineC, iPineD);

    // Organic alpha-cutout crimson/amber autumn maple trees
    const mCount = mapleMatrices.length;
    if (mCount > 0) {
      const mTrunkGeo = new THREE.CylinderGeometry(0.28, 0.48, 6.2, 8);
      mTrunkGeo.translate(0, 3.1, 0);
      const mapleCardGeo = new THREE.PlaneGeometry(8.6, 8.6);
      mapleCardGeo.translate(0, 7.6, 0);
      const iMTrunk = new THREE.InstancedMesh(mTrunkGeo, matTrunk, mCount);
      const iMapleA = new THREE.InstancedMesh(mapleCardGeo, matMapleCard, mCount);
      const iMapleB = new THREE.InstancedMesh(mapleCardGeo, matMapleCard, mCount);
      const iMapleC = new THREE.InstancedMesh(mapleCardGeo, matMapleCard, mCount);

      mapleMatrices.forEach((m, i) => {
        iMTrunk.setMatrixAt(i, m);
        iMapleA.setMatrixAt(i, m);
        tmpM.multiplyMatrices(m, rot60);
        iMapleB.setMatrixAt(i, tmpM);
        tmpM.multiplyMatrices(m, rot120);
        iMapleC.setMatrixAt(i, tmpM);
        const warm = 0.88 + Math.random() * 0.28;
        tint.setRGB(warm * 1.06, warm * (0.85 + Math.random() * 0.22), warm * 0.82);
        iMapleA.setColorAt(i, tint);
        iMapleB.setColorAt(i, tint);
        iMapleC.setColorAt(i, tint);
      });
      iMTrunk.computeBoundingSphere();
      iMapleA.computeBoundingSphere();
      iMapleB.computeBoundingSphere();
      iMapleC.computeBoundingSphere();
      group.add(iMTrunk, iMapleA, iMapleB, iMapleC);
    }

    // Organic crossed alpha-cutout roadside shrubs placed strictly outside walls/guardrails
    const bushMatrices: THREE.Matrix4[] = [];
    for (let s = 16; s < totalLength - 58; s += 10) {
      if (isInsideAnyBridge(s, 14)) continue;
      const sp = sampleAtS(s);
      [-1, 1].forEach((side) => {
        // Never place shrubs right behind the tall concrete sound wall (prevents clipping!)
        if (side === -1 && isStartSoundWall(s)) return;
        if (Math.random() < 0.32) return;
        const sc = 0.85 + Math.random() * 0.78;
        const sx = sc * 1.12;
        const bushHalfW = 1.9 * sx;
        const dist = MAIN_HALF_WIDTH + 3.2 + bushHalfW + Math.random() * 5.2;
        const bx = sp.x + sp.nx * side * dist + (Math.random() - 0.5) * 3;
        const bz = sp.z + sp.nz * side * dist + (Math.random() - 0.5) * 3;
        if (!isClearOfAllRoads(bx, bz, 2.2 + bushHalfW)) return;
        dummy.position.set(bx, sp.y - 0.05, bz);
        dummy.rotation.set(0, Math.random() * Math.PI * 2, 0);
        dummy.scale.set(sx, sc * 0.88, sx);
        dummy.updateMatrix();
        bushMatrices.push(dummy.matrix.clone());
      });
    }
    for (const f of forks) {
      for (let i = 3; i < f.samples.length - 3; i += 2) {
        const sp = f.samples[i];
        [-1, 1].forEach((side) => {
          const sc = 0.8 + Math.random() * 0.72;
          const sx = sc * 1.1;
          const bushHalfW = 1.9 * sx;
          const bx = sp.x + sp.nx * side * (f.halfWidth + 2.6 + bushHalfW + Math.random() * 3.8);
          const bz = sp.z + sp.nz * side * (f.halfWidth + 2.6 + bushHalfW + Math.random() * 3.8);
          if (!isClearOfAllRoads(bx, bz, 1.8 + bushHalfW)) return;
          dummy.position.set(bx, sp.y - 0.05, bz);
          dummy.rotation.set(0, Math.random() * Math.PI * 2, 0);
          dummy.scale.set(sx, sc * 0.86, sx);
          dummy.updateMatrix();
          bushMatrices.push(dummy.matrix.clone());
        });
      }
    }
    if (bushMatrices.length > 0) {
      const bushGeo = new THREE.PlaneGeometry(3.8, 2.6);
      bushGeo.translate(0, 1.15, 0);
      const rot90 = new THREE.Matrix4().makeRotationY(Math.PI / 2);
      const iBushA = new THREE.InstancedMesh(bushGeo, matBushCard, bushMatrices.length);
      const iBushB = new THREE.InstancedMesh(bushGeo, matBushCard, bushMatrices.length);
      bushMatrices.forEach((m, i) => {
        iBushA.setMatrixAt(i, m);
        tmpM.multiplyMatrices(m, rot90);
        iBushB.setMatrixAt(i, tmpM);
        const bv = 0.84 + Math.random() * 0.34;
        tint.setRGB(bv * 0.96, bv * 1.04, bv * 0.88);
        iBushA.setColorAt(i, tint);
        iBushB.setColorAt(i, tint);
      });
      iBushA.computeBoundingSphere();
      iBushB.computeBoundingSphere();
      group.add(iBushA, iBushB);
    }
  }

  // --- PINE RIDGE LODGE EXTRACTION TOWN & HELIPAD (video 1:01–1:10!) ---
  {
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(heliRadius, heliRadius + 2, 0.35, 36), matAsphalt);
    pad.position.set(heliPos.x, heliPos.y - 0.1, heliPos.z);
    pad.receiveShadow = true;
    group.add(pad);

    const ringY = new THREE.Mesh(new THREE.RingGeometry(11, 12.6, 36), matYellow);
    ringY.rotation.x = -Math.PI / 2;
    ringY.position.set(heliPos.x, heliPos.y + 0.12, heliPos.z);
    group.add(ringY);

    [-3.4, 3.4].forEach((hx) => {
      const bar = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 10), matWhite);
      bar.rotation.x = -Math.PI / 2;
      bar.position.set(heliPos.x + hx, heliPos.y + 0.13, heliPos.z);
      group.add(bar);
    });
    const cross = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 1.5), matWhite);
    cross.rotation.x = -Math.PI / 2;
    cross.position.set(heliPos.x, heliPos.y + 0.13, heliPos.z);
    group.add(cross);

    // Three rustic wooden Pine Ridge Lodge buildings framing the extraction lot!
    const lodgeOffsets = [
      { fwd: 34, side: -10, w: 18, d: 11, h: 7.4, rot: 0 },
      { fwd: 28, side: 18, w: 13, d: 10, h: 6.2, rot: -0.35 },
      { fwd: 10, side: -32, w: 12, d: 14, h: 6.4, rot: Math.PI / 2 },
    ];
    lodgeOffsets.forEach((l) => {
      const c = createCabin(l.w, l.d, l.h, matWood, matRoofDark, matWarmWin);
      c.position.set(
        heliPos.x + endSp.tx * l.fwd + endSp.nx * l.side,
        heliPos.y,
        heliPos.z + endSp.tz * l.fwd + endSp.nz * l.side
      );
      c.rotation.y = endSp.yaw + Math.PI + l.rot;
      group.add(c);
    });

    // Roadside wooden "PINE RIDGE LODGE" extraction sign (video 1:10!)
    const signGrp = new THREE.Group();
    signGrp.position.set(
      heliPos.x - endSp.tx * 28 + endSp.nx * 24,
      heliPos.y,
      heliPos.z - endSp.tz * 28 + endSp.nz * 24
    );
    signGrp.rotation.y = endSp.yaw;
    [-3.6, 3.6].forEach((px) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 7.6, 6), matDarkPole);
      post.position.set(px, 3.8, 0);
      signGrp.add(post);
    });
    const signBoard = new THREE.Mesh(
      new THREE.BoxGeometry(11.5, 3.6, 0.4),
      new THREE.MeshStandardMaterial({ map: tex.lodgeSign, roughness: 0.48 })
    );
    signBoard.position.set(0, 6.4, 0);
    signGrp.add(signBoard);
    group.add(signGrp);

    // Corner amber beacons marking the extraction perimeter
    [[-24, -24], [24, -24], [-24, 24], [24, 24]].forEach(([bx, bz]) => {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.26, 6.0, 8), matTowerSteel);
      pole.position.set(heliPos.x + bx, heliPos.y + 3.0, heliPos.z + bz);
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.55, 8, 8), matAmberGlow);
      orb.position.set(heliPos.x + bx, heliPos.y + 6.2, heliPos.z + bz);
      group.add(pole, orb);
    });
  }

  const extractRingMat = new THREE.MeshBasicMaterial({
    color: 0x10b981,
    transparent: true,
    opacity: 0.65,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const extractRing = new THREE.Mesh(new THREE.RingGeometry(16, 17.8, 40), extractRingMat);
  extractRing.rotation.x = -Math.PI / 2;
  extractRing.position.set(heliPos.x, heliPos.y + 0.16, heliPos.z);
  group.add(extractRing);

  const helicopter = createHelicopterModel(tex.contactShadow);
  helicopter.root.position.set(heliPos.x, heliPos.y + 22, heliPos.z); // hovers above Pine Ridge Lodge!
  helicopter.root.rotation.y = endSp.yaw + Math.PI * 0.25;
  group.add(helicopter.root);

  // Main spline radar polyline (unshift so forks & bridges render crisply on top!)
  radarPaths.unshift({
    points: samples.filter((_, i) => i % 2 === 0).map((sp) => ({ x: sp.x, z: sp.z })),
    width: MAIN_HALF_WIDTH * 2,
    kind: 'main',
  });

  // --- CAR SPAWNS: 3-CAR PROTECTIVE COP CONVOY SHIELD + ROBBERS CLOSE BEHIND (~110-136m) FOR FAST GUNFIGHTS! ---
  const carSpawns: CarSpawn[] = [
    { id: 'vip_suv', team: 'cops', kind: 'vip_suv', name: 'Armored VIP SUV', s: VIP_START_S, lat: 0 },
    { id: 'cop_escort_1', team: 'cops', kind: 'cop_cruiser', name: 'Left Shield Interceptor', s: VIP_START_S - 11, lat: -3.5 },
    { id: 'cop_escort_2', team: 'cops', kind: 'cop_cruiser', name: 'Right Shield Interceptor', s: VIP_START_S - 11, lat: 3.5 },
    { id: 'cop_escort_3', team: 'cops', kind: 'cop_cruiser', name: 'Tail Guard Interceptor', s: VIP_START_S - 23, lat: 0 },
    { id: 'robber_car_1', team: 'robbers', kind: 'robber_coupe', name: 'Getaway Muscle GT', s: 132, lat: 2.8 },
    { id: 'robber_car_2', team: 'robbers', kind: 'robber_coupe', name: 'Pursuit Coupe', s: 118, lat: 5.8 },
    { id: 'robber_car_3', team: 'robbers', kind: 'robber_coupe', name: 'Interceptor Coupe', s: 104, lat: 2.8 },
  ];

  // --- LIGHT, FLOWING CIVILIAN HIGHWAY TRAFFIC (22 vehicles spaced cleanly along outer lanes so gunfights breathe!) ---
  const civilianSpawns: CivilianSpawn[] = [
    { id: 'civ_1', s: 120, lat: -9.4, dir: -1, speed: 15.0, variant: 0, kind: 'car' },
    { id: 'civ_2', s: 215, lat: 9.6, dir: 1, speed: 13.0, variant: 2, kind: 'car' },
    { id: 'civ_3', s: 295, lat: -9.6, dir: -1, speed: 16.5, variant: 1, kind: 'motorcycle' },
    { id: 'civ_4', s: 375, lat: 9.4, dir: 1, speed: 13.2, variant: 3, kind: 'car' },
    { id: 'civ_5', s: 465, lat: -9.5, dir: -1, speed: 15.5, variant: 4, kind: 'car' },
    { id: 'civ_6', s: 555, lat: 9.6, dir: 1, speed: 11.2, variant: 1, kind: 'truck_ramp' },
    { id: 'civ_7', s: 650, lat: -9.4, dir: -1, speed: 15.2, variant: 5, kind: 'car' },
    { id: 'civ_8', s: 745, lat: 9.5, dir: 1, speed: 13.4, variant: 6, kind: 'car' },
    { id: 'civ_9', s: 840, lat: -9.6, dir: -1, speed: 16.8, variant: 0, kind: 'motorcycle' },
    { id: 'civ_10', s: 940, lat: 9.4, dir: 1, speed: 12.8, variant: 1, kind: 'car' },
    { id: 'civ_11', s: 1035, lat: -9.5, dir: -1, speed: 15.0, variant: 2, kind: 'car' },
    { id: 'civ_12', s: 1135, lat: 9.6, dir: 1, speed: 13.0, variant: 3, kind: 'car' },
    { id: 'civ_13', s: 1235, lat: -9.4, dir: -1, speed: 15.4, variant: 4, kind: 'car' },
    { id: 'civ_14', s: 1340, lat: 9.5, dir: 1, speed: 17.0, variant: 2, kind: 'motorcycle' },
    { id: 'civ_15', s: 1440, lat: -9.6, dir: -1, speed: 14.8, variant: 5, kind: 'car' },
    { id: 'civ_16', s: 1545, lat: 9.6, dir: 1, speed: 11.4, variant: 1, kind: 'truck_ramp' },
    { id: 'civ_17', s: 1650, lat: -9.5, dir: -1, speed: 15.6, variant: 6, kind: 'car' },
    { id: 'civ_18', s: 1755, lat: 9.4, dir: 1, speed: 13.2, variant: 0, kind: 'car' },
    { id: 'civ_19', s: 1860, lat: -9.6, dir: -1, speed: 15.2, variant: 1, kind: 'car' },
    { id: 'civ_20', s: 1965, lat: 9.5, dir: 1, speed: 13.6, variant: 2, kind: 'car' },
    { id: 'civ_21', s: 2070, lat: -9.4, dir: -1, speed: 16.5, variant: 0, kind: 'motorcycle' },
    { id: 'civ_22', s: 2170, lat: 9.6, dir: 1, speed: 13.0, variant: 4, kind: 'car' },
  ];

  // --- FAST DUAL-ROUTE CLOSEST TRACK QUERY (main highway + secret forks!) ---
  const interpolateOnSamples = (
    list: TrackSample[],
    bestIdx: number,
    x: number,
    z: number
  ): { sample: TrackSample; distSq: number } => {
    const pickSeg = (i0: number, i1: number) => {
      const a = list[i0];
      const b = list[i1];
      const abx = b.x - a.x;
      const abz = b.z - a.z;
      const abLenSq = abx * abx + abz * abz || 1;
      const t = THREE.MathUtils.clamp(((x - a.x) * abx + (z - a.z) * abz) / abLenSq, 0, 1);
      const px = a.x + abx * t;
      const pz = a.z + abz * t;
      const dx = x - px;
      const dz = z - pz;
      return { a, b, t, px, pz, distSq: dx * dx + dz * dz };
    };

    const hasPrev = bestIdx > 0;
    const hasNext = bestIdx < list.length - 1;
    let seg = hasNext ? pickSeg(bestIdx, bestIdx + 1) : pickSeg(Math.max(0, bestIdx - 1), bestIdx);
    if (hasPrev && hasNext) {
      const prevSeg = pickSeg(bestIdx - 1, bestIdx);
      if (prevSeg.distSq < seg.distSq) seg = prevSeg;
    }

    const { a, b, t, px, pz, distSq } = seg;
    const txRaw = THREE.MathUtils.lerp(a.tx, b.tx, t);
    const tzRaw = THREE.MathUtils.lerp(a.tz, b.tz, t);
    const tLen = Math.hypot(txRaw, tzRaw) || 1;
    const tx = txRaw / tLen;
    const tz = tzRaw / tLen;
    const nx = -tz;
    const nz = tx;
    return {
      distSq,
      sample: {
        s: THREE.MathUtils.lerp(a.s, b.s, t),
        x: px,
        y: THREE.MathUtils.lerp(a.y, b.y, t),
        z: pz,
        tx,
        tz,
        nx,
        nz,
        yaw: Math.atan2(-tx, -tz),
        slopePitch: THREE.MathUtils.lerp(a.slopePitch, b.slopePitch, t),
        halfWidth: a.halfWidth,
      },
    };
  };

  const findClosestTrackPoint = (x: number, z: number, hintS?: number): ClosestTrackInfo => {
    let bestIdx = 0;
    let bestDistSq = Infinity;

    if (hintS !== undefined) {
      const approxIdx = Math.round((THREE.MathUtils.clamp(hintS, 0, totalLength) / totalLength) * (samples.length - 1));
      const minI = Math.max(0, approxIdx - 20);
      const maxI = Math.min(samples.length - 1, approxIdx + 20);
      for (let i = minI; i <= maxI; i++) {
        const sp = samples[i];
        const dx = x - sp.x;
        const dz = z - sp.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestIdx = i;
        }
      }
    } else {
      for (let i = 0; i < samples.length; i++) {
        const sp = samples[i];
        const dx = x - sp.x;
        const dz = z - sp.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestIdx = i;
        }
      }
    }

    const mainProj = interpolateOnSamples(samples, bestIdx, x, z);
    const sp = mainProj.sample;
    bestDistSq = mainProj.distSq;
    const lat = (x - sp.x) * sp.nx + (z - sp.z) * sp.nz;
    const isNearHeli = sp.s > totalLength - 56;
    const rightOpenMain = isFork1GapRight(sp.s);
    const leftOpenMain = isFork2GapLeft(sp.s);

    // Check if the vehicle is currently driving on either curved fork bypass!
    for (const f of forks) {
      if (sp.s >= f.joinStartS - 32 && sp.s <= f.joinEndS + 32) {
        let bestFIdx = 0;
        let bestFD = Infinity;
        for (let fi = 0; fi < f.samples.length; fi++) {
          const fsp = f.samples[fi];
          const dx = x - fsp.x;
          const dz = z - fsp.z;
          const dSq = dx * dx + dz * dz;
          if (dSq < bestFD) {
            bestFD = dSq;
            bestFIdx = fi;
          }
        }
        const fProj = interpolateOnSamples(f.samples, bestFIdx, x, z);
        const bestF = fProj.sample;
        bestFD = fProj.distSq;
        const fLat = (x - bestF.x) * bestF.nx + (z - bestF.z) * bestF.nz;
        // True closest road centerline, without trapping vehicles across the open split/merge apron
        const insideMainApron =
          Math.abs(lat) <= MAIN_HALF_WIDTH + 0.5 &&
          ((f.sideSign > 0 && rightOpenMain) || (f.sideSign < 0 && leftOpenMain));
        const inForkBand = bestFD < bestDistSq && Math.abs(fLat) < f.halfWidth + 16;
        if (inForkBand && !insideMainApron) {
          const fDistFromMain = Math.hypot(bestF.x - sp.x, bestF.z - sp.z);
          // Only keep an inner boundary when clearly separated from the main highway!
          const innerOpen = fDistFromMain < MAIN_HALF_WIDTH + f.halfWidth + 14;
          const clampMinLat = f.sideSign > 0 && innerOpen ? -80 : -f.halfWidth;
          const clampMaxLat = f.sideSign < 0 && innerOpen ? 80 : f.halfWidth;
          return {
            sample: sp,
            lateral: fLat,
            roadY: bestF.y,
            slopePitch: bestF.slopePitch,
            distSq: bestFD,
            onFork: true,
            roadHalfWidth: f.halfWidth,
            clampCenterX: bestF.x,
            clampCenterZ: bestF.z,
            clampNx: bestF.nx,
            clampNz: bestF.nz,
            clampSideLimit: f.halfWidth,
            clampMinLat,
            clampMaxLat,
          };
        }
      }
    }

    const baseLimit = isNearHeli ? heliRadius - 2 : MAIN_HALF_WIDTH;
    const clampMinLat = leftOpenMain ? -(MAIN_HALF_WIDTH + 75) : -baseLimit;
    const clampMaxLat = rightOpenMain ? MAIN_HALF_WIDTH + 75 : baseLimit;

    return {
      sample: sp,
      lateral: lat,
      roadY: isNearHeli ? heliPos.y : sp.y,
      slopePitch: isNearHeli ? 0 : sp.slopePitch,
      distSq: bestDistSq,
      onFork: false,
      roadHalfWidth: baseLimit,
      clampCenterX: sp.x,
      clampCenterZ: sp.z,
      clampNx: sp.nx,
      clampNz: sp.nz,
      clampSideLimit: Math.max(Math.abs(clampMinLat), Math.abs(clampMaxLat)),
      clampMinLat,
      clampMaxLat,
    };
  };

  return {
    group,
    bulletMeshes,
    losBlockers,
    treeOccluders,
    radarPaths,
    heliPos,
    heliRadius,
    helicopter,
    extractRingMat,
    samples,
    totalLength,
    forks,
    ramps,
    obstacles,
    boulderSpawns,
    forkPickups,
    oilTraps,
    drawbridges,
    carSpawns,
    civilianSpawns,
    vipStartS: VIP_START_S,
    sampleAtS,
    findClosestTrackPoint,
  };
}
