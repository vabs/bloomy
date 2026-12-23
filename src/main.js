import { Game, newState, readSave } from './sim.js';
import { FLOWERS, SIZE, JOBS, GARDENS } from './config.js';
import { World, loadArt, plotX, plotY } from './world.js';
import { Sound } from './sound.js';
import { UI } from './ui.js';

const $ = id => document.getElementById(id);
const SAVE = 'bloomrush.save', PREFS = 'bloomrush.prefs'; // the game's first name; changing these would lose every saved farm
const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); return true; } catch { return false; } } };
const prefs = { music: 0.7, effects: 0.8, calm: matchMedia('(prefers-reduced-motion: reduce)').matches, beaten: [], ...JSON.parse(store.get(PREFS) || '{}') };

const view = { hover: -1, keyboard: false, arming: false, paused: false };
let game, world, ui, sound = null, playing = false, owner = false, last = 0, saveIn = 5, listenIn = 0, saveWarned = false;
let slot = SAVE, watch = null; // the local test menu plays in its own save slot and listens in

// ---- what the game reports, passed to picture, sound and Pip ----
const batch = { lost: 0 };
const say = { // Pip's lines for the bigger moments
  'warden-wake': ['The ground is humming. THE LOCUST QUEEN IS COMING! Plant one daisy as bait, then pitcher plants all around it.', 'pip-scared', 14],
  'warden-fight': ['She lands on daisies! When she does, press the blooming pitcher plants beside her.', 'pip-warn', 9],
  'warden-calm': ['She wasn\'t hungry. She was scared there\'d be nothing left. Look, she\'s asleep. And the Sunroom is open!', 'pip-laugh', 16],
  scared: ['Something is spinning ice. THE FROST WIDOW! Plant fire lilies all over the field. She can\'t freeze those.', 'pip-scared', 14],
  thaw: ['Press a blooming fire lily and it melts all the ice around it. The more ice, the better!', 'pip-warn', 9],
  warm: ['She only wanted somebody to remember her. She\'s warm now. And the Sunroom has something new!', 'pip-laugh', 16],
  'rain-call': ['Down it comes! Grow, little ones!', 'pip-laugh', 4],
  'frogs-land': ['FROGS! Get them off! Get them OFF!', 'pip-scared', 6],
  'warden-wake/mire': ['That croak. That CROAK. The Mire King is coming, and he is ALL frog. Lotuses drink his water. I\'ll be up here.', 'pip-scared', 14],
  'warden-fight/mire': ['Press a blooming lotus and it drinks a whole row!', 'pip-warn', 9],
  'warden-calm/mire': ['He was afraid of drying out, all alone. ...He\'s quite nice, actually. For a frog. Don\'t tell anyone.', 'pip-laugh', 16],
  'warden-wake/fox': ['Something fast is burning through the ash. THE EMBER FOX! Water bells will slow him down.', 'pip-scared', 14],
  'warden-fight/fox': ['His path glows before he runs. Splash it!', 'pip-warn', 9],
  'warden-calm/fox': ['He thought he was going out for good. Look at that little tail. Still glowing.', 'pip-laugh', 16],
  'warden-wake/king': ['It\'s the Storm King... and I have to tell you something. The Sunroom has been burning its own warmth to carry you. He isn\'t attacking us. He\'s trying to stop it.', 'pip-scared', 20],
  'warden-fight/king': ['We have to show him we can fix it! Mirrors on the marked plots, quick!', 'pip-warn', 9],
  'warden-calm/king': ['He understands now. We won\'t burn the Sunroom out. We\'ll plant it. All of it, everything we found, somewhere it can grow forever.', 'pip-laugh', 22],
  stranded: ['He\'s stuck! Press him! PRESS HIM!', 'pip-warn', 4],
  'power-burst': ['Seeds, everywhere!', 'pip-laugh', 3],
  'power-phoenix': ['Rise and shine, everybody!', 'pip-laugh', 3],
  'power-dome': ['Nothing can touch us! Harvest! Harvest!', 'pip-laugh', 5],
  swarm: ['Swarm! Everybody, to work!', 'pip-laugh', 4],
  scorch: ['It\'s scorching! Water the dried plants before they die!', 'pip-warn', 8],
};
let caughtAt = { x: 0, y: 0 };
function heard(type, d) {
  watch?.(type, d);
  if (type === 'caught') d = { ...d, ...caughtAt };
  world.react(type, d, ui.basketPoint());
  if (!document.hidden && !d.gardener) { // the Gardener works quietly
    const frost = type === 'strike' && game.s.event?.kind === 'frost', name = type === 'event' ? d.kind : d.who === 'widow' && type === 'warden-wake' ? 'widow-wake' : type === 'strike' || type === 'king-strike' ? 'strike' : frost ? 'icefall' : type === 'harvest' && d.quality === 'golden' ? 'golden' : type;
    if (type !== 'stage' || d.stage === 3) sound?.play(name, d);
  }
  const at = d.i !== undefined && world.toScreen(plotX(d.i), plotY(d.i) + 0.6);
  if (type === 'sell') { ui.float(`+${Math.floor(d.coins)}`, ui.basketPoint(), 'gold'); ui.flyCoins(d.count); if (d.lost >= 1) ui.tell(`The jar is full, so ${Math.floor(d.lost)} coins spilled. Spend some first!`, 'pip-scared'); }
  if (type === 'harvest' && d.quality === 'golden') { ui.float('Golden!', at, 'gold'); ui.tell('A golden bloom! It sells for ten times the price.', 'pip-laugh'); }
  if (type === 'visitor') ui.tell(d.kind === 'sun' ? 'THE GOLDEN SUN! Press it! It pays for the whole shop!' : 'A golden rabbit! Press it before it hops away!', 'pip-laugh', 9);
  if (type === 'visitor-gone') ui.tell(d.kind === 'sun' ? 'The golden sun has set. It will come back one day.' : 'The rabbit got away. Another will come.', 'pip-warn', 4);
  if (type === 'caught') { const p = world.toScreen(d.x, d.y); ui.float(`+${Math.floor(d.coins).toLocaleString('en-US')}`, p, 'gold'); ui.flyCoins(d.kind === 'sun' ? 30 : 12, p); ui.tell(d.kind === 'sun' ? 'You caught the golden sun! You can buy everything in the shop!' : d.coins >= 1 ? 'Got it! That\'s enough for your next upgrades.' : 'Got it! But your jar is already full.', 'pip-laugh', 9); }
  const line = say[`${type}/${d.who}`] ? `${type}/${d.who}` : d.who === 'widow' ? { 'warden-wake': 'scared', 'warden-fight': 'thaw', 'warden-calm': 'warm' }[type] ?? type : type;
  if (say[line]) ui.tell(...say[line]);
  if (type === 'boss-hit') ui.float(d.hits >= game.wardenRules.hits ? 'Calmed!' : d.n > 1 ? `Hit x${d.n}!` : 'Hit!', world.toScreen(world.queenAt.x, world.queenAt.y + 2), 'gold');
  if (type === 'pop') ui.float('Pop!', at);
  if (type === 'flare') ui.float(d.hits >= game.wardenRules.hits ? 'Calmed!' : `Melted ${d.all.length}!`, at, 'gold');
  if (type === 'shoo') ui.float('Shoo!', at);
  if (type === 'warden-calm') { ui.open('room'); if (slot === SAVE && !prefs.beaten.includes(d.who)) { prefs.beaten.push(d.who); store.set(PREFS, JSON.stringify(prefs)); } } // show the way on
  if (type === 'warden-wake' && !prefs.beaten.includes(d.who)) setTimeout(() => { if (game.fighting && !document.hidden) does.how(true); }, 900); // taught until won once
  if (type === 'warden-won') ui.tell(`${{ widow: 'She froze', mire: 'He flooded', fox: 'He burned', king: 'He struck' }[d.who] ?? 'She ate'} the whole field${d.fine ? `, and ${d.fine.toLocaleString('en-US')} coins are gone` : ''}. But every try calms the boss a little. Next time will be easier!`, 'pip-scared', 10);
  if (type === 'snap') ui.float(d.hits >= 12 ? 'Calmed!' : `Snap! ${d.hits}/12`, at, 'gold');
  if (type === 'spared') ui.float('Second Chance!', at, 'gold');
  if (type === 'harvest' && d.twin) ui.float('Twins!', at, 'gold');
  if (type === 'room') ui.tell(['burst', 'phoenix', 'dome'].includes(d.id) ? 'A new power! It\'s on your belt. Press a power in the Sunroom to swap which ones you carry.' : d.id === 'rain' ? 'Rain, whenever we want it! It has its own button. Press the gold Fly button when you\'re ready.' : d.id === 'bees' ? 'My whole family is yours! Press the bee button. Ready to go? Press the gold Fly button.' : 'It\'s yours for good, in every garden.', 'pip-laugh', 9);
  if (type === 'lost') { batch.lost++; ui.float('Lost', at, 'bad'); }
  if (type === 'strike' && d.safe && !d.empty) ui.float('Safe!', at);
  if (type === 'event') {
    batch.lost = 0;
    const lines = { storm: ['Clouds from the west! Press the marked plants! I\'ll cover the young ones and you keep the blooms.', 'pip-warn'], fire: ['I smell smoke! Water the plot with the spark.', 'pip-warn'], rain: ['Rain! Every plant is soaked and needs no more water.', 'pip-laugh'], bees: ['My cousins are here! Everything grows faster.', 'pip-laugh'], frost: ['Brrr! Desert nights freeze. Press the marked plants to cover them!', 'pip-scared'], flood: ['The water\'s rising! It climbs from the bottom row. Press a flooded row to drain it.', 'pip-warn'], frogs: ['Did you hear a croak? Tell me you didn\'t hear a croak.', 'pip-scared'], lava: ['The mountain\'s grumbling. Lava! Press it and it turns to stone.', 'pip-warn'], ash: ['Ash is coming down! Brush the plants off or they can\'t grow.', 'pip-warn'], gale: ['Hold on to your hat! Tie down each row before the gust hits.', 'pip-warn'], clouds: ['Here come the grumpy clouds. They sit on flowers. Pop them!', 'pip-warn'], heat: ['Feel that? A heat wave! Keep water ready for the young plants.', 'pip-warn'] };
    ui.tell(...lines[d.kind], 9);
  }
  if (type === 'event-end' && ['storm', 'fire', 'frost', 'heat', 'flood', 'frogs', 'lava', 'gale'].includes(d.kind)) ui.tell(batch.lost ? `We lost ${batch.lost} ${batch.lost === 1 ? 'plant' : 'plants'}. Plant again, we'll be fine.` : 'Not one plant lost. You\'re good at this!', batch.lost ? 'pip-warn' : 'pip-laugh');
  if (type === 'buy') { if (d.id === 'basket') ui.tell('Now one press harvests every bloom in that row.'); if (d.id === 'planter') ui.tell('Now one press plants a whole row.'); }
  if (['sell', 'buy', 'room', 'fly', 'warden-wake', 'warden-calm', 'warden-won', 'caught', 'harvest', 'lost'].includes(type)) saveIn = Math.min(saveIn, 0.5);
}

// ---- things the player does ----
function usePlot(i, only = null) {
  if (i < 0) return null;
  if (view.paused || view.trip || view.reading) { sound?.play('no'); return 'done'; }
  if (view.arming) { if (game.pollinate(i)) view.arming = false; else sound?.play('no'); return 'done'; }
  const kind = game.act(i, only);
  if (!kind && !only && game.open(i) && !game.s.plots[i].plant && !game.canPlant()) { sound?.play('no'); ui.tell(FLOWERS[game.s.seed].counter ? `Eight ${FLOWERS[game.s.seed].name.toLowerCase()}s is all we can manage at once.` : `Not enough coins for that seed. ${FLOWERS[game.free].name} seeds are free!`, 'pip-warn', 3); }
  return kind;
}
function catchIt() { // remembers where the visitor was, for the coins to burst from
  const v = game.s.visitor; if (!v || view.paused) return false;
  const at = world.visitorSpot(v); caughtAt = { x: at.x, y: at.y + 0.6 }; return game.catchVisitor();
}
function theEnd() {
  const { stats, time } = game.s; view.reading = true; $('end').hidden = false; sound?.play('warden-calm');
  $('end-text').textContent = `Five gardens are green again, five old friends are asleep in the sun, and the Sunroom has put down roots. You harvested ${stats.harvested.toLocaleString('en-US')} flowers in ${(time / 3600).toFixed(1)} hours. The farm never has to stop.`; $('end-go').focus();
}
const does = {
  buy(id) {
    const ok = game.canBuy(id);
    if (ok === 'yes') game.buy(id); else { sound?.play('no'); }
  },
  seed(f) { game.selectSeed(f); view.arming = false; sound?.play('click'); },
  sell(line) { if (!game.sell(line ?? null)) sound?.play('no'); },
  pause() { view.paused = !view.paused; view.arming = false; document.body.classList.toggle('paused', view.paused); $('pause').setAttribute('aria-pressed', view.paused); $('pause').querySelector('span').textContent = view.paused ? 'Resume' : 'Pause'; sound?.play('click'); sound?.hush(view.paused); resize(); save(); },
  how(open) { view.reading = open; ui.howto(open ? game.place.warden : null); sound?.play('click'); if (!open) $('farm').focus(); },
  spot: i => world.toScreen(plotX(i), plotY(i) + 0.75),
  room(id) { if (game.s.room.includes(id)) { if (game.carry(id)) sound?.play('click'); return; } if (!game.buyRoom(id)) sound?.play('no'); },
  bossSpot: () => world.toScreen(world.queenAt.x, world.queenAt.y + 2.3),
  end() { $('end').hidden = true; view.reading = false; $('farm').focus(); sound?.play('click'); },
  fly() {
    if (!game.canFly || view.trip) { sound?.play('no'); return; }
    if (!ui.sure) { ui.sure = true; sound?.play('click'); setTimeout(() => { ui.sure = false; }, 4000); return; }
    ui.sure = false; if (view.paused) does.pause(); view.arming = false; view.trip = true; const el = $('trip');
    el.querySelector('p').textContent = GARDENS[game.s.garden + 1].ending ? 'The Sunroom takes root' : `Flying to the ${GARDENS[game.s.garden + 1].name}`; el.hidden = false;
    setTimeout(() => { game.fly(); ui.open('shop'); save(); }, 1500);
    setTimeout(() => { el.hidden = true; view.trip = false; ui.tell(game.place.hello, game.s.garden === 3 ? 'pip-scared' : 'pip-laugh', 14); if (game.place.ending) theEnd(); }, 4200);
  },
  power(n) {
    if (view.paused || view.trip || view.reading) return;
    const id = game.s.slots[n];
    if (id) { if (!game.usePower(id)) sound?.play('no'); return; }
    if (n || game.s.pollinate > 0) { sound?.play('no'); return; }
    view.arming = !view.arming; sound?.play('click');
  },
  job() { const j = JOBS[(JOBS.indexOf(game.s.gardener.job) + 1) % JOBS.length]; game.setJob(j); sound?.play('click'); ui.tell({ water: 'The Gardener will water thirsty plants.', plant: 'The Gardener will plant your chosen seed. It still costs coins; if you run short, they plant the free ones.', harvest: 'The Gardener will pick full blooms and clear wilted ones. You still do the selling.' }[j], 'pip-happy', 6); },
  click() { sound?.play('click'); },
  layout: () => resize(),
};

function pointer(canvas) {
  let only = null, down = false, lastPlot = -1, from = null;
  const drag = i => {
    if (i === lastPlot || i < 0) return;
    lastPlot = i;
    if (only === null) only = usePlot(i); else if (only !== 'done') usePlot(i, only);
  };
  const plot = e => world.plotAt(e.clientX, e.clientY);
  canvas.addEventListener('pointerdown', e => {
    if (!playing) return; ui.settings(false); if (world.hitsVisitor(game.s.visitor, e.clientX, e.clientY) && catchIt()) return; if (!view.paused && !view.reading && world.hitsBoss(game, e.clientX, e.clientY) && game.poke()) return;
    view.keyboard = false; view.hover = lastPlot = plot(e); down = true; from = [e.clientX, e.clientY]; only = usePlot(view.hover); try { canvas.setPointerCapture(e.pointerId); } catch { /* the pointer is already gone */ }
  });
  canvas.addEventListener('pointermove', e => {
    canvas.classList.toggle('golden', world.hitsVisitor(game.s.visitor, e.clientX, e.clientY) || world.hitsBoss(game, e.clientX, e.clientY));
    const i = plot(e); view.hover = i; view.keyboard = false;
    if (!down) return;
    // A fast drag jumps between points, so walk the line between them and miss nothing.
    const dx = e.clientX - from[0], dy = e.clientY - from[1], n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 12));
    for (let k = 1; k <= n; k++) drag(world.plotAt(from[0] + dx * k / n, from[1] + dy * k / n));
    from = [e.clientX, e.clientY];
  });
  const up = e => { down = false; only = null; if (e.pointerType === 'touch') view.hover = -1; };
  addEventListener('pointerup', up); addEventListener('pointercancel', up); canvas.addEventListener('pointerleave', () => { if (!down) view.hover = -1; });
}
function keys() {
  const move = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
  addEventListener('keydown', e => {
    if (!playing || e.ctrlKey || e.metaKey || e.altKey || /INPUT/.test(e.target.tagName)) return;
    if (view.reading) { if (e.key === 'Escape') { does.how(false); does.end(); } return; }
    const onButton = e.target.tagName === 'BUTTON', k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (move[k]) {
      const at = view.hover < 0 ? 12 : view.hover, r = Math.floor(at / SIZE) + (view.hover < 0 ? 0 : move[k][0]), c = at % SIZE + (view.hover < 0 ? 0 : move[k][1]);
      if (r >= 0 && r < SIZE && c >= 0 && c < SIZE) view.hover = r * SIZE + c; view.keyboard = true; $('farm').focus(); e.preventDefault(); return;
    }
    if ((k === 'Enter' || k === ' ') && !onButton) { if (view.hover >= 0) usePlot(view.hover); e.preventDefault(); return; }
    const seed = { q: 0, w: 1, e: 2, r: 3, t: 4 }[k];
    if (seed !== undefined) { const f = [...game.place.seeds, game.counter][seed]; if (game.seeds.includes(f)) does.seed(f); return; }
    ({ 1: () => does.power(0), 2: () => does.power(1), 3: () => does.power(2), s: () => does.sell(), j: does.job, x: () => catchIt() || game.poke(), b: () => { ui.open(ui.tab === 'shop' ? 'basket' : 'shop'); does.click(); }, Escape: () => { if (view.arming || !$('settings').hidden) { view.arming = false; ui.settings(false); } else does.pause(); } })[k]?.();
  });
}

// ---- time, saving, start ----
function save() {
  saveIn = 5; if (!owner || !playing) return;
  if (!store.set(slot, JSON.stringify({ ...game.s, savedAt: Date.now() })) && !saveWarned) { saveWarned = true; ui.tell('I can\'t save in this browser window. Closing it will lose the farm.', 'pip-scared', 15); }
}
function resize() {
  ui.free(); world.layout(innerWidth, innerHeight, ui.free()); // the first call moves the dock, the second measures it
  document.documentElement.style.setProperty('--pip', `${Math.max(140, Math.min(230, world.toScreen(-3.75, 0).x - 44))}px`);
}
function pass(now) { // moves the farm on by the real time since the last call, whatever woke us
  const dt = Math.max(0, (now - last) / 1000); last = now;
  if (playing && owner) {
    const before = game.s.stats.lost; if (!view.paused && !view.trip && !view.reading) game.advance(dt * (view.speed ?? 1));
    if (dt > 20 && game.s.stats.lost > before) ui.tell(`While you were in another tab we lost ${game.s.stats.lost - before} plants.`, 'pip-warn', 8);
    saveIn -= dt; if (saveIn <= 0) save();
    if (sound && sound.ctx.state === 'running') { sound.schedule(sound.ctx.currentTime + (document.hidden ? 1.6 : 0.25)); listenIn -= dt; if (listenIn <= 0) { if (!view.paused) sound.follow(game); listenIn = 0.1; } }
  }
  return Math.min(dt, 0.1);
}
function frame(now) { const dt = pass(performance.now()); world.update(game, view.paused ? 0 : dt, view); ui.update(game, dt, view); requestAnimationFrame(frame); }

function startSound() {
  try { const Ctx = window.AudioContext || window.webkitAudioContext; sound = new Sound(new Ctx({ latencyHint: 'interactive' })); sound.setVolume('music', prefs.music); sound.setVolume('effects', prefs.effects); } catch (err) { console.warn('Sound is not available', err); sound = null; }
  const wake = () => { if (sound && sound.ctx.state !== 'running') sound.ctx.resume().catch(() => {}); };
  wake(); for (const e of ['pointerdown', 'keydown', 'visibilitychange']) document.addEventListener(e, wake);
}
/** Only one tab may run a farm, or two tabs would overwrite each other's save. */
function takeFarm(steal = false) {
  if (!navigator.locks) { owner = true; return Promise.resolve(true); }
  return new Promise(done => {
    navigator.locks.request('bloomy', steal ? { steal: true } : { ifAvailable: true }, lock => { owner = !!lock; done(owner); return lock ? new Promise(() => {}) : undefined; })
      .catch(() => { save(); owner = false; playing = false; cover('Your farm was opened in another tab.', 'Play here', true); });
  });
}
function cover(text, button, steal) { document.body.classList.add('waiting'); $('start').hidden = false; $('start-text').textContent = text; $('play').textContent = button; $('play').disabled = false; $('play').onclick = () => begin(steal); $('play').focus(); }
async function begin(steal) {
  if (!sound) startSound();
  if (!await takeFarm(steal)) { cover('Your farm is already open in another tab.', 'Play here', true); return; }
  const text = store.get(SAVE), saved = readSave(text);
  if (text && !saved) store.set(`${SAVE}.broken`, text); // keep a copy rather than overwrite it
  game = new Game(saved ?? newState((Math.random() * 2 ** 32) >>> 0), heard);
  if (saved?.savedAt) { const away = (Date.now() - saved.savedAt) / 1000; if (away > 5 && game.offline(away) && away > 60) ui.tell('Welcome back! The flowers kept growing, slowly.', 'pip-laugh'); }
  if (game.s.warden?.phase === 'waking' && !prefs.beaten.includes(game.place.warden)) does.how(true);
  if (game.s.warden?.phase === 'waking') ui.tell(...(say[`warden-wake/${game.place.warden}`] ?? say[game.place.warden === 'widow' ? 'scared' : 'warden-wake']));
  playing = true; last = performance.now(); document.body.classList.remove('waiting'); $('start').hidden = true; $('farm').focus(); resize(); sound?.play('buy'); save();
}

// ---- keeping a farm as a file ----
function files() {
  const first = $('file-note').textContent, say = (text, ask = false) => { $('file-note').textContent = text; $('replace').hidden = !ask; };
  let waiting = null;
  $('export').onclick = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify({ ...game.s, savedAt: Date.now() })], { type: 'application/json' })), a = document.createElement('a'), d = new Date();
    a.href = url; a.download = `bloomy-farm-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 10000);
    waiting = null; say('Saved. Look in your downloads.');
  };
  $('import').onclick = () => { $('file').value = ''; $('file').click(); };
  $('file').onchange = async () => {
    const f = $('file').files[0]; if (!f) return;
    waiting = f.size < 1e6 ? readSave(await f.text().catch(() => '')) : null;
    if (!waiting) say('That file is not a Bloomy farm. Yours has not changed.');
    else say(`This farm is in the ${GARDENS[waiting.garden].name} with ${waiting.owned.length} of 20 upgrades and ${Math.floor(waiting.coins).toLocaleString('en-US')} coins. It will replace the one you are playing.`, true);
  };
  $('replace').onclick = () => {
    if (!waiting) return;
    store.set(`${SAVE}.before-load`, JSON.stringify(game.s)); // one step back, in case it was a mistake
    game = new Game(waiting, heard); waiting = null; view.arming = false; save(); say(first); ui.settings(false); ui.tell('Your farm is loaded. Welcome back!', 'pip-laugh'); sound?.play('buy');
  };
}

async function boot() {
  document.body.classList.add('waiting');
  let art;
  try { art = await loadArt(); world = new World($('farm'), art); } catch (err) { console.error(err); $('start-text').textContent = 'The farm could not be drawn. Bloomy needs WebGL; try another browser or update this one.'; $('play').textContent = 'Try again'; $('play').disabled = false; $('play').onclick = () => location.reload(); return; }
  world.calmMotion = prefs.calm; game = new Game(readSave(store.get(SAVE)) ?? newState(), heard); ui = new UI(art, does);
  for (const [id, bus] of [['music', 'music'], ['effects', 'effects']]) { $(id).value = prefs[bus]; $(id).oninput = () => { prefs[bus] = +$(id).value; sound?.setVolume(bus, prefs[bus]); store.set(PREFS, JSON.stringify(prefs)); }; }
  $('calm').checked = prefs.calm; $('calm').onchange = () => { world.calmMotion = prefs.calm = $('calm').checked; store.set(PREFS, JSON.stringify(prefs)); };
  let sure = 0; $('restart').onclick = () => { if (Date.now() - sure > 4000) { sure = Date.now(); $('restart').textContent = 'Press again to lose this farm'; setTimeout(() => { $('restart').textContent = 'Start a new farm'; }, 4000); return; } game = new Game(newState((Math.random() * 2 ** 32) >>> 0), heard); view.arming = false; sure = 0; ui.settings(false); save(); };
  files(); pointer($('farm')); keys(); resize(); addEventListener('resize', resize); new ResizeObserver(() => resize()).observe($('dock'));
  addEventListener('pagehide', save); document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
  setInterval(() => { if (document.hidden) pass(performance.now()); }, 500);
  cover('Grow, guard and sell flowers. How far can you fly?', store.get(SAVE) ? 'Continue' : 'Play', false);
  requestAnimationFrame(frame);
  if (import.meta.env.DEV) import('./testing.js').then(m => m.addTesting({
    get game() { return game; }, view, ui, isPlaying: () => playing, listen(f) { watch = f; },
    /** Swaps in a test farm. The real farm is saved first and never written to until `home`. */
    play(state) { if (slot === SAVE) save(); slot = `${SAVE}.test`; if (view.paused) does.pause(); view.arming = false; game = new Game(state, heard); ui.open('shop'); save(); },
    home() { slot = SAVE; view.speed = 1; view.arming = false; game = new Game(readSave(store.get(SAVE)) ?? newState((Math.random() * 2 ** 32) >>> 0), heard); ui.open('shop'); save(); },
  }));
  if (import.meta.env.DEV) window.bloomy = { get game() { return game; }, get world() { return world; }, get sound() { return sound; }, view, ui, Sound, Game, newState };
}
boot();
