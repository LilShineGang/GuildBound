import test from 'node:test';
import assert from 'node:assert/strict';

const store = new Map();
globalThis.localStorage = {
  getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k),
};
const { SYNERGIES, ECON, ACHIEVEMENTS, DAILY_TOKENS } = await import('../js/data.js');

// Azar repetible: las comparaciones de profundidad no dependen de la suerte
let seed = 1;
Math.random = () => {
  seed = (seed + 0x6D2B79F5) | 0;
  let z = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  z = (z + Math.imul(z ^ (z >>> 7), 61 | z)) ^ z;
  return ((z ^ (z >>> 14)) >>> 0) / 4294967296;
};
let n = 0;
async function boot() { store.clear(); return import(`../js/game.js?c${n++}`); }
function setTeam(G, archs, { level = 10, rarity = 'rare' } = {}) {
  G.state.heroes = archs.map((archetype, i) => ({ id: i + 1, archetype, rarity, stars: 0, level, equipment: { arma: null, armadura: null } }));
  G.state.team = [0, 1, 2].map(i => G.state.heroes[i]?.id ?? null);
}
function run(G, maxSec = 7200) {
  assert.equal(G.startRun(), true);
  for (let t = 0; t < maxSec && G.state.dungeon.running; t += 0.2) G.tick(0.2);
  assert.equal(G.state.dungeon.running, false, 'la expedición termina');
  return G.state.dungeon.floor;
}
function avgDepth(G, runs = 30) { let s = 0; for (let i = 0; i < runs; i++) s += run(G); return s / runs; }

test('cada sinergia llega más hondo que el mismo equipo sin ella', async () => {
  const G = await boot();
  for (const syn of SYNERGIES) {
    // Media de varios niveles: un solo nivel puede quedarse clavado en un jefe
    const depth = () => [4, 8, 12, 16, 20].reduce((sum, level) => {
      setTeam(G, syn.combo, { level }); seed = 1; return sum + avgDepth(G) / 5;
    }, 0);
    const withSyn = depth();
    const bonus = syn.bonus; syn.bonus = {};
    const without = depth();
    syn.bonus = bonus;
    assert.ok(withSyn > without + 1, `${syn.id}: ${withSyn} frente a ${without}`);
    console.log(syn.id, without.toFixed(1), '→', withSyn.toFixed(1));
  }
});

test('el multiplicador de Era hace llegar más hondo', async () => {
  const G = await boot();
  setTeam(G, ['warrior', 'mage', 'ranger']);
  const depths = [1, 2.5, 6, 15].map(m => { G.state.lifetimePrestigeMult = m; seed = 1; return avgDepth(G); });
  console.log('Era', depths.map(d => d.toFixed(1)).join(' → '));
  for (let i = 1; i < depths.length; i++) assert.ok(depths[i] > depths[i - 1] + 5);
});

test('cualquier primer recluta Común supera el primer piso, y todo combate termina', async () => {
  const G = await boot();
  for (const a of ['warrior', 'mage', 'rogue', 'ranger']) {
    setTeam(G, [a], { level: 1, rarity: 'common' });
    const d = avgDepth(G);
    console.log('solo', a, d.toFixed(1));
    assert.ok(d >= 2, `${a}: ${d}`);
  }
  for (let i = 0; i < 100; i++) {
    G.state.heroes = []; G.state.tokens = 10;
    assert.notEqual(G.doPull().archetype.id, 'cleric');
  }
  setTeam(G, ['cleric', 'cleric', 'warrior'], { level: 60 });
  run(G);
});

test('los eventos cuadran con la vida real de cada combatiente', async () => {
  const G = await boot();
  setTeam(G, ['warrior', 'mage', 'cleric'], { level: 5 });
  const hp = new Map(), seen = new Set();
  const off = G.onCombat(ev => {
    seen.add(ev.type);
    if (ev.type === 'floor' && ev.floor === 1) G.state.dungeon.combat.party.forEach(p => hp.set('h' + p.hero.id, p.hp));
    if (ev.type === 'spawn') ev.enemies.forEach(e => hp.set('e' + e.uid, e.hp));
    if (ev.type === 'attack') { const k = (ev.side === 'hero' ? 'e' : 'h') + ev.to; hp.set(k, hp.get(k) - ev.dmg); }
    if (ev.type === 'heal') hp.set('h' + ev.to, hp.get('h' + ev.to) + ev.amount);
    if (ev.type === 'ko') assert.equal(hp.get((ev.side === 'enemy' ? 'e' : 'h') + ev.id), 0);
    if (ev.type === 'attack' || ev.type === 'heal') {
      for (const e of G.state.dungeon.combat.enemies) assert.equal(e.hp, hp.get('e' + e.uid));
      for (const p of G.state.dungeon.combat.party) assert.equal(p.hp, hp.get('h' + p.hero.id));
    }
    // La curación entre pisos llega después de 'clear' y antes de 'floor'
    if (ev.type === 'floor') G.state.dungeon.combat.party.forEach(p => hp.set('h' + p.hero.id, p.hp));
  });
  run(G);
  for (const t of ['floor', 'spawn', 'attack', 'skill', 'heal', 'ko', 'clear', 'end']) assert.ok(seen.has(t), t);
  off();
  seen.clear(); G.startRun(); assert.equal(seen.size, 0);
});

test('encargos, logros, salas y recompensa diaria se cobran una sola vez', async () => {
  const G = await boot();
  assert.equal(new Set(G.ensureContracts().map(c => c.type)).size, 3);
  const c = G.state.contracts[0];
  assert.equal(G.claimContract(c.id), null);
  c.progress = c.goal;
  const before = G.state.tokens;
  assert.ok(G.claimContract(c.id));
  assert.equal(G.state.tokens, before + c.reward.tokens);
  assert.equal(G.claimContract(c.id), null);
  assert.equal(G.state.contracts.length, 3);

  assert.equal(G.claimAchievement('depth10'), false);
  G.state.stats.maxDepth = 10;
  assert.equal(G.claimAchievement('depth10'), true);
  assert.equal(G.claimAchievement('depth10'), false);
  for (const a of ACHIEVEMENTS) assert.ok(Number.isFinite(G.achievementProgress(a).value), a.id);

  G.state.reputation = 0;
  assert.equal(G.upgradeHall('training'), false);
  G.state.reputation = 1000;
  setTeam(G, ['warrior']);
  const p = G.teamPower();
  assert.equal(G.upgradeHall('training'), true);
  assert.ok(G.teamPower() > p);

  const day = d => new Date(2026, 2, d, 12);
  assert.equal(G.claimDaily(day(28)).day, 1);
  assert.equal(G.claimDaily(day(28)), null);
  assert.equal(G.claimDaily(day(29)).day, 2); // cambio de hora
  assert.equal(G.claimDaily(day(27)), null);  // reloj atrasado
  assert.equal(G.claimDaily(day(31)).day, 1); // racha rota
  for (let i = 0; i < 6; i++) G.claimDaily(new Date(2026, 3, 1 + i, 12));
  assert.equal(G.state.daily.streak, DAILY_TOKENS.length);
  assert.equal(G.claimDaily(new Date(2026, 3, 7, 12)).day, 1);
});

test('fundar una Era conserva héroes, salas y logros, y regala equipo del nuevo tier', async () => {
  const G = await boot();
  setTeam(G, ['warrior']);
  G.state.halls.training = 2;
  G.state.dungeon.bestDepth = 25;
  const gift = G.declareNewEra();
  assert.equal(gift.tokens, 10);
  assert.equal(G.state.inventory.at(-1).tierId, 'iron');
  assert.equal(G.hallLevel('training'), 2);
  assert.equal(G.state.heroes.length, 1);
});

test('guardar a mitad de combate y cargar no pierde nada', async () => {
  const G = await boot();
  setTeam(G, ['warrior', 'mage', 'cleric']);
  G.ensureContracts();
  G.startRun();
  for (let i = 0; i < 300; i++) G.tick(0.2);
  G.save();
  const H = await import(`../js/game.js?c${n++}`);
  assert.equal(H.load(), true);
  assert.equal(H.state.dungeon.bestDepth, G.state.dungeon.bestDepth);
  assert.deepEqual(H.state.contracts, G.state.contracts);
  assert.deepEqual(H.state.stats, G.state.stats);
  run(H);
});
