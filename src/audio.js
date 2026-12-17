// Fully synthesized ambience (no audio files): rain hiss + body, gusting wind,
// random drips, and thunder with distance-dependent delay and rumble.
export class Ambience {
  constructor() {
    this.ctx = null;
    this.enabled = false;
  }

  noiseBuffer(seconds, type) {
    const ctx = this.ctx;
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0, last = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        if (type === 'pink') {
          b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913;
          d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.2;
        } else if (type === 'brown') {
          last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5;
        } else d[i] = w;
      }
    }
    return buf;
  }

  loop(buf, ...nodes) {
    const src = this.ctx.createBufferSource();
    src.buffer = buf; src.loop = true;
    let prev = src;
    for (const n of nodes) { prev.connect(n); prev = n; }
    prev.connect(this.master);
    src.start(0, Math.random() * buf.duration);
    return src;
  }

  start() {
    if (this.ctx) { this.ctx.resume(); this.enabled = true; this.master.gain.setTargetAtTime(0.9, this.ctx.currentTime, 0.5); return; }
    const ctx = this.ctx = new AudioContext();
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.master.gain.setTargetAtTime(0.9, ctx.currentTime, 1.0);
    const comp = ctx.createDynamicsCompressor();
    this.master.connect(comp).connect(ctx.destination);

    const pink = this.noiseBuffer(6, 'pink');
    const brown = this.noiseBuffer(6, 'brown');
    const white = this.noiseBuffer(3, 'white');
    this.brown = brown; this.white = white;

    // rain: high hiss + mid "body" of drops on leaves
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 2200;
    this.rainHiss = ctx.createGain();
    this.loop(white, hp, this.rainHiss);
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 0.5;
    this.rainBody = ctx.createGain();
    this.loop(pink, bp, this.rainBody);

    // wind: brown noise through a moving band-pass
    this.windFilter = ctx.createBiquadFilter(); this.windFilter.type = 'bandpass'; this.windFilter.Q.value = 0.9;
    this.windGain = ctx.createGain();
    this.loop(brown, this.windFilter, this.windGain);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 600;
    this.windLow = ctx.createGain();
    this.loop(pink, lp, this.windLow);
    this.enabled = true;
  }

  stop() {
    if (!this.ctx) return;
    this.enabled = false;
    this.master.gain.setTargetAtTime(0, this.ctx.currentTime, 0.3);
  }

  drip() {
    const ctx = this.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator(); const g = ctx.createGain();
    const f = 900 + Math.random() * 1800;
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(f * 1.8, t + 0.05);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.05 + Math.random() * 0.05, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    o.connect(g).connect(this.master);
    o.start(t); o.stop(t + 0.15);
  }

  thunder(distance) {
    if (!this.enabled) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + 0.6 + distance * 3.5;
    const src = ctx.createBufferSource(); src.buffer = this.brown;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass';
    lp.frequency.setValueAtTime(900 - distance * 600, t);
    lp.frequency.exponentialRampToValueAtTime(90, t + 4);
    const g = ctx.createGain();
    const peak = 1.6 - distance * 0.9;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.08 + distance * 0.3);
    g.gain.setTargetAtTime(peak * 0.5, t + 0.5, 0.4);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 5.5 + distance * 2);
    src.connect(lp).connect(g).connect(this.master);
    src.start(t, Math.random() * 3); src.stop(t + 8);
    if (distance < 0.6) { // close strike: sharp crack
      const c = ctx.createBufferSource(); c.buffer = this.white;
      const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1200;
      const cg = ctx.createGain();
      cg.gain.setValueAtTime(0.0001, t - 0.05);
      cg.gain.exponentialRampToValueAtTime(0.5, t);
      cg.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
      c.connect(hp).connect(cg).connect(this.master);
      c.start(t - 0.05); c.stop(t + 0.4);
    }
  }

  update(rain, windStrength, gustNow) {
    if (!this.enabled) return;
    const t = this.ctx.currentTime;
    this.rainHiss.gain.setTargetAtTime(rain * 0.12, t, 0.3);
    this.rainBody.gain.setTargetAtTime(rain * 0.35, t, 0.3);
    const w = windStrength * (0.25 + gustNow);
    this.windGain.gain.setTargetAtTime(w * 0.55, t, 0.4);
    this.windFilter.frequency.setTargetAtTime(180 + w * 520, t, 0.5);
    this.windLow.gain.setTargetAtTime(w * 0.12, t, 0.5);
    if (Math.random() < 0.035 + rain * 0.04) this.drip();
  }
}
