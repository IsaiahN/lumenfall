import { defineConfig } from 'vite';

export default defineConfig({
  base: './', // relative assets so the built bundle can be served from a PICO WebView APK asset path
  build: {
    target: 'esnext',
    assetsInlineLimit: 0,
    rollupOptions: {
      output: { format: 'es' },
    },
  },
  worker: { format: 'es' },
  optimizeDeps: { exclude: ['box3d-wasm'] },
  server: {
    host: '127.0.0.1',
    port: 5173,
    watch: { ignored: ['**/pico/**', '**/dist/**', '**/.gradle/**'] },
  },
});
