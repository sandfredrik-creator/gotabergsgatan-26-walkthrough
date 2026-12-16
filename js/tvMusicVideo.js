import * as THREE from 'three';

const MUSIC_VIDEOS = [
  {
    id: 'neon-drive',
    artist: 'SOLARIS NORDIC',
    title: 'Midnight Neon Drive',
    style: 'synthwave',
    bpm: 112,
    palette: ['#0f0724', '#ff2a85', '#00e5ff', '#ffb84d'],
    chords: [
      [220, 261.63, 329.63], // Am
      [174.61, 220, 261.63], // F
      [196.0, 246.94, 293.66], // G
      [164.81, 196.0, 246.94], // Em
    ],
  },
  {
    id: 'concert-pulse',
    artist: 'LUNA & THE ECHOES',
    title: 'Electric Silhouettes',
    style: 'concert',
    bpm: 120,
    palette: ['#090d1a', '#38bdf8', '#f43f5e', '#facc15'],
    chords: [
      [261.63, 329.63, 392.0], // C
      [220.0, 261.63, 329.63], // Am
      [174.61, 220.0, 261.63], // F
      [196.0, 246.94, 293.66], // G
    ],
  },
  {
    id: 'aurora-bloom',
    artist: 'KRONOS AMBIENT',
    title: 'Aurora Over Gothenburg',
    style: 'aurora',
    bpm: 92,
    palette: ['#04131c', '#34d399', '#38bdf8', '#a78bfa'],
    chords: [
      [196.0, 246.94, 293.66], // G
      [164.81, 196.0, 246.94], // Em
      [261.63, 329.63, 392.0], // C
      [293.66, 369.99, 440.0], // D
    ],
  },
  {
    id: 'studio-gold',
    artist: 'THE HAGA GROOVE',
    title: 'Golden Velvet',
    style: 'retro_studio',
    bpm: 104,
    palette: ['#1a0f08', '#f59e0b', '#fb7185', '#fde68a'],
    chords: [
      [146.83, 174.61, 220.0], // Dm
      [196.0, 246.94, 293.66], // G
      [261.63, 329.63, 392.0], // C
      [220.0, 261.63, 329.63], // Am
    ],
  },
];

export class TvMusicVideoPlayer {
  constructor() {
    this.width = 512;
    this.height = 288;
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.width;
    this.canvas.height = this.height;
    this.ctx = this.canvas.getContext('2d');

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.magFilter = THREE.LinearFilter;

    this.screenColor = new THREE.Color('#224466');
    this.isOn = true;
    this.trackIndex = Math.floor(Math.random() * MUSIC_VIDEOS.length);
    this.elapsed = Math.random() * 12;
    this.trackDuration = 38;
    this.frameAccum = 0;
    this.lastBeatIdx = -1;

    this.onBeat = null; // (track, beatIdx, chordHz) => void

    this.particles = Array.from({ length: 42 }, (_, i) => ({
      x: ((i * 79) % 512) / 512,
      y: ((i * 137) % 288) / 288,
      speed: 0.12 + (i % 7) * 0.04,
      size: 1.5 + (i % 4) * 1.4,
      phase: i * 0.7,
    }));

    this.renderFrame();
  }

  get currentTrack() {
    return MUSIC_VIDEOS[this.trackIndex];
  }

  pickRandomNextTrack() {
    if (MUSIC_VIDEOS.length <= 1) return;
    let next = Math.floor(Math.random() * MUSIC_VIDEOS.length);
    if (next === this.trackIndex) {
      next = (this.trackIndex + 1 + Math.floor(Math.random() * (MUSIC_VIDEOS.length - 1))) % MUSIC_VIDEOS.length;
    }
    this.trackIndex = next;
    this.elapsed = 0;
    this.lastBeatIdx = -1;
    this.isOn = true;
    this.renderFrame();
  }

  cycleTvAction() {
    if (!this.isOn) {
      this.pickRandomNextTrack();
    } else {
      this.pickRandomNextTrack();
    }
  }

  togglePower() {
    this.isOn = !this.isOn;
    this.renderFrame();
  }

  update(dt) {
    if (!this.isOn) return;
    const cDt = Math.min(dt, 0.05);
    this.elapsed += cDt;

    if (this.elapsed >= this.trackDuration) {
      this.pickRandomNextTrack();
    }

    const track = this.currentTrack;
    const beatsPerSec = track.bpm / 60;
    const beatIdx = Math.floor(this.elapsed * beatsPerSec);
    if (beatIdx !== this.lastBeatIdx) {
      this.lastBeatIdx = beatIdx;
      const chordIdx = Math.floor(beatIdx / 4) % track.chords.length;
      if (this.onBeat) {
        this.onBeat(track, beatIdx, track.chords[chordIdx]);
      }
    }

    // Throttle redraw to ~30 fps for silky smooth video with minimal CPU cost
    this.frameAccum += cDt;
    if (this.frameAccum >= 1 / 30) {
      this.frameAccum = 0;
      this.renderFrame();
    }
  }

  renderFrame() {
    const { ctx, width: W, height: H } = this;

    if (!this.isOn) {
      ctx.fillStyle = '#0b0e12';
      ctx.fillRect(0, 0, W, H);
      this.screenColor.set('#0b0e12');
      this.texture.needsUpdate = true;
      return;
    }

    const track = this.currentTrack;
    const t = this.elapsed;
    const beatFloat = (t * track.bpm) / 60;
    const beatPulse = Math.pow(Math.max(0, 1 - (beatFloat % 1)), 2.2);
    const sceneCut = Math.floor(t / 6.5) % 3;
    const [cBg, cPri, cSec, cAcc] = track.palette;

    // Background sky / studio gradient
    const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
    bgGrad.addColorStop(0, cBg);
    bgGrad.addColorStop(0.65, sceneCut === 1 ? '#17192d' : cBg);
    bgGrad.addColorStop(1, '#07080d');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    if (track.style === 'synthwave') {
      this.drawSynthwave(ctx, W, H, t, beatPulse, sceneCut, cPri, cSec, cAcc);
    } else if (track.style === 'concert') {
      this.drawConcert(ctx, W, H, t, beatPulse, sceneCut, cPri, cSec, cAcc);
    } else if (track.style === 'aurora') {
      this.drawAurora(ctx, W, H, t, beatPulse, sceneCut, cPri, cSec, cAcc);
    } else {
      this.drawStudio(ctx, W, H, t, beatPulse, sceneCut, cPri, cSec, cAcc);
    }

    // Subtle film vignette + beat-synced equalizer bars at bottom-right
    const eqCount = 14;
    for (let i = 0; i < eqCount; i++) {
      const amp =
        0.25 +
        0.75 *
          Math.abs(Math.sin(t * 5.2 + i * 0.65)) *
          (0.55 + 0.45 * beatPulse);
      const bh = 6 + amp * 26;
      ctx.fillStyle = i % 2 === 0 ? cPri : cSec;
      ctx.globalAlpha = 0.72;
      ctx.fillRect(W - 14 - (eqCount - i) * 6, H - 14 - bh, 4, bh);
    }
    ctx.globalAlpha = 1;

    // Top-right broadcast channel bug
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.fillRect(W - 92, 12, 78, 22);
    ctx.fillStyle = cAcc;
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('NORDIC MTV', W - 20, 27);

    // Classic Music Video lower-third title card (shown in first 7s & every 18s)
    const cardMod = t % 18;
    if (cardMod < 7.5) {
      const slide = cardMod < 0.5 ? cardMod / 0.5 : cardMod > 6.8 ? (7.5 - cardMod) / 0.7 : 1;
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, slide));
      ctx.fillStyle = 'rgba(8, 10, 16, 0.76)';
      ctx.fillRect(16, H - 62, 276, 46);
      ctx.fillStyle = cPri;
      ctx.fillRect(16, H - 62, 4, 46);
      ctx.textAlign = 'left';
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 14px sans-serif';
      ctx.fillText(track.title, 28, H - 41);
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '11px sans-serif';
      ctx.fillText(`${track.artist}  ·  ${track.bpm} BPM`, 28, H - 24);
      ctx.restore();
    }

    // Update dynamic screen bounce light color
    this.screenColor.set(cPri).lerp(new THREE.Color(cSec), 0.35 + 0.3 * Math.sin(t * 1.4));
    this.screenColor.multiplyScalar(0.55 + 0.45 * beatPulse);
    this.texture.needsUpdate = true;
  }

  drawSynthwave(ctx, W, H, t, beat, cut, cPri, cSec, cAcc) {
    const horizon = H * 0.56;
    const sunR = 46 + beat * 8;
    const sunX = cut === 2 ? W * 0.38 : W * 0.5;
    const sunGrad = ctx.createLinearGradient(0, horizon - sunR * 2, 0, horizon);
    sunGrad.addColorStop(0, cAcc);
    sunGrad.addColorStop(1, cPri);
    ctx.fillStyle = sunGrad;
    ctx.beginPath();
    ctx.arc(sunX, horizon - 14, sunR, 0, Math.PI * 2);
    ctx.fill();

    // Horizon sun slice bands
    ctx.fillStyle = '#120826';
    for (let y = 0; y < 5; y++) {
      ctx.fillRect(sunX - sunR - 4, horizon - 4 - y * 10, sunR * 2 + 8, 2 + y * 0.7);
    }

    // Mountain ridge silhouettes
    ctx.fillStyle = '#140c29';
    ctx.beginPath();
    ctx.moveTo(0, horizon);
    for (let x = 0; x <= W; x += 32) {
      const mh = 12 + Math.abs(Math.sin(x * 0.025 + cut)) * 28;
      ctx.lineTo(x, horizon - mh);
    }
    ctx.lineTo(W, horizon);
    ctx.closePath();
    ctx.fill();

    // Moving perspective neon grid
    ctx.strokeStyle = cSec;
    ctx.lineWidth = 1.3;
    ctx.globalAlpha = 0.65;
    for (let i = -10; i <= 10; i++) {
      ctx.beginPath();
      ctx.moveTo(sunX + i * 10, horizon);
      ctx.lineTo(sunX + i * 62, H);
      ctx.stroke();
    }
    const scroll = (t * 1.4) % 1;
    for (let r = 0; r < 9; r++) {
      const frac = Math.pow((r + scroll) / 9, 2.0);
      const y = horizon + frac * (H - horizon);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Stylized silhouette performer foreground
    this.drawPerformer(ctx, W * 0.5, H, t, beat, cPri);
  }

  drawConcert(ctx, W, H, t, beat, cut, cPri, cSec, cAcc) {
    // Sweeping concert stage spotlight cones
    for (let i = 0; i < 4; i++) {
      const originX = W * (0.18 + i * 0.21);
      const sway = Math.sin(t * (1.2 + i * 0.3) + i) * 95;
      const grad = ctx.createLinearGradient(originX, 0, originX + sway, H);
      grad.addColorStop(0, i % 2 === 0 ? cPri : cSec);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.globalAlpha = 0.24 + beat * 0.22;
      ctx.beginPath();
      ctx.moveTo(originX - 10, 0);
      ctx.lineTo(originX + 10, 0);
      ctx.lineTo(originX + sway + 78, H);
      ctx.lineTo(originX + sway - 78, H);
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Floating concert lens bokeh particles
    for (const p of this.particles) {
      const px = ((p.x + t * 0.04) % 1) * W;
      const py = ((p.y + Math.sin(t + p.phase) * 0.06 + 1) % 1) * H;
      ctx.fillStyle = p.size > 4 ? cAcc : cPri;
      ctx.globalAlpha = 0.35 + beat * 0.35;
      ctx.beginPath();
      ctx.arc(px, py, p.size * (1 + beat * 0.4), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Central vocalist + 2 band silhouettes
    if (cut !== 1) this.drawPerformer(ctx, W * 0.28, H * 1.03, t + 1.1, beat, cSec, 0.78);
    if (cut !== 2) this.drawPerformer(ctx, W * 0.73, H * 1.03, t + 2.4, beat, cPri, 0.78);
    this.drawPerformer(ctx, W * 0.5, H, t, beat, '#ffffff', 1.05);
  }

  drawAurora(ctx, W, H, t, beat, cut, cPri, cSec, cAcc) {
    // Rippling northern lights curtains
    for (let layer = 0; layer < 3; layer++) {
      const grad = ctx.createLinearGradient(0, 20, 0, H * 0.72);
      grad.addColorStop(0, layer === 0 ? cPri : layer === 1 ? cSec : cAcc);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.globalAlpha = 0.34 + beat * 0.16;
      ctx.beginPath();
      ctx.moveTo(0, H * 0.72);
      for (let x = 0; x <= W; x += 16) {
        const y =
          H * (0.28 + layer * 0.06) +
          Math.sin(x * 0.015 + t * (0.9 + layer * 0.3) + layer) * (24 + beat * 12) +
          Math.cos(x * 0.03 - t * 0.7) * 14;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(W, H * 0.72);
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Stars
    for (const p of this.particles) {
      ctx.fillStyle = '#e2f8ff';
      ctx.globalAlpha = 0.35 + 0.5 * Math.sin(t * 2 + p.phase);
      ctx.fillRect(p.x * W, p.y * H * 0.65, 2, 2);
    }
    ctx.globalAlpha = 1;

    // City / waterfront silhouette at bottom
    ctx.fillStyle = '#050a10';
    ctx.fillRect(0, H * 0.72, W, H * 0.28);
    for (let bx = 0; bx < W; bx += 22) {
      const bh = 16 + ((bx * 37) % 34);
      ctx.fillRect(bx, H * 0.72 - bh, 18, bh);
    }
    this.drawPerformer(ctx, W * (cut === 1 ? 0.62 : 0.48), H, t, beat, cPri, 0.92);
  }

  drawStudio(ctx, W, H, t, beat, cut, cPri, cSec, cAcc) {
    // Warm radial studio backdrop
    const rad = ctx.createRadialGradient(W * 0.5, H * 0.45, 18, W * 0.5, H * 0.45, W * 0.52);
    rad.addColorStop(0, cAcc);
    rad.addColorStop(0.35, cPri);
    rad.addColorStop(1, '#120a06');
    ctx.globalAlpha = 0.52 + beat * 0.25;
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 1;

    // Rotating vinyl record graphic behind musicians
    ctx.save();
    ctx.translate(W * 0.5, H * 0.46);
    ctx.rotate(t * 0.7);
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 2;
    for (let r = 34; r <= 94; r += 15) {
      ctx.beginPath();
      ctx.arc(0, 0, r + beat * 4, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    this.drawPerformer(ctx, W * 0.36, H, t * 1.1, beat, cSec, 0.9);
    this.drawPerformer(ctx, W * 0.64, H, t * 0.9 + 1.4, beat, cAcc, 0.95);
  }

  drawPerformer(ctx, cx, baseY, t, beat, rimColor, scale = 1.0) {
    ctx.save();
    ctx.translate(cx, baseY);
    ctx.scale(scale, scale);

    const bounce = -beat * 7;
    const sway = Math.sin(t * 2.8) * 6;
    ctx.fillStyle = '#07090e';
    ctx.strokeStyle = rimColor;
    ctx.lineWidth = 2;

    // Torso
    ctx.beginPath();
    ctx.ellipse(sway * 0.5, -52 + bounce, 18, 36, sway * 0.012, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Head
    ctx.beginPath();
    ctx.arc(sway * 0.85, -96 + bounce, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Animated raising arms / mic silhouette
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#07090e';
    ctx.beginPath();
    ctx.moveTo(sway * 0.5 - 12, -70 + bounce);
    ctx.lineTo(-26 + Math.sin(t * 3.6) * 8, -98 + Math.cos(t * 4.2) * 10 + bounce);
    ctx.moveTo(sway * 0.5 + 12, -70 + bounce);
    ctx.lineTo(28 + Math.cos(t * 3.1) * 9, -86 + Math.sin(t * 3.8) * 12 + bounce);
    ctx.stroke();
    ctx.restore();
  }
}
