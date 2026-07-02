import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    // rapier's embedded wasm makes the main chunk large; that's expected
    chunkSizeWarningLimit: 3000,
  },
});
