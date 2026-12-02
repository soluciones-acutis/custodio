#!/usr/bin/env node
/**
 * Punto de entrada de la CLI `custodio`: arma la E/S real y elige el comando.
 *
 * Node 24 lo ejecuta sin compilar, quitando los tipos (ADR-003). Por eso no hay
 * sintaxis que Node no sepa quitar (`erasableSyntaxOnly` en tsconfig.json).
 */
// Primero: Playwright tiene que encontrar sus navegadores en .navegadores/.
import '../navegadores.ts';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { EvidenciasEnDisco } from '../../ejecuciones/infraestructura/evidencias-en-disco.ts';
import { MotorPlaywright } from '../../ejecuciones/infraestructura/motores/playwright/motor-playwright.ts';
import { MotorSimulado } from '../../ejecuciones/infraestructura/motores/simulado/motor-simulado.ts';
import { GeneradorTotp } from '../../ejecuciones/infraestructura/totp.ts';
import { compilar } from './compilar.ts';
import { ejecutar, type ServiciosDeEjecucion } from './ejecutar.ts';
import { SALIDA, type Consola, type SistemaDeArchivos } from './proyecto.ts';
import { validar } from './validar.ts';

const USO = `Uso: custodio <comando> [opciones]

Comandos:
  validar    Valida historias y vocabularios: la sintaxis y la semántica.
  compilar   Escribe en JSON el plan de ejecución de cada historia.
  ejecutar   Ejecuta las historias en un navegador y muestra el resultado.

Con custodio <comando> --help, la ayuda de cada comando, y con custodio --version, la versión.`;

/** La versión de Custodio, la de package.json (diseño de «Versión 1.0.0», §5). */
function version(): string {
  const paquete = JSON.parse(
    readFileSync(new URL('../../../package.json', import.meta.url), 'utf8'),
  ) as { version: string };
  return paquete.version;
}

const COMANDOS = { validar, compilar } as const;

const sistema: SistemaDeArchivos = {
  tipo(ruta) {
    const estado = statSync(ruta, { throwIfNoEntry: false });
    if (!estado) return null;
    return estado.isDirectory() ? 'carpeta' : 'archivo';
  },
  listar: (carpeta) => readdirSync(carpeta),
  leer: (ruta) => readFileSync(ruta, 'utf8'),
};

const consola: Consola = {
  escribir: (texto) => process.stdout.write(texto),
  error: (texto) => process.stderr.write(`${texto}\n`),
  colores: process.stdout.isTTY && process.env['NO_COLOR'] === undefined,
};

const reloj = {
  ahora: () => Date.now(),
  esperar: (ms: number) => new Promise<void>((resolver) => setTimeout(resolver, ms)),
};

/** Los servicios reales de `custodio ejecutar`: la única parte que conoce los adaptadores (regla 5). */
const servicios: ServiciosDeEjecucion = {
  entorno: process.env,
  reloj,
  ids: { generar: () => randomUUID() },
  codigos: new GeneradorTotp(),
  motor: (eleccion) => {
    if (eleccion.tipo === 'simulado') {
      return { motor: new MotorSimulado(eleccion.sitio, reloj), cerrar: () => Promise.resolve() };
    }
    const motor = new MotorPlaywright({ conVentana: eleccion.conVentana });
    return { motor, cerrar: () => motor.cerrar() };
  },
  evidencias: (carpeta) => new EvidenciasEnDisco(carpeta),
  disco: {
    escribir: (ruta, texto) => {
      mkdirSync(dirname(ruta), { recursive: true });
      writeFileSync(ruta, texto);
    },
    leerBytes: (ruta) => (existsSync(ruta) ? readFileSync(ruta) : null),
  },
};

const [comando, ...argumentos] = process.argv.slice(2);
if (comando === 'ejecutar') {
  process.exitCode = await ejecutar(argumentos, sistema, consola, servicios);
} else if (comando === 'validar' || comando === 'compilar') {
  process.exitCode = COMANDOS[comando](argumentos, sistema, consola);
} else if (comando === '--version' || comando === '-v') {
  consola.escribir(`custodio ${version()}\n`);
} else if (comando === 'ayuda' || comando === '--help' || comando === '-h') {
  consola.escribir(`${USO}\n`);
} else {
  consola.error(comando === undefined ? USO : `Comando desconocido: «${comando}».\n\n${USO}`);
  process.exitCode = SALIDA.usoInvalido;
}
