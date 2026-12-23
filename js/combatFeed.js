// ============================================================
// Puente combate → escena. Entrega los sucesos reales del combate
// (G.onCombat) y una vista uniforme de enemigos. Si la lógica aún no
// emite sucesos, los deduce comparando los PV entre lecturas: la
// escena nunca inventa daño ni muertes.
// ============================================================
import { ERA_MONSTERS } from './hd2d/cast.js';

export function createCombatFeed(G) {
  const queue = [];
  const native = typeof G.onCombat === 'function';
  const off = native ? G.onCombat(e => queue.push(e)) : null;
  let prev = null;

  function enemies() {
    const d = G.state.dungeon, c = d.combat;
    if (!d.running || !c?.active) return [];
    const cfg = ERA_MONSTERS[G.state.era] ?? ERA_MONSTERS[1];
    if (c.enemies) return c.enemies;
    const boss = d.floor % 5 === 0;
    return [{ uid: 'f' + d.floor, name: c.enemyName, boss, mon: c.enemyMon || (boss ? cfg.boss : cfg.pool[(d.floor * 7) % cfg.pool.length]), hp: Math.max(0, c.enemyHp), maxHp: c.enemyMaxHp }];
  }
  const party = () => (G.state.dungeon.running && G.state.dungeon.combat?.party) || [];

  function derive() {
    const d = G.state.dungeon, es = enemies(), ps = party();
    const now = { running: d.running, floor: d.floor, es: es.map(e => ({ ...e })), ps: ps.map(p => ({ id: p.hero.id, hp: p.hp, cd: p.turnCd })) };
    const was = prev ?? { running: false, floor: 0, es: [], ps: [] }; prev = now;
    if (now.running && (!was.running || now.floor !== was.floor)) {
      const last = was.es[0];
      if (was.running && last) {
        queue.push({ type: 'attack', side: 'hero', from: was.ps[0]?.id, to: last.uid, dmg: Math.ceil(last.hp) }, { type: 'ko', side: 'enemy', id: last.uid }, { type: 'clear', floor: was.floor });
      }
      queue.push({ type: 'floor', floor: now.floor, boss: now.floor % 5 === 0 });
    }
    if (now.es.length && !was.es.length) queue.push({ type: 'spawn', enemies: now.es });
    const acted = now.ps.filter(p => p.cd < (was.ps.find(q => q.id === p.id)?.cd ?? 0)).map(p => p.id);
    for (const e of now.es) {
      const o = was.es.find(q => q.uid === e.uid);
      if (o && e.hp < o.hp) queue.push({ type: 'attack', side: 'hero', from: acted[0] ?? now.ps[0]?.id, to: e.uid, dmg: Math.round(o.hp - e.hp) });
    }
    for (const p of now.ps) {
      const o = was.ps.find(q => q.id === p.id); if (!o) continue;
      if (p.hp < o.hp) queue.push({ type: 'attack', side: 'enemy', from: now.es[0]?.uid, to: p.id, dmg: Math.round(o.hp - p.hp) });
      else if (p.hp > o.hp && now.floor === was.floor) queue.push({ type: 'heal', from: acted[0], to: p.id, amount: Math.round(p.hp - o.hp) });
      if (p.hp <= 0 && o.hp > 0) queue.push({ type: 'ko', side: 'hero', id: p.id });
    }
    if (!now.running && was.running) queue.push({ type: 'end', reason: 'defeat' });
  }

  return {
    enemies, party,
    drain() { if (!native) derive(); return queue.splice(0); },
    close() { off?.(); },
  };
}
