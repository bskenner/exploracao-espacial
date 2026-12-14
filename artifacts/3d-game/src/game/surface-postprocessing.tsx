import { Bloom, EffectComposer, Vignette } from '@react-three/postprocessing';
import { createElement } from 'react';
import type { GraphicsQuality } from './engine';

export default function SurfacePostProcessing({ quality }: { quality: GraphicsQuality }) {
  if (quality === 'baixa') return null;
  return createElement(
    EffectComposer,
    {
      multisampling: quality === 'alta' ? 2 : 0,
      children: [
        createElement(Bloom, {
          key: 'bloom',
          intensity: quality === 'alta' ? 0.34 : 0.18,
          luminanceThreshold: 0.82,
          luminanceSmoothing: 0.15,
          mipmapBlur: true,
        }),
        createElement(Vignette, {
          key: 'vignette',
          eskil: false,
          offset: 0.18,
          darkness: quality === 'alta' ? 0.38 : 0.28,
        }),
      ],
    },
  );
}
