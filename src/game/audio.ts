import type { WeaponId } from './types';

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private masterGain: GainNode | null = null;
  private limiter: DynamicsCompressorNode | null = null;
  private gunShaperStd: WaveShaperNode | null = null;
  private gunShaperHeavy: WaveShaperNode | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineSubOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private screechGain: GainNode | null = null;
  private screechSource: AudioBufferSourceNode | null = null;
  private sirenOsc: OscillatorNode | null = null;
  private sirenGain: GainNode | null = null;
  private sirenLfo: OscillatorNode | null = null;
  private lastBotShotMs = 0;
  private activeOneShots = 0;
  private readonly maxOneShots = 28;
  private visibilityHandler: (() => void) | null = null;

  public muted = false;

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();

      // Master limiter prevents overlapping firefights from clipping or tripping browser audio protection
      this.limiter = this.ctx.createDynamicsCompressor();
      this.limiter.threshold.value = -10;
      this.limiter.knee.value = 12;
      this.limiter.ratio.value = 10;
      this.limiter.attack.value = 0.003;
      this.limiter.release.value = 0.12;
      this.limiter.connect(this.ctx.destination);

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.45;
      this.masterGain.connect(this.limiter);

      // Single reusable soft-clipping buses (eliminates per-shot WaveShaperNode graph leaks!)
      this.gunShaperStd = this.ctx.createWaveShaper();
      this.gunShaperStd.curve = this.createSaturationCurve(16);
      this.gunShaperStd.oversample = 'none';
      this.gunShaperStd.connect(this.masterGain);

      this.gunShaperHeavy = this.ctx.createWaveShaper();
      this.gunShaperHeavy.curve = this.createSaturationCurve(24);
      this.gunShaperHeavy.oversample = 'none';
      this.gunShaperHeavy.connect(this.masterGain);

      this.createNoiseBuffer();
      this.initContinuousLoops();

      this.visibilityHandler = () => {
        if (!document.hidden && this.ctx && this.ctx.state !== 'running') {
          this.ctx.resume().catch(() => {});
        }
      };
      document.addEventListener('visibilitychange', this.visibilityHandler);
    }

    if (this.ctx.state !== 'running') {
      this.ctx.resume().catch(() => {});
    }
  }

  private ensureRunning(): boolean {
    if (!this.ctx || !this.masterGain) return false;
    if (this.ctx.state !== 'running') {
      this.ctx.resume().catch(() => {});
      return false;
    }
    return true;
  }

  /** Tracks temporary voice count and disconnects finished nodes cleanly so audio never stalls or leaks. */
  private trackAndCleanup(source: AudioScheduledSourceNode, nodes: AudioNode[]): void {
    this.activeOneShots += 1;
    source.onended = () => {
      this.activeOneShots = Math.max(0, this.activeOneShots - 1);
      for (const n of nodes) {
        try {
          n.disconnect();
        } catch {
          // ignore already-disconnected nodes
        }
      }
    };
  }

  public setMuted(m: boolean): void {
    this.muted = m;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(m ? 0 : 0.45, this.ctx.currentTime, 0.03);
    }
  }

  private createNoiseBuffer(): void {
    if (!this.ctx) return;
    const sampleRate = this.ctx.sampleRate;
    const len = sampleRate * 1.5;
    const buffer = this.ctx.createBuffer(1, len, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
  }

  private initContinuousLoops(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;

    // Car engine
    const engFilter = this.ctx.createBiquadFilter();
    engFilter.type = 'lowpass';
    engFilter.frequency.value = 340;

    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;

    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 55;

    this.engineSubOsc = this.ctx.createOscillator();
    this.engineSubOsc.type = 'triangle';
    this.engineSubOsc.frequency.value = 27.5;

    this.engineOsc.connect(engFilter);
    this.engineSubOsc.connect(engFilter);
    engFilter.connect(this.engineGain);
    this.engineGain.connect(this.masterGain);

    this.engineOsc.start();
    this.engineSubOsc.start();

    // Tire screech loop
    const scrFilter = this.ctx.createBiquadFilter();
    scrFilter.type = 'bandpass';
    scrFilter.frequency.value = 1850;
    scrFilter.Q.value = 6.5;

    this.screechGain = this.ctx.createGain();
    this.screechGain.gain.value = 0;

    this.screechSource = this.ctx.createBufferSource();
    this.screechSource.buffer = this.noiseBuffer;
    this.screechSource.loop = true;
    this.screechSource.connect(scrFilter);
    scrFilter.connect(this.screechGain);
    this.screechGain.connect(this.masterGain);
    this.screechSource.start();

    // Police siren loop
    this.sirenGain = this.ctx.createGain();
    this.sirenGain.gain.value = 0;
    const sirenFilter = this.ctx.createBiquadFilter();
    sirenFilter.type = 'bandpass';
    sirenFilter.frequency.value = 920;
    sirenFilter.Q.value = 2.0;

    this.sirenOsc = this.ctx.createOscillator();
    this.sirenOsc.type = 'sawtooth';
    this.sirenOsc.frequency.value = 740;

    this.sirenLfo = this.ctx.createOscillator();
    this.sirenLfo.type = 'sine';
    this.sirenLfo.frequency.value = 1.65;
    const lfoDepth = this.ctx.createGain();
    lfoDepth.gain.value = 230;

    this.sirenLfo.connect(lfoDepth);
    lfoDepth.connect(this.sirenOsc.frequency);
    this.sirenOsc.connect(sirenFilter);
    sirenFilter.connect(this.sirenGain);
    this.sirenGain.connect(this.masterGain);

    this.sirenOsc.start();
    this.sirenLfo.start();
  }

  public updateCarAudio(active: boolean, speedRatio: number, drifting: boolean, sirenOn: boolean): void {
    if (!this.ctx || !this.engineGain || !this.engineOsc || !this.engineSubOsc || !this.screechGain || !this.sirenGain) return;
    if (this.ctx.state !== 'running') {
      this.ctx.resume().catch(() => {});
      return;
    }
    const t = this.ctx.currentTime;
    if (!active) {
      this.engineGain.gain.setTargetAtTime(0, t, 0.08);
      this.screechGain.gain.setTargetAtTime(0, t, 0.06);
      this.sirenGain.gain.setTargetAtTime(0, t, 0.08);
      return;
    }
    const baseFreq = 48 + Math.min(1.4, Math.abs(speedRatio)) * 98;
    this.engineOsc.frequency.setTargetAtTime(baseFreq, t, 0.06);
    this.engineSubOsc.frequency.setTargetAtTime(baseFreq * 0.5, t, 0.06);
    this.engineGain.gain.setTargetAtTime(0.085 + Math.min(1, Math.abs(speedRatio)) * 0.095, t, 0.08);
    this.screechGain.gain.setTargetAtTime(drifting ? 0.095 : 0, t, 0.05);
    this.sirenGain.gain.setTargetAtTime(sirenOn ? 0.048 : 0, t, 0.08);
  }

  private createSaturationCurve(amount = 18): Float32Array<ArrayBuffer> {
    const samples = 256;
    const buffer = new ArrayBuffer(samples * 4);
    const curve = new Float32Array(buffer);
    const k = amount;
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / samples - 1;
      curve[i] = ((3 + k) * x * 20 * (Math.PI / 180)) / (Math.PI + k * Math.abs(x));
    }
    return curve;
  }

  public playGunshot(weapon: WeaponId, volume = 1): void {
    if (!this.ensureRunning() || !this.ctx || !this.noiseBuffer || !this.gunShaperStd || !this.gunShaperHeavy) return;

    const isPlayerShot = volume >= 0.85;
    if (!isPlayerShot) {
      const now = performance.now();
      if (now - this.lastBotShotMs < 52 || this.activeOneShots > this.maxOneShots - 8) return;
      this.lastBotShotMs = now;
    }

    const t = this.ctx.currentTime;
    const jit = 0.94 + Math.random() * 0.12;

    let dur = 0.14;
    let bodyFreq = 155;
    let bodyVol = 0.42;
    let crackFreq = 3000;
    let crackQ = 0.9;
    let tailCutoff = 1100;
    let tailDur = 0.24;
    let vol = 0.56 * volume;

    if (weapon === 'pistol') {
      dur = 0.10;
      bodyFreq = 215;
      bodyVol = 0.34;
      crackFreq = 3200;
      crackQ = 1.05;
      tailCutoff = 980;
      tailDur = 0.17;
      vol = 0.48 * volume;
    } else if (weapon === 'smg') {
      dur = 0.08;
      bodyFreq = 195;
      bodyVol = 0.30;
      crackFreq = 3700;
      crackQ = 1.15;
      tailCutoff = 1250;
      tailDur = 0.14;
      vol = 0.44 * volume;
    } else if (weapon === 'rifle') {
      dur = 0.15;
      bodyFreq = 148;
      bodyVol = 0.48;
      crackFreq = 2850;
      crackQ = 0.85;
      tailCutoff = 1350;
      tailDur = 0.30;
      vol = 0.62 * volume;
    } else if (weapon === 'shotgun') {
      dur = 0.24;
      bodyFreq = 98;
      bodyVol = 0.68;
      crackFreq = 1750;
      crackQ = 0.65;
      tailCutoff = 920;
      tailDur = 0.42;
      vol = 0.78 * volume;
    }

    const shaperBus = weapon === 'shotgun' ? this.gunShaperHeavy : this.gunShaperStd;
    const bus = this.ctx.createGain();
    bus.gain.value = vol;
    bus.connect(shaperBus);

    // 1. Supersonic muzzle crack (ultra-fast bright burst)
    const crack = this.ctx.createBufferSource();
    crack.buffer = this.noiseBuffer;
    const crackFilter = this.ctx.createBiquadFilter();
    crackFilter.type = 'bandpass';
    crackFilter.frequency.setValueAtTime(crackFreq * jit, t);
    crackFilter.frequency.exponentialRampToValueAtTime(720 * jit, t + dur * 0.6);
    crackFilter.Q.value = crackQ;
    const crackGain = this.ctx.createGain();
    crackGain.gain.setValueAtTime(0.95, t);
    crackGain.gain.exponentialRampToValueAtTime(0.001, t + Math.min(0.09, dur * 0.72));
    crack.connect(crackFilter);
    crackFilter.connect(crackGain);
    crackGain.connect(bus);
    crack.start(t, Math.random() * 0.5);
    crack.stop(t + dur + 0.02);
    this.trackAndCleanup(crack, [crack, crackFilter, crackGain]);

    // 2. Low-end chest punch (chamber pressure wave)
    const osc = this.ctx.createOscillator();
    const oscGain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(bodyFreq * jit, t);
    osc.frequency.exponentialRampToValueAtTime(36, t + Math.min(0.14, dur * 0.8));
    oscGain.gain.setValueAtTime(bodyVol, t);
    oscGain.gain.exponentialRampToValueAtTime(0.001, t + Math.min(0.16, dur * 0.9));
    osc.connect(oscGain);
    oscGain.connect(bus);
    osc.start(t);
    osc.stop(t + Math.min(0.18, dur));
    this.trackAndCleanup(osc, [osc, oscGain]);

    // For quiet distant AI shots skip tail + bolt voices to keep the Web Audio graph razor-lean
    if (!isPlayerShot) {
      window.setTimeout(() => {
        try {
          bus.disconnect();
        } catch {
          // ignore
        }
      }, Math.ceil((dur + 0.08) * 1000));
      return;
    }

    // 3. Subtle open-highway acoustic tail
    const tail = this.ctx.createBufferSource();
    tail.buffer = this.noiseBuffer;
    const tailFilter = this.ctx.createBiquadFilter();
    tailFilter.type = 'lowpass';
    tailFilter.frequency.setValueAtTime(tailCutoff * jit, t + 0.015);
    tailFilter.frequency.exponentialRampToValueAtTime(190, t + tailDur);
    const tailGain = this.ctx.createGain();
    tailGain.gain.setValueAtTime(0.001, t);
    tailGain.gain.linearRampToValueAtTime(0.32, t + 0.018);
    tailGain.gain.exponentialRampToValueAtTime(0.001, t + tailDur);
    tail.connect(tailFilter);
    tailFilter.connect(tailGain);
    tailGain.connect(bus);
    tail.start(t, Math.random() * 0.6);
    tail.stop(t + tailDur + 0.03);
    this.trackAndCleanup(tail, [tail, tailFilter, tailGain, bus]);

    // 4. Crisp mechanical bolt / action snap
    const bolt = this.ctx.createBufferSource();
    bolt.buffer = this.noiseBuffer;
    const boltFilter = this.ctx.createBiquadFilter();
    boltFilter.type = 'highpass';
    boltFilter.frequency.value = 3400;
    const boltGain = this.ctx.createGain();
    const boltAt = t + (weapon === 'shotgun' ? 0.055 : 0.022);
    boltGain.gain.setValueAtTime(0.18, boltAt);
    boltGain.gain.exponentialRampToValueAtTime(0.001, boltAt + 0.028);
    bolt.connect(boltFilter);
    boltFilter.connect(boltGain);
    boltGain.connect(bus);
    bolt.start(boltAt, Math.random() * 0.4);
    bolt.stop(boltAt + 0.04);
    this.trackAndCleanup(bolt, [bolt, boltFilter, boltGain]);
  }

  public playReload(): void {
    if (!this.ensureRunning() || !this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;
    const click = (offset: number, freq: number) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, t + offset);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.5, t + offset + 0.045);
      g.gain.setValueAtTime(0.09, t + offset);
      g.gain.exponentialRampToValueAtTime(0.001, t + offset + 0.05);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t + offset);
      osc.stop(t + offset + 0.06);
      this.trackAndCleanup(osc, [osc, g]);
    };
    click(0, 620);
    click(0.32, 460);
    click(0.62, 860);
  }

  public playHitMarker(headshot: boolean): void {
    if (!this.ensureRunning() || !this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const t = this.ctx.currentTime;
    const jit = 0.94 + Math.random() * 0.12;

    if (headshot) {
      // Crisp helmet/skull crack + bright resonant brass-ceramic double-dink!
      const crack = this.ctx.createBufferSource();
      crack.buffer = this.noiseBuffer;
      const cbp = this.ctx.createBiquadFilter();
      cbp.type = 'bandpass';
      cbp.frequency.setValueAtTime(3400 * jit, t);
      cbp.frequency.exponentialRampToValueAtTime(1400 * jit, t + 0.045);
      cbp.Q.value = 1.9;
      const cg = this.ctx.createGain();
      cg.gain.setValueAtTime(0.82, t);
      cg.gain.exponentialRampToValueAtTime(0.001, t + 0.058);
      crack.connect(cbp);
      cbp.connect(cg);
      cg.connect(this.masterGain);
      crack.start(t, Math.random() * 0.4);
      crack.stop(t + 0.07);
      this.trackAndCleanup(crack, [crack, cbp, cg]);

      [
        { f: 2150, d: 0.095, v: 0.30, delay: 0 },
        { f: 3180, d: 0.12, v: 0.22, delay: 0.018 },
      ].forEach(({ f, d, v, delay }) => {
        if (!this.ctx || !this.masterGain) return;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f * jit, t + delay);
        osc.frequency.exponentialRampToValueAtTime(f * 0.88 * jit, t + delay + d * 0.85);
        g.gain.setValueAtTime(v, t + delay);
        g.gain.exponentialRampToValueAtTime(0.001, t + delay + d);
        osc.connect(g);
        g.connect(this.masterGain);
        osc.start(t + delay);
        osc.stop(t + delay + d + 0.015);
        this.trackAndCleanup(osc, [osc, g]);
      });

      const punch = this.ctx.createOscillator();
      const pg = this.ctx.createGain();
      punch.type = 'sine';
      punch.frequency.setValueAtTime(220, t);
      punch.frequency.exponentialRampToValueAtTime(58, t + 0.07);
      pg.gain.setValueAtTime(0.50, t);
      pg.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
      punch.connect(pg);
      pg.connect(this.masterGain);
      punch.start(t);
      punch.stop(t + 0.09);
      this.trackAndCleanup(punch, [punch, pg]);
    } else {
      // Tactile body/gear hit: punchy damped chest thwack + crisp high-mid transient tick
      const tick = this.ctx.createBufferSource();
      tick.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1950 * jit, t);
      bp.frequency.exponentialRampToValueAtTime(680 * jit, t + 0.04);
      bp.Q.value = 1.9;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.70, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.048);
      tick.connect(bp);
      bp.connect(g);
      g.connect(this.masterGain);
      tick.start(t, Math.random() * 0.5);
      tick.stop(t + 0.055);
      this.trackAndCleanup(tick, [tick, bp, g]);

      const thud = this.ctx.createOscillator();
      const tg = this.ctx.createGain();
      thud.type = 'sine';
      thud.frequency.setValueAtTime(280 * jit, t);
      thud.frequency.exponentialRampToValueAtTime(72, t + 0.055);
      tg.gain.setValueAtTime(0.46, t);
      tg.gain.exponentialRampToValueAtTime(0.001, t + 0.065);
      thud.connect(tg);
      tg.connect(this.masterGain);
      thud.start(t);
      thud.stop(t + 0.075);
      this.trackAndCleanup(thud, [thud, tg]);

      const click = this.ctx.createOscillator();
      const cg = this.ctx.createGain();
      click.type = 'triangle';
      click.frequency.setValueAtTime(1120 * jit, t);
      click.frequency.exponentialRampToValueAtTime(580 * jit, t + 0.025);
      cg.gain.setValueAtTime(0.16, t);
      cg.gain.exponentialRampToValueAtTime(0.001, t + 0.03);
      click.connect(cg);
      cg.connect(this.masterGain);
      click.start(t);
      click.stop(t + 0.035);
      this.trackAndCleanup(click, [click, cg]);
    }
  }

  public playTireHit(): void {
    if (!this.ensureRunning() || !this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const t = this.ctx.currentTime;
    const jit = 0.88 + Math.random() * 0.24;

    // 1. Hollow pressurized rubber bounce ("boomp-thwip" totally distinct from metal or flesh)
    const thump = this.ctx.createOscillator();
    const tg = this.ctx.createGain();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(145 * jit, t);
    thump.frequency.exponentialRampToValueAtTime(42, t + 0.085);
    tg.gain.setValueAtTime(0.56, t);
    tg.gain.exponentialRampToValueAtTime(0.001, t + 0.095);
    thump.connect(tg);
    tg.connect(this.masterGain);
    thump.start(t);
    thump.stop(t + 0.11);
    this.trackAndCleanup(thump, [thump, tg]);

    // 2. Rubber sidewall scuff / rubbery snap
    const scuff = this.ctx.createBufferSource();
    scuff.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(720 * jit, t);
    bp.frequency.exponentialRampToValueAtTime(420 * jit, t + 0.07);
    bp.Q.value = 1.6;
    const sg = this.ctx.createGain();
    sg.gain.setValueAtTime(0.42, t);
    sg.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
    scuff.connect(bp);
    bp.connect(sg);
    sg.connect(this.masterGain);
    scuff.start(t, Math.random() * 0.4);
    scuff.stop(t + 0.09);
    this.trackAndCleanup(scuff, [scuff, bp, sg]);

    // 3. Brief pressurized air leak chirp ("tss!") so you immediately hear it was a TIRE!
    const hiss = this.ctx.createBufferSource();
    hiss.buffer = this.noiseBuffer;
    const hbp = this.ctx.createBiquadFilter();
    hbp.type = 'bandpass';
    hbp.frequency.setValueAtTime(3800 * jit, t + 0.012);
    hbp.frequency.exponentialRampToValueAtTime(2200 * jit, t + 0.16);
    hbp.Q.value = 2.0;
    const hg = this.ctx.createGain();
    hg.gain.setValueAtTime(0.001, t);
    hg.gain.linearRampToValueAtTime(0.24, t + 0.02);
    hg.gain.exponentialRampToValueAtTime(0.001, t + 0.17);
    hiss.connect(hbp);
    hbp.connect(hg);
    hg.connect(this.masterGain);
    hiss.start(t, Math.random() * 0.5);
    hiss.stop(t + 0.18);
    this.trackAndCleanup(hiss, [hiss, hbp, hg]);
  }

  /** Distinct crisp metallic car-body bullet ping / ricochet (separate from heavy crash metal impact). */
  public playArmorHit(): void {
    if (!this.ensureRunning() || !this.ctx || !this.masterGain || !this.noiseBuffer) return;
    if (this.activeOneShots > this.maxOneShots) return;
    const t = this.ctx.currentTime;
    const jit = 0.85 + Math.random() * 0.3;

    const ping = this.ctx.createOscillator();
    const pg = this.ctx.createGain();
    ping.type = 'triangle';
    ping.frequency.setValueAtTime(1680 * jit, t);
    ping.frequency.exponentialRampToValueAtTime(920 * jit, t + 0.055);
    pg.gain.setValueAtTime(0.14, t);
    pg.gain.exponentialRampToValueAtTime(0.001, t + 0.065);
    ping.connect(pg);
    pg.connect(this.masterGain);
    ping.start(t);
    ping.stop(t + 0.075);
    this.trackAndCleanup(ping, [ping, pg]);

    const slap = this.ctx.createBufferSource();
    slap.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'highpass';
    bp.frequency.value = 2600;
    const sg = this.ctx.createGain();
    sg.gain.setValueAtTime(0.19, t);
    sg.gain.exponentialRampToValueAtTime(0.001, t + 0.032);
    slap.connect(bp);
    bp.connect(sg);
    sg.connect(this.masterGain);
    slap.start(t, Math.random() * 0.5);
    slap.stop(t + 0.04);
    this.trackAndCleanup(slap, [slap, bp, sg]);
  }

  public playKillConfirm(headshot = false): void {
    if (!this.ensureRunning() || !this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const t = this.ctx.currentTime;

    const kick = this.ctx.createOscillator();
    const kg = this.ctx.createGain();
    kick.type = 'sine';
    kick.frequency.setValueAtTime(headshot ? 140 : 122, t);
    kick.frequency.exponentialRampToValueAtTime(34, t + 0.16);
    kg.gain.setValueAtTime(0.62, t);
    kg.gain.exponentialRampToValueAtTime(0.001, t + 0.19);
    kick.connect(kg);
    kg.connect(this.masterGain);
    kick.start(t);
    kick.stop(t + 0.21);
    this.trackAndCleanup(kick, [kick, kg]);

    const offsets = headshot ? [0, 0.042] : [0.005];
    offsets.forEach((off, i) => {
      if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
      const start = t + off;
      const burst = this.ctx.createBufferSource();
      burst.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = headshot ? (i === 0 ? 3100 : 4200) : 2150;
      filter.Q.value = 3.2;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(headshot ? 0.36 : 0.28, start);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.055);
      burst.connect(filter);
      filter.connect(g);
      g.connect(this.masterGain);
      burst.start(start, Math.random() * 0.4);
      burst.stop(start + 0.07);
      this.trackAndCleanup(burst, [burst, filter, g]);
    });

    const confirm = this.ctx.createOscillator();
    const cg = this.ctx.createGain();
    confirm.type = 'triangle';
    confirm.frequency.setValueAtTime(headshot ? 520 : 390, t + 0.02);
    confirm.frequency.exponentialRampToValueAtTime(headshot ? 410 : 290, t + 0.12);
    cg.gain.setValueAtTime(0.16, t + 0.02);
    cg.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    confirm.connect(cg);
    cg.connect(this.masterGain);
    confirm.start(t + 0.02);
    confirm.stop(t + 0.15);
    this.trackAndCleanup(confirm, [confirm, cg]);
  }

  public playTirePop(): void {
    if (!this.ensureRunning() || !this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const t = this.ctx.currentTime;

    const punch = this.ctx.createOscillator();
    const pg = this.ctx.createGain();
    punch.type = 'sine';
    punch.frequency.setValueAtTime(148, t);
    punch.frequency.exponentialRampToValueAtTime(34, t + 0.18);
    pg.gain.setValueAtTime(0.72, t);
    pg.gain.exponentialRampToValueAtTime(0.001, t + 0.21);
    punch.connect(pg);
    pg.connect(this.masterGain);
    punch.start(t);
    punch.stop(t + 0.22);
    this.trackAndCleanup(punch, [punch, pg]);

    const tear = this.ctx.createBufferSource();
    tear.buffer = this.noiseBuffer;
    const tbp = this.ctx.createBiquadFilter();
    tbp.type = 'bandpass';
    tbp.frequency.setValueAtTime(980, t);
    tbp.frequency.exponentialRampToValueAtTime(320, t + 0.12);
    tbp.Q.value = 1.1;
    const tg = this.ctx.createGain();
    tg.gain.setValueAtTime(0.68, t);
    tg.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    tear.connect(tbp);
    tbp.connect(tg);
    tg.connect(this.masterGain);
    tear.start(t, Math.random() * 0.3);
    tear.stop(t + 0.16);
    this.trackAndCleanup(tear, [tear, tbp, tg]);

    const hiss = this.ctx.createBufferSource();
    hiss.buffer = this.noiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(2900, t + 0.02);
    hp.frequency.exponentialRampToValueAtTime(680, t + 0.56);
    hp.Q.value = 1.3;
    const hg = this.ctx.createGain();
    hg.gain.setValueAtTime(0.001, t);
    hg.gain.linearRampToValueAtTime(0.36, t + 0.028);
    hg.gain.exponentialRampToValueAtTime(0.001, t + 0.58);
    const flutter = this.ctx.createOscillator();
    const flutterDepth = this.ctx.createGain();
    flutter.type = 'sine';
    flutter.frequency.value = 24;
    flutterDepth.gain.value = 0.08;
    flutter.connect(flutterDepth);
    flutterDepth.connect(hg.gain);
    flutter.start(t);
    flutter.stop(t + 0.6);
    this.trackAndCleanup(flutter, [flutter, flutterDepth]);

    hiss.connect(hp);
    hp.connect(hg);
    hg.connect(this.masterGain);
    hiss.start(t, Math.random() * 0.4);
    hiss.stop(t + 0.62);
    this.trackAndCleanup(hiss, [hiss, hp, hg]);
  }

  public playMetalImpact(): void {
    if (!this.ensureRunning() || !this.ctx || !this.masterGain || !this.noiseBuffer) return;
    if (this.activeOneShots > this.maxOneShots) return;
    const t = this.ctx.currentTime;
    const jit = 0.85 + Math.random() * 0.3;

    const slap = this.ctx.createBufferSource();
    slap.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2150 * jit, t);
    bp.frequency.exponentialRampToValueAtTime(680 * jit, t + 0.065);
    bp.Q.value = 1.8;
    const sg = this.ctx.createGain();
    sg.gain.setValueAtTime(0.28, t);
    sg.gain.exponentialRampToValueAtTime(0.001, t + 0.075);
    slap.connect(bp);
    bp.connect(sg);
    sg.connect(this.masterGain);
    slap.start(t, Math.random() * 0.5);
    slap.stop(t + 0.085);
    this.trackAndCleanup(slap, [slap, bp, sg]);

    const knock = this.ctx.createOscillator();
    const kg = this.ctx.createGain();
    knock.type = 'triangle';
    knock.frequency.setValueAtTime(290 * jit, t);
    knock.frequency.exponentialRampToValueAtTime(88, t + 0.055);
    kg.gain.setValueAtTime(0.18, t);
    kg.gain.exponentialRampToValueAtTime(0.001, t + 0.065);
    knock.connect(kg);
    kg.connect(this.masterGain);
    knock.start(t);
    knock.stop(t + 0.075);
    this.trackAndCleanup(knock, [knock, kg]);
  }

  public playCarDoor(): void {
    if (!this.ensureRunning() || !this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(150, t);
    osc.frequency.exponentialRampToValueAtTime(48, t + 0.12);
    g.gain.setValueAtTime(0.28, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.15);
    this.trackAndCleanup(osc, [osc, g]);
  }

  public playHorn(): void {
    if (!this.ensureRunning() || !this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;
    [392, 494].forEach((freq) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      const f = this.ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 1200;
      osc.frequency.value = freq;
      g.gain.setValueAtTime(0.08, t);
      g.gain.setValueAtTime(0.08, t + 0.22);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(f);
      f.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.3);
      this.trackAndCleanup(osc, [osc, f, g]);
    });
  }

  public playExplosion(): void {
    if (!this.ensureRunning() || !this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(820, t);
    filter.frequency.exponentialRampToValueAtTime(75, t + 0.9);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.8, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.0);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    src.start(t);
    src.stop(t + 1.05);
    this.trackAndCleanup(src, [src, filter, g]);

    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(110, t);
    osc.frequency.exponentialRampToValueAtTime(24, t + 0.6);
    og.gain.setValueAtTime(0.65, t);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.65);
    osc.connect(og);
    og.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.7);
    this.trackAndCleanup(osc, [osc, og]);
  }

  public playRoundCue(win: boolean): void {
    if (!this.ensureRunning() || !this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;
    const notes = win ? [392, 523.25, 659.25] : [311.13, 277.18, 220];
    notes.forEach((n, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = n;
      const start = t + idx * 0.11;
      g.gain.setValueAtTime(0.14, start);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.35);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(start);
      osc.stop(start + 0.36);
      this.trackAndCleanup(osc, [osc, g]);
    });
  }

  public playCountdownBeep(go: boolean): void {
    if (!this.ensureRunning() || !this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;
    if (go) {
      [880, 1318.5].forEach((freq, i) => {
        if (!this.ctx || !this.masterGain) return;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = i === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq, t);
        osc.frequency.exponentialRampToValueAtTime(freq * 1.02, t + 0.34);
        g.gain.setValueAtTime(i === 0 ? 0.24 : 0.16, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
        osc.connect(g);
        g.connect(this.masterGain);
        osc.start(t);
        osc.stop(t + 0.4);
        this.trackAndCleanup(osc, [osc, g]);
      });
    } else {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(523.25, t);
      g.gain.setValueAtTime(0.22, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.18);
      this.trackAndCleanup(osc, [osc, g]);
    }
  }

  public playBuy(): void {
    if (!this.ensureRunning() || !this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(740, t);
    osc.frequency.setValueAtTime(1046, t + 0.055);
    g.gain.setValueAtTime(0.13, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.18);
    this.trackAndCleanup(osc, [osc, g]);
  }

  public playDamage(): void {
    if (!this.ensureRunning() || !this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(120, t);
    osc.frequency.exponentialRampToValueAtTime(48, t + 0.11);
    g.gain.setValueAtTime(0.19, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.13);
    this.trackAndCleanup(osc, [osc, g]);
  }

  public playRoadkill(): void {
    if (!this.ensureRunning() || !this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(165, t);
    osc.frequency.exponentialRampToValueAtTime(38, t + 0.18);
    g.gain.setValueAtTime(0.32, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.22);
    this.trackAndCleanup(osc, [osc, g]);
  }

  public dispose(): void {
    if (this.visibilityHandler) {
      document.removeEventListener('visibilitychange', this.visibilityHandler);
      this.visibilityHandler = null;
    }
    try {
      this.engineOsc?.stop();
      this.engineSubOsc?.stop();
      this.screechSource?.stop();
      this.sirenOsc?.stop();
      this.sirenLfo?.stop();
      this.ctx?.close();
    } catch {
      // ignore
    }
    this.ctx = null;
    this.masterGain = null;
    this.limiter = null;
    this.gunShaperStd = null;
    this.gunShaperHeavy = null;
  }
}
