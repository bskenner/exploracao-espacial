export type ResourceId =
  | 'carbono'
  | 'ferrita'
  | 'sodio'
  | 'oxigenio'
  | 'combustivel'
  | 'cristal'
  | 'cobre'
  | 'amoniaco'
  | 'gel'
  | 'celula';

export type RecipeId = 'oxigenio' | 'protecao' | 'combustivel' | 'municao' | 'bateria' | 'kit';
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
  waterLevel: number | null;
  ringed: boolean;
};

export type Universe = {
  seed: string;
  systemName: string;
  starColor: string;
  planets: Planet[];
};

export type GameState = {
  schemaVersion: 2;
  seed: string;
  planetId: string;
  mode: 'on-foot' | 'ship';
  health: number;
  oxygen: number;
  hazardProtection: number;
  shipFuel: number;
  jetpack: number;
  stamina: number;
  inventory: Record<ResourceId, number>;
  discoveries: string[];
  discoverySubjects: string[];
  scannedSubjects: string[];
  minedNodes: string[];
  position: { x: number; z: number };
  elapsedSeconds: number;
  units: number;
  sentinelHeat: number;
  missionStep: number;
  poiClaims: string[];
  upgrades: { suit: number; tool: number; ship: number };
  options: { quality: GraphicsQuality; sensitivity: number; volume: number };
  notice: string;
};

export type GraphicsQuality = 'baixa' | 'media' | 'alta';
export type UpgradeId = 'suit' | 'tool' | 'ship';

export const RESOURCE_LABELS: Record<ResourceId, string> = {
  carbono: 'Carbono',
  ferrita: 'Ferrita',
  sodio: 'Sódio',
  oxigenio: 'Oxigênio',
  combustivel: 'Combustível',
  cristal: 'Cristal de Íon',
  cobre: 'Cobre',
  amoniaco: 'Amônia',
  gel: 'Gel Criogênico',
  celula: 'Célula de Energia',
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
const WATER_BIOMES = new Set(['Pântano bioluminescente', 'Oceano raso']);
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
      pick(['sodio', 'oxigenio', 'combustivel', 'cristal', 'cobre', 'amoniaco', 'gel'] as ResourceId[], random),
      'ferrita' as ResourceId,
    ])];
    const biome = pick(BIOMES, random);
    return {
      id: `${seed}-p${index + 1}`,
      name: generatedName(random),
      biome,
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
      waterLevel: WATER_BIOMES.has(biome) ? -.26 + random() * .24 : null,
      ringed: random() > .72,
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
    schemaVersion: 2,
    seed,
    planetId: universe.planets[0].id,
    mode: 'on-foot',
    health: 100,
    oxygen: 92,
    hazardProtection: 88,
    shipFuel: 76,
    jetpack: 100,
    stamina: 100,
    inventory: {
      carbono: 12,
      ferrita: 18,
      sodio: 10,
      oxigenio: 10,
      combustivel: 8,
      cristal: 0,
      cobre: 0,
      amoniaco: 0,
      gel: 0,
      celula: 0,
    },
    discoveries: [],
    discoverySubjects: [],
    scannedSubjects: [],
    minedNodes: [],
    position: { x: 0, z: 0 },
    elapsedSeconds: 0,
    units: 250,
    sentinelHeat: 0,
    missionStep: 0,
    poiClaims: [],
    upgrades: { suit: 0, tool: 0, ship: 0 },
    options: { quality: 'media', sensitivity: 1, volume: 0.55 },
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
    const parsedVolume = parsed.options?.volume;
    return {
      ...defaults,
      ...parsed,
      schemaVersion: 2,
      inventory: { ...defaults.inventory, ...parsed.inventory },
      position: parsed.position ?? defaults.position,
      discoveries: Array.isArray(parsed.discoveries) ? parsed.discoveries : [],
      discoverySubjects: Array.isArray(parsed.discoverySubjects) ? parsed.discoverySubjects : [],
      scannedSubjects: Array.isArray(parsed.scannedSubjects) ? parsed.scannedSubjects : [],
      minedNodes: Array.isArray(parsed.minedNodes) ? parsed.minedNodes : [],
      stamina: typeof parsed.stamina === 'number' && Number.isFinite(parsed.stamina) ? parsed.stamina : defaults.stamina,
      units: typeof parsed.units === 'number' && Number.isFinite(parsed.units) ? parsed.units : defaults.units,
      sentinelHeat: typeof parsed.sentinelHeat === 'number' && Number.isFinite(parsed.sentinelHeat) ? parsed.sentinelHeat : 0,
      missionStep: typeof parsed.missionStep === 'number' && Number.isFinite(parsed.missionStep) ? parsed.missionStep : 0,
      poiClaims: Array.isArray(parsed.poiClaims) ? parsed.poiClaims : [],
      upgrades: { ...defaults.upgrades, ...(parsed.upgrades ?? {}) },
      options: {
        ...defaults.options,
        ...(parsed.options ?? {}),
        quality: ['baixa', 'media', 'alta'].includes(parsed.options?.quality ?? '')
          ? parsed.options?.quality as GraphicsQuality
          : defaults.options.quality,
        sensitivity: Math.min(2, Math.max(.5, Number(parsed.options?.sensitivity) || defaults.options.sensitivity)),
        volume: Math.min(1, Math.max(0, Number.isFinite(parsedVolume) ? parsedVolume as number : defaults.options.volume)),
      },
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

export function getWeatherIntensity(elapsedSeconds: number, seed: string, climate: Climate) {
  if (climate === 'ameno') return 0;
  const phase = elapsedSeconds / 28 + (hashSeed(seed) % 7);
  return Math.max(0, Math.sin(phase)) * .72;
}

export function tickSurvival(state: GameState, deltaSeconds: number): GameState {
  const delta = Math.min(Math.max(deltaSeconds, 0), 2);
  const planet = getPlanet(createUniverse(state.seed), state.planetId);
  const climate = planet.climate;
  const storm = getWeatherIntensity(state.elapsedSeconds, state.seed, climate);
  const dangerRate = climate === 'ameno' ? 0.06 : 0.2 + storm * .34;
  if (state.mode === 'ship') {
    const shipFuel = Math.max(0, state.shipFuel - delta * 0.025 * (1 - state.upgrades.ship * .1));
    return {
      ...state,
      shipFuel,
      sentinelHeat: Math.max(0, state.sentinelHeat - delta * 2.4),
      stamina: Math.min(100, state.stamina + delta * 5),
      elapsedSeconds: state.elapsedSeconds + delta,
      notice: state.shipFuel > 0 && shipFuel === 0 ? 'Combustível esgotado. Pouse para reabastecer.' : '',
    };
  }
  const suitEfficiency = 1 - state.upgrades.suit * .1;
  const oxygenRate = (climate === 'ameno' ? 0.1 : 0.2 + storm * .16) * suitEfficiency;
  const oxygen = Math.max(0, state.oxygen - delta * oxygenRate);
  const hazardProtection = Math.max(0, state.hazardProtection - delta * dangerRate * suitEfficiency);
  const sentinelDamage = state.sentinelHeat > 68 ? delta * .34 : 0;
  const health = Math.max(0, state.health - (oxygen === 0 ? delta * 0.22 : 0) -
    (hazardProtection === 0 ? delta * 0.3 : 0) - sentinelDamage);
  return {
    ...state,
    oxygen,
    hazardProtection,
    health,
    stamina: Math.min(100, state.stamina + delta * 4),
    sentinelHeat: Math.max(0, state.sentinelHeat - delta * .32),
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
  const quantity = 2 + Math.floor(random() * 4) + state.upgrades.tool;
  const sentinelHeat = Math.min(100, state.sentinelHeat + (nodeId.includes('-mineral-') ? 18 : 7) * (1 - state.upgrades.tool * .12));
  const alerted = state.sentinelHeat < 68 && sentinelHeat >= 68;
  return {
    ...state,
    minedNodes: [...state.minedNodes, nodeId],
    inventory: { ...state.inventory, [resource]: state.inventory[resource] + quantity },
    sentinelHeat,
    notice: `${alerted ? 'SENTINELAS ALERTADOS · ' : ''}+${quantity} ${RESOURCE_LABELS[resource]} coletado`,
  };
}

export function scanDiscovery(state: GameState, subjectId: string): GameState {
  if (state.scannedSubjects.includes(subjectId)) {
    return { ...state, notice: 'Descoberta já catalogada.' };
  }
  const random = seededRandom(`${state.seed}:${subjectId}:scan`);
  const discovery = `${generatedName(random)} · amostra ${state.discoveries.length + 1}`;
  const unitsEarned = 120 + state.upgrades.tool * 35;
  const totalDiscoveries = state.discoveries.length + 1;
  return {
    ...state,
    scannedSubjects: [...state.scannedSubjects, subjectId],
    discoveries: [...state.discoveries, discovery],
    discoverySubjects: [...state.discoverySubjects, subjectId],
    inventory: { ...state.inventory, oxigenio: state.inventory.oxigenio + 1 },
    units: state.units + unitsEarned,
    missionStep: totalDiscoveries >= 3 ? Math.max(state.missionStep, 3) : state.missionStep,
    notice: `Nova descoberta: ${discovery} · +${unitsEarned} unidades`,
  };
}

const RECIPES: Record<RecipeId, { label: string; cost: Partial<Record<ResourceId, number>>; target: keyof GameState }> = {
  oxigenio: { label: 'Recarga de oxigênio', cost: { carbono: 3, ferrita: 1 }, target: 'oxygen' },
  protecao: { label: 'Escudo climático', cost: { sodio: 3, ferrita: 2 }, target: 'hazardProtection' },
  combustivel: { label: 'Combustível de nave', cost: { carbono: 4, ferrita: 2 }, target: 'shipFuel' },
  municao: { label: 'Carga de pulso', cost: { ferrita: 2, cristal: 1 }, target: 'sentinelHeat' },
  bateria: { label: 'Bateria do jetpack', cost: { celula: 1, ferrita: 2 }, target: 'jetpack' },
  kit: { label: 'Kit de reparo', cost: { cobre: 2, carbono: 2 }, target: 'health' },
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
  if (recipeId === 'municao') {
    inventory.celula += 3;
    return { ...state, inventory, notice: '3 cargas de pulso fabricadas.' };
  }
  const target = recipe.target;
  const nextValue = Math.min(100, (state[target] as number) + (recipeId === 'kit' ? 34 : 42));
  const missionStep = recipeId === 'combustivel' ? Math.max(state.missionStep, 1) : state.missionStep;
  return {
    ...state,
    inventory,
    [target]: nextValue,
    missionStep,
    notice: `${recipe.label} recarregada`,
  };
}

const UPGRADE_COSTS: Record<UpgradeId, number[]> = {
  suit: [180, 420, 780],
  tool: [220, 500, 900],
  ship: [260, 600, 1000],
};

export function upgradeEquipment(state: GameState, upgrade: UpgradeId): GameState {
  const level = state.upgrades[upgrade];
  if (level >= 3) return { ...state, notice: 'Equipamento já está no nível máximo.' };
  const cost = UPGRADE_COSTS[upgrade][level];
  if (state.units < cost) return { ...state, notice: `São necessárias ${cost} unidades para este aprimoramento.` };
  return {
    ...state,
    units: state.units - cost,
    upgrades: { ...state.upgrades, [upgrade]: level + 1 },
    notice: `Aprimoramento instalado · nível ${level + 1}`,
  };
}

const POI_LORE = [
  'Uma inscrição registra que as marés de luz voltavam a cada 400 órbitas.',
  'O painel preserva uma rota traçada por exploradores que nunca retornaram.',
  'As paredes guardam a marca de uma civilização que estudava as tempestades.',
];

export function claimPointOfInterest(state: GameState, poiId: string): GameState {
  if (state.mode !== 'on-foot') return { ...state, notice: 'Pouse para explorar este local.' };
  if (state.poiClaims.includes(poiId)) return { ...state, notice: 'Este local já foi explorado.' };
  const random = seededRandom(`${state.seed}:${state.planetId}:${poiId}:loot`);
  const resource = pick(['cristal', 'cobre', 'amoniaco', 'gel', 'celula'] as ResourceId[], random);
  const amount = 2 + Math.floor(random() * 4);
  const units = 40 + Math.floor(random() * 90);
  const lore = POI_LORE[Math.floor(random() * POI_LORE.length)];
  return {
    ...state,
    poiClaims: [...state.poiClaims, poiId],
    inventory: { ...state.inventory, [resource]: state.inventory[resource] + amount },
    units: state.units + units,
    notice: `${lore} +${amount} ${RESOURCE_LABELS[resource]} · +${units} unidades`,
  };
}

export function firePulse(state: GameState): GameState {
  if (state.inventory.celula < 1 && state.inventory.cristal < 1) {
    return { ...state, notice: 'Sem carga de pulso. Fabrique munição na mochila.' };
  }
  const inventory = { ...state.inventory };
  if (inventory.celula > 0) inventory.celula -= 1;
  else inventory.cristal -= 1;
  return {
    ...state,
    inventory,
    sentinelHeat: Math.max(0, state.sentinelHeat - 24),
    notice: 'Pulso disparado · ameaça repelida',
  };
}

export function travelToPlanet(state: GameState, planetId: string): GameState {
  const universe = createUniverse(state.seed);
  if (!universe.planets.some((planet) => planet.id === planetId)) return state;
  const fuelCost = Math.max(6, 12 - state.upgrades.ship * 2);
  if (state.shipFuel < fuelCost) return { ...state, notice: 'Combustível insuficiente para saltar.' };
  return {
    ...state,
    planetId,
    mode: 'ship',
    shipFuel: state.shipFuel - fuelCost,
    position: { x: 0, z: 0 },
    notice: `Rota calculada para ${getPlanet(universe, planetId).name}`,
  };
}

export function jumpToNextSystem(state: GameState): GameState {
  const fuelCost = Math.max(11, 20 - state.upgrades.ship * 3);
  if (state.shipFuel < fuelCost) return { ...state, notice: 'Combustível insuficiente para o salto estelar.' };
  const nextSeed = `${state.seed}-NX${state.elapsedSeconds.toFixed(0)}-${state.discoveries.length}`;
  const nextUniverse = createUniverse(nextSeed);
  return {
    ...state,
    seed: nextSeed,
    planetId: nextUniverse.planets[0].id,
    mode: 'ship',
    missionStep: Math.max(state.missionStep, 2),
    shipFuel: state.shipFuel - fuelCost,
    position: { x: 0, z: 0 },
    notice: `Salto concluído: ${nextUniverse.systemName}`,
  };
}
