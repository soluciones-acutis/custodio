/**
 * La estabilidad de varias corridas de la misma selección (RNF-04, diseño de
 * «Versión 1.0.0», §2): cuántas veces aprobó cada escenario, y cuáles son
 * intermitentes.
 */
import type { ResultadoDeEjecucion } from '../ejecuciones/index.ts';
import { cuentaComoFalla } from './entrada.ts';
import { celda } from './markdown.ts';

export interface EstabilidadDeEscenario {
  readonly historia: string;
  readonly titulo: string;
  readonly escenario: string;
  readonly aprobadas: number;
  readonly fallidas: number;
  readonly incompletas: number;
}

export interface Estabilidad {
  readonly corridas: number;
  /** Las corridas en que ningún escenario contó como falla (§11.5). */
  readonly aprobadas: number;
  readonly escenarios: readonly EstabilidadDeEscenario[];
}

/** Si una corrida aprobó: ningún escenario fallido ni incompleto en una historia crítica. */
export function corridaAprobada(resultado: ResultadoDeEjecucion): boolean {
  return resultado.historias.every((h) =>
    h.escenarios.every((e) => !cuentaComoFalla(e, h.criticidad)),
  );
}

/** Aprobó en unas corridas y falló en otras: lo que RNF-04 no permite. */
export function esIntermitente(escenario: EstabilidadDeEscenario): boolean {
  return escenario.aprobadas > 0 && escenario.fallidas > 0;
}

export function estabilidad(resultados: readonly ResultadoDeEjecucion[]): Estabilidad {
  const escenarios = new Map<
    string,
    {
      historia: string;
      titulo: string;
      escenario: string;
      aprobadas: number;
      fallidas: number;
      incompletas: number;
    }
  >();
  for (const resultado of resultados) {
    for (const h of resultado.historias) {
      for (const e of h.escenarios) {
        const clave = `${h.id}\u0000${e.nombre}`;
        const fila = escenarios.get(clave) ?? {
          historia: h.id,
          titulo: h.titulo,
          escenario: e.nombre,
          aprobadas: 0,
          fallidas: 0,
          incompletas: 0,
        };
        if (e.estado === 'aprobada') fila.aprobadas++;
        else if (e.estado === 'fallida') fila.fallidas++;
        else fila.incompletas++;
        escenarios.set(clave, fila);
      }
    }
  }
  return {
    corridas: resultados.length,
    aprobadas: resultados.filter(corridaAprobada).length,
    escenarios: [...escenarios.values()],
  };
}

/** La tabla de estabilidad, para el resumen del job en GitHub Actions. */
export function estabilidadMarkdown(datos: Estabilidad): string {
  const intermitentes = datos.escenarios.filter(esIntermitente).length;
  const lineas = [
    `### Estabilidad: ${String(datos.aprobadas)} de ${String(datos.corridas)} corridas aprobadas`,
    '',
    intermitentes === 0
      ? 'Ningún escenario intermitente.'
      : `⚠️ ${String(intermitentes)} ${intermitentes === 1 ? 'escenario intermitente' : 'escenarios intermitentes'}: aprobaron en unas corridas y fallaron en otras.`,
    '',
    '| | Historia | Escenario | Aprobó | Falló | Incompleto |',
    '|---|---|---|---|---|---|',
    ...datos.escenarios.map(
      (e) =>
        `| ${esIntermitente(e) ? '⚠️' : ''} | ${celda(`${e.historia} · ${e.titulo}`)} | ${celda(e.escenario)} | ${String(e.aprobadas)} | ${String(e.fallidas)} | ${String(e.incompletas)} |`,
    ),
    '',
  ];
  return lineas.join('\n');
}
