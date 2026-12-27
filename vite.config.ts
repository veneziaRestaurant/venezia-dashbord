import { defineConfig } from 'vite';

// Relative Pfade: läuft unter jeder Adresse (z. B. GitHub Pages /venezia-dashbord/)
export default defineConfig({
  base: './',
  build: { target: 'es2020' },
});
