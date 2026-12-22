// All music and effects, made in the browser with Web Audio. Nothing is downloaded.
// The music is written in G; every action plays a note of the chord sounding at that moment.

const BPM = 84, EIGHTH = 60 / BPM / 2, BAR = EIGHTH * 8;
const CHORDS = [[55, 59, 62, 67], [52, 55, 59, 64], [48, 55, 60, 64], [50, 57, 62, 66]]; // G, Em, C, D
const TUNE = [ // eight bars of eighth notes; 0 is a rest
  [74, 0, 71, 0, 67, 0, 71, 74], [76, 0, 74, 0, 71, 0, 0, 0], [72, 0, 76, 0, 79, 0, 76, 72], [74, 0, 0, 78, 81, 0, 0, 0],
  [79, 0, 78, 0, 74, 0, 71, 0], [71, 0, 74, 76, 0, 0, 79, 0], [76, 0, 72, 0, 74, 0, 76, 0], [74, 0, 69, 0, 66, 0, 0, 0],
];
const PENTATONIC = [67, 69, 71, 74, 76, 79, 81, 83, 86, 88, 91];
const hz = midi => 440 * 2 ** ((midi - 69) / 12);
const MAX_VOICES = 48;

export class Sound {
  constructor(ctx) {
    this.ctx = ctx; this.voices = 0; this.next = 0; this.step = 0; this.combo = 0; this.comboAt = -9; this.rumbleAt = 0; this.crackleAt = 0; this.chirpAt = 4; this.random = Math.random;
    const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
    // One chain for everything: gentle glue, then a limiter that sets the ceiling, then a soft edge.
    const clip = ctx.createWaveShaper(), curve = new Float32Array(1025);
    for (let i = 0; i < 1025; i++) { const x = i / 512 - 1; curve[i] = Math.abs(x) < 0.8 ? x : Math.sign(x) * (0.8 + 0.12 * Math.tanh((Math.abs(x) - 0.8) / 0.12)); }
    clip.curve = curve; clip.connect(ctx.destination);
    const comp = (threshold, ratio, attack, release, to) => { const c = ctx.createDynamicsCompressor(); Object.entries({ threshold, ratio, attack, release, knee: 8 }).forEach(([k, v]) => { c[k].value = v; }); c.connect(to); return c; };
    this.master = gain(1.25, comp(-16, 2.5, 0.01, 0.2, gain(0.8, comp(-4, 20, 0.002, 0.08, clip))));
    this.bus = {};
    for (const name of ['music', 'sfx', 'nature']) { const duck = gain(1, this.master); this.bus[name] = { duck, in: gain(1, duck) }; }
    this.room = ctx.createConvolver(); this.room.buffer = this.makeRoom(1.7); this.room.connect(gain(0.32, this.bus.sfx.in));
    this.musicRoom = ctx.createConvolver(); this.musicRoom.buffer = this.room.buffer; this.musicRoom.connect(gain(0.4, this.bus.music.in));
    this.layers = {};
    for (const [name, v] of Object.entries({ pluck: 1, pad: 1, bells: 0, strings: 0, drums: 0, shimmer: 0 })) { const g = gain(v, this.bus.music.in); g.connect(this.musicRoom); this.layers[name] = g; }
    this.noise = this.makeNoise(7.3); this.strings = new Map();
    this.beds = { rain: this.bed('bandpass', 1500, 0.5), wind: this.bed('lowpass', 320, 0.8), fire: this.bed('lowpass', 480, 0.7) };
  }

  // ---- raw material ----
  makeNoise(seconds) {
    const { ctx } = this, n = Math.floor(seconds * ctx.sampleRate), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }
  makeRoom(seconds) {
    const { ctx } = this, n = Math.floor(seconds * ctx.sampleRate), b = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let low = 0; for (let i = 0; i < n; i++) { low += ((Math.random() * 2 - 1) - low) * 0.35; d[i] = low * (1 - i / n) ** 3.2; } }
    return b;
  }
  bed(type, frequency, q) {
    const s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    s.buffer = this.noise; s.loop = true; f.type = type; f.frequency.value = frequency; f.Q.value = q; g.gain.value = 0;
    s.connect(f).connect(g).connect(this.bus.nature.in); s.start(0, this.random() * 5);
    return g;
  }
  /** A plucked string (Karplus-Strong), worked out once per note and kept. */
  stringBuffer(midi) {
    if (!this.strings.has(midi)) {
      const { ctx } = this, rate = ctx.sampleRate, n = Math.floor(rate * 1.8), b = ctx.createBuffer(1, n, rate), d = b.getChannelData(0), period = Math.max(2, Math.round(rate / hz(midi)));
      let last = 0;
      for (let i = 0; i < period; i++) { last += ((Math.random() * 2 - 1) - last) * 0.5; d[i] = last; }
      for (let i = period; i < n; i++) d[i] = 0.4975 * (d[i - period] + d[i - period + 1]);
      for (let i = 0, fade = Math.floor(rate * 0.1); i < fade; i++) d[n - 1 - i] *= i / fade;
      this.strings.set(midi, b);
    }
    return this.strings.get(midi);
  }

  // ---- instruments; `t` is a time on the audio clock ----
  voice(node, end) { this.voices++; node.onended = () => { this.voices--; node.disconnect(); }; node.stop(end); }
  pluck(midi, t, v, to) {
    if (this.voices > MAX_VOICES) return;
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = this.stringBuffer(midi);
    g.gain.setValueAtTime(v, t); s.connect(g).connect(to); s.start(t); this.voice(s, t + 1.8);
  }
  tone(freq, t, { v = 0.2, a = 0.005, d = 0.3, type = 'sine', to = this.bus.sfx.in, slide = 0, room = 0.3, cut = 0 } = {}) {
    if (this.voices > MAX_VOICES) return;
    const { ctx } = this, o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, slide), t + a + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
    let out = g; if (cut) { const f = ctx.createBiquadFilter(); f.frequency.value = cut; g.connect(f); out = f; }
    o.connect(g); out.connect(to); if (room) { const r = ctx.createGain(); r.gain.value = room; out.connect(r).connect(this.room); }
    o.start(t); this.voice(o, t + a + d + 0.05);
  }
  bell(midi, t, v, to = this.bus.sfx.in, long = 1) { this.tone(hz(midi), t, { v, d: 0.9 * long, to }); this.tone(hz(midi) * 2.76, t, { v: v * 0.22, d: 0.25 * long, to }); }
  hiss(t, { v = 0.2, a = 0.004, d = 0.2, type = 'bandpass', f = 1200, to = f, q = 0.8, out = this.bus.sfx.in, room = 0.2 } = {}) {
    if (this.voices > MAX_VOICES) return;
    const { ctx } = this, s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = this.noise; b.type = type; b.Q.value = q;
    b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(to, t + a + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
    s.connect(b).connect(g).connect(out); if (room) { const r = ctx.createGain(); r.gain.value = room; g.connect(r).connect(this.room); }
    s.start(t, this.random() * 5); this.voice(s, t + a + d + 0.05);
  }
  chord(t) { return CHORDS[Math.floor(Math.max(0, t - (this.origin ?? 0)) / BAR) % 4]; }

  // ---- music ----
  /** Writes the music up to `until` seconds on the audio clock. */
  schedule(until) {
    if (this.origin === undefined) this.origin = this.next = this.ctx.currentTime + 0.08;
    if (this.next < this.ctx.currentTime - 0.3) { const skip = Math.ceil((this.ctx.currentTime - this.next) / EIGHTH); this.step += skip; this.next += skip * EIGHTH; }
    while (this.next < until) { this.bar(this.step, this.next); this.step++; this.next += EIGHTH; }
  }
  bar(step, t) {
    const beat = step % 8, bar = Math.floor(step / 8), chord = CHORDS[bar % 4], L = this.layers, rest = Math.floor(bar / 8) % 3 === 2; // every third verse leaves the tune out
    if (beat === 0) {
      for (const [k, m] of chord.entries()) this.tone(hz(m), t, { v: 0.028, a: 0.5, d: BAR * 1.1, type: 'triangle', to: L.pad, room: 0, cut: 900 + k * 100 });
      this.pluck(chord[0] - 12, t, 0.34, L.pluck);
      this.tone(hz(chord[0] - 12), t, { v: 0.1, a: 0.3, d: BAR, type: 'sawtooth', to: L.strings, room: 0, cut: 420 }); this.tone(hz(chord[0] - 5), t, { v: 0.05, a: 0.4, d: BAR, type: 'sawtooth', to: L.strings, room: 0, cut: 500 });
    }
    if (beat % 2 === 1 || beat === 4) this.pluck(chord[[1, 2, 3, 2][(beat >> 1) % 4]], t, 0.13 + this.random() * 0.03, L.pluck);
    const n = TUNE[bar % 8][beat];
    if (n && !rest) { this.tone(hz(n), t, { v: 0.05, a: 0.03, d: 0.55, type: 'triangle', to: L.pluck, room: 0 }); this.tone(hz(n), t, { v: 0.012, a: 0.01, d: 0.25, type: 'square', to: L.pluck, room: 0, cut: 2200 }); }
    if (beat % 4 === 2) this.bell(chord[(bar + beat) % 4] + 24, t, 0.028, L.bells);
    if (beat % 2 === 0) this.tone(118, t, { v: beat % 4 === 0 ? 0.36 : 0.16, d: 0.17, slide: 52, to: L.drums, room: 0 });
    this.hiss(t, { v: beat % 2 ? 0.05 : 0.025, d: 0.05, f: 3800, out: L.drums, room: 0 });
    this.tone(hz(chord[beat % 4] + 36), t, { v: 0.009, d: 0.4, to: L.shimmer, room: 0 });
  }

  /** Follows the game: which layers play, what the weather does. Call a few times a second. */
  follow(game, t = this.ctx.currentTime) {
    const e = game.s.event, danger = game.danger, warn = danger?.phase === 'warn', near = e ? 1 - Math.max(0, e.t) / e.length : 0;
    const blooms = game.s.plots.filter(p => p.plant?.stage === 3).length, to = (g, v, speed = 0.7) => g.gain.setTargetAtTime(v, t, speed);
    to(this.layers.bells, blooms >= 4 ? 1 : 0); to(this.layers.strings, danger ? 1 : 0); to(this.layers.drums, danger ? (warn ? 0.45 : 1) : 0, 0.4);
    to(this.layers.shimmer, game.s.coins >= game.jar - 0.5 ? 1 : 0); to(this.layers.pluck, warn ? 0.6 : 1);
    const wet = e?.kind === 'storm' ? (warn ? near * 0.05 : 0.11) : e?.kind === 'rain' ? 0.06 : 0;
    to(this.beds.rain, wet); to(this.beds.wind, e?.kind === 'storm' ? 0.08 + near * 0.12 : 0.012); to(this.beds.fire, e?.kind === 'fire' ? (warn ? 0.05 : 0.16) : 0, 0.3);
    if (e?.kind === 'storm' && warn && t > this.rumbleAt) { this.thunder(t, 0.16 + near * 0.3, 1.6); this.rumbleAt = t + 7 - near * 3.5; }
    if (e?.kind === 'fire' && t > this.crackleAt) { this.crackle(t, warn ? 0.12 : 0.17); this.crackleAt = t + 0.05 + this.random() * (warn ? 0.3 : 0.12); }
    if (!e && t > this.chirpAt) { this.chirp(t); this.chirpAt = t + 5 + this.random() * 9; }
  }
  thunder(t, v, long) { this.hiss(t, { v, a: 0.12, d: long, type: 'lowpass', f: 420, to: 70, room: 0.6 }); this.tone(62, t, { v: v * 0.7, a: 0.1, d: long, slide: 34 }); this.tone(124, t, { v: v * 0.22, a: 0.08, d: long * 0.6, slide: 66, type: 'triangle' }); }
  crackle(t, v) { this.hiss(t, { v: v * (0.4 + this.random()), a: 0.001, d: 0.02 + this.random() * 0.03, f: 900 + this.random() * 2200, q: 2.5 }); }
  chirp(t) { const f = 2100 + this.random() * 700; for (let k = 0; k < 2 + this.random() * 3; k++) this.tone(f, t + k * 0.13, { v: 0.012, a: 0.01, d: 0.07, slide: f * 1.25, to: this.bus.nature.in, room: 0.8 }); }
  duck(t, depth = 0.55, hold = 0.5) { const g = this.bus.music.duck.gain; g.cancelScheduledValues(t); g.setTargetAtTime(depth, t + 0.05, 0.05); g.setTargetAtTime(1, t + 0.05 + hold, 0.4); }

  // ---- effects, named after the events the game reports ----
  play(type, d = {}, t = this.ctx.currentTime) {
    const c = this.chord(t), vary = 1 + (this.random() - 0.5) * 0.04;
    switch (type) {
      case 'plant': this.pluck(c[0], t, 0.5, this.bus.sfx.in); this.hiss(t, { v: 0.13, d: 0.09, f: 420 * vary, type: 'lowpass' }); break;
      case 'water': for (let k = 0; k < 4; k++) this.tone(hz(c[3 - k] + 24) * vary, t + k * 0.045, { v: 0.05, d: 0.12, slide: hz(c[3 - k] + 21) }); this.hiss(t, { v: 0.07, a: 0.02, d: 0.22, f: 2400, to: 900 }); break;
      case 'harvest': {
        this.combo = t - this.comboAt < 1.6 ? this.combo + 1 : 0; this.comboAt = t;
        const n = PENTATONIC[Math.min(this.combo, PENTATONIC.length - 1)];
        if (d.quality === 'golden') { for (const [k, m] of [67, 71, 74, 79, 83, 86].entries()) this.bell(m, t + k * 0.075, 0.13, undefined, 1.6); this.duck(t, 0.5, 1); }
        else if (d.quality === 'wilted') this.pluck(c[1] - 12, t, 0.4, this.bus.sfx.in);
        else { this.pluck(n, t, 0.42, this.bus.sfx.in); this.bell(n + 12, t, 0.055, undefined, 0.5); }
        break;
      }
      case 'stage': if (d.stage === 3) this.bell(c[2] + 24, t, 0.04, undefined, 0.7); else if (d.stage < 3) this.tone(hz(c[1] + 12), t, { v: 0.018, d: 0.1 }); break;
      case 'sell': { const n = Math.min(12, d.count); for (let k = 0; k < n; k++) { const f = 1180 * vary * 2 ** (k / 24); this.tone(f, t + k * 0.05, { v: 0.05, d: 0.16, type: 'triangle' }); this.tone(f * 1.5, t + k * 0.05 + 0.02, { v: 0.035, d: 0.2 }); } if (d.full) this.bell(91, t + n * 0.05, 0.08); break; }
      case 'buy': this.tone(210, t, { v: 0.32, d: 0.09, slide: 110, type: 'triangle' }); this.hiss(t, { v: 0.16, d: 0.05, f: 700 }); for (const [k, m] of [c[1], c[2], c[3]].entries()) this.bell(m + 12, t + 0.09 + k * 0.08, 0.1); break;
      case 'cover': this.tone(170, t, { v: 0.3, d: 0.1, slide: 90, type: 'triangle' }); this.hiss(t, { v: 0.12, d: 0.07, f: 600 }); break;
      case 'pollinate': for (let k = 0; k < 6; k++) this.bell([c[0], c[1], c[2], c[3], c[1] + 12, c[2] + 12][k] + 12, t + k * 0.05, 0.075, undefined, 0.8); this.tone(240, t, { v: 0.05, a: 0.05, d: 0.35, slide: 330, type: 'sawtooth', cut: 1200 }); break;
      case 'ready': this.bell(c[3] + 12, t, 0.05); this.bell(c[3] + 19, t + 0.1, 0.05); break;
      case 'event': if (d.kind === 'storm') { this.thunder(t, 0.42, 2.2); this.rumbleAt = t + 6; this.duck(t); } else if (d.kind === 'fire') { for (let k = 0; k < 14; k++) this.crackle(t + k * 0.045 * vary, 0.3); this.tone(hz(63), t, { v: 0.09, a: 0.02, d: 0.5, type: 'triangle' }); this.tone(hz(63), t + 0.3, { v: 0.09, a: 0.02, d: 0.5, type: 'triangle' }); this.duck(t); }
        else if (d.kind === 'bees') { for (let k = 0; k < 5; k++) this.tone(190 + k * 14, t + k * 0.1, { v: 0.03, a: 0.15, d: 0.9, type: 'sawtooth', slide: 230 + k * 10, cut: 900 }); } else for (const [k, m] of [86, 83, 79, 74].entries()) this.bell(m, t + k * 0.12, 0.05); break;
      case 'strike': this.hiss(t, { v: 0.5, a: 0.002, d: 0.16, type: 'highpass', f: 1400, to: 500, room: 0.4 }); this.thunder(t + 0.02, d.safe ? 0.3 : 0.5, 1); this.duck(t, 0.5, 0.3); break;
      case 'ignite': this.hiss(t, { v: 0.32, a: 0.05, d: 0.45, type: 'lowpass', f: 300, to: 1500 }); break;
      case 'douse': this.hiss(t, { v: 0.26, a: 0.01, d: 0.6, f: 3200, to: 1500, q: 0.5 }); this.play('water', {}, t); break;
      case 'lost': this.pluck(c[0] - 12, t + 0.05, 0.4, this.bus.sfx.in); this.tone(hz(c[1]), t + 0.05, { v: 0.05, d: 0.4, slide: hz(c[1] - 5), type: 'triangle' }); break;
      case 'visitor': for (const [k, m] of (d.kind === 'sun' ? [79, 83, 86, 91, 95] : [86, 91, 86, 91]).entries()) this.bell(m, t + k * 0.11, d.kind === 'sun' ? 0.12 : 0.08); this.duck(t, 0.6, 0.6); break;
      case 'caught': for (const [k, m] of (d.kind === 'sun' ? [67, 71, 74, 79, 83, 86, 91, 95] : [74, 79, 83, 86]).entries()) this.bell(m, t + k * 0.07, 0.12, undefined, 1.5); this.play('sell', { count: 12 }, t + 0.25); this.duck(t, 0.45, 1); break;
      case 'warden': for (const [k, m] of [43, 50, 55, 62, 67, 74].entries()) this.tone(hz(m), t + k * 0.16, { v: 0.1, a: 0.04, d: 1.8, type: 'triangle' }); this.duck(t, 0.4, 2); break;
      case 'no': this.tone(196, t, { v: 0.1, d: 0.09, type: 'triangle' }); this.tone(174, t + 0.08, { v: 0.1, d: 0.12, type: 'triangle' }); break;
      case 'click': this.tone(640 * vary, t, { v: 0.06, d: 0.05, type: 'triangle', room: 0.1 }); break;
      default:
    }
  }
  /** While paused the weather goes silent and the music steps back. */
  hush(on) { const t = this.ctx.currentTime; for (const [b, v] of [['music', 0.35], ['nature', 0]]) { const g = this.bus[b].duck.gain; g.cancelScheduledValues(t); g.setTargetAtTime(on ? v : 1, t, 0.15); } }
  setVolume(bus, v) { const t = this.ctx.currentTime; for (const b of bus === 'music' ? ['music'] : ['sfx', 'nature']) this.bus[b].in.gain.setTargetAtTime(v ** 1.6, t, 0.03); }
}
