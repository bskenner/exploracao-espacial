export type ResourceId =
  | 'carbono'
  | 'ferrita'
  | 'sodio'
  | 'oxigenio'
  | 'combustivel';

export type RecipeId = 'oxigenio' | 'protecao' | 'combustivel';
export type Climate =
  | 'ameno'
  | 'gelado'
  | 'toxico'
  | 'radioativo'
  | 'quente';

export type Planet = {
  id: string;
  name: string;
  biome: string;
  climate: Climate;
  temperature: number;
  skyColor: string;
  groundColor: string;
  accentColor: string;
  terrain: string;
  flora: string[];
  fauna: string[];
  resources: ResourceId[];
  orbitRadius: number;
};

export type Universe = {
  seed: string;
  systemName: string;
  starColor: string;
  planets: Planet[];
};

export type GameState = {
  seed: string;
  planetId: string;
  mode: 'on-foot' | 'ship';
  health: number;
  oxygen: number;
  hazardProtection: number;
  shipFuel: number;
  jetpack: number;
  inventory: Record<ResourceId, number>;
  discoveries: string[];
  discoverySubjects: string[];
  scannedSubjects: string[];
  minedNodes: string[];
  position: { x: number; z: number };
  elapsedSeconds: number;
  notice: string;
};

export const RESOURCE_LABELS: Record<ResourceId, string> = {
  carbono: 'Carbono',
  ferrita: 'Ferrita',
  sodio: 'Sódio',
  oxigenio: 'Oxigênio',
  combustivel: 'Combustível',
};

export const CLIMATE_LABELS: Record<Climate, string> = {
  ameno: 'Ameno',
  gelado: 'Gelado',
  toxico: 'Tóxico',
  radioativo: 'Radioativo',
  quente: 'Superaquecido',
};

const BIOMES = [
  'Floresta de cristais',
  'Planície de âmbar',
  'Pântano bioluminescente',
  'Deserto de vidro',
  'Campos de fungos',
  'Montanhas violetas',
  'Oceano raso',
  'Bosque de espinhos',
];
const CLIMATES: Climate[] = [
  'ameno',
  'gelado',
  'toxico',
  'radioativo',
  'quente',
];
const SKY_COLORS = ['#f39b7a', '#a9d8ff', '#b7a2ff', '#f5c75e', '#86d9c3'];
const GROUND_COLORS = ['#725e48', '#866d9a', '#a75d56', '#627b69', '#c39a55'];
const ACCENT_COLORS = ['#ffd166', '#56e0cf', '#ee7eae', '#8d9eff', '#b8f26b'];
const PLANT_WORDS = ['Lume', 'Espora', 'Véu', 'Agulha', 'Sino', 'Coral', 'Pétala'];
const CREATURE_WORDS = ['Rastejante', 'Saltador', 'Pastador', 'Planador', 'Escavador'];
const SYLLABLES = [
  'Al', 'Ve', 'Or', 'Ka', 'Ira', 'Nox', 'Eli', 'Tau', 'Sol', 'Ara', 'Zen', 'Uma',
];

function hashSeed(seed: string) {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function seededRandom(seed: string) {
  let value = hashSeed(seed) || 1;
  return () => {
    value += 0x6d2b79f5;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(items: T[], random: () => number): T {
  return items[Math.floor(random() * items.length)];
}

function generatedName(random: () => number) {
  const first = pick(SYLLABLES, random);
  const second = pick(SYLLABLES, random);
  const suffix = Math.floor(random() * 90) + 10;
  return `${first}${second}-${suffix}`;
}

export function createUniverse(seed: string): Universe {
  const random = seededRandom(seed);
  const planets = Array.from({ length: 5 }, (_, index): Planet => {
    const climate = pick(CLIMATES, random);
    const resources = [...new Set([
      pick(['carbono', 'ferrita'] as ResourceId[], random),
      pick(['sodio', 'oxigenio', 'combustivel'] as ResourceId[], random),
      'ferrita' as ResourceId,
    ])];
    return {
      id: `${seed}-p${index + 1}`,
      name: generatedName(random),
      biome: pick(BIOMES, random),
      climate,
      temperature:
        climate === 'gelado'
          ? Math.round(-120 + random() * 90)
          : climate === 'quente'
            ? Math.round(55 + random() * 130)
            : Math.round(-20 + random() * 70),
      skyColor: pick(SKY_COLORS, random),
      groundColor: pick(GROUND_COLORS, random),
      accentColor: pick(ACCENT_COLORS, random),
      terrain: pick(['crateras', 'dunas', 'cânions', 'planícies', 'montanhas'], random),
      flora: Array.from({ length: 3 }, () => `${pick(PLANT_WORDS, random)} ${generatedName(random)}`),
      fauna: Array.from({ length: 3 }, () => `${pick(CREATURE_WORDS, random)} ${generatedName(random)}`),
      resources,
      orbitRadius: 5 + index * 2.8,
    };
  });
  return {
    seed,
    systemName: `${generatedName(random)} · Setor ${Math.floor(random() * 90) + 10}`,
    starColor: pick(['#fbd38d', '#9dc9ff', '#ffc7e4', '#a7f1d2'], random),
    planets,
  };
}

export function getPlanet(universe: Universe, planetId: string) {
  return universe.planets.find((planet) => planet.id === planetId) ?? universe.planets[0];
}

export function createInitialState(seed = 'NOVA-7'): GameState {
  const universe = createUniverse(seed);
  return {
    seed,
    planetId: universe.planets[0].id,
    mode: 'on-foot',
    health: 100,
    oxygen: 92,
    hazardProtection: 88,
    shipFuel: 76,
    jetpack: 100,
    inventory: {
      carbono: 12,
      ferrita: 18,
      sodio: 10,
      oxigenio: 10,
      combustivel: 8,
    },
    discoveries: [],
    discoverySubjects: [],
    scannedSubjects: [],
    minedNodes: [],
    position: { x: 0, z: 0 },
    elapsedSeconds: 0,
    notice: 'Sistema descoberto. Inicie sua exploração.',
  };
}

const SAVE_KEY = 'odisseia-space-save-v1';

export function loadGame(): GameState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<GameState>;
    if (!parsed.seed || !parsed.inventory || !parsed.planetId) return null;
    const defaults = createInitialState(parsed.seed);
    return {
      ...defaults,
      ...parsed,
      inventory: { ...defaults.inventory, ...parsed.inventory },
      position: parsed.position ?? defaults.position,
      discoveries: Array.isArray(parsed.discoveries) ? parsed.discoveries : [],
      discoverySubjects: Array.isArray(parsed.discoverySubjects) ? parsed.discoverySubjects : [],
      scannedSubjects: Array.isArray(parsed.scannedSubjects) ? parsed.scannedSubjects : [],
      minedNodes: Array.isArray(parsed.minedNodes) ? parsed.minedNodes : [],
    };
  } catch {
    return null;
  }
}

export function saveGame(state: GameState) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SAVE_KEY, JSON.stringify(state));
  } catch {
    // Keep the current session playable if browser storage is unavailable.
  }
}

export function tickSurvival(state: GameState, deltaSeconds: number): GameState {
  const delta = Math.min(Math.max(deltaSeconds, 0), 2);
  const climate = getPlanet(createUniverse(state.seed), state.planetId).climate;
  const dangerRate = climate === 'ameno' ? 0.09 : 0.34;
  if (state.mode === 'ship') {
    const shipFuel = Math.max(0, state.shipFuel - delta * 0.025);
    return {
      ...state,
      shipFuel,
      elapsedSeconds: state.elapsedSeconds + delta,
      notice: state.shipFuel > 0 && shipFuel === 0 ? 'Combustível esgotado. Pouse para reabastecer.' : '',
    };
  }
  const oxygenRate = climate === 'ameno' ? 0.15 : 0.28;
  const oxygen = Math.max(0, state.oxygen - delta * oxygenRate);
  const hazardProtection = Math.max(0, state.hazardProtection - delta * dangerRate);
  const health = Math.max(0, state.health - (oxygen === 0 ? delta * 0.22 : 0) -
    (hazardProtection === 0 ? delta * 0.3 : 0));
  return {
    ...state,
    oxygen,
    hazardProtection,
    health,
    jetpack: Math.min(100, state.jetpack + delta * 2),
    elapsedSeconds: state.elapsedSeconds + delta,
    notice: state.health > 0 && health === 0 ? 'Traje sem suporte. A expedição precisa ser reiniciada.' : '',
  };
}

export function mineResource(state: GameState, nodeId: string): GameState {
  if (state.minedNodes.includes(nodeId)) {
    return { ...state, notice: 'Este depósito já foi extraído.' };
  }
  const extractedOnPlanet = state.minedNodes.filter((id) => id.startsWith(`${state.planetId}-`)).length;
  if (extractedOnPlanet >= 12) {
    return { ...state, notice: 'Os veios próximos deste mundo já foram esgotados.' };
  }
  if (state.mode !== 'on-foot') return { ...state, notice: 'Pouse para usar o laser de mineração.' };
  const source = nodeId.includes('-flora-')
    ? ['carbono', 'oxigenio'] as ResourceId[]
    : nodeId.includes('-fauna-')
      ? ['oxigenio', 'sodio'] as ResourceId[]
      : getPlanet(createUniverse(state.seed), state.planetId).resources;
  const resources = source;
  const random = seededRandom(`${state.seed}:${state.planetId}:${nodeId}`);
  const resource = pick(resources, random);
  const quantity = 2 + Math.floor(random() * 4);
  return {
    ...state,
    minedNodes: [...state.minedNodes, nodeId],
    inventory: { ...state.inventory, [resource]: state.inventory[resource] + quantity },
    notice: `+${quantity} ${RESOURCE_LABELS[resource]} coletado`,
  };
}

export function scanDiscovery(state: GameState, subjectId: string): GameState {
  if (state.scannedSubjects.includes(subjectId)) {
    return { ...state, notice: 'Descoberta já catalogada.' };
  }
  const random = seededRandom(`${state.seed}:${subjectId}:scan`);
  const discovery = `${generatedName(random)} · amostra ${state.discoveries.length + 1}`;
  return {
    ...state,
    scannedSubjects: [...state.scannedSubjects, subjectId],
    discoveries: [...state.discoveries, discovery],
    discoverySubjects: [...state.discoverySubjects, subjectId],
    inventory: { ...state.inventory, oxigenio: state.inventory.oxigenio + 1 },
    notice: `Nova descoberta: ${discovery}`,
  };
}

const RECIPES: Record<RecipeId, { label: string; cost: Partial<Record<ResourceId, number>>; target: keyof GameState }> = {
  oxigenio: { label: 'Recarga de oxigênio', cost: { carbono: 3, ferrita: 1 }, target: 'oxygen' },
  protecao: { label: 'Escudo climático', cost: { sodio: 3, ferrita: 2 }, target: 'hazardProtection' },
  combustivel: { label: 'Combustível de nave', cost: { carbono: 4, ferrita: 2 }, target: 'shipFuel' },
};

export function craftItem(state: GameState, recipeId: RecipeId): GameState {
  const recipe = RECIPES[recipeId];
  if (!recipe) return state;
  const canCraft = Object.entries(recipe.cost).every(
    ([resource, amount]) => state.inventory[resource as ResourceId] >= (amount ?? 0),
  );
  if (!canCraft) return { ...state, notice: `Recursos insuficientes para ${recipe.label.toLowerCase()}.` };
  const inventory = { ...state.inventory };
  for (const [resource, amount] of Object.entries(recipe.cost)) {
    inventory[resource as ResourceId] -= amount ?? 0;
  }
  const target = recipe.target;
  const nextValue = Math.min(100, (state[target] as number) + 42);
  return {
    ...state,
    inventory,
    [target]: nextValue,
    notice: `${recipe.label} recarregada`,
  };
}

export function travelToPlanet(state: GameState, planetId: string): GameState {
  const universe = createUniverse(state.seed);
  if (!universe.planets.some((planet) => planet.id === planetId)) return state;
  if (state.shipFuel < 12) return { ...state, notice: 'Combustível insuficiente para saltar.' };
  return {
    ...state,
    planetId,
    mode: 'ship',
    shipFuel: state.shipFuel - 12,
    position: { x: 0, z: 0 },
    notice: `Rota calculada para ${getPlanet(universe, planetId).name}`,
  };
}

export function jumpToNextSystem(state: GameState): GameState {
  if (state.shipFuel < 20) return { ...state, notice: 'Combustível insuficiente para o salto estelar.' };
  const nextSeed = `${state.seed}-NX${state.elapsedSeconds.toFixed(0)}-${state.discoveries.length}`;
  const nextUniverse = createUniverse(nextSeed);
  return {
    ...state,
    seed: nextSeed,
    planetId: nextUniverse.planets[0].id,
    mode: 'ship',
    shipFuel: state.shipFuel - 20,
    position: { x: 0, z: 0 },
    notice: `Salto concluído: ${nextUniverse.systemName}`,
  };
}
