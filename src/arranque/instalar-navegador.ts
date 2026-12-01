#!/usr/bin/env node
/**
 * `npm run instalar-navegador`: descarga Chromium para Playwright en
 * `.navegadores/`, dentro del proyecto. Los argumentos pasan a
 * `playwright install` (en CI, `--with-deps`).
 */
import './navegadores.ts';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

// `playwright/cli.js` no está en los `exports` del paquete: se llega desde su carpeta.
const cli = join(dirname(createRequire(import.meta.url).resolve('playwright')), 'cli.js');
const resultado = spawnSync(
  process.execPath,
  [cli, 'install', 'chromium', ...process.argv.slice(2)],
  { stdio: 'inherit' },
);
process.exitCode = resultado.status ?? 1;
