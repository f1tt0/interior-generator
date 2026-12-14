import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  // Сайт відкривається з https://f1tt0.github.io/interior-generator/
  base: '/interior-generator/',
  plugins: [react()],
});
