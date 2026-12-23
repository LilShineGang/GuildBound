// ============================================================
// HD-2D · texturas pixel-art procedurales (arte propio).
// Cada textura se pinta como mapa de alturas + rampa de color y
// de ahí salen albedo, normales y rugosidad con filtro NEAREST:
// píxeles nítidos que reaccionan a la luz 3D.
// ============================================================
import * as THREE from '../vendor/three.module.min.js';

export const TPU = 24; // texeles por unidad de mundo

export function hash(x, y = 0, s = 0) {
  let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function rngFrom(seed) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let z = Math.imul(a ^ (a >>> 15), 1 | a);
    z = (z + Math.imul(z ^ (z >>> 7), 61 | z)) ^ z;
    return ((z ^ (z >>> 14)) >>> 0) / 4294967296;
  };
}

// Ruido de valor periódico (la textura encaja consigo misma)
export function vnoise(x, y, period, seed = 0) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const fx = x - xi, fy = y - yi;
  const m = v => ((v % period) + period) % period;
  const a = hash(m(xi), m(yi), seed), b = hash(m(xi + 1), m(yi), seed);
  const c = hash(m(xi), m(yi + 1), seed), d = hash(m(xi + 1), m(yi + 1), seed);
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => v / 16 - 0.47);

function hexRgb(h) { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }

// paint(x, y) → { v: 0..1 luminosidad, h: 0..1 altura, ramp?: índice de rampa, r?: rugosidad }
export function makePixelMaterial({ size = 96, w = size, h = size, ramps, paint, normal = 1.6, rough = 0.9, dither = 0.6, emissive = null, metal = 0 }) {
  const rampRgb = ramps.map(r => r.map(hexRgb));
  const alb = new Uint8ClampedArray(w * h * 4), nor = new Uint8ClampedArray(w * h * 4), rgh = new Uint8ClampedArray(w * h * 4);
  const emi = emissive ? new Uint8ClampedArray(w * h * 4) : null;
  const H = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = paint(x, y), i = y * w + x, o = i * 4;
    H[i] = p.h;
    const ramp = rampRgb[p.ramp ?? 0];
    const n = ramp.length;
    const q = Math.max(0, Math.min(n - 1, Math.round(p.v * (n - 1) + BAYER[(y & 3) * 4 + (x & 3)] * dither)));
    alb.set(ramp[q], o); alb[o + 3] = 255;
    rgh[o + 1] = (p.r ?? rough) * 255; rgh[o + 2] = metal * 255; rgh[o + 3] = 255;
    if (emi) { const e = p.e ?? 0; emi[o] = ramp[q][0] * e; emi[o + 1] = ramp[q][1] * e; emi[o + 2] = ramp[q][2] * e; emi[o + 3] = 255; }
  }
  const at = (x, y) => H[((y + h) % h) * w + ((x + w) % w)];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = (at(x - 1, y) - at(x + 1, y)) * normal, dy = (at(x, y + 1) - at(x, y - 1)) * normal;
    const l = Math.hypot(dx, dy, 1), o = (y * w + x) * 4;
    nor[o] = (dx / l * 0.5 + 0.5) * 255; nor[o + 1] = (dy / l * 0.5 + 0.5) * 255; nor[o + 2] = (1 / l * 0.5 + 0.5) * 255; nor[o + 3] = 255;
  }
  const m = new THREE.MeshStandardMaterial({
    map: canvasTex(alb, w, h, true), normalMap: canvasTex(nor, w, h, false),
    roughnessMap: canvasTex(rgh, w, h, false), roughness: 1, metalness: metal,
  });
  if (emi) { m.emissiveMap = canvasTex(emi, w, h, true); m.emissive = new THREE.Color(0xffffff); m.emissiveIntensity = emissive; }
  m.userData.unit = [w / TPU, h / TPU]; // tamaño en mundo de una repetición
  return m;
}

function canvasTex(data, w, h, srgb) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  c.getContext('2d').putImageData(new ImageData(data, w, h), 0, 0);
  return pixelTexture(c, srgb, true);
}

export function pixelTexture(canvas, srgb = true, repeat = false) {
  const t = new THREE.CanvasTexture(canvas);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.anisotropy = 4;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// ---------- Pintores ----------
// Sillares en hiladas alternas; devuelve función paint
export function brickPainter({ w = 96, h = 96, bw = 24, bh = 12, seed = 1, mossAmt = 0, wear = 0.5, joint = 1 }) {
  const rows = h / bh;
  return (x, y) => {
    const row = Math.floor(y / bh), off = (row % 2) * bw / 2;
    const xx = (x + off) % w, col = Math.floor(xx / bw);
    const lx = xx % bw, ly = y % bh;
    const id = hash(col, row % rows, seed);
    const edge = Math.min(lx, bw - 1 - lx, ly, bh - 1 - ly);
    const chip = vnoise(x / 4, y / 4, w / 4, seed + 5);
    const inJoint = edge < joint || (edge < joint + 1 && chip > 1 - wear * 0.45);
    const n = vnoise(x / 7, y / 7, Math.round(w / 7), seed + 2) * 0.6 + hash(x, y, seed) * 0.4;
    const crack = Math.abs(vnoise(x / 9, y / 9, Math.round(w / 9), seed + 9) - 0.5) < 0.022 && id > 0.55;
    const moss = mossAmt && vnoise(x / 12, y / 12, w / 12, seed + 11) + (inJoint ? 0.16 : 0) - ly / bh * 0.1 > 1 - mossAmt;
    let v = 0.34 + id * 0.28 + (n - 0.5) * 0.24;
    if (ly <= joint) v += 0.16; else if (ly >= bh - 1 - joint) v -= 0.14;
    if (lx <= joint) v += 0.07;
    let hh = 0.7 + id * 0.25 + n * 0.12;
    if (inJoint) { v = 0.06 + n * 0.1; hh = 0.1; }
    else if (crack) { v -= 0.25; hh -= 0.4; }
    if (moss) return { v: 0.25 + n * 0.6, h: hh + 0.2, ramp: 1, r: 1 };
    return { v, h: hh, r: inJoint ? 1 : 0.72 + n * 0.25 };
  };
}

// Losas irregulares de suelo (bloques de tamaños mezclados), húmedas
export function flagPainter({ size = 96, cell = 24, seed = 3, mossAmt = 0.25, wet = 0.5 }) {
  const n = size / cell;
  return (x, y) => {
    let cx = Math.floor(x / cell), cy = Math.floor(y / cell);
    let lx = x % cell, ly = y % cell, cw = cell, ch = cell;
    const k = hash(cx, cy, seed);
    if (k < 0.3) { ch = cell / 2; cy = cy * 2 + Math.floor(ly / ch); ly %= ch; }
    else if (k < 0.55) { cw = cell / 2; cx = cx * 2 + Math.floor(lx / cw) + 50; lx %= cw; }
    const id = hash(cx, cy, seed + 1);
    const edge = Math.min(lx, cw - 1 - lx, ly, ch - 1 - ly);
    const nn = vnoise(x / 6, y / 6, size / 6, seed) * 0.65 + hash(x, y, seed) * 0.35;
    const corner = (Math.min(lx, cw - 1 - lx) + Math.min(ly, ch - 1 - ly)) < 2;
    const joint = edge < 1 || corner;
    const crack = Math.abs(vnoise(x / 8, y / 8, size / 8, seed + 9) - 0.5) < 0.02 && id > 0.5;
    const moss = vnoise(x / 12, y / 12, n * 2, seed + 7) + (joint ? 0.15 : 0) > 1 - mossAmt;
    let v = 0.32 + id * 0.26 + (nn - 0.5) * 0.22 + (edge === 1 ? 0.12 : 0);
    let h = 0.65 + id * 0.3 + nn * 0.1;
    if (joint) { v = 0.07 + nn * 0.08; h = 0.15; } else if (crack) { v -= 0.22; h -= 0.35; }
    if (moss) return { v: 0.2 + nn * 0.6, h: h + 0.15, ramp: 1, r: 1 };
    const puddle = vnoise(x / 24, y / 24, size / 24, seed + 21);
    return { v: v - (puddle > 0.55 ? 0.08 : 0), h, r: joint ? 0.9 : puddle > 0.55 ? 1 - wet * 0.85 : 0.75 };
  };
}

export function plankPainter({ size = 96, pw = 12, seed = 4, vertical = false }) {
  return (x0, y0) => {
    const x = vertical ? y0 : x0, y = vertical ? x0 : y0;
    const row = Math.floor(y / pw), len = 48, off = Math.floor(hash(row, 1, seed) * 4) * 12;
    const xx = (x + off) % size, col = Math.floor(xx / len), lx = xx % len, ly = y % pw;
    const id = hash(row, col, seed);
    const grain = vnoise(x / 14, y / 1.6 + id * 20, 64, seed) * 0.7 + hash(Math.floor(x / 5), y, seed) * 0.3;
    const joint = ly === 0 || lx === 0;
    const nail = (lx === 3 || lx === len - 3) && (ly === 3 || ly === pw - 3);
    let v = 0.3 + id * 0.3 + (grain - 0.5) * 0.42 + (ly === 1 ? 0.14 : 0) - (ly === pw - 1 ? 0.1 : 0);
    let h = 0.7 + grain * 0.2;
    if (joint) { v = 0.05; h = 0.1; }
    if (nail) { v = 0.02; h = 0.95; }
    return { v, h, r: 0.62 + grain * 0.25 };
  };
}

// Tierra/hierba/arena: manchas orgánicas entre dos rampas
export function groundPainter({ size = 96, seed = 6, cover = 0.5, blades = true, ripple = 0 }) {
  return (x, y) => {
    const n1 = vnoise(x / 16, y / 16, size / 16, seed), n2 = vnoise(x / 5, y / 5, Math.round(size / 5), seed + 1), n3 = hash(x, y, seed);
    const m = n1 * 0.7 + n2 * 0.3;
    const over = m > 1 - cover;
    const blade = blades ? (hash(x, Math.floor(y / 3), seed + 4) > 0.6 ? 0.25 : 0) : 0;
    const rip = ripple ? Math.sin((y + n1 * 26) / size * Math.PI * 2 * ripple) * 0.5 + 0.5 : 0;
    if (over) return { v: 0.22 + n2 * 0.35 + blade + n3 * 0.12, h: 0.6 + blade + n3 * 0.2, ramp: 1, r: 1 };
    return { v: 0.3 + n2 * 0.28 + n3 * 0.14 + rip * 0.22, h: 0.4 + n2 * 0.2 + n3 * 0.1 + rip * 0.4, ramp: 0, r: 0.9 };
  };
}

// ---------- Texturas suaves (luz, humo) ----------
const soft = {};
export function glowTexture() {
  if (soft.glow) return soft.glow;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,.45)');
  r.addColorStop(0.6, 'rgba(255,255,255,.1)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  return soft.glow = new THREE.CanvasTexture(c);
}

export function shaftTexture() {
  if (soft.shaft) return soft.shaft;
  const w = 64, h = 128, d = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const side = Math.sin(x / (w - 1) * Math.PI), streak = 0.55 + 0.45 * vnoise(x / 5, 0, 64, 3);
    const a = Math.pow(side, 1.4) * streak * Math.pow(1 - y / h, 0.8) * Math.min(1, y / 10);
    d.set([255, 255, 255, a * 255], (y * w + x) * 4);
  }
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  c.getContext('2d').putImageData(new ImageData(d, w, h), 0, 0);
  return soft.shaft = new THREE.CanvasTexture(c);
}

export function mistTexture() {
  if (soft.mist) return soft.mist;
  const n = 128, d = new Uint8ClampedArray(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const v = vnoise(x / 32, y / 32, 4, 1) * 0.55 + vnoise(x / 16, y / 16, 8, 2) * 0.3 + vnoise(x / 8, y / 8, 16, 3) * 0.15;
    d.set([255, 255, 255, Math.max(0, v - 0.35) * 1.5 * Math.pow(Math.sin(y / (n - 1) * Math.PI), 1.2) * 255], (y * n + x) * 4);
  }
  const c = document.createElement('canvas'); c.width = c.height = n;
  c.getContext('2d').putImageData(new ImageData(d, n, n), 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping;
  return soft.mist = t;
}
