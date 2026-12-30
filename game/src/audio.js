// Synthesized arena audio: stone rumble, granite clack, broom scrub,
// crowd swell. No audio files — everything is WebAudio noise and filters.

export class ArenaAudio {
  constructor() {
    this.ctx = null;
    this.rumbleGain = null;
    this.sweepGain = null;
  }

  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.8;
    this.master.connect(this.ctx.destination);
    this.noiseBuffer = this.makeNoise();
    // Continuous loops whose gains the game rides: stone rumble + sweeping.
    this.rumbleGain = this.loop(90, 'lowpass', 0);
    this.sweepGain = this.loop(2400, 'bandpass', 0);
  }

  makeNoise() {
    const len = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.04 * white) / 1.04; // brownish
      data[i] = last * 3.2;
    }
    return buf;
  }

  loop(freq, type, gain) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer; src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = type; filter.frequency.value = freq; filter.Q.value = 0.8;
    const g = this.ctx.createGain(); g.gain.value = gain;
    src.connect(filter).connect(g).connect(this.master);
    src.start();
    return g;
  }

  setRumble(level) {
    if (!this.ctx) return;
    this.rumbleGain.gain.setTargetAtTime(Math.min(0.5, level), this.ctx.currentTime, 0.08);
  }

  setSweep(level) {
    if (!this.ctx) return;
    this.sweepGain.gain.setTargetAtTime(Math.min(0.16, level * 0.16), this.ctx.currentTime, 0.05);
  }

  clack(strength = 0.7) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    // Granite knock: short filtered noise burst + a woody body tone.
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass'; filter.frequency.value = 1700; filter.Q.value = 2.2;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.65 * strength, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    src.connect(filter).connect(g).connect(this.master);
    src.start(t); src.stop(t + 0.16);
    const osc = this.ctx.createOscillator();
    osc.type = 'sine'; osc.frequency.setValueAtTime(320, t);
    osc.frequency.exponentialRampToValueAtTime(150, t + 0.1);
    const og = this.ctx.createGain();
    og.gain.setValueAtTime(0.3 * strength, t);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    osc.connect(og).connect(this.master);
    osc.start(t); osc.stop(t + 0.14);
  }

  crowdSwell(big = false) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer; src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass'; filter.frequency.value = 750; filter.Q.value = 0.45;
    const g = this.ctx.createGain();
    const peak = big ? 0.34 : 0.17;
    g.gain.setValueAtTime(0.001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.35);
    g.gain.exponentialRampToValueAtTime(0.001, t + (big ? 2.6 : 1.5));
    src.connect(filter).connect(g).connect(this.master);
    src.start(t); src.stop(t + 3);
  }

  whistle() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine'; osc.frequency.value = 2350;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.08, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
    osc.connect(g).connect(this.master);
    osc.start(t); osc.stop(t + 0.45);
  }
}
