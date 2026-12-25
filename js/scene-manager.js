'use strict';

const ease = x => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
const span = (t, a, b) => ease((t - a) / (b - a));

/* Scenery, the living tree, the camera and the cinematic timeline. */
class SceneManager {
  constructor(canvas) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d');
    this.view = { w: 1, h: 1, dpr: 1 };
    this.system = new ParticleSystem();
    this.wind = new WindSystem();
    this.formation = new ImageFormationController(this.system);
    this.data = null;
    this.T = { fall: 6, wind: 15, form: 21 };        // scene start times in seconds
    this.buildTree();
    this.reset();
  }

  reset() {
    this.t = 0;
    this.emitDebt = 0;
    this.system.clear();
    this.formation.reset();
  }

  setImage(data) { this.data = data; this.reset(); }

  resize(w, h, dpr) {
    Object.assign(this.view, { w, h, dpr });
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.paintScenery();
    if (this.formation.active) this.formation.layout(this.data, this.view);
  }

  /* ---------- tree (tree units: trunk base at 0,0; about 1000 tall) ---------- */
  buildTree() {
    let seed = 11;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    this.tips = [];
    const grow = (len, width, angle, depth) => {
      const node = { len, width, angle, depth, bend: (rnd() - 0.5) * 0.35, phase: rnd() * 6.28, kids: [], blooms: [] };
      if (depth >= 3) {
        const n = depth >= 5 ? 3 : 1;
        for (let i = 0; i < n; i++) {
          node.blooms.push({ at: 0.35 + rnd() * 0.75, dx: (rnd() - 0.5) * 80, dy: (rnd() - 0.5) * 65,
            s: 52 + rnd() * 66, v: (rnd() * 5) | 0, phase: rnd() * 6.28 });
        }
      }
      if (depth < 6) {
        const n = depth < 2 || rnd() < 0.3 ? 3 : 2;
        for (let i = 0; i < n; i++) {
          const spread = (i - (n - 1) / 2) * (0.78 + rnd() * 0.3) + (rnd() - 0.5) * 0.3;
          // droop outward limbs so the crown spreads wide
          let a = spread + angle * 0.12;
          node.kids.push(grow(len * (0.72 + rnd() * 0.12), width * (n === 3 ? 0.56 : 0.64), a, depth + 1));
        }
      }
      return node;
    };
    this.tree = grow(235, 92, 0.06, 0);

    // pre-painted blossom clusters
    const palettes = ['#ffc1d6', '#ffd9e6', '#f79ab9', '#fff0f4', '#ffaecb'];
    this.clusters = palettes.map(colour => {
      const c = document.createElement('canvas');
      c.width = c.height = 160;
      const g = c.getContext('2d');
      for (let i = 0; i < 46; i++) {
        const a = rnd() * 6.28, d = Math.sqrt(rnd()) * 62;
        const x = 80 + Math.cos(a) * d, y = 80 + Math.sin(a) * d * 0.8, s = 9 + rnd() * 9, turn = rnd() * 6.28;
        const fill = rnd() < 0.7 ? colour : palettes[(rnd() * 5) | 0];
        for (let k = 0; k < 5; k++) {
          g.save();
          g.translate(x, y); g.rotate(turn + k * 1.2566); g.translate(0, -s * 0.48);
          g.fillStyle = fill;
          g.globalAlpha = 0.93;
          PetalArt.path(g, s);
          g.fill();
          g.restore();
        }
        g.globalAlpha = 1;
        g.fillStyle = '#d4527e';
        g.beginPath(); g.arc(x, y, s * 0.14, 0, 6.28); g.fill();
      }
      return c;
    });
  }

  drawTree(g, gust, power) {
    this.tips.length = 0;
    const blooms = [];
    const walk = (n, x, y, parent) => {
      const sway = (gust * 0.012 + power * 0.03 + Math.sin(this.t * 1.6 + n.phase) * 0.006) * n.depth;
      const a = parent + n.angle + sway;
      const ex = x + Math.sin(a) * n.len, ey = y - Math.cos(a) * n.len;
      const mx = (x + ex) / 2 + Math.cos(a) * n.len * n.bend, my = (y + ey) / 2 + Math.sin(a) * n.len * n.bend;
      g.lineWidth = Math.max(2, n.width);
      g.strokeStyle = '#3d2230';
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(mx, my, ex, ey); g.stroke();
      if (n.width > 7) {                             // moonlit edge and bark grain
        g.lineWidth = n.width * 0.16;
        g.strokeStyle = 'rgba(255,176,160,.35)';
        g.beginPath(); g.moveTo(x - n.width * 0.3, y); g.quadraticCurveTo(mx - n.width * 0.3, my, ex - n.width * 0.22, ey); g.stroke();
        g.lineWidth = n.width * 0.07;
        g.strokeStyle = 'rgba(20,6,14,.5)';
        g.beginPath(); g.moveTo(x + n.width * 0.14, y); g.quadraticCurveTo(mx + n.width * 0.2, my, ex + n.width * 0.08, ey); g.stroke();
      }
      for (const b of n.blooms) blooms.push([x + (ex - x) * b.at + b.dx, y + (ey - y) * b.at + b.dy, b]);
      for (const k of n.kids) walk(k, ex, ey, a);
    };
    g.lineCap = 'round';
    // flared roots
    g.fillStyle = '#3d2230';
    g.beginPath();
    g.moveTo(-140, 24);
    g.quadraticCurveTo(-45, -5, -40, -130);
    g.lineTo(44, -130);
    g.quadraticCurveTo(55, -5, 160, 24);
    g.quadraticCurveTo(10, 4, -140, 24);
    g.fill();
    walk(this.tree, 0, 0, 0);
    for (const [x, y, b] of blooms) {
      const wob = Math.sin(this.t * 2.2 + b.phase) * (3 + power * 9);
      g.drawImage(this.clusters[b.v], x - b.s / 2 + wob, y - b.s / 2 + wob * 0.4, b.s, b.s);
      this.tips.push([x + wob, y]);
    }
  }

  /* ---------- painted anime background ---------- */
  paintScenery() {
    const { w, h, dpr } = this.view;
    const c = this.scenery || (this.scenery = document.createElement('canvas'));
    const W = w * 1.6, H = h * 1.2, d = Math.min(dpr, 1.5);
    c.width = Math.round(W * d); c.height = Math.round(H * d);
    const g = c.getContext('2d');
    g.scale(d, d);
    const hz = H * 0.68, m = Math.min(W, H);

    const sky = g.createLinearGradient(0, 0, 0, hz);
    [[0, '#35386f'], [0.3, '#6c68a8'], [0.6, '#c58ab7'], [0.82, '#ffb3b0'], [1, '#ffe3c2']]
      .forEach(s => sky.addColorStop(...s));
    g.fillStyle = sky; g.fillRect(0, 0, W, hz + 2);

    const sx = W * 0.66, sy = hz - m * 0.2;
    const sun = g.createRadialGradient(sx, sy, 0, sx, sy, m * 0.45);
    sun.addColorStop(0, 'rgba(255,252,230,1)');
    sun.addColorStop(0.11, 'rgba(255,238,210,.95)');
    sun.addColorStop(0.13, 'rgba(255,205,185,.45)');
    sun.addColorStop(1, 'rgba(255,190,180,0)');
    g.fillStyle = sun; g.fillRect(0, 0, W, hz);

    let seed = 5;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 30; i++) {                   // stars high up
      g.fillStyle = `rgba(255,255,255,${0.2 + rnd() * 0.5})`;
      g.fillRect(rnd() * W, rnd() * H * 0.22, 1.5, 1.5);
    }
    const cloud = (x, y, s, colour) => {             // flat-bottomed anime cumulus
      g.fillStyle = colour;
      g.beginPath();
      for (let i = -3; i <= 3; i++) {
        const r = s * (1 - Math.abs(i) * 0.22) * (0.7 + rnd() * 0.5);
        g.moveTo(x + i * s * 0.75 + r, y);
        g.arc(x + i * s * 0.75, y, r, Math.PI, 0);
      }
      g.fill();
    };
    for (let i = 0; i < 9; i++) {
      const x = rnd() * W, y = H * (0.14 + rnd() * 0.34), s = m * (0.025 + rnd() * 0.035);
      cloud(x, y, s, 'rgba(255,190,205,.55)');
      cloud(x + s * 0.3, y - s * 0.18, s * 0.8, 'rgba(255,232,230,.5)');
    }

    // Mount Fuji
    const fx = W * 0.38, fy = hz - m * 0.33, fw = m * 0.6;
    g.fillStyle = '#80719f';
    g.beginPath();
    g.moveTo(fx - fw, hz);
    g.quadraticCurveTo(fx - fw * 0.3, hz - m * 0.12, fx - fw * 0.12, fy);
    g.lineTo(fx + fw * 0.12, fy);
    g.quadraticCurveTo(fx + fw * 0.3, hz - m * 0.12, fx + fw, hz);
    g.fill();
    g.fillStyle = '#fbe9f0';
    g.beginPath();
    g.moveTo(fx - fw * 0.12, fy); g.lineTo(fx + fw * 0.12, fy);
    g.lineTo(fx + fw * 0.23, fy + m * 0.092);
    [[0.13, 0.066], [0.07, 0.11], [0.0, 0.07], [-0.08, 0.105], [-0.14, 0.064], [-0.23, 0.092]]
      .forEach(([a, b]) => g.lineTo(fx + fw * a, fy + m * b));
    g.fill();

    const ridge = (base, amp, colour, phase) => {
      g.fillStyle = colour;
      g.beginPath(); g.moveTo(0, H);
      for (let x = 0; x <= W + 12; x += 12) {
        g.lineTo(x, base - amp * (0.5 + 0.3 * Math.sin(x / m * 5 + phase) + 0.2 * Math.sin(x / m * 13 + phase * 3)));
      }
      g.lineTo(W, H); g.fill();
    };
    ridge(hz, m * 0.09, '#6d5788', 1);
    ridge(hz + m * 0.02, m * 0.05, '#554573', 4);

    // pagoda and distant blossom groves
    const px = W * 0.7, ps = m * 0.026;
    g.fillStyle = '#3e2c55';
    for (let i = 0; i < 4; i++) {
      const y = hz - m * 0.02 - i * ps * 1.25, half = ps * (1.7 - i * 0.22);
      g.fillRect(px - half * 0.45, y - ps, half * 0.9, ps);
      g.beginPath();
      g.moveTo(px - half * 1.25, y - ps * 0.8); g.quadraticCurveTo(px, y - ps * 1.75, px + half * 1.25, y - ps * 0.8);
      g.lineTo(px, y - ps * 1.05); g.fill();
    }
    g.fillRect(px - 1, hz - m * 0.02 - ps * 6.8, 2, ps * 1.8);
    for (let i = 0; i < 260; i++) {
      g.fillStyle = ['#c97ca6', '#e59abb', '#a96795'][i % 3];
      g.beginPath(); g.arc(rnd() * W, hz + rnd() * m * 0.012, m * (0.004 + rnd() * 0.012), 0, 6.28); g.fill();
    }

    // lake with reflections
    const water = g.createLinearGradient(0, hz, 0, H * 0.82);
    water.addColorStop(0, '#d995b0'); water.addColorStop(1, '#575088');
    g.fillStyle = water; g.fillRect(0, hz + m * 0.012, W, H - hz);
    for (let i = 0; i < 240; i++) {
      const near = i < 90;
      g.fillStyle = `rgba(255,232,214,${near ? 0.45 : 0.18})`;
      const y = hz + m * 0.02 + rnd() * (H * 0.82 - hz);
      const x = near ? sx + (rnd() - 0.5) * m * 0.2 : rnd() * W;
      g.fillRect(x, y, 6 + rnd() * m * 0.04, 1.3);
    }

    // torii gate
    const tx = W * 0.6, ty = hz + m * 0.045, s = m * 0.055;
    g.fillStyle = '#b03a4c';
    g.fillRect(tx - s * 0.75, ty - s * 1.45, s * 0.14, s * 1.5);
    g.fillRect(tx + s * 0.61, ty - s * 1.45, s * 0.14, s * 1.5);
    g.fillRect(tx - s * 0.9, ty - s * 1.15, s * 1.8, s * 0.11);
    g.beginPath();
    g.moveTo(tx - s * 1.15, ty - s * 1.68); g.quadraticCurveTo(tx, ty - s * 1.45, tx + s * 1.15, ty - s * 1.68);
    g.lineTo(tx + s, ty - s * 1.42); g.quadraticCurveTo(tx, ty - s * 1.27, tx - s, ty - s * 1.42);
    g.fill();

    // foreground meadow
    ridge(H * 0.855, m * 0.05, '#41355a', 2);
    ridge(H * 0.9, m * 0.04, '#2b2140', 5);
    for (let i = 0; i < 700; i++) {
      g.fillStyle = ['#ffc4d8', '#e88bb0', '#fff0f4'][i % 3];
      g.globalAlpha = 0.35 + rnd() * 0.5;
      g.beginPath(); g.ellipse(rnd() * W, H * (0.85 + rnd() * 0.15), 1 + rnd() * 3, 1 + rnd() * 1.5, rnd() * 3, 0, 6.28); g.fill();
    }
    g.globalAlpha = 1;
  }

  /* camera: slow push-in, then tracking with the wind */
  camera() {
    const t = this.t, { w, h } = this.view;
    const approach = span(t, 0, this.T.wind + 1);
    const follow = span(t, this.T.wind, this.T.form + 3);
    return {
      zoom: 1 + approach * 0.2 + follow * 0.1,
      panX: -follow * w * 0.3,
      panY: approach * h * 0.025
    };
  }

  treePlacement() {
    const { w, h } = this.view;
    const scale = Math.min(h * 0.8 / 920, w / 900);
    return { x: w * (w < h ? 0.42 : 0.36), y: h * 0.9, scale };
  }

  /* world (screen at zoom 1) to screen */
  project(x, y, cam, depth) {
    const { w, h } = this.view;
    const z = 1 + (cam.zoom - 1) * depth;
    return [(x - w / 2) * z + w / 2 + cam.panX * depth, (y - h * 0.6) * z + h * 0.6 + cam.panY * depth];
  }

  update(dt) {
    this.t += dt;
    const t = this.t, T = this.T, { w, h } = this.view;
    const power = span(t, T.wind, T.wind + 2.5) * (1 - span(t, T.form, T.form + 4) * 0.75);
    this.wind.update(t, power);

    // petals leave the blossoms in steadily growing numbers
    if (t > T.fall - 1.5 && t < T.form && this.tips.length) {
      const max = Math.min(1700, Math.max(700, (w * h) / 700));
      const rate = 45 + 190 * span(t, T.fall, T.wind + 1);
      this.emitDebt += rate * dt;
      const cam = this.camera(), tp = this.treePlacement();
      while (this.emitDebt >= 1) {
        this.emitDebt--;
        if (this.system.petals.length >= max) continue;
        const [x, y] = this.tips[(Math.random() * this.tips.length) | 0];
        const [sx, sy] = this.project(tp.x + x * tp.scale, tp.y + y * tp.scale, cam, 1);
        if (t > T.wind && Math.random() < 0.45) this.system.emit(-20, Math.random() * h);
        else this.system.emit(sx, sy);
      }
    }

    if (!this.formation.active && t >= T.form && this.data) this.formation.start(this.data, this.view);
    const gather = this.formation.active ? 0.8 : span(t, T.wind + 3.5, T.form) * 0.8;
    this.system.update(dt, t, this.wind, this.view, this.formation.complete ? 0 : gather);
    this.formation.update(dt, t);
  }

  draw() {
    const g = this.g, t = this.t, T = this.T, { w, h, dpr } = this.view;
    const cam = this.camera();
    const fade = span(t, T.wind + 2, T.form + 6);    // environment recedes

    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.globalAlpha = 1;
    g.fillStyle = '#170c1b';
    g.fillRect(0, 0, w, h);

    if (fade < 1) {
      const [x0, y0] = this.project(-w * 0.1, -h * 0.1, cam, 0.55);
      const z = 1 + (cam.zoom - 1) * 0.55;
      g.drawImage(this.scenery, x0, y0, w * 1.6 * z, h * 1.2 * z);

      const tp = this.treePlacement();
      const [bx, by] = this.project(tp.x, tp.y, cam, 1);
      const s = tp.scale * cam.zoom;
      g.save();
      g.translate(bx, by);
      g.scale(s, s);
      this.drawTree(g, this.wind.gust(), this.wind.strength);
      g.restore();

      // light shafts and haze
      g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 4; i++) {
        const a = 0.035 + 0.02 * Math.sin(t * 0.5 + i * 2);
        g.fillStyle = `rgba(255,205,180,${a})`;
        g.beginPath();
        g.moveTo(w * 0.72, -20);
        g.lineTo(w * (0.02 + i * 0.24), h);
        g.lineTo(w * (0.12 + i * 0.24), h);
        g.fill();
      }
      g.globalCompositeOperation = 'source-over';

      g.fillStyle = `rgba(23,12,27,${fade})`;
      g.fillRect(0, 0, w, h);
    }

    // wind streaks
    const power = this.wind.strength * (1 - fade);
    if (power > 0.02) {
      g.strokeStyle = `rgba(255,236,242,${power * 0.3})`;
      g.lineWidth = 1.2;
      for (let i = 0; i < 18; i++) {
        const x = ((i * 293 + t * (650 + i * 23)) % (w + 500)) - 300, y = (i * 137.5) % h;
        g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + 70, y - 18, x + 140, y + 16, x + 220, y - 6); g.stroke();
      }
    }

    this.formation.draw(g, this.view, t);
    this.system.drawFalling(g, dpr, this.formation.active ? 1 : 1.25);

    // vignette and opening fade-in
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.globalAlpha = 1;
    const v = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.45, w / 2, h / 2, Math.hypot(w, h) * 0.6);
    v.addColorStop(0, 'rgba(15,6,18,0)');
    v.addColorStop(1, 'rgba(15,6,18,.45)');
    g.fillStyle = v;
    g.fillRect(0, 0, w, h);
    if (t < 2) { g.fillStyle = `rgba(20,10,24,${1 - span(t, 0, 2)})`; g.fillRect(0, 0, w, h); }
  }
}
