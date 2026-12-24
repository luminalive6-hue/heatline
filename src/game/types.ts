export type Team = 'cops' | 'robbers';

export type PlayerRole = 'vip' | 'cops' | 'robbers';

export type GameModeState =
  | 'menu'
  | 'buy'
  | 'playing'
  | 'round_end'
  | 'match_end';

export type WeaponId = 'pistol' | 'smg' | 'rifle' | 'shotgun';

export type CameraViewMode = 'cockpit' | 'chase';

export interface WeaponDef {
  id: WeaponId;
  name: string;
  slot: 1 | 2;
  price: number;
  damage: number;
  headshotMult: number;
  armorPen: number;
  fireRate: number; // shots per second
  magSize: number;
  reserveMax: number;
  reloadTime: number; // seconds
  spread: number; // base radians
  moveSpread: number;
  carSpread: number;
  recoilPitch: number;
  recoilYaw: number;
  range: number;
  pellets: number;
  auto: boolean;
  adsFov: number;
  description: string;
  copLabel?: string;
  robberLabel?: string;
}

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  pistol: {
    id: 'pistol',
    name: 'P250 Tactical',
    copLabel: 'USP-T Sidearm',
    robberLabel: 'G18 Compact',
    slot: 2,
    price: 0,
    damage: 24,
    headshotMult: 2.35,
    armorPen: 0.55,
    fireRate: 5.5,
    magSize: 15,
    reserveMax: 75,
    reloadTime: 1.3,
    spread: 0.011,
    moveSpread: 0.016,
    carSpread: 0.014,
    recoilPitch: 0.02,
    recoilYaw: 0.007,
    range: 140,
    pellets: 1,
    auto: false,
    adsFov: 60,
    description: 'Reliable semi-auto sidearm. Always free.',
  },
  smg: {
    id: 'smg',
    name: 'MP5-K',
    copLabel: 'MP5-K Tactical',
    robberLabel: 'MAC-11 SMG',
    slot: 1,
    price: 1200,
    damage: 21,
    headshotMult: 2.0,
    armorPen: 0.55,
    fireRate: 12.5,
    magSize: 36,
    reserveMax: 180,
    reloadTime: 1.55,
    spread: 0.02,
    moveSpread: 0.018,
    carSpread: 0.014,
    recoilPitch: 0.014,
    recoilYaw: 0.01,
    range: 115,
    pellets: 1,
    auto: true,
    adsFov: 56,
    description: 'Built for high-speed highway drive-bys.',
  },
  shotgun: {
    id: 'shotgun',
    name: 'Nova-8',
    copLabel: 'M870 Breacher',
    robberLabel: 'Street Pump 12',
    slot: 1,
    price: 1600,
    damage: 17,
    headshotMult: 1.7,
    armorPen: 0.45,
    fireRate: 1.4,
    magSize: 8,
    reserveMax: 40,
    reloadTime: 2.0,
    spread: 0.068,
    moveSpread: 0.018,
    carSpread: 0.016,
    recoilPitch: 0.055,
    recoilYaw: 0.018,
    range: 55,
    pellets: 7,
    auto: false,
    adsFov: 62,
    description: 'Shreds rival doors and tires up close.',
  },
  rifle: {
    id: 'rifle',
    name: 'M4A1 / AK-47',
    copLabel: 'M4A1 Carbine',
    robberLabel: 'AK-47 Rifle',
    slot: 1,
    price: 2400,
    damage: 32,
    headshotMult: 2.45,
    armorPen: 0.8,
    fireRate: 9.0,
    magSize: 30,
    reserveMax: 120,
    reloadTime: 1.9,
    spread: 0.012,
    moveSpread: 0.024,
    carSpread: 0.02,
    recoilPitch: 0.022,
    recoilYaw: 0.011,
    range: 185,
    pellets: 1,
    auto: true,
    adsFov: 50,
    description: 'High-penetration rifle for long highway lanes.',
  },
};

export const ARMOR_PRICE = 650;
export const WIN_ROUNDS = 4;
export const ROUND_DURATION = 210; // 3:30 long highway chase
export const FREEZE_DURATION = 3.2; // crisp 3-2-1 launch countdown inside cars!

export interface KillFeedItem {
  id: number;
  killerName: string;
  killerTeam: Team;
  victimName: string;
  victimTeam: Team;
  weaponLabel: string;
  headshot: boolean;
  roadkill: boolean;
  timestamp: number;
}

export interface RadarEntity {
  x: number;
  z: number;
  yaw: number;
  kind:
    | 'player'
    | 'ally'
    | 'enemy'
    | 'car_cop'
    | 'car_robber'
    | 'vip'
    | 'heli'
    | 'civilian'
    | 'pickup_repair'
    | 'pickup_cash'
    | 'pickup_boost'
    | 'boulder'
    | 'oil_drum';
  firing?: boolean;
}

export interface RadarPoint {
  x: number;
  z: number;
}

export interface RadarPath {
  points: RadarPoint[];
  width: number;
  kind: 'main' | 'fork' | 'bridge' | 'truss' | 'ramp';
}

export interface RadarRoadSegment {
  x: number;
  z: number;
  w: number;
  d: number;
  kind: 'main' | 'fork' | 'pad' | 'obstacle' | 'bridge' | 'ramp';
}

export interface HudSnapshot {
  mode: GameModeState;
  team: Team;
  role: PlayerRole;
  pointerLocked: boolean;
  paused: boolean;
  buyOpen: boolean;
  canBuy: boolean;

  round: number;
  copScore: number;
  robberScore: number;
  roundTimeLeft: number;
  freezeTimeLeft: number;
  countdownGoFlash: number;
  roundWinner: Team | null;
  roundReason: string;
  matchWinner: Team | null;

  aliveCops: number;
  aliveRobbers: number;

  // Escort / Chase specific metrics
  vipAlive: boolean;
  vipHealth: number;
  vipMaxHealth: number;
  vipSuvHealth: number;
  vipSuvMaxHealth: number;
  vipDistanceToHeli: number;
  convoyProgress: number; // 0..1 along highway
  extractProgress: number; // 0..1 while inside helipad ring
  heliDistance: number;
  vipInHeliZone: boolean;

  health: number;
  armor: number;
  cash: number;
  alive: boolean;

  kills: number;
  deaths: number;
  roadkills: number;
  headshots: number;

  weaponId: WeaponId;
  weaponLabel: string;
  primaryWeapon: WeaponId | null;
  ammoInMag: number;
  magSize: number;
  ammoReserve: number;
  reloading: boolean;
  reloadProgress: number;
  ads: boolean;

  crosshairSpread: number;
  hitMarker: 'none' | 'hit' | 'headshot' | 'kill' | 'tire' | 'tire_pop' | 'car';
  hitDamage: number;
  hitDetail: string;
  hitTargetHpPct: number | null;
  tirePopAlert: string;
  damageFlash: number;
  damageAngle: number;

  inCar: boolean;
  carName: string;
  carSpeedKmh: number;
  carHealth: number;
  carMaxHealth: number;
  carSirenOn: boolean;
  carCanSiren: boolean;
  carCameraMode: CameraViewMode;
  carWarning: boolean;
  carPoppedTires: [boolean, boolean, boolean, boolean];
  drifting: boolean;
  airborne: boolean;
  bridgeWarning: string;
  aimAngleDeg: number; // -180..180 relative to car front (shows Rear / Front / Side!)

  interactPrompt: string;
  killFeed: KillFeedItem[];

  radarPlayerX: number;
  radarPlayerZ: number;
  radarPlayerYaw: number;
  radarEntities: RadarEntity[];
  highwayStartZ: number;
  highwayEndZ: number;
  highwayHalfWidth: number;

  muted: boolean;
  sensitivity: number;
  statusNote: string;

  recording: boolean;
  recordingSec: number;
  hasRecording: boolean;
  recordingSupported: boolean;
}

export interface CareerStats {
  wins: number;
  matches: number;
  kills: number;
  roadkills: number;
  escapes: number;
  bestCash: number;
}

const STATS_KEY = 'heatline_chase_stats_v2';

export function loadCareerStats(): CareerStats {
  try {
    const raw = localStorage.getItem(STATS_KEY);
    if (!raw) return { wins: 0, matches: 0, kills: 0, roadkills: 0, escapes: 0, bestCash: 0 };
    const parsed = JSON.parse(raw) as Partial<CareerStats>;
    return {
      wins: Number(parsed.wins) || 0,
      matches: Number(parsed.matches) || 0,
      kills: Number(parsed.kills) || 0,
      roadkills: Number(parsed.roadkills) || 0,
      escapes: Number(parsed.escapes) || 0,
      bestCash: Number(parsed.bestCash) || 0,
    };
  } catch {
    return { wins: 0, matches: 0, kills: 0, roadkills: 0, escapes: 0, bestCash: 0 };
  }
}

export function saveCareerStats(stats: CareerStats): void {
  try {
    localStorage.setItem(STATS_KEY, JSON.stringify(stats));
  } catch {
    // ignore storage errors
  }
}

export function getWeaponDisplayLabel(id: WeaponId, team: Team): string {
  const def = WEAPONS[id];
  if (team === 'cops' && def.copLabel) return def.copLabel;
  if (team === 'robbers' && def.robberLabel) return def.robberLabel;
  return def.name;
}
