// The Mire King, the Ember Fox and the Storm King. (The Locust Queen and the Frost Widow live in sim.js.)
// Each boss has its numbers in `rules`, the plant that helps against it, and these hooks:
//   start(w)       fresh fight state        step(g, dt)   what it does
//   plan(g, want)  plots to suggest         can / use     pressing a ready plant
//   poke(g)        pressing the boss itself, where that makes sense
import { SIZE, BLOOM } from './config.js';
const rowOf = i => Math.floor(i / SIZE), colOf = i => i % SIZE;
const around = (a, b) => Math.abs(rowOf(a) - rowOf(b)) <= 1 && Math.abs(colOf(a) - colOf(b)) <= 1;
const ready = (g, i, kind) => { const a = g.s.plots[i].plant; return g.s.warden.phase === 'fight' && a?.kind === kind && a.stage === BLOOM; };
const SPREAD = [6, 8, 16, 18, 12, 2, 10, 14, 22];

export const BOSSES = {
  // He raises the water row by row. A lotus in bloom drinks a row; with no water left he is stranded and can be pressed.
  mire: {
    plant: 'lotus', limit: 5, rules: { wake: 15, fight: 150, away: 45, fine: 0.1, hits: 28, water: 3, croak: [6.5, 5.6, 4.8], stranded: 5, pokes: 3 },
    start: w => { w.level = 2; w.mode = 'croak'; w.m = 5; w.pokes = 0; },
    under: (g, i) => rowOf(i) >= SIZE - g.s.warden.level,
    step(g, dt) {
      const w = g.s.warden, r = this.rules; w.m -= dt; if (w.m > 0) return;
      if (w.mode === 'stranded') { this.refill(g); return; }
      w.m = r.croak[g.rage]; if (w.level < SIZE) { w.level++; g.emit('mire-rise', { row: SIZE - w.level }); }
    },
    refill(g) { const w = g.s.warden; w.level = this.rules.water; w.mode = 'croak'; w.m = this.rules.croak[g.rage]; w.pokes = 0; g.emit('mire-rise', { row: SIZE - w.level }); },
    plan(g, want) { for (const i of [21, 23, 16, 18, 22, 17, 20, 24]) if (this.under(g, i)) want(i, 'lotus'); },
    can(g, i) { return ready(g, i, 'lotus') && this.under(g, i); },
    use(g, i) {
      const w = g.s.warden; g.s.plots[i].plant = null; w.level--; g.emit('drink', { i, row: SIZE - 1 - w.level }); g.hit(1);
      if (w.phase === 'fight' && w.level === 0) { w.mode = 'stranded'; w.m = this.rules.stranded; w.pokes = 0; g.emit('stranded', {}); }
    },
    poke(g) {
      const w = g.s.warden; if (w.phase !== 'fight' || w.mode !== 'stranded') return false;
      w.pokes++; g.emit('poke', { n: w.pokes }); g.hit(1);
      if (w.phase === 'fight' && w.pokes >= this.rules.pokes) this.refill(g);
      return true;
    },
  },
  // He dashes along a marked line and burns it. Every plot on the line that has been splashed soaks him instead.
  fox: {
    plant: 'waterbell', limit: 8, rules: { wake: 15, fight: 150, away: 45, fine: 0.1, hits: 34, warn: [4.2, 3.6, 3], rest: 1.6, run: 0.8, damp: 6 },
    start: w => { w.mode = 'rest'; w.m = 2; w.path = []; },
    step(g, dt) {
      const w = g.s.warden, r = this.rules, { plots } = g.s; for (const p of plots) if (p.damp > 0) p.damp = Math.max(0, p.damp - dt);
      w.m -= dt; if (w.m > 0) return;
      if (w.mode === 'rest') {
        const along = g.random() < 0.5, n = Math.floor(g.random() * SIZE), line = Array.from({ length: SIZE }, (_, k) => (along ? n * SIZE + k : k * SIZE + n));
        w.path = g.random() < 0.5 ? line : line.reverse(); w.mode = 'aim'; w.m = r.warn[g.rage]; g.emit('fox-aim', { all: [...w.path] });
      } else if (w.mode === 'aim') {
        const wet = w.path.filter(i => plots[i].damp > 0), dry = w.path.filter(i => !(plots[i].damp > 0));
        for (const i of dry) if (plots[i].plant) { plots[i].plant = null; plots[i].ash = 3; }
        for (const i of wet) plots[i].damp = 0;
        w.mode = 'run'; w.m = r.run; g.emit('fox-run', { all: [...w.path], wet }); if (wet.length) g.hit(wet.length);
      } else { w.mode = 'rest'; w.m = r.rest; w.path = []; }
    },
    plan(g, want) { for (const i of SPREAD) want(i, 'waterbell'); },
    can(g, i) { const w = g.s.warden; return ready(g, i, 'waterbell') && w.mode === 'aim' && w.path.some(j => around(i, j) && !(g.s.plots[j].damp > 0)); },
    worth(g, i) { return g.s.warden.path.filter(j => around(i, j) && !(g.s.plots[j].damp > 0)).length; },
    use(g, i) { const all = g.s.plots.map((_, j) => j).filter(j => around(i, j)); g.s.plots[i].plant = null; for (const j of all) g.s.plots[j].damp = this.rules.damp; g.emit('bell', { i, all }); },
  },
  // He marks plots and strikes them. A mirror sunflower in bloom on a marked plot throws the lightning back.
  king: {
    plant: 'mirror', limit: 10, rules: { wake: 15, fight: 150, away: 45, fine: 0.1, hits: 24, warn: [7, 6.5, 6], gather: [2.6, 2.2, 1.8], cast: [3, 4, 5] },
    start: w => { w.mode = 'gather'; w.m = 2; w.marks = []; },
    step(g, dt) {
      const w = g.s.warden, r = this.rules, { plots } = g.s; w.m -= dt; if (w.m > 0) return;
      if (w.mode === 'gather') {
        const free = g.openPlots.filter(i => plots[i].plant?.kind !== 'mirror'), n = Math.min(free.length, r.cast[g.rage]);
        w.marks = []; for (let k = 0; k < n; k++) w.marks.push(free.splice(Math.floor(g.random() * free.length), 1)[0]);
        w.mode = 'mark'; w.m = r.warn[g.rage]; g.emit('king-mark', { all: [...w.marks] }); return;
      }
      const back = w.marks.filter(i => plots[i].plant?.kind === 'mirror' && plots[i].plant.stage === BLOOM), all = w.marks;
      for (const i of all) plots[i].plant = null;
      w.marks = []; w.mode = 'gather'; w.m = r.gather[g.rage]; g.emit('king-strike', { all, back }); if (back.length) g.hit(back.length);
    },
    plan(g, want) { const w = g.s.warden; if (w.mode === 'mark') for (const i of w.marks) want(i, 'mirror'); },
    can: () => false, use() {},
  },
};
