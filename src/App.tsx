import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Car,
  Crosshair,
  Crown,
  Download,
  RotateCcw,
  Shield,
  ShoppingCart,
  Siren,
  Square,
  Video,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { BuyMenu } from './components/BuyMenu';
import { Radar } from './components/Radar';
import { HeatlineEngine } from './game/engine';
import {
  WIN_ROUNDS,
  loadCareerStats,
  type HudSnapshot,
  type PlayerRole,
  type RadarPath,
} from './game/types';

function formatClock(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem < 10 ? '0' : ''}${rem}`;
}

function getAimLabel(deg: number): string {
  const abs = Math.abs(deg);
  if (abs < 48) return 'Windshield';
  if (abs > 132) return 'Rear Window';
  return deg > 0 ? 'Driver Window' : 'Passenger Side';
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const markerLayerRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<HeatlineEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [radarPaths, setRadarPaths] = useState<RadarPath[]>([]);
  const [selectedRole, setSelectedRole] = useState<PlayerRole>('vip');

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    const engine = new HeatlineEngine(el, (snap) => {
      setHud(snap);
    });
    engineRef.current = engine;
    engine.attachMarkerLayer(markerLayerRef.current);
    setRadarPaths(engine.getRadarPaths());
    return () => {
      engine.attachMarkerLayer(null);
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const stats = useMemo(() => loadCareerStats(), [hud?.mode]);
  const crosshairGap = hud ? Math.round(6 + hud.crosshairSpread * 300) : 10;

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#0e1319] text-[#f3f5f8]">
      <div ref={mountRef} className="absolute inset-0 h-full w-full" />
      <div
        ref={markerLayerRef}
        className="pointer-events-none fixed inset-0 z-[15] overflow-hidden"
      />

      {/* Damage vignette */}
      {hud && hud.damageFlash > 0.02 && hud.mode === 'playing' && (
        <div
          className="pointer-events-none absolute inset-0 z-10"
          style={{
            background: `radial-gradient(circle at center, transparent 42%, rgba(220,38,38,${Math.min(0.6, hud.damageFlash * 0.65)}) 100%)`,
          }}
        />
      )}

      {/* LANDING / ROLE SELECT SCREEN */}
      {hud?.mode === 'menu' && (
        <div className="relative z-20 flex h-full w-full flex-col justify-between bg-gradient-to-r from-[#0c1219]/90 via-[#0c1219]/56 to-transparent p-8 sm:p-14">
          <div className="flex items-center justify-between">
            <span className="font-display text-lg font-bold tracking-wider text-white">
              HEATLINE
            </span>
            {stats.matches > 0 && (
              <div className="font-mono-tab flex items-center gap-2 text-xs text-slate-300">
                <span>{stats.wins} Wins</span>
                <span aria-hidden="true" className="text-slate-500">·</span>
                <span>{stats.escapes} Escapes</span>
                <span aria-hidden="true" className="text-slate-500">·</span>
                <span>{stats.kills} Eliminations</span>
              </div>
            )}
          </div>

          <div className="max-w-xl">
            <h1
              className="font-display text-5xl font-extrabold leading-[1.02] tracking-tight text-white sm:text-6xl"
              style={{ textWrap: 'balance' }}
            >
              Highway VIP Escort.
            </h1>
            <p className="mt-4 max-w-lg text-sm leading-relaxed text-slate-200 sm:text-base">
              Everyone starts inside cars on a rolling 2.4 km alpine mountain highway—take the main road or the secret backroad fork past cabins and grain silos, pop enemy tires and shoot drivers through windows, weave through live civilian traffic, cross the red steel truss bridge and lifting river drawbridge, and extract at Pine Ridge Lodge.
            </p>

            {/* Role selector: VIP, Cops, Robbers */}
            <div className="mt-7 inline-flex flex-wrap gap-1 rounded-md border border-white/15 bg-[#0e151d]/92 p-1">
              <button
                type="button"
                onClick={() => setSelectedRole('vip')}
                className={`flex items-center gap-2 rounded px-4 py-2.5 text-sm font-semibold transition-colors whitespace-nowrap ${
                  selectedRole === 'vip'
                    ? 'bg-amber-400 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Crown className="h-4 w-4" />
                Play as VIP
              </button>
              <button
                type="button"
                onClick={() => setSelectedRole('cops')}
                className={`flex items-center gap-2 rounded px-4 py-2.5 text-sm font-semibold transition-colors whitespace-nowrap ${
                  selectedRole === 'cops'
                    ? 'bg-sky-500 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Shield className="h-4 w-4" />
                Cop Escort
              </button>
              <button
                type="button"
                onClick={() => setSelectedRole('robbers')}
                className={`flex items-center gap-2 rounded px-4 py-2.5 text-sm font-semibold transition-colors whitespace-nowrap ${
                  selectedRole === 'robbers'
                    ? 'bg-red-500 text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Crosshair className="h-4 w-4" />
                Robber Pursuit
              </button>
            </div>

            <div className="mt-2.5 text-xs text-slate-300">
              {selectedRole === 'vip'
                ? 'Start inside the Armored VIP SUV. Clear jumps and drawbridges to reach the Rescue Helicopter.'
                : selectedRole === 'cops'
                  ? 'Escort the VIP SUV. Robbers start 215m behind—flip aim backward (Q) to defend the convoy.'
                  : 'Start 215m behind the convoy in a fast Muscle GT. Catch up and eliminate the VIP.'}
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => engineRef.current?.startMatch(selectedRole)}
                className="font-display rounded-md bg-white px-8 py-3.5 text-base font-bold tracking-wide text-slate-950 shadow-lg transition-colors hover:bg-amber-400 whitespace-nowrap"
              >
                Start Chase
              </button>
              <span className="text-xs text-slate-300">
                First to {WIN_ROUNDS} rounds · 2.4 km Alpine Highway
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-300">
            <span>WASD Drive & Steer</span>
            <span aria-hidden="true" className="text-slate-500">·</span>
            <span>Mouse 360° Aim & Shoot</span>
            <span aria-hidden="true" className="text-slate-500">·</span>
            <span>Q Flip Rear/Front</span>
            <span aria-hidden="true" className="text-slate-500">·</span>
            <span>Space Drift</span>
            <span aria-hidden="true" className="text-slate-500">·</span>
            <span>B Buy</span>
            <span aria-hidden="true" className="text-slate-500">·</span>
            <span>C Camera</span>
            <span aria-hidden="true" className="text-slate-500">·</span>
            <span>E Exit / Board Heli</span>
            <span aria-hidden="true" className="text-slate-500">·</span>
            <span>F Siren / Horn</span>
          </div>
        </div>
      )}

      {/* IN-GAME HUD */}
      {hud && (hud.mode === 'playing' || hud.mode === 'round_end') && (
        <div className="pointer-events-none fixed inset-0 z-20">
          {/* Top-Left: Curving Expressway Radar */}
          <div className="absolute left-4 top-4">
            <Radar
              paths={radarPaths}
              playerX={hud.radarPlayerX}
              playerZ={hud.radarPlayerZ}
              playerYaw={hud.radarPlayerYaw}
              entities={hud.radarEntities}
            />
          </div>

          {/* Top-Center: Scoreboard + Convoy Extraction Progress Bar */}
          <div className="absolute left-1/2 top-4 flex -translate-x-1/2 flex-col items-center gap-1.5">
            <div className="flex items-center gap-4 rounded-md border border-white/15 bg-[#0e141c]/90 px-5 py-2 shadow-lg">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-sky-400">COPS</span>
                <span className="font-mono-tab text-xl font-bold text-white">{hud.copScore}</span>
              </div>

              <div className="flex flex-col items-center border-x border-white/10 px-4">
                <span className="font-mono-tab text-lg font-bold leading-none text-amber-400">
                  {hud.freezeTimeLeft > 0
                    ? `0:0${Math.ceil(hud.freezeTimeLeft)}`
                    : formatClock(hud.roundTimeLeft)}
                </span>
                <span className="mt-0.5 text-[10px] font-medium text-slate-400">
                  {hud.freezeTimeLeft > 0 ? 'Engines Ready' : `Round ${hud.round}`}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <span className="font-mono-tab text-xl font-bold text-white">{hud.robberScore}</span>
                <span className="text-xs font-semibold text-red-400">ROBBERS</span>
              </div>
            </div>

            {/* Convoy Highway Distance & VIP Status */}
            <div className="w-[330px] rounded-md border border-white/12 bg-[#0e141c]/88 px-3 py-1.5 shadow">
              <div className="flex items-center justify-between text-[11px]">
                <span className="flex items-center gap-1.5 font-semibold text-orange-400">
                  <Crown className="h-3.5 w-3.5" />
                  VIP {hud.vipAlive ? `${Math.round((hud.vipHealth / hud.vipMaxHealth) * 100)}%` : 'DOWN'}
                </span>
                <span className="font-mono-tab text-emerald-400">
                  Helipad {hud.vipDistanceToHeli}m
                </span>
              </div>
              <div className="relative mt-1 h-1.5 w-full overflow-hidden rounded-sm bg-white/12">
                <div
                  className="h-full bg-orange-500 transition-all"
                  style={{ width: `${Math.round(hud.convoyProgress * 100)}%` }}
                />
              </div>
            </div>
          </div>

          {/* Top-Right: Recording Badge & Kill Feed */}
          <div className="absolute right-4 top-4 flex flex-col items-end gap-1.5">
            {hud.recording && (
              <div className="flex items-center gap-1.5 rounded border border-red-400/60 bg-[#0e141c]/92 px-2.5 py-1 text-[11px] font-semibold text-red-300 shadow">
                <Video className="h-3.5 w-3.5 text-red-400" />
                <span className="font-mono-tab">REC {formatClock(hud.recordingSec)}</span>
              </div>
            )}
            {hud.killFeed.map((item) => (
              <div
                key={item.id}
                className="flex items-center gap-2 rounded border border-white/10 bg-[#0e141c]/88 px-2.5 py-1 text-xs shadow"
              >
                <span
                  className={`font-semibold ${
                    item.killerTeam === 'cops' ? 'text-sky-400' : 'text-red-400'
                  }`}
                >
                  {item.killerName}
                </span>
                <span className="font-mono-tab text-[10px] text-slate-400">
                  {item.roadkill ? 'RAM' : item.headshot ? 'HS' : item.weaponLabel}
                </span>
                <span
                  className={`font-semibold ${
                    item.victimTeam === 'cops' ? 'text-sky-400' : 'text-red-400'
                  }`}
                >
                  {item.victimName}
                </span>
              </div>
            ))}
          </div>

          {/* 3 - 2 - 1 - GO! Launch Countdown Overlay */}
          {hud.mode === 'playing' && !hud.paused && !hud.buyOpen && (hud.freezeTimeLeft > 0 || hud.countdownGoFlash > 0) && (
            <div className="pointer-events-none absolute left-1/2 top-[23%] flex -translate-x-1/2 flex-col items-center">
              {hud.freezeTimeLeft > 0 ? (
                <>
                  <div
                    className={`font-display text-8xl font-black leading-none tracking-tight drop-shadow-[0_6px_18px_rgba(0,0,0,0.85)] sm:text-9xl ${
                      Math.ceil(hud.freezeTimeLeft) <= 1 ? 'text-amber-400' : 'text-white'
                    }`}
                  >
                    {Math.min(3, Math.ceil(hud.freezeTimeLeft))}
                  </div>
                  <div className="mt-2 rounded border border-white/20 bg-[#0c1219]/88 px-4 py-1 text-[11px] font-bold tracking-[0.22em] text-amber-300 shadow-lg">
                    GET READY
                  </div>
                </>
              ) : (
                <div
                  className="font-display text-8xl font-black leading-none tracking-wide text-emerald-400 drop-shadow-[0_6px_22px_rgba(0,0,0,0.9)] sm:text-9xl"
                  style={{ opacity: Math.min(1, hud.countdownGoFlash * 1.4) }}
                >
                  GO!
                </div>
              )}
            </div>
          )}

          {/* Center Crosshair (clean & unobstructed) */}
          {hud.alive && !hud.paused && !hud.buyOpen && (
            <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
              <div className="relative flex h-12 w-12 items-center justify-center">
                <span
                  className={`h-1 w-1 rounded-full ${
                    hud.ads ? 'bg-amber-300' : hud.inCar ? 'bg-amber-400' : 'bg-white'
                  } shadow`}
                />
                <span
                  className={`absolute h-2.5 w-[2px] ${hud.ads ? 'bg-amber-300/95' : 'bg-white/90'}`}
                  style={{ transform: `translateY(${-(hud.ads ? Math.max(4, crosshairGap * 0.55) : crosshairGap)}px)` }}
                />
                <span
                  className={`absolute h-2.5 w-[2px] ${hud.ads ? 'bg-amber-300/95' : 'bg-white/90'}`}
                  style={{ transform: `translateY(${hud.ads ? Math.max(4, crosshairGap * 0.55) : crosshairGap}px)` }}
                />
                <span
                  className={`absolute h-[2px] w-2.5 ${hud.ads ? 'bg-amber-300/95' : 'bg-white/90'}`}
                  style={{ transform: `translateX(${-(hud.ads ? Math.max(4, crosshairGap * 0.55) : crosshairGap)}px)` }}
                />
                <span
                  className={`absolute h-[2px] w-2.5 ${hud.ads ? 'bg-amber-300/95' : 'bg-white/90'}`}
                  style={{ transform: `translateX(${hud.ads ? Math.max(4, crosshairGap * 0.55) : crosshairGap}px)` }}
                />
              </div>
            </div>
          )}

          {/* Extraction Progress Bar / Drawbridge Alert / Context Prompt */}
          <div className="absolute left-1/2 top-[60%] flex -translate-x-1/2 flex-col items-center gap-2">
            {hud.tirePopAlert && (
              <div className="font-display rounded-md border border-amber-400/80 bg-[#0e141c]/92 px-4 py-1 text-xs font-extrabold tracking-wide text-amber-300 shadow-lg">
                {hud.tirePopAlert}
              </div>
            )}
            {hud.bridgeWarning && (
              <div className="rounded-md border border-sky-400/70 bg-[#0e141c]/92 px-4 py-1.5 text-xs font-bold tracking-wide text-sky-300 shadow-lg">
                {hud.bridgeWarning}
              </div>
            )}
            {hud.airborne && (
              <div className="font-display rounded bg-amber-500/90 px-3 py-0.5 text-xs font-extrabold tracking-widest text-slate-950 shadow">
                AIRBORNE
              </div>
            )}
            {hud.extractProgress > 0.01 && (
              <div className="w-60 rounded-md border border-emerald-400/60 bg-[#0e141c]/92 p-2.5 shadow-xl">
                <div className="text-center text-xs font-bold text-emerald-400">
                  Boarding Rescue Helicopter...
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-sm bg-white/15">
                  <div
                    className="h-full bg-emerald-400"
                    style={{ width: `${Math.round(hud.extractProgress * 100)}%` }}
                  />
                </div>
              </div>
            )}
            {hud.interactPrompt && (
              <div className="flex items-center gap-2 rounded-md border border-amber-400/50 bg-[#0e141c]/92 px-4 py-1.5 text-sm font-semibold text-white shadow">
                <Car className="h-4 w-4 text-amber-400" />
                {hud.interactPrompt}
              </div>
            )}
            {hud.statusNote && (
              <div className="rounded bg-[#0e141c]/84 px-3 py-1 text-xs font-medium text-slate-200">
                {hud.statusNote}
              </div>
            )}
            {hud.reloading && (
              <div className="w-36 overflow-hidden rounded bg-[#0e141c]/88 p-1">
                <div className="mb-1 text-center text-[10px] font-medium text-amber-400">
                  Reloading
                </div>
                <div className="h-1 w-full bg-white/10">
                  <div
                    className="h-full bg-amber-400"
                    style={{ width: `${Math.round(hud.reloadProgress * 100)}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Round End Banner */}
          {hud.mode === 'round_end' && hud.roundWinner && (
            <div className="absolute left-1/2 top-[30%] -translate-x-1/2 text-center">
              <div className="rounded-md border border-white/15 bg-[#0e141c]/92 px-8 py-4 shadow-2xl">
                <div
                  className={`font-display text-3xl font-extrabold tracking-tight ${
                    hud.roundWinner === 'cops' ? 'text-sky-400' : 'text-red-400'
                  }`}
                >
                  {hud.roundWinner === 'cops' ? 'Cops Escorted the VIP' : 'Robbers Stopped the VIP'}
                </div>
                <div className="mt-1 text-sm text-slate-300">{hud.roundReason}</div>
              </div>
            </div>
          )}

          {/* Bottom-Left: Health, Armor, Cash + Vehicle Cockpit Dash */}
          <div className="absolute bottom-4 left-4 flex flex-col gap-2">
            {hud.inCar && (
              <div className="flex items-center gap-4 rounded-md border border-white/15 bg-[#0e141c]/90 px-4 py-2.5 shadow-lg">
                <div>
                  <div className="font-mono-tab text-2xl font-bold leading-none text-amber-400">
                    {hud.carSpeedKmh}
                    <span className="ml-1 text-xs font-medium text-slate-400">KM/H</span>
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 text-[11px] font-medium text-slate-300">
                    <span>{hud.carName}</span>
                    <span aria-hidden="true" className="text-slate-600">·</span>
                    <span className="text-sky-300">{getAimLabel(hud.aimAngleDeg)}</span>
                  </div>
                </div>
                <div className="h-9 w-px bg-white/10" />
                <div className="w-32">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className={hud.carWarning ? 'font-semibold text-red-400' : 'text-slate-400'}>
                      {hud.carWarning ? 'Engine Critical' : 'Car Armor'}
                    </span>
                    <span className="font-mono-tab text-white">
                      {Math.round((hud.carHealth / hud.carMaxHealth) * 100)}%
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 w-full overflow-hidden rounded-sm bg-white/10">
                    <div
                      className={`h-full transition-all ${
                        hud.carWarning ? 'bg-red-500' : 'bg-emerald-400'
                      }`}
                      style={{ width: `${Math.max(0, (hud.carHealth / hud.carMaxHealth) * 100)}%` }}
                    />
                  </div>
                  <div className="mt-1 flex items-center gap-2.5 text-[10px] text-slate-400">
                    <span className="flex items-center gap-0.5 text-amber-300 font-semibold">
                      <RotateCcw className="h-3 w-3" /> Q
                    </span>
                    <span className="flex items-center gap-0.5">
                      <Camera className="h-3 w-3" /> C
                    </span>
                    {hud.carCanSiren && (
                      <span
                        className={`flex items-center gap-0.5 ${
                          hud.carSirenOn ? 'text-sky-400 font-semibold' : ''
                        }`}
                      >
                        <Siren className="h-3 w-3" /> F
                      </span>
                    )}
                    <span>E Exit</span>
                  </div>
                </div>
                <div className="h-9 w-px bg-white/10" />
                <div className="flex flex-col items-center" title="Tires (FL/FR/RL/RR)">
                  <div className="grid grid-cols-2 gap-x-2.5 gap-y-1.5 rounded border border-white/10 bg-black/25 px-1.5 py-1">
                    {([0, 1, 2, 3] as const).map((idx) => (
                      <span
                        key={idx}
                        className={`block h-2.5 w-1.5 rounded-[2px] ${
                          hud.carPoppedTires[idx] ? 'bg-red-500' : 'bg-emerald-400'
                        }`}
                      />
                    ))}
                  </div>
                  <span className="mt-0.5 text-[9px] font-medium tracking-wider text-slate-400">
                    {hud.carPoppedTires.some(Boolean) ? 'FLAT' : 'TIRES'}
                  </span>
                </div>
              </div>
            )}

            <div className="flex items-center gap-5 rounded-md border border-white/15 bg-[#0e141c]/90 px-4 py-2.5 shadow-lg">
              <div>
                <span className="block text-[10px] font-medium text-slate-400">
                  {hud.role === 'vip' ? 'VIP Health' : 'Health'}
                </span>
                <span
                  className={`font-mono-tab text-2xl font-bold leading-none ${
                    hud.health <= 35 ? 'text-red-400' : 'text-white'
                  }`}
                >
                  {hud.health}
                </span>
              </div>
              <div className="h-7 w-px bg-white/10" />
              <div>
                <span className="block text-[10px] font-medium text-slate-400">Armor</span>
                <span className="font-mono-tab text-2xl font-bold leading-none text-sky-400">
                  {hud.armor}
                </span>
              </div>
              <div className="h-7 w-px bg-white/10" />
              <div>
                <span className="block text-[10px] font-medium text-slate-400">Cash</span>
                <span className="font-mono-tab text-2xl font-bold leading-none text-emerald-400">
                  ${hud.cash.toLocaleString()}
                </span>
              </div>
            </div>
          </div>

          {/* Bottom-Right: Corner Hit Feedback + Weapon & Ammo */}
          <div className="absolute bottom-4 right-4 flex flex-col items-end gap-2">
            {hud.hitMarker !== 'none' && (
              <div
                className={`min-w-[148px] rounded-md border bg-[#0e141c]/92 px-3 py-1.5 shadow-lg ${
                  hud.hitMarker === 'kill' || hud.hitMarker === 'headshot'
                    ? 'border-red-500/80 text-red-400'
                    : hud.hitMarker === 'hit'
                      ? 'border-rose-400/75 text-rose-300'
                      : hud.hitMarker === 'tire' || hud.hitMarker === 'tire_pop'
                        ? 'border-amber-400/80 text-amber-300'
                        : 'border-slate-400/60 text-slate-200'
                }`}
              >
                <div className="flex items-center justify-between gap-2.5">
                  <div className="flex items-center gap-1.5">
                    <svg
                      viewBox="0 0 20 20"
                      className="h-4 w-4 shrink-0"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      fill="none"
                    >
                      {hud.hitMarker === 'car' ? (
                        <rect x="4" y="4" width="12" height="12" transform="rotate(45 10 10)" />
                      ) : hud.hitMarker === 'tire' || hud.hitMarker === 'tire_pop' ? (
                        <>
                          <circle cx="10" cy="10" r={hud.hitMarker === 'tire_pop' ? '7.5' : '6'} />
                          <circle cx="10" cy="10" r="2.2" />
                        </>
                      ) : (
                        <>
                          {hud.hitMarker === 'headshot' && <polygon points="10,2 18,10 10,18 2,10" strokeWidth="1.6" />}
                          <line x1="3" y1="3" x2="7.5" y2="7.5" />
                          <line x1="17" y1="3" x2="12.5" y2="7.5" />
                          <line x1="3" y1="17" x2="7.5" y2="12.5" />
                          <line x1="17" y1="17" x2="12.5" y2="12.5" />
                        </>
                      )}
                    </svg>
                    <span className="font-display text-xs font-extrabold tracking-widest">
                      {hud.hitMarker === 'kill'
                        ? 'KO'
                        : hud.hitMarker === 'headshot'
                          ? 'HEADSHOT'
                          : hud.hitMarker === 'hit'
                            ? 'HIT'
                            : hud.hitMarker === 'tire_pop'
                              ? 'TIRE BLOWN'
                              : hud.hitMarker === 'tire'
                                ? 'TIRE HIT'
                                : 'ARMOR HIT'}
                    </span>
                  </div>
                  {hud.hitDamage > 0 && (
                    <span className="font-mono-tab text-xs font-extrabold">
                      -{hud.hitDamage}
                    </span>
                  )}
                </div>
                {(hud.hitDetail || hud.hitTargetHpPct !== null) && (
                  <div className="mt-1 flex items-center gap-2">
                    {hud.hitTargetHpPct !== null && (
                      <div className="h-1 flex-1 overflow-hidden rounded-sm bg-white/15">
                        <div
                          className={`h-full transition-all duration-75 ${
                            hud.hitMarker === 'kill' || hud.hitMarker === 'headshot'
                              ? 'bg-red-400'
                              : hud.hitMarker === 'hit'
                                ? 'bg-rose-400'
                                : hud.hitMarker === 'tire' || hud.hitMarker === 'tire_pop'
                                  ? 'bg-amber-400'
                                  : 'bg-slate-300'
                          }`}
                          style={{ width: `${Math.max(0, Math.min(100, hud.hitTargetHpPct))}%` }}
                        />
                      </div>
                    )}
                    {hud.hitDetail && (
                      <span className="font-mono-tab text-[10px] font-semibold uppercase tracking-wide text-white/80">
                        {hud.hitDetail}
                      </span>
                    )}
                  </div>
                )}
              </div>
            )}
            <div className="rounded-md border border-white/15 bg-[#0e141c]/90 px-4 py-2.5 text-right shadow-lg">
              <div className="font-display text-xs font-bold tracking-wide text-slate-300">
                {hud.weaponLabel}
              </div>
              <div className="font-mono-tab mt-0.5 text-2xl font-bold leading-none text-white">
                {hud.ammoInMag}
                <span className="ml-1.5 text-sm font-medium text-slate-400">
                  / {hud.ammoReserve}
                </span>
              </div>
              <div className="mt-1.5 flex items-center justify-end gap-2 text-[10px] text-slate-400">
                <span>1 Primary</span>
                <span>2 Pistol</span>
                <span>RMB Zoom</span>
                <span>R Reload</span>
                {hud.canBuy && <span className="font-semibold text-amber-400">B Buy</span>}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* BUY MENU */}
      {hud?.buyOpen && (
        <BuyMenu
          team={hud.team}
          cash={hud.cash}
          armor={hud.armor}
          primaryWeapon={hud.primaryWeapon}
          canBuy={hud.canBuy}
          onBuyWeapon={(id) => engineRef.current?.buyWeapon(id)}
          onBuyArmor={() => engineRef.current?.buyArmor()}
          onClose={() => engineRef.current?.closeBuyMenu()}
        />
      )}

      {/* PAUSE MENU */}
      {hud?.paused && !hud.buyOpen && (hud.mode === 'playing' || hud.mode === 'round_end') && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/58 p-4">
          <div className="w-full max-w-sm rounded-lg border border-white/15 bg-[#121820] p-6 shadow-2xl">
            <h2 className="font-display text-2xl font-bold text-white">Paused</h2>
            <p className="mt-1 font-mono-tab text-xs text-slate-400">
              Kills {hud.kills} · Deaths {hud.deaths} · Role {hud.role.toUpperCase()}
            </p>

            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => engineRef.current?.resumeGame()}
                className="w-full rounded-md bg-amber-500 px-4 py-2.5 text-sm font-bold text-slate-950 transition-colors hover:bg-amber-400"
              >
                Resume Chase
              </button>

              {hud.canBuy && (
                <button
                  type="button"
                  onClick={() => engineRef.current?.openBuyMenu()}
                  className="flex w-full items-center justify-center gap-2 rounded-md border border-white/15 bg-white/[0.04] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-white/[0.09]"
                >
                  <ShoppingCart className="h-4 w-4 text-amber-400" />
                  Buy Menu (B)
                </button>
              )}

              <div className="grid grid-cols-3 gap-1.5 pt-1">
                {(['vip', 'cops', 'robbers'] as PlayerRole[]).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => engineRef.current?.switchRoleAndRestart(r)}
                    className={`rounded border px-2 py-2 text-xs font-semibold transition-colors ${
                      hud.role === r
                        ? 'border-amber-400 bg-amber-500/20 text-amber-300'
                        : 'border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/[0.08]'
                    }`}
                  >
                    {r === 'vip' ? 'VIP' : r === 'cops' ? 'Cops' : 'Robbers'}
                  </button>
                ))}
              </div>

              <div className="mt-2 border-t border-white/10 pt-3">
                <div className="flex items-center justify-between text-xs text-slate-300">
                  <span>Mouse Sensitivity</span>
                  <span className="font-mono-tab">{hud.sensitivity.toFixed(1)}×</span>
                </div>
                <input
                  type="range"
                  min={0.4}
                  max={2.2}
                  step={0.1}
                  value={hud.sensitivity}
                  onChange={(e) => engineRef.current?.setSensitivity(Number(e.target.value))}
                  className="mt-1.5 w-full accent-amber-500"
                />
                <button
                  type="button"
                  onClick={() => engineRef.current?.setMuted(!hud.muted)}
                  className="mt-3 flex w-full items-center justify-center gap-2 rounded-md border border-white/10 px-3 py-2 text-xs font-medium text-slate-300 transition-colors hover:bg-white/[0.06]"
                >
                  {hud.muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                  {hud.muted ? 'Unmute Audio' : 'Mute Audio'}
                </button>

                {/* Built-in Playtest Video Recorder */}
                {hud.recordingSupported && (
                  <div className="mt-2.5 flex flex-col gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (hud.recording) {
                          engineRef.current?.stopPlaytestRecording();
                        } else {
                          engineRef.current?.startPlaytestRecording();
                        }
                      }}
                      className={`flex w-full items-center justify-center gap-2 rounded-md border px-3 py-2 text-xs font-semibold transition-colors ${
                        hud.recording
                          ? 'border-red-400/70 bg-red-500/20 text-red-200 hover:bg-red-500/30'
                          : 'border-white/15 bg-white/[0.04] text-slate-200 hover:bg-white/[0.09]'
                      }`}
                    >
                      {hud.recording ? (
                        <>
                          <Square className="h-3.5 w-3.5 fill-current" />
                          Stop Recording ({formatClock(hud.recordingSec)})
                        </>
                      ) : (
                        <>
                          <Video className="h-3.5 w-3.5 text-amber-400" />
                          Record Playtest
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={!hud.hasRecording || hud.recording}
                      onClick={() => engineRef.current?.downloadPlaytestRecording()}
                      className={`flex w-full items-center justify-center gap-2 rounded-md border px-3 py-2 text-xs font-semibold transition-colors ${
                        hud.hasRecording && !hud.recording
                          ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
                          : 'cursor-not-allowed border-white/10 bg-white/[0.02] text-slate-500'
                      }`}
                    >
                      <Download className="h-3.5 w-3.5" />
                      Send Playtest Recording
                    </button>
                    {hud.hasRecording && !hud.recording && (
                      <p className="text-center text-[10px] leading-snug text-slate-400">
                        Downloads a .webm clip — attach it in chat so I can watch your playtest.
                      </p>
                    )}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => engineRef.current?.returnToMenu()}
                className="mt-1 w-full rounded-md px-4 py-2 text-xs font-medium text-slate-400 transition-colors hover:text-white"
              >
                Exit to Title
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MATCH END SUMMARY */}
      {hud?.mode === 'match_end' && hud.matchWinner && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/68 p-4">
          <div className="w-full max-w-md rounded-lg border border-white/15 bg-[#121820] p-8 text-center shadow-2xl">
            <div className="text-xs font-medium text-slate-400">Escort Match Complete</div>
            <h2
              className={`font-display mt-1 text-4xl font-extrabold tracking-tight ${
                hud.matchWinner === hud.team ? 'text-emerald-400' : 'text-red-400'
              }`}
            >
              {hud.matchWinner === hud.team ? 'Victory' : 'Defeat'}
            </h2>
            <p className="mt-2 font-mono-tab text-lg font-semibold text-white">
              Cops {hud.copScore} — {hud.robberScore} Robbers
            </p>

            <div className="mt-6 grid grid-cols-3 gap-3 border-y border-white/10 py-4">
              <div>
                <div className="font-mono-tab text-xl font-bold text-white">{hud.kills}</div>
                <div className="text-[11px] text-slate-400">Kills</div>
              </div>
              <div>
                <div className="font-mono-tab text-xl font-bold text-white">{hud.deaths}</div>
                <div className="text-[11px] text-slate-400">Deaths</div>
              </div>
              <div>
                <div className="font-mono-tab text-xl font-bold text-amber-400">
                  {hud.headshots}
                </div>
                <div className="text-[11px] text-slate-400">Headshots</div>
              </div>
            </div>

            <div className="mt-6 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => engineRef.current?.startMatch(hud.role)}
                className="rounded-md bg-amber-500 px-6 py-2.5 text-sm font-bold text-slate-950 transition-colors hover:bg-amber-400"
              >
                Play Again
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.returnToMenu()}
                className="rounded-md border border-white/15 px-5 py-2.5 text-sm font-semibold text-slate-200 transition-colors hover:bg-white/10"
              >
                Main Menu
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
