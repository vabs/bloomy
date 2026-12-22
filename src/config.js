// Every number that shapes play lives here.

export const SIZE = 5; // the board is SIZE x SIZE plots
export const STEP = 0.05; // seconds of game time per simulation step

export const FLOWERS = {
  daisy: { name: 'Daisy', cost: 0, grow: 20, sell: 4, note: 'Free' },
  poppy: { name: 'Poppy', cost: 2, grow: 12, sell: 6, burn: 4, note: 'Fast, burns quickly' },
  sunflower: { name: 'Sunflower', cost: 6, grow: 45, sell: 24, stormproof: true, note: 'Survives storms' },
  rose: { name: 'Rose', cost: 5, grow: 30, sell: 18, note: 'Pays well, needs cover' },
};

export const SPROUT = 0, GROWING = 1, BUD = 2, BLOOM = 3, WILTED = 4;
export const STAGE_END = [0.25, 0.75, 1]; // share of growth at which each growing stage ends
export const STAGE_NAME = ['sprout', 'growing', 'bud', 'bloom', 'wilted'];
export const BLOOM_TIME = 30;
export const QUALITY = { bud: 0.5, bloom: 1, wilted: 0.1, golden: 10 };
export const GOLDEN_CHANCE = 0.01, GOLDEN_PITY = 150;

export const DEMAND_DROP = 0.01, DEMAND_MIN = 0.6, DEMAND_WAIT = 5, DEMAND_RISE = 0.01; // rise is per second

// Land grows as rectangles: first row, last row, first column, last column.
export const LAND = [[1, 3, 1, 3], [1, 3, 0, 3], [0, 3, 0, 3], [0, 3, 0, 4], [0, 4, 0, 4]];

export const PRICE_BASE = 50, PRICE_GROWTH = 1.2, GARDEN_JUMP = 10, STARTERS = 5;
export const price = (garden, n) => Math.floor(PRICE_BASE * GARDEN_JUMP ** (garden - 1) * PRICE_GROWTH ** (n - 1) + 0.5);
export const jarSize = (garden, starters = STARTERS) => {
  let sum = 0;
  for (let n = 1; n <= starters; n++) sum += price(garden + 1, n);
  return sum;
};

// Every upgrade also brings some colour and value back to the garden.
export const RESTORE_BONUS = 0.03;

export const UPGRADES = [
  { id: 'can', group: 'soil', name: 'Bigger can', text: 'Waters a whole row at once' },
  { id: 'poppy', group: 'soil', name: 'Poppy seeds', text: 'Fast flower', seed: 'poppy' },
  { id: 'soil', group: 'soil', name: 'Rich soil', text: 'Flowers grow 15% faster', grow: 1.15 },
  { id: 'land1', group: 'soil', name: 'More land', text: '9 to 12 plots', land: 1 },
  { id: 'ribbon', group: 'coins', name: 'Ribbons', text: 'Flowers sell for 15% more', sell: 1.15 },
  { id: 'sunflower', group: 'soil', name: 'Sunflower seeds', text: 'Slow, sells high, storm-proof', seed: 'sunflower' },
  { id: 'basket', group: 'harvest', name: 'Harvest basket', text: 'Harvest a whole row at once' },
  { id: 'planter', group: 'soil', name: 'Row planter', text: 'Plants a whole row at once' },
  { id: 'land2', group: 'soil', name: 'More land', text: '12 to 16 plots', land: 2, needs: 'land1' },
  { id: 'compost', group: 'soil', name: 'Compost', text: 'Flowers grow 15% faster', grow: 1.15 },
  { id: 'gloves', group: 'harvest', name: 'Lucky gloves', text: 'Golden blooms 3 times as often' },
  { id: 'sprinkler', group: 'soil', name: 'Sprinklers', text: 'New seeds water themselves' },
  { id: 'rose', group: 'soil', name: 'Rose seeds', text: 'Best earner', seed: 'rose' },
  { id: 'cart', group: 'coins', name: 'Market cart', text: 'Sells your basket every 15 s' },
  { id: 'land3', group: 'soil', name: 'More land', text: '16 to 20 plots', land: 3, needs: 'land2' },
  { id: 'book', group: 'coins', name: 'Order book', text: 'Big sales lower prices half as much' },
  { id: 'stall', group: 'coins', name: 'Market stall', text: 'Flowers sell for 25% more', sell: 1.25 },
  { id: 'hive', group: 'soil', name: 'Beehive', text: 'Flowers grow 25% faster', grow: 1.25 },
  { id: 'land4', group: 'soil', name: 'More land', text: '20 to 25 plots', land: 4, needs: 'land3' },
  { id: 'green', group: 'harvest', name: 'Greenhouse', text: 'Flowers stay in bloom twice as long' },
].map((u, i) => ({ ...u, price: price(1, i + 1) }));

export const CART_EVERY = 15;

export const EVENTS = {
  first: 150, // the first storm warning
  calm: [70, 110],
  storm: { warn: 15, strikeGap: 0.35, share: 0.6 },
  fire: { warn: 10, spread: 4, life: 8, max: 24 },
  rain: { last: 12 },
  bees: { last: 15, grow: 1.5 },
  weights: { storm: 0.32, fire: 0.28, rain: 0.22, bees: 0.18 },
};
export const DISASTERS = ['storm', 'fire'];

// The Gardener does one chosen job, one plot at a time. Speed is in plots per second.
export const JOBS = ['water', 'plant', 'harvest'];
export const GARDENER = { speed: 4, work: 0.4, rest: 0 };

// Golden visitors cross the farm now and then. Catch the rabbit for a boost, or the rare sun to afford the whole shop.
export const VISITORS = {
  first: [100, 150], every: [110, 180], sunChance: 0.08,
  rabbit: { stay: 9, upgrades: 2 }, // pays for this many of the next upgrades
  sun: { stay: 10 },
};

export const POLLINATE_COOLDOWN = 30;
export const OFFLINE_SPEED = 0.25;
export const MAX_CATCH_UP = 3600; // most seconds simulated after a tab was asleep
