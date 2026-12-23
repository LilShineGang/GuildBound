import test from 'node:test';
import assert from 'node:assert/strict';

const store = new Map();
globalThis.localStorage = {
  getItem: k => store.get(k) ?? null,
  setItem: (k, v) => store.set(k, v),
  removeItem: k => store.delete(k),
};
const { STORAGE_KEY } = await import('../js/data.js');

let n = 0;
// Módulo de juego nuevo (estado limpio), con un guardado opcional
async function boot(save) {
  store.clear();
  if (save) store.set(STORAGE_KEY, JSON.stringify(save));
  const G = await import(`../js/game.js?${n++}`);
  if (save) assert.equal(G.load(), true);
  return G;
}
const hero = (id, extra = {}) => ({ id, archetype: 'warrior', rarity: 'epic', stars: 0, level: 20, ...extra });
const oldSave = dungeon => ({
  gold: 5, reputation: 1, tokens: 3, heroes: [hero(1)], team: [1, null, null],
  dungeon, era: 2, lifetimePrestigeMult: 2.5, pityCounter: 0, totalPulls: 1,
  lastSeen: Date.now(), eraHistory: [], _nextHeroId: 2,
});
function playsAFloor(G) {
  assert.equal(G.startRun(), true);
  for (let i = 0; i < 3000 && G.state.dungeon.bestDepth < 1; i++) G.tick(0.2);
  assert.ok(G.state.dungeon.bestDepth >= 1, 'supera al menos un piso');
}

test('se puede salir de expedición tras fundar una nueva Era', async () => {
  const G = await boot();
  G.state.heroes.push({ ...hero(1), equipment: { arma: null, armadura: null } });
  G.state.team = [1, null, null];
  G.state.dungeon.bestDepth = 25;
  assert.equal(G.declareNewEra(), true);
  assert.equal(G.state.dungeon.bestDepth, 0);
  playsAFloor(G);
});

test('carga un guardado anterior al combate por turnos y conserva la profundidad', async () => {
  const G = await boot(oldSave({ running: true, floor: 7, bestDepth: 12, floorProgress: 0.4, log: ['x'] }));
  assert.equal(G.state.dungeon.running, false);
  assert.equal(G.state.dungeon.bestDepth, 12);
  G.state.dungeon.bestDepth = 0;
  playsAFloor(G);
});

test('carga un guardado roto por el cambio de Era, incluso con la corrida a medias', async () => {
  playsAFloor(await boot(oldSave({ running: true, floor: 1, bestDepth: 0, floorProgress: 0, log: [] })));
});

test('un hueco del equipo que apunta a un héroe inexistente queda vacío', async () => {
  const G = await boot({ ...oldSave({ bestDepth: 0 }), team: [1, 99, null] });
  assert.deepEqual(G.state.team, [1, null, null]);
  playsAFloor(G);
});
