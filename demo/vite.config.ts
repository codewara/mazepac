import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

const r = (p: string) => fileURLToPath(new URL(p, import.meta.url));

// Alias straight to source so `npm run dev` works without building the lib.
export default defineConfig({
  resolve: {
    dedupe: ['react', 'react-dom'],
    alias: {
      'mazepac/core': r('../src/core/index.ts'),
      'mazepac/maps': r('../src/maps/index.ts'),
      'mazepac/assets': r('../src/assets/index.ts'),
      'mazepac/ui': r('../src/ui/index.ts'),
    },
  },
});