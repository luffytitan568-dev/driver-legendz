// All sound is synthesized with the Web Audio API.
const PROFILES = {
  // fire: pulses per engine revolution; harm: second oscillator ratio; turbo whistle; tone
  i4turbo: { fire: 2, idle: 900, harm: 0.5, turbo: 1, cutoff: 1800, drive: 3.5, types: ['sawtooth', 'square'], bov: true },
  v12: { fire: 6, idle: 1000, harm: 2, turbo: 0, cutoff: 5200, drive: 2.0, types: ['sawtooth', 'sawtooth'], detune: 12 },
  v8: { fire: 4, idle: 950, harm: 0.5, turbo: 0, cutoff: 3600, drive: 3.0, types: ['sawtooth', 'square'], detune: 8 },
  v8tt: { fire: 4, idle: 950, harm: 0.5, turbo: 0.8, cutoff: 3000, drive: 3.2, types: ['sawtooth', 'square'], bov: true },
  w16: { fire: 8, idle: 800, harm: 0.25, turbo: 1, cutoff: 2600, drive: 2.6, types: ['sawtooth', 'triangle'], bov: true },
};

class AudioSys {
  constructor() { this.ctx = null; this.vol = { master: 0.8, music: 0.55, sfx: 0.9 }; }

  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    const ctx = (this.ctx = new C());
    this.comp = ctx.createDynamicsCompressor();
    this.comp.threshold.value = -14;
    this.comp.ratio.value = 4;
    this.master = ctx.createGain();
    this.music = ctx.createGain();
    this.sfx = ctx.createGain();
    this.music.connect(this.master);
    this.sfx.connect(this.master);
    this.master.connect(this.comp);
    this.comp.connect(ctx.destination);
    // noise buffer
    const len = ctx.sampleRate * 2;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const shaper = (k) => { const n = 1024, c = new Float32Array(n); for (let i = 0; i < n; i++) { const x = (i / n) * 2 - 1; c[i] = ((1 + k) * x) / (1 + k * Math.abs(x)); } return c; };
    this.curve = shaper;
    this.applyVolumes();
    this.seq = null;
  }

  setVolumes(v) { Object.assign(this.vol, v); this.applyVolumes(); }
  applyVolumes() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.vol.master, t, 0.05);
    this.music.gain.setTargetAtTime(this.vol.music * 0.5, t, 0.05);
    this.sfx.gain.setTargetAtTime(this.vol.sfx, t, 0.05);
  }

  noiseSrc() { const s = this.ctx.createBufferSource(); s.buffer = this.noise; s.loop = true; return s; }

  // ------------------------------------------------------------ engine
  startEngine(profileId) {
    if (!this.ctx) return;
    this.stopEngine();
    const ctx = this.ctx, P = PROFILES[profileId] || PROFILES.v8;
    const e = { P };
    e.out = ctx.createGain(); e.out.gain.value = 0;
    e.filter = ctx.createBiquadFilter(); e.filter.type = 'lowpass'; e.filter.Q.value = 2;
    e.shaper = ctx.createWaveShaper(); e.shaper.curve = this.curve(P.drive);
    e.o1 = ctx.createOscillator(); e.o1.type = P.types[0];
    e.o2 = ctx.createOscillator(); e.o2.type = P.types[1];
    e.o3 = ctx.createOscillator(); e.o3.type = 'sawtooth';
    e.g1 = ctx.createGain(); e.g1.gain.value = 0.5;
    e.g2 = ctx.createGain(); e.g2.gain.value = 0.35;
    e.g3 = ctx.createGain(); e.g3.gain.value = P.detune ? 0.3 : 0;
    // amplitude "lumpiness" LFO for firing pulses
    e.lfo = ctx.createOscillator(); e.lfo.type = 'square';
    e.lfoG = ctx.createGain(); e.lfoG.gain.value = 0.18;
    e.amp = ctx.createGain(); e.amp.gain.value = 0.8;
    e.lfo.connect(e.lfoG); e.lfoG.connect(e.amp.gain);
    e.o1.connect(e.g1); e.o2.connect(e.g2); e.o3.connect(e.g3);
    e.g1.connect(e.amp); e.g2.connect(e.amp); e.g3.connect(e.amp);
    e.amp.connect(e.shaper); e.shaper.connect(e.filter); e.filter.connect(e.out); e.out.connect(this.sfx);
    // turbo whistle
    e.tn = this.noiseSrc();
    e.tf = ctx.createBiquadFilter(); e.tf.type = 'bandpass'; e.tf.Q.value = 18;
    e.tg = ctx.createGain(); e.tg.gain.value = 0;
    e.tn.connect(e.tf); e.tf.connect(e.tg); e.tg.connect(this.sfx);
    // wind
    e.wn = this.noiseSrc();
    e.wf = ctx.createBiquadFilter(); e.wf.type = 'lowpass'; e.wf.frequency.value = 700;
    e.wg = ctx.createGain(); e.wg.gain.value = 0;
    e.wn.connect(e.wf); e.wf.connect(e.wg); e.wg.connect(this.sfx);
    // tyre squeal
    e.sq = ctx.createOscillator(); e.sq.type = 'triangle'; e.sq.frequency.value = 820;
    e.sqLfo = ctx.createOscillator(); e.sqLfo.frequency.value = 9;
    e.sqLfoG = ctx.createGain(); e.sqLfoG.gain.value = 40;
    e.sqLfo.connect(e.sqLfoG); e.sqLfoG.connect(e.sq.frequency);
    e.sqn = this.noiseSrc();
    e.sqf = ctx.createBiquadFilter(); e.sqf.type = 'bandpass'; e.sqf.frequency.value = 1400; e.sqf.Q.value = 3;
    e.sqg = ctx.createGain(); e.sqg.gain.value = 0;
    e.sq.connect(e.sqg); e.sqn.connect(e.sqf); e.sqf.connect(e.sqg); e.sqg.connect(this.sfx);
    // nitro hiss
    e.nn = this.noiseSrc();
    e.nf = ctx.createBiquadFilter(); e.nf.type = 'bandpass'; e.nf.frequency.value = 900; e.nf.Q.value = 0.8;
    e.ng = ctx.createGain(); e.ng.gain.value = 0;
    e.nn.connect(e.nf); e.nf.connect(e.ng); e.ng.connect(this.sfx);
    for (const n of [e.o1, e.o2, e.o3, e.lfo, e.tn, e.wn, e.sq, e.sqLfo, e.sqn, e.nn]) n.start();
    this.eng = e;
    this.lastThrottle = 0;
  }

  updateEngine(rpm, throttle, speed, drift, nitro) {
    const e = this.eng;
    if (!e || !this.ctx) return;
    const t = this.ctx.currentTime, P = e.P;
    const f = (rpm / 60) * P.fire * 0.5;
    e.o1.frequency.setTargetAtTime(f, t, 0.03);
    e.o2.frequency.setTargetAtTime(f * P.harm, t, 0.03);
    e.o3.frequency.setTargetAtTime(f * (1 + (P.detune || 0) / 1000), t, 0.03);
    e.lfo.frequency.setTargetAtTime(f / 2, t, 0.03);
    e.filter.frequency.setTargetAtTime(400 + P.cutoff * (0.25 + 0.75 * throttle) * (0.5 + rpm / 16000), t, 0.05);
    e.out.gain.setTargetAtTime(0.11 + throttle * 0.11 + (nitro ? 0.05 : 0), t, 0.05);
    e.tf.frequency.setTargetAtTime(1800 + rpm * 0.55, t, 0.05);
    e.tg.gain.setTargetAtTime(P.turbo * throttle * (rpm / 9000) * 0.06, t, 0.08);
    e.wg.gain.setTargetAtTime(Math.min(0.22, speed / 500), t, 0.1);
    e.wf.frequency.setTargetAtTime(400 + speed * 8, t, 0.1);
    e.sqg.gain.setTargetAtTime(drift * 0.06, t, 0.05);
    e.ng.gain.setTargetAtTime(nitro ? 0.09 : 0, t, 0.08);
    e.nf.frequency.setTargetAtTime(nitro ? 1400 + Math.random() * 300 : 900, t, 0.05);
    if (P.bov && this.lastThrottle > 0.7 && throttle < 0.3) this.blowOff();
    this.lastThrottle = throttle;
  }

  shift(up) {
    if (!this.eng) return;
    if (up && this.eng.P.bov) this.blowOff(0.5);
  }

  stopEngine() {
    const e = this.eng;
    if (!e) return;
    const t = this.ctx.currentTime;
    for (const g of [e.out, e.tg, e.wg, e.sqg, e.ng]) g.gain.setTargetAtTime(0, t, 0.05);
    setTimeout(() => { for (const n of [e.o1, e.o2, e.o3, e.lfo, e.tn, e.wn, e.sq, e.sqLfo, e.sqn, e.nn]) try { n.stop(); } catch (_) {} }, 400);
    this.eng = null;
  }

  // ------------------------------------------------------------ one-shots
  burst({ type = 'bandpass', f0 = 1000, f1 = 1000, q = 1, dur = 0.3, gain = 0.3, attack = 0.005 } = {}) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const s = ctx.createBufferSource(); s.buffer = this.noise;
    s.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.sfx);
    s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  tone({ type = 'sine', f0 = 440, f1 = 440, dur = 0.2, gain = 0.2, attack = 0.005, out } = {}) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(out || this.sfx);
    o.start(t); o.stop(t + dur + 0.05);
  }
  blowOff(k = 1) { this.burst({ type: 'highpass', f0: 2500, f1: 1200, q: 1, dur: 0.35, gain: 0.12 * k, attack: 0.01 }); }
  nitro(mode) {
    const g = mode === 'shock' ? 0.5 : mode === 'perfect' ? 0.4 : 0.3;
    this.burst({ type: 'bandpass', f0: 300, f1: 3200, q: 1.2, dur: 0.6, gain: g, attack: 0.02 });
    this.tone({ type: 'sawtooth', f0: 80, f1: 300, dur: 0.4, gain: g * 0.3 });
    if (mode === 'shock') { this.tone({ type: 'sine', f0: 120, f1: 35, dur: 0.8, gain: 0.6 }); this.burst({ type: 'lowpass', f0: 1200, f1: 80, dur: 0.9, gain: 0.5 }); }
    if (mode === 'perfect') this.tone({ type: 'square', f0: 880, f1: 1760, dur: 0.25, gain: 0.08 });
  }
  crash(k = 1) {
    this.burst({ type: 'lowpass', f0: 2400, f1: 200, q: 0.7, dur: 0.5, gain: 0.55 * k, attack: 0.002 });
    this.tone({ type: 'sine', f0: 110, f1: 40, dur: 0.4, gain: 0.5 * k });
    this.burst({ type: 'highpass', f0: 4000, f1: 2500, q: 0.5, dur: 0.25, gain: 0.15 * k });
  }
  scrape() { this.burst({ type: 'bandpass', f0: 2600, f1: 1800, q: 4, dur: 0.18, gain: 0.08 }); }
  whoosh() { this.burst({ type: 'bandpass', f0: 600, f1: 2000, q: 1.5, dur: 0.35, gain: 0.25, attack: 0.08 }); }
  pickup() { this.tone({ type: 'square', f0: 660, f1: 1320, dur: 0.18, gain: 0.08 }); this.tone({ type: 'sine', f0: 990, f1: 1980, dur: 0.25, gain: 0.1 }); }
  click() { this.tone({ type: 'square', f0: 1400, f1: 700, dur: 0.05, gain: 0.06 }); }
  confirm() { this.tone({ type: 'square', f0: 700, f1: 1400, dur: 0.12, gain: 0.08 }); this.tone({ type: 'sine', f0: 1400, f1: 2100, dur: 0.18, gain: 0.08 }); }
  beep(go) { this.tone({ type: 'square', f0: go ? 1250 : 620, f1: go ? 1250 : 620, dur: go ? 0.5 : 0.18, gain: 0.12 }); }
  land() { this.burst({ type: 'lowpass', f0: 600, f1: 90, dur: 0.3, gain: 0.35 }); }
  callout() { this.tone({ type: 'triangle', f0: 1200, f1: 1600, dur: 0.12, gain: 0.05 }); }

  // ------------------------------------------------------------ music sequencer
  playMusic(kind = 'menu') {
    if (!this.ctx) return;
    if (this.seq && this.seq.kind === kind) return;
    this.stopMusic();
    const bpm = kind === 'menu' ? 118 : 132;
    const seq = { kind, step: 0, next: this.ctx.currentTime + 0.1, spb: 60 / bpm / 4 };
    // A minor-ish progression
    const roots = kind === 'menu' ? [45, 41, 48, 43] : [45, 45, 41, 43];
    const arpNotes = [0, 7, 12, 15, 12, 7, 3, 7];
    seq.timer = setInterval(() => {
      const ctx = this.ctx;
      while (seq.next < ctx.currentTime + 0.12) {
        const s = seq.step % 16, bar = Math.floor(seq.step / 16) % 4, t = seq.next;
        const root = roots[bar];
        if (s % 4 === 0) this._kick(t);
        if (s === 4 || s === 12) this._clap(t);
        if (kind === 'race' ? s % 2 === 1 : s % 4 === 2) this._hat(t, s % 4 === 2 ? 0.05 : 0.03);
        if (s % 2 === 0 || kind === 'race') this._bass(t, root - 12 + (s % 8 === 6 ? 12 : 0), seq.spb * 1.6);
        if (kind === 'race' || bar % 2 === 0) this._pluck(t, root + 12 + arpNotes[s % 8], seq.spb * 1.4, kind === 'race' ? 0.035 : 0.045);
        if (s === 0) this._pad(t, root + 12, seq.spb * 16);
        seq.next += seq.spb;
        seq.step++;
      }
    }, 25);
    this.seq = seq;
  }
  stopMusic() { if (this.seq) { clearInterval(this.seq.timer); this.seq = null; } }
  _mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  _env(t, g, a, d, peak) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
  _kick(t) {
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    this._env(t, g, 0.002, 0.28, 0.9);
    o.connect(g); g.connect(this.music); o.start(t); o.stop(t + 0.35);
  }
  _clap(t) {
    const s = this.ctx.createBufferSource(); s.buffer = this.noise;
    const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1600; f.Q.value = 0.9;
    const g = this.ctx.createGain(); this._env(t, g, 0.003, 0.18, 0.35);
    s.connect(f); f.connect(g); g.connect(this.music); s.start(t, Math.random()); s.stop(t + 0.25);
  }
  _hat(t, v) {
    const s = this.ctx.createBufferSource(); s.buffer = this.noise;
    const f = this.ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 8000;
    const g = this.ctx.createGain(); this._env(t, g, 0.001, 0.05, v * 4);
    s.connect(f); f.connect(g); g.connect(this.music); s.start(t, Math.random()); s.stop(t + 0.08);
  }
  _bass(t, note, dur) {
    const o = this.ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = this._mtof(note);
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 6;
    f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(140, t + dur);
    const g = this.ctx.createGain(); this._env(t, g, 0.005, dur, 0.28);
    o.connect(f); f.connect(g); g.connect(this.music); o.start(t); o.stop(t + dur + 0.05);
  }
  _pluck(t, note, dur, v) {
    const o = this.ctx.createOscillator(); o.type = 'square'; o.frequency.value = this._mtof(note);
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(3500, t); f.frequency.exponentialRampToValueAtTime(500, t + dur);
    const g = this.ctx.createGain(); this._env(t, g, 0.003, dur, v * 3);
    o.connect(f); f.connect(g); g.connect(this.music); o.start(t); o.stop(t + dur + 0.05);
  }
  _pad(t, note, dur) {
    for (const k of [0, 3, 7]) {
      const o = this.ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = this._mtof(note + k); o.detune.value = (Math.random() - 0.5) * 14;
      const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.03, t + dur * 0.3); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(f); f.connect(g); g.connect(this.music); o.start(t); o.stop(t + dur + 0.05);
    }
  }
}

export const audio = new AudioSys();
