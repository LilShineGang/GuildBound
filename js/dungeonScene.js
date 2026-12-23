// ============================================================
// Escena de mazmorra v4 (HD-2D): diorama 3D con sprites, luz
// dinámica y profundidad de campo. Representa el combate REAL:
// enemigos, PV, daño y muertes salen de G.state / G.onCombat.
// ============================================================
import * as THREE from './vendor/three.module.min.js';
import * as audio from './audio.js';
import { getStage, webglAvailable } from './hd2d/stage.js';
import { createDiorama } from './hd2d/diorama.js';
import { BIOMES } from './hd2d/biomes.js';
import { Actor, glowSprite, spriteSheet } from './hd2d/kit.js';
import { fxCanvas, FX_SIZE } from './hd2d/fx.js';
import { heroDef, monsterDef } from './hd2d/cast.js';

const RANGED = { mage: 0x9f7bff, cleric: 0xffe9a0, ranger: 0xb8ff9a };
const HIT_FX = { warrior: ['slash', 'steel'], rogue: ['claws', 'steel'], ranger: ['star', 'leaf'], mage: ['nova', 'arcane'], cleric: ['star', 'holy'] };
const HERO_COLOR = { warrior: '#ffd166', rogue: '#ffb38a', ranger: '#c3f584', mage: '#c9b0ff', cleric: '#fff0b0' };
const ORDER = { front: 0, mid: 1, back: 2 };
const SPOTS = [[-1.4, 0.45], [-2.95, -0.6], [-4.25, 0.75]]; // vanguardia → retaguardia
const FOE_SPOTS = [[1.9, 0.2], [3.5, -0.9], [3.9, 1.2], [5.3, 0.1]];
const ease = k => 1 - (1 - k) ** 3;

export function attachDungeonScene(container, G) {
  container.classList.add('scene-frame');
  if (!webglAvailable()) {
    container.innerHTML = '<p class="scene-fallback">Tu navegador no permite gráficos 3D (WebGL 2). La expedición sigue funcionando: consulta el registro.</p>';
    return null;
  }
  const stage = getStage(), era = G.eraData();
  const dio = createDiorama(BIOMES[era.id] ?? BIOMES[1]);
  const queue = [];
  const off = G.onCombat(ev => { queue.push(ev.type === 'spawn' ? { ...ev, enemies: ev.enemies.map(e => ({ ...e })) } : ev); if (queue.length > 60) queue.splice(0, 30); });

  const hud = document.createElement('canvas'); hud.className = 'scene-hud';
  const banner = document.createElement('div'); banner.className = 'scene-banner';
  const bossBar = document.createElement('div'); bossBar.className = 'boss-bar hidden';
  bossBar.innerHTML = '<div class="boss-name"></div><div class="boss-track"><i class="lag"></i><i class="now"></i></div><div class="boss-hp"></div>';
  const hint = document.createElement('div'); hint.className = 'scene-hint';
  container.append(hud, bossBar, banner, hint);
  const ctx = hud.getContext('2d');

  const heroes = new Map(), foes = new Map();
  const numbers = [], bolts = [], fx = [], timers = [];
  let speed = 0, bannerT = 0, zoomT = 0;
  const later = (s, f) => timers.push({ s, f });
  const tmp = new THREE.Vector3();

  // ---------- Actores ----------
  function syncParty() {
    const live = G.state.dungeon.running ? G.state.dungeon.combat?.party ?? [] : [];
    const list = live.length ? live.map(p => ({ h: p.hero, p })) : G.state.team.filter(Boolean).map(id => ({ h: G.heroById(id) })).filter(o => o.h);
    const keep = new Set(), rank = o => ORDER[G.archetypeById(o.h.archetype).position];
    list.sort((a, b) => rank(a) - rank(b));
    list.forEach(({ h, p }, i) => {
      keep.add(h.id);
      let u = heroes.get(h.id);
      if (!u) {
        const def = heroDef(h.archetype, h.rarity), actor = new Actor(def.sheet, def.height, { aura: G.rarityById(h.rarity)?.aura });
        u = { id: h.id, def, actor, arch: h.archetype, act: null, ph: Math.random() * 3, hurt: 0 };
        dio.scene.add(actor); heroes.set(h.id, u);
      }
      u.home = SPOTS[i] ?? SPOTS[2];
      u.p = p; u.down = p ? p.hp <= 0 : false;
    });
    for (const [id, u] of heroes) if (!keep.has(id)) { dio.scene.remove(u.actor); u.actor.dispose(); heroes.delete(id); }
  }

  function spawnFoe(e, i, n) {
    if (foes.has(e.uid)) return;
    const def = monsterDef(e.mon, e.boss), actor = new Actor(def.sheet, def.height, { selfLight: 0.32, aura: e.boss ? '#ff4a3a' : null });
    const spot = e.boss ? [3.1, 0] : FOE_SPOTS[i % 4];
    foes.set(e.uid, { id: e.uid, e, def, actor, home: spot, enter: 0, act: null, ph: Math.random() * 3, shown: e.hp, lag: e.hp, hurt: 0, dead: 0, boss: e.boss, pending: 0 });
    dio.scene.add(actor);
  }
  function removeFoe(f) { dio.scene.remove(f.actor); f.actor.dispose(); foes.delete(f.id); }

  // ---------- Efectos ----------
  const head = u => tmp.copy(u.actor.position).add({ x: 0, y: u.actor.h * 0.95, z: 0 }).clone();
  const chest = u => tmp.copy(u.actor.position).add({ x: 0, y: u.actor.h * 0.5, z: 0.15 }).clone();
  function number(u, txt, color, big) {
    numbers.push({ p: head(u), txt, color, big, t: 0, dx: (Math.random() - 0.5) * 0.5 });
    if (numbers.length > 30) numbers.shift();
  }
  function burst([kind, pal], pos, size) {
    const sheet = spriteSheet(`fx/${kind}/${pal}`, fxCanvas(kind, pal), FX_SIZE, FX_SIZE);
    const map = sheet.map.clone(); map.repeat.set(1 / sheet.cols, 1); map.needsUpdate = true;
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, fog: false, color: new THREE.Color().setScalar(pal === 'smoke' ? 0.5 : 1.15) }));
    m.position.copy(pos); m.position.z += 0.5; m.scale.setScalar(size); m.renderOrder = 6; dio.scene.add(m);
    fx.push({ m, n: sheet.cols, t: 0, dur: 0.34 });
  }
  function flashLight(pos, color, power) { dio.fxLight.color.set(color); dio.fxLight.position.copy(pos).add({ x: 0, y: 0.4, z: 1.2 }); dio.fxLight.intensity = power; }
  function bolt(from, to, color, hit) {
    const m = glowSprite(color, 0.9, 1); m.material.color.multiplyScalar(2.4); dio.scene.add(m);
    bolts.push({ m, a: chest(from), b: () => chest(to), t: 0, dur: 0.26, hit, color });
  }

  // ---------- Dirección de los sucesos ----------
  function play(ev) {
    if (ev.type === 'floor') { showBanner(ev.boss ? `Piso ${ev.floor} · Jefe` : `Piso ${ev.floor}`, ev.boss); if (ev.boss) audio.sfx('boss', 0.4); }
    else if (ev.type === 'spawn') { ev.enemies.forEach((e, i) => spawnFoe(e, i, ev.enemies.length)); if (ev.enemies.some(e => e.boss)) zoomT = 1; }
    else if (ev.type === 'attack') attack(ev);
    else if (ev.type === 'skill') { const u = (ev.side === 'enemy' ? foes : heroes).get(ev.from); if (u) { number(u, ev.name, '#ffe9a8', false); flashLight(chest(u), RANGED[u.arch] ?? 0xffc070, 26); } }
    else if (ev.type === 'heal') {
      const u = heroes.get(ev.to), s = heroes.get(ev.from); if (!u) return;
      if (s) s.act = { t: 0, dur: 0.4, kind: 'cast' };
      later(0.16, () => { number(u, '+' + ev.amount, '#8dffa8', false); burst(['rise', 'leaf'], chest(u), 2.8); flashLight(chest(u), 0x9dffb0, 22); });
    } else if (ev.type === 'ko' && ev.side === 'enemy') { const f = foes.get(ev.id); if (f) f.ko = true; }
    else if (ev.type === 'end' && ev.reason === 'defeat') showBanner('Expedición derrotada', true);
  }

  function attack(ev) {
    const mine = ev.side === 'hero', a = (mine ? heroes : foes).get(ev.from), b = (mine ? foes : heroes).get(ev.to);
    if (!b) return;
    const ranged = mine && RANGED[a?.arch];
    b.pending++;
    const impact = () => {
      b.pending--; b.hurt = 1;
      if (b.shown !== undefined) b.shown = Math.max(0, b.shown - ev.dmg);
      number(b, ev.crit ? ev.dmg + '!' : String(ev.dmg), mine ? (ev.crit ? '#fff3b0' : HERO_COLOR[a?.arch] ?? '#ffffff') : '#ff8a7a', ev.crit);
      burst(mine ? HIT_FX[a?.arch] ?? ['star', 'steel'] : ['claws', 'blood'], chest(b), (ev.crit ? 3.4 : 2.5) * (b.boss ? 1.35 : 1));
      flashLight(chest(b), mine ? ranged || 0xffd9a0 : 0xff6a4a, (ev.crit ? 60 : 30) * (b.boss ? 0.45 : 1));
      dio.cam.shake = Math.min(1, dio.cam.shake + (ev.crit ? 0.65 : mine ? 0.22 : 0.35));
      audio.sfx('hit', ev.crit ? 0.32 : 0.18);
    };
    if (!a) return impact();
    a.act = { t: 0, dur: ranged ? 0.42 : 0.5, kind: ranged ? 'cast' : 'melee', to: b };
    if (ranged) later(0.12, () => bolt(a, b, ranged, impact)); else later(0.2, impact);
  }

  function showBanner(text, hot) { banner.textContent = text; banner.classList.toggle('hot', !!hot); banner.classList.add('show'); bannerT = 1.7; }

  // ---------- Cuadro ----------
  function poseUnit(u, dt, t, dir, walking) {
    const a = u.actor; let x = u.home[0], z = u.home[1], y = 0, anim = walking ? 'walk' : 'idle';
    if (u.act) {
      u.act.t += dt; const k = u.act.t / u.act.dur;
      if (k >= 1) u.act = null;
      else {
        anim = 'attack';
        const s = k < 0.4 ? ease(k / 0.4) : 1 - ease((k - 0.4) / 0.6);
        if (u.act.kind === 'melee') {
          const q = u.act.to.actor.position, gap = (u.act.to.actor.w + a.w) * 0.36 * dir;
          x += (q.x - gap - x) * s; z += (q.z + 0.1 - z) * s; y = Math.sin(Math.min(1, k / 0.4) * Math.PI) * 0.35;
        } else x += dir * 0.18 * s;
      }
    }
    u.hurt = Math.max(0, u.hurt - dt * 4.5);
    x -= dir * u.hurt * 0.22;
    a.position.set(x, 0, z); a.mesh.position.y = y;
    a.fx.uFlash.value = u.hurt > 0.6 ? (u.hurt - 0.5) * (u.boss ? 0.5 : 0.9) : 0;
    a.fx.uFlashCol.value.set(dir > 0 ? 0xff7060 : 0xffffff);
    const br = anim === 'idle' ? Math.sin(t * 2.6 + u.ph) * 0.018 : 0;
    a.mesh.scale.set(1 - br, 1 + br, 1);
    if (u.hurt > 0.3 && !u.act) anim = 'hurt';
    a.setFrame(...u.def.frame(anim, t + u.ph, u.act ? u.act.t / u.act.dur : 0));
    if (a.aura) a.aura.material.opacity = 0.24 + 0.08 * Math.sin(t * 2.2 + u.ph);
  }

  function update(dt, t) {
    const d = G.state.dungeon;
    syncParty();
    // Con la pestaña oculta los sucesos se acumulan: al volver solo cuenta el estado actual
    if (queue.length > 24) queue.length = 0;
    for (const ev of queue.splice(0)) play(ev);
    for (let i = timers.length - 1; i >= 0; i--) if ((timers[i].s -= dt) <= 0) timers.splice(i, 1)[0].f();

    // Los enemigos existen mientras el combate los tenga con vida
    const real = d.running && d.combat?.enemies || [], byId = new Map(real.map(e => [e.uid, e]));
    real.forEach((e, i) => { if (!foes.has(e.uid) && e.hp > 0) spawnFoe(e, i, real.length); });
    const fighting = [...foes.values()].some(f => !f.dead);
    const target = d.running && !fighting ? 3.1 : 0;
    speed += (target - speed) * Math.min(1, dt * 5);
    const walking = speed > 0.6;

    for (const u of heroes.values()) {
      if (u.down) {
        u.fall = Math.min(1, (u.fall ?? 0) + dt * 3); poseUnit(u, dt, t, 1, false);
        u.actor.mesh.rotation.z = u.fall * Math.PI / 2; u.actor.mesh.position.set(u.fall * 0.5, u.fall * 0.3, 0); u.actor.mat.color.setScalar(1 - u.fall * 0.5);
      } else {
        if (u.fall) { u.fall = 0; u.actor.mesh.rotation.z = 0; u.actor.mesh.position.x = 0; u.actor.mat.color.setScalar(1); }
        poseUnit(u, dt, t, 1, walking);
      }
    }
    for (const f of [...foes.values()]) {
      const e = byId.get(f.id); if (e) f.e = e;
      const gone = !e || e.hp <= 0;
      if (gone && !f.pending && !f.dead) {
        if (d.running || f.ko) { f.dead = 0.001; f.shown = 0; audio.sfx('kill', 0.25); burst(['puff', 'smoke'], chest(f), f.boss ? 6 : 3); if (f.boss) { dio.cam.shake = 1; flashLight(chest(f), 0xffd9a0, 120); } }
        else { removeFoe(f); continue; }
      }
      if (e && !f.pending) f.shown = Math.max(0, e.hp);
      f.lag += (f.shown - f.lag) * Math.min(1, dt * 4);
      f.enter = Math.min(1, f.enter + dt * 1.5);
      poseUnit(f, dt, t, -1, f.enter < 1);
      f.actor.position.x += (1 - ease(f.enter)) * 7;
      if (f.dead) {
        f.dead += dt / (f.boss ? 1.3 : 0.6); f.actor.fx.uDissolve.value = Math.min(1, f.dead); f.actor.blob.visible = false; if (f.actor.aura) f.actor.aura.visible = false;
        f.actor.position.x -= speed * dt; if (f.dead >= 1) removeFoe(f);
      }
    }

    for (let i = bolts.length - 1; i >= 0; i--) {
      const b = bolts[i]; b.t += dt; const k = Math.min(1, b.t / b.dur), q = b.b();
      b.m.position.lerpVectors(b.a, q, k); b.m.position.y += Math.sin(k * Math.PI) * 0.5; flashLight(b.m.position, b.color, 16);
      if (k >= 1) { dio.scene.remove(b.m); b.m.material.dispose(); bolts.splice(i, 1); b.hit(); }
    }
    for (let i = fx.length - 1; i >= 0; i--) {
      const f = fx[i]; f.t += dt; const k = f.t / f.dur;
      if (k >= 1) { dio.scene.remove(f.m); f.m.material.map.dispose(); f.m.material.dispose(); fx.splice(i, 1); continue; }
      f.m.material.map.offset.x = Math.floor(k * f.n) / f.n;
    }

    zoomT = Math.max(0, zoomT - dt * 0.5);
    const boss = [...foes.values()].find(f => f.boss);
    dio.cam.zoom += ((boss ? 1.04 : fighting ? 0.93 : 1) - dio.cam.zoom) * Math.min(1, dt * 1.6);
    dio.cam.panX += ((fighting ? 0.25 : -0.5) - dio.cam.panX) * Math.min(1, dt * 1.6);
    dio.lantern.position.x = -2.4; dio.tick(dt, t, speed * dt);

    // Interfaz
    if (bannerT > 0 && (bannerT -= dt) <= 0) banner.classList.remove('show');
    bossBar.classList.toggle('hidden', !boss);
    if (boss) {
      const m = boss.e.maxHp;
      bossBar.children[0].textContent = boss.e.name;
      bossBar.querySelector('.now').style.width = boss.shown / m * 100 + '%';
      bossBar.querySelector('.lag').style.width = boss.lag / m * 100 + '%';
      bossBar.children[2].textContent = `${G.fmt(Math.ceil(boss.shown))} / ${G.fmt(m)}`;
    }
    hint.textContent = heroes.size === 0 ? 'Asigna héroes al equipo en el Salón de Héroes' : d.running ? '' : 'El equipo espera órdenes…';
    drawHud(dt);
  }

  function drawHud(dt) {
    const cw = hud.clientWidth, ch = hud.clientHeight, r = Math.min(2, devicePixelRatio || 1);
    if (hud.width !== Math.round(cw * r) || hud.height !== Math.round(ch * r)) { hud.width = Math.round(cw * r); hud.height = Math.round(ch * r); }
    ctx.setTransform(r, 0, 0, r, 0, 0); ctx.clearRect(0, 0, cw, ch);
    const px = Math.max(0.72, Math.min(1.25, cw / 900));
    const at = v => { v.project(dio.camera); return [(v.x * 0.5 + 0.5) * cw, (0.5 - v.y * 0.5) * ch]; };
    for (const f of foes.values()) if (!f.boss && !f.dead && f.enter > 0.7) {
      const [x, y] = at(head(f).add({ x: 0, y: 0.22, z: 0 })), w = 58 * px, h = 6 * px;
      ctx.fillStyle = 'rgba(10,7,14,.85)'; ctx.fillRect(x - w / 2 - 2, y - 2, w + 4, h + 4);
      ctx.fillStyle = '#f2e3c0'; ctx.fillRect(x - w / 2, y, w * f.lag / f.e.maxHp, h);
      ctx.fillStyle = '#e2503f'; ctx.fillRect(x - w / 2, y, w * f.shown / f.e.maxHp, h);
      ctx.fillStyle = 'rgba(255,255,255,.3)'; ctx.fillRect(x - w / 2, y, w * f.shown / f.e.maxHp, h / 3);
    }
    ctx.textAlign = 'center'; ctx.lineJoin = 'round';
    for (let i = numbers.length - 1; i >= 0; i--) {
      const n = numbers[i]; n.t += dt; if (n.t > 1) { numbers.splice(i, 1); continue; }
      const [x, y] = at(n.p.clone()), up = n.t < 0.18 ? Math.sin(n.t / 0.18 * Math.PI / 2) * 26 : 26 + (n.t - 0.18) * 14;
      const s = (n.big ? 34 : /\d/.test(n.txt) ? 23 : 16) * px * (n.t < 0.12 ? 1.5 - n.t / 0.12 * 0.5 : 1);
      ctx.globalAlpha = Math.min(1, (1 - n.t) * 3); ctx.font = `800 ${s}px Cinzel, serif`;
      ctx.lineWidth = s * 0.24; ctx.strokeStyle = 'rgba(20,8,10,.92)'; ctx.strokeText(n.txt, x + n.dx * 50, y - up * px);
      ctx.fillStyle = n.color; ctx.fillText(n.txt, x + n.dx * 50, y - up * px); ctx.globalAlpha = 1;
    }
  }

  const view = {
    scene: dio.scene, camera: dio.camera, look: dio.look, update, resize: dio.resize,
    dispose() { off(); heroes.forEach(u => u.actor.dispose()); foes.forEach(f => f.actor.dispose()); dio.dispose(); },
    debug: { heroes, foes, dio },
  };
  stage.mount(container, view);
  return view;
}
