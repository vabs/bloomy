// The coin jar: a tiny pixel picture that fills with coins as you earn them.
const ACROSS = 4, LAYERS = 11, ALL = ACROSS * LAYERS;

export class Jar {
  constructor(canvas) { this.c = canvas.getContext('2d'); this.settled = 0; this.falling = []; this.wait = 0; this.draw(); }
  /** `share` is how full the jar is, 0 to 1. Returns true when a coin lands. */
  update(share, dt) {
    // Square root, so the first few sales already show as coins and only a full jar looks full.
    const want = share <= 0.0002 ? 0 : Math.max(1, Math.floor(ALL * Math.sqrt(Math.min(1, share)) + 0.001)), had = this.settled;
    this.wait -= dt;
    if (this.wait <= 0) {
      if (this.settled + this.falling.length < want) { this.falling.push({ y: -6, v: 30 }); this.wait = 0.045; } else if (this.settled > want) { this.settled--; this.falling = []; this.wait = 0.02; }
    }
    this.falling.forEach((f, k) => { f.v += 260 * dt; f.y += f.v * dt; f.slot = this.settled + k; });
    while (this.falling.length && this.falling[0].y >= this.spot(this.falling[0].slot)[1]) { this.falling.shift(); this.settled++; }
    if (this.falling.length || had !== this.settled) this.draw();
    return this.settled > had;
  }
  spot(n) { const layer = Math.floor(n / ACROSS); return [5 + (n % ACROSS) * 7 - (layer % 2 ? 1 : 0), 39 - layer * 3]; }
  coin(x, y) {
    const { c } = this; x = Math.round(x); y = Math.round(y);
    c.fillStyle = '#7a4a10'; c.fillRect(x + 1, y, 7, 5); c.fillRect(x, y + 1, 9, 3); c.fillStyle = '#e09a24'; c.fillRect(x + 1, y + 1, 7, 3); c.fillStyle = '#ffd24a'; c.fillRect(x + 1, y + 1, 7, 2); c.fillStyle = '#fff3b8'; c.fillRect(x + 2, y + 1, 3, 1);
  }
  draw() {
    const { c } = this, box = (f, x, y, w, h) => { c.fillStyle = f; c.fillRect(x, y, w, h); };
    c.clearRect(0, 0, 38, 46); box('#2a1a1c', 2, 7, 34, 38); box('#2a1a1c', 1, 9, 36, 34); box('#cfe9ee', 3, 8, 32, 36); box('#e4f5f7', 3, 8, 32, 8);
    for (let n = 0; n < this.settled; n++) this.coin(...this.spot(n));
    for (const f of this.falling) this.coin(this.spot(f.slot)[0], Math.max(5, f.y));
    c.globalAlpha = 0.55; box('#ffffff', 5, 11, 2, 22); box('#ffffff', 5, 35, 2, 3); c.globalAlpha = 1;
    box('#2a1a1c', 3, 1, 32, 7); box('#b8752f', 4, 2, 30, 5); box('#dc9a4c', 4, 2, 30, 2); box('#2a1a1c', 13, 3, 12, 2); // lid with a slot
  }
}
