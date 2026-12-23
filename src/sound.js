// All music and effects, made in the browser with Web Audio. Nothing is downloaded.
// The music is written in G; every action plays a note of the chord sounding at that moment.
// Effects are a small wooden band: marimba, thumb piano, water drops, wood taps and leaves. Nothing buzzes,
// hisses or starts with a click, everyday sounds sit under the music, and only danger rises above it.

// The background music is slow and low on purpose: felt piano, soft bass and a warm pad, with no note above
// the C one octave over middle C, so it can play for an hour without tiring anyone.
const BPM = 66, EIGHTH = 60 / BPM / 2, BAR = EIGHTH * 8;
// Eight bars of chords and a sparse tune in eighth notes; 0 is a rest. `run` is the scale harvest combos climb.
const SONGS = [null, {
  chords: [[55, 59, 62, 67], [52, 55, 59, 64], [48, 55, 60, 64], [50, 57, 62, 66], [47, 54, 59, 62], [48, 55, 60, 64], [45, 52, 60, 64], [50, 57, 60, 66]], // G, Em, C, D, Bm, C, Am, D7
  tune: [
    [67, 0, 0, 0, 71, 0, 0, 0], [67, 0, 0, 0, 64, 0, 0, 0], [67, 0, 0, 64, 0, 0, 62, 0], [66, 0, 0, 0, 0, 0, 0, 0],
    [66, 0, 0, 0, 62, 0, 0, 0], [64, 0, 0, 0, 67, 0, 0, 0], [64, 0, 0, 60, 0, 0, 64, 0], [62, 0, 0, 0, 0, 0, 0, 0],
  ],
  run: [67, 69, 71, 74, 76, 79, 81, 83, 86, 88, 91],
}, { // the Desert: the same pace in a warmer, older-sounding scale
  chords: [[57, 61, 64, 69], [58, 62, 65, 70], [55, 58, 62, 67], [57, 61, 64, 69], [50, 57, 62, 65], [55, 58, 62, 67], [46, 53, 58, 62], [45, 52, 57, 61]], // A, B flat, Gm, A, Dm, Gm, B flat, A
  tune: [
    [69, 0, 0, 70, 69, 0, 0, 0], [65, 0, 0, 0, 62, 0, 0, 0], [67, 0, 0, 65, 62, 0, 0, 0], [64, 0, 0, 0, 0, 0, 0, 0],
    [65, 0, 0, 0, 69, 0, 0, 0], [67, 0, 0, 0, 62, 0, 0, 0], [65, 0, 0, 62, 0, 0, 58, 0], [57, 0, 0, 0, 0, 0, 0, 0],
  ],
  run: [69, 70, 73, 74, 76, 77, 81, 82, 85, 86, 88],
}, { // the Swamp: lower still, with a lazy sway
  chords: [[50, 57, 60, 65], [55, 58, 62, 67], [48, 55, 58, 64], [53, 57, 60, 65], [46, 53, 58, 62], [55, 58, 62, 65], [45, 52, 57, 60], [50, 57, 60, 65]], // Dm7, Gm, C7, F, B flat, Gm7, Am, Dm7
  tune: [
    [62, 0, 0, 65, 0, 0, 62, 0], [58, 0, 0, 0, 62, 0, 0, 0], [60, 0, 0, 64, 0, 0, 60, 0], [57, 0, 0, 0, 0, 0, 0, 0],
    [62, 0, 0, 58, 0, 0, 65, 0], [62, 0, 0, 0, 67, 0, 0, 0], [64, 0, 0, 60, 0, 0, 57, 0], [62, 0, 0, 0, 0, 0, 0, 0],
  ],
  run: [62, 65, 67, 69, 72, 74, 77, 79, 81, 84, 86],
}, { // the Volcano: dark and steady
  chords: [[52, 55, 59, 64], [48, 55, 60, 64], [50, 54, 57, 62], [52, 55, 59, 64], [45, 52, 57, 60], [48, 52, 55, 60], [47, 54, 57, 63], [52, 55, 59, 64]], // Em, C, D, Em, Am, C, B7, Em
  tune: [
    [64, 0, 0, 0, 59, 0, 0, 0], [60, 0, 0, 64, 0, 0, 0, 0], [62, 0, 0, 0, 57, 0, 0, 0], [59, 0, 0, 0, 0, 0, 0, 0],
    [60, 0, 0, 0, 64, 0, 0, 0], [67, 0, 0, 0, 64, 0, 0, 0], [63, 0, 0, 0, 59, 0, 0, 0], [64, 0, 0, 0, 0, 0, 0, 0],
  ],
  run: [64, 66, 67, 71, 74, 76, 78, 79, 83, 86, 88],
}, { // the Sky Garden: open and slow
  chords: [[53, 57, 60, 67], [48, 55, 60, 64], [50, 57, 62, 65], [46, 53, 58, 65], [53, 57, 60, 65], [45, 52, 57, 60], [46, 53, 58, 62], [48, 55, 58, 64]], // Fadd9, C, Dm, B flat, F, Am, B flat, C7
  tune: [
    [69, 0, 0, 0, 67, 0, 0, 0], [64, 0, 0, 0, 0, 0, 67, 0], [65, 0, 0, 0, 62, 0, 0, 0], [65, 0, 0, 0, 0, 0, 0, 0],
    [69, 0, 0, 0, 72, 0, 0, 0], [69, 0, 0, 0, 64, 0, 0, 0], [65, 0, 0, 62, 0, 0, 58, 0], [60, 0, 0, 0, 0, 0, 0, 0],
  ],
  run: [65, 67, 69, 72, 74, 77, 79, 81, 84, 86, 89],
}];
SONGS.push(SONGS[1]); // the Eternal Garden brings back the tune it all began with
const hz = midi => 440 * 2 ** ((midi - 69) / 12);
const MAX_VOICES = 48;
// How strong each effect is. These were set by measuring every effect against the music, not by ear.
export const LEVELS = { click: 0.28, no: 0.25, plant: 0.36, water: 0.62, harvest: 0.31, golden: 0.47, stage: 0.13, sell: 0.2, buy: 0.3, cover: 0.84, douse: 0.54, lost: 0.22, spared: 0.22, pollinate: 0.15, swarm: 0.36, ready: 0.14, visitor: 0.5, caught: 0.5, storm: 0.91, rumble: 0.34, fire: 1.18, ember: 0.23, heat: 0.51, frost: 0.39, rain: 0.63, bees: 0.22, strike: 1.39, icefall: 0.31, ignite: 1.51, scorch: 0.62, 'warden-wake': 0.6, 'warden-fight': 0.85, 'queen-mark': 2.6, 'queen-land': 3.2, munch: 0.36, snap: 0.68, 'warden-won': 0.56, 'warden-calm': 0.46, room: 0.32, fly: 0.43, 'garden-done': 0.4, 'widow-wake': 0.46, 'widow-mark': 0.39, freeze: 0.32, flare: 0.32, flood: 0.29, 'flood-rise': 0.44, drain: 0.37, frogs: 0.58, 'frogs-land': 0.52, 'frog-hop': 0.34, shoo: 0.59, 'rain-call': 0.35, 'mire-rise': 0.28, drink: 0.58, stranded: 0.63, poke: 0.44, 'fox-aim': 0.99, 'fox-run': 0.75, bell: 0.35, 'king-mark': 0.34, 'king-strike': 0.24, 'boss-hit': 0.41, lava: 0.25, 'lava-flow': 0.56, cool: 0.98, ash: 0.64, dust: 2.06, gale: 0.61, 'gust-warn': 0.41, gust: 2.03, tie: 0.46, clouds: 0.66, pop: 0.88, 'power-burst': 0.35, 'power-phoenix': 0.25, 'power-dome': 0.24, carry: 0.28 };
const SINGLE = new Set(['boss-hit', 'lava-flow', 'mire-rise', 'frog-hop', 'freeze', 'stage', 'sell', 'buy', 'water', 'douse', 'lost', 'scorch', 'click', 'no', 'cover', 'munch']); // one is enough when many happen together
const GAPS = { stage: 0.7, click: 0.05, lost: 0.25, strike: 0.2, icefall: 0.2, ember: 0.05, munch: 0.3 };
const LOUD = new Set(['lava', 'ash', 'gale', 'clouds', 'power-dome', 'flood', 'frogs', 'widow-wake', 'rain-call', 'storm', 'fire', 'heat', 'frost', 'warden-wake', 'warden-calm', 'fly', 'golden', 'caught', 'visitor']); // the music steps back a little for these

export class Sound {
  constructor(ctx, levels = LEVELS) {
    this.levels = levels; this.recent = {};
    this.ctx = ctx; this.voices = 0; this.next = 0; this.step = 0; this.combo = 0; this.comboAt = -9; this.rumbleAt = 0; this.crackleAt = 0; this.random = Math.random; this.song = SONGS[1];
    const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
    // One chain for everything: gentle glue, then a limiter that sets the ceiling, then a soft edge.
    const clip = ctx.createWaveShaper(), curve = new Float32Array(1025);
    for (let i = 0; i < 1025; i++) { const x = i / 512 - 1; curve[i] = Math.abs(x) < 0.8 ? x : Math.sign(x) * (0.8 + 0.12 * Math.tanh((Math.abs(x) - 0.8) / 0.12)); }
    clip.curve = curve; clip.connect(ctx.destination);
    const comp = (threshold, ratio, attack, release, to) => { const c = ctx.createDynamicsCompressor(); Object.entries({ threshold, ratio, attack, release, knee: 8 }).forEach(([k, v]) => { c[k].value = v; }); c.connect(to); return c; };
    this.master = gain(1.25, comp(-16, 2.5, 0.01, 0.2, gain(0.8, comp(-4, 20, 0.002, 0.08, clip))));
    this.bus = {};
    for (const name of ['music', 'sfx', 'nature']) { const duck = gain(1, this.master); this.bus[name] = { duck, in: gain(1, duck) }; }
    // Effects lose their sharp top and are held together before they reach the mix.
    const soft = ctx.createBiquadFilter(); soft.type = 'lowpass'; soft.frequency.value = 3600; soft.Q.value = 0.4; soft.connect(comp(-26, 3, 0.004, 0.16, this.bus.sfx.duck));
    this.bus.sfx.in.disconnect(); this.bus.sfx.in.connect(soft);
    this.room = ctx.createConvolver(); this.room.buffer = this.makeRoom(1.7); this.room.connect(gain(0.3, this.bus.sfx.in));
    this.musicRoom = ctx.createConvolver(); this.musicRoom.buffer = this.room.buffer; this.musicRoom.connect(gain(0.3, this.bus.music.in));
    this.layers = {}; const band = gain(0.72, this.bus.music.in); // keeps the music under the effects
    for (const [name, v] of Object.entries({ pluck: 1, pad: 1, bells: 0, strings: 0, drums: 0, shimmer: 0 })) { const g = gain(v, band); g.connect(this.musicRoom); this.layers[name] = g; }
    this.noise = this.makeNoise(7.3);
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
  // ---- instruments; `t` is a time on the audio clock ----
  voice(node, end) { this.voices++; node.onended = () => { this.voices--; node.disconnect(); }; node.stop(end); }
  tone(freq, t, { v = 0.2, a = 0.005, d = 0.3, type = 'sine', to = this.bus.sfx.in, slide = 0, room = 0.3, cut = 0 } = {}) {
    if (this.voices > MAX_VOICES) return;
    const { ctx } = this, o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, slide), t + a + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
    let out = g; if (cut) { const f = ctx.createBiquadFilter(); f.frequency.value = cut; g.connect(f); out = f; }
    o.connect(g); out.connect(to); if (room) { const r = ctx.createGain(); r.gain.value = room; out.connect(r).connect(this.room); }
    o.start(t); this.voice(o, t + a + d + 0.05);
  }
  hiss(t, { v = 0.2, a = 0.004, d = 0.2, type = 'bandpass', f = 1200, to = f, q = 0.8, out = this.bus.sfx.in, room = 0.2 } = {}) {
    if (this.voices > MAX_VOICES) return;
    const { ctx } = this, s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = this.noise; b.type = type; b.Q.value = q;
    b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(to, t + a + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
    s.connect(b).connect(g).connect(out); if (room) { const r = ctx.createGain(); r.gain.value = room; g.connect(r).connect(this.room); }
    s.start(t, this.random() * 5); this.voice(s, t + a + d + 0.05);
  }
  chord(t) { return this.song.chords[Math.floor(Math.max(0, t - (this.origin ?? 0)) / BAR) % 8]; }

  // ---- music ----
  /** Writes the music up to `until` seconds on the audio clock. */
  schedule(until) {
    if (this.origin === undefined) this.origin = this.next = this.ctx.currentTime + 0.08;
    if (this.next < this.ctx.currentTime - 0.3) { const skip = Math.ceil((this.ctx.currentTime - this.next) / EIGHTH); this.step += skip; this.next += skip * EIGHTH; }
    while (this.next < until) { this.bar(this.step, this.next); this.step++; this.next += EIGHTH; }
  }
  /** A soft, felted piano note: round start, no brightness, long fade. */
  felt(m, t, v, to, d = 1.7) { this.tone(hz(m), t, { v, a: 0.018, d, to, room: 0 }); this.tone(hz(m), t, { v: v * 0.4, a: 0.012, d: d * 0.45, type: 'triangle', cut: 700, to, room: 0 }); }
  bar(step, t) {
    const beat = step % 8, bar = Math.floor(step / 8), chord = this.song.chords[bar % 8], L = this.layers, verse = Math.floor(bar / 8) % 4, late = () => t + this.random() * 0.018;
    if (beat === 0) {
      for (const m of chord) this.tone(hz(m), t, { v: 0.022, a: BAR * 0.35, d: BAR * 0.95, type: 'triangle', to: L.pad, room: 0, cut: 480 });
      this.tone(hz(chord[0] - 12), t, { v: 0.15, a: 0.05, d: BAR * 0.6, to: L.pluck, room: 0 });
      this.tone(hz(chord[0] - 12), t, { v: 0.12, a: 0.25, d: BAR * 0.9, type: 'triangle', to: L.strings, room: 0, cut: 260 }); this.tone(hz(chord[0] - 5), t, { v: 0.06, a: 0.4, d: BAR * 0.9, type: 'triangle', to: L.strings, room: 0, cut: 300 });
    }
    if (beat === 4) this.tone(hz(chord[0] - 12), t, { v: 0.08, a: 0.05, d: BAR * 0.35, to: L.pluck, room: 0 });
    // Broken chords that change shape every verse, always leaving a gap.
    const shape = [[1, 2, 3, 2], [1, 3, 2, 0], [2, 1, 3, 0], [1, 2, 0, 2]][verse][beat >> 1];
    if (beat % 2 === 1 && !(bar % 4 === 3 && beat > 4)) this.felt(chord[shape], late(), 0.05 + this.random() * 0.012, L.pluck, 1.2);
    const n = this.song.tune[bar % 8][beat];
    if (n && verse % 2 === 0) this.felt(n, late(), 0.105, L.pluck, 1.9); // every other verse leaves the tune out
    if (beat === 6 && bar % 2 === 1) this.felt(chord[2], t, 0.07, L.bells, 1.6); // a second voice when the field is in bloom
    if (beat === 2) this.felt(chord[1], t, 0.045, L.shimmer, 1.6); // and one for a full jar
    if (beat % 4 === 0) this.tone(82, t, { v: beat ? 0.14 : 0.26, a: 0.012, d: 0.24, slide: 46, to: L.drums, room: 0 }); // danger: a slow heartbeat
    if (beat % 4 === 3) this.tone(150, t, { v: 0.05, a: 0.01, d: 0.1, slide: 100, to: L.drums, room: 0 });
  }

  /** Follows the game: which layers play, what the weather does. Call a few times a second. */
  follow(game, t = this.ctx.currentTime) {
    this.song = SONGS[game.s.garden]; const fight = game.s.warden?.phase === 'fight', waking = game.s.warden?.phase === 'waking', e = game.s.event, danger = game.danger || (fight || waking ? { phase: waking ? 'warn' : 'fight' } : null), warn = danger?.phase === 'warn', near = e ? 1 - Math.max(0, e.t) / e.length : 0;
    const blooms = game.s.plots.filter(p => p.plant?.stage === 3).length, to = (g, v, speed = 0.7) => g.gain.setTargetAtTime(v, t, speed);
    to(this.layers.bells, blooms >= 4 ? 1 : 0); to(this.layers.strings, danger ? 1 : 0); to(this.layers.drums, danger ? (warn ? 0.45 : 1) : 0, 0.4);
    to(this.layers.shimmer, game.s.coins >= game.jar - 0.5 ? 1 : 0); to(this.layers.pluck, warn ? 0.6 : 1);
    const wet = e?.kind === 'storm' ? (warn ? near * 0.03 : 0.05) : e?.kind === 'rain' ? 0.035 : 0;
    to(this.beds.rain, wet); to(this.beds.wind, ['storm', 'frost', 'gale', 'ash'].includes(e?.kind) ? 0.05 + near * 0.06 : 0.008); to(this.beds.fire, ['fire', 'lava'].includes(e?.kind) ? (warn ? 0.03 : 0.07) : e?.kind === 'heat' ? 0.035 : 0, 0.5);
    if (e?.kind === 'storm' && warn && t > this.rumbleAt) { this.play('rumble', {}, t); this.rumbleAt = t + 6; }
    if (e?.kind === 'fire' && t > this.crackleAt) { this.play('ember', {}, t); this.crackleAt = t + 0.18 + this.random() * 0.5; }
  }
  duck(t, depth = 0.55, hold = 0.5) { const g = this.bus.music.duck.gain; g.cancelScheduledValues(t); g.setTargetAtTime(depth, t + 0.05, 0.05); g.setTargetAtTime(1, t + 0.05 + hold, 0.4); }

  // ---- the wooden band; `o` is where a sound goes, `v` how strong it is within its effect ----
  mallet(m, t, o, v = 1, d = 0.42) { this.tone(hz(m), t, { v: v * 0.2, a: 0.007, d, to: o, room: 0 }); this.tone(hz(m) * 3.93, t, { v: v * 0.022, a: 0.004, d: d * 0.2, to: o, room: 0 }); }
  thumb(m, t, o, v = 1, d = 0.8) { this.tone(hz(m), t, { v: v * 0.16, a: 0.009, d, to: o, room: 0 }); this.tone(hz(m) * 2, t, { v: v * 0.03, a: 0.006, d: d * 0.4, to: o, room: 0 }); }
  drop(t, o, v = 1, f = 480) { this.tone(f, t, { v: v * 0.16, a: 0.012, d: 0.09, slide: f * 1.7, to: o, room: 0 }); }
  tap(t, o, v = 1, f = 230) { this.tone(f, t, { v: v * 0.24, a: 0.005, d: 0.09, slide: f * 0.62, to: o, room: 0 }); }
  leaf(t, o, v = 1, d = 0.16) { this.hiss(t, { v: v * 0.05, a: 0.04, d, type: 'lowpass', f: 1300, to: 500, q: 0.3, out: o, room: 0 }); }
  roll(t, o, v = 1, d = 2) { this.tone(58, t, { v: v * 0.22, a: 0.35, d, slide: 40, to: o, room: 0 }); this.hiss(t, { v: v * 0.2, a: 0.4, d, type: 'lowpass', f: 190, to: 70, q: 0.3, out: o, room: 0 }); }
  hum(m, t, o, v = 1, d = 0.7) { for (const k of [1, 1.011, 2.004]) this.tone(hz(m) * k, t, { v: v * (k > 2 ? 0.02 : 0.07), a: d * 0.4, d, type: 'triangle', cut: 420, to: o, room: 0 }); }

  /**
   * Plays an effect named after something the game reported. A whole row acting at once becomes one short,
   * fading roll of at most four notes, never a pile of sounds on the same instant.
   */
  play(type, d = {}, t = this.ctx.currentTime) {
    if (!(type in this.levels)) return;
    const last = this.recent[type], gap = GAPS[type] ?? 0.09;
    let k = 0;
    if (last && t - last.t < gap) { k = ++last.n; if (k > 3 || SINGLE.has(type)) return; } else this.recent[type] = { t, n: 0 };
    const o = this.ctx.createGain(), wet = this.ctx.createGain(), c = this.chord(t), high = c.map(m => m + 12), any = list => list[Math.floor(this.random() * list.length)];
    o.gain.value = this.levels[type] * 0.7 ** k; wet.gain.value = 0.35; o.connect(this.bus.sfx.in); o.connect(wet).connect(this.room);
    t += k * 0.065;
    const line = (notes, step, by = 'thumb', v = 1, long) => notes.forEach((m, n) => this[by](m, t + n * step, o, v, long));
    switch (type) {
      case 'click': this.tap(t, o, 1, 330); break;
      case 'no': this.tap(t, o, 1, 200); this.tap(t + 0.11, o, 0.8, 160); break;
      case 'plant': this.tap(t, o, 0.8, 190 + this.random() * 30); this.mallet(c[k % 4], t + 0.03, o, 0.7, 0.3); break;
      case 'water': this.drop(t, o, 1, 420 + this.random() * 80); this.drop(t + 0.08, o, 0.7, 560 + this.random() * 90); break;
      case 'harvest': {
        this.combo = t - this.comboAt < 1.6 ? this.combo + 1 : 0; this.comboAt = t;
        this.leaf(t, o, 1); this.mallet(this.song.run[Math.min(this.combo, 7)], t + 0.02, o, 1); break;
      }
      case 'golden': line([...high, high[1] + 12], 0.09); break;
      case 'stage': this.thumb(any(high), t, o, 1, 0.6); break;
      case 'sell': line([high[1], high[2], high[3]], 0.07, 'mallet', 1, 0.3); break;
      case 'buy': this.tap(t, o, 1, 210); line([c[1] + 12, c[2] + 12, c[3] + 12], 0.09, 'thumb', 0.9); break;
      case 'cover': this.leaf(t, o, 1.6, 0.2); this.tap(t + 0.05, o, 1, 170); break;
      case 'douse': this.drop(t, o, 1, 360); this.drop(t + 0.07, o, 0.8, 470); this.leaf(t + 0.05, o, 2, 0.5); break;
      case 'lost': this.mallet(c[1], t, o, 1, 0.4); this.mallet(c[0], t + 0.14, o, 0.8, 0.5); break;
      case 'spared': line([high[2], high[3]], 0.1); break;
      case 'pollinate': line([high[0], high[2], high[3], high[2] + 12], 0.06); break;
      case 'swarm': this.hum(50, t, o, 1, 1.1); this.hum(57, t + 0.15, o, 0.8, 1); line(high, 0.09, 'thumb', 0.6); break;
      case 'ready': line([high[2], high[3]], 0.11, 'thumb', 1, 0.6); break;
      case 'visitor': line(d.kind === 'sun' ? [...high, high[2] + 12, high[3] + 12] : [high[3], high[2] + 12, high[3]], 0.12); break;
      case 'caught': line(d.kind === 'sun' ? [...c, ...high] : high, 0.075); break;
      // Dangers: each has its own shape, so it can be told apart with eyes closed.
      case 'storm': this.roll(t, o, 1, 2.4); line([c[2], c[1], c[0]], 0.22, 'mallet', 0.7, 0.6); break;
      case 'rumble': this.roll(t, o, 1, 2); break;
      case 'fire': for (const n of [0, 0.16, 0.24, 0.42]) this.tap(t + n, o, 0.9, 420 + this.random() * 160); line([c[3], c[2], c[3], c[2]], 0.17, 'mallet', 0.8, 0.25); break;
      case 'ember': this.tap(t, o, 0.5 + this.random() * 0.5, 380 + this.random() * 260); break;
      case 'heat': this.hum(c[0] - 12, t, o, 1, 1.6); line([c[0], c[1], c[2]], 0.26, 'mallet', 0.7, 0.6); break;
      case 'frost': line([high[3] + 12, high[2] + 12, high[3], high[2]], 0.13, 'thumb', 0.8, 1.1); break;
      case 'rain': [0, 0.12, 0.2, 0.36, 0.47].forEach(n => this.drop(t + n, o, 0.8, 400 + this.random() * 260)); break;
      case 'bees': this.hum(55, t, o, 1, 1); this.hum(59, t + 0.25, o, 0.8, 0.9); line([high[1], high[2]], 0.14, 'thumb', 0.7); break;
      case 'strike': this.roll(t, o, 1.1, 0.7); this.tap(t, o, 1, 120); break;
      case 'icefall': this.thumb(any(high) + 12, t, o, 1, 0.5); this.tap(t, o, 0.5, 300); break;
      case 'ignite': this.leaf(t, o, 3, 0.5); this.tap(t, o, 0.8, 260); break;
      case 'scorch': this.leaf(t, o, 2.4, 0.7); line([c[2], c[1]], 0.18, 'mallet', 0.8); break;
      // The Locust Queen: low wood and a hum, a clear three-tap warning, and a bright bite.
      case 'warden-wake': this.roll(t, o, 0.8, 2.6); line([43, 43, 46, 45], 0.36, 'mallet', 1, 0.7); break;
      case 'warden-fight': this.hum(43, t, o, 1, 1.4); this.tap(t, o, 1, 110); break;
      case 'queen-mark': [0, 0.15, 0.3].forEach((n, q) => this.tap(t + n, o, 0.8 + q * 0.1, 250 + q * 60)); break;
      case 'queen-land': this.tap(t, o, 1.2, 95); this.leaf(t, o, 1.5, 0.2); break;
      case 'munch': this.tap(t, o, 0.7, 300); this.tap(t + 0.08, o, 0.6, 250); break;
      case 'snap': this.tap(t, o, 1, 420); this.mallet(this.song.run[Math.min(7, Math.floor((d.hits ?? 1) * 0.7))], t + 0.03, o, 1, 0.5); break;
      // The Frost Widow: glassy thumb piano, and a warm low bloom when a lily flares.
      case 'widow-wake': line([high[3], high[1], high[2], high[0]], 0.34, 'thumb', 1, 1.6); this.roll(t, o, 0.5, 2.2); break;
      case 'widow-mark': line([high[2], high[3], high[2]], 0.13, 'thumb', 0.8, 0.5); break;
      case 'freeze': this.tap(t, o, 0.8, 340); this.thumb(high[3], t + 0.03, o, 0.7, 0.9); break;
      case 'flare': this.leaf(t, o, 2.5, 0.35); line([c[0], c[2], high[Math.min(3, d.all?.length ?? 1)]], 0.06, 'mallet', 1, 0.5); break;
      // The Swamp: water that glugs, and frogs that plop.
      case 'flood': this.roll(t, o, 0.8, 2); [0.1, 0.3, 0.5].forEach((n, x) => this.drop(t + n, o, 1, 200 + x * 50)); break;
      case 'flood-rise': [0, 0.09, 0.17].forEach((n, x) => this.drop(t + n, o, 1, 190 + x * 60)); break;
      case 'drain': [0, 0.07, 0.15].forEach((n, x) => this.tone(420 - x * 90, t + n, { v: 0.15, a: 0.012, d: 0.12, slide: 200 - x * 30, to: o, room: 0 })); break;
      case 'frogs': [0, 0.28].forEach(n => { this.hum(45, t + n, o, 1.4, 0.16); this.hum(48, t + n + 0.1, o, 1.2, 0.14); }); break;
      case 'frogs-land': case 'frog-hop': this.drop(t, o, 1, 260); this.tap(t + 0.1, o, 0.7, 150); break;
      case 'shoo': this.tap(t, o, 1, 310); this.drop(t + 0.05, o, 1, 330); break;
      case 'rain-call': [0, 0.07, 0.13, 0.22, 0.3, 0.4].forEach(n => this.drop(t + n, o, 0.8, 380 + this.random() * 300)); line(c, 0.09, 'thumb', 0.8, 1.2); break;
      // The last three bosses.
      case 'mire-rise': [0, 0.1, 0.19].forEach((n, x) => this.drop(t + n, o, 1, 170 + x * 45)); this.hum(38, t, o, 1, 0.4); break;
      case 'drink': [0, 0.08, 0.16, 0.24].forEach((n, x) => this.drop(t + n, o, 0.9, 420 - x * 55)); break;
      case 'stranded': this.tap(t, o, 1.2, 90); line([c[0], c[1], c[2]], 0.1, 'mallet', 0.9, 0.3); break;
      case 'poke': this.tap(t, o, 1, 260); this.hum(50, t + 0.03, o, 1.2, 0.18); break;
      case 'fox-aim': [0, 0.12, 0.24, 0.36].forEach((n, x) => this.tap(t + n, o, 0.7 + x * 0.1, 200 + x * 45)); break;
      case 'fox-run': this.leaf(t, o, 4, 0.5); [0, 0.07, 0.14, 0.21, 0.28].forEach(n => this.tap(t + n, o, 0.8, 180)); break;
      case 'bell': this.thumb(high[2], t, o, 0.8, 0.8); [0.03, 0.1, 0.16].forEach(n => this.drop(t + n, o, 0.9, 420 + this.random() * 160)); break;
      case 'king-mark': line([c[0], c[0] + 1, c[0]], 0.16, 'mallet', 1, 0.4); this.roll(t, o, 0.5, 1.2); break;
      case 'king-strike': this.roll(t, o, 1.1, 0.8); this.tap(t, o, 1, 120); if (d.back?.length) line([high[1], high[3]], 0.07, 'thumb', 1, 0.7); break;
      case 'boss-hit': this.mallet(this.song.run[Math.min(7, Math.floor((d.hits ?? 1) / 4))], t, o, 1, 0.45); break;
      // The Volcano and the Sky Garden.
      case 'lava': this.roll(t, o, 1, 2.2); line([c[0], c[1], c[0]], 0.3, 'mallet', 0.8, 0.5); break;
      case 'lava-flow': this.drop(t, o, 1, 130); this.leaf(t, o, 1.4, 0.4); break;
      case 'cool': this.leaf(t, o, 3, 0.6); this.tap(t + 0.05, o, 1, 150); break;
      case 'ash': this.leaf(t, o, 3, 1.4); line([c[2], c[1]], 0.35, 'mallet', 0.7, 0.6); break;
      case 'dust': this.leaf(t, o, 2, 0.12); break;
      case 'gale': case 'gust': this.hiss(t, { v: 0.12, a: 0.5, d: 0.9, type: 'lowpass', f: 380, to: 700, q: 0.6, out: o, room: 0 }); if (type === 'gale') line([high[0], high[2]], 0.3, 'thumb', 0.7, 0.9); break;
      case 'gust-warn': line([high[2], high[2]], 0.14, 'mallet', 0.8, 0.25); break;
      case 'tie': this.tap(t, o, 1, 210); this.tap(t + 0.09, o, 0.9, 260); break;
      case 'clouds': line([high[0], high[1], high[0]], 0.2, 'thumb', 0.7, 0.8); break;
      case 'pop': this.drop(t, o, 1.2, 300); break;
      case 'power-burst': [0, 0.05, 0.1, 0.15, 0.2].forEach((n, x) => this.mallet(this.song.run[x], t + n, o, 0.8, 0.25)); break;
      case 'power-phoenix': this.leaf(t, o, 2.5, 0.5); line([c[0], c[2], high[0], high[2]], 0.08, 'thumb', 1, 1.2); break;
      case 'power-dome': line([c[0], c[1], c[2], c[3], high[2]], 0.05, 'thumb', 0.9, 1.8); break;
      case 'carry': this.tap(t, o, 0.8, 280); this.thumb(high[1], t + 0.05, o, 0.8, 0.5); break;
      case 'warden-won': line([c[3], c[2], c[1], c[0]], 0.24, 'mallet', 1, 0.7); break;
      case 'warden-calm': line([55, 62, 67, 71, 74, 79, 83], 0.17, 'thumb', 1, 1.6); break;
      case 'room': line([c[0], c[1], c[2], c[3], high[1]], 0.1, 'thumb', 1, 1.3); break;
      case 'fly': line([55, 59, 62, 67, 71, 74], 0.24, 'thumb', 1, 1.7); this.leaf(t, o, 2, 2.4); break;
      case 'garden-done': line([c[0], c[2], high[1], high[3]], 0.2, 'thumb', 1, 1.5); break;
      default:
    }
    if (LOUD.has(type)) this.duck(t, 0.7, 0.7);
  }
  /** While paused the weather goes silent and the music steps back. */
  hush(on) { const t = this.ctx.currentTime; for (const [b, v] of [['music', 0.35], ['nature', 0]]) { const g = this.bus[b].duck.gain; g.cancelScheduledValues(t); g.setTargetAtTime(on ? v : 1, t, 0.15); } }
  setVolume(bus, v) { const t = this.ctx.currentTime; for (const b of bus === 'music' ? ['music'] : ['sfx', 'nature']) this.bus[b].in.gain.setTargetAtTime(v ** 1.6, t, 0.03); }
}
