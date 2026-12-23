# Guildbound — beta web jugable

Beta del loop completo de **Guildbound** (ver `../CLAUDE.md` para el brief de
diseño). Es la fase "prototipo jugable primero" previa al port a Unity: sirve
para validar el pacing de recursos, el muro de la mazmorra, la economía del
gacha y la cadencia de Eras antes de invertir en el motor final y en arte.

## Cómo jugar

```
node server.js
# → http://localhost:8123
```

Sin dependencias: HTML + ES modules + Canvas. Guardado automático en
`localStorage` cada 5 s, con progreso offline (75% eficiencia, máx. 12 h).

## v3 — Taberna-lobby y arte profesional (2026-07-09)

- **Menú = lobby de taberna** interactivo (`js/tavern.js`): chimenea animada,
  barra con tabernera, tablón, estandarte de Era, NPCs paseando con diálogo,
  partículas y viñeta. Los botones-hotspot llevan a cada sección.
- **Pantalla de carga** con progreso y consejos + **transiciones** entre
  pantallas (`js/screens.js`).
- **Arte del pack CC0 «Ninja Adventure»** (pixel-boy) en `assets/`:
  personajes anime-chibi animados, monstruos por Era, retratos faceset,
  FX de impacto, música y SFX. Créditos: `assets/CREDITS.md`.
- **Audio** (`js/audio.js`): música por pantalla con crossfade + SFX; mute
  persistido; desbloqueo en el primer gesto (política de autoplay).
- **Gachapón**: minijuego de máquina de cápsulas (girar → caída → 3 golpes →
  estallido) en lugar del scratch original.
- Tipografía Cinzel local (`assets/fonts/`).

## Qué incluye

- **Recursos idle**: Oro (niveles), Reputación (salas del gremio), Fichas (contratos).
- **5 arquetipos** con fila y habilidad propias, **6 rarezas**, duplicados → estrellas
  (+20% stats), pity de Épico+ cada 30 contratos.
- **Combate por turnos automático** (`js/combat.js`): 2-3 monstruos o un jefe por piso,
  filas delantera y trasera, críticos, guardia, área y curación. Las sinergias, el
  multiplicador de Era y las salas cuentan en la pelea. Jefe cada 5 pisos.
- **5 sinergias** de equipo, **equipo** (arma y armadura, 4 tiers) que suelta el jefe.
- **4 Eras de prestigio** con multiplicador permanente, bioma, rareza y tier de equipo
  nuevos, y un regalo con rasca al fundarla.
- **Tablón de encargos** (3 activos), **logros**, **recompensa diaria** con rasca y racha
  de 7 días, y **salas del gremio** permanentes.

## Eventos de combate para la escena

`G.onCombat(fn)` devuelve la función para dejar de escuchar. Los eventos se emiten
dentro de `tick()`; `from`, `to` e `id` son el id del héroe o el `uid` del enemigo.

| Evento | Campos |
|---|---|
| `floor` | `floor, boss` |
| `spawn` | `enemies` |
| `skill` | `side, from, id, name` (justo antes de sus golpes o curas) |
| `attack` | `side, from, to, dmg, crit, skill` (`dmg` es la vida que quita de verdad) |
| `heal` | `from, to, amount` |
| `ko` | `side, id` |
| `clear` | `floor, rewards, drop` |
| `end` | `reason` (`defeat` o `retreat`) |

## Pruebas y equilibrio

- `npm test`: guardados, combate, eventos y recompensas.
- `npm run balance -- 5 30 enemyGrowth=1.06`: simula 5 partidas de 30 h y dice cuánto
  tarda en abrirse cada Era. Los pares `clave=valor` prueban cambios de `ECON`.

## Pendiente

- Monetización (ads/IAP): fuera de la beta por diseño.
- El port a Unity (motor confirmado para producción).

## Estructura

| Archivo | Qué contiene |
|---|---|
| `js/data.js` | Constantes: rarezas, arquetipos, habilidades, sinergias, Eras, economía |
| `js/game.js` | Estado, tick, gacha+pity, mazmorra, progreso, prestigio, guardado |
| `js/combat.js` | Reglas de la pelea |
| `js/panels.js` | Encargos, salas, logros y premios con rasca |
| `js/scratch.js` | Componente scratch-reveal reutilizable |
| `js/ui.js` | Pantallas de sección |
| `js/main.js` | Bootstrap, bucle de simulación, progreso offline |

Consola de depuración: `window.GB` expone el módulo de juego
(`GB.state`, `GB.doPull()`, etc.).
