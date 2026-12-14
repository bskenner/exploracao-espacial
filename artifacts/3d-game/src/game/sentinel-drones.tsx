import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import * as THREE from 'three';
import type { GraphicsQuality } from './engine';

type PlayerRef = MutableRefObject<{ x: number; z: number; jump: number }>;

function SentinelDrone({ index, player, disabled }: {
  index: number;
  player: PlayerRef;
  disabled: boolean;
}) {
  const group = useRef<THREE.Group>(null);
  const beam = useRef<THREE.Mesh>(null);
  const eye = useRef<THREE.Mesh>(null);
  const baseAngle = (index / 3) * Math.PI * 2;

  useFrame(({ clock }) => {
    const time = clock.elapsedTime * (0.38 + index * 0.06) + baseAngle;
    if (group.current) {
      group.current.position.set(
        player.current.x + Math.cos(time) * (5.7 + index * 0.7),
        Math.max(player.current.jump, 0) + 4.4 + Math.sin(time * 1.8) * 1.25,
        player.current.z + Math.sin(time) * (5.2 + index * 0.65),
      );
      group.current.rotation.set(Math.sin(time) * 0.08, -time + Math.PI / 2, Math.cos(time) * 0.1);
      group.current.visible = !disabled;
    }
    if (eye.current) {
      const pulse = 0.7 + Math.sin(clock.elapsedTime * 7 + index) * 0.3;
      (eye.current.material as THREE.MeshBasicMaterial).color.setRGB(1, pulse * 0.24, pulse * 0.17);
    }
    if (beam.current && group.current) {
      const start = group.current.position.clone().add(new THREE.Vector3(0, -0.32, -0.18));
      const target = new THREE.Vector3(player.current.x, Math.max(0.25, player.current.jump + 1), player.current.z);
      const direction = target.sub(start);
      const distance = direction.length();
      beam.current.position.copy(start).addScaledVector(direction, 0.5);
      beam.current.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
      beam.current.scale.set(1, distance, 1);
      beam.current.visible = !disabled && clock.elapsedTime % 3.2 > 2.7;
    }
  });

  return <group ref={group}>
    <mesh castShadow><octahedronGeometry args={[0.52, 0]} /><meshStandardMaterial color="#303c47" metalness={0.64} roughness={0.3} /></mesh>
    <mesh position={[0, 0, -0.08]} scale={[1.65, 0.16, 0.55]}><boxGeometry args={[0.54, 0.18, 0.32]} /><meshStandardMaterial color="#75828a" metalness={0.5} roughness={0.45} /></mesh>
    <mesh ref={eye} position={[0, 0, -0.48]}><sphereGeometry args={[0.17, 10, 8]} /><meshBasicMaterial color="#ff493d" toneMapped={false} /></mesh>
    <mesh position={[0, -0.28, 0]}><cylinderGeometry args={[0.12, 0.24, 0.16, 8]} /><meshStandardMaterial color="#65717a" metalness={0.54} /></mesh>
    <mesh ref={beam} visible={false}><cylinderGeometry args={[0.008, 0.035, 1, 5]} /><meshBasicMaterial color="#ff685b" transparent opacity={0.58} depthWrite={false} /></mesh>
  </group>;
}

export function SentinelDrones({ heat, quality, player, pulseTick }: {
  heat: number;
  quality: GraphicsQuality;
  player: PlayerRef;
  pulseTick: number;
}) {
  const count = quality === 'baixa' ? 1 : quality === 'media' ? 2 : 3;
  const previousPulse = useRef(pulseTick);
  const [disabledIndex, setDisabledIndex] = useState<number | null>(null);
  const active = heat >= 68;
  const ids = useMemo(() => Array.from({ length: count }, (_, index) => index), [count]);

  useEffect(() => {
    if (pulseTick <= previousPulse.current || !active) {
      previousPulse.current = pulseTick;
      return;
    }
    previousPulse.current = pulseTick;
    const target = (pulseTick - 1) % count;
    setDisabledIndex(target);
    const timeout = window.setTimeout(() => setDisabledIndex(null), 3600);
    return () => window.clearTimeout(timeout);
  }, [active, count, pulseTick]);

  if (!active) return null;
  return <group>
    {ids.map((index) => <SentinelDrone
      key={index}
      index={index}
      player={player}
      disabled={disabledIndex === index}
    />)}
  </group>;
}
