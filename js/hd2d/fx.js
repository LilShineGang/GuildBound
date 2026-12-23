// ============================================================
// HD-2D · efectos de combate en pixel art, generados por código:
// tajos, estocadas, estallidos mágicos, curación y humo.
// ============================================================
import { hash } from './textures.js';

const N = 56, FRAMES = 7, cache = new Map();
const PAL = {
  steel: ['#ffffff', '#dff2ff', '#8fc6ff', '#3f6fd0'], fire: ['#fffbe0', '#ffd75a', '#ff8a2a', '#b8301c'], arcane: ['#ffffff', '#e3c8ff', '#a877ff', '#4f2bb8'],
  leaf: ['#fbffe0', '#d3f58a', '#72c25a', '#256b4a'], holy: ['#ffffff', '#fff3b0', '#ffd257', '#c98a26'], blood: ['#fff0e0', '#ff9a7a', '#e2403a', '#7a1528'], smoke: ['#d8d2e6', '#a39bb8', '#6b6484', '#3a3552'],
};

const P = {
  // Media luna que barre
  slash(x, y, k) {
    const a = Math.atan2(y, x), r = Math.hypot(x, y), head = -2.3 + k * 4.4, d = head - a, tail = 1.9 * (1 - k * 0.4);
    if (d < 0 || d > tail) return 0;
    const w = Math.sin((1 - d / tail) * Math.PI * 0.5) * 6.5 * (1 - k * 0.7), e = Math.abs(r - 20 + d * 1.5);
    return e < w ? 1 - e / w * 0.75 - d / tail * 0.35 : 0;
  },
  claws(x, y, k) { let m = 0; for (const o of [-9, 0, 9]) { const u = (x + y) * 0.707, v = (x - y) * 0.707 - o, L = 22 * Math.min(1, k * 2.4), w = 3.4 * (1 - Math.abs(u) / 24) * (1 - k * 0.8); if (u > -L && u < L && Math.abs(v + u * u * 0.012) < w) m = Math.max(m, 1 - Math.abs(v) / w * 0.6); } return m; },
  star(x, y, k) { const r = Math.hypot(x, y), a = Math.atan2(y, x), R = 7 + 19 * Math.min(1, k * 1.7), sp = Math.abs(Math.cos(a * 2)) ** 7 + Math.abs(Math.cos(a * 2 + 0.9)) ** 12 * 0.5; const L = R * (0.22 + 0.78 * sp); return r < L && r > L * (k * 1.25 - 0.35) ? 1 - r / L * 0.75 : 0; },
  nova(x, y, k) {
    const r = Math.hypot(x, y), R = 5 + 21 * Math.sqrt(k), w = 4 * (1 - k) + 0.8; let m = Math.abs(r - R) < w ? 1 - Math.abs(r - R) / w * 0.7 : 0;
    if (r < 7 * (1 - k * 2)) m = 1;
    for (let i = 0; i < 9; i++) { const a = i * 0.7 + 0.3, q = R * (0.7 + hash(i, 3) * 0.55), s = 2.6 * (1 - k); if (Math.abs(x - Math.cos(a) * q) + Math.abs(y - Math.sin(a) * q) < s) m = 1; } return m;
  },
  rise(x, y, k) { let m = 0; for (let i = 0; i < 12; i++) { const px = (hash(i, 1) - 0.5) * 38, py = 22 - ((hash(i, 2) + k * 1.1) % 1.2) * 44, s = 1.4 + hash(i, 5) * 3 * Math.sin(Math.min(1, k + 0.15) * Math.PI), dx = Math.abs(x - px), dy = Math.abs(y - py); if ((dx < 0.7 && dy < s) || (dy < 0.7 && dx < s)) m = Math.max(m, 1 - (dx + dy) / (s * 1.6)); } return m; },
  puff(x, y, k) { let m = 0; for (let i = 0; i < 9; i++) { const a = hash(i, 7) * 6.28, d = 4 + 17 * Math.sqrt(k) * (0.5 + hash(i, 8) * 0.6), r = (4 + hash(i, 9) * 6) * (1 - k * 0.85), e = Math.hypot(x - Math.cos(a) * d, y - Math.sin(a) * d * 0.8 + k * 8); if (e < r) m = Math.max(m, 1 - e / r * 0.7); } return m; },
};

// Devuelve un canvas con FRAMES cuadros en horizontal
export function fxCanvas(kind, pal) {
  const key = kind + pal; if (cache.has(key)) return cache.get(key);
  const c = document.createElement('canvas'); c.width = N * FRAMES; c.height = N;
  const g = c.getContext('2d');
  for (let f = 0; f < FRAMES; f++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const m = P[kind](x - N / 2 + 0.5, y - N / 2 + 0.5, (f + 0.6) / FRAMES);
    if (m <= 0.06) continue;
    g.fillStyle = PAL[pal][m > 0.72 ? 0 : m > 0.48 ? 1 : m > 0.24 ? 2 : 3]; g.fillRect(f * N + x, y, 1, 1);
  }
  cache.set(key, c); return c;
}
export const FX_SIZE = N;
