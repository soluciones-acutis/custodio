/**
 * El adaptador de `AlmacenDeEvidencias` en disco: cada evidencia queda en
 * `<carpeta>/<ejecución>/<archivo>` y su referencia es esa ruta.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join, normalize, relative } from 'node:path';
import type { AlmacenDeEvidencias } from '../aplicacion/puertos/almacen-de-evidencias.ts';
import type { Evidencia } from '../aplicacion/puertos/motor-de-navegador.ts';

export class EvidenciasEnDisco implements AlmacenDeEvidencias {
  readonly #carpeta: string;

  constructor(carpeta: string) {
    this.#carpeta = carpeta;
  }

  async guardar(nombre: string, evidencia: Evidencia): Promise<string> {
    const ruta = normalize(join(this.#carpeta, nombre));
    if (relative(this.#carpeta, ruta).startsWith('..')) {
      throw new Error(`La evidencia «${nombre}» queda fuera de ${this.#carpeta}.`);
    }
    await mkdir(dirname(ruta), { recursive: true });
    await writeFile(ruta, evidencia.bytes);
    return ruta.replaceAll('\\', '/');
  }
}
