/**
 * El motor Playwright aprueba la misma suite de contrato que el simulado
 * (RNF-02). Las páginas del formato neutral se sirven como HTML con `route`,
 * desde la memoria.
 */
import { chromium, type Browser } from 'playwright';
import { afterAll, beforeAll, vi } from 'vitest';
import { MotorPlaywright } from '../../src/ejecuciones/infraestructura/motores/playwright/motor-playwright.ts';
import { paginasHtml } from './html.ts';
import { probarContratoDeMotor } from './motor-de-navegador.ts';

// Un navegador real tarda más que el simulado, y algunas pruebas esperan el plazo entero.
vi.setConfig({ testTimeout: 20_000, hookTimeout: 60_000 });

let navegador: Browser;
beforeAll(async () => {
  navegador = await chromium.launch();
});
afterAll(async () => {
  await navegador.close();
});

probarContratoDeMotor('Playwright', (sitio) => {
  const paginas = paginasHtml(sitio);
  return new MotorPlaywright({
    navegador,
    prepararContexto: async (contexto) => {
      await contexto.route('https://prueba.test/**', async (ruta) => {
        const cuerpo = paginas.get(ruta.request().url());
        await (cuerpo === undefined
          ? ruta.fulfill({ status: 404, body: 'No existe' })
          : ruta.fulfill({ contentType: 'text/html; charset=utf-8', body: cuerpo }));
      });
    },
  });
});
