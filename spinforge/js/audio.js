// Synthetisierter Sound über WebAudio: Surren, Metallschläge, Reißleine, Jingles.
export class Audio {
  constructor() {
    this.ctx = null; this.enabled = true; this.hums = [];
  }
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try { this.ctx = new AC(); } catch { return; }
    const c = this.ctx;
    this.master = c.createGain(); this.master.gain.value = this.enabled ? 0.8 : 0;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
    this.master.connect(comp); comp.connect(c.destination);
    const len = c.sampleRate * 1.5;
    this.noise = c.createBuffer(1, len, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }
  setEnabled(v) {
    this.enabled = v;
    if (this.master) this.master.gain.setTargetAtTime(v ? 0.8 : 0, this.ctx.currentTime, 0.05);
  }
  get ok() { return this.ctx && this.enabled; }

  noiseSrc() { const s = this.ctx.createBufferSource(); s.buffer = this.noise; s.loop = true; return s; }

  // Dauersurren eines Kreisels
  createHum(level = 1) {
    if (!this.ctx) return null;
    const c = this.ctx;
    const osc = c.createOscillator(); osc.type = 'sawtooth';
    const osc2 = c.createOscillator(); osc2.type = 'triangle';
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 600; f.Q.value = 6;
    const n = this.noiseSrc();
    const nf = c.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 2000; nf.Q.value = 2;
    const ng = c.createGain(); ng.gain.value = 0;
    const g = c.createGain(); g.gain.value = 0;
    osc.connect(f); osc2.connect(f); f.connect(g); n.connect(nf); nf.connect(ng); ng.connect(this.master); g.connect(this.master);
    osc.start(); osc2.start(); n.start();
    const h = { osc, osc2, f, g, ng, nf, n, level };
    this.hums.push(h);
    return h;
  }
  setHum(h, sf, wob, near = 1) {
    if (!h || !this.ctx) return;
    const t = this.ctx.currentTime;
    const base = 70 + sf * 230 + Math.sin(t * (6 + wob * 30)) * wob * 30;
    h.osc.frequency.setTargetAtTime(base, t, 0.05);
    h.osc2.frequency.setTargetAtTime(base * 2.01, t, 0.05);
    h.f.frequency.setTargetAtTime(300 + sf * 1600, t, 0.1);
    h.nf.frequency.setTargetAtTime(1200 + sf * 3400, t, 0.1);
    const v = sf > 0.001 ? (0.02 + sf * 0.05) * h.level * near : 0;
    h.g.gain.setTargetAtTime(v, t, 0.08);
    h.ng.gain.setTargetAtTime(v * 0.5, t, 0.08);
  }
  stopHums() {
    for (const h of this.hums) { try { h.g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05); h.ng.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05); const s = this.ctx.currentTime + 0.3; h.osc.stop(s); h.osc2.stop(s); h.n.stop(s); } catch { /* bereits gestoppt */ } }
    this.hums = [];
  }

  env(g, t, a, peak, dec) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
  }

  // Metallischer Zusammenstoß
  clash(power = 1, sameDir = true) {
    if (!this.ok) return;
    const c = this.ctx, t = c.currentTime, p = Math.min(1.6, power / 4 + 0.2);
    const n = this.noiseSrc();
    const bf = c.createBiquadFilter(); bf.type = 'bandpass'; bf.frequency.value = 2600 + Math.random() * 1500; bf.Q.value = 1.2;
    const g = c.createGain();
    n.connect(bf); bf.connect(g); g.connect(this.master);
    this.env(g, t, 0.002, 0.5 * p, 0.12 + p * 0.1);
    n.start(t); n.stop(t + 0.4);
    const base = sameDir ? 900 + Math.random() * 300 : 600 + Math.random() * 200;
    for (const k of [1, 2.76, 5.4]) {
      const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = base * k;
      const og = c.createGain();
      o.connect(og); og.connect(this.master);
      this.env(og, t, 0.002, 0.12 * p / k, 0.25 + p * 0.35);
      o.start(t); o.stop(t + 1);
    }
    if (power > 3) this.boom(0.5);
  }
  grind(power = 1) {
    if (!this.ok) return;
    const c = this.ctx, t = c.currentTime;
    const n = this.noiseSrc();
    const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 3000;
    const g = c.createGain();
    n.connect(f); f.connect(g); g.connect(this.master);
    this.env(g, t, 0.003, Math.min(0.25, power * 0.05), 0.08);
    n.start(t); n.stop(t + 0.2);
  }
  boom(v = 1) {
    if (!this.ok) return;
    const c = this.ctx, t = c.currentTime;
    const o = c.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(38, t + 0.5);
    const g = c.createGain(); o.connect(g); g.connect(this.master);
    this.env(g, t, 0.005, 0.7 * v, 0.55);
    o.start(t); o.stop(t + 0.7);
  }
  rip(power = 1) {
    if (!this.ok) return;
    const c = this.ctx, t = c.currentTime;
    const n = this.noiseSrc();
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 3;
    f.frequency.setValueAtTime(400, t); f.frequency.exponentialRampToValueAtTime(5000, t + 0.25);
    const g = c.createGain(); n.connect(f); f.connect(g); g.connect(this.master);
    this.env(g, t, 0.01, 0.5 * power, 0.3);
    n.start(t); n.stop(t + 0.5);
    const o = c.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(900 * power, t + 0.35);
    const og = c.createGain(); const lf = c.createBiquadFilter(); lf.type = 'lowpass'; lf.frequency.value = 2500;
    o.connect(lf); lf.connect(og); og.connect(this.master);
    this.env(og, t, 0.01, 0.12, 0.4);
    o.start(t); o.stop(t + 0.6);
  }
  beep(freq = 660, dur = 0.12, type = 'square', vol = 0.12) {
    if (!this.ok) return;
    const c = this.ctx, t = c.currentTime;
    const o = c.createOscillator(); o.type = type; o.frequency.value = freq;
    const g = c.createGain(); o.connect(g); g.connect(this.master);
    this.env(g, t, 0.005, vol, dur);
    o.start(t); o.stop(t + dur + 0.05);
  }
  tick() { this.beep(1400, 0.04, 'triangle', 0.06); }
  select() { this.beep(880, 0.06, 'triangle', 0.08); setTimeout(() => this.beep(1320, 0.08, 'triangle', 0.07), 50); }
  whoosh(v = 1) {
    if (!this.ok) return;
    const c = this.ctx, t = c.currentTime;
    const n = this.noiseSrc();
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.5;
    f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(2400, t + 0.18); f.frequency.exponentialRampToValueAtTime(500, t + 0.4);
    const g = c.createGain(); n.connect(f); f.connect(g); g.connect(this.master);
    this.env(g, t, 0.04, 0.3 * v, 0.35);
    n.start(t); n.stop(t + 0.5);
  }
  special() {
    if (!this.ok) return;
    this.boom(0.8);
    const c = this.ctx, t = c.currentTime;
    for (let i = 0; i < 3; i++) {
      const o = c.createOscillator(); o.type = 'sawtooth';
      o.frequency.setValueAtTime(200 + i * 100, t); o.frequency.exponentialRampToValueAtTime(1200 + i * 400, t + 0.5);
      const lf = c.createBiquadFilter(); lf.type = 'lowpass'; lf.frequency.value = 3000;
      const g = c.createGain(); o.connect(lf); lf.connect(g); g.connect(this.master);
      this.env(g, t, 0.02, 0.08, 0.6);
      o.start(t); o.stop(t + 0.8);
    }
  }
  thunder() {
    if (!this.ok) return;
    const c = this.ctx, t = c.currentTime;
    const n = this.noiseSrc();
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(6000, t); f.frequency.exponentialRampToValueAtTime(200, t + 1.2);
    const g = c.createGain(); n.connect(f); f.connect(g); g.connect(this.master);
    this.env(g, t, 0.003, 0.9, 1.3);
    n.start(t); n.stop(t + 1.5);
    this.boom(1);
  }
  countdown(final) { final ? (this.beep(880, 0.35, 'square', 0.13), this.beep(1320, 0.35, 'square', 0.08)) : this.beep(520, 0.12, 'square', 0.1); }
  jingle(win) {
    if (!this.ok) return;
    const notes = win ? [523, 659, 784, 1047, 1319] : [440, 392, 330, 262];
    notes.forEach((f, i) => setTimeout(() => this.beep(f, win ? 0.18 : 0.28, 'square', 0.09), i * (win ? 110 : 180)));
  }
  out() {
    if (!this.ok) return;
    const c = this.ctx, t = c.currentTime;
    const o = c.createOscillator(); o.type = 'triangle';
    o.frequency.setValueAtTime(900, t); o.frequency.exponentialRampToValueAtTime(80, t + 0.8);
    const g = c.createGain(); o.connect(g); g.connect(this.master);
    this.env(g, t, 0.01, 0.2, 0.8);
    o.start(t); o.stop(t + 1);
  }
}
