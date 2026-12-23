// Simula a un jugador que recluta, sube niveles, equipa y repite expediciones.
// Mide cuánto tarda en abrir cada Era. Uso: node tools/balance.mjs [partidas] [horasMax] [clave=valor de ECON...]
process.removeAllListeners("warning");
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const N = +(process.argv[2] ?? 5), MAX_H = +(process.argv[3] ?? 60);
const { HALLS, ACHIEVEMENTS, ECON } = await import('../js/data.js');
for (const arg of process.argv.slice(4)) { const [k, v] = arg.split('='); if (k === 'enemyScale') for (const s of ['hp', 'atk', 'def']) ECON.enemyBase[s] *= +v; else ECON[k] = +v; }

function manage(G) {
  const s = G.state;
  G.ensureContracts().filter(c => c.progress >= c.goal).forEach(c => G.claimContract(c.id));
  ACHIEVEMENTS.forEach(a => G.claimAchievement(a.id));
  HALLS.forEach(h => G.upgradeHall(h.id));
  while (G.canPull()) G.doPull();
  // Mejor trío por poder real (incluye sinergia)
  const top = [...s.heroes].sort((a, b) => G.heroPower(b) - G.heroPower(a)).slice(0, 9);
  let best = 0, team = s.team;
  for (let i = 0; i < top.length; i++) for (let j = i + 1; j < Math.max(top.length, i + 2); j++) for (let k = j + 1; k < Math.max(top.length, j + 2); k++) {
    s.team = [top[i], top[j], top[k]].map(h => h?.id ?? null);
    const p = G.teamPower();
    if (p > best) { best = p; team = s.team; }
  }
  s.team = team;
  const members = team.filter(Boolean).map(G.heroById);
  for (const type of ['arma', 'armadura']) {
    const items = s.inventory.map(i => ({ id: i.id, e: G.equipStats(i.id) })).filter(i => i.e.type === type)
      .sort((a, b) => G.statPower({ hp: 0, atk: 0, def: 0, spd: 0, ...b.e.stats }) - G.statPower({ hp: 0, atk: 0, def: 0, spd: 0, ...a.e.stats }));
    members.forEach((h, i) => items[i] && G.equipItem(h.id, items[i].id));
  }
  for (;;) {
    const h = members.reduce((a, b) => (b.level < a.level ? b : a));
    if (!G.levelUpHero(h.id)) break;
  }
}

for (let n = 0; n < N; n++) {
  const G = await import(`../js/game.js?sim${n}`);
  let t = 0, runs = 0, out = [];
  while (t < MAX_H * 3600) {
    if (!G.state.dungeon.running) {
      if (G.canPrestige()) { out.push(`Era ${G.state.era}→${G.state.era + 1}: ${(t / 3600).toFixed(1)}h`); G.declareNewEra(); }
      manage(G); G.startRun(); runs++;
    }
    G.tick(0.2); t += 0.2;
  }
  const s = G.state;
  console.log(out.join(' · ') || 'sin Eras', `| fin: piso ${s.dungeon.bestDepth}, niveles ${s.team.map(i => G.heroById(i)?.level)}, ${runs} salidas, sinergia ${G.activeSynergy()?.id}`);
}
