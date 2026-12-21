import { defineConfig } from 'vite';
/** Vite: raíz web/, build a dist/, Three.js en chunk propio. */
export default defineConfig({
  root: 'web',
  build: { target: 'es2022', outDir: '../dist', emptyOutDir: true, chunkSizeWarningLimit: 900,
    rollupOptions: { output: { manualChunks(id){ if(id.includes('node_modules/three')) return 'three'; if(id.includes('StoryCardGenerator')) return 'story'; } } } },
  server: { host: true, port: 5173 },
  preview: { host: true, port: 4173 },
});
