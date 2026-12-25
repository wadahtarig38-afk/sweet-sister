'use strict';

/*
 * Turns a photograph into petal targets by Canvas pixel sampling.
 *   layer 0: an even jittered hex grid, so every visible part is covered
 *   layer 1: smaller petals on edges, skin and other detailed areas
 *   layer 2: the finest petals on the strongest features (eyes, mouth, hair strands)
 * Targets are stored in image units, so resizing the window never needs resampling.
 */
class ImageProcessor {
  static load(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('The photograph could not be loaded.'));
      img.src = src;
    });
  }

  process(img, budget) {
    const k = 640 / Math.max(img.width, img.height);
    const w = Math.max(1, Math.round(img.width * k));
    const h = Math.max(1, Math.round(img.height * k));
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, 0, 0, w, h);
    const px = g.getImageData(0, 0, w, h).data;

    const lum = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) lum[i] = 0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2];

    const edge = new Float32Array(w * h);
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const i = y * w + x;
        const gx = lum[i - w + 1] + 2 * lum[i + 1] + lum[i + w + 1] - lum[i - w - 1] - 2 * lum[i - 1] - lum[i + w - 1];
        const gy = lum[i + w - 1] + 2 * lum[i + w] + lum[i + w + 1] - lum[i - w - 1] - 2 * lum[i - w] - lum[i - w + 1];
        edge[i] = Math.hypot(gx, gy);
      }
    }

    const clampX = x => Math.max(0, Math.min(w - 1, x | 0));
    const clampY = y => Math.max(0, Math.min(h - 1, y | 0));

    const colourAt = (x, y, r) => {
      let R = 0, G = 0, B = 0, A = 0, n = 0;
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          const i = (clampY(y + dy) * w + clampX(x + dx)) * 4;
          R += px[i]; G += px[i + 1]; B += px[i + 2]; A += px[i + 3]; n++;
        }
      }
      return [R / n, G / n, B / n, A / n];
    };

    const importance = (x, y) => {
      const i = clampY(y) * w + clampX(x);
      const r = px[i * 4], gr = px[i * 4 + 1], b = px[i * 4 + 2];
      const skin = r > 80 && r > gr + 12 && gr > b - 8 && r - b > 25 && r - b < 130;
      const centre = 1 - Math.min(1, Math.hypot(x / w - 0.5, y / h - 0.42) * 1.6);
      return Math.min(1, edge[i] / 220) * (0.7 + centre * 0.6) + (skin ? 0.16 + centre * 0.2 : 0);
    };

    // spacing is solved from the particle budget (about 45% base, 35% mid, 20% fine)
    const base = Math.sqrt((w * h) / (budget * 0.45 * 0.866));
    const targets = [];

    const addGrid = (step, layer, size, accept) => {
      let row = 0;
      for (let y = step / 2; y < h; y += step * 0.866, row++) {
        for (let x = (row % 2 ? step : step / 2); x < w + step / 2; x += step) {
          const u = x + (Math.random() - 0.5) * step * 0.3;
          const v = y + (Math.random() - 0.5) * step * 0.3;
          if (accept && !accept(u, v)) continue;
          const col = colourAt(u | 0, v | 0, layer === 0 ? 2 : layer === 1 ? 1 : 0);
          if (col[3] < 100) continue;               // silhouette of transparent images
          targets.push(this.makeTarget(u, v, step * size, layer, col, edge, w, h));
        }
      }
    };

    // choose thresholds as quantiles, so any photograph fills the budget
    const scores = [];
    for (let i = 0; i < 6000; i++) scores.push(importance(Math.random() * w, Math.random() * h));
    scores.sort((a, b) => b - a);
    const quantile = f => scores[Math.min(scores.length - 1, (f * scores.length) | 0)];

    const mid = base * 0.66, fine = base * 0.46;
    const midShare = Math.min(0.8, budget * 0.35 / ((w * h) / (mid * mid * 0.866)));
    const fineShare = Math.min(0.5, budget * 0.20 / ((w * h) / (fine * fine * 0.866)));
    const t1 = quantile(midShare), t2 = quantile(fineShare);

    addGrid(base, 0, 2.05, null);
    addGrid(mid, 1, 1.75, (x, y) => importance(x, y) > t1);
    addGrid(fine, 2, 1.6, (x, y) => importance(x, y) > t2);

    return { width: w, height: h, targets };
  }

  makeTarget(u, v, size, layer, col, edge, w, h) {
    let [r, g, b] = col;
    const l = 0.299 * r + 0.587 * g + 0.114 * b;
    // gentle saturation and contrast lift, then a blossom tint strongest in highlights
    const boost = c => (l + (c - l) * 1.08 - 128) * 1.05 + 128;
    r = boost(r); g = boost(g); b = boost(b);
    const tint = 0.04 + 0.10 * Math.max(0, l / 255 - 0.45);
    r += (255 - r) * tint; g += (188 - g) * tint; b += (210 - b) * tint;
    const fix = c => Math.max(0, Math.min(255, c | 0));
    // petals lie along contours so edges stay crisp
    const x = Math.max(1, Math.min(w - 2, u | 0)), y = Math.max(1, Math.min(h - 2, v | 0));
    const i = y * w + x;
    let rot = Math.random() * 6.283;
    if (edge[i] > 60) {
      const gx = edge[i + 1] - edge[i - 1], gy = edge[i + w] - edge[i - w];
      rot = Math.atan2(gy, gx) + Math.PI / 2 + (Math.random() - 0.5) * 0.5 + (Math.random() < 0.5 ? Math.PI : 0);
    }
    return { u, v, size, layer, rot, sprite: PetalArt.sprite(fix(r), fix(g), fix(b)) };
  }
}
