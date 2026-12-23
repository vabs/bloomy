"""Packs one art style into public/art. Sheets that do not exist yet become placeholders.

    python3 tools/pack_art.py [style]      default: d-pixel-art

Each sheet in assets/candidates/<style> is cut into sprites. Drop in a finished sheet, run this
again, and its placeholders disappear without any change to the game code.
"""
import json, math, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent
STYLE = sys.argv[1] if len(sys.argv) > 1 else 'd-pixel-art'
SRC, OUT = ROOT / 'assets/candidates' / STYLE, ROOT / 'public/art'
CELL = 224  # 18 x 18 cells still fit the 4096 pixel texture that older phones allow

stages = ['sprout', 'growing', 'bud', 'bloom', 'wilted']
later = ['sprout', 'bud', 'bloom', 'wilted']
SHEETS = {
    '01-meadow-flowers': (5, 4, [f'{f}-{s}' for f in ['daisy', 'poppy', 'sunflower', 'rose'] for s in stages]),
    '02-later-flowers': (4, 3, [f'{f}-{s}' for f in ['pitcher', 'firelily', 'lotus'] for s in later]),
    '03-seeds-and-drops': (4, 3, ['seed-daisy', 'seed-poppy', 'seed-sunflower', 'seed-rose', 'seed-pitcher', 'seed-firelily', 'seed-lotus', 'seed-hybrid', 'mystery', 'rare', 'golden', 'meteor']),
    '04-plots-and-shelter': (4, 4, ['plot-dry', 'plot-wet', 'plot-burnt', 'plot-locked', 'plot-frozen', 'plot-flooded', 'plot-bolt', 'plot-fire', 'cover-straw', 'cover-wood', 'cover-green', 'tree', 'sprinkler', 'beehive', 'path', 'stall']),
    '05-shop-icons': (5, 4, ['shop-' + n for n in ['can', 'poppy', 'soil', 'land1', 'ribbon', 'sunflower', 'basket', 'planter', 'land2', 'compost', 'gloves', 'sprinkler', 'rose', 'cart', 'land3', 'book', 'stall', 'hive', 'land4', 'green']]),
    '06-power-icons': (3, 2, ['power-pollinate', 'power-bees', 'power-rain', 'power-burst', 'power-phoenix', 'power-dome']),
    '07-passive-icons': (5, 4, ['passive-' + n for n in ['twin', 'vault', 'second', 'star', 'roots', 'friends', 'rush', 'memory', 'soil', 'battery', 'touch', 'slot', 'firebreak', 'gardener', 'seeds', 'bane', 'tree', 'royal', 'night', 'book']]),
    '08-wardens': (5, 2, [f'{w}-{m}' for m in ['awake', 'calm'] for w in ['locust', 'widow', 'mire', 'fox', 'storm']]),
    '09-pip-and-gardener': (4, 2, ['pip-happy', 'pip-warn', 'pip-laugh', 'pip-scared', 'pip-sleep', 'gardener', 'gardener-water', 'market']),
    '10-weather-and-effects': (5, 3, ['cloud', 'bolt', 'raincloud', 'wind', 'rainbow', 'flame-small', 'flame', 'smoke', 'ice', 'splash', 'locust', 'petals', 'sparkle', 'coins', 'lava']),
    '11-ui-kit': (4, 3, ['jar-empty', 'jar-half', 'jar-full', 'jar-over', 'coin', 'basket', 'button', 'button-down', 'panel', 'card', 'bubble', 'slot']),
    '19-locust-queen-and-gold': (4, 2, ['queen-fly', 'queen-eat', 'queen-hurt', 'queen-calm', 'rabbit', 'sun', 'glasshouse', 'pitcher-bag']),
    '20-desert-flowers': (5, 4, [f'{f}-{s}' for f in ['marigold', 'cactus', 'aloe', 'desertrose'] for s in stages]),
    '21-desert-seeds-and-weather': (4, 2, ['seed-marigold', 'seed-cactus', 'seed-aloe', 'seed-desertrose', 'heatwave', 'plot-parched', 'frostcloud', 'plot-sand']),
    '24-warden-poses': (4, 2, [f'{w}-{p}' for w, ps in [('widow', ['weave', 'cast', 'hurt', 'calm']), ('mire', ['croak', 'splash', 'hurt', 'calm'])] for p in ps]),
    '25-swamp-flowers': (5, 4, [f'{f}-{s}' for f in ['buttercup', 'iris', 'waterlily', 'orchid'] for s in stages]),
    '26-swamp-things': (4, 3, ['seed-buttercup', 'seed-iris', 'seed-waterlily', 'seed-orchid', 'frog', 'frog-leap', 'floodwave', 'plot-swamp', 'iceblock', 'flare', 'power-raincall', 'firelily-bag']),
    '27-last-boss-poses': (4, 2, ['fox-run', 'fox-crouch', 'fox-hurt', 'fox-calm', 'king-rage', 'king-gather', 'king-hurt', 'king-calm']),
    '28-volcano-flowers': (5, 4, [f'{f}-{s}' for f in ['emberdaisy', 'firetulip', 'ashlily', 'lavarose'] for s in stages]),
    '29-sky-flowers': (5, 4, [f'{f}-{s}' for f in ['cloudpuff', 'bluebell', 'edelweiss', 'starorchid'] for s in stages]),
    '30-boss-plants': (5, 2, [f'{f}-{s}' for f in ['waterbell', 'mirror'] for s in stages]),
    '31-volcano-and-sky-things': (5, 4, ['seed-emberdaisy', 'seed-firetulip', 'seed-ashlily', 'seed-lavarose', 'lotus-bag', 'seed-cloudpuff', 'seed-bluebell', 'seed-edelweiss', 'seed-starorchid', 'waterbell-bag', 'plot-lava', 'plot-stone', 'plot-volcano', 'ashcloud', 'mirror-bag', 'plot-sky', 'gust', 'popcloud', 'peg', 'trophy']),
}
# A placeholder borrows a finished sprite of the same thing when there is one.
BORROW = {'shop-poppy': 'seed-poppy', 'shop-sunflower': 'seed-sunflower', 'shop-rose': 'seed-rose', 'shop-land1': 'plot-dry', 'shop-land2': 'plot-dry', 'shop-land3': 'plot-dry', 'shop-land4': 'plot-dry', 'shop-green': 'cover-green', 'shop-planter': 'seed-hybrid', 'shop-gloves': 'golden', 'shop-cart': 'market', 'queen-fly': 'locust-awake', 'queen-eat': 'locust-awake', 'queen-hurt': 'locust-awake', 'queen-calm': 'locust-calm', 'glasshouse': 'cover-green', 'pitcher-bag': 'seed-pitcher', 'seed-marigold': 'seed-daisy', 'seed-cactus': 'seed-lotus', 'seed-aloe': 'seed-firelily', 'seed-desertrose': 'seed-rose', 'heatwave': 'flame', 'plot-parched': 'plot-burnt', 'frostcloud': 'ice', 'plot-sand': 'plot-dry',
          **{f'{a}-{s}': f'{b}-{s}' for a, b in [('marigold', 'sunflower'), ('cactus', 'poppy'), ('aloe', 'sunflower'), ('desertrose', 'rose'), ('buttercup', 'daisy'), ('iris', 'poppy'), ('waterlily', 'sunflower'), ('orchid', 'rose')] for s in stages},
          **{f'widow-{p}': 'widow-awake' for p in ['weave', 'cast', 'hurt']}, **{f'mire-{p}': 'mire-awake' for p in ['croak', 'splash', 'hurt']}, 'seed-buttercup': 'seed-daisy', 'seed-iris': 'seed-hybrid', 'seed-waterlily': 'seed-lotus', 'seed-orchid': 'seed-rose', 'frog': 'mire-awake', 'frog-leap': 'mire-awake', 'floodwave': 'splash', 'plot-swamp': 'plot-dry', 'iceblock': 'ice', 'flare': 'flame', 'power-raincall': 'raincloud', 'firelily-bag': 'seed-firelily', 'shop-sprinkler': 'sprinkler', 'shop-stall': 'stall', 'shop-hive': 'beehive', 'power-bees': 'pip-happy', 'power-rain': 'raincloud', 'power-phoenix': 'flame', 'power-burst': 'mystery', 'passive-tree': 'tree'}
BACKDROPS = {'12-meadow-field': '#8fc93a', '13-desert-field': '#f0b074', '14-swamp-field': '#7fa63a', '15-volcano-field': '#4a3038', '16-sky-field': '#b9cdf5', '17-sunroom': '#f3c987', '18-title-art': '#8fc9e8', '22-title-tall': '#8fc9e8', '32-eternal-field': '#8fc93a'}


def font(size):
    for p in ['/System/Library/Fonts/Supplemental/Arial Rounded Bold.ttf', '/System/Library/Fonts/Helvetica.ttc']:
        if Path(p).exists():
            return ImageFont.truetype(p, size)
    return ImageFont.load_default(size)


def cut(path, cols, rows, names):
    """Gives every blob of pixels to the cell holding its centre, so a leaf that leans over a cell edge is kept."""
    im = Image.open(path).convert('RGBA')
    a = np.array(im)
    a[..., 3][a[..., 3] < 24] = 0
    labels, n = ndimage.label(a[..., 3] > 60, structure=np.ones((3, 3)))
    cw, ch = im.width / cols, im.height / rows
    centres = ndimage.center_of_mass(labels > 0, labels, range(1, n + 1))
    sizes = ndimage.sum(labels > 0, labels, range(1, n + 1))
    owner = np.full(n + 1, -1)
    for i, ((y, x), size) in enumerate(zip(centres, sizes), 1):
        if size >= 30:
            owner[i] = min(rows - 1, int(y / ch)) * cols + min(cols - 1, int(x / cw))
    grown = ndimage.grey_dilation(labels, size=(5, 5))
    cell = owner[np.where(labels > 0, labels, grown)]
    out = {}
    for i, name in enumerate(names):
        mask = cell == i
        if not mask.any():
            raise SystemExit(f'{path.name}: nothing found for {name}')
        ys, xs = np.where(mask)
        box = (xs.min(), ys.min(), xs.max() + 1, ys.max() + 1)
        b = a.copy(); b[~mask] = 0
        out[name] = (Image.fromarray(b).crop(box), (box[2] - box[0]) / ch, (box[3] - box[1]) / ch)
    return out


def draw(name):
    """Simple stand-ins for things the game already shows; anything else is a labelled tile."""
    S = 1024
    im = Image.new('RGBA', (S, S)); d = ImageDraw.Draw(im)
    def e(x, y, rx, ry, c): d.ellipse((x - rx, y - ry, x + rx, y + ry), fill=c)
    def r(x0, y0, x1, y1, c, k=60): d.rounded_rectangle((x0, y0, x1, y1), k, fill=c)
    if name in ('shop-can', 'tool-can'):
        d.arc((560, 260, 940, 760), 270, 90, fill='#3f7fae', width=70)
        d.polygon([(330, 620), (60, 330), (130, 270), (400, 480)], fill='#4b92c4'); e(95, 300, 85, 85, '#6fb1dc')
        r(300, 350, 760, 860, '#5aa2d3', 110); e(530, 360, 230, 70, '#3f7fae'); r(360, 480, 430, 780, '#8cc4e8', 35)
    elif name == 'shop-soil':
        d.polygon([(200, 330), (824, 330), (900, 900), (124, 900)], fill='#c99a62'); r(180, 250, 844, 390, '#a87a46', 70); e(512, 250, 300, 110, '#6b4630')
        e(400, 210, 60, 45, '#835a3f'); r(490, 520, 534, 760, '#4f8f3a', 20); e(430, 540, 95, 55, '#74b650'); e(594, 540, 95, 55, '#86c75f')
    elif name in ('shop-basket', 'basket'):
        d.arc((200, 90, 824, 900), 180, 360, fill='#a06a38', width=56)
        for x, c in ((330, '#e8504a'), (512, '#fff6e6'), (690, '#f5b83a')):
            for k in range(6): e(x + 62 * math.cos(k * 1.047), 440 + 62 * math.sin(k * 1.047), 56, 56, c)
            e(x, 440, 40, 40, '#8a5a2c' if c != '#fff6e6' else '#f5b83a')
        d.polygon([(130, 500), (894, 500), (780, 900), (244, 900)], fill='#c98f52'); r(100, 470, 924, 580, '#b37a40', 55)
        for x in range(260, 800, 110): r(x, 600, x + 40, 860, '#b37a40', 20)
    elif name in ('shop-vane', 'vane'):
        r(480, 330, 544, 940, '#8a6a4a', 30); r(200, 420, 824, 470, '#c9a062', 25); d.polygon([(900, 445), (780, 370), (780, 520)], fill='#e07a3a'); d.polygon([(120, 370), (260, 445), (120, 520)], fill='#e07a3a')
        e(512, 250, 130, 100, '#e8604a'); d.polygon([(600, 200), (740, 230), (610, 270)], fill='#f5b83a'); e(430, 160, 60, 60, '#c9423a'); e(560, 220, 18, 18, '#3a2620')
    elif name == 'shop-compost':
        r(200, 380, 824, 900, '#9a6b42', 60)
        for y in (470, 610, 750): r(200, y, 824, y + 30, '#7d5434', 10)
        e(512, 370, 320, 120, '#5e3f2c')
        for x, y, c in ((340, 300, '#86c75f'), (520, 250, '#e8a03a'), (680, 310, '#6aa84a')): e(x, y, 110, 60, c)
    elif name == 'rabbit':
        e(250, 640, 90, 90, '#fff3c0'); e(430, 640, 270, 210, '#f7bd3c'); e(380, 720, 190, 130, '#e09a24'); e(700, 440, 170, 150, '#f7bd3c')
        for x, a in ((600, -22), (720, -8)):
            ear = Image.new('RGBA', (S, S)); k = ImageDraw.Draw(ear); k.ellipse((x - 58, 60, x + 58, 400), fill='#f7bd3c'); k.ellipse((x - 26, 120, x + 26, 360), fill='#ff9fb0'); im.alpha_composite(ear.rotate(-a, center=(x, 380)))
        e(740, 410, 34, 40, '#2a1a1c'); e(752, 396, 12, 14, '#ffffff'); e(862, 460, 26, 20, '#ff7f9b'); e(700, 520, 60, 34, '#ffe08a')
        e(620, 850, 110, 46, '#f7bd3c'); e(330, 860, 150, 50, '#f7bd3c')
    elif name == 'sun':
        for k in range(12):
            a = k * math.pi / 6; far = 500 if k % 2 else 440
            d.polygon([(512 + far * math.cos(a), 512 + far * math.sin(a)), (512 + 300 * math.cos(a + .2), 512 + 300 * math.sin(a + .2)), (512 + 300 * math.cos(a - .2), 512 + 300 * math.sin(a - .2))], fill='#ff9d2e')
        e(512, 512, 310, 310, '#f7a92c'); e(512, 500, 280, 280, '#ffd24a'); e(420, 400, 90, 70, '#fff3b8')
        for x in (410, 614): e(x, 490, 32, 46, '#4a2a18')
        for x in (330, 694): e(x, 580, 50, 32, '#ff8a6a')
        d.arc((420, 510, 604, 670), 15, 165, fill='#4a2a18', width=26)
    elif name == 'shop-ribbon':
        for s in (-1, 1): d.polygon([(512, 430), (512 + s * 430, 200), (512 + s * 430, 640)], fill='#e0486a'); d.polygon([(512, 470), (512 + s * 90, 470), (512 + s * 260, 920), (512 + s * 90, 860)], fill='#c93457')
        e(512, 430, 110, 110, '#ff7f9b')
    elif name == 'shop-book':
        r(150, 120, 874, 920, '#8a4a2c', 60); r(230, 170, 840, 870, '#fff1d0', 30); r(150, 120, 270, 920, '#a85f38', 40)
        for y in (330, 470, 610): r(350, y, 740, y + 50, '#c9a062', 15)
        e(545, 760, 70, 70, '#f7bd3c')
    elif name == 'shop-bucket':
        d.arc((220, 60, 804, 720), 180, 360, fill='#8f979c', width=44); d.polygon([(190, 380), (834, 380), (730, 920), (294, 920)], fill='#d9503f')
        e(512, 380, 322, 100, '#b03c2e'); e(512, 385, 275, 76, '#6fb9e6'); d.polygon([(512, 520), (610, 700), (414, 700)], fill='#fff1dc'); e(512, 730, 100, 95, '#fff1dc')
    elif name == 'power-pollinate':
        e(512, 512, 480, 480, '#f7c64a'); e(512, 512, 420, 420, '#ffe08a')
        for k in range(8): e(512 + 190 * math.cos(k * .785), 540 + 190 * math.sin(k * .785), 100, 100, '#fffaf0')
        e(512, 540, 130, 130, '#e8923a'); e(720, 270, 110, 80, '#f5b83a'); r(690, 195, 720, 345, '#4a3222', 15); r(750, 200, 778, 340, '#4a3222', 14); e(690, 190, 60, 80, '#fdfdfd')
    elif name.startswith('jar'):
        full = {'jar-empty': 0, 'jar-half': .5}.get(name, 1)
        r(200, 230, 824, 940, '#cfe9ee', 150)
        if full: r(240, int(900 - 560 * full), 784, 900, '#f5b83a', 110)
        r(290, 330, 350, 780, '#ffffff', 30); r(230, 140, 794, 270, '#b37a40', 50)
        if name == 'jar-over':
            for x in (300, 450, 600, 740): e(x, 130, 95, 95, '#f5b83a'); e(x, 130, 55, 55, '#ffd876')
    elif name == 'coin':
        e(512, 512, 440, 440, '#d18f1f'); e(512, 490, 420, 420, '#f7bd3c'); e(512, 490, 320, 320, '#ffd876')
        for k in range(5): e(512 + 110 * math.sin(k * 1.257), 490 - 110 * math.cos(k * 1.257), 82, 82, '#e8a52c')
        e(512, 490, 60, 60, '#fff1c4')
    elif name == 'mark-water':
        d.polygon([(512, 90), (790, 600), (234, 600)], fill='#2f86c9'); e(512, 640, 300, 290, '#2f86c9'); d.polygon([(512, 210), (720, 610), (304, 610)], fill='#6cc0f5'); e(512, 640, 230, 220, '#6cc0f5'); e(420, 640, 55, 90, '#e2f5ff')
    elif name == 'glow':
        g = np.zeros((S, S, 4), np.uint8); y, x = np.mgrid[:S, :S]; k = np.clip(1 - np.hypot(x - 512, y - 512) / 500, 0, 1) ** 2
        g[..., :3] = 255; g[..., 3] = (k * 255).astype(np.uint8); im = Image.fromarray(g)
    elif name == 'dot':
        e(512, 512, 480, 480, '#ffffff')
    elif name == 'streak':
        e(512, 512, 60, 490, '#ffffff')
    else:
        r(40, 40, 984, 984, '#e9d3ad', 160); r(80, 80, 944, 944, '#fbeed3', 130)
        words = name.replace('-', '\n'); d.multiline_text((512, 470), words, font=font(150), fill='#7a5230', anchor='mm', align='center', spacing=20)
        d.text((512, 860), 'placeholder', font=font(80), fill='#b08a5c', anchor='mm')
    return im.crop(im.getbbox()) if name in ('glow', 'dot', 'streak') else pixelate(im)


def pixelate(im, n=52):
    """Turns a smooth drawing into chunky pixels with a dark outline, to sit beside the pixel art."""
    small = np.array(im.convert('RGBa').resize((n - 4, n - 4), Image.BOX).convert('RGBA'))
    a = np.zeros((n, n, 4), np.uint8); a[2:-2, 2:-2] = small
    solid = a[..., 3] > 110
    rgb = np.where(solid[..., None], (a[..., :3] // 20) * 20 + 8, 0)
    edge = ndimage.binary_dilation(solid) & ~solid
    out = np.zeros_like(a); out[..., :3] = rgb; out[..., 3] = (solid | edge) * 255; out[edge, :3] = (38, 24, 24)
    big = Image.fromarray(out).resize((1024, 1024), Image.NEAREST)
    return big.crop(big.getbbox())


def meadow():
    """Placeholder Meadow: tiled grass, a hill line and a border made from the finished sprites."""
    rng = np.random.default_rng(4); w, h = 256, 171
    g = np.zeros((h, w, 3), np.uint8); g[:] = (118, 186, 60)
    yy, xx = np.mgrid[:h, :w]
    patch = ndimage.gaussian_filter(rng.random((h, w)), 7); g[patch > np.percentile(patch, 68)] = (126, 196, 66); g[patch < np.percentile(patch, 24)] = (108, 176, 54)
    for _ in range(420):
        x, y = rng.integers(2, w - 3), rng.integers(26, h - 3); c = (86, 152, 44) if rng.random() < .6 else (150, 214, 84)
        g[y, x - 1] = c; g[y - 1, x] = c; g[y, x + 1] = c
    sky = yy < 14 + 3 * np.sin(xx / 17) + 2 * np.sin(xx / 7); far = yy < 20 + 4 * np.sin(xx / 29 + 2)
    g[far] = (92, 164, 74); g[sky] = (142, 208, 240)
    im = Image.fromarray(g).resize((1536, 1026), Image.NEAREST).crop((0, 0, 1536, 1024)).convert('RGBA')
    spots = [(x, 110 + rng.integers(-10, 16)) for x in range(20, 1536, 150)] + [(x, 1010 + rng.integers(-14, 14)) for x in range(30, 1536, 118)]
    spots += [(rng.integers(10, 80), y) for y in range(230, 960, 120)] + [(rng.integers(1456, 1526), y) for y in range(230, 960, 120)]
    kinds = ['daisy-bloom', 'poppy-bloom', 'tree', 'rose-bloom', 'sunflower-bloom', 'daisy-growing', 'tree']
    for i, (x, y) in enumerate(sorted(spots, key=lambda s: s[1])):
        k = 'tree' if y < 140 else kinds[(i * 5) % 7]
        s = sprites[k][0]; f = (170 if k == 'tree' else 96) / s.height
        s = s.resize((round(s.width * f), round(s.height * f)), Image.NEAREST); im.alpha_composite(s, (max(0, min(1536 - s.width, int(x - s.width / 2))), max(0, min(1024 - s.height, int(y - s.height + 14)))))
    return im.convert('RGB')


sprites, stand_ins = {}, []
pool = ThreadPoolExecutor(8)
found = [s for s in SHEETS if (SRC / f'{s}.png').exists()]
for part in pool.map(lambda s: cut(SRC / f'{s}.png', *SHEETS[s]), found):
    sprites.update(part)
stand_ins += [n for s in SHEETS if s not in found for n in SHEETS[s][2]]
for name in stand_ins:
    if BORROW.get(name) in sprites:
        sprites[name] = sprites[BORROW[name]]
todo = [n for n in stand_ins if n not in sprites] + ['mark-water', 'glow', 'dot', 'streak', 'vane', 'tool-can']
for name, im in zip(todo, pool.map(draw, todo)):
    sprites[name] = (im, im.width / 1024, im.height / 1024)

for f in ['pitcher', 'firelily', 'lotus']:
    sprites[f'{f}-growing'] = sprites[f'{f}-sprout']
unique = {id(v[0]): v[0] for v in sprites.values()}
cols = math.ceil(math.sqrt(len(unique))); rows = math.ceil(len(unique) / cols)
atlas = Image.new('RGBA', (cols * CELL, rows * CELL)); place = {}
for i, (key, im) in enumerate(unique.items()):
    k = min((CELL - 12) / im.width, (CELL - 12) / im.height)
    small = im.convert('RGBa').resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS).convert('RGBA')
    x, y = (i % cols) * CELL + 6, (i // cols) * CELL + 6
    atlas.paste(small, (x, y)); place[key] = (x, y, small.width, small.height)
OUT.mkdir(parents=True, exist_ok=True)
atlas.save(OUT / 'atlas.webp', quality=86, method=4)
(OUT / 'atlas.json').write_text(json.dumps({'style': STYLE, 'size': atlas.size, 'sprites': {n: [*place[id(v[0])], round(v[1], 3), round(v[2], 3)] for n, v in sprites.items()}}))

def backdrop(item):
    name, colour = item
    p = SRC / f'{name}.png'
    if p.exists():
        im = Image.open(p).convert('RGB')
    elif name == '12-meadow-field':
        im = meadow(); stand_ins.append(name)
    else:
        im = Image.new('RGB', (1536, 1024), colour); d = ImageDraw.Draw(im)
        d.ellipse((150, 120, 1386, 940), fill=tuple(min(255, v + 22) for v in im.getpixel((0, 0))))
        d.text((768, 60), f'placeholder: {name[3:]}', font=font(44), fill='#ffffff', anchor='mm'); stand_ins.append(name)
    im.save(OUT / f'{name[3:]}.webp', quality=86, method=4)


list(pool.map(backdrop, BACKDROPS.items()))
sprites['daisy-bloom'][0].crop((0, 0, sprites['daisy-bloom'][0].width, int(sprites['daisy-bloom'][0].height * .62))).resize((64, 64), Image.NEAREST).save(OUT / 'icon.png')
logo = SRC / '23-title-logo.png'
if logo.exists():
    im = Image.open(logo).convert('RGBA'); im = im.crop(im.getchannel('A').point(lambda v: 255 * (v > 40)).getbbox()); im.thumbnail((1280, 1280)); im.save(OUT / 'logo.webp', quality=92, method=4)
print(f'{STYLE}: {len(sprites)} sprites, atlas {atlas.size}, {(OUT / "atlas.webp").stat().st_size // 1024} KB; {len(stand_ins)} placeholders')
