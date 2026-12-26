import { getRoomAt } from './floorplan.js';
import { getCatalogItem } from './mioCatalog.js';

const TILE_ROOMS = new Set(['entre', 'wc', 'wcd']);
const DEFAULT_MASTER_GAIN = 1.56; // +100% over 0.78 baseline

const SOUND_BANKS = {
  stepWood: [
    './assets/sounds/step-wood-1.ogg',
    './assets/sounds/step-wood-2.ogg',
    './assets/sounds/step-wood-3.ogg',
  ],
  stepTile: [
    './assets/sounds/step-tile-1.ogg',
    './assets/sounds/step-tile-2.ogg',
  ],
  stepCarpet: [
    './assets/sounds/step-carpet-1.ogg',
    './assets/sounds/step-carpet-2.ogg',
    './assets/sounds/step-carpet-3.ogg',
  ],
  doorOpen: [
    './assets/sounds/door-open-1.ogg',
    './assets/sounds/door-open-2.ogg',
  ],
  doorClose: [
    './assets/sounds/door-close-1.ogg',
    './assets/sounds/door-close-2.ogg',
  ],
  doorPocket: [
    './assets/sounds/door-pocket-slide.wav',
  ],
  dogBark: [
    './assets/sounds/dog-bark-1.ogg',
    './assets/sounds/dog-bark-2.ogg',
    './assets/sounds/dog-bark-3.ogg',
    './assets/sounds/dog-bark-4.ogg',
  ],
  voiceTalk: [
    './assets/sounds/voice-talk-1.ogg',
    './assets/sounds/voice-talk-2.ogg',
    './assets/sounds/voice-talk-3.ogg',
    './assets/sounds/voice-talk-4.ogg',
  ],
};

export class SoundEngine {
  constructor(camera, controller, furnitureManager) {
    this.camera = camera;
    this.controller = controller;
    this.furnitureManager = furnitureManager;

    this.ctx = null;
    this.masterGain = null;
    this.noiseBuffer = null;
    this.enabled = true;
    this.onStateChange = null;

    this.buffers = {};
    this.lastPickedIndex = {};
    this.preloadStarted = false;

    // Rate-limiters so large crowds of people/dogs stay natural
    this.lastNpcStepTime = 0;
    this.lastSpeechTime = 0;
    this.lastBarkTime = 0;
    this.lastToastTime = 0;

    this.bindUnlockListeners();
  }

  bindUnlockListeners() {
    const unlock = () => {
      if (!this.enabled) return;
      this.ensureContext();
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
  }

  ensureContext() {
    if (!this.enabled) return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = DEFAULT_MASTER_GAIN;
      const limiter = this.ctx.createDynamicsCompressor();
      limiter.threshold.value = -4;
      limiter.knee.value = 10;
      limiter.ratio.value = 8;
      limiter.attack.value = 0.004;
      limiter.release.value = 0.12;
      this.masterGain.connect(limiter);
      limiter.connect(this.ctx.destination);
      this.noiseBuffer = this.buildNoiseBuffer(this.ctx);
      this.preloadSamples(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  preloadSamples(ctx) {
    if (this.preloadStarted) return;
    this.preloadStarted = true;

    for (const [bank, urls] of Object.entries(SOUND_BANKS)) {
      this.buffers[bank] = [];
      for (const url of urls) {
        fetch(url)
          .then((res) => (res.ok ? res.arrayBuffer() : null))
          .then((arr) => (arr ? ctx.decodeAudioData(arr) : null))
          .then((decoded) => {
            if (decoded) this.buffers[bank].push(decoded);
          })
          .catch(() => {
            // Keep graceful procedural fallback if a file cannot load
          });
      }
    }
  }

  buildNoiseBuffer(ctx) {
    const len = ctx.sampleRate;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buf;
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.enabled ? DEFAULT_MASTER_GAIN : 0, this.ctx.currentTime, 0.03);
    }
    if (this.enabled) this.ensureContext();
    if (this.onStateChange) this.onStateChange(this.enabled);
  }

  toggle() {
    this.setEnabled(!this.enabled);
    return this.enabled;
  }

  spatialize(wx, wz, maxDist = 14) {
    const dx = wx - this.camera.position.x;
    const dz = wz - this.camera.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist >= maxDist) return null;

    const atten = Math.pow(Math.max(0, 1 - dist / maxDist), 1.65);
    const yaw = this.controller?.yaw || 0;
    const rx = Math.cos(yaw);
    const rz = -Math.sin(yaw);
    const pan = dist < 0.25 ? 0 : Math.max(-0.85, Math.min(0.85, (dx * rx + dz * rz) / Math.max(1.4, dist)));
    return { atten, pan, dist };
  }

  connectSpatialOutput(wx, wz, baseGain, maxDist = 14) {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || ctx.state !== 'running') return null;
    const sp = this.spatialize(wx, wz, maxDist);
    if (!sp) return null;

    const gainNode = ctx.createGain();
    gainNode.gain.value = baseGain * sp.atten;

    if (typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.value = sp.pan;
      gainNode.connect(panner);
      panner.connect(this.masterGain);
    } else {
      gainNode.connect(this.masterGain);
    }
    return { ctx, out: gainNode, now: ctx.currentTime };
  }

  pickSample(bankName) {
    const list = this.buffers[bankName];
    if (!list || list.length === 0) return null;
    if (list.length === 1) return list[0];
    let idx = Math.floor(Math.random() * list.length);
    if (idx === this.lastPickedIndex[bankName]) {
      idx = (idx + 1) % list.length;
    }
    this.lastPickedIndex[bankName] = idx;
    return list[idx];
  }

  playSample(bankName, wx, wz, baseGain, maxDist, opts = {}) {
    const buf = this.pickSample(bankName);
    if (!buf) return false;
    const node = this.connectSpatialOutput(wx, wz, baseGain, maxDist);
    if (!node) return true; // Inaudible due to distance/suspended ctx, skip fallback

    const { ctx, out, now } = node;
    const src = ctx.createBufferSource();
    src.buffer = buf;

    const rateMin = opts.rateMin ?? 0.94;
    const rateMax = opts.rateMax ?? 1.06;
    src.playbackRate.value = rateMin + Math.random() * (rateMax - rateMin);

    const startOffset = opts.startOffset ?? 0;
    const maxDur = opts.maxDuration ?? null;

    if (maxDur && maxDur < buf.duration - startOffset) {
      const env = ctx.createGain();
      env.gain.setValueAtTime(1, now);
      env.gain.setValueAtTime(1, now + Math.max(0.01, maxDur - 0.08));
      env.gain.exponentialRampToValueAtTime(0.001, now + maxDur);
      src.connect(env);
      env.connect(out);
      src.start(now, startOffset, maxDur + 0.02);
    } else {
      src.connect(out);
      src.start(now, startOffset);
    }
    return true;
  }

  getSurfaceAt(wx, wz) {
    const items = this.furnitureManager?.items || [];
    for (const item of items) {
      const spec = getCatalogItem(item.catalogId);
      if (!spec || spec.category !== 'rug') continue;
      const w = item.customW || spec.w;
      const d = item.customD || spec.d;
      const rad = (item.rotationDeg * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      const dx = wx - item.x;
      const dz = wz - item.z;
      const lx = dx * cos + dz * sin;
      const lz = -dx * sin + dz * cos;
      if (spec.shape === 'round') {
        if (Math.hypot(lx, lz) <= w / 2) return 'carpet';
      } else if (Math.abs(lx) <= w / 2 && Math.abs(lz) <= d / 2) {
        return 'carpet';
      }
    }
    const room = getRoomAt(wx, wz);
    if (room && TILE_ROOMS.has(room.id)) return 'tile';
    return 'wood';
  }

  playStep(wx, wz, isPlayer = false) {
    if (!this.enabled) return;
    if (!isPlayer) {
      const perfNow = performance.now() * 0.001;
      if (perfNow - this.lastNpcStepTime < 0.08) return;
      this.lastNpcStepTime = perfNow;
    }

    const surface = this.getSurfaceAt(wx, wz);
    const bank =
      surface === 'carpet' ? 'stepCarpet' : surface === 'tile' ? 'stepTile' : 'stepWood';
    const gain = isPlayer ? (surface === 'carpet' ? 0.34 : 0.28) : 0.14;
    const maxDist = isPlayer ? 5 : 9.5;

    if (this.playSample(bank, wx, wz, gain, maxDist, { rateMin: 0.92, rateMax: 1.08 })) {
      return;
    }

    // Minimal procedural fallback before buffers finish decoding
    const node = this.connectSpatialOutput(wx, wz, isPlayer ? 0.16 : 0.08, maxDist);
    if (!node) return;
    const { ctx, out, now } = node;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.frequency.setValueAtTime(surface === 'tile' ? 210 : 120, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.06);
    g.gain.setValueAtTime(0.5, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    osc.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  playDoor(wx, wz, isPocket = false, isOpening = true) {
    if (!this.enabled) return;
    if (isPocket) {
      this.playSample('doorPocket', wx, wz, 0.42, 15, {
        rateMin: isOpening ? 0.96 : 1.04,
        rateMax: isOpening ? 1.02 : 1.10,
        maxDuration: 0.55,
      });
      return;
    }
    const bank = isOpening ? 'doorOpen' : 'doorClose';
    this.playSample(bank, wx, wz, 0.45, 15, { rateMin: 0.94, rateMax: 1.06 });
  }

  playDoorLatch(wx, wz) {
    if (!this.enabled) return;
    const node = this.connectSpatialOutput(wx, wz, 0.24, 14);
    if (!node) return;
    const { ctx, out, now } = node;
    const snap = ctx.createOscillator();
    const sg = ctx.createGain();
    snap.type = 'triangle';
    snap.frequency.setValueAtTime(1400, now);
    snap.frequency.exponentialRampToValueAtTime(420, now + 0.025);
    sg.gain.setValueAtTime(0.35, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
    snap.connect(sg);
    sg.connect(out);
    snap.start(now);
    snap.stop(now + 0.035);
  }

  playDogBark(wx, wz, doubleBark = false, urgent = false) {
    if (!this.enabled) return;
    const perfNow = performance.now() * 0.001;
    const minGap = urgent ? 2.4 : 9.0;
    if (perfNow - this.lastBarkTime < minGap) return;
    this.lastBarkTime = perfNow;

    const rate = 0.92 + Math.random() * 0.16;
    this.playSample('dogBark', wx, wz, urgent ? 0.52 : 0.46, 17, { rateMin: rate, rateMax: rate });
    if (doubleBark) {
      setTimeout(() => {
        if (this.enabled) {
          this.playSample('dogBark', wx, wz, urgent ? 0.42 : 0.36, 17, {
            rateMin: rate * 1.05,
            rateMax: rate * 1.08,
          });
        }
      }, 210);
    }
  }

  playDogHowl(wx, wz) {
    if (!this.enabled) return;
    const perfNow = performance.now() * 0.001;
    if (perfNow - this.lastBarkTime < 2.4) return;
    this.lastBarkTime = perfNow;

    const node = this.connectSpatialOutput(wx, wz, 0.34, 18);
    if (!node) return;
    const { ctx, out, now } = node;

    const osc = ctx.createOscillator();
    const harm = ctx.createOscillator();
    const filt = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    const baseHz = 290 + Math.random() * 65;
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(baseHz, now);
    osc.frequency.exponentialRampToValueAtTime(baseHz * 1.62, now + 0.24);
    osc.frequency.setValueAtTime(baseHz * 1.58, now + 0.52);
    osc.frequency.exponentialRampToValueAtTime(baseHz * 0.85, now + 0.96);

    harm.type = 'sine';
    harm.frequency.setValueAtTime(baseHz * 2, now);
    harm.frequency.exponentialRampToValueAtTime(baseHz * 3.1, now + 0.26);
    harm.frequency.exponentialRampToValueAtTime(baseHz * 1.7, now + 0.96);

    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(620, now);
    filt.frequency.linearRampToValueAtTime(920, now + 0.28);
    filt.frequency.linearRampToValueAtTime(480, now + 0.96);
    filt.Q.value = 2.6;

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.75, now + 0.14);
    gain.gain.setValueAtTime(0.7, now + 0.56);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.98);

    const hGain = ctx.createGain();
    hGain.gain.value = 0.25;

    osc.connect(filt);
    harm.connect(hGain);
    hGain.connect(filt);
    filt.connect(gain);
    gain.connect(out);

    osc.start(now);
    harm.start(now);
    osc.stop(now + 1.0);
    harm.stop(now + 1.0);
  }

  playSpeechSyllable(wx, wz, gender = 'woman') {
    if (!this.enabled) return;
    const perfNow = performance.now() * 0.001;
    if (perfNow - this.lastSpeechTime < 0.28) return;
    this.lastSpeechTime = perfNow;

    const rateOpts =
      gender === 'man'
        ? { rateMin: 0.86, rateMax: 0.98, maxDuration: 0.38 }
        : { rateMin: 1.12, rateMax: 1.26, maxDuration: 0.35 };
    this.playSample('voiceTalk', wx, wz, 0.28, 12, rateOpts);
  }

  playToddlerStep(wx, wz) {
    if (!this.enabled) return;
    const perfNow = performance.now() * 0.001;
    if (perfNow - this.lastNpcStepTime < 0.07) return;
    this.lastNpcStepTime = perfNow;

    const surface = this.getSurfaceAt(wx, wz);
    const bank =
      surface === 'carpet' ? 'stepCarpet' : surface === 'tile' ? 'stepTile' : 'stepWood';
    this.playSample(bank, wx, wz, 0.09, 8.5, { rateMin: 1.28, rateMax: 1.48 });
  }

  playToddlerBabble(wx, wz) {
    if (!this.enabled) return;
    const perfNow = performance.now() * 0.001;
    if (perfNow - this.lastSpeechTime < 0.35) return;
    this.lastSpeechTime = perfNow;

    this.playSample('voiceTalk', wx, wz, 0.20, 11, {
      rateMin: 1.48,
      rateMax: 1.72,
      maxDuration: 0.28,
    });
  }

  playStartleGasp(wx, wz) {
    if (!this.enabled) return;
    this.playSample('voiceTalk', wx, wz, 0.32, 13, {
      rateMin: 1.32,
      rateMax: 1.44,
      maxDuration: 0.24,
    });
  }

  playGlassClink(wx, wz) {
    if (!this.enabled) return;
    const perfNow = performance.now() * 0.001;
    if (perfNow - this.lastToastTime < 1.6) return;
    this.lastToastTime = perfNow;

    const node = this.connectSpatialOutput(wx, wz, 0.24, 13);
    if (!node) return;
    const { ctx, out, now } = node;

    const baseHz = 2380 + Math.random() * 240;
    for (const [ratio, amp, dur] of [
      [1.0, 0.55, 0.42],
      [1.52, 0.34, 0.30],
      [2.38, 0.16, 0.18],
    ]) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseHz * ratio, now);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(amp, now + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0008, now + dur);
      osc.connect(g);
      g.connect(out);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    }
  }

  playTvMusicStep(wx, wz, beatIdx, chordHz, style = 'synthwave') {
    if (!this.enabled || !chordHz || chordHz.length === 0) return;
    const node = this.connectSpatialOutput(wx, wz, 0.08, 12.5);
    if (!node) return;
    const { ctx, out, now } = node;

    // Gentle rhythmic bass note on beats 0 & 2
    if (beatIdx % 2 === 0) {
      const bass = ctx.createOscillator();
      const bf = ctx.createBiquadFilter();
      const bg = ctx.createGain();
      bass.type = style === 'synthwave' ? 'sawtooth' : 'triangle';
      bass.frequency.setValueAtTime(chordHz[0] * 0.5, now);
      bf.type = 'lowpass';
      bf.frequency.value = style === 'aurora' ? 280 : 420;
      bg.gain.setValueAtTime(0.001, now);
      bg.gain.linearRampToValueAtTime(0.55, now + 0.02);
      bg.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
      bass.connect(bf);
      bf.connect(bg);
      bg.connect(out);
      bass.start(now);
      bass.stop(now + 0.38);
    }

    // Soft melodic arpeggio / chord shimmer note
    const noteHz = chordHz[beatIdx % chordHz.length];
    const lead = ctx.createOscillator();
    const lf = ctx.createBiquadFilter();
    const lg = ctx.createGain();
    lead.type = style === 'aurora' ? 'sine' : 'triangle';
    lead.frequency.setValueAtTime(noteHz * (beatIdx % 4 === 3 ? 2 : 1), now);
    lf.type = 'lowpass';
    lf.frequency.value = 1400;
    lg.gain.setValueAtTime(0.001, now);
    lg.gain.linearRampToValueAtTime(0.32, now + 0.025);
    lg.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    lead.connect(lf);
    lf.connect(lg);
    lg.connect(out);
    lead.start(now);
    lead.stop(now + 0.34);
  }

  playVacuumChime(wx, wz, kind = 'start') {
    if (!this.enabled) return;
    const node = this.connectSpatialOutput(wx, wz, 0.16, 10);
    if (!node) return;
    const { ctx, out, now } = node;

    const seq =
      kind === 'dock'
        ? [[659.25, 0.0, 0.14], [523.25, 0.12, 0.22]]
        : kind === 'return'
          ? [[587.33, 0.0, 0.12], [783.99, 0.10, 0.18]]
          : [[523.25, 0.0, 0.11], [659.25, 0.09, 0.12], [783.99, 0.18, 0.22]];

    for (const [freq, off, dur] of seq) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + off);
      g.gain.setValueAtTime(0.0008, now + off);
      g.gain.linearRampToValueAtTime(0.45, now + off + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0008, now + off + dur);
      osc.connect(g);
      g.connect(out);
      osc.start(now + off);
      osc.stop(now + off + dur + 0.02);
    }
  }

  // Subtle ProLeap leg-lift servo whir (climb) or muted rubber-wheel thump (drop) at kitchen thresholds
  playVacuumThreshold(wx, wz, kind = 'climb') {
    if (!this.enabled) return;
    const node = this.connectSpatialOutput(wx, wz, 0.14, 8.5);
    if (!node) return;
    const { ctx, out, now } = node;

    if (kind === 'climb') {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(195, now);
      osc.frequency.linearRampToValueAtTime(295, now + 0.24);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.32, now + 0.05);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.30);
      osc.connect(g);
      g.connect(out);
      osc.start(now);
      osc.stop(now + 0.32);
    } else {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(118, now);
      osc.frequency.exponentialRampToValueAtTime(48, now + 0.11);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.55, now + 0.012);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
      osc.connect(g);
      g.connect(out);
      osc.start(now);
      osc.stop(now + 0.15);
    }
  }

  // Continuous, subtle spatialized Dreame L50 robot vacuum airflow hum (plus gentle auto-empty swell at dock)
  updateVacuumHum(wx, wz, isRunning, isEmptying) {
    if (!this.enabled || !this.ctx || !this.masterGain || this.ctx.state !== 'running') {
      if (this._vacGain && this.ctx) {
        this._vacGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
      }
      return;
    }

    const active = Boolean(isRunning || isEmptying);
    const sp = active ? this.spatialize(wx, wz, isEmptying ? 10.5 : 7.8) : null;
    if (!sp) {
      if (this._vacGain) {
        this._vacGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.12);
      }
      return;
    }

    // Lazily create a lightweight continuous filtered-noise + soft brushless-motor voice
    if (!this._vacGain && this.noiseBuffer) {
      const ctx = this.ctx;
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      noise.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 340;
      filter.Q.value = 0.85;

      const motor = ctx.createOscillator();
      motor.type = 'triangle';
      motor.frequency.value = 168;
      const motorGain = ctx.createGain();
      motorGain.gain.value = 0.18;

      const gain = ctx.createGain();
      gain.gain.value = 0;

      const panner = typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;

      noise.connect(filter);
      filter.connect(gain);
      motor.connect(motorGain);
      motorGain.connect(gain);
      if (panner) {
        gain.connect(panner);
        panner.connect(this.masterGain);
      } else {
        gain.connect(this.masterGain);
      }

      noise.start();
      motor.start();
      this._vacGain = gain;
      this._vacFilter = filter;
      this._vacMotor = motor;
      this._vacPanner = panner;
    }

    if (!this._vacGain) return;
    const now = this.ctx.currentTime;
    const baseLevel = isEmptying ? 0.085 : 0.036;
    this._vacGain.gain.setTargetAtTime(baseLevel * sp.atten, now, 0.12);
    this._vacFilter.frequency.setTargetAtTime(isEmptying ? 520 : 320, now, 0.18);
    this._vacMotor.frequency.setTargetAtTime(isEmptying ? 230 : 164, now, 0.18);
    if (this._vacPanner) {
      this._vacPanner.pan.setTargetAtTime(sp.pan, now, 0.08);
    }
  }
}
