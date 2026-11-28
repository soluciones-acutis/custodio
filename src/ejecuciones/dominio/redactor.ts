/**
 * La redacción de secretos (RNF-01, diseño de la semana 4, §3.4): reemplaza
 * cada valor secreto por `••••` en todo lo que sale del núcleo.
 *
 * Se arma con los secretos de la ejecución y crece con cada código TOTP que se
 * genera. Reemplaza primero los valores más largos, para que un secreto que
 * contiene a otro no quede a medias.
 */

export const OCULTO = '••••';

export class Redactor {
  readonly #valores = new Set<string>();

  agregar(valor: string): void {
    if (valor !== '') this.#valores.add(valor);
  }

  redactar(texto: string): string {
    const ordenados = [...this.#valores].sort((a, b) => b.length - a.length);
    return ordenados.reduce((t, valor) => t.split(valor).join(OCULTO), texto);
  }

  /** Redacta cada texto de un valor JSON: objetos, listas y cadenas, a cualquier profundidad. */
  redactarTodo<T>(valor: T): T {
    return this.#recorrer(valor) as T;
  }

  #recorrer(valor: unknown): unknown {
    if (typeof valor === 'string') return this.redactar(valor);
    if (Array.isArray(valor)) return valor.map((v) => this.#recorrer(v));
    if (valor !== null && typeof valor === 'object' && !(valor instanceof Uint8Array)) {
      return Object.fromEntries(Object.entries(valor).map(([k, v]) => [k, this.#recorrer(v)]));
    }
    return valor;
  }
}
