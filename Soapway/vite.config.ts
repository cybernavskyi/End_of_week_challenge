import { defineConfig } from 'vite';

// The site is served from a subfolder (.../soapway/), so the base is relative.
export default defineConfig({
  base: './',
  server: { host: '127.0.0.1', port: 5350, strictPort: true },
  preview: { host: '127.0.0.1', port: 5351, strictPort: true },
  worker: { format: 'es' },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 900,
    // The game, and the page that proves its solver.
    rolldownOptions: { input: ['index.html', 'validation.html'] },
  },
});
