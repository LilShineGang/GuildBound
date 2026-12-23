// ============================================================
// Iconos originales de 24×24 px pintados con la forja:
// equipo, recursos y secciones. icon(id) devuelve un data URL.
// ============================================================
import { Forge } from './forge.js';

const blade = (f, L, w) => { // hoja en diagonal, punta arriba a la derecha
  f.poly([[7 - w, 15], [7 + w, 17], [7 + L, 17 - L], [7 + L, 14.5 - L], [4.5 + L, 14.5 - L]], 'steel', { round: 1.2, fall: 0.2 });
  f.line(4, 13, 10, 19, 'gold', 3).line(5, 13, 11, 19, 'gold', 2); f.limb(7, 17, 3.5, 20.5, 1.1, 1.1, 'leather'); f.ball(3, 21, 1.6, 1.6, 'red', { light: 0.6 });
};
const P = {
  sword: f => blade(f, 13, 1.8),
  dagger: f => blade(f, 8, 1.6),
  staff: f => { f.limb(4, 21, 16, 7, 1.1, 1.1, 'wood'); f.ball(17, 6, 4.6, 4.6, 'gold', { cut: (x, y) => Math.hypot(x - 18, y - 5) < 3 }); f.ball(18, 5, 2.8, 2.8, 'ice', { light: 0.7 }); },
  bow: f => { f.begin(); for (let i = -10; i <= 10; i++) { const k = (1 - (i / 10) ** 2) * 8; for (const q of [0, 1, 2]) f.px(8 + k + q, 12 + i, 'wood', 3.6 - q); } f.line(9, 2, 9, 22, 'cream', 3); f.line(3, 12, 20, 12, 'wood', 4).px(21, 12, 'steel', 4).px(20, 11, 'steel', 3).px(20, 13, 'steel', 3).px(3, 11, 'red', 3).px(3, 13, 'red', 2).px(4, 11, 'red', 3).px(4, 13, 'red', 2); },
  plate: f => { f.ball(4.5, 8, 3.6, 3.2, 'steel').ball(19.5, 8, 3.6, 3.2, 'steel', { light: -0.4 }); f.poly([[6, 5], [9.5, 5], [12, 8], [14.5, 5], [18, 5], [18.5, 13], [16, 20], [8, 20], [5.5, 13]], 'steel', {}); f.line(12, 9, 12, 19, 'steel', 1).line(8, 15, 16, 15, 'gold', 3); f.px(12, 12, 'gold', 4); },
  robe: f => { f.poly([[8, 4], [16, 4], [21, 11], [18, 13], [16, 10], [19, 21], [5, 21], [8, 10], [6, 13], [3, 11]], 'violet', { folds: 1.6 }); f.line(12, 5, 12, 20, 'gold', 3).line(5, 21, 19, 21, 'gold', 3).line(8, 11, 16, 11, 'gold', 4); },
  leather: f => { f.poly([[6, 4], [9.5, 4], [12, 7], [14.5, 4], [18, 4], [20, 8], [17, 10], [17.5, 20], [6.5, 20], [7, 10], [4, 8]], 'leather', {}); for (let i = 0; i < 5; i++) f.px(11, 8 + i * 2, 'cream', 3).px(13, 9 + i * 2, 'cream', 3); f.line(7, 17, 17, 17, 'black', 2).px(12, 17, 'gold', 4); },
  chest: f => { f.poly([[2, 11], [22, 11], [22, 20], [2, 20]], 'wood', { round: 0.4 }); f.poly([[2, 11], [3.5, 5], [20.5, 5], [22, 11]], 'wood', { round: 0.4, light: 0.5 }); for (const x of [5, 18]) f.line(x, 5, x, 20, 'gold', 3).line(x + 1, 5, x + 1, 20, 'gold', 2); f.line(2, 11, 22, 11, 'gold', 3); f.ball(12, 12, 2.2, 2.4, 'gold', { light: 0.5 }).px(12, 12, 'black', 0); },
  scroll: f => { f.poly([[6, 5], [19, 5], [18, 19], [5, 19]], 'cream', { round: 0.4 }); f.limb(5, 5, 20, 5, 1.8, 1.8, 'cream').limb(4, 19, 19, 19, 1.8, 1.8, 'cream'); for (const y of [9, 11, 13]) f.line(8, y, 15 - (y % 3), y, 'leather', 2); f.ball(15, 15.5, 2.6, 2.6, 'red', { light: 0.4 }); },
  gold: f => { f.ball(12, 12, 9.4, 9.4, 'gold', { flat: 0.55, light: 0.1 }); f.ball(12, 12, 6.6, 6.6, 'gold', { flat: 0.8, light: -0.7 }); f.poly([[12, 7], [15, 12], [12, 17], [9, 12]], 'gold', { light: 1.2 }); },
  rep: f => { f.poly([[6, 2], [10, 2], [14, 11], [10, 12]], 'blue', {}).poly([[18, 2], [14, 2], [10, 11], [14, 12]], 'red', {}); f.ball(12, 15.5, 6.4, 6.4, 'gold', { flat: 0.4 }); f.px(12, 12, 'cream', 4).line(9, 15, 15, 15, 'cream', 4).line(12, 13, 12, 14, 'cream', 4).line(10, 18, 11, 16, 'cream', 4).line(14, 18, 13, 16, 'cream', 4); },
  token: f => { f.ball(12, 12, 9.2, 9.2, 'red', { flat: 0.35, light: 0.2 }); f.ball(12, 12, 6, 6, 'red', { flat: 0.8, light: -0.8 }); f.line(9, 12, 12, 9, 'cream', 4).line(12, 9, 15, 12, 'cream', 4).line(9, 16, 12, 13, 'cream', 3).line(12, 13, 15, 16, 'cream', 3); },
  hp: f => { f.ball(8, 9, 5.4, 5.4, 'red', { light: 0.4 }).ball(16, 9, 5.4, 5.4, 'red', { light: 0 }); f.poly([[3, 11], [21, 11], [12, 21]], 'red', { light: 0.1 }); f.px(6, 7, 'white', 4).px(7, 7, 'white', 4).px(6, 8, 'white', 4); },
  def: f => { f.poly([[3, 3], [21, 3], [21, 12], [12, 22], [3, 12]], 'gold', { round: 0.6 }); f.poly([[6, 6], [18, 6], [18, 11], [12, 18], [6, 11]], 'blue', { round: 1 }); },
  spd: f => { f.poly([[7, 3], [13, 3], [13, 13], [20, 16], [20, 20], [6, 20]], 'leather', {}); f.line(6, 20, 20, 20, 'black', 1); f.poly([[1, 6], [8, 8], [8, 13], [3, 11]], 'white', { folds: 2 }); },
};
const cache = {};
export function icon(id) {
  if (cache[id]) return cache[id];
  const f = new Forge(24, 24), c = document.createElement('canvas'); c.width = c.height = 24;
  (P[id] ?? P.chest)(f); f.outline().blit(c.getContext('2d'), 0, 0);
  return cache[id] = c.toDataURL();
}
export const ico = (id, size = 24, alt = '') => `<img class="px-ico" src="${icon(id === 'atk' ? 'sword' : id)}" width="${size}" height="${size}" alt="${alt}">`;
