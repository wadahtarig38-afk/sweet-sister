'use strict';

/* Layered gusts; `strength` is driven by the scene timeline. */
class WindSystem {
  constructor() { this.strength = 0; this.time = 0; this.out = { x: 0, y: 0 }; }

  update(t, strength) { this.time = t; this.strength = strength; }

  /* smooth value used to bend the tree */
  gust() {
    const t = this.time;
    return Math.sin(t * 0.7) * 0.6 + Math.sin(t * 1.9 + 1.7) * 0.25 + Math.sin(t * 3.7) * 0.15;
  }

  at(x, y, t) {
    const turbulence = Math.sin(y * 0.011 + t * 1.4) + Math.sin(x * 0.007 - t * 0.9);
    this.out.x = 14 + turbulence * 16 + this.strength * (230 + Math.sin(x * 0.005 + y * 0.008 - t * 3) * 90);
    this.out.y = Math.sin(x * 0.012 + t * 1.1) * 14 - this.strength * (18 + Math.sin(x * 0.006 - t * 2.3) * 55);
    return this.out;
  }
}
