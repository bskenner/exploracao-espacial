import { useFrame, useThree } from '@react-three/fiber';
import { useMemo, useRef, type MutableRefObject } from 'react';
import * as THREE from 'three';
import type { GraphicsQuality, Planet, Universe } from './engine';
import { getSystemPlanetPosition, getSystemPlanetRadius } from './space-world';

type PlayerRef = MutableRefObject<{ x: number; z: number; jump: number }>;

const SKY_VERTEX = `
  varying vec3 vDirection;
  void main() {
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vDirection = normalize(worldPosition.xyz);
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;
const SKY_FRAGMENT = `
  uniform vec3 uStar;
  uniform vec3 uAccent;
  uniform float uTime;
  varying vec3 vDirection;
  void main() {
    vec3 d = normalize(vDirection);
    float cloudA = sin(d.x * 8.2 + sin(d.y * 6.0 + uTime * 0.025) * 1.3 + d.z * 3.5);
    float cloudB = cos(d.z * 9.1 - d.y * 5.2 + sin(d.x * 4.3) * 1.4);
    float cloud = smoothstep(-0.15, 0.92, cloudA * 0.48 + cloudB * 0.42 + sin(d.y * 13.0 + d.x * 2.0) * 0.24);
    float band = smoothstep(0.08, 0.82, 1.0 - abs(d.y + d.x * 0.22));
    vec3 deep = vec3(0.008, 0.014, 0.048);
    vec3 nebula = mix(uStar, uAccent, clamp(d.x * 0.5 + 0.5, 0.0, 1.0));
    vec3 color = deep + nebula * cloud * band * 0.32;
    float haze = pow(max(dot(d, normalize(vec3(0.12, 0.55, -0.78))), 0.0), 2.7);
    color += uStar * haze * 0.13;
    gl_FragColor = vec4(color, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function SpaceNebula({ starColor, accentColor }: { starColor: string; accentColor: string }) {
  const material = useRef<THREE.ShaderMaterial>(null);
  const uniforms = useMemo(() => ({
    uStar: { value: new THREE.Color(starColor) },
    uAccent: { value: new THREE.Color(accentColor) },
    uTime: { value: 0 },
  }), [starColor, accentColor]);
  useFrame(({ clock }) => {
    if (material.current) material.current.uniforms.uTime.value = clock.elapsedTime;
  });
  return <mesh frustumCulled={false} renderOrder={-20}>
    <sphereGeometry args={[180, 36, 24]} />
    <shaderMaterial
      ref={material}
      uniforms={uniforms}
      vertexShader={SKY_VERTEX}
      fragmentShader={SKY_FRAGMENT}
      side={THREE.BackSide}
      depthWrite={false}
      toneMapped={false}
    />
  </mesh>;
}

function SpaceStars({ quality, seed }: { quality: GraphicsQuality; seed: string }) {
  const points = useRef<THREE.Points>(null);
  const material = useRef<THREE.PointsMaterial>(null);
  const { camera } = useThree();
  const count = quality === 'baixa' ? 420 : quality === 'media' ? 920 : 1600;
  const positions = useMemo(() => {
    const result = new Float32Array(count * 3);
    let state = 1469598101;
    for (const character of seed) {
      state ^= character.charCodeAt(0);
      state = Math.imul(state, 16777619);
    }
    const random = () => {
      state = (Math.imul(state ^ (state >>> 15), state | 1) + 0x6d2b79f5) | 0;
      return ((state ^ (state >>> 14)) >>> 0) / 4294967296;
    };
    for (let index = 0; index < result.length; index += 3) {
      const theta = random() * Math.PI * 2;
      const vertical = random() * 2 - 1;
      const radius = 78 + random() * 88;
      const planar = Math.sqrt(Math.max(0, 1 - vertical * vertical));
      result[index] = Math.cos(theta) * planar * radius;
      result[index + 1] = vertical * radius;
      result[index + 2] = Math.sin(theta) * planar * radius;
    }
    return result;
  }, [count, seed]);
  useFrame(({ clock }) => {
    if (points.current) {
      points.current.position.copy(camera.position);
      points.current.rotation.y = clock.elapsedTime * 0.0008;
    }
    if (material.current) material.current.size = (quality === 'alta' ? 0.2 : quality === 'media' ? 0.16 : 0.12) * (0.94 + Math.sin(clock.elapsedTime * 1.6) * 0.06);
  });
  return <points ref={points} frustumCulled={false}>
    <bufferGeometry><bufferAttribute attach="attributes-position" args={[positions, 3]} /></bufferGeometry>
    <pointsMaterial ref={material} color="#dceaff" size={0.15} sizeAttenuation transparent opacity={0.92} depthWrite={false} />
  </points>;
}

function SystemStar({ color }: { color: string }) {
  const light = useRef<THREE.PointLight>(null);
  const glow = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    const pulse = 1 + Math.sin(clock.elapsedTime * 1.8) * 0.06;
    if (light.current) light.current.intensity = 65 * pulse;
    if (glow.current) glow.current.scale.setScalar(pulse);
  });
  return <group position={[0, 39, -92]}>
    <pointLight ref={light} color={color} intensity={65} distance={300} decay={1.4} />
    <mesh ref={glow}><sphereGeometry args={[3.6, 20, 14]} /><meshBasicMaterial color={color} toneMapped={false} /></mesh>
    <mesh><sphereGeometry args={[5.4, 20, 14]} /><meshBasicMaterial color={color} transparent opacity={0.13} depthWrite={false} /></mesh>
  </group>;
}

function AtmosphereShell({ color, radius }: { color: string; radius: number }) {
  return <mesh scale={1.09} renderOrder={1}>
    <sphereGeometry args={[radius, 24, 16]} />
    <meshBasicMaterial color={color} transparent opacity={0.14} side={THREE.BackSide} depthWrite={false} />
  </mesh>;
}

function SystemPlanet({ planet, index, player, quality, onApproach }: {
  planet: Planet;
  index: number;
  player: PlayerRef;
  quality: GraphicsQuality;
  onApproach: (planetId: string) => void;
}) {
  const group = useRef<THREE.Group>(null);
  const radius = getSystemPlanetRadius(index);
  const position = useMemo(() => getSystemPlanetPosition(planet, index), [planet.orbitRadius, index]);
  const lastApproach = useRef(0);
  const segments = quality === 'baixa' ? 22 : quality === 'media' ? 32 : 44;

  useFrame(({ clock }) => {
    if (group.current) {
      group.current.rotation.y = clock.elapsedTime * (0.018 + index * 0.003);
    }
    const dx = player.current.x - position[0];
    const dy = player.current.jump - position[1];
    const dz = player.current.z - position[2];
    const distance = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (distance <= radius + 2.2 && clock.elapsedTime - lastApproach.current > 2) {
      lastApproach.current = clock.elapsedTime;
      onApproach(planet.id);
    }
  });

  return <group ref={group} position={position}>
    <mesh receiveShadow castShadow>
      <sphereGeometry args={[radius, segments, Math.max(14, Math.round(segments * 0.65))]} />
      <meshStandardMaterial color={planet.groundColor} roughness={0.88} metalness={0.02} />
    </mesh>
    <mesh scale={1.015}>
      <sphereGeometry args={[radius, segments, Math.max(14, Math.round(segments * 0.65))]} />
      <meshStandardMaterial color={planet.accentColor} roughness={1} transparent opacity={0.13} wireframe={false} />
    </mesh>
    <AtmosphereShell color={planet.skyColor} radius={radius * 1.07} />
    {planet.ringed && <mesh rotation={[Math.PI / 2.25, 0.12, 0.16]} receiveShadow>
      <torusGeometry args={[radius * 1.55, radius * 0.085, quality === 'alta' ? 6 : 4, quality === 'alta' ? 72 : 42]} />
      <meshStandardMaterial color={planet.accentColor} roughness={0.72} metalness={0.1} transparent opacity={0.78} side={THREE.DoubleSide} />
    </mesh>}
    <mesh position={[0, radius * 1.12, 0]}>
      <sphereGeometry args={[radius * 0.045, 8, 6]} />
      <meshBasicMaterial color={planet.accentColor} />
    </mesh>
  </group>;
}

function WarpStreaks({ quality, active }: { quality: GraphicsQuality; active: boolean }) {
  const lineRef = useRef<THREE.LineSegments>(null);
  const material = useRef<THREE.LineBasicMaterial>(null);
  const count = quality === 'baixa' ? 90 : quality === 'media' ? 180 : 280;
  const offsets = useMemo(() => Array.from({ length: count }, (_, index) => ({
    x: Math.sin(index * 71.31) * (8 + (index % 7) * 2.5),
    y: Math.cos(index * 32.77) * (5 + (index % 11) * 1.7),
    z: (index * 19.7) % 90,
    length: 2 + (index % 9) * 1.4,
  })), [count]);
  const positions = useMemo(() => new Float32Array(count * 6), [count]);

  useFrame(({ clock }) => {
    if (!active || !lineRef.current) return;
    offsets.forEach((item, index) => {
      const z = ((item.z + clock.elapsedTime * 78) % 104) - 52;
      const start = index * 6;
      positions[start] = item.x;
      positions[start + 1] = item.y;
      positions[start + 2] = z;
      positions[start + 3] = item.x * 1.14;
      positions[start + 4] = item.y * 1.14;
      positions[start + 5] = z + item.length;
    });
    const attribute = lineRef.current.geometry.getAttribute('position') as THREE.BufferAttribute;
    attribute.needsUpdate = true;
    if (material.current) material.current.opacity = 0.35 + Math.abs(Math.sin(clock.elapsedTime * 8)) * 0.55;
  });

  return <lineSegments ref={lineRef} visible={active} frustumCulled={false}>
    <bufferGeometry><bufferAttribute attach="attributes-position" args={[positions, 3]} /></bufferGeometry>
    <lineBasicMaterial ref={material} color="#b8e8ff" transparent opacity={0.7} depthWrite={false} />
  </lineSegments>;
}

export function SpaceScene({ universe, player, quality, warpActive, onApproach }: {
  universe: Universe;
  player: PlayerRef;
  quality: GraphicsQuality;
  warpActive: boolean;
  onApproach: (planetId: string) => void;
}) {
  const accent = universe.planets[1]?.accentColor ?? '#836dde';
  return <>
    <color attach="background" args={['#070b1d']} />
    <fog attach="fog" args={['#09102a', 110, 210]} />
    <SpaceNebula starColor={universe.starColor} accentColor={accent} />
    <SpaceStars quality={quality} seed={universe.seed} />
    <ambientLight intensity={0.12} color="#7b90d1" />
    <SystemStar color={universe.starColor} />
    {universe.planets.map((planet, index) => <SystemPlanet
      key={planet.id}
      planet={planet}
      index={index}
      player={player}
      quality={quality}
      onApproach={onApproach}
    />)}
    <WarpStreaks quality={quality} active={warpActive} />
  </>;
}
