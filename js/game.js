// ============================================================
// Guildbound (beta web) — lógica de juego
// ============================================================
import { RARITIES, RARITY_CAP_BY_ERA, ARCHETYPES, SYNERGIES, ERAS, ECON, STORAGE_KEY, EQUIPMENT_TIERS, EQUIPMENT_ITEMS,
  HALLS, HALL, CONTRACT_TYPES, ACHIEVEMENTS, DAILY_TOKENS } from './data.js';
import { spawnEnemies, enemyPower, stepCombat } from './combat.js';

let nextHeroId = 1;
let nextEquipId = 1;

// Única definición de una mazmorra vacía: la usan el estado inicial, el
// cambio de Era y la carga de guardados. startRun() necesita `combat`.
function freshCombat() {
  return {
    active: false,
    time: 0,             // segundos de combate en este piso
    party: [],           // { hero, position, hp, maxHp, stats, turnCd, actions, guard }
    enemies: [],         // { uid, mon, name, boss, position, hp, maxHp, stats, turnCd, actions }
  };
}

function freshDungeon(log = []) {
  return {
    running: false,
    floor: 0,            // piso actual dentro de la corrida
    bestDepth: 0,        // mejor profundidad de esta Era
    floorProgress: 0,    // 0..1 del piso actual
    log,
    combat: freshCombat(),
  };
}

function freshStats() {
  return { maxDepth: 0, kills: 0, bosses: 0, floors: 0, crits: 0, contracts: 0, synergiesUsed: [] };
}

export const state = {
  gold: 0,
  reputation: 0,
  tokens: 20,            // arranque: 2 pulls gratis
  heroes: [],            // { id, archetype, rarity, stars, level, equipment: { arma: null, armadura: null } }
  inventory: [],         // { id, baseId, tierId }
  team: [null, null, null], // ids de héroes (formación de 3)
  dungeon: freshDungeon(),
  era: 1,
  lifetimePrestigeMult: 1,
  pityCounter: 0,
  totalPulls: 0,
  lastSeen: Date.now(),
  eraHistory: [],        // [{era, depth, when}] — narrativa del gremio
  stats: freshStats(),   // contadores de por vida (logros y encargos)
  halls: {},             // { idSala: nivel }
  contracts: [],         // [{ id, type, goal, progress, reward: { rep, tokens } }]
  achievements: [],      // ids de logros ya cobrados
  daily: { last: null, streak: 0 }, // último día cobrado, 'AAAA-MM-DD' local
};

// ---------- Eventos de combate ----------
// La escena escucha aquí. Se emiten en el instante en que ocurren, dentro de tick().
const listeners = new Set();
export function onCombat(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
function emit(ev) {
  record(ev);
  // Un fallo de la escena no debe parar la simulación
  for (const fn of listeners) {
    try { fn(ev); } catch (err) { console.error(err); }
  }
}

// ---------- Utilidades ----------
export function eraData() { return ERAS[Math.min(state.era, ERAS.length) - 1]; }
export function nextEraData() { return state.era < ERAS.length ? ERAS[state.era] : null; }
export function rarityById(id) { return RARITIES.find(r => r.id === id); }
export function archetypeById(id) { return ARCHETYPES.find(a => a.id === id); }
export function heroById(id) { return state.heroes.find(h => h.id === id); }

export function globalMult() { return state.lifetimePrestigeMult; }

// ---------- Héroes ----------
export function equipStats(equipId) {
    if (!equipId) return null;
    const invItem = state.inventory.find(i => i.id === equipId);
    if (!invItem) return null;
    const base = EQUIPMENT_ITEMS.find(i => i.id === invItem.baseId);
    const tier = EQUIPMENT_TIERS.find(t => t.id === invItem.tierId);
    if (!base || !tier) return null;

    const s = {};
    for (const [k, v] of Object.entries(base.stats)) s[k] = Math.round(v * tier.mult);
    return { name: `${base.name} ${tier.name}`, stats: s, type: base.type };
}

// Ficha del héroe. El equipo suma a la base, así que mejora con el nivel y no
// se queda atrás. La velocidad no escala con nivel, rareza ni estrellas.
export function heroStats(hero) {
  const base = { ...archetypeById(hero.archetype).baseStats };
  for (const slot of ['arma', 'armadura']) {
    const item = equipStats(hero.equipment?.[slot]);
    if (item) for (const [k, v] of Object.entries(item.stats)) base[k] = (base[k] || 0) + v;
  }
  const mult = rarityById(hero.rarity).statMult
    * (1 + ECON.levelStatGain * (hero.level - 1))
    * (1 + ECON.starStatGain * hero.stars);
  return {
    hp: Math.round(base.hp * mult),
    atk: Math.round(base.atk * mult),
    def: Math.round(base.def * mult),
    spd: base.spd,
  };
}

// Stats con los que se pelea de verdad: ficha × Era × salas × sinergia.
export function combatStats(hero, syn = activeSynergy()) {
  const s = heroStats(hero);
  const era = globalMult();
  const hall = 1 + hallBonus('training');
  const b = syn?.bonus ?? {};
  return {
    hp: Math.round(s.hp * era * hall * (b.hpMult ?? 1)),
    atk: Math.round(s.atk * era * hall * (b.atkMult ?? 1)),
    def: Math.round(s.def * era * (b.defMult ?? 1)),
    spd: s.spd * (b.spdMult ?? 1),
    crit: b.critChance ?? 0,
  };
}

export function statPower(s) { return s.hp * 0.25 + s.atk * 3 + s.def * 2 + s.spd * 1.5; }

export function heroPower(hero) {
  return Math.round(statPower(heroStats(hero)));
}

export function levelUpCost(hero) {
  return Math.ceil(ECON.levelCostBase * Math.pow(ECON.levelCostGrowth, hero.level - 1));
}

export function levelUpHero(id) {
  const h = heroById(id);
  if (!h) return false;
  const cost = levelUpCost(h);
  if (state.gold < cost) return false;
  state.gold -= cost;
  h.level += 1;
  return true;
}

// ---------- Equipo y sinergias ----------
export function activeSynergy() {
  const archs = state.team.filter(Boolean).map(id => heroById(id)?.archetype).filter(Boolean);
  if (archs.length < 3) return null;
  for (const syn of SYNERGIES) {
    const need = [...syn.combo];
    const have = [...archs];
    let ok = true;
    for (const n of need) {
      const i = have.indexOf(n);
      if (i === -1) { ok = false; break; }
      have.splice(i, 1);
    }
    if (ok) return syn;
  }
  return null;
}

// Suma de lo que cada miembro lleva al combate: si sube aquí, sube en la pelea.
export function teamPower() {
  const syn = activeSynergy();
  return Math.round(state.team.filter(Boolean).map(heroById).filter(Boolean)
    .reduce((sum, h) => sum + statPower(combatStats(h, syn)), 0));
}

// ---------- Gacha ----------
export function pullCost() { return ECON.pullCostTokens; }

export function canPull() { return state.tokens >= pullCost(); }

function rollRarity() {
  const cap = RARITY_CAP_BY_ERA[Math.min(state.era, RARITY_CAP_BY_ERA.length) - 1];
  const pool = RARITIES.slice(0, cap + 1);
  // Pity: garantiza Épico+ tras N pulls sin ninguno
  if (state.pityCounter >= ECON.pityThreshold - 1) {
    const epicPlus = pool.filter(r => RARITIES.indexOf(r) >= 3);
    return epicPlus[Math.floor(Math.random() * epicPlus.length)] ?? pool[pool.length - 1];
  }
  const total = pool.reduce((s, r) => s + r.weight, 0);
  let roll = Math.random() * total;
  for (const r of pool) {
    roll -= r.weight;
    if (roll <= 0) return r;
  }
  return pool[0];
}

// Ejecuta un pull. Devuelve { hero, isNew, rarity, archetype }
export function doPull() {
  if (!canPull()) return null;
  state.tokens -= pullCost();
  state.totalPulls += 1;
  const rarity = rollRarity();
  const isEpicPlus = RARITIES.indexOf(rarity) >= 3;
  state.pityCounter = isEpicPlus ? 0 : state.pityCounter + 1;
  // El primer recluta nunca es Clériga: sola no gana el primer piso
  const recruits = state.heroes.length ? ARCHETYPES : ARCHETYPES.filter(a => a.id !== 'cleric');
  const archetype = recruits[Math.floor(Math.random() * recruits.length)];
  // Duplicado: mismo arquetipo + misma rareza → estrella
  const dup = state.heroes.find(h => h.archetype === archetype.id && h.rarity === rarity.id);
  if (dup && dup.stars < ECON.maxStars) {
    dup.stars += 1;
    return { hero: dup, isNew: false, rarity, archetype };
  }
  if (dup) {
    // estrellas al máximo: compensación en oro (placeholder)
    state.gold += 200 * (RARITIES.indexOf(rarity) + 1);
    return { hero: dup, isNew: false, rarity, archetype, maxed: true };
  }
  const hero = { id: nextHeroId++, archetype: archetype.id, rarity: rarity.id, stars: 0, level: 1, equipment: { arma: null, armadura: null } };
  state.heroes.push(hero);
  return { hero, isNew: true, rarity, archetype };
}

// ---------- Equipamiento (acciones) ----------
export function unequipItem(heroId, type) {
    const hero = heroById(heroId);
    if (!hero || !hero.equipment || !hero.equipment[type]) return false;
    hero.equipment[type] = null;
    return true;
}

export function equipItem(heroId, equipId) {
    const hero = heroById(heroId);
    const item = state.inventory.find(i => i.id === equipId);
    if (!hero || !item) return false;

    if (!hero.equipment) hero.equipment = { arma: null, armadura: null };

    const base = EQUIPMENT_ITEMS.find(i => i.id === item.baseId);
    if (!base) return false;

    // Si ya alguien más lo tiene equipado, se lo quitamos
    for (const h of state.heroes) {
        if (h.equipment) {
            if (h.equipment.arma === equipId) h.equipment.arma = null;
            if (h.equipment.armadura === equipId) h.equipment.armadura = null;
        }
    }

    hero.equipment[base.type] = equipId;
    return true;
}

// ---------- Mazmorra (las reglas de la pelea están en combat.js) ----------
export const enemyPowerAt = enemyPower;

export function floorRewards(floor) {
  const mult = globalMult();
  return {
    gold: Math.round(ECON.goldPerFloorBase * Math.pow(ECON.goldPerFloorGrowth, floor - 1) * mult * (1 + hallBonus('treasury'))),
    rep: ECON.repPerFloor * floor * 0.2 * mult,
    tokens: floor % ECON.bossEvery === 0 ? ECON.tokensPerBossFloor : 0,
  };
}

export function startRun() {
  const members = state.team.filter(Boolean).map(heroById).filter(Boolean);
  if (members.length === 0) return false;
  const d = state.dungeon;
  d.running = true;
  d.floor = 1;
  d.floorProgress = 0;
  d.log = [`La expedición entra en ${eraData().biome.name}...`];
  d.combat = freshCombat();
  d.combat.synergy = activeSynergy()?.id ?? null;
  const syn = activeSynergy();
  d.combat.party = members.map(hero => {
    const stats = combatStats(hero, syn);
    return { hero, position: archetypeById(hero.archetype).position, hp: stats.hp, maxHp: stats.hp, stats, turnCd: 0, actions: 0, guard: 0 };
  });
  emit({ type: 'floor', floor: 1, boss: false });
  return true;
}

export function stopRun() {
  if (state.dungeon.running) endRun('retreat');
}

function endRun(reason) {
  const d = state.dungeon;
  d.running = false;
  d.floorProgress = 0;
  d.combat.active = false;
  emit({ type: 'end', reason });
}

function log(msg) {
  state.dungeon.log.push(msg);
  if (state.dungeon.log.length > 30) state.dungeon.log.shift();
}

// Registro legible + contadores de logros y encargos, a partir de los eventos
function record(ev) {
  const name = id => archetypeById(heroById(id)?.archetype)?.name ?? '';
  const st = state.stats;
  if (ev.type === 'skill') {
    log(ev.side === 'hero' ? `✨ ${name(ev.from)} usa ${ev.name}.` : `⚔️ ¡El jefe usa ${ev.name}!`);
  } else if (ev.type === 'attack' && ev.side === 'hero' && ev.crit) {
    st.crits += 1;
    advance('crits');
    log(`🗡️ ¡Crítico! ${name(ev.from)} inflige ${fmt(ev.dmg)}.`);
  } else if (ev.type === 'ko' && ev.side === 'hero') {
    log(`☠️ ${name(ev.id)} ha caído.`);
  } else if (ev.type === 'ko') {
    st.kills += 1;
    advance('kills');
  }
}

function rollDrop() {
  if (Math.random() >= 0.4) return null;
  return grantItem(Math.floor(Math.random() * Math.min(EQUIPMENT_TIERS.length, state.era)));
}

function grantItem(tierIdx) {
  const b = EQUIPMENT_ITEMS[Math.floor(Math.random() * EQUIPMENT_ITEMS.length)];
  const t = EQUIPMENT_TIERS[Math.min(tierIdx, EQUIPMENT_TIERS.length - 1)];
  state.inventory.push({ id: nextEquipId++, baseId: b.id, tierId: t.id });
  return { name: `${b.name} ${t.name}`, baseId: b.id };
}

function clearFloor() {
  const d = state.dungeon;
  const floor = d.floor;
  const boss = floor % ECON.bossEvery === 0;
  const rewards = floorRewards(floor);
  state.gold += rewards.gold;
  state.reputation += rewards.rep;
  state.tokens += rewards.tokens;

  const drop = boss ? rollDrop() : null;
  if (drop) d.lastDrop = { ...drop, time: Date.now() };
  if (boss) log(`👑 Piso ${floor} superado: +${fmt(rewards.gold)} oro, +${rewards.tokens} ficha(s).${drop ? ` 🎁 ¡Encontraste ${drop.name}!` : ''}`);

  const st = state.stats;
  st.floors += 1;
  advance('floors');
  if (boss) { st.bosses += 1; advance('bosses'); }
  if (d.combat.synergy) {
    advance('synergy');
    if (!st.synergiesUsed.includes(d.combat.synergy)) st.synergiesUsed.push(d.combat.synergy);
  }
  d.bestDepth = Math.max(d.bestDepth, floor);
  st.maxDepth = Math.max(st.maxDepth, floor);

  d.combat.active = false;
  d.floorProgress = 0;
  emit({ type: 'clear', floor, rewards, drop });

  const heal = ECON.floorHeal + hallBonus('infirmary');
  for (const p of d.combat.party) {
    if (p.hp > 0) p.hp = Math.min(p.maxHp, p.hp + Math.round(p.maxHp * heal));
  }
  d.floor += 1;
  d.combat.enemies = [];
  emit({ type: 'floor', floor: d.floor, boss: d.floor % ECON.bossEvery === 0 });
}

function tickDungeon(dt) {
  const d = state.dungeon;
  if (!d.running) return;
  const c = d.combat;
  if (!c.active) {
    d.floorProgress += (dt / ECON.floorTimeSec) * 2; // avanzar por el pasillo
    if (d.floorProgress >= 0.9) {
      c.enemies = spawnEnemies(d.floor, eraData().id);
      c.active = true;
      c.time = 0;
      emit({ type: 'spawn', enemies: c.enemies });
    }
    return;
  }
  const result = stepCombat(c, dt, emit);
  if (result === 'win') clearFloor();
  else if (result === 'lose') {
    log(`🛑 Piso ${d.floor}: El equipo ha sido derrotado. Fin de la expedición.`);
    endRun('defeat');
  }
}

// ---------- Salas del gremio (Reputación) ----------
export function hallLevel(id) { return state.halls[id] ?? 0; }
export function hallBonus(id) { return hallLevel(id) * HALLS.find(h => h.id === id).gain; }
export function hallCost(id) { return Math.ceil(HALL.costBase * Math.pow(HALL.costGrowth, hallLevel(id))); }
export function canUpgradeHall(id) { return hallLevel(id) < HALL.maxLevel && state.reputation >= hallCost(id); }
export function upgradeHall(id) {
  if (!canUpgradeHall(id)) return false;
  state.reputation -= hallCost(id);
  state.halls[id] = hallLevel(id) + 1;
  return true;
}

// ---------- Tablón de encargos ----------
function newContract() {
  const taken = state.contracts.map(c => c.type);
  const pool = CONTRACT_TYPES.filter(t => !taken.includes(t.id));
  const type = pool[Math.floor(Math.random() * pool.length)];
  const level = Math.min(20, state.stats.contracts);
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    type: type.id,
    goal: Math.floor(type.base + type.perLevel * level),
    progress: 0,
    reward: { rep: Math.round((10 + 4 * level) * globalMult()), tokens: 2 + Math.floor(level / 5) },
  };
}
export function ensureContracts() {
  while (state.contracts.length < 3) state.contracts.push(newContract());
  return state.contracts;
}
export function contractText(c) { return CONTRACT_TYPES.find(t => t.id === c.type).text(c.goal); }
function advance(type) {
  for (const c of state.contracts) if (c.type === type && c.progress < c.goal) c.progress += 1;
}
export function claimContract(id) {
  const c = state.contracts.find(x => x.id === id);
  if (!c || c.progress < c.goal) return null;
  state.contracts = state.contracts.filter(x => x !== c);
  state.reputation += c.reward.rep;
  state.tokens += c.reward.tokens;
  state.stats.contracts += 1;
  ensureContracts();
  return c.reward;
}

// ---------- Logros ----------
export function achievementProgress(a) {
  const st = state.stats;
  const value = { pulls: state.totalPulls, eras: state.eraHistory.length, synergies: st.synergiesUsed.length }[a.stat] ?? st[a.stat];
  return { value: Math.min(value, a.goal), done: value >= a.goal, claimed: state.achievements.includes(a.id) };
}
export function claimAchievement(id) {
  const a = ACHIEVEMENTS.find(x => x.id === id);
  if (!a) return false;
  const p = achievementProgress(a);
  if (!p.done || p.claimed) return false;
  state.achievements.push(id);
  state.tokens += a.tokens;
  return true;
}

// ---------- Recompensa diaria ----------
function dayKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
export function dailyInfo(now = new Date()) {
  const { last, streak } = state.daily;
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  // `last` posterior a hoy = reloj atrasado: no se vuelve a cobrar
  const available = !last || last < dayKey(now);
  const next = available ? (last === dayKey(yesterday) ? streak % DAILY_TOKENS.length + 1 : 1) : streak;
  return { available, day: next, tokens: DAILY_TOKENS[Math.max(1, next) - 1] };
}
export function claimDaily(now = new Date()) {
  const info = dailyInfo(now);
  if (!info.available) return null;
  state.daily = { last: dayKey(now), streak: info.day };
  state.tokens += info.tokens;
  return info;
}

// ---------- Eras (prestigio) ----------
export function canPrestige() {
  const next = nextEraData();
  return next !== null && state.dungeon.bestDepth >= next.unlockDepth;
}

export function prestigeInfo() {
  const next = nextEraData();
  if (!next) return null;
  return { next, needDepth: next.unlockDepth, haveDepth: state.dungeon.bestDepth, newMult: next.prestigeMult };
}

export function declareNewEra() {
  if (!canPrestige()) return false;
  if (state.dungeon.running) endRun('retreat');
  const next = nextEraData();
  state.eraHistory.push({ era: state.era, name: eraData().name, depth: state.dungeon.bestDepth, when: Date.now() });
  state.era += 1;
  state.lifetimePrestigeMult = next.prestigeMult;
  // Reset de la corrida actual (los héroes se conservan: convención del género)
  state.gold = 0;
  state.reputation = 0;
  state.tokens = 20;
  state.dungeon = freshDungeon([`🏛️ ${next.name}: una nueva era comienza en ${next.biome.name}.`]);
  state.pityCounter = 0;
  // Regalo de Era: fichas y una pieza del nuevo tier de equipo
  const tokens = 10;
  state.tokens += tokens;
  return { tokens, item: grantItem(state.era - 1) };
}

// ---------- Tick principal + offline ----------
export function tick(dt) {
  const mult = globalMult();
  state.gold += ECON.goldPerSec * mult * dt;
  state.reputation += ECON.repPerSec * mult * dt;
  // Pasos cortos: el combate da lo mismo con la pestaña oculta (ticks de 1 s)
  for (let left = dt; left > 1e-6; left -= 0.1) tickDungeon(Math.min(0.1, left));
  state.lastSeen = Date.now();
}

// Progreso offline: recursos pasivos a eficiencia reducida (sin mazmorra).
export function applyOfflineProgress() {
  const elapsed = (Date.now() - state.lastSeen) / 1000;
  if (elapsed < 30) return null;
  const capped = Math.min(elapsed, ECON.offlineCapHours * 3600);
  const eff = ECON.offlineEfficiency * globalMult();
  const gold = ECON.goldPerSec * eff * capped;
  const rep = ECON.repPerSec * eff * capped;
  state.gold += gold;
  state.reputation += rep;
  return { seconds: capped, gold, rep };
}

// ---------- Guardado ----------
let resetting = false;

export function save() {
  if (resetting) return; // evita que beforeunload re-guarde tras un hardReset
  // El combate no se guarda: se rehace al salir de expedición
  const { bestDepth, log } = state.dungeon;
  const data = { ...state, dungeon: { bestDepth, log }, _nextHeroId: nextHeroId, _nextEquipId: nextEquipId };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

export function load() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return false;
  try {
    const data = JSON.parse(raw);
    nextHeroId = data._nextHeroId ?? 1;
    nextEquipId = data._nextEquipId ?? 1;
    delete data._nextHeroId;
    delete data._nextEquipId;
    Object.assign(state, data);

    // Migración de guardados antiguos: asegurarse que existe el inventario y equipamiento en héroes
    if (!state.inventory) state.inventory = [];
    for (const h of state.heroes) {
        if (!h.equipment) h.equipment = { arma: null, armadura: null };
    }
    if (!Array.isArray(state.team) || state.team.length !== 3) state.team = [null, null, null];
    // Un hueco puede apuntar a un héroe que ya no existe
    state.team = state.team.map(id => (heroById(id) ? id : null));
    // Las corridas no persisten offline (v0): se conserva el progreso y se
    // rehace el combate, que falta en guardados antiguos o de una Era nueva.
    const saved = state.dungeon ?? {};
    state.dungeon = freshDungeon(Array.isArray(saved.log) ? saved.log : []);
    state.dungeon.bestDepth = saved.bestDepth ?? 0;
    // Sistemas posteriores al guardado: valores por defecto
    state.stats = { ...freshStats(), ...state.stats };
    state.stats.maxDepth = Math.max(state.stats.maxDepth, state.dungeon.bestDepth, ...state.eraHistory.map(e => e.depth));
    return true;
  } catch {
    return false;
  }
}

export function hardReset() {
  resetting = true;
  localStorage.removeItem(STORAGE_KEY);
  location.reload();
}

// ---------- Formato ----------
export function fmt(n) {
  if (n >= 1e9) return (n / 1e9).toFixed(2) + 'B';
  if (n >= 1e6) return (n / 1e6).toFixed(2) + 'M';
  if (n >= 1e3) return (n / 1e3).toFixed(1) + 'K';
  return Math.floor(n).toString();
}
