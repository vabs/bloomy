// A test menu for playing the game locally: jump to any level or boss, get coins, start any event.
// It is loaded only by `npm run dev`, so it is never part of the published game.
import { GARDENS, SUNROOM, POWERS, shopFor, jarSize } from './config.js';
import { newState } from './sim.js';

const BOSS = { queen: 'Locust Queen', widow: 'Frost Widow', mire: 'Mire King', fox: 'Ember Fox', king: 'Storm King' };
const EVENT = { storm: 'Storm', fire: 'Fire', heat: 'Heat wave', frost: 'Frost', flood: 'Flood', frogs: 'Frogs', lava: 'Lava', ash: 'Ash', gale: 'Gale', clouds: 'Clouds', rain: 'Rain', bees: 'Bees' };
const css = `
#test { position: fixed; left: 12px; bottom: 12px; z-index: 8; width: min(330px, calc(100vw - 24px)); max-height: calc(100vh - 24px); overflow: hidden auto; padding: 12px; display: grid; gap: 10px; background: #2b2440; color: #fff; font-size: 19px; box-shadow: 0 0 0 4px #12101c; }
#test h2 { margin: 6px 0 0; font-size: 20px; font-weight: 400; color: #ffd76a; } #test p { line-height: 1.25; } #test div { display: flex; flex-wrap: wrap; gap: 6px; }
#test button, #test-open { min-height: 40px; border: 0; padding: 4px 12px; background: #5b4c8a; color: #fff; } #test button:hover, #test-open:hover { background: #7562b0; } #test button[aria-pressed=true] { background: #ffd76a; color: #2b2440; } #test .boss { background: #b23a48; } #test .home { background: #3f7f2c; }
#test label { display: flex; gap: 8px; align-items: center; } #test .result { padding: 8px 10px; background: #12101c; } #test-open { position: fixed; left: 12px; bottom: 12px; z-index: 7; box-shadow: 0 0 0 4px #12101c; } body.waiting #test, body.waiting #test-open { display: none; }`;

export function addTesting(api) {
  const style = document.createElement('style'); style.textContent = css; document.head.append(style);
  const open = document.createElement('button'), box = document.createElement('section'), levels = GARDENS.map((g, n) => ({ g, n })).slice(1);
  open.id = 'test-open'; open.textContent = 'Test menu'; box.id = 'test'; box.hidden = true; box.setAttribute('aria-label', 'Test menu');
  const button = (act, text, cls = '') => `<button data-act="${act}" class="${cls}">${text}</button>`;
  box.innerHTML = `
    <div style="justify-content: space-between"><span id="test-where"></span>${button('close', 'Close')}</div>
    <h2>Fight a boss, whole shop bought</h2>
    <div>${levels.filter(l => l.g.warden).map(l => button(`fight ${l.n}`, BOSS[l.g.warden], 'boss')).join('')}</div>
    <label><input type="checkbox" id="test-all"> Also give me every optional Sunroom upgrade</label>
    <p class="result" id="test-result">Your result shows here after a fight.</p>
    <h2>Start a level</h2>
    <div>${levels.map(l => button(`level ${l.n}`, l.g.ending ? l.g.name : `${l.n}. ${l.g.name}`)).join('')}</div>
    <h2>Help</h2>
    <div>${button('jar', 'Fill the jar')}${button('rich', 'Endless coins')}${button('shop', 'Buy the whole shop')}${button('sunroom', 'Own the Sunroom')}${button('calm', 'Skip: calm the boss')}</div>
    <h2>Speed</h2>
    <div>${[1, 3, 10].map(x => button(`speed ${x}`, `${x}x`)).join('')}</div>
    <h2>Start an event now</h2>
    <div id="test-events"></div>
    ${button('home', 'Back to my real farm', 'home')}`;
  document.body.append(open, box);
  const $ = id => box.querySelector(`#${id}`); let rich = false, testing = false, began = 0, garden = 0;

  /** A farm as a player would have it on reaching this garden: earlier powers owned, and optional upgrades if asked for. */
  const farm = (n, bought) => {
    const s = newState((Math.random() * 2 ** 32) >>> 0, n), extras = $('test-all').checked;
    s.room = SUNROOM.filter(u => (u.garden < n && GARDENS.some(g => g?.power === u.id)) || (extras && u.garden <= n && !(bought && GARDENS[n].power === u.id))).map(u => u.id);
    s.slots = POWERS.filter(id => s.room.includes(id)).slice(-(s.room.includes('slot') ? 3 : 2));
    if (GARDENS[n].ending) { s.room = SUNROOM.map(u => u.id); s.slots = POWERS.slice(-3); s.owned = shopFor(n).map(u => u.id); s.coins = 1e7; } else if (bought) { s.owned = shopFor(n).map(u => u.id); s.coins = Math.round(jarSize(n) / 2); } else s.coins = n > 1 ? jarSize(n - 1) : 0;
    s.stats.planted = s.stats.watered = s.stats.harvested = s.stats.sold = s.stats.jobs = 9; // skips the first-steps tips
    return s;
  };
  const start = (n, bought) => { testing = true; rich = false; api.view.speed = 1; api.play(farm(n, bought)); show(false); };
  const does = {
    close: () => show(false), fight: n => { $('test-result').textContent = 'Fighting now. Good luck!'; start(+n, true); }, level: n => start(+n, false),
    home: () => { testing = rich = false; api.home(); show(false); }, speed: x => { api.view.speed = +x; },
    jar: () => own(g => { g.s.coins = Math.max(g.s.coins, g.jar); }), rich: () => own(() => { rich = !rich; }),
    shop: () => own(g => { for (const u of g.shop) if (g.canBuy(u.id) !== 'owned') { g.s.coins += u.price; g.buy(u.id); } }),
    sunroom: () => own(g => { for (const u of g.roomShop) if (!g.s.room.includes(u.id)) { g.s.room.push(u.id); g.carry(u.id); } g.refresh(); }),
    calm: () => own(g => { if (g.s.warden && !g.calmed) { g.s.warden.phase = 'fight'; began = 0; g.calmWarden(); } }),
    event: k => own(g => { if (g.fighting) return; if (k === 'rabbit' || k === 'sun') { g.sendVisitor(k); show(false); return; } if (g.s.event) g.endEvent(); fill(g); g.startEvent(k); show(false); }),
  };
  /** Events need something to threaten, so an empty field gets a mix of this garden's flowers. */
  function fill(g) {
    if (g.s.plots.some(p => p.plant)) return;
    g.openPlots.forEach((i, n) => { const stage = n % 4; g.s.plots[i].plant = { id: g.s.nextId++, kind: g.place.seeds[(n + Math.floor(n / 4)) % 4], p: [0.1, 0.4, 0.8, 1][stage], stage, dry: false, bloom: 0 }; });
  }
  /** Changing a farm is only ever done to a test copy, never to the real one. */
  function own(change) { if (!testing) { testing = true; api.play(JSON.parse(JSON.stringify(api.game.s))); } change(api.game); }
  function show(on = box.hidden) { box.hidden = !on; open.hidden = on; draw(); }
  function draw() {
    const { s } = api.game; if (box.hidden) return;
    $('test-where').textContent = testing ? 'Testing. Your farm is safe.' : 'This is your real farm';
    if (garden !== s.garden) { garden = s.garden; $('test-events').innerHTML = [...Object.keys(api.game.place.events).map(k => [k, EVENT[k]]), ['rabbit', 'Golden rabbit'], ['sun', 'Golden sun']].map(([k, name]) => button(`event ${k}`, name)).join(''); }
    for (const b of box.querySelectorAll('[data-act^=speed]')) b.setAttribute('aria-pressed', b.dataset.act === `speed ${api.view.speed ?? 1}`);
    box.querySelector('[data-act=rich]').setAttribute('aria-pressed', rich); box.querySelector('.home').hidden = !testing;
  }
  api.listen((type, d) => {
    const g = api.game; if (!testing) return;
    if (type === 'warden-fight') began = g.s.time;
    if (type !== 'warden-calm' && type !== 'warden-won') return;
    const won = type === 'warden-calm', name = BOSS[g.place.warden], took = Math.round(g.s.time - began), w = g.s.warden, total = g.wardenRules.hits;
    if (began) $('test-result').textContent = won ? `You calmed the ${name} in ${took} s, with ${g.wardenRules.fight - took} s to spare.` : `The ${name} won. You got to ${Math.min(w.hits, total)} of ${total} (${Math.round(100 * w.hits / total)}%).`;
    began = 0; show(true);
  });
  box.addEventListener('click', e => { const act = e.target.closest('[data-act]')?.dataset.act; if (!act) return; const [name, value] = act.split(' '); does[name](value); draw(); });
  open.onclick = () => show(true);
  addEventListener('keydown', e => { if (e.key === '`' && api.isPlaying()) { show(); e.preventDefault(); } });
  setInterval(() => { if (rich && testing) api.game.s.coins = Math.max(api.game.s.coins, api.game.jar); draw(); }, 250);
}
