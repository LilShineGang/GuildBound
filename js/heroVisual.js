// ============================================================
// Visual de héroes en menús: sprites originales animados sobre un
// pedestal iluminado, retratos y lectura de rareza (color y aura).
// Ticker propio autogestionado.
// ============================================================
import { heroSheet, ANIM, FW, FH } from './hd2d/people.js';
import { RARITIES } from './data.js';

const live = new Set(); // { canvas, archetype, rarityId, mode, ph }

export function rarityDef(id) { return RARITIES.find(r => r.id === id); }

// mode: 'idle' (respira quieto) | 'walk' (anda mirando al frente)
export function attachHeroCanvas(canvas, archetype, rarityId, mode = 'idle') {
  live.add({ canvas, archetype, rarityId, mode, ph: Math.random() * 6 });
}

let started = false;
export function startTicker() {
  if (started) return;
  started = true;
  requestAnimationFrame(function frame(now) {
    for (const it of [...live]) {
      if (!it.canvas.isConnected) { live.delete(it); continue; }
      renderHero(it.canvas, it.archetype, it.rarityId, now / 1000 + it.ph, it.mode);
    }
    requestAnimationFrame(frame);
  });
}

// Dibuja un cuadro del héroe. row: 0 lateral, 1 frontal, 2 espalda
export function drawHero(ctx, archetype, rarityId, col, row, x, y, scale) {
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(heroSheet(archetype, rarityId), col * FW, row * FH, FW, FH, x, y, FW * scale, FH * scale);
}

export function renderHero(canvas, archetype, rarityId, t, mode = 'idle') {
  const ctx = canvas.getContext('2d'), w = canvas.width, h = canvas.height, rar = rarityDef(rarityId);
  const s = Math.max(1, Math.floor(Math.min(w / 40, (h - 6) / (FH - 2)))), cx = Math.round(w / 2), gy = Math.round(h - 5 * s);
  ctx.clearRect(0, 0, w, h);
  const color = rar?.color ?? '#9aa5b1', pulse = rar?.aura ? 0.85 + 0.15 * Math.sin(t * 2.2) : 0.6;
  // Foco cenital y pedestal
  const beam = ctx.createLinearGradient(0, 0, 0, gy);
  beam.addColorStop(0, color + (rar?.aura ? '55' : '26')); beam.addColorStop(1, color + '08');
  ctx.fillStyle = beam; ctx.beginPath(); ctx.moveTo(cx - 9 * s, 0); ctx.lineTo(cx + 9 * s, 0); ctx.lineTo(cx + 17 * s, gy); ctx.lineTo(cx - 17 * s, gy); ctx.fill();
  const g = ctx.createRadialGradient(cx, gy, 1, cx, gy, 20 * s);
  g.addColorStop(0, color + 'aa'); g.addColorStop(1, color + '00');
  ctx.globalAlpha = pulse; ctx.save(); ctx.translate(0, gy * 0.72); ctx.scale(1, 0.28); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h * 3); ctx.restore(); ctx.globalAlpha = 1;
  ctx.fillStyle = 'rgba(4,3,10,.55)'; ctx.beginPath(); ctx.ellipse(cx, gy, 10 * s, 2.6 * s, 0, 0, 7); ctx.fill();
  drawHero(ctx, archetype, rarityId, ANIM[mode === 'walk' ? 'walk' : 'idle'](t * (mode === 'walk' ? 0.8 : 1)), 1, cx - 22 * s, gy - 49 * s, s);
  // Chispas de rareza
  const n = ['rare', 'epic', 'legendary', 'mythic'].indexOf(rarityId) + 1;
  ctx.fillStyle = rar?.aura ?? color;
  for (let i = 0; i < n * 3; i++) {
    const k = (t * 0.35 + i * 0.381) % 1, px = cx + Math.sin(i * 2.4 + t * 0.6) * 15 * s;
    ctx.globalAlpha = Math.sin(k * Math.PI) * 0.9; ctx.fillRect(Math.round(px), Math.round(gy - k * 44 * s), s, s);
  }
  ctx.globalAlpha = 1;
}

// Compatibilidad con el rascado de premios
export const renderHeroCanvas = (canvas, archetype, rarity, t = 0) => renderHero(canvas, archetype, rarity.id, t);

// Retrato (busto ampliado) con marco de rareza
export function drawFace(ctx, archetype, rarityId, x, y, px) {
  const g = ctx.createLinearGradient(x, y, x, y + px), c = rarityDef(rarityId)?.color ?? '#666';
  ctx.fillStyle = '#141126'; ctx.fillRect(x, y, px, px);
  g.addColorStop(0, c + '99'); g.addColorStop(1, c + '11'); ctx.fillStyle = g; ctx.fillRect(x, y, px, px);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(heroSheet(archetype, rarityId), 9, FH + 5, 26, 26, x, y, px, px);
}
export function facePortrait(archetype, rarityId, px = 78) {
  const div = document.createElement('div'), c = document.createElement('canvas');
  div.className = 'face-portrait'; div.style.borderColor = rarityDef(rarityId)?.color ?? '#666';
  c.width = c.height = px; drawFace(c.getContext('2d'), archetype, rarityId, 0, 0, px); div.appendChild(c);
  return div;
}
