// All sound is synthesized with WebAudio at run time. No audio files,
// no network. A tiny helper builds short blips and filtered noise.
export class AudioSys {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this._crackleTimer = 0;
  }

  ensure() {
    if (!this.ctx) {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AC();
      } catch {
        this.ctx = null;
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') void this.ctx.resume();
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  _tone(freq, dur, type, vol, slideTo) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g);
    g.connect(this.ctx.destination);
    o.start(t0);
    o.stop(t0 + dur + 0.02);
  }

  _noise(dur, vol, filterFreq, type = 'lowpass') {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = filterFreq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f);
    f.connect(g);
    g.connect(this.ctx.destination);
    src.start(t0);
  }

  chop() {
    this._noise(0.09, 0.25, 900);
    this._tone(140, 0.08, 'triangle', 0.18, 70);
  }
  pickup() {
    this._tone(620, 0.09, 'sine', 0.16, 940);
  }
  build() {
    this._noise(0.12, 0.22, 500);
    this._tone(180, 0.1, 'triangle', 0.2, 90);
  }
  eat() {
    this._tone(300, 0.07, 'square', 0.08, 220);
    this._tone(380, 0.07, 'square', 0.08, 260);
  }
  hurt() {
    this._tone(110, 0.25, 'sawtooth', 0.22, 55);
    this._noise(0.15, 0.18, 400);
  }
  wolfDie() {
    this._tone(220, 0.4, 'sawtooth', 0.14, 60);
  }
  howl() {
    // A distant two-note howl: sine gliding up, then down.
    this._tone(520, 0.9, 'sine', 0.07, 780);
    this._tone(780, 0.9, 'sine', 0.05, 420);
  }
  thunder() {
    // Distant thunder: a low rumble that rolls off.
    this._noise(1.1, 0.3, 180);
    this._tone(70, 0.9, 'sine', 0.12, 40);
  }
  swing() {
    this._noise(0.12, 0.12, 2400, 'bandpass');
  }
  fire() {
    this._noise(0.3, 0.05, 1400, 'highpass');
  }
  win() {
    [523, 659, 784, 1047].forEach((f, i) => {
      setTimeout(() => this._tone(f, 0.35, 'triangle', 0.16), i * 140);
    });
  }
  lose() {
    [392, 330, 262, 196].forEach((f, i) => {
      setTimeout(() => this._tone(f, 0.4, 'triangle', 0.14), i * 160);
    });
  }

  // Called every frame while a campfire burns: sparse random crackles.
  update(dt, fireBurning) {
    if (!fireBurning || !this.ctx || this.muted) return;
    this._crackleTimer -= dt;
    if (this._crackleTimer <= 0) {
      this._crackleTimer = 0.25 + Math.random() * 0.6;
      this._noise(0.05, 0.035, 1800, 'bandpass');
    }
  }
}
