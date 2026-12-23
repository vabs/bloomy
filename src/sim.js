// The whole game as plain data and rules: no drawing, no sound, no page.
// Everything that happens is reported through `emit(type, data)`.
import {
  SIZE, STEP, FLOWERS, SPROUT, GROWING, BUD, BLOOM, WILTED, STAGE_END, BLOOM_TIME, QUALITY, GOLDEN_CHANCE, GOLDEN_PITY,
  DEMAND_DROP, DEMAND_MIN, DEMAND_WAIT, DEMAND_RISE, LAND, jarSize, RESTORE_BONUS, GARDENS, shopFor, SUNROOM, VAULT_STARTERS, SWARM, QUEEN, CART_EVERY, EVENTS, DISASTERS,
  GARDENER, JOBS, VISITORS, POLLINATE_COOLDOWN, OFFLINE_SPEED, MAX_CATCH_UP,
} from './config.js';

export const SAVE_VERSION = 1;
const rowOf = i => Math.floor(i / SIZE), colOf = i => i % SIZE;
const nextTo = (a, b) => a !== b && Math.abs(rowOf(a) - rowOf(b)) <= 1 && Math.abs(colOf(a) - colOf(b)) <= 1;

export function newState(seed = 1, garden = 1) {
  return {
    v: SAVE_VERSION, rng: seed >>> 0, time: 0, garden, coins: 0, seed: GARDENS[garden].seeds[0], nextId: 1,
    room: [], swarm: 0, warden: null, // Sunroom upgrades owned, Bee Swarm time left, the garden's Warden
    plots: Array.from({ length: SIZE * SIZE }, () => ({ plant: null, fire: null, ash: 0, cover: null })),
    basket: {}, demand: Object.fromEntries(Object.keys(FLOWERS).map(f => [f, { level: 1, rest: 0 }])),
    owned: [], cart: 0, visitor: null, nextVisit: VISITORS.first[0] + (seed % 1000) / 1000 * (VISITORS.first[1] - VISITORS.first[0]),
    event: null, calm: EVENTS.first, eventCount: 0, lastEvents: [], pollinate: 0, sinceGolden: 0,
    gardener: { col: 3.9, row: 2, target: null, t: 0, doing: 'idle', job: 'water' },
    stats: { planted: 0, watered: 0, harvested: 0, sold: 0, earned: 0, lost: 0, saved: 0, golden: 0, jobs: 0, caught: 0 },
  };
}

export class Game {
  constructor(state = newState(), emit = () => {}) {
    this.s = state; this.emit = emit; this.left = 0; this.refresh();
    if (!state.warden && this.place.warden && state.owned.length === this.shop.length) this.wake(); // farms finished before she existed
  }

  // ---- facts worked out from what is owned ----
  refresh() {
    this.place = GARDENS[this.s.garden]; this.shop = shopFor(this.s.garden); this.byId = Object.fromEntries(this.shop.map(u => [u.id, u]));
    this.jar = jarSize(this.s.garden, this.s.room.includes('vault') ? VAULT_STARTERS : undefined); this.free = this.place.seeds[0];
    const own = this.s.owned.map(id => this.byId[id]);
    this.landLevel = Math.max(0, ...own.map(u => u.land ?? 0));
    this.growRate = own.reduce((m, u) => m * (u.grow ?? 1), 1);
    this.sellRate = own.reduce((m, u) => m * (u.sell ?? 1), 1) * (1 + RESTORE_BONUS * own.length);
    this.owns = own.filter(u => u.seed).map(u => u.seed);
  }
  get seeds() { return [this.free, ...this.owns, ...(this.fighting ? ['pitcher'] : [])]; }
  /** From the moment the Warden wakes until she is calm or gone. */
  get fighting() { const w = this.s.warden; return !!w && (w.phase === 'waking' || w.phase === 'fight'); }
  cost(f) { return FLOWERS[f].cost * this.place.value; }
  get bloomTime() { return BLOOM_TIME * (this.has('green') ? 2 : 1); }
  has(id) { return this.s.owned.includes(id); }
  open(i, level = this.landLevel) {
    const [r0, r1, c0, c1] = LAND[level], r = rowOf(i), c = colOf(i);
    return r >= r0 && r <= r1 && c >= c0 && c <= c1;
  }
  get openPlots() { return this.s.plots.map((_, i) => i).filter(i => this.open(i)); }
  random() { // mulberry32, kept in the save so a reload cannot reroll luck
    this.s.rng = (this.s.rng + 0x6d2b79f5) >>> 0;
    let t = this.s.rng;
    t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  pick(list) { return list[Math.floor(this.random() * list.length)]; }
  get raining() { const e = this.s.event; return !!e && (e.kind === 'rain' || (e.kind === 'storm' && e.phase === 'hit')); }
  /** Rain does all the watering a plant will ever need. */
  soak() { for (const p of this.s.plots) if (p.plant) { p.plant.dry = false; p.plant.soaked = true; } }
  get danger() { return this.s.event && DISASTERS.includes(this.s.event.kind) ? this.s.event : null; }
  marked(i) { const e = this.danger; return !!e && e.targets.includes(i) && (e.phase === 'warn' || e.kind !== 'fire'); }

  // ---- what a press on a plot would do ----
  actionAt(i) {
    const p = this.s.plots[i];
    if (!p || !this.open(i)) return null;
    if (p.fire || (this.marked(i) && this.danger.kind === 'fire')) return 'douse';
    const a = p.plant;
    if (!a) return this.canPlant() ? 'plant' : null;
    if (a.kind === 'pitcher') return this.canSnap(i) ? 'snap' : null;
    if (a.stage >= BLOOM) return 'harvest';
    if (this.marked(i) && !p.cover) return 'cover'; // a storm is coming for this one
    if (this.fighting && this.s.seed === 'pitcher' && this.canPlant()) return 'plant'; // a pitcher may take a young plant's place
    if (a.dry) return 'water';
    return null;
  }
  canPlant(f = this.s.seed) {
    if (f === 'pitcher' && this.s.plots.filter(p => p.plant?.kind === 'pitcher').length >= QUEEN.pitchers) return false;
    return this.seeds.includes(f) && this.s.coins + 1e-9 >= this.cost(f);
  }
  row(i) { return this.openPlots.filter(j => rowOf(j) === rowOf(i)); }
  act(i, only = null) {
    const kind = this.actionAt(i);
    if (!kind || (only && kind !== only)) return null;
    const { s } = this;
    if (kind === 'plant') {
      if (s.seed === 'pitcher') { s.plots[i].plant = null; this.plantAt(i, 'pitcher'); } else for (const j of this.has('planter') ? [i, ...this.row(i)] : [i]) if (!s.plots[j].plant && !s.plots[j].fire && this.canPlant()) this.plantAt(j, s.seed);
    } else if (kind === 'water') {
      const all = (this.has('can') ? this.row(i) : [i]).filter(j => s.plots[j].plant?.dry && !s.plots[j].fire);
      for (const j of all) { s.plots[j].plant.dry = false; s.stats.watered++; }
      this.emit('water', { i, all });
    } else if (kind === 'snap') {
      this.snap(i);
    } else if (kind === 'douse') {
      this.douse(i); this.emit('douse', { i, all: [i] });
    } else if (kind === 'harvest') {
      const row = this.has('basket') && s.plots[i].plant.stage === BLOOM
        ? s.plots.map((_, j) => j).filter(j => rowOf(j) === rowOf(i) && this.open(j) && s.plots[j].plant?.stage === BLOOM && !s.plots[j].fire) : [i];
      for (const j of row) this.harvest(j);
    } else {
      s.plots[i].cover = 'straw'; this.emit('cover', { i });
    }
    return kind;
  }

  douse(i) {
    const p = this.s.plots[i], e = this.s.event;
    if (p.fire) p.fire = null;
    if (p.plant) { if (p.plant.stage < BLOOM) p.plant.dry = false; this.s.stats.saved++; }
    if (e?.kind === 'fire') e.targets = e.targets.filter(j => j !== i);
  }

  harvest(i, gardener = false) {
    const { s } = this, a = s.plots[i].plant;
    let q = a.stage === BUD ? 'bud' : a.stage === BLOOM ? 'bloom' : 'wilted';
    if (q === 'bloom') {
      s.sinceGolden++;
      if (this.random() < GOLDEN_CHANCE * (this.has('gloves') ? 3 : 1) * (s.room.includes('star') ? 2 : 1) || s.sinceGolden > GOLDEN_PITY) { q = 'golden'; s.sinceGolden = 0; s.stats.golden++; }
    }
    const key = `${a.kind}:${q}`;
    const twin = q === 'bloom' && s.room.includes('twin') && this.random() < 0.1;
    s.basket[key] = (s.basket[key] ?? 0) + (twin ? 2 : 1); s.plots[i].plant = null; s.stats.harvested++;
    this.emit('harvest', { i, kind: a.kind, quality: q, gardener, twin });
  }

  // ---- market ----
  unitPrice(f, q = 'bloom', level = this.s.demand[f].level) { return FLOWERS[f].sell * this.place.value * QUALITY[q] * level * this.sellRate; }
  /** What the basket (or one line of it) would bring now, before the jar limit. */
  quote(only = null) {
    const drop = DEMAND_DROP * (this.has('book') ? 0.5 : 1), level = Object.fromEntries(Object.entries(this.s.demand).map(([f, d]) => [f, d.level]));
    let coins = 0, count = 0;
    for (const [key, n] of Object.entries(this.s.basket)) {
      if (only && key !== only) continue;
      const [f, q] = key.split(':');
      for (let k = 0; k < n; k++) { coins += this.unitPrice(f, q, level[f]); level[f] = Math.max(DEMAND_MIN, level[f] - drop); count++; }
    }
    return { coins, count, level };
  }
  sell(only = null) {
    const { s } = this, { coins, count, level } = this.quote(only);
    if (!count) return null;
    for (const f in level) if (level[f] !== s.demand[f].level) { s.demand[f].level = level[f]; s.demand[f].rest = DEMAND_WAIT; }
    if (only) delete s.basket[only]; else s.basket = {};
    const gained = Math.max(0, Math.min(coins, this.jar - s.coins)), lost = coins - gained;
    s.coins += gained; s.stats.sold += count; s.stats.earned += gained;
    this.emit('sell', { coins: gained, count, lost, full: s.coins >= this.jar });
    return { coins: gained, count, lost };
  }
  selectSeed(f) { if (this.seeds.includes(f)) { this.s.seed = f; this.emit('seed', { kind: f }); } }

  // ---- shop ----
  canBuy(id) {
    const u = this.byId[id];
    if (this.has(id)) return 'owned';
    if (u.needs && !this.has(u.needs)) return 'locked';
    return this.s.coins + 1e-9 >= u.price ? 'yes' : 'poor';
  }
  buy(id) {
    if (this.canBuy(id) !== 'yes') return false;
    const { s } = this, u = this.byId[id];
    s.coins -= u.price; s.owned.push(id);
    if (id === 'sprinkler') for (const p of s.plots) if (p.plant) p.plant.dry = false;
    this.refresh();
    if (u.seed && this.canPlant(u.seed)) s.seed = u.seed;
    this.emit('buy', { id, count: s.owned.length });
    if (s.owned.length === this.shop.length) { if (this.place.warden) this.wake(); else this.emit('garden-done', {}); }
    return true;
  }

  // ---- the Sunroom: upgrades that last, and the way to the next garden ----
  get calmed() { return this.s.warden?.phase === 'calm'; }
  roomPrice(id) { return Math.ceil(jarSize(this.s.garden) * SUNROOM.find(u => u.id === id).share); }
  canRoom(id) { return this.s.room.includes(id) ? 'owned' : !this.calmed ? 'locked' : this.s.coins + 1e-9 >= this.roomPrice(id) ? 'yes' : 'poor'; }
  buyRoom(id) {
    if (this.canRoom(id) !== 'yes') return false;
    this.s.coins -= this.roomPrice(id); this.s.room.push(id); if (id === 'bees') this.s.pollinate = 0;
    this.refresh(); this.emit('room', { id });
    return true;
  }
  get canFly() { return this.calmed && this.s.room.includes('bees') && !!GARDENS[this.s.garden + 1]; }
  /** Leaves for the next garden with the Sunroom, the coins in the jar and nothing else. */
  fly() {
    if (!this.canFly) return false;
    const { s } = this, kept = { rng: s.rng, room: s.room, stats: s.stats, sinceGolden: s.sinceGolden, time: s.time, nextId: s.nextId, coins: Math.min(s.coins, this.jar) };
    const job = s.gardener.job, fresh = newState(s.rng, s.garden + 1);
    Object.assign(s, fresh, kept); s.gardener.job = job; s.calm = EVENTS.first / 2;
    this.refresh(); this.emit('fly', { garden: s.garden });
    return true;
  }

  // ---- the Locust Queen ----
  wake() {
    const { s } = this;
    s.event = null; s.visitor = null; for (const p of s.plots) { p.cover = null; p.fire = null; }
    s.warden = { phase: 'waking', t: QUEEN.wake, hits: 0, mode: 'fly', m: QUEEN.fly, at: 12, eat: 0, bites: 0 };
    s.seed = 'pitcher'; this.emit('warden-wake', {});
  }
  get rage() { return Math.min(2, Math.floor(this.s.warden.hits / (QUEEN.hits / 3))); }
  canSnap(i) { const w = this.s.warden, a = this.s.plots[i].plant; return w?.phase === 'fight' && w.mode === 'land' && a?.kind === 'pitcher' && a.stage === BLOOM && nextTo(i, w.at); }
  snap(i) {
    const { s } = this, w = s.warden;
    s.plots[i].plant = null; w.hits++; w.bites++; this.emit('snap', { i, at: w.at, hits: w.hits });
    if (w.hits >= QUEEN.hits) { this.calmQueen(); return; }
    if (w.bites >= QUEEN.perLanding) { w.mode = 'fly'; w.m = QUEEN.fly; this.emit('queen-fly', {}); }
  }
  calmQueen() {
    const { s } = this;
    for (const p of s.plots) if (p.plant?.kind === 'pitcher') p.plant = null;
    Object.assign(s.warden, { phase: 'calm', t: 0, mode: 'fly' }); s.seed = this.free; s.calm = EVENTS.calm[1]; this.emit('warden-calm', {});
  }
  stepWarden(dt) {
    const { s } = this, w = s.warden;
    if (!w || w.phase === 'calm') return;
    w.t -= dt;
    if (w.phase === 'away') { if (w.t <= 0) this.wake(); return; }
    if (w.phase === 'waking') { if (w.t <= 0) { w.phase = 'fight'; w.t = QUEEN.fight; this.emit('warden-fight', {}); } return; }
    if (w.t <= 0) { // she has eaten her fill
      for (const p of s.plots) p.plant = null;
      const fine = Math.floor(s.coins * QUEEN.fine); s.coins -= fine;
      Object.assign(w, { phase: 'away', t: QUEEN.away }); s.seed = this.free; s.calm = Math.max(s.calm, QUEEN.away + 30); this.emit('warden-won', { fine }); return;
    }
    w.m -= dt;
    if (w.mode === 'land') {
      w.eat -= dt;
      if (w.eat <= 0) {
        w.eat = QUEEN.eat[this.rage];
        const food = s.plots.map((_, i) => i).filter(i => s.plots[i].plant && nextTo(i, w.at)), soft = food.filter(i => s.plots[i].plant.kind !== 'pitcher');
        if (food.length) this.munch(this.pick(soft.length ? soft : food));
      }
      if (w.m <= 0) { w.mode = 'fly'; w.m = QUEEN.fly; this.emit('queen-fly', {}); }
    } else if (w.m <= 0 && w.mode === 'fly') {
      const with_ = test => this.openPlots.filter(i => test(s.plots[i].plant));
      const choices = [with_(a => a?.kind === this.free), with_(a => a && a.kind !== 'pitcher'), this.openPlots].find(l => l.length);
      Object.assign(w, { mode: 'mark', m: QUEEN.mark[this.rage], at: this.pick(choices), bites: 0 }); this.emit('queen-mark', { i: w.at });
    } else if (w.m <= 0) {
      Object.assign(w, { mode: 'land', m: QUEEN.stay, eat: QUEEN.eat[this.rage] }); this.emit('queen-land', { i: w.at });
      if (s.plots[w.at].plant) this.munch(w.at);
    }
  }
  munch(i) { this.s.plots[i].plant = null; this.emit('munch', { i }); }

  // ---- powers ----
  /** Bee Swarm, once the Sunroom has it. Before that, Quick Pollinate works on one chosen plant. */
  swarm() {
    const { s } = this;
    if (s.pollinate > 0 || !s.room.includes('bees')) return false;
    s.swarm = SWARM.last; s.pollinate = POLLINATE_COOLDOWN; this.emit('swarm', {});
    return true;
  }
  pollinate(i) {
    const { s } = this, p = s.plots[i];
    if (s.pollinate > 0 || !p?.plant || p.plant.stage >= BLOOM || p.fire) return false;
    Object.assign(p.plant, { p: 1, stage: BLOOM, dry: false, bloom: 0 });
    s.pollinate = POLLINATE_COOLDOWN; this.emit('pollinate', { i });
    return true;
  }

  // ---- time ----
  /** Moves the game on by real seconds, in fixed steps so every frame rate plays the same game. */
  advance(seconds) {
    this.left += Math.min(seconds, MAX_CATCH_UP);
    while (this.left >= STEP) { this.left -= STEP; this.step(STEP); }
  }

  step(dt) {
    const { s } = this;
    s.time += dt;
    if (s.pollinate > 0) { s.pollinate = Math.max(0, s.pollinate - dt); if (!s.pollinate) this.emit('ready', {}); }
    for (const d of Object.values(s.demand)) { if (d.rest > 0) d.rest -= dt; else if (d.level < 1) d.level = Math.min(1, d.level + DEMAND_RISE * dt); }
    if (s.swarm > 0) s.swarm = Math.max(0, s.swarm - dt);
    const boost = (s.event?.kind === 'bees' ? EVENTS.bees.grow : 1) * (s.swarm > 0 ? SWARM.grow : 1);
    for (let i = 0; i < s.plots.length; i++) {
      const p = s.plots[i];
      if (p.ash > 0) p.ash = Math.max(0, p.ash - dt);
      const a = p.plant;
      if (a && !p.fire) this.grow(i, a, a.kind === 'pitcher' ? dt : dt * this.growRate * boost, dt);
      if (a?.parch > 0) { if (!a.dry) a.parch = 0; else if ((a.parch -= dt) <= 0) { a.parch = 0; if (!this.lose(i)) a.dry = false; } }
    }
    this.stepGardener(dt); this.stepVisitor(dt);
    if (this.has('cart') && (s.cart += dt) >= CART_EVERY) { s.cart = 0; if (s.coins < this.jar) this.sell(); }
    this.stepWarden(dt); if (!this.fighting) this.stepEvent(dt);
  }

  setJob(job) {
    if (!JOBS.includes(job)) return;
    Object.assign(this.s.gardener, { job, target: null, t: 0, doing: 'idle' }); this.s.stats.jobs++; this.emit('job', { job });
  }
  /** Whether a plot has work for the Gardener's current job. Burning plots are left to the player. */
  jobAt(i) {
    const p = this.s.plots[i], { job } = this.s.gardener;
    if (p.fire || (this.marked(i) && this.danger.kind === 'fire')) return false;
    if (p.plant?.kind === 'pitcher') return false;
    if (job === 'plant' && this.fighting) return !p.plant && this.s.seed === 'pitcher' && this.canPlant();
    if (job === 'plant') return !p.plant && (!this.marked(i) || !!p.cover); // not where lightning is about to strike
    return !!p.plant && (job === 'water' ? p.plant.dry : p.plant.stage >= BLOOM);
  }
  doJob(i) {
    const { s } = this, { job } = s.gardener;
    if (job === 'water') { s.plots[i].plant.dry = false; s.stats.watered++; this.emit('water', { i, all: [i], gardener: true }); }
    else if (job === 'harvest') this.harvest(i, true);
    else this.plantAt(i, this.canPlant() ? s.seed : this.free, true); // free flowers when the chosen seed costs too much
  }
  plantAt(i, kind, gardener = false) {
    const { s } = this, p = s.plots[i];
    s.coins -= this.cost(kind);
    p.plant = { id: s.nextId++, kind, p: 0, stage: SPROUT, dry: kind !== 'pitcher' && !this.has('sprinkler') && !this.raining, soaked: this.raining, bloom: 0 };
    p.ash = 0; s.stats.planted++; this.emit('plant', { i, kind, gardener });
  }

  stepVisitor(dt) {
    const { s } = this, v = s.visitor, [a, b] = VISITORS.every;
    if (v) { v.t -= dt; if (v.t <= 0) { s.visitor = null; this.emit('visitor-gone', { kind: v.kind }); } return; }
    if (s.owned.length === this.shop.length) return; // nothing left to buy
    s.nextVisit -= dt; if (s.nextVisit > 0) return;
    s.nextVisit = a + this.random() * (b - a);
    this.sendVisitor(this.random() < VISITORS.sunChance ? 'sun' : 'rabbit');
  }
  sendVisitor(kind) {
    this.s.visitor = { kind, t: VISITORS[kind].stay, row: Math.floor(this.random() * SIZE), right: this.random() < 0.5 };
    this.emit('visitor', { kind });
  }
  /** What catching a visitor pays. The sun may fill past the jar, so that everything left can be bought. */
  visitorCoins(kind) {
    const left = this.shop.filter(u => !this.has(u.id)), cost = list => list.reduce((n, u) => n + u.price, 0);
    return kind === 'sun' ? Math.max(this.jar, cost(left)) - this.s.coins : Math.min(cost(left.slice(0, VISITORS.rabbit.upgrades)), this.jar - this.s.coins);
  }
  catchVisitor() {
    const { s } = this, v = s.visitor;
    if (!v) return false;
    const coins = Math.max(0, this.visitorCoins(v.kind));
    s.coins += coins; s.visitor = null; s.stats.caught++; this.emit('caught', { kind: v.kind, coins });
    return true;
  }

  stepGardener(dt) {
    const { s } = this, h = s.gardener, wanted = i => this.jobAt(i);
    if (h.t > 0) { // resting, or tipping the can
      h.t -= dt; if (h.t > 0) return;
      if (h.doing === 'work') { if (wanted(h.target)) this.doJob(h.target); h.t = GARDENER.rest; }
      h.target = null; h.doing = 'idle'; return;
    }
    if (h.target === null || !wanted(h.target)) {
      const far = i => Math.hypot(colOf(i) - h.col, rowOf(i) - h.row);
      h.target = this.openPlots.filter(wanted).sort((a, b) => far(a) - far(b))[0] ?? null;
    }
    // With nothing to do, wait beside the field.
    const [col, row] = h.target === null ? [LAND[this.landLevel][3] + 0.95, 2] : [colOf(h.target), rowOf(h.target)];
    const dx = col - h.col, dy = row - h.row, d = Math.hypot(dx, dy), go = GARDENER.speed * dt;
    if (d > go) { h.col += dx / d * go; h.row += dy / d * go; h.doing = 'walk'; h.left = dx < 0; return; }
    h.col = col; h.row = row; h.doing = h.target === null ? 'idle' : 'work';
    if (h.target !== null) h.t = GARDENER.work;
  }

  grow(i, a, scaled, dt) {
    if (a.stage < BLOOM) {
      if (a.dry) return;
      a.p += scaled / FLOWERS[a.kind].grow;
      if (a.p < STAGE_END[a.stage]) return;
      a.p = STAGE_END[a.stage]; a.stage++;
      a.bloom = 0; // one watering lasts until harvest
      this.emit('stage', { i, stage: a.stage });
    } else if (a.stage === BLOOM && dt > 0 && a.kind !== 'pitcher') {
      a.bloom += dt;
      if (a.bloom >= this.bloomTime) { a.stage = WILTED; this.emit('stage', { i, stage: WILTED }); }
    }
  }

  // ---- weather and disasters ----
  stepEvent(dt) {
    const { s } = this, e = s.event;
    if (!e) { s.calm -= dt; if (s.calm <= 0) this.startEvent(this.chooseEvent()); return; }
    e.t -= dt;
    if (e.kind === 'storm' || e.kind === 'frost') {
      if (e.phase === 'warn') { if (e.t <= 0) { e.phase = 'hit'; e.t = EVENTS[e.kind].strikeGap; if (e.kind === 'storm') this.soak(); this.emit('storm-hit', {}); } return; }
      if (e.t > 0) return;
      const i = e.targets.shift();
      if (i !== undefined) { this.strike(i); e.t = EVENTS[e.kind].strikeGap; } else this.endEvent();
    } else if (e.kind === 'fire') {
      if (e.phase === 'warn') {
        if (!e.targets.length || !s.plots[e.targets[0]].plant) { this.endEvent(); return; }
        if (e.t <= 0) { e.phase = 'burn'; e.t = EVENTS.fire.max; this.ignite(e.targets.shift()); }
      } else this.stepFire(dt, e);
    } else if (e.kind === 'heat') {
      if (e.phase === 'warn') { if (e.t <= 0) this.scorch(e); } else if (e.t <= 0 || !s.plots.some(p => p.plant?.parch > 0)) this.endEvent();
    } else if (e.t <= 0) this.endEvent();
  }
  /** A heat wave dries out half of the young plants. Watering them in time saves them. */
  scorch(e) {
    const { s } = this, young = s.plots.map((_, i) => i).filter(i => { const a = s.plots[i].plant; return a && a.stage < BLOOM && !FLOWERS[a.kind].stormproof; }), hit = [];
    for (let n = Math.ceil(young.length * EVENTS.heat.share); n > 0; n--) hit.push(young.splice(Math.floor(this.random() * young.length), 1)[0]);
    for (const i of hit) Object.assign(s.plots[i].plant, { dry: true, soaked: false, parch: EVENTS.heat.parch });
    e.phase = 'hit'; e.t = EVENTS.heat.max; this.emit('scorch', { all: hit });
  }

  chooseEvent() {
    const { s } = this;
    if (s.eventCount < this.place.opening.length) return this.place.opening[s.eventCount];
    const [a, b] = s.lastEvents.slice(-2);
    const options = Object.entries(this.place.events).filter(([k]) => !(a === k && b === k));
    let roll = this.random() * options.reduce((n, [, w]) => n + w, 0);
    return (options.find(([, w]) => (roll -= w) < 0) ?? options[0])[0];
  }

  startEvent(kind) {
    const { s } = this, full = s.plots.map((p, i) => i).filter(i => s.plots[i].plant);
    let targets = [], t, phase = 'on';
    if (kind === 'storm' || kind === 'frost') {
      const open = full.filter(i => !this.safeFromStorm(i));
      for (let n = Math.ceil(open.length * EVENTS[kind].share); n > 0; n--) targets.push(open.splice(Math.floor(this.random() * open.length), 1)[0]);
      t = EVENTS[kind].warn; phase = 'warn';
    } else if (kind === 'heat') {
      if (!full.length) { s.calm = 8; return; }
      t = EVENTS.heat.warn; phase = 'warn';
    } else if (kind === 'fire') {
      if (!full.length) { s.calm = 8; return; } // nothing to burn: try again shortly
      targets = [this.pick(full)]; t = EVENTS.fire.warn; phase = 'warn';
    } else {
      t = EVENTS[kind].last;
      if (kind === 'rain') this.soak();
    }
    s.event = { kind, phase, t, length: t, targets }; s.eventCount++; s.lastEvents = [...s.lastEvents, kind].slice(-2);
    this.emit('event', { kind, targets: [...targets] });
  }
  endEvent() {
    const { kind } = this.s.event, [a, b] = EVENTS.calm;
    for (const p of this.s.plots) p.cover = null; // covers are put away after a storm
    this.s.event = null; this.s.calm = a + this.random() * (b - a); this.emit('event-end', { kind });
  }

  safeFromStorm(i) { const p = this.s.plots[i]; return !p.plant || !!p.cover || !!FLOWERS[p.plant.kind].stormproof; }
  strike(i) {
    const p = this.s.plots[i], safe = this.safeFromStorm(i);
    this.emit('strike', { i, safe, empty: !p.plant });
    if (!safe) this.lose(i);
    else if (p.plant) this.s.stats.saved++;
  }
  /** Returns false when Second Chance saves the plant. */
  lose(i) {
    const { kind } = this.s.plots[i].plant, e = this.s.event;
    if (e && !e.spared && this.s.room.includes('second')) { e.spared = true; this.emit('spared', { i }); return false; }
    this.s.plots[i].plant = null; this.s.stats.lost++; this.emit('lost', { i, kind });
    return true;
  }

  ignite(i) { this.s.plots[i].fire = { t: 0, spread: EVENTS.fire.spread }; this.emit('ignite', { i }); }
  stepFire(dt, e) {
    const { s } = this, burning = s.plots.map((_, i) => i).filter(i => s.plots[i].fire);
    if (!burning.length || e.t <= 0) { for (const i of burning) s.plots[i].fire = null; this.endEvent(); return; }
    for (const i of burning) {
      const f = s.plots[i].fire;
      f.t += dt; f.spread -= dt;
      if (f.spread <= 0) {
        f.spread += EVENTS.fire.spread;
        const next = [i - SIZE, i + SIZE, colOf(i) ? i - 1 : -1, colOf(i) < SIZE - 1 ? i + 1 : -1]
          .filter(j => s.plots[j]?.plant && !s.plots[j].fire);
        if (next.length) this.ignite(this.pick(next));
      }
    }
    for (const i of burning) {
      const p = s.plots[i];
      if (p.plant && p.fire.t >= (FLOWERS[p.plant.kind].burn ?? EVENTS.fire.life)) { p.fire = null; if (this.lose(i)) p.ash = 12; }
    }
  }

  /** Time while the game was closed: slow growth, no wilting, nothing new attacks. */
  offline(seconds) {
    const { s } = this;
    if (seconds <= 0) return 0;
    let grown = 0;
    if (!this.danger && !this.fighting) s.plots.forEach((p, i) => {
      let left = seconds * OFFLINE_SPEED * this.growRate;
      while (p.plant && p.plant.stage < BLOOM && !p.plant.dry && left > 0) {
        const need = (STAGE_END[p.plant.stage] - p.plant.p) * FLOWERS[p.plant.kind].grow;
        this.grow(i, p.plant, Math.min(left, need + 1e-6), 0); left -= need; grown++;
      }
    });
    s.pollinate = Math.max(0, s.pollinate - seconds);
    for (const d of Object.values(s.demand)) d.level = Math.min(1, d.level + seconds * DEMAND_RISE);
    return grown;
  }
}

/**
 * Returns a usable state from saved text, or null when it is not a Bloomy farm.
 * Save files get passed between people, so nothing is copied as is: every value is checked and rebuilt.
 */
export function readSave(text) {
  let s;
  try { s = JSON.parse(text); } catch { return null; }
  if (!s || s.v !== SAVE_VERSION || !Array.isArray(s.plots) || s.plots.length !== SIZE * SIZE || !Array.isArray(s.owned) || typeof s.coins !== 'number') return null;
  const garden = Number.isInteger(s.garden) && GARDENS[s.garden] ? s.garden : 1, base = newState(1, garden), shop = shopFor(garden), byId = Object.fromEntries(shop.map(u => [u.id, u])), num = (v, low, high, other = low) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(high, Math.max(low, v)) : other);
  const whole = (v, low, high, other) => Math.floor(num(v, low, high, other)), isPlot = i => Number.isInteger(i) && i >= 0 && i < SIZE * SIZE;
  const out = { ...base, rng: whole(s.rng, 0, 2 ** 32 - 1, 1), time: num(s.time, 0, 1e9), nextId: whole(s.nextId, 1, 1e12), cart: num(s.cart, 0, CART_EVERY), calm: num(s.calm, 0, 600, base.calm), nextVisit: num(s.nextVisit, 0, 600, base.nextVisit), eventCount: whole(s.eventCount, 0, 1e9), pollinate: num(s.pollinate, 0, POLLINATE_COOLDOWN), sinceGolden: whole(s.sinceGolden, 0, GOLDEN_PITY + 1) };
  out.owned = [...new Set(s.owned.filter(id => typeof id === 'string' && Object.hasOwn(byId, id)))]; // skips upgrades that no longer exist
  out.coins = num(s.coins, 0, Math.max(jarSize(garden, VAULT_STARTERS), shop.reduce((n, u) => n + u.price, 0)));
  out.room = SUNROOM.map(u => u.id).filter(id => Array.isArray(s.room) && s.room.includes(id)); out.swarm = num(s.swarm, 0, SWARM.last);
  out.seed = Object.hasOwn(FLOWERS, s.seed) && (out.owned.includes(s.seed) || s.seed === 'pitcher') ? s.seed : base.seed;
  const kinds = GARDENS[garden].events, e = s.event;
  if (e && Object.hasOwn(kinds, e.kind) && ['warn', 'hit', 'burn', 'on'].includes(e.phase) && Array.isArray(e.targets)) out.event = { kind: e.kind, phase: e.phase, t: num(e.t, 0, 60), length: num(e.length, 1, 60), targets: e.targets.filter(isPlot), ...(e.spared ? { spared: true } : {}) };
  out.lastEvents = (Array.isArray(s.lastEvents) ? s.lastEvents : []).filter(k => Object.hasOwn(kinds, k)).slice(-2);
  out.plots = s.plots.map(p => {
    const a = p?.plant, good = a && Object.hasOwn(FLOWERS, a.kind) && [SPROUT, GROWING, BUD, BLOOM, WILTED].includes(a.stage);
    return {
      plant: good ? { id: whole(a.id, 0, 1e12), kind: a.kind, p: num(a.p, 0, 1), stage: a.stage, dry: !!a.dry, soaked: !!a.soaked, bloom: num(a.bloom, 0, 1e4), ...(a.parch > 0 ? { parch: num(a.parch, 0, 60) } : {}) } : null,
      fire: good && p.fire && out.event?.kind === 'fire' ? { t: num(p.fire.t, 0, 60), spread: num(p.fire.spread, 0, EVENTS.fire.spread) } : null,
      ash: num(p?.ash, 0, 60), cover: p?.cover && ['storm', 'frost'].includes(out.event?.kind) ? 'straw' : null,
    };
  });
  for (const [key, n] of Object.entries(s.basket ?? {})) { const [f, q, more] = key.split(':'); if (more === undefined && Object.hasOwn(FLOWERS, f) && Object.hasOwn(QUALITY, q) && whole(n, 0, 1e5, 0) > 0) out.basket[`${f}:${q}`] = whole(n, 0, 1e5); }
  for (const f in out.demand) out.demand[f] = { level: num(s.demand?.[f]?.level, DEMAND_MIN, 1, 1), rest: num(s.demand?.[f]?.rest, -1, DEMAND_WAIT, 0) };
  for (const k in out.stats) out.stats[k] = num(s.stats?.[k], 0, 1e12);
  const w = s.warden;
  if (w && GARDENS[garden].warden && out.owned.length === shop.length && ['waking', 'fight', 'away', 'calm'].includes(w.phase)) out.warden = { phase: w.phase, t: num(w.t, 0, QUEEN.fight), hits: whole(w.hits, 0, QUEEN.hits - 1), mode: ['fly', 'mark', 'land'].includes(w.mode) ? w.mode : 'fly', m: num(w.m, 0, 10), at: isPlot(w.at) ? w.at : 12, eat: num(w.eat, 0, 5), bites: whole(w.bites, 0, 2) };
  if (out.seed === 'pitcher' && !['waking', 'fight'].includes(out.warden?.phase)) out.seed = base.seed;
  const v = s.visitor;
  if (v && ['rabbit', 'sun'].includes(v.kind)) out.visitor = { kind: v.kind, t: num(v.t, 0, VISITORS[v.kind].stay), row: whole(v.row, 0, SIZE - 1), right: !!v.right };
  const h = s.gardener ?? {};
  out.gardener = { ...base.gardener, col: num(h.col, 0, SIZE, base.gardener.col), row: num(h.row, 0, SIZE - 1, base.gardener.row), job: JOBS.includes(h.job) ? h.job : 'water' };
  if (Number.isFinite(s.savedAt)) out.savedAt = s.savedAt;
  return out;
}
