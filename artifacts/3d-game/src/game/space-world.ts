import type { Planet } from './engine';

export type SpacePosition = readonly [number, number, number];
export type SurfacePoint = { x: number; z: number };

function seededRandom(seed: string) {
  let value = 2166136261;
  for (let index = 0; index < seed.length; index += 1) {
    value ^= seed.charCodeAt(index);
    value = Math.imul(value, 16777619);
  }
  value >>>= 0;
  return () => {
    value += 0x6d2b79f5;
    let next = value;
    next = Math.imul(next ^ (next >>> 15), next | 1);
    next ^= next + Math.imul(next ^ (next >>> 7), next | 61);
    return ((next ^ (next >>> 14)) >>> 0) / 4294967296;
  };
}

export function getSystemPlanetPosition(planet: Planet, index: number): SpacePosition {
  if (index === 0) return [0, -11, -40];
  const angle = ((index - 1) / 4) * Math.PI * 2 - Math.PI * 0.35;
  const orbit = 20 + planet.orbitRadius * 0.95;
  return [
    Math.cos(angle) * orbit,
    -8 + Math.sin(angle * 1.4) * 9,
    -27 + Math.sin(angle) * 18,
  ];
}

export function getSystemPlanetRadius(index: number) {
  return 5.2 + index * 1.05;
}

export function getPointOfInterestPosition(planetId: string, index: number): SurfacePoint {
  const random = seededRandom(`${planetId}:poi:${index}`);
  const angle = random() * Math.PI * 2;
  const distance = 4.4 + random() * 3.2;
  return {
    x: Math.cos(angle) * distance,
    z: Math.sin(angle) * distance - 1.4,
  };
}
