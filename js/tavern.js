// ============================================================
// La Taberna del Gremio — lobby/menú principal (HD-2D).
// Diorama 3D (hd2d/tavernSet.js) habitado por parroquianos que
// pasean y charlan y por el equipo del jugador. Los botones-hotspot
// siguen en pantalla al objeto 3D que representan.
// ============================================================
import * as THREE from './vendor/three.module.min.js';
import * as audio from './audio.js';
import { getStage, webglAvailable } from './hd2d/stage.js';
import { createTavernSet } from './hd2d/tavernSet.js';
import { Actor } from './hd2d/kit.js';
import { heroDef, townDef } from './hd2d/cast.js';

const HOTSPOTS = [
  { id: 'dungeon', label: '⚔ Expediciones', hint: 'El tablón de encargos' },
  { id: 'recruit', label: '✦ Reclutar', hint: 'La barra: siempre llegan forasteros' },
  { id: 'heroes', label: '🛡 Héroes', hint: 'La mesa de la compañía' },
  { id: 'era', label: '🏛 Era', hint: 'El estandarte del gremio' },
  { id: 'guild', label: '📜 Crónica', hint: 'Junto al fuego se cuentan historias' },
  { id: 'inventory', label: '🎒 Almacén', hint: 'Cofres de botín' },
];
const PHRASES = ['¡Por el gremio!', '¿Otra ronda?', 'Dicen que el gólem volvió…', '♪ ♫', 'Yo llegué al piso 40', '¡Eh, recluta!'];

// Sitios fijos: [vecino, x, z, orientación, hundido (sentado tras un mueble)]
const SEATED = [[1, -5.75, 0.8, 'down', 0.22], [2, -4.0, -3.0, 'down', 0], [6, 5.55, -1.42, 'up', 0]];
const STROLLERS = [3, 4, 5, 7];
// Puestos del equipo alrededor de la mesa central
const TEAM_SPOTS = [[-1.75, 0.55, 'right'], [1.75, 0.6, 'left'], [0, -0.75, 'down'], [-1.15, -0.45, 'down'], [1.15, -0.45, 'down']];

const BUBBLE = 'position:absolute;left:0;top:0;pointer-events:none;white-space:nowrap;padding:4px 10px;border-radius:6px;background:#f6ecd2;color:#2b1a12;font:600 13px/1.3 "Segoe UI",sans-serif;box-shadow:0 0 0 2px #3a2416,0 4px 10px rgba(0,0,0,.5);transition:opacity .2s;opacity:0';

export function buildTavern(root, G, navigate) {
  const wrap = document.createElement('div');
  wrap.className = 'tavern-wrap scene-frame';
  const spots = HOTSPOTS.map(h => {
    const el = document.createElement('button');
    el.className = 'hotspot'; el.type = 'button'; el.dataset.go = h.id;
    el.innerHTML = `<span class="hs-label">${h.label}</span><span class="hs-hint">${h.hint}</span>`;
    el.addEventListener('click', () => { audio.sfx('click'); navigate(h.id); });
    el.addEventListener('mouseenter', () => audio.sfx('click', 0.15));
    return { id: h.id, el, x: 0, y: 0, dx: 0, dy: 0, w: 0, h: 0 };
  });

  // Sin WebGL: el mismo menú en forma de lista
  if (!webglAvailable()) {
    wrap.className = 'tavern-fallback';
    wrap.style.cssText = 'display:grid;gap:10px;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));padding:16px';
    for (const s of spots) { s.el.style.cssText = 'position:static;transform:none'; wrap.append(s.el); }
    root.appendChild(wrap); return null;
  }

  const era = G.eraData(), stage = getStage();
  const set = createTavernSet({ era: G.state.era, accent: era.biome.accent });
  const bubbles = document.createElement('div'); bubbles.style.cssText = 'position:absolute;inset:0;overflow:hidden;pointer-events:none';
  wrap.append(bubbles, ...spots.map(s => s.el));
  for (const s of spots) { s.el.style.left = s.el.style.top = '0'; }
  root.appendChild(wrap);

  // ---------- Personajes ----------
  const people = [];
  function addPerson(def, x, z, dir, o = {}) {
    const actor = new Actor(def.sheet, def.height, { selfLight: o.kind === 'seat' ? 0.3 : 0.15, aura: o.aura ?? null });
    actor.position.set(x, -(o.sink ?? 0), z); def.face.dir = dir; set.scene.add(actor);
    const p = { def, actor, x, z, dir, state: 'idle', wait: 1 + Math.random() * 4, talk: 2 + Math.random() * 9, ph: Math.random() * 5, ...o };
    people.push(p); return p;
  }
  const maid = addPerson(townDef(0), 6.3, -3.45, 'down', { kind: 'maid', tx: 6.3 });
  for (const [i, x, z, dir, sink] of SEATED) addPerson(townDef(i), x, z, dir, { kind: 'seat', sink, song: i === 2 });
  G.state.team.filter(Boolean).map(id => G.heroById(id)).filter(Boolean).slice(0, TEAM_SPOTS.length).forEach((h, i) => {
    const [x, z, dir] = TEAM_SPOTS[i];
    addPerson(heroDef(h.archetype, h.rarity), x, z, dir, { kind: 'hero', aura: G.rarityById(h.rarity)?.aura });
  });

  // Rejilla de paseo: nodos libres y tramos que no cruzan muebles
  const nodes = [];
  for (let x = -6.6; x <= 6.3; x += 0.95) for (let z = -4.1; z <= 3; z += 0.85) if (!set.blocked(x, z)) nodes.push({ x, z, to: [] });
  const clear = (a, b) => { for (let k = 0; k <= 1; k += 0.03) if (set.blocked(a.x + (b.x - a.x) * k, a.z + (b.z - a.z) * k)) return false; return true; };
  for (const a of nodes) for (const b of nodes) if (a !== b && Math.hypot(a.x - b.x, a.z - b.z) < 3.4 && clear(a, b)) a.to.push(b);
  const open = nodes.filter(n => n.to.length);
  STROLLERS.forEach((n, i) => {
    const free = open.filter(q => !q.by && !people.some(p => Math.hypot(p.x - q.x, p.z - q.z) < 1.3)), node = free[(i * 0.27 + Math.random() * 0.2) * free.length | 0] ?? open[0];
    node.by = addPerson(townDef(n), node.x, node.z, 'down', { kind: 'walk', node, prev: null });
  });

  const near = (p, r) => people.reduce((b, q) => { const d = Math.hypot(q.x - p.x, q.z - p.z); return q !== p && d < (b?.d ?? r) ? { q, d } : b; }, null)?.q;
  const faceTo = (dx, dz) => Math.abs(dx) > Math.abs(dz) * 0.8 ? (dx > 0 ? 'right' : 'left') : dz > 0 ? 'down' : 'up';
  function say(p, text) {
    if (p.bubble || people.filter(q => q.bubble).length >= 2) return;
    const el = document.createElement('div'); el.className = 'tavern-bubble'; el.style.cssText = BUBBLE; el.textContent = text; bubbles.append(el);
    p.bubble = { el, t: 0, w: el.offsetWidth, h: el.offsetHeight };
  }

  function tickPerson(p, dt, t) {
    let anim = 'idle';
    if (p.kind === 'walk') {
      if (p.state === 'idle') {
        if ((p.wait -= dt) <= 0) {
          const opts = p.node.to.filter(n => !n.by), away = opts.filter(n => n !== p.prev), next = (away.length ? away : opts)[Math.random() * (away.length || opts.length) | 0];
          if (next) { p.prev = p.node; p.node.by = null; next.by = p; p.node = next; p.state = 'walk'; } else p.wait = 1;
        }
      } else {
        const dx = p.node.x - p.x, dz = p.node.z - p.z, d = Math.hypot(dx, dz), s = 0.95 * dt;
        if (d <= s) {
          p.x = p.node.x; p.z = p.node.z; p.state = 'idle'; p.wait = Math.random() < 0.4 ? 0 : 2 + Math.random() * 4.5;
          if (p.wait) { const q = near(p, 2.6); p.dir = q ? faceTo(q.x - p.x, q.z - p.z) : p.dir === 'up' && Math.random() < 0.7 ? 'down' : p.dir; }
        } else { p.x += dx / d * s; p.z += dz / d * s; p.dir = faceTo(dx, dz); anim = 'walk'; }
      }
    } else if (p.kind === 'maid') { // atiende de un lado a otro de la barra
      const dx = p.tx - p.x;
      if (Math.abs(dx) > 0.05) { p.x += Math.sign(dx) * Math.min(Math.abs(dx), 0.9 * dt); p.dir = dx > 0 ? 'right' : 'left'; anim = 'walk'; }
      else { p.dir = 'down'; if ((p.wait -= dt) <= 0) { p.wait = 3 + Math.random() * 5; p.tx = 5.75 + Math.random() * 2.1; } }
    }
    if ((p.talk -= dt) <= 0) {
      p.talk = 7 + Math.random() * 12;
      if (p.kind !== 'hero' && anim !== 'walk') say(p, p.song ? '♪ ♫' : PHRASES[Math.random() * PHRASES.length | 0]);
    }
    p.def.face.dir = p.dir;
    const a = p.actor, br = anim === 'idle' ? Math.sin(t * 2.3 + p.ph) * 0.012 : 0;
    a.position.x = p.x; a.position.z = p.z; a.mesh.scale.set(1 - br, 1 + br, 1);
    a.setFrame(...p.def.frame(anim, anim === 'walk' ? t * 0.8 + p.ph : t * 0.7 + p.ph));
    if (a.aura) a.aura.material.opacity = 0.2 + 0.07 * Math.sin(t * 2 + p.ph);
  }

  // ---------- Interfaz anclada ----------
  const v = new THREE.Vector3();
  let cw = 0, ch = 0, hot = null;
  const project = q => { v.copy(q).project(set.camera); return [(v.x * 0.5 + 0.5) * cw, (0.5 - v.y * 0.5) * ch]; };
  const clamp = (s, w = s.w) => { s.x = Math.max(w / 2 + 8, Math.min(cw - w / 2 - 8, s.x)); s.y = Math.max(s.h / 2 + 8, Math.min(ch - s.h / 2 - 8, s.y)); };
  // Reparte los botones una vez por tamaño: parte del ancla y separa los que se pisan
  function layout() {
    const small = cw < 620;
    for (const s of spots) {
      s.w = s.el.offsetWidth; s.h = s.el.offsetHeight;
    }
    set.rest();
    for (const s of spots) { [s.ax, s.ay] = project(set.anchors[s.id].at); s.x = s.ax; s.y = s.ay; }
    const by = id => spots.find(s => s.id === id), hy = by('heroes').y, row = by('heroes').h + 16;
    if (set.tall && ch - hy > row * 2.8) { // móvil: chimenea, barra y almacén bajan al suelo libre, al alcance del pulgar
      for (const [id, x, n] of [['guild', 0.24, 1.15], ['recruit', 0.76, 1.15], ['inventory', 0.5, 2.3]]) { by(id).x = cw * x; by(id).y = hy + row * n; }
    }
    spots.forEach(s => clamp(s));
    for (let n = 0; n < 120; n++) {
      let hit = false;
      for (let i = 0; i < spots.length; i++) for (let j = i + 1; j < spots.length; j++) {
        const a = spots[i], b = spots[j], gap = small ? 7 : 12;
        const ox = (a.w + b.w) / 2 + gap - Math.abs(a.x - b.x), oy = (a.h + b.h) / 2 + gap - Math.abs(a.y - b.y);
        if (ox <= 0 || oy <= 0) continue;
        hit = true;
        if (ox < oy) { const q = (a.x <= b.x ? -1 : 1) * (ox / 2 + 0.5); a.x += q; b.x -= q; } else { const q = (a.y <= b.y ? -1 : 1) * (oy / 2 + 0.5); a.y += q; b.y -= q; }
        clamp(a); clamp(b);
      }
      if (!hit) break;
    }
    for (const s of spots) { s.dx = s.x - s.ax; s.dy = s.y - s.ay; }
  }
  function placeUI(dt) {
    const w = wrap.clientWidth, h = wrap.clientHeight;
    if (w !== cw || h !== ch) { cw = w; ch = h; layout(); set.tick(0, lastT); }
    hot = null;
    for (const s of spots) {
      if (set.tall) { s.x = s.ax + s.dx; s.y = s.ay + s.dy; } // en vertical la cámara pasea: botones quietos
      else { [s.x, s.y] = project(set.anchors[s.id].at); s.x += s.dx; s.y += s.dy; }
      const on = s.el.matches(':hover, :focus-visible'); if (on) hot = s;
      s.el.style.zIndex = on ? 3 : 2;
      clamp(s, on ? s.el.offsetWidth : s.w);
      // píxeles enteros y con holgura: el texto no tiembla con la deriva de cámara
      if (Math.abs(s.x - s.px) > 0.8 || Math.abs(s.y - s.py) > 0.8 || s.px === undefined) { s.px = Math.round(s.x); s.py = Math.round(s.y); s.el.style.translate = `${s.px}px ${s.py}px`; }
    }
    const g = set.focusGlow; if (hot) g.position.copy(set.anchors[hot.id].glow);
    g.material.opacity += ((hot ? 0.34 : 0) - g.material.opacity) * Math.min(1, dt * 8);
    for (const p of people) if (p.bubble) {
      const b = p.bubble; b.t += dt;
      if (b.t > 2.7) { b.el.remove(); p.bubble = null; continue; }
      const [x, y] = project(v.copy(p.actor.position).add({ x: 0, y: p.actor.h * 0.98, z: 0 }));
      b.el.style.opacity = b.t < 2.4 ? 1 : 0;
      b.el.style.translate = `${Math.max(6, Math.min(cw - b.w - 6, x - b.w / 2)).toFixed(1)}px ${Math.max(6, y - b.h).toFixed(1)}px`;
    }
  }

  wrap.style.touchAction = 'pan-y'; // arrastrar en horizontal mueve la cámara
  wrap.addEventListener('pointermove', e => { const r = wrap.getBoundingClientRect(); set.pointer((e.clientX - r.left) / r.width * 2 - 1, (e.clientY - r.top) / r.height * 2 - 1); });
  wrap.addEventListener('pointerleave', () => set.pointer(0, 0));
  document.fonts?.ready.then(() => { cw = 0; }); // las medidas cambian al cargar la tipografía

  let lastT = 0;
  const view = {
    scene: set.scene, camera: set.camera, look: set.look,
    update(dt, t) { lastT = t; for (const p of people) tickPerson(p, dt, t); set.tick(dt, t); placeUI(dt); },
    resize: a => set.resize(a),
    dispose() { people.forEach(p => { p.actor.dispose(); p.bubble?.el.remove(); }); set.dispose(); },
    debug: { people, spots, set, nodes: open },
  };
  stage.mount(wrap, view);
  return view;
}
