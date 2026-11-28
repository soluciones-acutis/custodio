/**
 * Los navegadores de Playwright viven dentro del proyecto, en `.navegadores/`
 * (diseño de «Ejecutar con Playwright», §4), y no en la carpeta común del
 * usuario. Playwright lee `PLAYWRIGHT_BROWSERS_PATH` al instalar y también al
 * cargarse, así que este módulo se importa **antes** que cualquier cosa que
 * cargue Playwright. Si la variable ya está definida, se respeta.
 */
import { join } from 'node:path';

export const CARPETA_DE_NAVEGADORES = join(import.meta.dirname, '..', '..', '.navegadores');

process.env['PLAYWRIGHT_BROWSERS_PATH'] ??= CARPETA_DE_NAVEGADORES;
