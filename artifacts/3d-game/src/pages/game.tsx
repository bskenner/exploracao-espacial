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
import { PlanetSurface } from '@/game/planet-surface';
import { SpaceScene } from '@/game/space-scene';
import { SentinelDrones } from '@/game/sentinel-drones';
import { playGameSound, setAudioVolume, stopShipEngine, unlockGameAudio } from '@/game/audio';
import { getPointOfInterestPosition, getSystemPlanetPosition, getSystemPlanetRadius } from '@/game/space-world';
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
type FlightPhase = 'landed' | 'launching' | 'orbit' | 'landing' | 'warp' | 'settling';
type QueuedRoute = { kind: 'planet'; planetId: string } | { kind: 'system' };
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

function Ship({ player, look, inShip }: {
  player: MutableRefObject<{ x: number; z: number; jump: number }>;
  look: MutableRefObject<{ x: number; y: number }>;
  inShip: boolean;
}) {
  const ref = useRef<THREE.Group>(null);
  const flames = useRef<THREE.Group>(null);
  useFrame(({ clock }, delta) => {
    if (!ref.current) return;
    const target = inShip
      ? new THREE.Vector3(player.current.x, 1.1 + player.current.jump, player.current.z - 2)
      : new THREE.Vector3(-5.8, 1.1, -2);
    ref.current.position.lerp(target, 1 - Math.exp(-delta * 5));
    ref.current.position.y += Math.sin(clock.elapsedTime * 1.1) * .012;
    if (inShip) ref.current.rotation.y = THREE.MathUtils.damp(ref.current.rotation.y, look.current.x, 4, delta);
    if (flames.current) {
      flames.current.visible = inShip;
      flames.current.scale.setScalar(0.82 + Math.sin(clock.elapsedTime * 24) * 0.11);
    }
  });
  return <group ref={ref} position={[-5.8, 1.1, -2]} rotation={[0, -.22, 0]}>
    <mesh castShadow rotation={[0, 0, Math.PI / 2]}><capsuleGeometry args={[.42, 2.45, 5, 10]} /><meshStandardMaterial color="#d8d4c9" metalness={.46} roughness={.38} /></mesh>
    <mesh position={[0, .04, -.08]} rotation={[-Math.PI / 2, 0, 0]} castShadow><coneGeometry args={[.43, 1.12, 7]} /><meshStandardMaterial color="#bfcac6" metalness={.42} roughness={.31} /></mesh>
    <mesh position={[0, .24, -.35]} castShadow><capsuleGeometry args={[.34, .7, 4, 10]} /><meshStandardMaterial color="#61b9c5" metalness={.52} roughness={.16} emissive="#164958" emissiveIntensity={.32} /></mesh>
    <mesh position={[0, -.42, .08]} castShadow><boxGeometry args={[2.85, .11, 1.36]} /><meshStandardMaterial color="#566d78" metalness={.48} roughness={.39} /></mesh>
    <mesh position={[0, -.31, .3]} rotation={[0, 0, Math.PI / 2]}><boxGeometry args={[.75, .16, .32]} /><meshStandardMaterial color="#be9d66" metalness={.35} roughness={.53} /></mesh>
    <mesh position={[-1.2, -.24, .16]} rotation={[0, -.12, .24]}><boxGeometry args={[.43, .14, .86]} /><meshStandardMaterial color="#b8c4bf" metalness={.38} /></mesh>
    <mesh position={[1.2, -.24, .16]} rotation={[0, .12, -.24]}><boxGeometry args={[.43, .14, .86]} /><meshStandardMaterial color="#b8c4bf" metalness={.38} /></mesh>
    <mesh position={[0, .48, .36]} rotation={[Math.PI / 2, 0, 0]}><coneGeometry args={[.25, .72, 5]} /><meshStandardMaterial color="#788892" metalness={.55} /></mesh>
    {[-.55, .55].map((x) => <group key={x} position={[x, -.03, 1.32]}>
      <mesh rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[.25, .31, .38, 10]} /><meshStandardMaterial color="#3d4c54" metalness={.65} roughness={.28} /></mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[.17, .2, .06, 10]} /><meshStandardMaterial color="#efaa5f" emissive="#d75b2b" emissiveIntensity={1.25} /></mesh>
    </group>)}
    <group ref={flames} visible={false}>
      {[-.55, .55].map((x) => <mesh key={x} position={[x, -.03, 1.75]} rotation={[Math.PI / 2, 0, 0]}>
        <coneGeometry args={[.21, .98, 8]} />
        <meshBasicMaterial color="#ff9f55" transparent opacity={.8} toneMapped={false} />
      </mesh>)}
      <pointLight position={[0, 0, 2.1]} color="#ff8953" intensity={3} distance={8} />
    </group>
  </group>;
}

function nearestSystemPlanet(player: { x: number; z: number; jump: number }, planets: Planet[]) {
  const targets = planets.map((planet, index) => {
    const [x, y, z] = getSystemPlanetPosition(planet, index);
    const distance = Math.hypot(player.x - x, player.jump - y, player.z - z);
    return { planet, index, distance, landingDistance: getSystemPlanetRadius(index) + 8 };
  });
  return targets.reduce<(typeof targets)[number] | null>(
    (nearest, current) => !nearest || current.distance < nearest.distance ? current : nearest,
    null,
  );
}

function CameraLook({ player, look, inShip }: {
  player: MutableRefObject<{ x: number; z: number; jump: number }>;
  look: MutableRefObject<{ x: number; y: number }>;
  inShip: boolean;
}) {
  useFrame(({ camera }, delta) => {
    const yaw = look.current.x;
    camera.rotation.order = 'YXZ';
    camera.rotation.y = THREE.MathUtils.damp(camera.rotation.y, yaw, 7, delta);
    camera.rotation.x = THREE.MathUtils.damp(camera.rotation.x, -.18 + look.current.y, 7, delta);
    camera.position.x = THREE.MathUtils.damp(camera.position.x, inShip ? player.current.x + Math.sin(yaw) * 10 : player.current.x * .22, inShip ? 4.2 : 3, delta);
    camera.position.z = THREE.MathUtils.damp(camera.position.z, inShip ? player.current.z + Math.cos(yaw) * 12 : player.current.z + 11, inShip ? 4.2 : 3, delta);
    camera.position.y = THREE.MathUtils.damp(camera.position.y, 4.4 + (inShip ? player.current.jump : 0), inShip ? 4.2 : 3, delta);
    if (camera instanceof THREE.PerspectiveCamera) {
      const fov = THREE.MathUtils.damp(camera.fov, inShip ? 58 : 47, 2.8, delta);
      if (Math.abs(fov - camera.fov) > 0.02) {
        camera.fov = fov;
        camera.updateProjectionMatrix();
      }
    }
  });
  return null;
}

function Scene({ player, look, planet, universe, starColor, inShip, flightPhase, mining, onMine, onScan, quality, stormIntensity, elapsedSeconds, claimedPoiIds, onClaimPoi, sentinelHeat, pulseTick, onApproach }: {
  player: MutableRefObject<{ x: number; z: number; jump: number }>;
  look: MutableRefObject<{ x: number; y: number }>;
  planet: Planet;
  universe: ReturnType<typeof createUniverse>;
  starColor: string;
  inShip: boolean;
  flightPhase: FlightPhase;
  mining: boolean;
  onMine: (nodeId: string) => void;
  onScan: (subjectId: string) => void;
  claimedPoiIds: string[];
  onClaimPoi: (index: number) => void;
  quality: GraphicsQuality;
  stormIntensity: number;
  elapsedSeconds: number;
  sentinelHeat: number;
  pulseTick: number;
  onApproach: (planetId: string) => void;
}) {
  const inSpace = inShip && (flightPhase === 'orbit' || flightPhase === 'warp' || flightPhase === 'landing' || flightPhase === 'settling');
  return <Canvas
    className="scene-root"
    camera={{ position: [0, 4.4, 11], fov: 47 }}
    shadows={quality === 'baixa' ? false : 'variance'}
    dpr={quality === 'alta' ? [1, 1.65] : quality === 'media' ? [1, 1.25] : 1}
  >
    <CameraLook player={player} look={look} inShip={inShip} />
    {inSpace ? <>
      <SpaceScene
        universe={universe}
        player={player}
        quality={quality}
        warpActive={flightPhase === 'warp'}
        onApproach={onApproach}
      />
      <Ship player={player} look={look} inShip={inShip} />
    </> : <>
      <PlanetSurface
        planet={planet}
        starColor={starColor}
        quality={quality}
        stormIntensity={stormIntensity}
        elapsedSeconds={elapsedSeconds}
        player={player}
        look={look}
        mining={mining}
        claimedPoiIds={claimedPoiIds}
        onMine={onMine}
        onScan={onScan}
        onClaimPoi={onClaimPoi}
      />
      <Ship player={player} look={look} inShip={inShip} />
    </>}
    <SentinelDrones heat={sentinelHeat} quality={quality} player={player} pulseTick={pulseTick} />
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
  const [player, setPlayer] = useState(() => ({ ...game.position, jump: game.mode === 'ship' ? 26 : 0 }));
  const playerRef = useRef(player);
  playerRef.current = player;
  const lookRef = useRef({ x: 0, y: 0 });
  const [flightPhase, setFlightPhase] = useState<FlightPhase>(game.mode === 'ship' ? 'orbit' : 'landed');
  const settleTarget = useRef<FlightPhase>('landed');
  const queuedRoute = useRef<QueuedRoute | null>(null);
  const approachNoticeAt = useRef(0);
  const [pulseTick, setPulseTick] = useState(0);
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
  const pointDistances = useMemo(() => POINTS_OF_INTEREST.map((_, index) => {
    const point = getPointOfInterestPosition(planet.id, index);
    return { index, ...point, distance: Math.hypot(player.x - point.x, player.z - point.z) };
  }), [planet.id, player.x, player.z]);
  const nearestPoint = pointDistances.filter((point) => !game.poiClaims.includes(`${planet.id}-poi-${point.index + 1}`)).reduce<(typeof pointDistances)[number] | null>(
    (nearest, point) => !nearest || point.distance < nearest.distance ? point : nearest,
    null,
  );
  const nearbyPointIndex = nearestPoint && nearestPoint.distance <= 3.5 &&
    !game.poiClaims.includes(`${planet.id}-poi-${nearestPoint.index + 1}`)
    ? nearestPoint.index
    : null;
  const orbitalTarget = flight ? nearestSystemPlanet(player, universe.planets) : null;

  useEffect(() => {
    setAudioVolume(game.options.volume);
  }, [game.options.volume]);

  useEffect(() => {
    if (game.mode === 'ship') playGameSound('engine');
    else stopShipEngine();
  }, [flightPhase, game.mode]);

  useEffect(() => {
    const unlock = () => unlockGameAudio();
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock);
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      stopShipEngine();
    };
  }, []);

  useEffect(() => {
    if (flightPhase === 'settling') {
      const timeout = window.setTimeout(() => setFlightPhase(settleTarget.current), 220);
      return () => window.clearTimeout(timeout);
    }
    if (!['launching', 'landing', 'warp'].includes(flightPhase)) return;
    const startHeight = playerRef.current.jump;
    const targetHeight = flightPhase === 'landing' ? 0 : flightPhase === 'launching' ? 32 : 26;
    const duration = flightPhase === 'warp' ? 2100 : 4200;
    let startTime = 0;
    let frameCount = 0;
    let frame = 0;
    const animate = (timestamp: number) => {
      if (!startTime) startTime = timestamp;
      const progress = Math.min(1, (timestamp - startTime) / duration);
      const eased = progress * progress * (3 - 2 * progress);
      const altitude = startHeight + (targetHeight - startHeight) * eased;
      playerRef.current.jump = altitude;
      frameCount += 1;
      if (frameCount % 3 === 0 || progress >= 1) {
        setPlayer((current) => ({ ...current, jump: altitude }));
      }
      if (progress < 1) {
        frame = window.requestAnimationFrame(animate);
        return;
      }
      if (flightPhase === 'launching') {
        const route = queuedRoute.current;
        if (route) {
          queuedRoute.current = null;
          const current = gameRef.current;
          const result = route.kind === 'planet'
            ? travelToPlanet(current, route.planetId)
            : jumpToNextSystem(current);
          const routeSucceeded = route.kind === 'planet'
            ? result.planetId !== current.planetId
            : result.seed !== current.seed;
          if (routeSucceeded) {
            setGame(result);
            setPlayer({ ...result.position, jump: 32 });
            playGameSound('warp');
            setFlightPhase('warp');
            return;
          }
          setGame(result);
        }
        settleTarget.current = 'orbit';
        setFlightPhase('settling');
        setGame((current) => ({ ...current, notice: 'Órbita alcançada. Nave pronta para navegar.' }));
      } else if (flightPhase === 'warp') {
        setFlightPhase('orbit');
        setGame((current) => ({ ...current, notice: 'Salto concluído. Rota livre no sistema.' }));
      } else {
        const position = { x: 0, z: 0 };
        playerRef.current = { ...position, jump: 0 };
        setPlayer({ ...position, jump: 0 });
        setGame((current) => ({ ...current, mode: 'on-foot', position, notice: 'Pouso concluído. Boa exploração.' }));
        settleTarget.current = 'landed';
        setFlightPhase('settling');
      }
    };
    frame = window.requestAnimationFrame(animate);
    return () => window.cancelAnimationFrame(frame);
  }, [flightPhase]);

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
    playGameSound('mine');
    if (targetId) {
      const result = mineResource(current, targetId);
      if (result.sentinelHeat > current.sentinelHeat && result.sentinelHeat >= 68 && current.sentinelHeat < 68) {
        playGameSound('sentinel');
      }
      updateFromEngine(result);
      return;
    }
    const index = current.minedNodes.filter((id) => id.startsWith(`${current.planetId}-`)).length + 1;
    const result = mineResource(current, `${current.planetId}-mineral-${index}`);
    if (result.sentinelHeat > current.sentinelHeat && result.sentinelHeat >= 68 && current.sentinelHeat < 68) {
      playGameSound('sentinel');
    }
    updateFromEngine(result);
  }, [updateFromEngine]);
  const doScan = useCallback((targetId?: string) => {
    setScanPulse(true); window.setTimeout(() => setScanPulse(false), 900);
    playGameSound('scan');
    const current = gameRef.current;
    const localScans = current.scannedSubjects.filter((entry) => entry.startsWith(`${current.planetId}-`)).length;
    const kind = localScans % 2 === 0 ? 'flora' : 'fauna';
    const subject = targetId ?? `${current.planetId}-${kind}-${Math.floor(localScans / 2) + 1}`;
    updateFromEngine(scanDiscovery(current, subject));
  }, [updateFromEngine]);
  const doFire = useCallback(() => {
    setMinePulse(true);
    window.setTimeout(() => setMinePulse(false), 180);
    const current = gameRef.current;
    const result = firePulse(current);
    if (result.inventory.celula < current.inventory.celula || result.inventory.cristal < current.inventory.cristal) {
      setPulseTick((tick) => tick + 1);
      playGameSound('sentinel');
    }
    updateFromEngine(result);
  }, [updateFromEngine]);
  const collectPoint = useCallback((index: number) => {
    const current = gameRef.current;
    if (current.mode !== 'on-foot') {
      setGame({ ...current, notice: 'Pouse para explorar este local.' });
      return;
    }
    const target = getPointOfInterestPosition(current.planetId, index);
    if (Math.hypot(playerRef.current.x - target.x, playerRef.current.z - target.z) > 3.5) {
      setGame({ ...current, notice: 'Aproxime-se do sinal para investigar.' });
      return;
    }
    const result = claimPointOfInterest(current, `${current.planetId}-poi-${index + 1}`);
    if (result.poiClaims.length > current.poiClaims.length) playGameSound('pickup');
    updateFromEngine(result);
  }, [updateFromEngine]);
  const doInteract = useCallback(() => {
    if (gameRef.current.mode === 'on-foot' && nearbyPointIndex !== null) collectPoint(nearbyPointIndex);
    else doScan();
  }, [collectPoint, doScan, nearbyPointIndex]);
  const buyUpgrade = useCallback((upgrade: UpgradeId) => {
    updateFromEngine(upgradeEquipment(gameRef.current, upgrade));
  }, [updateFromEngine]);
  const beginLanding = useCallback((targetPlanetId: string) => {
    if (flightPhase !== 'orbit') return;
    const current = gameRef.current;
    if (targetPlanetId !== current.planetId) {
      const result = travelToPlanet(current, targetPlanetId);
      if (result.planetId === current.planetId) {
        if (performance.now() - approachNoticeAt.current > 5000) {
          approachNoticeAt.current = performance.now();
          setGame(result);
        }
        return;
      }
      setGame(result);
    }
    playGameSound('jetpack');
    setFlightPhase('landing');
  }, [flightPhase]);
  const toggleFlight = useCallback(() => {
    const current = gameRef.current;
    if (current.mode === 'ship') {
      if (flightPhase !== 'orbit') return;
      const target = nearestSystemPlanet(playerRef.current, universe.planets);
      if (target && target.distance <= target.landingDistance) {
        beginLanding(target.planet.id);
      } else {
        setGame({ ...current, notice: 'Aproxime-se de um planeta para iniciar o pouso.' });
      }
      return;
    }
    if (current.shipFuel <= 0) {
      setGame({ ...current, notice: 'Sem combustível para decolar. Fabrique combustível na mochila.' });
      return;
    }
    setPlayer((value) => ({ ...value, jump: 0 }));
    setGame({ ...current, mode: 'ship', notice: 'Decolagem iniciada. A nave está subindo para a órbita.' });
    playGameSound('engine');
    setFlightPhase('launching');
  }, [beginLanding, flightPhase, universe.planets]);
  const travelToSystemPlanet = useCallback((targetPlanetId: string) => {
    const current = gameRef.current;
    if (current.mode === 'on-foot') {
      const planned = travelToPlanet(current, targetPlanetId);
      if (planned.planetId === current.planetId) {
        setGame(planned);
        return;
      }
      queuedRoute.current = { kind: 'planet', planetId: targetPlanetId };
      setPlayer((value) => ({ ...value, jump: 0 }));
      setGame({ ...current, mode: 'ship', notice: 'Decolagem iniciada. O salto será traçado em órbita.' });
      playGameSound('engine');
      setFlightPhase('launching');
      return;
    }
    const result = travelToPlanet(current, targetPlanetId);
    if (result.planetId !== current.planetId && result.mode === 'ship') {
      setGame(result);
      setPlayer({ ...result.position, jump: playerRef.current.jump });
      playGameSound('warp');
      setFlightPhase('warp');
    } else {
      setGame(result);
    }
  }, []);
  const jumpSystem = useCallback(() => {
    const current = gameRef.current;
    if (current.mode === 'on-foot') {
      const planned = jumpToNextSystem(current);
      if (planned.seed === current.seed) {
        setGame(planned);
        return;
      }
      queuedRoute.current = { kind: 'system' };
      setPlayer((value) => ({ ...value, jump: 0 }));
      setGame({ ...current, mode: 'ship', notice: 'Decolagem iniciada. O salto estelar será calculado em órbita.' });
      playGameSound('engine');
      setFlightPhase('launching');
      return;
    }
    const result = jumpToNextSystem(current);
    if (result.seed !== current.seed && result.mode === 'ship') {
      setGame(result);
      setPlayer({ ...result.position, jump: playerRef.current.jump });
      playGameSound('warp');
      setFlightPhase('warp');
    } else {
      setGame(result);
    }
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
      const wasHeld = held.has(key);
      const shipVertical = gameRef.current.mode === 'ship' && [' ', 'c', 'control'].includes(key);
      const movementKey = ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'].includes(key) || shipVertical;
      if (held.has(key) && !movementKey) return;
      if (!held.has(key)) held.add(key);
      if (key === 'tab') toggleModal('inventory');
      if (key === 'f') toggleFlight();
      if (key === 'e') doInteract();
      if (key === 'h' || key === '?') toggleModal('help');
      if (key === 'q') doFire();
      if (key === 'u') toggleModal('upgrades');
      if (key === 'r') toggleModal('sites');
      if (key === 'm') toggleModal('system');
      if (key === 'o') setSettingsOpen(true);
      if (key === 'escape') setModal(null);
      if (key === ' ') {
        if (gameRef.current.mode === 'ship') {
          setPlayer(value => ({ ...value, jump: Math.min(54, value.jump + 0.42) }));
        } else {
          const canBoost = gameRef.current.jetpack > 0;
          setPlayer(value => ({ ...value, jump: canBoost ? 1 : 0 }));
          setGame(current => current.jetpack > 0
            ? { ...current, jetpack: Math.max(0, current.jetpack - 8) }
            : { ...current, notice: 'Jetpack sem carga. Aguarde a recarga.' });
          if (canBoost && !wasHeld) playGameSound('jetpack');
        }
      }
      if (key === 'c' || key === 'control') {
        setPlayer(value => ({ ...value, jump: gameRef.current.mode === 'ship' ? Math.max(-44, value.jump - 0.42) : -1 }));
      }
      const shipMode = gameRef.current.mode === 'ship';
      const sprinting = key === 'shift' && (shipMode || gameRef.current.stamina > 0);
      const movement = shipMode ? (sprinting ? .48 : .17) : (sprinting ? .14 : .08);
      if (sprinting && !shipMode) setGame(current => ({ ...current, stamina: Math.max(0, current.stamina - .7) }));
       if (key === 'w' || key === 'arrowup' || key === 'shift') movePlayer(0, -movement);
       if (key === 's' || key === 'arrowdown') movePlayer(0, movement);
       if (key === 'a' || key === 'arrowleft') movePlayer(-movement, 0);
       if (key === 'd' || key === 'arrowright') movePlayer(movement, 0);
    };
    const onUp = (event: KeyboardEvent) => {
      held.delete(event.key.toLowerCase());
      if (gameRef.current.mode === 'on-foot' && event.key === ' ') setPlayer(value => ({ ...value, jump: 0 }));
      if (gameRef.current.mode === 'on-foot' && ['c', 'control'].includes(event.key.toLowerCase())) setPlayer(value => ({ ...value, jump: 0 }));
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
  }, [doFire, doInteract, modal, settingsOpen, toggleFlight, toggleModal]);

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
    if (gameRef.current.mode === 'on-foot') playGameSound('step');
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
    <Suspense fallback={null}><Scene
      player={playerRef}
      look={lookRef}
      planet={planet}
      universe={universe}
      starColor={universe.starColor}
      inShip={flight}
      flightPhase={flightPhase}
      mining={minePulse}
      onMine={doMine}
      onScan={doScan}
      onClaimPoi={collectPoint}
      claimedPoiIds={game.poiClaims}
      quality={game.options.quality}
      stormIntensity={stormIntensity}
      elapsedSeconds={game.elapsedSeconds}
      sentinelHeat={game.sentinelHeat}
      pulseTick={pulseTick}
      onApproach={beginLanding}
    /></Suspense>
    </div>
    {flightPhase !== 'landed' && flightPhase !== 'orbit' && <div className={`flight-transition ${flightPhase === 'settling' ? flight ? 'launching' : 'landing' : flightPhase}`} aria-hidden="true"><i /><b /></div>}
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
      {stormAlert && !flight && <div className="weather-alert glass" role="status" data-testid="storm-warning">
        <AlertTriangle size={14} />
        <span><strong>TEMPESTADE {climate.toUpperCase()}</strong><small>Perigo ambiental aumentado · {Math.round(stormIntensity * 100)}%</small></span>
      </div>}
      {flight && <div className="flight-telemetry glass" data-testid="flight-telemetry">
        <span className="flight-telemetry-title"><span className="pulse-dot" />{flightPhase === 'launching' ? 'SAÍDA ATMOSFÉRICA' : flightPhase === 'warp' ? 'SALTO HIPERESPACIAL' : flightPhase === 'landing' ? 'ENTRADA ATMOSFÉRICA' : flightPhase === 'settling' ? 'TRANSIÇÃO DE VOO' : 'ÓRBITA LIVRE'}</span>
        <strong>{Math.round(player.jump)} <small>KM</small></strong>
        {flightPhase === 'orbit' && orbitalTarget && <span className="flight-target">ALVO · {orbitalTarget.planet.name} · {Math.round(orbitalTarget.distance)} km</span>}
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
          <div className="nearby-note glass"><div className="note-icon">{flight ? <Target size={14} /> : <ScanLine size={14} />}</div><div>
            <span className="eyebrow">{flight ? 'ALVO ORBITAL' : 'SINAL PRÓXIMO'}</span>
            <strong>{flight ? orbitalTarget?.planet.name ?? 'Buscando planeta' : specimenName}</strong>
            <small>{flight && orbitalTarget ? `${Math.round(orbitalTarget.distance)} km · aproxime-se para pousar` : `${specimenKind === 'flora' ? 'Flora' : 'Fauna'} · ${planet.biome}`}</small>
            {!flight && nearestPoint && <small className="poi-target-line"><MapPin size={10} /> {POINTS_OF_INTEREST[nearestPoint.index].name} · {nearestPoint.distance.toFixed(0)} m</small>}
          </div><span className="note-radar" /></div>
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
          <button className="hint-chip" onClick={doInteract} data-testid="scan-action"><Key>E</Key><span>{nearbyPointIndex !== null ? 'INVESTIGAR' : 'ESCANEAR'}</span></button>
          <button className="hint-chip pulse-action" onClick={doFire} data-testid="fire-pulse"><Key>Q</Key><span>PULSO</span></button>
          <button className="hint-chip" onClick={() => toggleModal('sites')} data-testid="poi-open"><Key>R</Key><span>LOCAIS</span></button>
          <button className="hint-chip" onClick={toggleFlight} data-testid="board-action"><Key>F</Key><span>{!flight ? 'EMBARCAR' : flightPhase === 'orbit' ? 'POUSAR' : flightPhase === 'launching' ? 'DECOLANDO' : flightPhase === 'landing' ? 'POUSANDO' : flightPhase === 'settling' ? 'TRANSIÇÃO' : 'SALTANDO'}</span></button>
        </div>

        <button className={`ship-status glass ${flight ? 'ship-active' : ''}`} onClick={toggleFlight} data-testid="ship-toggle">
          <span className="ship-glyph"><ArrowDownToLine size={16} /></span><span><span className="eyebrow">NAVE ÍCARO</span><strong>{flight ? flightPhase === 'launching' ? 'Subindo à órbita' : flightPhase === 'landing' ? 'Descendo ao planeta' : flightPhase === 'warp' ? 'Em salto estelar' : flightPhase === 'settling' ? 'Conectando à rota' : 'Voo livre' : 'Pousada · 38 m'}</strong></span><span className="ship-light" />
        </button>
      </div>
      <div className="controls-rail">
        <span><Key>W</Key><Key>A</Key><Key>S</Key><Key>D</Key> MOVER</span><span><Key>ESPAÇO</Key> {flight ? 'SUBIR' : 'JETPACK'}</span><span>{flight && <><Key>C</Key> DESCER · </>}<Key>SHIFT</Key> IMPULSO</span>
        <button onClick={() => toggleModal('help')} data-testid="controls-open"><Key>?</Key> CONTROLES</button>
      </div>
       <div className="crosshair-hint"><span className="pulse-dot" />{flight ? 'APROXIME-SE DE UM PLANETA PARA POUSAR' : nearbyPointIndex !== null ? `E · INVESTIGAR ${POINTS_OF_INTEREST[nearbyPointIndex].name}` : 'CLIQUE EM PLANTAS OU CRISTAIS · E PARA ESCANEAR'}</div>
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
                     travelToSystemPlanet(destination.id);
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
              <button className="gold-button" onClick={() => { jumpSystem(); setModal(null); }} data-testid="new-system-jump"><Globe2 size={14} /> SALTO PARA NOVO SISTEMA · 20%</button>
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
                 const distance = pointDistances[index]?.distance ?? Infinity;
                 const inRange = distance <= 3.5;
                return <div className={`poi-row ${claimed ? 'is-claimed' : ''}`} key={poiId}>
                  <span className="poi-symbol">{point.icon}</span>
                   <span className="poi-copy"><span className="eyebrow">{point.type}</span><strong>{point.name}</strong><small>{claimed ? 'Local catalogado nesta expedição.' : inRange ? 'Ao alcance · saque disponível.' : `Sinal detectado · ${distance.toFixed(0)} m.`}</small></span>
                   <button className="craft-button" onClick={() => collectPoint(index)} disabled={claimed || flight || !inRange} data-testid={`claim-poi-${index + 1}`}>
                     {claimed ? 'EXPLORADO' : flight ? 'POUSE' : inRange ? 'INVESTIGAR' : 'APROXIME-SE'}
                  </button>
                </div>;
              })}
            </div>
          </>}
          {modal === 'help' && <>
            <div className="modal-kicker"><span className="eyebrow">GUIA DE CAMPO · PROTOCOLO 01</span><span className="tiny-status">NO SEU RITMO</span></div>
            <h2>Aprenda a <i>pertencer.</i></h2><p className="help-intro">Este lugar não tem mapa. Ainda. Olhe em volta, siga sinais e deixe seu nome no que encontrar.</p>
             <div className="help-grid">
               <div className="help-group"><span className="eyebrow">MOVIMENTAÇÃO & VOO</span><div><Key>W</Key><Key>A</Key><Key>S</Key><Key>D</Key><span>Andar / pilotar em 3D</span></div><div><Key>ESPAÇO</Key><span>Jetpack a pé / subir com a nave</span></div><div><Key>C</Key><span>Descer com a nave ou jetpack</span></div><div><Key>SHIFT</Key><span>Impulso da nave / corrida a pé</span></div><div><Key>F</Key><span>Embarcar, decolar ou pousar perto de planeta</span></div><div><Key>MOUSE</Key><span>Olhar ao redor · clique duplo para capturar</span></div></div>
               <div className="help-group"><span className="eyebrow">CAMPO & SISTEMAS</span><div><Key>CLIQUE</Key><span>Minerar plantas e cristais visíveis</span></div><div><Key>E</Key><span>Investigar sinal próximo / escanear</span></div><div><Key>Q</Key><span>Disparar pulso defensivo contra sentinelas</span></div><div><Key>R</Key><span>Ver locais de interesse</span></div><div><Key>U</Key><span>Abrir aprimoramentos</span></div><div><Key>O</Key><span>Qualidade, sensibilidade e volume</span></div><div><Key>M</Key><span>Abrir mapa do sistema</span></div><div><Key>TAB</Key><span>Abrir mochila e montagem</span></div></div>
            </div>
            <div className="help-tip"><Zap size={16} /><span><strong>Um conselho da expedição anterior</strong> Escaneie formas de vida antes de se aproximar. Algumas respondem à luz; outras, nem tanto.</span></div>
            <button className="gold-button start-button" onClick={() => setModal(null)} data-testid="help-start">ENTENDI · VOLTAR À SUPERFÍCIE <ChevronRight size={14} /></button>
          </>}
        </section>
      </div>}
      {settingsOpen && <QualitySettingsPanel
        quality={game.options.quality}
        sensitivity={game.options.sensitivity}
        volume={game.options.volume}
        onQualityChange={(quality) => setGame(current => ({ ...current, options: { ...current.options, quality } }))}
        onSensitivityChange={(sensitivity) => setGame(current => ({ ...current, options: { ...current.options, sensitivity } }))}
        onVolumeChange={(volume) => setGame(current => ({ ...current, options: { ...current.options, volume } }))}
        onClose={() => setSettingsOpen(false)}
      />}
    </div>
  </main>;
}
