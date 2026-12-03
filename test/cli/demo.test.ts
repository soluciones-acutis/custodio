/**
 * La demo de `ejemplos/demo/` (diseño de «Versión 1.0.0», §3): `npm run demo`
 * con el motor simulado, como la correría un evaluador, en cada PR.
 */
import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import type { ResultadoDeEjecucion } from '../../src/ejecuciones/index.ts';

describe('npm run demo', () => {
  it('aprueba con el motor simulado y no muestra las claves de mentira', () => {
    const proceso = spawnSync(
      process.execPath,
      ['src/arranque/demo.ts', '--motor', 'simulado', '--json'],
      { encoding: 'utf8' },
    );
    expect(proceso.stderr).toBe('');
    expect(proceso.status).toBe(0);
    const resultado = JSON.parse(proceso.stdout) as ResultadoDeEjecucion;
    const estados = resultado.historias.flatMap((h) => h.escenarios.map((e) => e.estado));
    expect(estados).toEqual(['aprobada', 'aprobada']);
    expect(proceso.stdout).not.toContain('clave-de-demo');
    expect(proceso.stdout).not.toContain('JBSWY3DPEHPK3PXP');
  }, 20_000); // El TOTP espera la ventana siguiente si a la actual le quedan menos de 5 s (§11.4).
});
