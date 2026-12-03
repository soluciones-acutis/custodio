/**
 * API pública del módulo `informes`: el resultado de una ejecución convertido
 * en JSON, JUnit XML, HTML y un resumen en Markdown (SRV-07, diseño de
 * «Informes y CI»).
 *
 * Son funciones puras, `entrada → texto`, sin E/S: quien las usa decide qué
 * hacer con el texto. Los demás módulos solo importan desde este archivo (regla 4).
 */
import { VERSION_INFORME, type EntradaDelInforme } from './entrada.ts';

export { informeHtml } from './html.ts';
export { informeJunit } from './junit.ts';
export { informeMarkdown } from './markdown.ts';
export {
  corridaAprobada,
  esIntermitente,
  estabilidad,
  estabilidadMarkdown,
  type Estabilidad,
  type EstabilidadDeEscenario,
} from './estabilidad.ts';
export {
  VERSION_INFORME,
  type Captura,
  type EntradaDelInforme,
  type Narrativa,
} from './entrada.ts';

/** El resultado tal cual, con la versión del formato y la fecha. */
export function informeJson(entrada: EntradaDelInforme): string {
  return `${JSON.stringify(
    { informe: VERSION_INFORME, fecha: entrada.fecha, resultado: entrada.resultado },
    null,
    2,
  )}\n`;
}
