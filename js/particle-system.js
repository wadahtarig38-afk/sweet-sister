'use strict';

/* One pool of petals: falling behaviour first, image formation later. */
class ParticleSystem {
  constructor() { this.petals = []; }

  clear() { this.petals.length = 0; }

  emit(x, y) {
    const p = new SakuraPetal();
    p.x = x; p.y = y;
    p.born = 0;
    this.petals.push(p);
    return p;
  }

  update(dt, t, wind, view, gather) {
    const unit = Math.max(0.6, Math.min(1.4, view.h / 800));
    const cx = view.w / 2, cy = view.h * 0.46;
    for (const p of this.petals) {
      if (p.mode !== 'fall') continue;
      p.born += dt;
      p.fall(dt, t, wind, unit);
      if (gather > 0) {
        // swirl toward the middle of the screen
        const dx = cx - p.x, dy = cy - p.y, d = Math.hypot(dx, dy) || 1;
        const ring = d - Math.min(view.w, view.h) * (0.12 + p.depth * 0.3);
        const k = Math.min(1, dt * 2.2 * gather);
        p.vx += ((dx / d) * ring * 1.3 - (dy / d) * 110 * unit - p.vx) * k;
        p.vy += ((dy / d) * ring * 1.3 + (dx / d) * 110 * unit - p.vy) * k;
      } else if (p.y > view.h + 30 || p.x > view.w + 40) {
        // recycle: re-enter from the top or the upwind side
        if (Math.random() < 0.5 && wind.strength > 0.3) { p.x = -30; p.y = Math.random() * view.h; }
        else { p.x = Math.random() * view.w * 1.1 - view.w * 0.1; p.y = -30; }
        p.born = 0;
      }
    }
  }

  drawFalling(g, dpr, scale) {
    for (const p of this.petals) {
      if (p.mode !== 'fall') continue;
      const s = p.size * scale;
      this.drawPetal(g, dpr, p.sprite, p.x, p.y, s, p.rot, 0.25 + 0.75 * Math.abs(Math.cos(p.flip)),
        p.alpha * Math.min(1, p.born * 2.5));
    }
    g.globalAlpha = 1;
  }

  drawPetal(g, dpr, sprite, x, y, size, rot, squash, alpha) {
    const c = Math.cos(rot) * dpr, s = Math.sin(rot) * dpr;
    g.setTransform(c * squash, s * squash, -s, c, x * dpr, y * dpr);
    g.globalAlpha = alpha;
    g.drawImage(sprite, -size / 2, -size / 2, size, size);
  }
}
