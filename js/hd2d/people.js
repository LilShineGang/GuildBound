// ============================================================
// Personajes originales de Guildbound (héroes y parroquianos),
// pintados con la forja. Una hoja por personaje+rareza:
//   filas: 0 lateral · 1 frontal · 2 espalda
//   columnas: 0-3 reposo · 4-9 andar · 10-13 ataque · 14 herido
// ============================================================
import { Forge } from './forge.js';

export const FW = 48, FH = 52, COLS = 15;
const GY = 49; // línea de suelo

// La rareza recolorea tela y metal (misma base de dibujo)
const TIER = {
  common: { metal: 'iron', trim: 'bronze' }, uncommon: { metal: 'steel', trim: 'bronze' }, rare: { metal: 'steel', trim: 'steel' },
  epic: { metal: 'steel', trim: 'gold' }, legendary: { metal: 'gold', trim: 'gold' }, mythic: { metal: 'black', trim: 'red' },
};
const CLOTH = {
  warrior: { common: 'leather', uncommon: 'green', rare: 'blue', epic: 'violet', legendary: 'red', mythic: 'red' },
  mage: { common: 'teal', uncommon: 'green', rare: 'blue', epic: 'violet', legendary: 'red', mythic: 'black' },
  rogue: { common: 'black', uncommon: 'green', rare: 'blue', epic: 'violet', legendary: 'leather', mythic: 'black' },
  cleric: { common: 'cream', uncommon: 'white', rare: 'white', epic: 'white', legendary: 'white', mythic: 'pink' },
  ranger: { common: 'leather', uncommon: 'green', rare: 'teal', epic: 'violet', legendary: 'green', mythic: 'red' },
};

export function heroSpec(arch, rarity = 'common') {
  const t = TIER[rarity] ?? TIER.common, c = CLOTH[arch][rarity] ?? 'blue';
  return {
    warrior: { skin: 'skin', hair: 'brown', cut: 'short', body: 'plate', cloth: c, metal: t.metal, trim: t.trim, hat: 'helm', plume: c === 'red' ? 'cream' : 'red', cape: c, weapon: 'sword', shield: true },
    mage: { skin: 'skin', hair: 'ginger', cut: 'long', body: 'robe', cloth: c, metal: t.trim, trim: t.trim, hat: 'witch', weapon: 'staff', gem: c === 'violet' ? 'ice' : 'ember' },
    rogue: { skin: 'tan', hair: 'black', cut: 'short', body: 'leather', cloth: c, metal: t.metal, trim: t.trim, hat: 'hood', scarf: 'red', weapon: 'daggers' },
    cleric: { skin: 'skin', hair: 'blonde', cut: 'long', body: 'robe', cloth: c, over: rarity === 'mythic' ? 'red' : 'blue', metal: t.trim, trim: 'gold', hat: 'circlet', weapon: 'scepter', gem: 'gold' },
    ranger: { skin: 'dark', hair: 'brown', cut: 'tail', body: 'leather', cloth: c, metal: t.metal, trim: t.trim, hat: 'feather', cape: c, weapon: 'bow' },
  }[arch];
}

export const TOWNSFOLK = [
  { skin: 'skin', hair: 'ginger', cut: 'long', body: 'dress', cloth: 'green', over: 'cream', trim: 'bronze', metal: 'iron', prop: 'mug' },          // tabernera
  { skin: 'skin', hair: 'brown', cut: 'short', beard: true, body: 'tunic', cloth: 'leather', trim: 'bronze', metal: 'iron', prop: 'mug', wide: 1 },   // leñador
  { skin: 'tan', hair: 'black', cut: 'tail', body: 'tunic', cloth: 'violet', trim: 'gold', metal: 'iron', hat: 'feather', prop: 'lute' },             // barda
  { skin: 'dark', hair: 'grey', cut: 'short', beard: true, body: 'robe', cloth: 'blue', trim: 'gold', metal: 'gold' },                               // sabio
  { skin: 'tan', hair: 'blonde', cut: 'short', body: 'leather', cloth: 'red', trim: 'bronze', metal: 'steel', scarf: 'cream' },                       // mercenaria
  { skin: 'skin', hair: 'black', cut: 'long', body: 'dress', cloth: 'pink', over: 'white', trim: 'gold', metal: 'iron' },                             // vecina
  { skin: 'dark', hair: 'black', cut: 'short', body: 'plate', cloth: 'teal', trim: 'bronze', metal: 'iron', cape: 'teal' },                           // guardia
  { skin: 'skin', hair: 'grey', cut: 'long', body: 'robe', cloth: 'black', trim: 'steel', metal: 'steel', hat: 'hood' },                              // forastera
];

// ---------- Dibujo de un cuadro ----------
function drawFrame(S, view, P) {
  const f = new Forge(FW, FH), side = view === 'side', back = view === 'back';
  const cx = 22 + (P.lean ?? 0), hip = GY - 13 + P.bob, sh = hip - 11, hy = sh - 7; // cadera, hombros, centro de cabeza
  const w = S.wide ?? 0, robe = S.body === 'robe' || S.body === 'dress', sw = P.swing; // sw −1..1
  const flap = P.flap ?? 0;

  // --- capa y bufanda por detrás ---
  const cape = () => S.cape && (side
    ? f.poly([[cx - 3, sh - 1], [cx + 2, sh], [cx, hip + 5], [cx - 8 - flap * 3, hip + 8 - flap], [cx - 7, sh + 5]], S.cape, { folds: 1.6, seed: flap, light: -0.4 })
    : f.poly([[cx - 6, sh], [cx + 6, sh], [cx + 9, hip + 8], [cx - 9, hip + 8]], S.cape, { folds: 2.4, seed: flap, light: back ? 0 : -0.8 }));
  if (!back) cape();
  if (S.scarf && side) f.poly([[cx - 2, sh - 1], [cx - 9 - flap * 2, sh + 1 + flap * 2], [cx - 13 - flap * 2, sh + 4 - flap], [cx - 8, sh + 4], [cx - 2, sh + 3]], S.scarf, { fall: 0.3 });
  if (S.weapon === 'bow' && !back) f.limb(cx - 6, sh - 3, cx - 3, hip - 2, 2, 2, 'leather').px(cx - 7, sh - 6, 'white', 3).px(cx - 5, sh - 6, 'red', 3).px(cx - 6, sh - 5, 'wood', 3);

  // --- brazo trasero ---
  const armR = S.body === 'plate' ? 2.4 : 2, sleeve = S.body === 'plate' ? S.metal : S.body === 'leather' && S.hat === 'hood' ? S.cloth : robe || S.body === 'tunic' ? (S.over && S.body === 'dress' ? S.over : S.cloth) : S.cloth;
  const arm = (x, ang, front) => {
    const L1 = 5, L2 = 4.6, bend = P.bend ?? 0.25, ex = x + Math.sin(ang) * L1, ey = sh + 2 + Math.cos(ang) * L1, hx = ex + Math.sin(ang + bend) * L2, hy2 = ey + Math.cos(ang + bend) * L2;
    f.limb(x, sh + 2, ex, ey, armR, armR - 0.2, sleeve, { light: front ? 0.2 : -0.7 });
    f.limb(ex, ey, hx, hy2, armR - 0.2, robe ? armR + 0.5 : armR - 0.4, robe ? sleeve : S.body === 'plate' ? S.metal : 'leather', { light: front ? 0 : -0.7 });
    f.ball(hx + Math.sin(ang + bend) * 0.9, hy2 + Math.cos(ang + bend) * 0.9, 1.7, 1.7, S.body === 'plate' ? S.metal : S.skin, { light: front ? 0.2 : -0.5 });
    if (S.body === 'plate') f.ball(x, sh + 1.5, 3.2, 2.8, S.metal, { light: front ? 0.3 : -0.6 });
    return [hx + Math.sin(ang + bend), hy2 + Math.cos(ang + bend)];
  };
  let backHand, frontHand;
  if (side) backHand = arm(cx + 1.5, S.weapon === 'bow' && P.strike ? 1.45 : P.armB, false);
  if (side && S.weapon === 'daggers') blade(f, S, backHand, P.weapB ?? 1.2, 7);
  if (side && S.shield && P.guard) shield(f, S, backHand[0] + 1, backHand[1] - 1);
  if (S.weapon === 'bow' && side) bow(f, backHand[0] + 1, backHand[1], P.draw ?? 0);

  // --- piernas ---
  const legC = S.body === 'plate' ? S.metal : S.body === 'leather' ? 'black' : 'leather', boot = S.body === 'plate' ? S.metal : S.body === 'leather' ? 'leather' : 'brown';
  const leg = (x, s, front) => {
    const lift = Math.max(0, -Math.cos(P.phase + (front ? 0 : Math.PI))) * (P.walk ? 2.6 : 0), kx = x + s * (side ? 3 : 0.4) + (side && lift ? 1.2 : 0), ky = hip + 6 - lift * 0.4, fx = x + s * (side ? 5 : 0.3), fy = GY - 2 - lift;
    f.limb(x, hip, kx, ky, 2.8 + w * 0.3, 2.3, legC, { light: front ? 0 : -0.8 }).limb(kx, ky, fx, fy, 2.4, 2.1, boot, { light: front ? 0 : -0.8 });
    if (side) f.limb(fx - 0.5, GY - 0.8 - lift, fx + 2.6, GY - 0.6 - lift, 1.7, 1.4, boot, { light: front ? 0 : -0.8 }); else f.ball(fx, GY - 1 - lift, 2.6, 1.9, boot);
  };
  if (side) { leg(cx - 0.4, -sw, false); leg(cx - 0.4, sw, true); } else { leg(cx - 3.1, sw, true); leg(cx + 3.1, -sw, false); }

  // --- torso ---
  const tw = (side ? 5 : 6.4) + w * (side ? 1.3 : 1.2);
  if (robe) {
    const hem = GY - 2 + Math.min(0, P.bob), k = sw * (side ? 1.6 : 0.6);
    f.poly([[cx - tw + 0.6, sh], [cx + tw - 0.6, sh], [cx + tw - 1.2, hip - 3], [cx + tw + 3 + k, hem], [cx - tw - 3 + k - flap, hem], [cx - tw + 1.2, hip - 3]], S.cloth, { folds: side ? 1.5 : 2.1, seed: sw + flap, round: 0.9 });
    for (let x = -tw - 2; x <= tw + 2; x++) f.px(cx + x + k, hem, S.trim, 2.6 - x / tw).px(cx + x + k, hem - 1, S.trim, 3 - x / tw);
    if (S.over && !back) {
      const o = side ? 2 : 0;
      f.poly([[cx - 2.4 + o, sh + 1], [cx + 2.4 + o, sh + 1], [cx + 3.4 + o + k, hem - 3], [cx - 3.4 + o + k, hem - 3]], S.over, { round: 0.6 });
      if (S.body === 'robe') { const ex = cx + o + k * 0.4, ey = hip + 3; f.px(ex, ey - 2, S.trim, 4).px(ex - 1, ey - 1, S.trim, 4).px(ex + 1, ey - 1, S.trim, 3).px(ex - 2, ey, S.trim, 4).px(ex + 2, ey, S.trim, 3).px(ex - 1, ey + 1, S.trim, 3).px(ex + 1, ey + 1, S.trim, 3).px(ex, ey + 2, S.trim, 3); }
    }
    for (let x = -tw + 1; x < tw; x++) f.px(cx + x, hip - 3, S.trim, 3 - x / tw * 1.2);
  } else {
    const main = S.body === 'plate' ? S.metal : S.cloth;
    f.poly([[cx - tw + 1, sh - 0.5], [cx + tw - 1, sh - 0.5], [cx + tw, sh + 3], [cx + tw - 1.4, hip - 1], [cx - tw + 1.4, hip - 1], [cx - tw, sh + 3]], main, {});
    if (S.body === 'plate') {
      if (!back) f.poly([[cx - 2.6 + (side ? 1.6 : 0), sh + 3], [cx + 2.6 + (side ? 1.6 : 0), sh + 3], [cx + 3.4 + (side ? 1.4 : 0), hip + 6], [cx - 3.4 + (side ? 1 : 0), hip + 6]], S.cloth, { round: 0.7 }), f.px(cx + (side ? 2 : 0), sh + 6, S.trim, 4).px(cx - 1 + (side ? 2 : 0), sh + 7, S.trim, 3).px(cx + 1 + (side ? 2 : 0), sh + 7, S.trim, 3).px(cx + (side ? 2 : 0), sh + 8, S.trim, 3);
      f.poly([[cx - tw + 0.6, hip - 1], [cx - 1.5, hip - 1], [cx - 2.6, hip + 4], [cx - tw - 0.8, hip + 4]], S.metal, { light: -0.2 }); if (!side) f.poly([[cx + 1.5, hip - 1], [cx + tw - 0.6, hip - 1], [cx + tw + 0.8, hip + 4], [cx + 2.6, hip + 4]], S.metal, { light: -0.6 });
    } else f.poly([[cx - tw + 1, hip - 2], [cx + tw - 1, hip - 2], [cx + tw + 0.6, hip + 3.5], [cx - tw - 0.6, hip + 3.5]], S.cloth, { folds: 1.5, light: -0.1 });
    f.begin(); for (let x = -tw + 1; x <= tw - 1; x++) f.px(cx + x, hip - 2, 'leather', 2.6 - x / tw).px(cx + x, hip - 3, 'leather', 3 - x / tw); if (!back) f.px(cx + (side ? 3 : 0), hip - 3, S.trim, 4).px(cx + (side ? 3 : 0), hip - 2, S.trim, 3);
    if (S.body === 'leather' && !back) for (let k = 0; k < 8; k++) f.px(cx - 3 + k * 0.9, sh + 1 + k, 'leather', 3).px(cx - 3 + k * 0.9, sh + 2 + k, 'leather', 1);
    if (S.body === 'tunic' && !back) f.px(cx + (side ? 2 : 0), sh + 1, S.trim, 4).px(cx + (side ? 2 : 0), sh + 3, S.trim, 3).px(cx + (side ? 2 : 0), sh + 5, S.trim, 3);
  }
  if (back) cape();

  // --- brazos vista frontal ---
  if (!side) { const a = arm(cx - tw - 0.4, -0.18 + sw * 0.35, true), b = arm(cx + tw + 0.4, 0.18 + sw * 0.35, false); frontHand = a; backHand = b; if (!back) { weapon(f, S, a, P, false); if (S.shield) shield(f, S, b[0] + 0.5, b[1] - 3, true); else if (S.prop) prop(f, S, b); } }

  // --- cabeza ---
  const hx = cx + (side ? 0.8 : 0), R = 6.3;
  if (S.cut === 'long' && !back) f.poly([[hx - 6.5, hy - 1], [hx + (side ? -1 : 6.5), hy - 1], [hx + (side ? -1.5 : 7), hy + 9 + flap], [hx - 7.5 - (side ? flap : 0), hy + 9 + flap]], S.hair, { folds: 2, light: -0.4 });
  if (S.cut === 'tail' && side) f.limb(hx - 6, hy - 1, hx - 9 - flap, hy + 7 + flap, 2.4, 1.2, S.hair);
  f.ball(hx, hy, R, R, back ? S.hair : S.skin, { light: 0.35, flat: 0.25 });
  if (back) { f.ball(hx, hy - 0.6, R + 0.6, R + 0.6, S.hair); if (S.cut === 'long') f.poly([[hx - 6.5, hy], [hx + 6.5, hy], [hx + 6, hy + 10 + flap], [hx - 6, hy + 10 + flap]], S.hair, { folds: 2.4 }); if (S.cut === 'tail') f.limb(hx, hy, hx + flap, hy + 9, 2.6, 1.3, S.hair); }
  if (!back) {
    // pelo: casquete + flequillo
    if (S.hat !== 'hood') {
      f.ball(hx - (side ? 0.8 : 0), hy - 1.6, R + 0.6, R - 0.2, S.hair, { cut: (x, y) => side ? (y > hy - 1.5 && x > hx - 2.4) || (y > hy + 3) : y > hy - 1.8 + (Math.abs(x - hx) > 4.6 ? 4.5 : 0) + ((x + 40) % 3 === 0 ? 1 : 0) });
    }
    const ey = hy + 1.4, blink = P.blink;
    const eye = x => { if (blink) { f.px(x, ey + 1, 'black', 1); return; } f.px(x, ey - 1, 'black', 0).px(x, ey, 'black', 0).px(x, ey + 1, 'black', 1); };
    f.begin(); if (side) { eye(hx + 2); eye(hx + 5); f.px(hx + 1, ey + 2, S.skin, 2).px(hx + 6, hy + 2, S.skin, 3); } else { eye(hx - 3); eye(hx + 3); f.px(hx - 2, ey - 1, 'white', 4).px(hx + 4, ey - 1, 'white', 4); f.px(hx - 4, ey + 2, 'pink', 3).px(hx + 4, ey + 2, 'pink', 3); }
    f.px(hx + (side ? 4 : 0), hy + 4, S.skin, 1);
    if (S.beard) f.ball(hx + (side ? 2 : 0), hy + 5, side ? 4 : 5, 3.4, S.hair, { cut: (x, y) => y < hy + 3 });
  }
  hat(f, S, hx, hy, R, side, back, flap);
  if (S.scarf) f.ball(cx + (side ? 0.5 : 0), sh, side ? 5 : 6.2, 2.4, S.scarf);

  // --- brazo delantero y arma ---
  if (side) {
    if (S.shield && !P.guard) shield(f, S, cx - 4, sh + 8, false, true);
    if (S.weapon === 'bow') { frontHand = arm(cx - 2, P.strike ? 1.1 - (P.draw ?? 0) * 0.5 : P.armF, true); }
    else { const a = P.armF + (['staff', 'scepter'].includes(S.weapon) && !P.strike ? 0.75 : 0); const behind = !['daggers'].includes(S.weapon); const save = f.part; frontHand = handAt(cx - 2, a, P.bend ?? 0.25, sh); if (behind) weapon(f, S, frontHand, P, true); arm(cx - 2, a, true); if (!behind) weapon(f, S, frontHand, P, true); if (S.prop) prop(f, S, frontHand); }
  }
  return f.outline();
}
function handAt(x, ang, bend, sh) { const ex = x + Math.sin(ang) * 5, ey = sh + 2 + Math.cos(ang) * 5; return [ex + Math.sin(ang + bend) * 5.4, ey + Math.cos(ang + bend) * 5.4]; }

function blade(f, S, [x, y], ang, L, wide = 1) {
  const c = Math.cos(ang), s = -Math.sin(ang), n = [-s, c]; f.begin();
  f.line(x - c * 2, y - s * 2, x, y, 'leather', 1); for (let k = -2; k <= 2; k++) f.px(x + c + n[0] * k * wide, y + s + n[1] * k * wide, S.trim ?? 'gold', 3);
  for (let i = 2; i < L; i += 0.5) { const q = i > L - 2 ? 0 : wide; for (let k = -q; k <= q; k += 0.5) f.px(x + c * i + n[0] * k * 0.8, y + s * i + n[1] * k * 0.8, S.metal === 'iron' ? 'steel' : S.metal === 'black' ? 'red' : S.metal, k < 0 ? 4 : k > 0 ? 2 : 3); }
}
function shield(f, S, x, y, front = false, back = false) {
  const w = front ? 4.6 : back ? 4.4 : 3.6, h = 6;
  f.poly([[x - w, y - h], [x + w, y - h], [x + w, y + 1], [x, y + h], [x - w, y + 1]], S.trim, { round: 0.5 });
  f.poly([[x - w + 1.4, y - h + 1.4], [x + w - 1.4, y - h + 1.4], [x + w - 1.4, y + 0.4], [x, y + h - 2], [x - w + 1.4, y + 0.4]], S.cloth, { round: 0.8, light: 0.2 });
  f.line(x - 2, y - 1, x, y - 3, S.trim, 4).line(x, y - 3, x + 2, y - 1, S.trim, 3).line(x - 2, y + 2, x, y, S.trim, 4).line(x, y, x + 2, y + 2, S.trim, 3); // doble cabrio del gremio
}
function bow(f, x, y, draw) {
  f.begin(); for (let i = -9; i <= 9; i++) { const k = 1 - (i / 9) ** 2; f.px(x + k * 4 - 1, y + i, 'wood', 3).px(x + k * 4 - 2, y + i, 'wood', 1); }
  const q = x - 2 - draw * 7; f.line(x - 1, y - 9, q, y, 'cream', 3).line(q, y, x - 1, y + 9, 'cream', 3);
  if (draw > 0.2) f.line(q, y, x + 7, y, 'wood', 4).px(x + 8, y, 'steel', 4).px(x + 7, y - 1, 'steel', 3).px(x + 7, y + 1, 'steel', 3);
}
function weapon(f, S, h, P, side) {
  const a = P.weap ?? 1.35;
  if (S.weapon === 'sword') blade(f, S, h, side ? a : 1.75, 17, 1);
  else if (S.weapon === 'daggers') blade(f, S, h, side ? P.weapF ?? 0.5 : 1.8, 8, 1);
  else if (S.weapon === 'staff' || S.weapon === 'scepter') {
    const g = side ? P.staff ?? 1.5 : 1.62, c = Math.cos(g), s = -Math.sin(g), up = S.weapon === 'staff' ? 17 : 14, dn = 12;
    f.begin(); f.line(h[0] - c * dn, h[1] - s * dn, h[0] + c * up, h[1] + s * up, 'wood', 3).line(h[0] - c * dn + 1, h[1] - s * dn, h[0] + c * up + 1, h[1] + s * up, 'wood', 1);
    const tx = h[0] + c * (up + 2), ty = h[1] + s * (up + 2);
    if (S.weapon === 'staff') { f.ball(tx, ty + 1.5, 3.6, 2.6, S.trim, { cut: (x, y) => y < ty + 1 }); f.ball(tx, ty - 1, 2.6, 2.8, S.gem, { light: 0.9 }); }
    else { f.ball(tx, ty, 3.4, 3.4, 'gold', { light: 0.2, cut: (x, y) => Math.hypot(x - tx, y - ty) < 1.7 }); f.px(tx, ty, 'ice', 4).px(tx, ty - 4, 'gold', 4).px(tx - 4, ty, 'gold', 4).px(tx + 4, ty, 'gold', 3).px(tx, ty - 5, 'gold', 4); }
  } else if (S.weapon === 'bow') bow(f, h[0] - 2, h[1], 0);
}
function prop(f, S, h) {
  if (S.prop === 'mug') { f.poly([[h[0] - 1, h[1] - 4], [h[0] + 4, h[1] - 4], [h[0] + 4, h[1] + 1], [h[0] - 1, h[1] + 1]], 'wood', {}); f.line(h[0] - 1, h[1] - 5, h[0] + 4, h[1] - 5, 'cream', 4).px(h[0] + 5, h[1] - 3, 'wood', 2).px(h[0] + 5, h[1] - 1, 'wood', 2); }
  else if (S.prop === 'lute') { f.ball(h[0], h[1] - 1, 4.4, 3.6, 'wood', { rot: -0.6 }); f.limb(h[0] + 2, h[1] - 3, h[0] + 9, h[1] - 9, 0.9, 0.9, 'leather'); f.px(h[0], h[1] - 1, 'black', 0).px(h[0] + 1, h[1] - 1, 'black', 0); }
}
function hat(f, S, x, y, R, side, back, flap) {
  if (S.hat === 'helm') {
    f.ball(x - 0.3, y - 1.6, R + 1.2, R + 0.6, S.metal, { light: 0.1, cut: (px, py) => !back && py > y - 1 && (side ? px > x - 1.5 : Math.abs(px - x) < 5.2) || py > y + 4 });
    if (!back) { f.begin(); for (let k = side ? -2 : -6; k <= 6; k++) f.px(x + k, y - 1, S.trim, 3.4 - k * 0.12).px(x + k, y - 2, S.trim, 2.6 - k * 0.12); if (!side) f.px(x, y, S.trim, 3).px(x, y + 1, S.trim, 2); }
    f.poly([[x - 1, y - R - 1], [x + (side ? 3 : 1.6), y - R - 2], [x + (side ? 1 : 1.6), y - R - 5], [x - (side ? 6 : 1.6), y - R - 5 - flap], [x - (side ? 10 : 1.6), y - R + 1 + flap], [x - (side ? 6 : 1.6), y - R]], S.plume, { fall: 1.4 });
  } else if (S.hat === 'witch') {
    f.ball(x, y - 3.2, R + 5.4, 2.5, S.cloth, { light: 0.1 });
    f.poly([[x - 5.8, y - 3.6], [x + 5.8, y - 3.6], [x + 3, y - 9], [x + 0.5, y - 13], [x - 5.5 - flap, y - 17], [x - 9 - flap * 2, y - 15], [x - 3.6, y - 12], [x - 4.6, y - 8]], S.cloth, { fall: 0.4 });
    f.begin(); for (let k = -6; k <= 6; k++) f.px(x + k, y - 4.5 + (Math.abs(k) > 4 ? -0.6 : 0), S.trim, 3.4 - k * 0.2).px(x + k, y - 5.5, S.trim, 2.6 - k * 0.2); if (!back) f.px(x + (side ? 3 : 0), y - 5, S.gem ?? 'ember', 4).px(x + (side ? 3 : 0), y - 6, S.gem ?? 'ember', 4);
  } else if (S.hat === 'hood') {
    f.ball(x - 0.6, y - 0.8, R + 1.5, R + 1.4, S.cloth, { cut: (px, py) => !back && (side ? ((px - x - 3) / 4.6) ** 2 + ((py - y - 1.4) / 4.4) ** 2 < 1 : ((px - x) / 4.9) ** 2 + ((py - y - 1.2) / 4.3) ** 2 < 1) });
    f.ball(x - (side ? 6 : 0), y - R - 0.4, 2.2, 1.8, S.cloth);
    if (!back) { f.begin(); for (let k = side ? 0 : -4; k <= (side ? 6 : 4); k++) f.px(x + k, y - 2, S.hair, 1); }
  } else if (S.hat === 'circlet') {
    f.begin(); for (let k = side ? -5 : -6; k <= 6; k++) f.px(x + k, y - 3, 'gold', 3.6 - k * 0.15); if (!back) f.px(x + (side ? 4 : 0), y - 4, 'ice', 4).px(x + (side ? 4 : 0), y - 3, 'ice', 3);
    // diadema con rayos de sol y velo
    for (let k = -2; k <= 2; k++) f.line(x + k * 2.6 + (side ? 0.6 : 0), y - R + Math.abs(k) * 0.9, x + k * 3.3 + (side ? 0.6 : 0), y - R - 4 + Math.abs(k) * 1.3, 'gold', 4 - Math.abs(k) * 0.6);
    if (side) f.poly([[x - 5, y - 5], [x - 1, y - 6.6], [x - 3, y + 2], [x - 6, y + 10], [x - 10 - flap * 2, y + 10], [x - 7.4, y]], S.cloth, { folds: 1.4, light: 0.2 });
    else if (back) f.poly([[x - 5, y - 5.6], [x + 5, y - 5.6], [x + 7.5, y + 4], [x + 7, y + 10 + flap], [x - 7, y + 10 + flap], [x - 7.5, y + 4]], S.cloth, { folds: 2.2, light: 0.2 });
  } else if (S.hat === 'feather') {
    f.poly([[x - 7, y - 3], [x + 8, y - 3.4], [x + 5, y - 7.4], [x - 1, y - 9.4], [x - 6, y - 8]], S.cloth, { fall: 0.5, light: 0.2 }); f.begin(); for (let k = -6; k <= 8; k++) f.px(x + k, y - 3, S.trim, 2.6 - k * 0.1);
    f.line(x - 3, y - 6, x - 9 - flap, y - 12, 'white', 4).line(x - 4, y - 6, x - 10 - flap, y - 11, 'red', 3).line(x - 3, y - 7, x - 8 - flap, y - 13, 'red', 2);
  }
}

// ---------- Poses ----------
function poses() {
  const out = [];
  for (let i = 0; i < 4; i++) { const k = i / 4 * Math.PI * 2; out.push({ bob: i === 1 || i === 2 ? 1 : 0, swing: 0.3, phase: 0, armF: 0.12, armB: 0.5, weap: 1.15, weapF: 0.2, weapB: 0.5, staff: 1.5, flap: Math.sin(k) * 0.5, guard: true, bend: 0.5 }); }
  for (let i = 0; i < 6; i++) { const k = i / 6 * Math.PI * 2; out.push({ bob: Math.abs(Math.sin(k)) > 0.8 ? -1 : 0, swing: Math.cos(k), phase: k + Math.PI / 2, walk: true, armF: -Math.cos(k) * 0.55, armB: Math.cos(k) * 0.55 + 0.2, weap: 0.9, weapF: -0.2, weapB: 0.2, staff: 1.4 - Math.cos(k) * 0.1, flap: 1 + Math.sin(k * 2) * 0.5, lean: 0.6, guard: true, bend: 0.4 }); }
  out.push(
    { strike: 1, bob: 1, swing: 0.5, phase: 0, armF: -2.3, armB: 0.9, weap: 2.5, weapF: 2.2, weapB: 1, staff: 1.9, flap: 0.3, lean: -1.5, bend: -0.3, guard: true, draw: 0.3 },
    { strike: 1, bob: 1, swing: 1, phase: 0, armF: 2.3, armB: -0.3, weap: 1.1, weapF: 0.6, weapB: 0.2, staff: 1.1, flap: 1.6, lean: 3, bend: 0.1, draw: 1 },
    { strike: 1, bob: 2, swing: 1.1, phase: 0, armF: 1.35, armB: -0.7, weap: -0.25, weapF: 0, weapB: 0.1, staff: 0.75, flap: 1.9, lean: 4, bend: 0, draw: 1 },
    { strike: 1, bob: 1, swing: 0.7, phase: 0, armF: 0.7, armB: 0, weap: -0.5, weapF: -0.4, weapB: -0.2, staff: 1.1, flap: 0.8, lean: 2, bend: 0.2, draw: 0 },
    { bob: 2, swing: 0.6, phase: 0, armF: -0.7, armB: -0.3, weap: 0.4, weapF: -0.8, weapB: -0.8, staff: 1.9, flap: -0.8, lean: -3, bend: 0.8, blink: true });
  return out;
}

const cache = new Map();
export function personSheet(key, spec) {
  if (cache.has(key)) return cache.get(key);
  const c = document.createElement('canvas'); c.width = FW * COLS; c.height = FH * 3;
  const g = c.getContext('2d'), P = poses();
  ['side', 'front', 'back'].forEach((v, r) => P.forEach((p, i) => drawFrame(spec, v, p).blit(g, i * FW, r * FH)));
  cache.set(key, c); return c;
}
export const heroSheet = (arch, rarity) => personSheet(`${arch}/${rarity}`, heroSpec(arch, rarity));
export const townSheet = i => personSheet('town' + i, TOWNSFOLK[i % TOWNSFOLK.length]);

export const ANIM = {
  idle: t => Math.floor(t * 4) % 4, walk: t => 4 + Math.floor(t * 10) % 6,
  attack: (t, k = 0) => 10 + Math.min(3, k < 0.22 ? 0 : k < 0.36 ? 1 : k < 0.62 ? 2 : 3), hurt: () => 14,
};
