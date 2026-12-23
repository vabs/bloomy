// Everything around the farm: coin jar, shop, basket, seeds, tools, Pip's tips. Reads the game, never changes it.
import { Jar } from './jar.js';
import { BOSSES } from './bosses.js';
import { FLOWERS, GARDENS, SUNROOM, POWERS, BLOOM, POLLINATE_COOLDOWN, QUALITY } from './config.js';

const $ = id => document.getElementById(id);
const whole = n => Math.floor(n + 1e-6).toLocaleString('en-US');
/** Long prices get short: 15,973,994 becomes 16.0M. */
const short = n => (n < 1e6 ? whole(n) : n < 1e9 ? `${(n / 1e6).toFixed(n < 1e7 ? 2 : 1)}M` : n < 1e12 ? `${(n / 1e9).toFixed(2)}B` : `${(n / 1e12).toFixed(2)}T`);
const GROUP = { soil: 'Soil', harvest: 'Harvest', coins: 'Coins' };
const WARDEN = { queen: 'Locust Queen', widow: 'Frost Widow', mire: 'Mire King', fox: 'Ember Fox', king: 'Storm King' }, HE = { mire: 1, fox: 1, king: 1 }, PIPS = 12;
const HOWTO = {
  queen: { title: 'How to calm the Locust Queen', foot: 'See-through plants show you where to plant. Just press them.', steps: [
    ['daisy-bloom', 'Plant one daisy. She always lands on daisies.'], ['pitcher-bloom', 'Put pitcher plants all around it. They bloom in 6 seconds.'], ['queen-eat', 'When she lands, press the blooming pitcher plants beside her. 12 bites calm her.']] },
  widow: { title: 'How to calm the Frost Widow', foot: 'See-through plants show you where to plant. Just press them.', steps: [
    ['firelily-bloom', 'Plant fire lilies across the field. She cannot freeze them.'], ['iceblock', 'She freezes the marked plots. Let a few freeze around a lily.'], ['flare', 'Press the blooming lily. It melts all the ice around it. Melt 30 plots to calm her.']] },
  mire: { title: 'How to calm the Mire King', foot: 'See-through plants show you where to plant. Just press them.', steps: [
    ['lotus-bloom', 'Plant lotuses on the flooded rows. They only grow in water.'], ['floodwave', 'Press a blooming lotus. It drinks a whole row of water.'], ['mire-hurt', 'With no water left he is stranded. Press him, quickly!']] },
  fox: { title: 'How to calm the Ember Fox', foot: 'See-through plants show you where to plant. Just press them.', steps: [
    ['waterbell-bloom', 'Plant water bells across the field. They bloom in 5 seconds.'], ['fox-crouch', 'He crouches, and his path glows orange.'], ['fox-hurt', 'Press a water bell beside the path before he runs. Every wet plot soaks him.']] },
  king: { title: 'How to calm the Storm King', foot: 'See-through plants show you where to plant. Just press them.', steps: [
    ['king-rage', 'He marks the plots he is about to strike.'], ['mirror-bloom', 'Plant mirror sunflowers on the marked plots, fast. They bloom in under 4 seconds.'], ['king-hurt', 'The mirrors throw his lightning back at him.']] },
};
/** Banner lines for the last three bosses. */
const FIGHT = {
  mire: w => (w.mode === 'stranded' ? 'He is stranded. Press him!' : 'Press blooming lotuses to drink the water'),
  fox: w => (w.mode === 'aim' ? 'Splash the orange path before he runs!' : 'Get water bells growing'),
  king: w => (w.mode === 'mark' ? 'Plant mirrors on the marked plots, quickly!' : 'He is gathering lightning'),
};
const POSE = { mire: 'mire-croak', fox: 'fox-crouch', king: 'king-rage' };
const JOB_NAME = { water: 'Watering', plant: 'Planting', harvest: 'Harvesting' };
const set = (el, key, v) => { if (el[key] !== v) el[key] = v; };

const st_ = (s, k) => s.stats[k] ?? 0;

export class UI {
  constructor(art, on) {
    this.art = art; this.on = on; this.tab = 'shop'; this.say = null; this.sayFor = 0; this.basketKey = '';
    this.jar = new Jar($('jar-art')); this.money = 0; this.icon($('job').querySelector('.icon'), 'gardener', 52); this.icon($('power').querySelector('.icon'), 'power-pollinate', 54);
    this.garden = 0;
    $('hits').innerHTML = '<i></i>'.repeat(PIPS);
    $('seeds').innerHTML = Object.entries(FLOWERS).map(([f, d]) => `<button role="radio" data-seed="${f}"><i class="icon"></i><span></span></button>`).join('');
    for (const f in FLOWERS) this.icon(document.querySelector(`[data-seed=${f}] .icon`), FLOWERS[f].counter ? `${f}-bag` : `seed-${f}`, 38);
    $('room').innerHTML = `<button id="fly"></button><div class="view">${'<i class="icon"></i>'.repeat(5)}</div><p class="lead"></p>${[...SUNROOM].sort((a, b) => b.garden - a.garden).map(u => `<button class="item" data-room="${u.id}"><i class="icon"></i><span><b>${u.name}</b><small>${u.text}</small></span><span class="cost"><i class="icon" data-coin="20"></i><span></span></span></button>`).join('')}`;
    for (const u of SUNROOM) this.icon(this.roomItem(u.id).querySelector('.icon'), u.icon, 44);
    [['queen', 34, 78], ['widow', 74, 66], ['mire', 54, 70], ['fox', 15, 62], ['king', 91, 60]].forEach(([who, x, size], n) => { const el = $('room').querySelectorAll('.view .icon')[n]; this.icon(el, `${who}-calm`, size); el.style.left = `${x}%`; });
    this.icon($('end-cup'), 'trophy', 120);
    for (const c of document.querySelectorAll('[data-coin]')) this.icon(c, 'coin', +c.dataset.coin);
    document.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
      if (d.buy) on.buy(d.buy); else if (d.seed) on.seed(d.seed); else if (d.line) on.sell(d.line); else if (d.room) on.room(d.room); else if (b.id === 'fly') on.fly();
      else if (b.id === 'sell') on.sell(); else if (b.id === 'power') on.power(0); else if (b.id === 'power2') on.power(1); else if (b.id === 'power3') on.power(2); else if (b.id === 'end-go') on.end();
      else if (['tab-shop', 'tab-basket', 'tab-room'].includes(b.id)) { this.open(b.id.slice(4)); on.click(); }
      else if (b.id === 'fold') this.fold(); else if (b.id === 'job') on.job(); else if (b.id === 'pause') on.pause(); else if (b.id === 'how') on.how(true); else if (b.id === 'howto-go') on.how(false); else if (b.id === 'gear') { this.settings(); on.click(); }
    });
  }
  /** Redraws the shop and seed prices for the garden being played. */
  enter(game) {
    this.garden = game.s.garden; this.shop = game.shop;
    $('shop').innerHTML = game.shop.map(u => `<button class="item" data-buy="${u.id}"><i class="icon"></i><span><b>${u.name} <em class="${u.group}">${GROUP[u.group]}</em></b><small>${u.text}</small></span><span class="cost"><i class="icon" data-coin="20"></i>${short(u.price)}</span></button>`).join('') + '<p class="empty" hidden></p><div class="stats" hidden></div>';
    for (const u of game.shop) this.icon(this.item(u.id).querySelector('.icon'), u.seed ? `seed-${u.seed}` : `shop-${u.id}`, 44);
    for (const c of $('shop').querySelectorAll('[data-coin]')) this.icon(c, 'coin', 20);
    for (const b of $('seeds').children) { const f = b.dataset.seed, d = FLOWERS[f], c = game.cost(f); b.title = `${d.name}: grows in ${d.grow} s. ${d.note}`; b.setAttribute('aria-label', `${d.name} seed, ${c ? `${c} coins` : 'free'}`); b.querySelector('span').textContent = c ? short(c) : 'Free'; }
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
    if (game.fighting && !view.reading && game.s.warden.hits < game.wardenRules.hits / 2) game.s.plots.forEach((_, i) => { const n = game.boss?.can(game, i) ? game.boss.worth?.(game, i) ?? 1 : game.canSnap(i) ? 1 : game.canFlare(i) ? game.iceBeside(i) : 0; if (n > most) { most = n; best = i; } });
    const boss = game.fighting && !view.reading && game.s.warden.mode === 'stranded'; set($('hint'), 'hidden', best < 0 && !boss); if (best < 0 && !boss) return;
    const at = boss ? this.on.bossSpot() : this.on.spot(best); $('hint').style.left = `${at.x}px`; $('hint').style.top = `${at.y}px`;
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
    const { s } = game, { coins } = game.quote(), full = s.coins >= game.jar - 0.5 && !game.place.ending;
    if (this.garden !== s.garden || this.shop !== game.shop && this.shop[0].price !== game.shop[0].price) this.enter(game);
    set($('level'), 'textContent', game.place.ending ? game.place.name : `Level ${s.garden}: ${game.place.name}`);
    this.money += (s.coins - this.money) * Math.min(1, dt * 7); if (Math.abs(s.coins - this.money) < 0.6) this.money = s.coins; // counts up as coins land
    set($('coins'), 'textContent', short(this.money)); $('jar').classList.toggle('full', full);
    if (this.jar.update(game.place.ending ? 1 : s.coins / game.jar, dt)) this.bump();
    set($('jar-note'), 'textContent', s.coins > game.jar + 1 ? 'Golden sun! Buy anything' : full ? 'Jar full: spend some coins' : game.place.ending ? 'coins' : `coins of ${short(game.jar)}`);

    for (const u of game.shop) {
      const el = this.item(u.id), state = game.canBuy(u.id); if (el.dataset.state === state) continue;
      el.dataset.state = state; el.className = `item ${state}`; el.setAttribute('aria-disabled', state !== 'yes');
      el.querySelector('small').textContent = state === 'locked' ? `Needs ${game.shop.find(x => x.id === u.needs).name.toLowerCase()} first` : u.text;
    }
    set($('shop-count'), 'textContent', `${s.owned.length}/20`);
    const done = $('shop').querySelector('.empty'); done.hidden = s.owned.length < game.shop.length; if (game.place.ending) { done.hidden = true; const st = $('shop').querySelector('.stats'); st.hidden = false; const rows = [['Flowers harvested', whole(st_(s, 'harvested'))], ['Golden blooms', whole(st_(s, 'golden'))], ['Coins earned', short(st_(s, 'earned'))], ['Golden visitors caught', whole(st_(s, 'caught'))], ['Plants saved', whole(st_(s, 'saved'))], ['Hours in the gardens', (s.time / 3600).toFixed(1)]], text = rows.map(([a, b]) => `<span>${a}</span><b>${b}</b>`).join(''); if (st.dataset.key !== text) { st.dataset.key = text; st.innerHTML = text; } }
    set($('shop-count'), 'hidden', !!game.place.ending); set(done, 'textContent', game.calmed ? 'Everything here is bought. The Sunroom is open!' : game.place.warden ? `Everything here is bought. Calm the ${WARDEN[game.place.warden]} to open the Sunroom.` : 'Everything here is bought. The next garden is still being built.');
    this.drawRoom(game);

    const lines = Object.entries(s.basket), count = lines.reduce((n, [, k]) => n + k, 0), sell = $('sell');
    set($('basket-count'), 'textContent', count || ''); set(sell, 'disabled', !count); set(sell.querySelector('small'), 'textContent', count ? `${count} for ${short(Math.max(coins, 1))}` : 'Empty');
    if (this.tab === 'basket') this.drawBasket(game, lines);

    for (const b of $('seeds').children) { const f = b.dataset.seed, have = game.seeds.includes(f); set(b, 'hidden', !have); b.setAttribute('aria-checked', s.seed === f); b.classList.toggle('poor', !game.canPlant(f)); }
    ['power', 'power2', 'power3'].forEach((name, n) => {
      const el = $(name), id = s.slots[n] ?? (n ? null : 'pollinate'); set(el, 'hidden', !id); if (!id) return;
      const wait = id === 'pollinate' ? s.pollinate : game.wait(id), info = SUNROOM.find(u => u.id === id), called = info?.name ?? 'Quick Pollinate', left = Math.ceil(wait);
      this.icon(el.querySelector('.icon'), info?.icon ?? 'power-pollinate', 54); el.classList.toggle('armed', (id === 'pollinate' && view.arming) || (id === 'bees' && s.swarm > 0) || (id === 'dome' && s.dome > 0));
      el.querySelector('.wipe').style.height = `${100 * wait / POLLINATE_COOLDOWN}%`; set(el.querySelector('b'), 'textContent', left || ''); set(el, 'title', `${called} (${n + 1})`); el.setAttribute('aria-label', left ? `${called}, ready in ${left} seconds` : `${called}, ready`);
    });
    set($('job').querySelector('b'), 'textContent', JOB_NAME[s.gardener.job]);
    this.drawBanner(game); this.drawHint(game, view); set($('how'), 'hidden', !game.fighting);

    this.sayFor -= dt; const line = view.paused ? { text: 'Paused. Read as long as you like. You can still buy and sell.', face: 'pip-sleep' } : this.sayFor > 0 ? this.say : this.tip(game, view);
    set($('pip'), 'hidden', !line); if (line) { set($('pip-text'), 'textContent', line.text); this.icon($('pip-face'), line.face, 50); }
  }

  drawRoom(game) {
    const { s } = game, open = game.calmed || s.room.length > 0; if (!open && this.tab === 'room') this.open('shop'); set($('tab-room'), 'hidden', !open); if (!open) return;
    const asleep = s.garden - 1 + (game.calmed ? 1 : 0); $('room').querySelectorAll('.view .icon').forEach((el, n) => { el.hidden = n >= asleep; });
    for (const u of SUNROOM) {
      const el = this.roomItem(u.id), hide = u.garden > s.garden; set(el, 'hidden', hide); if (hide) continue;
      const state = game.canRoom(u.id), mine = state === 'owned', power = mine && POWERS.includes(u.id), carried = s.slots.includes(u.id);
      el.className = `item ${mine ? 'kept' : state}${power ? ' power' : ''}${carried ? ' carried' : ''}`; el.setAttribute('aria-disabled', state !== 'yes' && !(power && !carried));
      set(el.querySelector('.cost span'), 'textContent', power ? (carried ? 'Carried' : 'Carry') : mine ? 'Yours' : short(game.roomPrice(u.id))); set(el.querySelector('.cost .icon'), 'hidden', mine);
    }
    const fly = $('fly'), next = GARDENS[s.garden + 1], key = SUNROOM.find(u => u.id === game.place.power), left = SUNROOM.length - s.room.length; set(fly, 'disabled', !game.canFly); set(fly, 'hidden', !next);
    if (next) set(fly, 'textContent', !game.calmed ? `Calm the ${WARDEN[game.place.warden]} to fly on` : this.sure ? (next.ending ? 'Plant it here, for good?' : `Leave with ${short(Math.min(s.coins, game.jar))} coins?`) : game.canFly ? (next.ending ? 'Plant the Sunroom' : `Fly to the ${next.name}`) : !s.room.includes(key.id) ? `Buy ${key.name} to fly ${next.ending ? 'home' : `to the ${next.name}`}` : `Own all 24 upgrades to finish (${left} left)`);
    set($('room').querySelector('.lead'), 'textContent', `What you buy here is yours for the whole game. ${s.room.filter(id => POWERS.includes(id)).length > 2 ? `You can carry ${s.room.includes('slot') ? 'three' : 'two'} powers: press one to swap it in. ` : ''}${next && !next.ending ? 'When you fly on, you keep the coins in your jar. The shop and the farm start fresh.' : ''}`);
  }

  drawBasket(game, lines) {
    const key = JSON.stringify([lines, Object.values(game.s.demand).map(d => Math.round(d.level * 100)), game.s.owned.length]);
    if (key === this.basketKey) return; this.basketKey = key;
    $('basket').innerHTML = (lines.length ? lines.map(([k, n]) => {
      const [f, q] = k.split(':');
      return `<button class="item yes" data-line="${k}"><i class="icon" data-of="${q === 'golden' ? 'golden' : `${f}-${q}`}"></i><span><b>${FLOWERS[f].name} x${n}</b><small>${q === 'bloom' ? 'Full bloom' : q === 'golden' ? `Golden, ${game.s.room.includes('royal') ? 20 : 10} times the price` : `${q[0].toUpperCase()}${q.slice(1)}, ${QUALITY[q] * 100}% price`}</small></span><span class="cost">Sell ${short(Math.max(1, game.quote(k).coins))}</span></button>`;
    }).join('') : '<p class="empty">Harvest flowers and they land here.</p>')
      + game.seeds.map(f => { const d = Math.round(game.s.demand[f].level * 100); return `<small style="padding:4px 8px">${FLOWERS[f].name}: ${game.unitPrice(f) < 1000 ? game.unitPrice(f).toFixed(1) : short(game.unitPrice(f))} coins each${d < 100 ? `, demand ${d}%` : ''}</small>`; }).join('');
    for (const i of $('basket').querySelectorAll('[data-of]')) this.icon(i, i.dataset.of, 44);
  }

  drawBanner(game) {
    const w = game.s.warden, queen = w && w.phase !== 'calm' && !(w.phase === 'away' && game.s.event), e = game.s.event, el = $('banner'); set(el, 'hidden', !e && !queen); set($('hits'), 'hidden', !queen || w.phase !== 'fight'); if (!e && !queen) return;
    if (queen && BOSSES[game.place.warden]) {
      const who = game.place.warden, left = Math.max(0, Math.ceil(w.t)), name = WARDEN[who], [title, text] = w.phase === 'waking' ? [`${name} in ${left} s`, 'Press the see-through plants to get ready'] : w.phase === 'away' ? [`He returns in ${left} s`, 'He is a little calmer each time'] : [`${name}, ${left} s left`, FIGHT[who](w)];
      this.icon($('banner-icon'), POSE[who], 52); set($('banner-title'), 'textContent', title); set($('banner-text'), 'textContent', text); set(el, 'className', who);
      [...$('hits').children].forEach((h, k) => h.classList.toggle('on', k < Math.floor(w.hits / game.wardenRules.hits * PIPS + 1e-6))); return;
    }
    if (queen) {
      const s = Math.max(0, Math.ceil(w.t)), ice = game.place.warden === 'widow', name = WARDEN[game.place.warden], [title, text] = ice ? (w.phase === 'waking' ? [`${name} in ${s} s`, 'Spread fire lilies around the field'] : w.phase === 'away' ? [`She returns in ${s} s`, 'She is a little calmer each time'] : [`${name}, ${s} s left`, game.s.plots.some((p, i) => game.canFlare(i)) ? 'Press a blooming fire lily beside the ice!' : w.mode === 'mark' ? 'The marked plots are about to freeze' : 'Plant fire lilies. Ice cannot touch them']) : w.phase === 'waking' ? [`Locust Queen in ${s} s`, 'Plant one daisy. Put pitcher plants around it'] : w.phase === 'away' ? [`She returns in ${s} s`, 'She is a little calmer each time']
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
      lava: ['plot-lava', warn ? `Lava in ${t} s` : 'Lava!', warn ? 'It will run down the marked column' : 'Press the lava to turn it to stone'],
      ash: ['ashcloud', warn ? `Ash in ${t} s` : 'Ash!', warn ? 'Young plants are about to be buried' : 'Press or drag to brush the ash off'],
      gale: ['gust', warn ? `Gale in ${t} s` : `Gust in ${t} s`, warn ? 'Three gusts are coming, one row each' : e.tied ? 'That row is tied down' : 'Press the windy row to tie it down'],
      clouds: ['popcloud', warn ? `Clouds in ${t} s` : 'Grumpy clouds!', warn ? 'They love to sit on flowers' : 'Press the clouds to pop them'],
      rain: ['raincloud', 'Gentle rain', 'Every plant is watered'], bees: ['pip-happy', 'Bee visit', 'Plants grow faster'],
    }[e.kind];
    this.icon($('banner-icon'), icon, 44); set($('banner-title'), 'textContent', title); set($('banner-text'), 'textContent', text); set(el, 'className', e.kind);
  }

  /** The standing tip for where a new player is right now. */
  tip(game, view) {
    const { s } = game, st = s.stats, plants = s.plots.filter(p => p.plant).map(p => p.plant);
    const line = (text, face = 'pip-happy') => ({ text, face });
    if (view.arming) return line('Pick a plant and it will bloom at once.');
    if (game.fighting && game.boss) return line({ mire: 'Lotuses drink the water. When it\'s all gone he can\'t move, so press HIM!', fox: 'Wet paws, sad fox. Splash his path before he runs!', king: 'Mirrors on the marked plots! Quick, quick, quick!' }[game.place.warden], 'pip-scared');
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
