'use strict';

/* Petal artwork: every visible particle is one of these sprites. */
const PetalArt = (() => {
  const S = 36;
  const cache = new Map();

  function path(g, s) {
    // origin = petal centre; notched tip at the top, pointed base at the bottom
    g.beginPath();
    g.moveTo(0, s * 0.50);
    g.bezierCurveTo(-s * 0.30, s * 0.34, -s * 0.50, s * 0.02, -s * 0.40, -s * 0.26);
    g.bezierCurveTo(-s * 0.32, -s * 0.50, -s * 0.12, -s * 0.52, 0, -s * 0.33);
    g.bezierCurveTo(s * 0.12, -s * 0.52, s * 0.32, -s * 0.50, s * 0.40, -s * 0.26);
    g.bezierCurveTo(s * 0.50, s * 0.02, s * 0.30, s * 0.34, 0, s * 0.50);
    g.closePath();
  }

  function make(r, gr, b) {
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const g = c.getContext('2d');
    g.translate(S / 2, S / 2);
    const shade = d => `rgb(${clamp(r + d)},${clamp(gr + d)},${clamp(b + d)})`;
    const grad = g.createLinearGradient(0, -S / 2, 0, S / 2);
    grad.addColorStop(0, shade(9));
    grad.addColorStop(0.55, shade(0));
    grad.addColorStop(1, shade(-10));
    g.fillStyle = grad;
    path(g, S - 1);
    g.fill();
    g.strokeStyle = 'rgba(255,240,245,.16)';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(0, S * 0.40);
    g.quadraticCurveTo(S * 0.05, S * 0.05, 0, -S * 0.22);
    g.stroke();
    return c;
  }

  const clamp = v => v < 0 ? 0 : v > 255 ? 255 : v | 0;

  /* colour-quantised cache keeps memory bounded */
  function sprite(r, g, b) {
    r = Math.min(255, (r & 0xf8) + 4);
    g = Math.min(255, (g & 0xf8) + 4);
    b = Math.min(255, (b & 0xf8) + 4);
    const key = (r << 16) | (g << 8) | b;
    let s = cache.get(key);
    if (!s) cache.set(key, s = make(r, g, b));
    return s;
  }

  const pinks = [[255, 183, 205], [255, 205, 220], [255, 228, 236], [255, 247, 249], [244, 150, 184], [255, 170, 196]]
    .map(c => sprite(...c));

  return { sprite, pinks, path };
})();

class SakuraPetal {
  constructor() {
    this.depth = Math.random();                     // 0 far, 1 near
    this.x = 0; this.y = 0; this.vx = 0; this.vy = 0;
    this.size = 5 + this.depth * this.depth * 13;
    this.speed = 22 + this.depth * 45 + Math.random() * 20;
    this.rot = Math.random() * 6.283;
    this.spin = (Math.random() - 0.5) * 2.6;
    this.flip = Math.random() * 6.283;
    this.flipSpeed = 0.8 + Math.random() * 3;
    this.alpha = 0.55 + Math.random() * 0.45;
    this.windFactor = 0.45 + Math.random() * 0.95;
    this.phase = Math.random() * 6.283;
    this.sway = 8 + Math.random() * 30;
    this.sprite = PetalArt.pinks[(Math.random() * PetalArt.pinks.length) | 0];
    this.mode = 'fall';                             // fall -> fly -> done
  }

  fall(dt, t, wind, unit) {
    const w = wind.at(this.x, this.y, t);
    const k = Math.min(1, dt * 1.8);                // inertia
    this.vx += (w.x * this.windFactor * unit + Math.sin(t * 1.3 + this.phase) * this.sway - this.vx) * k;
    this.vy += ((this.speed + w.y * this.windFactor) * unit + Math.cos(t * 2.1 + this.phase) * 12 - this.vy) * k;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.rot += this.spin * dt;
    this.flip += this.flipSpeed * dt;
  }
}
