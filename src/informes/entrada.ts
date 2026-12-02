/**
 * Lo que recibe cada informe (diseño de «Informes y CI», §1): el resultado de
 * la ejecución, ya redactado, más lo que el resultado no trae. Lo arma
 * `arranque/`, que es quien tiene el AST, el disco y el reloj.
 *
 * `informes` no importa `lenguaje`: la narrativa es un tipo propio de tres
 * campos (ADR-002, duplicar un tipo chico antes que acoplar módulos).
 */
import type {
  ResultadoDeEjecucion,
  ResultadoDeEscenario,
  ResultadoDePaso,
} from '../ejecuciones/index.ts';

/** La versión del formato de los informes JSON. */
export const VERSION_INFORME = '0.1.0';

export interface Narrativa {
  readonly como: string;
  readonly quiero: string;
  readonly para: string;
}

/** Una captura leída del disco, en base64 para incrustarla. */
export interface Captura {
  readonly tipo: 'imagen' | 'texto';
  readonly base64: string;
}

export interface EntradaDelInforme {
  readonly resultado: ResultadoDeEjecucion;
  /** Por id de historia. */
  readonly narrativas: Readonly<Record<string, Narrativa>>;
  /** Por la referencia que guarda cada paso en `evidencia`. */
  readonly capturas: ReadonlyMap<string, Captura>;
  /** Cuándo terminó la ejecución, en ISO 8601. */
  readonly fecha: string;
}

/** Si el escenario cuenta como falla: fallido, o incompleto en una historia crítica (§11.5). */
export function cuentaComoFalla(
  escenario: ResultadoDeEscenario,
  criticidad: 'alta' | 'media' | 'baja',
): boolean {
  return (
    escenario.estado === 'fallida' || (escenario.estado === 'incompleto' && criticidad === 'alta')
  );
}

/** El primer paso que falló, en el escenario o en su limpieza. */
export function primerFallo(pasos: readonly ResultadoDePaso[]): ResultadoDePaso | undefined {
  return pasos.find((p) => p.estado === 'fallido');
}

/** Dónde está un paso: `archivo:línea`, y la frase de la que salió. */
export function ubicacion(paso: ResultadoDePaso): string {
  const { archivo, linea, via } = paso.origen;
  const frase = via[0] ? `, dentro de «${via[0].frase}»` : '';
  return `${archivo}:${String(linea)}${frase}`;
}

/** La duración de un escenario, con su limpieza, en milisegundos. */
export function duracion(escenario: ResultadoDeEscenario): number {
  return [...escenario.pasos, ...escenario.pasosDeLimpieza].reduce((t, p) => t + p.duracion, 0);
}
