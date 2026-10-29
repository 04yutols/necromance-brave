import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
export default defineConfig({ build: { rollupOptions: { input: {
  game: fileURLToPath(new URL('./index.html', import.meta.url)),
  pixelLab: fileURLToPath(new URL('./pixel-lab.html', import.meta.url)),
  skillLab: fileURLToPath(new URL('./skill-lab.html', import.meta.url)),
  combatLab: fileURLToPath(new URL('./combat-lab.html', import.meta.url))
} } } });
