// Everything around the farm: coin jar, shop, basket, seeds, tools, Pip's tips. Reads the game, never changes it.
import { Jar } from './jar.js';
import { FLOWERS, UPGRADES, BLOOM, POLLINATE_COOLDOWN, QUALITY } from './config.js';

const $ = id => document.getElementById(id);
const whole = n => Math.floor(n + 1e-6).toLocaleString('en-US');
const GROUP = { soil: 'Soil', harvest: 'Harvest', coins: 'Coins' };
const JOB_NAME = { water: 'Watering', plant: 'Planting', harvest: 'Harvesting' };
const set = (el, key, v) => { if (el[key] !== v) el[key] = v; };

export class UI {
  constructor(art, on) {
    this.art = art; this.on = on; this.tab = 'shop'; this.say = null; this.sayFor = 0; this.basketKey = '';
    this.jar = new Jar($('jar-art')); this.money = 0; this.icon($('job').querySelector('.icon'), 'gardener', 52); this.icon($('power').querySelector('.icon'), 'power-pollinate', 54);
    $('shop').innerHTML = UPGRADES.map(u => `<button class="item" data-buy="${u.id}"><i class="icon"></i><span><b>${u.name}<em class="${u.group}">${GROUP[u.group]}</em></b><small>${u.text}</small></span><span class="cost"><i class="icon" data-coin="20"></i>${whole(u.price)}</span></button>`).join('') + '<p class="empty" hidden>Everything here is bought.</p>';
    for (const u of UPGRADES) this.icon(this.item(u.id).querySelector('.icon'), { planter: 'seed-hybrid', gloves: 'golden', cart: 'market' }[u.id] ?? `shop-${u.id}`, 44);
    $('seeds').innerHTML = Object.entries(FLOWERS).map(([f, d]) => `<button role="radio" data-seed="${f}" title="${d.name}: grows in ${d.grow} s. ${d.note}" aria-label="${d.name} seed, ${d.cost ? d.cost + ' coins' : 'free'}"><i class="icon"></i><span>${d.cost || 'Free'}</span></button>`).join('');
    for (const f in FLOWERS) this.icon(document.querySelector(`[data-seed=${f}] .icon`), `seed-${f}`, 38);
    for (const c of document.querySelectorAll('[data-coin]')) this.icon(c, 'coin', +c.dataset.coin);
    document.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
      if (d.buy) on.buy(d.buy); else if (d.seed) on.seed(d.seed); else if (d.line) on.sell(d.line);
      else if (b.id === 'sell') on.sell(); else if (b.id === 'power') on.power();
      else if (b.id === 'tab-shop' || b.id === 'tab-basket') { this.open(b.id.slice(4)); on.click(); }
      else if (b.id === 'fold') this.fold(); else if (b.id === 'job') on.job(); else if (b.id === 'pause') on.pause(); else if (b.id === 'gear') { this.settings(); on.click(); }
    });
  }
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
    for (const t of ['shop', 'basket']) { $(t).hidden = t !== tab; $(`tab-${t}`).setAttribute('aria-selected', t === tab); }
    this.on.layout();
  }
  fold() { const f = $('panel').classList.toggle('folded'); $('fold').setAttribute('aria-label', f ? 'Open panel' : 'Fold panel'); this.on.layout(); }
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
    this.money += (s.coins - this.money) * Math.min(1, dt * 7); if (Math.abs(s.coins - this.money) < 0.6) this.money = s.coins; // counts up as coins land
    set($('coins'), 'textContent', whole(this.money)); $('jar').classList.toggle('full', full);
    if (this.jar.update(s.coins / game.jar, dt)) this.bump();
    set($('jar-note'), 'textContent', s.coins > game.jar + 1 ? 'Golden sun! Buy anything' : full ? 'Jar full: spend some coins' : `coins of ${whole(game.jar)}`);

    for (const u of UPGRADES) {
      const el = this.item(u.id), state = game.canBuy(u.id); if (el.dataset.state === state) continue;
      el.dataset.state = state; el.className = `item ${state}`; el.setAttribute('aria-disabled', state !== 'yes');
      el.querySelector('small').textContent = state === 'locked' ? `Needs ${UPGRADES.find(x => x.id === u.needs).name.toLowerCase()} first` : u.text;
    }
    set($('shop-count'), 'textContent', `${s.owned.length}/20`); $('shop').querySelector('.empty').hidden = s.owned.length < UPGRADES.length;

    const lines = Object.entries(s.basket), count = lines.reduce((n, [, k]) => n + k, 0), sell = $('sell');
    set($('basket-count'), 'textContent', count || ''); set(sell, 'disabled', !count); set(sell.querySelector('small'), 'textContent', count ? `${count} for ${whole(Math.max(coins, 1))}` : 'Empty');
    if (this.tab === 'basket') this.drawBasket(game, lines);

    for (const b of $('seeds').children) { const f = b.dataset.seed, have = game.seeds.includes(f); set(b, 'hidden', !have); b.setAttribute('aria-checked', s.seed === f); b.classList.toggle('poor', !game.canPlant(f)); }
    const power = $('power'), wait = Math.ceil(s.pollinate);
    power.classList.toggle('armed', view.arming); power.querySelector('.wipe').style.height = `${100 * s.pollinate / POLLINATE_COOLDOWN}%`; set(power.querySelector('b'), 'textContent', wait || '');
    set(power, 'title', 'Quick Pollinate: one plant blooms at once (1)'); power.setAttribute('aria-label', wait ? `Quick Pollinate, ready in ${wait} seconds` : 'Quick Pollinate, ready');
    set($('job').querySelector('b'), 'textContent', JOB_NAME[s.gardener.job]);
    this.drawBanner(game);

    this.sayFor -= dt; const line = view.paused ? { text: 'Paused. Read as long as you like. You can still buy and sell.', face: 'pip-sleep' } : this.sayFor > 0 ? this.say : this.tip(game, view);
    set($('pip'), 'hidden', !line); if (line) { set($('pip-text'), 'textContent', line.text); this.icon($('pip-face'), line.face, 50); }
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
    const e = game.s.event, el = $('banner'); set(el, 'hidden', !e); if (!e) return;
    const t = Math.max(0, Math.ceil(e.t)), warn = e.phase === 'warn', n = e.targets.length;
    const [icon, title, text] = {
      storm: ['cloud', warn ? `Storm in ${t} s` : 'Storm!', warn ? (n ? `Press ${n === 1 ? 'the marked plant' : `the ${n} marked plants`} to protect ${n === 1 ? 'it' : 'them'}` : 'No plants in danger') : 'Lightning is striking'],
      fire: ['flame', warn ? `Fire in ${t} s` : 'Fire!', warn ? 'Press the smoking plot to stop it' : 'Press burning plots before it spreads'],
      rain: ['raincloud', 'Gentle rain', 'Every plant is watered'], bees: ['pip-happy', 'Bee visit', 'Plants grow faster'],
    }[e.kind];
    this.icon($('banner-icon'), icon, 44); set($('banner-title'), 'textContent', title); set($('banner-text'), 'textContent', text); set(el, 'className', e.kind);
  }

  /** The standing tip for where a new player is right now. */
  tip(game, view) {
    const { s } = game, st = s.stats, plants = s.plots.filter(p => p.plant).map(p => p.plant);
    const line = (text, face = 'pip-happy') => ({ text, face });
    if (view.arming) return line('Pick a plant and it will bloom at once.');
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
