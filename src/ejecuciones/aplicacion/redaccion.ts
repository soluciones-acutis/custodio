/**
 * Los decoradores de redacción (diseño de la semana 4, §3.4, y del núcleo de
 * ejecución, §5): envuelven cada puerto por donde sale algo del núcleo, así
 * cubren también los mensajes de error del motor.
 */
import type { Redactor } from '../dominio/redactor.ts';
import type { Evidencia } from './puertos/motor-de-navegador.ts';
import type { AlmacenDeEvidencias } from './puertos/almacen-de-evidencias.ts';
import type { ObservadorDeAvance } from './puertos/observador-de-avance.ts';

export function observadorRedactado(
  observador: ObservadorDeAvance,
  redactor: Redactor,
): ObservadorDeAvance {
  return {
    pasoTerminado: (evento) => {
      observador.pasoTerminado(redactor.redactarTodo(evento));
    },
    escenarioTerminado: (evento) => {
      observador.escenarioTerminado(redactor.redactarTodo(evento));
    },
  };
}

/**
 * Redacta el nombre de cada evidencia y el contenido de las de texto. Una
 * imagen no se puede redactar (diseño del núcleo de ejecución, §5).
 */
export function almacenRedactado(
  almacen: AlmacenDeEvidencias,
  redactor: Redactor,
): AlmacenDeEvidencias {
  return {
    guardar: (nombre, evidencia) =>
      almacen.guardar(redactor.redactar(nombre), redactarEvidencia(evidencia, redactor)),
  };
}

function redactarEvidencia(evidencia: Evidencia, redactor: Redactor): Evidencia {
  if (evidencia.tipo === 'imagen') return evidencia;
  const texto = new TextDecoder().decode(evidencia.bytes);
  return { tipo: 'texto', bytes: new TextEncoder().encode(redactor.redactar(texto)) };
}
