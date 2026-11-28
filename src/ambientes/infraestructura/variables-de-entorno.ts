/**
 * El adaptador de `BovedaDeSecretos` con variables de entorno: el secreto
 * `CLAVE_secretaria` sale de la variable `CLAVE_secretaria`. Es lo que ofrece
 * GitHub Actions con sus secretos (diseño de la semana 4, §3.2).
 */
import type { BovedaDeSecretos } from '../aplicacion/puertos/boveda-de-secretos.ts';

export class SecretosEnVariablesDeEntorno implements BovedaDeSecretos {
  readonly #entorno: Readonly<Record<string, string | undefined>>;

  constructor(entorno: Readonly<Record<string, string | undefined>>) {
    this.#entorno = entorno;
  }

  resolver(nombre: string): Promise<string | null> {
    const valor = this.#entorno[nombre];
    return Promise.resolve(valor === undefined || valor === '' ? null : valor);
  }
}
