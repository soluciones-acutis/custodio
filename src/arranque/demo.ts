/**
 * `npm run demo`: ejecuta la historia de `ejemplos/demo/` sin credenciales ni
 * ambiente de Acutis (diseño de «Versión 1.0.0», §3).
 *
 * Con Playwright abre las páginas HTML de `ejemplos/demo/sitio/` como `file://`.
 * Con `--motor simulado`, las mismas páginas de `sitio.json`, sin navegador.
 * Define los valores del ambiente `demo` (credenciales de mentira) y llama a
 * `custodio ejecutar` con ellos; los informes quedan en `ejemplos/demo/informes/`.
 */
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const demo = fileURLToPath(new URL('../../ejemplos/demo/', import.meta.url));
const cli = fileURLToPath(new URL('cli/custodio.ts', import.meta.url));

const argumentos = process.argv.slice(2);
const simulado = argumentos.some(
  (a, i) => a === '--motor=simulado' || (a === '--motor' && argumentos[i + 1] === 'simulado'),
);
const sitio = simulado ? 'https://demo.test' : pathToFileURL(join(demo, 'sitio')).href;
const extra = simulado && !argumentos.includes('--sitio') ? ['--sitio', 'sitio.json'] : [];

const { status } = spawnSync(
  process.execPath,
  [cli, 'ejecutar', 'historias', '--informes', 'informes', ...extra, ...argumentos],
  {
    cwd: demo,
    stdio: 'inherit',
    env: {
      ...process.env,
      SITIO: sitio,
      USUARIO_secretaria: 'secretaria@demo.test',
      CLAVE_secretaria: 'clave-de-demo',
      USUARIO_parroco: 'parroco@demo.test',
      CLAVE_parroco: 'otra-clave-de-demo',
      // Semillas en base32, como las muestran las apps de autenticación. Una por cuenta:
      // un código no se usa dos veces en la misma ejecución (§11.4), y con una sola
      // cuenta el segundo escenario esperaría la ventana siguiente, hasta 30 s.
      TOTP_secretaria: 'JBSWY3DPEHPK3PXP',
      TOTP_parroco: 'KRSXG5CTMVRXEZLU',
    },
  },
);
if (!argumentos.includes('--help') && !argumentos.includes('--json')) {
  process.stdout.write(`\nInforme: ${join(demo, 'informes', 'informe.html')}\n`);
}
process.exitCode = status ?? 3;
