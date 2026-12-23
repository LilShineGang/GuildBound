// ============================================================
// HD-2D · biomas de las Eras 2-4: Bosque Hundido, Desierto de
// Cristal y Abismo Estelar. Todo procedural y por lotes: cada
// tramo son unas pocas mallas y los telones viven en el tramo 0.
// ============================================================
import * as THREE from '../vendor/three.module.min.js';
import { makePixelMaterial, pixelTexture, glowTexture, shaftTexture, brickPainter, flagPainter, rngFrom, hash, vnoise } from './textures.js';
import { Batch, flame, flameTime, CHUNK } from './kit.js';

const cache = {};
const once = (k, f) => cache[k] ??= f();
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const { clamp, lerp, smoothstep } = THREE.MathUtils;
const LOOP = CHUNK * 5, TAU = Math.PI * 2;
const col = (hex, k = 1) => new THREE.Color(hex).multiplyScalar(k);
const rgb = h => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const pick = (r, a) => a[Math.floor(r() * a.length)];

const R = { // rampas (oscuro → claro)
  bark: ['#0e0b0c', '#1c1614', '#2e241d', '#443528', '#5d4a36', '#7a6547', '#9a835e'],
  moss: ['#0a1812', '#12291a', '#1e4024', '#33592c', '#517639', '#7a9848', '#aebb62'],
  mud: ['#0c0f0d', '#171c17', '#262a20', '#383a2b', '#4d4c38', '#666149'],
  ruin: ['#14181b', '#262d2e', '#414a47', '#626b62', '#878e7c', '#adb198', '#d3d2b4'],
  leaf: ['#3a1d10', '#6b3a18', '#a3641f', '#cf9a35'],
  sand: ['#5a3a36', '#7d5644', '#a27854', '#c49a68', '#dcb880', '#eed29c', '#fbeac0'],
  stone: ['#3a2828', '#5e443a', '#85654e', '#a98866', '#c8a982', '#e2c8a0', '#f7e6c4'],
  strata: ['#4a2a34', '#6c3e40', '#925a4c', '#b47a5c', '#d09a74', '#e6bc92'],
  bone: ['#4a3630', '#7c6350', '#ab9072', '#d3bb95', '#f0dfba'],
  amber: ['#4a1606', '#8a300a', '#d06312', '#ff9d2e', '#ffd070', '#fff3c8'],
  aqua: ['#06303a', '#0a5a68', '#0f94a0', '#32d0cc', '#8ff2e4', '#e4fff8'],
  marble: ['#17152b', '#2f2c48', '#524e6a', '#7b768e', '#a49fb0', '#ccc8d2', '#f4f0f2'],
  rock: ['#0b0820', '#171236', '#261e52', '#3a2e70', '#54458c', '#7664a8'],
  gild: ['#2c1838', '#5b3050', '#96583f', '#cf9145', '#f4cd72', '#fff2b8'],
  runeC: ['#0a2a4a', '#0f5e8c', '#1c9fd0', '#55d8f4', '#c0f8ff'],
  runeM: ['#3a0a48', '#7a1a86', '#c238b8', '#f070d8', '#ffc8f4'],
};

// ---------- Geometría auxiliar ----------
// Cuadros por lotes con color, recorte de atlas y balanceo: vegetación, halos y haces
class Quads {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.s = []; this.i = []; }
  add(x, y, z, w, h, { cell = [0, 0, 1, 1], color = null, rx = 0, ry = 0, rz = 0, sway = [0, 0], y0 = 0, flip = false } = {}) {
    const m = new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(1, 1, 1));
    const b = this.p.length / 3; let [a, v0, d, v1] = cell; if (flip) [a, d] = [d, a];
    const e = color ?? { r: 1, g: 1, b: 1 };
    [[-w / 2, y0 * h, a, v0, 0], [w / 2, y0 * h, d, v0, 0], [w / 2, (y0 + 1) * h, d, v1, 1], [-w / 2, (y0 + 1) * h, a, v1, 1]].forEach(([px, py, u, v, k]) => {
      this.p.push(...V(px, py, 0).applyMatrix4(m)); this.n.push(0, 0.55, 0.83); this.u.push(u, v); this.c.push(e.r, e.g, e.b); this.s.push(sway[k]);
    });
    this.i.push(b, b + 1, b + 2, b, b + 2, b + 3); return this;
  }
  // Dos planos cruzados (plantas con volumen)
  cross(x, y, z, w, h, o = {}) { const r = o.ry ?? 0; return this.add(x, y, z, w, h, { ...o, ry: r + 0.45 }).add(x, y, z, w, h, { ...o, ry: r - 0.65, flip: !o.flip }); }
  mesh(mat, { cast = false, order = 0 } = {}) {
    const g = new THREE.BufferGeometry(), A = (k, a, n) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, n));
    A('position', this.p, 3); A('normal', this.n, 3); A('uv', this.u, 2); A('color', this.c, 3); A('sway', this.s, 1); g.setIndex(this.i);
    const m = new THREE.Mesh(g, mat); m.castShadow = cast; m.receiveShadow = cast; m.renderOrder = order; return m;
  }
}
const glowMat = () => once('glow', () => new THREE.MeshBasicMaterial({ map: glowTexture(), vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide }));
const shaftMat = () => once('shaft', () => new THREE.MeshBasicMaterial({ map: shaftTexture(), vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide }));

// Atlas de plantas pintado a mano alzada: dot(x, y, color, brillo)
function atlasMat(key, w, h, draw, glow = 2.2) {
  return once(key, () => {
    const mk = () => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
    const [ca, a] = mk(), [ce, e] = mk(); e.fillStyle = '#000'; e.fillRect(0, 0, w, h);
    draw((x, y, c, g = 0) => { x |= 0; y |= 0; a.fillStyle = c; a.fillRect(x, y, 1, 1); e.fillStyle = '#000'; e.fillRect(x, y, 1, 1); if (g) { e.globalAlpha = g; e.fillStyle = c; e.fillRect(x, y, 1, 1); e.globalAlpha = 1; } });
    const tex = c => { const t = pixelTexture(c); t.generateMipmaps = false; t.minFilter = THREE.NearestFilter; return t; };
    const m = new THREE.MeshStandardMaterial({ map: tex(ca), emissiveMap: tex(ce), emissive: 0xffffff, emissiveIntensity: glow, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.95, vertexColors: true });
    m.onBeforeCompile = s => { // brisa
      s.uniforms.wt = flameTime;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float sway; uniform float wt;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n float wph=position.x*1.3+position.z*2.; transformed.x+=sway*(sin(wt*1.3+wph)*.7+sin(wt*2.9+wph*2.)*.3); transformed.y+=abs(sway)*.15*sin(wt*1.7+wph);');
    };
    m.customProgramCacheKey = () => 'brisa';
    m.userData.cell = (x, y, cw, ch) => [x / w, 1 - (y + ch) / h, (x + cw) / w, 1 - y / h];
    return m;
  });
}

// Tubo irregular con radio variable: troncos, raíces, costillas, fustes
function tube(pts, rad, mat, { seg = 8, flute = 0, k = 3, seed = 0, cap = false } = {}) {
  const [uw, uh] = mat.userData.unit, n = pts.length, pos = [], uv = [], idx = [];
  const wrap = Math.max(1, Math.round(TAU * Math.max(...rad) * 0.8 / uw * 2) / 2 | 0 || 1); let len = 0;
  for (let i = 0; i < n; i++) {
    const T = pts[Math.min(n - 1, i + 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize();
    const A = Math.abs(T.z) > 0.9 ? V(1, 0, 0) : V(0, 0, 1), N = A.clone().addScaledVector(T, -A.dot(T)).normalize(), B = T.clone().cross(N);
    if (i) len += pts[i].distanceTo(pts[i - 1]);
    for (let j = 0; j <= seg; j++) {
      const a = j / seg * TAU, q = 1 + flute * (Math.sin(a * k + seed + i * 0.35) * 0.6 + Math.sin(a * (k + 2) + seed * 2 - i * 0.2) * 0.4);
      const p = pts[i].clone().addScaledVector(N, Math.cos(a) * rad[i] * q).addScaledVector(B, Math.sin(a) * rad[i] * q);
      pos.push(p.x, p.y, p.z); uv.push(j / seg * wrap, len / uh);
      if (i < n - 1 && j < seg) { const o = i * (seg + 1) + j, u = o + seg + 1; idx.push(o, o + 1, u + 1, o, u + 1, u); }
    }
  }
  if (cap) for (const E of [0, n - 1]) { const o = E * (seg + 1), c = pos.length / 3, p = pts[E]; for (let j = 0; j <= seg; j++) { pos.push(pos[(o + j) * 3], pos[(o + j) * 3 + 1], pos[(o + j) * 3 + 2]); uv.push(pos[(o + j) * 3] / uw, pos[(o + j) * 3 + 2] / uh); } pos.push(p.x, p.y, p.z); uv.push(p.x / uw, p.z / uh); for (let j = 0; j < seg; j++) E ? idx.push(c + j, c + j + 1, c + seg + 1) : idx.push(c + j + 1, c + j, c + seg + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const nn = g.attributes.normal; // cose la costura
  for (let i = 0; i < n; i++) { const a = i * (seg + 1), b = a + seg, v = V(0, 0, 0).fromBufferAttribute(nn, a).add(V(0, 0, 0).fromBufferAttribute(nn, b)).normalize(); nn.setXYZ(a, v.x, v.y, v.z); nn.setXYZ(b, v.x, v.y, v.z); }
  return g;
}
const ID = new THREE.Matrix4();
const at = (x, y, z, rx = 0, ry = 0, rz = 0, s = 1) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(s, s, s));

// Facetas planas con UV por proyección (densidad de texel constante)
function facet(geo, mat, seed = 0) {
  const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position, [uw, uh] = mat.userData.unit, uv = new Float32Array(p.count * 2), nr = new Float32Array(p.count * 3);
  const a = V(0, 0, 0), b = V(0, 0, 0), c = V(0, 0, 0), n = V(0, 0, 0);
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
    n.copy(b).sub(a).cross(c.clone().sub(a)).normalize(); const X = Math.abs(n.x), Y = Math.abs(n.y), Z = Math.abs(n.z);
    [a, b, c].forEach((v, k) => { nr.set([n.x, n.y, n.z], (i + k) * 3); uv.set(Y > X && Y > Z ? [v.x / uw + seed, v.z / uh] : X > Z ? [v.z / uw + seed, v.y / uh] : [v.x / uw + seed, v.y / uh], (i + k) * 2); });
  }
  g.setAttribute('normal', new THREE.BufferAttribute(nr, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g;
}
function rock(b, mat, x, y, z, sx, sy, sz, seed, { detail = 1, taper = 0, ry = seed } = {}) {
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const v = V(0, 0, 0).fromBufferAttribute(p, i), k = 0.78 + 0.4 * hash(Math.round(v.x * 50), Math.round(v.y * 50), Math.round(v.z * 50) + (seed * 97 | 0));
    const t = taper && v.y < 0 ? 1 - taper * Math.pow(-v.y, 1.2) : 1; if (taper && v.y > 0) v.y *= 0.12;
    p.setXYZ(i, v.x * k * sx * t, v.y * (taper ? 1 : k) * sy, v.z * k * sz * t);
  }
  return b.geo(mat, facet(g, mat, hash(seed * 13 | 0)), at(x, y, z, 0, ry, 0));
}
// Vuelca un lote en otro aplicando una transformación (ruinas inclinadas)
function merge(b, sub, m) {
  const nm = new THREE.Matrix3().getNormalMatrix(m), v = V(0, 0, 0);
  for (const [mat, s] of sub.groups) {
    const g = b._g(mat), o = g.pos.length / 3;
    for (let i = 0; i < s.pos.length; i += 3) { g.pos.push(...v.fromArray(s.pos, i).applyMatrix4(m)); g.nor.push(...v.fromArray(s.nor, i).applyMatrix3(nm).normalize()); }
    for (const q of s.uv) g.uv.push(q); for (const q of s.idx) g.idx.push(q + o);
  }
  return b;
}
// Malla de terreno y = f(x, z) con normales analíticas (sin costuras entre tramos)
function terrain(b, mat, i, f, zs, nx = 24) {
  const [uw, uh] = mat.userData.unit, pos = [], nor = [], uv = [], idx = [], X0 = i * CHUNK;
  zs.forEach((z, r) => { for (let c = 0; c <= nx; c++) {
    const x = (c / nx - 0.5) * CHUNK, e = 0.06, n = V(f(X0 + x - e, z) - f(X0 + x + e, z), 2 * e, f(X0 + x, z - e) - f(X0 + x, z + e)).normalize();
    pos.push(x, f(X0 + x, z), z); nor.push(n.x, n.y, n.z); uv.push(x / uw + 0.5, -z / uh);
    if (r < zs.length - 1 && c < nx) { const o = r * (nx + 1) + c, u = o + nx + 1; idx.push(o, o + 1, u + 1, o, u + 1, u); }
  } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  return b.geo(mat, g, ID);
}
const wave = (x, k, p = 0) => Math.sin(x / LOOP * TAU * k + p); // periódica en el bucle completo

// Telón pintado a baja resolución, periódico en x; paint(x, y) → [r, g, b] 0..255
function backdropMat(key, w, h, paint) {
  return once(key, () => {
    const c = document.createElement('canvas'); c.width = w; c.height = h; const d = new ImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const p = paint(x, y), o = (y * w + x) * 4, q = (((x & 1) * 2 + (y & 1) * 3) % 4 - 1.5) * 2.2; d.data[o] = p[0] + q; d.data[o + 1] = p[1] + q; d.data[o + 2] = p[2] + q; d.data[o + 3] = p[3] ?? 255; }
    c.getContext('2d').putImageData(d, 0, 0);
    const t = pixelTexture(c, true, true); t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.wrapT = THREE.ClampToEdgeWrapping;
    return new THREE.MeshBasicMaterial({ map: t, fog: false, depthWrite: false });
  });
}
// Decorado que no avanza con los tramos: contrarresta el desplazamiento del grupo
function pinned(g, sky, drift = 0.0012) {
  const s = new THREE.Group(); g.add(s); let last = null;
  s.userData.tick = () => { const x = g.position.x; if (last !== null && sky) { let d = last - x; if (d < -LOOP / 2) d += LOOP; sky.map.offset.x += d * drift; } last = x; s.position.x = -x; };
  return s;
}
const plane = (mat, w, h, x, y, z, order = -5) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(x, y, z); m.renderOrder = order; return m; };
const mix3 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
const grad = (stops, t) => { for (let i = 1; i < stops.length; i++) if (t <= stops[i][0]) return mix3(stops[i - 1][1], stops[i][1], clamp((t - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0]), 0, 1)); return stops.at(-1)[1]; };
const fbm = (x, y, p, s) => vnoise(x, y, p, s) * 0.5 + vnoise(x * 2, y * 2, p * 2, s + 1) * 0.27 + vnoise(x * 4, y * 4, p * 4, s + 2) * 0.15 + vnoise(x * 8, y * 8, p * 8, s + 3) * 0.08;

// Columna estriada con basa y, si está entera, capitel
function column(b, shaft, trim, x, y, z, r, h, { whole = false, seed = 0, sub = null } = {}) {
  const t = sub ?? b;
  t.box(trim, x, y, z, r * 2.9, 0.26, r * 2.9).box(trim, x, y + 0.26, z, r * 2.4, 0.16, r * 2.4);
  const n = 6, pts = [], rad = []; for (let i = 0; i <= n; i++) { pts.push(V(x, y + 0.4 + (h - 0.4) * i / n, z)); rad.push(r * (1.04 - 0.14 * i / n)); }
  t.geo(shaft, tube(pts, rad, shaft, { seg: 10, cap: true, seed }), ID);
  if (whole) t.box(trim, x, y + h, z, r * 2.3, 0.16, r * 2.3).box(trim, x, y + h + 0.16, z, r * 2.9, 0.3, r * 2.9);
  else for (let q = 0; q < 4; q++) t.box(trim, x + (hash(q, seed, 1) - 0.5) * r * 1.1, y + h - 0.08, z + (hash(q, seed, 2) - 0.5) * r * 1.1, r * 0.7, 0.1 + hash(q, seed, 3) * 0.34, r * 0.7, { ry: q, rz: 0.2 });
  return t;
}
// Arco de dovelas; `cut` rompe el arco por la derecha
function arch(b, mat, trim, x, y, z, w, h, d, cut = 1) {
  const r = w / 2 + 0.2, N = 11;
  for (const s of [-1, 1]) { const hh = s < 0 || cut >= 1 ? h : h * (0.35 + cut * 0.4); b.box(mat, x + s * r, y, z, 0.62, hh, d, { uo: s * 0.2 + 0.3 }).box(trim, x + s * r, y, z, 0.86, 0.3, d + 0.24); if (hh === h) b.box(trim, x + s * r, y + h - 0.12, z, 0.82, 0.2, d + 0.18); }
  for (let i = 0; i < N * (cut < 1 ? cut * 0.8 : 1); i++) { const a = Math.PI * (1 - (i + 0.5) / N), rr = r + 0.02; b.box(i === 5 ? trim : mat, x + Math.cos(a) * rr, y + h + 0.05 + Math.sin(a) * rr - 0.25, z, Math.PI * rr / N * 1.12, 0.6, d, { rz: a - Math.PI / 2, uo: i * 0.13 }); }
}
// Tortuosa: puntos entre a y b con comba y ruido
function bend(a, b, n, sag, rng, jit = 0.12) { const o = []; for (let i = 0; i <= n; i++) { const t = i / n, p = a.clone().lerp(b, t); p.y += Math.sin(t * Math.PI) * sag; if (i && i < n) p.add(V((rng() - 0.5) * jit, (rng() - 0.5) * jit, (rng() - 0.5) * jit)); o.push(p); } return o; }
const taper = (n, a, b, e = 1) => Array.from({ length: n + 1 }, (_, i) => lerp(a, b, Math.pow(i / n, e)));

// ============================================================
// ERA 2 · BOSQUE HUNDIDO
// ============================================================
const WATER = -0.22;

function woodAtlas() {
  return atlasMat('woodAtlas', 256, 160, dot => {
    const r = rngFrom(77), G = R.moss, T = ['#0b3b44', '#0f6a70', '#1fb0a4', '#5cf0cc', '#d4fff0'];
    const frond = (x0, y0, dx, dy, n, ramp, leaf) => { // hoja de helecho
      for (let i = 0; i <= n; i++) { const t = i / n, x = x0 + dx * t, y = y0 - dy * Math.sin(t * 1.9) ; dot(x, y, ramp[2]);
        const l = Math.round(leaf * Math.sin(Math.min(1, t * 1.1 + 0.12) * Math.PI) + 0.5); if (i % 2) for (let q = 1; q <= l; q++) { dot(x + q * 0.4 * Math.sign(dx || 1), y + q, ramp[Math.max(1, 3 - (q > 2))]); dot(x + q * 0.5 * Math.sign(dx || 1), y - q, ramp[Math.min(5, 4 + (q === l))]); } } };
    for (const [ox, w] of [[0, 48], [48, 48]]) for (let f = 0; f < 9; f++) { const s = f / 8 * 2 - 1; frond(ox + w / 2, 31, s * (w / 2 - 4) * (0.8 + r() * 0.2), 9 + (1 - Math.abs(s)) * 13 + r() * 5, 22, G, 3.4); }
    const blades = (ox, oy, w, h, n, ramp, tip) => { for (let b = 0; b < n; b++) { const x0 = ox + 4 + r() * (w - 8), lean = (r() - 0.5) * 9, hh = h * (0.45 + r() * 0.5), k = 1 + Math.floor(r() * 3); for (let i = 0; i < hh; i++) { const t = i / hh; dot(clamp(x0 + lean * t * t, ox, ox + w - 1), oy + h - 1 - i, ramp[clamp(k + Math.floor(t * 3), 0, 6)]); if (t < 0.5) dot(clamp(x0 + 1 + lean * t * t, ox, ox + w - 1), oy + h - 1 - i, ramp[k]); } if (tip && b % 3 === 0) for (let i = 0; i < 5; i++) dot(clamp(x0 + lean, ox, ox + w - 1), oy + h - hh - 2 + i, tip); } };
    blades(96, 0, 32, 20, 26, G); blades(128, 0, 32, 44, 20, G, '#8a5a2a');
    const shroom = (cx, base, h, cw, pal, g) => { // seta: pie, láminas y sombrero
      for (let y = 0; y < h; y++) { dot(cx - 1, base - y, pal[2], g * 0.25); dot(cx, base - y, pal[3], g * 0.35); if (cw > 5) dot(cx + 1, base - y, pal[1], g * 0.2); }
      const ch = Math.ceil(cw * 0.62); for (let y = 0; y < ch; y++) { const hw = Math.round(cw * Math.sqrt(1 - Math.pow(y / ch, 2.2))); for (let x = -hw; x <= hw; x++) { const lit = 0.75 - x / hw * 0.3 + y / ch * 0.45 - (y === 0 ? 0.55 : 0), sp = hash(cx + x >> 1, y >> 1, 5) > 0.8 && y > 1; dot(cx + x, base - h - y, sp ? pal[4] : pal[clamp(Math.round(lit * 3), 0, 3)], sp ? g : g * (0.35 + 0.4 * (1 - y / ch))); } }
      for (let x = -cw + 1; x < cw; x++) dot(cx + x, base - h + 1, x % 2 ? pal[4] : pal[2], g * 0.9); };
    shroom(16, 79, 17, 11, T, 1); shroom(27, 79, 6, 4, T, 1); shroom(6, 79, 5, 3, T, 1);          // 0,40 · 32×40
    shroom(41, 79, 9, 6, T, 1); shroom(52, 79, 14, 5, T, 1); shroom(60, 79, 5, 3, T, 1); shroom(35, 79, 4, 2, T, 1); // 32,40 · 32×40
    const B = ['#2c1010', '#5c2018', '#9c3c22', '#c86a38', '#f4d8a0']; shroom(74, 79, 6, 5, B, 0); shroom(84, 79, 9, 6, B, 0); shroom(91, 79, 3, 3, B, 0); // 64,56 · 32×24
    [[104, 74, 7], [116, 68, 9], [106, 60, 6], [119, 54, 5], [111, 48, 4]].forEach(([cx, cy, w], k) => { for (let y = 0; y < 5; y++) { const hw = Math.round(w * Math.sqrt(1 - Math.pow(y / 5, 2))); for (let x = -hw; x <= hw; x++) dot(cx + x, cy - y, y === 0 ? (x + k & 1 ? T[4] : T[3]) : T[clamp(1 + (y >> 1) + (x < 0 ? 1 : 0), 0, 3)], y ? 0.16 : 0.8); } for (let x = -w + 2; x < w - 1; x++) dot(cx + x, cy + 1, T[2], 0.4); }); // hongos de repisa 96,40 · 32×40
    for (let v = 0; v < 4; v++) { let x = 168 + v * 16; for (let y = 0; y < 96 - v * 9; y++) { const X = x + Math.sin(y / 9 + v * 2) * 2; dot(X, y, G[1 + (y & 1)]); if (hash(y, v, 8) > 0.42) { const s = hash(y, v, 9) > 0.5 ? 1 : -1, c = 2 + Math.floor(hash(y, v, 3) * 4); for (let q = 1; q < 4; q++) { dot(X + s * q, y + (q >> 1), G[c]); if (q < 3) dot(X + s * q, y + 1 + (q >> 1), G[c - 1]); } } } } // lianas 160+16v,0 · 16×96
    for (let q = 0; q < 620; q++) { const a = r() * TAU, d = Math.sqrt(r()), x = 48 + Math.cos(a) * d * 44, y = 114 + Math.sin(a) * d * 26 * (1 + 0.3 * Math.sin(x / 7)), up = clamp((118 - y) / 30 + 0.45 + r() * 0.35, 0, 1), c = G[clamp(Math.floor(up * 6), 0, 6)]; for (let j = 0; j < 3; j++) for (let i = 0; i < 4 - j; i++) dot(clamp(x + i + j, 1, 95), clamp(y + j, 82, 157), j === 2 ? G[clamp(Math.floor(up * 6) - 2, 0, 6)] : c); } // copa 0,80 · 96×80
    for (let y = 0; y < 16; y++) for (let x = 0; x < 24; x++) { const dx = (x - 12) / 11.5, dy = (y - 8) / 7.5, d = dx * dx + dy * dy; if (d < 1 && !(Math.abs(dy) < 0.3 * dx)) dot(96 + x, 80 + y, d > 0.8 ? G[5] : (x + y) % 5 === 0 ? G[4] : G[3]); } // nenúfar 96,80
    for (let q = 0; q < 6; q++) for (let p = 0; p < 6; p++) dot(132 + Math.cos(p / 6 * TAU) * (q / 2.4) , 92 - Math.sin(p / 6 * TAU) * (q / 2.4), q < 2 ? '#fff2b0' : '#f0b8d8', 0.35);
  }, 1.5);
}

function woodMats() {
  return once('wood', () => {
    const flags = flagPainter({ size: 288, cell: 24, seed: 12, mossAmt: 0.34, wet: 0.95 });
    return {
      bark: makePixelMaterial({ size: 96, ramps: [R.bark, R.moss], normal: 2.4, paint: (x, y) => { // corteza: surcos verticales trenzados
        const warp = vnoise(x / 16, y / 24, 4, 3) * 14 + Math.sin(y / 96 * TAU) * 3, f = Math.abs(((x + warp) / 8 % 1 + 1) % 1 - 0.5) * 2, n = vnoise(x / 4, y / 12, 24, 7), g = hash(x, y >> 1, 4);
        const moss = vnoise(x / 16, y / 16, 6, 21) * 0.7 + n * 0.3 > 0.6, cut = hash(((x + warp) / 8) | 0, y / 12 | 0, 9) > 0.7 && y % 12 < 2;
        if (moss) return { v: 0.18 + n * 0.5 + g * 0.18, h: 0.7 + n * 0.4, ramp: 1, r: 1 };
        return { v: cut ? 0.05 : 0.1 + f * 0.5 + (g - 0.5) * 0.18 + n * 0.14, h: cut ? 0.1 : f * 0.9 + g * 0.1, r: 0.9 };
      } }),
      ground: makePixelMaterial({ size: 288, ramps: [R.ruin, R.moss, R.mud, R.leaf], normal: 2, paint: (x, y) => {
        const z = (y > 200 ? y - 288 : y) / 24, big = vnoise(x / 36, y / 36, 8, 5) * 0.65 + vnoise(x / 12, y / 12, 24, 6) * 0.35, n = vnoise(x / 4, y / 4, 72, 2), g = hash(x, y, 3);
        const path = 1 - smoothstep(Math.abs(z - 0.3), 1.3, 3.0), s = flags(x, y);
        if (hash(x >> 1, y >> 1, 41) > 0.988) return { v: 0.3 + g * 0.7, h: 0.8, ramp: 3, r: 0.8 };
        if (big < 0.36 + path * 0.24 && s.ramp !== 1) return s;
        if (big < 0.42) return { v: 0.3 + n * 0.4, h: 0.3 + n * 0.2, ramp: 2, r: 0.16 + g * 0.1 };              // barro encharcado
        const blade = hash(x, y / 3 | 0, 44) > 0.62 ? 0.2 : 0;
        return { v: 0.04 + n * 0.34 + blade + big * 0.2 + g * 0.08, h: 0.55 + blade + n * 0.4, ramp: 1, r: 1 };
      } }),
      ruin: makePixelMaterial({ size: 96, ramps: [R.ruin, R.moss], paint: brickPainter({ bw: 32, bh: 16, seed: 31, mossAmt: 0.36, wear: 0.6 }), normal: 1.9 }),
      carve: makePixelMaterial({ size: 48, ramps: [R.ruin, R.moss], normal: 1.8, paint: (x, y) => { const n = vnoise(x / 6, y / 6, 8, 3), g = hash(x, y, 6), m = vnoise(x / 12, y / 12, 4, 9) + n * 0.3 > 0.78, cr = Math.abs(vnoise(x / 8, y / 8, 6, 4) - 0.5) < 0.03; return m ? { v: 0.25 + n * 0.5, h: 0.9, ramp: 1, r: 1 } : { v: cr ? 0.1 : 0.4 + n * 0.28 + (g - 0.5) * 0.12, h: cr ? 0.2 : 0.6 + n * 0.3, r: 0.8 }; } }),
      idol: makePixelMaterial({ size: 48, ramps: [R.ruin, R.moss], normal: 1.6, paint: (x, y) => { const n = vnoise(x / 6, y / 6, 8, 13), g = hash(x, y, 16), m = vnoise(x / 12, y / 12, 4, 19) > 0.8, cr = Math.abs(vnoise(x / 12, y / 12, 4, 14) - 0.5) < 0.014; return m ? { v: 0.3 + n * 0.5, h: 0.9, ramp: 1, r: 1 } : { v: cr ? 0.2 : 0.56 + n * 0.2 + (g - 0.5) * 0.1, h: cr ? 0.2 : 0.6 + n * 0.3, r: 0.8 }; } }),
      dark: Object.assign(new THREE.MeshBasicMaterial({ color: 0x040a0a }), { userData: { unit: [1, 1], noCast: true } }),
      glow: makePixelMaterial({ size: 24, ramps: [['#0c4a50', '#1fb0a4', '#5cf0cc', '#d4fff0']], emissive: 1.3, paint: (x, y) => ({ v: 0.3 + hash(x, y, 1) * 0.4, h: 0.5, e: 1 }) }),
      water: new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: flameTime },
        vertexShader: 'varying vec3 w; varying float d; void main(){ vec4 q=modelMatrix*vec4(position,1.); w=vec3(position.x+uv.x,q.y,q.z); vec4 m=viewMatrix*q; d=-m.z; gl_Position=projectionMatrix*m; }',
        fragmentShader: `varying vec3 w; varying float d; uniform float t;
          float h(vec2 p){ p.x=mod(p.x,120.); return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5); }
          float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
          void main(){ vec2 p=floor(w.xz*vec2(16.,10.))/vec2(16.,10.); float T=floor(t*8.)/8.;
            float r=n(vec2(p.x*2.,p.y*7.+T*.7))*.6+n(vec2(p.x*4.,p.y*11.-T*.9))*.4;
            float line=smoothstep(.66,.72,r), far=smoothstep(-4.,-17.,w.z);
            vec3 c=mix(vec3(.008,.05,.055),vec3(.05,.13,.085),far)+line*mix(vec3(.03,.13,.12),vec3(.24,.27,.13),far);
            float g=step(.988,h(floor(w.xz*vec2(16.,10.))+floor(t*2.5)))*far; c+=g*vec3(1.4,1.3,.6);
            gl_FragColor=vec4(c,mix(.42,.34,far)+line*.22); }` }),
    };
  });
}

// Telón: claro dorado entre troncos lejanos, reflejado bajo la línea del agua
const woodSky = () => backdropMat('woodSky', 720, 300, (x, y0) => {
  const H = 168, y = y0 <= H ? y0 : H - (y0 - H) * 1.15, up = clamp(1 - y / H, 0, 1), dx = Math.min(...[90, 270, 450, 630].map(c => Math.min(Math.abs(x - c), 720 - Math.abs(x - c)))) / 90;
  const n = fbm(x / 60, y / 60, 12, 4), light = Math.exp(-dx * dx * 1.5) * (0.4 + 0.6 * Math.sin(clamp(up * 1.25, 0, 1) * Math.PI)) + n * 0.25;
  let c = grad([[0, [20, 46, 48]], [0.3, [52, 88, 76]], [0.6, [138, 154, 98]], [0.9, [232, 214, 134]], [1.2, [255, 244, 196]]], light);
  for (const [L, sp, wd, k, tint] of [[0, 30, 5, 0.42, [118, 140, 98]], [1, 45, 9, 0.62, [58, 88, 72]], [2, 72, 13, 0.85, [22, 46, 44]]]) { // tres capas de troncos
    const id = Math.floor((x + L * 11) / sp), fx = (x + L * 11) % sp - sp / 2 + (hash(id, L, 2) - 0.5) * sp * 0.5 + Math.sin(y / 23 + id) * 2, wdt = wd * (0.5 + hash(id, L, 3)) * (0.5 + 0.35 * Math.pow(1 - up, 4) + 0.12 * Math.pow(up, 3));
    if (hash(id, L, 7) > 0.18 && Math.abs(fx) < wdt) c = mix3(c, tint, k + 0.1);
  }
  const leaf = vnoise(x / 7, y / 6, 103, 5) * 0.6 + hash(x >> 1, y >> 1, 6) * 0.4; if (leaf > 0.62 + light * 0.12 - up * 0.1) c = mix3(c, [74, 104, 66], 0.38); // follaje suelto
  c = mix3(c, [120, 146, 118], 0.4 * Math.pow(1 - up, 3)); // bruma sobre el agua
  const can = vnoise(x / 15, y / 12, 48, 8) * 0.6 + vnoise(x / 5, y / 5, 144, 9) * 0.4; if (up > 0.86 - can * 0.42) c = mix3(c, [12, 40, 28], 0.8);
  if (up < 0.05 + vnoise(x / 6, 3, 120, 2) * 0.09) c = mix3(c, [16, 46, 36], 0.75);
  return y0 > H ? mix3(c, [8, 34, 34], 0.4) : c;
});

function tree(b, M, x, z, r, h, rng, { roots = 6, branches = 2, y0 = WATER } = {}) {
  const n = 9, pts = [], rad = [], ph = rng() * 6, amp = r * 0.45, lean = (rng() - 0.5) * 0.9;
  for (let i = 0; i <= n; i++) { const t = i / n, y = y0 + (h - y0) * Math.pow(t, 1.25); pts.push(V(x + Math.sin(t * 4 + ph) * amp * t + lean * t, y, z + Math.cos(t * 3 + ph) * amp * 0.5 * t)); rad.push(r * (0.72 + 0.75 * Math.exp(-t * 7) + 0.2 * t * t) * (0.95 + 0.12 * Math.sin(i * 2.1 + ph))); }
  b.geo(M.bark, tube(pts, rad, M.bark, { seg: 12, flute: 0.2, k: 4, seed: ph }), ID);
  for (let q = 0; q < roots; q++) { // contrafuertes
    const a = q / roots * TAU + rng() * 0.6, L = r * (1.7 + rng() * 1.1), s = V(x + Math.cos(a) * r * 0.55, y0 + 0.75 + rng() * r * 0.6, z + Math.sin(a) * r * 0.5), e = V(x + Math.cos(a) * L, y0 - 0.1, Math.min(z + Math.sin(a) * L * 0.8, -2.3));
    b.geo(M.bark, tube(bend(s, e, 5, 0.12 + rng() * 0.2, rng, 0.16), taper(5, r * 0.36, 0.06, 0.8), M.bark, { seg: 6, flute: 0.12, seed: q }), ID);
  }
  for (let q = 0; q < branches; q++) { const s = q % 2 ? 1 : -1, i = 5 + (q >> 1) + (rng() * 2 | 0), p = pts[i], e = p.clone().add(V(s * (1.6 + rng() * 1.6), 0.9 + rng(), 0.3 + rng() * 0.5)); b.geo(M.bark, tube(bend(p, e, 5, -0.3, rng, 0.25), taper(5, r * 0.4, 0.07), M.bark, { seg: 7, flute: 0.14, seed: q }), ID); }
  return pts;
}
// Cabeza colosal medio hundida
function idol(b, M) {
  const I = M.idol;
  b.box(I, 0, -0.3, -0.1, 1.5, 2.1, 1.2).box(M.ruin, 0, 1.62, -0.05, 1.95, 0.3, 1.5).box(M.ruin, 0, 1.92, -0.1, 1.5, 0.34, 1.2).box(I, 0, 2.26, -0.1, 0.9, 0.3, 0.8);
  b.box(I, 0, 1.34, 0.62, 1.42, 0.22, 0.4, { rx: 0.12 }).box(I, 0, 0.52, 0.72, 0.34, 0.9, 0.5, { rx: -0.14 }).box(I, 0, 0.3, 0.66, 0.6, 0.22, 0.36);
  b.box(I, 0, 0.02, 0.6, 0.9, 0.13, 0.32).box(M.dark, 0, -0.09, 0.52, 0.8, 0.12, 0.1).box(I, 0, -0.26, 0.58, 0.74, 0.17, 0.3);
  for (const s of [-1, 1]) b.box(M.dark, s * 0.42, 0.98, 0.49, 0.5, 0.36, 0.06).box(M.glow, s * 0.42, 1.06, 0.53, 0.2, 0.14, 0.05).box(I, s * 0.5, 0.52, 0.56, 0.46, 0.4, 0.24).box(I, s * 0.88, 0.3, -0.05, 0.3, 1.15, 0.6).box(M.ruin, s * 0.98, 0.1, 0.1, 0.34, 0.3, 0.34);
}

const woodH = (x, z) => { if (z > -2.2) return z > 3 ? Math.min(z - 3, 3) * 0.05 * (1 + wave(x, 17)) : 0; const t = smoothstep(-z, 2.2, 4.5); return -t * 0.85 + (1 - Math.abs(t * 2 - 1)) * (0.2 * wave(x, 13, 1) + 0.13 * wave(x, 31, 2)) - 0.02; };

function woodChunk(i) {
  const M = woodMats(), A = woodAtlas(), rng = rngFrom(i * 613 + 7), C = A.userData.cell;
  const b = new Batch(), far = new Batch(), pl = new Quads(), gl = new Quads(), sh = new Quads(), g = new THREE.Group(), torches = [];
  terrain(b, M.ground, i, woodH, [10, 5.6, 3.6, 2, 0, -2.2, -2.5, -2.8, -3.1, -3.4, -3.7, -4, -4.3, -4.7], 30);
  const fern = (x, y, z, s) => pl.cross(x, y, z, 2 * s, 1.33 * s, { cell: C(rng() < 0.5 ? 0 : 48, 0, 48, 32), sway: [0, 0.06 * s], ry: rng() - 0.5 });
  const grass = (x, y, z, s) => pl.cross(x, y, z, 1.33 * s, 0.83 * s, { cell: C(96, 0, 32, 20), sway: [0, 0.05 * s], ry: rng() });
  const reeds = (x, y, z, s) => pl.cross(x, y, z, 1.33 * s, 1.83 * s, { cell: C(128, 0, 32, 44), sway: [0, 0.08 * s], ry: rng() });
  const shroom = (x, y, z, s, lit = false) => { const k = rng() < 0.6 ? 0 : 32; pl.add(x, y - 0.03, z, 1.33 * s, 1.67 * s, { cell: C(k, 40, 32, 40), flip: rng() < 0.5, sway: [0, 0.01] }); gl.add(x, y + 0.75 * s, z + 0.12, 4.2 * s, 3.6 * s, { y0: -0.5, color: col(0x38dcc0, 0.17) }); gl.add(x, y + 0.04, z + 0.3, 4 * s, 1.8 * s, { y0: -0.5, rx: -Math.PI / 2, color: col(0x38dcc0, 0.2) }); if (lit) torches.push({ pos: V(x, y + 1.0 * s, z + 0.7), seed: rng() * 9 }); };
  const shelf = (x, y, z, s) => { pl.add(x, y, z, 1.33 * s, 1.67 * s, { cell: C(96, 40, 32, 40) }); gl.add(x, y + 0.8 * s, z + 0.1, 3 * s, 3 * s, { y0: -0.5, color: col(0x2fe8c0, 0.12) }); };
  const vine = (x, z, len, k = rng() * 4 | 0) => pl.add(x, 6.6, z, 0.67, len, { y0: -1, cell: C(160 + k * 16, 0, 16, 96 - k * 9), sway: [0.14, 0], flip: rng() < 0.5 });

  // Dos escenas principales por tramo
  const plan = [['tree', 'arch'], ['pillars', 'tree'], ['tree', 'idol'], ['log', 'tree'], ['tree', 'gate']][i];
  plan.forEach((kind, k) => {
    const x = k ? 3.1 : -3.1;
    if (kind === 'tree') {
      const z = -4.7 - rng() * 0.5, r = 0.95 + rng() * 0.35; const pts = tree(far, M, x, z, r, 8.4, rng, { roots: 8, branches: 3 });
      [[4, 0.42, 0.72], [6, -0.4, 0.55]].forEach(([q, o, s]) => shelf(pts[q].x + r * o, pts[q].y - 0.5, pts[q].z + r * 0.9, s)); // hongos de repisa sobre el fuste
      for (let q = 0; q < 3; q++) vine(x + (rng() - 0.5) * 3.4, z + 1 + rng() * 0.4, 2.2 + rng() * 2);
      shroom(x + 1.5, 0, -2.75, 0.62, true); shroom(x - 1.4, 0, -2.6, 0.42);
    } else if (kind === 'arch' || kind === 'gate') {
      const s = new Batch(); arch(s, M.ruin, M.carve, 0, 0, 0, 2.5, 2.4, 0.8, kind === 'gate' ? 0.62 : 1); merge(far, s, at(x, WATER - 0.1, -5.1, 0, kind === 'gate' ? 0.25 : -0.16, kind === 'gate' ? 0.05 : -0.04));
      for (let q = 0; q < 5; q++) far.box(M.ruin, x - 0.7 + q * 0.36 + rng() * 0.2, WATER, -3.9 - rng() * 0.9, 0.5, 0.18 + rng() * 0.36, 0.45, { ry: rng() * 3, rz: 0.15 });
      for (let q = 0; q < 4; q++) vine(x - 1.5 + q + rng() * 0.4, -4.55, 2.4 + rng() * 1.6);
      shroom(x + (kind === 'gate' ? 0.4 : -0.1), 0.1, -3.4, 0.78, true); fern(x + 1.9, 0, -2.9, 0.8);
    } else if (kind === 'idol') {
      const s = new Batch(); idol(s, M); merge(far, s, at(x, WATER - 0.05, -4.5, -0.1, -0.2, 0.12, 1.28)); gl.add(x - 0.1, 0.95, -3.6, 3, 2, { y0: -0.5, color: col(0x2fe8c0, 0.1) });
      shroom(x - 1.9, 0, -2.75, 0.66, true); for (let q = 0; q < 3; q++) vine(x - 1 + q, -4.3, 2.6 + rng()); reeds(x + 1.8, WATER, -3.9, 0.9);
    } else if (kind === 'pillars') {
      [[-1.5, -4.6, 3.3, 0.05], [0, -5.5, 5.4, 0.02], [1.4, -4.4, 1.5, -0.12]].forEach(([dx, z, h, rz], q) => { const s = new Batch(); column(s, M.carve, M.ruin, 0, 0, 0, 0.42, h, { seed: q, whole: q === 1 }); merge(far, s, at(x + dx, WATER - 0.1, z, 0, 0.3 * q, rz)); });
      merge(far, column(new Batch(), M.carve, M.ruin, 0, 0, 0, 0.36, 2.6, { seed: 5 }), at(x + 0.9, 0.12, -3.3, 0, 0.35, 1.5)); shroom(x - 0.5, 0, -2.85, 0.74, true); fern(x + 1.7, 0, -2.7, 0.7); vine(x - 0.4, -4.7, 3); vine(x + 0.5, -4.8, 2.1);
    } else { // tronco caído cubierto de setas
      far.geo(M.bark, tube(bend(V(x - 2.6, 0.5, -4.4), V(x + 2.4, 0.15, -3.5), 7, 0.25, rng, 0.14), taper(7, 0.72, 0.48), M.bark, { seg: 11, flute: 0.16, k: 5, seed: 2, cap: true }), ID);
      far.geo(M.bark, tube(bend(V(x - 1, 0.8, -4), V(x - 1.5, 2.3, -4.2), 4, 0.1, rng, 0.2), taper(4, 0.2, 0.05), M.bark, { seg: 6 }), ID);
      shroom(x - 1.3, 1.05, -3.75, 0.5); shroom(x + 0.2, 0.98, -3.45, 0.72, true); shroom(x + 1.2, 0.7, -3.2, 0.4); fern(x + 2.4, 0, -2.9, 0.75);
      tree(far, M, x + 0.4, -8.2, 0.7, 9, rng, { roots: 5 });
    }
  });
  // Troncos intermedios y lejanos hundidos en el agua
  for (let q = 0; q < 5; q++) tree(far, M, -5 + q * 2.5 + rng() * 1.3, [-8.5, -12.5, -10, -14.5, -11.5][q] - rng(), 0.4 + rng() * 0.45, 10.5, rng, { roots: 4, branches: 2 });
  // Copas colgantes
  for (let q = 0; q < 7; q++) { const z = -5.6 - (q % 3) * 2.4, s = 1 + rng() * 0.6; pl.add(-6 + q * 1.9 + rng(), 5.2 + (q % 3) * 0.35 + rng() * 0.8, z, 4 * s, 2.6 * s, { y0: -0.5, cell: C(0, 80, 96, 80), flip: rng() < 0.5, sway: [0.09, 0.02], color: col(0xffffff, 0.8) }); }
  // Orilla
  for (let q = 0; q < 8; q++) { const x = -5.6 + q * 1.5 + rng() * 0.6, z = -2.45 - rng() * 0.7, k = rng(); k < 0.34 ? fern(x, woodH(i * CHUNK + x, z), z, 0.5 + rng() * 0.3) : k < 0.75 ? grass(x, woodH(i * CHUNK + x, z), z, 0.6 + rng() * 0.4) : rock(b, M.carve, x, -0.05, z - 0.2, 0.42, 0.34, 0.36, i * 9 + q); }
  for (let q = 0; q < 3; q++) reeds(-5 + rng() * 10, WATER - 0.05, -4.3 - rng() * 1.6, 0.6 + rng() * 0.4);
  for (let q = 0; q < 7; q++) pl.add(-5.5 + rng() * 11, WATER + 0.02, -4.5 - rng() * 3, 0.9, 0.62, { y0: -0.5, rx: -Math.PI / 2, cell: C(96, 80, 24, 16), ry: 0, sway: [0.02, 0.02] });
  for (let q = 0; q < 6; q++) pl.add(-5.7 + rng() * 11.4, 0, rng() < 0.5 ? -1.7 - rng() * 0.5 : 2 + rng() * 1.3, 0.8, 0.5, { cell: C(96, 0, 32, 20), sway: [0, 0.03] });
  for (let q = 0; q < 2; q++) pl.add(-5 + rng() * 10, 0, -2.2, 0.9, 0.68, { cell: C(64, 56, 32, 24) });
  // Primer plano
  for (let q = 0; q < 3; q++) fern(-4.6 + q * 4 + rng() * 1.6, 0, 5 + rng() * 0.3, 0.7 + rng() * 0.18); if (i % 2) shroom(1.5 + rng() * 2, 0, 5.1, 0.45);
  // Rayos de sol verdidorados
  for (let q = 0; q < 5; q++) { const z = [-2.7, -6.5, -4, -9, -6][q]; sh.add(-4.8 + q * 2.4 + rng(), 3.1, z, 0.9 + rng() * 1.6, 9.6, { y0: -0.5, rz: -0.42 - rng() * 0.05, color: col(0xffe08a, 0.24 + (q % 2) * 0.16) }); }
  for (let q = 0; q < 2; q++) gl.add(-3 + q * 6, WATER + 0.7, -13, 13, 4, { y0: -0.5, color: col(0xa8c060, 0.16) });

  const back = far.build(); g.add(b.build(), back);
  const mir = new THREE.Group(); back.children.forEach(m => mir.add(new THREE.Mesh(m.geometry, m.material))); mir.scale.y = -1; mir.position.y = 2 * WATER; g.add(mir); // reflejo real en el agua
  const wg = new THREE.PlaneGeometry(CHUNK, 17); wg.rotateX(-Math.PI / 2); wg.translate(0, WATER, -11.9); wg.attributes.uv.array.fill(i * CHUNK + 30);
  const wm = new THREE.Mesh(wg, M.water); wm.renderOrder = 1; g.add(wm);
  g.add(pl.mesh(A, { cast: true }), sh.mesh(shaftMat(), { order: 3 }), gl.mesh(glowMat(), { order: 3 }));
  if (i) return { group: g, torches };
  const pin = pinned(g, woodSky(), 0.006); pin.add(plane(woodSky(), 66, 27.5, 0, 1.5, -20.5));
  return { group: g, torches, tick: pin.userData.tick };
}

// ============================================================
// ERA 3 · DESIERTO DE CRISTAL
// ============================================================
function crystalMat(key, ramp, emissive) {
  const m = makePixelMaterial({ w: 32, h: 64, ramps: [ramp], emissive, normal: 0.8, rough: 0.18, paint: (x, y) => { // vetas internas y aristas claras
    const t = 1 - y / 63, vein = Math.abs(vnoise(x / 6 + y / 14, y / 9, 32, 3) - 0.5) < 0.045, n = vnoise(x / 8, y / 11, 4, 5), ed = x < 1 || x > 30, fl = hash(x >> 1, y >> 1, 7) > 0.965;
    const v = 0.14 + t * 0.42 + n * 0.3 + (vein ? 0.24 : 0) + (ed ? 0.22 : 0) + (fl ? 0.4 : 0); return { v, h: n, e: 0.25 + t * 0.4 + (vein || fl ? 0.35 : 0), r: 0.12 + n * 0.2 };
  } });
  m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', // borde translúcido
    'float fr=pow(1.-abs(dot(normalize(vNormal),normalize(vViewPosition))),2.2); outgoingLight+=diffuseColor.rgb*fr*1.5;\n#include <opaque_fragment>'); };
  m.customProgramCacheKey = () => 'cristal'; return m;
}
function shard(b, mat, x, y, z, r, h, rx, ry, rz, seed) { // prisma hexagonal con punta biselada
  const pos = [], uv = [], ring = (R0, Y, q) => { const a = (q % 6) / 6 * TAU, k = 0.85 + hash(q % 6, seed) * 0.3; return [Math.cos(a) * R0 * k, Y, Math.sin(a) * R0 * k]; }, tip = [r * 0.25 * (hash(seed, 3) - 0.5), h, 0];
  const push = (p, u) => { pos.push(...p); uv.push(u, 1 - (h - p[1]) / 2.667); };
  for (let q = 0; q < 6; q++) { const a = ring(r * 0.72, 0, q), c = ring(r * 0.72, 0, q + 1), d = ring(r, h * 0.7, q), e = ring(r, h * (0.7 + (hash(q, seed, 2) - 0.5) * 0), q + 1); push(c, 1); push(a, 0); push(d, 0); push(c, 1); push(d, 0); push(e, 1); push(e, 1); push(d, 0); push(tip, 0.5); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); return b.geo(mat, g, at(x, y, z, rx, ry, rz));
}
function cluster(b, mat, x, y, z, s, rng, n = 7) {
  shard(b, mat, x, y - 0.3, z, 0.42 * s, 3.1 * s, 0.05, rng(), (rng() - 0.5) * 0.25, rng() * 99 | 0);
  for (let q = 0; q < n; q++) { const a = q / n * TAU + rng() * 0.5, d = (0.35 + rng() * 0.45) * s, k = 0.3 + rng() * 0.5; shard(b, mat, x + Math.cos(a) * d, y - 0.25, z + Math.sin(a) * d * 0.7, 0.24 * s * (0.6 + k), 3 * s * k, Math.sin(a) * 0.5, 0, -Math.cos(a) * (0.35 + rng() * 0.4), rng() * 99 | 0); }
}
function sandAtlas() {
  return atlasMat('sandAtlas', 96, 32, dot => {
    const r = rngFrom(5), D = ['#4a2a1a', '#7a4c26', '#a87a3a', '#d4aa5a', '#f0d48a'];
    for (let q = 0; q < 24; q++) { const l = (r() - 0.5) * 24, h = 9 + r() * 15; for (let i = 0; i < h; i++) dot(16 + (q % 6 - 3) + l * Math.pow(i / h, 1.7), 31 - i, D[clamp(1 + (i / h * 4 | 0), 0, 4)]); }
    const br = (x, y, a, l, d) => { for (let i = 0; i < l; i++) { x += Math.cos(a); y -= Math.sin(a); dot(clamp(x, 33, 94), clamp(y, 0, 31), D[d > 1 ? 1 : 0]); if (d > 0) dot(clamp(x + 1, 33, 94), clamp(y, 0, 31), D[1]); a += (r() - 0.5) * 0.35; } if (d < 3) for (let q = 0; q < 3; q++) br(x, y, a + (r() - 0.5) * 2, l * 0.68, d + 1); }; for (let q = 0; q < 4; q++) br(62, 31, 0.6 + q * 0.62, 11, 0);
  });
}
const SUN = [9.5, 2.6];
function sandMats() {
  return once('sand', () => {
    const slab = flagPainter({ size: 288, cell: 36, seed: 22, mossAmt: 0, wet: 0 });
    const sandP = (x, y, W) => { const n = vnoise(x / 24, y / 24, W / 24, 5), f = vnoise(x / 5, y / 5, Math.round(W / 5), 6), g = hash(x, y, 2), rp = Math.pow(Math.sin((y + n * 9 + f * 3 + Math.sin(x / W * TAU * 6) * 1.6) / W * TAU * Math.round(W / 7)) * 0.5 + 0.5, 1.5) * (0.35 + 0.65 * vnoise(x / 18, y / 18, W / 18, 9)); return { v: 0.44 + rp * 0.2 + n * 0.12 + (g - 0.5) * 0.12, h: rp * 0.55 + g * 0.08 + f * 0.1, r: 0.92 }; };
    return {
      ground: makePixelMaterial({ size: 288, ramps: [R.sand, R.stone], normal: 1.5, paint: (x, y) => { // calzada enterrada a medias
        const z = (y > 200 ? y - 288 : y) / 24, m = vnoise(x / 36, y / 36, 8, 15) * 0.6 + vnoise(x / 12, y / 12, 24, 16) * 0.4, s = slab(x, y), road = 1 - smoothstep(Math.abs(z - 0.2), 1.2, 2.7);
        if (m < road * 0.6) return { v: s.h < 0.3 ? 0.14 + hash(x, y, 4) * 0.12 : s.v * 1.05 + 0.08 + (m > road * 0.6 - 0.02 ? 0.16 : 0), h: s.h, ramp: 1, r: 0.75 };
        return sandP(x, y, 288);
      } }),
      dune: makePixelMaterial({ size: 144, ramps: [R.sand], normal: 1.3, paint: (x, y) => sandP(x, y, 144) }),
      stone: makePixelMaterial({ size: 96, ramps: [R.stone, R.sand], normal: 1.9, paint: brickPainter({ bw: 32, bh: 16, seed: 51, mossAmt: 0.18, wear: 0.7 }) }),
      flute: makePixelMaterial({ size: 48, ramps: [R.stone, R.aqua], normal: 1.8, paint: (x, y) => { const f = Math.sin(x / 48 * TAU * 6) * 0.5 + 0.5, g = hash(x, y, 3), n = vnoise(x / 8, y / 8, 6, 3), drum = y % 24 === 0, ero = n > 0.72; return { v: drum ? 0.08 : 0.24 + f * 0.36 + n * 0.16 + (g - 0.5) * 0.12, h: drum ? 0 : ero ? 0.3 : f * 0.8, r: 0.9 }; } }),
      glyph: makePixelMaterial({ size: 48, ramps: [R.stone, R.aqua], normal: 2, emissive: 1.3, paint: (x, y) => { // friso con glifos inventados
        const cx = x / 12 | 0, cy = y / 16 | 0, lx = x % 12, ly = y % 16, k = hash(cx, cy, 8) * 4 | 0, on = ly > 2 && ly < 13 && lx > 1 && lx < 10 && [Math.abs(lx - 5.5) < 1 || (ly === 5 && lx > 2 && lx < 9), Math.abs(Math.hypot(lx - 5.5, ly - 7.5) - 3.5) < 0.7, (lx + ly) % 5 === 0 && ly > 4, Math.abs(Math.abs(lx - 5.5) - (ly - 4) * 0.5) < 0.6][k], edge = ly < 1, n = vnoise(x / 6, y / 6, 8, 2), g = hash(x, y, 5);
        return on ? { v: 0.45 + g * 0.2, h: 0.2, ramp: 1, e: 0.75 } : { v: edge ? 0.12 : 0.42 + n * 0.25 + (g - 0.5) * 0.12, h: edge ? 0 : 0.8, e: 0 }; } }),
      strata: makePixelMaterial({ size: 96, ramps: [R.strata], normal: 2, paint: (x, y) => { const w = y + vnoise(x / 16, y / 16, 6, 3) * 7, l = hash(w / 7 | 0, 0, 4), g = hash(x, y, 1), n = vnoise(x / 5, y / 14, 19, 8); return { v: 0.18 + l * 0.42 + n * 0.28 + (g - 0.5) * 0.1, h: l * 0.8 + n * 0.4 }; } }),
      bone: makePixelMaterial({ size: 24, ramps: [R.bone], paint: (x, y) => ({ v: 0.42 + hash(x, y, 2) * 0.24 + vnoise(x / 4, y / 6, 6, 2) * 0.3, h: hash(x, y, 2) * 0.4 }) }),
      amber: crystalMat('amber', R.amber, 0.62), aqua: crystalMat('aqua', R.aqua, 0.6),
    };
  });
}
const sandSky = () => backdropMat('sandSky', 720, 300, (x, y) => {
  const HZ = 176, up = clamp(1 - y / HZ, 0, 1), n = fbm(x / 80, y / 14, 9, 14);
  let c = grad([[0, [255, 206, 124]], [0.16, [252, 164, 92]], [0.34, [226, 112, 88]], [0.55, [150, 74, 104]], [0.8, [74, 52, 104]], [1, [38, 36, 84]]], clamp(up * 1.55, 0, 1));
  const cl = smoothstep(n, 0.52, 0.6); if (up > 0.08) c = mix3(c, mix3([255, 214, 140], [236, 112, 104], clamp(up * 2.2, 0, 1)), cl * 0.75 * (vnoise(x / 40, y / 5, 18, 3) * 0.6 + 0.4)); // nubes en jirones
  if (up > 0.42 && hash(x, y, 77) > 0.9975) c = [255, 236, 214];
  const mesa = (sp, s, base, hgt) => { const q = x / sp, id = Math.floor(q), f = q - id, a = hash(id, s, 1), wd = 0.22 + a * 0.2, d = Math.abs(f - 0.5); return d < wd + 0.05 ? base + hgt * (0.4 + a * 0.6) * (1 - smoothstep(d, wd, wd + 0.05)) + (hash(x >> 2, s, 5)) * 1.6 : base; };
  const yy = HZ - y, m1 = mesa(90, 1, 5, 34), m2 = mesa(60, 2, 2, 19);
  if (yy < m1) c = mix3([206, 112, 86], [236, 150, 96], clamp(1 - yy / 26, 0, 1)); if (yy < m2) c = mix3([160, 78, 70], [208, 122, 80], clamp(1 - yy / 16, 0, 1));
  return y > HZ ? [196, 116, 76] : c;
});
// Dunas: cresta afilada, periódicas en el bucle
const duneH = (x, z) => {
  const d = Math.max(0, -z - 2.3); if (!d) return z > 3.4 ? Math.min(z - 3.4, 2.6) * 0.1 * (1 + wave(x, 11)) : 0;
  const ridge = (k, zk, p, s) => { const q = Math.abs(Math.sin((x / LOOP * k + z * zk + p + 0.09 * wave(x, 7, z * 0.3)) * Math.PI)); return Math.pow(1 - q, s); };
  const a = smoothstep(d, 0, 5); return -d * 0.15 + a * (1.25 * ridge(5, 0.09, 0.2, 1.6) + d * 0.1 * ridge(3, -0.07, 0.6, 1.4) + 0.1 * wave(x, 9, z)) + smoothstep(d, 0, 0.8) * (1 - smoothstep(d, 0.8, 2.4)) * 0.12 * (1 + wave(x, 14, 1));
};

function sandChunk(i) {
  const M = sandMats(), A = sandAtlas(), C = A.userData.cell, rng = rngFrom(i * 431 + 3), b = new Batch(), gl = new Quads(), pl = new Quads(), sh = new Quads(), g = new THREE.Group(), torches = [], X0 = i * CHUNK;
  terrain(b, M.ground, i, duneH, [10, 5.6, 4.4, 3.4, 1, -1, -2.3, -2.6, -3]);
  terrain(b, M.dune, i, duneH, [-3, -3.4, -3.8, -4.3, -4.8, -5.4, -6, -6.7, -7.4, -8.2, -9, -10, -11, -12, -13, -14, -15.2, -16.5, -18, -19.5, -21, -23], 40);
  const H = (x, z) => duneH(X0 + x, z);
  const crystal = (kind, x, z, s, lit) => { const y = H(x, z), c = kind === 'amber' ? 0xff9a35 : 0x35dcd4; cluster(b, M[kind], x, y, z, s, rng, 6 + (s > 1 ? 3 : 0)); gl.add(x, y + 1.4 * s, z + 0.4, 6.5 * s, 6.5 * s, { y0: -0.5, color: col(c, 0.15) }).add(x, y + 0.08, z + 0.7, 5 * s, 2.4 * s, { y0: -0.5, rx: -1.45, color: col(c, 0.2) }); if (lit) torches.push({ pos: V(x, y + 1.3 * s, z + 1.2 * s + 0.4), seed: rng() * 9 }); };
  const kinds = ['amber', 'aqua'];
  const plan = [['cryst', 'arch'], ['cols', 'cryst'], ['ribs', 'cryst'], ['cryst', 'cols'], ['obelisk', 'ribs']][i];
  plan.forEach((kind, k) => {
    const x = k ? 3.1 : -3.1, me = kinds[(i + k) % 2], ot = kinds[(i + k + 1) % 2];
    if (kind === 'cryst') { crystal(me, x, -4.5, 1.25 + rng() * 0.25, true); crystal(me, x + 1.9, -3.3, 0.42); crystal(ot, x - 1.8, -3.5, 0.5); rock(b, M.strata, x - 0.9, H(x - 0.9, -3.8), -3.8, 0.6, 0.4, 0.5, i + 3); rock(b, M.strata, x + 0.9, H(x + 0.9, -3.6), -3.6, 0.45, 0.35, 0.4, i + 7); }
    else if (kind === 'arch') { const s = new Batch(); arch(s, M.stone, M.glyph, 0, 0, 0, 2.7, 2.5, 0.9, 0.72); s.box(M.stone, 2.2, 0.0, 0.7, 0.9, 0.5, 0.6, { rz: 0.4, ry: 0.3 }).box(M.stone, 1.1, -0.1, 1.2, 0.7, 0.45, 0.6, { rz: -0.3, ry: 0.8 }); merge(b, s, at(x, H(x, -4.8) - 0.35, -4.8, 0, -0.18, -0.03)); crystal(me, x + 0.1, -4.2, 0.62, true); }
    else if (kind === 'cols') { [[-1.7, -4.2, 3.2, 0.03], [0, -4.6, 4.7, -0.02], [1.6, -4.1, 1.5, 0.1]].forEach(([dx, z, h, rz], q) => { const s = new Batch(); column(s, M.flute, M.glyph, 0, 0, 0, 0.44, h, { seed: q + i, whole: q === 1 }); merge(b, s, at(x + dx, H(x + dx, z) - 0.3, z, 0, 0.1 * q, rz)); });
      merge(b, column(new Batch(), M.flute, M.glyph, 0, 0, 0, 0.4, 2.2, { seed: 9 }), at(x + 2.2, 0.28, -3, 0.1, 0.5, 1.42)); crystal(me, x + 0.8, -3.35, 0.55, true); }
    else if (kind === 'ribs') { // costillar de una bestia enterrada
      for (let q = 0; q < 6; q++) { const X = x - 1.9 + q * 0.78, k2 = Math.sin((q + 1) / 7 * Math.PI), h = 1.3 + k2 * 1.7; for (const s of [0, 1]) { const z0 = s ? -3.3 : -5.0, pts = []; for (let t = 0; t <= 7; t++) { const a = t / 7 * 1.45; pts.push(V(X + t * 0.05, H(X, z0) - 0.2 + Math.sin(a) * h, z0 + (s ? -1 : 1) * (1 - Math.cos(a)) * 0.95 - (s ? 0.35 : 0))); } b.geo(M.bone, tube(pts, taper(7, 0.17, 0.045), M.bone, { seg: 6 }), ID); } }
      b.geo(M.bone, tube(bend(V(x - 2.4, 0.1, -4.5), V(x + 2.6, 0.0, -4.4), 9, 0.2, rng, 0.08), taper(9, 0.2, 0.13), M.bone, { seg: 7, flute: 0.2 }), ID); crystal(me, x + 0.4, -3.9, 0.66, true); }
    else { const s = new Batch(); // obelisco
      s.box(M.stone, 0, 0, 0, 1.6, 0.5, 1.4).box(M.glyph, 0, 0.5, 0, 0.95, 2.6, 0.85).box(M.glyph, 0, 3.1, 0, 0.78, 1.4, 0.7).box(M.amber, 0, 4.5, 0, 0.5, 0.5, 0.45, { rz: 0.78 }); merge(b, s, at(x, H(x, -4.6) - 0.2, -4.6, 0, 0.3, 0.06)); crystal(me, x + 1.7, -3.5, 0.6, true); crystal(me, x - 1.6, -3.7, 0.4); }
  });
  // Mesas lejanas y agujas de cristal en las dunas
  for (let q = 0; q < 2; q++) { const x = -3.5 + q * 6 + rng() * 2, z = -14.5 - rng() * 6, thin = rng() < 0.45, r = thin ? 0.7 + rng() * 0.4 : 1.5 + rng() * 1.5, h = (thin ? 4.6 : 3.2) + rng() * 2.2, y = H(x, z) - 0.8; let yy = y;
    for (const [k, k1, hh] of thin ? [[2.4, 1.2, 0.26], [1.1, 0.8, 0.42], [1.15, 0.95, 0.1], [0.8, 0.5, 0.22]] : [[1.7, 1.12, 0.3], [1.04, 0.95, 0.42], [1.08, 1, 0.08], [0.72, 0.62, 0.2]]) { // talud, pared, cornisa y remate
      const c = new THREE.CylinderGeometry(r * k1, r * k, h * hh, 11), p = c.attributes.position; for (let v = 0; v < p.count; v++) { const a = Math.round(Math.atan2(p.getZ(v), p.getX(v)) / TAU * 11 + 11) % 11, j = 0.8 + hash(a, q + i * 5) * 0.4; p.setX(v, p.getX(v) * j); p.setZ(v, p.getZ(v) * j); }
      b.geo(M.strata, facet(c, M.strata, q), at(x, yy + h * hh / 2, z, 0, q + i)); yy += h * hh; } }
  crystal(kinds[i % 2], -1 + rng() * 2, -8.5, 0.9); crystal(kinds[(i + 1) % 2], 4.5 + rng(), -11.5, 1.2);
  // Detalles del borde del camino
  for (let q = 0; q < 7; q++) { const x = -5.5 + q * 1.7 + rng(), z = -2.2 - rng() * 0.9, k = rng(), y = H(x, z); if (k < 0.4) pl.cross(x, y - 0.03, z, 1.1, 1.1, { cell: C(0, 0, 32, 32), sway: [0, 0.09], ry: rng() }); else if (k < 0.55) pl.cross(x, y - 0.03, z, 1.7, 0.9, { cell: C(32, 0, 64, 32), sway: [0, 0.03] }); else if (k < 0.75) shard(b, M[pick(rng, kinds)], x, y - 0.05, z, 0.1, 0.3 + rng() * 0.3, 0, 0, rng() - 0.5, q); else rock(b, M.stone, x, y, z, 0.25, 0.18, 0.22, q + i * 7); }
  for (let q = 0; q < 6; q++) b.box(M.stone, -5.5 + rng() * 11, -0.03, q % 2 ? 2.3 + rng() : -1.75 - rng() * 0.4, 0.14 + rng() * 0.16, 0.1, 0.14, { ry: rng() * 3 });
  // Primer plano
  if (i % 2) { rock(b, M.stone, -4 + rng() * 2, 0.1, 5.2, 0.7, 0.62, 0.4, i); shard(b, M.aqua, 3.4, 0, 5.2, 0.16, 0.95, 0, 0, -0.3, 4); shard(b, M.aqua, 3.65, 0, 5.25, 0.12, 0.7, 0, 0, -0.7, 5); } else for (let q = 0; q < 3; q++) pl.cross(-4 + q * 3.7 + rng(), 0.05, 5.1, 1.1, 0.95, { cell: C(0, 0, 32, 32), sway: [0, 0.1] });
  // Luz rasante y arena en suspensión
  for (let q = 0; q < 3; q++) sh.add(-4 + q * 4 + rng(), 2.9, [-6, -3, -8][q], 2 + rng() * 1.5, 11, { y0: -0.5, rz: 0.95, color: col(0xffb768, 0.13) });
  g.add(b.build(), pl.mesh(A, { cast: true }), gl.mesh(glowMat(), { order: 3 }), sh.mesh(shaftMat(), { order: 3 }));
  if (i) return { group: g, torches };
  const sky = sandSky(), pin = pinned(g, sky, 0.004); pin.add(plane(sky, 66, 27.5, 0, 2.6, -25));
  const s = new Quads(); s.add(SUN[0], SUN[1], -24.6, 3.2, 3.2, { y0: -0.5, color: col(0xffe6a8, 3) }).add(SUN[0], SUN[1], -24.5, 17, 13, { y0: -0.5, color: col(0xffa050, 0.75) }).add(SUN[0], SUN[1] - 1.2, -24.4, 44, 4, { y0: -0.5, color: col(0xff9a4a, 0.4) }); pin.add(s.mesh(glowMat(), { order: -4 }));
  return { group: g, torches, tick: pin.userData.tick };
}

// ============================================================
// ERA 4 · ABISMO ESTELAR
// ============================================================
function starMats() {
  return once('star', () => {
    const slab = (x, y, s = 48) => { const row = y / s | 0, xx = (x + row % 2 * s / 2) % 288, id = hash(xx / s | 0, row, 6), lx = xx % s, ly = y % s; return { id, e: Math.min(lx, s - 1 - lx, ly, s - 1 - ly) }; };
    const veins = (x, y, W) => Math.abs(vnoise(x / 24 + vnoise(x / 8, y / 8, W / 8, 2) * 0.6, y / 24, W / 24, 4) - 0.5);
    const floor = kind => makePixelMaterial({ size: 288, ramps: [R.marble, R.runeC, R.runeM, R.gild], emissive: 2.1, normal: 1.5, paint: (x, y) => { // losas de mármol con círculo rúnico y grietas de luz
        const z = (y > 200 ? y - 288 : y) / 24, X = x / 24 - 6, s = slab(x, y), g = hash(x, y, 3), n = vnoise(x / 6, y / 6, 48, 5), v = veins(x, y, 288), r = Math.hypot(X, (z - 0.15) * 1.0), a = Math.atan2(z - 0.15, X);
        const ring = Math.abs(r - 2.05) < 0.045 || Math.abs(r - 1.45) < 0.03 || (r > 1.55 && r < 1.95 && hash(Math.floor((a + Math.PI) / TAU * 24), Math.floor((r - 1.55) * 10), 9) > 0.52 && ((a + Math.PI) / TAU * 24) % 1 < 0.68), tri = r < 1.42 && Math.min(...[0, 1, 2].map(k => Math.abs(X * Math.cos(k * 2.094 + 1.57) + (z - 0.15) * Math.sin(k * 2.094 + 1.57) + 0.7))) < 0.03;
        if (kind && z < 2.6 && z > -2.6) { // losas-constelación
          const P = [[-4.6, 0.9], [-3.2, -1], [-1.3, 0.5], [0.4, -0.8], [1.9, 1.1], [3.3, -0.4], [4.9, 0.7]]; let d = 9, e = 9;
          P.forEach((p, k) => { const D = Math.hypot(X - p[0], z - p[1]); d = Math.min(d, D); if (k) { const o = P[k - 1], ux = p[0] - o[0], uz = p[1] - o[1], t = clamp(((X - o[0]) * ux + (z - o[1]) * uz) / (ux * ux + uz * uz), 0, 1); e = Math.min(e, Math.hypot(X - o[0] - ux * t, z - o[1] - uz * t)); } });
          if (g > 0.1 && (d < 0.1 || Math.abs(d - 0.3) < 0.03 || (e < 0.028 && d > 0.33))) return { v: 0.5 + g * 0.3, h: 0.2, ramp: d < 0.1 ? 2 : 1, e: 0.5, r: 0.5 };
        }
        if (!kind && (ring || tri) && g > 0.1) return { v: 0.5 + g * 0.3, h: 0.2, ramp: 1, e: 0.55, r: 0.5 };
        const bandz = Math.abs(Math.abs(z - 0.15) - 2.72); if (bandz < 0.2) { const t = (x % 24) - 12, on = Math.abs(Math.abs(t) + Math.abs(bandz * 24) - 5) < 1; return bandz > 0.155 ? { v: 0.5 + g * 0.3, h: 0.9, ramp: 3, r: 0.4, e: 0.05 } : on ? { v: 0.6, h: 0.3, ramp: 2, e: 0.55 } : { v: 0.2 + n * 0.15, h: 0.5, r: 0.5 }; }
        if (s.e < 1) return s.id > 0.72 ? { v: 0.45 + n * 0.3, h: 0, ramp: 2, e: 0.4 } : { v: 0.06, h: 0, r: 1 };
        return { v: 0.36 + s.id * 0.2 + (n - 0.5) * 0.16 + (g - 0.5) * 0.07 + (s.e === 1 ? 0.13 : 0) - (v < 0.03 ? 0.17 : 0), h: 0.8 + s.id * 0.2, r: 0.28 + n * 0.3 };
      } });
    return { floor: floor(0), floorB: floor(1),
      marble: makePixelMaterial({ size: 96, ramps: [R.marble, R.gild], normal: 1.6, paint: (x, y) => { const p = brickPainter({ bw: 48, bh: 24, seed: 61, wear: 0.4 })(x, y), v = veins(x, y, 96); return { ...p, v: p.v * 0.9 + 0.08 - (v < 0.035 ? 0.15 : 0), r: 0.45 }; } }),
      flute: makePixelMaterial({ size: 48, ramps: [R.marble], normal: 1.8, paint: (x, y) => { const f = Math.sin(x / 48 * TAU * 6) * 0.5 + 0.5, v = veins(x, y, 48), g = hash(x, y, 1); return { v: y % 48 === 0 ? 0.1 : 0.3 + f * 0.42 + (g - 0.5) * 0.08 - (v < 0.03 ? 0.14 : 0), h: f * 0.8, r: 0.4 }; } }),
      gild: makePixelMaterial({ size: 24, ramps: [R.gild], dither: 0.3, paint: (x, y) => { const f = y % 12, k = (x + (y / 12 | 0) * 6) % 12, d = Math.abs(k - 5.5) + Math.abs(f - 6); return { v: f === 0 ? 0.12 : f === 1 ? 0.72 : d < 3 ? 0.74 : d < 4.2 ? 0.26 : 0.46 + hash(x, y, 2) * 0.08, h: f === 0 ? 0 : d < 3 ? 1 : 0.6 }; }, rough: 0.5, metal: 0.25 }),
      rock: makePixelMaterial({ size: 96, ramps: [R.rock, R.runeM], normal: 2.2, emissive: 1.4, paint: (x, y) => { const n = fbm(x / 24, y / 24, 4, 7), c = Math.abs(vnoise(x / 16, y / 16, 6, 9) - 0.5), g = hash(x, y, 4); return c < 0.014 && n > 0.5 ? { v: 0.6, h: 0.1, ramp: 1, e: 0.8 } : { v: 0.05 + n * 0.85 + (g - 0.5) * 0.12, h: n + g * 0.1, r: 0.85 }; } }),
      cyan: crystalMat('cyan', R.runeC, 1.6), mag: crystalMat('mag', R.runeM, 1.6),
    };
  });
}
const CONST = [[[60, 40], [84, 62], [112, 54], [130, 80], [108, 96], [84, 62]], [[250, 30], [272, 48], [300, 44], [322, 66], [300, 44], [306, 20]], [[420, 90], [446, 70], [470, 84], [462, 112], [434, 116], [420, 90]], [[560, 36], [590, 50], [612, 30], [640, 58], [668, 50]]];
const starSky = () => backdropMat('starSky', 720, 340, (() => {
  const seg = CONST.flatMap(c => c.slice(1).map((p, i) => [c[i], p])), pts = CONST.flat();
  return (x, y) => {
    const w = fbm(x / 60, y / 60, 12, 21) - 0.45, a = fbm(x / 90 + w * 1.1 + 0.2, y / 60 + w, 8, 33), c2 = fbm(x / 60 + w * 1.4, y / 45, 12, 41), band = Math.exp(-Math.pow((y - 165 - 46 * Math.sin(x / 720 * TAU + 0.6)) / 74, 2));
    let c = mix3([8, 8, 30], [18, 12, 54], y / 340); const q = clamp((a - 0.36) * 3.2, 0, 1) * band;
    c = mix3(c, [82, 40, 158], q * 0.8); c = mix3(c, [204, 62, 160], clamp((a * 0.6 + c2 * 0.4 - 0.47) * 5.5, 0, 1) * band * 0.5); c = mix3(c, [54, 176, 226], clamp((c2 - 0.54) * 5, 0, 1) * band * 0.7); c = mix3(c, [255, 214, 244], clamp((a + c2 - 1.16) * 4.5, 0, 1) * band * 0.5);
    const dust = fbm(x / 36, y / 24, 20, 51); c = mix3(c, [16, 8, 42], clamp((dust - 0.52) * 5, 0, 1) * band * 0.75); // vetas oscuras
    const h = hash(x, y, 91); if (h > 0.9972 - band * 0.0022) { const k = 0.45 + hash(x, y, 92) * 0.55; c = mix3(c, hash(x, y, 93) > 0.5 ? [220, 240, 255] : [255, 220, 250], k); }
    if (y < 124) for (const [p, r] of seg) { const dx = r[0] - p[0], dy = r[1] - p[1], L = Math.hypot(dx, dy), t = ((x - p[0]) * dx + (y - p[1]) * dy) / L / L; if (t > 0 && t < 1 && Math.abs((x - p[0]) * dy - (y - p[1]) * dx) / L < 0.55 && (t * L | 0) % 4 < 3) c = mix3(c, [120, 206, 255], 0.5); }
    if (y < 124) for (const p of pts) { const d = Math.abs(x - p[0]) + Math.abs(y - p[1]); if (d < 4 && (d < 2 || x === p[0] || y === p[1])) c = d < 2 ? [240, 252, 255] : mix3(c, [150, 220, 255], 0.7); }
    return c;
  };
})());
const planetMat = () => once('planet', () => { // gigante gaseoso con anillo
  const w = 200, h = 130, m = backdropMat('planetTex', w, h, (x, y) => {
    const X = x - 100, Y = y - 65, r = Math.hypot(X, Y) / 46, tl = 0.32, rx = X * Math.cos(tl) + Y * Math.sin(tl), ry = (-X * Math.sin(tl) + Y * Math.cos(tl)) * 4.1, rr = Math.hypot(rx, ry), front = ry > 0;
    const ring = rr > 60 && rr < 92 && !(rr > 76 && rr < 79) ? 0.45 + 0.5 * hash(rr / 2 | 0, 0, 5) : 0;
    if (ring && (front || r > 1)) { const sh = !front && rx > 10 ? 0.35 : 1; return [...mix3([90, 70, 190], [255, 206, 236], ring * sh), ring * 235 * sh + 10]; }
    if (r > 1) return [0, 0, 0, 0];
    const nz = Math.sqrt(1 - r * r), lat = -X * Math.sin(tl) + Y * Math.cos(tl), b = vnoise(lat / 6 + 20 + Math.sin(rx / 14 + lat / 9) * 0.25, 1, 64, 3), l = clamp((-X * 0.6 - Y * 0.5) / 46 + nz * 0.42 + 0.12, 0, 1), q = Math.floor(l * 9 + (x + y & 1) * 0.5) / 9;
    return [...mix3([16, 9, 48], mix3([116, 62, 196], [250, 150, 200], b), clamp(q * 1.35, 0, 1)).map((v, i) => v + (r > 0.93 && l > 0.3 ? [60, 90, 90][i] : 0)), 255];
  }); m.transparent = true; m.map.generateMipmaps = false; return m; });

function island(M, rng, r, kind) { // islote flotante
  const b = new Batch(), sd = rng() * 50 | 0; rock(b, M.rock, 0, 0, 0, r, r * 1.35, r * 0.85, sd, { detail: 2, taper: 0.82, ry: 0 });
  if (kind === 0) { column(b, M.flute, M.marble, -r * 0.3, r * 0.04, 0, r * 0.13, r * 1.5, { whole: true }); column(b, M.flute, M.marble, r * 0.35, r * 0.04, 0.05, r * 0.13, r * 0.8, { seed: 2 }); }
  else if (kind === 1) for (let q = 0; q < 4; q++) shard(b, q % 2 ? M.cyan : M.mag, (q - 1.5) * r * 0.25, 0, 0, r * 0.13, r * (0.6 + rng() * 0.7), 0, q, (1.5 - q) * 0.22, q);
  else { b.box(M.marble, 0, r * 0.03, 0, r * 1.1, r * 0.12, r * 0.8); arch(b, M.marble, M.gild, 0, r * 0.1, 0, r * 0.55, r * 0.75, r * 0.3); }
  return b.build({ cast: false });
}
// Llama arcana: la del kit con el núcleo teñido de azul
function blueFlame(size) {
  const f = flame(size, [0.14, 0.46, 1.01]), m = f.children[0].material; f.userData.glow.material.opacity = 0.16;
  if (!m.userData.arc) { m.userData.arc = 1; m.fragmentShader = m.fragmentShader.replace('vec3(1.,.93,.66)*3.4', 'vec3(.6,.95,1.)*1.5').replace('vec3(1.,.8,.35),.55)*2.8', 'vec3(.2,.8,1.),.55)*1.25').replace('col*1.9', 'col*1.1'); m.needsUpdate = true; }
  return f;
}
function brazier(g, b, M, x, y, z, torches, rng) {
  b.box(M.marble, x, y, z, 0.7, 0.2, 0.7).box(M.gild, x, y + 0.2, z, 0.22, 1.15, 0.22).box(M.gild, x, y + 0.68, z, 0.36, 0.12, 0.36).box(M.marble, x, y + 1.35, z, 0.56, 0.12, 0.56).box(M.gild, x, y + 1.47, z, 0.82, 0.2, 0.82);
  for (const s of [-1, 1]) b.box(M.gild, x + s * 0.4, y + 1.5, z, 0.1, 0.36, 0.1, { rz: -s * 0.3 });
  const f = blueFlame(0.62); f.position.set(x, y + 1.6, z); g.add(f); torches.push({ pos: V(x, y + 2.05, z + 0.75), flame: f, seed: rng() * 9 });
}

function starChunk(i) {
  const M = starMats(), rng = rngFrom(i * 271 + 5), b = new Batch(), gl = new Quads(), sh = new Quads(), g = new THREE.Group(), torches = [], bob = [], C = CHUNK, zB = -2.95, zF = 3.4;
  const float = (o, amp, sp, rot = 0) => { bob.push([o, o.position.y, amp, sp, rng() * 6, rot]); g.add(o); };
  terrain(b, i % 2 ? M.floorB : M.floor, i, () => 0, [zF, 0, zB], 2);
  b.box(M.marble, 0, -0.5, zF - 0.2, C, 0.5, 0.42, { uo: 0, skip: 'tblr' }).box(M.gild, 0, -0.12, zF + 0.02, C, 0.08, 0.06, { uo: 0, skip: 'blr' });
  // Roca que sostiene la calzada y bordes rotos
  for (let q = 0; q < 6; q++) rock(b, M.rock, -5 + q * 2, -0.75, zF - 0.45 - rng() * 0.3, 1.25, 0.5 + rng() * 0.4, 0.8, q + i * 6);
  for (let q = 0; q < 6; q++) rock(b, M.rock, -5 + q * 2, -0.8, zB + 0.2, 1.3, 0.72, 0.7, q + i * 6 + 40);
  for (let q = 0; q < 5; q++) b.box(M.marble, -5 + q * 2.4 + rng(), -0.34 - rng() * 0.2, zB - 0.25, 0.9 + rng() * 0.7, 0.34, 0.8, { rx: -0.1 - rng() * 0.2, ry: (rng() - 0.5) * 0.3, rz: (rng() - 0.5) * 0.16 });
  // Balaustrada interrumpida
  const gap = [2, 5, 1, 6, 3][i];
  for (let q = 0; q < 8; q++) { const x = -5.25 + q * 1.5; if (q === gap || q === gap + 1) continue; for (let k = 0; k < 3; k++) b.box(M.flute, x - 0.45 + k * 0.45, 0.14, zB + 0.28, 0.17, 0.46, 0.17); b.box(M.marble, x, 0, zB + 0.28, 1.5, 0.14, 0.42).box(M.marble, x, 0.6, zB + 0.28, 1.5, 0.14, 0.38); }
  // Escena por tramo
  const pil = (x, h, whole, seed) => { column(b, M.flute, M.marble, x, 0, zB + 0.28, 0.42, h, { whole, seed }); b.box(M.gild, x, 0.42, zB + 0.28, 0.98, 0.09, 0.98); if (!whole) { // tambores que levitan sobre el fuste roto
    const s = new Batch(); s.geo(M.flute, tube([V(0, 0, 0), V(0, 0.45, 0), V(0, 0.9, 0)], [0.38, 0.38, 0.37], M.flute, { seg: 10, cap: true }), ID); s.box(M.marble, 0, 1.25, 0, 0.86, 0.14, 0.86).box(M.marble, 0.06, 1.39, 0, 1.1, 0.26, 1.1, { rz: 0.05 }); const o = s.build(); o.position.set(x + 0.08, h + 0.42, zB + 0.28); o.rotation.z = 0.1; float(o, 0.1, 0.8, 0.05); gl.add(x, h + 0.2, zB + 0.4, 2, 1.4, { y0: -0.5, color: col(0x58c8ff, 0.35) }); } };
  if (i === 0 || i === 3) { const s = i ? 1 : -1; arch(b, M.marble, M.gild, s * 3, 0, zB + 0.2, 2.6, 2.7, 0.7, i ? 1 : 0.8); pil(-s * 1.2, 5.6, true, 1); pil(-s * 4.6, 2.2, false, 2); // portal
    gl.add(s * 3, 1.9, zB, 3.4, 5.4, { y0: -0.5, color: i ? col(0xd850d0, 0.4) : col(0x40b0ff, 0.36) }); }
  else if (i === 1) { pil(-4.4, 5.6, true, 3); pil(-1.6, 1.7, false, 4); pil(4.3, 5.6, true, 5); b.box(M.marble, -4.4, 6.06, zB + 0.28, 3, 0.5, 0.9); }
  else if (i === 2) { pil(-3.8, 2.5, false, 6); pil(0.9, 5.6, true, 7); pil(4.6, 1.2, false, 8); }
  else { // orrería dorada
    pil(-4.8, 5.6, true, 9); pil(4.5, 2.4, false, 10); b.box(M.marble, 0.2, 0, zB + 0.35, 1.5, 0.35, 1).box(M.marble, 0.2, 0.35, zB + 0.35, 1.05, 0.5, 0.8);
    const o = new THREE.Group(), s = new Batch(); [0.95, 0.72].forEach((r, q) => s.geo(M.gild, new THREE.TorusGeometry(r, 0.045, 5, 26), at(0, 0, 0, 0.5 + q, q * 1.1, 0), [8, 1])); shard(s, M.cyan, 0, -0.42, 0, 0.24, 0.85, 0, 0, 0, 3); o.add(s.build()); o.position.set(0.2, 2.15, zB + 0.35); o.userData.spin = 0.5; float(o, 0.08, 1); gl.add(0.2, 2.15, zB + 0.6, 3.6, 3.6, { y0: -0.5, color: col(0x50c8ff, 0.42) }); }
  for (const x of [[0, 5.9], [1.3, -3], [-1.4, 2.8], [-1.2, 5.8], [-2.5, 2.6]][i]) brazier(g, b, M, x, 0, zB + 0.75, torches, rng);
  // Islotes, rocas y cascotes a la deriva
  [[-4.6, 1.2, -9, 1.25, 0], [1.2, 2.9, -13, 1.5, 2], [4.4, -0.6, -8, 1.0, 1], [-0.8, -2.2, -11, 1.7, 1]].forEach(([x, y, z, r, k], q) => { if ((q + i) % 4 === 3) return; const o = island(M, rng, r * (0.85 + rng() * 0.3), (k + i) % 3); o.position.set(x + rng() * 1.6, y + (rng() - 0.5) * 1.2, z - rng() * 3); o.rotation.y = rng() * 0.8 - 0.4; float(o, 0.16, 0.35 + rng() * 0.3, 0.03); });
  for (const [z, n, y0, y1] of [[-5.2, 9, -1.6, 5], [-16, 12, -5, 7]]) { const s = new Batch(); for (let q = 0; q < n; q++) { const k = (z < -10 ? 0.35 : 0.13) * (0.6 + rng()); rock(s, rng() < 0.7 ? M.rock : M.marble, -5.8 + q / n * 12 + rng() * 0.6, y0 + rng() * (y1 - y0), z - rng() * 2, k * 1.3, k, k, q + i * 11); } const o = s.build({ cast: false }); float(o, 0.12, 0.5); }
  for (let q = 0; q < 8; q++) b.box(M.marble, -5.5 + rng() * 11, -0.02, q % 2 ? zB + 0.9 + rng() * 0.3 : 2.6 + rng() * 0.5, 0.16 + rng() * 0.24, 0.12 + rng() * 0.14, 0.2, { ry: rng() * 3, rz: 0.1 });
  for (const [x, k] of [[-5.2 + rng(), 'mag'], [2.2 + rng(), 'cyan']]) { for (let q = 0; q < 4; q++) shard(b, M[k], x + q * 0.16, 0, zB + 0.75 - (q % 2) * 0.12, 0.07 + rng() * 0.05, 0.3 + rng() * 0.5, 0, q, (1.5 - q) * 0.3, q); gl.add(x + 0.2, 0.3, zB + 1, 2, 1.5, { y0: -0.5, color: k === 'mag' ? col(0xe048d0, 0.35) : col(0x38b8ff, 0.35) }); }
  // Primer plano: cascotes desenfocados
  { const s = new Batch(); for (let q = 0; q < 3; q++) rock(s, q ? M.rock : M.marble, -4 + q * 3.8 + rng(), 0.28 + rng() * 0.25, 5.3, 0.3 + rng() * 0.2, 0.22, 0.25, q + i * 3); float(s.build({ cast: false }), 0.08, 0.7); }
  if (i % 2 === 0) gl.add(0, 0.03, 0.15, 7, 6, { y0: -0.5, rx: -Math.PI / 2, color: col(0x2c9cff, 0.2) });
  for (let q = 0; q < 2; q++) sh.add(-3 + q * 6 + rng() * 2, 3, -4.5 - q * 3, 2.4, 10, { y0: -0.5, rz: -0.35, color: q ? col(0x5cc8ff, 0.1) : col(0xc070ff, 0.13) });
  g.add(b.build(), gl.mesh(glowMat(), { order: 3 }), sh.mesh(shaftMat(), { order: 3 }));
  const pin = i ? null : pinned(g, starSky(), 0.0025);
  if (pin) { pin.add(plane(starSky(), 72, 34, 0, 1, -29)); const p = plane(planetMat(), 14, 9.1, 7.6, 2.6, -27, -4); pin.add(p); const s = new Quads(); s.add(7.6, 2.6, -27.5, 19, 16, { y0: -0.5, color: col(0x7a3ad0, 0.32) }); pin.add(s.mesh(glowMat(), { order: -4 })); }
  return { group: g, torches, tick(dt, t) {
    pin?.userData.tick();
    for (const [o, y, a, s, p, r] of bob) { o.position.y = y + Math.sin(t * s + p) * a; if (r) o.rotation.z = Math.sin(t * s * 0.7 + p) * r; if (o.userData.spin) o.rotation.y = t * o.userData.spin; }
  } };
}

export const WILD_BIOMES = {
  2: {
    chunk: woodChunk, chunks: 5,
    fog: [0x35544a, 0.034], hemi: [0x8fa8a4, 0x2a261c, 0.8],
    key: { color: 0xffe0a2, intensity: 2.9, pos: [-6, 8.5, 3.4] }, rim: { color: 0xffe99a, intensity: 2.2, pos: [3, 5, -7] },
    torch: { color: 0x58e8cc, intensity: 6.5, distance: 7.5 }, lantern: { color: 0xffe2b0, intensity: 15 },
    mist: [0xb4c4a0, 0.11], motes: { color: 0xe8f070, n: 120, size: 0.055, speed: [0.08, 0.06, 0] },
    look: { falloff: 11, bloom: 0.6, bloomThreshold: 0.85, exposure: 1.1, saturation: 0.96, contrast: 1.07, vignette: 0.85, shadowTint: 0xd0e6e6, highTint: 0xfff2d2 },
  },
  3: {
    chunk: sandChunk, chunks: 5,
    fog: [0xc48a7c, 0.024], hemi: [0x8c86c8, 0x6a4a48, 0.85],
    key: { color: 0xffc07c, intensity: 3.6, pos: [-9, 4.6, 0.9] }, rim: { color: 0xffa868, intensity: 2.0, pos: [6, 3.5, -8] },
    torch: { color: 0xffb870, intensity: 5, distance: 8 }, lantern: { color: 0xffe8d0, intensity: 13 },
    mist: [0xffb070, 0.12], motes: { color: 0xffd08a, n: 170, size: 0.035, speed: [1.5, 0.05, 0.1], opacity: 0.8 },
    look: { falloff: 14, bloom: 0.55, bloomThreshold: 0.95, exposure: 0.9, saturation: 0.95, contrast: 1.08, vignette: 0.75, shadowTint: 0xd0ccff, highTint: 0xfff2e0 },
  },
  4: {
    chunk: starChunk, chunks: 5,
    fog: [0x150e3c, 0.017], hemi: [0x8a86c4, 0x3a2450, 0.75],
    key: { color: 0xe6deff, intensity: 2.3, pos: [-5, 8, 4] }, rim: { color: 0xff86dc, intensity: 1.7, pos: [4, 4, -7] },
    torch: { color: 0x68b8ff, intensity: 12, distance: 11 }, lantern: { color: 0xffe0d0, intensity: 13 },
    mist: [0x7a50d0, 0.14], motes: { color: 0x9ad8ff, n: 130, size: 0.04, speed: [0.03, 0.14, 0] },
    look: { falloff: 34, blur: 0.008, bloom: 0.58, bloomThreshold: 0.9, exposure: 1.1, saturation: 0.98, contrast: 1.06, vignette: 0.85, shadowTint: 0xd8d0ff, highTint: 0xfff0ff },
  },
};
