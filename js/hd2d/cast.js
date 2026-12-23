// ============================================================
// HD-2D · reparto: traduce héroes y monstruos del juego a hojas
// de sprites, tamaños y cuadros de animación.
// ============================================================
import { spriteSheet } from './kit.js';
import { MONSTERS, monsterSheet, MON_ANIM } from './monsters.js';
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
  const m = MONSTERS[n] ?? MONSTERS[boss ? 21 : 1];
  return { sheet: spriteSheet('monster' + n, monsterSheet(n), m.fw, m.fh), height: m.height,
    frame: (anim, t, k) => [(MON_ANIM[anim] ?? MON_ANIM.idle)(t, k), 0] };
}
