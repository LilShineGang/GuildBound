// ============================================================
// Guildbound — bootstrap v3: pantalla de carga → taberna.
// Simulación en setInterval (sigue con la pestaña oculta);
// render con rAF.
// ============================================================
import * as G from './game.js';
import * as assets from './assets.js';
import { ERA_MONSTERS } from './data.js';
import { heroSheet } from './hd2d/people.js';
import { monsterSheet } from './hd2d/monsters.js';
import { ico } from './hd2d/icons.js';
import { showBootScreen } from './screens.js';
import { buildUI, refreshHUD, rerenderActive } from './ui.js';

async function boot() {
  const loaded = G.load();
  const bootUI = showBootScreen();
  await assets.loadAll(p => bootUI.progress(p * 0.3));
  // Pinta por adelantado los sprites de la Era para no dar tirones al entrar en combate
  const cfg = ERA_MONSTERS[G.eraData().id], jobs = [
    ...G.state.heroes.map(h => () => heroSheet(h.archetype, h.rarity)),
    ...[...cfg.pool, cfg.boss].map(n => () => monsterSheet(n)),
  ];
  for (let i = 0; i < jobs.length; i++) {
    jobs[i]();
    bootUI.progress(0.3 + 0.7 * (i + 1) / jobs.length);
    await new Promise(r => setTimeout(r));
  }
  await bootUI.done(); // «Pulsa para entrar» (desbloquea el audio)

  buildUI();

  if (loaded) {
    const off = G.applyOfflineProgress();
    if (off) {
      const hrs = (off.seconds / 3600).toFixed(1);
      const div = document.createElement('div');
      div.className = 'toast show offline-toast';
      div.innerHTML = `💤 Mientras no estabas (${hrs}h): +${G.fmt(off.gold)} ${ico('gold', 20)} +${G.fmt(off.rep)} ${ico('rep', 20)}`;
      document.getElementById('toast-zone').appendChild(div);
      setTimeout(() => { div.classList.remove('show'); setTimeout(() => div.remove(), 400); }, 5000);
    }
  }

  // --- Simulación (independiente del render) ---
  let lastSim = performance.now();
  let saveTimer = 0;
  let lastRunning = G.state.dungeon.running;
  setInterval(() => {
    const now = performance.now();
    const dt = Math.min(1.0, (now - lastSim) / 1000);
    lastSim = now;
    G.tick(dt);
    if (lastRunning !== G.state.dungeon.running) {
      lastRunning = G.state.dungeon.running;
      rerenderActive();
    }
    saveTimer += dt;
    if (saveTimer >= 5) { saveTimer = 0; G.save(); }
  }, 200);

  // --- Render del HUD ---
  function frame() {
    refreshHUD();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  window.addEventListener('beforeunload', () => G.save());
  window.GB = G; // consola de depuración
}

boot();
