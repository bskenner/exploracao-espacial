import { Canvas, useFrame } from '@react-three/fiber';
import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject, type ReactNode } from 'react';
import * as THREE from 'three';
import {
  Activity, ArrowDownToLine, ArrowUpRight, BookOpen, ChevronDown, ChevronRight,
  CircleHelp, Compass, Crosshair, Database, FlaskConical, Fuel, Heart, Layers3,
  Menu, MousePointer2, Plus, ScanLine, Settings2, Shield, Sparkles, Globe2,
  Star, Wind, X, Zap, AlertTriangle, Gauge, Target, Wrench, MapPin,
} from 'lucide-react';
import {
  CLIMATE_LABELS, RESOURCE_LABELS, createInitialState, createUniverse,
  claimPointOfInterest, craftItem, firePulse, getPlanet, getWeatherIntensity,
  jumpToNextSystem, loadGame, mineResource, saveGame, scanDiscovery,
  tickSurvival, travelToPlanet, upgradeEquipment,
  type GameState, type GraphicsQuality, type Planet, type RecipeId, type ResourceId, type UpgradeId,
} from '@/game/engine';
import QualitySettingsPanel from '@/components/quality-settings-panel';

const SEED = 'serra-de-vidro-07';
const clamp = (value: number, min = 0, max = 100) => Math.max(min, Math.min(max, Number.isFinite(value) ? value : max));
const RESOURCE_DESCRIPTIONS: Record<ResourceId, string> = {
  carbono: 'Matéria orgânica para recargas e combustível de emergência.',
  ferrita: 'Metal bruto extraído de rochas e veios minerais.',
  sodio: 'Mineral reativo usado para reforçar o escudo climático.',
  oxigenio: 'Gás recuperado de amostras e depósitos da superfície.',
  combustivel: 'Reserva para manter a nave em operação.',
  cristal: 'Cristal energético para cargas de pulso e tecnologia avançada.',
  cobre: 'Metal condutor para reparos e melhorias de equipamento.',
  amoniaco: 'Composto raro usado em sistemas de suporte e combustível.',
  gel: 'Material criogênico coletado em mundos gelados.',
  celula: 'Célula compacta que alimenta ferramentas e dispositivos.',
};
const POINTS_OF_INTEREST = [
  { name: 'Monólito de Orla', type: 'Ruína alienígena', icon: '◇' },
  { name: 'Caixa de suprimentos', type: 'Suprimentos', icon: '▣' },
  { name: 'Nave acidentada', type: 'Destroços', icon: '△' },
];
const MISSION_STEPS = [
  { title: 'Reparar a nave', detail: 'Monte combustível para liberar o primeiro salto.' },
  { title: 'Primeiro salto', detail: 'Visite um novo sistema pelo mapa estelar.' },
  { title: 'Catalogar formas de vida', detail: 'Escaneie três espécies para concluir o levantamento.' },
  { title: 'Expedição concluída', detail: 'Continue explorando e descubra novos mundos.' },
];
const UPGRADE_INFO: Record<UpgradeId, { title: string; detail: string; costs: number[] }> = {
  suit: { title: 'Traje de exploração', detail: 'Melhora a proteção climática e a reserva de oxigênio.', costs: [180, 420, 780] },
  tool: { title: 'Ferramenta multiuso', detail: 'Aumenta o valor das descobertas e a eficiência de campo.', costs: [220, 500, 900] },
  ship: { title: 'Nave Ícaro', detail: 'Amplia a autonomia para saltos e exploração espacial.', costs: [260, 600, 1000] },
};

function Terrain({ color, seed }: { color: string; seed: string }) {
  const geometry = useMemo(() => {
    const geo = new THREE.PlaneGeometry(80, 80, 70, 70);
    const pos = geo.attributes.position;
    let value = seed.split('').reduce((total, char) => (total * 31 + char.charCodeAt(0)) >>> 0, 7);
    const random = () => {
      value = (value * 1664525 + 1013904223) >>> 0;
      return value / 4294967296;
    };
    const craters = Array.from({ length: 7 }, () => ({
      x: (random() - .5) * 50,
      y: (random() - .5) * 45,
      radius: 2.5 + random() * 6,
    }));
    const ridgeFrequency = .17 + random() * .07;
    const slopeFrequency = .09 + random() * .05;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i);
      const ridge = Math.sin(x * ridgeFrequency) * .34 + Math.cos(y * .2) * .24 + Math.sin((x + y) * slopeFrequency) * .27;
      const crater = craters.reduce((sum, item) => sum + Math.max(0, 1 - Math.hypot(x - item.x, y - item.y) / item.radius) * .42, 0);
      pos.setZ(i, ridge - Math.min(.9, crater));
    }
    geo.computeVertexNormals();
    return geo;
  }, [seed]);
  return <mesh geometry={geometry} rotation={[-Math.PI / 2, 0, 0]} position={[0, -.12, -17]} receiveShadow>
    <meshStandardMaterial color={color} roughness={.96} />
  </mesh>;
}

function Stars() {
  const ref = useRef<THREE.Points>(null);
  const points = useMemo(() => {
    const arr = new Float32Array(850 * 3);
    let seed = 1307;
    const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
    for (let i = 0; i < arr.length; i += 3) {
      arr[i] = (rand() - .5) * 150;
      arr[i + 1] = rand() * 75 - 3;
      arr[i + 2] = -rand() * 90 - 18;
    }
    return arr;
  }, []);
  useFrame((_, delta) => { if (ref.current) ref.current.rotation.y += delta * .002; });
  return <points ref={ref}>
    <bufferGeometry><bufferAttribute attach="attributes-position" args={[points, 3]} /></bufferGeometry>
    <pointsMaterial color="#d5e2e5" size={.12} sizeAttenuation transparent opacity={.8} />
  </points>;
}

function PlanetBackdrop({ color, accent }: { color: string; accent: string }) {
  return <group position={[7, 12, -43]}>
    <mesh><sphereGeometry args={[12, 48, 36]} /><meshStandardMaterial color={color} roughness={1} /></mesh>
    <mesh position={[-1.8, 1.6, 8.9]} scale={[1, .18, .13]} rotation={[.1, .3, -.18]}>
      <torusGeometry args={[9, .38, 4, 70]} /><meshBasicMaterial color={accent} transparent opacity={.68} />
    </mesh>
  </group>;
}

function Ship({ player, inShip }: {
  player: MutableRefObject<{ x: number; z: number; jump: number }>;
  inShip: boolean;
}) {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }, delta) => {
    if (!ref.current) return;
    const target = inShip
      ? new THREE.Vector3(player.current.x, 1.1 + player.current.jump * 2.4, player.current.z - 2)
      : new THREE.Vector3(-5.8, 1.1, -2);
    ref.current.position.lerp(target, 1 - Math.exp(-delta * 5));
    ref.current.position.y += Math.sin(clock.elapsedTime * 1.1) * .0015;
    if (inShip) ref.current.rotation.y = THREE.MathUtils.damp(ref.current.rotation.y, lookDirection(player.current.x), 4, delta);
  });
  return <group ref={ref} position={[-5.8, 1.1, -2]} rotation={[0, -.22, 0]}>
    <mesh castShadow rotation={[0, 0, Math.PI / 2]}><capsuleGeometry args={[.58, 2.5, 5, 12]} /><meshStandardMaterial color="#d8d4c9" metalness={.34} roughness={.48} /></mesh>
    <mesh position={[0, .18, -.2]} castShadow><sphereGeometry args={[.51, 20, 12]} /><meshStandardMaterial color="#56aebe" metalness={.55} roughness={.22} /></mesh>
    <mesh position={[1.53, -.13, 0]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[.19, .3, .66, 12]} /><meshStandardMaterial color="#e9a658" emissive="#9d3e19" emissiveIntensity={1.4} /></mesh>
    <mesh position={[-.1, -.63, -.1]} rotation={[0, 0, -.14]}><boxGeometry args={[1.18, .12, .74]} /><meshStandardMaterial color="#596d76" metalness={.4} /></mesh>
    <mesh position={[-.3, -.9, -.1]}><cylinderGeometry args={[.055, .055, .7, 8]} /><meshStandardMaterial color="#b4c0b7" /></mesh>
    <mesh position={[.5, -.9, -.1]}><cylinderGeometry args={[.055, .055, .7, 8]} /><meshStandardMaterial color="#b4c0b7" /></mesh>
  </group>;
}

function lookDirection(x: number) {
  return THREE.MathUtils.clamp(x * 0.025, -0.35, 0.35);
}

function Flora({ position, variant = 0, accent, nodeId, onMine }: {
  position: [number, number, number];
  variant?: number;
  accent: string;
  nodeId: string;
  onMine: (nodeId: string) => void;
}) {
  const stem = variant % 2 ? '#729c74' : '#b06d73';
  return <group
    position={position}
    scale={variant % 3 === 0 ? 1.2 : .78}
    onClick={(event) => { event.stopPropagation(); onMine(nodeId); }}
  >
    <mesh position={[0, .48, 0]} castShadow><cylinderGeometry args={[.045, .12, .96, 7]} /><meshStandardMaterial color={stem} /></mesh>
    {[0, 1, 2, 3].map((i) => <mesh key={i} position={[Math.cos(i * 1.57) * .28, .55 + (i % 2) * .12, Math.sin(i * 1.57) * .28]} rotation={[0, i * 1.57, .46]}>
      <sphereGeometry args={[.23, 8, 6]} /><meshStandardMaterial color={i % 2 ? '#e4b56f' : '#89bb9e'} roughness={.8} />
    </mesh>)}
     <mesh position={[0, 1.08, 0]}><sphereGeometry args={[.16, 12, 10]} /><meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={.35} /></mesh>
  </group>;
}

function Creature({ position, color, nodeId, onScan }: {
  position: [number, number, number];
  color: string;
  nodeId: string;
  onScan: (subjectId: string) => void;
}) {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (!ref.current) return;
    ref.current.position.y = .23 + Math.sin(clock.elapsedTime * 2.2 + position[0]) * .08;
    ref.current.position.x = position[0] + Math.sin(clock.elapsedTime * .28) * .85;
    ref.current.position.z = position[2] + Math.cos(clock.elapsedTime * .24) * .55;
  });
  return <group ref={ref} position={position} onClick={(event) => { event.stopPropagation(); onScan(nodeId); }}>
    <mesh castShadow><sphereGeometry args={[.34, 14, 10]} /><meshStandardMaterial color={color} roughness={.64} /></mesh>
    <mesh position={[0, .27, .13]}><sphereGeometry args={[.21, 12, 9]} /><meshStandardMaterial color={color} /></mesh>
    {[-1, 1].map(s => <mesh key={s} position={[s * .14, .43, .17]}><sphereGeometry args={[.075, 10, 8]} /><meshStandardMaterial color="#28323b" /></mesh>)}
    {[-1, 1].map(s => <mesh key={s} position={[s * .17, -.25, 0]} rotation={[0, 0, s * .2]}><capsuleGeometry args={[.07, .31, 3, 6]} /><meshStandardMaterial color="#7b627c" /></mesh>)}
  </group>;
}

function MineralNode({ position, nodeId, color, onMine }: {
  position: [number, number, number];
  nodeId: string;
  color: string;
  onMine: (nodeId: string) => void;
}) {
  return <group position={position} onClick={(event) => { event.stopPropagation(); onMine(nodeId); }}>
    <mesh position={[0, .38, 0]} rotation={[.2, .5, .1]} castShadow>
      <dodecahedronGeometry args={[.46, 0]} />
      <meshStandardMaterial color={color} metalness={.35} roughness={.43} />
    </mesh>
    <mesh position={[.3, .2, .16]} rotation={[.4, 0, .7]}>
      <octahedronGeometry args={[.22, 0]} />
      <meshStandardMaterial color="#dcc07a" metalness={.32} roughness={.4} />
    </mesh>
  </group>;
}

function Scout({ player }: { player: MutableRefObject<{ x: number; z: number; jump: number }> }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((_, delta) => {
    if (!ref.current) return;
    const targetX = player.current.x, targetZ = player.current.z;
    ref.current.position.x = THREE.MathUtils.damp(ref.current.position.x, targetX, 8, delta);
    ref.current.position.z = THREE.MathUtils.damp(ref.current.position.z, targetZ, 8, delta);
    ref.current.position.y = .1 + (player.current.jump ? .52 : 0);
  });
  return <group ref={ref} position={[0, .1, 1.3]}>
    <mesh position={[0, .75, 0]} castShadow><capsuleGeometry args={[.27, .69, 5, 10]} /><meshStandardMaterial color="#e8e4d6" roughness={.72} /></mesh>
    <mesh position={[0, 1.36, .02]} castShadow><sphereGeometry args={[.27, 16, 12]} /><meshStandardMaterial color="#d8dfd8" metalness={.22} roughness={.38} /></mesh>
    <mesh position={[0, 1.38, .236]}><sphereGeometry args={[.19, 16, 10]} /><meshStandardMaterial color="#72c0c0" metalness={.3} roughness={.2} /></mesh>
    <mesh position={[-.33, .78, 0]} rotation={[0, 0, -.27]}><capsuleGeometry args={[.08, .43, 4, 7]} /><meshStandardMaterial color="#d5d4c8" /></mesh>
    <mesh position={[.33, .78, 0]} rotation={[0, 0, .27]}><capsuleGeometry args={[.08, .43, 4, 7]} /><meshStandardMaterial color="#d5d4c8" /></mesh>
    <mesh position={[0, .75, -.27]}><boxGeometry args={[.48, .48, .2]} /><meshStandardMaterial color="#dcaa54" /></mesh>
    <mesh position={[-.15, .18, .02]}><capsuleGeometry args={[.1, .32, 3, 7]} /><meshStandardMaterial color="#596b75" /></mesh>
    <mesh position={[.15, .18, .02]}><capsuleGeometry args={[.1, .32, 3, 7]} /><meshStandardMaterial color="#596b75" /></mesh>
  </group>;
}

function MiningBeam({ player, look, active, color }: {
  player: MutableRefObject<{ x: number; z: number; jump: number }>;
  look: MutableRefObject<{ x: number; y: number }>;
  active: boolean;
  color: string;
}) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame(() => {
    if (!ref.current) return;
    ref.current.visible = active;
    if (!active) return;
    const direction = new THREE.Vector3(-Math.sin(look.current.x), .03, -Math.cos(look.current.x)).normalize();
    const origin = new THREE.Vector3(player.current.x + .38, 1.12 + player.current.jump, player.current.z - .2);
    ref.current.position.copy(origin.addScaledVector(direction, 2.2));
    ref.current.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction);
  });
  return <mesh ref={ref} visible={false} scale={[1, 4.4, 1]}>
    <cylinderGeometry args={[.012, .045, 1, 6]} />
    <meshBasicMaterial color={color} transparent opacity={.8} />
  </mesh>;
}

function CameraLook({ player, look, inShip }: {
  player: MutableRefObject<{ x: number; z: number; jump: number }>;
  look: MutableRefObject<{ x: number; y: number }>;
  inShip: boolean;
}) {
  useFrame(({ camera }, delta) => {
    camera.rotation.order = 'YXZ';
    camera.rotation.y = THREE.MathUtils.damp(camera.rotation.y, look.current.x, 7, delta);
    camera.rotation.x = THREE.MathUtils.damp(camera.rotation.x, -.18 + look.current.y, 7, delta);
    camera.position.x = THREE.MathUtils.damp(camera.position.x, player.current.x * .22, 3, delta);
    camera.position.z = THREE.MathUtils.damp(camera.position.z, player.current.z + 11, 3, delta);
    camera.position.y = THREE.MathUtils.damp(camera.position.y, 4.4 + (inShip ? player.current.jump * 2.4 : 0), 3, delta);
  });
  return null;
}

function Scene({ player, look, planet, starColor, inShip, mining, onMine, onScan, quality }: {
  player: MutableRefObject<{ x: number; z: number; jump: number }>;
  look: MutableRefObject<{ x: number; y: number }>;
  planet: Planet;
  starColor: string;
  inShip: boolean;
  mining: boolean;
  onMine: (nodeId: string) => void;
  onScan: (subjectId: string) => void;
  quality: GraphicsQuality;
}) {
  const floraPositions = useMemo(() => {
    let value = planet.id.split('').reduce((total, char) => (total * 33 + char.charCodeAt(0)) >>> 0, 11);
    const random = () => {
      value = (value * 1103515245 + 12345) >>> 0;
      return value / 4294967296;
    };
    return Array.from({ length: 13 }, () => [
      (random() - .5) * 25,
      0,
      -4 - random() * 24,
    ] as [number, number, number]);
  }, [planet.id]);
  return <Canvas
    className="scene-root"
    camera={{ position: [0, 4.4, 11], fov: 47 }}
    shadows={quality !== 'baixa'}
    dpr={quality === 'alta' ? [1, 1.65] : quality === 'media' ? [1, 1.25] : 1}
  >
    <color attach="background" args={[planet.skyColor]} />
    <fog attach="fog" args={[planet.skyColor, 25, 90]} />
    <ambientLight intensity={1.05} />
    <hemisphereLight args={['#b6c6d3', '#6b5557', 1.4]} />
    <directionalLight position={[-8, 13, 5]} intensity={2.4} color={starColor} castShadow shadow-mapSize={[512, 512]} />
    <CameraLook player={player} look={look} inShip={inShip} /><Stars />
    <PlanetBackdrop color={planet.groundColor} accent={planet.accentColor} />
    {inShip ? <>
      <mesh position={[0, 0, -16]}><sphereGeometry args={[1.25, 22, 16]} /><meshStandardMaterial color={planet.accentColor} emissive={planet.accentColor} emissiveIntensity={.7} /></mesh>
      <mesh position={[-15, 4, -42]}><sphereGeometry args={[5, 24, 16]} /><meshStandardMaterial color="#8f8ac4" /></mesh>
      <mesh position={[21, -2, -55]}><sphereGeometry args={[7, 24, 16]} /><meshStandardMaterial color="#89b8ad" /></mesh>
      <Ship player={player} inShip={inShip} />
    </> : <>
      <Terrain color={planet.groundColor} seed={planet.id} /><Ship player={player} inShip={inShip} />
      {floraPositions.map((position, index) => <Flora key={`${planet.id}-flora-${index}`} position={position} variant={index} accent={planet.accentColor} nodeId={`${planet.id}-flora-${index + 1}`} onMine={onMine} />)}
      {[
        [-8.5, .06, -6.7], [-2.1, .06, -9.3], [3.3, .06, -5.8], [9.5, .06, -12.4],
        [-9.2, .06, -17], [6.1, .06, -20],
      ].map((position, index) => <MineralNode key={`${planet.id}-mineral-${index}`} position={position as [number, number, number]} nodeId={`${planet.id}-mineral-${index + 1}`} color={planet.accentColor} onMine={onMine} />)}
      <Creature position={[5.4, .15, -4.7]} color={planet.accentColor} nodeId={`${planet.id}-fauna-1`} onScan={onScan} />
      <Creature position={[-6.1, .15, -9.2]} color={planet.accentColor} nodeId={`${planet.id}-fauna-2`} onScan={onScan} />
      <Scout player={player} />
      <MiningBeam player={player} look={look} active={mining} color={planet.accentColor} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -.13, -17]} receiveShadow><planeGeometry args={[100, 100]} /><meshStandardMaterial color={planet.groundColor} transparent opacity={.01} /></mesh>
    </>}
  </Canvas>;
}

function Metric({ label, value, icon: Icon, color, sub }: { label: string; value: number; icon: typeof Heart; color: string; sub: string }) {
  const amount = clamp(value);
  return <div className="metric-row">
    <div className="metric-head"><span className="metric-label"><Icon size={13} color={color} />{label}</span><span className="metric-value">{Math.round(amount)}<small>%</small></span></div>
    <div className="metric-track"><span style={{ width: `${amount}%`, background: color }} /></div>
    <div className="metric-sub">{sub}</div>
  </div>;
}

function Key({ children }: { children: ReactNode }) { return <kbd className="keycap">{children}</kbd>; }

export default function GamePage() {
  const [game, setGame] = useState<GameState>(() => loadGame() ?? createInitialState(SEED));
  const universe = useMemo(() => createUniverse(game.seed), [game.seed]);
  const gameRef = useRef(game);
  gameRef.current = game;
  const [player, setPlayer] = useState(() => ({ ...game.position, jump: 0 }));
  const playerRef = useRef(player);
  playerRef.current = player;
  const lookRef = useRef({ x: 0, y: 0 });
  const [modal, setModal] = useState<'inventory' | 'discoveries' | 'help' | 'crafting' | 'system' | 'upgrades' | 'sites' | 'mission' | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [toast, setToast] = useState('');
  const [scanPulse, setScanPulse] = useState(false);
  const [minePulse, setMinePulse] = useState(false);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [tab, setTab] = useState<'bolsa' | 'montagem'>('bolsa');
  const [selectedResource, setSelectedResource] = useState<ResourceId>('ferrita');
  const [heading, setHeading] = useState(28);

  const planetId = game.planetId;
  const planet = getPlanet(universe, planetId);
  const climate = CLIMATE_LABELS[planet.climate];
  const stormIntensity = getWeatherIntensity(game.elapsedSeconds, game.seed, planet.climate);
  const stormAlert = stormIntensity >= .52;
  const flight = game.mode === 'ship';
  const discoveries = game.discoveries;
  const worldDiscoveries = discoveries.filter((_, index) => game.discoverySubjects[index]?.startsWith(`${planet.id}-`));
  const inventory = game.inventory;
  const inventoryEntries: [ResourceId, number][] = Object.entries(inventory) as [ResourceId, number][];
  const localScans = game.scannedSubjects.filter((subject) => subject.startsWith(`${planet.id}-`)).length;
  const specimenKind = localScans % 2 === 0 ? 'flora' : 'fauna';
  const specimenList = specimenKind === 'flora' ? planet.flora : planet.fauna;
  const specimenName = specimenList[Math.floor(localScans / 2) % specimenList.length];
  const currentMission = MISSION_STEPS[Math.min(game.missionStep, MISSION_STEPS.length - 1)];

  const updateFromEngine = useCallback((result: unknown) => {
    if (result && typeof result === 'object') {
      const next = result as GameState;
      setGame(next);
      if (next.planetId !== gameRef.current.planetId || next.seed !== gameRef.current.seed) {
        setPlayer({ ...next.position, jump: 0 });
      }
    }
  }, []);
  const doMine = useCallback((targetId?: string) => {
    setMinePulse(true);
    window.setTimeout(() => setMinePulse(false), 420);
    const current = gameRef.current;
    if (targetId) {
      updateFromEngine(mineResource(current, targetId));
      return;
    }
    const index = current.minedNodes.filter((id) => id.startsWith(`${current.planetId}-`)).length + 1;
    updateFromEngine(mineResource(current, `${current.planetId}-mineral-${index}`));
  }, [updateFromEngine]);
  const doScan = useCallback((targetId?: string) => {
    setScanPulse(true); window.setTimeout(() => setScanPulse(false), 900);
    const current = gameRef.current;
    const localScans = current.scannedSubjects.filter((entry) => entry.startsWith(`${current.planetId}-`)).length;
    const kind = localScans % 2 === 0 ? 'flora' : 'fauna';
    const subject = targetId ?? `${current.planetId}-${kind}-${Math.floor(localScans / 2) + 1}`;
    updateFromEngine(scanDiscovery(current, subject));
  }, [updateFromEngine]);
  const doFire = useCallback(() => {
    setMinePulse(true);
    window.setTimeout(() => setMinePulse(false), 180);
    updateFromEngine(firePulse(gameRef.current));
  }, [updateFromEngine]);
  const collectPoint = useCallback((index: number) => {
    updateFromEngine(claimPointOfInterest(gameRef.current, `${gameRef.current.planetId}-poi-${index + 1}`));
  }, [updateFromEngine]);
  const buyUpgrade = useCallback((upgrade: UpgradeId) => {
    updateFromEngine(upgradeEquipment(gameRef.current, upgrade));
  }, [updateFromEngine]);
  const toggleFlight = useCallback(() => {
    const current = gameRef.current;
    if (current.mode === 'on-foot' && current.shipFuel <= 0) {
      setGame({ ...current, notice: 'Sem combustível para decolar. Fabrique combustível na mochila.' });
      return;
    }
    if (current.mode === 'ship') {
      const position = { x: clamp(current.position.x, -10, 10), z: clamp(current.position.z, -10, 4) };
      setPlayer({ ...position, jump: 0 });
      setGame({ ...current, mode: 'on-foot', position, notice: 'Pouso concluído. Boa exploração.' });
      return;
    }
    setGame({ ...current, mode: 'ship', notice: 'Nave em voo. Selecione um planeta para viajar.' });
  }, []);
  const toggleModal = useCallback((next: 'inventory' | 'discoveries' | 'help' | 'crafting' | 'system' | 'upgrades' | 'sites' | 'mission' | null) => {
    setModal(current => current === next ? null : next);
    if (next === 'inventory') setTab('bolsa');
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setGame(current => {
        try {
          const next = tickSurvival(current, 1);
          return next && typeof next === 'object' ? next : current;
        } catch { return current; }
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    saveGame(game);
    if (!game.notice) {
      setToast('');
      return;
    }
    setToast(game.notice);
    const timeout = window.setTimeout(() => setToast(''), 2400);
    return () => window.clearTimeout(timeout);
  }, [game]);

  useEffect(() => {
    const held = new Set<string>();
    const onDown = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      if (modal || settingsOpen) {
        if (key === 'escape') {
          setModal(null);
          setSettingsOpen(false);
        }
        return;
      }
      if ([' ', 'tab', 'arrowup', 'arrowdown'].includes(key)) event.preventDefault();
      const movementKey = ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'].includes(key);
      if (held.has(key) && !movementKey) return;
      if (!held.has(key)) held.add(key);
      if (key === 'tab') toggleModal('inventory');
      if (key === 'f') toggleFlight();
      if (key === 'e') doScan();
      if (key === 'h' || key === '?') toggleModal('help');
      if (key === 'q') doFire();
      if (key === 'u') toggleModal('upgrades');
      if (key === 'r') toggleModal('sites');
      if (key === 'o') setSettingsOpen(true);
      if (key === 'escape') setModal(null);
       if (key === ' ') {
         const canBoost = gameRef.current.mode === 'ship' || gameRef.current.jetpack > 0;
         setPlayer(value => ({ ...value, jump: canBoost ? 1 : 0 }));
         setGame(current => current.mode === 'ship'
           ? { ...current, shipFuel: Math.max(0, current.shipFuel - .4) }
           : current.jetpack > 0
             ? { ...current, jetpack: Math.max(0, current.jetpack - 8) }
             : { ...current, notice: 'Jetpack sem carga. Aguarde a recarga.' });
       }
       if (key === 'c' || key === 'control') setPlayer(value => ({ ...value, jump: -1 }));
        const sprinting = key === 'shift' && gameRef.current.stamina > 0;
        const movement = sprinting ? .14 : .08;
        if (sprinting) setGame(current => ({ ...current, stamina: Math.max(0, current.stamina - .7) }));
       if (key === 'w' || key === 'arrowup' || key === 'shift') movePlayer(0, -movement);
       if (key === 's' || key === 'arrowdown') movePlayer(0, movement);
       if (key === 'a' || key === 'arrowleft') movePlayer(-movement, 0);
       if (key === 'd' || key === 'arrowright') movePlayer(movement, 0);
    };
    const onUp = (event: KeyboardEvent) => {
      held.delete(event.key.toLowerCase());
      if (event.key === ' ') setPlayer(value => ({ ...value, jump: 0 }));
       if (event.key.toLowerCase() === 'c' || event.key === 'Control') setPlayer(value => ({ ...value, jump: 0 }));
    };
    const onMouse = (event: MouseEvent) => {
      if (!document.pointerLockElement) return;
      const sensitivity = gameRef.current.options.sensitivity;
      lookRef.current.x -= event.movementX * .002 * sensitivity;
      lookRef.current.y = THREE.MathUtils.clamp(lookRef.current.y - event.movementY * .0017 * sensitivity, -.45, .35);
      setHeading(value => (value + event.movementX * .08 + 360) % 360);
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    window.addEventListener('mousemove', onMouse);
    return () => { window.removeEventListener('keydown', onDown); window.removeEventListener('keyup', onUp); window.removeEventListener('mousemove', onMouse); };
  }, [doFire, doScan, modal, settingsOpen, toggleFlight, toggleModal]);

  const movePlayer = (dx: number, dz: number) => {
    const yaw = lookRef.current.x;
    const rotatedX = dx * Math.cos(yaw) - dz * Math.sin(yaw);
    const rotatedZ = dx * Math.sin(yaw) + dz * Math.cos(yaw);
    const limit = gameRef.current.mode === 'ship' ? 80 : 11;
    const next = {
      x: clamp(playerRef.current.x + rotatedX, -limit, limit),
      z: clamp(playerRef.current.z + rotatedZ, -limit, gameRef.current.mode === 'ship' ? limit : 5),
    };
    setPlayer(value => ({ ...value, ...next }));
    setGame(current => ({ ...current, position: next }));
  };
  const doCraft = (recipe: RecipeId) => {
    updateFromEngine(craftItem(gameRef.current, recipe));
  };
  const openScene = () => {
    const canvas = document.querySelector('.scene-root canvas') as HTMLCanvasElement | null;
    canvas?.requestPointerLock?.();
  };

  return <main className="game-shell" data-testid="game-root">
       <div className="scene-root" onDoubleClick={openScene}>
    <Suspense fallback={null}><Scene player={playerRef} look={lookRef} planet={planet} starColor={universe.starColor} inShip={flight} mining={minePulse} onMine={doMine} onScan={doScan} quality={game.options.quality} /></Suspense>
    </div>
    <div className="hud-layer">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark"><Compass size={19} strokeWidth={1.7} /></div>
          <div><div className="brand-title">MUNDO <span>AVESSO</span></div><div className="brand-sub">DIÁRIO DE CAMPO · EXPEDIÇÃO 07</div></div>
        </div>
        <div className="top-center">
          <span className="online-dot pulse-dot" />
          <span>SALVAMENTO LOCAL</span>
          <span className="top-divider" />
           <span className="mono">SISTEMA {universe.systemName}</span>
           <button className="system-map-button" onClick={() => toggleModal('system')} data-testid="system-map-open"><Globe2 size={12} /> MAPA</button>
        </div>
        <div className="top-actions">
          <button className="icon-button utility-button" aria-label="Ajuda e controles" title="Ajuda e controles" onClick={() => toggleModal('help')} data-testid="controls-help-button"><CircleHelp size={18} /></button>
          <button className="icon-button utility-button" aria-label="Aprimoramentos" title="Aprimoramentos (U)" onClick={() => toggleModal('upgrades')} data-testid="upgrades-open"><Wrench size={16} /></button>
          <button className="icon-button utility-button" aria-label="Configurações gráficas" title="Configurações (O)" onClick={() => setSettingsOpen(true)} data-testid="settings-open"><Settings2 size={16} /></button>
          <button className="icon-button menu-button" aria-label="Abrir menu" onClick={() => setMobileMenu(value => !value)} data-testid="menu-toggle"><Menu size={18} /></button>
          <div className="explorer-badge"><div className="initials">L</div><span className="mobile-hide">LIA · EXPLORADORA</span><ChevronDown size={13} /></div>
        </div>
      </header>

      <div className="planet-label">
        <div className="eyebrow"><span className="live-marker" /> MUNDO DESCONHECIDO · 01</div>
        <h1>{planet.name}</h1>
        <div className="planet-meta"><span>{climate} · {planet.temperature}°C</span><span className="meta-divider" /><span>{planet.biome}</span></div>
      </div>
      <button className="mission-panel glass" onClick={() => toggleModal('mission')} data-testid="mission-panel">
        <span className="mission-icon"><Target size={15} /></span>
        <span className="mission-copy">
          <span className="eyebrow">MISSÃO PRINCIPAL · {Math.min(game.missionStep + 1, 4)}/4</span>
          <strong>{currentMission.title}</strong>
          <small>{currentMission.detail}</small>
        </span>
        <ChevronRight size={14} />
      </button>
      {stormAlert && <div className="weather-alert glass" role="status" data-testid="storm-warning">
        <AlertTriangle size={14} />
        <span><strong>TEMPESTADE {climate.toUpperCase()}</strong><small>Perigo ambiental aumentado · {Math.round(stormIntensity * 100)}%</small></span>
      </div>}

      <div className="left-stack glass status-card">
        <div className="status-card-head"><div><span className="eyebrow">CONDIÇÃO DO TRAJE</span><strong>{game.health <= 0 ? 'Crítico' : 'Operacional'}</strong></div><span className="status-icon"><Activity size={15} /></span></div>
        <Metric label="VIDA" value={game.health} icon={Heart} color="#e88d7e" sub="Integridade do traje" />
        <Metric label="OXIGÊNIO" value={game.oxygen} icon={Wind} color="#76c7cd" sub="Suporte de vida" />
        <Metric label="JETPACK" value={game.jetpack} icon={Zap} color="#81c9d1" sub="Impulso vertical" />
        <Metric label="ENERGIA" value={game.stamina} icon={Gauge} color="#9cdda7" sub="Corrida e esforço" />
        <Metric label="PROTEÇÃO" value={game.hazardProtection} icon={Shield} color="#e7bd67" sub={`${climate} · proteção ativa`} />
        <div className="metric-divider" />
        <Metric label="ALERTA SENTINELA" value={game.sentinelHeat} icon={AlertTriangle} color="#ee8975" sub={game.sentinelHeat >= 68 ? 'Ameaça ativa · use Q para disparar' : 'Mineração excessiva pode alertar drones'} />
        <Metric label="COMBUSTÍVEL" value={game.shipFuel} icon={Fuel} color="#a6c58f" sub="Nave · Ícaro" />
        <div className="suit-foot"><span className="pulse-dot" /> CICLO DE SOBREVIVÊNCIA ATIVO</div>
        <div className="suit-foot units-foot"><span className="units-glyph">¤</span> {game.units.toLocaleString('pt-BR')} UNIDADES</div>
      </div>

      <div className="right-stack">
        <div className="compass-card glass">
          <div className="eyebrow">ORIENTAÇÃO <span className="mono">· {Math.round(heading)}°</span></div>
          <div className="compass-wrap"><div className="compass-ticks" /><div className="compass-needle" style={{ transform: `rotate(${heading}deg)` }}><span /><i /></div><span className="compass-n">N</span><span className="compass-e">E</span><span className="compass-s">S</span><span className="compass-w">O</span></div>
          <div className="coords"><Crosshair size={12} /><span>{game.position.x.toFixed(1)} <i>/</i> {game.position.z.toFixed(1)}</span><span className="coords-unit">COORD.</span></div>
        </div>
        <button className="discovery-mini glass" onClick={() => toggleModal('discoveries')} data-testid="discoveries-open">
          <span className="discovery-symbol"><BookOpen size={17} /></span>
          <span className="discovery-copy"><span className="eyebrow">CATÁLOGO DE CAMPO</span><strong>{worldDiscoveries.length} descobertas <small>neste mundo</small></strong></span>
          <ChevronRight size={16} />
        </button>
          <div className="nearby-note glass"><div className="note-icon"><ScanLine size={14} /></div><div><span className="eyebrow">SINAL PRÓXIMO</span><strong>{specimenName}</strong><small>{specimenKind === 'flora' ? 'Flora' : 'Fauna'} · {planet.biome}</small></div><span className="note-radar" /></div>
      </div>

      <div className={`center-reticle ${scanPulse ? 'scanning' : ''}`}><span /><i /><b /><em /></div>
      {scanPulse && <div className="scan-message"><span className="scanline" />ANALISANDO AMOSTRA</div>}

      {mobileMenu && <div className="mobile-menu glass panel-enter">
        <button onClick={() => { toggleModal('inventory'); setMobileMenu(false); }}><Layers3 size={16} /> Inventário</button>
        <button onClick={() => { toggleModal('discoveries'); setMobileMenu(false); }}><BookOpen size={16} /> Descobertas</button>
        <button onClick={() => { toggleModal('sites'); setMobileMenu(false); }}><MapPin size={16} /> Pontos de interesse</button>
        <button onClick={() => { toggleModal('upgrades'); setMobileMenu(false); }}><Wrench size={16} /> Aprimoramentos</button>
        <button onClick={() => { setSettingsOpen(true); setMobileMenu(false); }}><Settings2 size={16} /> Configurações</button>
        <button onClick={() => { toggleModal('system'); setMobileMenu(false); }}><Globe2 size={16} /> Mapa estelar</button>
        <button onClick={() => { toggleModal('help'); setMobileMenu(false); }}><CircleHelp size={16} /> Controles</button>
      </div>}

      <div className="bottom-bar">
        <div className="quick-inventory glass">
          <button className="quick-title" onClick={() => toggleModal('inventory')} data-testid="inventory-open">
            <span className="quick-title-icon"><Database size={15} /></span><span><span className="eyebrow">MOCHILA</span><strong>{inventoryEntries.length} <small>/ 24</small></strong></span>
          </button>
          <div className="resource-slots">
            {(['carbono', 'ferrita', 'sodio'] as const).map((resource, index) => {
              const entry = inventoryEntries.find(([id]) => id === resource);
              const label = RESOURCE_LABELS[resource];
              return <button className="resource-slot" key={resource} title={`${label} · ${entry?.[1] ?? 0}`} onClick={() => toggleModal('inventory')}>
                <span className={`resource-crystal crystal-${index}`}><i /></span><b>{entry?.[1] ?? 0}</b>
              </button>;
            })}
          </div>
          <button className="open-bag" aria-label="Abrir inventário" onClick={() => toggleModal('inventory')} data-testid="inventory-shortcut"><ArrowUpRight size={15} /></button>
        </div>

        <div className="interaction-hints">
          <button className="hint-chip" onClick={() => doMine()} data-testid="mine-action"><Key><MousePointer2 size={12} /></Key><span>MINERAR</span></button>
          <button className="hint-chip" onClick={() => doScan()} data-testid="scan-action"><Key>E</Key><span>ESCANEAR</span></button>
          <button className="hint-chip pulse-action" onClick={doFire} data-testid="fire-pulse"><Key>Q</Key><span>PULSO</span></button>
          <button className="hint-chip" onClick={() => toggleModal('sites')} data-testid="poi-open"><Key>R</Key><span>LOCAIS</span></button>
          <button className="hint-chip" onClick={toggleFlight} data-testid="board-action"><Key>F</Key><span>{flight ? 'DESEMBARCAR' : 'EMBARCAR'}</span></button>
        </div>

        <button className={`ship-status glass ${flight ? 'ship-active' : ''}`} onClick={toggleFlight} data-testid="ship-toggle">
          <span className="ship-glyph"><ArrowDownToLine size={16} /></span><span><span className="eyebrow">NAVE ÍCARO</span><strong>{flight ? 'Em órbita baixa' : 'Pousada · 38 m'}</strong></span><span className="ship-light" />
        </button>
      </div>
      <div className="controls-rail">
        <span><Key>W</Key><Key>A</Key><Key>S</Key><Key>D</Key> MOVER</span><span><Key>ESPAÇO</Key> JETPACK</span><span><Key>SHIFT</Key> IMPULSO</span>
        <button onClick={() => toggleModal('help')} data-testid="controls-open"><Key>?</Key> CONTROLES</button>
      </div>
       <div className="crosshair-hint"><span className="pulse-dot" />CLIQUE EM PLANTAS OU CRISTAIS <span>·</span> E PARA ESCANEAR</div>
      {toast && <div className="toast-message panel-enter"><Sparkles size={15} />{toast}</div>}

      {modal && <div className="modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) setModal(null); }}>
        <section className={`game-modal glass panel-enter ${modal === 'help' ? 'help-modal' : ''}`} role="dialog" aria-modal="true">
          <button className="modal-close" aria-label="Fechar" onClick={() => setModal(null)} data-testid="modal-close"><X size={18} /></button>
          {modal === 'inventory' && <>
            <div className="modal-kicker"><span className="eyebrow">KIT DE EXPLORAÇÃO · 24 ESPAÇOS</span><span className="tiny-status">ATUALIZADO AGORA</span></div>
            <h2>O que você <i>carrega.</i></h2>
            <div className="modal-tabs"><button className={tab === 'bolsa' ? 'selected' : ''} onClick={() => setTab('bolsa')} data-testid="inventory-tab">Inventário <span>{inventoryEntries.length}</span></button><button className={tab === 'montagem' ? 'selected' : ''} onClick={() => setTab('montagem')} data-testid="crafting-tab">Montagem <FlaskConical size={13} /></button></div>
            {tab === 'bolsa' ? <div className="inventory-layout">
              <div className="inventory-grid">
                {inventoryEntries.length ? inventoryEntries.map(([id, amount], index) => <button className={`inventory-item ${selectedResource === id ? 'inventory-selected' : ''}`} key={id} onClick={() => setSelectedResource(id)} aria-pressed={selectedResource === id} data-testid={`inventory-item-${id}`}>
                  <div className={`item-art art-${index % 5}`}><span>{index % 2 ? <Layers3 size={22} /> : <Sparkles size={21} />}</span></div>
                  <strong>{RESOURCE_LABELS[id] ?? id.replaceAll('_', ' ')}</strong>
                  <span className="item-amount">× {amount}</span><span className="item-kind">RECURSO · COMUM</span>
                </button>) : <div className="empty-state"><Database size={24} /><strong>Mochila vazia</strong><span>Minerais e amostras coletados aparecem aqui.</span></div>}
                {Array.from({ length: Math.max(0, 6 - inventoryEntries.length) }).map((_, i) => <div className="inventory-empty" key={`empty-${i}`}><Plus size={15} /></div>)}
              </div>
              <aside className="item-detail"><span className="eyebrow">ITEM EM FOCO</span><div className="detail-crystal"><span /></div><h3>{RESOURCE_LABELS[selectedResource]}</h3><p>{RESOURCE_DESCRIPTIONS[selectedResource]}</p><div className="detail-line"><span>QUANTIDADE</span><b>{inventory[selectedResource]} unidades</b></div><div className="detail-line"><span>ORIGEM</span><b>Superfície · {planet.name}</b></div><button className="gold-button" onClick={() => { setTab('montagem'); }} data-testid="craft-from-inventory">USAR EM MONTAGEM <ChevronRight size={14} /></button></aside>
            </div> : <div className="craft-list">
              {[
                ['oxigenio', 'Recarga de oxigênio', 'Reabastece o suporte de vida.', '3 carbono · 1 ferrita', 'SOBREVIVÊNCIA'],
                ['protecao', 'Escudo climático', 'Recupera proteção contra o ambiente.', '3 sódio · 2 ferrita', 'PROTEÇÃO'],
                ['combustivel', 'Combustível de nave', 'Permite decolar e viajar entre mundos.', '4 carbono · 2 ferrita', 'NAVE'],
                ['municao', 'Cargas de pulso', 'Recarrega a ferramenta de defesa.', '2 ferrita · 1 cristal → 3 cargas', 'DEFESA'],
                ['bateria', 'Bateria do jetpack', 'Recarrega o impulso vertical.', '1 célula · 2 ferrita', 'MOBILIDADE'],
                ['kit', 'Kit de reparo', 'Recupera a integridade do traje.', '2 cobre · 2 carbono', 'TRAJE'],
              ].map(([id, name, desc, cost, tag]) => <div className="recipe-row" key={id}>
                <span className="recipe-icon"><Settings2 size={18} /></span><span className="recipe-copy"><span className="eyebrow">{tag}</span><strong>{name}</strong><small>{desc}</small></span><span className="recipe-cost">{cost}</span><button className="craft-button" onClick={() => doCraft(id as RecipeId)} data-testid={`craft-${id}`}>MONTAR <ChevronRight size={13} /></button>
              </div>)}
            </div>}
          </>}
          {modal === 'discoveries' && <>
            <div className="modal-kicker"><span className="eyebrow">CADERNO DE CAMPO · {planet.name}</span><span className="tiny-status">{worldDiscoveries.length} REGISTROS</span></div>
            <h2>O que existe <i>por aqui.</i></h2>
            <div className="discovery-feature"><div className="bio-art"><div /><span /><i /></div><div className="feature-text"><span className="eyebrow">ASSINATURA BIOLÓGICA · {specimenKind === 'flora' ? 'FLORA' : 'FAUNA'}</span><h3>{specimenName}</h3><p>Espécie procedural detectada em {planet.biome.toLowerCase()}. Escaneie para catalogar esta forma de vida e gerar seu nome de descoberta.</p><div className="specimen-meta"><span>CLIMA <b>{climate}</b></span><span>TEMPERATURA <b>{planet.temperature}°C</b></span></div><button className="gold-button" onClick={() => doScan()} data-testid="discovery-scan"><ScanLine size={14} /> ESCANEAR E ASSINAR</button></div></div>
            <div className="discovery-list"><div className="list-heading"><span>REGISTROS NESTE MUNDO</span><span>VALOR DE PESQUISA</span></div>
              {worldDiscoveries.length ? worldDiscoveries.slice(0, 6).map((item, i) => <div className="discovery-row" key={item}><span className={`discovery-thumbnail thumb-${i % 3}`}><span /></span><span><span className="eyebrow">FORMA DE VIDA · {planet.name}</span><strong>{item}</strong></span><span className="research-value"><Star size={12} />+ {120 - i * 20}</span><ChevronRight size={15} /></div>) : <div className="empty-state"><ScanLine size={22} /><strong>Nenhuma descoberta ainda</strong><span>Escaneie flora ou fauna para começar seu catálogo.</span></div>}
            </div>
          </>}
          {modal === 'system' && <>
            <div className="modal-kicker"><span className="eyebrow">CARTA ESTELAR · SEED {game.seed}</span><span className="tiny-status">{universe.planets.length} MUNDOS MAPEADOS</span></div>
            <h2>Uma estrela, <i>cinco destinos.</i></h2>
            <p className="help-intro">Cada setor nasce da seed e pode ser recriado. Escolha um planeta para traçar a rota; o salto consome combustível e deixa a nave em órbita.</p>
            <div className="planet-grid">
              {universe.planets.map((destination, index) => {
                const current = destination.id === planet.id;
                return <button
                  className={`planet-card ${current ? 'planet-current' : ''}`}
                  key={destination.id}
                  onClick={() => {
                    updateFromEngine(travelToPlanet(gameRef.current, destination.id));
                    setModal(null);
                  }}
                  data-testid={`travel-planet-${index + 1}`}
                  disabled={current}
                >
                  <span className="planet-orb" style={{ background: `radial-gradient(circle at 32% 30%, ${destination.accentColor}, ${destination.groundColor} 76%)` }} />
                  <span className="planet-card-copy"><strong>{destination.name}</strong><small>{destination.biome}</small><small>{CLIMATE_LABELS[destination.climate]} · {destination.temperature}°C</small></span>
                  <span className="planet-card-action">{current ? 'AQUI' : '12 UN.'}</span>
                </button>;
              })}
            </div>
            <div className="system-footer">
              <span className="eyebrow">SISTEMA {universe.systemName}</span>
              <button className="gold-button" onClick={() => { updateFromEngine(jumpToNextSystem(gameRef.current)); setModal(null); }} data-testid="new-system-jump"><Globe2 size={14} /> SALTO PARA NOVO SISTEMA · 20%</button>
            </div>
          </>}
          {modal === 'mission' && <>
            <div className="modal-kicker"><span className="eyebrow">REGISTRO DE EXPEDIÇÃO</span><span className="tiny-status">ETAPA {Math.min(game.missionStep + 1, 4)} DE 4</span></div>
            <h2>Uma trilha <i>entre estrelas.</i></h2>
            <p className="help-intro">Siga os primeiros passos para preparar a nave e registrar formas de vida. Seu progresso fica salvo nesta expedição.</p>
            <div className="mission-list">
              {MISSION_STEPS.map((step, index) => {
                const complete = index < game.missionStep;
                const active = index === game.missionStep;
                return <div className={`mission-row ${complete ? 'is-complete' : ''} ${active ? 'is-active' : ''}`} key={step.title}>
                  <span className="mission-step-mark">{complete ? '✓' : String(index + 1).padStart(2, '0')}</span>
                  <span className="mission-row-copy"><strong>{step.title}</strong><small>{step.detail}</small></span>
                  <span className="mission-row-state">{complete ? 'CONCLUÍDA' : active ? 'ATUAL' : 'PENDENTE'}</span>
                </div>;
              })}
            </div>
          </>}
          {modal === 'upgrades' && <>
            <div className="modal-kicker"><span className="eyebrow">OFICINA DE BORDO</span><span className="tiny-status">{game.units.toLocaleString('pt-BR')} UNIDADES</span></div>
            <h2>Melhore seu <i>equipamento.</i></h2>
            <p className="help-intro">Use unidades obtidas ao catalogar descobertas e explorar locais.</p>
            <div className="upgrade-list">
              {(Object.keys(UPGRADE_INFO) as UpgradeId[]).map((upgrade) => {
                const info = UPGRADE_INFO[upgrade];
                const level = game.upgrades[upgrade];
                const cost = info.costs[level];
                return <div className="upgrade-row" key={upgrade}>
                  <span className={`upgrade-glyph upgrade-${upgrade}`}><Wrench size={17} /></span>
                  <span className="upgrade-copy"><strong>{info.title}</strong><small>{info.detail}</small><span className="upgrade-level">NÍVEL {level}/3</span></span>
                  <button className="craft-button" onClick={() => buyUpgrade(upgrade)} disabled={level >= 3 || game.units < (cost ?? 0)} data-testid={`upgrade-${upgrade}`}>
                    {level >= 3 ? 'MÁXIMO' : `${cost} UN.`}
                  </button>
                </div>;
              })}
            </div>
          </>}
          {modal === 'sites' && <>
            <div className="modal-kicker"><span className="eyebrow">SINAIS NA SUPERFÍCIE · {planet.name}</span><span className="tiny-status">{game.poiClaims.filter(id => id.startsWith(`${planet.id}-`)).length}/{POINTS_OF_INTEREST.length} EXPLORADOS</span></div>
            <h2>Locais de <i>interesse.</i></h2>
            <p className="help-intro">Investigue sinais antigos, suprimentos e destroços. Cada local pode ser saqueado uma vez.</p>
            <div className="poi-list">
              {POINTS_OF_INTEREST.map((point, index) => {
                const poiId = `${planet.id}-poi-${index + 1}`;
                const claimed = game.poiClaims.includes(poiId);
                return <div className={`poi-row ${claimed ? 'is-claimed' : ''}`} key={poiId}>
                  <span className="poi-symbol">{point.icon}</span>
                  <span className="poi-copy"><span className="eyebrow">{point.type}</span><strong>{point.name}</strong><small>{claimed ? 'Local catalogado nesta expedição.' : 'Sinal detectado neste planeta.'}</small></span>
                  <button className="craft-button" onClick={() => collectPoint(index)} disabled={claimed || flight} data-testid={`claim-poi-${index + 1}`}>
                    {claimed ? 'EXPLORADO' : flight ? 'POUSE' : 'INVESTIGAR'}
                  </button>
                </div>;
              })}
            </div>
          </>}
          {modal === 'help' && <>
            <div className="modal-kicker"><span className="eyebrow">GUIA DE CAMPO · PROTOCOLO 01</span><span className="tiny-status">NO SEU RITMO</span></div>
            <h2>Aprenda a <i>pertencer.</i></h2><p className="help-intro">Este lugar não tem mapa. Ainda. Olhe em volta, siga sinais e deixe seu nome no que encontrar.</p>
            <div className="help-grid">
              <div className="help-group"><span className="eyebrow">MOVIMENTAÇÃO</span><div><Key>W</Key><Key>A</Key><Key>S</Key><Key>D</Key><span>Andar ou pilotar</span></div><div><Key>ESPAÇO</Key><span>Jetpack / impulso vertical da nave</span></div><div><Key>C</Key><span>Descer em voo</span></div><div><Key>SHIFT</Key><span>Impulso da nave / sprint</span></div><div><Key>MOUSE</Key><span>Olhar ao redor · clique duplo</span></div></div>
              <div className="help-group"><span className="eyebrow">CAMPO & DESCOBERTA</span><div><Key>CLIQUE</Key><span>Minerar plantas e cristais visíveis</span></div><div><Key>E</Key><span>Escanear a próxima forma de vida</span></div><div><Key>Q</Key><span>Disparar pulso defensivo</span></div><div><Key>R</Key><span>Explorar pontos de interesse</span></div><div><Key>U</Key><span>Abrir aprimoramentos</span></div><div><Key>O</Key><span>Qualidade gráfica e sensibilidade</span></div><div><Key>F</Key><span>Embarcar / desembarcar</span></div><div><Key>TAB</Key><span>Abrir mochila e montagem</span></div></div>
            </div>
            <div className="help-tip"><Zap size={16} /><span><strong>Um conselho da expedição anterior</strong> Escaneie formas de vida antes de se aproximar. Algumas respondem à luz; outras, nem tanto.</span></div>
            <button className="gold-button start-button" onClick={() => setModal(null)} data-testid="help-start">ENTENDI · VOLTAR À SUPERFÍCIE <ChevronRight size={14} /></button>
          </>}
        </section>
      </div>}
      {settingsOpen && <QualitySettingsPanel
        quality={game.options.quality}
        sensitivity={game.options.sensitivity}
        onQualityChange={(quality) => setGame(current => ({ ...current, options: { ...current.options, quality } }))}
        onSensitivityChange={(sensitivity) => setGame(current => ({ ...current, options: { ...current.options, sensitivity } }))}
        onClose={() => setSettingsOpen(false)}
      />}
    </div>
  </main>;
}
