import { defineConfig } from 'tsup';

export default defineConfig({
  entry: {
    'core/index': 'src/core/index.ts',
    'maps/index': 'src/maps/index.ts',
    'assets/index': 'src/assets/index.ts',
    'ui/index': 'src/ui/index.ts',
  },
  format: ['esm'],
  dts: true,
  clean: true,
  sourcemap: true,
  external: ['react'],
  treeshake: true,
});