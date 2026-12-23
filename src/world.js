// Draws the farm with three.js: flat pixel sprites under an orthographic camera, sorted by row.
import * as THREE from 'three';
import { GARDENS, QUEEN, VISITORS, SIZE, STAGE_NAME, BLOOM } from './config.js';

const PITCH = 1.5;
const rowOf = i => Math.floor(i / SIZE), colOf = i => i % SIZE;
export const plotX = i => (colOf(i) - 2) * PITCH, plotY = i => (2 - rowOf(i)) * PITCH;

const spriteVert = `
uniform vec4 rect; uniform float sway; varying vec2 vUv;
void main() {
  vUv = rect.xy + uv * rect.zw;
  vec4 p = modelMatrix * vec4(position, 1.);
  p.x += sway * uv.y * uv.y;
  gl_Position = projectionMatrix * viewMatrix * p;
}`;
const spriteFrag = `
uniform sampler2D map; uniform vec4 tint; uniform float flash; uniform float grey; varying vec2 vUv;
void main() {
  vec4 c = texture2D(map, vUv);
  c.rgb = mix(c.rgb, vec3(dot(c.rgb, vec3(.3, .59, .11))), grey);
  c.rgb = mix(c.rgb * tint.rgb, vec3(c.a), flash);
  gl_FragColor = c * tint.a;
}`;
const skyFrag = `
uniform float time, storm, rain, fire, fireSide, flash, aspect, warm, frost; varying vec2 vUv;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.5); }
void main() {
  vec3 col = vec3(0.); float a = 0.;
  float edge = 1. - smoothstep(0., .25 + storm * 1.1, vUv.x);
  float dark = storm * (.2 + .45 * edge);
  col = vec3(.09, .12, .24) * dark; a = dark;
  vec2 q = floor(vec2(vUv.x * aspect, vUv.y) * 150.);
  float lane = hash(vec2(q.x + floor(q.y * .18), 3.));
  float drop = fract(q.y / 150. * 1.6 + time * (1.7 + lane) + lane * 7.);
  float wet = step(1. - rain * .16, lane) * step(.86, drop) * rain;
  col += vec3(.62, .8, 1.) * wet * .55; a += wet * .3;
  float side = mix(vUv.x, 1. - vUv.x, fireSide);
  float glow = fire * pow(max(0., 1. - side * 2.2), 2.) * (.8 + .2 * sin(time * 9.));
  float rim = fire * pow(max(abs(vUv.x - .5), abs(vUv.y - .5)) * 2., 9.) * .5;
  col += vec3(.95, .27, .03) * (glow + rim) * .8; a += (glow + rim) * .7;
  col += vec3(1., .82, .3) * warm * .12;
  float ice = frost * smoothstep(.32, .75, max(abs(vUv.x - .5), abs(vUv.y - .5)) + .04 * hash(floor(vUv * vec2(aspect, 1.) * 60.)));
  col += vec3(.75, .92, 1.) * ice * .55 + vec3(.05, .1, .22) * frost * .3; a += ice * .45 + frost * .22;
  col += vec3(.9, .95, 1.) * flash; a = max(a, flash);
  gl_FragColor = vec4(col, min(a, 1.));
}`;
const bits = {
  vert: `
attribute vec4 place, look, rect; attribute vec4 tone; varying vec2 vUv; varying vec4 vTone; varying float vAdd;
void main() {
  float c = cos(look.x), s = sin(look.x);
  vec2 p = mat2(c, s, -s, c) * (position.xy * place.zw);
  vUv = rect.xy + uv * rect.zw; vTone = tone; vAdd = look.y;
  gl_Position = projectionMatrix * viewMatrix * vec4(place.xy + p, 0., 1.);
}`,
  frag: `
uniform sampler2D map; varying vec2 vUv; varying vec4 vTone; varying float vAdd;
void main() { vec4 c = texture2D(map, vUv); c.rgb *= vTone.rgb; c *= vTone.a; gl_FragColor = vec4(c.rgb, c.a * (1. - vAdd)); }`,
};
const premultiplied = { transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
const MAX_BITS = 700;

export async function loadArt() {
  const base = import.meta.env.BASE_URL + 'art/';
  const loader = new THREE.TextureLoader();
  const [data, map, ...fields] = await Promise.all([fetch(base + 'atlas.json').then(r => r.json()), loader.loadAsync(base + 'atlas.webp'), ...GARDENS.slice(1).map(g => loader.loadAsync(`${base}${g.field}.webp`))]);
  map.premultiplyAlpha = true; for (const t of [map, ...fields]) t.magFilter = THREE.NearestFilter;
  return { ...data, url: base + 'atlas.webp', map, fields: [null, ...fields] };
}

export class World {
  constructor(canvas, art) {
    this.art = art; this.time = 0; this.calmMotion = false; this.shake = 0; this.flash = 0; this.fly = []; this.bits = [];
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false });
    this.gl.outputColorSpace = THREE.LinearSRGBColorSpace; // art is shown exactly as painted
    this.scene = new THREE.Scene(); this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -10, 10);
    this.quad = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
    this.sky = { storm: 0, rain: 0, fire: 0, fireSide: 0, warm: 0, frost: 0 };

    this.field = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
      uniforms: { map: { value: art.fields[1] }, rect: { value: new THREE.Vector4(0, 0, 1, 1) }, sway: { value: 0 }, tint: { value: new THREE.Vector4(0.9, 0.9, 0.9, 1) }, flash: { value: 0 }, grey: { value: 0.6 } },
      vertexShader: spriteVert, fragmentShader: spriteFrag, depthTest: false, depthWrite: false,
    }));
    this.field.renderOrder = 0; this.scene.add(this.field);

    this.plots = Array.from({ length: SIZE * SIZE }, (_, i) => {
      const order = 100 + rowOf(i) * 20, x = plotX(i), y = plotY(i);
      const p = { soil: this.sprite('plot-locked', order), ring: this.sprite('dot', order + 1), plant: this.sprite('daisy-sprout', order + 21), cover: this.sprite('cover-straw', order + 23), fire: this.sprite('flame', order + 24), mark: this.sprite('mark-water', 400), pop: 0, key: '' };
      this.put(p.soil, x, y - 0.72, 1.46); this.put(p.ring, x, y - 0.2, 0.1);
      return p;
    });
    this.cursor = this.sprite('dot', 99);
    this.props = {
      hive: this.prop('beehive', -5.1, 0.4, 1.6), stall: this.prop('stall', -5.2, -2.7, 1.9), sprinkler: this.prop('sprinkler', 5.05, 0.5, 1.5),
    };
    this.gardener = this.sprite('gardener', 300); this.jobTag = this.sprite('mark-water', 401);
    this.visitor = this.sprite('rabbit', 450); this.halo = this.sprite('glow', 449); this.halo.material.uniforms.tint.value.set(1, 0.85, 0.35, 0.7);
    this.queen = this.sprite('queen-fly', 470); this.shade = this.sprite('dot', 97); this.queenAt = { x: 0, y: 6 }; this.hurt = 0; this.frogs = Array.from({ length: 12 }, () => this.sprite('frog', 300)); this.domeGlow = this.sprite('glow', 480);
    this.friends = [['queen', -4.9, 1.7], ['widow', 5, 1.8], ['mire', -5, -0.3], ['fox', 5, -0.2], ['king', -4.9, -2.4]].map(([who, x, y]) => { const m = this.sprite(`${who}-calm`, 300); this.put(m, x, y, 1.75); m.userData.tall = m.scale.y; m.visible = false; return m; });
    this.zone = Array.from({ length: 9 }, () => this.sprite('dot', 98));
    this.makeBits();
    this.skyMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: Object.fromEntries(['time', 'storm', 'rain', 'fire', 'fireSide', 'flash', 'aspect', 'warm', 'frost'].map(k => [k, { value: 0 }])),
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: skyFrag, ...premultiplied,
    }));
    this.skyMesh.renderOrder = 900; this.skyMesh.frustumCulled = false; this.scene.add(this.skyMesh);
  }

  // ---- building blocks ----
  rect(name) {
    const s = this.art.sprites[name], [W, H] = this.art.size;
    if (!s) throw new Error(`No sprite named ${name}`);
    return [s[0] / W, 1 - (s[1] + s[3]) / H, s[2] / W, s[3] / H];
  }
  sprite(name, order) {
    const m = new THREE.Mesh(this.quad, new THREE.ShaderMaterial({
      uniforms: { map: { value: this.art.map }, rect: { value: new THREE.Vector4() }, sway: { value: 0 }, tint: { value: new THREE.Vector4(1, 1, 1, 1) }, flash: { value: 0 }, grey: { value: 0 } },
      vertexShader: spriteVert, fragmentShader: spriteFrag, side: THREE.DoubleSide, ...premultiplied,
    }));
    m.renderOrder = order; m.visible = false; m.frustumCulled = false; this.scene.add(m); this.show(m, name);
    return m;
  }
  show(m, name) { if (m.userData.name !== name) { m.userData.name = name; m.material.uniforms.rect.value.set(...this.rect(name)); } }
  put(m, x, y, width) { const s = this.art.sprites[m.userData.name]; m.position.set(x, y, 0); m.scale.set(width, width * s[3] / s[2], 1); m.visible = true; }
  tint(m, r, g, b, a = 1) { m.material.uniforms.tint.value.set(r, g, b, a); }
  prop(name, x, y, width) { const m = this.sprite(name, 100 + Math.round((3 - y) / PITCH) * 20); this.put(m, x, y, width); m.visible = false; return m; }

  makeBits() {
    const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1);
    g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv);
    this.bitData = {};
    for (const k of ['place', 'look', 'rect', 'tone']) { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX_BITS * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); this.bitData[k] = a; }
    this.bitMesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { map: { value: this.art.map } }, vertexShader: bits.vert, fragmentShader: bits.frag, ...premultiplied }));
    this.bitMesh.frustumCulled = false; this.bitMesh.renderOrder = 500; this.scene.add(this.bitMesh);
  }
  /** One small moving picture. Speeds are per second; `to` makes it fly to a point. */
  bit(name, x, y, o = {}) {
    if (this.bits.length >= MAX_BITS) this.bits.shift();
    const s = this.art.sprites[name];
    this.bits.push({ rect: this.rect(name), aspect: s[3] / s[2], x, y, x0: x, y0: y, vx: 0, vy: 0, pull: 0, life: 0.6, age: 0, size: 0.3, grow: 0, rot: 0, spin: 0, add: 0, tone: [1, 1, 1], alpha: 1, ...o });
  }
  burst(name, x, y, n, o = {}) {
    if (this.calmMotion) n = Math.ceil(n / 3);
    for (let k = 0; k < n; k++) {
      const a = Math.random() * Math.PI * 2, v = (o.speed ?? 2) * (0.4 + Math.random() * 0.8);
      this.bit(name, x, y, { ...o, vx: Math.cos(a) * v, vy: Math.sin(a) * v + (o.lift ?? 1), rot: Math.random() * 6, spin: (Math.random() - 0.5) * 6, size: (o.size ?? 0.2) * (0.7 + Math.random() * 0.6), life: (o.life ?? 0.6) * (0.7 + Math.random() * 0.6) });
    }
  }

  // ---- camera ----
  /** `free` is the part of the window, in pixels, that menus do not cover. */
  layout(w, h, free) {
    this.w = w; this.h = h; this.gl.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); this.gl.setSize(w, h, false);
    const u = this.unit = Math.min(free.w / 8, free.h / 8.5);
    const vw = w / u, vh = h / u;
    this.home = { x: (w / 2 - (free.x + free.w / 2)) / u, y: 0.3 + ((free.y + free.h / 2) - h / 2) / u };
    Object.assign(this.camera, { left: -vw / 2, right: vw / 2, top: vh / 2, bottom: -vh / 2 }); this.camera.updateProjectionMatrix();
    const need = Math.max(vw + 2 * Math.abs(this.home.x), (vh + 2 * Math.abs(this.home.y)) * 1.5, 16.5) + 0.4;
    this.field.scale.set(need, need / 1.5, 1);
    for (const p of [...Object.values(this.props), ...this.friends]) p.userData.fits = Math.abs(p.position.x - this.home.x) < vw / 2 - 0.4;
    this.skyMesh.material.uniforms.aspect.value = w / h;
  }
  toWorld(px, py) { return { x: this.home.x + (px - this.w / 2) / this.unit, y: this.home.y - (py - this.h / 2) / this.unit }; }
  toScreen(x, y) { return { x: (x - this.home.x) * this.unit + this.w / 2, y: this.h / 2 - (y - this.home.y) * this.unit }; }
  plotAt(px, py) {
    const { x, y } = this.toWorld(px, py), c = Math.round(x / PITCH + 2), r = Math.round(2 - y / PITCH);
    return r >= 0 && r < SIZE && c >= 0 && c < SIZE ? r * SIZE + c : -1;
  }

  // ---- reactions ----
  react(type, d, basket) {
    const at = d.i !== undefined ? [plotX(d.i), plotY(d.i)] : [0, 0], p = this.plots[d.i];
    if (type === 'plant') { p.pop = 1; this.burst('dot', at[0], at[1] - 0.4, 7, { tone: [0.45, 0.29, 0.18], size: 0.12, speed: 1.4, pull: -7, life: 0.45 }); }
    if (type === 'water' || type === 'douse') for (const i of d.all) {
      this.bit('splash', plotX(i), plotY(i) - 0.1, { size: 0.7, grow: 0.9, life: 0.35 }); this.burst('dot', plotX(i), plotY(i), 8, { tone: [0.45, 0.78, 1], size: 0.1, pull: -9, life: 0.45, lift: 1.8 }); this.plots[i].pop = 0.6;
      if (type === 'douse') this.burst('smoke', plotX(i), plotY(i), 4, { size: 0.5, speed: 0.6, life: 0.9, alpha: 0.8 });
    }
    if (type === 'stage' && d.stage <= BLOOM) { p.pop = 1; if (d.stage === BLOOM) this.burst('sparkle', at[0], at[1] + 0.5, 3, { size: 0.35, speed: 1, life: 0.6 }); }
    if (type === 'harvest') {
      const gold = d.quality === 'golden', to = basket && this.toWorld(basket.x, basket.y);
      this.bit(gold ? 'golden' : `${d.kind}-${d.quality}`, at[0], at[1] + 0.2, { size: 1, grow: -0.9, life: 0.55, to });
      this.burst('petals', at[0], at[1] + 0.4, gold ? 9 : 4, { size: 0.32, speed: 1.6, pull: -3, life: 0.7 });
      if (gold) this.burst('sparkle', at[0], at[1] + 0.3, 14, { size: 0.45, speed: 3, life: 1 });
    }
    if (type === 'pollinate') { this.burst('sparkle', at[0], at[1] + 0.3, 12, { size: 0.4, speed: 2.4, life: 0.8 }); p.pop = 1.4; }
    if (type === 'strike') {
      if (this.sky.frost > 0.3) { this.burst('ice', at[0], at[1], 4, { size: 0.5, speed: 2, pull: -6, life: 0.6 }); this.shake = 0.5; return; }
      this.bit('bolt', at[0], at[1] + 1.1, { size: 1.5, life: 0.28 }); this.bit('glow', at[0], at[1], { size: 4, life: 0.25, add: 1, tone: [1, 0.95, 0.6] });
      this.burst('dot', at[0], at[1], 10, { tone: d.safe ? [0.95, 0.85, 0.45] : [0.4, 0.28, 0.18], size: 0.13, speed: 3, pull: -8, life: 0.5 });
      this.shake = 1; this.flash = 1;
    }
    if (type === 'ignite') { this.burst('flame-small', at[0], at[1] + 0.2, 6, { size: 0.35, speed: 1.6, life: 0.5 }); this.shake = Math.max(this.shake, 0.4); }
    if (type === 'spared') { this.burst('sparkle', at[0], at[1] + 0.3, 8, { size: 0.4, speed: 2, life: 0.8 }); p.pop = 1; }
    if (type === 'snap') { this.burst('petals', plotX(d.at), plotY(d.at) + 0.6, 10, { size: 0.4, speed: 3, pull: -4, life: 0.8 }); this.bit('pitcher-bloom', at[0], at[1], { size: 1.3, life: 0.25, to: { x: plotX(d.at), y: plotY(d.at) + 0.5 } }); this.hurt = 0.6; this.shake = 0.8; }
    if (type === 'flare') {
      this.bit('flare', at[0], at[1], { size: 1, grow: 3.2, life: 0.45 }); this.bit('glow', at[0], at[1], { size: 5, life: 0.3, add: 1, tone: [1, 0.6, 0.25] }); this.burst('flame-small', at[0], at[1], 8, { size: 0.35, speed: 3, life: 0.5 });
      for (const i of d.all) { this.bit('splash', plotX(i), plotY(i), { size: 0.7, grow: 0.8, life: 0.4 }); this.burst('ice', plotX(i), plotY(i), 3, { size: 0.35, speed: 2.4, pull: -7, life: 0.5 }); this.plots[i].pop = 1; }
      this.hurt = 0.6; this.shake = 0.6;
    }
    if (type === 'freeze') { for (const i of d.all) this.burst('ice', plotX(i), plotY(i), 3, { size: 0.35, speed: 1.6, pull: -5, life: 0.5 }); this.shake = 0.35; }
    if (type === 'frog-hop' || type === 'shoo' || type === 'frog-gone') { if (type === 'shoo') this.burst('dot', at[0], at[1], 6, { tone: [0.5, 0.85, 0.4], size: 0.12, speed: 2.4, pull: -7, life: 0.4 }); else this.bit('frog-leap', at[0], at[1], { size: 1, life: 0.45, to: d.to !== undefined ? { x: plotX(d.to), y: plotY(d.to) } : { x: at[0] < 0 ? -7 : 7, y: at[1] - 1 } }); }
    if (type === 'frogs-land') for (const i of d.all) this.bit('frog-leap', plotX(i) + 1.5, plotY(i) + 2, { size: 1, life: 0.35, to: { x: plotX(i), y: plotY(i) } });
    if (type === 'flood-rise') for (let c = 0; c < SIZE; c++) this.bit('floodwave', (c - 2) * PITCH, (2 - d.row) * PITCH - 0.2, { size: 1.1, vy: 0.5, life: 0.7 });
    if (type === 'drain') for (const i of d.all) { this.bit('splash', plotX(i), plotY(i) - 0.1, { size: 0.9, grow: 0.7, life: 0.4 }); this.burst('dot', plotX(i), plotY(i), 6, { tone: [0.45, 0.78, 1], size: 0.11, speed: 2.4, pull: -9, life: 0.5 }); }
    if (type === 'rain-call') { this.sky.rain = 1; for (let i = 0; i < 25; i++) { this.bit('splash', plotX(i), plotY(i) - 0.1, { size: 0.5, grow: 0.7, life: 0.5 }); this.plots[i].pop = 0.8; } this.bit('raincloud', 0, 2.6, { size: 3.4, life: 1.2 }); }
    if (type === 'boss-hit') { this.hurt = 0.6; this.shake = Math.max(this.shake, 0.6); }
    if (type === 'mire-rise') for (let c = 0; c < SIZE; c++) this.bit('floodwave', (c - 2) * PITCH, (2 - d.row) * PITCH - 0.2, { size: 1.1, vy: 0.5, life: 0.7 });
    if (type === 'drink') { for (let c = 0; c < SIZE; c++) this.bit('splash', (c - 2) * PITCH, (2 - d.row) * PITCH, { size: 0.7, life: 0.5, to: { x: at[0], y: at[1] + 0.3 } }); this.bit('lotus-bloom', at[0], at[1], { size: 1.2, grow: 0.8, life: 0.4 }); }
    if (type === 'stranded') { this.shake = 0.9; this.burst('splash', 0, 0, 8, { size: 0.6, speed: 3, life: 0.6 }); }
    if (type === 'poke') this.burst('sparkle', this.queenAt.x, this.queenAt.y + 1.2, 10, { size: 0.45, speed: 3.4, life: 0.6 });
    if (type === 'bell') { this.bit('waterbell-bloom', at[0], at[1], { size: 1.2, grow: 0.8, life: 0.3 }); for (const i of d.all) { this.bit('splash', plotX(i), plotY(i) - 0.1, { size: 0.7, grow: 0.8, life: 0.45 }); this.burst('dot', plotX(i), plotY(i), 4, { tone: [0.45, 0.78, 1], size: 0.1, pull: -9, life: 0.5, lift: 2 }); } }
    if (type === 'fox-run') { for (const i of d.all) if (d.wet.includes(i)) this.burst('smoke', plotX(i), plotY(i), 3, { size: 0.5, speed: 0.8, life: 0.8, alpha: 0.8 }); else this.burst('flame-small', plotX(i), plotY(i), 4, { size: 0.4, speed: 1.4, life: 0.6 }); }
    if (type === 'king-strike') { for (const i of d.all) { const x = plotX(i), y = plotY(i); if (d.back.includes(i)) { this.bit('bolt', x, y + 0.4, { size: 1.1, life: 0.4, to: { x: this.queenAt.x, y: this.queenAt.y + 1.2 } }); this.burst('sparkle', x, y, 6, { size: 0.4, speed: 2.4, life: 0.6 }); } else { this.bit('bolt', x, y + 1.1, { size: 1.5, life: 0.28 }); this.burst('dot', x, y, 7, { tone: [0.4, 0.28, 0.18], size: 0.13, speed: 3, pull: -8, life: 0.5 }); } } this.shake = 1; this.flash = 1; }
    if (type === 'lava-flow') this.burst('flame-small', at[0], at[1], 4, { size: 0.35, speed: 1.4, life: 0.5 });
    if (type === 'cool') for (const i of d.all) { this.bit('plot-stone', plotX(i), plotY(i) - 0.1, { size: 1.4, life: 1.1 }); this.burst('smoke', plotX(i), plotY(i) + 0.2, 2, { size: 0.5, speed: 0.5, life: 0.9, alpha: 0.7 }); }
    if (type === 'ash-fall') for (const i of d.all) this.bit('ashcloud', plotX(i), plotY(i) + 1, { size: 1, vy: -0.9, life: 0.9 });
    if (type === 'dust') this.burst('smoke', at[0], at[1] + 0.2, 3, { size: 0.35, speed: 1.6, life: 0.4, alpha: 0.7 });
    if (type === 'gust') for (let n = 0; n < 7; n++) this.bit('gust', -7 - n * 1.1, (2 - d.row) * PITCH + (Math.random() - 0.5), { size: 1.1, vx: 13, life: 1.2 });
    if (type === 'tie') for (const i of d.all) this.bit('peg', plotX(i), plotY(i) + 0.5, { size: 0.6, vy: -1.2, life: 0.5 });
    if (type === 'clouds-land') for (const i of d.all) this.bit('popcloud', plotX(i) - 3, plotY(i) + 1.5, { size: 1.1, life: 0.6, to: { x: plotX(i), y: plotY(i) } });
    if (type === 'pop') this.burst('dot', at[0], at[1] + 0.3, 9, { tone: [1, 1, 1], size: 0.2, speed: 2.6, pull: -2, life: 0.5 });
    if (type === 'power-burst') for (const i of d.all) this.bit('mystery', 0, 2.5, { size: 0.35, life: 0.45, to: { x: plotX(i), y: plotY(i) } });
    if (type === 'power-phoenix') for (const i of d.all) { this.bit('flare', plotX(i), plotY(i), { size: 0.7, grow: 1.4, life: 0.5 }); this.plots[i].pop = 1.4; }
    if (type === 'munch') this.burst('dot', at[0], at[1] + 0.2, 9, { tone: [0.35, 0.65, 0.2], size: 0.14, speed: 2.4, pull: -7, life: 0.5 });
    if (type === 'queen-land') this.shake = 0.5;
    if (type === 'scorch') for (const i of d.all) this.burst('dot', plotX(i), plotY(i), 5, { tone: [1, 0.7, 0.3], size: 0.12, speed: 1.4, life: 0.6 });
    if (type === 'swarm') for (let k = 0; k < 16; k++) this.bit('pip-happy', this.home.x - 6 - Math.random() * 3, (Math.random() - 0.5) * 7, { size: 0.5, vx: 6 + Math.random() * 3, vy: Math.random() - 0.5, life: 2.4 });
    if (type === 'warden-calm' || type === 'room') for (let k = 0; k < 40; k++) this.bit(k % 2 ? 'sparkle' : 'petals', (Math.random() - 0.5) * 9, 4.6 + Math.random() * 2, { size: 0.42, vx: Math.random() - 0.5, vy: -1.6 - Math.random() * 1.4, spin: 2, life: 3 });
    if (type === 'lost') this.burst('smoke', at[0], at[1] + 0.2, 4, { size: 0.55, speed: 0.7, life: 0.9, alpha: 0.85 });
    if (type === 'cover') this.burst('dot', at[0], at[1] - 0.4, 10, { tone: [0.8, 0.66, 0.45], size: 0.13, speed: 2, pull: -6, life: 0.45 });
    if (type === 'caught') { const n = d.kind === 'sun' ? 40 : 16; this.burst('coin', d.x, d.y, n, { size: 0.42, speed: 4, lift: 3, pull: -9, life: 1.1 }); this.burst('sparkle', d.x, d.y, n / 2, { size: 0.5, speed: 3, life: 1 }); if (d.kind === 'sun') this.shake = 0.7; }
    if (type === 'buy') for (let k = 0; k < 10; k++) this.bit('petals', (Math.random() - 0.5) * 8, 4.6 + Math.random() * 1.5, { size: 0.4, vx: (Math.random() - 0.5), vy: -2 - Math.random(), spin: 2, life: 2.6 });
  }

  // ---- every frame ----
  /** `ui` = { hover, keyboard, arming } */
  update(game, dt, ui) {
    const { s } = game, t = this.time += dt, calm = this.calmMotion, blink = calm ? 0.7 : 0.5 + 0.5 * Math.sin(t * 7);
    this.camera.position.set(this.home.x, this.home.y, 0);
    if (!calm && this.shake > 0) { const k = this.shake ** 2 * 0.09; this.camera.position.x += Math.sin(t * 61) * k; this.camera.position.y += Math.sin(t * 47) * k; }
    this.shake = Math.max(0, this.shake - dt * 2.4); this.flash = Math.max(0, this.flash - dt * 5);
    this.field.material.uniforms.grey.value += (0.18 + 0.47 * (1 - s.owned.length / game.shop.length) - this.field.material.uniforms.grey.value) * Math.min(1, dt * 2);

    const plan = game.fighting ? game.plan : null, e = s.event, frosty = e?.kind === 'frost', stormy = e?.kind === 'storm' || frosty, dryPlot = [0, 'plot-dry', 'plot-sand', 'plot-swamp', 'plot-volcano', 'plot-sky', 'plot-dry'][s.garden], king = game.place.warden === 'king', marks = s.warden?.phase === 'fight' ? s.warden.marks ?? [] : [];
    if (this.field.material.uniforms.map.value !== this.art.fields[s.garden]) this.field.material.uniforms.map.value = this.art.fields[s.garden];
    for (let i = 0; i < this.plots.length; i++) {
      const v = this.plots[i], p = s.plots[i], a = p.plant, x = plotX(i), y = plotY(i), open = game.open(i);
      v.soil.visible = open || game.landLevel > 2 || Math.abs(colOf(i) - 2) < 3;
      const target = stormy && e.targets.includes(i) && !p.cover;
      this.show(v.soil, !open ? 'plot-locked' : game.lavaAt(i) ? 'plot-lava' : p.ash > 0 ? 'plot-burnt' : game.flooded(i) ? 'plot-flooded' : king && marks.includes(i) && blink > 0.35 ? 'plot-bolt' : p.ice || (!king && marks.includes(i) && blink > 0.35) ? 'plot-frozen' : target && blink > 0.35 ? (frosty ? 'plot-frozen' : 'plot-bolt') : a?.parch > 0 ? 'plot-parched' : a && !a.dry || game.has('sprinkler') ? 'plot-wet' : dryPlot);
      this.put(v.soil, x, y - 0.72, 1.46); this.tint(v.soil, 1, 1, 1, open ? 1 : 0.5);
      v.ring.visible = false;

      v.pop = Math.max(0, v.pop - dt * 3.2);
      if (a) {
        const name = `${a.kind}-${STAGE_NAME[a.stage]}`, sp = this.art.sprites[name];
        this.show(v.plant, name);
        const grown = 1.42 * (a.stage < BLOOM ? 0.86 + 0.14 * a.p : 1), k = v.pop > 0 && !calm ? Math.sin(v.pop * 9) * v.pop * 0.22 : 0;
        const dying = a.stage === BLOOM ? Math.max(0, a.bloom / game.bloomTime - 0.65) / 0.35 : 0;
        v.plant.position.set(x, y - 0.48, 0); v.plant.scale.set(sp[4] * grown * (1 - k), sp[5] * grown * (1 + k), 1); v.plant.visible = true;
        const u = v.plant.material.uniforms, wind = stormy ? 0.13 : 0.035;
        u.sway.value = calm ? 0 : Math.sin(t * (stormy ? 5 : 1.6) + i * 1.7) * wind;
        const d = a.dry ? 0.78 : 1 - dying * 0.3; this.tint(v.plant, a.dry ? 0.92 : 1 - dying * 0.12, d, a.dry ? 0.7 : 1 - dying * 0.4); if (a.ashy) this.tint(v.plant, 0.45, 0.45, 0.48); if (p.damp > 0) this.tint(v.soil, 0.55, 0.8, 1.35); if (game.flooded(i) && a.kind !== 'lotus') this.tint(v.plant, 0.55, 0.75, 1, 0.8 + 0.2 * blink);
        u.flash.value = v.pop > 0.75 ? (v.pop - 0.75) * 2 : 0;
      } else if (plan?.has(i)) { // a see-through plant: press here
        const name = `${plan.get(i)}-bloom`, sp = this.art.sprites[name]; this.show(v.plant, name); v.plant.material.uniforms.sway.value = 0; v.plant.material.uniforms.flash.value = 0;
        v.plant.position.set(x, y - 0.48, 0); v.plant.scale.set(sp[4] * 1.3, sp[5] * 1.3, 1); v.plant.visible = true; this.tint(v.plant, 1, 1, 1, 0.5 + 0.3 * blink);
      } else v.plant.visible = false;

      v.cover.visible = !!p.cover || p.ice;
      if (p.ice) { this.show(v.cover, 'iceblock'); this.put(v.cover, x, y - 0.7, 1.35); this.tint(v.cover, 1, 1, 1, 0.8); }
      if (p.cover) { this.show(v.cover, `cover-${p.cover}`); this.put(v.cover, x, y - 0.66, 1.56); this.tint(v.cover, 1, 1, 1, 0.94); }
      v.fire.visible = !!p.fire;
      if (p.fire) { const f = 1 + (calm ? 0 : Math.sin(t * 14 + i) * 0.1); this.put(v.fire, x, y - 0.55, 1.15); v.fire.scale.y *= f; if (Math.random() < dt * 5) this.bit('smoke', x, y + 0.7, { size: 0.4, vy: 1.1, vx: 0.3, grow: 0.5, life: 0.9, alpha: 0.6 }); }

      const warnFire = e?.kind === 'fire' && e.phase === 'warn' && e.targets.includes(i);
      const mark = warnFire ? 'flame-small' : target && e.phase === 'warn' ? (frosty ? 'frostcloud' : 'cloud') : marks.includes(i) ? (king ? 'bolt' : 'ice') : game.canSnap(i) || game.canFlare(i) || (game.fighting && game.boss?.can(game, i)) ? 'sparkle' : game.gustRow(i) ? (e.tied ? 'peg' : 'gust') : a?.ashy ? 'ashcloud' : e?.kind === 'lava' && e.phase === 'warn' && e.cols.includes(colOf(i)) ? 'flame-small' : a?.dry && !p.fire ? 'mark-water' : null;
      v.mark.visible = !!mark;
      if (mark) {
        this.show(v.mark, mark);
        const bob = calm ? 0 : Math.sin(t * 4 + i) * 0.05, tall = a ? this.art.sprites[`${a.kind}-${STAGE_NAME[a.stage]}`][5] * 1.42 : 0.6;
        if (mark === 'sparkle') this.put(v.mark, x, y + 0.5 + bob * 2, 0.75); else if (mark === 'gust' || mark === 'peg' || mark === 'ashcloud') this.put(v.mark, x, y + 0.25 + bob, 0.75); else if (mark === 'bolt') this.put(v.mark, x, y + 0.35 + bob, 0.45); else if (mark === 'ice') this.put(v.mark, x, y + 0.3 + bob, 0.6); else if (mark === 'cloud' || mark === 'frostcloud') this.put(v.mark, x, y + 0.42 + bob, 0.95); else if (mark === 'flame-small') this.put(v.mark, x + 0.4, y - 0.5, 0.5 + 0.25 * blink); else this.put(v.mark, x + 0.42, y - 0.42 + Math.min(tall, 0.85) + bob, a?.parch > 0 ? 0.36 + 0.16 * blink : 0.3);
      }
    }

    const { hive, stall, sprinkler } = this.props;
    for (const [m, on] of [[hive, game.has('hive')], [stall, game.has('stall')], [sprinkler, game.has('sprinkler')]]) m.visible = on && m.userData.fits;
    this.drawWarden(game, t, dt); this.drawFrogs(s, t); this.drawFriends(game, t); this.drawVisitor(s.visitor, t, dt); this.drawGardener(s.gardener, t); this.drawCursor(game, ui, t); this.drawWeather(game, dt); this.moveBits(dt);
    this.gl.render(this.scene, this.camera);
  }

  drawFrogs(s, t) {
    const list = ['frogs', 'clouds'].includes(s.event?.kind) && s.event.phase === 'hit' ? s.event.frogs : [];
    this.frogs.forEach((m, n) => {
      const f = list[n]; m.visible = !!f; if (!f) return;
      const near = 1 - Math.max(0, f.t) / 8, shake = near > 0.6 && !this.calmMotion ? Math.sin(t * 40) * 0.03 : 0;
      const puff = s.event.kind === 'clouds'; this.show(m, puff ? 'popcloud' : 'frog'); this.put(m, plotX(f.i) + (puff && !this.calmMotion ? Math.sin(t * 1.5 + n) * 0.12 : shake), plotY(f.i) + (puff ? 0.05 : -0.2), puff ? 1.25 : 0.95 + near * 0.2); m.scale.y *= 1 + (this.calmMotion ? 0 : Math.sin(t * 5 + n) * 0.05); m.renderOrder = 100 + rowOf(f.i) * 20 + 39; this.tint(m, 1, 1 - near * 0.35, 1 - near * 0.35);
    });
  }
  drawWarden(game, t, dt) {
    const w = game.s.warden, widow = game.place.warden === 'widow', who = game.place.warden ?? 'queen', last = !!game.boss;
    const m = this.queen, here = w && w.phase !== 'away'; m.visible = !!here; this.shade.visible = false; for (const z of this.zone) z.visible = false;
    if (!here) { this.queenAt = { x: 0, y: 6.5 }; return; }
    const calm = this.calmMotion, down = !widow && !last && w.phase === 'fight' && w.mode === 'land', aim = !widow && !last && w.phase === 'fight' && w.mode === 'mark', at = this.queenAt, asleep = w.phase === 'calm';
    this.hurt = Math.max(0, this.hurt - dt);
    const goal = asleep ? { x: 5, y: 2.1 } : down ? { x: plotX(w.at), y: plotY(w.at) - 0.35 } : w.phase === 'waking' ? { x: Math.sin(t) * 1.5, y: 5.4 - 2.6 * (1 - w.t / QUEEN.wake) } : last ? this.bossSpot(who, w, t) : widow ? { x: calm ? 0 : Math.sin(t * 0.7) * 2.4, y: 2.75 + (calm ? 0 : Math.sin(t * 1.9) * 0.15) }
      : { x: (aim ? plotX(w.at) * 0.6 : 0) + (calm ? 0 : Math.sin(t * 1.3) * 1.8), y: 2.5 + (calm ? 0 : Math.sin(t * 2.7) * 0.35) };
    const quick = who === 'fox' && w.mode === 'run', k = quick ? 1 : 1 - Math.exp(-dt * (down || (last && w.mode !== 'croak') ? 8 : 3)); at.x += (goal.x - at.x) * k; at.y += (goal.y - at.y) * k;
    this.show(m, asleep ? `${who}-calm` : this.hurt > 0 ? `${who}-hurt` : last ? { mire: w.mode === 'stranded' ? 'mire-hurt' : w.m > 5 ? 'mire-splash' : 'mire-croak', fox: w.mode === 'run' ? 'fox-run' : 'fox-crouch', king: w.mode === 'mark' ? 'king-rage' : 'king-gather' }[who] : widow ? (w.mode === 'mark' ? 'widow-cast' : 'widow-weave') : down ? 'queen-eat' : 'queen-fly');
    const beat = calm ? 0 : Math.sin(t * (widow || last ? 3 : down ? 12 : 22)) * 0.04, size = asleep ? 1.7 : who === 'mire' ? 2.9 : who === 'king' ? 2.8 : who === 'fox' ? 1.9 : 2.3;
    this.put(m, at.x + (this.hurt > 0 && !calm ? Math.sin(t * 70) * 0.08 : 0), at.y, size); m.scale.y *= 1 + beat; m.material.uniforms.flash.value = this.hurt > 0.45 ? 0.6 : 0; m.renderOrder = down ? 100 + rowOf(w.at) * 20 + 39 : 470;
    if (who === 'fox' && !asleep && w.path?.length) {
      const left = w.path.length > 1 && (w.path[1] < w.path[0] && rowOf(w.path[0]) === rowOf(w.path[1])); if (left) m.scale.x *= -1;
      const pulse = calm ? 0.5 : 0.5 + 0.5 * Math.sin(t * 9); w.path.forEach((i, n) => { const z = this.zone[n], wet = game.s.plots[i].damp > 0; this.put(z, plotX(i), plotY(i) - 0.74, 1.5); z.scale.y = 1.5; if (wet) this.tint(z, 0.3, 0.7, 1, 0.55); else this.tint(z, 1, 0.35, 0.05, 0.3 + 0.35 * pulse); });
      if (w.mode === 'run' && Math.random() < dt * 60) this.bit('flame-small', at.x, at.y + 0.3, { size: 0.5, vy: 0.8, life: 0.5 });
    }
    if (aim || down) { // her shadow, and the ring of plots where a pitcher plant can reach her
      const pulse = calm ? 0.5 : 0.5 + 0.5 * Math.sin(t * 8); this.zone.forEach((z, n) => {
        const r = rowOf(w.at) + Math.floor(n / 3) - 1, c = colOf(w.at) + n % 3 - 1; if (r < 0 || r >= SIZE || c < 0 || c >= SIZE) return;
        const mid = n === 4; this.put(z, (c - 2) * PITCH, (2 - r) * PITCH - 0.74, 1.5); z.scale.y = 1.5; if (mid) this.tint(z, 1, 0.15, 0.1, 0.35 + 0.35 * pulse); else this.tint(z, 0.7, 1, 0.3, 0.22);
      });
    }
    if (asleep && Math.random() < dt * 0.8) this.bit('petals', at.x + 0.5, at.y + 1.2, { size: 0.3, vy: 0.5, vx: 0.2, life: 1.6 });
    if (widow && !asleep && Math.random() < dt * 5) this.bit('ice', at.x + (Math.random() - 0.5) * 2, at.y, { size: 0.22, vy: -1.2, life: 1.4, alpha: 0.8 });
    if (!widow && !last && w.phase === 'fight' && w.hits >= 8 && Math.random() < dt * 4) this.bit('locust', this.home.x - 6, (Math.random() - 0.4) * 6, { size: 0.45, vx: 5, vy: Math.random() - 0.5, life: 2.6 });
  }

  /** Where the last three bosses stand. */
  bossSpot(who, w, t) {
    const calm = this.calmMotion;
    if (who === 'mire') return w.mode === 'stranded' ? { x: 0, y: -0.9 } : { x: calm ? 0 : Math.sin(t * 0.5) * 0.8, y: 2.35 + (calm ? 0 : Math.abs(Math.sin(t * 1.8)) * 0.12) };
    if (who === 'king') return { x: calm ? 0 : Math.sin(t * 0.6) * 1.6, y: 2.5 + (calm ? 0 : Math.sin(t * 1.4) * 0.18) };
    if (!w.path?.length) return { x: 4.7, y: 2.2 };
    const a = w.path[0], b = w.path.at(-1), dx = Math.sign(plotX(b) - plotX(a)), dy = Math.sign(plotY(b) - plotY(a)), from = { x: plotX(a) - dx * 1.15, y: plotY(a) - dy * 1.1 - 0.5 }, to = { x: plotX(b) + dx * 1.6, y: plotY(b) + dy * 1.4 - 0.5 };
    const k = w.mode === 'run' ? 1 - Math.max(0, w.m) / 0.8 : 0; return { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k };
  }
  /** Whether a press lands on a boss that can be pressed right now. */
  hitsBoss(game, px, py) {
    const w = game.s.warden; if (!game.fighting || game.place.warden !== 'mire' || w.mode !== 'stranded') return false;
    const p = this.toScreen(this.queenAt.x, this.queenAt.y + 1.1); return Math.hypot(px - p.x, py - p.y) < this.unit * 1.7;
  }
  /** In the Eternal Garden every boss naps beside the field. */
  drawFriends(game, t) {
    this.friends.forEach((m, n) => { m.visible = !!game.place.ending && m.userData.fits; if (m.visible && !this.calmMotion) m.scale.y = m.userData.tall * (1 + Math.sin(t * 1.4 + n) * 0.025); });
    this.domeGlow.visible = game.s.dome > 0; if (this.domeGlow.visible) { this.put(this.domeGlow, 0, -6, 13); this.tint(this.domeGlow, 1, 0.85, 0.35, Math.min(0.55, game.s.dome * 0.4)); }
  }

  /** Where a golden visitor is on the farm right now. */
  visitorSpot(v) {
    const k = 1 - v.t / VISITORS[v.kind].stay, side = v.right ? 1 : -1;
    if (v.kind === 'sun') return { x: side * (1.6 - 3.2 * k), y: 3 + Math.sin(k * Math.PI) * 0.5 };
    return { x: side * (9.4 * k - 4.7), y: (2 - v.row) * PITCH - 0.6 + (this.calmMotion ? 0 : Math.abs(Math.sin(k * 26)) * 0.55) };
  }
  hitsVisitor(v, px, py) {
    if (!v) return false;
    const at = this.visitorSpot(v), p = this.toScreen(at.x, at.y + 0.6);
    return Math.hypot(px - p.x, py - p.y) < Math.max(34, this.unit * 0.95); // easy to press, also with a thumb
  }
  drawVisitor(v, t, dt) {
    this.visitor.visible = this.halo.visible = !!v; if (!v) return;
    const { x, y } = this.visitorSpot(v), sun = v.kind === 'sun', size = sun ? 1.9 : 1.45, fade = Math.min(1, v.t * 1.5);
    this.show(this.visitor, v.kind); this.put(this.visitor, x, y - (sun ? 0.35 : 0), size); this.tint(this.visitor, 1, 1, 1, fade);
    if (!sun && !v.right) this.visitor.scale.x *= -1;
    const pulse = this.calmMotion ? 0 : Math.sin(t * 5) * 0.2; this.put(this.halo, x, y - (sun ? 1.4 : 0.9), (sun ? 4.4 : 3) + pulse); this.halo.material.uniforms.tint.value.w = 0.6 * fade;
    if (Math.random() < dt * 9) this.bit('sparkle', x + (Math.random() - 0.5), y + Math.random(), { size: 0.35, vy: 0.4, life: 0.7 });
  }

  drawGardener(h, t) {
    const m = this.gardener, work = h.doing === 'work', water = work && h.job === 'water', walk = h.doing === 'walk' && !this.calmMotion;
    this.show(m, water ? 'gardener-water' : 'gardener');
    const beside = h.target === null ? 0 : -0.8; // stands left of the plot being worked on
    m.userData.dx = (m.userData.dx ?? beside) + (beside - (m.userData.dx ?? beside)) * 0.12;
    this.put(m, (h.col - 2) * PITCH + m.userData.dx, (2 - h.row) * PITCH - 0.82 + (walk ? Math.abs(Math.sin(t * 9)) * 0.09 : work && !water && !this.calmMotion ? -Math.abs(Math.sin(t * 7)) * 0.07 : 0), water ? 1.45 : 1.15);
    if (h.left && !water) m.scale.x *= -1;
    m.rotation.z = walk ? Math.sin(t * 9) * 0.05 : 0; m.renderOrder = 100 + Math.round(h.row) * 20 + 38;
    const tag = this.jobTag; this.show(tag, { water: 'mark-water', plant: 'daisy-sprout', harvest: 'basket' }[h.job]); this.put(tag, m.position.x, m.position.y + 1.32, 0.34);
  }

  drawCursor(game, ui, t) {
    const i = ui.hover;
    let list = [];
    if (i >= 0 && game.open(i)) {
      list = [i];
    }
    const strong = ui.arming;
    for (const j of list) {
      const r = this.plots[j].ring, pulse = this.calmMotion ? 0 : Math.sin(t * 6) * 0.03;
      this.put(r, plotX(j), plotY(j) - 0.74 - pulse, 1.5 + pulse * 2); r.scale.y = 1.5 + pulse * 2;
      const useful = strong || game.actionAt(j); this.tint(r, 1, strong ? 0.85 : 1, strong ? 0.35 : 1, useful ? 0.38 : ui.keyboard ? 0.25 : 0.1);
    }
  }

  drawWeather(game, dt) {
    const e = game.s.event, k = this.sky, near = e ? 1 - Math.max(0, e.t) / e.length : 0, ease = (key, to, rate = 2) => { k[key] += (to - k[key]) * Math.min(1, dt * rate); };
    ease('storm', e?.kind === 'storm' ? (e.phase === 'warn' ? 0.25 + near * 0.5 : 1) : e?.kind === 'rain' ? 0.12 : e?.kind === 'ash' || e?.kind === 'gale' ? 0.3 : game.fighting ? (game.place.warden === 'king' ? 0.6 : 0.22) : 0);
    ease('frost', e?.kind === 'frost' ? (e.phase === 'warn' ? 0.3 + near * 0.5 : 1) : game.fighting && game.place.warden === 'widow' ? 0.45 : 0);
    ease('rain', e?.kind === 'storm' ? (e.phase === 'warn' ? near * 0.5 : 1) : e?.kind === 'rain' ? 0.7 : e?.kind === 'flood' ? 0.45 : 0);
    ease('fire', e?.kind === 'fire' ? (e.phase === 'warn' ? 0.35 + near * 0.35 : 0.75) : e?.kind === 'lava' ? 0.5 : game.fighting && game.place.warden === 'fox' ? 0.35 : 0, 4); ease('warm', e?.kind === 'heat' ? 1.2 + near * 2 : e?.kind === 'bees' || game.s.swarm > 0 ? 1 : game.s.visitor?.kind === 'sun' ? 1.6 : game.s.dome > 0 ? 1.8 : game.place.ending ? 0.4 : 0);
    if (e?.kind === 'fire' && e.targets.length) k.fireSide = colOf(e.targets[0]) > 2 ? 1 : 0;
    if ((e?.kind === 'bees' || game.s.swarm > 0) && Math.random() < dt * 5) this.bit('pip-happy', this.home.x - 6, (Math.random() - 0.5) * 6, { size: 0.55, vx: 4 + Math.random() * 2, vy: (Math.random() - 0.5) * 1.5, life: 3 });
    const u = this.skyMesh.material.uniforms;
    for (const key in k) u[key].value = k[key];
    if (this.calmMotion) u.rain.value *= 0.35;
    u.time.value = this.calmMotion ? this.time * 0.3 : this.time; u.flash.value = this.calmMotion ? 0 : this.flash * 0.35;
  }

  moveBits(dt) {
    const { place, look, rect, tone } = this.bitData;
    this.bits = this.bits.filter(b => (b.age += dt) < b.life);
    this.bits.forEach((b, i) => {
      const k = b.age / b.life;
      if (b.to) { const q = k * k; b.x = b.x0 + (b.to.x - b.x0) * q; b.y = b.y0 + (b.to.y - b.y0) * q + Math.sin(k * Math.PI) * 1.1; } else { b.vy += b.pull * dt; b.x += b.vx * dt; b.y += b.vy * dt; }
      b.rot += b.spin * dt;
      const size = Math.max(0.05, b.size + b.grow * k * (b.to ? 0.7 : 1));
      place.setXYZW(i, b.x, b.y, size, size * b.aspect); look.setXYZW(i, b.rot, b.add, 0, 0); rect.setXYZW(i, ...b.rect);
      tone.setXYZW(i, ...b.tone, b.alpha * (b.to ? 1 : Math.min(1, (1 - k) * 2.5)));
    });
    this.bitMesh.geometry.instanceCount = this.bits.length;
    for (const a of [place, look, rect, tone]) a.needsUpdate = true;
  }
}
