import { describe, it, expect } from 'vitest';
import { Game, newState, readSave } from '../src/sim.js';
import { UPGRADES, jarSize, price, FLOWERS, BLOOM, WILTED, EVENTS } from '../src/config.js';
import { play } from './bot.js';

const make = (change = {}) => { const log = []; const g = new Game({ ...newState(7), ...change }, (type, d) => log.push({ type, ...d })); return { g, log, s: g.s }; };
const bloomAt = (g, i, kind = 'daisy') => { g.s.plots[i].plant = { id: 99, kind, p: 1, stage: BLOOM, dry: false, bloom: 0 }; };
const quiet = { calm: 1e9 };

describe('prices', () => {
  it('match the design table and always fit in the jar', () => {
    expect(UPGRADES.map(u => u.price).slice(0, 5)).toEqual([50, 60, 72, 86, 104]);
    expect(jarSize(1)).toBe(3721);
    for (let g = 1; g <= 5; g++) expect(jarSize(g)).toBeGreaterThan(price(g, 20));
  });
});

describe('farming', () => {
  it('needs one watering, then blooms and wilts', () => {
    const { g, s } = make(quiet);
    s.gardener.t = 1e9; expect(g.act(12)).toBe('plant'); // Gardener resting
    g.advance(30); expect(s.plots[12].plant.p).toBe(0);
    expect(g.act(12)).toBe('water'); g.advance(21); expect(s.plots[12].plant.stage).toBe(BLOOM);
    g.advance(30); expect(s.plots[12].plant.stage).toBe(WILTED);
  });
  it('plays the same at any frame rate', () => {
    const run = fps => { const { g } = make(); g.act(12); g.act(12); for (let k = 0; k < 200 * fps; k++) g.advance(1 / fps); return JSON.stringify({ ...g.s, time: Math.round(g.s.time) }); };
    expect(run(16)).toBe(run(64));
  });
  it('keeps closed land closed and never lets a broke player get stuck', () => {
    const { g } = make(quiet);
    expect(g.act(0)).toBe(null); expect(g.openPlots.length).toBe(9);
    expect(g.s.coins).toBe(0); expect(g.act(6)).toBe('plant');
  });
});

describe('market', () => {
  it('prices a big sale one flower at a time', () => {
    const { g, s } = make(quiet); s.basket = { 'daisy:bloom': 100 };
    const { coins } = g.sell();
    let want = 0; for (let k = 0; k < 100; k++) want += 4 * Math.max(0.6, 1 - 0.01 * k);
    expect(coins).toBeCloseTo(want); expect(s.demand.daisy.level).toBeCloseTo(0.6);
    g.advance(60); expect(s.demand.daisy.level).toBe(1);
  });
  it('never fills past the jar', () => {
    const { g, s } = make({ ...quiet, coins: 3700 }); s.basket = { 'rose:golden': 3 };
    expect(g.sell().lost).toBeGreaterThan(0); expect(s.coins).toBe(3721);
  });
});

describe('shop', () => {
  it('sells every upgrade once, in an order that can always be finished', () => {
    const { g, s } = make(quiet); expect(g.canBuy('land2')).toBe('locked');
    for (const u of UPGRADES) { s.coins = 3721; expect(g.buy(u.id), u.id).toBe(true); expect(g.buy(u.id)).toBe(false); }
    expect(g.openPlots.length).toBe(25); expect(g.seeds).toEqual(['daisy', 'poppy', 'sunflower', 'rose', 'pitcher']); // the Queen wakes with the last one
  });
  it('says the Warden is awake after the last one', () => {
    const { g, s, log } = make({ ...quiet, owned: UPGRADES.slice(0, 19).map(u => u.id), coins: 4000 });
    g.buy('green'); expect(log.some(e => e.type === 'warden-wake')).toBe(true); expect(s.owned.length).toBe(20);
  });
});

describe('storm', () => {
  it('spares protected plants and sunflowers, and puts the covers away afterwards', () => {
    const { g, s } = make(quiet); s.gardener.t = 1e9;
    const young = (i, kind) => { s.plots[i].plant = { id: i, kind, p: 0.3, stage: 1, dry: true, bloom: 0 }; };
    for (const i of [6, 7, 8, 11]) young(i, 'daisy'); young(12, 'sunflower');
    g.startEvent('storm'); expect(s.event.targets.length).toBe(3); expect(s.event.targets).not.toContain(12);
    expect(g.act(s.event.targets[0])).toBe('cover'); g.advance(20);
    expect(s.stats.lost).toBe(2); expect(s.plots.some(p => p.cover)).toBe(false); expect(s.plots[12].plant).toBeTruthy();
  });
});

describe('fire', () => {
  it('can be stopped during the warning', () => {
    const { g, s } = make(quiet); bloomAt(g, 12); g.startEvent('fire'); g.advance(3);
    expect(g.act(12)).toBe('douse'); g.advance(1); expect(s.event).toBe(null); expect(s.plots[12].plant).toBeTruthy();
  });
  it('spreads, burns poppies sooner and always ends', () => {
    const { g, s, log } = make(quiet); for (const i of g.openPlots) bloomAt(g, i, 'poppy');
    g.startEvent('fire'); g.advance(EVENTS.fire.warn + 4.2); expect(log.filter(e => e.type === 'ignite').length).toBeGreaterThan(1); expect(s.stats.lost).toBe(1);
    g.advance(30); expect(s.event).toBe(null); expect(s.plots.every(p => !p.fire)).toBe(true);
  });
});

describe('time away and saving', () => {
  it('closed: grows slowly, waits in bloom, nothing attacks', () => {
    const { g, s } = make(); g.act(6); g.act(6); g.act(13);
    g.offline(3600); expect(s.plots[6].plant).toMatchObject({ stage: BLOOM, bloom: 0 }); expect(s.plots[13].plant).toMatchObject({ stage: 0, dry: true }); expect(s.eventCount).toBe(0);
  });
  it('a save comes back the same and a damaged one is refused', () => {
    const { g, s } = make(); g.act(12); g.advance(170);
    expect(readSave(JSON.stringify(s))).toEqual({ ...s, gardener: expect.objectContaining({ job: "water" }) }); // the Gardener starts afresh
    for (const bad of ['', '{', 'null', '{"v":1}', JSON.stringify({ ...s, coins: null })]) expect(readSave(bad)).toBe(null);
  });
});

describe('balance', () => {
  it('a steady player finishes the Meadow in a sensible time', () => {
    const runs = [1, 2, 3].map(seed => play({ seed, actions: 2.5, maxMinutes: 60 }));
    console.table(runs.map(r => ({ minutes: r.minutes, first: r.at[0], fifth: r.at[4], tenth: r.at[9], fifteenth: r.at[14], lost: r.lost })));
    for (const r of runs) { expect(r.owned).toBe(20); expect(r.minutes).toBeGreaterThan(7); expect(r.minutes).toBeLessThan(30); }
  });
  it('a slow player still gets there', () => { expect(play({ seed: 5, actions: 1, maxMinutes: 90 }).owned).toBe(20); });
  it('every flower has a positive return', () => { for (const f of Object.values(FLOWERS)) if (!f.counter) expect(f.sell - f.cost).toBeGreaterThan(0); });
});
