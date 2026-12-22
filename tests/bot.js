// A simulated player with a limited number of presses per second, used to measure balance.
import { Game, newState } from '../src/sim.js';
import { UPGRADES, FLOWERS } from '../src/config.js';

export function play({ seed = 1, actions = 2.5, maxMinutes = 60 } = {}) {
  const g = new Game(newState(seed)), at = [];
  const order = ['douse', 'cover', 'harvest', 'water', 'plant'];
  let t = 0, sellAt = 0;
  while (t < maxMinutes * 60 && g.s.owned.length < UPGRADES.length) {
    t += 1 / actions; g.advance(1 / actions);
    // Plant whatever earns most per second at today's demand, keeping coins for seeds only when it can.
    const worth = f => (g.unitPrice(f) - FLOWERS[f].cost) / FLOWERS[f].grow;
    const best = g.seeds.filter(f => g.canPlant(f)).sort((a, b) => worth(b) - worth(a))[0];
    if (best && best !== g.s.seed) g.selectSeed(best);
    const next = UPGRADES.find(u => g.canBuy(u.id) !== 'owned');
    if (next && g.canBuy(next.id) === 'yes') { g.buy(next.id); at.push(+(t / 60).toFixed(1)); continue; }
    if (g.s.pollinate <= 0) { const i = g.openPlots.find(j => g.s.plots[j].plant?.stage === 0); if (i !== undefined) { g.pollinate(i); continue; } }
    if (t > sellAt && g.quote().count >= 6) { g.sell(); sellAt = t + 8; continue; }
    let done = false;
    for (const want of order) {
      const i = g.openPlots.find(j => g.actionAt(j) === want);
      if (i !== undefined) { g.act(i); done = true; break; }
    }
    if (!done && g.quote().count) g.sell();
  }
  return { minutes: +(t / 60).toFixed(1), owned: g.s.owned.length, at, lost: g.s.stats.lost, stats: g.s.stats };
}
