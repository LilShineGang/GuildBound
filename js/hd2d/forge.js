// ============================================================
// Forja de sprites: pinta pixel art original por código.
// Cada pieza (elipse, polígono, cápsula) se sombrea con una luz
// desde arriba-izquierda, se cuantiza a una rampa de color y al
// final se añade un contorno selectivo. Todo a 1 px real.
// ============================================================
export const RAMPS = {
  skin: ['#5a2a2c', '#9a5540', '#cf8a5e', '#efb98a', '#ffdfb5'], tan: ['#40201e', '#74402c', '#a5653f', '#cc8e5c', '#eab988'], dark: ['#26120f', '#482619', '#6d3f27', '#935c3a', '#b98155'],
  steel: ['#1e2233', '#3d4660', '#6b7893', '#a3b0c4', '#e6eef7'], iron: ['#17181f', '#2d303c', '#4b505f', '#747b8a', '#a9b0bb'],
  gold: ['#4a2410', '#8a4f17', '#c98a26', '#f3c14b', '#fff0a6'], bronze: ['#301710', '#5e321c', '#935a2f', '#c58a50', '#edc48a'],
  wood: ['#24120c', '#472617', '#704125', '#996239', '#c08d59'], leather: ['#22130f', '#43261a', '#6b4129', '#93623d', '#bb8b5b'],
  red: ['#350d1a', '#6c1626', '#aa2a30', '#dc5540', '#ff9a69'], blue: ['#121538', '#212f6b', '#3555a6', '#5a8cd8', '#a0cdf7'],
  green: ['#0f2420', '#1c4632', '#35713f', '#639e4b', '#a9cf6a'], violet: ['#1c1034', '#3a2064', '#623a99', '#9164c8', '#caa3ee'],
  teal: ['#0c2229', '#174450', '#2a6f76', '#4ca29b', '#95d8c0'], white: ['#4a4966', '#8482a0', '#bab8cb', '#e6e2e6', '#ffffff'],
  cream: ['#4d3a35', '#8b6f5a', '#c4a681', '#ebd6ae', '#fff6dc'], black: ['#0c0a14', '#1b1826', '#2f2b3d', '#4a4559', '#6c667b'],
  blonde: ['#5a2f14', '#9c5f20', '#d79a38', '#f7ce67', '#fff0b0'], brown: ['#1f100e', '#3f211a', '#653827', '#8c5638', '#b67f55'],
  ginger: ['#3c1210', '#7a2a18', '#b84d22', '#e47e3a', '#ffb870'], grey: ['#35343f', '#5e5d6b', '#8d8c98', '#bcbbc3', '#ebeaee'],
  pink: ['#40152f', '#7f2d58', '#c1557f', '#ee8ea6', '#ffc9cd'], bone: ['#3b2f33', '#77665f', '#b3a288', '#ddd0ad', '#fdf7dd'],
  slime: ['#0c2a30', '#17575a', '#2b9384', '#63cfa4', '#c9ffd2'], ember: ['#3d0a10', '#8f1f14', '#dd5417', '#ff9d2e', '#fff1a0'],
  ice: ['#142a55', '#2b5a99', '#56a0d9', '#9fdcf5', '#f0ffff'], abyss: ['#0b0720', '#1f1450', '#40288f', '#7550d6', '#c4a6ff'],
};
const cacheRgb = new Map();
const rgb = h => { let v = cacheRgb.get(h); if (!v) { const n = parseInt(h.slice(1), 16); v = [n >> 16, (n >> 8) & 255, n & 255]; cacheRgb.set(h, v); } return v; };
const LX = -0.5, LY = -0.72, LZ = 0.48;

export class Forge {
  constructor(w, h) { this.w = w; this.h = h; this.col = new Array(w * h).fill(null); this.key = new Int16Array(w * h); this.part = 0; this.ox = 0; this.oy = 0; }
  ramp(r) { return typeof r === 'string' ? RAMPS[r] : r; }
  set(x, y, r, s) { // s: 0..4 índice de rampa
    x = Math.round(x + this.ox); y = Math.round(y + this.oy);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const R = this.ramp(r), i = y * this.w + x;
    this.col[i] = [R, Math.max(0, Math.min(R.length - 1, Math.round(s)))]; this.key[i] = this.part;
  }
  px(x, y, r, s = 2) { this.set(x, y, r, s); return this; }
  begin() { this.part++; return this; }
  // Elipse/esfera sombreada. flat: 0 esfera … 1 plana
  ball(cx, cy, rx, ry, r, { light = 0, rot = 0, flat = 0, cut } = {}) {
    this.begin(); const m = Math.ceil(Math.max(rx, ry)) + 1, c = Math.cos(rot), s = Math.sin(rot);
    for (let y = Math.floor(cy - m); y <= cy + m; y++) for (let x = Math.floor(cx - m); x <= cx + m; x++) {
      const dx = x - cx, dy = y - cy, u = (dx * c + dy * s) / rx, v = (-dx * s + dy * c) / ry, d = u * u + v * v;
      if (d > 1 || cut?.(x, y)) continue;
      const nz = Math.sqrt(1 - d), nx = (u * c - v * s) * (1 - flat), ny = (u * s + v * c) * (1 - flat);
      this.set(x, y, r, 2.05 + (nx * LX + ny * LY + nz * LZ) * 2.1 + light);
    }
    return this;
  }
  // Polígono; sombreado horizontal como cilindro (round) + caída vertical
  poly(pts, r, { light = 0, round = 1, fall = 0.8, folds = 0, seed = 0 } = {}) {
    this.begin(); const ys = pts.map(p => p[1]), y0 = Math.floor(Math.min(...ys)), y1 = Math.ceil(Math.max(...ys));
    for (let y = y0; y <= y1; y++) {
      const xs = []; const yy = Math.min(Math.max(y, Math.min(...ys) + 0.01), Math.max(...ys) - 0.01);
      for (let i = 0; i < pts.length; i++) { const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length]; if ((ay <= yy) !== (by <= yy)) xs.push(ax + (yy - ay) / (by - ay) * (bx - ax)); }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const a = Math.round(xs[k]), b = Math.round(xs[k + 1]), mid = (a + b) / 2, hw = Math.max(1, (b - a) / 2);
        for (let x = a; x <= b; x++) {
          const u = (x - mid) / hw, v = (y - y0) / Math.max(1, y1 - y0);
          let s = 2.35 - u * 1.25 * round - (Math.abs(u) > 0.8 ? 0.3 : 0) - (v - 0.35) * fall + light;
          if (folds) s += Math.sin(u * folds * 3.1 + v * 1.5 + seed) * 0.75 * (0.35 + v);
          this.set(x, y, r, s);
        }
      }
    }
    return this;
  }
  // Cápsula (extremidades, mangos)
  limb(x0, y0, x1, y1, r0, r1, r, { light = 0 } = {}) {
    this.begin(); const L = Math.hypot(x1 - x0, y1 - y0) || 1, m = Math.max(r0, r1) + 1;
    for (let y = Math.floor(Math.min(y0, y1) - m); y <= Math.max(y0, y1) + m; y++) for (let x = Math.floor(Math.min(x0, x1) - m); x <= Math.max(x0, x1) + m; x++) {
      const k = Math.max(0, Math.min(1, ((x - x0) * (x1 - x0) + (y - y0) * (y1 - y0)) / (L * L)));
      const px = x0 + (x1 - x0) * k, py = y0 + (y1 - y0) * k, rr = r0 + (r1 - r0) * k, dx = x - px, dy = y - py, d = Math.hypot(dx, dy);
      if (d > rr) continue;
      const nx = dx / Math.max(rr, 0.8), ny = dy / Math.max(rr, 0.8);
      this.set(x, y, r, 2.4 + (nx * LX + ny * LY) * 1.9 + light);
    }
    return this;
  }
  line(x0, y0, x1, y1, r, s = 3) { const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)))); for (let i = 0; i <= n; i++) this.set(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, r, s); return this; }
  // Contorno exterior + separación interior entre piezas
  outline({ color = '#140b18', inner = true } = {}) {
    const { w, h, col, key } = this, out = col.slice(), O = [[color], 0];
    const at = (x, y) => x < 0 || y < 0 || x >= w || y >= h ? null : col[y * w + x];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!col[i]) { if (at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1)) out[i] = O; continue; }
      if (inner && col[i][1] > 0) {
        const up = at(x, y - 1) && key[i - w] !== key[i] && key[i - w] > key[i], lf = at(x - 1, y) && x && key[i - 1] !== key[i] && key[i - 1] > key[i], rt = at(x + 1, y) && key[i + 1] > key[i];
        if (up) out[i] = [col[i][0], Math.max(0, col[i][1] - 2)]; else if (lf || rt) out[i] = [col[i][0], Math.max(0, col[i][1] - 1)];
      }
    }
    this.col = out; return this;
  }
  blit(ctx, x, y) {
    const im = ctx.createImageData(this.w, this.h);
    this.col.forEach((c, i) => { if (c) { im.data.set(rgb(c[0][c[1]]), i * 4); im.data[i * 4 + 3] = 255; } });
    ctx.putImageData(im, x, y);
  }
}
