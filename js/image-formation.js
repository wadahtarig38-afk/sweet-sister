'use strict';

/* Assigns petals to targets, flies them there and keeps the finished picture. */
class ImageFormationController {
  constructor(system) {
    this.system = system;
    this.layer = document.createElement('canvas');   // petals that have landed
    this.lg = this.layer.getContext('2d');
    this.rect = { x: 0, y: 0, w: 1, h: 1, k: 1 };
    this.reset();
  }

  reset() {
    this.active = false;
    this.time = 0;
    this.flying = [];
    this.landed = [];
    this.shimmer = [];
    this.next = 0;
    this.complete = false;
    this.lg.setTransform(1, 0, 0, 1, 0, 0);
    this.lg.clearRect(0, 0, this.layer.width, this.layer.height);
  }

  /* fit the photograph to the screen, keeping its proportions */
  layout(data, view) {
    if (!data) return;
    const k = Math.min((view.w * 0.96) / data.width, (view.h - 130) / data.height);
    const r = this.rect;
    r.k = Math.max(0.05, k);
    r.w = data.width * r.k; r.h = data.height * r.k;
    r.x = (view.w - r.w) / 2; r.y = Math.max(8, (view.h - 60 - r.h) / 2);
    this.dpr = view.dpr;
    this.pad = 14;
    this.layer.width = Math.ceil((r.w + this.pad * 2) * view.dpr);
    this.layer.height = Math.ceil((r.h + this.pad * 2) * view.dpr);
    for (const p of this.landed) this.stamp(p);      // redraw after a resize
  }

  /* recursive median split: nearby petals get nearby targets, so paths rarely cross */
  match(petals, targets, horizontal, out) {
    if (!petals.length) return;
    if (petals.length === 1) { out.push([petals[0], targets[0]]); return; }
    petals.sort(horizontal ? (a, b) => a.x - b.x : (a, b) => a.y - b.y);
    targets.sort(horizontal ? (a, b) => a.u - b.u : (a, b) => a.v - b.v);
    const m = petals.length >> 1;
    this.match(petals.slice(0, m), targets.slice(0, m), !horizontal, out);
    this.match(petals.slice(m), targets.slice(m), !horizontal, out);
  }

  start(data, view) {
    this.reset();
    this.layout(data, view);
    this.active = true;

    const targets = data.targets.slice();
    for (let i = targets.length - 1; i > 0; i--) {
      const j = (Math.random() * (i + 1)) | 0;
      [targets[i], targets[j]] = [targets[j], targets[i]];
    }

    // petals already on screen are used first; about 110 stay free to drift
    const onScreen = this.system.petals.filter(p => p.x > -40 && p.x < view.w + 40 && p.y > -40 && p.y < view.h + 40);
    onScreen.sort(() => Math.random() - 0.5);
    const free = new Set(onScreen.slice(0, 110));
    const existing = this.system.petals.filter(p => !free.has(p)).slice(0, targets.length);
    const used = new Set(existing);
    this.system.petals = this.system.petals.filter(p => free.has(p) || used.has(p));

    const pairs = [];
    this.match(existing, targets.slice(0, existing.length), true, pairs);

    // the rest stream in from beyond the edges, on the side nearest their target
    const radius = Math.hypot(view.w, view.h) * 0.62;
    for (let i = existing.length; i < targets.length; i++) {
      const t = targets[i];
      const a = Math.atan2(t.v / data.height - 0.5, t.u / data.width - 0.5) - 0.7 + (Math.random() - 0.5) * 0.9;
      const p = this.system.emit(view.w / 2 + Math.cos(a) * radius, view.h / 2 + Math.sin(a) * radius);
      p.mode = 'wait';
      p.vx = -Math.sin(a) * 160; p.vy = Math.cos(a) * 160;
      pairs.push([p, t]);
    }

    // coarse petals land first, finer detail settles on top
    const windows = [[3.4, 8.6], [8.6, 11.4], [11.4, 14]];
    for (const [p, t] of pairs) {
      const [from, to] = windows[t.layer];
      const centre = Math.hypot(t.u / data.width - 0.5, t.v / data.height - 0.45);
      p.target = t;
      p.arrive = from + (to - from) * Math.min(1, Math.random() * 0.75 + centre * 0.35);
      p.dur = 2.2 + Math.random() * 1.1;
      p.depart = p.arrive - p.dur;
      this.flying.push(p);
    }
    this.flying.sort((a, b) => a.depart - b.depart);
    this.total = this.flying.length;
  }

  update(dt, t) {
    if (!this.active) return;
    this.time += dt;
    const fly = this.flying;
    while (this.next < fly.length && fly[this.next].depart <= this.time) {
      const p = fly[this.next++];
      p.mode = 'fly';
      p.sx = p.x; p.sy = p.y;                         // start exactly where the petal is
      const cap = v => Math.max(-260, Math.min(260, v));
      p.mx = cap(p.vx) * p.dur * 0.8; p.my = cap(p.vy) * p.dur * 0.8;
      p.curl = (Math.random() - 0.5) * 70;
      p.rot0 = p.rot;
      p.size0 = p.mode === 'fly' ? p.size : 0;
    }
    let keep = 0;
    for (let i = 0; i < this.next; i++) {
      const p = fly[i];
      if (this.time >= p.arrive) {
        p.mode = 'done';
        if (Math.random() < 0.025) this.shimmer.push(p); else { this.landed.push(p); this.stamp(p); }
      } else fly[keep++] = p;
    }
    if (keep !== this.next) { fly.splice(keep, this.next - keep); this.next = keep; }
    this.complete = fly.length === 0;
  }

  stamp(p) {
    const t = p.target, k = this.rect.k;
    this.system.drawPetal(this.lg, this.dpr, t.sprite, this.pad + t.u * k, this.pad + t.v * k, t.size * k, t.rot, 1, 1);
  }

  draw(g, view, t) {
    if (!this.active) return;
    const r = this.rect, dpr = view.dpr;

    // soft rosy glow behind the picture
    const glow = Math.min(1, this.time / 14) * (0.85 + 0.15 * Math.sin(t * 0.9));
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const R = Math.max(r.w, r.h) * 0.95;
    const grad = g.createRadialGradient(r.x + r.w / 2, r.y + r.h / 2, R * 0.3, r.x + r.w / 2, r.y + r.h / 2, R);
    grad.addColorStop(0, `rgba(255,150,190,${0.34 * glow})`);
    grad.addColorStop(1, 'rgba(255,150,190,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, view.w, view.h);

    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(this.layer, Math.round((r.x - this.pad) * dpr), Math.round((r.y - this.pad) * dpr));

    for (const p of this.shimmer) {
      const tg = p.target;
      const lift = Math.sin(t * 1.7 + p.phase);
      this.system.drawPetal(g, dpr, tg.sprite,
        r.x + tg.u * r.k + lift * 0.9, r.y + tg.v * r.k + Math.cos(t * 1.3 + p.phase) * 0.9,
        tg.size * r.k, tg.rot + lift * 0.22, 0.82 + 0.18 * Math.abs(Math.cos(t + p.phase)), 1);
    }

    for (let i = 0; i < this.next; i++) {
      const p = this.flying[i], tg = p.target;
      const u = Math.max(0, Math.min(1, (this.time - p.depart) / p.dur));
      const u2 = u * u, u3 = u2 * u;
      const tx = r.x + tg.u * r.k, ty = r.y + tg.v * r.k;
      const curl = Math.sin(u * Math.PI) * p.curl;
      // Hermite curve: keeps the petal's momentum, then eases to rest
      p.x = (2 * u3 - 3 * u2 + 1) * p.sx + (u3 - 2 * u2 + u) * p.mx + (-2 * u3 + 3 * u2) * tx + curl;
      p.y = (2 * u3 - 3 * u2 + 1) * p.sy + (u3 - 2 * u2 + u) * p.my + (-2 * u3 + 3 * u2) * ty - curl * 0.6;
      const e = u * u * (3 - 2 * u);
      const size = p.size0 + (tg.size * r.k - p.size0) * e;
      const spin = (1 - e) * (1 - e) * p.spin * 5;
      const rot = tg.rot + spin;
      const squash = 1 - (1 - e) * 0.75 * Math.abs(Math.sin(p.flip + u * 7));
      const mix = Math.max(0, Math.min(1, (u - 0.45) / 0.4));
      if (mix < 1) this.system.drawPetal(g, dpr, p.sprite, p.x, p.y, size, rot, squash, 1 - mix);
      if (mix > 0) this.system.drawPetal(g, dpr, tg.sprite, p.x, p.y, size, rot, squash, mix);
    }
    g.globalAlpha = 1;
  }
}
