// ============================================================
// Bestiario original de Guildbound, pintado con la forja.
// Una hoja por monstruo, una fila, siempre mirando a la IZQUIERDA:
//   0-3 reposo · 4 preparación · 5 golpe · 6 remate · 7 herido
// Suelo: último píxel de los pies en fh-4 (contorno en fh-3).
// ============================================================
import { Forge, RAMPS } from './forge.js';

// ---------- Rampas propias ----------
const R = {
  shroud: ['#1a1830', '#343257', '#5a5a88', '#8d90b8', '#c9cfe6'], soul: ['#0a3a44', '#14808a', '#35c9b8', '#9cf7da', '#f4fff4'],
  bat: ['#241026', '#4a2146', '#7c3a62', '#b0607c', '#e29a9c'], stone: ['#23222e', '#444352', '#6e6d7a', '#9b9a9e', '#cfccc2'],
  moss: ['#16281c', '#2e4a24', '#53762c', '#89a83c', '#cbdc6e'], bark: ['#1f1517', '#41302a', '#6b5140', '#977a5a', '#c8ac80'],
  mire: ['#14242a', '#27473f', '#457255', '#7ba263', '#c0d488'], belly: ['#4d4436', '#867a52', '#bdb374', '#e4dda0', '#fbf8d4'],
  sand: ['#4a2b26', '#8a5a3c', '#c49058', '#e8c080', '#fff0bc'], chitin: ['#3a1420', '#74282c', '#b04e38', '#e0884c', '#ffcf8c'], plum: ['#22142e', '#3e2450', '#633c70', '#8f6090', '#c49ab8'],
  prism: ['#2c2a78', '#4a64c4', '#5cb4e4', '#a6ecee', '#ffffff'], rose: ['#4c1d64', '#8c3a9c', '#d466bc', '#ff9fcb', '#ffe8f0'],
  djinn: ['#1a1c56', '#2b4594', '#3f80c4', '#6cc0de', '#c8f4ec'], nebula: ['#1c0f44', '#43237e', '#7a3cb4', '#c266d4', '#ffb4e4'],
  night: ['#0e0a28', '#1c1748', '#332c74', '#5450a6', '#8f92dc'], moon: ['#37345a', '#615f86', '#9492ae', '#c6c3cc', '#f6f0e2'],
  solar: ['#7a1c24', '#d4502a', '#ff9a34', '#ffdc6a', '#ffffe4'], flesh: ['#4a1a2c', '#8a3444', '#c8605c', '#ec9a80', '#ffd2b0'],
  willow: ['#142a2a', '#24504a', '#3f7d5a', '#7cad62', '#cfe08a'],
};
const { sin, cos, PI, abs, max, min, round, floor, hypot, atan2, sqrt } = Math;
const rad = d => d * PI / 180, mix = (a, b, k) => a + (b - a) * k;
const hash = (x, y, s = 0) => { const v = sin(x * 12.9898 + y * 78.233 + s * 37.719) * 43758.5453; return v - floor(v); };

// ---------- Pincel: la forja con herramientas para bestias ----------
class Brush extends Forge {
  // bx, by: margen extra por los lados y por arriba (no afecta a las coordenadas de dibujo)
  constructor(w, h, bx = 0, by = 0) { super(w + bx * 2, h + by); this.bx = bx; this.by = by; this.G = h - 4; }
  set(x, y, r, s) { super.set(x + this.bx, y + this.by, r, s); }
  ramp(r) { return typeof r === 'string' ? R[r] ?? RAMPS[r] : r; }
  // Tubo suave por varios puntos (colas, tentáculos, cuellos). band(t) altera el tono; rf(t) el radio
  tube(pts, r0, r1, r, { light = 0, band, rf } = {}) {
    this.begin(); const S = [], n = pts.length - 1, at = i => pts[max(0, min(n, i))];
    for (let i = 0; i < n; i++) {
      const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)], N = Math.ceil(hypot(c[0] - b[0], c[1] - b[1]) * 1.6) + 1;
      for (let j = 0; j <= N; j++) { const t = j / N, q = k => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3); S.push([q(0), q(1), (i + t) / n]); }
    }
    const best = new Map();
    for (const [sx, sy, t] of S) {
      const rr = rf ? rf(t) : mix(r0, r1, t), m = Math.ceil(rr) + 1;
      for (let y = round(sy) - m; y <= sy + m; y++) for (let x = round(sx) - m; x <= sx + m; x++) {
        const dx = x - sx, dy = y - sy, d = hypot(dx, dy) / max(0.6, rr); if (d > 1) continue;
        const k = x * 4096 + y, o = best.get(k); if (!o || d < o[0]) best.set(k, [d, x, y, dx / max(rr, 0.8), dy / max(rr, 0.8), t]);
      }
    }
    for (const [, x, y, nx, ny, t] of best.values()) this.set(x, y, r, 2.5 + (nx * -0.5 + ny * -0.72) * 1.9 + light + (band ? band(t, nx, ny) : 0));
    return S[S.length - 1];
  }
  // Brazo de dos tramos con ángulos en grados (0 = derecha, 90 = arriba, 180 = izquierda)
  arm(x, y, a1, l1, a2, l2, r0, r1, r, o = {}) {
    const ex = x + cos(rad(a1)) * l1, ey = y - sin(rad(a1)) * l1, hx = ex + cos(rad(a2)) * l2, hy = ey - sin(rad(a2)) * l2;
    this.limb(x, y, ex, ey, r0, (r0 + r1) / 2, r, o).limb(ex, ey, hx, hy, (r0 + r1) / 2, r1, o.r2 ?? r, o); return [hx, hy, ex, ey];
  }
  // Hueso: caña fina con cabezas
  bone(x0, y0, x1, y1, w = 1, r = 'bone', light = 0) {
    this.limb(x0, y0, x1, y1, w, w, r, { light }); const p = this.part;
    this.ball(x0, y0, w + 0.9, w + 0.8, r, { light }); this.part = p; this.ball(x1, y1, w + 0.9, w + 0.8, r, { light }); return this;
  }
  // Cristal/espina facetado: cara clara y cara oscura
  shard(x, y, a, len, w, r, { light = 0, waist = 0.3 } = {}) {
    this.begin(); const c = cos(rad(a)), s = -sin(rad(a)), nx = -s, ny = c, lit = nx * -0.5 + ny * -0.72 > 0 ? 1 : -1;
    for (let i = 0; i <= len; i += 0.5) { const t = i / len, q = w * (t < waist ? mix(0.65, 1, t / waist) : (1 - t) / (1 - waist)); for (let k = -q; k <= q; k += 0.5) this.set(x + c * i + nx * k, y + s * i + ny * k, r, (k * lit > 0.4 ? 3.4 : k * lit < -0.4 ? 1.5 : 4) + light - (t < 0.15 ? 0.8 : 0)); }
    return this;
  }
  flame(x, y, h, w, r, ph = 0, lean = 0) {
    this.begin(); for (let i = 0; i <= h; i++) { const t = i / h, q = w * (t < 0.3 ? mix(0.75, 1, t / 0.3) : (1 - (t - 0.3) / 0.7) ** 0.8), o = sin(t * 4 + ph) * t * w * 0.7 + lean * t * h; for (let k = -Math.ceil(q); k <= q; k++) this.set(x + o + k, y - i, r, 4.3 - abs(k) / max(1, w) * 2 - t * 2.1); }
    return this;
  }
  // Losa: polígono con canto superior iluminado
  slab(pts, r, { light = 0, round: rd = 0.45, fall = 0.9 } = {}) {
    this.poly(pts, r, { light, round: rd, fall }); const [a, b] = pts; for (let k = 0, n = max(abs(b[0] - a[0]), abs(b[1] - a[1])); k <= n; k++) this.set(mix(a[0], b[0], k / n), mix(a[1], b[1], k / n), r, 4 + light - (k / n) * 0.8); return this;
  }
  // Ojo brillante sobre cuenca oscura
  eye(x, y, r, { w = 1, h = 2, socket = true, shut = false } = {}) {
    this.begin(); if (socket === 'brow') for (let i = -1; i <= w; i++) this.px(x + i, y - 1, 'black', 0).px(x + w, y + i, 'black', 0); else if (socket) for (let j = -1; j <= h; j++) for (let i = -1; i <= w; i++) this.px(x + i, y + j, 'black', 0);
    if (shut) { for (let i = -1; i <= w; i++) this.px(x + i, y + h - 1, r, 2); return this; }
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.px(x + i, y + j, r, j || i ? 3 : 4); return this;
  }
  // Ajuste de tono sobre lo ya pintado: fn(x, y, tono, rampa) → delta
  tone(fn, only) {
    const Q = only && this.ramp(only);
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) { const c = this.col[y * this.w + x]; if (!c || (Q && c[0] !== Q)) continue; const d = fn(x - this.bx, y - this.by, c[1]); if (d) this.col[y * this.w + x] = [c[0], max(0, min(4, round(c[1] + d)))]; }
    return this;
  }
  speck(only, dens = 0.1, d = -1, seed = 0) { return this.tone((x, y) => hash(x, y, seed) < dens ? d : 0, only); }
  // Campo de estrellas en las zonas oscuras de una rampa
  stars(only, dens = 0.05, r = 'ice', seed = 0) {
    const Q = this.ramp(only), I = this.ramp(r);
    for (let y = 1; y < this.h - 1; y++) for (let x = 1; x < this.w - 1; x++) { const i = y * this.w + x, c = this.col[i]; if (c && c[0] === Q && c[1] < 3 && hash(x, y, seed) < dens) this.col[i] = [I, hash(x, y, seed + 9) < 0.45 ? 4 : 2]; }
    return this;
  }
}

// Espada: hoja recta o curva desde la mano; a en grados
function sword(f, x, y, a, L, w, r = 'steel', { curve = 0, hilt = 'bronze', grip = 3 } = {}) {
  let c = cos(rad(a)), s = -sin(rad(a)); f.begin().line(x - c * grip, y - s * grip, x + c, y + s, 'leather', 2);
  f.begin(); for (let k = -w - 1.5; k <= w + 1.5; k += 0.5) f.px(x + c * 1.6 - s * k, y + s * 1.6 + c * k, hilt, 3);
  f.begin(); let px = x + c * 2.5, py = y + s * 2.5; const lit = s * 0.5 - c * 0.72 > 0 ? 1 : -1;
  for (let i = 0; i < L; i += 0.5) { const t = i / L, an = rad(a + curve * t); c = cos(an); s = -sin(an); px += c * 0.5; py += s * 0.5; const q = w * (t > 0.8 ? (1 - t) / 0.2 : 1) * (curve ? 0.75 + t * 0.5 : 1); for (let k = -q; k <= q; k += 0.5) f.px(px - s * k, py + c * k, r, k * lit > 0.3 ? 4 : k * lit < -0.3 ? 2 : 3); }
}
function mushroom(f, x, y, h, w, r, lean = 0) {
  f.limb(x, y, x + lean, y - h, 1.2, 0.9, 'cream', { light: -0.2 }); const tx = x + lean, ty = y - h;
  f.ball(tx, ty, w, w * 0.75, r, { light: 0.4, cut: (a, b) => b > ty + 0.6 }); if (w > 2.4) f.px(tx - w * 0.4, ty - w * 0.4, 'cream', 4).px(tx + w * 0.4, ty - 1, 'cream', 3).px(tx, ty, 'cream', 3);
}
function chain(f, x0, y0, x1, y1, r = 'iron') { f.begin(); const n = max(1, round(hypot(x1 - x0, y1 - y0))); for (let i = 0; i <= n; i++) f.px(mix(x0, x1, i / n), mix(y0, y1, i / n), r, i % 2 ? 4 : 2); }

// ---------- ERA 1 · Catacumbas Olvidadas ----------
function skeleton(f, P) {
  f.oy = 4; const G = f.G - 4, x = 32 + P.x, hy = 37 + P.b * 0.5, sy = 24 + P.b, F = 32;
  const strike = P.z;
  // capa hecha jirones
  f.poly([[x, sy - 1], [x + 5, sy], [x + 9 + P.s, hy], [x + 12 + P.s * 1.5, hy + 8], [x + 8 + P.s, hy + 5], [x + 6, hy + 9], [x + 3, hy + 3]], 'red', { folds: 1.4, seed: P.s, light: -0.5 });
  // pierna trasera, pelvis, pierna delantera
  f.bone(x + 2, hy, F + 6, 44.5, 1, 'bone', -0.9).bone(F + 6, 45, F + 7, G - 2, 0.9, 'bone', -0.9).limb(F + 7, G - 0.6, F + 4, G - 0.6, 1.3, 1, 'iron', { light: -0.5 });
  f.bone(x - 1, hy, F - 5 + P.x * 0.4, 44, 1.2).limb(F - 5 + P.x * 0.4, 43.5, F - 5 + P.x * 0.4, 44.5, 2.2, 2, 'iron').bone(F - 5 + P.x * 0.5, 46, F - 5 + P.x * 0.6, G - 2, 1.1).limb(F - 4.5 + P.x * 0.6, G - 0.6, F - 8.5 + P.x * 0.6, G - 0.6, 1.6, 1.1, 'iron');
  // brazo del escudo (lejano)
  const sh = f.arm(x - 3, sy + 2, 230 - strike * 20, 6, 185, 6 - strike * 3, 1.2, 1.1, 'bone', { light: -0.8 });
  // tórax: hueco oscuro y costillas
  f.ball(x, sy + 5, 6, 6.6, 'black', { flat: 1, light: -2 }); f.limb(x + 2, sy + 1, x + 1, hy, 1.3, 1.3, 'bone', { light: -0.6 });
  f.begin(); for (let r = 0; r < 4; r++) for (let k = -5; k <= 5; k++) f.px(x + k + (r === 3 ? 0.6 : 0), sy + 2 + r * 2.6 + (1 - (k / 5) ** 2) * 1.4, 'bone', 3.6 - (k + 5) * 0.17 - r * 0.2);
  f.poly([[x - 5, hy - 2], [x + 5, hy - 2], [x + 3, hy + 2], [x, hy + 1], [x - 4, hy + 2]], 'bone', { light: -0.2 });
  f.poly([[x - 4.5, hy - 1], [x + 3.5, hy - 1], [x + 3, hy + 6], [x, hy + 4], [x - 2, hy + 8], [x - 4, hy + 5]], 'red', { folds: 1.2, seed: P.s });
  f.begin(); for (let k = -5; k <= 5; k++) f.px(x + k, hy - 2, 'leather', 3 - k * 0.2); f.px(x - 2, hy - 2, 'gold', 4).px(x - 1, hy - 2, 'gold', 3);
  // cráneo con yelmo partido
  const kx = x - 3 - strike * 1.5 + P.h * 2, ky = sy - 9.5;
  f.limb(x, sy, kx + 1, ky + 5, 1.2, 1.2, 'bone', { light: -0.8 });
  f.poly([[kx - 4, ky + 3 + P.z], [kx + 2, ky + 3], [kx + 1, ky + 7 + P.z], [kx - 4, ky + 7 + P.z * 1.5]], 'bone', { light: -0.4 });
  f.ball(kx, ky, 6, 5.8, 'bone', { light: 0.3 }); f.begin(); for (let k = 0; k < 4; k++) f.px(kx - 4 + k * 1.6, ky + 5, 'bone', 4).px(kx - 3 + k * 1.6, ky + 5, 'black', 0);
  f.begin().px(kx - 5.4, ky + 2, 'black', 0).px(kx - 5, ky + 3, 'black', 0);
  f.eye(kx - 4, ky - 0.4, 'soul', { w: 2, h: 2, shut: P.h }).eye(kx + 0.6, ky - 0.4, 'soul', { w: 2, h: 2, shut: P.h });
  f.ball(kx + 1, ky - 2.4, 6.6, 5, 'iron', { light: 0.5, cut: (a, b) => b > ky - 1.5 + (a > kx + 3.5 ? 4.5 : 0) }); f.begin(); for (let k = -6; k <= 6; k++) f.px(kx + 1 + k, ky - 2, 'bronze', 3.6 - k * 0.14);
  f.tube([[kx + 5, ky - 5], [kx + 9, ky - 7], [kx + 10, ky - 12]], 1.7, 0.5, 'cream');
  // escudo astillado
  const ex = sh[0] - 1, ey = sh[1] + 1;
  f.poly([[ex - 5, ey - 8], [ex + 4, ey - 9], [ex + 5, ey + 1], [ex + 1, ey + 9], [ex - 4, ey + 4], [ex - 6, ey - 1]], 'iron', { round: 0.7 }).poly([[ex - 3.6, ey - 6], [ex + 2.6, ey - 7], [ex + 3.4, ey + 0.4], [ex + 0.4, ey + 6], [ex - 2.8, ey + 2.6]], 'red', { round: 0.7, light: 0.2 });
  f.ball(ex, ey - 1, 2, 2, 'bronze', { light: 0.6 }); f.begin().line(ex + 2, ey - 6, ex, ey - 3, 'black', 0);
  // brazo armado
  const A = P.w ? [70, 110, 60] : P.z === 1 ? [200, 190, 200] : P.z ? [225, 215, 235] : [285 + P.s * 4, 215 + P.s * 4, 118 + P.s * 5];
  f.ball(x + 4, sy + 1.5, 3.6, 3, 'iron', { light: 0.4 }); const h = f.arm(x + 4, sy + 3, A[0], 6, A[1], 6, 1.3, 1.2, 'bone');
  sword(f, h[0], h[1], A[2], 17, 1.7, 'steel', { curve: 24 }); f.ball(h[0], h[1], 1.8, 1.7, 'bone', { light: 0.3 }); f.ball(x + 4, sy + 1, 3.6, 2.8, 'iron', { light: 0.5 });
  f.speck('steel', 0.1, -1);
}
function wraith(f, P) {
  const x = 35 + P.x * 0.8, y = 3 + P.b * 1.3, s = P.s;
  // manto con bajos deshilachados
  f.poly([[x - 5, y + 18], [x + 7, y + 16], [x + 11, y + 28], [x + 13 + s, y + 38], [x + 17 + s * 2, y + 46], [x + 10 + s * 2, y + 41], [x + 9 + s * 3, y + 48], [x + 4 + s * 2, y + 42], [x + 1 + s * 3, y + 50], [x - 2 + s * 2, y + 42], [x - 7 + s * 2, y + 46], [x - 7 + s, y + 36], [x - 8, y + 26]], 'shroud', { folds: 2.4, seed: s * 0.8, fall: 1.5, light: 0.2 });
  f.poly([[x - 5, y + 17], [x + 4, y + 16], [x + 5, y + 33], [x + 2 + s, y + 41], [x, y + 35], [x - 3 + s, y + 39], [x - 6, y + 30]], 'violet', { folds: 1.6, seed: s, fall: 1.3 });
  // brazo lejano
  const l = [x - 17 - P.z * 3 + P.w * 1 + s * 0.6, y + 17 - P.w * 13 + P.z * 3];
  f.limb(x + 5, y + 20, x + 11 + s, y + 28 - P.w * 4, 3, 3.6, 'shroud', { light: -0.4 }); f.begin(); for (let k = 0; k < 3; k++) f.line(x + 11 + s + k * 1.6, y + 31 - P.w * 4, x + 9 + s + k * 2, y + 35 - P.w * 4, 'bone', 3 - k * 0.5);
  // capucha picuda y vacío
  f.poly([[x - 9, y + 10], [x - 6, y + 3], [x + 1, y], [x + 10, y - 1 + s * 0.5], [x + 8, y + 6], [x + 9, y + 14], [x + 6, y + 20], [x - 7, y + 20]], 'shroud', { fall: 0.6, light: 0.5 });
  f.ball(x - 3, y + 11, 5.2, 6.6, 'black', { flat: 1, light: -2.2 });
  f.eye(x - 6, y + 10, 'soul', { w: 2, h: 3, socket: false, shut: P.h }).eye(x - 1, y + 10, 'soul', { w: 2, h: 3, socket: false, shut: P.h }); if (P.z) f.begin().line(x - 5, y + 15, x - 1, y + 15, 'soul', 3).line(x - 4, y + 16, x - 2, y + 16, 'soul', 2);
  f.poly([[x - 9, y + 18], [x + 7, y + 17], [x + 9, y + 22], [x + 1, y + 24], [x - 8, y + 22]], 'shroud', { light: 0.4 }); f.ball(x - 3, y + 20, 1.8, 1.8, 'gold', { light: 0.6 });
  // brazo del candil
  const e = [mix(x - 3, l[0], 0.72), mix(y + 22, l[1], 0.72)];
  f.poly([[x - 3, y + 19], [e[0], e[1] - 3], [e[0] - 2, e[1] + 2], [e[0] + 2, e[1] + 9], [e[0] + 4, e[1] + 5], [x + 1, y + 27]], 'shroud', { folds: 1, light: 0.3 });
  f.limb(e[0], e[1], l[0], l[1], 1.1, 1, 'bone'); f.ball(l[0], l[1], 1.8, 1.6, 'bone', { light: 0.3 });
  const sw = P.z * -5 + P.w * 5 + s * 1.6, lx = l[0] + sw * 0.8, ly = l[1] + 9 - abs(sw) * 0.25; chain(f, l[0], l[1] + 1, lx, ly - 3, 'gold');
  lantern(f, lx, ly, 'soul', P.z === 1 ? 1.5 : 1, s);
}
function lantern(f, x, y, r, k = 1, ph = 0) {
  f.poly([[x - 2, y - 3], [x + 2, y - 3], [x + 5, y], [x - 5, y]], 'bronze', { light: 0.5 }); f.poly([[x - 4, y + 1], [x + 4, y + 1], [x + 4, y + 9], [x - 4, y + 9]], r, { round: 0.3, fall: -0.4, light: -1 });
  f.flame(x, y + 8, 7 * k, 2.6 * k, r, ph); f.begin().line(x - 4, y + 1, x - 4, y + 9, 'bronze', 3).line(x + 4, y + 1, x + 4, y + 9, 'bronze', 1); f.limb(x - 4, y + 10, x + 4, y + 10, 1, 1, 'bronze', { light: 0.2 });
}
function wing(f, root, tips, r, bone, light = 0, sag = 0.3) {
  const p = [root, tips[0]]; for (let i = 0; i + 1 < tips.length; i++) { const a = tips[i], b = tips[i + 1]; p.push([mix(mix(a[0], b[0], 0.5), root[0], sag), mix(mix(a[1], b[1], 0.5), root[1], sag)], b); }
  f.poly(p, r, { round: 0.8, light, fall: 0.6 }); f.begin(); tips.forEach((t, i) => i ? f.line(root[0], root[1], t[0], t[1], bone, 1.2 + light) : f.limb(root[0], root[1], t[0], t[1], 1.6, 0.9, bone, { light: light + 1 })); f.shard(tips[0][0], tips[0][1], tips[0][0] < root[0] ? 120 : 60, 3.5, 0.9, 'bone');
}
function bat(f, P) {
  const x = 31 + P.x * 0.7, y = 23 + (P.z ? 2 : -P.fl * 2) - P.w * 4, u = P.z ? 0.2 : P.w ? 1 : P.h ? -0.6 : P.fl; // u: ala arriba 1 … abajo −1
  const wg = d => { const X = v => x + 1 + d * v, k = d < 0 ? 0.95 : 1; return [[X(22 * k - abs(u) * 3), y - 6 - u * 13], [X(28 * k - abs(u) * 3), y + 6 - u * 10], [X(21 * k), y + 14 - u * 5], [X(11), y + 15 - u * 2]]; };
  wing(f, [x - 3, y - 2], wg(-1), 'bat', 'bat', -0.8); wing(f, [x + 5, y - 2], wg(1), 'bat', 'bat', 0.1);
  f.limb(x, y + 9, x - 2 - P.z * 3, y + 15, 1.2, 0.8, 'brown').limb(x + 4, y + 9, x + 5 - P.z * 3, y + 15, 1.2, 0.8, 'brown'); f.begin(); for (const q of [-2, 5]) for (const k of [-1, 1]) f.px(x + q + k - P.z * 3, y + 16, 'bone', 4).px(x + q + k - P.z * 3, y + 17, 'bone', 3);
  f.ball(x + 1, y + 3, 6.6, 8.6, 'brown', { light: 0.2 }); f.ball(x - 1, y + 5, 4, 5.4, 'sand', { light: -0.4 });
  // orejas enormes
  f.poly([[x - 1, y - 6], [x + 3, y - 17], [x + 7, y - 13], [x + 5, y - 3]], 'brown', { light: 0.1 }).poly([[x + 1, y - 7], [x + 3.4, y - 14], [x + 5, y - 11], [x + 4, y - 5]], 'flesh', { light: 0 });
  f.poly([[x - 8, y - 5], [x - 10, y - 16], [x - 5, y - 13], [x - 2, y - 6]], 'brown', { light: 0.4 }).poly([[x - 7, y - 6], [x - 8.4, y - 13], [x - 5, y - 11], [x - 4, y - 7]], 'flesh', { light: 0.4 });
  f.ball(x - 2, y - 3, 7, 6, 'brown', { light: 0.5 }); f.ball(x - 5.5, y - 0.6, 3.6, 3, 'flesh', { light: 0.3 }); f.begin().px(x - 8, y - 2, 'black', 0).px(x - 6, y - 2, 'black', 0);
  f.eye(x - 7, y - 5, 'solar', { w: 2, h: 2, socket: 'brow', shut: P.h }).eye(x - 1, y - 5, 'solar', { w: 3, h: 3, socket: 'brow', shut: P.h });
  if (P.z || P.w) f.ball(x - 5, y + 3, 3, 1.4 + P.z * 1.4, 'red', { flat: 1, light: -2 }); f.begin(); for (const k of [-7, -3]) f.px(x + k, y + 2, 'white', 4).px(x + k, y + 3, 'white', 4).px(x + k, y + 4, 'white', 2);
}
function hound(f, P) {
  f.oy = 2; const G = f.G - 2, x = P.x + 2, y = 21 + P.b * 0.8, cr = P.w * 3;
  // crin y cola de fuego fatuo
  for (let i = 0; i < 6; i++) f.flame(23 + i * 5 + x + cr, y - 3 + abs(i - 2.5) * 0.5, 9 + sin(P.k + i * 1.9) * 2.5 + P.z * 3, 2.8, 'soul', P.k + i, 0.25 + P.z * 0.4);
  const T = [[46 + x, y], [52 + x, y - 3 + P.s], [55 + x, y - 10 + P.s * 2]]; f.tube(T, 1.5, 0.8, 'bone', { band: t => floor(t * 9) % 2 ? -1 : 0.4 }); f.flame(T[2][0], T[2][1] + 2, 9, 2.6, 'soul', P.k, 0.1);
  // patas: [cadera, rodilla, tobillo, pie]
  const leg = (hx, back, l, dx) => { const by = y + 5 + (back ? 0 : 1); f.bone(hx + x, by, hx + (back ? -3 : 2) + dx * 0.6 + x * 0.6, 31, 1.4, 'bone', l).bone(hx + (back ? -3 : 2) + dx * 0.6 + x * 0.6, 31, hx + (back ? 2 : -1) + dx, 37, 1, 'bone', l).limb(hx + (back ? 2 : -1) + dx, 37, hx + dx, G - 1, 1, 1, 'bone', { light: l }).limb(hx + dx + 0.5, G - 0.8, hx - 3 + dx, G - 0.6, 1.4, 1, 'bone', { light: l }); f.begin().px(hx - 4 + dx, G, 'black', 1); };
  leg(46, true, -1, P.z * 4); leg(26, false, -1, -P.z * 5);
  f.ball(31 + x + cr * 0.6, y + 5, 10, 6.4, 'black', { flat: 1, light: -2 }); f.ball(31 + x, y + 5, 4, 3, 'soul', { flat: 1, light: P.z ? 0.2 : -0.6 });
  f.begin(); for (let r = 0; r < 6; r++) for (let j = 0; j < 13 - abs(r - 2) * 1.2; j++) f.px(23.5 + r * 3.4 + x + cr * 0.6 + sin(j / 12 * PI) * -1.6, y - 1 + j, 'bone', 3.7 - j * 0.18 - r * 0.12);
  f.tube([[20 + x, y - 3], [30 + x + cr, y - 2 - cr], [40 + x, y - 1], [47 + x, y + 1]], 2.1, 1.8, 'bone', { band: t => floor(t * 24) % 3 === 0 ? -1.2 : 0.4 });
  f.ball(46 + x, y + 3, 4.4, 4, 'bone', { light: 0 }); f.begin().px(46 + x, y + 3, 'black', 0).px(47 + x, y + 3, 'black', 0);
  leg(47, true, 0.1, P.z * 5); f.ball(23 + x, y + 3, 3.6, 4.6, 'bone'); leg(22, false, 0.1, -P.z * 7 + P.w * 2);
  // cráneo canino
  const hx = 14 + x - P.z * 1 + P.w * 3, hy = y - 5 + P.z * 4 - P.w * 3 - P.h * 2, jaw = P.z ? 4 : P.w ? 2 : 0.6;
  f.limb(21 + x, y - 1, hx + 3, hy + 2, 2.4, 2.2, 'bone', { light: -0.6 }); f.shard(hx + 4, hy - 3, 60, 8, 1.8, 'bone', { light: -0.9 });
  f.poly([[hx + 3, hy + 3], [hx - 9, hy + 3 + jaw], [hx - 9, hy + 5 + jaw], [hx, hy + 6 + jaw * 0.4], [hx + 4, hy + 5]], 'bone', { light: -0.5 });
  f.poly([[hx - 1, hy - 3], [hx - 10, hy], [hx - 11, hy + 3], [hx - 1, hy + 4]], 'bone', { light: 0.5, round: 0.5 }); f.ball(hx + 1, hy, 5.4, 4.8, 'bone', { light: 0.4 }); f.shard(hx + 2, hy - 3, 78, 9, 2, 'bone');
  f.begin(); for (let k = 0; k < 4; k++) f.px(hx - 9 + k * 2.2, hy + 4, 'white', 4).px(hx - 9 + k * 2.2, hy + 2 + jaw, 'white', 3); f.px(hx - 9, hy + 5, 'white', 4).px(hx - 10, hy + 1, 'black', 0).px(hx - 9, hy + 1, 'black', 0);
  f.eye(hx - 1, hy - 1, 'soul', { w: 2, h: 2, shut: P.h }); f.speck('bone', 0.05, -1);
}
// Jefe 21: mausoleo andante con almas presas
function colossus(f, P) {
  f.oy = 10; const G = f.G - 10, x = 60 + P.x * 0.8, y = P.b, s = P.s, st = 'stone';
  const cracks = (...L) => { f.begin(); for (const [a, b, c, d] of L) f.line(a, b, c, d, 'soul', 3); };
  // brazo lejano (izquierdo): puño de sillares
  const fh = P.w ? [22, 40] : P.z ? [18 + (1 - P.z) * 8, 74] : [22 + s, 66 + y]; fh[0] += P.h * 6;
  f.slab([[x - 34, 27 + y], [x - 20, 25 + y], [x - 18, 40 + y], [x - 32, 43 + y]], st, { light: -0.7 });
  f.limb(x - 27, 40 + y, fh[0] + 4, fh[1] - 6, 6, 5, st, { light: -1 }); 
  f.slab([[fh[0] - 8, fh[1] - 9], [fh[0] + 9, fh[1] - 11], [fh[0] + 11, fh[1] + 6], [fh[0] - 6, fh[1] + 8]], st, { light: -0.3 }); f.begin(); for (let k = 0; k < 3; k++) f.line(fh[0] - 7 + k * 0.6, fh[1] - 4 + k * 4, fh[0] + 1, fh[1] - 5 + k * 4, st, 0); f.limb(fh[0] - 7, fh[1] - 11, fh[0] + 9, fh[1] - 13, 2, 2, 'bronze');
  // piernas: pilares
  for (const [lx, l] of [[74, -0.7], [44, 0]]) { f.slab([[lx - 8, 74 + y], [lx + 8, 74 + y], [lx + 7, G - 9], [lx - 7, G - 9]], st, { light: l - 0.2 }); f.begin().line(lx - 7, 81 + y, lx + 7, 81 + y, st, 0).line(lx - 2, 75 + y, lx - 2, 81 + y, st, 0); f.slab([[lx - 10, G - 10], [lx + 9, G - 10], [lx + 11, G], [lx - 13, G]], st, { light: l + 0.2 }); f.begin().line(lx - 6, G - 5, lx - 6, G, st, 0).line(lx + 1, G - 5, lx + 1, G, st, 0); }
  // cuerpo: fachada de panteón
  f.slab([[x - 24, 34 + y], [x + 24, 34 + y], [x + 20, 80 + y], [x - 20, 80 + y]], st, { round: 0.9 });
  f.begin(); for (let r = 0; r < 8; r++) for (let k = -21; k <= 21; k++) { const yy = 40 + r * 5.6 + y; f.px(x + k, yy, st, 1); if ((k + (r % 2 ? 5 : 0) + 42) % 11 === 0) for (let j = 1; j < 5; j++) f.px(x + k, yy + j, st, 1); }
  for (const c of [-18, 18]) { f.slab([[x + c - 4, 38 + y], [x + c + 4, 38 + y], [x + c + 3, 76 + y], [x + c - 3, 76 + y]], st, { round: 1, light: 0.4 }); f.slab([[x + c - 6, 35 + y], [x + c + 6, 35 + y], [x + c + 5, 39 + y], [x + c - 5, 39 + y]], 'bronze'); }
  // portal enrejado con almas
  const arch = (a, b, w) => abs(a - x + 2) > w || (b < 53 + y && hypot(a - x + 2, b - 53 - y) > w);
  f.begin(); for (let b = 38; b < 78; b++) for (let k = -14; k <= 12; k++) { if (!arch(x + k, b + y, 12)) f.px(x + k, b + y, st, 4 - (k + 12) * 0.08); }
  f.begin(); const gl = P.z ? 1.4 : P.w ? 0.8 : s * 0.3; for (let b = 40; b < 78; b++) for (let k = -14; k <= 12; k++) if (!arch(x + k, b + y, 10)) f.px(x + k, b + y, 'soul', -0.3 + (b - 42) * 0.04 + gl + sin(k * 0.7 + b * 0.35 + P.k) * 0.7);
  const skull = (a, b, z) => { f.ball(a, b, 3.4 * z, 3.2 * z, 'soul', { light: 1.1, flat: 0.6 }); f.begin().px(a - 1.5, b, 'black', 0).px(a + 1.2, b, 'black', 0).px(a - 1.5, b + 1, 'black', 0).px(a + 1.2, b + 1, 'black', 0).px(a - 1, b + 4, 'soul', 3).px(a + 1, b + 4, 'soul', 3); };
  skull(x - 4, 55 + y + s, 1.3); skull(x + 4, 63 + y - s, 1.25); skull(x - 7, 70 + y + s * 0.5, 1.3);
  f.begin(); for (const k of [-10, 0, 7]) for (let b = 44 + abs(k + 2) * 0.4; b < 78; b++) f.px(x + k, b + y, 'black', 1).px(x + k - 1, b + y, 'iron', b % 9 === 0 ? 4 : 3); for (const b of [52, 67]) f.line(x - 12, b + y, x + 8, b + y, 'iron', 2);
  f.slab([[x - 23, 77 + y], [x + 22, 77 + y], [x + 24, 83 + y], [x - 25, 83 + y]], st, { light: 0.2 });
  // frontón (hombros) y cabeza coronada
  f.slab([[x - 30, 32 + y], [x + 30, 31 + y], [x + 28, 38 + y], [x - 28, 39 + y]], st, { light: 0.3 }); f.poly([[x - 28, 32 + y], [x - 2, 17 + y], [x + 28, 31 + y]], st, { light: 0.1, round: 0.8 }); f.begin().line(x - 28, 31 + y, x - 2, 17 + y, st, 4).line(x + 28, 31 + y, x - 2, 17 + y, st, 2);
  const hx = x - 6 - P.z * 3 + P.h * 4, hy = 20 + y + P.z * 3;
  f.slab([[hx - 9, hy - 8], [hx + 9, hy - 9], [hx + 10, hy + 5], [hx + 5, hy + 11], [hx - 5, hy + 12], [hx - 10, hy + 5]], st, { light: 0.7, round: 0.8 });
  f.slab([[hx - 10, hy - 3], [hx + 9, hy - 4], [hx + 9, hy - 1], [hx - 10, hy]], st, { light: 0.4 }); f.poly([[hx - 4, hy - 1], [hx - 1, hy - 1], [hx, hy + 6], [hx - 5, hy + 6]], st, { light: 0.8 }); f.begin().line(hx - 6, hy + 9, hx + 3, hy + 9, 'black', 0); if (P.z) f.line(hx - 5, hy + 10, hx + 2, hy + 10, 'soul', 4);
  f.eye(hx - 9, hy + 1, 'soul', { w: 3, h: 2, shut: P.h }).eye(hx + 2, hy + 1, 'soul', { w: 4, h: 2, shut: P.h });
  f.slab([[hx - 10, hy - 11], [hx + 10, hy - 12], [hx + 9, hy - 7], [hx - 9, hy - 6]], 'gold', {}); f.px(hx - 3, hy - 9, 'red', 4).px(hx - 2, hy - 9, 'red', 3).px(hx - 3, hy - 8, 'red', 2).px(hx - 2, hy - 8, 'red', 2);
  for (const [k, h] of [[-8, 5], [-3, 8], [3, 6], [8, 4]]) candle(f, hx + k, hy - 11, h, P.k + k);
  for (const [k, h, b] of [[-24, 6, 30], [-19, 4, 29], [22, 7, 30], [26, 4, 31]]) candle(f, x + k, b + y, h, P.k + k);
  cracks([x + 19, 42 + y, x + 16, 49 + y], [x + 16, 49 + y, x + 19, 55 + y], [x - 19, 60 + y, x - 16, 67 + y], [hx + 5, hy - 5, hx + 7, hy + 2]);
  // musgo colgante
  for (const [k, h] of [[-27, 7], [-24, 4], [12, 5], [16, 9], [19, 6]]) { f.begin(); for (let j = 0; j < h; j++) f.px(x + k, 38 + y + j, 'moss', 3 - j * 0.3).px(x + k + 1, 38 + y + j * 0.8, 'moss', 2 - j * 0.2); }
  // brazo cercano con mazo de lápida
  const A = P.w ? [325, 80, 112] : P.z === 1 ? [215, 190, 182] : P.z ? [230, 200, 215] : [300, 255 + s, 262 + s], sx = x + 27, sy = 34 + y;
  const e = [sx + cos(rad(A[0])) * 17, sy - sin(rad(A[0])) * 17], h = [e[0] + cos(rad(A[1])) * 16, e[1] - sin(rad(A[1])) * 16], c = cos(rad(A[2])), q = -sin(rad(A[2])), L = P.w ? 22 : P.z ? 30 : 21 - y;
  f.limb(h[0] - c * 12, h[1] - q * 12, h[0] + c * L, h[1] + q * L, 2.2, 2.2, 'wood'); { const tx = h[0] + c * L, ty = h[1] + q * L, w = 9, hh = 13, pt = (u, v) => [tx + c * v - q * u, ty + q * v + c * u]; f.poly([pt(-w, -4), pt(-w, hh - 4), pt(-w * 0.6, hh), pt(w * 0.6, hh), pt(w, hh - 4), pt(w, -4)], st, { light: 0.7, round: 0.8 }); f.begin(); for (const [a, b, c2, d] of [[-4, 1, 4, 1], [0, -2, 0, 9], [-3, 5, 3, 5]]) { const m = pt(a, b), n = pt(c2, d); f.line(...m, ...n, 'soul', 3); } }
  f.limb(sx, sy, e[0], e[1], 8, 7, st, { light: 0 }); f.limb(e[0], e[1], h[0], h[1], 7.5, 7, st, { light: 0.3 }); f.limb(mix(e[0], h[0], 0.45), mix(e[1], h[1], 0.45), mix(e[0], h[0], 0.6), mix(e[1], h[1], 0.6), 8, 8, 'bronze'); f.ball(h[0], h[1], 7.4, 7, st, { light: 0.5 }); f.begin(); for (let k = -1; k < 2; k++) f.line(h[0] - 5, h[1] + k * 4, h[0] + 1, h[1] + k * 4, st, 1);
  f.slab([[sx - 10, sy - 7], [sx + 9, sy - 9], [sx + 12, sy + 3], [sx - 9, sy + 6]], st, { light: 0.5, round: 0.8 }); f.begin().line(sx + 2, sy - 6, sx, sy, 'soul', 3).line(sx, sy, sx + 4, sy + 3, 'soul', 2);
  f.speck(st, 0.06, -1).speck(st, 0.03, 1, 4);
}
function candle(f, x, y, h, ph) { f.limb(x, y, x, y - h, 1.5, 1.4, 'cream', { light: 0.4 }); f.px(x - 1, y - h + 3, 'cream', 4); f.flame(x, y - h - 1, 4, 1.3, 'ember', ph); }

// ---------- ERA 2 · Bosque Hundido ----------
function toad(f, P) {
  f.ox = 5; const G = f.G, x = P.x * 0.7, y = P.b * 1.1, sq = P.z ? 1 : 0, m = 'mire';
  // ancas y brazo lejanos
  f.limb(17 + x * 0.5, 38, 13, G - 1, 3, 2.2, m, { light: -1 }).limb(13, G - 1, 8, G - 1, 1.6, 1.2, m, { light: -1 });
  // setas del lomo
  mushroom(f, 45 + x, 25 + y, 8, 4.4, 'red', 2); mushroom(f, 29 + x, 17 + y, 6, 3, 'red', -1);
  f.ball(35 + x, 31 + y * 0.7, 17, 14 - y * 0.5, m, { light: 0.1, rot: 0.15 }); f.ball(22 + x, 38, 10, 8, 'belly', { light: -0.4 });
  mushroom(f, 37 + x, 19 + y, 10, 6.4, 'red', 1); mushroom(f, 48 + x, 30 + y, 4, 2.6, 'red', 2);
  // cabeza ancha
  const hx = 18 + x - sq, hy = 27 + y - P.w * 2;
  f.ball(hx, hy + 6 + P.z * 3, 12.5, 6 + P.s * 0.7 + P.w * 2, 'belly', { light: 0 });
  if (P.z) { f.ball(hx - 1, hy + 4, 11, 5, 'red', { flat: 1, light: -2 }); f.tube([[hx + 2, hy + 6], [hx - 7, hy + 5], [hx - 13 + (1 - P.z) * 8, hy + 1 + (1 - P.z) * 8]], 2.6, 2, 'pink', { light: 0.4 }); f.ball(hx - 13 + (1 - P.z) * 8, hy + 1 + (1 - P.z) * 8, 3, 2.8, 'pink', { light: 0.6 }); }
  f.ball(hx + 1, hy - (P.z ? 3 : 0), 13, 7.4, m, { light: 0.4, cut: (a, b) => b > hy + (P.z ? 0 : 3.4) - abs(a - hx) * 0.06 });
  if (!P.z) { f.begin(); for (let k = -11; k <= 11; k++) f.px(hx + k, hy + 3.4 - abs(k) * 0.08 + (k > 9 ? -1 : 0), 'black', 1); }
  f.begin().px(hx - 11, hy - (P.z ? 3 : 0), 'black', 1).px(hx - 9, hy - 1 - (P.z ? 3 : 0), 'black', 1);
  // ojos saltones de pupila horizontal
  for (const [a, q, l] of [[-6, 3.4, 0], [6, 4.2, 0.4]]) { const ey = hy - 7 - (P.z ? 3 : 0); f.ball(hx + a, ey, q + 1, q + 0.8, m, { light: 0.5 }); if (P.h) f.begin().line(hx + a - 3, ey + 1, hx + a + 1, ey + 1, 'black', 0); else { f.ball(hx + a - 1, ey, q - 0.6, q - 0.8, 'solar', { light: 0.8 + l }); f.begin(); for (let k = -2; k < 2; k++) f.px(hx + a - 1 + k, ey, 'black', 0); f.px(hx + a - 2, ey - 1, 'white', 4); } }
  // verrugas
  f.begin(); for (const [a, b] of [[27, 27], [31, 33], [40, 29], [44, 36], [35, 25], [50, 34], [29, 38], [24, 23]]) f.px(a + x, b + y * 0.7, 'moss', 4).px(a + 1 + x, b + y * 0.7, 'moss', 3).px(a + x, b + 1 + y * 0.7, 'mire', 0).px(a + 1 + x, b + 1 + y * 0.7, 'mire', 0);
  // anca y brazo cercanos
  f.ball(44 + x * 0.7, 38 + y * 0.4, 9, 7, m, { light: 0.4, rot: -0.4 }); f.limb(43 + x * 0.4, G - 1.5, 34, G - 1.2, 2.6, 1.6, m, { light: 0.2 }); f.begin().px(31, G, 'belly', 3).px(33, G - 2, 'belly', 3).px(32, G - 1, 'belly', 4);
  const ax = P.z ? -3 : 0; f.limb(27 + x, 35 + y * 0.6, 28 + ax, 41, 3.4, 2.4, m, { light: 0.3 }).limb(28 + ax, 41, 25 + ax, G - 1, 2.4, 1.8, m, { light: 0.2 }).limb(26 + ax, G - 1, 20 + ax, G - 1, 1.6, 1.2, m, { light: 0.3 }); f.begin().px(18 + ax, G - 1, 'belly', 4).px(19 + ax, G, 'belly', 3).px(21 + ax, G - 2, 'belly', 3);
  // esporas
  for (let i = 0; i < 4; i++) f.px(30 + i * 7 + x + P.s * 1.5, 12 - (i * 5 + P.k * 2) % 9, 'solar', 3);
}
function leaf(f, x, y, a, L, w, r, light = 0) { f.shard(x, y, a, L, w, r, { light: light - 0.6, waist: 0.45 }); }
function stag(f, P) {
  f.oy = 7; f.ox = 3; const G = f.G - 7, x = P.x + 1, y = P.b * 0.8, br = 'bark';
  const leg = (hx, back, l, dx) => { const kx = hx + (back ? 3 : -1) + dx * 0.6 + x * 0.5; f.limb(hx + x, 41 + y, kx, 48, back ? 4 : 3, 1.8, back ? 'willow' : br, { light: l }).limb(kx, 48, hx + dx, G - 3, 1.6, 1.2, br, { light: l }); f.poly([[hx + dx - 1.4, G - 3], [hx + dx + 1.2, G - 3], [hx + dx + 1.6, G], [hx + dx - 3, G]], 'black', { light: 0.6 + l }); };
  leg(44, true, -1, P.z * 4 + 2); leg(27, false, -1, -P.z * 5 + 3);
  // cola de hojas
  for (const a of [20, -15, -50]) leaf(f, 49 + x, 34 + y, a + P.s * 8, 8, 2, 'moss');
  f.ball(37 + x, 37 + y, 13.5, 7.6, 'willow', { light: 0.1 }); f.ball(29 + x, 37 + y, 7.5, 8.5, 'willow', { light: 0.3 });
  // zarzas que envuelven el cuerpo
  f.tube([[26 + x, 44 + y], [31 + x, 35 + y], [38 + x, 42 + y], [44 + x, 32 + y], [50 + x, 38 + y]], 1.3, 1.1, br, { light: 0.6 }); for (const [a, b, d] of [[30, 35, 110], [36, 41, 260], [43, 32, 80], [47, 34, 60], [34, 39, 40]]) f.shard(a + x, b + y, d, 4, 1, 'cream');
  leg(45, true, 0.2, P.z * 5); leg(24, false, 0.3, P.w ? -6 : -P.z * 6);
  // cuello y melena
  const hx = 15 + x + P.w * 4 - P.z * 2 + P.h * 3, hy = 21 + y - P.w * 2 + P.z * 13;
  f.limb(28 + x, 33 + y, hx + 4, hy + 2, 6.4, 3.8, 'willow', { light: 0.2 });
  // cornamenta lejana y cercana, con frutos de luz
  const horn = (l, d) => { const T = (a, b) => { const q = P.z ? 0.62 : P.w ? -0.2 : P.s * 0.03, c = cos(-q), n = sin(-q); return [hx + 4 + d + a * c - b * n, hy - 4 + a * n + b * c]; };
    const M = [T(0, 0), T(5, -6), T(3, -14), T(7, -21)]; f.tube(M, 1.9, 0.7, br, { light: l + 0.7 }); f.tube([T(4, -6), T(11, -9), T(15, -17)], 1.4, 0.6, br, { light: l + 0.5 }); f.tube([T(3, -11), T(-3, -14), T(-6, -20)], 1.3, 0.6, br, { light: l + 0.6 }); f.tube([T(1, -3), T(-6, -6), T(-10, -12)], 1.2, 0.6, br, { light: l + 0.7 });
    for (const [a, b] of [[15, -17], [-6, -20], [-10, -12], [7, -21]]) { const [u, v] = T(a, b); f.ball(u, v, 1.6, 1.6, 'solar', { light: 0.9 + l * 0.5 }); } for (const [a, b, d] of [[11, -9, 0], [3, -14, 25], [-6, -6, 200]]) { const [u, v] = T(a, b); leaf(f, u, v, d, 4.5, 1.5, 'moss', l); } };
  horn(-0.8, 4);
  for (const [t, d] of [[0.15, 215], [0.4, 225], [0.65, 235], [0.3, 285], [0.6, 300], [0.05, 260], [0.85, 270]]) leaf(f, mix(28 + x, hx + 5, t), mix(34 + y, hy + 3, t) + 1, d + P.s * 5, 8, 2.2, 'moss', t * 0.4);
  // cabeza: máscara de corteza
  f.poly([[hx + 6, hy - 3], [hx + 13, hy - 5], [hx + 12, hy - 1], [hx + 6, hy + 1]], 'willow', { light: 0.6 });
  f.ball(hx + 2, hy, 5, 4.6, br, { light: 0.6 }); f.poly([[hx + 1, hy - 3.6], [hx - 7, hy + 2], [hx - 8, hy + 5], [hx - 4, hy + 6.4], [hx + 3, hy + 4]], 'bone', { light: 0.2, round: 0.6 }); f.begin().px(hx - 7, hy + 3, 'black', 0).px(hx - 7, hy + 4, 'black', 0).line(hx - 6, hy + 5, hx - 2, hy + 5, 'black', 1);
  f.eye(hx, hy - 1, 'solar', { w: 2, h: 2, shut: P.h }); horn(0, 0);
}
function lurker(f, P) {
  const G = f.G, x = 33 + P.x, y = P.b, s = P.s, v = 'willow';
  // raíces
  for (const [a, b, l] of [[14, -1, -0.8], [6, 2, -0.6], [-12, 0, -0.2], [-4, 1, 0]]) f.tube([[x + a * 0.2, 42 + y], [33 + a * 0.6 + P.x * 0.4, 49 - b], [33 + a, G - 1], [33 + a * 1.5, G - 1]], 3, 0.8, v, { light: l, band: t => floor(t * 14) % 4 === 0 ? -0.8 : 0 });
  // brazo lejano
  const claw = (h, d, l) => { for (const k of [-32, 0, 32]) f.shard(h[0], h[1], d + k, 8, 1.7, 'nebula', { light: l + 0.2 }); };
  const a1 = P.w ? [x + 15, 12] : P.z ? [x + 15, 38] : [x + 16 + s, 40 + y]; f.tube([[x + 3, 25 + y], [x + 14, 24 + y], a1], 3, 1.5, v, { light: -0.7, band: t => floor(t * 12) % 3 === 0 ? -0.7 : 0 }); claw(a1, P.w ? 70 : 275, -0.8);
  // tronco de lianas trenzadas
  f.ball(x + 2, 33 + y, 9, 12, v, { light: -1.2 });
  for (const [p, l] of [[[[8, 46], [11, 34], [3, 24]], -0.6], [[[-4, 47], [8, 37], [7, 22]], 0.1], [[[5, 47], [-7, 37], [2, 24]], 0.2], [[[0, 46], [-8, 32], [-3, 22]], 0.4], [[[-6, 45], [3, 34], [-5, 25]], 0.5]]) f.tube(p.map(([a, b]) => [x + a, b + y]), 2.6, 2, v, { light: l });
  f.ball(x + 1.5, 36 + y, 3.6, 4.4, 'solar', { light: -0.2 + s * 0.3 + P.z }); f.begin(); f.line(x - 2, 33 + y, x + 5, 39 + y, v, 1).line(x + 5, 33 + y, x - 1, 40 + y, v, 2);
  // cabeza: flor carnívora con máscara
  const hx = x - 5 - P.z * 4 + P.h * 4, hy = 17 + y + P.z * 3 - P.w * 2;
  for (const [a, L] of [[25, 13], [55, 15], [85, 16], [118, 15], [150, 13], [-8, 11], [185, 11]]) f.shard(hx + 1, hy - 1, a + s * 3 * (a > 90 ? 1 : -1) + (P.z ? (a - 90) * 0.2 : 0), L, 3.8, 'nebula', { light: a > 100 ? 0.4 : -0.3, waist: 0.55 });
  f.poly([[hx - 7, hy - 7], [hx + 1, hy - 10], [hx + 7, hy - 7], [hx + 6, hy + 4], [hx, hy + 13], [hx - 5, hy + 6]], 'bark', { light: 1.1, round: 0.8, fall: 0.5 }); f.begin().line(hx + 1, hy - 8, hx + 1, hy - 3, 'bark', 1).line(hx + 4, hy - 6, hx + 4, hy - 3, 'bark', 1).line(hx - 3, hy - 7, hx - 3, hy - 4, 'bark', 2);
  f.eye(hx - 4, hy - 1, 'solar', { w: 2, h: 3, shut: P.h }).eye(hx + 3, hy - 1, 'solar', { w: 2, h: 3, shut: P.h }); if (!P.h) f.eye(hx - 0.4, hy - 5, 'solar', { w: 1, h: 2 });
  f.begin(); for (let k = -3; k <= 3; k++) for (let j = 0; j < (P.z || P.w ? 4 : 2) - (abs(k) === 3 ? 1 : 0); j++) f.px(hx + k, hy + 5 + j, 'black', 0); for (const k of [-2, 0, 2]) f.px(hx + k, hy + 5, 'cream', 4);
  // brazo cercano: látigo de lianas
  const a2 = P.w ? [x - 3, 6] : P.z === 1 ? [x - 21, 33] : P.z ? [x - 18, 44] : [x - 15 - s, 42 + y], md = P.w ? [x + 8, 16] : P.z ? [x - 8, 30] : [x - 10, 30 + y];
  const E = P.w ? [x + 11, 8] : a2; f.tube([[x + 4, 25 + y], P.w ? [x + 14, 20] : md, E], 3.1, 1.7, v, { light: 0.4, band: t => floor(t * 14) % 3 === 0 ? -0.7 : 0 }); claw(E, P.w ? 110 : P.z ? 190 : 255, 0.2);
  for (const [a, b, d] of [[4, 24, 60], [8, 27, 10], [0, 45, 230], [9, 43, 300]]) leaf(f, x + a, b + y, d + s * 6, 6, 2, 'moss');
}
function snail(f, P) {
  f.ox = 6; const G = f.G, x = P.x * 0.7, y = P.b, st = P.s, sl = 'slime';
  // pie viscoso
  const X = P.z ? -3 : 0, hx = 11 + x * 0.6 + P.h * 4 - P.z * 2, hy = 27 + y * 0.8 + P.z * 5 - P.w * 3;
  f.tube([[57, G - 1], [48, G - 3], [34, G - 4], [19 + X, G - 4]], 1, 4.6, sl, { rf: t => 1 + min(1, t * 2.2) * 3.4 + sin(t * 9 - P.k) * 0.5, light: -0.2 });
  // cuernos lejanos y cuello
  f.tube([[hx + 3, hy], [hx + 2 + st, hy - 8], [hx + 3 + st * 1.5, hy - 14 + P.h * 7]], 1.3, 0.9, sl, { light: -0.6 }); f.ball(hx + 3 + st * 1.5, hy - 14 + P.h * 7, 2.4, 2.4, 'solar', { light: 0.2 });
  f.tube([[23 + X, G - 4], [15 + X * 0.6, G - 7], [hx + 2, hy + 3]], 5.4, 4.6, sl, { light: 0 }); f.ball(hx, hy + 2, 6, 5, sl, { light: 0.3 });
  f.tube([[hx - 2, hy], [hx - 5 + st, hy - 7], [hx - 5 + st * 1.5, hy - 12 + P.h * 7]], 1.4, 1, sl, { light: 0.3 }); { const ex = hx - 5 + st * 1.5, ey = hy - 13 + P.h * 7; f.ball(ex, ey, 2.8, 2.8, 'solar', { light: 0.7 }); f.begin().px(ex - 1, ey, 'black', 0).px(ex - 1, ey + 1, 'black', 0).px(ex - 1, ey - 1, 'white', 4); }
  f.begin().line(hx - 6, hy + 4, hx - 1, hy + 5, 'black', 1); if (P.z) { f.ball(hx - 4, hy + 4.4, 3.4, 2.6, 'black', { flat: 1, light: -2 }); if (P.z === 1) for (const [a, b, q] of [[-7, 4, 1.9], [-7, 9, 1.5], [-3, 9, 1.2]]) f.ball(hx + a, hy + b, q, q, 'moss', { light: 1 }); }
  for (const [a, b] of [[17, 40], [24, 43], [12, 34], [38, 43], [46, 44]]) f.px(a + X, b, sl, 4);
  // concha: tocón de árbol en espiral
  const cx = 37 + x, cy = 26 + y, bk = 'bark';
  f.shard(cx + 13, cy - 6, 35, 9, 3, bk, { light: -0.4 }); f.shard(cx - 6, cy - 12, 118, 8, 2.6, bk, { light: 0 });
  f.ball(cx, cy, 16.5, 15, bk, { light: 0.1 }); f.tone((a, b) => { const dx = a - cx, dy = b - cy, d = hypot(dx / 16.5, dy / 15), t = atan2(dy, dx); return d > 0.8 ? (floor(t * 9) % 3 === 0 ? -1 : 0) : 0; }, bk);
  f.ball(cx - 1, cy + 0.5, 12, 11, 'cream', { flat: 0.75, light: -0.6 }); f.tone((a, b) => { const dx = a - cx + 1, dy = (b - cy - 0.5) * 1.09, r = hypot(dx, dy), t = atan2(dy, dx) / (2 * PI); if (r > 12.2) return 0; const q = ((r / 4 - t) % 1 + 1) % 1; return q < 0.28 ? -1.8 : 0; }, 'cream'); f.begin().line(cx + 2, cy + 3, cx + 9, cy + 7, 'bark', 1);
  // musgo, helecho y setas luminosas
  for (const [a, b, w] of [[-10, -10, 4], [-4, -13.6, 5], [3, -14.4, 5], [9, -11, 4.4], [13, -7, 3]]) f.ball(cx + a, cy + b, w, 2.8, 'moss', { light: 0.3 }); f.begin(); for (const [a, b, h] of [[-12, -8, 5], [-3, -11, 3], [6, -12, 5], [13, -5, 6]]) for (let j = 0; j < h; j++) f.px(cx + a, cy + b + j, 'moss', 3 - j * 0.35);
  mushroom(f, cx + 1, cy - 15, 7, 4, 'teal', -1); mushroom(f, cx + 7, cy - 13, 4.5, 2.8, 'teal', 2); for (const a of [150, 120, 95]) f.tube([[cx - 7, cy - 13], [cx - 7 + cos(rad(a)) * 5, cy - 19], [cx - 7 + cos(rad(a)) * 9, cy - 19 + abs(a - 95) * 0.06 + st * 0.6]], 1, 0.6, 'moss', { light: 0.8 });
}
// Jefe 20: sauce ahogado, madre del pantano
function willow(f, P) {
  f.oy = 4; const G = f.G - 4, x = 62 + P.x * 0.7, y = P.b, s = P.s, bk = 'bark', kn = t => (sin(t * 40) > 0.75 ? -1 : 0);
  // cortina trasera de ramas colgantes
  const strand = (a, b, L, r, l, w = 1.6) => { const q = sin(P.k + a * 0.2) * 2 - P.x * 0.4; f.tube([[x + a, b + y], [x + a + q * 0.3, b + y + L * 0.5], [x + a + q, b + y + L]], w, 0.7, r, { light: l, band: t => floor(t * L / 2) % 2 ? -0.7 : 0.4 }); };
  for (let i = 0; i < 13; i++) strand(-46 + i * 7.6, 22 + abs(i - 6) * 1.4, 30 + hash(i, 1) * 18, 'willow', -1.1, 2);
  // raíces
  for (const [a, b, r, l] of [[46, 5, 5, -0.8], [30, 0, 6, -0.6], [-20, 3, 5, -0.7], [-44, 6, 5, -0.3], [18, 0, 7, -0.1], [-30, 1, 7, 0.1], [-6, 0, 7, 0.3]]) f.tube([[x + a * 0.25, 74 + y], [62 + a * 0.55, 84 - b], [62 + a, G - 3], [62 + a * 1.18, G - 1]], r, 1.2, bk, { light: l, band: kn });
  // brazo lejano
  const claw = (h, d, l, n = 4) => { for (let i = 0; i < n; i++) { const a = rad(d + (i - (n - 1) / 2) * 30), m = [h[0] + cos(a) * 7, h[1] - sin(a) * 7]; f.tube([h, m, [h[0] + cos(a - 0.25) * 13, h[1] - sin(a - 0.25) * 13]], 2, 0.6, bk, { light: l }); } };
  const L = P.w ? [x + 41, 58] : [x + 42 + s, 66 + y]; f.tube([[x + 10, 48 + y], [x + 30, 44 + y], L], 6, 3, bk, { light: -0.7, band: kn }); claw(L, 280, -0.6);
  // tronco retorcido
  f.poly([[x - 13, 30 + y], [x + 15, 28 + y], [x + 17, 44 + y], [x + 14, 58 + y], [x + 20, 82 + y], [x + 6, 86 + y], [x - 20, 84 + y], [x - 14, 66 + y], [x - 18, 48 + y]], bk, { light: 0.2, round: 1.1 });
  f.tone((a, b) => { const u = a - x + sin(b * 0.09) * 5; const q = sin(u * 0.95 + sin(b * 0.16 + u * 0.2) * 1.3); return b < 88 + y && b > 28 && abs(a - x) < 22 ? (q > 0.72 ? -1.2 : q < -0.85 ? 0.8 : 0) : 0; }, bk);
  // corazón de savia en el vientre
  f.ball(x + 2, 74 + y, 6.4, 8, 'black', { flat: 1, light: -2 }); f.ball(x + 2, 75 + y, 4.6, 6, 'solar', { light: s * 0.35 + P.z * 0.8 - 0.2 }); for (const [a, b, c, d] of [[-5, 68, 8, 80], [8, 67, -3, 82]]) f.tube([[x + a, b + y], [x + 2, 73 + y], [x + c, d + y]], 1.2, 0.9, bk, { light: 0.4 });
  // rostro hueco
  const hx = x - 3 - P.z * 2 + P.h * 2, hy = 48 + y;
  f.tube([[hx - 13, hy - 4], [hx - 7, hy - 9], [hx - 1, hy - 4]], 2.2, 2, bk, { light: 0.9 }); f.tube([[hx, hy - 4], [hx + 7, hy - 10], [hx + 14, hy - 6]], 2.2, 2, bk, { light: 0.7 });
  const hole = (a, b, w, h, k) => { f.ball(a, b, w, h, 'black', { flat: 1, light: -2 }); if (!P.h) { f.ball(a - 0.6, b + 0.4, w * 0.6, h * 0.62, 'solar', { light: k }); f.begin().px(a - 1.4, b - 0.4, 'white', 4); } else f.begin().line(a - w * 0.7, b + 1, a + w * 0.7, b + 1, 'solar', 2); }; hole(hx - 7, hy, 4.2, 4.6, 0.8); hole(hx + 6, hy - 0.6, 5, 5, 0.8);
  f.poly([[hx - 3, hy + 3], [hx + 1, hy + 2], [hx + 2, hy + 9], [hx - 4, hy + 9]], bk, { light: 0.9 });
  const mo = P.z ? 9 : P.w ? 6 : 3; f.poly([[hx - 11, hy + 10], [hx - 4, hy + 12], [hx + 4, hy + 11], [hx + 11, hy + 8], [hx + 7, hy + 12 + mo], [hx - 6, hy + 13 + mo]], 'black', { light: -3 }); f.poly([[hx - 7, hy + 12], [hx + 7, hy + 11], [hx + 4, hy + 11 + mo], [hx - 4, hy + 12 + mo]], 'solar', { light: P.z ? 0.4 : -1 }); f.begin(); for (const k of [-8, -4, 0, 4, 8]) { const e = abs(k) * 0.12; for (let j = 0; j < 3; j++) f.px(hx + k, hy + 11 - e + j, bk, 4 - j * 0.6).px(hx + k + 1, hy + 11 - e + j * 0.6, bk, 3); if (abs(k) < 8) f.px(hx + k + 2, hy + 12 + mo, bk, 4).px(hx + k + 2, hy + 11 + mo, bk, 3); }
  for (const [a, h] of [[-5, 9], [-2, 13], [1, 10], [4, 7]]) strand(hx - x + a - 1, hy - y + 16 + mo * 0.7, h, 'moss', 0, 1.1); // barba
  // copa: matas de follaje
  for (const [a, b, w, h, l] of [[-40, 21, 13, 9, -0.7], [40, 22, 14, 9, -0.9], [-24, 11, 15, 10, -0.3], [26, 12, 16, 11, -0.6], [0, 8, 19, 10, -0.1], [-34, 24, 12, 8, 0], [34, 26, 12, 8, -0.4], [-14, 17, 15, 9, 0.2], [14, 18, 15, 9, 0]]) f.ball(x + a, b + y * 0.8 + s * 0.4 * (a > 0 ? 1 : -1), w, h, 'willow', { light: l + 0.2 });
  f.tone((a, b) => { if (b > 40 + f.oy + y) return 0; const q = hash(a >> 1, b >> 1, 5); return q > 0.8 ? 1 : q < 0.2 ? -1 : 0; }, 'willow');
  for (const [a, b, L2, l] of [[-50, 24, 34, 0.1], [-44, 28, 44, 0.3], [-38, 30, 30, 0.4], [-31, 30, 38, 0.2], [-25, 27, 22, 0.4], [-19, 25, 14, 0.3], [22, 27, 20, 0.1], [28, 31, 32, 0.2], [35, 32, 44, 0], [42, 30, 34, 0.1], [49, 27, 42, -0.2]]) strand(a, b, L2, 'willow', l, 1.9);
  // farolillos de fruta
  for (const [a, b] of [[-41, 52], [-27, 42], [32, 48], [44, 40], [-10, 24], [14, 25]]) { const q = sin(P.k + a) * 1.4; f.ball(x + a + q, b + y, 3, 3.4, 'solar', { light: 0.5 }); f.px(x + a + q, b - 4 + y, 'bark', 3); }
  // brazo cercano
  const H = P.w ? [x - 30, 14] : P.z === 1 ? [x - 46, 64] : P.z ? [x - 42, 80] : [x - 36 - s, 68 + y], M = P.w ? [x - 33, 44] : [x - 32, 49 + y];
  f.tube([[x - 18, 55 + y], M, H], 5.4, 3.4, bk, { light: 0.5, band: kn }); claw(H, P.w ? 100 : P.z ? 215 : 260, 0.5, 5); mushroom(f, M[0] + 2, M[1] - 4, 5, 3.6, 'teal'); mushroom(f, M[0] + 8, M[1] - 3, 4, 2.6, 'teal', 1);
  mushroom(f, x + 16, 62 + y, 4, 4, 'teal', 2); mushroom(f, x + 17, 68 + y, 3, 3, 'teal', 3);
}

// ---------- ERA 3 · Desierto de Cristal ----------
function scorpion(f, P) {
  f.ox = 3; const G = f.G, x = P.x * 0.9, y = P.b * 0.9, ch = 'chitin', s = P.s;
  const leg = (a, d, l, q) => { const kx = a + d * 0.75 + x * 0.6, ky = 36 + y * 0.8 + q; f.limb(a + x, 40 + y, kx, ky, 1.7, 1.5, ch, { light: l + 0.5 }).limb(kx, ky, a + d * 1.2, G - 1, 1.5, 0.6, ch, { light: l }); f.px(a + d * 1.2, G, 'prism', 3); };
  leg(29, -5, -1, 3); leg(38, 5, -1, 4); leg(48, 13, -1, 3);
  // pinzas: palma y dos cuchillas de cristal
  const claw = (cx, cy, o, l) => { f.shard(cx - 1, cy + 2, 186 + o, 10, 2.4, 'prism', { light: l - 0.5 }); f.shard(cx, cy - 2, 172 - o, 12, 3.4, 'prism', { light: l }); f.ball(cx + 3, cy, 5.4, 4.8, ch, { light: 0.4 + l }); };
  const c1 = [15 + x - P.z * 3 + P.w * 3, 24 + y - P.w * 5]; f.limb(28 + x, 34 + y, 24 + x, 27 + y, 2.2, 2, ch, { light: -0.8 }).limb(24 + x, 27 + y, c1[0] + 4, c1[1] + 1, 2, 2, ch, { light: -0.8 }); claw(c1[0], c1[1], P.w ? 26 : 12 + s * 4, -0.8);
  // cola en arco con aguijón de cristal
  const T = P.w ? [[50 + x, 32], [60, 24], [58, 11], [47, 8]] : P.z === 1 ? [[50 + x, 32], [55, 18], [40, 7], [22, 11]] : P.z ? [[50 + x, 32], [57, 18], [45, 8], [30, 11]] : [[50 + x, 33 + y], [60 + s * 0.5, 24], [55 + s, 11 + y], [42 + s, 8 + y]];
  for (let i = 1; i < 6; i++) { const t = i / 6 * 3, k = min(2, floor(t)), u = t - k, p = [mix(T[k][0], T[k + 1][0], u), mix(T[k][1], T[k + 1][1], u)], d = [15, 30, 50, 75, 95][i - 1]; f.shard(p[0] + cos(rad(d)) * 2, p[1] - 2, d, 8, 1.8, 'prism'); }
  f.tube(T, 4.6, 2.6, ch, { rf: t => mix(4.6, 2.8, t) * (0.8 + 0.32 * abs(sin(t * PI * 5.5))), band: t => abs(sin(t * PI * 5.5)) < 0.32 ? -1.6 : 0.2 });
  const E = T[3]; f.shard(E[0] - 3, E[1] + 1, P.z ? 200 : 232, P.z ? 14 : 13, 2.8, 'rose', { light: 0.5 }); f.ball(E[0] - 1, E[1] + 1, 4.2, 4, 'rose', { light: 0.6 });
  // coraza segmentada: placas solapadas de atrás adelante con crestas
  for (const [a, h, d] of [[52, 9, 62], [46, 12, 74], [40, 13, 86]]) f.shard(a + x, 31 + y, d, h, 3.4, 'prism');
  for (const [a, w, h, l] of [[50, 6, 6.4, 0], [44, 7, 7.4, 0.1], [37, 8, 8, 0.2]]) { f.ball(a + x, 35 + y, w, h, ch, { light: l }); f.begin(); for (let k = -5; k < 6; k++) f.px(a + x - w * sqrt(1 - (k / 8) ** 2) + 1, 35 + y + k, ch, 4 - (k + 5) * 0.25); }
  f.shard(31 + x, 30 + y, 104, 11, 3.2, 'prism');
  f.ball(27 + x, 35 + y, 9.4, 7.4, ch, { light: 0.5 }); f.poly([[18 + x, 36 + y], [30 + x, 38 + y], [28 + x, 42 + y], [20 + x, 42 + y]], ch, { light: -0.9 });
  f.limb(20 + x, 40 + y, 17 + x, 43 + y, 1.4, 0.8, 'bone').limb(24 + x, 41 + y, 22 + x, 44 + y, 1.4, 0.8, 'bone');
  f.eye(20 + x, 32 + y, 'rose', { w: 3, h: 2, shut: P.h }).eye(26 + x, 31 + y, 'rose', { w: 3, h: 3, shut: P.h });
  leg(31, -10, 0, 2 + s * 0.7); leg(38, -2, 0, 4 - s * 0.7); leg(45, 6, 0, 4 + s * 0.7); leg(51, 12, 0, 2 - s * 0.7);
  const c2 = [12 + x - P.z * 3 + P.w * 5, 38 + y - P.w * 10]; f.limb(25 + x, 39 + y, 20 + x, 42 + y * 0.5 - P.w * 6, 2.4, 2.2, ch, { light: 0.4 }).limb(20 + x, 42 + y * 0.5 - P.w * 6, c2[0] + 4, c2[1] + 1, 2.2, 2.4, ch, { light: 0.4 }); claw(c2[0], c2[1], P.w ? 30 : P.z ? 4 : 14 - s * 4, 0.2);
}
function worm(f, P) {
  f.ox = 4; const G = f.G, s = P.s, y = P.b, w = 'flesh';
  const hx = P.w ? 27 : P.z === 1 ? 14 : P.z ? 16 : P.h ? 29 : 19 + s, hy = P.w ? 19 : P.z === 1 ? 35 : P.z ? 38 : 19 + y * 1.3;
  const B = P.z ? [[40, G - 1], [47, 34], [37, 19], [24, 23], [hx + 3, hy]] : P.w ? [[40, G - 1], [48, 40], [46, 24], [37, 14], [hx + 3, hy]] : [[40, G - 1], [45 + s, 42], [41 + s * 1.5, 27], [32 + s, 17 + y], [hx + 3, hy]];
  const dune = (a, w2, h, l) => f.ball(a, G + 1, w2, h, 'sand', { light: l, flat: 0.35, cut: (p, q) => q > G });
  dune(40, 22, 10, 0);
  // cola que asoma
  f.tube([[58, G], [61, 46], [57, 41 - s], [52, 46 - s]], 3, 1.2, w, { light: -0.4, band: t => floor(t * 12) % 2 ? -0.8 : 0.2 }); f.shard(53, 45 - s, 235, 6, 1.6, 'prism');
  // púas de cristal dorsales
  for (let i = 0; i < 8; i++) { const t = 0.55 + i * 0.4, k = min(3, floor(t)), u = t - k, a = B[k], b = B[k + 1], d = atan2(-(b[1] - a[1]), b[0] - a[0]) * 180 / PI - 90, p = [mix(a[0], b[0], u), mix(a[1], b[1], u)]; f.shard(p[0] + cos(rad(d)) * 6, p[1] - sin(rad(d)) * 6, d + 25, 11 - abs(i - 3) * 0.7, 2.8, 'prism'); }
  const ring = t => abs(sin(t * PI * 8));
  f.tube(B, 9, 8, w, { rf: t => 9 - t + ring(t) * 1.1, band: t => (ring(t) < 0.3 ? -1.6 : -0.1) });
  // vientre claro acanalado
  const off = P.z ? [[-3, 0], [-5, 1], [-1, 5], [0, 5], [0, 3]] : [[-4, 0], [-5, 0], [-5, 2], [-3, 4.4], [0, 3]]; f.tube(B.map((p, i) => [p[0] + off[i][0], p[1] + off[i][1]]), 4.4, 3.6, 'sand', { band: t => (ring(t) < 0.36 ? -1.6 : 0.1) });
  // fauces: labio carnoso, garganta y coronas de dientes hacia dentro
  const op = P.z ? 1.22 : P.w ? 1.1 : 0.96 + s * 0.05, rx = 7.6 * op, ry = (P.h ? 6 : 10) * op;
  for (const k of [62, 118, 180, 242, 298]) f.shard(hx + cos(rad(k)) * rx * 0.9, hy - sin(rad(k)) * ry * 0.86, k + (k < 180 ? 30 : k > 180 ? -30 : 0), 9, 2.4, 'bone', { light: 0.2 });
  f.ball(hx + 1, hy, rx + 1.6, ry + 1, w, { light: 0.9 }); f.ball(hx - 0.4, hy, rx - 0.6, ry - 1, 'red', { light: -1.4, flat: 0.6 }); f.ball(hx + 0.6, hy + 0.4, rx * 0.52, ry * 0.52, 'black', { flat: 1, light: -2.4 });
  for (const [n, k0, L] of [[11, 0.9, 3.4], [7, 0.58, 2.2]]) for (let i = 0; i < n; i++) { const q = i / n * 2 * PI + (n === 7 ? 0.4 : 0.1), c = cos(q), v = sin(q); f.begin(); for (let j = 0; j < L; j++) f.px(hx - 0.4 + c * (rx - 0.6) * (k0 - j * 0.11), hy + v * (ry - 1) * (k0 - j * 0.11), 'white', n === 7 ? 2 : 4 - j * 0.5); }
  if (!P.h) for (const [u, v] of [[8.5, -7], [11, -2], [10.5, 4]]) f.eye(hx + u * op, hy + v, 'prism', { w: 2, h: 2, socket: 'brow' });
  // duna rota y granos
  dune(50, 14, 9, -0.1); dune(29, 17, 8, 0.1); dune(41, 9, 5, 0.4); f.shard(13, G - 1, 115, 8, 2.4, 'prism'); f.shard(17, G - 1, 70, 5, 1.8, 'prism'); 
  for (let i = 0; i < 8; i++) f.px(24 + hash(i, 2) * 32, G - 9 - (hash(i, 3) * 12 + P.k * 2) % 12, 'sand', 4);
}
function djinn(f, P) {
  f.oy = 3; const G = f.G - 3, x = 36 + P.x * 0.7, y = P.b * 1.3, s = P.s, d = 'djinn';
  // cola de humo y espejismo
  f.tube([[x, 36 + y], [x + 7, 43 + y * 0.5], [32, 48], [31, 54], [43 + s * 2, 56], [51 + s * 2, 51], [48 + s, 46]], 7, 0.9, d, { rf: t => (1 - t) ** 1.1 * 7 + 1.1, band: t => sin(t * 26 + P.k) > 0.5 ? 1 : 0, light: -0.2 });
  for (const [a, b, q] of [[20, 55, 2.4], [26, 54, 3], [15, 56, 1.4]]) f.ball(a + s, b, q, q * 0.6, d, { light: 0.4 });
  // brazo lejano
  const far = P.z ? [160, 130] : P.w ? [40, 100] : [215 + s * 4, 120 + s * 8]; const h1 = f.arm(x - 7, 20 + y, far[0], 8, far[1], 8, 3, 2.2, d, { light: -0.7 });
  f.limb(h1[2], h1[3], mix(h1[2], h1[0], 0.7), mix(h1[3], h1[1], 0.7), 2.8, 2.8, 'gold', { light: -0.6 }); f.ball(h1[0], h1[1], 2.6, 2.6, d, { light: -0.3 }); if (!P.h) f.flame(h1[0] - 1, h1[1] - 3, 7 + P.w * 4, 2.6 + P.w, 'solar', P.k);
  // torso ancho
  f.poly([[x - 9, 18 + y], [x + 10, 18 + y], [x + 9, 26 + y], [x + 5, 36 + y], [x - 5, 36 + y], [x - 8, 27 + y]], d, { light: 0.4 });
  f.ball(x - 4, 23 + y, 5.2, 4.2, d, { light: 0.6 }); f.ball(x + 4.5, 23 + y, 5, 4.2, d, { light: 0.2 }); f.begin(); for (const k of [28, 31]) f.line(x - 3, k + y, x - 1, k + y, d, 1).line(x + 2, k + y, x + 4, k + y, d, 1); f.line(x, 27 + y, x, 33 + y, d, 1);
  f.poly([[x - 7, 34 + y], [x + 7, 34 + y], [x + 9, 39 + y], [x - 8, 39 + y]], 'red', { light: 0.4 }).poly([[x - 4, 36 + y], [x + 1, 36 + y], [x - 1 + s, 48 + y], [x - 5 + s, 45 + y]], 'red', { light: 0.7, folds: 1 }); f.begin(); for (let k = -7; k <= 7; k++) f.px(x + k, 34 + y, 'gold', 4 - abs(k) * 0.2); f.ball(x - 2, 36.5 + y, 2.2, 2.2, 'prism', { light: 0.6 });
  // cabeza, barba y turbante
  const hx = x - 2 - P.z * 2 + P.h * 3, hy = 11 + y; f.limb(x, 19 + y, hx, hy + 3, 3, 3, d, { light: -0.6 }); f.ball(hx, hy, 6.6, 6.4, d, { light: 0.9, flat: 0.3 });
  f.shard(hx + 4, hy + 1, 28, 8, 2, d, { light: 0.2 }); f.ball(hx + 4.6, hy + 4, 1.2, 1.2, 'gold', { light: 0.8 });
  f.poly([[hx - 6, hy + 3], [hx - 2, hy + 4], [hx + 4, hy + 1], [hx + 4, hy + 5], [hx - 1, hy + 8], [hx - 4 + s, hy + 14], [hx - 6 + s, hy + 12], [hx - 5, hy + 7]], 'white', { light: 0, folds: 1.2 }); f.begin().line(hx - 5, hy + 4, hx - 1, hy + 4, 'black', 0); if (P.z) f.line(hx - 5, hy + 5, hx - 2, hy + 5, 'solar', 4);
  f.eye(hx - 5, hy, 'solar', { w: 2, h: 2, socket: 'brow', shut: P.h }).eye(hx + 0.4, hy, 'solar', { w: 3, h: 2, socket: 'brow', shut: P.h });
  f.tube([[hx + 7, hy - 4], [hx + 12 + s, hy + 1], [hx + 13 + s * 2, hy + 9]], 2, 1, 'red', { light: 0.1 }); f.ball(hx + 1, hy - 4.6, 8.6, 5, 'red', { light: 0.5 }); f.begin(); for (let k = 0; k < 9; k++) f.px(hx - 5 + k, hy - 2.4 - k * 0.75, 'red', 1).px(hx + 0 + k * 0.9, hy - 1.4 - k * 0.55, 'red', 1); f.ball(hx - 3, hy - 5, 2.4, 2.6, 'gold', { light: 0.4 }); f.px(hx - 3, hy - 5, 'prism', 4).px(hx - 4, hy - 5, 'prism', 3); f.shard(hx - 2.4, hy - 7, 80 + s * 4, 8, 2, 'cream', { light: 0.4 });
  f.begin(); for (let k = -8; k <= 8; k++) f.px(x + k, 18 + y + (1 - (k / 8) ** 2) * 4, 'gold', 4 - (k + 8) * 0.13); f.ball(x - 1, 23 + y, 1.8, 1.8, 'rose', { light: 0.8 });
  // brazo cercano
  const near = P.w ? [320, 60] : P.z === 1 ? [190, 182] : P.z ? [205, 200] : [290 - s * 3, 200 + s * 4]; f.ball(x + 10, 21 + y, 4.4, 4.2, d, { light: 0.4 }); const h2 = f.arm(x + 10, 22 + y, near[0], 9, near[1], 9, 3.8, 2.6, d, { light: 0.4 }); f.limb(mix(h2[2], h2[0], 0.3), mix(h2[3], h2[1], 0.3), mix(h2[2], h2[0], 0.8), mix(h2[3], h2[1], 0.8), 3.3, 3.2, 'gold', { light: 0.3 }); f.ball(h2[0], h2[1], 3.2, 3, d, { light: 0.6 });
  if (P.z) { const k = P.z === 1 ? 1 : 0.75, q = [max(9, h2[0] - 7), h2[1]]; for (const [o, c] of [[0, 'solar'], [PI, 'rose']]) f.tube([0, 1, 2, 3, 4, 5].map(i => { const r = (1 + i * 1.7) * k, u = o + i * 0.95 + P.k; return [q[0] + cos(u) * r * 0.8, q[1] + sin(u) * r]; }), 1.8, 0.7, c, { light: 0.8 }); f.ball(q[0], q[1], 2.4, 2.4, 'white', { light: 1 }); }
}
function vulture(f, P) {
  const G = f.G, x = 41 + P.x * 0.7, y = P.b, s = P.s, fe = 'plum', open = P.z || P.w;
  // ala lejana abierta al atacar
  if (open) for (const [a, L] of [[70, 20], [90, 22], [110, 20], [130, 16]]) f.shard(x - 2, 26 + y, a + P.w * 5 - P.z * 6, L, 3.4, 'prism', { light: -1, waist: 0.6 });
  // cola de vidrio y patas
  for (const [a, L] of [[-35, 16], [-20, 15], [-50, 14]]) f.shard(x + 8, 40 + y, a + s * 2, L, 2.6, 'prism', { light: -0.8, waist: 0.6 });
  for (const [a, l] of [[5, -0.8], [-3, 0.2]]) { f.ball(x + a, 42 + y, 4.4, 5, fe, { light: l }); f.limb(x + a, 45 + y, 40 + a, G - 2, 1.4, 1.2, 'gold', { light: l - 0.3 }); for (const k of [-5, -2, 3]) f.limb(40 + a, G - 1.5, 40 + a + k, G - 0.6, 1.1, 0.7, 'gold', { light: l }); f.begin().px(40 + a - 6, G, 'black', 1); }
  f.ball(x, 33 + y, 11, 12, fe, { light: 0.2, rot: 0.3 }); f.speck(fe, 0.12, 1, 2);
  // cuello pelado en S
  const hx = P.w ? x - 8 : P.z === 1 ? x - 25 : P.z ? x - 22 : x - 18 + P.h * 7 + s * 0.6, hy = P.w ? 12 : P.z === 1 ? 32 : P.z ? 36 : 23 + y * 1.3 - P.h * 5;
  f.tube([[x - 4, 27 + y], [x - 10 - P.z * 4, 20 + y + P.z * 4], [hx + 3, hy]], 3.4, 2.8, 'flesh', { light: 0.1, band: t => floor(t * 9) % 2 ? -0.6 : 0.2 });
  // gorguera
  for (const [a, b, w] of [[-9, 26, 4], [-6, 30, 4.4], [-1, 24, 4.6], [3, 22, 4], [-4, 23, 4.4], [-2, 29, 4.6]]) f.ball(x + a, b + y, w, 3.6, 'cream', { light: 0.2 });
  // cabeza y pico ganchudo
  const j = P.z ? 3 : P.w ? 2 : 0; if (j) f.poly([[hx - 1, hy + 2], [hx - 8, hy + 3 + j], [hx - 1, hy + 4 + j * 0.3]], 'gold', { light: -0.4 });
  f.ball(hx + 1, hy, 4.8, 4.4, 'flesh', { light: 0.6 }); f.poly([[hx - 1, hy - 3], [hx - 8, hy - 1.6], [hx - 11, hy + 2], [hx - 10.4, hy + 6], [hx - 8, hy + 2.6], [hx - 1, hy + 2.6]], 'gold', { light: 0.4, round: 0.5 }); f.px(hx - 5, hy - 1, 'black', 0); f.eye(hx, hy - 2, 'prism', { w: 2, h: 2, shut: P.h }); for (const a of [70, 40, 100]) f.shard(hx + 2, hy - 3, a + s * 4, 6, 1.5, 'rose');
  // ala cercana: plumas de vidrio
  const base = open ? [[20, 21], [38, 23], [56, 24], [74, 23], [92, 21]] : [[-86, 14], [-74, 18], [-62, 21], [-50, 22], [-38, 21]];
  const wx = x + 3, wy = 25 + y; base.forEach(([a, L], i) => f.shard(wx + (open ? i * -0.6 : 0), wy + (open ? 0 : i * 0.6), (open ? a - P.z * (P.z === 1 ? 34 : 50) : a + s * 2), L, 3.6, 'prism', { light: i % 2 ? 0 : -0.5, waist: 0.65 }));
  base.forEach(([a, L], i) => f.shard(wx, wy + 1, (open ? a - P.z * (P.z === 1 ? 34 : 50) : a + 4 + s * 2), L * 0.55, 3.4, 'nebula', { light: i % 2 ? 0.2 : -0.2, waist: 0.6 })); f.ball(wx, wy, 6.4, 5, fe, { light: 0.4, rot: -0.4 }); for (const [a, b] of [[-3, -1], [0, 1], [3, 0], [0, -3], [-1, 3]]) f.begin().px(wx + a, wy + b, fe, 4).px(wx + a + 1, wy + b + 1, fe, 1);
}
// Jefe 19: esfinge de cuarzo
function sphinx(f, P) {
  f.oy = 4; const G = f.G - 4, x = P.x * 0.7, y = P.b, s = P.s, b = 'sand';
  // ala lejana de vidrio
  const wingG = (wx, wy, l, up) => { for (let i = 0; i < 7; i++) f.shard(wx, wy + i * 0.7, 102 - i * 12.5 + up + s * 2, 46 - abs(i - 3) * 2.6 - i, 5.4, i % 2 ? 'prism' : 'rose', { light: l + (i % 2 ? 0 : -0.3), waist: 0.7 }); for (let i = 0; i < 6; i++) f.shard(wx, wy + 1, 104 - i * 19 + up + s * 2, 25 - i, 5, 'gold', { light: l - 0.2, waist: 0.6 }); };
  wingG(60 + x, 50 + y, -1.1, P.w ? 22 : P.z ? -4 : 16);
  // cola
  f.tube([[100, 86], [111, 80 + s], [108 + s, 64], [113 + s * 2, 54]], 3, 1.6, b, { light: -0.2 }); f.shard(113 + s * 2, 57, 95 + s * 8, 14, 3.6, 'prism');
  // patas lejanas
  f.limb(46 + x, 78, 26 - P.z * 2, G - 4, 6, 4.6, b, { light: -1 }).limb(28, G - 4, 16, G - 3, 4.4, 4, b, { light: -1 });
  // cuerpo tendido y grupa
  f.ball(78 + x * 0.6, 74 + y * 0.6, 28, 16, b, { light: 0 }); f.ball(52 + x, 70 + y * 0.8, 17, 20, b, { light: 0.3 }); f.ball(93 + x * 0.3, 80, 16, 16, b, { light: 0.1 }); f.limb(98, G - 4, 74, G - 3.6, 5, 4.4, b, { light: 0.1 }); f.begin(); for (const k of [70, 73.5, 77]) f.line(k, G - 5, k - 1, G - 1, b, 0);
  // vetas de cuarzo en la grupa
  for (const [a, c, d, L, w] of [[94, 68, 70, 13, 4], [101, 71, 48, 11, 3.4], [87, 65, 88, 11, 3.4], [80, 63, 100, 8, 2.6]]) f.shard(a + x * 0.4, c + y * 0.4, d, L, w, 'prism');
  // peto
  f.poly([[36 + x, 52 + y], [62 + x, 50 + y], [64 + x, 66 + y], [51 + x, 80 + y], [38 + x, 70 + y]], 'gold', { light: 0.1 }); f.begin(); for (let r = 0; r < 4; r++) for (let k = 0; k <= 26 - r * 5; k++) f.px(38 + r * 2 + k + x, 56 + r * 5.4 + y + sin(k / (26 - r * 5) * PI) * 3, r % 2 ? 'blue' : 'red', 3.6 - k * 0.07).px(38 + r * 2 + k + x, 57 + r * 5.4 + y + sin(k / (26 - r * 5) * PI) * 3, r % 2 ? 'blue' : 'red', 2.4 - k * 0.05);
  // pata delantera cercana
  const pw = P.w ? [[50 + x, 74], [30, 66], [22, 52]] : P.z === 1 ? [[48 + x, 76], [26, 78], [9, 88]] : null;
  if (pw) { f.tube(pw, 8, 5.6, b, { light: 0.3 }); const e = pw[2]; f.ball(e[0], e[1], 7, 5.6, b, { light: 0.5 }); for (const k of [-4, 0, 4]) f.shard(e[0] - 4, e[1] + k, P.w ? 150 : 200, 7, 1.6, 'prism'); }
  else { f.limb(54 + x, 76 + y * 0.5, 44 + x * 0.4, G - 7, 9, 6.4, b, { light: 0.3 }).limb(44, G - 5.4, 17, G - 4.6, 5.4, 4.8, b, { light: 0.4 }); f.ball(15, G - 4.6, 6.4, 4.8, b, { light: 0.5 }); f.begin(); for (const k of [10, 14, 18]) f.line(k, G - 6, k - 1, G - 1, b, 0); for (const k of [8, 12, 16]) f.px(k, G, 'prism', 4).px(k - 1, G, 'prism', 3); f.limb(30, G - 5, 33, G - 5, 6, 6, 'gold', { light: 0.2 }); }
  wingG(66 + x, 54 + y, 0.1, P.w ? 6 : P.z ? -24 : -4);
  // tocado de cristal
  const hx = 42 + x - P.z * 4 + P.h * 5, hy = 30 + y + P.z * 5 - P.w * 2;
  f.poly([[hx - 4, hy + 6], [hx + 12, hy + 4], [hx + 14, hy + 24], [hx - 2, hy + 26]], b, { light: -0.8 });
  f.poly([[hx - 9, hy - 14], [hx + 4, hy - 18], [hx + 15, hy - 13], [hx + 20, hy + 6], [hx + 23, hy + 24], [hx + 9, hy + 26], [hx + 6, hy + 8]], 'blue', { light: 0.2 }); f.tone((a, c) => { const u = a - hx, v = c - f.oy - hy; return u > -10 && u < 25 && v > -19 && v < 27 && floor((v + u * 0.25 + 40) / 2.4) % 2 ? 1.2 : 0; }, 'blue');
  // rostro-máscara
  f.poly([[hx - 12, hy - 10], [hx + 5, hy - 12], [hx + 8, hy + 2], [hx + 3, hy + 11], [hx - 6, hy + 13], [hx - 12, hy + 6]], 'gold', { light: 0.6, round: 0.9, fall: 0.3 });
  f.poly([[hx - 10, hy - 2], [hx - 8, hy - 2], [hx - 8, hy + 4], [hx - 13, hy + 4]], 'gold', { light: 1 }); f.begin().line(hx - 10, hy + 8, hx - 4, hy + 8, 'red', 1).line(hx - 9, hy + 9, hx - 5, hy + 9, 'red', 3); if (P.z) f.line(hx - 10, hy + 9, hx - 4, hy + 9, 'prism', 4);
  f.eye(hx - 11, hy - 3, 'prism', { w: 2, h: 2, shut: P.h }).eye(hx - 4, hy - 3, 'prism', { w: 5, h: 2, shut: P.h }); f.begin().line(hx + 1, hy - 2, hx + 5, hy - 1, 'black', 0).line(hx - 3, hy + 1, hx - 3, hy + 4, 'blue', 2).line(hx - 5, hy - 6, hx + 3, hy - 6, 'blue', 1);
  f.limb(hx - 5, hy + 13, hx - 6, hy + 19, 2, 1.6, 'blue', { light: 0.2 });
  f.begin(); for (let k = -11; k <= 7; k++) f.px(hx + k, hy - 11 - (k + 11) * 0.1, 'gold', 4).px(hx + k, hy - 12 - (k + 11) * 0.1, 'gold', 2); f.shard(hx - 5, hy - 12, 105, 15, 4, 'rose', { light: 0.3 }); f.shard(hx + 1, hy - 13, 80, 12, 3.4, 'prism'); f.shard(hx - 10, hy - 11, 128, 10, 3, 'prism'); f.shard(hx + 7, hy - 14, 58, 10, 3, 'prism');
  // rayo prismático
  if (P.z === 1) { f.begin(); for (let k = 0; k < 28; k++) for (let j = -2; j <= 2; j++) f.px(hx - 12 - k, hy - 2 + k * 0.4 + j, abs(j) === 2 ? 'rose' : 'prism', abs(j) === 1 ? 3 : 4); }
  f.speck(b, 0.05, -1);
}

// ---------- ERA 4 · Abismo Estelar ----------
function jelly(f, P) {
  const x = 26 + P.x * 0.8, pu = P.w ? 3 : P.z ? -3 : P.fl * 1.6, y = 17 + P.b * 1.2 - P.z * 2, s = P.s, rx = 17 - pu, ry = 13 + pu * 0.7;
  const T = (a, L, r, l, w, ph) => { const pts = []; for (let i = 0; i <= 4; i++) { const t = i / 4; pts.push([x + a * (1 - t * 0.15) + sin(P.k + ph - t * 4) * 3.4 * t - P.z * 9 * t * t + P.w * 4 * t, y + 5 + L * t * (P.z ? 0.9 : 1)]); } f.tube(pts, w, 0.6, r, { light: l, band: t => floor(t * 14) % 2 ? -0.5 : 0.5 }); return pts[4]; };
  T(12, 27, 'nebula', -0.9, 1.6, 1); T(-11, 26, 'nebula', -0.8, 1.6, 2); T(5, 32, 'nebula', -0.5, 1.6, 3);
  // brazos orales rizados
  T(-4, 24, 'rose', -0.2, 3.4, 0.5); T(4, 21, 'rose', -0.4, 3, 1.6);
  for (const [a, L, ph] of [[-13, 29, 0], [-7, 34, 1.2], [9, 31, 2.4], [14, 24, 3.2]]) { const e = T(a, L, 'nebula', 0.2, 1.5, ph); f.ball(e[0], e[1], 1.6, 1.6, 'prism', { light: 1 }); }
  // campana: ventana al vacío
  f.ball(x, y, rx, ry, 'nebula', { light: 0.1, cut: (a, b) => b > y + 6 }); f.ball(x + 0.5, y + 0.6, rx - 3, ry - 3, 'night', { flat: 0.6, light: -1, cut: (a, b) => b > y + 5 }); f.stars('night', 0.1, 'ice', 3);
  // núcleo ocular
  f.ball(x - 3, y + 0.5, 6, 5.4, 'rose', { light: 0.4 }); f.ball(x - 4, y + 0.6, 3.4, 3.6, 'solar', { light: 0.9 }); if (P.h) f.begin().line(x - 8, y + 1, x + 1, y + 1, 'night', 0); else f.ball(x - 5 - P.z, y + 0.6, 1.2, 2.4, 'black', { flat: 1, light: -2 });
  f.begin(); for (let k = -rx + 1; k < rx - 1; k++) { const q = y + 6 + (floor((k + 40) / 4) % 2 ? 1 : 0); f.px(x + k, q, 'rose', 4 - (k + rx) * 0.05).px(x + k, q - 1, 'nebula', 3); }
  f.begin(); for (let k = 0; k < 7; k++) f.px(x - rx * 0.62 + k * 1.1, y - ry * 0.62 - k * 0.55, 'white', k < 5 ? 4 : 3).px(x - rx * 0.62 + k * 1.1, y - ry * 0.62 - k * 0.55 + 1, 'rose', 4);
}
function moth(f, P) {
  const x = 33 + P.x * 0.8, y = 27 + P.fl * -1.8 - P.w * 3, s = P.s, w = P.z ? 1.05 : P.w ? 0.55 : P.h ? 0.7 : [1, 0.82, 0.62, 0.82][round(P.k / (PI / 2)) % 4];
  const eyeSpot = (a, b, r) => { f.ball(a, b, r * w + 0.8, r + 0.8, 'black', { flat: 1, light: -1 }); f.ball(a, b, r * w, r, 'solar', { light: 0.2 }); f.ball(a, b, r * 0.62 * w, r * 0.62, 'night', { flat: 1, light: -1 }); f.begin().px(a, b, 'white', 4).px(a - 1, b, 'prism', 3).px(a + 1, b, 'prism', 3).px(a, b - 1, 'prism', 4).px(a, b + 1, 'prism', 3); };
  for (const d of [1, -1]) { const X = v => x + d * v * w * (d < 0 ? 0.95 : 1), l = d > 0 ? -0.1 : 0;
    // ala inferior con colas
    f.poly([[X(3), y + 3], [X(16), y + 6], [X(20), y + 13], [X(15), y + 18], [X(17), y + 27 + s], [X(12), y + 25 + s], [X(9), y + 17], [X(4), y + 13]], 'nebula', { light: l - 0.2, round: 0.6 }); eyeSpot(X(12.5), y + 12, 2.6);
    f.poly([[X(3), y - 4], [X(12), y - 15 - s], [X(24), y - 21 - s], [X(29), y - 17 - s], [X(27), y - 6], [X(22), y + 3], [X(14), y + 7], [X(4), y + 4]], 'night', { light: l + 0.9, round: 0.6 });
    f.poly([[X(4), y - 2], [X(13), y - 11 - s * 0.7], [X(22), y - 15 - s], [X(21), y - 5], [X(16), y + 2], [X(5), y + 2]], 'abyss', { light: l + 0.4, round: 0.6 }); f.begin().line(X(3), y - 3, X(24), y - 20 - s, 'nebula', 4).line(X(3), y - 2, X(26), y - 6, 'nebula', 2).line(X(3), y, X(20), y + 3, 'nebula', 2);
    f.begin(); for (const [a, b] of [[28, -15], [27, -10], [26, -5], [23, 1], [18, 5]]) f.px(X(a - 1), y + b - (b < -8 ? s : 0), 'ice', 4); eyeSpot(X(16), y - 7 - s * 0.6, 4.4); }
  // cuerpo peludo
  f.tube([[x, y + 2], [x + 0.5, y + 10], [x + 1 - P.z * 3, y + 18]], 3.8, 1.4, 'cream', { band: t => floor(t * 8) % 2 ? -1 : 0.2 }); f.ball(x, y, 5.6, 5.4, 'cream', { light: 0.5 }); f.speck('cream', 0.18, -1, 7);
  for (const d of [-1, 1]) { f.tube([[x + d * 2, y - 7], [x + d * 6 - 1, y - 13], [x + d * 10 - 1, y - 15 + s]], 0.9, 0.6, 'gold', { light: 0.5 }); f.begin(); for (let i = 1; i < 5; i++) f.px(x + d * (3 + i * 1.5) - 1, y - 11 - i * 0.9 + 3, 'gold', 3); f.limb(x + d * 3, y + 3, x + d * 5 - P.z * 3, y + 7, 0.9, 0.6, 'brown', { light: 0.6 }); }
  f.ball(x - 0.5, y - 5, 4.6, 4, 'cream', { light: 0.6 }); for (const a of [-3.6, 2.8]) { f.ball(x + a, y - 5, 2.7, 3, 'black', { light: -1.4 }); f.begin(); if (P.h) f.line(x + a - 1, y - 4, x + a + 1, y - 4, 'prism', 2); else f.px(x + a - 1, y - 6, 'white', 4).px(x + a, y - 6, 'prism', 3).px(x + a - 1, y - 5, 'prism', 3).px(x + a + 1, y - 3, 'prism', 1); };
  if (P.z) for (let i = 0; i < 12; i++) f.px(3 + hash(i, 4) * 24, y + 6 + hash(i, 6) * 20, i % 2 ? 'solar' : 'rose', 4);
}
function knight(f, P) {
  f.oy = 2; const G = f.G - 2, x = 35 + P.x, y = P.b, s = P.s, m = 'steel', F = 34;
  // capa de nebulosa
  f.poly([[x - 2, 22 + y], [x + 7, 21 + y], [x + 13 + s, 34 + y], [x + 19 + s * 2, 50 + y], [x + 13 + s, 48 + y], [x + 10 + s * 2, 55], [x + 4, 50 + y], [x, 40 + y]], 'nebula', { folds: 1.8, seed: s, light: -0.1 });
  // piernas: placas sobre vacío
  const leg = (a, l, dx) => { f.limb(x + a, 40 + y, F + a * 1.5 + dx, 47, 2.4, 2, 'night', { light: 0 }).limb(F + a * 1.5 + dx, 47, F + a * 1.7 + dx, G - 3, 2, 1.6, 'night'); f.ball(F + a * 1.5 + dx - 0.5, 46, 2.8, 2.5, m, { light: l + 0.3 }); f.poly([[F + a * 1.7 + dx - 3, 50], [F + a * 1.7 + dx + 2.6, 50], [F + a * 1.7 + dx + 2, G - 1], [F + a * 1.7 + dx - 2.4, G - 1]], m, { light: l }); f.poly([[F + a * 1.7 + dx - 2, G - 3], [F + a * 1.7 + dx + 2, G - 3], [F + a * 1.7 + dx + 3, G], [F + a * 1.7 + dx - 7, G]], m, { light: l }); };
  leg(3, -0.8, P.z * 3); 
  const h0 = f.arm(x - 6, 25 + y, P.z ? 200 : P.w ? 140 : 235, 6, P.z ? 190 : P.w ? 60 : 175, 6, 2.2, 2, 'night'); f.limb(h0[2], h0[3], h0[0], h0[1], 2.4, 2.8, m, { light: -0.6 }); f.ball(h0[0] - 2.5, h0[1], 2.2, 2.2, m, { light: -0.2 }); if (!P.h && !P.z) { const a = h0[0] - 3, b = h0[1] - 8 - s; for (const q of [0, 90, 180, 270]) f.shard(a, b, q, 4.6, 1.2, 'solar', { light: 0.6, waist: 0.1 }); f.px(a, b, 'white', 4); }
  leg(-3, 0.2, -P.z * 4);
  // torso
  f.poly([[x - 7, 22 + y], [x + 7, 22 + y], [x + 5, 38 + y], [x - 5, 38 + y]], 'night', { light: -0.2 });
  f.poly([[x - 8, 21 + y], [x + 7, 21 + y], [x + 7, 28 + y], [x + 1, 33 + y], [x - 5, 31 + y], [x - 8, 27 + y]], m, { light: 0.2 }); f.begin().line(x - 7, 27 + y, x, 32 + y, 'gold', 3).line(x + 1, 32 + y, x + 7, 28 + y, 'gold', 2);
  f.shard(x - 2, 30 + y, 90, 7, 1.8, 'solar', { waist: 0.5, light: 0.6 }); f.begin().px(x - 5, 26 + y, 'solar', 3).px(x - 4, 26 + y, 'solar', 4).px(x, 26 + y, 'solar', 4).px(x + 1, 26 + y, 'solar', 3);
  f.poly([[x - 6, 36 + y], [x + 6, 36 + y], [x + 8, 43 + y], [x + 2, 42 + y], [x - 1, 45 + y], [x - 8, 42 + y]], m, { light: 0 }); f.begin(); for (let k = -6; k <= 6; k++) f.px(x + k, 36 + y, 'gold', 4 - (k + 6) * 0.15);
  // yelmo con creciente
  const hx = x - 2 - P.z * 1.5 + P.h * 3, hy = 14 + y; f.ball(hx, hy + 6, 3.4, 3, 'night');
  f.begin(); for (let i = 0; i <= 40; i++) { const q = rad(-20 + i * 5.5), r = 10.5; for (let k = 0; k < 2.6 * sin(i / 40 * PI); k += 0.5) f.px(hx + 1 + cos(q) * (r - k), hy - 5 - sin(q) * (r - k) * 0.9, 'gold', 4 - k * 0.8 - (cos(q) > 0.3 ? 0.8 : 0)); }
  f.ball(hx, hy, 6.2, 6.6, m, { light: 0.4 }); f.poly([[hx - 6, hy - 1], [hx + 3, hy - 1], [hx + 1, hy + 6], [hx - 3, hy + 8], [hx - 6, hy + 4]], m, { light: 0.5 }); f.begin(); for (let k = -6; k <= 3; k++) f.px(hx + k, hy - 1, 'black', 0).px(hx + k, hy, 'black', 0); for (let k = 1; k < 4; k++) f.px(hx - 3, hy + 1 + k, 'black', 0);
  if (P.h) f.begin().line(hx - 5, hy, hx + 1, hy, 'solar', 1); else f.begin().px(hx - 5, hy - 1, 'solar', 4).px(hx - 4, hy - 1, 'solar', 4).px(hx - 5, hy, 'solar', 3).px(hx, hy - 1, 'solar', 4).px(hx + 1, hy - 1, 'solar', 4).px(hx + 1, hy, 'solar', 3); f.px(hx + 1, hy - 7, 'solar', 4).px(hx + 1, hy - 8, 'solar', 4);
  // guja estelar
  const A = P.w ? [15, 75, 70] : P.z === 1 ? [205, 185, 183] : P.z ? [230, 200, 222] : [292, 345 + s * 2, 86 + s * 2]; const sx = x + 6, sy = 25 + y, ex = sx + cos(rad(A[0])) * 7, ey = sy - sin(rad(A[0])) * 7, h = [ex + cos(rad(A[1])) * 7, ey - sin(rad(A[1])) * 7], c = cos(rad(A[2])), q = -sin(rad(A[2])), up = P.w ? 5 : P.z === 1 ? 9 : P.z ? 10 : 14, dn = P.w ? 12 : P.z ? 16 : 19;
  f.limb(h[0] - c * dn, h[1] - q * dn, h[0] + c * up, h[1] + q * up, 0.9, 0.9, 'gold'); const bx = h[0] + c * up, by = h[1] + q * up; f.shard(bx, by, A[2], P.w ? 12 : 14, 3, 'prism', { waist: 0.35 }); f.shard(bx, by, A[2] + 75, 7, 1.8, 'prism', { light: -0.4 }); f.shard(bx, by, A[2] - 75, 6, 1.7, 'prism', { light: -0.4 }); f.ball(bx, by, 1.8, 1.8, 'solar', { light: 0.8 });
  f.limb(sx, sy, ex, ey, 2.6, 2.2, 'night').limb(ex, ey, h[0], h[1], 2.6, 2.8, m, { light: 0.3 }); f.ball(h[0], h[1], 2.4, 2.2, m, { light: 0.6 }); f.ball(sx, sy - 1.5, 5, 4, m, { light: 0.4 }); f.shard(sx + 2, sy - 4, 50, 7, 1.8, 'gold'); f.begin().line(sx - 4, sy + 1, sx + 4, sy + 1, 'gold', 3);
  f.stars('night', 0.2, 'ice', 2).stars('nebula', 0.035, 'white', 5);
}
function moonEye(f, P) {
  const x = 34 + P.x * 0.7, y = 28 + P.b * 1.4, s = P.s, R0 = 18;
  const ring = front => { const N = 9; for (let i = 0; i < N; i++) { const q = i / N * 2 * PI + P.k / N * 0.95 + (P.z ? 0.3 : 0), c = cos(q), n = sin(q); if ((n > 0) !== front) continue; const rr = 28 + (P.w ? -3 : 0), a = x + c * rr, b = y + n * 9 - c * 8, z = 1.5 + hash(i, 8) * 1.7; f.ball(a, b, z + 0.4, z, i % 4 === 0 ? 'solar' : 'moon', { light: front ? 0.3 : -0.8 }); } for (let i = 0; i < 170; i++) { const q = i / 170 * 2 * PI, n = sin(q); if ((n > 0) === front) f.px(x + cos(q) * 28, y + n * 9 - cos(q) * 8, 'nebula', front ? 4 : 2); } };
  ring(false);
  f.ball(x, y, R0, R0, 'moon', { light: 0.15 });
  for (const [a, b, r] of [[7, -9, 3.6], [11, 1, 2.6], [8, 9, 3], [-2, -13, 2.2], [1, 12, 2], [13, -5, 1.4], [-10, 10, 2.4]]) { f.ball(x + a, y + b, r, r * 0.9, 'moon', { light: -1.6, flat: 0.9 }); f.begin(); for (let k = 0; k < 5; k++) f.px(x + a + cos(rad(10 + k * 18)) * r, y + b + sin(rad(10 + k * 18)) * r * 0.9, 'moon', 3); }
  // grietas con luz interior
  f.begin(); for (const L of [[[2, -7], [6, -12], [4, -15]], [[5, 4], [10, 6], [13, 9]], [[-1, 8], [2, 12], [0, 15]], [[5, -3], [10, -3]]]) for (let i = 0; i + 1 < L.length; i++) f.line(x + L[i][0], y + L[i][1], x + L[i + 1][0], y + L[i + 1][1], 'nebula', 4);
  // ojo colosal
  const lid = P.h ? 0.25 : P.w ? 0.6 : P.z ? 1.1 : 1 - (s < -0.5 ? 0.12 : 0), ex = x - 5, ey = y + 0.5;
  f.ball(ex, ey, 10.6, 9.6 * lid + 1.4, 'night', { flat: 1, light: -2 }); f.ball(ex - 0.5, ey, 9.4, max(1, 8.6 * lid), 'white', { light: 0.1 }); const ix = ex - 2 + s * 0.8 - P.z * 1.5; const inn = (a, b) => ((a - ex + 0.5) / 9.4) ** 2 + ((b - ey) / max(1, 8.6 * lid)) ** 2 > 1;
  f.ball(ix, ey, 6, 6, 'nebula', { light: 0.6, cut: inn }); f.ball(ix, ey, 4.2, 4.2, 'solar', { light: 0.5, cut: inn }); f.ball(ix, ey, P.z ? 1.4 : 2, 3.4, 'black', { flat: 1, light: -2, cut: inn }); if (!P.h) f.begin().px(ix - 3, ey - 3, 'white', 4).px(ix - 2, ey - 3, 'white', 4).px(ix - 3, ey - 2, 'white', 4);
  f.begin(); for (const [a, b] of [[-8, -1], [-9, 2], [4, 3], [5, -1]]) f.px(ex + a, ey + b * lid, 'red', 3);
  ring(true); if (P.z === 1) { f.begin(); for (let k = 0; k < 14; k++) for (let j = -1; j <= 1; j++) f.px(ix - 6 - k, ey + j, j ? 'rose' : 'white', 4); }
}
function comet(f, P) {
  const s = P.s, y = P.b * 1.2, x = P.x * 0.8, r = 'ice', pt = (a, b, q) => [a + x * 0.7, b + sin(P.k - q) * 2];
  const hx = 15 + x - P.z * 2 + P.w * 5, hy = 19 + y + P.z * 7 - P.w * 5;
  const B = [[60, 10], pt(55, 20, 3.4), pt(44, 17, 2.8), pt(42, 30, 2.1), pt(52, 40, 1.4), pt(38, 47, 0.7), pt(25, 38, 0), [28 + x * 0.8, 24 + y], [hx + 5, hy]];
  // estela de fuego estelar
  for (let i = 0; i < 9; i++) { const k = i / 8; f.flame(48 + k * 13 + sin(P.k + i) * 1.2, 21 - k * 4, 10 + sin(P.k * 1 + i * 2) * 3 + k * 4, 3, i % 2 ? 'nebula' : 'rose', P.k + i, 0.2); }
  // aletas dorsales
  for (let i = 2; i < 8; i++) for (const u of [0.1, 0.55]) { const a = B[i], b = B[i + 1], d = atan2(-(b[1] - a[1]), b[0] - a[0]) * 180 / PI, o = i < 4 ? 90 : -90; f.shard(mix(a[0], b[0], u), mix(a[1], b[1], u), d + o - 25 * sign(o), 9, 2, 'rose', { light: -0.2 }); }
  f.tube(B, 1.5, 6, 'djinn', { rf: t => 1.6 + sin(min(1, t * 1.25) * PI * 0.5) * 4.2, light: 0.3, band: (t, nx, ny) => (floor(t * 44) % 3 === 0 ? -0.9 : 0) + (nx * 0.3 + ny > 0.55 ? 0 : 0) });
  f.stars('djinn', 0.05, 'white', 1);
  // cabeza: morro afilado con corona de cometa
  for (const [a, L, c] of [[20, 13, 'rose'], [42, 15, 'solar'], [64, 14, 'rose'], [86, 10, 'solar'], [-4, 11, 'solar'], [-26, 9, 'rose']]) f.shard(hx + 3, hy, a + s * 4 - P.z * 8, L, 3, c, { light: 0.2 });
  const j = P.z ? 5 : P.w ? 3 : 0.5; f.poly([[hx + 3, hy + 2], [hx - 8, hy + 3 + j], [hx - 5, hy + 6 + j], [hx + 5, hy + 6]], 'djinn', { light: -0.1 }); if (j > 1) { f.ball(hx - 2, hy + 3 + j * 0.4, 4, 2.4, 'ember', { light: 0.5 }); }
  f.poly([[hx + 4, hy - 6], [hx - 5, hy - 4], [hx - 12, hy + 1], [hx - 11, hy + 4], [hx + 5, hy + 5]], 'djinn', { light: 0.8, round: 0.6 }); f.ball(hx + 3, hy, 5.8, 5.6, 'djinn', { light: 0.8 }); f.begin().px(hx - 10, hy + 1, 'black', 0); for (const k of [-10, -7, -4]) f.px(hx + k, hy + 4, 'white', 4).px(hx + k, hy + 5, 'white', 3);
  f.eye(hx - 2, hy - 2, 'solar', { w: 3, h: 3, socket: 'brow', shut: P.h }); if (!P.h) f.px(hx - 2, hy - 1, 'black', 0); f.tube([[hx - 9, hy + 3], [hx - 11, hy + 9 + s], [hx - 7, hy + 13 + s * 2]], 0.8, 0.5, 'solar', { light: 0.6 });
}
const sign = v => (v < 0 ? -1 : 1);
function oracle(f, P) {
  const x = 34 + P.x * 0.7, y = P.b * 1.2, s = P.s, n = 'night';
  // manos lejanas
  const hand = (a, b, l, d) => { f.ball(a, b, 2.4, 2.2, 'gold', { light: l }); for (const k of [-25, 0, 25]) f.shard(a, b, d + k, 5.4, 0.9, 'gold', { light: l }); };
  const sleeve = (x0, y0, a, b, l) => { f.poly([[x0, y0 - 3], [x0 + 2, y0 + 3], [a + 1, b + 5], [a - 1 * sign(a - x0), b - 2.6], [a, b - 3]], 'violet', { light: l, folds: 1 }); };
  const E = P.w ? [x + 15, 14 + y] : P.z ? [x + 15, 30 + y] : [x + 16 + s, 22 + y - s]; sleeve(x + 4, 25 + y, E[0] - 2, E[1] + 1, -0.6); hand(E[0], E[1], -0.4, 60);
  // túnica acampanada con cielo estrellado
  f.poly([[x - 6, 22 + y], [x + 6, 22 + y], [x + 9, 34 + y], [x + 14 + s, 48 + y], [x + 11 + s * 2, 53 + y], [x + 6 + s, 49 + y], [x + 3 + s * 2, 55 + y], [x - 1 + s, 50 + y], [x - 5 + s * 2, 55 + y], [x - 8 + s, 49 + y], [x - 13 + s, 52 + y], [x - 10, 36 + y]], 'violet', { folds: 2, seed: s, light: 0.1 });
  f.poly([[x - 5, 23 + y], [x + 3, 23 + y], [x + 5, 36 + y], [x + 6 + s, 47 + y], [x - 1 + s, 49 + y], [x - 8 + s, 47 + y], [x - 6, 36 + y]], n, { light: -0.6 }); f.stars(n, 0.06, 'ice', 6);
  f.begin(); const C = [[-3, 28], [1, 32], [-3, 37], [3, 41], [-4, 45]].map(([a, b]) => [x + a, b + y]); for (let i = 0; i + 1 < C.length; i++) f.line(...C[i], ...C[i + 1], 'night', 4); for (const c of C) f.px(c[0], c[1], 'solar', 4).px(c[0] + 1, c[1], 'solar', 3);
  f.begin().line(x - 5, 23 + y, x - 8 + s, 47 + y, 'gold', 3).line(x + 3, 23 + y, x + 6 + s, 47 + y, 'gold', 2);
  // hombreras y cuello
  f.poly([[x - 9, 22 + y], [x - 2, 18 + y], [x + 3, 18 + y], [x + 10, 22 + y], [x + 8, 26 + y], [x, 24 + y], [x - 8, 26 + y]], 'gold', { light: 0.1 });
  // cabeza: astrolabio con ojo-estrella
  const hx = x - 1 - P.z * 2 + P.h * 3, hy = 11 + y, rg = (rx, ry, rot, l, back) => { f.begin(); for (let i = 0; i < 80; i++) { const q = i / 80 * 2 * PI, a = cos(q) * rx, b = sin(q) * ry; if ((sin(q) < 0) !== back) continue; const c = cos(rot), t = sin(rot); f.px(hx + a * c - b * t, hy + a * t + b * c, 'gold', l - (a > 0 ? 0.8 : 0)); } };
  rg(10.5, 3.6, 0.5 + s * 0.12, 2, true); rg(10.5, 3.4, -0.6 - s * 0.12, 1.6, true); f.ball(hx, hy, 6.4, 6.4, n, { light: -0.4 }); f.stars(n, 0.08, 'ice', 9);
  if (P.h) f.begin().line(hx - 4, hy, hx + 2, hy, 'solar', 2); else { for (const a of [0, 90, 180, 270]) f.shard(hx - 1.4, hy, a, a % 180 ? 5.4 : 4.6, 1.5, 'solar', { light: 0.6, waist: 0.1 }); f.ball(hx - 1.4, hy, 2, 2, 'white', { light: 1 }); }
  rg(10.5, 3.6, 0.5 + s * 0.12, 4, false); rg(10.5, 3.4, -0.6 - s * 0.12, 3.6, false); f.begin(); for (let i = 0; i < 90; i++) { const q = i / 90 * 2 * PI; f.px(hx + cos(q) * 9, hy + sin(q) * 9, 'gold', 3.4 - cos(q) * 0.5 - sin(q)); } f.shard(hx, hy - 9, 90, 3.5, 1.3, 'gold');
  // manos cercanas y orbe
  const H = P.w ? [x - 13, 12 + y] : P.z === 1 ? [x - 20, 27 + y] : P.z ? [x - 17, 31 + y] : [x - 14 - s, 26 + y + s]; sleeve(x - 4, 25 + y, H[0] + 3, H[1] + 1, 0.3); hand(H[0], H[1], 0.3, P.z ? 185 : 110);
  const L = [x + 6 - P.z * 4, 36 + y - P.w * 6]; sleeve(x + 7, 27 + y, L[0] + 2, L[1], 0.2); hand(L[0], L[1], 0.2, 200);
  const o = P.z === 1 ? [H[0] - 2, H[1] - 7] : [H[0] - 1, H[1] - 9 - s], z = P.w ? 5 : 4.4; if (!P.h) { f.ball(o[0], o[1], z, z, 'nebula', { light: 0.6 }); f.ball(o[0], o[1], z * 0.5, z * 0.5, 'white', { light: 0.8 }); f.begin(); for (let i = 0; i < 20; i++) { const q = i / 20 * 2 * PI; f.px(o[0] + cos(q) * (z + 2.4), o[1] + sin(q) * 1.6 + cos(q) * 1.2, 'solar', 4); } }
}
// Jefe 22: soberano con cabeza de eclipse
function eclipse(f, P) {
  f.oy = 6; const x = 62 + P.x * 0.8, y = P.b * 1.1, s = P.s, n = 'night';
  const hx = x - 2 - P.z * 3 + P.h * 4, hy = 27 + y + P.z * 2;
  // halo roto con agujas
  f.begin(); for (let i = 0; i < 200; i++) { const q = i / 200 * 2 * PI; if (i % 50 < 7) continue; for (let k = 0; k < 2.5; k += 0.5) f.px(hx + cos(q) * (25 - k), hy + sin(q) * (25 - k), 'gold', 3.6 - k * 0.6 - cos(q) * 0.6 - sin(q) * 0.5); }
  for (let i = 0; i < 12; i++) { const a = i * 30 + 15; if (a > 215 && a < 325) continue; f.shard(hx + cos(rad(a)) * 24, hy - sin(rad(a)) * 24, a, i % 2 ? 6 : 9, 2, 'gold', { light: 0.1 }); }
  // tentáculos de vacío bajo el manto
  for (const [a, L, l, r] of [[34, 30, -0.6, 4.5], [22, 32, -0.3, 5], [-26, 30, -0.3, 5], [10, 34, 0, 5.5], [-14, 33, 0.1, 5.5], [-2, 34, 0.3, 5]]) { const w = sin(P.k + a) * 3; f.tube([[x + a * 0.5, 66 + y], [x + a * 0.8 + w * 0.4, 78 + y], [62 + a + w, 66 + L - 6], [62 + a * 1.3 + w * 1.6 - P.z * 5, 66 + L - 3 + sin(P.k + a) * 1.2], [62 + a * 1.5 + w * 1.6 - P.z * 6, 66 + L - 8]], r, 0.8, 'abyss', { light: l, band: (t, nx, ny) => ny > 0.35 && floor(t * 22) % 2 ? 1.6 : 0 }); }
  // manto-cielo
  f.poly([[x - 15, 46 + y], [x + 15, 45 + y], [x + 27, 56 + y], [x + 33 + s, 74 + y], [x + 40 + s * 2, 88 + y], [x + 28 + s, 82 + y], [x + 24 + s * 2, 92 + y], [x + 14 + s, 82 + y], [x + 8, 76 + y], [x - 8, 78 + y], [x - 14 + s, 84 + y], [x - 23 + s * 2, 91 + y], [x - 26 + s, 81 + y], [x - 37 + s * 2, 86 + y], [x - 29, 70 + y], [x - 25, 56 + y]], 'nebula', { folds: 3.4, seed: s * 0.7, light: -0.3 });
  f.poly([[x - 11, 48 + y], [x + 11, 47 + y], [x + 9, 62 + y], [x + 14, 80 + y], [x + 3, 74 + y], [x - 1 + s, 88 + y], [x - 6, 75 + y], [x - 15, 81 + y], [x - 10, 62 + y]], n, { light: -0.6 }); f.stars(n, 0.12, 'ice', 1).stars('nebula', 0.02, 'white', 4);
  // brazos: par superior e inferior
  const arm = (sx, sy, a, l, z = 1) => { const e = [sx + cos(rad(a[0])) * 17 * z, sy - sin(rad(a[0])) * 17 * z], h = [e[0] + cos(rad(a[1])) * 16 * z, e[1] - sin(rad(a[1])) * 16 * z]; f.limb(sx, sy, e[0], e[1], 4.6 * z, 3.6 * z, 'abyss', { light: l }).limb(e[0], e[1], h[0], h[1], 3.6 * z, 3 * z, 'abyss', { light: l + 0.2 }); f.limb(mix(e[0], h[0], 0.35), mix(e[1], h[1], 0.35), mix(e[0], h[0], 0.8), mix(e[1], h[1], 0.8), 4.4 * z, 4 * z, 'gold', { light: l }); f.shard(e[0], e[1], a[0] + 20, 8 * z, 2.2, 'gold', { light: l }); for (const k of [-45, -15, 15, 45]) f.shard(h[0], h[1], a[2] + k, 9 * z, 1.7, 'solar', { light: l }); f.ball(h[0], h[1], 3.8 * z, 3.6 * z, 'abyss', { light: l + 0.5 }); return h; };
  const orb = (h, r, c) => { f.ball(h[0], h[1], r, r, c, { light: 0.5 }); f.ball(h[0] - 0.5, h[1] - 0.5, r * 0.5, r * 0.5, 'white', { light: 0.8 }); f.begin(); for (let i = 0; i < 36; i++) { const q = i / 36 * 2 * PI; f.px(h[0] + cos(q) * (r + 4), h[1] + sin(q) * 2.4 - cos(q) * 2.4, 'solar', i % 3 ? 4 : 2); } };
  const hA = arm(x + 18, 53 + y, P.w ? [50, 80, 90] : P.z ? [350, 40, 60] : [18 + s * 3, 70 + s * 4, 80], -0.5); if (!P.h) orb([hA[0] + 1, hA[1] - 12], 5, 'rose');
  arm(x + 14, 60 + y, P.w ? [320, 10, 0] : P.z ? [300, 200, 200] : [318 - s * 3, 285 + s * 3, 270], -0.3, 0.85);
  arm(x - 12, 60 + y, P.w ? [215, 170, 170] : P.z ? [200, 175, 180] : [222 + s * 3, 255 - s * 3, 265], 0.1, 0.85);
  // peto: costillar dorado con corazón estelar
  f.poly([[x - 17, 47 + y], [x - 6, 43 + y], [x + 6, 43 + y], [x + 18, 47 + y], [x + 13, 55 + y], [x + 2, 51 + y], [x - 13, 56 + y]], 'gold', { light: 0.1 }); f.begin(); for (let r = 0; r < 3; r++) for (let k = 2; k < 11 - r * 1.5; k++) for (const d of [-1, 1]) f.px(x + d * k, 55 + r * 5 + y + (k > 7 ? -1 : 0) + k * 0.3, 'gold', d < 0 ? 4 - r * 0.4 : 2.6 - r * 0.3);
  f.shard(x, 72 + y, 90, 20, 3, 'solar', { waist: 0.5, light: 0.2 + s * 0.3 }); f.ball(x, 60 + y, 3, 3, 'white', { light: 0.8 });
  for (const [d, l] of [[1, -0.3], [-1, 0.3]]) { f.ball(x + d * 19, 50 + y, 9, 7, 'gold', { light: l }); f.ball(x + d * 19, 51 + y, 6, 4.4, n, { light: 0 }); f.shard(x + d * 22, 45 + y, d > 0 ? 48 : 132, 14, 3.4, 'gold', { light: l }); f.shard(x + d * 17, 44 + y, d > 0 ? 72 : 108, 9, 2.6, 'gold', { light: l }); f.px(x + d * 19, 51 + y, 'solar', 4); }
  // cabeza: disco de eclipse y corona solar
  for (let i = 0; i < 20; i++) { const a = i * 18 + (P.k * 180 / PI) * 0.1; f.shard(hx + cos(rad(a)) * 10, hy - sin(rad(a)) * 10, a + sin(i * 2 + P.k) * 9, 7 + hash(i, 2) * 4 + (P.z === 1 ? 4 : 0) + sin(P.k + i * 2) * 1.6, 2.8, i % 3 ? 'solar' : 'ember', { light: i % 3 ? 0.2 : 0.6 }); }
  f.ball(hx, hy, 13, 13, 'solar', { light: 1.2, flat: 0.8 }); f.ball(hx + 0.8, hy + 0.6, 11.4, 11.4, 'black', { light: -1.6, flat: 0.4 });
  f.begin(); for (const [a, b] of [[4, -6], [7, 1], [-1, 8], [3, 6], [-3, -8]]) f.px(hx + a, hy + b, 'ice', 3);
  if (P.h) f.begin().line(hx - 7, hy, hx - 2, hy, 'solar', 3).line(hx + 2, hy, hx + 6, hy, 'solar', 3); else { f.shard(hx - 10, hy - 5, -32, 9, 2.4, 'solar', { waist: 0.5, light: 0.5 }); f.shard(hx + 9, hy - 5, 212, 9, 2.3, 'solar', { waist: 0.5, light: 0.4 }); f.shard(hx - 0.5, hy - 10, 270, 7, 1.7, 'rose', { waist: 0.5, light: 0.6 }); } if (P.z || P.w) { f.begin(); for (let k = -5; k <= 5; k++) f.px(hx + k - 1, hy + 6 + (k % 2 ? 1 : 0), 'solar', 4); }
  // brazo cercano
  const hB = arm(x - 18, 53 + y, P.w ? [140, 95, 95] : P.z === 1 ? [195, 178, 180] : P.z ? [215, 195, 200] : [200 + s * 3, 120 + s * 4, 105], 0.4); if (!P.h) orb(P.z ? [max(11, hB[0] - 9), hB[1]] : [hB[0] - 1, hB[1] - 13], P.z === 1 ? 7 : 5.4, 'prism');
}

// ---------- Registro ----------
// n: [nombre, dibujo, ancho, alto, margen lateral, margen superior]
const DEF = {
  1: ['Centinela Óseo', skeleton, 60, 60], 2: ['Candil Errante', wraith, 56, 58], 3: ['Murciélago de Cripta', bat, 64, 48, 0, 8], 4: ['Sabueso Óseo', hound, 64, 48, 6, 0], 21: ['Coloso del Panteón', colossus, 116, 114],
  5: ['Sapo Miceliar', toad, 66, 52], 6: ['Ciervo Espino', stag, 66, 68, 4, 0], 7: ['Acechador de Lianas', lurker, 60, 60, 4, 4], 8: ['Caracol Tocón', snail, 68, 52], 20: ['Madre Sauce Ahogada', willow, 122, 106, 3, 0],
  9: ['Escorpión de Cristal', scorpion, 70, 56, 8, 5], 10: ['Gusano de Dunas', worm, 70, 60], 11: ['Djinn Espejismo', djinn, 64, 65, 3, 3], 12: ['Buitre Vidriado', vulture, 70, 58], 19: ['Esfinge de Cuarzo', sphinx, 124, 106, 4, 0],
  13: ['Medusa del Vacío', jelly, 52, 60, 4, 0], 14: ['Polilla de Ojos Estelares', moth, 66, 60, 5, 0], 15: ['Caballero Astral', knight, 66, 64, 1, 0], 16: ['Luna Vigía', moonEye, 68, 60, 2, 0], 17: ['Sierpe Cometa', comet, 68, 60, 6, 0], 18: ['Oráculo del Astrolabio', oracle, 62, 62, 0, 4], 22: ['Soberano del Eclipse', eclipse, 124, 110, 6, 0],
};
export const MONSTERS = {}, MONSTER_NAMES = {};
for (const [n, [name, , w, h, bx = 0, by = 0]] of Object.entries(DEF)) { const fw = w + bx * 2, fh = h + by; MONSTERS[n] = { boss: n >= 19, fw, fh, height: fh / 22.6 }; MONSTER_NAMES[n] = name; }

// Poses: x desplazamiento, b respiración, w preparación, z golpe, h herido, fl aleteo, k fase
const POSES = [0, 1, 2, 3].map(i => ({ x: 0, b: [0, 1, 2, 1][i], w: 0, z: 0, h: 0, k: i * PI / 2, s: sin(i * PI / 2), fl: [1, 0.1, -0.9, -0.1][i] })).concat([
  { x: 4, b: 2, w: 1, z: 0, h: 0, k: 1, s: -0.8, fl: 1 }, { x: -6, b: 1, w: 0, z: 1, h: 0, k: 2.4, s: 1, fl: -0.6 },
  { x: -4, b: 2, w: 0, z: 0.6, h: 0, k: 3.8, s: 0.5, fl: -1 }, { x: 4, b: 2, w: 0, z: 0, h: 1, k: 5, s: -1, fl: -0.5 }]);
const cache = new Map();
export function monsterSheet(n) {
  if (cache.has(n)) return cache.get(n);
  const [, draw, w, h, bx = 0, by = 0] = DEF[n] ?? DEF[1], fw = w + bx * 2, fh = h + by, c = document.createElement('canvas'); c.width = fw * 8; c.height = fh; const g = c.getContext('2d');
  POSES.forEach((P, i) => { const f = new Brush(w, h, bx, by); draw(f, P); f.col.fill(null, (fh - 3) * fw); f.outline().blit(g, i * fw, 0); });
  cache.set(n, c); return c;
}
export const MON_ANIM = {
  idle: t => floor(t * 5) % 4, walk: t => floor(t * 8) % 4,
  attack: (t, k = 0) => k < 0.3 ? 4 : k < 0.5 ? 5 : k < 0.8 ? 6 : 0, hurt: () => 7,
};
