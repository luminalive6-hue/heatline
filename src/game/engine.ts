import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SoundEngine } from './audio';
import {
  VIP_START_S,
  buildCurvingChaseMap,
  type DrawbridgeState,
  type MapData,
} from './map';
import {
  buildSculptedSeatedDriver,
  createBotModel,
  createCarModel,
  createCivilianCarModel,
  createWeaponViewmodel,
  type BotVisual,
  type CarVisual,
  type CivilianCarVisual,
  type CivilianKind,
  type ViewmodelHandle,
} from './models';
import {
  cloneCarGltf,
  getCarGltfKeyForCivilian,
  getCarGltfKeyForVehicle,
  preloadCarModels,
} from './gltfCars';
import {
  cloneSeatedCharacterGltf,
  cloneStandingCharacterGltf,
  getCharacterKeyForBot,
  getCharacterKeyForCivilian,
  preloadCharacterModels,
  type CharacterGltfKey,
} from './gltfCharacters';
import { createProceduralTextures, type ProceduralTextures } from './textures';
import {
  ARMOR_PRICE,
  FREEZE_DURATION,
  ROUND_DURATION,
  WEAPONS,
  WIN_ROUNDS,
  getWeaponDisplayLabel,
  loadCareerStats,
  saveCareerStats,
  type CameraViewMode,
  type GameModeState,
  type HudSnapshot,
  type KillFeedItem,
  type PlayerRole,
  type RadarEntity,
  type RadarPath,
  type Team,
  type WeaponId,
} from './types';

interface BotState {
  id: string;
  name: string;
  team: Team;
  isVip: boolean;
  visual: BotVisual;
  x: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  armor: number;
  alive: boolean;
  weapon: WeaponId;
  fireCooldown: number;
  waypointId: number;
  walkPhase: number;
  lastFiringTime: number;
  inCarId: string | null;
  originCarId: string;
  dismountCooldown: number;
  strafeDir: -1 | 1;
  strafeTimer: number;
  onFootTime: number;
  trackS: number;
  hitFlash: number;
  aiMode: 'drive' | 'cover' | 'advance' | 'flank' | 'retreat' | 'rescue_car' | 'escort_heli';
  aiDecisionTimer: number;
  coverCarId: string | null;
  coverSide: -1 | 1;
  desiredDist: number;
  isCrouching: boolean;
  burstLeft: number;
  burstPause: number;
  muzzleFlashMesh: THREE.Mesh | null;
  muzzleFlashTimer: number;
}

interface CarState {
  id: string;
  name: string;
  team: Team;
  kind: 'cop_cruiser' | 'vip_suv' | 'robber_coupe';
  visual: CarVisual;
  x: number;
  y: number;
  z: number;
  vy: number;
  airborne: boolean;
  airTime: number;
  pitch: number;
  yaw: number;
  vx: number;
  vz: number;
  speed: number;
  steerAngle: number;
  hp: number;
  maxHp: number;
  destroyed: boolean;
  sirenOn: boolean;
  sirenPhase: number;
  driver: 'player' | string | null;
  passenger: 'player' | string | null;
  smokeTimer: number;
  rimSparkTimer: number;
  drifting: boolean;
  trackS: number;
  poppedTires: [boolean, boolean, boolean, boolean];
  tireHp: [number, number, number, number];
  angVel: number;
  bumpRoll: number;
  bumpPitch: number;
  launchLockout: number;
  wasOnRamp: boolean;
  boostTimer: number;
  oilSlipTimer: number;
  leanTarget: number;
  leanAmount: number;
  leanSide: -1 | 1;
  leanHoldTimer: number;
  leanBaseX: number;
  leanBaseY: number;
  leanBaseZ: number;
  leanGroupOffX: number;
  leanGroupOffY: number;
  leanGroupOffZ: number;
  driverHitFlash: number;
  paxHitFlash: number;
  aiManeuver: 'escort' | 'shield' | 'driveby' | 'ram' | 'rescue_vip' | 'evade' | 'pursue' | 'flank';
  aiManeuverTimer: number;
  ramCooldown: number;
  stuckTimer: number;
  paxLeanAmount: number;
  paxLeanSide: -1 | 1;
  paxBaseX: number;
  paxBaseY: number;
  paxBaseZ: number;
  paxGroupOffX: number;
  paxGroupOffY: number;
  paxGroupOffZ: number;
  drvLeanGun: THREE.Group | null;
  drvLeanFlash: THREE.Mesh | null;
  drvLeanFlashTimer: number;
  paxLeanGun: THREE.Group | null;
  paxLeanFlash: THREE.Mesh | null;
  paxLeanFlashTimer: number;
}

interface RollingBoulderState {
  id: string;
  s: number;
  side: -1 | 1;
  radius: number;
  rollSpeed: number;
  lat: number;
  x: number;
  y: number;
  z: number;
  vy: number;
  nx: number;
  nz: number;
  tx: number;
  tz: number;
  roadY: number;
  active: boolean;
  done: boolean;
  mesh: THREE.Mesh;
}

interface CivilianState {
  id: string;
  visual: CivilianCarVisual;
  s: number;
  lat: number;
  dir: 1 | -1;
  baseSpeed: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  rx: number;
  rz: number;
  rvx: number;
  rvy: number;
  rvz: number;
  tumbled: boolean;
  tumbleTimer: number;
  hp: number;
  destroyed: boolean;
  variant: number;
  kind: CivilianKind;
  laneBaseLat: number;
  weavePhase: number;
}

interface TracerFX {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
}

interface ParticleFX {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  gravity: number;
  grow: number;
}

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _v4 = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');

function wrapAngleRad(a: number): number {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

export class HeatlineEngine {
  private container: HTMLElement;
  private onHud: (snapshot: HudSnapshot) => void;
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private skyMesh: THREE.Mesh;
  private sun: THREE.DirectionalLight;
  private textures: ProceduralTextures;
  private sound: SoundEngine;
  private mapData: MapData;
  private isSoftwareGl: boolean;

  private frameId = 0;
  private lastTime = 0;
  private hudEmitTimer = 0;
  private disposed = false;

  // Game state
  private mode: GameModeState = 'menu';
  private playerRole: PlayerRole = 'vip';
  private playerTeam: Team = 'cops';
  private paused = false;
  private buyOpen = false;
  private pointerLocked = false;
  private sensitivity = 1.0;
  private menuClock = 0;

  private round = 1;
  private copScore = 0;
  private robberScore = 0;
  private roundTimeLeft = ROUND_DURATION;
  private freezeTimeLeft = FREEZE_DURATION;
  private lastCountdownSec = 4;
  private countdownGoFlash = 0;
  private launchBoostApplied = false;
  private roundEndTimer = 0;
  private roundWinner: Team | null = null;
  private roundReason = '';
  private matchWinner: Team | null = null;

  // Extraction / heli liftoff state
  private extractProgress = 0; // 0..1
  private heliLiftoff = false;
  private heliLiftY = 22;
  private heliOrbitPhase = 0;

  // Player state
  private playerX = 0;
  private playerY = 0;
  private playerZ = 420;
  private playerTrackS = VIP_START_S;
  private playerVy = 0;
  private playerGrounded = true;
  private playerYaw = 0;
  private playerPitch = 0;
  private driveAimOffset = 0; // full ±180° free drive-by look inside car!
  private playerHp = 100;
  private playerMaxHp = 100;
  private playerArmor = 50;
  private playerCash = 1500;
  private playerAlive = true;
  private playerInCarId: string | null = null;
  private carCameraMode: CameraViewMode = 'cockpit';
  private bridgeWarning = '';

  private playerPrimary: WeaponId | null = 'smg';
  private activeWeapon: WeaponId = 'smg';
  private magAmmo: Record<WeaponId, number> = {
    pistol: WEAPONS.pistol.magSize,
    smg: WEAPONS.smg.magSize,
    rifle: WEAPONS.rifle.magSize,
    shotgun: WEAPONS.shotgun.magSize,
  };
  private reserveAmmo: Record<WeaponId, number> = {
    pistol: WEAPONS.pistol.reserveMax,
    smg: WEAPONS.smg.reserveMax,
    rifle: WEAPONS.rifle.reserveMax,
    shotgun: WEAPONS.shotgun.reserveMax,
  };

  private fireCooldown = 0;
  private reloading = false;
  private reloadTimer = 0;
  private mouseDown = false;
  private ads = false;
  private gunTriggerLatched = false;

  // Juice
  private recoilKick = 0;
  private shakeIntensity = 0;
  private walkBobPhase = 0;
  private muzzleSprite: THREE.Sprite;
  private muzzleLight: THREE.PointLight;
  private muzzleFlashTimer = 0;
  private hitMarker: 'none' | 'hit' | 'headshot' | 'kill' | 'tire' | 'tire_pop' | 'car' = 'none';
  private hitMarkerTimer = 0;
  private hitDamage = 0;
  private hitDetail = '';
  private hitTargetHpPct: number | null = null;
  private damagePopups: Array<{
    x: number;
    y: number;
    z: number;
    text: string;
    color: string;
    life: number;
    maxLife: number;
    el: HTMLDivElement;
  }> = [];
  private tirePopAlert = '';
  private tirePopAlertTimer = 0;
  private damageFlash = 0;
  private damageAngle = 0;
  private currentSpread = 0.014;
  private statusNote = '';
  private statusNoteTimer = 0;

  // Built-in Canvas Playtest Recorder (MediaRecorder WebM export)
  private mediaRecorder: MediaRecorder | null = null;
  private recordingChunks: Blob[] = [];
  private recordingActive = false;
  private recordingStartedAt = 0;
  private lastRecordingBlob: Blob | null = null;
  private recordingSupported =
    typeof window !== 'undefined' &&
    typeof MediaRecorder !== 'undefined' &&
    typeof HTMLCanvasElement !== 'undefined' &&
    'captureStream' in HTMLCanvasElement.prototype;

  // Stats
  private kills = 0;
  private deaths = 0;
  private roadkills = 0;
  private headshots = 0;
  private escapes = 0;
  private killFeed: KillFeedItem[] = [];
  private nextFeedId = 1;

  // Entities
  private bots: BotState[] = [];
  private cars: CarState[] = [];
  private civilians: CivilianState[] = [];
  private boulders: RollingBoulderState[] = [];
  private boulderGeo: THREE.BufferGeometry | null = null;
  private boulderMat: THREE.MeshStandardMaterial | null = null;
  private forkHintShown = new Set<string>();
  private spilledOilTraps = new Set<string>();
  private viewmodelScene: THREE.Scene;
  private viewmodelCamera: THREE.PerspectiveCamera;
  private viewmodelGroup: THREE.Group;
  private currentViewmodel: ViewmodelHandle | null = null;
  private tracers: TracerFX[] = [];
  private tracerGeo: THREE.BufferGeometry = (() => {
    const g = new THREE.CylinderGeometry(0.011, 0.008, 1, 5);
    g.rotateX(Math.PI / 2);
    return g;
  })();
  private particles: ParticleFX[] = [];
  private particleGeo = new THREE.SphereGeometry(0.022, 5, 4);
  private smokeGeo = new THREE.PlaneGeometry(1.0, 1.0);
  private raycaster = new THREE.Raycaster();

  private markerLayer: HTMLElement | null = null;
  private markerNodes = new Map<string, HTMLDivElement>();
  private _proj = new THREE.Vector3();
  private _vCamCheck = new THREE.Vector3();

  // Input
  private keys = new Set<string>();
  private draggingLook = false;
  private lastPointerX = 0;
  private lastPointerY = 0;

  constructor(container: HTMLElement, onHud: (snapshot: HudSnapshot) => void) {
    this.container = container;
    this.onHud = onHud;

    this.isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas');
        const gl = probe.getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    this.renderer.setSize(
      container.clientWidth || window.innerWidth,
      container.clientHeight || window.innerHeight
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.display = 'block';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xa6cae6);
    this.scene.fog = new THREE.FogExp2(0xbfd4e8, 0.00086);

    this.camera = new THREE.PerspectiveCamera(
      76,
      (container.clientWidth || window.innerWidth) /
        Math.max(1, container.clientHeight || window.innerHeight),
      0.08,
      2800
    );
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);

    // Subtle GPU-only HDR bloom + ACES OutputPass for sunlit glints, headlights, lightbars & tracers
    if (!this.isSoftwareGl) {
      const cw = container.clientWidth || window.innerWidth;
      const ch = Math.max(1, container.clientHeight || window.innerHeight);
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(new THREE.Vector2(cw, ch), 0.28, 0.42, 0.92);
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(new OutputPass());
    }

    // Photorealistic multi-band alpine horizon reflection environment (sky + snow ridge + pine band + road bounce + sun lobe!)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x1f5c9e);
    const envGround = new THREE.Mesh(
      new THREE.PlaneGeometry(160, 160),
      new THREE.MeshBasicMaterial({ color: 0x212428 })
    );
    envGround.rotation.x = -Math.PI / 2;
    envGround.position.y = -5;
    const envForestBand = new THREE.Mesh(
      new THREE.CylinderGeometry(42, 42, 7.5, 24, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x223624, side: THREE.BackSide })
    );
    envForestBand.position.y = -1.5;
    const envSnowBand = new THREE.Mesh(
      new THREE.CylinderGeometry(41.5, 41.5, 2.2, 24, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xdce7f2, side: THREE.BackSide })
    );
    envSnowBand.position.y = 2.6;
    const envHorizonGlow = new THREE.Mesh(
      new THREE.CylinderGeometry(41, 41, 4.0, 24, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xffdfba, side: THREE.BackSide })
    );
    envHorizonGlow.position.y = 5.4;
    const envUpperSky = new THREE.Mesh(
      new THREE.CylinderGeometry(40, 40, 14, 24, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x7cb8f0, side: THREE.BackSide })
    );
    envUpperSky.position.y = 13.5;
    const envSunDisc = new THREE.Mesh(
      new THREE.SphereGeometry(6.2, 14, 14),
      new THREE.MeshBasicMaterial({ color: 0xfff6e0 })
    );
    envSunDisc.position.set(20, 15, 24);
    const envCloudStrip = new THREE.Mesh(
      new THREE.BoxGeometry(62, 2.4, 16),
      new THREE.MeshBasicMaterial({ color: 0xf7faff })
    );
    envCloudStrip.position.set(-14, 24, -10);
    envScene.add(envGround, envForestBand, envSnowBand, envHorizonGlow, envUpperSky, envSunDisc, envCloudStrip);
    this.scene.environment = pmrem.fromScene(envScene, 0.02).texture;
    pmrem.dispose();

    // Cinematic golden-hour warm sun vs cool alpine sky lighting rig
    const hemi = new THREE.HemisphereLight(0xb8d8f8, 0x4d4a40, 0.85);
    hemi.position.set(0, 140, 0);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xffdfb0, 2.45);
    sun.position.set(82, 74, 118);
    sun.castShadow = !this.isSoftwareGl;
    sun.shadow.mapSize.width = 2048;
    sun.shadow.mapSize.height = 2048;
    sun.shadow.camera.near = 10;
    sun.shadow.camera.far = 310;
    const d = 88;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.035;
    sun.shadow.radius = 2.5;
    this.sun = sun;
    this.scene.add(sun);
    this.scene.add(sun.target);

    const rim = new THREE.DirectionalLight(0x8ec2ff, 0.65);
    rim.position.set(-72, 46, -92);
    this.scene.add(rim);

    // Vivid blue Pacific Northwest sky dome centered on camera every frame (never clips into far plane!)
    const skyGeo = new THREE.SphereGeometry(1600, 32, 20);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        topColor: { value: new THREE.Color(0x175291) },
        midColor: { value: new THREE.Color(0x5697d4) },
        horizonColor: { value: new THREE.Color(0xd2e3f2) },
        sunDir: { value: new THREE.Vector3(68, 52, 110).normalize() },
      },
      vertexShader: `
        varying vec3 vLocalDir;
        void main() {
          vLocalDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 midColor;
        uniform vec3 horizonColor;
        uniform vec3 sunDir;
        varying vec3 vLocalDir;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }
        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float a = hash(i);
          float b = hash(i + vec2(1.0, 0.0));
          float c = hash(i + vec2(0.0, 1.0));
          float d = hash(i + vec2(1.0, 1.0));
          return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }
        float fbm(vec2 p) {
          float v = 0.0;
          float a = 0.5;
          for (int i = 0; i < 4; i++) {
            v += a * noise(p);
            p *= 2.05;
            a *= 0.5;
          }
          return v;
        }
        void main() {
          vec3 dir = normalize(vLocalDir);
          float h = max(dir.y, 0.0);
          vec3 col = mix(horizonColor, midColor, smoothstep(0.0, 0.24, h));
          col = mix(col, topColor, smoothstep(0.22, 0.82, h));

          // Golden-hour sun disc & soft atmospheric scattering halo
          float sunDot = max(dot(dir, sunDir), 0.0);
          col += vec3(1.0, 0.82, 0.56) * pow(sunDot, 12.0) * 0.28;
          col += vec3(1.0, 0.94, 0.82) * pow(sunDot, 180.0) * 0.9;

          // Layered fluffy sunlit cumulus clouds
          if (dir.y > 0.04) {
            vec2 uv = dir.xz / (dir.y + 0.18) * 1.45;
            float n = fbm(uv + vec2(1.2, -0.7));
            float cloud = smoothstep(0.47, 0.74, n) * smoothstep(0.04, 0.18, dir.y);
            vec3 shade = vec3(0.74, 0.81, 0.89);
            vec3 bright = mix(vec3(0.99, 0.99, 1.0), vec3(1.0, 0.92, 0.8), pow(sunDot, 4.0) * 0.55);
            vec3 cloudCol = mix(shade, bright, smoothstep(0.45, 0.78, n));
            col = mix(col, cloudCol, cloud * 0.84);
          }
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.skyMesh = new THREE.Mesh(skyGeo, skyMat);
    this.skyMesh.frustumCulled = false;
    this.scene.add(this.skyMesh);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(maxAniso);
    this.sound = new SoundEngine();

    this.mapData = buildCurvingChaseMap(this.textures);
    this.scene.add(this.mapData.group);

    // Dedicated depth-cleared viewmodel scene so weapons never clip into cars, dashboards, or walls
    this.viewmodelScene = new THREE.Scene();
    this.viewmodelScene.environment = this.scene.environment;
    this.viewmodelCamera = new THREE.PerspectiveCamera(
      64,
      (container.clientWidth || window.innerWidth) /
        Math.max(1, container.clientHeight || window.innerHeight),
      0.02,
      10
    );
    const vmHemi = new THREE.HemisphereLight(0xfff4e0, 0x2f3b4a, 1.35);
    const vmKey = new THREE.DirectionalLight(0xfff2dc, 2.1);
    vmKey.position.set(2.5, 4, 3);
    const vmRim = new THREE.DirectionalLight(0x9bd0ff, 1.25);
    vmRim.position.set(-3, 2, -2);
    this.viewmodelScene.add(vmHemi, vmKey, vmRim);

    this.viewmodelGroup = new THREE.Group();
    this.viewmodelScene.add(this.viewmodelGroup);

    this.muzzleSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.textures.muzzleFlare,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    this.muzzleSprite.visible = false;
    this.viewmodelGroup.add(this.muzzleSprite);

    this.muzzleLight = new THREE.PointLight(0xffb84d, 0, 10, 2);
    this.muzzleLight.position.set(0.15, -0.05, -0.9);
    this.viewmodelScene.add(this.muzzleLight);

    this.spawnAllCars();
    this.spawnAllCivilians();
    this.spawnAllBoulders();
    this.spawnAllBots();
    this.equipWeapon('smg');

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
      this.renderer.compile(this.viewmodelScene, this.viewmodelCamera);
    }

    // Stream real CC0 GLB 3D car & human character models from /models/ and swap them in cleanly as each loads
    preloadCarModels(this.renderer.capabilities.getMaxAnisotropy(), () => {
      if (this.disposed) return;
      this.applyGltfModelsToExistingVehicles();
    });
    preloadCharacterModels(this.renderer.capabilities.getMaxAnisotropy(), () => {
      if (this.disposed) return;
      this.applyGltfCharactersToAll();
    });

    this.bindEvents();
    this.lastTime = performance.now();
    this.emitHud();
    this.tick();
  }

  public getRadarPaths(): RadarPath[] {
    return this.mapData.radarPaths;
  }

  public attachMarkerLayer(el: HTMLElement | null): void {
    this.markerLayer = el;
    this.markerNodes.forEach((n) => n.remove());
    this.markerNodes.clear();
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    document.addEventListener('pointerlockchange', this.handlePointerLockChange);
    const canvas = this.renderer.domElement;
    canvas.addEventListener('mousedown', this.handleMouseDown);
    window.addEventListener('mouseup', this.handleMouseUp);
    window.addEventListener('mousemove', this.handleMouseMove);
    canvas.addEventListener('contextmenu', this.handleContextMenu);
    canvas.addEventListener('webglcontextlost', this.handleContextLost);
  }

  private handleContextLost = (e: Event) => {
    e.preventDefault();
  };
  private handleContextMenu = (e: MouseEvent) => {
    e.preventDefault();
  };

  private handleResize = () => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.viewmodelCamera.aspect = w / h;
    this.viewmodelCamera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (this.composer) {
      this.composer.setSize(w, h);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(w, h);
    }
  };

  private handlePointerLockChange = () => {
    const locked = document.pointerLockElement === this.renderer.domElement;
    this.pointerLocked = locked;
    if (!locked && (this.mode === 'playing' || this.mode === 'round_end') && !this.buyOpen) {
      this.paused = true;
      this.mouseDown = false;
      this.ads = false;
      this.sound.updateCarAudio(false, 0, false, false);
    }
    this.emitHud();
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
      if (this.mode !== 'menu') e.preventDefault();
    }
    this.keys.add(e.code);
    if (this.mode === 'menu' || this.mode === 'match_end') return;

    if (e.code === 'KeyB') {
      if (this.buyOpen) this.closeBuyMenu();
      else if (this.mode === 'playing' && this.playerAlive && this.canPlayerBuy()) this.openBuyMenu();
      else if (this.mode === 'playing') this.showNote('Buy available at round start or near spawn');
      return;
    }

    if (e.code === 'Escape' && this.buyOpen) {
      this.closeBuyMenu();
      return;
    }

    if (this.buyOpen || this.paused) return;

    if (e.code === 'KeyR' && !this.reloading && this.playerAlive) {
      this.startReload();
    } else if (e.code === 'Digit1' && this.playerPrimary) {
      this.equipWeapon(this.playerPrimary);
    } else if (e.code === 'Digit2') {
      this.equipWeapon('pistol');
    } else if (e.code === 'KeyE' && this.playerAlive) {
      // Allow instant heli boarding if VIP is on foot near heli!
      if (this.playerRole === 'vip' && this.isPlayerNearHeli() && !this.playerInCarId) {
        this.triggerHeliExtraction();
        return;
      }
      // On-foot tactical trap: kick over roadside oil drums [E] for a huge 3-lane oil slick & +$250 bonus!
      if (!this.playerInCarId) {
        for (const trap of this.mapData.oilTraps) {
          if (this.spilledOilTraps.has(trap.id)) continue;
          const d = Math.hypot(this.playerX - trap.drumX, this.playerZ - trap.drumZ);
          if (d < 5.2 && Math.abs(this.playerY - trap.drumY) < 2.6) {
            this.spillOilTrap(trap.id, true);
            return;
          }
        }
      }
      this.toggleCarEnterExit();
    } else if (e.code === 'KeyC' && this.playerInCarId) {
      this.carCameraMode = this.carCameraMode === 'cockpit' ? 'chase' : 'cockpit';
      const car = this.cars.find((c) => c.id === this.playerInCarId);
      if (this.carCameraMode === 'cockpit' && car?.passenger !== 'player') {
        this.driveAimOffset = THREE.MathUtils.clamp(this.driveAimOffset, -1.85, 1.85);
      }
      this.showNote(this.carCameraMode === 'cockpit' ? 'First-person cockpit view' : 'Chase camera view');
      this.emitHud();
    } else if (e.code === 'KeyQ' && this.playerInCarId) {
      const car = this.cars.find((c) => c.id === this.playerInCarId);
      const isRearPax = car?.passenger === 'player';
      if (isRearPax || this.carCameraMode === 'chase') {
        this.driveAimOffset = Math.abs(this.driveAimOffset) > 1.8 ? 0 : Math.PI;
        this.showNote(Math.abs(this.driveAimOffset) > 1.8 ? 'Rear window aim' : 'Windshield aim');
      } else {
        // Seated driver quick-center / side shoulder-check without turning 180° backwards
        this.driveAimOffset = Math.abs(this.driveAimOffset) > 0.3 ? 0 : 1.52;
        this.showNote(this.driveAimOffset > 0.3 ? 'Side window look' : 'Windshield aim');
      }
      this.emitHud();
    } else if (e.code === 'KeyF' && this.playerInCarId) {
      const car = this.cars.find((c) => c.id === this.playerInCarId);
      if (car && !car.destroyed) {
        if (car.kind === 'cop_cruiser' || car.kind === 'vip_suv') {
          car.sirenOn = !car.sirenOn;
          this.showNote(car.sirenOn ? 'Siren active' : 'Siren off');
        } else {
          this.sound.playHorn();
        }
      }
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private handleMouseDown = (e: MouseEvent) => {
    if (this.mode !== 'playing' && this.mode !== 'round_end') return;
    if (this.buyOpen || this.paused) return;
    this.sound.unlock();

    if (!this.pointerLocked) {
      this.requestLock();
      this.draggingLook = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    }

    if (e.button === 0) {
      this.mouseDown = true;
      this.gunTriggerLatched = false;
    } else if (e.button === 2) {
      this.ads = true;
    }
  };

  private handleMouseUp = (e: MouseEvent) => {
    if (e.button === 0) {
      this.mouseDown = false;
      this.gunTriggerLatched = false;
    } else if (e.button === 2) {
      this.ads = false;
    }
    this.draggingLook = false;
  };

  private handleMouseMove = (e: MouseEvent) => {
    if (this.mode !== 'playing' && this.mode !== 'round_end') return;
    if (this.buyOpen || this.paused) return;

    let dx = 0;
    let dy = 0;
    if (this.pointerLocked) {
      dx = e.movementX;
      dy = e.movementY;
    } else if (this.draggingLook) {
      dx = e.clientX - this.lastPointerX;
      dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    } else {
      return;
    }

    const sens = 0.0022 * this.sensitivity * (this.ads ? (this.playerInCarId ? 0.52 : 0.62) : 1.0);
    if (this.playerInCarId) {
      const activeCar = this.cars.find((c) => c.id === this.playerInCarId);
      const isRearPax = activeCar?.passenger === 'player';
      if (this.carCameraMode === 'cockpit' && !isRearPax) {
        // Natural seated driver neck/shoulder arc (±106°): windshield, left door, right door & shoulder check — no 180° owl twist!
        this.driveAimOffset = THREE.MathUtils.clamp(this.driveAimOffset - dx * sens, -1.85, 1.85);
      } else {
        this.driveAimOffset = wrapAngleRad(this.driveAimOffset - dx * sens);
      }
    } else {
      this.playerYaw -= dx * sens;
    }
    this.playerPitch = THREE.MathUtils.clamp(this.playerPitch - dy * sens, -1.15, 1.2);
  };

  public requestLock(): void {
    try {
      const p = this.renderer.domElement.requestPointerLock?.() as unknown as Promise<void> | undefined;
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch {
      // Drag-look fallback remains active
    }
  }

  public startMatch(role: PlayerRole): void {
    this.sound.unlock();
    this.playerRole = role;
    this.playerTeam = role === 'robbers' ? 'robbers' : 'cops';
    this.round = 1;
    this.copScore = 0;
    this.robberScore = 0;
    this.kills = 0;
    this.deaths = 0;
    this.roadkills = 0;
    this.headshots = 0;
    this.escapes = 0;
    this.playerCash = 1500;
    this.playerPrimary = 'smg'; // Everyone gets a punchy drive-by SMG right away!
    this.playerArmor = role === 'vip' ? 100 : 50;
    this.killFeed = [];
    this.matchWinner = null;
    this.paused = false;
    this.buyOpen = false;
    this.startRound();
    this.requestLock();
    this.emitHud();
  }

  public resumeGame(): void {
    this.sound.unlock();
    this.paused = false;
    this.buyOpen = false;
    this.requestLock();
    this.emitHud();
  }

  public switchRoleAndRestart(role: PlayerRole): void {
    this.startMatch(role);
  }

  public returnToMenu(): void {
    this.mode = 'menu';
    this.paused = false;
    this.buyOpen = false;
    this.sound.updateCarAudio(false, 0, false, false);
    if (document.pointerLockElement) document.exitPointerLock();
    this.emitHud();
  }

  public openBuyMenu(): void {
    this.buyOpen = true;
    this.paused = false;
    this.mouseDown = false;
    this.ads = false;
    if (document.pointerLockElement) document.exitPointerLock();
    this.emitHud();
  }

  public closeBuyMenu(): void {
    this.buyOpen = false;
    this.paused = false;
    this.requestLock();
    this.emitHud();
  }

  public buyWeapon(weaponId: WeaponId): boolean {
    if (!this.canPlayerBuy()) return false;
    const def = WEAPONS[weaponId];
    if (weaponId === 'pistol') {
      this.equipWeapon('pistol');
      return true;
    }
    if (this.playerPrimary === weaponId) {
      this.reserveAmmo[weaponId] = def.reserveMax;
      this.magAmmo[weaponId] = def.magSize;
      this.equipWeapon(weaponId);
      this.emitHud();
      return true;
    }
    if (this.playerCash < def.price) {
      this.showNote('Not enough cash');
      this.emitHud();
      return false;
    }
    this.playerCash -= def.price;
    this.playerPrimary = weaponId;
    this.magAmmo[weaponId] = def.magSize;
    this.reserveAmmo[weaponId] = def.reserveMax;
    this.equipWeapon(weaponId);
    this.sound.playBuy();
    this.showNote(`Equipped ${getWeaponDisplayLabel(weaponId, this.playerTeam)}`);
    this.emitHud();
    return true;
  }

  public buyArmor(): boolean {
    if (!this.canPlayerBuy() || this.playerArmor >= 100) return false;
    if (this.playerCash < ARMOR_PRICE) {
      this.showNote('Not enough cash');
      this.emitHud();
      return false;
    }
    this.playerCash -= ARMOR_PRICE;
    this.playerArmor = 100;
    this.sound.playBuy();
    this.showNote('Kevlar armor equipped');
    this.emitHud();
    return true;
  }

  public setMuted(m: boolean): void {
    this.sound.setMuted(m);
    this.emitHud();
  }

  public setSensitivity(s: number): void {
    this.sensitivity = THREE.MathUtils.clamp(s, 0.4, 2.2);
    this.emitHud();
  }

  private showNote(text: string): void {
    this.statusNote = text;
    this.statusNoteTimer = 2.6;
  }

  private canPlayerBuy(): boolean {
    if (this.mode !== 'playing' || !this.playerAlive) return false;
    return this.freezeTimeLeft > 0 || this.playerTrackS < VIP_START_S + 65;
  }

  private isPlayerNearHeli(): boolean {
    return Math.hypot(this.playerX - this.mapData.heliPos.x, this.playerZ - this.mapData.heliPos.z) < 18;
  }

  private spawnAllCars(): void {
    this.cars.forEach((c) => this.scene.remove(c.visual.root));
    this.cars = [];
    this.mapData.carSpawns.forEach((sp, i) => {
      const t = this.mapData.sampleAtS(sp.s);
      const sx = t.x + t.nx * sp.lat;
      const sz = t.z + t.nz * sp.lat;
      const visual = createCarModel(
        sp.kind,
        i,
        this.textures.contactShadow,
        this.textures.gaugeCluster,
        this.textures.copLivery,
        {
          tireTread: this.textures.tireTread,
          tireTreadBump: this.textures.tireTreadBump,
          grilleMesh: this.textures.grilleMesh,
          modernGrille: this.textures.modernGrille,
          headlightLens: this.textures.headlightLens,
          headlightModern: this.textures.headlightModern,
          taillightLens: this.textures.taillightLens,
          licensePlate: this.textures.licensePlate,
          brakeRotor: this.textures.brakeRotor,
          copQuarterDecal: this.textures.copQuarterDecal,
          leatherDash: this.textures.leatherDash,
          leatherBump: this.textures.leatherBump,
        }
      );
      visual.root.position.set(sx, t.y, sz);
      visual.root.rotation.y = t.yaw;
      visual.bodyHitbox.userData = { carId: sp.id };
      visual.driverHeadHitbox.userData = { carId: sp.id, driverHitbox: 'head' };
      visual.driverBodyHitbox.userData = { carId: sp.id, driverHitbox: 'body' };
      visual.passengerHeadHitbox.userData = { carId: sp.id, passengerHitbox: 'head' };
      visual.passengerBodyHitbox.userData = { carId: sp.id, passengerHitbox: 'body' };
      visual.wheels.forEach((w, wIdx) => {
        w.hitbox.userData = { carId: sp.id, tireIndex: wIdx };
      });
      this.scene.add(visual.root);

      const maxHp = sp.kind === 'vip_suv' ? 850 : sp.kind === 'cop_cruiser' ? 380 : 300;
      const carState: CarState = {
        id: sp.id,
        name: sp.name,
        team: sp.team,
        kind: sp.kind,
        visual,
        x: sx,
        y: t.y,
        z: sz,
        vy: 0,
        airborne: false,
        airTime: 0,
        pitch: t.slopePitch,
        yaw: t.yaw,
        vx: 0,
        vz: 0,
        speed: 0,
        steerAngle: 0,
        hp: maxHp,
        maxHp,
        destroyed: false,
        sirenOn: sp.kind === 'cop_cruiser' || sp.kind === 'vip_suv',
        sirenPhase: Math.random() * 6,
        driver: null,
        passenger: null,
        smokeTimer: 0,
        rimSparkTimer: 0,
        drifting: false,
        trackS: sp.s,
        poppedTires: [false, false, false, false],
        tireHp: sp.kind === 'vip_suv' ? [165, 165, 165, 165] : [85, 85, 85, 85],
        angVel: 0,
        bumpRoll: 0,
        bumpPitch: 0,
        launchLockout: 0,
        wasOnRamp: false,
        boostTimer: 0,
        oilSlipTimer: 0,
        leanTarget: 0,
        leanAmount: 0,
        leanSide: -1,
        leanHoldTimer: 0,
        leanBaseX: -0.42,
        leanBaseY: sp.kind === 'vip_suv' ? 0.72 : 0.56,
        leanBaseZ: sp.kind === 'vip_suv' ? 0.18 : 0.28,
        leanGroupOffX: 0,
        leanGroupOffY: 0,
        leanGroupOffZ: 0,
        driverHitFlash: 0,
        paxHitFlash: 0,
        aiManeuver: sp.kind === 'robber_coupe' ? 'pursue' : 'escort',
        aiManeuverTimer: 1.4 + Math.random() * 2.2,
        ramCooldown: 2.0 + Math.random() * 3.0,
        stuckTimer: 0,
        paxLeanAmount: 0,
        paxLeanSide: 1,
        paxBaseX: 0.44,
        paxBaseY: sp.kind === 'vip_suv' ? 0.72 : 0.56,
        paxBaseZ: sp.kind === 'vip_suv' ? 1.02 : 0.28,
        paxGroupOffX: 0,
        paxGroupOffY: 0,
        paxGroupOffZ: 0,
        drvLeanGun: null,
        drvLeanFlash: null,
        drvLeanFlashTimer: 0,
        paxLeanGun: null,
        paxLeanFlash: null,
        paxLeanFlashTimer: 0,
      };
      this.cars.push(carState);
      this.attachGltfToCar(carState, i);
    });
    this.refreshTeamMarkers();
  }

  private refreshTeamMarkers(): void {
    for (const car of this.cars) {
      const mat = car.visual.markerSprite.material as THREE.SpriteMaterial;
      // VIP always uses distinct vivid orange indicator regardless of player team!
      if (car.kind === 'vip_suv') {
        mat.map = this.textures.markerVip;
      } else if (car.team !== this.playerTeam) {
        mat.map = this.textures.markerEnemy;
      } else {
        mat.map = this.textures.markerAlly;
      }
      mat.needsUpdate = true;
      // Hide 3D sprite when the crisp 2D projected HUD arrow layer is attached (avoid double markers)
      car.visual.markerSprite.visible =
        !this.markerLayer &&
        this.mode !== 'menu' &&
        !car.destroyed &&
        Boolean(car.driver) &&
        car.driver !== 'player';
    }
  }

  private damageCarTire(car: CarState, tireIndex: number, dmg: number, byPlayer: boolean): boolean {
    if (tireIndex < 0 || tireIndex > 3 || car.poppedTires[tireIndex]) return false;
    car.tireHp[tireIndex] = Math.max(0, car.tireHp[tireIndex] - dmg);
    const w = car.visual.wheels[tireIndex];
    w.pivot.getWorldPosition(_v1);
    if (car.tireHp[tireIndex] > 0) {
      this.spawnSmoke(_v1.x, _v1.y + 0.08, _v1.z, 0x1e2228, 0.48);
      this.spawnSparks(_v1.x, _v1.y, _v1.z, 4, 0x94a3b8);
      if (byPlayer && car.team !== this.playerTeam && car.tireHp[tireIndex] <= 30) {
        this.showNote('Tire weakening — keep firing!');
      }
      return false;
    }
    return this.popCarTire(car, tireIndex, byPlayer);
  }

  private popCarTire(car: CarState, tireIndex: number, byPlayer: boolean): boolean {
    if (tireIndex < 0 || tireIndex > 3 || car.poppedTires[tireIndex]) return false;
    car.poppedTires[tireIndex] = true;
    car.tireHp[tireIndex] = 0;
    const w = car.visual.wheels[tireIndex];
    w.tireMesh.scale.set(1.22, 0.58, 1.16);
    w.pivot.position.y = w.baseY * 0.68;

    w.pivot.getWorldPosition(_v1);
    this.spawnSmoke(_v1.x, _v1.y + 0.15, _v1.z, 0x2a2e33, 1.55);
    this.spawnSparks(_v1.x, _v1.y + 0.1, _v1.z, 12, 0xffd166);
    this.sound.playTirePop();

    const cornerLabels = ['FL', 'FR', 'RL', 'RR'] as const;
    const corner = cornerLabels[tireIndex] || 'TIRE';

    if (byPlayer && car.team !== this.playerTeam) {
      this.playerCash += 100;
      this.tirePopAlert = `${corner} TIRE POPPED! +$100`;
      this.tirePopAlertTimer = 2.3;
      this.hitMarker = 'tire_pop';
      this.hitMarkerTimer = 0.48;
      this.showNote(`${car.name} — ${corner} tire blown!`);
    } else if (car.driver === 'player' || car.passenger === 'player') {
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.24);
      this.tirePopAlert = `YOUR ${corner} TIRE BLEW!`;
      this.tirePopAlertTimer = 2.2;
      this.showNote('Tire blown! Counter-steer to stay on the road!');
    }
    return true;
  }

  private spawnAllCivilians(): void {
    this.civilians.forEach((c) => this.scene.remove(c.visual.root));
    this.civilians = [];
    const carTex = {
      tireTread: this.textures.tireTread,
      tireTreadBump: this.textures.tireTreadBump,
      grilleMesh: this.textures.grilleMesh,
      headlightLens: this.textures.headlightLens,
      taillightLens: this.textures.taillightLens,
      licensePlate: this.textures.licensePlate,
      brakeRotor: this.textures.brakeRotor,
    };
    for (const sp of this.mapData.civilianSpawns) {
      const kind: CivilianKind = sp.kind || 'car';
      const t = this.mapData.sampleAtS(sp.s);
      const sx = t.x + t.nx * sp.lat;
      const sz = t.z + t.nz * sp.lat;
      const yaw = sp.dir > 0 ? t.yaw : t.yaw + Math.PI;
      const visual = createCivilianCarModel(sp.variant, this.textures.contactShadow, kind, carTex);
      visual.root.position.set(sx, t.y, sz);
      visual.root.rotation.y = yaw;
      visual.bodyHitbox.userData = { civId: sp.id };
      this.scene.add(visual.root);

      const civState: CivilianState = {
        id: sp.id,
        visual,
        s: sp.s,
        lat: sp.lat,
        dir: sp.dir,
        baseSpeed: sp.speed,
        x: sx,
        y: t.y,
        z: sz,
        vx: 0,
        vy: 0,
        vz: 0,
        yaw,
        rx: 0,
        rz: 0,
        rvx: 0,
        rvy: 0,
        rvz: 0,
        tumbled: false,
        tumbleTimer: 0,
        hp: kind === 'truck_ramp' ? 360 : kind === 'motorcycle' ? 55 : 115,
        destroyed: false,
        variant: sp.variant,
        kind,
        laneBaseLat: sp.lat,
        weavePhase: Math.random() * Math.PI * 2,
      };
      this.civilians.push(civState);
      this.attachGltfToCivilian(civState);
    }
  }

  private applyGltfModelsToExistingVehicles(): void {
    this.cars.forEach((car, i) => this.attachGltfToCar(car, i));
    this.civilians.forEach((civ) => this.attachGltfToCivilian(civ));
    this.applyGltfCharactersToAll();
  }

  private getCharacterKeyForCarDriver(car: CarState): CharacterGltfKey {
    if (car.kind === 'vip_suv') return 'cop_officer';
    if (car.kind === 'cop_cruiser') {
      return car.id === 'cop_escort_2' || car.id === 'cop_escort_3' ? 'cop_swat' : 'cop_officer';
    }
    return car.id === 'robber_car_2' ? 'robber_jacket' : 'robber_heist';
  }

  private attachGltfCharactersToCar(car: CarState): void {
    const isVip = car.kind === 'vip_suv';
    const baseDrvX = -0.42;
    const baseDrvY = isVip ? 0.72 : 0.56;
    const baseDrvZ = isVip ? 0.18 : 0.28;
    const drvKey = this.getCharacterKeyForCarDriver(car);

    if (car.visual.gltfDriverKey !== drvKey) {
      const seatedDrv = cloneSeatedCharacterGltf(drvKey);
      if (seatedDrv) {
        // Hide procedural capsule driver parts (keep any previously attached GLB replaced cleanly)
        for (const child of [...car.visual.driverGroup.children]) {
          if (child.userData.isGltfCharacter) {
            car.visual.driverGroup.remove(child);
          } else {
            child.visible = false;
          }
        }
        seatedDrv.userData.isGltfCharacter = true;
        seatedDrv.position.set(baseDrvX, baseDrvY + (isVip ? 0.08 : 0.05), baseDrvZ);
        car.visual.driverGroup.add(seatedDrv);
        car.visual.gltfDriverKey = drvKey;
      }
    }
    if (!car.drvLeanGun) {
      const gunMat = new THREE.MeshStandardMaterial({
        color: 0x3b4450,
        metalness: 0.72,
        roughness: 0.34,
        emissive: 0x161b22,
        emissiveIntensity: 0.35,
      });
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.13, 0.62), gunMat);
      body.position.set(0, 0, -0.26);
      const flash = new THREE.Mesh(
        new THREE.SphereGeometry(0.11, 6, 5),
        new THREE.MeshBasicMaterial({ color: 0xffd27d, transparent: true, opacity: 0.95 })
      );
      flash.position.set(0, 0.01, -0.62);
      flash.visible = false;
      g.add(body, flash);
      g.position.set(baseDrvX - 0.18, baseDrvY + 0.50, baseDrvZ - 0.15);
      g.visible = false;
      car.visual.driverGroup.add(g);
      car.drvLeanGun = g;
      car.drvLeanFlash = flash;
    }

    if (isVip && car.visual.gltfPassengerKey !== 'vip_suit') {
      this.attachVipPassengerVisual(car);
    }
  }

  private attachVipPassengerVisual(
    car: CarState,
    seatOverride?: { paxX: number; paxZ: number; seatY: number }
  ): void {
    const isVip = car.kind === 'vip_suv';
    const baseDrvY = isVip ? 0.72 : 0.56;
    const basePaxX = 0.44;
    const basePaxZ = isVip ? 1.02 : 0.28;
    if (car.visual.gltfPassengerKey !== 'vip_suit') {
      const seatedVip = cloneSeatedCharacterGltf('vip_suit');
      if (seatedVip) {
        for (const child of [...car.visual.passengerGroup.children]) {
          if (child.userData.isGltfCharacter) {
            car.visual.passengerGroup.remove(child);
          } else {
            child.visible = false;
          }
        }
        seatedVip.userData.isGltfCharacter = true;
        seatedVip.position.set(basePaxX, baseDrvY + (isVip ? 0.09 : 0.10), basePaxZ);
        car.visual.passengerGroup.add(seatedVip);
        car.visual.gltfPassengerKey = 'vip_suit';
      }
    }
    if (!car.paxLeanGun) {
      const gunMat = new THREE.MeshStandardMaterial({
        color: 0x3b4450,
        metalness: 0.72,
        roughness: 0.34,
        emissive: 0x161b22,
        emissiveIntensity: 0.35,
      });
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.12, 0.52), gunMat);
      body.position.set(0, 0, -0.22);
      const flash = new THREE.Mesh(
        new THREE.SphereGeometry(0.105, 6, 5),
        new THREE.MeshBasicMaterial({ color: 0xffd27d, transparent: true, opacity: 0.95 })
      );
      flash.position.set(0, 0.01, -0.52);
      flash.visible = false;
      g.add(body, flash);
      g.position.set(basePaxX + 0.18, baseDrvY + 0.48, basePaxZ - 0.12);
      g.visible = false;
      car.visual.passengerGroup.add(g);
      car.paxLeanGun = g;
      car.paxLeanFlash = flash;
    }
    const gCabin = car.visual.gltfCabin;
    const paxX = seatOverride ? seatOverride.paxX : gCabin ? gCabin.paxEyeX : basePaxX;
    const paxZ = seatOverride ? seatOverride.paxZ : gCabin ? gCabin.paxEyeZ : basePaxZ;
    const seatY = seatOverride ? seatOverride.seatY : gCabin ? gCabin.paxEyeY - 0.68 : baseDrvY;
    car.paxBaseX = paxX;
    car.paxBaseY = seatY;
    car.paxBaseZ = paxZ;
    car.paxGroupOffX = paxX - basePaxX;
    car.paxGroupOffY = seatY - baseDrvY;
    car.paxGroupOffZ = paxZ - basePaxZ;
    car.visual.passengerGroup.position.set(car.paxGroupOffX, car.paxGroupOffY, car.paxGroupOffZ);
    car.visual.passengerHeadHitbox.position.set(paxX, seatY + 0.68, paxZ - 0.02);
    car.visual.passengerBodyHitbox.position.set(paxX, seatY + 0.30, paxZ);
  }

  private attachGltfCharacterToCivilian(civ: CivilianState): void {
    if (civ.kind !== 'car' || !civ.visual.civDriverSlot || civ.visual.civDriverGltfAttached) return;
    const key = getCharacterKeyForCivilian(civ.variant);
    const seatedCiv = cloneSeatedCharacterGltf(key);
    if (!seatedCiv) return;

    if (civ.visual.civDriverFallback) {
      civ.visual.civDriverFallback.visible = false;
    }
    const slot = civ.visual.civDriverSlot;
    seatedCiv.position.set(slot.x, slot.y, slot.z);
    seatedCiv.userData.isGltfCharacter = true;
    civ.visual.body.add(seatedCiv);
    civ.visual.civDriverGltfAttached = true;
  }

  private attachGltfCharacterToBot(bot: BotState): void {
    if (bot.visual.gltfAttached) return;
    const key = getCharacterKeyForBot(bot.id, bot.team, bot.isVip);
    const standing = cloneStandingCharacterGltf(key);
    if (!standing) return;

    // Hide procedural capsule torso/head/legs while preserving shadow, hitboxes, muzzlePoint & weapon mesh
    for (const child of bot.visual.root.children) {
      if (
        child === bot.visual.shadowMesh ||
        child === bot.visual.headHitbox ||
        child === bot.visual.bodyHitbox ||
        child === bot.visual.gunArm
      ) {
        continue;
      }
      child.visible = false;
    }
    // Position a crisp, clearly readable tactical weapon in front of the right shoulder facing forward (-Z)
    if (bot.visual.gunArm.children.length > 0) {
      bot.visual.gunArm.children[0].visible = false; // hide blocky sleeve arm
      bot.visual.gunArm.position.set(0.24, 1.24, -0.22);
      bot.visual.gunArm.rotation.set(0, 0, 0);
      bot.visual.gunArm.scale.set(bot.isVip ? 0.92 : 1.18, bot.isVip ? 0.92 : 1.18, bot.isVip ? 0.82 : 1.24);
      const gunMat = new THREE.MeshStandardMaterial({
        color: 0x3b4450,
        metalness: 0.72,
        roughness: 0.34,
        emissive: 0x161b22,
        emissiveIntensity: 0.4,
      });
      if (bot.visual.gunArm.children[1] && (bot.visual.gunArm.children[1] as THREE.Mesh).isMesh) {
        (bot.visual.gunArm.children[1] as THREE.Mesh).material = gunMat;
      }
      if (bot.visual.gunArm.children[2] && (bot.visual.gunArm.children[2] as THREE.Mesh).isMesh) {
        (bot.visual.gunArm.children[2] as THREE.Mesh).material = gunMat;
      }
      // Attach bright muzzle flash bulb at gun tip (toggled briefly on fire)
      const flashMesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.11, 6, 5),
        new THREE.MeshBasicMaterial({ color: 0xffd27d, transparent: true, opacity: 0.95 })
      );
      flashMesh.position.set(-0.04, 0.01, -0.84);
      flashMesh.visible = false;
      bot.visual.gunArm.add(flashMesh);
      bot.muzzleFlashMesh = flashMesh;
    }

    standing.userData.isGltfCharacter = true;
    bot.visual.root.add(standing);
    bot.visual.gltfAttached = true;
  }

  private applyGltfCharactersToAll(): void {
    for (const car of this.cars) {
      this.attachGltfCharactersToCar(car);
    }
    for (const civ of this.civilians) {
      this.attachGltfCharacterToCivilian(civ);
    }
    for (const bot of this.bots) {
      this.attachGltfCharacterToBot(bot);
    }
  }

  private attachGltfToCar(car: CarState, index: number): void {
    if (car.visual.gltfRoot) return;
    const key = getCarGltfKeyForVehicle(car.kind, index);
    const cloned = cloneCarGltf(key);
    if (!cloned) return;

    const { bodyTilt, cockpitGroup, driverGroup, passengerGroup, wheels } = car.visual;
    const isCop = car.kind === 'cop_cruiser';
    const isVip = car.kind === 'vip_suv';
    const cabin = cloned.cabin;

    // Hide ONLY procedural exterior shell & hitboxes-only swaps — KEEP driverGroup & passengerGroup VISIBLE inside the real transparent windows!
    for (const child of bodyTilt.children) {
      if (
        child === cockpitGroup ||
        child === driverGroup ||
        child === passengerGroup ||
        child === car.visual.driverHeadHitbox ||
        child === car.visual.driverBodyHitbox ||
        child === car.visual.passengerHeadHitbox ||
        child === car.visual.passengerBodyHitbox
      ) {
        continue;
      }
      child.visible = false;
    }

    // Align driver & passenger cleanly inside the GLB greenhouse so heads sit beneath the roof and show clearly through the windows
    const baseDrvY = isVip ? 0.72 : 0.56;
    const baseDrvZ = isVip ? 0.18 : 0.28;
    const baseDrvX = -0.42;
    car.leanBaseX = cabin.drvX;
    car.leanBaseY = cabin.seatY;
    car.leanBaseZ = cabin.drvZ;
    car.leanGroupOffX = cabin.drvX - baseDrvX;
    car.leanGroupOffY = cabin.seatY - baseDrvY;
    car.leanGroupOffZ = cabin.drvZ - baseDrvZ;
    driverGroup.position.set(car.leanGroupOffX, car.leanGroupOffY, car.leanGroupOffZ);
    car.visual.driverHeadHitbox.position.set(cabin.drvX, cabin.seatY + 0.68, cabin.drvZ - 0.02);
    car.visual.driverBodyHitbox.position.set(cabin.drvX, cabin.seatY + 0.30, cabin.drvZ);
    if (isVip) {
      this.attachVipPassengerVisual(car, { paxX: cabin.paxX, paxZ: cabin.paxZ, seatY: cabin.seatY });
    }

    // Keep cockpitGroup at its factory origin so the smooth panoramic hood, A-pillars, mirrors, dash & camera align precisely
    cockpitGroup.position.set(0, 0, 0);

    // Hide procedural wheels (GLB includes detailed sculpted alloy/steelie wheels); keep invisible hitboxes for tire-pops!
    for (const w of wheels) {
      w.spin.visible = false;
    }

    const gltfRoot = new THREE.Group();
    gltfRoot.add(cloned.group);

    // Re-attach bright flashing LED emergency strobes + dynamic point lights directly above the GLB lightbar
    if (isCop || isVip) {
      const roofTopY = cloned.size.y;
      const barZ = isVip ? -0.18 : 0.08;
      if (car.visual.lightRedMat && car.visual.lightBlueMat) {
        const podGeo = new THREE.CapsuleGeometry(0.052, 0.34, 4, 8);
        const redPod = new THREE.Mesh(podGeo, car.visual.lightRedMat);
        redPod.rotation.z = Math.PI / 2;
        redPod.position.set(-0.27, roofTopY + 0.05, barZ);
        const bluePod = new THREE.Mesh(podGeo, car.visual.lightBlueMat);
        bluePod.rotation.z = Math.PI / 2;
        bluePod.position.set(0.27, roofTopY + 0.05, barZ);
        gltfRoot.add(redPod, bluePod);
      }
      if (car.visual.beaconRed) {
        car.visual.beaconRed.parent?.remove(car.visual.beaconRed);
        car.visual.beaconRed.position.set(-0.35, roofTopY + 0.42, barZ);
        gltfRoot.add(car.visual.beaconRed);
      }
      if (car.visual.beaconBlue) {
        car.visual.beaconBlue.parent?.remove(car.visual.beaconBlue);
        car.visual.beaconBlue.position.set(0.35, roofTopY + 0.42, barZ);
        gltfRoot.add(car.visual.beaconBlue);
      }
    }

    // Flush glowing brake lights at rear bumper matching the GLB silhouette
    const brakeY = isVip ? cloned.size.y * 0.56 : cloned.size.y * 0.58;
    const brakeZ = cloned.size.z * 0.492;
    const brakeX = cloned.size.x * 0.34;
    const brakeGeo = new THREE.BoxGeometry(0.32, 0.11, 0.05);
    [-brakeX, brakeX].forEach((bx) => {
      const strip = new THREE.Mesh(brakeGeo, car.visual.brakeLightMat);
      strip.position.set(bx, brakeY, brakeZ);
      gltfRoot.add(strip);
    });

    const isPlayerCockpit =
      this.playerInCarId === car.id && this.carCameraMode === 'cockpit' && this.playerAlive;
    // In first-person cockpit view, show the razor-clean panoramic cockpit enclosure (hood, A-pillars, mirrors, dash, wipers, tinted glass).
    // In chase view & on every other vehicle, show the full real 3D GLB model with see-through windows & visible people inside!
    gltfRoot.visible = !isPlayerCockpit;
    cockpitGroup.visible = isPlayerCockpit;
    if (cloned.glassMat) {
      cloned.glassMat.opacity = 0.08;
      car.visual.gltfGlassMat = cloned.glassMat;
    }
    car.visual.gltfCabin = {
      eyeX: cabin.eyeX,
      eyeY: cabin.eyeY,
      eyeZ: cabin.eyeZ,
      paxEyeX: cabin.paxEyeX,
      paxEyeY: cabin.paxEyeY,
      paxEyeZ: cabin.paxEyeZ,
      dashOffsetY: cabin.dashOffsetY,
      dashOffsetZ: cabin.dashOffsetZ,
    };
    bodyTilt.add(gltfRoot);
    car.visual.gltfRoot = gltfRoot;
    this.attachGltfCharactersToCar(car);
  }

  private attachGltfToCivilian(civ: CivilianState): void {
    if (civ.visual.gltfAttached) return;
    const key = getCarGltfKeyForCivilian(civ.kind, civ.variant);
    const cloned = cloneCarGltf(key);
    if (!cloned) return;

    civ.visual.gltfAttached = true;

    if (civ.kind === 'truck_ramp') {
      // Swap ONLY the front tractor cab so the rideable lowboy steel ramp trailer remains 100% identical!
      if (civ.visual.cabGroup) {
        civ.visual.cabGroup.visible = false;
      }
      // Hide front tractor procedural wheels (z < -2.0) because semi_tractor.glb brings its own sculpted wheels
      for (const w of civ.visual.wheels) {
        if (w.position.z < -2.0) w.visible = false;
      }
      civ.visual.body.add(cloned.group);
      return;
    }

    // Hide procedural body meshes & wheels (keep motorcycle riderGroup if present)
    const riderGroup = civ.visual.riderGroup;
    for (const child of civ.visual.body.children) {
      if (child === riderGroup) continue;
      child.visible = false;
    }
    civ.visual.body.add(cloned.group);

    if (civ.kind === 'motorcycle' && riderGroup) {
      riderGroup.position.set(0, -0.06, 0.08);
      riderGroup.visible = true;
    }

    // Resize hitbox to match the real GLB vehicle silhouette (e.g., box_truck vs sedan vs motorcycle)
    if (civ.kind === 'car') {
      const bw = cloned.size.x + 0.12;
      const bh = cloned.size.y;
      const bl = cloned.size.z + 0.12;
      civ.visual.bodyHitbox.geometry.dispose();
      civ.visual.bodyHitbox.geometry = new THREE.BoxGeometry(bw, bh, bl);
      civ.visual.bodyHitbox.position.set(0, bh * 0.5, 0);

      // Seat a visible real 3D civilian driver behind the wheel (procedural fallback shown until GLB loads)
      if (cloned.cabin.hasCabin) {
        civ.visual.civDriverSlot = {
          x: cloned.cabin.drvX,
          y: cloned.cabin.seatY,
          z: cloned.cabin.drvZ,
        };
        const shirts = [0x334155, 0x7c2d12, 0x1e40af, 0x3f6212, 0x6b21a8, 0x475569, 0x991b1b, 0x0f766e];
        const skins = [0xf1c27d, 0xe0ac69, 0xc68642, 0x8d5524, 0xffdbac];
        const hairs = [0x1c1917, 0x3f2a1d, 0x713f12, 0x52525b, 0x27272a];
        const civDriver = buildSculptedSeatedDriver(
          cloned.cabin.drvX,
          cloned.cabin.seatY,
          cloned.cabin.drvZ,
          false,
          false,
          {
            shirt: shirts[civ.variant % shirts.length],
            skin: skins[civ.variant % skins.length],
            hair: hairs[(civ.variant * 2) % hairs.length],
          }
        );
        civ.visual.civDriverFallback = civDriver;
        civ.visual.body.add(civDriver);
        this.attachGltfCharacterToCivilian(civ);
      }
    }
  }

  private spawnAllBoulders(): void {
    this.boulders.forEach((b) => this.scene.remove(b.mesh));
    this.boulders = [];

    if (!this.boulderGeo) {
      const geo = new THREE.SphereGeometry(1, 14, 10);
      const pos = geo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i);
        const vy = pos.getY(i);
        const vz = pos.getZ(i);
        const disp =
          0.84 +
          0.14 * Math.sin(vx * 3.4 + vy * 2.1) +
          0.11 * Math.cos(vz * 3.9 - vx * 2.6) +
          0.07 * Math.sin((vx + vz) * 5.6);
        pos.setXYZ(i, vx * disp, vy * disp, vz * disp);
      }
      geo.computeVertexNormals();
      this.boulderGeo = geo;
    }
    if (!this.boulderMat) {
      this.boulderMat = new THREE.MeshStandardMaterial({
        map: this.textures.concreteWall,
        color: 0x8a857c,
        roughness: 0.94,
        metalness: 0.05,
      });
    }

    for (const bs of this.mapData.boulderSpawns) {
      const sp = this.mapData.sampleAtS(bs.s);
      const startLat = bs.side * 40.0;
      const mesh = new THREE.Mesh(this.boulderGeo, this.boulderMat);
      mesh.scale.setScalar(bs.radius);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      const sx = sp.x + sp.nx * startLat;
      const sz = sp.z + sp.nz * startLat;
      const chuteT = THREE.MathUtils.clamp((Math.abs(startLat) - 10.6) / (42.0 - 10.6), 0, 1);
      const sy = sp.y + chuteT * 22.0 + bs.radius * 0.88;
      mesh.position.set(sx, sy, sz);
      mesh.visible = true;
      this.scene.add(mesh);

      this.boulders.push({
        id: bs.id,
        s: bs.s,
        side: bs.side,
        radius: bs.radius,
        rollSpeed: bs.rollSpeed,
        lat: startLat,
        x: sx,
        y: sy,
        z: sz,
        vy: 0,
        nx: sp.nx,
        nz: sp.nz,
        tx: sp.tx,
        tz: sp.tz,
        roadY: sp.y,
        active: false,
        done: false,
        mesh,
      });
    }
  }

  private spawnAllBots(): void {
    this.bots.forEach((b) => this.scene.remove(b.visual.root));
    this.bots = [];

    const addBot = (
      id: string,
      name: string,
      team: Team,
      carId: string,
      isVip: boolean,
      weapon: WeaponId,
      asPassenger = false
    ) => {
      const car = this.cars.find((c) => c.id === carId);
      if (!car) return;
      const visual = createBotModel(team, this.textures.contactShadow, id, isVip);
      visual.root.position.set(car.x, 0, car.z);
      visual.root.visible = false; // starts inside car!
      this.scene.add(visual.root);

      if (asPassenger) {
        car.passenger = id;
      } else {
        car.driver = id;
      }
      const maxHp = isVip ? 230 : 135;
      this.bots.push({
        id,
        name,
        team,
        isVip,
        visual,
        x: car.x,
        z: car.z,
        yaw: car.yaw,
        hp: maxHp,
        maxHp,
        armor: isVip ? 55 : 40,
        alive: true,
        weapon,
        fireCooldown: 0.35 + Math.random() * 0.45,
        waypointId: 0,
        walkPhase: 0,
        lastFiringTime: -10,
        inCarId: car.id,
        originCarId: car.id,
        dismountCooldown: isVip ? 0 : 7.0 + Math.random() * 7.5,
        strafeDir: Math.random() > 0.5 ? 1 : -1,
        strafeTimer: 1.0 + Math.random() * 1.4,
        onFootTime: 0,
        trackS: car.trackS,
        hitFlash: 0,
        aiMode: 'drive',
        aiDecisionTimer: 0.4 + Math.random() * 1.1,
        coverCarId: null,
        coverSide: Math.random() > 0.5 ? 1 : -1,
        desiredDist: weapon === 'shotgun' ? 16 : weapon === 'rifle' ? 38 : 26,
        isCrouching: false,
        burstLeft: 2 + Math.floor(Math.random() * 3),
        burstPause: 0,
        muzzleFlashMesh: null,
        muzzleFlashTimer: 0,
      });
    };

    // VIP ALWAYS RIDES AS A PASSENGER WHILE A UNIFORMED COP CHAUFFEUR DRIVES THE ARMORED SUV!
    addBot('vip_driver', 'Miller', 'cops', 'vip_suv', false, 'smg', false);
    if (this.playerRole !== 'vip') {
      addBot('vip_bot', 'VIP', 'cops', 'vip_suv', true, 'pistol', true);
    }
    addBot('cop_bot_1', 'Vance', 'cops', 'cop_escort_1', false, 'smg', false);
    if (this.playerRole !== 'cops') {
      addBot('cop_bot_2', 'Mercer', 'cops', 'cop_escort_2', false, 'rifle', false);
    }
    addBot('cop_bot_3', 'Hayes', 'cops', 'cop_escort_3', false, 'smg', false);

    if (this.playerRole !== 'robbers') {
      addBot('rob_bot_1', 'Vega', 'robbers', 'robber_car_1', false, 'smg', false);
    }
    addBot('rob_bot_2', 'Dante', 'robbers', 'robber_car_2', false, 'rifle', false);
    addBot('rob_bot_3', 'Kira', 'robbers', 'robber_car_3', false, 'smg', false);
    this.bots.forEach((b) => this.attachGltfCharacterToBot(b));
    this.cars.forEach((c) => this.attachGltfCharactersToCar(c));
  }

  private startRound(): void {
    this.mode = 'playing';
    this.roundTimeLeft = ROUND_DURATION;
    this.freezeTimeLeft = FREEZE_DURATION;
    this.lastCountdownSec = 4;
    this.countdownGoFlash = 0;
    this.launchBoostApplied = false;
    this.roundWinner = null;
    this.roundReason = '';
    this.extractProgress = 0;
    this.heliLiftoff = false;
    this.heliLiftY = this.mapData.heliPos.y + 22;
    this.heliOrbitPhase = 0;
    const endSp = this.mapData.sampleAtS(this.mapData.totalLength - 4);
    this.mapData.helicopter.root.position.set(this.mapData.heliPos.x, this.heliLiftY, this.mapData.heliPos.z);
    this.mapData.helicopter.root.rotation.set(0, endSp.yaw + Math.PI * 0.25, 0);

    this.playerAlive = true;
    this.playerMaxHp = this.playerRole === 'vip' ? 220 : 120;
    this.playerHp = this.playerMaxHp;
    this.playerVy = 0;
    this.playerGrounded = true;
    this.reloading = false;
    this.reloadTimer = 0;
    this.damageFlash = 0;
    this.hitMarker = 'none';
    this.hitDamage = 0;
    this.hitDetail = '';
    this.hitTargetHpPct = null;
    this.damagePopups.forEach((p) => p.el.remove());
    this.damagePopups = [];
    this.tirePopAlert = '';
    this.tirePopAlertTimer = 0;
    this.ads = false;
    this.mouseDown = false;
    this.viewmodelGroup.visible = true;
    this.carCameraMode = 'cockpit';

    (Object.keys(WEAPONS) as WeaponId[]).forEach((wid) => {
      this.magAmmo[wid] = WEAPONS[wid].magSize;
      this.reserveAmmo[wid] = WEAPONS[wid].reserveMax;
    });

    this.forkHintShown.clear();
    this.spilledOilTraps.clear();
    for (const trap of this.mapData.oilTraps) {
      trap.drumsGroup.rotation.set(0, trap.yaw, 0);
      trap.drumsGroup.position.set(trap.drumX, trap.drumY, trap.drumZ);
      trap.slickMesh.visible = false;
    }
    this.spawnAllCars();
    this.spawnAllCivilians();
    this.spawnAllBoulders();
    this.spawnAllBots();

    // Place PLAYER directly inside their role's vehicle at round start!
    const playerCarId =
      this.playerRole === 'vip'
        ? 'vip_suv'
        : this.playerRole === 'cops'
          ? 'cop_escort_2'
          : 'robber_car_1';

    const playerCar = this.cars.find((c) => c.id === playerCarId)!;
    // VIP rides rear passenger seat while Officer Miller drives; Cops & Robbers drive their own cars!
    if (this.playerRole === 'vip') {
      playerCar.passenger = 'player';
    } else {
      playerCar.driver = 'player';
    }
    this.playerInCarId = playerCar.id;
    this.playerX = playerCar.x;
    this.playerY = playerCar.y;
    this.playerZ = playerCar.z;
    this.playerTrackS = playerCar.trackS;
    this.playerYaw = playerCar.yaw;
    this.playerPitch = 0;

    // VIP rear passenger starts facing out the rear window toward pursuing robbers; drivers start facing forward!
    this.driveAimOffset = this.playerRole === 'vip' ? Math.PI : 0;

    this.refreshTeamMarkers();
    this.equipWeapon(this.playerPrimary || 'smg');
    this.sound.playRoundCue(true);

    const km = (this.mapData.totalLength / 1000).toFixed(1);
    if (this.playerRole === 'vip') {
      this.showNote(`Riding shotgun in the VIP SUV — Officer Miller drives! Defend out the windows (${km} km)`);
    } else if (this.playerRole === 'cops') {
      this.showNote('Block & defend the VIP SUV! Robbers are chasing ~220m behind');
    } else {
      this.showNote('Weave traffic & break past the escort cops! Shoot the VIP passenger or driver');
    }
  }

  private equipWeapon(id: WeaponId): void {
    this.activeWeapon = id;
    this.reloading = false;
    this.reloadTimer = 0;
    if (this.currentViewmodel) {
      this.viewmodelGroup.remove(this.currentViewmodel.group);
    }
    this.currentViewmodel = createWeaponViewmodel(id, this.playerTeam);
    this.viewmodelGroup.add(this.currentViewmodel.group);
    this.currentViewmodel.group.updateMatrixWorld(true);
    this.muzzleSprite.position
      .copy(this.currentViewmodel.muzzle.position)
      .add(this.currentViewmodel.restPos);
  }

  private startReload(): void {
    const def = WEAPONS[this.activeWeapon];
    if (this.magAmmo[this.activeWeapon] >= def.magSize) return;
    if (this.reserveAmmo[this.activeWeapon] <= 0) return;
    this.reloading = true;
    this.reloadTimer = def.reloadTime;
    this.sound.playReload();
  }

  private toggleCarEnterExit(): void {
    if (this.playerInCarId) {
      const car = this.cars.find((c) => c.id === this.playerInCarId);
      if (car) {
        if (car.passenger === 'player') car.passenger = null;
        else if (car.driver === 'player') car.driver = null;
        if (car.visual.gltfRoot) {
          car.visual.gltfRoot.visible = true;
          car.visual.exteriorRoof.visible = false;
          car.visual.cockpitGroup.visible = false;
        } else {
          car.visual.exteriorRoof.visible = true;
        }
        const sideX = -Math.cos(car.yaw) * 2.4;
        const sideZ = Math.sin(car.yaw) * 2.4;
        let exitX = car.x + sideX;
        let exitZ = car.z + sideZ;
        const check = this.mapData.findClosestTrackPoint(exitX, exitZ, car.trackS);
        if (Math.abs(check.lateral) > check.clampSideLimit - 1.0) {
          exitX = car.x - sideX;
          exitZ = car.z - sideZ;
        }
        this.playerX = exitX;
        this.playerZ = exitZ;
        this.playerTrackS = car.trackS;
        this.playerY = check.roadY;
        this.playerYaw = car.yaw + this.driveAimOffset;
        this.driveAimOffset = 0;
      }
      this.playerInCarId = null;
      this.viewmodelGroup.visible = true;
      this.refreshTeamMarkers();
      this.sound.playCarDoor();
      this.sound.updateCarAudio(false, 0, false, false);
      this.emitHud();
      return;
    }

    let best: CarState | null = null;
    let bestDist = 4.9;
    for (const c of this.cars) {
      if (c.destroyed) continue;
      const dist = Math.hypot(c.x - this.playerX, c.z - this.playerZ);
      if (dist < bestDist) {
        bestDist = dist;
        best = c;
      }
    }
    if (best) {
      if (best.kind === 'vip_suv' && this.playerRole === 'vip' && best.driver && !best.passenger) {
        best.passenger = 'player';
        this.playerInCarId = best.id;
        this.driveAimOffset = Math.PI;
        this.refreshTeamMarkers();
        this.sound.playCarDoor();
        this.showNote('Back in VIP passenger seat · Officer Miller is driving');
        this.emitHud();
        return;
      }
      if (best.driver && best.driver !== 'player') {
        const oldBot = this.bots.find((b) => b.id === best!.driver);
        if (oldBot) {
          oldBot.inCarId = null;
          oldBot.visual.root.visible = oldBot.alive;
          oldBot.x = best.x + 2.4;
          oldBot.z = best.z;
        }
      }
      best.driver = 'player';
      this.playerInCarId = best.id;
      this.driveAimOffset = 0;
      this.refreshTeamMarkers();
      this.sound.playCarDoor();
      this.showNote(`Driving ${best.name} · Q flips rear view · C camera`);
      this.emitHud();
    }
  }

  private triggerHeliExtraction(): void {
    if (this.mode !== 'playing') return;
    this.heliLiftoff = true;
    if (this.playerRole === 'vip') this.escapes += 1;
    this.finishRound('cops', 'VIP extracted aboard the rescue helicopter!');
  }

  private tick = () => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(rawDt, 0.05);

    this.update(dt, now * 0.001);
    // Keep sky dome locked around the camera so far plane never slices a hole into the sky!
    this.skyMesh.position.copy(this.camera.position);
    this.renderer.autoClear = false;
    this.renderer.clear();
    if (this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
    this.renderer.clearDepth();
    if (this.viewmodelGroup.visible && (!this.playerInCarId || this.carCameraMode === 'cockpit')) {
      this.renderer.render(this.viewmodelScene, this.viewmodelCamera);
    }
    this.renderer.autoClear = true;
    this.updateScreenMarkers();

    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.05) {
      this.hudEmitTimer = 0;
      this.emitHud();
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || !gl.fenceSync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private update(dt: number, elapsed: number): void {
    // Animate shimmering river water ripples
    this.textures.waterBump.offset.x += dt * 0.05;
    this.textures.waterBump.offset.y += dt * 0.018;

    // Always spin helicopter rotors & animate cop strobes
    this.mapData.helicopter.mainRotor.rotation.y += dt * (this.heliLiftoff ? 28 : 16);
    this.mapData.helicopter.tailRotor.rotation.x += dt * 26;
    this.mapData.helicopter.beaconMat.emissiveIntensity = 1.6 + Math.sin(elapsed * 8) * 1.1;
    this.mapData.extractRingMat.opacity = 0.42 + Math.sin(elapsed * 4.5) * 0.22;

    if (this.heliLiftoff) {
      this.heliLiftY += dt * 11.5;
      const hYaw = this.mapData.helicopter.root.rotation.y;
      this.mapData.helicopter.root.position.y = this.heliLiftY;
      this.mapData.helicopter.root.position.x -= Math.sin(hYaw) * dt * 10;
      this.mapData.helicopter.root.position.z -= Math.cos(hYaw) * dt * 10;
      this.mapData.helicopter.root.rotation.x = -0.16;
    } else {
      // Rescue helicopter circles slowly above Pine Ridge Lodge so players see it on approach!
      this.heliOrbitPhase += dt * 0.42;
      const orbitR = 26;
      const hx = this.mapData.heliPos.x + Math.cos(this.heliOrbitPhase) * orbitR;
      const hz = this.mapData.heliPos.z + Math.sin(this.heliOrbitPhase) * orbitR;
      this.mapData.helicopter.root.position.set(
        hx,
        this.mapData.heliPos.y + 19 + Math.sin(elapsed * 1.4) * 1.2,
        hz
      );
      this.mapData.helicopter.root.rotation.y = -this.heliOrbitPhase + Math.PI;
      this.mapData.helicopter.root.rotation.x = -0.06;
      this.mapData.helicopter.root.rotation.z = 0.08;
    }

    this.updateDrawbridges(dt, elapsed);
    this.updateCarVisualEffects(elapsed);
    this.updateFX(dt);

    if (this.statusNoteTimer > 0) {
      this.statusNoteTimer -= dt;
      if (this.statusNoteTimer <= 0) this.statusNote = '';
    }
    if (this.hitMarkerTimer > 0) {
      this.hitMarkerTimer -= dt;
      if (this.hitMarkerTimer <= 0) {
        this.hitMarker = 'none';
        this.hitDamage = 0;
        this.hitDetail = '';
        this.hitTargetHpPct = null;
      }
    }
    if (this.damagePopups.length > 0) {
      const layer = this.markerLayer;
      const w = layer?.clientWidth || window.innerWidth;
      const h = layer?.clientHeight || window.innerHeight;
      for (let i = this.damagePopups.length - 1; i >= 0; i--) {
        const dp = this.damagePopups[i];
        dp.life -= dt;
        dp.y += dt * 2.1;
        if (dp.life <= 0) {
          dp.el.remove();
          this.damagePopups.splice(i, 1);
          continue;
        }
        this._proj.set(dp.x, dp.y, dp.z).project(this.camera);
        if (this._proj.z > 1 || this._proj.z < -1) {
          dp.el.style.display = 'none';
          continue;
        }
        const sx = (this._proj.x * 0.5 + 0.5) * w;
        const sy = (-this._proj.y * 0.5 + 0.5) * h;
        dp.el.style.display = 'block';
        dp.el.style.opacity = String(THREE.MathUtils.clamp((dp.life / dp.maxLife) * 1.4, 0, 1));
        dp.el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -50%)`;
      }
    }
    if (this.tirePopAlertTimer > 0) {
      this.tirePopAlertTimer -= dt;
      if (this.tirePopAlertTimer <= 0) this.tirePopAlert = '';
    }
    if (this.damageFlash > 0) this.damageFlash = Math.max(0, this.damageFlash - dt * 1.9);
    if (this.muzzleFlashTimer > 0) {
      this.muzzleFlashTimer -= dt;
      if (this.muzzleFlashTimer <= 0) {
        this.muzzleSprite.visible = false;
        this.muzzleLight.intensity = 0;
      }
    }

    if (this.mode === 'menu' || this.mode === 'match_end') {
      // Sweeping camera orbiting behind the convoy along the curving boulevard!
      this.menuClock += dt * 0.22;
      const backSp = this.mapData.sampleAtS(VIP_START_S - 44);
      const lookSp = this.mapData.sampleAtS(VIP_START_S + 28);
      const sway = Math.sin(this.menuClock) * 20;
      const surge = Math.cos(this.menuClock * 0.7) * 14;
      this.camera.position.set(
        backSp.x + backSp.nx * sway - backSp.tx * surge,
        backSp.y + 13.5,
        backSp.z + backSp.nz * sway - backSp.tz * surge
      );
      this.camera.lookAt(lookSp.x, lookSp.y + 2.2, lookSp.z);
      this.viewmodelGroup.visible = false;
      this.sound.updateCarAudio(false, 0, false, false);
      return;
    }

    if (this.paused || this.buyOpen) {
      this.sound.updateCarAudio(false, 0, false, false);
      return;
    }

    if (this.mode === 'round_end') {
      this.roundEndTimer -= dt;
      if (this.heliLiftoff) {
        const endSp = this.mapData.sampleAtS(this.mapData.totalLength - 4);
        this.camera.position.set(
          this.mapData.heliPos.x - endSp.tx * 34 + endSp.nx * 20,
          12.5,
          this.mapData.heliPos.z - endSp.tz * 34 + endSp.nz * 20
        );
        this.camera.lookAt(this.mapData.helicopter.root.position);
        this.viewmodelGroup.visible = false;
      } else {
        this.updateCamera(dt);
      }

      if (this.roundEndTimer <= 0) {
        if (this.copScore >= WIN_ROUNDS || this.robberScore >= WIN_ROUNDS) {
          this.matchWinner = this.copScore >= WIN_ROUNDS ? 'cops' : 'robbers';
          this.mode = 'match_end';
          if (document.pointerLockElement) document.exitPointerLock();
          const stats = loadCareerStats();
          stats.matches += 1;
          if (this.matchWinner === this.playerTeam) stats.wins += 1;
          stats.kills += this.kills;
          stats.roadkills += this.roadkills;
          stats.escapes += this.escapes;
          stats.bestCash = Math.max(stats.bestCash, this.playerCash);
          saveCareerStats(stats);
          this.emitHud();
        } else {
          this.round += 1;
          this.startRound();
        }
      }
      return;
    }

    // Playing state
    if (this.countdownGoFlash > 0) {
      this.countdownGoFlash = Math.max(0, this.countdownGoFlash - dt);
    }
    if (this.freezeTimeLeft > 0) {
      this.freezeTimeLeft = Math.max(0, this.freezeTimeLeft - dt);
      const sec = Math.min(3, Math.ceil(this.freezeTimeLeft));
      if (this.freezeTimeLeft > 0 && sec >= 1 && sec < this.lastCountdownSec) {
        this.lastCountdownSec = sec;
        this.sound.playCountdownBeep(false);
      }
      if (this.freezeTimeLeft <= 0 && !this.launchBoostApplied) {
        this.launchBoostApplied = true;
        this.countdownGoFlash = 0.95;
        this.sound.playCountdownBeep(true);
        // Rolling action-movie start along each car's tangent heading!
        for (const c of this.cars) {
          if (c.driver) {
            const launch = 16.0;
            c.speed = launch;
            c.vx = -Math.sin(c.yaw) * launch;
            c.vz = -Math.cos(c.yaw) * launch;
          }
        }
        this.showNote('GO! Move out!');
      }
    } else {
      this.roundTimeLeft = Math.max(0, this.roundTimeLeft - dt);
      if (this.roundTimeLeft <= 0) {
        this.finishRound('robbers', 'Time expired before helicopter extraction');
        return;
      }
    }

    this.updatePlayer(dt);
    this.updateCarsPhysics(dt);
    this.updateCivilians(dt);
    this.updateBoulders(dt);
    this.updateForkPickups(dt, elapsed);
    this.updateBots(dt);
    this.updateExtractionObjective(dt);
    this.updateCamera(dt);
    this.updateWeaponLogic(dt);

    // Keep directional sun shadow frustum centered around player along the 2.2 km route
    if (!this.isSoftwareGl) {
      this.sun.position.set(this.playerX + 82, 74, this.playerZ + 118);
      this.sun.target.position.set(this.playerX, 0, this.playerZ);
    }

    // Check VIP survival
    const vipPos = this.getVipState();
    if (!vipPos.alive) {
      this.finishRound('robbers', 'The VIP was eliminated!');
    }
  }

  private getVipState(): {
    alive: boolean;
    x: number;
    z: number;
    hp: number;
    maxHp: number;
    inCarId: string | null;
  } {
    if (this.playerRole === 'vip') {
      return {
        alive: this.playerAlive,
        x: this.playerX,
        z: this.playerZ,
        hp: this.playerHp,
        maxHp: this.playerMaxHp,
        inCarId: this.playerInCarId,
      };
    }
    const bot = this.bots.find((b) => b.isVip);
    if (!bot) {
      return { alive: false, x: 0, z: 0, hp: 0, maxHp: 160, inCarId: null };
    }
    return {
      alive: bot.alive,
      x: bot.x,
      z: bot.z,
      hp: bot.hp,
      maxHp: bot.maxHp,
      inCarId: bot.inCarId,
    };
  }

  private getVipBot(): BotState | undefined {
    return this.bots.find((b) => b.isVip && b.alive);
  }

  private getActiveVipCar(): CarState | undefined {
    if (this.playerRole === 'vip') {
      if (!this.playerAlive || !this.playerInCarId) return undefined;
      return this.cars.find((c) => c.id === this.playerInCarId && !c.destroyed);
    }
    const vipBot = this.getVipBot();
    if (vipBot) {
      if (!vipBot.inCarId) return undefined;
      return this.cars.find((c) => c.id === vipBot.inCarId && !c.destroyed);
    }
    const orig = this.cars.find((c) => c.kind === 'vip_suv' && !c.destroyed);
    return orig;
  }

  private updateExtractionObjective(dt: number): void {
    const vip = this.getVipState();
    if (!vip.alive) return;
    const dist = Math.hypot(vip.x - this.mapData.heliPos.x, vip.z - this.mapData.heliPos.z);

    if (dist < 18) {
      // Charge extraction ring automatically while VIP is on the helipad!
      const rate = vip.inCarId ? 0.34 : 0.65;
      this.extractProgress = Math.min(1, this.extractProgress + dt * rate);
      if (this.extractProgress >= 1) {
        this.triggerHeliExtraction();
      }
    } else {
      this.extractProgress = Math.max(0, this.extractProgress - dt * 0.45);
    }
  }

  private finishRound(winner: Team, reason: string): void {
    if (this.mode !== 'playing') return;
    this.mode = 'round_end';
    this.roundWinner = winner;
    this.roundReason = reason;
    this.roundEndTimer = this.heliLiftoff ? 4.2 : 3.2;
    if (winner === 'cops') this.copScore += 1;
    else this.robberScore += 1;
    const won = winner === this.playerTeam;
    this.playerCash += won ? 2200 : 1500;
    this.sound.playRoundCue(won);
    this.sound.updateCarAudio(false, 0, false, false);
    this.emitHud();
  }

  private updatePlayer(dt: number): void {
    if (!this.playerAlive) {
      this.sound.updateCarAudio(false, 0, false, false);
      return;
    }

    if (this.playerInCarId) {
      const car = this.cars.find((c) => c.id === this.playerInCarId);
      if (car && !car.destroyed) {
        this.playerX = car.x;
        this.playerZ = car.z;
        this.playerY = car.y;
        this.playerTrackS = car.trackS;
        this.sound.updateCarAudio(
          true,
          car.speed / 30,
          car.drifting && !car.airborne,
          car.sirenOn && (car.kind === 'cop_cruiser' || car.kind === 'vip_suv')
        );
        return;
      } else {
        this.playerInCarId = null;
      }
    }

    this.sound.updateCarAudio(false, 0, false, false);
    if (this.freezeTimeLeft > 0) return;

    let forward = 0;
    let strafe = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) forward += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) forward -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) strafe += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) strafe -= 1;

    const moving = forward !== 0 || strafe !== 0;
    const sprinting = (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) && !this.ads;
    const speed = (sprinting ? 10.6 : 7.4) * (this.ads ? 0.65 : 1);

    if (moving) {
      const len = Math.hypot(forward, strafe);
      forward /= len;
      strafe /= len;
      const sinY = Math.sin(this.playerYaw);
      const cosY = Math.cos(this.playerYaw);
      const dx = (-sinY * forward + cosY * strafe) * speed * dt;
      const dz = (-cosY * forward - sinY * strafe) * speed * dt;
      const nextX = this.playerX + dx;
      const nextZ = this.playerZ + dz;
      const info = this.mapData.findClosestTrackPoint(nextX, nextZ, this.playerTrackS);
      const localLat =
        (nextX - info.clampCenterX) * info.clampNx + (nextZ - info.clampCenterZ) * info.clampNz;
      const minLatP = info.clampMinLat + 0.9;
      const maxLatP = info.clampMaxLat - 0.9;
      if (localLat < minLatP || localLat > maxLatP) {
        const clampedLat = THREE.MathUtils.clamp(localLat, minLatP, maxLatP);
        this.playerX = info.clampCenterX + info.clampNx * clampedLat;
        this.playerZ = info.clampCenterZ + info.clampNz * clampedLat;
      } else {
        this.playerX = nextX;
        this.playerZ = nextZ;
      }
      this.playerTrackS = info.sample.s;
      if (this.playerGrounded) this.playerY = info.roadY;
      this.walkBobPhase += dt * (sprinting ? 12.5 : 9.0);
    }

    // Solid on-foot collision push-out against active cars, civilian traffic/trucks/bikes & roadwork barriers!
    const pushOutFromOBB = (ox: number, oz: number, oyaw: number, hw: number, hl: number, pad = 0.58) => {
      const dx = this.playerX - ox;
      const dz = this.playerZ - oz;
      const fx = -Math.sin(oyaw);
      const fz = -Math.cos(oyaw);
      const rx = Math.cos(oyaw);
      const rz = -Math.sin(oyaw);
      const localF = dx * fx + dz * fz;
      const localR = dx * rx + dz * rz;
      const penL = hl + pad - Math.abs(localF);
      const penW = hw + pad - Math.abs(localR);
      if (penL > 0 && penW > 0) {
        if (penW < penL) {
          const sgn = localR >= 0 ? 1 : -1;
          this.playerX += rx * sgn * penW;
          this.playerZ += rz * sgn * penW;
        } else {
          const sgn = localF >= 0 ? 1 : -1;
          this.playerX += fx * sgn * penL;
          this.playerZ += fz * sgn * penL;
        }
      }
    };

    for (const c of this.cars) {
      if (c.destroyed || Math.abs(this.playerY - c.y) > 2.4) continue;
      const hw = c.kind === 'vip_suv' ? 1.24 : 1.1;
      const hl = c.kind === 'vip_suv' ? 2.7 : 2.45;
      pushOutFromOBB(c.x, c.z, c.yaw, hw, hl, 0.58);
    }
    for (const civ of this.civilians) {
      if (civ.destroyed || Math.abs(this.playerY - civ.y) > 2.8) continue;
      const hw = civ.kind === 'truck_ramp' ? 1.42 : civ.kind === 'motorcycle' ? 0.52 : 1.04;
      const hl = civ.kind === 'truck_ramp' ? 7.2 : civ.kind === 'motorcycle' ? 1.15 : 2.35;
      pushOutFromOBB(civ.x, civ.z, civ.yaw, hw, hl, 0.56);
    }
    for (const obs of this.mapData.obstacles) {
      if (Math.abs(this.playerY - obs.y) > 2.2) continue;
      pushOutFromOBB(obs.x, obs.z, obs.yaw, obs.halfW, obs.halfL, 0.56);
    }
    for (const b of this.boulders) {
      if (b.done || !b.active || Math.abs(this.playerY - b.y) > b.radius + 1.4) continue;
      const dx = this.playerX - b.x;
      const dz = this.playerZ - b.z;
      const d = Math.hypot(dx, dz);
      const minD = b.radius + 0.58;
      if (d < minD && d > 0.001) {
        this.playerX += (dx / d) * (minD - d);
        this.playerZ += (dz / d) * (minD - d);
      }
    }

    const groundInfo = this.mapData.findClosestTrackPoint(this.playerX, this.playerZ, this.playerTrackS);
    if (this.keys.has('Space') && this.playerGrounded) {
      this.playerVy = 7.2;
      this.playerGrounded = false;
    }
    if (!this.playerGrounded) {
      this.playerVy -= 20 * dt;
      this.playerY += this.playerVy * dt;
      if (this.playerY <= groundInfo.roadY) {
        this.playerY = groundInfo.roadY;
        this.playerVy = 0;
        this.playerGrounded = true;
      }
    }
  }

  private updateCarsPhysics(dt: number): void {
    const canMove = this.freezeTimeLeft <= 0;
    const vipCar = this.getActiveVipCar();
    const vipBot = this.getVipBot();
    const vipOnFoot = Boolean(vipBot && !vipBot.inCarId);
    const vipTargetX = vipCar ? vipCar.x : vipBot ? vipBot.x : this.playerRole === 'vip' && this.playerAlive ? this.playerX : 0;
    const vipTargetZ = vipCar ? vipCar.z : vipBot ? vipBot.z : this.playerRole === 'vip' && this.playerAlive ? this.playerZ : 0;
    const vipTrackS = vipCar
      ? vipCar.trackS
      : vipBot
        ? vipBot.trackS
        : this.playerRole === 'vip' && this.playerAlive
          ? this.playerTrackS
          : 0;

    // Pick the best healthy drivable cop car to rescue the VIP when the VIP is on foot!
    let rescueCarId: string | null = null;
    if (vipOnFoot && vipBot) {
      let bestScore = Infinity;
      for (const c of this.cars) {
        if (c.team !== 'cops' || c.destroyed || c.driver === 'player') continue;
        if (!c.driver || c.passenger) continue;
        const popped = c.poppedTires.filter(Boolean).length;
        if (c.hp <= 85 || popped >= 3) continue;
        const d = Math.hypot(c.x - vipBot.x, c.z - vipBot.z);
        if (d < bestScore) {
          bestScore = d;
          rescueCarId = c.id;
        }
      }
    }

    for (const car of this.cars) {
      if (car.destroyed) {
        car.speed = 0;
        car.vx = 0;
        car.vz = 0;
        car.drifting = false;
        continue;
      }
      car.aiManeuverTimer = Math.max(0, car.aiManeuverTimer - dt);
      car.ramCooldown = Math.max(0, car.ramCooldown - dt);

      let throttle = 0;
      let steer = 0;
      let handbrake = false;

      if (canMove && car.driver === 'player') {
        if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) throttle += 1;
        if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) throttle -= 1;
        if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) steer += 1;
        if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) steer -= 1;
        handbrake = this.keys.has('Space');
      } else if (canMove && car.driver) {
        const bot = this.bots.find((b) => b.id === car.driver && b.alive);
        if (bot) {
          let tx = car.x;
          let tz = car.z;
          let targetThrottle = 0.78;
          const hasVipTarget = Boolean(vipCar || vipOnFoot || (this.playerRole === 'vip' && this.playerAlive));
          const isCarryingVip = Boolean(
            (vipBot && vipBot.inCarId === car.id) ||
              (this.playerRole === 'vip' && this.playerInCarId === car.id) ||
              car.kind === 'vip_suv'
          );

          // Track stuck state so AI cars reverse & steer out instead of parking nose-first into rails/cars
          if (Math.abs(car.speed) < 2.6 && car.id !== rescueCarId) {
            car.stuckTimer += dt;
          } else {
            car.stuckTimer = Math.max(0, car.stuckTimer - dt * 2.0);
          }

          if (car.team === 'robbers' && hasVipTarget) {
            // ROBBER PURSUIT AI: hunter allies actively PIT-ram & fishtail escort cops while flankers pressure the VIP!
            const distToVip = Math.hypot(vipTargetX - car.x, vipTargetZ - car.z);
            const behindGap = vipTrackS - car.trackS;
            const preferredSide = bot.id === 'rob_bot_1' ? -1 : bot.id === 'rob_bot_2' ? 1 : car.id.endsWith('3') ? -1 : 1;

            // Find closest threatening escort cop cruiser so robber allies actively help clear cops!
            let nearestEscort: CarState | null = null;
            let nearestEscortDist = 72;
            if (bot.id === 'rob_bot_2' || bot.id === 'rob_bot_3') {
              for (const c of this.cars) {
                if (c.team !== 'cops' || c.destroyed || c.kind === 'vip_suv' || (vipCar && c.id === vipCar.id)) continue;
                if (!c.driver && !c.passenger) continue;
                const d = Math.hypot(c.x - car.x, c.z - car.z);
                if (d < nearestEscortDist) {
                  nearestEscortDist = d;
                  nearestEscort = c;
                }
              }
            }

            if (car.aiManeuverTimer <= 0) {
              if (nearestEscort && bot.id === 'rob_bot_2' && car.ramCooldown <= 0 && nearestEscortDist < 42) {
                car.aiManeuver = 'ram';
                car.aiManeuverTimer = 1.9;
                car.ramCooldown = 3.8 + Math.random() * 1.8;
              } else if (distToVip < 38 && car.ramCooldown <= 0 && Math.random() < 0.54) {
                car.aiManeuver = 'ram';
                car.aiManeuverTimer = 1.85;
                car.ramCooldown = 4.0 + Math.random() * 1.8;
              } else if (distToVip < 64 && Math.random() < 0.62) {
                car.aiManeuver = 'driveby';
                car.aiManeuverTimer = 2.4 + Math.random() * 1.8;
              } else {
                car.aiManeuver = bot.id === 'rob_bot_2' ? 'flank' : 'pursue';
                car.aiManeuverTimer = 2.0 + Math.random() * 1.6;
              }
            }

            let tookFork = false;
            if (car.aiManeuver === 'flank' && bot.id === 'rob_bot_2' && !nearestEscort) {
              for (const fork of this.mapData.forks) {
                if (
                  car.trackS >= fork.joinStartS - 38 &&
                  car.trackS <= fork.joinEndS - 14 &&
                  fork.samples.length > 4
                ) {
                  let bestIdx = 0;
                  let bestD2 = Infinity;
                  for (let fi = 0; fi < fork.samples.length; fi++) {
                    const fs = fork.samples[fi];
                    const d2 = (fs.x - car.x) ** 2 + (fs.z - car.z) ** 2;
                    if (d2 < bestD2) {
                      bestD2 = d2;
                      bestIdx = fi;
                    }
                  }
                  const fp = fork.samples[Math.min(fork.samples.length - 1, bestIdx + 6)];
                  tx = fp.x;
                  tz = fp.z;
                  targetThrottle = behindGap > 10 ? 1.15 : 1.04;
                  tookFork = true;
                  break;
                }
              }
            }

            if (!tookFork) {
              if (nearestEscort && (bot.id === 'rob_bot_2' || (bot.id === 'rob_bot_3' && nearestEscortDist < 28))) {
                // Aggressively slam / PIT-fishtail escort cops off the VIP and the player!
                if (car.aiManeuver === 'ram') {
                  const efx = -Math.sin(nearestEscort.yaw);
                  const efz = -Math.cos(nearestEscort.yaw);
                  tx = nearestEscort.x - efx * 1.85 + nearestEscort.vx * 0.24;
                  tz = nearestEscort.z - efz * 1.85 + nearestEscort.vz * 0.24;
                  targetThrottle = 1.22;
                } else {
                  const eInfo = this.mapData.findClosestTrackPoint(nearestEscort.x, nearestEscort.z, nearestEscort.trackS);
                  const sideLat = THREE.MathUtils.clamp(eInfo.lateral + preferredSide * 3.8, -10.2, 10.2);
                  const spE = this.mapData.sampleAtS(THREE.MathUtils.clamp(nearestEscort.trackS + 0.5, 0, this.mapData.totalLength - 4));
                  tx = spE.x + spE.nx * sideLat;
                  tz = spE.z + spE.nz * sideLat;
                  const sErr = nearestEscort.trackS - car.trackS;
                  targetThrottle = THREE.MathUtils.clamp(0.9 + sErr * 0.06, 0.45, 1.18);
                }
              } else if (vipOnFoot && distToVip < 65) {
                const vInfo = this.mapData.findClosestTrackPoint(vipTargetX, vipTargetZ, vipTrackS);
                const sideLat = THREE.MathUtils.clamp(vInfo.lateral + preferredSide * 4.2, -10, 10);
                const spV = this.mapData.sampleAtS(THREE.MathUtils.clamp(vipTrackS + 1.5, 0, this.mapData.totalLength - 4));
                tx = spV.x + spV.nx * sideLat;
                tz = spV.z + spV.nz * sideLat;
                targetThrottle = distToVip > 18 ? 0.98 : 0.42;
              } else if (car.aiManeuver === 'ram' && distToVip < 46) {
                // Aim for the VIP vehicle's REAR QUARTER to trigger a real PIT fishtail spin!
                const vfx = vipCar ? -Math.sin(vipCar.yaw) : 0;
                const vfz = vipCar ? -Math.cos(vipCar.yaw) : 0;
                tx = vipTargetX - vfx * 1.9 + (vipCar ? vipCar.vx * 0.24 : 0);
                tz = vipTargetZ - vfz * 1.9 + (vipCar ? vipCar.vz * 0.24 : 0);
                targetThrottle = 1.2;
              } else {
                const vInfo = this.mapData.findClosestTrackPoint(vipTargetX, vipTargetZ, vipTrackS);
                const sideOffset = preferredSide * (car.aiManeuver === 'driveby' ? 4.2 : 3.6);
                const robLat = THREE.MathUtils.clamp(vInfo.lateral + sideOffset, -10.5, 10.5);
                const targetS = THREE.MathUtils.clamp(
                  vipTrackS + (car.aiManeuver === 'driveby' ? 0.4 : -4.8),
                  0,
                  this.mapData.totalLength - 4
                );
                const sp = this.mapData.sampleAtS(
                  Math.abs(behindGap) < 55 ? targetS : Math.min(vipTrackS + 2, car.trackS + 30)
                );
                tx = sp.x + sp.nx * robLat;
                tz = sp.z + sp.nz * robLat;
                const sErr = targetS - car.trackS;
                targetThrottle =
                  behindGap > 55
                    ? 1.18
                    : Math.abs(behindGap) < 12
                      ? THREE.MathUtils.clamp(0.88 + sErr * 0.05, 0.52, 1.16)
                      : 1.1;
              }
            }
          } else if (isCarryingVip) {
            // ACTIVE VIP TRANSPORT (either armored SUV OR rescuing escort cop cruiser carrying the VIP!)
            const lookS = THREE.MathUtils.clamp(car.trackS + 30, 0, this.mapData.totalLength - 4);
            const sp = this.mapData.sampleAtS(lookS);
            let laneOffset = 0;
            for (const obs of this.mapData.obstacles) {
              const ds = obs.s - car.trackS;
              if (ds > -4 && ds < 46 && Math.abs(laneOffset - obs.lat) < obs.halfW + 3.2) {
                laneOffset = obs.lat >= 0 ? -5.0 : 5.0;
              }
            }
            for (const b of this.boulders) {
              if (!b.active || b.done) continue;
              const ds = b.s - car.trackS;
              if (ds > -5 && ds < 48 && Math.abs(laneOffset - b.lat) < b.radius + 3.4) {
                laneOffset = b.lat >= 0 ? -5.6 : 5.6;
              }
            }
            for (const civ of this.civilians) {
              if (civ.destroyed || civ.tumbled) continue;
              const ds = civ.s - car.trackS;
              if (ds > -2 && ds < 48 && Math.abs(laneOffset - civ.lat) < (civ.kind === 'truck_ramp' ? 3.5 : 2.9)) {
                laneOffset = civ.lat >= 0 ? -5.2 : 5.2;
                break;
              }
            }
            let closestRobberBehind = Infinity;
            for (const r of this.cars) {
              if (r.team !== 'robbers' || r.destroyed || (!r.driver && !r.passenger)) continue;
              closestRobberBehind = Math.min(closestRobberBehind, car.trackS - r.trackS);
            }
            tx = sp.x + sp.nx * laneOffset;
            tz = sp.z + sp.nz * laneOffset;
            const distHeli = Math.hypot(car.x - this.mapData.heliPos.x, car.z - this.mapData.heliPos.z);
            targetThrottle =
              distHeli < 16
                ? 0
                : distHeli < 42
                  ? 0.56
                  : closestRobberBehind > 62
                    ? 0.74
                    : 0.94;
          } else {
            // ESCORT COP TACTICAL AI: Rescue VIP if on foot, shield VIP, match speed for drive-bys, or RAM robbers!
            const distHeli = Math.hypot(car.x - this.mapData.heliPos.x, car.z - this.mapData.heliPos.z);

            // Identify closest active robber car OR robber player on foot
            let threatX = 0;
            let threatZ = 0;
            let threatS = 0;
            let threatVx = 0;
            let threatVz = 0;
            let threatLat = 0;
            let threatDistToVip = Infinity;
            let threatFound = false;

            if (this.playerTeam === 'robbers' && this.playerAlive) {
              const pCar = this.playerInCarId ? this.cars.find((c) => c.id === this.playerInCarId && !c.destroyed) : undefined;
              const d = Math.hypot(this.playerX - vipTargetX, this.playerZ - vipTargetZ);
              if (d < 145) {
                threatFound = true;
                threatDistToVip = d;
                threatX = pCar ? pCar.x : this.playerX;
                threatZ = pCar ? pCar.z : this.playerZ;
                threatS = pCar ? pCar.trackS : this.playerTrackS;
                threatVx = pCar ? pCar.vx : 0;
                threatVz = pCar ? pCar.vz : 0;
                threatLat = this.mapData.findClosestTrackPoint(threatX, threatZ, threatS).lateral;
              }
            }
            for (const r of this.cars) {
              if (r.team !== 'robbers' || r.destroyed || (!r.driver && !r.passenger)) continue;
              const d = Math.hypot(r.x - vipTargetX, r.z - vipTargetZ);
              if (d < threatDistToVip && d < 145) {
                threatFound = true;
                threatDistToVip = d;
                threatX = r.x;
                threatZ = r.z;
                threatS = r.trackS;
                threatVx = r.vx;
                threatVz = r.vz;
                threatLat = this.mapData.findClosestTrackPoint(r.x, r.z, r.trackS).lateral;
              }
            }

            if (car.id === rescueCarId && vipOnFoot && vipBot) {
              // === VIP RESCUE PICKUP MANEUVER ===
              car.aiManeuver = 'rescue_vip';
              const vInfo = this.mapData.findClosestTrackPoint(vipBot.x, vipBot.z, vipBot.trackS);
              const pickupSide = car.x >= vipBot.x ? 1 : -1;
              const pickupLat = THREE.MathUtils.clamp(vInfo.lateral + pickupSide * 3.1, -9.8, 9.8);
              const spPickup = this.mapData.sampleAtS(vInfo.sample.s);
              tx = spPickup.x + spPickup.nx * pickupLat;
              tz = spPickup.z + spPickup.nz * pickupLat;
              const dVip = Math.hypot(car.x - vipBot.x, car.z - vipBot.z);
              const sErr = vInfo.sample.s - car.trackS;
              if (dVip < 9.5) {
                // Smoothly hold brake right beside the VIP so he climbs aboard!
                targetThrottle = Math.abs(car.speed) > 4.5 ? -0.55 : 0;
                tx = vipBot.x + spPickup.nx * pickupSide * 2.8;
                tz = vipBot.z + spPickup.nz * pickupSide * 2.8;
              } else if (sErr < -12) {
                // Overshot VIP — slow/reverse back toward pickup zone!
                targetThrottle = -0.35;
              } else {
                targetThrottle = THREE.MathUtils.clamp(0.55 + dVip * 0.025, 0.45, 1.15);
              }
            } else {
              // Pick dynamic combat maneuver protecting the VIP
              if (car.aiManeuverTimer <= 0) {
                if (threatFound && threatDistToVip < 42 && car.ramCooldown <= 0) {
                  car.aiManeuver = Math.random() < 0.64 ? 'ram' : 'shield';
                  car.aiManeuverTimer = 1.9 + Math.random() * 0.9;
                  if (car.aiManeuver === 'ram') car.ramCooldown = 3.8 + Math.random() * 1.9;
                } else if (threatFound && threatDistToVip < 95) {
                  const roll = Math.random();
                  car.aiManeuver = roll < 0.45 ? 'driveby' : roll < 0.8 ? 'shield' : 'escort';
                  car.aiManeuverTimer = 2.0 + Math.random() * 1.6;
                } else {
                  car.aiManeuver = 'escort';
                  car.aiManeuverTimer = 1.8 + Math.random() * 1.3;
                }
              }

              const baseLat = car.id === 'cop_escort_1' ? -5.8 : car.id === 'cop_escort_2' ? 5.8 : 0.6;
              const baseBack = car.id === 'cop_escort_3' ? 13 : 6.5;
              let targetLat = baseLat;
              let desiredS = vipTrackS - baseBack;

              if (threatFound && car.aiManeuver === 'ram') {
                // AGGRESSIVE PIT INTERCEPT into the robber's rear corner near the VIP!
                tx = threatX + threatVx * 0.24;
                tz = threatZ + threatVz * 0.24;
                targetThrottle = 1.24;
              } else if (threatFound && car.aiManeuver === 'driveby') {
                // SIDE-BY-SIDE PARALLEL DRIVE-BY: match robber's longitudinal S right beside their door!
                const sideSign = car.id === 'cop_escort_1' ? -1 : car.id === 'cop_escort_2' ? 1 : threatLat >= 0 ? -1 : 1;
                targetLat = THREE.MathUtils.clamp(threatLat + sideSign * 4.4, -10.2, 10.2);
                desiredS = threatS + 0.5;
                const sErr = desiredS - car.trackS;
                const lookS = THREE.MathUtils.clamp(car.trackS + 20, 0, this.mapData.totalLength - 4);
                const sp = this.mapData.sampleAtS(lookS);
                tx = sp.x + sp.nx * targetLat;
                tz = sp.z + sp.nz * targetLat;
                targetThrottle =
                  distHeli < 18
                    ? 0
                    : sErr > 9
                      ? 1.18
                      : sErr < -9
                        ? 0.36
                        : THREE.MathUtils.clamp(0.88 + sErr * 0.06, 0.36, 1.18);
              } else if (threatFound && car.aiManeuver === 'shield') {
                // BODYGUARD SHIELD: wedge directly between the robber threat & the VIP!
                const midX = vipTargetX * 0.55 + threatX * 0.45;
                const midZ = vipTargetZ * 0.55 + threatZ * 0.45;
                const mInfo = this.mapData.findClosestTrackPoint(midX, midZ, (vipTrackS + threatS) * 0.5);
                targetLat = THREE.MathUtils.clamp(mInfo.lateral, -9.5, 9.5);
                desiredS = mInfo.sample.s;
                const sErr = desiredS - car.trackS;
                const sp = this.mapData.sampleAtS(THREE.MathUtils.clamp(car.trackS + 18, 0, this.mapData.totalLength - 4));
                tx = sp.x + sp.nx * targetLat;
                tz = sp.z + sp.nz * targetLat;
                targetThrottle =
                  distHeli < 18
                    ? 0
                    : sErr > 8
                      ? 1.18
                      : sErr < -8
                        ? 0.38
                        : THREE.MathUtils.clamp(0.9 + sErr * 0.055, 0.38, 1.18);
              } else {
                // Tight flanking escort formation around the VIP
                for (const civ of this.civilians) {
                  if (civ.destroyed || civ.tumbled) continue;
                  const ds = civ.s - car.trackS;
                  if (ds > -2 && ds < 42 && Math.abs(targetLat - civ.lat) < (civ.kind === 'truck_ramp' ? 5.0 : 3.0)) {
                    targetLat = civ.lat >= 0 ? -6.2 : 6.2;
                    break;
                  }
                }
                const sErr = desiredS - car.trackS;
                const sp = this.mapData.sampleAtS(THREE.MathUtils.clamp(car.trackS + 24, 0, this.mapData.totalLength - 4));
                tx = sp.x + sp.nx * targetLat;
                tz = sp.z + sp.nz * targetLat;
                targetThrottle =
                  distHeli < 18
                    ? 0
                    : sErr > 10
                      ? 1.18
                      : sErr < -12
                        ? 0.42
                        : THREE.MathUtils.clamp(0.92 + sErr * 0.04, 0.42, 1.18);
              }
            }

            // Avoid boulders & 18-wheeler car-hauler ramps so escort cops never launch into the mountains!
            if (car.aiManeuver !== 'rescue_vip') {
              const spAvoid = this.mapData.sampleAtS(car.trackS + 22);
              const curLat = (tx - spAvoid.x) * spAvoid.nx + (tz - spAvoid.z) * spAvoid.nz;
              for (const b of this.boulders) {
                if (!b.active || b.done) continue;
                const ds = b.s - car.trackS;
                if (ds > -4 && ds < 44 && Math.abs(curLat - b.lat) < b.radius + 3.0) {
                  const altLat = b.lat >= 0 ? -5.0 : 5.0;
                  tx = spAvoid.x + spAvoid.nx * altLat;
                  tz = spAvoid.z + spAvoid.nz * altLat;
                }
              }
              for (const civ of this.civilians) {
                if (civ.kind !== 'truck_ramp' || civ.destroyed || civ.tumbled) continue;
                const ds = civ.s - car.trackS;
                if (ds > -6 && ds < 50 && Math.abs(curLat - civ.lat) < 5.0) {
                  const altLat = civ.lat >= 0 ? -6.8 : 6.8;
                  tx = spAvoid.x + spAvoid.nx * altLat;
                  tz = spAvoid.z + spAvoid.nz * altLat;
                  break;
                }
              }
            }
          }

          if (car.stuckTimer > 1.2) {
            // Brief reverse-swerve to free pinned AI cars from barriers/wrecks
            throttle = -0.65;
            steer = car.id.endsWith('1') ? 0.85 : -0.85;
            if (car.stuckTimer > 2.1) car.stuckTimer = 0;
          } else {
            const dx = tx - car.x;
            const dz = tz - car.z;
            const targetYaw = Math.atan2(-dx, -dz);
            const diff = wrapAngleRad(targetYaw - car.yaw);
            steer = THREE.MathUtils.clamp(diff * 2.35, -1, 1);
            const cornerSlow = Math.abs(diff) > 0.6 ? 0.56 : Math.abs(diff) > 0.34 ? 0.8 : 1.0;
            throttle = targetThrottle * cornerSlow;
          }

          // Keep AI cars safely off lifted drawbridges unless already racing fast across!
          for (const b of this.mapData.drawbridges) {
            const ds = b.sCenter - car.trackS;
            if (b.angle > 0.14 && ds > b.halfSpan - 2 && ds < b.halfSpan + 22 && Math.abs(car.speed) < 16) {
              throttle = Math.min(throttle, -0.2);
            } else if (b.angle > 0.18 && ds > -b.halfSpan && ds <= b.halfSpan) {
              throttle = 1.08;
            }
          }
        } else {
          car.driver = null;
        }
      }

      const fx = -Math.sin(car.yaw);
      const fz = -Math.cos(car.yaw);
      const rx = Math.cos(car.yaw);
      const rz = -Math.sin(car.yaw);

      // Compute popped-tire drag, steering pull & wobble + engine health degradation (no cheap explosions!)
      const leftPopped = (car.poppedTires[0] ? 1 : 0) + (car.poppedTires[2] ? 1 : 0);
      const rightPopped = (car.poppedTires[1] ? 1 : 0) + (car.poppedTires[3] ? 1 : 0);
      const poppedCount = leftPopped + rightPopped;
      const pullBias =
        (car.poppedTires[0] ? 0.36 : 0) +
        (car.poppedTires[2] ? 0.22 : 0) -
        (car.poppedTires[1] ? 0.36 : 0) -
        (car.poppedTires[3] ? 0.22 : 0);

      car.boostTimer = Math.max(0, car.boostTimer - dt);
      const boostBonus = car.boostTimer > 0 ? 13.5 : 0;
      const boostAccel = car.boostTimer > 0 ? 14 : 0;

      // Balanced high-intensity chase speeds + escort rubber-band catch-up so cops stay in the fight & VIP can escape!
      const copLag = car.kind === 'cop_cruiser' && car.driver && car.driver !== 'player' ? Math.max(0, vipTrackS - car.trackS - 18) : 0;
      const copCatchup = Math.min(7.5, copLag * 0.18);
      const baseMaxSpeed =
        (car.kind === 'robber_coupe'
          ? 37.0
          : car.kind === 'cop_cruiser'
            ? 34.2 + copCatchup
            : 30.8) + boostBonus;
      const engineFactor =
        car.hp < car.maxHp * 0.55
          ? THREE.MathUtils.clamp(0.45 + (car.hp / (car.maxHp * 0.55)) * 0.55, 0.45, 1.0)
          : 1.0;
      const tireSpeedFactor = Math.max(0.46, 1 - poppedCount * 0.14);
      const maxSpeed = baseMaxSpeed * engineFactor * tireSpeedFactor;
      const accel = (throttle > 0 ? 22 + boostAccel : throttle < 0 ? 19 : 0) * engineFactor;

      let vForward = car.vx * fx + car.vz * fz;
      let vLat = car.vx * rx + car.vz * rz;

      if (throttle !== 0) {
        vForward += throttle * accel * dt;
      } else {
        // Apply firmer parking brake when unmanned (dismounted cruiser acts as solid tactical cover!)
        vForward = THREE.MathUtils.damp(vForward, 0, car.driver ? 1.8 : 4.2, dt);
      }
      if (handbrake) vForward = THREE.MathUtils.damp(vForward, 0, 1.6, dt);
      vForward = THREE.MathUtils.clamp(vForward, -12, maxSpeed);

      const speedFactor = THREE.MathUtils.clamp(Math.abs(vForward) / 9, 0, 1);
      const turnDir = vForward >= -0.2 ? 1 : -1;
      const wobble =
        poppedCount > 0 && Math.abs(vForward) > 5
          ? Math.sin(performance.now() * 0.014 + car.sirenPhase) * 0.14 * poppedCount
          : 0;
      const effectiveSteer = THREE.MathUtils.clamp(steer + pullBias + wobble, -1.25, 1.25);
      // Speed-sensitive steering: nimble weaving at mid speed, planted & composed near top speed!
      const highSpeedTrim = THREE.MathUtils.lerp(1.08, 0.72, THREE.MathUtils.clamp((Math.abs(vForward) - 10) / 26, 0, 1));
      const turnRate = (handbrake ? 2.55 : 2.15 * highSpeedTrim) * speedFactor * turnDir;
      car.steerAngle = THREE.MathUtils.damp(car.steerAngle, steer * 0.5, 12, dt);
      car.angVel = THREE.MathUtils.damp(car.angVel, 0, handbrake ? 2.5 : 5.2, dt);
      car.bumpRoll = THREE.MathUtils.damp(car.bumpRoll, 0, 8.2, dt);
      car.bumpPitch = THREE.MathUtils.damp(car.bumpPitch, 0, 8.2, dt);
      car.yaw += (effectiveSteer * turnRate + car.angVel) * dt;

      // Check spilled oil slick traps -> wild fishtail spin & lost grip!
      car.oilSlipTimer = Math.max(0, car.oilSlipTimer - dt);
      for (const trap of this.mapData.oilTraps) {
        if (!this.spilledOilTraps.has(trap.id)) continue;
        if (Math.hypot(car.x - trap.slickX, car.z - trap.slickZ) < trap.slickRadius && Math.abs(car.y - trap.drumY) < 2.2) {
          if (car.oilSlipTimer <= 0.1) {
            car.angVel += (Math.random() > 0.5 ? 1 : -1) * Math.min(2.8, 1.1 + Math.abs(vForward) * 0.06);
            this.spawnSmoke(car.x, car.y + 0.35, car.z, 0xcbd5e1, 1.3);
            if (car.driver === 'player' || car.passenger === 'player') {
              this.shakeIntensity = Math.max(this.shakeIntensity, 0.16);
              this.sound.playMetalImpact();
              this.showNote('Oil slick! Counter-steer!');
            }
          }
          car.oilSlipTimer = 1.65;
        }
      }

      const oilGripPenalty = car.oilSlipTimer > 0 ? 0.25 : 1.0;
      const grip = Math.max(0.85, ((handbrake ? 2.3 : 10.2) - poppedCount * 1.45) * oilGripPenalty);
      vLat = THREE.MathUtils.damp(vLat, 0, grip, dt);
      car.drifting = (Math.abs(vLat) > 3.2 || car.oilSlipTimer > 0) && Math.abs(vForward) > 8;

      const nfx = -Math.sin(car.yaw);
      const nfz = -Math.cos(car.yaw);
      const nrx = Math.cos(car.yaw);
      const nrz = -Math.sin(car.yaw);
      car.vx = nfx * vForward + nrx * vLat;
      car.vz = nfz * vForward + nrz * vLat;
      car.speed = vForward;

      const nextX = car.x + car.vx * dt;
      const nextZ = car.z + car.vz * dt;
      const trackInfo = this.mapData.findClosestTrackPoint(nextX, nextZ, car.trackS);
      car.x = nextX;
      car.z = nextZ;

      // Smooth asymmetric guardrail collision (open fork aprons have zero invisible walls!)
      const localLat =
        (car.x - trackInfo.clampCenterX) * trackInfo.clampNx +
        (car.z - trackInfo.clampCenterZ) * trackInfo.clampNz;
      const minLat = trackInfo.clampMinLat + 1.5;
      const maxLat = trackInfo.clampMaxLat - 1.5;
      if (localLat < minLat || localLat > maxLat) {
        const clampedLat = THREE.MathUtils.clamp(localLat, minLat, maxLat);
        const sign = localLat > maxLat ? 1 : -1;
        car.x = trackInfo.clampCenterX + trackInfo.clampNx * clampedLat;
        car.z = trackInfo.clampCenterZ + trackInfo.clampNz * clampedLat;
        const vNorm = car.vx * trackInfo.clampNx + car.vz * trackInfo.clampNz;
        if (vNorm * sign > 0) {
          // Reflect outward component gently while preserving forward momentum along the rail!
          car.vx -= trackInfo.clampNx * vNorm * 1.12;
          car.vz -= trackInfo.clampNz * vNorm * 1.12;
          const impactN = Math.abs(vNorm);
          if (impactN > 4.5) {
            this.spawnSparks(
              car.x + trackInfo.clampNx * sign * 1.05,
              car.y + 0.78,
              car.z + trackInfo.clampNz * sign * 1.05,
              Math.min(8, 3 + Math.round(impactN * 0.4)),
              0xffd166
            );
            car.bumpRoll += -sign * Math.min(0.14, impactN * 0.012);
            if (car.driver === 'player' || car.passenger === 'player') {
              this.shakeIntensity = Math.max(this.shakeIntensity, Math.min(0.18, impactN * 0.012));
              this.sound.playMetalImpact();
            }
          }
          // Light scrape drag instead of instant dead-stop
          const scrape = THREE.MathUtils.clamp(1 - impactN * 0.008, 0.92, 0.992);
          car.vx *= scrape;
          car.vz *= scrape;
          car.speed = car.vx * nfx + car.vz * nfz;
          // Gently deflect nose back parallel to the road when grazing a rail at speed
          const railAlign = wrapAngleRad(trackInfo.sample.yaw - car.yaw);
          if (Math.abs(railAlign) < 0.75) {
            car.yaw += railAlign * Math.min(0.18, dt * 4.2);
          }
        }
      }
      // Physical roadwork Jersey barrier collision (solid bounce + sparks + shake!)
      for (const obs of this.mapData.obstacles) {
        const dx = car.x - obs.x;
        const dz = car.z - obs.z;
        if (Math.abs(car.trackS - obs.s) > 22 || Math.abs(car.y - obs.y) > 2.2) continue;
        const ox = Math.cos(obs.yaw);
        const oz = -Math.sin(obs.yaw);
        const ofx = -Math.sin(obs.yaw);
        const ofz = -Math.cos(obs.yaw);
        const localR = dx * ox + dz * oz;
        const localF = dx * ofx + dz * ofz;
        const limW = obs.halfW + 1.15;
        const limL = obs.halfL + 2.15;
        if (Math.abs(localR) < limW && Math.abs(localF) < limL) {
          const penW = limW - Math.abs(localR);
          const penL = limL - Math.abs(localF);
          let nx = 0;
          let nz = 0;
          if (penW < penL) {
            const sgn = localR >= 0 ? 1 : -1;
            nx = ox * sgn;
            nz = oz * sgn;
            car.x += nx * penW;
            car.z += nz * penW;
          } else {
            const sgn = localF >= 0 ? 1 : -1;
            nx = ofx * sgn;
            nz = ofz * sgn;
            car.x += nx * penL;
            car.z += nz * penL;
          }
          const vn = car.vx * nx + car.vz * nz;
          if (vn < 0) {
            car.vx -= nx * vn * 1.28;
            car.vz -= nz * vn * 1.28;
            car.vx *= 0.86;
            car.vz *= 0.86;
            car.speed = car.vx * nfx + car.vz * nfz;
            const impact = Math.abs(vn);
            car.bumpPitch += Math.min(0.14, impact * 0.008);
            this.spawnSparks(car.x - nx * 1.1, car.y + 0.72, car.z - nz * 1.1, 6, 0xffd166);
            if (car.driver === 'player' || car.passenger === 'player') {
              this.shakeIntensity = Math.max(this.shakeIntensity, Math.min(0.28, 0.08 + impact * 0.014));
              this.sound.playMetalImpact();
            }
          }
        }
      }

      car.trackS = trackInfo.sample.s;

      // Car-vs-car realistic physics resolved symmetrically once per frame after all cars step
    }

    this.resolveCarCollisions();

    for (const car of this.cars) {
      if (car.destroyed) continue;
      const trackInfo = this.mapData.findClosestTrackPoint(car.x, car.z, car.trackS);
      car.trackS = trackInfo.sample.s;
      const nfx = -Math.sin(car.yaw);
      const nfz = -Math.cos(car.yaw);
      const vForward = car.vx * nfx + car.vz * nfz;
      const handbrake = car.driver === 'player' && this.freezeTimeLeft <= 0 && this.keys.has('Space');
      const leftPopped = (car.poppedTires[0] ? 1 : 0) + (car.poppedTires[2] ? 1 : 0);
      const rightPopped = (car.poppedTires[1] ? 1 : 0) + (car.poppedTires[3] ? 1 : 0);
      const poppedCount = leftPopped + rightPopped;
      const throttle =
        car.driver === 'player' && this.freezeTimeLeft <= 0
          ? (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
            (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0)
          : 0;
      const steer =
        car.driver === 'player' && this.freezeTimeLeft <= 0
          ? (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0) -
            (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0)
          : 0;

      // --- 3D ELEVATION: ROLLING HILLS, CONSISTENT JUMPS, DRAWBRIDGES & HANG TIME ---
      car.launchLockout = Math.max(0, car.launchLockout - dt);
      const surface = this.sampleRoadSurface(
        car.trackS,
        trackInfo.lateral,
        car.speed,
        trackInfo.onFork,
        trackInfo.roadY,
        trackInfo.slopePitch
      );
      const prevOnRamp = car.wasOnRamp;
      if (surface.inGap && !car.airborne && car.y <= surface.baseY + 0.16) {
        if (Math.abs(car.speed) < 7.5 || car.kind === 'vip_suv' || (vipCar && car.id === vipCar.id)) {
          // Hold stationary/VIP vehicles right on the bridge approach lip instead of teleporting them out of sight!
          const edgeS = car.trackS >= surface.bridgeS ? surface.bridgeS + 26.5 : surface.bridgeS - 26.5;
          const edgeSp = this.mapData.sampleAtS(edgeS);
          const edgeLat = THREE.MathUtils.clamp(trackInfo.lateral, -10, 10);
          car.x = edgeSp.x + edgeSp.nx * edgeLat;
          car.z = edgeSp.z + edgeSp.nz * edgeLat;
          car.trackS = edgeSp.s;
          car.y = edgeSp.y + 0.08;
          car.vy = 0;
          car.speed *= 0.25;
          car.vx *= 0.25;
          car.vz *= 0.25;
          if (car.driver === 'player' || car.passenger === 'player') {
            this.showNote('Bridge open! Wait for deck or hit it faster to jump.');
          }
        } else {
          // Fast entry into an open drawbridge gap: splash & pop onto the far deck edge
          this.spawnSmoke(car.x, surface.baseY + 0.5, car.z, 0xd8eef8, 1.8);
          car.hp = Math.max(18, car.hp - 12);
          car.speed *= 0.48;
          const recoverS = car.trackS >= surface.bridgeS ? surface.bridgeS + 30 : surface.bridgeS - 30;
          const recoverSp = this.mapData.sampleAtS(recoverS);
          const recoverLat = THREE.MathUtils.clamp(trackInfo.lateral, -10, 10);
          car.x = recoverSp.x + recoverSp.nx * recoverLat;
          car.z = recoverSp.z + recoverSp.nz * recoverLat;
          car.trackS = recoverSp.s;
          car.y = recoverSp.y + 0.1;
          car.vy = 0;
          if (car.driver === 'player' || car.passenger === 'player') {
            this.shakeIntensity = Math.max(this.shakeIntensity, 0.22);
            this.showNote('Splash! Hit the lifted drawbridge faster to jump the boat!');
            this.sound.playMetalImpact();
          }
        }
      } else if (car.airborne || car.launchLockout > 0 || car.y > surface.height + 0.55 || car.vy > 0.35) {
        // Consistent floaty action-movie hang time across EVERY jump ramp & drawbridge!
        car.airborne = true;
        car.airTime += dt;
        car.vy -= 17.5 * dt;
        car.y += car.vy * dt;
        car.pitch = THREE.MathUtils.damp(car.pitch, THREE.MathUtils.clamp(car.vy * 0.026, -0.24, 0.34), 6, dt);

        if (car.launchLockout <= 0 && car.vy <= 0 && car.y <= surface.height) {
          // Touchdown!
          car.y = surface.height;
          if (car.airTime > 0.65 && (car.driver === 'player' || car.passenger === 'player')) {
            this.showNote(`Big jump! ${car.airTime.toFixed(1)}s airtime`);
            this.shakeIntensity = Math.max(this.shakeIntensity, 0.18);
            this.sound.playMetalImpact();
            this.spawnSmoke(car.x, car.y + 0.3, car.z, 0xd4cfc5, 1.4);
          }
          car.vy = 0;
          car.airborne = false;
          car.airTime = 0;
        }
      } else {
        car.y = Math.max(surface.baseY - 0.04, surface.height);
        car.airborne = false;
        car.pitch = THREE.MathUtils.damp(car.pitch, surface.slopePitch, 12, dt);

        // Match launch velocity smoothly to ramp type: gentle curved road ramps vs big drawbridges!
        const shouldLaunch =
          Math.abs(car.speed) > 10 &&
          car.launchLockout <= 0 &&
          ((surface.onRamp && surface.rampProgress > 0.78) ||
            (prevOnRamp && !surface.onRamp) ||
            surface.launchBoost > 0);
        if (shouldLaunch) {
          const isBigBridge = surface.bridgeS > 0;
          car.vy = isBigBridge
            ? Math.max(13.8, Math.min(18.5, Math.abs(car.speed) * 0.46 + 4.2))
            : Math.max(6.8, Math.min(12.2, Math.abs(car.speed) * 0.26 + 3.0));
          car.airborne = true;
          car.airTime = 0.01;
          car.launchLockout = 0.28;
          if (car.driver === 'player' || car.passenger === 'player') {
            this.shakeIntensity = Math.max(this.shakeIntensity, isBigBridge ? 0.1 : 0.06);
          }
        }
      }
      car.wasOnRamp = surface.onRamp;

      const flatTilt = (leftPopped - rightPopped) * 0.048;
      car.visual.root.position.set(car.x, car.y, car.z);
      car.visual.root.rotation.y = car.yaw;
      car.visual.steeringWheel.rotation.z = car.steerAngle * 1.65;
      car.visual.bodyTilt.rotation.z = THREE.MathUtils.damp(
        car.visual.bodyTilt.rotation.z,
        -steer * Math.min(1, Math.abs(vForward) / 20) * 0.055 + flatTilt + car.bumpRoll,
        10,
        dt
      );
      car.visual.bodyTilt.rotation.x = THREE.MathUtils.damp(
        car.visual.bodyTilt.rotation.x,
        car.pitch + throttle * 0.022 + car.bumpPitch,
        10,
        dt
      );

      for (let wi = 0; wi < car.visual.wheels.length; wi++) {
        const w = car.visual.wheels[wi];
        if (w.front) w.pivot.rotation.y = car.steerAngle;
        w.spin.rotation.x -= (car.speed * dt) / 0.38;
        if (car.poppedTires[wi]) {
          w.tireMesh.scale.set(1.22, 0.58, 1.16);
          w.pivot.position.y = w.baseY * 0.68;
        }
      }

      // Bare-rim sparks on popped tires while rolling!
      if (poppedCount > 0 && !car.airborne && Math.abs(car.speed) > 4) {
        car.rimSparkTimer -= dt;
        if (car.rimSparkTimer <= 0) {
          car.rimSparkTimer = 0.065;
          for (let wi = 0; wi < 4; wi++) {
            if (!car.poppedTires[wi]) continue;
            car.visual.wheels[wi].pivot.getWorldPosition(_v1);
            this.spawnSparks(_v1.x, _v1.y - 0.14, _v1.z, 2, 0xffaa33);
          }
        }
      }

      car.visual.brakeLightMat.emissiveIntensity = throttle < 0 || handbrake ? 2.4 : 0.7;

      if (car.drifting && Math.random() < 0.5) {
        this.spawnSmoke(car.x - nfx * 1.6, car.y + 0.25, car.z - nfz * 1.6, 0xdddddd, 0.75);
      }
      // Progressive engine smoke: white steam → gray → dark black (never bullet-dump explodes!)
      if (car.hp < car.maxHp * 0.65) {
        car.smokeTimer -= dt;
        if (car.smokeTimer <= 0) {
          const frac = car.hp / car.maxHp;
          car.smokeTimer = frac < 0.28 ? 0.07 : frac < 0.45 ? 0.12 : 0.2;
          const smokeCol = frac < 0.28 ? 0x1f2226 : frac < 0.45 ? 0x6b7280 : 0xdbe0e6;
          this.spawnSmoke(car.x + nfx * 1.6, car.y + 1.3, car.z + nfz * 1.6, smokeCol, 0.98);
        }
      }
    }
  }

  private updateDrawbridges(dt: number, elapsed: number): void {
    let warningText = '';
    for (const b of this.mapData.drawbridges) {
      const t = (elapsed + b.cycleOffset) % b.cycleDuration;
      // Cycle: 62% closed for smooth flow, brief warning/lift jump window with gentle 0.44 rad ramp angle
      let targetAngle = 0;
      if (t < b.cycleDuration * 0.62) {
        b.state = 'closed';
        targetAngle = 0;
      } else if (t < b.cycleDuration * 0.71) {
        b.state = 'warning';
        targetAngle = 0;
      } else if (t < b.cycleDuration * 0.80) {
        b.state = 'opening';
        targetAngle = 0.44;
      } else if (t < b.cycleDuration * 0.90) {
        b.state = 'open';
        targetAngle = 0.44;
      } else {
        b.state = 'closing';
        targetAngle = 0;
      }

      b.angle = THREE.MathUtils.damp(b.angle, targetAngle, 2.0, dt);
      // Entry leaf extends toward local -Z: rotating +angle lifts free end UP (+Y)!
      b.entryPivot.rotation.x = b.angle;
      // Exit leaf extends toward local +Z: rotating -angle lifts free end UP (+Y)!
      b.exitPivot.rotation.x = -b.angle;

      const flash = Math.sin(elapsed * 12) > 0;
      const alerting = b.state !== 'closed';
      for (const m of b.warnMats) {
        m.emissiveIntensity = alerting ? (flash ? 3.5 : 0.4) : 0.25;
      }

      // Synchronize river boat strictly to the lifted drawbridge so it NEVER clips through the closed road!
      const boatInBridgeSpan = Math.abs(b.boatOffset) < 34;
      if (boatInBridgeSpan && b.state === 'closing') {
        b.state = 'open';
        targetAngle = 0.44;
        b.angle = THREE.MathUtils.damp(b.angle, targetAngle, 2.0, dt);
        b.entryPivot.rotation.x = b.angle;
        b.exitPivot.rotation.x = -b.angle;
      }

      const dirPos = b.boatOffset * b.boatDir; // negative = approaching bridge, positive = past bridge
      if (b.angle > 0.36 && (b.state === 'open' || b.state === 'opening')) {
        // Bridge is safely lifted — sail briskly under the open span!
        b.boatOffset += b.boatDir * 24 * dt;
      } else if (dirPos < -36) {
        // Approach the waiting buoy outside the road width, never crossing under a closed deck
        b.boatOffset += b.boatDir * 9 * dt;
      } else if (dirPos > 34) {
        // Already cleared past the bridge — continue downstream and loop back upstream
        b.boatOffset += b.boatDir * 14 * dt;
      }
      if (b.boatDir > 0 && b.boatOffset > 135) b.boatOffset = -115;
      if (b.boatDir < 0 && b.boatOffset < -135) b.boatOffset = 115;
      b.boatGroup.position.x = b.boatOffset;
      b.boatGroup.position.y = -4.0 + Math.sin(elapsed * 2.2 + b.cycleOffset) * 0.12;

      const ds = b.sCenter - this.playerTrackS;
      if (Math.abs(ds) < 175 && alerting && ds > -25) {
        warningText =
          b.state === 'open' || b.state === 'opening'
            ? `${b.label} LIFTED — Hit fast to jump over the boat!`
            : `${b.label} rising soon for river boat!`;
      }
    }
    this.bridgeWarning = warningText;
  }

  private resolveOBBOverlap(
    ax: number,
    az: number,
    ayaw: number,
    ahw: number,
    ahl: number,
    bx: number,
    bz: number,
    byaw: number,
    bhw: number,
    bhl: number
  ): { pen: number; nx: number; nz: number } | null {
    const afx = -Math.sin(ayaw);
    const afz = -Math.cos(ayaw);
    const arx = Math.cos(ayaw);
    const arz = -Math.sin(ayaw);
    const bfx = -Math.sin(byaw);
    const bfz = -Math.cos(byaw);
    const brx = Math.cos(byaw);
    const brz = -Math.sin(byaw);

    const dx = ax - bx;
    const dz = az - bz;

    let minPen = Infinity;
    let bestNx = 0;
    let bestNz = 0;

    const testAxis = (ux: number, uz: number): boolean => {
      const rA = Math.abs(ux * afx + uz * afz) * ahl + Math.abs(ux * arx + uz * arz) * ahw;
      const rB = Math.abs(ux * bfx + uz * bfz) * bhl + Math.abs(ux * brx + uz * brz) * bhw;
      const dist = dx * ux + dz * uz;
      const pen = rA + rB - Math.abs(dist);
      if (pen <= 0) return false;
      if (pen < minPen) {
        minPen = pen;
        const sgn = dist >= 0 ? 1 : -1;
        bestNx = ux * sgn;
        bestNz = uz * sgn;
      }
      return true;
    };

    if (!testAxis(afx, afz)) return null;
    if (!testAxis(arx, arz)) return null;
    if (!testAxis(bfx, bfz)) return null;
    if (!testAxis(brx, brz)) return null;
    return { pen: minPen, nx: bestNx, nz: bestNz };
  }

  private resolveCarVsCivilian(car: CarState, civ: CivilianState): void {
    if (car.destroyed) return;
    const dx = car.x - civ.x;
    const dz = car.z - civ.z;
    const tfx = -Math.sin(civ.yaw);
    const tfz = -Math.cos(civ.yaw);
    const trx = Math.cos(civ.yaw);
    const trz = -Math.sin(civ.yaw);
    const cfx = -Math.sin(car.yaw);
    const cfz = -Math.cos(car.yaw);
    const crx = Math.cos(car.yaw);
    const crz = -Math.sin(car.yaw);
    const localF = dx * tfx + dz * tfz;
    const localR = dx * trx + dz * trz;

    if (civ.kind === 'truck_ramp') {
      if (!civ.tumbled) {
        // 18-WHEELER CAR-HAULER: wide forgiving rear ramp -> climb smoothly & soar RIGHT OVER the cab!
        // Approach starts at localF = -10.2 so the solid trailer OBB never blocks a car's front bumper before reaching the ramp!
        const onRampLane = Math.abs(localR) < 2.6;
        const approachingRear = localF >= -10.2 && localF <= 4.0;
        if (onRampLane && approachingRear && car.y <= civ.y + 4.6) {
          if (localF <= -2.4) {
            const t = THREE.MathUtils.clamp((localF + 9.2) / 6.8, 0, 1);
            const targetH = civ.y + t * 1.56;
            car.y = Math.max(car.y, targetH);
            car.pitch = Math.atan2(1.56, 6.8);
            car.airborne = true;
            car.airTime = Math.max(car.airTime, 0.01);
            car.vy = Math.max(car.vy, 3.2);
            if (t > 0.42 && car.speed > civ.baseSpeed - 1 && car.launchLockout <= 0) {
              const launchVy = Math.max(12.4, Math.min(18.5, Math.max(0, car.speed - civ.baseSpeed) * 0.46 + 11.2));
              car.vy = launchVy;
              car.vx += tfx * 5.2;
              car.vz += tfz * 5.2;
              car.speed = car.vx * cfx + car.vz * cfz;
              car.launchLockout = 0.72;
              if (car.driver === 'player' || car.passenger === 'player') {
                this.showNote('18-Wheeler ramp jump!');
                this.shakeIntensity = Math.max(this.shakeIntensity, 0.14);
              }
            }
          } else {
            car.y = Math.max(car.y, civ.y + 1.58);
            car.airborne = true;
            car.airTime = Math.max(car.airTime, 0.01);
            if (car.launchLockout <= 0 && car.speed > civ.baseSpeed - 1) {
              const launchVy = Math.max(12.4, Math.min(18.4, Math.max(0, car.speed - civ.baseSpeed) * 0.45 + 11.2));
              car.vy = launchVy;
              car.vx += tfx * 6.0;
              car.vz += tfz * 6.0;
              car.speed = car.vx * cfx + car.vz * cfz;
              car.launchLockout = 0.72;
              if (car.driver === 'player' || car.passenger === 'player') {
                this.showNote('18-Wheeler launch!');
                this.shakeIntensity = Math.max(this.shakeIntensity, 0.14);
              }
            }
          }
          return;
        }
        // Keep the rear ramp apron completely unblocked for approaching vehicles
        if (localF < -1.8 && Math.abs(localR) < 2.6) return;
      }

      if (car.airborne || car.launchLockout > 0 || car.y >= civ.y + 1.0) return;

      const carHW = car.kind === 'vip_suv' ? 1.18 : 1.06;
      const carHL = car.kind === 'vip_suv' ? 2.58 : 2.38;
      const hit = this.resolveOBBOverlap(car.x, car.z, car.yaw, carHW, carHL, civ.x, civ.z, civ.yaw, 1.38, 7.0);
      if (hit && Math.abs(car.y - civ.y) < 2.45) {
        car.x += hit.nx * hit.pen;
        car.z += hit.nz * hit.pen;
        const impact = Math.max(8, Math.abs(car.speed));
        const vn = car.vx * hit.nx + car.vz * hit.nz;
        if (vn < 0) {
          car.vx -= hit.nx * vn * 1.25;
          car.vz -= hit.nz * vn * 1.25;
        }
        car.vx *= 0.42;
        car.vz *= 0.42;
        car.vx += hit.nx * Math.min(8, 3.2 + impact * 0.12);
        car.vz += hit.nz * Math.min(8, 3.2 + impact * 0.12);
        car.speed = car.vx * cfx + car.vz * cfz;
        const sideSign = Math.sign((-dx) * crx + (-dz) * crz) || 1;
        car.angVel += -sideSign * Math.min(1.5, impact * 0.04);
        car.bumpPitch += Math.min(0.2, impact * 0.006);
        car.bumpRoll += sideSign * Math.min(0.18, impact * 0.005);
        car.hp = Math.max(15, car.hp - 18);
        this.spawnSparks((civ.x + car.x) * 0.5, car.y + 1.1, (civ.z + car.z) * 0.5, 14, 0xffd166);
        this.spawnSmoke((civ.x + car.x) * 0.5, car.y + 0.9, (civ.z + car.z) * 0.5, 0xd8d6d0, 1.5);
        if (car.driver === 'player' || car.passenger === 'player') {
          this.shakeIntensity = Math.max(this.shakeIntensity, 0.34);
          this.sound.playMetalImpact();
          this.showNote('Slammed an 18-wheeler!');
        }
      }
      return;
    }

    const carHW = car.kind === 'vip_suv' ? 1.18 : 1.06;
    const carHL = car.kind === 'vip_suv' ? 2.58 : 2.38;
    const civHW = civ.kind === 'motorcycle' ? 0.48 : 1.02;
    const civHL = civ.kind === 'motorcycle' ? 1.12 : 2.3;
    const hit = this.resolveOBBOverlap(car.x, car.z, car.yaw, carHW, carHL, civ.x, civ.z, civ.yaw, civHW, civHL);
    if (!hit || Math.abs(car.y - civ.y) > 2.25) return;

    const wasTumbled = civ.tumbled;
    const pushCarRatio = civ.kind === 'motorcycle' ? 0.2 : wasTumbled ? 0.5 : 0.62;
    car.x += hit.nx * hit.pen * pushCarRatio;
    car.z += hit.nz * hit.pen * pushCarRatio;
    civ.x -= hit.nx * hit.pen * (1 - pushCarRatio);
    civ.z -= hit.nz * hit.pen * (1 - pushCarRatio);

    const impact = Math.max(8, Math.abs(car.speed));
    const nx = -hit.nx; // points from car toward civ
    const nz = -hit.nz;

    if (civ.kind === 'motorcycle') {
      civ.tumbled = true;
      civ.tumbleTimer = 0;
      civ.vx = car.vx * 0.72 + nx * (8.5 + impact * 0.42);
      civ.vz = car.vz * 0.72 + nz * (8.5 + impact * 0.42);
      civ.vy = Math.max(civ.vy, 5.8 + Math.min(7.0, impact * 0.2));
      civ.rvx = (Math.random() - 0.5) * 10;
      civ.rvy = (Math.random() - 0.5) * 9;
      civ.rvz = (Math.random() - 0.5) * 11;
      car.vx *= 0.88;
      car.vz *= 0.88;
      car.speed = car.vx * cfx + car.vz * cfz;
      const sideSign = Math.sign((-dx) * crx + (-dz) * crz) || 1;
      car.bumpRoll += -sideSign * 0.08;
      car.angVel += sideSign * 0.42;
      if (!wasTumbled) car.hp = Math.max(15, car.hp - 4);
      this.spawnSparks((civ.x + car.x) * 0.5, car.y + 0.7, (civ.z + car.z) * 0.5, 9, 0xffd166);
      if (car.driver === 'player' || car.passenger === 'player') {
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.16);
        this.sound.playMetalImpact();
      }
      return;
    }

    // Solid sedan / minivan collision — true MTV push-out for BOTH active and tumbled cars (zero ghosting!)
    const vn = car.vx * hit.nx + car.vz * hit.nz;
    if (vn < 0) {
      car.vx -= hit.nx * vn * 1.15;
      car.vz -= hit.nz * vn * 1.15;
    }
    const retain = wasTumbled
      ? 0.72
      : car.kind === 'vip_suv'
        ? 0.62
        : car.kind === 'cop_cruiser'
          ? 0.54
          : 0.48;
    car.vx *= retain;
    car.vz *= retain;
    car.vx += hit.nx * Math.min(6.2, impact * 0.14);
    car.vz += hit.nz * Math.min(6.2, impact * 0.14);
    car.speed = car.vx * cfx + car.vz * cfz;

    if (!wasTumbled) {
      civ.tumbled = true;
      civ.tumbleTimer = 0;
      civ.vx = car.vx * 0.35 + nx * (5.2 + impact * 0.24);
      civ.vz = car.vz * 0.35 + nz * (5.2 + impact * 0.24);
      civ.vy = impact > 26 ? 1.45 : 0.45;
      civ.rvx = (Math.random() - 0.5) * 0.9;
      civ.rvy = (Math.random() > 0.5 ? 1 : -1) * (2.4 + Math.random() * 2.2);
      civ.rvz = (Math.random() - 0.5) * 0.9;
      car.hp = Math.max(15, car.hp - (car.kind === 'vip_suv' ? 8 : 13));
    } else {
      civ.vx = civ.vx * 0.4 + nx * (4.0 + impact * 0.28);
      civ.vz = civ.vz * 0.4 + nz * (4.0 + impact * 0.28);
      civ.rvy += (Math.random() - 0.5) * 2.4;
      civ.tumbleTimer = Math.min(civ.tumbleTimer, 2.2);
    }

    const sideSign = Math.sign((-dx) * crx + (-dz) * crz) || 1;
    car.bumpPitch += Math.min(0.2, 0.06 + impact * 0.004);
    car.bumpRoll += -sideSign * Math.min(0.16, 0.05 + impact * 0.003);
    car.angVel += sideSign * Math.min(1.5, 0.35 + impact * 0.03);
    if (!wasTumbled || impact > 11) {
      this.spawnSparks((civ.x + car.x) * 0.5, car.y + 0.95, (civ.z + car.z) * 0.5, wasTumbled ? 6 : 12, 0xffd166);
      if (!wasTumbled) {
        this.spawnSmoke((civ.x + car.x) * 0.5, car.y + 0.85, (civ.z + car.z) * 0.5, 0xd8d6d0, 1.45);
      }
      if (car.driver === 'player' || car.passenger === 'player') {
        this.shakeIntensity = Math.max(this.shakeIntensity, Math.min(0.36, (wasTumbled ? 0.1 : 0.15) + impact * 0.006));
        this.sound.playMetalImpact();
        if (!wasTumbled) this.showNote('Crashed into traffic!');
      }
    }
  }

  private updateCivilians(dt: number): void {
    const canMove = this.freezeTimeLeft <= 0;
    const minS = 140;
    const maxS = this.mapData.totalLength - 85;

    for (const civ of this.civilians) {
      if (civ.tumbled) {
        civ.tumbleTimer += dt;
        civ.vy -= 21 * dt;
        civ.x += civ.vx * dt;
        civ.y += civ.vy * dt;
        civ.z += civ.vz * dt;
        civ.rx = THREE.MathUtils.damp(civ.rx + civ.rvx * dt, 0, 4.8, dt);
        civ.yaw += civ.rvy * dt;
        civ.rz = THREE.MathUtils.damp(civ.rz + civ.rvz * dt, 0, 4.8, dt);

        const floorInfo = this.mapData.findClosestTrackPoint(civ.x, civ.z, civ.s);
        civ.s = floorInfo.sample.s;
        const civHalfW = civ.kind === 'motorcycle' ? 0.65 : 1.2;
        const localLat =
          (civ.x - floorInfo.clampCenterX) * floorInfo.clampNx +
          (civ.z - floorInfo.clampCenterZ) * floorInfo.clampNz;
        const minLatC = floorInfo.clampMinLat + civHalfW;
        const maxLatC = floorInfo.clampMaxLat - civHalfW;
        if (localLat < minLatC || localLat > maxLatC) {
          const clamped = THREE.MathUtils.clamp(localLat, minLatC, maxLatC);
          civ.x = floorInfo.clampCenterX + floorInfo.clampNx * clamped;
          civ.z = floorInfo.clampCenterZ + floorInfo.clampNz * clamped;
          const vLat = civ.vx * floorInfo.clampNx + civ.vz * floorInfo.clampNz;
          civ.vx -= floorInfo.clampNx * vLat * 1.35;
          civ.vz -= floorInfo.clampNz * vLat * 1.35;
        }
        if (civ.y <= floorInfo.roadY) {
          civ.y = floorInfo.roadY;
          civ.vy = Math.abs(civ.vy) > 3.2 ? -civ.vy * 0.22 : 0;
          const damp = civ.destroyed ? 0.945 : 0.84;
          civ.vx *= damp;
          civ.vz *= damp;
          civ.rvx *= 0.55;
          civ.rvy *= civ.destroyed ? 0.92 : 0.86;
          civ.rvz *= 0.55;
        }
        if (civ.destroyed && Math.random() < dt * 2.2) {
          const distSq = (civ.x - this.playerX) ** 2 + (civ.z - this.playerZ) ** 2;
          if (distSq < 150 * 150) {
            this.spawnSmoke(
              civ.x - Math.sin(civ.yaw) * 1.4,
              civ.y + 1.15,
              civ.z - Math.cos(civ.yaw) * 1.4,
              0x6b7280,
              0.85
            );
          }
        }
        civ.rx = THREE.MathUtils.clamp(civ.rx, -0.35, 0.35);
        civ.rz = THREE.MathUtils.clamp(civ.rz, -0.35, 0.35);

        // Respawn non-destroyed rammed traffic only far outside player sightlines; keep shot/disabled cars permanently!
        if (!civ.destroyed && civ.tumbleTimer > 4.6) {
          const candidateS =
            this.playerTrackS < this.mapData.totalLength * 0.62
              ? THREE.MathUtils.clamp(this.playerTrackS + 460 + Math.random() * 190, minS, maxS)
              : THREE.MathUtils.clamp(this.playerTrackS - 320 - Math.random() * 180, minS, maxS);
          const tooCloseToPlayer = Math.abs(candidateS - this.playerTrackS) < 340;
          const overlapsTraffic = this.civilians.some(
            (o) => o !== civ && !o.tumbled && Math.abs(o.s - candidateS) < 28 && Math.abs(o.lat - civ.lat) < 2.6
          );
          if (!tooCloseToPlayer && !overlapsTraffic) {
            civ.tumbled = false;
            civ.tumbleTimer = 0;
            civ.rx = 0;
            civ.rz = 0;
            civ.hp = civ.kind === 'truck_ramp' ? 360 : civ.kind === 'motorcycle' ? 55 : 115;
            civ.destroyed = false;
            civ.s = candidateS;
            const sp = this.mapData.sampleAtS(civ.s);
            civ.x = sp.x + sp.nx * civ.lat;
            civ.y = sp.y;
            civ.z = sp.z + sp.nz * civ.lat;
            civ.yaw = civ.dir > 0 ? sp.yaw : sp.yaw + Math.PI;
          }
        }
      } else {
        if (canMove) {
          // Strong spacing & brake matching so traffic never clips through vehicles ahead!
          let cruiseSpeed = civ.baseSpeed;
          for (const other of this.civilians) {
            if (other === civ || other.dir !== civ.dir) continue;
            const ds = (other.s - civ.s) * civ.dir;
            const minGap = civ.kind === 'truck_ramp' || other.kind === 'truck_ramp' ? 19 : 11.5;
            if (ds > 0 && ds < minGap && Math.abs(other.lat - civ.lat) < 2.3) {
              cruiseSpeed = 0;
              break;
            }
            if (ds > 0 && ds < 28 && Math.abs(other.lat - civ.lat) < 2.3) {
              cruiseSpeed = Math.min(cruiseSpeed, other.baseSpeed * 0.85);
            }
          }
          civ.s += civ.dir * cruiseSpeed * dt;
          if (civ.s > maxS || civ.s < minS) {
            const farAhead = THREE.MathUtils.clamp(this.playerTrackS + 470 + Math.random() * 180, minS, maxS);
            const farBehind = THREE.MathUtils.clamp(this.playerTrackS - 320 - Math.random() * 160, minS, maxS);
            const pickAhead = civ.dir < 0 && Math.abs(farAhead - this.playerTrackS) >= 340;
            const targetS = pickAhead
              ? farAhead
              : Math.abs(farBehind - this.playerTrackS) >= 240
                ? farBehind
                : civ.dir > 0
                  ? minS
                  : maxS;
            if (Math.abs(targetS - this.playerTrackS) >= 240) {
              civ.s = targetS;
            } else {
              civ.s = THREE.MathUtils.clamp(civ.s, minS, maxS);
            }
          }
          if (civ.kind === 'motorcycle') {
            civ.weavePhase += dt * 1.5;
            const targetWeave = THREE.MathUtils.clamp(
              civ.laneBaseLat + Math.sin(civ.weavePhase) * 1.35,
              -7.6,
              7.6
            );
            civ.lat = THREE.MathUtils.damp(civ.lat, targetWeave, 2.8, dt);
          }
          for (const b of this.boulders) {
            if (!b.active || b.done) continue;
            const ds = (b.s - civ.s) * civ.dir;
            if (ds > -4 && ds < 32 && Math.abs(civ.lat - b.lat) < b.radius + 2.6) {
              const safeLat = b.lat > 0 ? b.lat - (b.radius + 3.4) : b.lat + (b.radius + 3.4);
              civ.lat = THREE.MathUtils.damp(civ.lat, THREE.MathUtils.clamp(safeLat, -7.2, 7.2), 3.4, dt);
              break;
            }
          }
          // Right-bound civilian cars also detour LEFT into oncoming lanes around the midway closure!
          if (civ.dir > 0) {
            const inCivClosure =
              civ.s >= this.mapData.totalLength * 0.415 &&
              civ.s <= this.mapData.totalLength * 0.494;
            const goalLat = inCivClosure ? -2.8 : civ.laneBaseLat;
            if (civ.kind !== 'motorcycle' && Math.abs(civ.lat - goalLat) > 0.08) {
              civ.lat = THREE.MathUtils.damp(civ.lat, goalLat, inCivClosure ? 3.2 : 1.6, dt);
            }
          }
        }
        const sp = this.mapData.sampleAtS(civ.s);
        civ.x = sp.x + sp.nx * civ.lat;
        civ.y = sp.y;
        civ.z = sp.z + sp.nz * civ.lat;
        civ.yaw = civ.dir > 0 ? sp.yaw : sp.yaw + Math.PI;
        civ.rx = civ.dir * sp.slopePitch;
        civ.rz = 0;

        const wheelRadius = civ.kind === 'truck_ramp' ? 0.52 : civ.kind === 'motorcycle' ? 0.33 : 0.35;
        for (const w of civ.visual.wheels) {
          w.rotation.x -= (civ.baseSpeed * dt) / wheelRadius;
        }
      }

      // Resolve SOLID collisions for BOTH active AND tumbled civilian vehicles (zero pass-through!)
      for (const car of this.cars) {
        this.resolveCarVsCivilian(car, civ);
      }

      civ.visual.root.position.set(civ.x, civ.y, civ.z);
      civ.visual.root.rotation.order = 'YXZ';
      civ.visual.root.rotation.set(civ.rx, civ.yaw, civ.rz);
    }

    // Separate tumbled civilian wrecks from each other so pileups stack solidly instead of ghosting
    for (let i = 0; i < this.civilians.length; i++) {
      const a = this.civilians[i];
      if (!a.tumbled) continue;
      for (let j = i + 1; j < this.civilians.length; j++) {
        const b = this.civilians[j];
        if (!b.tumbled) continue;
        const hit = this.resolveOBBOverlap(
          a.x,
          a.z,
          a.yaw,
          a.kind === 'motorcycle' ? 0.48 : 1.02,
          a.kind === 'motorcycle' ? 1.12 : 2.3,
          b.x,
          b.z,
          b.yaw,
          b.kind === 'motorcycle' ? 0.48 : 1.02,
          b.kind === 'motorcycle' ? 1.12 : 2.3
        );
        if (hit) {
          a.x += hit.nx * hit.pen * 0.5;
          a.z += hit.nz * hit.pen * 0.5;
          b.x -= hit.nx * hit.pen * 0.5;
          b.z -= hit.nz * hit.pen * 0.5;
          a.visual.root.position.set(a.x, a.y, a.z);
          b.visual.root.position.set(b.x, b.y, b.z);
        }
      }
    }
  }

  private spillOilTrap(trapId: string, kickedOnFoot: boolean): void {
    const trap = this.mapData.oilTraps.find((t) => t.id === trapId);
    if (!trap || this.spilledOilTraps.has(trap.id)) return;
    this.spilledOilTraps.add(trap.id);
    // Tip drums sideways onto the road & unleash wide glossy oil slick!
    trap.drumsGroup.rotation.z = trap.side * 1.45;
    trap.drumsGroup.position.set(
      (trap.drumX + trap.slickX) * 0.5,
      trap.drumY + 0.36,
      (trap.drumZ + trap.slickZ) * 0.5
    );
    const scale = kickedOnFoot ? 1.12 : 0.78;
    trap.slickMesh.scale.set(scale, scale * 1.48, 1.0);
    trap.slickMesh.visible = true;
    const reward = kickedOnFoot ? 250 : 100;
    this.playerCash += reward;
    this.sound.playMetalImpact();
    this.spawnSparks(trap.drumX, trap.drumY + 0.65, trap.drumZ, 12, 0x334155);
    this.spawnSmoke(trap.slickX, trap.drumY + 0.4, trap.slickZ, 0x1e293b, 1.5);
    this.showNote(
      kickedOnFoot
        ? `Oil barrels kicked! Wide slick deployed (+$${reward}) — get back in!`
        : `Shot oil drum! Slick deployed (+$${reward})`
    );
  }

  private updateBoulders(dt: number): void {
    const canMove = this.freezeTimeLeft <= 0 && !this.paused && this.mode === 'playing';
    for (const b of this.boulders) {
      if (b.done) continue;
      if (!b.active) {
        if (!canMove) continue;
        // Trigger far ahead so players watch boulders break loose high on the mountainside & roll down!
        let trigger = Math.abs(this.playerTrackS - b.s) < 340 && this.playerTrackS < b.s + 25;
        if (!trigger) {
          for (const c of this.cars) {
            if (!c.destroyed && Math.abs(c.trackS - b.s) < 270 && c.trackS < b.s + 12) {
              trigger = true;
              break;
            }
          }
        }
        if (trigger) {
          b.active = true;
          b.vy = -1.2;
          this.spawnSmoke(b.x, b.y - 0.8, b.z, 0xcab89e, 3.2);
          if (Math.hypot(this.playerX - b.x, this.playerZ - b.z) < 220) {
            this.shakeIntensity = Math.max(this.shakeIntensity, 0.05);
          }
        }
        continue;
      }

      if (!canMove) continue;
      const onMountainSlope = b.lat * b.side > 10.6;
      const moveLat = -b.side * b.rollSpeed * (onMountainSlope ? 1.18 : 1.0) * dt;
      b.lat += moveLat;
      const originLat = b.lat * b.side;
      const slopeFrac = THREE.MathUtils.clamp((originLat - 10.6) / (42.0 - 10.6), 0, 1);
      const floorY = b.roadY + slopeFrac * 22.0 + b.radius * 0.88;
      if (originLat > 10.6) {
        b.y = floorY;
        b.vy = -3.6;
        if (Math.random() < dt * 8.5) {
          this.spawnSmoke(b.x, b.y - b.radius * 0.65, b.z, 0xb8a995, 2.2);
        }
      } else {
        b.vy -= 22 * dt;
        b.y += b.vy * dt;
        if (b.y <= floorY) {
          b.y = floorY;
          if (b.vy < -3.2) {
            b.vy = Math.abs(b.vy) * 0.42;
            this.spawnSparks(b.x, b.roadY + 0.25, b.z, 7, 0xd4c3a3);
            this.spawnSmoke(b.x, b.roadY + 0.4, b.z, 0xc7b9a5, 1.8);
            if (Math.hypot(this.playerX - b.x, this.playerZ - b.z) < 120) {
              this.sound.playMetalImpact();
            }
          } else {
            b.vy = 0;
          }
        }
      }
      b.x += b.nx * moveLat;
      b.z += b.nz * moveLat;
      b.mesh.position.set(b.x, b.y, b.z);
      b.mesh.rotateOnWorldAxis(
        _v1.set(b.tx, 0, b.tz).normalize(),
        (moveLat / Math.max(0.5, b.radius)) * -1.0
      );

      for (const car of this.cars) {
        if (car.destroyed) continue;
        const dx = car.x - b.x;
        const dz = car.z - b.z;
        const dy = Math.abs(car.y + 0.7 - b.y);
        const minD = b.radius + 1.52;
        const d = Math.hypot(dx, dz);
        if (d < minD && dy < b.radius + 1.35) {
          const nx = d > 0.001 ? dx / d : b.nx * -b.side;
          const nz = d > 0.001 ? dz / d : b.nz * -b.side;
          const pen = minD - d;
          car.x += nx * pen;
          car.z += nz * pen;
          const vn = car.vx * nx + car.vz * nz;
          const slam = Math.max(12, Math.abs(vn) + b.rollSpeed * 0.65);
          car.vx += nx * slam * 0.72;
          car.vz += nz * slam * 0.72;
          car.vx *= 0.68;
          car.vz *= 0.68;
          const cfx = -Math.sin(car.yaw);
          const cfz = -Math.cos(car.yaw);
          car.speed = car.vx * cfx + car.vz * cfz;
          car.angVel += (Math.random() - 0.5) * 2.2;
          car.bumpPitch += 0.14;
          car.bumpRoll += -b.side * 0.12;
          const dmg = Math.min(48, 16 + slam * 0.9);
          car.hp = Math.max(15, car.hp - dmg);
          this.spawnSparks(car.x - nx * 0.9, car.y + 0.85, car.z - nz * 0.9, 12, 0xd8c39e);
          if (car.driver === 'player' || car.passenger === 'player') {
            this.shakeIntensity = Math.max(this.shakeIntensity, 0.34);
            this.sound.playMetalImpact();
            if (slam > 24) {
              const tIdx = Math.floor(Math.random() * 4);
              if (!car.poppedTires[tIdx]) {
                car.tireHp[tIdx] = Math.max(0, car.tireHp[tIdx] - 52);
                if (car.tireHp[tIdx] <= 0) {
                  car.poppedTires[tIdx] = true;
                  this.showNote('Boulder blew out a tire!');
                }
              }
            } else {
              this.showNote('Slammed by a rolling boulder!');
            }
          }
        }
      }

      for (const civ of this.civilians) {
        if (civ.destroyed || civ.tumbled) continue;
        const d = Math.hypot(civ.x - b.x, civ.z - b.z);
        if (d < b.radius + 1.55) {
          civ.tumbled = true;
          civ.tumbleTimer = 0;
          civ.vx = b.nx * -b.side * 10;
          civ.vz = b.nz * -b.side * 10;
          civ.vy = 1.6;
          civ.rvx = 0.6;
          civ.rvy = 3.2;
          civ.rvz = 0.6;
        }
      }

      if (b.lat * -b.side > 16.5 || this.playerTrackS > b.s + 260) {
        b.done = true;
        b.mesh.visible = false;
      }
    }
  }

  private updateForkPickups(dt: number, elapsed: number): void {
    if (this.playerTrackS > 345 && this.playerTrackS < 420 && !this.forkHintShown.has('fork1')) {
      this.forkHintShown.add('fork1');
      this.showNote('Fork ahead: RIGHT Backroad skips traffic & rolling boulders!');
    }
    if (this.playerTrackS > 1255 && this.playerTrackS < 1335 && !this.forkHintShown.has('fork2')) {
      this.forkHintShown.add('fork2');
      this.showNote('Fork ahead: LEFT Ridge Bypass skips traffic & boulders!');
    }

    // Subtle hint when near roadside oil drum trap on foot
    if (!this.playerInCarId && this.playerAlive) {
      for (const trap of this.mapData.oilTraps) {
        if (this.spilledOilTraps.has(trap.id)) continue;
        if (Math.hypot(this.playerX - trap.drumX, this.playerZ - trap.drumZ) < 6.5) {
          if (!this.forkHintShown.has(`oil_${trap.id}`)) {
            this.forkHintShown.add(`oil_${trap.id}`);
            this.showNote('Press [E] to kick oil barrels across the road (+$250)!');
          }
        }
      }
    }
    void dt;
    void elapsed;
  }

  private resolveCarCollisions(): void {
    const dims = (c: CarState) =>
      c.kind === 'vip_suv'
        ? { hw: 1.2, hl: 2.65, mass: 2.6 }
        : c.kind === 'cop_cruiser'
          ? { hw: 1.08, hl: 2.42, mass: 1.9 }
          : { hw: 1.06, hl: 2.36, mass: 1.65 };

    for (let i = 0; i < this.cars.length; i++) {
      const a = this.cars[i];
      if (a.destroyed) continue;
      const dA = dims(a);
      const afx = -Math.sin(a.yaw);
      const afz = -Math.cos(a.yaw);
      const arx = Math.cos(a.yaw);
      const arz = -Math.sin(a.yaw);

      for (let j = i + 1; j < this.cars.length; j++) {
        const b = this.cars[j];
        if (b.destroyed) continue;
        if (Math.abs(a.y - b.y) > 2.05) continue;

        const dB = dims(b);
        const dx = a.x - b.x;
        const dz = a.z - b.z;
        // Quick broadphase reject
        if (dx * dx + dz * dz > 36) continue;

        const bfx = -Math.sin(b.yaw);
        const bfz = -Math.cos(b.yaw);
        const brx = Math.cos(b.yaw);
        const brz = -Math.sin(b.yaw);

        // 4-axis SAT (Separating Axis Theorem) for oriented 2D car rectangles!
        const axes: Array<[number, number]> = [
          [arx, arz],
          [afx, afz],
          [brx, brz],
          [bfx, bfz],
        ];
        let minOverlap = Infinity;
        let nx = 0;
        let nz = 0;
        let separated = false;

        for (let k = 0; k < 4; k++) {
          const ax = axes[k][0];
          const az = axes[k][1];
          const projA = dA.hw * Math.abs(arx * ax + arz * az) + dA.hl * Math.abs(afx * ax + afz * az);
          const projB = dB.hw * Math.abs(brx * ax + brz * az) + dB.hl * Math.abs(bfx * ax + bfz * az);
          const dist = dx * ax + dz * az;
          const overlap = projA + projB - Math.abs(dist);
          if (overlap <= 0) {
            separated = true;
            break;
          }
          if (overlap < minOverlap) {
            minOverlap = overlap;
            const sign = dist >= 0 ? 1 : -1;
            nx = ax * sign;
            nz = az * sign;
          }
        }
        if (separated) continue;

        const invMA = 1 / dA.mass;
        const invMB = 1 / dB.mass;
        const invSum = invMA + invMB;

        // Mass-weighted positional separation (heavy VIP SUV barely budges when sideswiped!)
        const sepA = minOverlap * (invMA / invSum) * 1.02;
        const sepB = minOverlap * (invMB / invSum) * 1.02;
        a.x += nx * sepA;
        a.z += nz * sepA;
        b.x -= nx * sepB;
        b.z -= nz * sepB;

        // Contact point between overlapping bumpers/fenders
        const cx = (a.x + b.x) * 0.5;
        const cz = (a.z + b.z) * 0.5;
        const rAx = cx - a.x;
        const rAz = cz - a.z;
        const rBx = cx - b.x;
        const rBz = cz - b.z;

        const rvX = a.vx - b.vx;
        const rvZ = a.vz - b.vz;
        const velAlongNormal = rvX * nx + rvZ * nz;

        if (velAlongNormal < 0) {
          const closingSpeed = -velAlongNormal;
          // Solid metallic bounce: modest restitution so cars slam & grind realistically (not rubber balls!)
          const restitution = closingSpeed > 4.0 ? 0.30 : 0.14;
          const jImp = (-(1 + restitution) * velAlongNormal) / invSum;
          const jx = nx * jImp;
          const jz = nz * jImp;
          a.vx += jx * invMA;
          a.vz += jz * invMA;
          b.vx -= jx * invMB;
          b.vz -= jz * invMB;

          // Tangential sheet-metal scrape friction
          const tx = -nz;
          const tz = nx;
          const vt = rvX * tx + rvZ * tz;
          const jt = THREE.MathUtils.clamp(-vt / invSum, -jImp * 0.24, jImp * 0.24);
          a.vx += tx * jt * invMA;
          a.vz += tz * jt * invMA;
          b.vx -= tx * jt * invMB;
          b.vz -= tz * jt * invMB;

          // Pronounced PIT-maneuver fishtail spin torque when clipping front/rear corners!
          const torqueA = (rAx * jz - rAz * jx) * invMA * 0.165;
          const torqueB = -(rBx * jz - rBz * jx) * invMB * 0.165;
          a.angVel = THREE.MathUtils.clamp(a.angVel + torqueA, -4.8, 4.8);
          b.angVel = THREE.MathUtils.clamp(b.angVel + torqueB, -4.8, 4.8);

          // Sync forward speeds immediately so HUD & engine feel respond instantly
          a.speed = a.vx * afx + a.vz * afz;
          b.speed = b.vx * bfx + b.vz * bfz;

          // Physical chassis roll & pitch jolts in each car's local frame
          const sideA = nx * arx + nz * arz;
          const fwdA = nx * afx + nz * afz;
          const sideB = -nx * brx - nz * brz;
          const fwdB = -nx * bfx - nz * bfz;
          const jolt = Math.min(0.18, closingSpeed * 0.012);
          a.bumpRoll += sideA * jolt;
          a.bumpPitch += -fwdA * jolt * 0.8;
          b.bumpRoll += sideB * jolt;
          b.bumpPitch += -fwdB * jolt * 0.8;

          if (closingSpeed > 2.2) {
            const sparkCount = Math.min(10, 3 + Math.round(closingSpeed * 0.45));
            this.spawnSparks(cx, Math.max(a.y, b.y) + 0.85, cz, sparkCount, 0xffd166);
            if (closingSpeed > 7) {
              this.spawnSmoke(cx, Math.max(a.y, b.y) + 0.78, cz, 0xd8d6d0, 1.0);
            }
          }

          if (a.driver === 'player' || b.driver === 'player' || a.passenger === 'player' || b.passenger === 'player') {
            this.shakeIntensity = Math.max(
              this.shakeIntensity,
              Math.min(0.28, 0.05 + closingSpeed * 0.013)
            );
            if (closingSpeed > 1.8) this.sound.playMetalImpact();
          }

          // Realistic ram damage scaled by actual closing speed (never cheap instant explosions!)
          if (a.team !== b.team && closingSpeed > 3.5) {
            const ramDmg = (closingSpeed - 3.5) * 1.15;
            a.hp = Math.max(15, a.hp - ramDmg * (invMA / invSum) * 1.2);
            b.hp = Math.max(15, b.hp - ramDmg * (invMB / invSum) * 1.2);
          }
        }
      }
    }
  }

  private sampleRoadSurface(
    trackS: number,
    lateral: number,
    speed: number,
    onFork: boolean,
    baseY: number,
    baseSlopePitch: number
  ): {
    height: number;
    baseY: number;
    slopePitch: number;
    launchBoost: number;
    inGap: boolean;
    bridgeS: number;
    onRamp: boolean;
    rampProgress: number;
  } {
    if (onFork) {
      return {
        height: baseY,
        baseY,
        slopePitch: baseSlopePitch,
        launchBoost: 0,
        inGap: false,
        bridgeS: 0,
        onRamp: false,
        rampProgress: 0,
      };
    }

    // Check curve-aligned stunt jump ramps
    for (const r of this.mapData.ramps) {
      if (
        trackS >= r.sStart - 0.6 &&
        trackS <= r.sEnd + 0.6 &&
        lateral >= r.latMin - 1.1 &&
        lateral <= r.latMax + 1.1
      ) {
        const len = r.sEnd - r.sStart;
        const progress = THREE.MathUtils.clamp((trackS - r.sStart) / len, 0, 1);
        const h = baseY + progress * progress * r.height;
        const slopePitch = baseSlopePitch + Math.atan2(2 * progress * r.height, len);
        const launchBoost = progress > 0.78 && Math.abs(speed) > 10 ? r.boostY : 0;
        return {
          height: h,
          baseY,
          slopePitch,
          launchBoost,
          inGap: false,
          bridgeS: 0,
          onRamp: true,
          rampProgress: progress,
        };
      }
    }

    // Check animated drawbridges (elevated leaves become canal stunt ramps!)
    for (const b of this.mapData.drawbridges as DrawbridgeState[]) {
      const localS = trackS - b.sCenter;
      if (Math.abs(localS) < b.halfSpan && Math.abs(lateral) < 10.6) {
        if (b.angle < 0.08) {
          // Match deck leaf pivot top height (+0.08m) so tires sit flush on closed bridge asphalt!
          return {
            height: b.centerY + 0.08,
            baseY: b.centerY + 0.08,
            slopePitch: 0,
            launchBoost: 0,
            inGap: false,
            bridgeS: b.sCenter,
            onRamp: false,
            rampProgress: 0,
          };
        }
        const distFromEdge = b.halfSpan - Math.abs(localS);
        const leafReach = b.leafLength * Math.cos(b.angle);
        if (distFromEdge <= leafReach) {
          const h = b.centerY + 0.08 + distFromEdge * Math.tan(b.angle);
          const progress = THREE.MathUtils.clamp(distFromEdge / Math.max(1, leafReach), 0, 1);
          const nearTip = progress > 0.78;
          return {
            height: h,
            baseY: b.centerY + 0.08,
            slopePitch: b.angle * (localS < 0 ? 1 : -1),
            launchBoost: nearTip && Math.abs(speed) > 8 ? 14.5 + b.angle * 8 : 0,
            inGap: false,
            bridgeS: b.sCenter,
            onRamp: true,
            rampProgress: progress,
          };
        }
        // Center open gap over the river boat!
        return {
          height: b.centerY,
          baseY: b.centerY,
          slopePitch: 0,
          launchBoost: 0,
          inGap: true,
          bridgeS: b.sCenter,
          onRamp: false,
          rampProgress: 0,
        };
      }
    }

    return {
      height: baseY,
      baseY,
      slopePitch: baseSlopePitch,
      launchBoost: 0,
      inGap: false,
      bridgeS: 0,
      onRamp: false,
      rampProgress: 0,
    };
  }

  private updateCarVisualEffects(elapsed: number): void {
    const camPos = this.camera.position;
    for (const car of this.cars) {
      if (car.visual.lightRedMat && car.visual.lightBlueMat) {
        const active = car.sirenOn && !car.destroyed;
        if (active) {
          const flash = Math.sin(elapsed * 15 + car.sirenPhase) > 0;
          car.visual.lightRedMat.emissiveIntensity = flash ? 3.5 : 0.25;
          car.visual.lightBlueMat.emissiveIntensity = flash ? 0.25 : 3.5;
          if (car.visual.beaconRed) car.visual.beaconRed.intensity = flash ? 4.4 : 0;
          if (car.visual.beaconBlue) car.visual.beaconBlue.intensity = flash ? 0 : 4.4;
        } else {
          car.visual.lightRedMat.emissiveIntensity = 0.25;
          car.visual.lightBlueMat.emissiveIntensity = 0.25;
          if (car.visual.beaconRed) car.visual.beaconRed.intensity = 0;
          if (car.visual.beaconBlue) car.visual.beaconBlue.intensity = 0;
        }
      }

      // Show visible seated driver (even when player rides as VIP passenger!) & seated VIP passenger
      const playerDriverCockpit =
        car.driver === 'player' && this.carCameraMode === 'cockpit' && this.mode !== 'menu';
      const playerPaxCockpit =
        car.passenger === 'player' && this.carCameraMode === 'cockpit' && this.mode !== 'menu';
      car.visual.driverGroup.visible = Boolean(car.driver) && !playerDriverCockpit;
      car.visual.passengerGroup.visible = Boolean(car.passenger) && !playerPaxCockpit;

      // In first-person cockpit view, use the smooth panoramic cockpit enclosure (zero jagged GLB close-up edges);
      // on chase view and every other car, display the full real 3D GLB model with glossy see-through windows & visible occupants.
      const isPlayerCockpit =
        car.id === this.playerInCarId &&
        this.carCameraMode === 'cockpit' &&
        this.playerAlive &&
        this.mode !== 'menu';
      // Decay occupant hit-flinch timers
      car.driverHitFlash = Math.max(0, car.driverHitFlash - 0.055);
      car.paxHitFlash = Math.max(0, car.paxHitFlash - 0.055);

      // Animate seated 3D driver & VIP with breathing bob, steering lean, bump sway & crisp hit flinch!
      const speedNorm = Math.min(1, Math.abs(car.speed) / 28);
      const bob = Math.sin(elapsed * (3.2 + speedNorm * 4.5) + car.sirenPhase) * (0.012 + speedNorm * 0.014);
      const steerLean = car.steerAngle * -0.14;
      const drvFlinchPitch = car.driverHitFlash * 0.42;
      const drvFlinchRoll = car.driverHitFlash * (Math.sin(elapsed * 48) * 0.22);

      if (car.drvLeanFlashTimer > 0) {
        car.drvLeanFlashTimer = Math.max(0, car.drvLeanFlashTimer - 0.016);
        if (car.drvLeanFlashTimer <= 0 && car.drvLeanFlash) car.drvLeanFlash.visible = false;
      }
      if (car.paxLeanFlashTimer > 0) {
        car.paxLeanFlashTimer = Math.max(0, car.paxLeanFlashTimer - 0.016);
        if (car.paxLeanFlashTimer <= 0 && car.paxLeanFlash) car.paxLeanFlash.visible = false;
      }

      if (!playerDriverCockpit && car.driver && !car.destroyed) {
        const windowLeanX = car.leanSide < 0 ? -1.20 : 1.20;
        const leanX = (windowLeanX - car.leanBaseX) * car.leanAmount;
        const leanY = car.leanAmount * 0.20;
        car.visual.driverGroup.position.set(
          car.leanGroupOffX + leanX,
          car.leanGroupOffY + leanY + bob - car.driverHitFlash * 0.06,
          car.leanGroupOffZ
        );
        // Aim upper body sharply sideways/rearward when peeking out the window!
        car.visual.driverGroup.rotation.set(
          drvFlinchPitch,
          car.leanAmount * (car.leanSide < 0 ? 1.85 : -1.85) + Math.sin(elapsed * 1.8 + car.sirenPhase) * 0.05,
          steerLean + car.leanAmount * (car.leanSide < 0 ? 0.14 : -0.14) + drvFlinchRoll
        );
        car.visual.driverHeadHitbox.position.set(
          car.leanBaseX + leanX,
          car.leanBaseY + 0.72 + leanY,
          car.leanBaseZ - 0.02
        );
        car.visual.driverBodyHitbox.position.set(
          car.leanBaseX + leanX,
          car.leanBaseY + 0.30 + leanY,
          car.leanBaseZ
        );
        if (car.drvLeanGun) {
          car.drvLeanGun.visible = car.leanAmount > 0.35;
          car.drvLeanGun.position.set(
            -0.42 + (car.leanSide < 0 ? -0.18 : 0.18),
            (car.kind === 'vip_suv' ? 0.72 : 0.56) + 0.56,
            (car.kind === 'vip_suv' ? 0.18 : 0.28) - 0.18
          );
        }
      } else {
        car.visual.driverGroup.rotation.set(0, 0, 0);
        if (car.drvLeanGun) car.drvLeanGun.visible = false;
      }

      if (!playerPaxCockpit && car.passenger && !car.destroyed) {
        const paxBob = Math.sin(elapsed * 2.8 + car.sirenPhase + 1.4) * (0.013 + speedNorm * 0.012);
        const paxWindowLeanX = car.paxLeanSide < 0 ? -1.18 : 1.18;
        const pLeanX = (paxWindowLeanX - car.paxBaseX) * car.paxLeanAmount;
        const pLeanY = car.paxLeanAmount * 0.18;
        car.visual.passengerGroup.position.set(
          car.paxGroupOffX + pLeanX,
          car.paxGroupOffY + pLeanY + paxBob - car.paxHitFlash * 0.06,
          car.paxGroupOffZ
        );
        car.visual.passengerGroup.rotation.set(
          car.paxHitFlash * 0.44,
          car.paxLeanAmount * (car.paxLeanSide < 0 ? 1.85 : -1.85) + Math.sin(elapsed * 1.3 + car.sirenPhase) * 0.08,
          steerLean * 0.8 + car.paxLeanAmount * (car.paxLeanSide < 0 ? 0.14 : -0.14) + car.paxHitFlash * 0.2
        );
        car.visual.passengerHeadHitbox.position.set(
          car.paxBaseX + pLeanX,
          car.paxBaseY + 0.70 + pLeanY,
          car.paxBaseZ - 0.02
        );
        car.visual.passengerBodyHitbox.position.set(
          car.paxBaseX + pLeanX,
          car.paxBaseY + 0.30 + pLeanY,
          car.paxBaseZ
        );
        if (car.paxLeanGun) {
          car.paxLeanGun.visible = car.paxLeanAmount > 0.35;
        }
      } else if (car.paxLeanGun) {
        car.paxLeanGun.visible = false;
      }

      if (car.visual.gltfRoot) {
        car.visual.gltfRoot.visible = !isPlayerCockpit;
        car.visual.exteriorRoof.visible = false;
        car.visual.cockpitGroup.visible = isPlayerCockpit;
        if (car.visual.gltfGlassMat) {
          car.visual.gltfGlassMat.opacity = 0.08;
        }
      } else {
        car.visual.exteriorRoof.visible = !isPlayerCockpit;
        car.visual.cockpitGroup.visible = true;
      }

      // Keep 3D fallback sprite hidden when razor-sharp 2D HUD overlay is active
      const occupiedByOther =
        (Boolean(car.driver) && car.driver !== 'player') ||
        (Boolean(car.passenger) && car.passenger !== 'player');
      const showMarker =
        !this.markerLayer &&
        this.mode !== 'menu' &&
        !car.destroyed &&
        occupiedByOther &&
        car.passenger !== 'player';
      car.visual.markerSprite.visible = showMarker;
      if (showMarker) {
        const dist = camPos.distanceTo(car.visual.root.position);
        const s = THREE.MathUtils.clamp(dist * 0.056, 1.1, 14.0);
        car.visual.markerSprite.scale.set(s, s, 1);
      }
    }
  }

  private updateScreenMarkers(): void {
    const layer = this.markerLayer;
    if (!layer) return;

    const showAll = (this.mode === 'playing' || this.mode === 'round_end') && !this.paused && !this.buyOpen;
    const width = layer.clientWidth || window.innerWidth;
    const height = layer.clientHeight || window.innerHeight;
    const camPos = this.camera.position;
    const padX = 52;
    const padTop = 76;
    const padBot = 92;

    const seen = new Set<string>();

    if (showAll) {
      for (const car of this.cars) {
        if (car.destroyed) continue;
        // Don't draw marker on the player's own vehicle (whether driving OR riding as VIP passenger!)
        if (car.driver === 'player' || car.passenger === 'player') continue;
        if (!car.driver && !car.passenger) continue;
        seen.add(car.id);

        let node = this.markerNodes.get(car.id);
        const isEnemy = car.team !== this.playerTeam;
        const activeVipCarForMarker = this.getActiveVipCar();
        const isVip = Boolean(activeVipCarForMarker && car.id === activeVipCarForMarker.id);
        // VIP marker is always vivid orange (#f97316) so it stands out immediately from red enemies & blue allies!
        const color = isVip ? '#f97316' : isEnemy ? '#ef4444' : '#38bdf8';
        const label = isVip ? 'VIP' : isEnemy ? (car.team === 'robbers' ? 'ROBBER' : 'COP') : 'ALLY';

        if (!node) {
          node = document.createElement('div');
          node.style.cssText =
            'position:absolute;top:0;left:0;pointer-events:none;transform:translate(-50%,-100%);display:flex;flex-direction:column;align-items:center;will-change:transform;';
          const arrowW = isVip ? 24 : 20;
          const arrowH = isVip ? 16 : 14;
          node.innerHTML = `<div class="mk-label" style="font-size:${isVip ? 11 : 10}px;font-weight:800;letter-spacing:0.06em;line-height:1;padding:2px 6px;border-radius:3px;color:#fff;background:rgba(10,14,20,0.86);border:${isVip ? 2 : 1}px solid ${color};text-shadow:0 1px 2px #000;white-space:nowrap;"></div><svg width="${arrowW}" height="${arrowH}" viewBox="0 0 20 14" style="display:block;margin-top:1px;filter:drop-shadow(0 1px 2px rgba(0,0,0,0.9));"><polygon points="2,1 18,1 10,13" fill="${color}" stroke="#0a0e14" stroke-width="2" stroke-linejoin="round"/></svg>`;
          layer.appendChild(node);
          this.markerNodes.set(car.id, node);
        }

        const roofOffset = isVip ? 2.85 : 2.35;
        this._proj.set(car.x, car.y + roofOffset, car.z);
        const dist = Math.round(camPos.distanceTo(this._proj));

        // Project into NDC space (-1..+1)
        this._proj.project(this.camera);
        const behind = this._proj.z > 1 || this._proj.z < -1;
        let sx = (this._proj.x * 0.5 + 0.5) * width;
        let sy = (-this._proj.y * 0.5 + 0.5) * height;

        if (behind) {
          sx = width - sx;
          sy = height - padBot;
        }

        const clamped = behind || sx < padX || sx > width - padX || sy < padTop || sy > height - padBot;
        if (clamped) {
          sx = THREE.MathUtils.clamp(sx, padX, width - padX);
          sy = THREE.MathUtils.clamp(sy, padTop, height - padBot);
        }

        const labelEl = node.firstElementChild as HTMLElement;
        labelEl.textContent = behind ? `${label} · ${dist}m ↓` : `${label} · ${dist}m`;
        labelEl.style.borderColor = color;
        labelEl.style.color = isVip ? '#ffedd5' : '#ffffff';

        const svgEl = node.lastElementChild as SVGElement;
        svgEl.style.opacity = clamped ? '0.82' : '1';
        const poly = svgEl.firstElementChild as SVGPolygonElement;
        poly.setAttribute('fill', color);

        node.style.display = 'flex';
        node.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
        node.style.opacity = isVip || isEnemy ? (clamped ? '0.92' : '1') : clamped ? '0.68' : '0.95';
      }

      // Also display floating tactical markers above dismounted cops & robbers fighting on foot!
      for (const bot of this.bots) {
        if (!bot.alive || bot.inCarId) continue;
        const markerKey = `bot_${bot.id}`;
        seen.add(markerKey);

        let node = this.markerNodes.get(markerKey);
        const isEnemy = bot.team !== this.playerTeam;
        const isVip = bot.isVip;
        const color = isVip ? '#f97316' : isEnemy ? '#ef4444' : '#38bdf8';
        const label = isVip ? 'VIP' : isEnemy ? (bot.team === 'robbers' ? 'ROBBER' : 'COP') : 'ALLY';

        if (!node) {
          node = document.createElement('div');
          node.style.cssText =
            'position:absolute;top:0;left:0;pointer-events:none;transform:translate(-50%,-100%);display:flex;flex-direction:column;align-items:center;will-change:transform;';
          node.innerHTML = `<div class="mk-label" style="font-size:10px;font-weight:800;letter-spacing:0.06em;line-height:1;padding:2px 6px;border-radius:3px;color:#fff;background:rgba(10,14,20,0.86);border:1px solid ${color};text-shadow:0 1px 2px #000;white-space:nowrap;"></div><svg width="18" height="12" viewBox="0 0 20 14" style="display:block;margin-top:1px;filter:drop-shadow(0 1px 2px rgba(0,0,0,0.9));"><polygon points="2,1 18,1 10,13" fill="${color}" stroke="#0a0e14" stroke-width="2" stroke-linejoin="round"/></svg>`;
          layer.appendChild(node);
          this.markerNodes.set(markerKey, node);
        }

        const sp = this.mapData.findClosestTrackPoint(bot.x, bot.z, bot.trackS);
        const surf = this.sampleRoadSurface(sp.sample.s, sp.lateral, 0, sp.onFork, sp.roadY, sp.slopePitch);
        this._proj.set(bot.x, surf.height + 2.25, bot.z);
        const dist = Math.round(camPos.distanceTo(this._proj));

        this._proj.project(this.camera);
        const behind = this._proj.z > 1 || this._proj.z < -1;
        let sx = (this._proj.x * 0.5 + 0.5) * width;
        let sy = (-this._proj.y * 0.5 + 0.5) * height;
        if (behind) {
          sx = width - sx;
          sy = height - padBot;
        }
        const clamped = behind || sx < padX || sx > width - padX || sy < padTop || sy > height - padBot;
        if (clamped) {
          sx = THREE.MathUtils.clamp(sx, padX, width - padX);
          sy = THREE.MathUtils.clamp(sy, padTop, height - padBot);
        }
        const labelEl = node.firstElementChild as HTMLElement;
        labelEl.textContent = behind ? `${label} · ${dist}m ↓` : `${label} · ${dist}m`;
        labelEl.style.borderColor = color;
        const svgEl = node.lastElementChild as SVGElement;
        svgEl.style.opacity = clamped ? '0.82' : '1';
        const poly = svgEl.firstElementChild as SVGPolygonElement;
        poly.setAttribute('fill', color);
        node.style.display = 'flex';
        node.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
        node.style.opacity = isEnemy || isVip ? '0.96' : '0.84';
      }
    }

    this.markerNodes.forEach((node, id) => {
      if (!seen.has(id)) {
        node.style.display = 'none';
      }
    });
  }

  private dismountBotFromCar(bot: BotState, car: CarState, note?: string): void {
    const rx = Math.cos(car.yaw);
    const rz = -Math.sin(car.yaw);
    const side = car.driver === bot.id ? -1 : 1;
    const rawX = car.x + rx * side * 2.15;
    const rawZ = car.z + rz * side * 2.15;
    const info = this.mapData.findClosestTrackPoint(rawX, rawZ, car.trackS);
    const localLat =
      (rawX - info.clampCenterX) * info.clampNx + (rawZ - info.clampCenterZ) * info.clampNz;
    const clampedLat = THREE.MathUtils.clamp(localLat, info.clampMinLat + 0.9, info.clampMaxLat - 0.9);
    bot.x = info.clampCenterX + info.clampNx * clampedLat;
    bot.z = info.clampCenterZ + info.clampNz * clampedLat;
    bot.trackS = info.sample.s;
    bot.yaw = car.yaw;
    bot.inCarId = null;
    bot.onFootTime = 0;
    bot.dismountCooldown = bot.isVip ? 5.5 : 8.5 + Math.random() * 4.5;
    bot.aiMode = bot.isVip ? 'rescue_car' : 'cover';
    bot.aiDecisionTimer = 0.2;
    bot.coverCarId = car.id;
    bot.coverSide = side;
    if (car.driver === bot.id) car.driver = null;
    if (car.passenger === bot.id) car.passenger = null;
    car.leanTarget = 0;
    car.leanAmount = 0;
    car.paxLeanAmount = 0;
    const surf = this.sampleRoadSurface(info.sample.s, clampedLat, 0, info.onFork, info.roadY, info.slopePitch);
    bot.visual.root.position.set(bot.x, surf.height, bot.z);
    bot.visual.root.rotation.set(0, bot.yaw, 0);
    bot.visual.root.scale.set(1, 1, 1);
    bot.visual.root.visible = bot.alive;
    this.sound.playCarDoor();
    if (note) this.showNote(note);
  }

  private remountBotToCar(bot: BotState, car: CarState, asPassenger = false): void {
    bot.inCarId = car.id;
    bot.onFootTime = 0;
    bot.dismountCooldown = bot.isVip ? 6.5 : 10.0 + Math.random() * 5.0;
    bot.aiMode = 'drive';
    bot.isCrouching = false;
    if (asPassenger && !car.passenger) {
      car.passenger = bot.id;
      if (bot.isVip) {
        this.attachVipPassengerVisual(car);
        this.showNote('Escort cruiser picked up the VIP! Heading to helipad!');
      }
    } else if (!car.driver) {
      car.driver = bot.id;
      if (bot.isVip) {
        this.showNote('VIP hijacked an escort cruiser! Stop them!');
      }
    } else if (!car.passenger) {
      car.passenger = bot.id;
      if (bot.isVip) {
        this.attachVipPassengerVisual(car);
        this.showNote('Escort cruiser picked up the VIP! Heading to helipad!');
      }
    }
    bot.x = car.x;
    bot.z = car.z;
    bot.yaw = car.yaw;
    bot.visual.root.visible = false;
    bot.visual.root.scale.set(1, 1, 1);
    if (bot.muzzleFlashMesh) bot.muzzleFlashMesh.visible = false;
    this.sound.playCarDoor();
  }

  private updateBots(dt: number): void {
    if (this.freezeTimeLeft > 0) return;

    const vipBot = this.getVipBot();
    const vipOnFoot = Boolean(vipBot && !vipBot.inCarId);

    let dismountedCopsCount = this.bots.filter(
      (b) => b.alive && !b.inCarId && b.team === 'cops' && !b.isVip
    ).length;

    for (const bot of this.bots) {
      if (!bot.alive) continue;
      bot.dismountCooldown = Math.max(0, bot.dismountCooldown - dt);
      bot.hitFlash = Math.max(0, bot.hitFlash - dt * 4.5);
      bot.aiDecisionTimer = Math.max(0, bot.aiDecisionTimer - dt);
      bot.burstPause = Math.max(0, bot.burstPause - dt);
      if (bot.muzzleFlashTimer > 0) {
        bot.muzzleFlashTimer -= dt;
        if (bot.muzzleFlashTimer <= 0 && bot.muzzleFlashMesh) {
          bot.muzzleFlashMesh.visible = false;
        }
      }

      let botY = 0;
      let currentCar: CarState | undefined;
      if (bot.inCarId) {
        const car = this.cars.find((c) => c.id === bot.inCarId && !c.destroyed);
        if (car) {
          currentCar = car;
          bot.x = car.x;
          bot.z = car.z;
          bot.trackS = car.trackS;
          bot.yaw = car.yaw;
          botY = car.y;
        } else {
          bot.inCarId = null;
          bot.onFootTime = 0;
          bot.aiMode = bot.isVip ? 'rescue_car' : 'cover';
          const sp = this.mapData.findClosestTrackPoint(bot.x, bot.z, bot.trackS);
          bot.trackS = sp.sample.s;
          const surf = this.sampleRoadSurface(sp.sample.s, sp.lateral, 0, sp.onFork, sp.roadY, sp.slopePitch);
          botY = surf.height;
          bot.visual.root.position.set(bot.x, botY, bot.z);
          bot.visual.root.visible = true;
        }
      } else {
        bot.onFootTime += dt;
        const sp = this.mapData.findClosestTrackPoint(bot.x, bot.z, bot.trackS);
        bot.trackS = sp.sample.s;
        const surf = this.sampleRoadSurface(sp.sample.s, sp.lateral, 0, sp.onFork, sp.roadY, sp.slopePitch);
        botY = surf.height;
        bot.visual.root.visible = true;
      }

      // Acquire nearest rival target within realistic highway drive-by range (never through trees/hills!)
      let target: { x: number; y: number; z: number; isPlayer: boolean; bot?: BotState; car?: CarState } | null = null;
      const maxEngageDist = bot.isVip ? 74 : bot.weapon === 'rifle' ? 110 : bot.weapon === 'shotgun' ? 52 : 92;
      let bestDist = maxEngageDist;
      let trueDist = maxEngageDist;

      if (bot.team !== this.playerTeam && this.playerAlive) {
        const d = Math.hypot(this.playerX - bot.x, this.playerZ - bot.z);
        if (d < bestDist && this.hasLineOfSight(bot.x, botY + 1.5, bot.z, this.playerX, this.playerY + 1.4, this.playerZ)) {
          bestDist = d;
          trueDist = d;
          const pCar = this.playerInCarId ? this.cars.find((c) => c.id === this.playerInCarId) : undefined;
          target = { x: this.playerX, y: this.playerY + 1.4, z: this.playerZ, isPlayer: true, car: pCar };
        }
      }

      for (const other of this.bots) {
        if (!other.alive || other.team === bot.team) continue;
        const d = Math.hypot(other.x - bot.x, other.z - bot.z);
        const weight = other.isVip ? 0.72 : 1.0;
        const oCar = other.inCarId ? this.cars.find((c) => c.id === other.inCarId) : undefined;
        const otherY = oCar ? oCar.y : botY;
        if (d < maxEngageDist && d * weight < bestDist && this.hasLineOfSight(bot.x, botY + 1.5, bot.z, other.x, otherY + 1.4, other.z)) {
          bestDist = d * weight;
          trueDist = d;
          target = { x: other.x, y: otherY + 1.4, z: other.z, isPlayer: false, bot: other, car: oCar };
        }
      }

      // Fair tactical firing arcs for vehicles (BOTH drivers AND VIP/passengers lean out the window!)
      const shooterCar = currentCar;
      let canFireFromAngle = true;
      let muzzleX = bot.x;
      let muzzleY = botY + 1.52;
      let muzzleZ = bot.z;

      if (shooterCar && target) {
        const fx = -Math.sin(shooterCar.yaw);
        const fz = -Math.cos(shooterCar.yaw);
        const rx = Math.cos(shooterCar.yaw);
        const rz = -Math.sin(shooterCar.yaw);
        const toX = target.x - shooterCar.x;
        const toZ = target.z - shooterCar.z;
        const dLen = Math.hypot(toX, toZ) || 1;
        const fwdDot = (toX * fx + toZ * fz) / dLen;
        const sideDot = (toX * rx + toZ * rz) / dLen;
        const relAngle = Math.acos(THREE.MathUtils.clamp(fwdDot, -1, 1));

        if (shooterCar.driver === bot.id) {
          if (relAngle <= 0.65) {
            shooterCar.leanTarget = 0;
            muzzleX = shooterCar.x + fx * 1.18 - rx * 0.36;
            muzzleZ = shooterCar.z + fz * 1.18 - rz * 0.36;
          } else {
            // FULL 360° RISK/REWARD WINDOW LEAN: drivers can peek all the way out to shoot straight behind them,
            // exposing their head & torso outside the door for full unmitigated damage!
            shooterCar.leanSide = Math.abs(sideDot) < 0.08 ? -1 : sideDot >= 0 ? 1 : -1;
            shooterCar.leanTarget = 1;
            shooterCar.leanHoldTimer = 1.35;
            if (shooterCar.leanAmount < 0.45) {
              canFireFromAngle = false;
            } else {
              muzzleX = shooterCar.x + rx * shooterCar.leanSide * 1.48 - fx * (relAngle > 2.2 ? 0.38 : 0);
              muzzleZ = shooterCar.z + rz * shooterCar.leanSide * 1.48 - fz * (relAngle > 2.2 ? 0.38 : 0);
              muzzleY = botY + 1.54;
            }
          }
        } else if (shooterCar.passenger === bot.id) {
          // VIP (or passenger) leans all the way out the opposite/facing side window to shoot straight back too!
          shooterCar.paxLeanSide = Math.abs(sideDot) < 0.08 ? 1 : sideDot >= 0 ? 1 : -1;
          const targetLean = relAngle > 0.4 ? 1 : 0.3;
          shooterCar.paxLeanAmount = THREE.MathUtils.damp(shooterCar.paxLeanAmount, targetLean, 8.5, dt);
          if (shooterCar.paxLeanAmount > 0.4 || relAngle <= 0.65) {
            muzzleX = shooterCar.x + rx * shooterCar.paxLeanSide * (shooterCar.paxLeanAmount > 0.4 ? 1.44 : 0.42) - fx * (relAngle > 2.2 ? 0.35 : 0);
            muzzleZ = shooterCar.z + rz * shooterCar.paxLeanSide * (shooterCar.paxLeanAmount > 0.4 ? 1.44 : 0.42) - fz * (relAngle > 2.2 ? 0.35 : 0);
            muzzleY = botY + 1.54;
          } else {
            canFireFromAngle = false;
          }
        }
      } else if (shooterCar) {
        if (shooterCar.driver === bot.id) {
          if (shooterCar.leanHoldTimer > 0) shooterCar.leanHoldTimer -= dt;
          else shooterCar.leanTarget = 0;
        }
        if (shooterCar.passenger === bot.id) {
          shooterCar.paxLeanAmount = THREE.MathUtils.damp(shooterCar.paxLeanAmount, 0, 5.5, dt);
        }
      }

      if (shooterCar && shooterCar.driver === bot.id) {
        shooterCar.leanAmount = THREE.MathUtils.damp(shooterCar.leanAmount, shooterCar.leanTarget, 7.2, dt);
      }

      // --- ORGANIC DISMOUNT LOGIC (no more hardcoded cop always jumping out at the same spot!) ---
      if (currentCar && bot.dismountCooldown <= 0) {
        const poppedCount = currentCar.poppedTires.filter(Boolean).length;
        const hpRatio = currentCar.hp / Math.max(1, currentCar.maxHp);
        const carDisabled =
          poppedCount >= (bot.isVip ? 3 : 2) ||
          hpRatio <= (bot.isVip ? 0.28 : 0.34);
        const vipDriverDead = bot.isVip && !currentCar.driver && Math.abs(currentCar.speed) < 5.5;
        const hasHealthyRescue = this.cars.some(
          (c) => c.team === 'cops' && !c.destroyed && c.id !== currentCar!.id && c.hp > 90 && (!c.passenger || !c.driver)
        );
        const vipBailOut = bot.isVip && (carDisabled || vipDriverDead) && (hasHealthyRescue || Math.abs(currentCar.speed) < 10);
        const supportVipOnFoot =
          !bot.isVip &&
          bot.team === 'cops' &&
          vipOnFoot &&
          vipBot &&
          dismountedCopsCount < 1 &&
          Math.hypot(currentCar.x - vipBot.x, currentCar.z - vipBot.z) < 42 &&
          Math.abs(currentCar.speed) < 12;
        // Never jump out of a healthy car randomly during a highway chase!
        // Only exit when crippled, VIP bails out, or 1 escort steps out to protect a VIP on foot nearby.
        if (vipBailOut || (carDisabled && (target ? trueDist < 80 : true)) || supportVipOnFoot) {
          const note = bot.isVip
            ? 'VIP bailed out! Escorts moving in for pickup!'
            : undefined;
          this.dismountBotFromCar(bot, currentCar, note);
          if (bot.team === 'cops' && !bot.isVip) dismountedCopsCount += 1;
          currentCar = undefined;
          const spNow = this.mapData.findClosestTrackPoint(bot.x, bot.z, bot.trackS);
          bot.trackS = spNow.sample.s;
          const surfNow = this.sampleRoadSurface(spNow.sample.s, spNow.lateral, 0, spNow.onFork, spNow.roadY, spNow.slopePitch);
          botY = surfNow.height;
          muzzleX = bot.x;
          muzzleY = botY + 1.48;
          muzzleZ = bot.z;
          canFireFromAngle = true;
        }
      } else if (!bot.inCarId) {
        // === SMART ON-FOOT TACTICAL AI (VIP pickup, cover, crouch, advance, flank, retreat, remount) ===
        let bestTeamCar: CarState | null = null;
        let bestTeamCarDist = Infinity;
        for (const c of this.cars) {
          if (c.team !== bot.team || c.destroyed || c.hp <= 85) continue;
          if (c.poppedTires.filter(Boolean).length >= 3) continue;
          const openSeat = bot.isVip
            ? (!c.passenger && c.driver !== 'player') || (!c.driver && c.passenger !== 'player')
            : !c.driver;
          if (!openSeat) continue;
          const d = Math.hypot(c.x - bot.x, c.z - bot.z);
          if (d < bestTeamCarDist) {
            bestTeamCarDist = d;
            bestTeamCar = c;
          }
        }

        // VIP or returning bot physically boards when reaching the vehicle!
        const boardDist = bot.isVip ? 7.2 : 4.8;
        if (bestTeamCar && bestTeamCarDist < boardDist && Math.abs(bestTeamCar.speed) < 13.5 && (bot.isVip || bot.onFootTime > 3.5)) {
          const asPax = bot.isVip && Boolean(bestTeamCar.driver) && !bestTeamCar.passenger;
          this.remountBotToCar(bot, bestTeamCar, asPax);
          botY = bestTeamCar.y;
          continue;
        }

        // Re-evaluate high-level tactical intent periodically
        if (bot.aiDecisionTimer <= 0) {
          bot.aiDecisionTimer = 0.85 + Math.random() * 0.9;
          const hpFrac = bot.hp / Math.max(1, bot.maxHp);
          if (bot.isVip) {
            bot.aiMode = bestTeamCar ? 'rescue_car' : 'escort_heli';
          } else if (bestTeamCar && (!target || trueDist > 68 || (bot.onFootTime > 9.5 && trueDist > 34))) {
            bot.aiMode = 'rescue_car';
          } else if (hpFrac < 0.36 && target) {
            bot.aiMode = 'retreat';
          } else if (target && trueDist > bot.desiredDist + 9) {
            bot.aiMode = Math.random() < 0.55 ? 'advance' : 'flank';
          } else if (target && Math.random() < 0.5) {
            bot.aiMode = 'cover';
          } else {
            bot.aiMode = Math.random() < 0.5 ? 'flank' : 'advance';
          }
          // Pick closest sturdy vehicle for cover when entering cover mode
          if (bot.aiMode === 'cover') {
            let bestCovDist = 26;
            bot.coverCarId = null;
            for (const c of this.cars) {
              const d = Math.hypot(c.x - bot.x, c.z - bot.z);
              if (d < bestCovDist) {
                bestCovDist = d;
                bot.coverCarId = c.id;
              }
            }
            bot.coverSide = Math.random() > 0.5 ? 1 : -1;
          }
        }

        // Compute desired movement goal (goalX, goalZ) based on active tactical mode
        let goalX = bot.x;
        let goalZ = bot.z;
        let moveSpeed = 4.2;
        let wantMove = false;
        let crouchNow = false;

        if (bot.aiMode === 'rescue_car' && bestTeamCar) {
          goalX = bestTeamCar.x;
          goalZ = bestTeamCar.z;
          moveSpeed = bot.isVip ? 6.4 : 5.4;
          wantMove = true;
        } else if (bot.aiMode === 'escort_heli') {
          const spH = this.mapData.sampleAtS(Math.min(this.mapData.totalLength - 4, bot.trackS + 22));
          goalX = spH.x;
          goalZ = spH.z;
          moveSpeed = 5.8;
          wantMove = true;
        } else if (bot.aiMode === 'cover' && target) {
          const covCar = bot.coverCarId ? this.cars.find((c) => c.id === bot.coverCarId) : undefined;
          if (covCar) {
            // Stand on the OPPOSITE side of the cover car relative to the enemy!
            const ax = covCar.x - target.x;
            const az = covCar.z - target.z;
            const aLen = Math.hypot(ax, az) || 1;
            const ux = ax / aLen;
            const uz = az / aLen;
            const peek = bot.burstPause > 0 ? 0.0 : 1.0;
            goalX = covCar.x + ux * 3.6 + -uz * bot.coverSide * (0.9 + peek * 1.15);
            goalZ = covCar.z + uz * 3.6 + ux * bot.coverSide * (0.9 + peek * 1.15);
            const dGoal = Math.hypot(goalX - bot.x, goalZ - bot.z);
            wantMove = dGoal > 0.7;
            moveSpeed = 4.5;
            crouchNow = dGoal < 1.8 && bot.burstPause > 0.05;
          } else {
            bot.aiMode = 'flank';
          }
        } else if (bot.aiMode === 'retreat' && target) {
          const ax = bot.x - target.x;
          const az = bot.z - target.z;
          const aLen = Math.hypot(ax, az) || 1;
          goalX = bot.x + (ax / aLen) * 14 + -(az / aLen) * bot.coverSide * 5;
          goalZ = bot.z + (az / aLen) * 14 + (ax / aLen) * bot.coverSide * 5;
          moveSpeed = 5.2;
          wantMove = true;
        } else if (target) {
          // Advance or diagonal flank around the target instead of robotic side-to-side sliding!
          const dxT = target.x - bot.x;
          const dzT = target.z - bot.z;
          const dLen = Math.hypot(dxT, dzT) || 1;
          const ux = dxT / dLen;
          const uz = dzT / dLen;
          const perpX = -uz * bot.coverSide;
          const perpZ = ux * bot.coverSide;
          if (bot.aiMode === 'advance') {
            goalX = bot.x + ux * 8 + perpX * 3.5;
            goalZ = bot.z + uz * 8 + perpZ * 3.5;
            moveSpeed = 4.8;
          } else {
            goalX = bot.x + perpX * 8 + (dLen > bot.desiredDist ? ux * 4.5 : -ux * 2.5);
            goalZ = bot.z + perpZ * 8 + (dLen > bot.desiredDist ? uz * 4.5 : -uz * 2.5);
            moveSpeed = 4.3;
          }
          wantMove = true;
        }

        // Aim toward target while moving (or toward movement goal if no target visible)
        if (target) {
          bot.yaw = Math.atan2(-(target.x - bot.x), -(target.z - bot.z));
        } else if (wantMove) {
          bot.yaw = Math.atan2(-(goalX - bot.x), -(goalZ - bot.z));
        }

        let movedAmount = 0;
        if (wantMove) {
          const mx = goalX - bot.x;
          const mz = goalZ - bot.z;
          const mLen = Math.hypot(mx, mz) || 1;
          let nextX = bot.x + (mx / mLen) * moveSpeed * dt;
          let nextZ = bot.z + (mz / mLen) * moveSpeed * dt;

          // Keep dismounted bots cleanly OUTSIDE all vehicles & civilians (never stand on hoods!)
          for (const c of this.cars) {
            if (c.destroyed) continue;
            const dxC = nextX - c.x;
            const dzC = nextZ - c.z;
            const distC = Math.hypot(dxC, dzC);
            const minR = c.kind === 'vip_suv' ? 3.2 : 2.95;
            if (distC < minR && distC > 0.01) {
              nextX = c.x + (dxC / distC) * minR;
              nextZ = c.z + (dzC / distC) * minR;
              bot.coverSide = bot.coverSide > 0 ? -1 : 1;
            }
          }
          for (const cv of this.civilians) {
            if (cv.destroyed) continue;
            const dxC = nextX - cv.x;
            const dzC = nextZ - cv.z;
            const distC = Math.hypot(dxC, dzC);
            const minR = cv.kind === 'truck_ramp' ? 4.2 : cv.kind === 'motorcycle' ? 1.8 : 2.9;
            if (distC < minR && distC > 0.01) {
              nextX = cv.x + (dxC / distC) * minR;
              nextZ = cv.z + (dzC / distC) * minR;
            }
          }

          const info = this.mapData.findClosestTrackPoint(nextX, nextZ, bot.trackS);
          const localLat =
            (nextX - info.clampCenterX) * info.clampNx + (nextZ - info.clampCenterZ) * info.clampNz;
          if (localLat > info.clampMinLat + 0.9 && localLat < info.clampMaxLat - 0.9) {
            movedAmount = Math.hypot(nextX - bot.x, nextZ - bot.z);
            bot.x = nextX;
            bot.z = nextZ;
            bot.trackS = info.sample.s;
            const surf = this.sampleRoadSurface(info.sample.s, localLat, 0, info.onFork, info.roadY, info.slopePitch);
            botY = surf.height;
          } else {
            bot.coverSide = bot.coverSide > 0 ? -1 : 1;
          }
        }

        bot.isCrouching = crouchNow;
        if (movedAmount > 0.005) {
          bot.walkPhase += dt * (moveSpeed * 2.1);
        }
        const rightX = Math.cos(bot.yaw);
        const rightZ = -Math.sin(bot.yaw);
        const firingNow = Math.max(0, 1 - (performance.now() * 0.001 - bot.lastFiringTime) / 0.14);
        const strideBob = movedAmount > 0.005 ? Math.abs(Math.sin(bot.walkPhase)) * 0.095 : Math.sin(performance.now() * 0.004) * 0.015;
        const targetScaleY = bot.isCrouching ? 0.78 : 1.0;
        const nextScaleY = THREE.MathUtils.damp(bot.visual.root.scale.y, targetScaleY, 10, dt);

        bot.visual.root.scale.set(1 + (1 - nextScaleY) * 0.18, nextScaleY, 1 + (1 - nextScaleY) * 0.18);
        bot.visual.root.position.set(bot.x, botY + strideBob, bot.z);
        bot.visual.root.rotation.set(
          (movedAmount > 0.005 ? -0.11 : 0) - bot.hitFlash * 0.28 + firingNow * 0.06,
          bot.yaw + Math.sin(bot.walkPhase * 0.5) * (movedAmount > 0.005 ? 0.11 : 0.02),
          Math.sin(bot.walkPhase) * (movedAmount > 0.005 ? 0.075 : 0.0)
        );
        if (bot.visual.gltfAttached) {
          bot.visual.gunArm.position.set(0.24, 1.24, -0.22 + firingNow * 0.08);
        }
        muzzleX = bot.x + rightX * 0.22 - Math.sin(bot.yaw) * 0.88;
        muzzleZ = bot.z + rightZ * 0.22 - Math.cos(bot.yaw) * 0.88;
        muzzleY = botY + (bot.isCrouching ? 0.96 : 1.26);
        bot.visual.root.visible = true;
      }

      // High-intensity lethal highway gunfights: fast bursts, tight spread, real danger if you tail behind unchallenged!
      bot.fireCooldown = Math.max(0, bot.fireCooldown - dt);
      if (target && canFireFromAngle && !bot.isCrouching && bot.burstPause <= 0 && bot.fireCooldown <= 0) {
        const isEscortCop = bot.team === 'cops';
        bot.fireCooldown = bot.isVip ? 0.20 + Math.random() * 0.12 : isEscortCop ? 0.13 + Math.random() * 0.08 : 0.15 + Math.random() * 0.09;
        bot.burstLeft -= 1;
        if (bot.burstLeft <= 0) {
          bot.burstLeft = bot.isVip ? 3 + Math.floor(Math.random() * 2) : 4 + Math.floor(Math.random() * 3);
          bot.burstPause = bot.isVip ? 0.48 + Math.random() * 0.25 : 0.30 + Math.random() * 0.24;
        }
        bot.lastFiringTime = performance.now() * 0.001;
        if (bot.muzzleFlashMesh && !bot.inCarId) {
          bot.muzzleFlashMesh.visible = true;
          bot.muzzleFlashTimer = 0.065;
          bot.muzzleFlashMesh.scale.setScalar(0.85 + Math.random() * 0.5);
        } else if (shooterCar) {
          if (shooterCar.driver === bot.id && shooterCar.drvLeanFlash) {
            shooterCar.drvLeanFlash.visible = true;
            shooterCar.drvLeanFlashTimer = 0.07;
            shooterCar.drvLeanFlash.scale.setScalar(0.85 + Math.random() * 0.55);
          } else if (shooterCar.passenger === bot.id && shooterCar.paxLeanFlash) {
            shooterCar.paxLeanFlash.visible = true;
            shooterCar.paxLeanFlashTimer = 0.07;
            shooterCar.paxLeanFlash.scale.setScalar(0.85 + Math.random() * 0.55);
          }
        }

        const spread = (bot.isVip ? 0.062 : isEscortCop ? 0.044 : 0.052) * Math.max(10, trueDist);
        const tx = target.x + (Math.random() - 0.5) * spread;
        const ty = target.y + (Math.random() - 0.5) * spread * 0.28;
        const tz = target.z + (Math.random() - 0.5) * spread;
        this.spawnTracer(
          muzzleX,
          muzzleY,
          muzzleZ,
          tx,
          ty,
          tz,
          bot.isVip ? 0xfbbf24 : bot.team === 'cops' ? 0x93c5fd : 0xfbbf24
        );
        this.sound.playGunshot(bot.weapon, Math.max(0.06, 0.26 - trueDist / 120));

        const hitChance = THREE.MathUtils.clamp(
          (bot.isVip ? 0.36 : 0.44) - (trueDist / maxEngageDist) * 0.22,
          0.14,
          0.44
        );
        if (Math.random() < hitChance) {
          const dmg = bot.isVip ? 6 : bot.weapon === 'rifle' ? 8 : 5;
          if (target.car && !target.car.destroyed) {
            target.car.hp = Math.max(15, target.car.hp - dmg * 0.72);
            this.spawnSparks(
              target.car.x + (Math.random() - 0.5) * 1.4,
              target.car.y + 0.9 + Math.random() * 0.7,
              target.car.z + (Math.random() - 0.5) * 1.4,
              3,
              0xffd166
            );
            if (Math.random() < 0.045) {
              this.damageCarTire(target.car, Math.floor(Math.random() * 4), 14, false);
            }
          }
          if (target.isPlayer) {
            this.damagePlayer(dmg, bot.x, bot.z, bot.name, getWeaponDisplayLabel(bot.weapon, bot.team));
          } else if (target.bot) {
            this.damageBot(
              target.bot,
              dmg,
              false,
              false,
              bot.name,
              bot.team,
              getWeaponDisplayLabel(bot.weapon, bot.team),
              false
            );
          }
        }
      }
    }
  }

  private updateWeaponLogic(dt: number): void {
    if (!this.playerAlive) return;
    this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    this.recoilKick = THREE.MathUtils.damp(this.recoilKick, 0, 14, dt);
    this.shakeIntensity = THREE.MathUtils.damp(this.shakeIntensity, 0, 12, dt);

    if (this.reloading) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        const def = WEAPONS[this.activeWeapon];
        const need = def.magSize - this.magAmmo[this.activeWeapon];
        const take = Math.min(need, this.reserveAmmo[this.activeWeapon]);
        this.magAmmo[this.activeWeapon] += take;
        this.reserveAmmo[this.activeWeapon] -= take;
        this.reloading = false;
      }
    }

    const def = WEAPONS[this.activeWeapon];
    const car = this.playerInCarId ? this.cars.find((c) => c.id === this.playerInCarId) : null;
    const moving =
      !this.playerInCarId &&
      (this.keys.has('KeyW') || this.keys.has('KeyA') || this.keys.has('KeyS') || this.keys.has('KeyD'));

    const targetSpread =
      def.spread * (this.ads ? 0.42 : 1) +
      (moving ? def.moveSpread : 0) +
      (car ? def.carSpread * (this.ads ? 0.38 : 0.72) * (0.35 + Math.min(1, Math.abs(car.speed) / 28)) : 0);
    this.currentSpread = THREE.MathUtils.damp(this.currentSpread, targetSpread, 12, dt);

    const wantsFire = this.mouseDown && (def.auto || !this.gunTriggerLatched);
    if (wantsFire && this.fireCooldown <= 0 && !this.reloading) {
      if (this.magAmmo[this.activeWeapon] <= 0) this.startReload();
      else {
        this.firePlayerWeapon();
        this.gunTriggerLatched = true;
      }
    }

    if (this.currentViewmodel) {
      const targetPos =
        this.ads ? this.currentViewmodel.adsPos : this.currentViewmodel.restPos;
      const bobX = moving ? Math.cos(this.walkBobPhase) * 0.012 : 0;
      const bobY = moving ? Math.abs(Math.sin(this.walkBobPhase)) * 0.012 : 0;
      const reloadDip = this.reloading ? -0.18 : 0;
      const carSwayX = car ? car.steerAngle * -0.04 : 0;

      this.currentViewmodel.group.position.x = THREE.MathUtils.damp(
        this.currentViewmodel.group.position.x,
        targetPos.x + bobX + carSwayX,
        18,
        dt
      );
      this.currentViewmodel.group.position.y = THREE.MathUtils.damp(
        this.currentViewmodel.group.position.y,
        targetPos.y + bobY + reloadDip - this.recoilKick * 0.04,
        18,
        dt
      );
      this.currentViewmodel.group.position.z = THREE.MathUtils.damp(
        this.currentViewmodel.group.position.z,
        targetPos.z + this.recoilKick * 0.08,
        22,
        dt
      );
      this.currentViewmodel.group.rotation.x = this.recoilKick * 0.35 + (this.reloading ? -0.45 : 0);
      this.currentViewmodel.group.visible = !this.playerInCarId || this.carCameraMode === 'cockpit';
    }
  }

  private firePlayerWeapon(): void {
    const def = WEAPONS[this.activeWeapon];
    this.magAmmo[this.activeWeapon] -= 1;
    this.fireCooldown = 1 / def.fireRate;
    this.recoilKick = Math.min(1.0, this.recoilKick + (this.activeWeapon === 'shotgun' ? 0.85 : 0.42));
    this.shakeIntensity = Math.min(0.18, this.shakeIntensity + (this.activeWeapon === 'shotgun' ? 0.09 : 0.028));
    this.sound.playGunshot(this.activeWeapon, 1);

    if (this.currentViewmodel && (!this.playerInCarId || this.carCameraMode === 'cockpit')) {
      this.currentViewmodel.muzzle.getWorldPosition(_v1);
      this.viewmodelGroup.worldToLocal(_v1);
      this.muzzleSprite.position.copy(_v1);
      const baseScale = this.activeWeapon === 'shotgun' ? 0.30 : 0.20;
      this.muzzleSprite.scale.setScalar(this.ads ? baseScale * 0.56 : baseScale);
      this.muzzleSprite.material.opacity = this.ads ? 0.52 : 0.78;
      this.muzzleSprite.material.rotation = Math.random() * Math.PI * 2;
      this.muzzleSprite.visible = true;
      this.muzzleLight.intensity = this.ads ? 2.6 : 4.2;
      this.muzzleFlashTimer = 0.038;
    }

    const targets: THREE.Object3D[] = [...this.mapData.bulletMeshes];
    for (const b of this.bots) {
      if (b.alive && !b.inCarId) targets.push(b.visual.headHitbox, b.visual.bodyHitbox);
    }
    for (const c of this.cars) {
      if (!c.destroyed && c.id !== this.playerInCarId) {
        targets.push(c.visual.driverHeadHitbox, c.visual.driverBodyHitbox);
        if (c.passenger) targets.push(c.visual.passengerHeadHitbox, c.visual.passengerBodyHitbox);
        for (const w of c.visual.wheels) targets.push(w.hitbox);
        targets.push(c.visual.bodyHitbox);
      }
    }
    for (const civ of this.civilians) {
      if (!civ.destroyed) targets.push(civ.visual.bodyHitbox);
    }
    for (const trap of this.mapData.oilTraps) {
      if (!this.spilledOilTraps.has(trap.id)) targets.push(trap.hitbox);
    }

    const origin = this.camera.getWorldPosition(_v2);
    const camDir = _v3;
    let didHit = false;
    let didPersonHit = false;
    let didHeadshot = false;
    let didKill = false;
    let didTireHit = false;
    let didTirePop = false;
    let didCarHit = false;
    let totalHitDamage = 0;
    let lastTargetHpPct: number | null = null;
    let lastHitDetail = '';

    for (let p = 0; p < def.pellets; p++) {
      const sx = (Math.random() - 0.5) * this.currentSpread * 2;
      const sy = (Math.random() - 0.5) * this.currentSpread * 2;
      camDir.set(sx, sy, -1).normalize().applyQuaternion(this.camera.quaternion);
      this.raycaster.set(origin, camDir);
      this.raycaster.far = def.range;

      const hits = this.raycaster.intersectObjects(targets, false);
      let endPt = _v4.copy(origin).addScaledVector(camDir, Math.min(def.range, 85));

      if (hits.length > 0) {
        // Prioritize driver head/body and tire hitboxes over the outer invisible car body box!
        let hit = hits[0];
        const firstDist = hit.distance;
        for (const h of hits) {
          const ud0 = h.object.userData || {};
          if (!ud0.carId && !ud0.botId && !ud0.civId) break; // stop at solid walls/terrain
          if (h.distance > firstDist + 3.6) break;
          if (ud0.driverHitbox || ud0.passengerHitbox || ud0.tireIndex !== undefined) {
            hit = h;
            break;
          }
        }
        endPt = hit.point;
        const ud = hit.object.userData || {};

        const rangeMult = THREE.MathUtils.clamp(1.0 - Math.max(0, hit.distance - 55) / 170, 0.36, 1.0);
        if (ud.botId) {
          const bot = this.bots.find((b) => b.id === ud.botId);
          if (bot && bot.alive && bot.team !== this.playerTeam) {
            const isHead = ud.hitbox === 'head';
            const dmg = Math.round(def.damage * rangeMult * (isHead ? def.headshotMult : 1));
            didHit = true;
            didPersonHit = true;
            if (isHead) didHeadshot = true;
            bot.hitFlash = 1.0;
            totalHitDamage += dmg;
            const killed = this.damageBot(
              bot,
              dmg,
              isHead,
              true,
              'You',
              this.playerTeam,
              getWeaponDisplayLabel(this.activeWeapon, this.playerTeam),
              false
            );
            lastTargetHpPct = Math.max(0, Math.round((bot.hp / bot.maxHp) * 100));
            if (killed) {
              didKill = true;
              this.spawnDamagePopup(hit.point.x, hit.point.y + 0.35, hit.point.z, `KO! -${dmg}`, '#ef4444', true);
            } else if (isHead) {
              this.spawnDamagePopup(hit.point.x, hit.point.y + 0.32, hit.point.z, `HEAD -${dmg}`, '#fbbf24', true);
            } else {
              this.spawnDamagePopup(hit.point.x, hit.point.y + 0.25, hit.point.z, `-${dmg}`, '#fb7185', false);
            }
            this.spawnSparks(hit.point.x, hit.point.y, hit.point.z, 4, 0xdc2626);
            this.spawnSmoke(hit.point.x, hit.point.y, hit.point.z, 0x991b1b, 0.36);
          }
        } else if (ud.carId) {
          const car = this.cars.find((c) => c.id === ud.carId);
          if (car && !car.destroyed) {
            if (ud.tireIndex !== undefined) {
              const tDmg = Math.round(Math.max(8, def.damage * rangeMult * 0.95));
              const maxTireHp = car.kind === 'vip_suv' ? 165 : 85;
              didHit = true;
              didTireHit = true;
              totalHitDamage += tDmg;
              const popped = this.damageCarTire(car, ud.tireIndex, tDmg, true);
              const pct = Math.max(0, Math.round((car.tireHp[ud.tireIndex] / maxTireHp) * 100));
              lastTargetHpPct = pct;
              lastHitDetail = popped ? 'BLOWN' : `${pct}%`;
              if (popped) {
                didTirePop = true;
                this.spawnDamagePopup(hit.point.x, hit.point.y + 0.28, hit.point.z, 'BLOWN!', '#fbbf24', true);
              } else {
                this.spawnDamagePopup(hit.point.x, hit.point.y + 0.22, hit.point.z, `TIRE -${tDmg}`, '#fde68a', false);
              }
            } else if (ud.passengerHitbox) {
              const isHead = ud.passengerHitbox === 'head';
              if (car.passenger && car.passenger !== 'player') {
                const pax = this.bots.find((b) => b.id === car.passenger);
                if (pax && pax.team !== this.playerTeam) {
                  didHit = true;
                  didPersonHit = true;
                  if (isHead) didHeadshot = true;
                  car.paxHitFlash = 1.0;
                  const paxExposed = car.paxLeanAmount > 0.4;
                  const glassMit = paxExposed ? 1.0 : car.kind === 'vip_suv' ? (isHead ? 0.72 : 0.62) : 0.86;
                  const dmg = Math.round(def.damage * rangeMult * (isHead ? def.headshotMult : 1.0) * glassMit);
                  totalHitDamage += dmg;
                  const killed = this.damageBot(
                    pax,
                    dmg,
                    isHead,
                    true,
                    'You',
                    this.playerTeam,
                    getWeaponDisplayLabel(this.activeWeapon, this.playerTeam),
                    false
                  );
                  lastTargetHpPct = Math.max(0, Math.round((pax.hp / pax.maxHp) * 100));
                  if (killed) {
                    didKill = true;
                    this.spawnDamagePopup(hit.point.x, hit.point.y + 0.35, hit.point.z, `VIP KO!`, '#ef4444', true);
                  } else {
                    this.spawnDamagePopup(
                      hit.point.x,
                      hit.point.y + 0.3,
                      hit.point.z,
                      isHead ? `HEAD -${dmg}` : `-${dmg}`,
                      isHead ? '#fbbf24' : '#fb7185',
                      isHead
                    );
                  }
                  this.spawnSparks(hit.point.x, hit.point.y, hit.point.z, 4, 0xdc2626);
                  this.spawnSmoke(hit.point.x, hit.point.y, hit.point.z, 0x991b1b, 0.36);
                }
              }
            } else if (ud.driverHitbox) {
              const isHead = ud.driverHitbox === 'head';
              if (car.driver && car.driver !== 'player') {
                const drv = this.bots.find((b) => b.id === car.driver);
                if (drv && drv.team !== this.playerTeam) {
                  didHit = true;
                  didPersonHit = true;
                  if (isHead) didHeadshot = true;
                  car.driverHitFlash = 1.0;
                  const exposedOut = car.leanAmount > 0.4;
                  const glassMit = exposedOut ? 1.0 : car.kind === 'vip_suv' ? (isHead ? 0.72 : 0.62) : 0.86;
                  const dmg = Math.round(def.damage * rangeMult * (isHead ? def.headshotMult : 1.0) * glassMit);
                  totalHitDamage += dmg;
                  const killed = this.damageBot(
                    drv,
                    dmg,
                    isHead,
                    true,
                    'You',
                    this.playerTeam,
                    getWeaponDisplayLabel(this.activeWeapon, this.playerTeam),
                    false
                  );
                  lastTargetHpPct = Math.max(0, Math.round((drv.hp / drv.maxHp) * 100));
                  if (killed) {
                    didKill = true;
                    this.spawnDamagePopup(hit.point.x, hit.point.y + 0.35, hit.point.z, `KO! -${dmg}`, '#ef4444', true);
                  } else {
                    this.spawnDamagePopup(
                      hit.point.x,
                      hit.point.y + 0.3,
                      hit.point.z,
                      isHead ? `HEAD -${dmg}` : `-${dmg}`,
                      isHead ? '#fbbf24' : '#fb7185',
                      isHead
                    );
                  }
                  this.spawnSparks(hit.point.x, hit.point.y, hit.point.z, 4, 0xdc2626);
                  this.spawnSmoke(hit.point.x, hit.point.y, hit.point.z, 0x991b1b, 0.36);
                }
              }
            } else {
              // Body hit: distinct metallic ping sound + silver sparks + armor damage readout
              didHit = true;
              didCarHit = true;
              const armorMit = car.kind === 'vip_suv' ? 0.28 : 0.68;
              const aDmg = Math.max(1, Math.round(def.damage * rangeMult * armorMit));
              totalHitDamage += aDmg;
              car.hp = Math.max(15, car.hp - aDmg);
              lastTargetHpPct = Math.max(0, Math.round((car.hp / car.maxHp) * 100));
              this.spawnDamagePopup(hit.point.x, hit.point.y + 0.2, hit.point.z, `-${aDmg}`, '#cbd5e1', false);
              this.spawnSparks(hit.point.x, hit.point.y, hit.point.z, 3, 0xdbeafe);
            }
          }
        } else if (ud.civId) {
          const civ = this.civilians.find((cv) => cv.id === ud.civId);
          if (civ && !civ.destroyed) {
            civ.hp -= def.damage;
            this.sound.playArmorHit();
            this.spawnSparks(hit.point.x, hit.point.y, hit.point.z, 3, 0xffe4a3);
            if (civ.hp <= 0) {
              civ.destroyed = true;
              civ.tumbled = true;
              civ.tumbleTimer = 0;
              const forwardSpd = civ.baseSpeed * 0.72;
              civ.vx = -Math.sin(civ.yaw) * forwardSpd;
              civ.vz = -Math.cos(civ.yaw) * forwardSpd;
              civ.vy = 0;
              civ.rvx = 0;
              civ.rvy = (Math.random() - 0.5) * 0.65;
              civ.rvz = (Math.random() - 0.5) * 0.18;
              this.playerCash = Math.max(0, this.playerCash - 200);
              this.showNote('Civilian vehicle disabled (-$200)');
            }
          }
        } else if (ud.oilTrapId) {
          this.spillOilTrap(ud.oilTrapId, false);
        } else {
          this.spawnSparks(hit.point.x, hit.point.y, hit.point.z, 2, 0xd8cfc2);
        }
      }

      const tracerStart = _v1;
      if (this.currentViewmodel && (!this.playerInCarId || this.carCameraMode === 'cockpit')) {
        this.currentViewmodel.muzzle.getWorldPosition(tracerStart);
        tracerStart.applyQuaternion(this.camera.quaternion).add(this.camera.position);
      } else {
        tracerStart.copy(origin).addScaledVector(camDir, 1.5);
      }
      this.spawnTracer(tracerStart.x, tracerStart.y, tracerStart.z, endPt.x, endPt.y, endPt.z, 0xffe49e);
    }

    if (didHit) {
      this.hitDamage = totalHitDamage;
      this.hitDetail = lastHitDetail;
      this.hitTargetHpPct = lastTargetHpPct;
      if (didTirePop) {
        this.hitMarker = 'tire_pop';
        this.hitMarkerTimer = 0.65;
      } else if (didKill) {
        this.hitMarker = 'kill';
        this.hitMarkerTimer = 0.55;
        this.sound.playKillConfirm(didHeadshot);
      } else if (didHeadshot) {
        this.hitMarker = 'headshot';
        this.hitMarkerTimer = 0.42;
        this.sound.playHitMarker(true);
      } else if (didPersonHit) {
        this.hitMarker = 'hit';
        this.hitMarkerTimer = 0.34;
        this.sound.playHitMarker(false);
      } else if (didTireHit) {
        this.hitMarker = 'tire';
        this.hitMarkerTimer = 0.36;
        this.sound.playTireHit();
      } else if (didCarHit) {
        this.hitMarker = 'car';
        this.hitMarkerTimer = 0.24;
        this.sound.playArmorHit();
      }
    }

    this.playerPitch = Math.min(1.2, this.playerPitch + def.recoilPitch * (this.ads ? 0.6 : 1));
    if (this.playerInCarId) {
      const activeCar = this.cars.find((c) => c.id === this.playerInCarId);
      const nextAim = this.driveAimOffset + (Math.random() - 0.5) * def.recoilYaw * 2;
      if (this.carCameraMode === 'cockpit' && activeCar?.passenger !== 'player') {
        this.driveAimOffset = THREE.MathUtils.clamp(nextAim, -1.85, 1.85);
      } else {
        this.driveAimOffset = wrapAngleRad(nextAim);
      }
    } else {
      this.playerYaw += (Math.random() - 0.5) * def.recoilYaw * 2;
    }

    if (this.magAmmo[this.activeWeapon] <= 0 && this.reserveAmmo[this.activeWeapon] > 0) {
      this.startReload();
    }
  }

  private damageBot(
    bot: BotState,
    rawDmg: number,
    headshot: boolean,
    byPlayer: boolean,
    killerName: string,
    killerTeam: Team,
    weaponLabel: string,
    roadkill: boolean
  ): boolean {
    if (!bot.alive) return false;
    let dmg = rawDmg;
    if (bot.armor > 0 && !roadkill) {
      const absorb = Math.min(bot.armor, dmg * 0.4);
      bot.armor -= absorb;
      dmg -= absorb;
    }
    bot.hp -= dmg;
    if (bot.hp <= 0) {
      bot.alive = false;
      bot.hp = 0;
      bot.visual.root.visible = false;
      if (bot.inCarId) {
        const c = this.cars.find((car) => car.id === bot.inCarId);
        if (c && c.driver === bot.id) c.driver = null;
        if (c && c.passenger === bot.id) c.passenger = null;
        bot.inCarId = null;
      }
      this.pushKillFeed(killerName, killerTeam, bot.name, bot.team, weaponLabel, headshot, roadkill);
      if (byPlayer) {
        this.kills += 1;
        if (headshot) this.headshots += 1;
        if (roadkill) this.roadkills += 1;
        this.playerCash += bot.isVip ? 1000 : headshot ? 550 : 400;
      }
      return true;
    }
    return false;
  }

  private damagePlayer(dmg: number, srcX: number, srcZ: number, killerName: string, weaponLabel: string): void {
    if (!this.playerAlive || this.mode !== 'playing') return;
    let finalDmg = this.playerInCarId ? dmg * (this.playerRole === 'vip' ? 0.5 : 0.72) : dmg;
    if (this.playerArmor > 0) {
      const absorb = Math.min(this.playerArmor, finalDmg * 0.48);
      this.playerArmor -= absorb;
      finalDmg -= absorb;
    }
    this.playerHp = Math.max(0, this.playerHp - finalDmg);
    this.damageFlash = 0.8;
    const dx = srcX - this.playerX;
    const dz = srcZ - this.playerZ;
    const refYaw = this.playerInCarId
      ? (this.cars.find((c) => c.id === this.playerInCarId)?.yaw || 0) + this.driveAimOffset
      : this.playerYaw;
    this.damageAngle = Math.atan2(-dx, -dz) - refYaw;
    this.shakeIntensity = Math.min(0.2, this.shakeIntensity + 0.06);
    this.sound.playDamage();

    if (this.playerHp <= 0) {
      this.playerAlive = false;
      this.deaths += 1;
      if (this.playerInCarId) {
        const car = this.cars.find((c) => c.id === this.playerInCarId);
        if (car) {
          if (car.passenger === 'player') car.passenger = null;
          else if (car.driver === 'player') car.driver = null;
          if (car.visual.gltfRoot) {
            car.visual.gltfRoot.visible = true;
            car.visual.exteriorRoof.visible = false;
            car.visual.cockpitGroup.visible = false;
          } else {
            car.visual.exteriorRoof.visible = true;
          }
        }
        this.playerInCarId = null;
      }
      this.viewmodelGroup.visible = false;
      this.sound.updateCarAudio(false, 0, false, false);
      this.pushKillFeed(
        killerName,
        this.playerTeam === 'cops' ? 'robbers' : 'cops',
        this.playerRole === 'vip' ? 'VIP (You)' : 'You',
        this.playerTeam,
        weaponLabel,
        false,
        false
      );
    }
  }

  private explodeCar(car: CarState): void {
    if (car.destroyed) return;
    car.destroyed = true;
    car.hp = 0;
    car.sirenOn = false;
    car.visual.bodyTilt.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        (obj as THREE.Mesh).material = new THREE.MeshStandardMaterial({
          color: 0x222428,
          roughness: 0.95,
          metalness: 0.25,
        });
      }
    });
    this.sound.playExplosion();
    this.shakeIntensity = Math.max(this.shakeIntensity, 0.35);
    this.spawnSparks(car.x, 1.4, car.z, 26, 0xff8c24);
    this.spawnSmoke(car.x, 1.9, car.z, 0x262626, 2.4);

    if (car.driver === 'player' || car.passenger === 'player') {
      this.toggleCarEnterExit();
      this.damagePlayer(this.playerRole === 'vip' ? 95 : 60, car.x, car.z, 'Vehicle Blast', 'Explosion');
    }
    if (car.driver && car.driver !== 'player') {
      const drv = this.bots.find((b) => b.id === car.driver);
      if (drv) {
        if (drv.isVip) {
          this.dismountBotFromCar(drv, car, 'VIP escaped the wreck! Escorts moving in!');
          this.damageBot(drv, 55, false, true, 'You', this.playerTeam, 'Car Explosion', false);
        } else {
          this.damageBot(drv, 200, false, true, 'You', this.playerTeam, 'Car Explosion', false);
        }
      }
    }
    if (car.passenger && car.passenger !== 'player') {
      const pax = this.bots.find((b) => b.id === car.passenger);
      if (pax) {
        if (pax.isVip) {
          this.dismountBotFromCar(pax, car, 'VIP escaped the wreck! Escorts moving in!');
          this.damageBot(pax, 55, false, true, 'You', this.playerTeam, 'Car Explosion', false);
        } else {
          this.damageBot(pax, 200, false, true, 'You', this.playerTeam, 'Car Explosion', false);
        }
      }
    }
  }

  private pushKillFeed(
    killerName: string,
    killerTeam: Team,
    victimName: string,
    victimTeam: Team,
    weaponLabel: string,
    headshot: boolean,
    roadkill: boolean
  ): void {
    this.killFeed.unshift({
      id: this.nextFeedId++,
      killerName,
      killerTeam,
      victimName,
      victimTeam,
      weaponLabel,
      headshot,
      roadkill,
      timestamp: Date.now(),
    });
    if (this.killFeed.length > 4) this.killFeed.pop();
  }

  private updateCamera(dt: number): void {
    const shakeX = (Math.random() - 0.5) * this.shakeIntensity;
    const shakeY = (Math.random() - 0.5) * this.shakeIntensity;

    const activeCar = this.playerInCarId ? this.cars.find((c) => c.id === this.playerInCarId) : null;
    const targetFov = this.ads
      ? Math.min(50, WEAPONS[this.activeWeapon].adsFov)
      : activeCar
        ? 78 + Math.min(12, Math.abs(activeCar.speed) * 0.38) + (activeCar.boostTimer > 0 ? 7 : 0)
        : 74;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 15, dt);
      this.camera.updateProjectionMatrix();
    }
    const targetVmFov = this.ads ? 54 : 64;
    if (Math.abs(this.viewmodelCamera.fov - targetVmFov) > 0.05) {
      this.viewmodelCamera.fov = THREE.MathUtils.damp(this.viewmodelCamera.fov, targetVmFov, 15, dt);
      this.viewmodelCamera.updateProjectionMatrix();
    }

    if (!this.playerAlive) {
      this.camera.position.set(this.playerX + 10, 14, this.playerZ + 12);
      this.camera.lookAt(this.playerX, 1, this.playerZ);
      return;
    }

    if (activeCar) {
      if (this.carCameraMode === 'cockpit' && activeCar.passenger !== 'player') {
        this.driveAimOffset = THREE.MathUtils.clamp(this.driveAimOffset, -1.85, 1.85);
      }
      const aimYaw = activeCar.yaw + this.driveAimOffset;
      if (this.carCameraMode === 'cockpit') {
        activeCar.visual.exteriorRoof.visible = false;
        if (activeCar.visual.gltfRoot) {
          activeCar.visual.gltfRoot.visible = false;
          activeCar.visual.cockpitGroup.visible = true;
        }
        const cosY = Math.cos(activeCar.yaw);
        const sinY = Math.sin(activeCar.yaw);
        const isVip = activeCar.kind === 'vip_suv';
        const isPax = activeCar.passenger === 'player';
        // VIP player sits in rear-right passenger seat watching Officer Miller steer!
        const lx = isPax ? 0.44 : -0.38;
        const lz = isPax ? 1.02 : 0.1;
        const ly = isVip ? 1.56 : 1.32;
        const wx = activeCar.x + lx * cosY + lz * sinY;
        const wz = activeCar.z - lx * sinY + lz * cosY;
        this.camera.position.set(wx + shakeX * 0.4, activeCar.y + ly + shakeY * 0.4, wz);
        const camPitch = THREE.MathUtils.clamp(activeCar.pitch, -0.18, 0.24) * 0.45;
        const camRoll = THREE.MathUtils.clamp(activeCar.visual.bodyTilt.rotation.z, -0.18, 0.18) * 0.4;
        _euler.set(this.playerPitch + camPitch, aimYaw, camRoll, 'YXZ');
        _quat.setFromEuler(_euler);
        this.camera.quaternion.copy(_quat);
      } else {
        if (activeCar.visual.gltfRoot) {
          activeCar.visual.gltfRoot.visible = true;
          activeCar.visual.exteriorRoof.visible = false;
          activeCar.visual.cockpitGroup.visible = false;
          if (activeCar.visual.gltfGlassMat) activeCar.visual.gltfGlassMat.opacity = 0.08;
        } else {
          activeCar.visual.exteriorRoof.visible = true;
        }
        const backX = Math.sin(aimYaw) * 9.0;
        const backZ = Math.cos(aimYaw) * 9.0;
        this.camera.position.set(
          activeCar.x + backX,
          activeCar.y + 3.9 + Math.max(0, -this.playerPitch * 2.5),
          activeCar.z + backZ
        );
        _euler.set(this.playerPitch - 0.15, aimYaw, 0, 'YXZ');
        this.camera.quaternion.copy(_quat.setFromEuler(_euler));
      }
      return;
    }

    const eyeBob = Math.sin(this.walkBobPhase * 2) * 0.03;
    const isMoving =
      this.keys.has('KeyW') || this.keys.has('KeyA') || this.keys.has('KeyS') || this.keys.has('KeyD');
    this.camera.position.set(
      this.playerX + shakeX * 0.5,
      this.playerY + 1.66 + (isMoving ? eyeBob : 0) + shakeY * 0.5,
      this.playerZ
    );
    _euler.set(this.playerPitch, this.playerYaw, 0, 'YXZ');
    this.camera.quaternion.setFromEuler(_euler);
  }

  private hasLineOfSight(x1: number, y1: number, z1: number, x2: number, y2: number, z2: number): boolean {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const dz = z2 - z1;
    const dist = Math.hypot(dx, dy, dz);
    if (dist < 0.1) return true;

    // Fast 2D segment-vs-tree-cylinder occlusion so bots NEVER shoot through pine/maple forests!
    const segLenSq = dx * dx + dz * dz;
    if (segLenSq > 0.01) {
      const trees = this.mapData.treeOccluders;
      for (let i = 0; i < trees.length; i++) {
        const tr = trees[i];
        const t = THREE.MathUtils.clamp(((tr.x - x1) * dx + (tr.z - z1) * dz) / segLenSq, 0.04, 0.96);
        const px = x1 + dx * t;
        const pz = z1 + dz * t;
        const dSq = (px - tr.x) * (px - tr.x) + (pz - tr.z) * (pz - tr.z);
        if (dSq < tr.r * tr.r) {
          const py = y1 + dy * t;
          if (py >= tr.yBase - 1 && py <= tr.yBase + tr.h) return false;
        }
      }
    }

    _v1.set(x1, y1, z1);
    _v2.set(dx / dist, dy / dist, dz / dist);
    this.raycaster.set(_v1, _v2);
    this.raycaster.far = dist;
    if (this.raycaster.intersectObjects(this.mapData.bulletMeshes, false).length > 0) return false;
    return this.raycaster.intersectObjects(this.mapData.losBlockers, true).length === 0;
  }

  private spawnTracer(x1: number, y1: number, z1: number, x2: number, y2: number, z2: number, colorHex: number): void {
    const dist = Math.hypot(x2 - x1, y2 - y1, z2 - z1);
    if (dist < 0.5) return;
    // Short subtle realistic bullet streak rather than a full-screen glowing beam
    const streakLen = Math.min(dist * 0.42, 9.5);
    const tCenter = THREE.MathUtils.clamp(0.18 + Math.random() * 0.22, 0.12, 0.5);
    const sx = THREE.MathUtils.lerp(x1, x2, tCenter);
    const sy = THREE.MathUtils.lerp(y1, y2, tCenter);
    const sz = THREE.MathUtils.lerp(z1, z2, tCenter);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.46,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.tracerGeo, mat);
    mesh.position.set(sx, sy, sz);
    mesh.lookAt(x2, y2, z2);
    mesh.scale.set(1, 1, streakLen);
    this.scene.add(mesh);
    this.tracers.push({ mesh, life: 0.055, maxLife: 0.055 });
  }

  private spawnDamagePopup(x: number, y: number, z: number, text: string, color: string, bold: boolean): void {
    const layer = this.markerLayer;
    if (!layer) return;
    if (this.damagePopups.length > 14) {
      const oldest = this.damagePopups.shift();
      oldest?.el.remove();
    }
    const el = document.createElement('div');
    el.textContent = text;
    el.style.cssText = `position:absolute;top:0;left:0;pointer-events:none;font-family:inherit;font-size:${bold ? 14 : 12}px;font-weight:900;letter-spacing:0.04em;color:${color};text-shadow:0 1px 4px rgba(0,0,0,0.95),0 0 2px rgba(0,0,0,0.95);white-space:nowrap;will-change:transform,opacity;`;
    layer.appendChild(el);
    this.damagePopups.push({
      x: x + (Math.random() - 0.5) * 0.28,
      y,
      z: z + (Math.random() - 0.5) * 0.28,
      text,
      color,
      life: bold ? 0.85 : 0.65,
      maxLife: bold ? 0.85 : 0.65,
      el,
    });
  }

  private spawnSparks(x: number, y: number, z: number, count: number, colorHex = 0xffcf70): void {
    // Avoid spawning huge flat spark spheres right against the player's windshield camera lens
    if (this.camera.position.distanceToSquared(this._vCamCheck.set(x, y, z)) < 1.25) return;
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(this.particleGeo, new THREE.MeshBasicMaterial({ color: colorHex }));
      mesh.position.set(x, y, z);
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vx: (Math.random() - 0.5) * 7.5,
        vy: 1.2 + Math.random() * 4.2,
        vz: (Math.random() - 0.5) * 7.5,
        life: 0.16 + Math.random() * 0.14,
        maxLife: 0.30,
        gravity: 15,
        grow: -1.8,
      });
    }
  }

  private spawnSmoke(x: number, y: number, z: number, colorHex: number, size: number): void {
    const mat = new THREE.MeshBasicMaterial({
      map: this.textures.smokePuff,
      color: colorHex,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(this.smokeGeo, mat);
    mesh.scale.setScalar(size);
    mesh.position.set(x, y, z);
    mesh.lookAt(this.camera.position);
    this.scene.add(mesh);
    this.particles.push({
      mesh,
      vx: (Math.random() - 0.5) * 1.4,
      vy: 1.4 + Math.random() * 1.5,
      vz: (Math.random() - 0.5) * 1.4,
      life: 0.85,
      maxLife: 0.85,
      gravity: -0.6,
      grow: 1.8,
    });
  }

  private updateFX(dt: number): void {
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i];
      t.life -= dt;
      if (t.life <= 0) {
        this.scene.remove(t.mesh);
        (t.mesh.material as THREE.Material).dispose();
        this.tracers.splice(i, 1);
      } else {
        (t.mesh.material as THREE.MeshBasicMaterial).opacity = (t.life / t.maxLife) * 0.46;
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
      } else {
        p.vy -= p.gravity * dt;
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y += p.vy * dt;
        p.mesh.position.z += p.vz * dt;
        p.mesh.scale.setScalar(Math.max(0.05, p.mesh.scale.x + p.grow * dt));
        const mat = p.mesh.material as THREE.MeshBasicMaterial;
        if (mat.transparent) {
          mat.opacity = (p.life / p.maxLife) * 0.55;
          p.mesh.lookAt(this.camera.position);
        }
      }
    }
  }

  private emitHud(): void {
    const aliveCops =
      (this.playerTeam === 'cops' && this.playerAlive ? 1 : 0) +
      this.bots.filter((b) => b.team === 'cops' && b.alive).length;
    const aliveRobbers =
      (this.playerTeam === 'robbers' && this.playerAlive ? 1 : 0) +
      this.bots.filter((b) => b.team === 'robbers' && b.alive).length;

    const vip = this.getVipState();
    const vipCar = this.getActiveVipCar();
    const car = this.playerInCarId ? this.cars.find((c) => c.id === this.playerInCarId) : null;

    const vipTrackS = vipCar ? vipCar.trackS : this.mapData.findClosestTrackPoint(vip.x, vip.z).sample.s;
    const vipDistHeli = Math.max(0, Math.round(this.mapData.totalLength - 4 - vipTrackS));
    const totalDist = Math.max(1, this.mapData.totalLength - 4 - VIP_START_S);
    const convoyProgress = THREE.MathUtils.clamp((vipTrackS - VIP_START_S) / totalDist, 0, 1);

    let interactPrompt = '';
    if (this.mode === 'playing' && this.playerAlive) {
      if (this.playerRole === 'vip' && this.isPlayerNearHeli() && !this.playerInCarId) {
        interactPrompt = 'Press E to board the Rescue Helicopter';
      } else if (!this.playerInCarId) {
        for (const c of this.cars) {
          if (!c.destroyed && Math.hypot(c.x - this.playerX, c.z - this.playerZ) < 4.9) {
            interactPrompt = `Press E to drive ${c.name}`;
            break;
          }
        }
      }
    }

    const nowSec = performance.now() * 0.001;
    const radarEntities: RadarEntity[] = [
      { x: this.mapData.heliPos.x, z: this.mapData.heliPos.z, yaw: 0, kind: 'heli' },
    ];
    for (const c of this.cars) {
      if (c.destroyed) continue;
      radarEntities.push({
        x: c.x,
        z: c.z,
        yaw: c.yaw,
        kind: vipCar && c.id === vipCar.id ? 'vip' : c.team === 'cops' ? 'car_cop' : 'car_robber',
      });
    }
    for (const civ of this.civilians) {
      if (civ.destroyed || civ.tumbled) continue;
      radarEntities.push({
        x: civ.x,
        z: civ.z,
        yaw: civ.yaw,
        kind: 'civilian',
      });
    }
    for (const b of this.bots) {
      if (!b.alive || b.inCarId) continue;
      radarEntities.push({
        x: b.x,
        z: b.z,
        yaw: b.yaw,
        kind: b.isVip ? 'vip' : b.team === this.playerTeam ? 'ally' : 'enemy',
        firing: nowSec - b.lastFiringTime < 2,
      });
    }
    for (const b of this.boulders) {
      if (!b.active || b.done) continue;
      radarEntities.push({
        x: b.x,
        z: b.z,
        yaw: 0,
        kind: 'boulder',
      });
    }
    for (const trap of this.mapData.oilTraps) {
      if (this.spilledOilTraps.has(trap.id)) continue;
      radarEntities.push({
        x: trap.drumX,
        z: trap.drumZ,
        yaw: trap.yaw,
        kind: 'oil_drum',
      });
    }

    const wDef = WEAPONS[this.activeWeapon];
    this.onHud({
      mode: this.mode,
      team: this.playerTeam,
      role: this.playerRole,
      pointerLocked: this.pointerLocked,
      paused: this.paused,
      buyOpen: this.buyOpen,
      canBuy: this.canPlayerBuy(),

      round: this.round,
      copScore: this.copScore,
      robberScore: this.robberScore,
      roundTimeLeft: this.roundTimeLeft,
      freezeTimeLeft: this.freezeTimeLeft,
      countdownGoFlash: this.countdownGoFlash,
      roundWinner: this.roundWinner,
      roundReason: this.roundReason,
      matchWinner: this.matchWinner,

      aliveCops,
      aliveRobbers,

      vipAlive: vip.alive,
      vipHealth: Math.ceil(vip.hp),
      vipMaxHealth: vip.maxHp,
      vipSuvHealth: vipCar ? Math.max(0, Math.round(vipCar.hp)) : 0,
      vipSuvMaxHealth: vipCar?.maxHp || 460,
      vipDistanceToHeli: vipDistHeli,
      convoyProgress,
      extractProgress: this.extractProgress,
      heliDistance: Math.round(Math.hypot(this.playerX - this.mapData.heliPos.x, this.playerZ - this.mapData.heliPos.z)),
      vipInHeliZone: vipDistHeli < 18,

      health: Math.ceil(this.playerHp),
      armor: Math.ceil(this.playerArmor),
      cash: this.playerCash,
      alive: this.playerAlive,

      kills: this.kills,
      deaths: this.deaths,
      roadkills: this.roadkills,
      headshots: this.headshots,

      weaponId: this.activeWeapon,
      weaponLabel: getWeaponDisplayLabel(this.activeWeapon, this.playerTeam),
      primaryWeapon: this.playerPrimary,
      ammoInMag: this.magAmmo[this.activeWeapon],
      magSize: wDef.magSize,
      ammoReserve: this.reserveAmmo[this.activeWeapon],
      reloading: this.reloading,
      reloadProgress: this.reloading ? 1 - Math.max(0, this.reloadTimer / wDef.reloadTime) : 0,
      ads: this.ads,

      crosshairSpread: this.currentSpread,
      hitMarker: this.hitMarker,
      hitDamage: this.hitDamage,
      hitDetail: this.hitDetail,
      hitTargetHpPct: this.hitTargetHpPct,
      tirePopAlert: this.tirePopAlert,
      damageFlash: this.damageFlash,
      damageAngle: this.damageAngle,

      inCar: Boolean(car),
      carName: car?.name || '',
      carSpeedKmh: car ? Math.round(Math.abs(car.speed) * 4.1) : 0,
      carHealth: car ? Math.max(0, Math.round(car.hp)) : 0,
      carMaxHealth: car?.maxHp || 280,
      carSirenOn: car?.sirenOn || false,
      carCanSiren: Boolean(car && (car.kind === 'cop_cruiser' || car.kind === 'vip_suv')),
      carCameraMode: this.carCameraMode,
      carWarning: Boolean(car && car.hp < car.maxHp * 0.35),
      carPoppedTires: car
        ? ([...car.poppedTires] as [boolean, boolean, boolean, boolean])
        : [false, false, false, false],
      drifting: Boolean(car?.drifting),
      airborne: Boolean(car?.airborne),
      bridgeWarning: this.bridgeWarning,
      aimAngleDeg: Math.round(THREE.MathUtils.radToDeg(this.driveAimOffset)),

      interactPrompt,
      killFeed: [...this.killFeed].slice(0, 4),

      radarPlayerX: this.playerX,
      radarPlayerZ: this.playerZ,
      radarPlayerYaw: car ? car.yaw + this.driveAimOffset : this.playerYaw,
      radarEntities,
      highwayStartZ: 0,
      highwayEndZ: Math.round(this.mapData.totalLength),
      highwayHalfWidth: 16.5,

      muted: this.sound.muted,
      sensitivity: this.sensitivity,
      statusNote: this.statusNote,

      recording: this.recordingActive,
      recordingSec: this.recordingActive ? Math.floor((performance.now() - this.recordingStartedAt) / 1000) : 0,
      hasRecording: Boolean(this.lastRecordingBlob),
      recordingSupported: this.recordingSupported,
    });
  }

  public startPlaytestRecording(): boolean {
    if (!this.recordingSupported || this.recordingActive) return false;
    try {
      const stream = this.renderer.domElement.captureStream(30);
      const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
        ? 'video/webm;codecs=vp9'
        : 'video/webm';
      const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 2_800_000 });
      this.recordingChunks = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) this.recordingChunks.push(ev.data);
      };
      recorder.onstop = () => {
        this.lastRecordingBlob = new Blob(this.recordingChunks, { type: mime });
        this.recordingActive = false;
        this.showNote('Recording saved — click "Send Playtest Recording" to download & attach in chat');
        this.emitHud();
      };
      recorder.start(250);
      this.mediaRecorder = recorder;
      this.recordingActive = true;
      this.recordingStartedAt = performance.now();
      this.showNote('Recording playtest clip...');
      this.emitHud();
      return true;
    } catch {
      this.showNote('Playtest recording unavailable in this browser');
      return false;
    }
  }

  public stopPlaytestRecording(): void {
    if (this.mediaRecorder && this.recordingActive) {
      this.mediaRecorder.stop();
    }
  }

  public downloadPlaytestRecording(): boolean {
    if (!this.lastRecordingBlob) {
      this.showNote('Record a short playtest clip first');
      return false;
    }
    const url = URL.createObjectURL(this.lastRecordingBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `heatline-playtest-${Date.now()}.webm`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    this.showNote('Saved .webm clip — attach it in chat so I can review your playtest!');
    this.emitHud();
    return true;
  }

  public dispose(): void {
    this.disposed = true;
    if (this.mediaRecorder && this.recordingActive) {
      try {
        this.mediaRecorder.stop();
      } catch {
        // ignore stop errors on unmount
      }
    }
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    document.removeEventListener('pointerlockchange', this.handlePointerLockChange);
    window.removeEventListener('mouseup', this.handleMouseUp);
    window.removeEventListener('mousemove', this.handleMouseMove);
    const canvas = this.renderer.domElement;
    canvas.removeEventListener('mousedown', this.handleMouseDown);
    canvas.removeEventListener('contextmenu', this.handleContextMenu);
    canvas.removeEventListener('webglcontextlost', this.handleContextLost);
    this.damagePopups.forEach((p) => p.el.remove());
    this.damagePopups = [];
    this.markerNodes.forEach((node) => node.remove());
    this.markerNodes.clear();
    this.markerLayer = null;
    this.sound.dispose();
    this.textures.dispose();
    this.tracerGeo.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
    if (canvas.parentElement === this.container) {
      this.container.removeChild(canvas);
    }
  }
}
