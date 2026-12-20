// audio.js — Dawnpost sound, synthesised with WebAudio oscillators only:
// a puttering radial engine that follows the throttle, wind that follows
// airspeed, a brass chime for rings, a soft thump for the mail drop, and a
// little dawn arpeggio on landing. Starts on the first user gesture.

export class DawnpostAudio {
  constructor() {
    this.ctx = null;
    this.engine = null;
    this.wind = null;
    this.muted = false;
  }

  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    const ctx = this.ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(ctx.destination);

    // Engine: two detuned saws through a lowpass, pitch from throttle.
    const engGain = ctx.createGain(); engGain.gain.value = 0.0;
    const engFilter = ctx.createBiquadFilter();
    engFilter.type = 'lowpass'; engFilter.frequency.value = 420;
    const oscA = ctx.createOscillator(); oscA.type = 'sawtooth'; oscA.frequency.value = 62;
    const oscB = ctx.createOscillator(); oscB.type = 'square'; oscB.frequency.value = 31;
    const putter = ctx.createOscillator(); putter.type = 'sine'; putter.frequency.value = 11;
    const putterGain = ctx.createGain(); putterGain.gain.value = 0.35;
    putter.connect(putterGain); putterGain.connect(engGain.gain);
    oscA.connect(engFilter); oscB.connect(engFilter);
    engFilter.connect(engGain); engGain.connect(this.master);
    oscA.start(); oscB.start(); putter.start();
    this.engine = { oscA, oscB, putter, engGain, engFilter };

    // Wind: filtered noise, level from airspeed.
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource(); noise.buffer = buffer; noise.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass'; windFilter.frequency.value = 700; windFilter.Q.value = 0.6;
    const windGain = ctx.createGain(); windGain.gain.value = 0.0;
    noise.connect(windFilter); windFilter.connect(windGain); windGain.connect(this.master);
    noise.start();
    this.wind = { windGain, windFilter };
  }

  update(state) {
    if (!this.ctx || !this.engine) return;
    const t = this.ctx.currentTime;
    const flying = state.phase === 'flying' || state.phase === 'title';
    const rpm = 52 + state.throttle * 78 + (state.boost ? 22 : 0);
    this.engine.oscA.frequency.setTargetAtTime(rpm, t, 0.08);
    this.engine.oscB.frequency.setTargetAtTime(rpm / 2, t, 0.08);
    this.engine.putter.frequency.setTargetAtTime(8 + state.throttle * 13, t, 0.1);
    this.engine.engGain.gain.setTargetAtTime(
      this.muted || !flying ? 0 : 0.05 + state.throttle * 0.10, t, 0.12);
    this.engine.engFilter.frequency.setTargetAtTime(320 + state.throttle * 620, t, 0.1);
    const windLevel = Math.max(0, (state.speed - 55) / 160) * 0.16;
    this.wind.windGain.gain.setTargetAtTime(this.muted || !flying ? 0 : windLevel, t, 0.2);
    this.wind.windFilter.frequency.setTargetAtTime(480 + state.speed * 5, t, 0.2);
  }

  tone(freq, dur, type = 'sine', gain = 0.16, delay = 0, slideTo = null) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx, t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator(); osc.type = type; osc.frequency.value = freq;
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(this.master);
    osc.start(t0); osc.stop(t0 + dur + 0.05);
  }

  ringChime() { this.tone(880, 0.5, 'sine', 0.18); this.tone(1318, 0.65, 'sine', 0.13, 0.09); }
  dropThump() { this.tone(140, 0.35, 'sine', 0.22, 0, 62); this.tone(660, 0.3, 'triangle', 0.1, 0.12); }
  gearClunk() { this.tone(96, 0.22, 'square', 0.10, 0, 58); }
  warningBeep() { this.tone(1175, 0.14, 'square', 0.05); }
  touchdown() {
    [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.7, 'triangle', 0.14, i * 0.13));
  }
  crash() {
    this.tone(90, 0.9, 'sawtooth', 0.25, 0, 34);
    this.tone(55, 1.1, 'square', 0.18, 0.05, 28);
  }
  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }
}
