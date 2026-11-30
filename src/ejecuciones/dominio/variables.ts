/**
 * Las variables `${…}` del plan (especificación §9). El plan las trae sin
 * resolver; el núcleo las sustituye justo antes de cada instrucción.
 */

const VARIABLE = /\$\{([A-Za-z0-9_]+)\}/g;

/** El nombre que genera el ejecutor; no se declara (§9.3). */
export const PREFIJO = 'PREFIJO';

/** Los nombres de las variables de un texto, en orden y sin repetir. */
export function variablesDe(texto: string): string[] {
  return [...new Set(Array.from(texto.matchAll(VARIABLE), (m) => m[1] ?? ''))];
}

/**
 * Sustituye cada `${…}` con su valor. Nunca deja un `${…}` sin resolver
 * (§9.1): si falta un valor, lanza un error que dice cuál.
 */
export function sustituir(texto: string, valor: (nombre: string) => string | undefined): string {
  return texto.replace(VARIABLE, (_, nombre: string) => {
    const resuelto = valor(nombre);
    if (resuelto === undefined) throw new Error(`La variable \${${nombre}} no tiene valor.`);
    return resuelto;
  });
}
