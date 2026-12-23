// ============================================================
// HD-2D · reparto: traduce héroes y monstruos del juego a hojas
// de sprites, tamaños y cuadros de animación.
// ============================================================
import * as A from '../assets.js';
import { spriteSheet } from './kit.js';
import { heroSheet, townSheet, ANIM, FW, FH } from './people.js';

// Cada definición: { sheet, height, frame(anim, t) → [col, row, flip] }
const ROW = { right: 0, left: 0, down: 1, up: 2 };
function personDef(key, canvas, dir) {
  const d = { dir };
  return { sheet: spriteSheet(key, canvas, FW, FH), height: 2.3, face: d,
    frame: (anim, t, k) => [(ANIM[anim] ?? ANIM.idle)(t, k), ROW[d.dir], d.dir === 'left'] };
}
export const heroDef = (arch, rarity = 'common', dir = 'right') => personDef(`hero/${arch}/${rarity}`, heroSheet(arch, rarity), dir);
export const townDef = (i, dir = 'down') => personDef('town' + i, townSheet(i), dir);

export function monsterDef(n, boss = false) {
  const sheet = spriteSheet(`monster${n}`, A.get('monster' + n), 16, 16, { smooth: true });
  return { sheet, height: boss ? 3.5 : 1.5, frame: (anim, t) => [A.DIR.left, Math.floor(t * 5) % 4] };
}

// Reserva por si la lógica no indica qué monstruo dibujar
export const ERA_MONSTERS = {
  1: { pool: [1, 2, 3, 4], boss: 21 }, 2: { pool: [5, 6, 7, 8], boss: 20 },
  3: { pool: [9, 10, 11, 12], boss: 19 }, 4: { pool: [13, 14, 15, 16, 17, 18], boss: 22 },
};
