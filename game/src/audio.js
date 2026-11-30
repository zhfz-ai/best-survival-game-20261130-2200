// EMBERFALL — every sound is synthesized with WebAudio: no audio files,
// nothing to fetch. A tiny synth per effect, all through one master gain.
export class SoundBank {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.fireTimer = 0;
  }

  /** Create the context on the first user gesture; browsers forbid it before. */
  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    try {
      const AC = window.AudioContext ?? window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
    } catch {
      this.ctx = null;
    }
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.5;
  }

  /** One oscillator blip: frequency slides from `from` to `to`. */
  tone(from, to, seconds, type = 'sine', volume = 0.2, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), t0 + seconds);
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + seconds);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + seconds + 0.02);
  }

  /** A burst of filtered noise, for chops, hits and splashes. */
  noise(seconds, volume = 0.25, frequency = 1200, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * seconds));
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = frequency;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + seconds);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    src.start(t0);
  }

  /** Play a named effect. Unknown names do nothing. */
  play(name) {
    if (!this.ctx || this.muted) return;
    switch (name) {
      case 'chop':
        this.noise(0.09, 0.3, 900);
        this.tone(180, 90, 0.08, 'triangle', 0.18);
        break;
      case 'pickup':
        this.tone(660, 990, 0.12, 'sine', 0.16);
        break;
      case 'hit':
        this.noise(0.08, 0.3, 1600);
        this.tone(220, 110, 0.1, 'square', 0.12);
        break;
      case 'hurt':
        this.tone(320, 140, 0.22, 'sawtooth', 0.2);
        break;
      case 'wolf':
        this.tone(140, 90, 0.5, 'sawtooth', 0.14);
        this.tone(96, 70, 0.6, 'sawtooth', 0.1, 0.08);
        break;
      case 'die':
        this.tone(220, 55, 0.7, 'triangle', 0.22);
        break;
      case 'build':
        this.noise(0.12, 0.25, 700);
        this.tone(240, 360, 0.12, 'triangle', 0.14, 0.05);
        break;
      case 'craft':
        this.tone(520, 780, 0.14, 'sine', 0.16);
        this.tone(780, 1040, 0.14, 'sine', 0.12, 0.1);
        break;
      case 'eat':
        this.tone(300, 420, 0.1, 'sine', 0.14);
        this.tone(360, 480, 0.1, 'sine', 0.12, 0.09);
        break;
      case 'fire':
        this.noise(0.4, 0.12, 500);
        break;
      case 'dawn':
        this.tone(392, 523, 0.25, 'sine', 0.14);
        this.tone(523, 659, 0.25, 'sine', 0.12, 0.18);
        this.tone(659, 784, 0.3, 'sine', 0.12, 0.36);
        break;
      case 'dusk':
        this.tone(392, 262, 0.4, 'sine', 0.12);
        break;
      case 'win':
        [523, 659, 784, 1047].forEach((f, i) => this.tone(f, f, 0.3, 'sine', 0.15, i * 0.16));
        break;
      default:
        break;
    }
  }

  /** A soft crackle while a campfire burns; call once per frame with dt. */
  fireCrackle(dt, near) {
    if (!this.ctx || this.muted || !near) return;
    this.fireTimer -= dt;
    if (this.fireTimer <= 0) {
      this.fireTimer = 0.25 + Math.random() * 0.5;
      this.noise(0.05, 0.05, 2400);
    }
  }
}
