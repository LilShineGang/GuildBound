// ============================================================
// Reglas del combate: posiciones, habilidades y daño.
// No toca el estado global: recibe el combate y avisa con emit().
// ============================================================
import { ARCHETYPES, ECON, SKILLS, BOSS_SKILL, ERA_MONSTERS } from './data.js';

export const TURN_COST = 20; // un combatiente actúa cuando su barra llega aquí
const GUARD_SEC = 5;
const ROLE = Object.fromEntries(ARCHETYPES.map(a => [a.id, a]));

let nextUid = 1;

function groupStats(floor) {
  const boss = floor % ECON.bossEvery === 0;
  const k = Math.pow(ECON.enemyGrowth, floor - 1);
  const { hp, atk, def, spd } = ECON.enemyBase;
  const b = boss ? ECON.bossMult : { hp: 1, atk: 1, def: 1 };
  return { boss, hp: hp * k * b.hp, atk: atk * k * b.atk, def: def * k * b.def, spd };
}

// Misma fórmula que el poder del equipo, para que se puedan comparar
export function enemyPower(floor) {
  const s = groupStats(floor);
  return Math.round(s.hp * 0.25 + s.atk * 3 + s.def * 2 + s.spd * 1.5);
}

// Un jefe, o 2-3 monstruos que se reparten vida y ataque del grupo
export function spawnEnemies(floor, eraId) {
  const g = groupStats(floor);
  const cfg = ERA_MONSTERS[eraId] ?? ERA_MONSTERS[1];
  const n = g.boss ? 1 : floor > 2 && floor % 2 ? 3 : 2;
  return Array.from({ length: n }, (_, i) => {
    const pick = (floor * 7 + i * 3) % cfg.pool.length;
    const hp = Math.max(1, Math.round(g.hp / n));
    return {
      uid: nextUid++,
      mon: g.boss ? cfg.boss : cfg.pool[pick],
      name: g.boss ? cfg.bossName : cfg.names[pick],
      boss: g.boss,
      position: i === 2 ? 'back' : 'front',
      hp, maxHp: hp,
      stats: { hp, atk: g.atk / (g.boss ? 1 : Math.sqrt(n)), def: g.def, spd: g.spd },
      turnCd: i * 4, // no pegan todos a la vez
      actions: 0,
    };
  });
}

// La defensa reduce en proporción: nunca anula el daño ni deja de contar
export function damage(atk, def) {
  return Math.max(1, Math.round(atk * atk / (atk + def)));
}

const alive = list => list.filter(x => x.hp > 0);
const weakest = list => list.reduce((a, b) => (b.hp < a.hp ? b : a));
const mostHurt = list => list.reduce((a, b) => (b.hp / b.maxHp < a.hp / a.maxHp ? b : a));
const random = list => list[Math.floor(Math.random() * list.length)];

// Avanza dt segundos. Devuelve 'win', 'lose' o null.
export function stepCombat(c, dt, emit) {
  c.time += dt;

  const hit = (side, fromId, target, raw, def, opts = {}) => {
    const dmg = Math.min(Math.ceil(target.hp), Math.max(1, Math.round(damage(raw, def) * (opts.mult ?? 1))));
    target.hp = Math.max(0, target.hp - dmg);
    const to = side === 'hero' ? target.uid : target.hero.id;
    emit({ type: 'attack', side, from: fromId, to, dmg, crit: !!opts.crit, skill: opts.skill ?? null });
    if (target.hp <= 0) emit({ type: 'ko', side: side === 'hero' ? 'enemy' : 'hero', id: to });
  };

  for (const p of c.party) {
    if (p.hp <= 0) continue;
    p.guard = Math.max(0, p.guard - dt);
    p.turnCd += dt * p.stats.spd;
    if (p.turnCd < TURN_COST) continue;
    p.turnCd -= TURN_COST;
    p.actions += 1;
    heroTurn(p, c, hit, emit);
    if (alive(c.enemies).length === 0) return 'win';
  }

  const rage = 1 + Math.max(0, c.time - ECON.enrageAfterSec) * 0.05;
  for (const e of c.enemies) {
    if (e.hp <= 0) continue;
    e.turnCd += dt * e.stats.spd;
    if (e.turnCd < TURN_COST) continue;
    e.turnCd -= TURN_COST;
    e.actions += 1;
    enemyTurn(e, c, rage, hit, emit);
    if (alive(c.party).length === 0) return 'lose';
  }
  return null;
}

function heroTurn(p, c, hit, emit) {
  const kind = p.hero.archetype;
  const id = p.hero.id;
  const { atk, crit: bonusCrit } = p.stats;
  const skill = p.actions % SKILLS[kind].every === 0 ? SKILLS[kind] : null;
  const foes = alive(c.enemies);
  // Cuerpo a cuerpo: primero la fila delantera. A distancia: cualquiera.
  const front = foes.filter(e => e.position === 'front');
  const reachable = front.length ? front : foes;
  const announce = () => emit({ type: 'skill', side: 'hero', from: id, id: skill.id, name: skill.name });
  const strike = (target, { mult = 1, crit = false, pierce = false } = {}) =>
    hit('hero', id, target, atk, pierce ? 0 : target.stats.def, { mult: mult * (crit ? 2 : 1), crit, skill: skill?.id });
  const rollCrit = chance => Math.random() < chance + bonusCrit;

  if (kind === 'cleric') {
    const heal = (ally, amount) => {
      const real = Math.min(ally.maxHp - ally.hp, Math.round(amount));
      if (real <= 0) return;
      ally.hp += real;
      emit({ type: 'heal', from: id, to: ally.hero.id, amount: real });
    };
    const team = alive(c.party);
    const target = mostHurt(team);
    // Una de cada tres acciones es ataque; si queda sola, dos de cada tres
    if (target.hp >= target.maxHp || p.actions % 3 === 1 || (team.length === 1 && !skill)) return strike(random(foes), { crit: rollCrit(0.05) });
    if (skill) { announce(); team.forEach(a => heal(a, atk * 1.4)); }
    else heal(target, atk * 1.8);
    return;
  }
  if (skill) announce();
  if (kind === 'warrior') {
    if (skill) p.guard = GUARD_SEC;
    strike(reachable[0], { crit: rollCrit(0.05) });
  } else if (kind === 'mage') {
    if (skill) foes.forEach(e => strike(e, { mult: 1.1 }));
    else strike(random(foes), { crit: rollCrit(0.1) });
  } else if (kind === 'rogue') {
    if (skill) strike(weakest(reachable), { mult: 1.4, crit: true });
    else strike(weakest(reachable), { crit: rollCrit(0.25) });
  } else if (skill) {
    strike(weakest(foes), { mult: 1.4, pierce: true });
  } else {
    strike(weakest(foes), { crit: rollCrit(0.1) });
  }
}

function enemyTurn(e, c, rage, hit, emit) {
  const team = alive(c.party);
  const atk = e.stats.atk * rage;
  const strike = (p, mult = 1, skill = null) =>
    hit('enemy', e.uid, p, atk, p.stats.def, { mult: mult * (p.guard > 0 ? 0.5 : 1), skill });

  if (e.boss && e.actions % BOSS_SKILL.every === 0) {
    emit({ type: 'skill', side: 'enemy', from: e.uid, id: BOSS_SKILL.id, name: BOSS_SKILL.name });
    team.forEach(p => strike(p, 0.7, BOSS_SKILL.id));
    return;
  }
  // El guerrero en guardia atrae los golpes; si no, la vanguardia recibe más
  const guard = team.find(p => p.guard > 0);
  if (guard) return strike(guard);
  const weight = p => ({ front: 4, mid: 2, back: 1 })[ROLE[p.hero.archetype].position];
  let roll = Math.random() * team.reduce((s, p) => s + weight(p), 0);
  strike(team.find(p => (roll -= weight(p)) <= 0) ?? team[0]);
}
