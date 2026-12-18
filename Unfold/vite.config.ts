import { defineConfig } from 'vite';

// The site is served from a subfolder (.../unfold/), so the base is relative.
export default defineConfig({
  base: './',
  server: { host: '127.0.0.1', port: 5340, strictPort: true },
  preview: { host: '127.0.0.1', port: 5341, strictPort: true },
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
});
