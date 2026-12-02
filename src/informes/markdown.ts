/**
 * El resumen en Markdown, para la página de la ejecución en GitHub Actions
 * (`$GITHUB_STEP_SUMMARY`): lo que se ve sin descargar nada (diseño de
 * «Informes y CI», §2).
 */
import { cuentaComoFalla, primerFallo, ubicacion, type EntradaDelInforme } from './entrada.ts';

const ICONOS = { aprobada: '✅', fallida: '❌', incompleto: '⏸️' } as const;

export function informeMarkdown(entrada: EntradaDelInforme): string {
  const filas = entrada.resultado.historias.flatMap((h) => h.escenarios.map((e) => ({ h, e })));
  const aprobados = filas.filter(({ e }) => e.estado === 'aprobada').length;
  const fallas = filas.filter(({ h, e }) => cuentaComoFalla(e, h.criticidad));
  const lineas = [
    `## Custodio: ${String(aprobados)} de ${String(filas.length)} escenarios aprobados`,
    '',
    '| | Historia | Escenario | Limpieza |',
    '|---|---|---|---|',
    ...filas.map(
      ({ h, e }) =>
        `| ${ICONOS[e.estado]} | ${celda(`${h.id} · ${h.titulo}`)} | ${celda(e.nombre)} | ${e.limpieza} |`,
    ),
  ];
  if (fallas.length > 0) {
    lineas.push('', '### Fallas', '');
    for (const { h, e } of fallas) {
      const paso = primerFallo(e.pasos);
      const detalle = paso
        ? `\`${ubicacion(paso)}\`: ${paso.mensaje ?? ''}`
        : (e.mensaje ?? `incompleto: la frase «${e.motivo ?? '?'}» no tiene pasos.`);
      lineas.push(`- **${celda(h.id)} · ${celda(e.nombre)}**: ${celda(detalle)}`);
    }
  }
  lineas.push(
    '',
    `Informe completo, JUnit y capturas en los artefactos de la ejecución. ${entrada.fecha}`,
    '',
  );
  return lineas.join('\n');
}

/** Un texto que no rompe la tabla ni se lee como Markdown. */
export function celda(texto: string): string {
  return texto.replace(/\s+/g, ' ').replaceAll('|', '\\|').replaceAll('<', '&lt;');
}
