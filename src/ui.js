// Everything around the farm: coin jar, shop, basket, seeds, tools, Pip's tips. Reads the game, never changes it.
import { Jar } from './jar.js';
import { FLOWERS, GARDENS, SUNROOM, RAIN_CALL, BLOOM, POLLINATE_COOLDOWN, QUALITY } from './config.js';

const $ = id => document.getElementById(id);
const whole = n => Math.floor(n + 1e-6).toLocaleString('en-US');
const GROUP = { soil: 'Soil', harvest: 'Harvest', coins: 'Coins' };
const WARDEN = { queen: 'Locust Queen', widow: 'Frost Widow' }, PIPS = 12;
const HOWTO = {
  queen: { title: 'How to calm the Locust Queen', foot: 'See-through plants show you where to plant. Just press them.', steps: [
    ['daisy-bloom', 'Plant one daisy. She always lands on daisies.'], ['pitcher-bloom', 'Put pitcher plants all around it. They bloom in 6 seconds.'], ['queen-eat', 'When she lands, press the blooming pitcher plants beside her. 12 bites calm her.']] },
  widow: { title: 'How to calm the Frost Widow', foot: 'See-through plants show you where to plant. Just press them.', steps: [
    ['firelily-bloom', 'Plant fire lilies across the field. She cannot freeze them.'], ['iceblock', 'She freezes the marked plots. Let a few freeze around a lily.'], ['flare', 'Press the blooming lily. It melts all the ice around it. Melt 30 plots to calm her.']] },
};
const JOB_NAME = { water: 'Watering', plant: 'Planting', harvest: 'Harvesting' };
const set = (el, key, v) => { if (el[key] !== v) el[key] = v; };

export class UI {
  constructor(art, on) {
    this.art = art; this.on = on; this.tab = 'shop'; this.say = null; this.sayFor = 0; this.basketKey = '';
    this.jar = new Jar($('jar-art')); this.money = 0; this.icon($('job').querySelector('.icon'), 'gardener', 52); this.icon($('power').querySelector('.icon'), 'power-pollinate', 54);
    this.garden = 0;
    $('hits').innerHTML = '<i></i>'.repeat(PIPS);
    $('seeds').innerHTML = Object.entries(FLOWERS).map(([f, d]) => `<button role="radio" data-seed="${f}"><i class="icon"></i><span></span></button>`).join('');
    for (const f in FLOWERS) this.icon(document.querySelector(`[data-seed=${f}] .icon`), FLOWERS[f].counter ? `${f}-bag` : `seed-${f}`, 38);
    $('room').innerHTML = `<button id="fly"></button><div class="view"><i class="icon"></i><i class="icon"></i></div><p class="lead"></p>${[...SUNROOM].sort((a, b) => b.garden - a.garden).map(u => `<button class="item" data-room="${u.id}"><i class="icon"></i><span><b>${u.name}</b><small>${u.text}</small></span><span class="cost"><i class="icon" data-coin="20"></i><span></span></span></button>`).join('')}`;
    for (const u of SUNROOM) this.icon(this.roomItem(u.id).querySelector('.icon'), u.icon, 44);
    const [one, two] = $('room').querySelectorAll('.view .icon'); this.icon(one, 'queen-calm', 84); this.icon(two, 'widow-calm', 74); this.icon($('power2').querySelector('.icon'), 'power-rain', 54);
    for (const c of document.querySelectorAll('[data-coin]')) this.icon(c, 'coin', +c.dataset.coin);
    document.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
      if (d.buy) on.buy(d.buy); else if (d.seed) on.seed(d.seed); else if (d.line) on.sell(d.line); else if (d.room) on.room(d.room); else if (b.id === 'fly') on.fly();
      else if (b.id === 'sell') on.sell(); else if (b.id === 'power') on.power(); else if (b.id === 'power2') on.rain();
      else if (['tab-shop', 'tab-basket', 'tab-room'].includes(b.id)) { this.open(b.id.slice(4)); on.click(); }
      else if (b.id === 'fold') this.fold(); else if (b.id === 'job') on.job(); else if (b.id === 'pause') on.pause(); else if (b.id === 'how') on.how(true); else if (b.id === 'howto-go') on.how(false); else if (b.id === 'gear') { this.settings(); on.click(); }
    });
  }
  /** Redraws the shop and seed prices for the garden being played. */
  enter(game) {
    this.garden = game.s.garden; this.shop = game.shop;
    $('shop').innerHTML = game.shop.map(u => `<button class="item" data-buy="${u.id}"><i class="icon"></i><span><b>${u.name} <em class="${u.group}">${GROUP[u.group]}</em></b><small>${u.text}</small></span><span class="cost"><i class="icon" data-coin="20"></i>${whole(u.price)}</span></button>`).join('') + '<p class="empty" hidden></p>';
    for (const u of game.shop) this.icon(this.item(u.id).querySelector('.icon'), u.seed ? `seed-${u.seed}` : `shop-${u.id}`, 44);
    for (const c of $('shop').querySelectorAll('[data-coin]')) this.icon(c, 'coin', 20);
    for (const b of $('seeds').children) { const f = b.dataset.seed, d = FLOWERS[f], c = game.cost(f); b.title = `${d.name}: grows in ${d.grow} s. ${d.note}`; b.setAttribute('aria-label', `${d.name} seed, ${c ? `${c} coins` : 'free'}`); b.querySelector('span').textContent = c || 'Free'; }
    this.basketKey = ''; $('jar-note').title = '';
  }
  roomItem(id) { return document.querySelector(`[data-room=${id}]`); }
  item(id) { return document.querySelector(`[data-buy=${id}]`); }
  /** Shows a sprite from the atlas inside an element, fitted to `size` pixels. */
  icon(el, name, size) {
    if (el.dataset.name === name) return;
    const [x, y, w, h] = this.art.sprites[name], k = size / Math.max(w, h), [W, H] = this.art.size;
    el.dataset.name = name;
    Object.assign(el.style, { width: `${w * k}px`, height: `${h * k}px`, backgroundImage: `url(${this.art.url})`, backgroundSize: `${W * k}px ${H * k}px`, backgroundPosition: `${-x * k}px ${-y * k}px` });
  }
  open(tab) {
    this.tab = tab; $('panel').classList.remove('folded');
    for (const t of ['shop', 'basket', 'room']) { $(t).hidden = t !== tab; $(`tab-${t}`).setAttribute('aria-selected', t === tab); }
    this.on.layout();
  }
  fold() { const f = $('panel').classList.toggle('folded'); $('fold').setAttribute('aria-label', f ? 'Open panel' : 'Fold panel'); this.on.layout(); }
  /** The picture card for a boss. The game waits while it is open. */
  howto(who) {
    $('howto').hidden = !who; if (!who) return;
    const h = HOWTO[who]; $('howto-title').textContent = h.title; $('howto-foot').textContent = h.foot;
    $('howto-steps').innerHTML = h.steps.map(([, text]) => `<li><i class="icon"></i><span>${text}</span></li>`).join('');
    $('howto-steps').querySelectorAll('.icon').forEach((el, n) => this.icon(el, h.steps[n][0], 76)); $('howto-go').focus();
  }
  /** "Press!" bounces over the plant to use, until the player has clearly got it. */
  drawHint(game, view) {
    let best = -1, most = 0;
    if (game.fighting && !view.reading && game.s.warden.hits < game.wardenRules.hits / 2) game.s.plots.forEach((_, i) => { const n = game.canSnap(i) ? 1 : game.canFlare(i) ? game.iceBeside(i) : 0; if (n > most) { most = n; best = i; } });
    set($('hint'), 'hidden', best < 0); if (best < 0) return;
    const at = this.on.spot(best); $('hint').style.left = `${at.x}px`; $('hint').style.top = `${at.y}px`;
  }
  settings(show = $('settings').hidden) { $('settings').hidden = !show; $('gear').setAttribute('aria-expanded', show); }

  /** The part of the window the farm may use, in pixels. */
  free() {
    const w = innerWidth, h = innerHeight, narrow = w <= 760, root = document.documentElement.style, box = $('panel').getBoundingClientRect();
    root.setProperty('--right', narrow ? '0px' : `${Math.round(w - box.left + 4)}px`); root.setProperty('--sheet', narrow ? `${Math.round(h - box.top)}px` : '0px');
    const dock = $('dock').getBoundingClientRect(), top = narrow ? 146 : 84;
    const side = !narrow && box.left < 900 ? 150 : 0; // keeps the board clear of Pip in small windows
    return { x: side, y: top, w: narrow ? w : box.left - 4 - side, h: Math.max(160, dock.top - 6 - top) };
  }
  basketPoint() { const b = $('sell').getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + 10 }; }
  float(text, at, kind = '') {
    const b = document.createElement('b'); b.textContent = text; b.className = kind; b.style.left = `${at.x}px`; b.style.top = `${at.y}px`;
    $('floats').append(b); setTimeout(() => b.remove(), 1000); if ($('floats').children.length > 14) $('floats').firstChild.remove();
  }
  bump() { const j = $('jar').classList; if (!j.contains('bump')) { j.add('bump'); setTimeout(() => j.remove('bump'), 200); } }
  /** Coins hop from the sell button into the jar. */
  flyCoins(n, a = this.basketPoint()) {
    const box = $('jar-art').getBoundingClientRect();
    for (let k = 0; k < Math.min(30, n); k++) {
      const c = document.createElement('i'); c.className = 'icon coin-fly'; this.icon(c, 'coin', 26); c.style.left = `${a.x - 13}px`; c.style.top = `${a.y - 13}px`; document.body.append(c);
      const x = box.left + box.width / 2 - a.x + (Math.random() - 0.5) * 20, y = box.top - a.y;
      c.animate([{ transform: 'none' }, { transform: `translate(${x * 0.45}px, ${y * 0.75 - 60}px)`, offset: 0.55 }, { transform: `translate(${x}px, ${y}px)` }], { duration: 620, delay: k * 45, fill: 'backwards', easing: 'ease-in-out' }).onfinish = () => c.remove();
    }
  }
  /** A line from Pip that stays for a few seconds, over any standing tip. */
  tell(text, face = 'pip-happy', seconds = 8) { this.say = { text, face }; this.sayFor = seconds; }

  update(game, dt, view) {
    const { s } = game, { coins } = game.quote(), full = s.coins >= game.jar - 0.5;
    if (this.garden !== s.garden || this.shop !== game.shop && this.shop[0].price !== game.shop[0].price) this.enter(game);
    set($('level'), 'textContent', `Level ${s.garden}: ${game.place.name}`);
    this.money += (s.coins - this.money) * Math.min(1, dt * 7); if (Math.abs(s.coins - this.money) < 0.6) this.money = s.coins; // counts up as coins land
    set($('coins'), 'textContent', whole(this.money)); $('jar').classList.toggle('full', full);
    if (this.jar.update(s.coins / game.jar, dt)) this.bump();
    set($('jar-note'), 'textContent', s.coins > game.jar + 1 ? 'Golden sun! Buy anything' : full ? 'Jar full: spend some coins' : `coins of ${whole(game.jar)}`);

    for (const u of game.shop) {
      const el = this.item(u.id), state = game.canBuy(u.id); if (el.dataset.state === state) continue;
      el.dataset.state = state; el.className = `item ${state}`; el.setAttribute('aria-disabled', state !== 'yes');
      el.querySelector('small').textContent = state === 'locked' ? `Needs ${game.shop.find(x => x.id === u.needs).name.toLowerCase()} first` : u.text;
    }
    set($('shop-count'), 'textContent', `${s.owned.length}/20`);
    const done = $('shop').querySelector('.empty'); done.hidden = s.owned.length < game.shop.length; set(done, 'textContent', game.calmed ? 'Everything here is bought. The Sunroom is open!' : game.place.warden ? `Everything here is bought. Calm the ${WARDEN[game.place.warden]} to open the Sunroom.` : 'Everything here is bought. The next garden is still being built.');
    this.drawRoom(game);

    const lines = Object.entries(s.basket), count = lines.reduce((n, [, k]) => n + k, 0), sell = $('sell');
    set($('basket-count'), 'textContent', count || ''); set(sell, 'disabled', !count); set(sell.querySelector('small'), 'textContent', count ? `${count} for ${whole(Math.max(coins, 1))}` : 'Empty');
    if (this.tab === 'basket') this.drawBasket(game, lines);

    for (const b of $('seeds').children) { const f = b.dataset.seed, have = game.seeds.includes(f); set(b, 'hidden', !have); b.setAttribute('aria-checked', s.seed === f); b.classList.toggle('poor', !game.canPlant(f)); }
    const power = $('power'), wait = Math.ceil(s.pollinate);
    const bees = s.room.includes('bees'), called = bees ? 'Bee Swarm' : 'Quick Pollinate'; this.icon(power.querySelector('.icon'), bees ? 'power-bees' : 'power-pollinate', 54);
    power.classList.toggle('armed', view.arming || s.swarm > 0); power.querySelector('.wipe').style.height = `${100 * s.pollinate / POLLINATE_COOLDOWN}%`; set(power.querySelector('b'), 'textContent', wait || '');
    set(power, 'title', bees ? 'Bee Swarm: everything grows twice as fast for 8 s (1)' : 'Quick Pollinate: one plant blooms at once (1)'); power.setAttribute('aria-label', wait ? `${called}, ready in ${wait} seconds` : `${called}, ready`);
    const rain = $('power2'), dryFor = Math.ceil(s.rainWait); set(rain, 'hidden', !s.room.includes('rain')); rain.querySelector('.wipe').style.height = `${100 * s.rainWait / RAIN_CALL.cooldown}%`; set(rain.querySelector('b'), 'textContent', dryFor || ''); rain.setAttribute('aria-label', dryFor ? `Rain Caller, ready in ${dryFor} seconds` : 'Rain Caller, ready');
    set($('job').querySelector('b'), 'textContent', JOB_NAME[s.gardener.job]);
    this.drawBanner(game); this.drawHint(game, view); set($('how'), 'hidden', !game.fighting);

    this.sayFor -= dt; const line = view.paused ? { text: 'Paused. Read as long as you like. You can still buy and sell.', face: 'pip-sleep' } : this.sayFor > 0 ? this.say : this.tip(game, view);
    set($('pip'), 'hidden', !line); if (line) { set($('pip-text'), 'textContent', line.text); this.icon($('pip-face'), line.face, 50); }
  }

  drawRoom(game) {
    const { s } = game, open = game.calmed; if (!open && this.tab === 'room') this.open('shop'); set($('tab-room'), 'hidden', !open); if (!open) return;
    $('room').querySelectorAll('.view .icon')[1].hidden = s.garden < 2; const key = SUNROOM.find(u => u.id === game.place.power);
    for (const u of SUNROOM) {
      set(this.roomItem(u.id), 'hidden', u.garden > s.garden); if (u.garden > s.garden) continue;
      const el = this.roomItem(u.id), state = game.canRoom(u.id), text = state === 'owned' ? 'Yours' : whole(game.roomPrice(u.id));
      el.className = `item ${state === 'owned' ? 'kept' : state}`; el.setAttribute('aria-disabled', state !== 'yes'); set(el.querySelector('.cost span'), 'textContent', text); set(el.querySelector('.cost .icon'), 'hidden', state === 'owned');
    }
    const fly = $('fly'), next = GARDENS[s.garden + 1]; set(fly, 'disabled', !game.canFly);
    set(fly, 'textContent', this.sure ? `Leave with ${whole(Math.min(s.coins, game.jar))} coins?` : game.canFly ? `Fly to the ${next.name}` : next ? `Buy ${key.name} to fly to the ${next.name}` : 'The next garden is still being built');
    set($('room').querySelector('.lead'), 'textContent', `What you buy here is yours for the whole game. When you fly on, you also keep the coins in your jar. The shop and the farm start fresh.`);
  }

  drawBasket(game, lines) {
    const key = JSON.stringify([lines, Object.values(game.s.demand).map(d => Math.round(d.level * 100)), game.s.owned.length]);
    if (key === this.basketKey) return; this.basketKey = key;
    $('basket').innerHTML = (lines.length ? lines.map(([k, n]) => {
      const [f, q] = k.split(':');
      return `<button class="item yes" data-line="${k}"><i class="icon" data-of="${q === 'golden' ? 'golden' : `${f}-${q}`}"></i><span><b>${FLOWERS[f].name} x${n}</b><small>${q === 'bloom' ? 'Full bloom' : q === 'golden' ? 'Golden, 10 times the price' : `${q[0].toUpperCase()}${q.slice(1)}, ${QUALITY[q] * 100}% price`}</small></span><span class="cost">Sell ${whole(Math.max(1, game.quote(k).coins))}</span></button>`;
    }).join('') : '<p class="empty">Harvest flowers and they land here.</p>')
      + game.seeds.map(f => { const d = Math.round(game.s.demand[f].level * 100); return `<small style="padding:4px 8px">${FLOWERS[f].name}: ${game.unitPrice(f).toFixed(1)} coins each${d < 100 ? `, demand ${d}%` : ''}</small>`; }).join('');
    for (const i of $('basket').querySelectorAll('[data-of]')) this.icon(i, i.dataset.of, 44);
  }

  drawBanner(game) {
    const w = game.s.warden, queen = w && w.phase !== 'calm' && !(w.phase === 'away' && game.s.event), e = game.s.event, el = $('banner'); set(el, 'hidden', !e && !queen); set($('hits'), 'hidden', !queen || w.phase !== 'fight'); if (!e && !queen) return;
    if (queen) {
      const s = Math.max(0, Math.ceil(w.t)), ice = game.place.warden === 'widow', name = WARDEN[game.place.warden], [title, text] = ice ? (w.phase === 'waking' ? [`${name} in ${s} s`, 'Spread fire lilies around the field'] : w.phase === 'away' ? [`She returns in ${s} s`, 'Earn some coins and get ready'] : [`${name}, ${s} s left`, game.s.plots.some((p, i) => game.canFlare(i)) ? 'Press a blooming fire lily beside the ice!' : w.mode === 'mark' ? 'The marked plots are about to freeze' : 'Plant fire lilies. Ice cannot touch them']) : w.phase === 'waking' ? [`Locust Queen in ${s} s`, 'Plant one daisy. Put pitcher plants around it'] : w.phase === 'away' ? [`She returns in ${s} s`, 'Earn some coins and get ready']
        : [`Locust Queen, ${s} s left`, w.mode === 'land' ? 'Press blooming pitcher plants beside her!' : w.mode === 'mark' ? 'She is about to land on the red plot' : 'She lands on daisies. Surround one with pitchers'];
      this.icon($('banner-icon'), ice ? (w.mode === 'mark' ? 'widow-cast' : 'widow-weave') : w.phase === 'fight' && w.mode === 'land' ? 'queen-eat' : 'queen-fly', 52); set($('banner-title'), 'textContent', title); set($('banner-text'), 'textContent', text); set(el, 'className', ice ? 'frost' : 'queen');
      [...$('hits').children].forEach((h, k) => h.classList.toggle('on', k < Math.floor(w.hits / game.wardenRules.hits * PIPS + 1e-6))); return;
    }
    const t = Math.max(0, Math.ceil(e.t)), warn = e.phase === 'warn', n = e.targets.length;
    const [icon, title, text] = {
      storm: ['cloud', warn ? `Storm in ${t} s` : 'Storm!', warn ? (n ? `Press ${n === 1 ? 'the marked plant' : `the ${n} marked plants`} to protect ${n === 1 ? 'it' : 'them'}` : 'No plants in danger') : 'Lightning is striking'],
      fire: ['flame', warn ? `Fire in ${t} s` : 'Fire!', warn ? 'Press the smoking plot to stop it' : 'Press burning plots before it spreads'],
      frost: ['frostcloud', warn ? `Frost in ${t} s` : 'Frost!', warn ? (n ? `Press the marked ${n === 1 ? 'plant' : 'plants'} to keep ${n === 1 ? 'it' : 'them'} warm` : 'No plants in danger') : 'Ice is falling'],
      heat: ['heatwave', warn ? `Heat wave in ${t} s` : 'Heat wave!', warn ? 'Young plants will dry out. Get ready to water' : 'Water the dried plants before they die'],
      flood: ['floodwave', warn ? `Flood in ${t} s` : 'Flood!', warn ? 'Water will climb from the bottom row' : 'Press a flooded row to drain it'],
      frogs: ['frog', warn ? `Frogs in ${t} s` : 'Frogs!', warn ? 'They are eyeing your flowers' : 'Press the frogs before they eat'],
      rain: ['raincloud', 'Gentle rain', 'Every plant is watered'], bees: ['pip-happy', 'Bee visit', 'Plants grow faster'],
    }[e.kind];
    this.icon($('banner-icon'), icon, 44); set($('banner-title'), 'textContent', title); set($('banner-text'), 'textContent', text); set(el, 'className', e.kind);
  }

  /** The standing tip for where a new player is right now. */
  tip(game, view) {
    const { s } = game, st = s.stats, plants = s.plots.filter(p => p.plant).map(p => p.plant);
    const line = (text, face = 'pip-happy') => ({ text, face });
    if (view.arming) return line('Pick a plant and it will bloom at once.');
    if (game.fighting && game.place.warden === 'widow') return line('Fire lilies melt ice on every plot around them. Wait for a few frozen plots, then press!', 'pip-scared');
    if (game.fighting) return line(game.s.plots.some(p => p.plant?.kind === game.free) ? 'She can\'t resist that daisy! Put pitcher plants on the plots around it.' : 'Plant a daisy as bait. She always lands on daisies.', 'pip-scared');
    if (!st.planted) return line('Hi, I\'m Pip! Press an empty plot to plant a daisy. The seeds are free.');
    if (st.planted < 3 && plants.some(p => p.dry)) return line('A blue drop means thirsty. Press to water it. The Gardener helps, one plant at a time.');
    if (!st.watered && plants.some(p => p.dry)) return line('A blue drop means thirsty. Press the plant to water it.');
    if (!st.harvested && plants.some(p => p.stage === BLOOM)) return line('Full bloom! Press it to harvest before it wilts.', 'pip-laugh');
    if (st.harvested && !st.sold) return line('Lovely! Now sell your basket.', 'pip-laugh');
    if (!st.harvested) return line('Keep planting. You can drag across plots to work faster.');
    if (st.sold && s.owned.length < 2 && st.jobs < 1) return line('Tired of a chore? Press the Gardener button and they\'ll take over watering, planting or harvesting.');
    if (!s.owned.length && game.canBuy('can') === 'yes') return line('You can afford a bigger can. It\'s in the shop.');
    return null;
  }
}
