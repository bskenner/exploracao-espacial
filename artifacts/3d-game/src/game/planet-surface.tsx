import { useFrame, useThree } from '@react-three/fiber';
import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, type MutableRefObject } from 'react';
import * as THREE from 'three';
import type { Climate, GraphicsQuality, Planet } from './engine';
import { getPointOfInterestPosition } from './space-world';

const SurfacePostProcessing = lazy(() => import('./surface-postprocessing'));

type PlayerRef = MutableRefObject<{ x: number; z: number; jump: number }>;
type LookRef = MutableRefObject<{ x: number; y: number }>;
type Position3 = [number, number, number];
type TerrainSampler = (x: number, y: number) => number;

const SURFACE_Y = -0.12;
const WORLD_OFFSET_Z = -17;
const SURFACE_SKY_VERTEX_SHADER = `
  varying vec3 vDirection;
  void main() {
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vDirection = normalize(worldPosition.xyz);
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;
const SURFACE_SKY_FRAGMENT_SHADER = `
  uniform vec3 uZenith;
  uniform vec3 uHorizon;
  uniform vec3 uNight;
  uniform vec3 uSun;
  uniform vec3 uSunDirection;
  uniform float uDaylight;
  uniform float uTwilight;
  uniform float uStorm;
  varying vec3 vDirection;
  void main() {
    float gradient = smoothstep(-0.12, 0.82, vDirection.y);
    float haze = pow(1.0 - max(vDirection.y, 0.0), 2.6);
    vec3 daySky = mix(uHorizon, uZenith, gradient);
    daySky = mix(daySky, uHorizon, haze * (0.16 + uStorm * 0.32));
    float sunDot = max(dot(normalize(vDirection), normalize(uSunDirection)), 0.0);
    float sunGlow = pow(sunDot, 18.0);
    float sunDisc = pow(sunDot, 420.0);
    daySky += uSun * (sunGlow * (0.16 + uTwilight * 0.2) + sunDisc * 2.1);
    vec3 nightSky = mix(uNight, uHorizon * 0.16, gradient * 0.24);
    vec3 color = mix(nightSky, daySky, uDaylight);
    gl_FragColor = vec4(color, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;
const smoothStep = (edge0: number, edge1: number, value: number) => {
  const t = THREE.MathUtils.clamp((value - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
};

const CLIMATE_TINTS: Record<Climate, string> = {
  ameno: '#c5d8c5',
  gelado: '#b5d4ee',
  toxico: '#a7b85e',
  radioativo: '#9fc761',
  quente: '#e1a16e',
};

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

function latticeNoise(x: number, y: number, seed: number) {
  let value = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ seed;
  value = Math.imul(value ^ (value >>> 13), 1274126177);
  return ((value ^ (value >>> 16)) >>> 0) / 2147483647 - 1;
}

function valueNoise(x: number, y: number, seed: number) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const a = THREE.MathUtils.lerp(latticeNoise(x0, y0, seed), latticeNoise(x0 + 1, y0, seed), u);
  const b = THREE.MathUtils.lerp(latticeNoise(x0, y0 + 1, seed), latticeNoise(x0 + 1, y0 + 1, seed), u);
  return THREE.MathUtils.lerp(a, b, v);
}

function createTerrainSampler(planet: Planet): TerrainSampler {
  const seed = hashSeed(planet.id);
  const random = seededRandom(`${planet.id}-relief`);
  const craters = Array.from({ length: 11 }, () => ({
    x: (random() - 0.5) * 54,
    y: (random() - 0.5) * 58,
    radius: 2.8 + random() * 6.5,
    depth: 0.16 + random() * 0.28,
  }));

  return (x, y) => {
    const broad = valueNoise(x * 0.032, y * 0.032, seed);
    const middle = valueNoise(x * 0.092 + 7.2, y * 0.092 - 3.7, seed + 31);
    const detail = valueNoise(x * 0.31 - 1.8, y * 0.31 + 9.3, seed + 71);
    const ridges = 1 - Math.abs(valueNoise(x * 0.068 + 13, y * 0.068, seed + 97));
    let height = broad * 0.34 + middle * 0.18 + detail * 0.055;

    switch (planet.terrain) {
      case 'montanhas':
        height += ridges * 2.05 + Math.max(0, middle) * 0.55;
        break;
      case 'cânions':
        height += broad * 0.42 - Math.pow(Math.abs(Math.sin(x * 0.071 + middle * 2)), 7) * 0.68;
        break;
      case 'dunas':
        height += Math.sin(y * 0.13 + broad * 2.1) * 0.2 + middle * 0.12;
        break;
      case 'crateras':
        height += ridges * 0.13;
        break;
      default:
        height += middle * 0.12;
    }

    for (const crater of craters) {
      const distance = Math.hypot(x - crater.x, y - crater.y);
      const bowl = Math.max(0, 1 - distance / crater.radius);
      const rimDistance = Math.abs(distance / crater.radius - 0.82);
      const rim = Math.exp(-rimDistance * 30) * 0.1;
      height -= bowl * bowl * crater.depth;
      height += rim;
    }

    // Keep the immediate player area level; collision and movement rules remain unchanged.
    const safeArea = smoothStep(15, 26, Math.hypot(x, y + 17));
    return THREE.MathUtils.clamp(height * safeArea, -0.72, 2.45);
  };
}

function worldHeightAt(x: number, z: number, sampleHeight: TerrainSampler) {
  return SURFACE_Y + sampleHeight(x, -z + WORLD_OFFSET_Z);
}

function Terrain({ planet, quality, sampleHeight }: {
  planet: Planet;
  quality: GraphicsQuality;
  sampleHeight: TerrainSampler;
}) {
  const geometry = useMemo(() => {
    const divisions = quality === 'baixa' ? 64 : quality === 'media' ? 92 : 116;
    const geo = new THREE.PlaneGeometry(80, 80, divisions, divisions);
    const positions = geo.attributes.position;
    const colors = new Float32Array(positions.count * 3);
    const baseColor = new THREE.Color(planet.groundColor);
    const accentColor = new THREE.Color(planet.accentColor);
    const climateColor = new THREE.Color(CLIMATE_TINTS[planet.climate]);
    const lowlandColor = baseColor.clone().lerp(climateColor, 0.19);
    const highlandColor = baseColor.clone().lerp(accentColor, 0.31);
    const rockColor = new THREE.Color('#514f55').lerp(climateColor, 0.26);
    const color = new THREE.Color();

    for (let i = 0; i < positions.count; i += 1) {
      const x = positions.getX(i);
      const y = positions.getY(i);
      const height = sampleHeight(x, y);
      positions.setZ(i, height);

      const dx = sampleHeight(x + 0.4, y) - sampleHeight(x - 0.4, y);
      const dy = sampleHeight(x, y + 0.4) - sampleHeight(x, y - 0.4);
      const slope = Math.min(1, Math.hypot(dx, dy) * 1.4);
      const elevation = smoothStep(-0.28, 1.12, height);
      color.copy(lowlandColor).lerp(highlandColor, elevation);
      color.lerp(rockColor, smoothStep(0.24, 0.78, slope) * 0.83);
      if (planet.biome === 'Floresta de cristais') {
        color.lerp(accentColor, smoothStep(0.55, 1.35, height) * 0.2);
      }
      colors[i * 3] = color.r;
      colors[i * 3 + 1] = color.g;
      colors[i * 3 + 2] = color.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    return geo;
  }, [planet.accentColor, planet.biome, planet.climate, planet.groundColor, quality, sampleHeight]);

  return <mesh
    geometry={geometry}
    rotation={[-Math.PI / 2, 0, 0]}
    position={[0, SURFACE_Y, WORLD_OFFSET_Z]}
    receiveShadow
  >
    <meshStandardMaterial color="white" vertexColors roughness={0.94} metalness={0.02} />
  </mesh>;
}

function SurfaceSky({ planet, starColor, stormIntensity, quality, elapsedSeconds, dayTime }: {
  planet: Planet;
  starColor: string;
  stormIntensity: number;
  quality: GraphicsQuality;
  elapsedSeconds: number;
  dayTime: MutableRefObject<number>;
}) {
  const ambient = useRef<THREE.AmbientLight>(null);
  const hemisphere = useRef<THREE.HemisphereLight>(null);
  const sunLight = useRef<THREE.DirectionalLight>(null);
  const sunPoint = useRef<THREE.PointLight>(null);
  const sunOrb = useRef<THREE.Mesh>(null);
  const fog = useRef<THREE.Fog>(null);
  const lastShadowUpdate = useRef(-Infinity);
  const cycleOffset = useRef<number | null>(null);
  const lastClockTime = useRef(0);
  const { gl, size } = useThree();
  const skyMaterial = useRef<THREE.ShaderMaterial>(null);
  const skyUniforms = useMemo(() => ({
    uZenith: { value: new THREE.Color(planet.skyColor) },
    uHorizon: { value: new THREE.Color(planet.skyColor).lerp(new THREE.Color('#f3b989'), 0.28) },
    uNight: { value: new THREE.Color('#07101f') },
    uSun: { value: new THREE.Color(starColor) },
    uSunDirection: { value: new THREE.Vector3(0, 1, 0) },
    uDaylight: { value: 1 },
    uTwilight: { value: 0 },
    uStorm: { value: 0 },
  }), [planet.skyColor, starColor]);
  const climateColor = useMemo(() => new THREE.Color(CLIMATE_TINTS[planet.climate]), [planet.climate]);
  const sunColor = useMemo(() => new THREE.Color(starColor), [starColor]);
  const horizonColor = useMemo(() => new THREE.Color(planet.skyColor).lerp(new THREE.Color('#efb181'), 0.24), [planet.skyColor]);
  const planetSkyColor = useMemo(() => new THREE.Color(planet.skyColor), [planet.skyColor]);
  const nightColor = useMemo(() => new THREE.Color('#07101f'), []);
  const sceneColor = useMemo(() => new THREE.Color(), []);
  const fogColor = useMemo(() => new THREE.Color(), []);
  const sunDirection = useMemo(() => new THREE.Vector3(), []);

  useLayoutEffect(() => {
    if (cycleOffset.current !== null) cycleOffset.current = elapsedSeconds - lastClockTime.current;
  }, [elapsedSeconds]);

  useFrame(({ clock, scene }) => {
    lastClockTime.current = clock.elapsedTime;
    if (cycleOffset.current === null) cycleOffset.current = elapsedSeconds - clock.elapsedTime;
    const visualTime = cycleOffset.current + clock.elapsedTime;
    dayTime.current = visualTime;
    const phase = (visualTime * (Math.PI * 2 / 260)) + Math.PI / 2 + 0.45;
    const altitude = Math.sin(phase);
    const daylight = smoothStep(-0.22, 0.3, altitude);
    const twilight = (1 - smoothStep(0.06, 0.62, Math.abs(altitude))) * (1 - daylight * 0.45);
    const storm = THREE.MathUtils.clamp(stormIntensity, 0, 1);
    const sunOrbitWidth = Math.min(38, (size.width / size.height) * 22);
    const sunX = Math.cos(phase) * sunOrbitWidth;
    const sunY = Math.sin(phase) * 12 + 2;
    const sunZ = -64;

    sunDirection.set(sunX, sunY, sunZ).normalize();
    if (ambient.current) ambient.current.intensity = 0.12 + daylight * 0.48;
    if (hemisphere.current) {
      hemisphere.current.intensity = 0.16 + daylight * 1.12;
      hemisphere.current.color.copy(climateColor).lerp(new THREE.Color('#c9d8e8'), daylight * 0.72);
      hemisphere.current.groundColor.set(planet.groundColor).lerp(nightColor, 0.56 * (1 - daylight));
    }
    if (sunLight.current) {
      sunLight.current.position.set(sunX, Math.max(0.7, sunY), sunZ);
      sunLight.current.intensity = 0.08 + daylight * 2.08;
      sunLight.current.color.copy(sunColor).lerp(climateColor, storm * 0.25 + twilight * 0.18);
      sunLight.current.castShadow = quality !== 'baixa' && daylight > 0.18;
      if (sunLight.current.castShadow && clock.elapsedTime - lastShadowUpdate.current >= 0.08) {
        sunLight.current.shadow.needsUpdate = true;
        lastShadowUpdate.current = clock.elapsedTime;
      }
    }
    if (sunPoint.current) sunPoint.current.intensity = daylight * 1.35;
    if (sunOrb.current) {
      sunOrb.current.position.set(sunX, sunY, sunZ);
      sunOrb.current.visible = altitude > -0.16;
      sunOrb.current.scale.setScalar(0.72 + twilight * 0.12 + daylight * 0.1);
    }

    sceneColor.copy(horizonColor).lerp(planetSkyColor, daylight * 0.44);
    sceneColor.lerp(sunColor, twilight * 0.16);
    fogColor.copy(sceneColor).lerp(climateColor, storm * 0.18).lerp(nightColor, 1 - daylight);
    if (scene.background instanceof THREE.Color) scene.background.copy(fogColor);
    if (fog.current) {
      fog.current.color.copy(fogColor);
      fog.current.near = 22 + storm * 3;
      fog.current.far = (quality === 'alta' ? 108 : quality === 'media' ? 92 : 76) - storm * 18;
    }
    if (skyMaterial.current) {
      const uniforms = skyMaterial.current.uniforms;
      uniforms.uZenith.value.copy(planetSkyColor).lerp(climateColor, storm * 0.2);
      uniforms.uHorizon.value.copy(sceneColor);
      uniforms.uNight.value.copy(nightColor).lerp(climateColor, 0.12);
      uniforms.uSun.value.copy(sunColor);
      uniforms.uSunDirection.value.copy(sunDirection);
      uniforms.uDaylight.value = daylight;
      uniforms.uTwilight.value = twilight;
      uniforms.uStorm.value = storm;
    }
  });

  useLayoutEffect(() => {
    const previousAutoUpdate = gl.shadowMap.autoUpdate;
    gl.shadowMap.autoUpdate = false;
    if (sunLight.current) {
      sunLight.current.shadow.autoUpdate = false;
      sunLight.current.shadow.mapSize.set(quality === 'alta' ? 1024 : 512, quality === 'alta' ? 1024 : 512);
      sunLight.current.shadow.bias = -0.00016;
      sunLight.current.shadow.normalBias = 0.035;
      sunLight.current.shadow.blurSamples = quality === 'alta' ? 8 : 4;
      sunLight.current.shadow.camera.left = -42;
      sunLight.current.shadow.camera.right = 42;
      sunLight.current.shadow.camera.top = 32;
      sunLight.current.shadow.camera.bottom = -32;
      sunLight.current.shadow.camera.far = 130;
      sunLight.current.shadow.camera.updateProjectionMatrix();
    }
    return () => {
      gl.shadowMap.autoUpdate = previousAutoUpdate;
      if (sunLight.current) sunLight.current.shadow.autoUpdate = true;
    };
  }, [gl, quality]);

  return <>
    <color attach="background" args={[planet.skyColor]} />
    <fog ref={fog} attach="fog" args={[planet.skyColor, 22, 92]} />
    <mesh renderOrder={-1000} frustumCulled={false}>
      <sphereGeometry args={[145, 32, 24]} />
      <shaderMaterial
        ref={skyMaterial}
        uniforms={skyUniforms}
        vertexShader={SURFACE_SKY_VERTEX_SHADER}
        fragmentShader={SURFACE_SKY_FRAGMENT_SHADER}
        side={THREE.BackSide}
        depthWrite={false}
        depthTest={false}
        toneMapped={false}
      />
    </mesh>
    <ambientLight ref={ambient} intensity={0.6} />
    <hemisphereLight ref={hemisphere} args={[planet.skyColor, planet.groundColor, 1.2]} />
    <directionalLight
      ref={sunLight}
      position={[-8, 18, 5]}
      intensity={2.1}
      color={starColor}
      castShadow={quality !== 'baixa'}
      shadow-mapSize={[quality === 'alta' ? 1024 : 512, quality === 'alta' ? 1024 : 512]}
    />
    <mesh ref={sunOrb} position={[0, 38, -64]} frustumCulled={false}>
      <sphereGeometry args={[2.05, 20, 16]} />
      <meshBasicMaterial color={starColor} toneMapped={false} fog={false} />
      <pointLight ref={sunPoint} color={starColor} intensity={1} distance={70} decay={2} />
    </mesh>
    <Stars quality={quality} seed={planet.id} dayTime={dayTime} />
  </>;
}

function Stars({ quality, seed, dayTime }: { quality: GraphicsQuality; seed: string; dayTime: MutableRefObject<number> }) {
  const points = useRef<THREE.Points>(null);
  const material = useRef<THREE.PointsMaterial>(null);
  const coordinates = useMemo(() => {
    const count = quality === 'baixa' ? 280 : quality === 'media' ? 600 : 920;
    const random = seededRandom(`${seed}-night-sky`);
    const array = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      const angle = random() * Math.PI * 2;
      const vertical = -0.08 + random() * 1.05;
      const radius = 105 + random() * 26;
      const horizontal = Math.sqrt(Math.max(0, 1 - vertical * vertical));
      array[i * 3] = Math.cos(angle) * horizontal * radius;
      array[i * 3 + 1] = vertical * radius;
      array[i * 3 + 2] = Math.sin(angle) * horizontal * radius;
    }
    return array;
  }, [quality, seed]);

  useFrame(({ clock }) => {
    if (!material.current || !points.current) return;
    const phase = (dayTime.current * (Math.PI * 2 / 260)) + Math.PI / 2 + 0.45;
    const daylight = smoothStep(-0.22, 0.3, Math.sin(phase));
    const night = 1 - daylight;
    material.current.opacity = night * 0.9;
    material.current.size = (quality === 'alta' ? 0.17 : quality === 'media' ? 0.14 : 0.11) * (0.92 + Math.sin(clock.elapsedTime * 2) * 0.08);
    points.current.rotation.y = clock.elapsedTime * 0.0012;
  });

  return <points ref={points}>
    <bufferGeometry><bufferAttribute attach="attributes-position" args={[coordinates, 3]} /></bufferGeometry>
    <pointsMaterial ref={material} color="#f4e9c6" size={0.14} sizeAttenuation transparent opacity={0} depthWrite={false} fog={false} />
  </points>;
}

function WeatherParticles({ climate, intensity, quality, seed, player }: {
  climate: Climate;
  intensity: number;
  quality: GraphicsQuality;
  seed: string;
  player: PlayerRef;
}) {
  const ref = useRef<THREE.Points>(null);
  const material = useRef<THREE.PointsMaterial>(null);
  const count = quality === 'baixa' ? 90 : quality === 'media' ? 220 : 360;
  const positions = useMemo(() => {
    const random = seededRandom(`${seed}-${climate}-weather`);
    const array = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      array[i * 3] = (random() - 0.5) * 30;
      array[i * 3 + 1] = random() * 17;
      array[i * 3 + 2] = (random() - 0.5) * 30;
    }
    return array;
  }, [climate, count, seed]);
  const particleColor = climate === 'toxico'
    ? '#b8d66f'
    : climate === 'gelado'
      ? '#edf6ff'
      : climate === 'quente'
        ? '#ff9253'
        : climate === 'radioativo'
          ? '#c3ed65'
          : '#d9c79a';
  const isRain = climate === 'toxico';
  const isSnow = climate === 'gelado';

  useFrame(({ clock }, delta) => {
    if (!ref.current || !material.current || intensity < 0.1 || climate === 'ameno') return;
    ref.current.position.set(player.current.x, 0, player.current.z - 8);
    material.current.opacity = Math.min(0.78, intensity * (isRain ? 0.72 : 0.64));
    const speed = (isRain ? 12 : isSnow ? 2.5 : 3.8) * (0.35 + intensity);
    for (let i = 0; i < positions.length; i += 3) {
      positions[i + 1] -= speed * delta;
      positions[i] += (isRain ? 2.4 : 0.18) * delta + Math.sin(clock.elapsedTime + i) * delta * 0.12;
      positions[i + 2] += Math.cos(clock.elapsedTime * 0.6 + i * 0.09) * delta * (isSnow ? 0.7 : 0.22);
      if (positions[i + 1] < -1) {
        positions[i + 1] = 13 + ((i / 3) % 12) * 0.23;
        positions[i] = (((i * 17) % 300) / 10) - 15;
        positions[i + 2] = (((i * 23) % 300) / 10) - 15;
      }
    }
    const attribute = ref.current.geometry.getAttribute('position') as THREE.BufferAttribute;
    attribute.needsUpdate = true;
  });

  if (intensity < 0.1 || climate === 'ameno') return null;
  return <points ref={ref} frustumCulled={false}>
    <bufferGeometry><bufferAttribute attach="attributes-position" args={[positions, 3]} /></bufferGeometry>
    <pointsMaterial
      ref={material}
      color={particleColor}
      size={isSnow ? 0.19 : isRain ? 0.11 : 0.15}
      sizeAttenuation
      transparent
      opacity={0}
      depthWrite={false}
      fog
    />
  </points>;
}

function WaterPatch({ position, size, waterLevel, color, phase }: {
  position: [number, number];
  size: [number, number];
  waterLevel: number;
  color: string;
  phase: number;
}) {
  const group = useRef<THREE.Group>(null);
  const surfaceMaterial = useRef<THREE.MeshStandardMaterial>(null);
  const rippleA = useRef<THREE.Mesh>(null);
  const rippleB = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (!group.current || !surfaceMaterial.current) return;
    const time = clock.elapsedTime + phase;
    group.current.position.y = waterLevel + Math.sin(time * 0.72) * 0.025;
    surfaceMaterial.current.emissiveIntensity = 0.17 + (Math.sin(time * 1.4) + 1) * 0.08;
    if (rippleA.current) rippleA.current.scale.setScalar(0.6 + (Math.sin(time * 0.8) + 1) * 0.15);
    if (rippleB.current) rippleB.current.scale.setScalar(0.56 + (Math.sin(time * 0.65 + 1.7) + 1) * 0.17);
  });
  return <group ref={group} position={[position[0], waterLevel, position[1]]}>
    <mesh rotation={[-Math.PI / 2, 0, 0]} scale={[size[0], size[1], 1]} raycast={() => {}}>
      <circleGeometry args={[1, 40]} />
      <meshStandardMaterial ref={surfaceMaterial} color={color} emissive={color} emissiveIntensity={0.22} roughness={0.18} metalness={0.12} transparent opacity={0.76} depthWrite={false} />
    </mesh>
    <mesh ref={rippleA} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, 0]} scale={[size[0] * 0.55, size[1] * 0.48, 1]} raycast={() => {}}>
      <torusGeometry args={[0.52, 0.012, 6, 48]} />
      <meshBasicMaterial color="#d3f8e9" transparent opacity={0.34} depthWrite={false} />
    </mesh>
    <mesh ref={rippleB} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.016, 0]} scale={[size[0] * 0.76, size[1] * 0.62, 1]} raycast={() => {}}>
      <torusGeometry args={[0.5, 0.009, 6, 48]} />
      <meshBasicMaterial color="#e0f5de" transparent opacity={0.24} depthWrite={false} />
    </mesh>
  </group>;
}

function WaterSurfaces({ planet }: { planet: Planet }) {
  if (planet.waterLevel === null) return null;
  const waterColor = planet.biome === 'Pântano bioluminescente' ? '#52c7b4' : '#55b8d8';
  return <>
    <WaterPatch position={[-9, -17]} size={[7.2, 4.1]} waterLevel={planet.waterLevel} color={waterColor} phase={0.4} />
    <WaterPatch position={[8.2, -28]} size={[7.8, 4.8]} waterLevel={planet.waterLevel} color={waterColor} phase={2.1} />
    <WaterPatch position={[2.5, -7.5]} size={[5.7, 3.5]} waterLevel={planet.waterLevel} color={waterColor} phase={4.4} />
  </>;
}

function Flora({ position, variant = 0, accent, nodeId, onMine }: {
  position: Position3;
  variant?: number;
  accent: string;
  nodeId: string;
  onMine: (nodeId: string) => void;
}) {
  const ref = useRef<THREE.Group>(null);
  const kind = variant % 4;
  const stem = kind === 0 ? '#648b68' : kind === 1 ? '#8b796a' : kind === 2 ? accent : '#729c74';
  useFrame(({ clock }) => {
    if (!ref.current) return;
    const sway = Math.sin(clock.elapsedTime * (0.8 + kind * 0.12) + position[0] * 0.7) * 0.045;
    ref.current.rotation.z = sway;
    ref.current.rotation.x = Math.cos(clock.elapsedTime * 0.52 + position[2]) * 0.025;
  });
  return <group
    ref={ref}
    position={position}
    scale={variant % 3 === 0 ? 1.15 : 0.78}
    onClick={(event) => { event.stopPropagation(); onMine(nodeId); }}
  >
    {kind === 0 && <>
      <mesh position={[0, 0.54, 0]} castShadow><cylinderGeometry args={[0.075, 0.16, 1.08, 7]} /><meshStandardMaterial color={stem} /></mesh>
      {[-1, 0, 1].map((branch) => <mesh key={branch} position={[branch * 0.18, 0.96 + Math.abs(branch) * 0.12, 0]} scale={[0.62, 0.68, 0.62]} castShadow>
        <dodecahedronGeometry args={[0.43, 0]} /><meshStandardMaterial color={branch === 0 ? accent : '#78a876'} roughness={0.82} />
      </mesh>)}
    </>}
    {kind === 1 && <>
      <mesh position={[0, 0.35, 0]} castShadow><cylinderGeometry args={[0.12, 0.17, 0.7, 8]} /><meshStandardMaterial color="#cfb79a" /></mesh>
      <mesh position={[0, 0.76, 0]} scale={[1.3, 0.57, 1.2]} castShadow><sphereGeometry args={[0.4, 12, 8]} /><meshStandardMaterial color={accent} roughness={0.72} /></mesh>
      {[[-0.18, 0.91, 0.13], [0.12, 0.91, -0.08]].map((spot, i) => <mesh key={i} position={spot as Position3}>
        <sphereGeometry args={[0.055, 7, 6]} /><meshStandardMaterial color="#f1d693" />
      </mesh>)}
    </>}
    {kind === 2 && <>
      <mesh position={[0, 0.57, 0]} rotation={[0.08, 0, 0.04]} castShadow><octahedronGeometry args={[0.43, 0]} /><meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={0.18} metalness={0.22} roughness={0.28} /></mesh>
      <mesh position={[0.34, 0.38, 0.05]} rotation={[0, 0, -0.2]} scale={[0.52, 0.76, 0.52]}><octahedronGeometry args={[0.35, 0]} /><meshStandardMaterial color="#92d5d0" emissive={accent} emissiveIntensity={0.12} /></mesh>
      <mesh position={[-0.29, 0.34, -0.08]} rotation={[0.1, 0.2, 0.24]} scale={[0.43, 0.67, 0.45]}><octahedronGeometry args={[0.34, 0]} /><meshStandardMaterial color="#d49fbd" emissive={accent} emissiveIntensity={0.1} /></mesh>
    </>}
    {kind === 3 && <>
      <mesh position={[0, 0.47, 0]} castShadow><cylinderGeometry args={[0.05, 0.11, 0.94, 7]} /><meshStandardMaterial color={stem} /></mesh>
      {[0, 1, 2, 3, 4].map((i) => <mesh
        key={i}
        position={[Math.cos(i * 1.25) * 0.28, 0.48 + Math.sin(i * 1.7) * 0.18, Math.sin(i * 1.25) * 0.28]}
        rotation={[0, i * 1.25, 0.48]}
        castShadow
      >
        <sphereGeometry args={[0.24, 9, 7]} /><meshStandardMaterial color={i % 2 ? accent : '#84bc9e'} roughness={0.79} />
      </mesh>)}
      <mesh position={[0, 1.01, 0]}><sphereGeometry args={[0.15, 12, 10]} /><meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={0.35} /></mesh>
    </>}
  </group>;
}

function Creature({ position, color, nodeId, onScan, variant = 0 }: {
  position: Position3;
  color: string;
  nodeId: string;
  onScan: (subjectId: string) => void;
  variant?: number;
}) {
  const ref = useRef<THREE.Group>(null);
  const leftLeg = useRef<THREE.Group>(null);
  const rightLeg = useRef<THREE.Group>(null);
  const floating = variant % 3 === 2;
  useFrame(({ clock }) => {
    if (!ref.current) return;
    const time = clock.elapsedTime * (floating ? 0.45 : 0.72);
    ref.current.position.y = position[1] + (floating ? 0.62 : 0.22) + Math.sin(time + position[0]) * (floating ? 0.19 : 0.065);
    ref.current.position.x = position[0] + Math.sin(time * 0.43) * (variant % 2 ? 1.15 : 0.74);
    ref.current.position.z = position[2] + Math.cos(time * 0.36) * 0.56;
    ref.current.rotation.y = Math.sin(time * 0.4) * 0.32;
    if (leftLeg.current) leftLeg.current.rotation.z = Math.sin(time * 3) * 0.25;
    if (rightLeg.current) rightLeg.current.rotation.z = Math.sin(time * 3 + Math.PI) * 0.25;
  });
  return <group ref={ref} position={position} onClick={(event) => { event.stopPropagation(); onScan(nodeId); }}>
    {variant % 3 === 1 ? <>
      <mesh castShadow scale={[1.38, 0.72, 0.84]}><sphereGeometry args={[0.33, 14, 10]} /><meshStandardMaterial color={color} roughness={0.64} /></mesh>
      <mesh position={[0.34, 0.1, 0.18]} castShadow><sphereGeometry args={[0.22, 12, 9]} /><meshStandardMaterial color={color} /></mesh>
      {[-1, 1].map((side) => <mesh key={side} position={[side * 0.46, 0.13, 0.18]} rotation={[0, 0, side * 0.45]}>
        <coneGeometry args={[0.09, 0.36, 5]} /><meshStandardMaterial color="#e7d391" />
      </mesh>)}
      {[-1, 1].map((side) => <group key={side} ref={side < 0 ? leftLeg : rightLeg} position={[side * 0.2, -0.19, 0]}>
        <mesh position={[0, -0.16, 0]}><capsuleGeometry args={[0.055, 0.26, 3, 6]} /><meshStandardMaterial color="#7b627c" /></mesh>
      </group>)}
    </> : <>
      <mesh castShadow scale={floating ? [1.05, 0.75, 1] : [1, 1, 1]}><sphereGeometry args={[0.34, 14, 10]} /><meshStandardMaterial color={color} roughness={0.64} /></mesh>
      <mesh position={[0, 0.27, 0.13]}><sphereGeometry args={[floating ? 0.24 : 0.21, 12, 9]} /><meshStandardMaterial color={color} /></mesh>
      {[-1, 1].map(side => <mesh key={side} position={[side * 0.14, 0.43, 0.17]}><sphereGeometry args={[0.075, 10, 8]} /><meshStandardMaterial color="#28323b" /></mesh>)}
      {floating
        ? [-1, 1].map(side => <group key={side} ref={side < 0 ? leftLeg : rightLeg} position={[side * 0.27, 0, 0]}>
          <mesh rotation={[0, 0, side * 0.35]}><coneGeometry args={[0.12, 0.48, 7]} /><meshStandardMaterial color="#98d4cb" transparent opacity={0.82} /></mesh>
        </group>)
        : [-1, 1].map(side => <group key={side} ref={side < 0 ? leftLeg : rightLeg} position={[side * 0.17, -0.15, 0]}>
          <mesh position={[0, -0.1, 0]} rotation={[0, 0, side * 0.2]}><capsuleGeometry args={[0.07, 0.31, 3, 6]} /><meshStandardMaterial color="#7b627c" /></mesh>
        </group>)}
    </>}
  </group>;
}

function MineralNode({ position, nodeId, color, onMine }: {
  position: Position3;
  nodeId: string;
  color: string;
  onMine: (nodeId: string) => void;
}) {
  return <group position={position} onClick={(event) => { event.stopPropagation(); onMine(nodeId); }}>
    <mesh position={[0, 0.38, 0]} rotation={[0.2, 0.5, 0.1]} castShadow>
      <dodecahedronGeometry args={[0.46, 0]} />
      <meshStandardMaterial color={color} metalness={0.35} roughness={0.43} />
    </mesh>
    <mesh position={[0.3, 0.2, 0.16]} rotation={[0.4, 0, 0.7]}>
      <octahedronGeometry args={[0.22, 0]} />
      <meshStandardMaterial color="#dcc07a" metalness={0.32} roughness={0.4} />
    </mesh>
  </group>;
}

function SurfacePointOfInterest({ planet, index, sampleHeight, claimed, onClaim }: {
  planet: Planet;
  index: number;
  sampleHeight: TerrainSampler;
  claimed: boolean;
  onClaim: (index: number) => void;
}) {
  const beacon = useRef<THREE.Mesh>(null);
  const label = useRef<THREE.Mesh>(null);
  const point = useMemo(() => getPointOfInterestPosition(planet.id, index), [planet.id, index]);
  const y = worldHeightAt(point.x, point.z, sampleHeight);
  const names = ['MONÓLITO', 'SUPRIMENTOS', 'DESTROÇOS'];
  const markerTexture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 168;
    const context = canvas.getContext('2d');
    if (!context) return null;
    context.fillStyle = claimed ? 'rgba(18, 26, 27, 0.72)' : 'rgba(12, 22, 27, 0.92)';
    context.beginPath();
    context.roundRect(8, 8, 496, 152, 22);
    context.fill();
    context.strokeStyle = claimed ? 'rgba(150, 178, 156, 0.45)' : 'rgba(191, 224, 197, 0.8)';
    context.lineWidth = 3;
    context.stroke();
    context.beginPath();
    context.arc(68, 84, 31, 0, Math.PI * 2);
    context.strokeStyle = claimed ? 'rgba(150, 178, 156, 0.5)' : '#bde7c4';
    context.lineWidth = 3;
    context.stroke();
    context.textBaseline = 'middle';
    context.textAlign = 'center';
    context.font = 'bold 29px monospace';
    context.fillStyle = claimed ? '#9eaca2' : '#dff5df';
    context.fillText(String(index + 1), 68, 84);
    context.textAlign = 'left';
    context.font = 'bold 27px monospace';
    context.fillText(names[index], 122, 66);
    context.font = '18px monospace';
    context.fillStyle = claimed ? '#9eaca2' : '#a4c9ab';
    context.fillText(claimed ? 'CATALOGADO' : 'SINAL · E', 122, 112);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }, [claimed, index]);

  useFrame(({ clock, camera }) => {
    if (beacon.current) {
      beacon.current.rotation.y = clock.elapsedTime * 0.55;
      beacon.current.scale.setScalar(0.9 + Math.sin(clock.elapsedTime * 2.1 + index) * 0.09);
    }
    if (label.current) label.current.quaternion.copy(camera.quaternion);
  });
  useEffect(() => () => markerTexture?.dispose(), [markerTexture]);

  return <group
    position={[point.x, y, point.z]}
    onClick={(event) => { event.stopPropagation(); if (!claimed) onClaim(index); }}
  >
    {index === 0 ? <>
      <mesh position={[0, 0.55, 0]} castShadow><cylinderGeometry args={[0.52, 0.82, 1.1, 6]} /><meshStandardMaterial color="#686c68" roughness={0.86} /></mesh>
      <mesh position={[0, 1.43, 0]} rotation={[0.18, 0.28, 0]} castShadow><octahedronGeometry args={[0.58, 0]} /><meshStandardMaterial color={planet.accentColor} emissive={planet.accentColor} emissiveIntensity={0.28} metalness={0.25} roughness={0.35} /></mesh>
      <mesh ref={beacon} position={[0, 1.5, 0]}><torusGeometry args={[0.8, 0.035, 5, 24]} /><meshBasicMaterial color={planet.accentColor} transparent opacity={claimed ? 0.16 : 0.72} /></mesh>
    </> : index === 1 ? <>
      <mesh position={[0, 0.42, 0]} rotation={[0, 0.18, 0]} castShadow><boxGeometry args={[1.15, 0.84, 0.88]} /><meshStandardMaterial color="#a6794c" metalness={0.22} roughness={0.7} /></mesh>
      <mesh position={[0, 0.43, 0.46]}><boxGeometry args={[0.77, 0.54, 0.04]} /><meshStandardMaterial color="#374c55" metalness={0.44} roughness={0.33} /></mesh>
      <mesh ref={beacon} position={[0, 1.05, 0]}><sphereGeometry args={[0.13, 8, 6]} /><meshBasicMaterial color={claimed ? '#7b8b83' : '#b5f4c7'} /></mesh>
    </> : <>
      <mesh position={[0, 0.3, 0]} rotation={[0.16, 0.35, -0.32]} castShadow><capsuleGeometry args={[0.3, 1.55, 4, 7]} /><meshStandardMaterial color="#535d62" metalness={0.42} roughness={0.62} /></mesh>
      <mesh position={[-0.75, 0.16, 0.12]} rotation={[0.3, 0.2, 0.56]} castShadow><boxGeometry args={[1.1, 0.08, 0.56]} /><meshStandardMaterial color="#6f7775" metalness={0.38} roughness={0.65} /></mesh>
      <mesh position={[0.58, 0.28, -0.06]} rotation={[0, 0.3, -0.72]}><coneGeometry args={[0.28, 0.9, 5]} /><meshStandardMaterial color="#68767a" metalness={0.4} roughness={0.59} /></mesh>
    </>}
    {markerTexture && <mesh ref={label} position={[0, 2.35, 0]} renderOrder={20} raycast={() => null}>
      <planeGeometry args={[2.5, 0.82]} />
      <meshBasicMaterial map={markerTexture} transparent depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
    </mesh>}
  </group>;
}

function SurfaceScatter({ planet, quality, sampleHeight }: {
  planet: Planet;
  quality: GraphicsQuality;
  sampleHeight: TerrainSampler;
}) {
  const rocksRef = useRef<THREE.InstancedMesh>(null);
  const crystalsRef = useRef<THREE.InstancedMesh>(null);
  const counts = quality === 'baixa'
    ? { rocks: 15, crystals: 5 }
    : quality === 'media'
      ? { rocks: 28, crystals: 10 }
      : { rocks: 42, crystals: 17 };
  const placements = useMemo(() => {
    const random = seededRandom(`${planet.id}-surface-scatter`);
    const make = (count: number, offset: number) => Array.from({ length: count }, (_, index) => {
      let x = 0, z = 0, attempts = 0;
      do {
        x = (random() - 0.5) * 37;
        z = -3 - random() * 34;
        attempts += 1;
      } while ((Math.hypot(x, z) < 4.2 || Math.hypot(x, z + 17) < 2.4) && attempts < 8);
      return {
        x,
        y: worldHeightAt(x, z, sampleHeight),
        z,
        scale: 0.48 + random() * 0.85,
        rotation: random() * Math.PI * 2,
        tint: 0.76 + random() * 0.42,
        index: index + offset,
      };
    });
    return {
      rocks: make(counts.rocks, 0),
      crystals: make(counts.crystals, counts.rocks),
    };
  }, [counts.crystals, counts.rocks, planet.id, sampleHeight]);
  const rockGeometry = useMemo(() => new THREE.DodecahedronGeometry(0.42, 0), []);
  const crystalGeometry = useMemo(() => new THREE.OctahedronGeometry(0.52, 0), []);
  const rockMaterial = useMemo(() => new THREE.MeshStandardMaterial({ color: '#aaa18f', roughness: 0.94, metalness: 0.02 }), []);
  const crystalMaterial = useMemo(() => new THREE.MeshStandardMaterial({
    color: '#ffffff',
    emissive: planet.accentColor,
    emissiveIntensity: 0.42,
    metalness: 0.18,
    roughness: 0.3,
  }), [planet.accentColor]);

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    if (rocksRef.current) {
      placements.rocks.forEach((item, index) => {
        dummy.position.set(item.x, item.y + 0.03 * item.scale, item.z);
        dummy.rotation.set(item.rotation * 0.16, item.rotation, item.rotation * 0.12);
        dummy.scale.set(item.scale, item.scale * (0.68 + (item.index % 4) * 0.12), item.scale * 0.84);
        dummy.updateMatrix();
        rocksRef.current?.setMatrixAt(index, dummy.matrix);
        rocksRef.current?.setColorAt(index, new THREE.Color('#9d9385').multiplyScalar(item.tint));
      });
      rocksRef.current.instanceMatrix.needsUpdate = true;
      if (rocksRef.current.instanceColor) rocksRef.current.instanceColor.needsUpdate = true;
      rocksRef.current.computeBoundingSphere();
    }
    if (crystalsRef.current) {
      placements.crystals.forEach((item, index) => {
        dummy.position.set(item.x, item.y + 0.48 * item.scale, item.z);
        dummy.rotation.set(0.14, item.rotation, 0.21);
        dummy.scale.set(item.scale * 0.7, item.scale * (1.15 + item.index % 3 * 0.24), item.scale * 0.7);
        dummy.updateMatrix();
        crystalsRef.current?.setMatrixAt(index, dummy.matrix);
        crystalsRef.current?.setColorAt(index, new THREE.Color(planet.accentColor).multiplyScalar(item.tint));
      });
      crystalsRef.current.instanceMatrix.needsUpdate = true;
      if (crystalsRef.current.instanceColor) crystalsRef.current.instanceColor.needsUpdate = true;
      crystalsRef.current.computeBoundingSphere();
    }
  }, [placements, planet.accentColor]);

  return <>
    <instancedMesh ref={rocksRef} args={[rockGeometry, rockMaterial, placements.rocks.length]} castShadow receiveShadow raycast={() => {}} />
    <instancedMesh ref={crystalsRef} args={[crystalGeometry, crystalMaterial, placements.crystals.length]} castShadow receiveShadow raycast={() => {}} />
  </>;
}

function Scout({ player }: { player: PlayerRef }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((_, delta) => {
    if (!ref.current) return;
    const targetX = player.current.x, targetZ = player.current.z;
    ref.current.position.x = THREE.MathUtils.damp(ref.current.position.x, targetX, 8, delta);
    ref.current.position.z = THREE.MathUtils.damp(ref.current.position.z, targetZ, 8, delta);
    ref.current.position.y = 0.1 + (player.current.jump ? 0.52 : 0);
  });
  return <group ref={ref} position={[0, 0.1, 1.3]}>
    <mesh position={[0, 0.75, 0]} castShadow><capsuleGeometry args={[0.27, 0.69, 5, 10]} /><meshStandardMaterial color="#e8e4d6" roughness={0.72} /></mesh>
    <mesh position={[0, 1.36, 0.02]} castShadow><sphereGeometry args={[0.27, 16, 12]} /><meshStandardMaterial color="#d8dfd8" metalness={0.22} roughness={0.38} /></mesh>
    <mesh position={[0, 1.38, 0.236]}><sphereGeometry args={[0.19, 16, 10]} /><meshStandardMaterial color="#72c0c0" metalness={0.3} roughness={0.2} /></mesh>
    <mesh position={[-0.33, 0.78, 0]} rotation={[0, 0, -0.27]}><capsuleGeometry args={[0.08, 0.43, 4, 7]} /><meshStandardMaterial color="#d5d4c8" /></mesh>
    <mesh position={[0.33, 0.78, 0]} rotation={[0, 0, 0.27]}><capsuleGeometry args={[0.08, 0.43, 4, 7]} /><meshStandardMaterial color="#d5d4c8" /></mesh>
    <mesh position={[0, 0.75, -0.27]}><boxGeometry args={[0.48, 0.48, 0.2]} /><meshStandardMaterial color="#dcaa54" /></mesh>
    <mesh position={[-0.15, 0.18, 0.02]}><capsuleGeometry args={[0.1, 0.32, 3, 7]} /><meshStandardMaterial color="#596b75" /></mesh>
    <mesh position={[0.15, 0.18, 0.02]}><capsuleGeometry args={[0.1, 0.32, 3, 7]} /><meshStandardMaterial color="#596b75" /></mesh>
  </group>;
}

function MiningBeam({ player, look, active, color }: {
  player: PlayerRef;
  look: LookRef;
  active: boolean;
  color: string;
}) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame(() => {
    if (!ref.current) return;
    ref.current.visible = active;
    if (!active) return;
    const direction = new THREE.Vector3(-Math.sin(look.current.x), 0.03, -Math.cos(look.current.x)).normalize();
    const origin = new THREE.Vector3(player.current.x + 0.38, 1.12 + player.current.jump, player.current.z - 0.2);
    ref.current.position.copy(origin.addScaledVector(direction, 2.2));
    ref.current.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction);
  });
  return <mesh ref={ref} visible={false} scale={[1, 4.4, 1]}>
    <cylinderGeometry args={[0.012, 0.045, 1, 6]} />
    <meshBasicMaterial color={color} transparent opacity={0.8} />
  </mesh>;
}

export function PlanetSurface({ planet, starColor, quality, stormIntensity, elapsedSeconds, player, look, mining, claimedPoiIds, onMine, onScan, onClaimPoi }: {
  planet: Planet;
  starColor: string;
  quality: GraphicsQuality;
  stormIntensity: number;
  elapsedSeconds: number;
  player: PlayerRef;
  look: LookRef;
  mining: boolean;
  claimedPoiIds: string[];
  onMine: (nodeId: string) => void;
  onScan: (subjectId: string) => void;
  onClaimPoi: (index: number) => void;
}) {
  const sampleHeight = useMemo(() => createTerrainSampler(planet), [planet.id, planet.terrain]);
  const dayTime = useRef(elapsedSeconds);
  const floraPositions = useMemo(() => {
    const random = seededRandom(`${planet.id}-flora`);
    return Array.from({ length: 13 }, (_, index) => {
      const x = (random() - 0.5) * 25;
      const z = -4 - random() * 24;
      return [x, worldHeightAt(x, z, sampleHeight), z] as Position3;
    });
  }, [planet.id, sampleHeight]);
  const mineralPositions = useMemo(() => [
    [-8.5, -6.7], [-2.1, -9.3], [3.3, -5.8], [9.5, -12.4], [-9.2, -17], [6.1, -20],
  ].map(([x, z]) => [x, worldHeightAt(x, z, sampleHeight), z] as Position3), [sampleHeight]);
  const creaturePositions = useMemo(() => [
    [5.4, worldHeightAt(5.4, -4.7, sampleHeight), -4.7],
    [-6.1, worldHeightAt(-6.1, -9.2, sampleHeight), -9.2],
  ] as Position3[], [sampleHeight]);
  const floraVariantOffset = hashSeed(planet.id) % 4;
  const faunaVariantOffset = hashSeed(`${planet.id}-fauna`) % 3;

  return <>
    <SurfaceSky
      planet={planet}
      starColor={starColor}
      stormIntensity={stormIntensity}
      quality={quality}
      elapsedSeconds={elapsedSeconds}
      dayTime={dayTime}
    />
    <Terrain planet={planet} quality={quality} sampleHeight={sampleHeight} />
    <SurfaceScatter planet={planet} quality={quality} sampleHeight={sampleHeight} />
    <WaterSurfaces planet={planet} />
    <WeatherParticles climate={planet.climate} intensity={stormIntensity} quality={quality} seed={planet.id} player={player} />
    {floraPositions.map((position, index) => <Flora
      key={`${planet.id}-flora-${index}`}
      position={position}
      variant={index + floraVariantOffset}
      accent={planet.accentColor}
      nodeId={`${planet.id}-flora-${index + 1}`}
      onMine={onMine}
    />)}
    {mineralPositions.map((position, index) => <MineralNode
      key={`${planet.id}-mineral-${index}`}
      position={position}
      nodeId={`${planet.id}-mineral-${index + 1}`}
      color={planet.accentColor}
      onMine={onMine}
    />)}
    {creaturePositions.map((position, index) => <Creature
      key={`${planet.id}-fauna-${index}`}
      position={position}
      color={planet.accentColor}
      nodeId={`${planet.id}-fauna-${index + 1}`}
      onScan={onScan}
      variant={(index + faunaVariantOffset) % 3}
    />)}
    {[0, 1, 2].map((index) => <SurfacePointOfInterest
      key={`${planet.id}-poi-${index + 1}`}
      planet={planet}
      index={index}
      sampleHeight={sampleHeight}
      claimed={claimedPoiIds.includes(`${planet.id}-poi-${index + 1}`)}
      onClaim={onClaimPoi}
    />)}
    <Scout player={player} />
    <MiningBeam player={player} look={look} active={mining} color={planet.accentColor} />
    {quality !== 'baixa' && <Suspense fallback={null}>
      <SurfacePostProcessing quality={quality} />
    </Suspense>}
  </>;
}
