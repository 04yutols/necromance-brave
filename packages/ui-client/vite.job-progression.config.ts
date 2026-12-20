import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  publicDir: false,
  build: {
    assetsInlineLimit: 150_000,
    rollupOptions: {
      input: fileURLToPath(new URL('./necromance-job-progression.html', import.meta.url)),
      output: { codeSplitting: false },
    },
  },
});
