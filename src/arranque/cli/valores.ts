/**
 * La `FuenteDeValores` de una ejecución, armada en `arranque/` con la
 * declaración del ambiente, las variables de entorno y la `BovedaDeSecretos`
 * (diseño de la semana 4, §3.2, y de «Ejecutar con Playwright», §3).
 *
 * Un nombre declarado en `## Secretos` pasa por la bóveda y queda marcado como
 * secreto, para que se redacte. Uno de `## Variables` sale de la variable de
 * entorno con el mismo nombre. Uno que no está declarado no se resuelve.
 *
 * Si el nombre exacto no está, se busca en mayúsculas: GitHub guarda los
 * secretos así (`CLAVE_SECRETARIA`), y el ambiente declara `CLAVE_secretaria`
 * (diseño de «Informes y CI», §3).
 */
import type { BovedaDeSecretos } from '../../ambientes/index.ts';
import type { FuenteDeValores } from '../../ejecuciones/index.ts';
import { declarado, type DeclaracionDeAmbiente } from '../../lenguaje/index.ts';

export function fuenteDeValores(
  ambiente: DeclaracionDeAmbiente,
  entorno: Readonly<Record<string, string | undefined>>,
  boveda: BovedaDeSecretos,
): FuenteDeValores {
  return {
    resolver: async (nombre) => {
      if (declarado(nombre, ambiente.secretos)) {
        const valor =
          (await boveda.resolver(nombre)) ?? (await boveda.resolver(nombre.toUpperCase()));
        return valor === null ? null : { valor, secreto: true };
      }
      if (declarado(nombre, ambiente.variables)) {
        const valor = [entorno[nombre], entorno[nombre.toUpperCase()]].find(
          (v) => v !== undefined && v !== '',
        );
        return valor === undefined ? null : { valor, secreto: false };
      }
      return null;
    },
  };
}
