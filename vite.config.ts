/**
 * @file vite.config.ts
 * @brief Vite build configuration for static relative-path deployment.
 */
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: {
    target: 'esnext',
  },
});
