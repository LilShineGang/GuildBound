// ============================================================
// HD-2D · decorado de la taberna: sala fija construida por lotes
// (chimenea, barra, tablón, estandarte, ventana, escalera, vigas),
// luces, fuego y utilería. No sabe nada de la lógica del juego.
// Ejes: x −8.8…8.8 · fondo z −5.2 · la cámara mira desde +z.
// ============================================================
import * as THREE from '../vendor/three.module.min.js';
import { makePixelMaterial, brickPainter, plankPainter, pixelTexture, glowTexture, rngFrom, hash, vnoise } from './textures.js';
import { Batch, flame, flameTime, lightShaft, motes, glowSprite, billboard } from './kit.js';
import { getStage, disposeScene } from './stage.js';

const cache = {};
const once = (k, f) => cache[k] ??= f();
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const ZW = -5.2, XW = 8.8; // paredes

const R = { // rampas (oscuro → claro)
  floor: ['#1c0f0b', '#341d13', '#4f2f1c', '#6b4327', '#875a34', '#a17145', '#ba8a59'],
  timber: ['#120a08', '#22130d', '#341f14', '#492d1c', '#5f3d26', '#775034'],
  oak: ['#1f0f09', '#3b2012', '#5a331b', '#7a4a27', '#996337', '#b67f4c', '#d09c66'],
  plaster: ['#4a3529', '#6a4e3a', '#876850', '#a28266', '#ba9b7c', '#cfb394', '#dfc9ab'],
  stone: ['#17141a', '#2a262c', '#423c41', '#5c5455', '#786e6a', '#968a81', '#b3a698'],
  iron: ['#0d0e14', '#1a1c26', '#2a2d3a', '#414556', '#626779', '#8f94a3'],
  gold: ['#4a2a08', '#80500f', '#b57d1f', '#e0ab3a', '#f7d469', '#fff3b4'],
  red: ['#26080f', '#470f1b', '#6d1a25', '#922a2e', '#b2443b', '#cd6a50'],
  blue: ['#0c1428', '#152544', '#213a62', '#325383', '#4d74a2'],
  cream: ['#5b4635', '#8b7257', '#b89d78', '#dcc59c', '#f3e4c0'],
  paper: ['#6b5337', '#a88c62', '#d6bd8c', '#ecdcb2', '#f9f0d2'],
};

const grain = (seed, vertical) => (x, y) => { // viga maciza: veta larga y nudos
  const a = vertical ? y : x, b = vertical ? x : y;
  const n = vnoise(a / 12, b / 1.5, 64, seed) * 0.7 + hash(a >> 2, b, seed) * 0.3, knot = Math.hypot((a % 48 - 30) / 2.4, b % 24 - 11) < 2.2;
  return { v: knot ? 0.1 : 0.25 + (n - 0.5) * 0.6 + vnoise(a / 16, b / 8, 6, seed + 3) * 0.32, h: 0.5 + n * 0.4 - (knot ? 0.3 : 0), r: 0.8 };
};

function mats() {
  return once('m', () => {
    const flat = (ramp, o = {}) => makePixelMaterial({ size: 24, ramps: [ramp], paint: (x, y) => ({ v: 0.38 + hash(x, y, 2) * 0.32, h: hash(x, y, 2) * 0.4 }), ...o });
    const glass = (c, e) => Object.assign(new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: e, roughness: 0.18, metalness: 0.1 }), { userData: { unit: [1, 1], noCast: true } });
    return {
      floor: makePixelMaterial({ size: 192, ramps: [R.floor], paint: plankPainter({ size: 192, pw: 12, seed: 14, vertical: true }), normal: 1.5 }),
      oak: makePixelMaterial({ size: 96, ramps: [R.oak], paint: plankPainter({ size: 96, pw: 8, seed: 5 }), normal: 1.3 }),
      oakV: makePixelMaterial({ size: 96, ramps: [R.oak], paint: plankPainter({ size: 96, pw: 8, seed: 9, vertical: true }), normal: 1.5 }),
      panel: makePixelMaterial({ size: 96, ramps: [R.floor], paint: plankPainter({ size: 96, pw: 12, seed: 21, vertical: true }), normal: 1.6 }),
      beamH: makePixelMaterial({ size: 96, ramps: [R.timber], paint: grain(3, false), normal: 1.5 }),
      beamV: makePixelMaterial({ size: 96, ramps: [R.timber], paint: grain(7, true), normal: 1.5 }),
      plaster: makePixelMaterial({ size: 96, ramps: [R.plaster, R.stone], normal: 1.1, paint: (x, y) => {
        const n = vnoise(x / 16, y / 16, 6, 2) * 0.55 + vnoise(x / 6, y / 6, 16, 5) * 0.3 + hash(x, y, 1) * 0.15, crack = Math.abs(vnoise(x / 12, y / 12, 8, 8) - 0.5) < 0.012;
        return { v: 0.3 + n * 0.62 - (crack ? 0.3 : 0), h: n * 0.8 - (crack ? 0.3 : 0), r: 1 };
      } }),
      stone: makePixelMaterial({ size: 96, ramps: [R.stone], paint: brickPainter({ bw: 16, bh: 12, seed: 6, wear: 0.7 }), normal: 2 }),
      block: makePixelMaterial({ size: 96, ramps: [R.stone], paint: brickPainter({ bw: 32, bh: 16, seed: 11, wear: 0.5 }), normal: 1.7 }),
      soot: makePixelMaterial({ size: 48, ramps: [['#050406', '#0c090b', '#171013', '#241a1a']], paint: brickPainter({ w: 48, h: 48, bw: 16, bh: 12, seed: 2 }), normal: 1.6 }),
      iron: flat(R.iron, { rough: 0.45, metal: 0.55 }), gold: flat(R.gold, { rough: 0.32, metal: 0.5 }),
      wax: flat(R.cream), red: flat(R.red, { rough: 1 }), blue: flat(R.blue, { rough: 1 }),
      rug: rugMat(156, 92, R.red, R.blue), rug2: rugMat(84, 48, R.blue, R.red),
      paper: makePixelMaterial({ w: 14, h: 18, ramps: [R.paper, R.red], normal: 0.5, paint: (x, y) => {
        if (Math.hypot(x - 10, y - 14) < 2) return { v: 0.6, h: 0.8, ramp: 1 };
        const ink = (y > 5 && y % 3 === 0 && y < 14 && x > 1 && x < 12 - hash(y, 1) * 5) || (y < 4 && y > 1 && x > 3 && x < 10);
        return { v: ink ? 0.1 : 0.8 + hash(x, y) * 0.2, h: 0.4 };
      } }),
      green: glass(0x2f7a48, 0.16), amber: glass(0xc4701c, 0.22), wine: glass(0x8a2038, 0.2), azure: glass(0x3b6fae, 0.2),
      ember: Object.assign(new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 0.75, 0.12) }), { userData: { unit: [1, 1], noCast: true } }),
      dark: Object.assign(new THREE.MeshBasicMaterial({ color: 0x050308 }), { userData: { unit: [1, 1], noCast: true } }),
    };
  });
}

function rugMat(w, h, main, alt) {
  return makePixelMaterial({ w, h, ramps: [main, alt, R.gold, R.cream], normal: 0.7, paint: (x, y) => {
    const e = Math.min(x, w - 1 - x, y, h - 1 - y), n = hash(x, y, 3) * 0.16 + ((x + y) & 1) * 0.08;
    const X = Math.abs(x - w / 2 + 0.5), Y = Math.abs(y - h / 2 + 0.5), d = X * 0.62 + Y;
    const o = { v: 0.34 + n, h: 0.4 + n * 2, r: 1, ramp: 0 };
    if (x < 3 || x > w - 4) return { ...o, ramp: 3, v: y % 3 ? 0.55 : 0.1 };              // flecos
    if (e < 5) return { ...o, ramp: 1, v: 0.3 + n };
    if (e < 6 || e === 13) return { ...o, ramp: 2, v: 0.5 + n };
    if (e < 13) { const k = ((x + y) % 10 + 10) % 10, q = ((x - y) % 10 + 10) % 10; return { ...o, ramp: k < 2 || q < 2 ? 2 : 1, v: (k < 2 || q < 2 ? 0.42 : 0.42) + n }; }
    const m = h / 2 - 16;
    if (Math.abs(d - m) < 1.3 || Math.abs(d - m * 0.45) < 1) return { ...o, ramp: 2, v: 0.5 + n };
    if (d < m * 0.45) return { ...o, ramp: 1, v: 0.45 + n };
    if (d < m) return { ...o, ramp: (x % 8 === 4 && y % 8 === 4) ? 3 : 0, v: 0.62 + n };
    const c = (x % 12) - 6, f = (y % 12) - 6;
    return { ...o, ramp: Math.abs(c) + Math.abs(f) < 2 ? 2 : 0, v: 0.36 + n };
  } });
}

// Estandarte de la Era: paño del color del bioma con flor de lis y numeral
function bannerTexture(accent, era) {
  return once('banner' + era + accent, () => {
    const w = 38, h = 72, c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'), base = new THREE.Color(accent), px = (x, y, k, col) => { g.fillStyle = '#' + col.clone().multiplyScalar(k).getHexString(); g.fillRect(x, y, 1, 1); };
    const gold = new THREE.Color('#ffd878'), LIS = ['....#....', '...###...', '...###...', '..#####..', '...###...', '.#.###.#.', '##.###.##', '#########', '##.###.##', '#..###..#', '..#####..', '...###...', '..#.#.#..', '..#.#.#..'];
    const num = ['I', 'II', 'III', 'IV', 'V'][era - 1] ?? 'V', G3 = { I: ['###', '.#.', '.#.', '.#.', '.#.', '###'], V: ['#.#', '#.#', '#.#', '#.#', '#.#', '.#.'] };
    for (let x = 0; x < w; x++) {
      const bottom = h - 1 - Math.round((1 - Math.abs(x - 18.5) / 19) * -12 + 12); // cola de golondrina
      for (let y = 0; y < bottom; y++) {
        const e = Math.min(x, w - 1 - x, bottom - 1 - y), fold = 0.62 + 0.24 * Math.sin(x / 38 * 15 + y / 22) + hash(x, y, 4) * 0.08;
        px(x, y, (e === 2 || e === 3 || y === 3) ? fold * 1.15 : fold * (e < 2 ? 0.55 : 0.8), (e === 2 || e === 3 || y === 3) ? gold : base);
      }
    }
    LIS.forEach((r, j) => [...r].forEach((q, i) => { if (q === '#') for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) px(10 + i * 2 + a, 11 + j * 2 + b, 0.78 + (i < 4 ? 0.2 : 0), gold); }));
    const nx = 19 - (num.length * 4 - 1) / 2 | 0;
    [...num].forEach((ch, k) => G3[ch].forEach((r, j) => [...r].forEach((q, i) => q === '#' && px(nx + k * 4 + i, 43 + j, 1, gold))));
    return pixelTexture(c);
  });
}

function nightTexture() {
  return once('night', () => {
    const w = 80, h = 80, c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const m = Math.hypot(x - 52, y - 27), k = y / h + (hash(x & 3, y & 3, 7) - 0.5) * 0.08, cloud = vnoise(x / 12, y / 5, 16, 3) > 0.62 && y > 22;
      let q = [20 + k * 50, 44 + k * 88, 96 + k * 110]; if (cloud) q = q.map(v => v * 1.25);
      if (m < 15) q = q.map(v => v + (15 - m) * 4);
      if (m < 6.5) q = Math.hypot(x - 50, y - 25) < 1.4 || Math.hypot(x - 54, y - 30) < 1.8 ? [205, 220, 240] : [240, 248, 255];
      else if (hash(x, y, 9) > 0.988 && y < 50) q = [225, 235, 255];
      const roof = 58 + Math.abs((x % 27) - 13) * 0.9 - (x > 52 ? 6 : 0); if (y > roof) q = hash(x >> 2, y >> 2, 1) > 0.86 && y > roof + 4 ? [255, 190, 90] : [12, 16, 34];
      g.fillStyle = `rgb(${q.map(v => Math.min(255, v | 0))})`; g.fillRect(x, y, 1, 1);
    }
    return pixelTexture(c);
  });
}

// Reflejo de la ventana sobre el suelo (cruceta incluida)
function patchTexture() {
  return once('patch', () => {
    const c = document.createElement('canvas'); c.width = 32; c.height = 40; const g = c.getContext('2d');
    for (let y = 0; y < 40; y++) for (let x = 0; x < 32; x++) {
      const bar = Math.abs(x - 15.5) < 1.6 || Math.abs(y - 19.5) < 1.6, e = Math.min(x, 31 - x, y, 39 - y);
      g.fillStyle = `rgba(255,255,255,${bar ? 0.08 : Math.min(1, e / 4) * (0.8 + hash(x, y) * 0.2)})`; g.fillRect(x, y, 1, 1);
    }
    return pixelTexture(c);
  });
}

const CAT = { k: '#2a1c1a', o: '#c8752e', l: '#e89a48', d: '#9a5220', w: '#f4e2c4', p: '#e08a80' };
const CAT_MAP = ['....................', '...k..k.............', '..kokkok...kkkkk....', '..kooook.kkoloolkk..', '.koollookolodooldok.', '.kokookoolodolodoook', '.kwopowoooloolooldok', '..kwwwkoooooooooodok', '..kkkkwwkoooolllllok', '....kkkkkkkkkkkkkkk.'];
function catTexture() {
  return once('cat', () => { const c = document.createElement('canvas'); c.width = 20; c.height = 10; const g = c.getContext('2d');
    CAT_MAP.forEach((r, y) => [...r].forEach((q, x) => { if (CAT[q]) { g.fillStyle = CAT[q]; g.fillRect(x, y, 1, 1); } })); return pixelTexture(c); });
}

// ---------- Piezas ----------
const M4 = new THREE.Matrix4();
function cyl(b, m, x, y, z, rt, rb, h, seg = 14, { cap = true, rx = 0, rz = 0 } = {}) {
  const [uw, uh] = m.userData.unit, T = new THREE.Matrix4().compose(V(x, y + h / 2, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, rz)), V(1, 1, 1));
  b.geo(m, new THREE.CylinderGeometry(rt, rb, h, seg, 1, true), T, [Math.PI * 2 * Math.max(rt, rb) / uw, h / uh]);
  if (cap) b.geo(m, new THREE.CircleGeometry(rt, seg), T.clone().multiply(M4.makeRotationX(-Math.PI / 2).setPosition(0, h / 2, 0)), [rt * 2 / uw, rt * 2 / uh]);
}
function barrel(b, M, x, y, z, s = 1, lying = false) {
  if (lying) { // tumbado, con la tapa hacia la sala
    for (const [r, d, m] of [[0.42, 0.9, M.oak], [0.45, 0.5, M.oak], [0.455, 0.08, M.iron]]) cyl(b, m, x, y + 0.45 * s - d * s / 2, z, r * s, r * s, d * s, 14, { rx: Math.PI / 2 });
    b.box(M.iron, x, y + 0.2 * s, z + 0.5 * s, 0.07, 0.13, 0.18); return;
  }
  cyl(b, M.oakV, x, y, z, 0.45 * s, 0.36 * s, 0.5 * s); cyl(b, M.oakV, x, y + 0.5 * s, z, 0.36 * s, 0.45 * s, 0.5 * s);
  for (const q of [0.14, 0.78]) cyl(b, M.iron, x, y + q * s, z, 0.425 * s, 0.425 * s, 0.07 * s, 14, { cap: false });
  cyl(b, M.oak, x, y + 0.96 * s, z, 0.32 * s, 0.32 * s, 0.045 * s);
}
function mug(b, M, x, y, z) { cyl(b, M.oakV, x, y, z, 0.085, 0.1, 0.2, 8); cyl(b, M.wax, x, y + 0.2, z, 0.095, 0.08, 0.05, 8); b.box(M.iron, x + 0.13, y + 0.04, z, 0.05, 0.12, 0.04); }
function bottle(b, m, x, y, z, s = 1) { cyl(b, m, x, y, z, 0.08 * s, 0.085 * s, 0.26 * s, 7); cyl(b, m, x, y + 0.26 * s, z, 0.03 * s, 0.07 * s, 0.08 * s, 7); cyl(b, m, x, y + 0.34 * s, z, 0.035 * s, 0.03 * s, 0.12 * s, 7); }
function stool(b, M, x, z, h = 0.5) { cyl(b, M.oak, x, h, z, 0.3, 0.28, 0.09, 10); for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.box(M.beamV, x + i * 0.17, 0, z + j * 0.17, 0.07, h, 0.07, { rz: i * 0.1, rx: -j * 0.1 }); }
function table(b, M, x, z, r, h = 0.86) {
  cyl(b, M.oak, x, h, z, r, r * 0.97, 0.1, 22); cyl(b, M.beamH, x, h - 0.08, z, r * 0.8, r * 0.76, 0.08, 18, { cap: false });
  cyl(b, M.beamV, x, 0.12, z, 0.13, 0.19, h - 0.2, 8); b.box(M.beamH, x, 0, z, r * 1.25, 0.14, 0.2).box(M.beamH, x, 0, z, 0.2, 0.14, r * 1.25);
}
function chest(b, M, x, z, ry, s = 1, y = 0, open = false) {
  const c = Math.cos(ry), n = Math.sin(ry), at = (dx, dz) => [x + dx * c + dz * n, z - dx * n + dz * c];
  const put = (m, dx, yy, dz, w, h, d, o = {}) => { const [a, e] = at(dx * s, dz * s); b.box(m, a, y + yy * s, e, w * s, h * s, d * s, { ry, ...o }); };
  put(M.oak, 0, 0, 0, 1.2, 0.55, 0.75);
  for (const q of [-0.5, 0.5]) put(M.iron, q, 0, 0, 0.12, 0.57, 0.79);
  if (open) { put(M.gold, 0, 0.46, 0, 1.0, 0.14, 0.58); for (let i = 0; i < 9; i++) put(M.gold, (hash(i, 1) - 0.5) * 0.85, 0.57, (hash(i, 2) - 0.5) * 0.42, 0.13, 0.09, 0.13, { rz: hash(i, 3) - 0.5 }); put(M.oak, 0, 0.55, -0.44, 1.2, 0.7, 0.14, { rx: -0.25 }); for (const q of [-0.5, 0.5]) put(M.iron, q, 0.55, -0.42, 0.12, 0.72, 0.15, { rx: -0.25 }); }
  else { put(M.oak, 0, 0.57, 0, 1.24, 0.2, 0.79); put(M.oak, 0, 0.77, 0, 1.24, 0.12, 0.55); for (const q of [-0.5, 0.5]) { put(M.iron, q, 0.57, 0, 0.13, 0.22, 0.83); put(M.iron, q, 0.78, 0, 0.13, 0.13, 0.58); } put(M.gold, 0, 0.42, 0.39, 0.2, 0.26, 0.06); }
}
function crate(b, M, x, y, z, s, ry) {
  b.box(M.oak, x, y, z, s, s, s, { ry });
  for (const q of [0, s - 0.09]) b.box(M.beamH, x, y + q, z, s + 0.04, 0.09, s + 0.04, { ry });
}

// ---------- Sala ----------
export function createTavernSet({ era = 1, accent = '#8a5cc9' } = {}) {
  const stage = getStage(), M = mats(), b = new Batch(), rng = rngFrom(77);
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x0a0609); scene.fog = new THREE.FogExp2(0x1a0e10, 0.012);
  const camera = new THREE.PerspectiveCamera(27, 2, 1, 60);
  const flames = [], pools = [], shades = []; // velas, charcos de luz, sombras de contacto
  const candle = (x, y, z, h = 0.18, holder = true) => {
    if (holder) cyl(b, M.gold, x, y, z, 0.1, 0.07, 0.04, 8);
    b.box(M.wax, x, y + 0.03, z, 0.075, h, 0.075); addFlame(scene, x, y + h + 0.02, z, 0.15);
  };
  function addFlame(parent, x, y, z, s, glow = false) { const f = flame(s); if (!glow) f.remove(f.userData.glow); f.position.set(x, y, z); parent.add(f); flames.push(f); return f; }

  // Suelo, zócalo y paredes
  b.box(M.floor, 0, -0.4, 5.3, XW * 2, 0.4, 21.2, { uo: 0, skip: 'blr' }); // llega bajo la cámara: en móvil se ve más suelo
  const wall = (x0, x1, y0, y1) => b.box(M.plaster, (x0 + x1) / 2, y0, ZW - 0.2, x1 - x0, y1 - y0, 0.4, { skip: 'b' });
  const WIN = [0.35, 2.05, 2.05, 4.25], ST = [2.75, 4.25, 3.05];
  wall(-XW, WIN[0], 0, 7.4); wall(WIN[0], WIN[1], 0, WIN[2]); wall(WIN[0], WIN[1], WIN[3], 7.4); wall(WIN[1], ST[0], 0, 7.4); wall(ST[0], ST[1], ST[2], 7.4); wall(ST[1], XW, 0, 7.4);
  for (const [a, c] of [[-4.6, 2.62], [4.4, XW]]) { b.box(M.panel, (a + c) / 2, 0, ZW + 0.05, c - a, 1.25, 0.12, { skip: 'b', uo: 0.13 }); b.box(M.beamH, (a + c) / 2, 1.25, ZW + 0.09, c - a, 0.13, 0.24); b.box(M.beamH, (a + c) / 2, 0, ZW + 0.1, c - a, 0.2, 0.2); }
  for (const s of [-1, 1]) { // paredes laterales
    b.box(M.plaster, s * (XW + 0.2), 0, 2.2, 0.4, 7.4, 14.8, { skip: 'b' }); b.box(M.panel, s * (XW - 0.04), 0, 2.2, 0.12, 1.25, 14.8, { skip: 'b' }); b.box(M.beamH, s * (XW - 0.08), 1.25, 0.2, 0.24, 0.13, 10.8);
    for (const z of [-5, -2.2, 0.8, 3.6]) b.box(M.beamV, s * (XW - 0.1), 0, z, 0.3, 7.4, 0.34);
    b.box(M.beamH, s * (XW - 0.1), 4.4, 0.2, 0.3, 0.3, 10.8);
  }
  // Entramado de madera
  for (const x of [-4.45, -1.72, 0.12, 2.42, 4.42]) b.box(M.beamV, x, 0, ZW + 0.1, 0.32, 7.4, 0.3);
  b.box(M.beamH, 0, 4.55, ZW + 0.12, XW * 2, 0.32, 0.34, { uo: 0 }).box(M.beamH, 0, 6.6, ZW + 0.12, XW * 2, 0.36, 0.4, { uo: 0 });
  for (const [x, r, w] of [[-3.1, 0.62, 2.2], [-0.8, -0.72, 1.9], [1.27, 0.7, 2], [3.4, -0.72, 2]]) b.box(M.beamH, x, 5.55, ZW + 0.06, w * 1.22, 0.2, 0.2, { rz: r });
  // Techo: viguetas hacia la cámara y viga maestra
  const low = new Batch(), high = new Batch(); // techo normal / nave alta para marcos verticales (móvil)
  for (let i = -4; i <= 4; i++) low.box(M.beamV, i * 2.1, 6.55, 2, 0.34, 0.42, 14.6).box(M.beamH, i * 2.1, 6.54, 2, 0.34, 0.01, 14.6, { rx: Math.PI, skip: 'fblr' });
  b.box(M.beamH, 0, 6.15, -1.2, XW * 2, 0.42, 0.46, { uo: 0 }); low.box(M.panel, 0, 6.95, 2, XW * 2, 0.1, 14.6, { rx: Math.PI, skip: 'fblr' }); low.box(M.beamH, 0, 6.14, -1.2, XW * 2, 0.01, 0.46, { rx: Math.PI, skip: 'fblr' }).box(M.beamH, 0, 6.25, 4, XW * 2, 0.36, 0.46, { uo: 0 });
  high.box(M.plaster, 0, 7.4, ZW - 0.2, XW * 2, 6.6, 0.4, { uo: 0.3 }).box(M.beamH, 0, 9.5, ZW + 0.12, XW * 2, 0.34, 0.36, { uo: 0.4 }).box(M.iron, 0.2, 6, -0.9, 0.07, 9, 0.07);
  for (const x of [-6.6, -4.45, -2.1, 2.42, 4.42, 6.6]) high.box(M.beamV, x, 7.4, ZW + 0.1, 0.32, 6.6, 0.3);
  for (const [x, z] of [[-3.3, 0.72], [3.45, -0.72]]) high.box(M.beamH, x, 8.2, ZW + 0.06, 2.7, 0.2, 0.2, { rz: z }).box(M.beamH, x, 10.7, ZW + 0.06, 2.7, 0.2, 0.2, { rz: -z });
  for (const z of [-2.6, 0.6]) for (const s of [-1, 1]) high.box(M.beamH, s * 4.4, 9.6, z, 10.6, 0.4, 0.4, { rz: s * -0.62 }); // cerchas a dos aguas
  high.box(M.beamH, 0, 8.6, -2.6, XW * 2, 0.36, 0.36, { uo: 0.1 }).box(M.beamV, 0.16, 8.8, -2.6, 0.32, 4, 0.32);
  for (const s of [-1, 1]) for (let i = 0; i < 2; i++) { const px = s * (1.35 + i * 1.5), m = (i + (s > 0)) % 2 ? M.red : M.blue; high.box(m, px, 7.1, -2.36, 0.62, 1.5, 0.05).box(m, px, 6.95, -2.36, 0.44, 0.44, 0.05, { rz: Math.PI / 4 }).box(M.gold, px, 8.5, -2.34, 0.8, 0.07, 0.09).box(M.gold, px, 7.7, -2.32, 0.24, 0.24, 0.04, { rz: Math.PI / 4 }); } // gallardetes
  barrel(high, M, 3.0, 0, 8.6, 1.25); crate(high, M, -2.9, 0, 9.0, 1.0, 0.3); mug(high, M, 2.8, 1.25, 8.6); bottle(high, M.wine, 3.15, 1.25, 8.6, 1.4); crate(high, M, -2.95, 1.0, 9.0, 0.6, -0.2);
  for (const s of [-1, 1]) b.box(M.beamH, s * 7.7, 5.5, -1.2, 2.2, 0.26, 0.3, { rz: s * 0.7 });

  // Chimenea
  const FX = -6.45, FZ = -4.45;
  for (const s of [-1, 1]) { b.box(M.stone, FX + s * 1.42, 0, ZW + 0.7, 0.86, 2.15, 1.4); b.box(M.block, FX + s * 1.42, 0, ZW + 0.78, 1.0, 0.26, 1.5); b.box(M.block, FX + s * 1.42, 1.95, ZW + 0.8, 1.0, 0.24, 1.56); }
  b.box(M.soot, FX, 0, ZW + 0.12, 2.1, 2.4, 0.1); for (const s of [-1, 1]) b.box(M.soot, FX + s * 0.98, 0, ZW + 0.7, 0.05, 2.1, 1.3);
  for (let i = 0; i < 9; i++) { const a = Math.PI * (i + 0.5) / 9; b.box(M.block, FX + Math.cos(a) * 1.08, 1.42 + Math.sin(a) * 0.5, ZW + 1.36, 0.42, 0.42, 0.2, { rz: a - Math.PI / 2, uo: i * 0.13 }); }
  b.box(M.stone, FX, 1.98, ZW + 0.66, 2.0, 0.3, 1.32);
  b.box(M.beamH, FX, 2.2, ZW + 0.86, 4.0, 0.24, 1.72);                                                   // repisa
  for (let i = 0; i < 5; i++) b.box(M.stone, FX, 2.44 + i * 1.0, ZW + 0.6 - i * 0.07, 3.0 - i * 0.26, 1.0, 1.2 - i * 0.14, { uo: i * 0.25 }); // campana
  b.box(M.block, FX, 0, ZW + 1.9, 3.9, 0.1, 1.2);                                                     // solera
  cyl(b, M.beamV, FX - 0.1, -0.12, FZ + 0.12, 0.12, 0.12, 1.3, 8, { rz: 1.5 }); cyl(b, M.beamV, FX + 0.1, 0.02, FZ - 0.15, 0.11, 0.11, 1.2, 8, { rz: 1.72 }); cyl(b, M.beamV, FX, 0.12, FZ, 0.1, 0.1, 1.0, 8, { rz: 1.2 });
  b.box(M.ember, FX, 0.1, FZ, 1.1, 0.07, 0.42);
  for (const s of [-1, 1]) { b.box(M.iron, FX + s * 0.7, 0.1, FZ + 0.45, 0.08, 0.6, 0.08); cyl(b, M.gold, FX + s * 0.7, 0.68, FZ + 0.45, 0.08, 0.08, 0.12, 8); }
  for (const [x, z, s] of [[-0.34, 0.05, 0.75], [0.36, 0.02, 0.8], [0.02, 0.16, 1.0], [0.05, -0.1, 0.85]]) addFlame(scene, FX + x, 0.14, FZ + z, s);
  // Trofeo sobre la campana: escudo y espadas cruzadas
  const TZ = ZW + 1.3;
  for (const s of [-1, 1]) { b.box(M.iron, FX, 2.9, TZ, 0.1, 1.7, 0.06, { rz: s * 0.85 }); b.box(M.gold, FX + s * 0.48, 3.28, TZ + 0.02, 0.34, 0.08, 0.08, { rz: s * 0.85 }); }
  cyl(b, M.red, FX, 3.68, TZ + 0.02, 0.46, 0.46, 0.12, 16, { rx: Math.PI / 2 }); cyl(b, M.gold, FX, 3.68, TZ + 0.05, 0.5, 0.5, 0.06, 16, { rx: Math.PI / 2, cap: false }); cyl(b, M.gold, FX, 3.68, TZ + 0.12, 0.14, 0.17, 0.12, 10, { rx: Math.PI / 2 });
  candle(FX - 1.7, 2.44, ZW + 1.4, 0.28); candle(FX - 1.45, 2.44, ZW + 1.3, 0.16); candle(FX + 1.7, 2.44, ZW + 1.4, 0.22);
  mug(b, M, FX + 1.2, 2.44, ZW + 1.4); bottle(b, M.green, FX - 1.05, 2.44, ZW + 1.35); bottle(b, M.amber, FX + 0.95, 2.44, ZW + 1.3, 0.8);
  for (let i = 0; i < 9; i++) cyl(b, M.oakV, FX + 2.0 + (i % 3) * 0.0 , 0.06 + (i / 3 | 0) * 0.2, ZW + 0.7 + (i % 3) * 0.24, 0.1, 0.1, 0.01, 8); // (tapas) leña
  for (let i = 0; i < 6; i++) cyl(b, M.beamV, FX + 2.33 + (i > 2 ? (i > 4 ? 0 : 0) : 0), (i < 3 ? 0.1 : i < 5 ? 0.3 : 0.5) - 0.3, ZW + 0.55 + (i < 3 ? i * 0.24 : i < 5 ? 0.12 + (i - 3) * 0.24 : 0.24), 0.12, 0.12, 0.62, 8, { rz: Math.PI / 2 });

  // Tablón de encargos
  const BX = -3.08; b.box(M.panel, BX, 2.0, ZW + 0.14, 2.2, 1.75, 0.1);
  for (const s of [-1, 1]) b.box(M.beamV, BX + s * 1.12, 1.88, ZW + 0.2, 0.16, 2.0, 0.2);
  b.box(M.beamH, BX, 1.88, ZW + 0.2, 2.4, 0.16, 0.2).box(M.beamH, BX, 3.7, ZW + 0.2, 2.5, 0.18, 0.24).box(M.oak, BX, 3.88, ZW + 0.3, 2.75, 0.09, 0.5, { rx: 0.35 });
  for (const [i, x, y, r] of [[0, -0.75, 2.85, 0.06], [1, -0.2, 2.95, -0.08], [2, 0.36, 2.8, 0.04], [3, 0.8, 2.98, -0.05], [4, -0.62, 2.12, -0.06], [5, 0.02, 2.15, 0.09], [6, 0.66, 2.08, -0.03]]) {
    b.box(M.paper, BX + x, y, ZW + 0.21 + i * 0.004, 0.44, 0.58, 0.02, { rz: r, uo: 0 }); b.box(i % 2 ? M.gold : M.red, BX + x, y + 0.5, ZW + 0.24, 0.06, 0.06, 0.05);
  }

  // Estandarte
  const ban = billboard(bannerTexture(accent, era), 1.5, 2.85, { emissive: 0.12, cast: false }), bg = new THREE.PlaneGeometry(1.5, 2.85, 8, 12);
  ban.geometry.dispose(); ban.geometry = bg; ban.position.set(-0.8, 2.95, ZW + 0.42); scene.add(ban);
  cyl(b, M.gold, -0.8, 3.42, ZW + 0.42, 0.045, 0.045, 1.85, 8, { rz: Math.PI / 2 }); for (const s of [-1, 1]) { b.box(M.gold, -0.8 + s * 0.95, 4.26, ZW + 0.42, 0.13, 0.17, 0.13, { rz: 0.78 }); b.box(M.iron, -0.8 + s * 0.6, 4.3, ZW + 0.28, 0.05, 0.4, 0.05); }

  // Ventana y noche
  const wx = (WIN[0] + WIN[1]) / 2, ww = WIN[1] - WIN[0], wh = WIN[3] - WIN[2];
  for (const x of WIN.slice(0, 2)) b.box(M.oakV, x, WIN[2], ZW + 0.08, 0.14, wh, 0.34); b.box(M.oak, wx, WIN[3], ZW + 0.08, ww + 0.3, 0.15, 0.36); b.box(M.oak, wx, WIN[2] - 0.1, ZW + 0.2, ww + 0.45, 0.12, 0.6);
  b.box(M.beamV, wx, WIN[2], ZW - 0.14, 0.08, wh, 0.08).box(M.beamH, wx, WIN[2] + wh * 0.5, ZW - 0.14, ww, 0.08, 0.08); for (const q of [0.25, 0.75]) { b.box(M.iron, WIN[0] + ww * q, WIN[2], ZW - 0.16, 0.035, wh, 0.04); b.box(M.iron, wx, WIN[2] + wh * q, ZW - 0.16, ww, 0.035, 0.04); }
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 3.4), new THREE.MeshBasicMaterial({ map: nightTexture(), color: new THREE.Color(1.5, 1.7, 2.1), fog: false })); sky.position.set(wx + 0.02, 3.1, ZW - 0.75); scene.add(sky);
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) b.box(M.red, wx + s * (ww / 2 + 0.08 + i * 0.12), WIN[2] - 0.35, ZW + 0.3 + (i % 2) * 0.06, 0.13, wh + 0.45, 0.08); // cortinas
  cyl(b, M.gold, wx, WIN[3] - 0.95, ZW + 0.36, 0.035, 0.035, ww + 1, 6, { rz: Math.PI / 2 });
  cyl(b, M.red, wx + 0.5, WIN[2] + 0.02, ZW + 0.26, 0.13, 0.09, 0.2, 8); for (let i = 0; i < 6; i++) b.box(M.green, wx + 0.5 + (hash(i, 4) - 0.5) * 0.24, WIN[2] + 0.2, ZW + 0.26 + (hash(i, 5) - 0.5) * 0.1, 0.05, 0.2 + hash(i, 6) * 0.2, 0.05, { rz: (hash(i, 7) - 0.5) * 0.9 });
  const shafts = [[1.75, 6.4, 0.3, 0, 0], [1.2, 5.6, 0.2, 0.5, 0.8]].map(([w, h, o, dx, dz]) => { const s = lightShaft(w, h, 0x7fb2ff, o, 0.4); s.position.set(wx + 0.85 + dx, 1.72, ZW + 1.0 + dz); scene.add(s); return s; });
  const patch = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 2.1), new THREE.MeshBasicMaterial({ map: patchTexture(), color: new THREE.Color(0.3, 0.52, 1.05), transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
  patch.geometry.applyMatrix4(new THREE.Matrix4().set(1, -0.55, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1)); patch.rotation.x = -Math.PI / 2; patch.position.set(wx + 1.35, 0.025, -2.7); scene.add(patch);

  // Escalera que sube tras un arco de piedra
  const sx = (ST[0] + ST[1]) / 2, sw = ST[1] - ST[0];
  for (let i = 0; i < 9; i++) { b.box(M.oak, sx, i * 0.33, ZW - 0.1 - i * 0.36, sw, 0.33, 0.4, { uo: i * 0.13 }); b.box(M.red, sx, 0.005 + i * 0.33, ZW + 0.005 - i * 0.36, sw * 0.5, 0.33, 0.2); }
  for (const s of [-1, 1]) { b.box(M.stone, sx + s * (sw / 2 + 0.2), 0, ZW - 1.9, 0.4, 6.4, 3.6); b.box(M.block, sx + s * (sw / 2 + 0.1), 0, ZW + 0.12, 0.28, ST[2] - 0.35, 0.34); }
  b.box(M.stone, sx, 2.9, ZW - 3.6, sw + 0.4, 3.4, 0.2);
  for (let i = 0; i < 8; i++) { const a = Math.PI * (i + 0.5) / 8; b.box(M.block, sx + Math.cos(a) * (sw / 2 + 0.1), ST[2] - 0.62 + Math.sin(a) * 0.5, ZW + 0.14, 0.38, 0.36, 0.32, { rz: a - Math.PI / 2, uo: i * 0.2 }); }

  // Barra, estantería y altillo
  const CX = 6.75, CZ = -2.55;
  b.box(M.oakV, CX, 0, CZ, 4.1, 1.08, 0.66); b.box(M.beamH, CX, 1.08, CZ + 0.03, 4.4, 0.13, 0.94); b.box(M.beamH, CX, 0, CZ + 0.06, 4.2, 0.16, 0.72); b.box(M.oakV, 4.95, 0, CZ - 0.75, 0.5, 1.08, 1.0); b.box(M.beamH, 4.92, 1.08, CZ - 0.8, 0.74, 0.13, 1.2);
  for (let i = 0; i < 5; i++) b.box(M.beamV, 4.78 + i * 0.985, 0.1, CZ + 0.34, 0.13, 0.98, 0.09); b.box(M.gold, CX, 0.26, CZ + 0.56, 4.0, 0.05, 0.05); for (let i = 0; i < 4; i++) b.box(M.gold, 5.0 + i * 1.18, 0.25, CZ + 0.46, 0.05, 0.05, 0.2);
  b.box(M.panel, CX, 1.2, ZW + 0.1, 4.1, 2.75, 0.1);
  for (const y of [1.55, 2.3, 3.05]) b.box(M.oak, CX, y, ZW + 0.36, 4.1, 0.09, 0.46); for (const x of [4.75, 6.08, 7.42, 8.68]) b.box(M.beamV, x, 1.2, ZW + 0.34, 0.12, 2.7, 0.5);
  const GL = [M.green, M.amber, M.wine, M.azure];
  for (const [row, y] of [1.64, 2.39, 3.14].entries()) for (let x = 4.98; x < 8.6; x += 0.225) {
    if (Math.abs(x - 6.08) < 0.13 || Math.abs(x - 7.42) < 0.13 || rng() < 0.12) continue;
    if (row === 1 && x > 6.1 && x < 7.4) { if (Math.round(x * 4.4) % 2) mug(b, M, x, y, ZW + 0.4); continue; }
    bottle(b, GL[rng() * 4 | 0], x, y, ZW + 0.34 + rng() * 0.1, 0.92 + rng() * 0.3);
  }
  for (const x of [5.45, 6.55, 7.65]) { barrel(b, M, x, 0.62, ZW + 0.95, 0.85, true); b.box(M.beamH, x, 0.45, ZW + 0.9, 0.8, 0.16, 0.7); }
  mug(b, M, 5.95, 1.21, CZ + 0.15); mug(b, M, 6.2, 1.21, CZ + 0.02); mug(b, M, 8.1, 1.21, CZ + 0.1); bottle(b, M.wine, 7.75, 1.21, CZ + 0.05); bottle(b, M.amber, 7.95, 1.21, CZ - 0.12, 0.85);
  candle(5.15, 1.21, CZ + 0.05, 0.24); candle(7.35, 1.21, CZ + 0.2, 0.16);
  for (const x of [5.55, 6.75, 7.95]) stool(b, M, x, CZ + 1.12, 0.72);
  b.box(M.oak, CX + 0.1, 4.0, ZW + 0.95, 4.5, 0.16, 1.9); b.box(M.beamH, CX + 0.1, 3.84, ZW + 1.86, 4.5, 0.36, 0.2, { uo: 0.2 }); for (let i = 0; i < 6; i++) b.box(M.beamV, 4.85 + i * 0.76, 3.72, ZW + 0.95, 0.15, 0.22, 1.7);
  b.box(M.beamV, 4.66, 0, ZW + 1.86, 0.26, 5.2, 0.26);
  for (let i = 0; i < 13; i++) b.box(i % 4 ? M.oakV : M.beamV, 4.68 + i * 0.35, 4.16, ZW + 1.86, i % 4 ? 0.08 : 0.15, 0.86, i % 4 ? 0.08 : 0.15); b.box(M.oak, CX + 0.1, 5.02, ZW + 1.86, 4.5, 0.11, 0.2);
  barrel(b, M, 5.5, 4.16, ZW + 0.7, 0.95); barrel(b, M, 6.45, 4.16, ZW + 0.6, 0.85); crate(b, M, 7.6, 4.16, ZW + 0.8, 0.8, 0.2);
  // Jarras colgadas y farol del altillo
  for (let i = 0; i < 5; i++) cyl(b, M.gold, 5.35 + i * 0.27, 3.52, ZW + 1.86, 0.08, 0.09, 0.2, 8);
  lantern(b, M, 7.2, 2.95, ZW + 1.95); addFlame(scene, 7.2, 3.05, ZW + 1.95, 0.24, true);

  // Mesas, taburetes y vajilla
  b.box(M.rug, 0, 0, 0.75, 6.5, 0.035, 3.83, { uo: 0, skip: 'b' }); b.box(M.rug2, FX + 0.35, 0, -2.35, 3.5, 0.03, 2.0, { uo: 0, skip: 'b' });
  table(b, M, 0, 0.7, 1.2); candle(0.12, 0.96, 0.62, 0.26); mug(b, M, -0.62, 0.96, 0.8); mug(b, M, 0.7, 0.96, 0.9); bottle(b, M.wine, -0.22, 0.96, 0.4);
  b.box(M.paper, 0.18, 0.96, 1.18, 0.62, 0.02, 0.5, { ry: 0.2, uo: 0 }); cyl(b, M.gold, -0.42, 0.96, 1.25, 0.17, 0.12, 0.05, 10); cyl(b, M.wine, -0.42, 1.0, 1.25, 0.07, 0.09, 0.1, 7);
  table(b, M, -5.0, 1.7, 0.95, 0.8); candle(-4.9, 0.9, 1.55, 0.2); mug(b, M, -5.4, 0.9, 1.75); mug(b, M, -4.55, 0.9, 1.95); stool(b, M, -3.85, 2.3); stool(b, M, -6.3, 2.1);
  // Almacén: cofres, cajas y barriles
  barrel(b, M, 7.55, 0, 0.3, 1.15); barrel(b, M, 6.65, 0, 0.0, 1.05); crate(b, M, 7.7, 0, 1.45, 1.0, 0.12); crate(b, M, 7.75, 1.0, 1.4, 0.7, -0.3); barrel(b, M, 7.6, 1.15, 0.3, 0.7);
  chest(b, M, 6.05, 1.35, -0.22, 1.1, 0, true); chest(b, M, 6.95, 2.75, -0.5, 0.95); crate(b, M, 5.35, 0, 0.35, 0.62, 0.5);
  for (const [i, c] of [M.red, M.blue, M.wax].entries()) cyl(b, c, 5.3 + i * 0.05, 0.62 + i * 0.13, 0.35, 0.09, 0.09, 0.6, 8, { rz: Math.PI / 2 - 0.06 * i });
  for (const [x, r] of [[8.35, 0.16], [8.2, 0.1]]) b.box(M.iron, x, 0, 1.0, 0.07, 2.6, 0.07, { rz: r });
  // Apliques y tapiz en las paredes laterales
  lantern(b, M, -4.42, 3.2, ZW + 0.6); b.box(M.iron, -4.42, 3.75, ZW + 0.42, 0.06, 0.06, 0.5); addFlame(scene, -4.42, 3.3, ZW + 0.6, 0.2, true);
  // Primer plano desenfocado
  b.box(M.beamV, -6.0, -0.7, 6.6, 0.5, 9, 0.5); table(b, M, -4.35, 6.5, 1.0, 0.75); candle(-4.0, 0.85, 6.2, 0.3); bottle(b, M.green, -4.45, 0.85, 6.4, 1.5); mug(b, M, -3.8, 0.85, 6.6);
  barrel(b, M, 4.9, 0, 6.3, 1.2); barrel(b, M, 5.95, 0, 5.9, 1.3); bottle(b, M.amber, 4.8, 1.2, 6.4, 1.4); mug(b, M, 5.1, 1.2, 6.5);
  const lowG = low.build(), highG = high.build(); highG.visible = false; scene.add(b.build(), lowG, highG);

  // Lámpara de rueda (cuelga y se mece)
  const cb = new Batch(), ch = new THREE.Group(); ch.position.set(0.2, 6.3, -0.9);
  cb.geo(M.beamH, new THREE.TorusGeometry(1.25, 0.09, 6, 28), M4.makeRotationX(Math.PI / 2).setPosition(0, -1.55, 0), [3, 0.2]); cb.geo(M.iron, new THREE.TorusGeometry(1.25, 0.1, 4, 28), M4.makeRotationX(Math.PI / 2).setPosition(0, -1.63, 0), [6, 0.2]);
  cb.box(M.beamH, 0, -1.6, 0, 2.5, 0.1, 0.13).box(M.beamH, 0, -1.6, 0, 0.13, 0.1, 2.5); cyl(cb, M.iron, 0, -1.7, 0, 0.16, 0.1, 0.3, 8); cb.box(M.iron, 0, -1.4, 0, 0.07, 1.6, 0.07);
  for (const s of [-1, 1]) cb.box(M.iron, s * 0.62, -1.08, 0, 0.04, 0.04 + 0, 1.0 * 0 + 0.04).box(M.iron, s * 0.61, -1.52, 0, 0.035, 1.05, 0.035, { rz: s * 0.95 });
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + 0.2, x = Math.cos(a) * 1.25, z = Math.sin(a) * 1.25; cyl(cb, M.iron, x, -1.52, z, 0.12, 0.06, 0.06, 8); cb.box(M.wax, x, -1.46, z, 0.09, 0.22, 0.09); addFlame(ch, x, -1.23, z, 0.19); }
  const cg = glowSprite(0xffb060, 5, 0.13); cg.position.y = -1.3; ch.add(cg); ch.add(cb.build({ cast: false })); scene.add(ch);

  // Gato dormido junto al fuego
  const cat = billboard(catTexture(), 0.95, 0.48, { emissive: 0.1 }); cat.position.set(FX + 1.15, 0.03, -2.35); scene.add(cat);

  // Sombras de contacto y charcos de luz: dos mallas instanciadas
  shades.push([0, 0.7, 3.1, 2.6], [-5, 1.7, 2.5, 2.1], [6.9, 1.3, 4.2, 4.6], [CX, CZ + 0.4, 5.6, 2.2], [FX, -3.6, 5, 1.4], [cat.position.x, cat.position.z, 1.3, 0.5], [6.1, 1.5, 1.9, 1.4], [7, 2.9, 1.8, 1.3], [CX, CZ + 1.15, 4, 0.9]);
  pools.push([0.1, 0.99, 0.65, 2.6, 0.5], [-4.9, 0.92, 1.55, 1.9, 0.5], [FX, 0.12, -3.2, 3.6, 0.55], [7.35, 1.22, CZ, 1.6, 0.4], [5.15, 1.22, CZ, 1.6, 0.4], [6.05, 0.9, 1.4, 1.8, 0.5]);
  const inst = (list, mat, f) => { const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mat, list.length), o = new THREE.Object3D(); list.forEach((q, i) => { f(o, q, i, m); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.frustumCulled = false; scene.add(m); return m; };
  inst(shades, new THREE.MeshBasicMaterial({ map: glowTexture(), color: 0x000000, transparent: true, opacity: 0.8, depthWrite: false }), (o, [x, z, w, d]) => { o.position.set(x, 0.042, z); o.scale.set(w, 1, d); });
  const poolMesh = inst(pools, new THREE.MeshBasicMaterial({ map: glowTexture(), color: 0xff9440, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false }), (o, [x, y, z, s]) => { o.position.set(x, y, z); o.scale.setScalar(s); });

  // ---------- Luces: 1 foco con sombra (fuego) + 5 puntuales ----------
  scene.add(new THREE.HemisphereLight(0x9690c8, 0x5a3a30, 1.1));
  const moon = new THREE.DirectionalLight(0x86b0ff, 0.75); moon.position.set(2, 6, -7); scene.add(moon);
  const fire = new THREE.SpotLight(0xff8f48, 170, 24, 1.12, 0.7, 1.55); fire.position.set(FX + 0.3, 2.3, -3.1); fire.target.position.set(0.4, 0.4, 0.9);
  fire.castShadow = true; fire.shadow.mapSize.setScalar(Math.min(1024, stage.shadowSize)); fire.shadow.camera.near = 0.4; fire.shadow.camera.far = 20; fire.shadow.bias = -0.002; fire.shadow.normalBias = 0.04; fire.shadow.radius = 4;
  scene.add(fire, fire.target);
  const P = (c, i, d, x, y, z, k = 1.7) => { const l = new THREE.PointLight(c, i, d, k); l.position.set(x, y, z); l.userData = { i, s: x * 3.1 }; scene.add(l); return l; };
  const pts = [P(0xff8440, 24, 9, FX, 1.1, -3.1), P(0xffcc9c, 62, 20, 0.2, 4.5, 4.2), P(0xffb472, 15, 8, 7.0, 2.75, -2.9), P(0xffb878, 20, 6, sx, 3.9, ZW - 2.0), P(0xffb070, 5, 6, -4.2, 3.3, ZW + 1.3)];

  // Partículas: motas cálidas, polvo en el rayo de luna y chispas
  const dust = motes(70, [16, 6, 8], 0xffc98a, { size: 0.03, speed: [0.05, 0.05, 0], opacity: 0.6 });
  const moonDust = motes(34, [2.4, 4, 1.6], 0x9fc4ff, { size: 0.035, speed: [0.03, -0.05, 0], opacity: 0.9 }); moonDust.position.set(wx + 1, 0.1, ZW + 1.4);
  const sparks = motes(26, [1.3, 2.4, 0.7], 0xff9a40, { size: 0.045, speed: [0.05, 0.85, 0], opacity: 1.6 }); sparks.position.set(FX, 0.2, FZ + 0.4);
  scene.add(dust, moonDust, sparks);
  // Brillo del punto señalado por el cursor
  const focusGlow = glowSprite(0xffd890, 4.2, 0); focusGlow.renderOrder = 5; scene.add(focusGlow);

  const base = V(0, 5.5, 17.2), look = V(0, 2.12, 0), ptr = { x: 0, y: 0 }, cur = { x: 0, y: 0 }; let k = 1, lift = 0, tall = false;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1;
  const pose = (dx, dy, pan = 0) => { camera.position.set(base.x + dx + pan, base.y * (1 + (k - 1) * 0.3) + dy, base.z * k); camera.lookAt(look.x + dx * 0.25 + pan, look.y + lift, look.z); camera.updateMatrixWorld(); };
  const bp = bg.attributes.position, bx0 = bp.array.slice();

  return {
    scene, camera, focusGlow, get tall() { return tall; },
    look: { focus: 17, range: 3.4, falloff: 8, blur: 0.012, tilt: 1.0, bloom: 0.42, bloomThreshold: 1.0, exposure: 1.06, saturation: 1.0, contrast: 1.01, vignette: 0.7, shadowTint: 0xd8d6ff, highTint: 0xfff0d8 },
    // Puntos del decorado a los que se enganchan los botones y su brillo
    anchors: {
      dungeon: { at: V(BX, 4.12, ZW + 0.4), glow: V(BX, 2.9, ZW + 0.7) }, recruit: { at: V(6.75, 0.25, CZ + 0.8), glow: V(6.7, 1.9, CZ) },
      heroes: { at: V(0, 0.0, 2.55), glow: V(0, 1.2, 1.2) }, era: { at: V(-0.8, 1.5, ZW + 0.5), glow: V(-0.8, 3.1, ZW + 0.8) },
      guild: { at: V(FX, 2.6, ZW + 1.7), glow: V(FX, 0.9, -3.2) }, inventory: { at: V(6.4, 0.0, 3.0), glow: V(6.4, 0.9, 2) },
    },
    // Zonas intransitables: [x, z, radio] y cajas [x0, x1, z0, z1]
    blocked: (x, z) => x < -6.9 || x > 6.2 || z < -4.35 || z > 3.0 || [[0, 0.5, 2.55], [-5, 1.6, 1.75], [-3.85, 2.3, 0.7], [-4.0, -2.6, 1.15]].some(([a, c, r]) => Math.hypot(x - a, z - c) < r)
      || [[-9, -4.3, -6, -1.4], [4.1, 9, -6, -0.75], [4.5, 9, -0.4, 4], [-2.3, 2.3, 0, 4]].some(([a, c, d, e]) => x > a && x < c && z > d && z < e),
    pointer(x, y) { ptr.x = x * calm; ptr.y = y * calm; },
    rest() { pose(0, 0); }, // cámara en reposo para calcular la disposición de los botones
    tick(dt, t) {
      flameTime.value = t;
      cur.x += (ptr.x - cur.x) * Math.min(1, dt * 2.5); cur.y += (ptr.y - cur.y) * Math.min(1, dt * 2.5);
      pose(cur.x * 0.75 + Math.sin(t * 0.23) * 0.22 * calm, -cur.y * 0.3 + Math.sin(t * 0.31) * 0.08 * calm, tall ? cur.x * 2.6 + Math.sin(t * 0.16) * 1.7 * calm : 0); // en vertical la cámara recorre la sala
      const fl = 0.86 + 0.08 * Math.sin(t * 9.7) + 0.06 * Math.sin(t * 21.3 + 1) + 0.05 * Math.sin(t * 3.1);
      fire.intensity = 170 * fl; fire.position.x = FX + 0.3 + Math.sin(t * 7) * 0.03; fire.position.y = 2.3 + Math.sin(t * 8.3) * 0.03;
      pts.forEach((l, i) => { l.intensity = l.userData.i * (i ? 0.95 + 0.05 * Math.sin(t * 8 + l.userData.s) : fl); });
      poolMesh.material.opacity = 0.34 + 0.08 * fl; ch.rotation.z = Math.sin(t * 0.7) * 0.012; ch.rotation.x = Math.sin(t * 0.53) * 0.01;
      cat.scale.y = 1 + Math.sin(t * 1.7) * 0.03; shafts.forEach((s, i) => { s.material.opacity = s.userData.base * (0.88 + 0.12 * Math.sin(t * 0.5 + i * 2)); });
      for (let i = 0; i < bp.count; i++) { const y = bx0[i * 3 + 1], q = (1.425 - y) / 2.85; bp.array[i * 3 + 2] = Math.sin(t * 1.3 + y * 2.2 + bx0[i * 3] * 1.5) * 0.06 * q; } bp.needsUpdate = true; bg.computeVertexNormals();
      const h = stage.canvas.height; dust.userData.tick(dt, 0, h); moonDust.userData.tick(dt, 0, h); sparks.userData.tick(dt, 0, h);
      this.look.focus = camera.position.distanceTo(look) - 0.4;
    },
    resize(aspect) { tall = aspect < 1; lowG.visible = !tall; highG.visible = tall; k = tall ? Math.min(1.6, 1.25 / aspect ** 0.4) : Math.min(1.42, Math.max(1, (1.92 / aspect) ** 0.6)); lift = tall ? 0.9 : (k - 1) * 0.6; pose(0, 0); },
    dispose() { scene.traverse(o => { if (o.isSprite || (o.material?.isMeshBasicMaterial && o.material.transparent) || o.isPoints) o.material.dispose(); }); fire.shadow.dispose?.(); disposeScene(scene); },
  };
}

function lantern(b, M, x, y, z) {
  b.box(M.iron, x, y, z, 0.32, 0.07, 0.32).box(M.iron, x, y + 0.46, z, 0.34, 0.07, 0.34).box(M.iron, x, y + 0.53, z, 0.18, 0.1, 0.18).box(M.iron, x, y + 0.63, z, 0.03, 0.4, 0.03);
  for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.box(M.iron, x + i * 0.13, y + 0.07, z + j * 0.13, 0.035, 0.39, 0.035);
}
