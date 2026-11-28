/** Guarda las capturas de los fallos y devuelve una referencia estable (ADR-002). */
import type { Evidencia } from './motor-de-navegador.ts';

export interface AlmacenDeEvidencias {
  /** `nombre` es una ruta relativa, como `<ejecución>/<archivo>`. */
  guardar(nombre: string, evidencia: Evidencia): Promise<string>;
}
