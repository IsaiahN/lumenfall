/** Procedural WebAudio SFX — no sound files (ambient CC0 playlist lives in Music.js). */
export class Audio {
  constructor() {
    this.ctx = null;
    this.hum = null;
    this.enabled = true;
  }
  ensure() {
    if (!this.ctx) {
      const C = window.AudioContext || window.webkitAudioContext;
      if (!C) return false;
      this.ctx = new C();
      // Continuous gentle beam hum
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const filter = this.ctx.createBiquadFilter();
      osc.type = 'sawtooth'; osc.frequency.value = 92;
      filter.type = 'lowpass'; filter.frequency.value = 280;
      gain.gain.value = 0;
      osc.connect(filter).connect(gain).connect(this.ctx.destination);
      osc.start();
      this.hum = gain;
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return true;
  }
  beam(on, intensity = 1) {
    if (!this.ctx) return; // wait for first user gesture
    this.hum.gain.setTargetAtTime(on ? 0.028 * intensity : 0, this.ctx.currentTime, 0.06);
  }
  tone(freq, dur = 0.12, type = 'sine', vol = 0.08, slide = 1) {
    if (!this.ensure()) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide !== 1) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.ctx.destination);
    o.start(t); o.stop(t + dur + 0.02);
  }
  noise(dur = 0.18, vol = 0.09, cutoff = 900) {
    if (!this.ensure()) return;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource(); src.buffer = buf;
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cutoff;
    const g = this.ctx.createGain(); g.gain.value = vol;
    src.connect(f).connect(g).connect(this.ctx.destination);
    src.start();
  }
  click() { this.tone(620, 0.06, 'triangle', 0.06, 0.75); }
  bond(type) { this.tone(type === '+' ? 440 : 520, 0.11, 'triangle', 0.07, 1.35); }
  pulse() { this.tone(120, 0.35, 'sawtooth', 0.11, 0.25); this.noise(0.32, 0.14, 650); }
  fracture() { this.noise(0.22, 0.08, 1500); }
  import() { this.tone(330, 0.18, 'sine', 0.07, 1.6); this.tone(495, 0.22, 'sine', 0.05, 1.2); }
  settled() {
    [261.6, 329.6, 392, 523.3].forEach((f, i) => setTimeout(() => this.tone(f, 0.6, 'triangle', 0.07), i * 90));
  }
  fail() { this.tone(180, 0.45, 'sawtooth', 0.06, 0.55); }
}
