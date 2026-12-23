// ============================================================
// Guildbound (beta web) — datos y constantes de economía
// TODOS los números de economía son PLACEHOLDER: pendientes de
// la pasada de modelo económico en hoja de cálculo (ver CLAUDE.md).
// ============================================================

export const RARITIES = [
  { id: 'common',    name: 'Común',      color: '#9aa5b1', aura: null,        statMult: 1.00, weight: 55 },
  { id: 'uncommon',  name: 'Infrecuente',color: '#5cb85c', aura: null,        statMult: 1.25, weight: 27 },
  { id: 'rare',      name: 'Raro',       color: '#3f8efc', aura: '#3f8efc',   statMult: 1.60, weight: 12 },
  { id: 'epic',      name: 'Épico',      color: '#a855f7', aura: '#a855f7',   statMult: 2.10, weight: 4.5 },
  { id: 'legendary', name: 'Legendario', color: '#f59e0b', aura: '#f59e0b',   statMult: 2.80, weight: 1.3 },
  { id: 'mythic',    name: 'Mítico',     color: '#ef4444', aura: '#ff6b6b',   statMult: 3.80, weight: 0.2 },
];

// Índice de rareza máxima desbloqueada por Era (0-based en RARITIES)
// Era 1 → hasta Épico; cada Era nueva desbloquea un tier.
export const RARITY_CAP_BY_ERA = [3, 4, 5, 5];

export const ARCHETYPES = [
  {
    id: 'warrior', name: 'Guerrero', role: 'Tanque',
    desc: 'Primera línea. Absorbe daño y protege a la retaguardia.',
    baseStats: { hp: 220, atk: 18, def: 24, spd: 8 },
    position: 'front',
  },
  {
    id: 'mage', name: 'Maga', role: 'Daño mágico',
    desc: 'Retaguardia. Daño en área devastador pero frágil.',
    baseStats: { hp: 110, atk: 34, def: 8, spd: 10 },
    position: 'back',
  },
  {
    id: 'rogue', name: 'Pícaro', role: 'Daño físico',
    desc: 'Línea media. Golpes críticos rápidos a objetivos únicos.',
    baseStats: { hp: 140, atk: 28, def: 12, spd: 16 },
    position: 'mid',
  },
  {
    id: 'cleric', name: 'Clériga', role: 'Sanadora',
    desc: 'Retaguardia. Mantiene al equipo en pie en corridas largas.',
    baseStats: { hp: 150, atk: 17, def: 14, spd: 9 },
    position: 'back',
  },
  {
    id: 'ranger', name: 'Montaraz', role: 'Daño a distancia',
    desc: 'Línea media. Daño constante y fiable a cualquier fila.',
    baseStats: { hp: 130, atk: 26, def: 10, spd: 13 },
    position: 'mid',
  },
];

// Sinergias de equipo (formación de 3): esto es lo que da decisiones
// de build reales (pilar de diseño nº1).
export const SYNERGIES = [
  {
    id: 'muro-clasico', name: 'Muro Clásico',
    combo: ['warrior', 'cleric', 'mage'],
    desc: 'Guerrero + Clériga + Maga: formación libro de texto.',
    bonus: { hpMult: 1.25, atkMult: 1.10 },
  },
  {
    id: 'cuchillas-gemelas', name: 'Cuchillas en la Niebla',
    combo: ['rogue', 'rogue', 'ranger'],
    desc: 'Dos Pícaros + Montaraz: velocidad y críticos brutales.',
    bonus: { atkMult: 1.35, spdMult: 1.20, critChance: 0.15 },
  },
  {
    id: 'tormenta-arcana', name: 'Tormenta Arcana',
    combo: ['mage', 'mage', 'cleric'],
    desc: 'Dos Magas + Clériga: bombardeo sostenido.',
    bonus: { atkMult: 1.30, hpMult: 1.05 },
  },
  {
    id: 'caceria', name: 'Cacería Coordinada',
    combo: ['ranger', 'ranger', 'warrior'],
    desc: 'Dos Montaraces + Guerrero: fuego de cobertura tras el escudo.',
    bonus: { atkMult: 1.20, defMult: 1.20 },
  },
  {
    id: 'vanguardia', name: 'Vanguardia de Hierro',
    combo: ['warrior', 'warrior', 'cleric'],
    desc: 'Dos Guerreros + Clériga: avance lento pero imparable.',
    bonus: { hpMult: 1.45, defMult: 1.45, atkMult: 1.10 },
  },
];

// Eras del Gremio (prestigio). El multiplicador es permanente y acumulativo.
export const ERAS = [
  {
    id: 1, name: 'Gremio Fundacional',
    desc: 'Un puñado de aventureros y un tablón de anuncios.',
    unlockDepth: 0, prestigeMult: 1,
    biome: { name: 'Catacumbas Olvidadas', sky: '#1a1626', ground: '#3d3450', accent: '#7c6f98' },
  },
  {
    id: 2, name: 'Gremio Renombrado',
    desc: 'Vuestro estandarte ya se reconoce en tres provincias.',
    unlockDepth: 25, prestigeMult: 2.5,
    biome: { name: 'Bosque Hundido', sky: '#0f2418', ground: '#1e4530', accent: '#4a9e6b' },
  },
  {
    id: 3, name: 'Gremio Legendario',
    desc: 'Los bardos componen canciones sobre vuestras gestas.',
    unlockDepth: 60, prestigeMult: 6,
    biome: { name: 'Desierto de Cristal', sky: '#2b1d0e', ground: '#5c4322', accent: '#d4a24e' },
  },
  {
    id: 4, name: 'Orden Mítica',
    desc: 'Ya no sois un gremio: sois una leyenda viviente.',
    unlockDepth: 110, prestigeMult: 15,
    biome: { name: 'Abismo Estelar', sky: '#0d0a2b', ground: '#241d5c', accent: '#6c5ce7' },
  },
];

// --- Economía ---
export const ECON = {
  // Generación pasiva base por segundo
  goldPerSec: 1.0,
  repPerSec: 0.05,
  // Tokens de reclutamiento: se ganan por profundidad de mazmorra y logros
  tokensPerBossFloor: 2,     // 2 tokens por jefe (ayuda al gacha inicial)
  pullCostTokens: 10,
  pityThreshold: 30,         // pulls sin Épico+ → Épico+ garantizado (bajado de 40 a 30)
  // Mazmorra
  floorTimeSec: 5,           // duración base de un piso (ligeramente más rápido)
  bossEvery: 5,
  enemyGrowth: 1.058,        // HP, ataque y defensa enemigos por piso (el muro). Ajustado con tools/balance.mjs
  // Un grupo normal reparte este presupuesto entre sus miembros
  enemyBase: { hp: 190, atk: 21, def: 11, spd: 9 },
  bossMult: { hp: 1.7, atk: 1.25, def: 1.2 },
  floorHeal: 0.10,           // curación natural entre pisos
  enrageAfterSec: 30,        // a partir de aquí el enemigo pega cada vez más (evita empates eternos)
  goldPerFloorBase: 3,
  goldPerFloorGrowth: 1.07,
  repPerFloor: 1.0,          // Más reputación en mazmorra
  // Héroes
  levelCostBase: 80,
  levelCostGrowth: 1.15,
  levelStatGain: 0.08,       // +8% stats por nivel (hace que subir de nivel impacte más)
  starStatGain: 0.20,        // +20% stats por estrella (hace que los duplicados sean más gratificantes)
  maxStars: 5,
  // Progreso offline
  offlineCapHours: 12,       // Aumentado a 12 horas para mejor QoL
  offlineEfficiency: 0.75,   // Eficiencia mejorada al 75%
};

// --- Equipamiento ---
export const EQUIPMENT_TYPES = ['arma', 'armadura'];
export const EQUIPMENT_TIERS = [
  { id: 'wood', name: 'Madera', mult: 1.1 },
  { id: 'iron', name: 'Hierro', mult: 1.3 },
  { id: 'steel', name: 'Acero', mult: 1.6 },
  { id: 'mithril', name: 'Mitrilo', mult: 2.1 }
];
export const EQUIPMENT_ITEMS = [
  { id: 'sword', type: 'arma', name: 'Espada de', stats: { atk: 15, spd: 2 } },
  { id: 'staff', type: 'arma', name: 'Báculo de', stats: { atk: 22, spd: 0 } },
  { id: 'bow', type: 'arma', name: 'Arco de', stats: { atk: 18, spd: 5 } },
  { id: 'dagger', type: 'arma', name: 'Daga de', stats: { atk: 12, spd: 10 } },
  { id: 'plate', type: 'armadura', name: 'Coraza de', stats: { hp: 50, def: 15 } },
  { id: 'robe', type: 'armadura', name: 'Túnica de', stats: { hp: 20, def: 5, spd: 4 } },
  { id: 'leather', type: 'armadura', name: 'Cuero de', stats: { hp: 35, def: 8, spd: 8 } }
];

// --- Combate: habilidades por arquetipo ---
// Cada héroe usa su habilidad cada `every` acciones.
export const SKILLS = {
  warrior: { id: 'shield-wall', name: 'Muro de Escudos', every: 3, desc: 'Durante 5 s recibe él los golpes y con la mitad de daño.' },
  mage:    { id: 'firestorm',   name: 'Tormenta de Fuego', every: 3, desc: 'Golpea a todos los enemigos a la vez.' },
  rogue:   { id: 'deathblow',   name: 'Golpe Letal', every: 4, desc: 'Crítico asegurado al enemigo más débil.' },
  cleric:  { id: 'prayer',      name: 'Plegaria', every: 3, desc: 'Cura a todo el equipo.' },
  ranger:  { id: 'piercing',    name: 'Tiro Perforante', every: 3, desc: 'Ignora la defensa y alcanza cualquier fila.' },
};
export const BOSS_SKILL = { id: 'slam', name: 'Golpe Sísmico', every: 4 };

// Monstruos por Era: `mon` es el número de sprite del pack
export const ERA_MONSTERS = {
  1: { pool: [1, 2, 3, 4], names: ['Centinela Óseo', 'Candil Errante', 'Murciélago de Cripta', 'Sabueso Óseo'], boss: 21, bossName: 'Coloso del Panteón' },
  2: { pool: [5, 6, 7, 8], names: ['Sapo Miceliar', 'Ciervo Espino', 'Acechador de Lianas', 'Caracol Tocón'], boss: 20, bossName: 'Madre Sauce Ahogada' },
  3: { pool: [9, 10, 11, 12], names: ['Escorpión de Cristal', 'Gusano de Dunas', 'Djinn Espejismo', 'Buitre Vidriado'], boss: 19, bossName: 'Esfinge de Cuarzo' },
  4: { pool: [13, 14, 15, 16, 17, 18], names: ['Medusa del Vacío', 'Polilla de Ojos Estelares', 'Caballero Astral', 'Luna Vigía', 'Sierpe Cometa', 'Oráculo del Astrolabio'], boss: 22, bossName: 'Soberano del Eclipse' },
};

// --- Salas del gremio: lo que se compra con Reputación. Se conservan entre Eras ---
export const HALLS = [
  { id: 'training', name: 'Campo de Entrenamiento', icon: '🎯', desc: '+4% vida y ataque en combate', gain: 0.04 },
  { id: 'treasury', name: 'Tesorería', icon: '🪙', desc: '+10% oro de expedición', gain: 0.10 },
  { id: 'infirmary', name: 'Enfermería', icon: '⛑️', desc: '+2% de curación entre pisos', gain: 0.02 },
];
export const HALL = { costBase: 25, costGrowth: 1.7, maxLevel: 10 };

// --- Tablón de encargos: siempre hay 3 activos ---
export const CONTRACT_TYPES = [
  { id: 'kills',   text: n => `Derrota a ${n} enemigos`, base: 15, perLevel: 5 },
  { id: 'floors',  text: n => `Supera ${n} pisos`, base: 6, perLevel: 2 },
  { id: 'bosses',  text: n => `Vence a ${n} jefe(s)`, base: 1, perLevel: 0.34 },
  { id: 'synergy', text: n => `Supera ${n} pisos con una sinergia activa`, base: 5, perLevel: 1.5 },
  { id: 'crits',   text: n => `Asesta ${n} golpes críticos`, base: 10, perLevel: 4 },
];

// --- Logros: pagan fichas una sola vez. `stat` es un contador de state.stats ---
export const ACHIEVEMENTS = [
  { id: 'depth10',  name: 'Primeros pasos',       desc: 'Llega al piso 10', stat: 'maxDepth', goal: 10, tokens: 5 },
  { id: 'depth25',  name: 'Exploradores',         desc: 'Llega al piso 25', stat: 'maxDepth', goal: 25, tokens: 10 },
  { id: 'depth60',  name: 'Leyenda de taberna',   desc: 'Llega al piso 60', stat: 'maxDepth', goal: 60, tokens: 20 },
  { id: 'depth110', name: 'Donde acaba el mapa',  desc: 'Llega al piso 110', stat: 'maxDepth', goal: 110, tokens: 40 },
  { id: 'kills100', name: 'Limpieza a fondo',     desc: 'Derrota a 100 enemigos', stat: 'kills', goal: 100, tokens: 5 },
  { id: 'kills2k',  name: 'Azote de monstruos',   desc: 'Derrota a 2000 enemigos', stat: 'kills', goal: 2000, tokens: 20 },
  { id: 'boss10',   name: 'Cazajefes',            desc: 'Vence a 10 jefes', stat: 'bosses', goal: 10, tokens: 10 },
  { id: 'pulls10',  name: 'Buena mano',           desc: 'Firma 10 contratos', stat: 'pulls', goal: 10, tokens: 5 },
  { id: 'syn5',     name: 'Táctico del gremio',   desc: 'Supera un piso con las 5 sinergias', stat: 'synergies', goal: 5, tokens: 20 },
  { id: 'contr10',  name: 'Gente de palabra',     desc: 'Completa 10 encargos', stat: 'contracts', goal: 10, tokens: 10 },
  { id: 'era2',     name: 'Nueva página',         desc: 'Funda una nueva Era', stat: 'eras', goal: 1, tokens: 10 },
];

// --- Recompensa diaria (rasca): racha de 7 días, vuelve a empezar si se rompe ---
export const DAILY_TOKENS = [3, 3, 5, 5, 8, 8, 15];

export const STORAGE_KEY = 'guildbound-beta-save-v1';
