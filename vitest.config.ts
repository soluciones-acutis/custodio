import { defineConfig } from 'vitest/config';
import { CARPETA_DE_NAVEGADORES } from './src/arranque/navegadores.ts';

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts', 'test/**/*.test.ts'],
    environment: 'node',
    // La suite de contrato abre Chromium desde .navegadores/, dentro del proyecto.
    env: {
      PLAYWRIGHT_BROWSERS_PATH: process.env['PLAYWRIGHT_BROWSERS_PATH'] ?? CARPETA_DE_NAVEGADORES,
    },
    coverage: {
      provider: 'v8',
      // El documento técnico pide cobertura de 85 % de líneas en el lenguaje y el dominio (RNF-03).
      include: ['src/lenguaje/**/*.ts', 'src/*/dominio/**/*.ts'],
      thresholds: { lines: 85 },
    },
  },
});
