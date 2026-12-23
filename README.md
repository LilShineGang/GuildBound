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

Sin instalación: HTML, ES modules y WebGL, con three.js incluido en `js/vendor/`.
Guardado automático en `localStorage` cada 5 s, con progreso offline (75% eficiencia, máx. 12 h).

## v4: HD-2D

- **Escenas en 3D con personajes de píxel** (`js/hd2d/`): luz y sombras reales, desenfoque
  de profundidad, resplandor y niebla. Todo el arte se pinta por código y es original.
- **Un bioma por Era**: Catacumbas Olvidadas, Bosque Hundido, Desierto de Cristal y
  Abismo Estelar, con 18 monstruos y 4 jefes propios.
- **La escena sigue la pelea real**: vida, daño, críticos, curas y habilidades salen de
  `G.onCombat`. Un enemigo solo desaparece cuando su vida llega a 0.
- **Taberna-lobby en 3D**: cada objeto (tablón, barra, mesa, estandarte...) lleva a su
  sección. Sin WebGL se muestra una lista de botones y la pelea se sigue en el registro.
- **Calidad automática**: `alta`, `media` o `baja`, según los FPS. Se guarda en
  `localStorage` como `guildbound-gfx`.
- Música y efectos de sonido del pack CC0 «Ninja Adventure». Créditos: `assets/CREDITS.md`.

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
| `js/dungeonScene.js` | Escena de la mazmorra: traduce los eventos de combate a animación |
| `js/tavern.js` | Taberna-lobby: personajes, diálogos y accesos a las secciones |
| `js/heroVisual.js` | Héroes animados y retratos en los menús |
| `js/hd2d/stage.js` | Renderizador compartido, posprocesado y calidad |
| `js/hd2d/kit.js`, `textures.js`, `diorama.js` | Actores, partículas, texturas, cámara y luces |
| `js/hd2d/biomes.js`, `biomesWild.js`, `tavernSet.js` | Decorados |
| `js/hd2d/people.js`, `monsters.js`, `fx.js`, `icons.js`, `forge.js` | Sprites pintados por código |
| `js/panels.js` | Encargos, salas, logros y premios con rasca |
| `js/scratch.js` | Componente scratch-reveal reutilizable |
| `js/ui.js` | Pantallas de sección |
| `js/main.js` | Bootstrap, bucle de simulación, progreso offline |

Consola de depuración: `window.GB` expone el módulo de juego
(`GB.state`, `GB.doPull()`, etc.).
