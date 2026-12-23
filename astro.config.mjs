// @ts-check
import { defineConfig } from 'astro/config';
import { astroAnimationsScssPrepend, astroAnimationsViteAliases, astroAnimationsViteConfig } from '@labcat2020/animation-lab/vite';

// https://astro.build/config
export default defineConfig({
  site: 'https://portals.labcat.nz',
  devToolbar: {
    enabled: false,
  },
  base: '/',
  vite: {
    ...astroAnimationsViteConfig(),
    resolve: {
      // The linked zen-engine must share this repo's Tone, or it gets its own transport.
      dedupe: ['tone'],
      alias: {
        ...astroAnimationsViteAliases(),
        '@sketches': '/src/sketches',
        '@templates': '/src/templates',
        '@pages': '/src/pages',
        '@': '/src',
      },
    },
    css: {
      preprocessorOptions: {
        scss: {
          additionalData: astroAnimationsScssPrepend(),
          silenceDeprecations: ['import', 'global-builtin'],
        },
      },
    },
  },
});
