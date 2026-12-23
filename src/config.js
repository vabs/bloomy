// Every number that shapes play lives here.

export const SIZE = 5; // the board is SIZE x SIZE plots
export const STEP = 0.05; // seconds of game time per simulation step

export const FLOWERS = {
  daisy: { name: 'Daisy', cost: 0, grow: 20, sell: 4, note: 'Free' },
  poppy: { name: 'Poppy', cost: 2, grow: 12, sell: 6, burn: 4, note: 'Fast, burns quickly' },
  sunflower: { name: 'Sunflower', cost: 6, grow: 45, sell: 24, stormproof: true, note: 'Survives storms' },
  rose: { name: 'Rose', cost: 5, grow: 30, sell: 18, note: 'Pays well' },
  marigold: { name: 'Marigold', cost: 0, grow: 20, sell: 4, note: 'Free' },
  cactus: { name: 'Cactus flower', cost: 2, grow: 12, sell: 6, note: 'Fast' },
  aloe: { name: 'Aloe', cost: 6, grow: 45, sell: 24, stormproof: true, note: 'Survives heat and frost' },
  desertrose: { name: 'Desert rose', cost: 5, grow: 30, sell: 18, note: 'Pays well' },
  buttercup: { name: 'Buttercup', cost: 0, grow: 20, sell: 4, note: 'Free' },
  iris: { name: 'Iris', cost: 2, grow: 12, sell: 6, note: 'Fast' },
  waterlily: { name: 'Water lily', cost: 6, grow: 45, sell: 24, stormproof: true, note: 'Loves floods, and frogs leave it alone' },
  orchid: { name: 'Swamp orchid', cost: 5, grow: 30, sell: 18, note: 'Pays well' },
  emberdaisy: { name: 'Ember daisy', cost: 0, grow: 20, sell: 4, note: 'Free' },
  firetulip: { name: 'Fire tulip', cost: 2, grow: 12, sell: 6, note: 'Fast' },
  ashlily: { name: 'Ash lily', cost: 6, grow: 45, sell: 24, stormproof: true, note: 'Lava, fire and ash cannot hurt it' },
  lavarose: { name: 'Lava rose', cost: 5, grow: 30, sell: 18, note: 'Pays well' },
  cloudpuff: { name: 'Cloud puff', cost: 0, grow: 20, sell: 4, note: 'Free' },
  bluebell: { name: 'Bluebell', cost: 2, grow: 12, sell: 6, note: 'Fast' },
  edelweiss: { name: 'Edelweiss', cost: 6, grow: 45, sell: 24, stormproof: true, note: 'Holds on in any wind' },
  starorchid: { name: 'Star orchid', cost: 5, grow: 30, sell: 18, note: 'Pays well' },
  lotus: { name: 'Lotus', cost: 0, grow: 5, sell: 0, counter: true, stormproof: true, note: 'Drinks the Mire King\'s water' },
  waterbell: { name: 'Water bell', cost: 0, grow: 5, sell: 0, counter: true, note: 'Splashes the Ember Fox' },
  mirror: { name: 'Mirror sunflower', cost: 0, grow: 3.6, sell: 0, counter: true, note: 'Throws lightning back' },
  firelily: { name: 'Fire lily', cost: 0, grow: 6, sell: 0, counter: true, note: 'Melts the Frost Widow\'s ice' },
  pitcher: { name: 'Pitcher plant', cost: 0, grow: 6, sell: 0, counter: true, note: 'Bites the Locust Queen' },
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

const BASE_SHOP = [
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
];

// Each garden is a level: its own flowers, dangers, prices and Warden.
export const GARDENS = [null, {
  name: 'Meadow', field: 'meadow-field', value: 1, seeds: ['daisy', 'poppy', 'sunflower', 'rose'],
  events: { storm: 0.32, fire: 0.28, rain: 0.22, bees: 0.18 }, opening: ['storm', 'fire'], warden: 'queen', power: 'bees',
}, {
  name: 'Desert', field: 'desert-field', value: 8, seeds: ['marigold', 'cactus', 'aloe', 'desertrose'],
  events: { heat: 0.32, frost: 0.28, rain: 0.2, bees: 0.2 }, opening: ['heat', 'frost'], warden: 'widow', power: 'rain',
  hello: 'The Desert! Everything costs more here, and sells for more. Days burn and nights freeze.',
  shop: {
    poppy: { id: 'cactus', name: 'Cactus seeds', text: 'Fast flower', seed: 'cactus' },
    sunflower: { id: 'aloe', name: 'Aloe seeds', text: 'Slow, sells high, survives heat and frost', seed: 'aloe' },
    rose: { id: 'desertrose', name: 'Desert rose seeds', text: 'Best earner', seed: 'desertrose' },
  },
}, {
  name: 'Swamp', field: 'swamp-field', value: 64, seeds: ['buttercup', 'iris', 'waterlily', 'orchid'],
  events: { flood: 0.32, frogs: 0.3, rain: 0.18, bees: 0.2 }, opening: ['frogs', 'flood'], warden: 'mire', power: 'burst',
  hello: 'The Swamp. Water rises here, and there are... frogs. Why did it have to be frogs?',
  shop: {
    poppy: { id: 'iris', name: 'Iris seeds', text: 'Fast flower', seed: 'iris' },
    sunflower: { id: 'waterlily', name: 'Water lily seeds', text: 'Slow, sells high, safe from floods and frogs', seed: 'waterlily' },
    rose: { id: 'orchid', name: 'Orchid seeds', text: 'Best earner', seed: 'orchid' },
  },
}, {
  name: 'Volcano', field: 'volcano-field', value: 512, seeds: ['emberdaisy', 'firetulip', 'ashlily', 'lavarose'],
  events: { lava: 0.34, ash: 0.26, fire: 0.12, rain: 0.1, bees: 0.18 }, opening: ['lava', 'ash'], warden: 'fox', power: 'phoenix',
  hello: 'The Volcano! Mind the lava. And the ash. And, well, all of it.',
  shop: {
    poppy: { id: 'firetulip', name: 'Fire tulip seeds', text: 'Fast flower', seed: 'firetulip' },
    sunflower: { id: 'ashlily', name: 'Ash lily seeds', text: 'Slow, sells high, safe from lava, fire and ash', seed: 'ashlily' },
    rose: { id: 'lavarose', name: 'Lava rose seeds', text: 'Best earner', seed: 'lavarose' },
  },
}, {
  name: 'Sky Garden', field: 'sky-field', value: 4096, seeds: ['cloudpuff', 'bluebell', 'edelweiss', 'starorchid'],
  events: { gale: 0.32, clouds: 0.28, storm: 0.14, rain: 0.08, bees: 0.18 }, opening: ['gale', 'clouds'], warden: 'king', power: 'dome',
  hello: 'The Sky Garden. It\'s beautiful. Hold on to your flowers... and there is something I should have told you.',
  shop: {
    poppy: { id: 'bluebell', name: 'Bluebell seeds', text: 'Fast flower', seed: 'bluebell' },
    sunflower: { id: 'edelweiss', name: 'Edelweiss seeds', text: 'Slow, sells high, no wind can take it', seed: 'edelweiss' },
    rose: { id: 'starorchid', name: 'Star orchid seeds', text: 'Best earner', seed: 'starorchid' },
  },
}, {
  name: 'Eternal Garden', field: 'eternal-field', value: 4096, ending: true, seeds: ['daisy', 'rose', 'desertrose', 'orchid', 'lavarose', 'starorchid'],
  events: { rain: 0.4, bees: 0.6 }, opening: ['bees'], warden: null, power: null,
  hello: 'We did it. Everything grows here now, and everyone can stay.',
}];
// The free flower each Warden brings, and what calms her.
export const COUNTER = { queen: 'pitcher', widow: 'firelily', mire: 'lotus', fox: 'waterbell', king: 'mirror' };
export const shopFor = garden => BASE_SHOP.map((u, i) => ({ ...u, ...GARDENS[garden].shop?.[u.id], price: price(garden, i + 1) }));
export const UPGRADES = shopFor(1);

// Sunroom upgrades last for the whole game. A price is a share of the garden's coin jar.
export const SUNROOM = [
  { id: 'bees', garden: 1, name: 'Bee Swarm', text: 'Your power: everything grows twice as fast for 8 s. Needed to fly on.', share: 1, icon: 'power-bees' },
  { id: 'twin', garden: 1, name: 'Twin Bloom', text: '1 harvest in 10 gives two flowers', share: 0.5, icon: 'passive-twin' },
  { id: 'vault', garden: 1, name: 'Deep Vault', text: 'A bigger coin jar: start gardens with 7 upgrades, not 5', share: 0.5, icon: 'passive-vault' },
  { id: 'second', garden: 1, name: 'Second Chance', text: 'The first plant lost in each disaster survives', share: 0.5, icon: 'passive-second' },
  { id: 'star', garden: 1, name: 'Lucky Star', text: 'Golden blooms twice as often', share: 0.5, icon: 'passive-star' },
  { id: 'rain', garden: 2, name: 'Rain Caller', text: 'Second power: waters every plant, puts out fires and pushes growth ahead. Needed to fly on.', share: 1, icon: 'power-rain' },
  { id: 'friends', garden: 2, name: 'Old Friends', text: 'The first 3 shop upgrades in every garden cost half', share: 0.5, icon: 'passive-friends' },
  { id: 'feet', garden: 2, name: 'Quick Feet', text: 'The Gardener works twice as fast', share: 0.5, icon: 'passive-gardener' },
  { id: 'roots', garden: 2, name: 'Deep Roots', text: 'Flowers stay in bloom 15 s longer', share: 0.5, icon: 'passive-roots' },
  { id: 'trail', garden: 2, name: 'Golden Trail', text: 'Golden visitors come twice as often', share: 0.5, icon: 'passive-rush' },
  { id: 'burst', garden: 3, name: 'Seed Burst', text: 'Power: plants your chosen seed on every empty plot. Needed to fly on.', share: 1, icon: 'power-burst' },
  { id: 'slot', garden: 3, name: 'Extra Slot', text: 'Carry three powers, not two', share: 0.5, icon: 'passive-slot' },
  { id: 'soil', garden: 3, name: 'Eternal Soil', text: 'Everything grows 20% faster', share: 0.5, icon: 'passive-soil' },
  { id: 'touch', garden: 3, name: 'Golden Touch', text: 'Flowers sell for 20% more', share: 0.5, icon: 'passive-touch' },
  { id: 'battery', garden: 3, name: 'Storm Battery', text: 'After every disaster, plants grow twice as fast for 10 s', share: 0.5, icon: 'passive-battery' },
  { id: 'phoenix', garden: 4, name: 'Phoenix Flame', text: 'Power: up to 6 young or wilted plants burst into bloom. Needed to fly on.', share: 1, icon: 'power-phoenix' },
  { id: 'firebreak', garden: 4, name: 'Living Firebreak', text: 'Fire never spreads, and lava flows half as fast', share: 0.5, icon: 'passive-firebreak' },
  { id: 'bane', garden: 4, name: 'Boss Bane', text: 'Bosses calm down a quarter sooner', share: 0.5, icon: 'passive-bane' },
  { id: 'royal', garden: 4, name: 'Royal Buyers', text: 'Golden blooms sell for 20 times the price, not 10', share: 0.5, icon: 'passive-royal' },
  { id: 'seeds', garden: 4, name: 'Seed Vault', text: 'All seeds cost half', share: 0.5, icon: 'passive-seeds' },
  { id: 'dome', garden: 5, name: 'Sun Dome', text: 'Power: for 8 s nothing can hurt your plants, and every harvest counts double.', share: 1, icon: 'power-dome' },
  { id: 'tree', garden: 5, name: 'Guardian Tree', text: 'The five plots in the middle are always safe', share: 0.5, icon: 'passive-tree' },
  { id: 'night', garden: 5, name: 'Night Growth', text: 'Flowers grow twice as fast while the game is closed', share: 0.5, icon: 'passive-night' },
  { id: 'memory', garden: 5, name: 'Golden Memory', text: 'Every 25th harvest is golden', share: 0.5, icon: 'passive-memory' },
];
// Powers in the order they are earned. A player carries two at a time, or three with Extra Slot.
export const POWERS = ['bees', 'rain', 'burst', 'phoenix', 'dome'];
export const POWER_COOLDOWN = 30, DOME = 8, PHOENIX = 6, BATTERY = 10;
export const VAULT_STARTERS = 7;
export const SWARM = { last: 8, grow: 2 };
export const RAIN_CALL = { cooldown: 30, push: 0.2 }; // share of its growth that every young plant jumps ahead

// The Frost Widow. Each cast freezes marked plots; a blooming fire lily melts the ice on the plots around it.
export const WIDOW = { wake: 15, fight: 150, away: 45, hits: 30, gap: [3.4, 2.9, 2.4], warn: 3, cast: [3, 4, 5], most: 14, lilies: 8, fine: 0.1 };

// The Locust Queen. She lands on a daisy if she can see one; blooming pitcher plants beside her can bite.
export const QUEEN = { wake: 15, fight: 150, away: 45, hits: 12, perLanding: 2, fly: 1.6, mark: [4, 3.4, 2.8], stay: 6, eat: [1.7, 1.4, 1.1], pitchers: 8, fine: 0.1 };

// Every lost boss fight makes the next try shorter, so nobody stays stuck.
export const MERCY = { less: 0.15, most: 3 };

export const CART_EVERY = 15;

export const EVENTS = {
  first: 150, // the first storm warning
  calm: [70, 110],
  storm: { warn: 15, strikeGap: 0.35, share: 0.6 },
  fire: { warn: 10, spread: 4, life: 8, max: 24 },
  rain: { last: 12 },
  bees: { last: 15, grow: 1.5 },
  frost: { warn: 15, strikeGap: 0.35, share: 0.6 },
  flood: { warn: 12, rows: 3, rise: 4, drown: 7, max: 26 }, // water climbs a row at a time; one press drains a row
  frogs: { warn: 4, count: 0.3, eat: 8, hops: 2, max: 24 }, // each frog eats the plant it sits on unless shooed
  lava: { warn: 8, step: 2.6, max: 30 }, // runs down a column; one press turns that column to stone
  ash: { warn: 6, share: 0.6, max: 20 }, // covered plants stop growing until brushed off
  gale: { warn: 7, gusts: 3, gap: 4 }, // each gust empties one marked row unless it has been tied down
  clouds: { warn: 4, count: 0.4, max: 22 }, // sit on plants and shade them until popped
  heat: { warn: 10, max: 16, parch: 12, share: 0.5 }, // dried plants die unless watered in time
};
export const DISASTERS = ['storm', 'fire', 'frost', 'heat', 'flood', 'frogs', 'lava', 'ash', 'gale', 'clouds'];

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
