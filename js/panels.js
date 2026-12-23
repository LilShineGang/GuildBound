// ============================================================
// Paneles de progreso: encargos, salas, logros y premios con
// rasca. Cada función devuelve un elemento; onChange repinta.
// ============================================================
import * as G from './game.js';
import * as audio from './audio.js';
import { HALLS, HALL, ACHIEVEMENTS, DAILY_TOKENS } from './data.js';
import { openScratchReveal } from './scratch.js';
import { ico } from './hd2d/icons.js';

function card(html, cls = '') {
  const el = document.createElement('div');
  el.className = `card ${cls}`;
  el.innerHTML = html;
  return el;
}

function row(title, sub, button) {
  return `<div class="inv-item progress-row"><div><div class="equip-item-name">${title}</div><div class="equip-item-stats">${sub}</div></div>${button}</div>`;
}

function onClick(el, selector, action, onChange) {
  el.querySelectorAll(selector).forEach(b => b.addEventListener('click', () => {
    if (!action(b.dataset.id)) return;
    audio.sfx('coin');
    G.save();
    onChange();
  }));
}

// ---------- Tablón de encargos ----------
export function contractsPanel(onChange) {
  const el = card(`<h3>📌 Tablón de encargos</h3>${G.ensureContracts().map(c => row(
    G.contractText(c),
    `<span data-progress="${c.id}"></span> · ${ico('rep', 18)} ${G.fmt(c.reward.rep)} · ${ico('token', 18)} ${c.reward.tokens}`,
    `<button class="btn btn-claim" data-id="${c.id}">Cobrar</button>`)).join('')}`, 'contracts-card');
  onClick(el, '.btn-claim', G.claimContract, onChange);
  paintContracts(el);
  return el;
}

function paintContracts(root) {
  for (const c of G.state.contracts) {
    const text = root.querySelector(`[data-progress="${c.id}"]`);
    if (!text) continue;
    text.textContent = `${c.progress}/${c.goal}`;
    root.querySelector(`.btn-claim[data-id="${c.id}"]`).disabled = c.progress < c.goal;
  }
}
export function refreshContracts() {
  const el = document.querySelector('.contracts-card');
  if (el) paintContracts(el);
}

// ---------- Salas del gremio ----------
export function hallsPanel(onChange) {
  const el = card(`<h3>🏰 Salas del gremio</h3>
    <p class="muted small">Se mejoran con Reputación y se conservan entre Eras.</p>${HALLS.map(h => {
    const lvl = G.hallLevel(h.id);
    const maxed = lvl >= HALL.maxLevel;
    return row(`${h.icon} ${h.name} · Nv ${lvl}/${HALL.maxLevel}`, `${h.desc} por nivel`,
      `<button class="btn btn-hall" data-id="${h.id}" ${G.canUpgradeHall(h.id) ? '' : 'disabled'}>${maxed ? 'Máximo' : `Mejorar ${ico('rep', 18)} ${G.fmt(G.hallCost(h.id))}`}</button>`);
  }).join('')}`);
  onClick(el, '.btn-hall', G.upgradeHall, onChange);
  return el;
}

// ---------- Logros ----------
export function achievementsPanel(onChange) {
  const list = ACHIEVEMENTS.map(a => ({ a, p: G.achievementProgress(a) }))
    .sort((x, y) => (x.p.claimed - y.p.claimed) || (y.p.done - x.p.done));
  const el = card(`<h3>🏆 Logros · ${G.state.achievements.length}/${ACHIEVEMENTS.length}</h3>${list.map(({ a, p }) => row(
    `${p.claimed ? '✅ ' : ''}${a.name}`, `${a.desc} (${p.value}/${a.goal}) · ${ico('token', 18)} ${a.tokens}`,
    p.claimed ? '' : `<button class="btn btn-ach" data-id="${a.id}" ${p.done ? '' : 'disabled'}>Cobrar</button>`)).join('')}`);
  onClick(el, '.btn-ach', G.claimAchievement, onChange);
  return el;
}

// ---------- Recompensa diaria ----------
export function dailyPanel(onChange) {
  const info = G.dailyInfo();
  const el = card(`<h3>🎁 Recompensa diaria</h3>
    <p class="muted small">Día ${info.day} de ${DAILY_TOKENS.length}. Vuelve cada día para no romper la racha.</p>
    <button class="btn btn-primary btn-daily" ${info.available ? '' : 'disabled'}>${info.available ? 'Rascar el premio de hoy' : 'Vuelve mañana'}</button>`);
  el.querySelector('.btn-daily').addEventListener('click', () => {
    const got = G.claimDaily();
    if (!got) return;
    G.save();
    audio.sfx('capsule');
    openScratchReveal({
      title: `Día ${got.day}`, name: `+${got.tokens} fichas 🎟️`, sub: 'Para el próximo contrato.',
      color: '#f5c542', icon: 'item-scroll',
    }, onChange);
  });
  return el;
}

// ---------- Regalo de Era ----------
export function openEraGift(gift, era) {
  openScratchReveal({
    title: era.name, name: gift.item.name, sub: `Regalo de la nueva Era, con +${gift.tokens} fichas 🎟️`,
    color: era.biome.accent, icon: `item-${gift.item.baseId}`,
  });
}
