import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
export default defineConfig({ build: { rollupOptions: { input: {
  game: fileURLToPath(new URL('./index.html', import.meta.url)),
  pixelLab: fileURLToPath(new URL('./pixel-lab.html', import.meta.url))
} } } });
