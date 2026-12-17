import { defineConfig } from 'vite';
export default defineConfig({
  base: './',
  build: { target: 'esnext', chunkSizeWarningLimit: 8000, assetsInlineLimit: 0 },
  server: { host: true, port: 5173 },
});
