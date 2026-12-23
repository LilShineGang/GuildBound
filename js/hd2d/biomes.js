// ============================================================
// HD-2D · biomas de mazmorra. Cada bioma define luz, niebla,
// etalonaje y un generador de tramos que se reciclan al avanzar.
// ============================================================
import * as THREE from '../vendor/three.module.min.js';
import { makePixelMaterial, brickPainter, flagPainter, plankPainter, rngFrom, hash, vnoise } from './textures.js';
import { Batch, flame, lightShaft, CHUNK } from './kit.js';
import { WILD_BIOMES } from './biomesWild.js';

const cache = {};
const once = (k, f) => cache[k] ??= f();

const R = { // rampas de color (oscuro → claro)
  crypt: ['#101118', '#1d202c', '#2e3342', '#444a5b', '#5f6574', '#80858f', '#a4a6aa', '#cbc9c4'],
  cryptWarm: ['#15131a', '#26222b', '#3a353f', '#534d55', '#706a6d', '#918a87', '#b3aaa1', '#d6cbbb'],
  moss: ['#101c14', '#1c3320', '#2c4d2a', '#446a34', '#658a42', '#8eac58'],
  wood: ['#1b0f0a', '#2f1a10', '#482a18', '#643d22', '#825431', '#a16f44', '#bd8d5c'],
  iron: ['#0d0e14', '#1a1c26', '#2a2d3a', '#414556', '#626779', '#8f94a3'],
  cloth: ['#2a0a14', '#4a1020', '#701a2a', '#952b33', '#b74840', '#d47a55'],
  gold: ['#3a2208', '#6b4312', '#a06c1e', '#d09a34', '#f0c95e', '#fff0a8'],
  bone: ['#3a3038', '#6d5f60', '#9c8c80', '#c6b79f', '#e8dcc0', '#fbf5e0'],
};

function cryptMats() {
  return once('crypt', () => ({
    wall: makePixelMaterial({ size: 96, ramps: [R.crypt, R.moss], paint: brickPainter({ bw: 24, bh: 12, seed: 1, mossAmt: 0.3 }), normal: 2 }),
    trim: makePixelMaterial({ size: 96, ramps: [R.cryptWarm, R.moss], paint: brickPainter({ bw: 32, bh: 16, seed: 8, mossAmt: 0.16, wear: 0.4 }), normal: 1.6 }),
    floor: makePixelMaterial({ size: 192, ramps: [R.cryptWarm, R.moss], paint: flagPainter({ size: 192, cell: 24, seed: 3, mossAmt: 0.27, wet: 0.75 }), normal: 1.7 }),
    wood: makePixelMaterial({ size: 96, ramps: [R.wood], paint: plankPainter({ seed: 4 }), normal: 1.4 }),
    iron: makePixelMaterial({ size: 24, ramps: [R.iron], paint: (x, y) => ({ v: 0.35 + hash(x, y, 2) * 0.3, h: hash(x, y, 2) * 0.5 }), rough: 0.45, metal: 0.6 }),
    gold: makePixelMaterial({ size: 24, ramps: [R.gold], paint: (x, y) => ({ v: 0.45 + hash(x, y, 2) * 0.35, h: hash(x, y, 2) * 0.4 }), rough: 0.35, metal: 0.5 }),
    bone: makePixelMaterial({ size: 24, ramps: [R.bone], paint: (x, y) => ({ v: 0.5 + hash(x, y, 2) * 0.4, h: hash(x, y, 2) * 0.4 }) }),
    cloth: makePixelMaterial({ w: 24, h: 65, ramps: [R.cloth, R.gold], normal: 1.2, paint: (x, y) => {
      const fold = Math.sin(x / 24 * Math.PI * 4 + Math.sin(y / 16)) * 0.5 + 0.5, border = x < 2 || x > 21 || y > 60;
      const cx = Math.abs(x - 11.5), cy = Math.abs(y - 26), emblem = (cx + cy < 8.6 && cx + cy > 6) || (cx < 1 && cy < 14) || (cx + cy < 3);
      return { v: 0.22 + fold * 0.42 + hash(x, y, 1) * 0.08, h: fold, ramp: border || emblem ? 1 : 0, r: 0.95 };
    } }),
    dark: Object.assign(new THREE.MeshBasicMaterial({ color: 0x030307 }), { userData: { unit: [1, 1], noCast: true } }),
  }));
}

function pillar(b, M, x, z, h = 6.4) {
  b.box(M.trim, x, 0, z, 1.35, 0.34, 1.35).box(M.trim, x, 0.34, z, 1.12, 0.2, 1.12);
  b.box(M.wall, x, 0.54, z, 0.86, h - 1.2, 0.86);
  b.box(M.trim, x, 2.5, z, 0.98, 0.16, 0.98);
  b.box(M.trim, x, h - 0.7, z, 1.08, 0.24, 1.08).box(M.trim, x, h - 0.46, z, 1.36, 0.46, 1.36);
}

function wallTorch(g, b, M, x, y, z, torches) {
  b.box(M.iron, x, y - 0.42, z, 0.12, 0.5, 0.1).box(M.iron, x, y - 0.06, z + 0.14, 0.34, 0.1, 0.3);
  b.box(M.wood, x, y - 0.3, z + 0.14, 0.12, 0.42, 0.12);
  const f = flame(0.46); f.position.set(x, y + 0.08, z + 0.17); g.add(f);
  torches.push({ pos: new THREE.Vector3(x, y + 0.45, z + 0.75), flame: f, seed: Math.random() * 9 });
}

function candles(g, b, M, x, y, z, rng) {
  const n = 2 + Math.floor(rng() * 4);
  for (let i = 0; i < n; i++) {
    const h = 0.1 + rng() * 0.22, cx = x + (rng() - 0.5) * 0.5, cz = z + (rng() - 0.5) * 0.3;
    b.box(M.bone, cx, y, cz, 0.09, h, 0.09);
    const f = flame(0.11); f.position.set(cx, y + h, cz); f.userData.glow.material.opacity = 0.2; g.add(f);
  }
}

// ---- Era 1: Catacumbas Olvidadas ----
function cryptChunk(i) {
  const M = cryptMats(), rng = rngFrom(i * 977 + 13), b = new Batch(), g = new THREE.Group(), torches = [];
  const C = CHUNK, zW = -3.6;
  b.box(M.floor, 0, -0.5, 0.6, C, 0.5, 9.4, { uo: 0, skip: 'blr' });
  b.box(M.trim, 0, 0, zW + 0.55, C, 0.18, 1.1, { uo: 0, skip: 'blr' });       // zócalo
  b.box(M.trim, 0, -0.9, 5.45, C, 1.0, 0.5, { uo: 0, skip: 'blr' });          // borde delantero
  // Pared con hornacinas en arco
  const kind = ['arch', 'window', 'coffin'];
  for (const [k, cx] of [[0, -3], [1, 3]]) {
    const type = kind[(i * 2 + k) % 3], nw = type === 'window' ? 1.5 : 2.5, nh = type === 'window' ? 1.7 : 3.1, ny = type === 'window' ? 2.3 : 0.18;
    const side = (C / 2 - nw) / 2;
    b.box(M.wall, cx - nw / 2 - side / 2, 0, zW - 0.4, side, 7.5, 0.8, { uo: 0, skip: 'b' });
    b.box(M.wall, cx + nw / 2 + side / 2, 0, zW - 0.4, side, 7.5, 0.8, { uo: 0.31, skip: 'b' });
    b.box(M.wall, cx, ny + nh, zW - 0.4, nw, 7.5 - ny - nh, 0.8, { uo: 0.1, skip: 'b' });
    if (ny > 1) b.box(M.wall, cx, 0, zW - 0.4, nw, ny, 0.8, { uo: 0.2, skip: 'b' });
    // dovelas del arco
    const steps = 9, r = nw / 2 + 0.12;
    for (let s = 0; s < steps; s++) {
      const a = Math.PI * (s + 0.5) / steps, ax = cx + Math.cos(a) * r, ay = ny + nh - r * 0.45 + Math.sin(a) * r * 0.75;
      b.box(M.trim, ax, ay - 0.2, zW + 0.06, 0.5, 0.42, 0.3, { rz: a - Math.PI / 2, uo: rng() });
    }
    for (const s of [-1, 1]) b.box(M.trim, cx + s * (nw / 2 + 0.1), ny, zW + 0.04, 0.3, nh - r * 0.45, 0.26, { uo: rng() });
    if (type === 'window') {
      b.box(M.trim, cx, ny - 0.18, zW + 0.12, nw + 0.7, 0.2, 0.5);
      for (let q = -2; q <= 2; q++) b.box(M.iron, cx + q * 0.3, ny, zW - 0.3, 0.07, nh, 0.07);
      b.box(M.iron, cx, ny + nh * 0.5, zW - 0.3, nw, 0.07, 0.08);
      const sky = new THREE.Mesh(new THREE.PlaneGeometry(nw, nh), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 0.85, 1.7), fog: false }));
      sky.position.set(cx, ny + nh / 2, zW - 0.78); g.add(sky);
      for (let q = 0; q < 2; q++) { const s = lightShaft(1.9, 7.6, 0x8fc4ff, 0.17 - q * 0.05, 0.42); s.position.set(cx + 1.25 + q * 0.3, 1.35, zW + 1.1 + q * 0.9); g.add(s); }
    } else {
      b.box(M.wall, cx, 0, zW - 1.5, nw, nh + 0.4, 0.2, { uo: 0.4, skip: 'b' });
      b.box(M.trim, cx, 0, zW - 0.75, nw, 0.2, 1.4, { uo: 0.4, skip: 'b' });
      if (type === 'coffin') {
        b.box(M.trim, cx, 0.2, zW - 0.55, 2.0, 0.62, 0.9, { uo: 0.7 }).box(M.wall, cx + 0.12, 0.82, zW - 0.5, 2.2, 0.2, 1.06, { ry: 0.09, uo: 0.2 });
        candles(g, b, M, cx - 0.4, 1.02, zW - 0.35, rng); candles(g, b, M, cx + 0.6, 1.02, zW - 0.35, rng);
      } else { // guardián de piedra
        b.box(M.trim, cx, 0.2, zW - 0.6, 1.3, 0.4, 0.9).box(M.wall, cx, 0.6, zW - 0.65, 0.86, 1.05, 0.55).box(M.trim, cx, 1.62, zW - 0.65, 1.1, 0.42, 0.6);
        b.box(M.wall, cx, 2.04, zW - 0.62, 0.46, 0.46, 0.46).box(M.trim, cx, 2.42, zW - 0.62, 0.56, 0.14, 0.56).box(M.iron, cx, 0.62, zW - 0.18, 0.13, 1.6, 0.09).box(M.iron, cx, 1.82, zW - 0.18, 0.5, 0.1, 0.1);
      }
    }
  }
  pillar(b, M, 0, zW + 0.35); pillar(b, M, C / 2, zW + 0.35);
  for (const px of [0, C / 2]) wallTorch(g, b, M, px, 2.75, zW + 0.82, torches);
  // Estandarte entre pilares
  for (const s of [-1, 1]) if (rng() < 0.75) {
    const bx = s * 1.15; b.box(M.iron, bx, 4.95, zW + 0.12, 1.1, 0.08, 0.1); b.box(M.cloth, bx, 2.25, zW + 0.1, 0.96, 2.7, 0.05, { uo: 0.0, skip: 'b' });
  }
  // Escombros, cascotes y vasijas
  for (let q = 0; q < 16; q++) {
    const back = rng() < 0.62, x = (rng() - 0.5) * C, z = back ? zW + 1.2 + rng() * 0.6 : 3.2 + rng() * 1.6, s = 0.1 + rng() * 0.3;
    b.box(rng() < 0.6 ? M.wall : M.trim, x, -0.02, z, s * 1.4, s, s * 1.1, { ry: rng() * 3, rz: (rng() - 0.5) * 0.4 });
  }
  for (let q = 0; q < 5; q++) { const x = (rng() - 0.5) * C, z = zW + 1.3 + rng() * 0.3; b.box(M.bone, x, 0.01, z, 0.34, 0.06, 0.07, { ry: rng() * 3 }).box(M.bone, x + 0.15, 0.01, z + 0.12, 0.2, 0.17, 0.18, { ry: rng() * 3 }); }
  if (rng() < 0.7) candles(g, b, M, -4.6 + rng(), 0.18, zW + 0.8, rng);
  if (i % 2) { // cajas y barril
    b.box(M.wood, 4.1, 0.18, zW + 1.0, 0.72, 0.72, 0.72, { ry: 0.25 }).box(M.wood, 4.75, 0.18, zW + 0.95, 0.55, 0.55, 0.55, { ry: -0.3 }).box(M.wood, 4.15, 0.9, zW + 0.95, 0.5, 0.5, 0.5, { ry: 0.6 });
  }
  // Primer plano desenfocado
  if (i % 2 === 0) { b.box(M.trim, -5.2, 0, 5.3, 1.1, 0.5, 1).box(M.wall, -5.2, 0.5, 5.3, 0.8, 1 + rng() * 0.5, 0.8); }
  else for (let q = 0; q < 4; q++) b.box(M.iron, 1 + q * 0.42, 0, 5.35, 0.09, 1 + hash(q, i) * 0.3, 0.09);
  g.add(b.build());
  return { group: g, torches };
}

export const BIOMES = {
  ...WILD_BIOMES,
  1: {
    chunk: cryptChunk, chunks: 5,
    fog: [0x0b0a18, 0.042], hemi: [0x5b6aa8, 0x2a1c22, 0.75],
    key: { color: 0x9cc0ff, intensity: 1.5, pos: [-5, 9, 2.5] }, rim: { color: 0x7fb0ff, intensity: 1.6, pos: [3, 5, -7] },
    torch: { color: 0xff9a52, intensity: 17, distance: 13 }, lantern: { color: 0xffd9ae, intensity: 15 },
    mist: [0x6d7cc0, 0.2], motes: { color: 0xffc27a, n: 90 },
    look: { bloom: 0.62, bloomThreshold: 0.8, exposure: 1.15, saturation: 1.0, contrast: 1.05, vignette: 0.85, shadowTint: 0xd4dcff, highTint: 0xfff3df },
  },
};
