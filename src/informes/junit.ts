/**
 * El informe JUnit XML, para CI (SRV-13): un `testsuite` por historia y un
 * `testcase` por escenario (diseño de «Informes y CI», §2).
 */
import type { ResultadoDeEscenario, ResultadoDeHistoria } from '../ejecuciones/index.ts';
import {
  cuentaComoFalla,
  duracion,
  primerFallo,
  ubicacion,
  type EntradaDelInforme,
} from './entrada.ts';

export function informeJunit(entrada: EntradaDelInforme): string {
  const historias = entrada.resultado.historias;
  const escenarios = historias.flatMap((h) => h.escenarios.map((e) => ({ h, e })));
  const fallas = escenarios.filter(({ h, e }) => cuentaComoFalla(e, h.criticidad)).length;
  const omitidos = escenarios.filter(
    ({ h, e }) => e.estado === 'incompleto' && !cuentaComoFalla(e, h.criticidad),
  ).length;
  const tiempo = segundos(escenarios.reduce((t, { e }) => t + duracion(e), 0));
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<testsuites name="custodio" tests="${String(escenarios.length)}" failures="${String(fallas)}" skipped="${String(omitidos)}" time="${tiempo}" timestamp="${xml(entrada.fecha)}">`,
    ...historias.map((h) => suite(h)),
    '</testsuites>',
    '',
  ].join('\n');
}

function suite(historia: ResultadoDeHistoria): string {
  const fallas = historia.escenarios.filter((e) => cuentaComoFalla(e, historia.criticidad)).length;
  const omitidos = historia.escenarios.filter(
    (e) => e.estado === 'incompleto' && !cuentaComoFalla(e, historia.criticidad),
  ).length;
  const tiempo = segundos(historia.escenarios.reduce((t, e) => t + duracion(e), 0));
  return [
    `  <testsuite name="${xml(`${historia.id} · ${historia.titulo}`)}" tests="${String(historia.escenarios.length)}" failures="${String(fallas)}" skipped="${String(omitidos)}" time="${tiempo}">`,
    ...historia.escenarios.map((e) => caso(historia, e)),
    '  </testsuite>',
  ].join('\n');
}

function caso(historia: ResultadoDeHistoria, escenario: ResultadoDeEscenario): string {
  const atributos = `classname="${xml(historia.id)}" name="${xml(escenario.nombre)}" file="${xml(historia.archivo)}" line="${String(escenario.linea)}" time="${segundos(duracion(escenario))}"`;
  const lineas = [`    <testcase ${atributos}>`];
  lineas.push(
    '      <properties>',
    `        <property name="criticidad" value="${historia.criticidad}"/>`,
    `        <property name="limpieza" value="${escenario.limpieza}"/>`,
    '      </properties>',
  );
  const fallo = primerFallo(escenario.pasos);
  if (escenario.estado === 'fallida') {
    const mensaje = fallo?.mensaje ?? escenario.mensaje ?? 'El escenario falló.';
    const detalle = fallo ? `${ubicacion(fallo)}\n${mensaje}` : mensaje;
    lineas.push(
      `      <failure type="fallida" message="${xml(mensaje)}">${xml(detalle)}</failure>`,
    );
  } else if (escenario.estado === 'incompleto') {
    const motivo = `Incompleto: la frase «${escenario.motivo ?? '?'}» no tiene pasos.`;
    lineas.push(
      cuentaComoFalla(escenario, historia.criticidad)
        ? `      <failure type="incompleto" message="${xml(`${motivo} La historia es crítica.`)}"/>`
        : `      <skipped message="${xml(motivo)}"/>`,
    );
  }
  const pasos = [
    ...escenario.pasos.map((p) => `${p.estado.padEnd(8)} ${ubicacion(p)}  ${p.accion}`),
    ...escenario.pasosDeLimpieza.map(
      (p) => `limpieza ${p.estado.padEnd(8)} ${ubicacion(p)}  ${p.accion}`,
    ),
  ];
  if (pasos.length > 0) lineas.push(`      <system-out>${xml(pasos.join('\n'))}</system-out>`);
  lineas.push('    </testcase>');
  return lineas.join('\n');
}

function segundos(ms: number): string {
  return (ms / 1000).toFixed(3);
}

/** Escapa un texto para XML y quita los caracteres de control que XML no admite. */
function xml(texto: string): string {
  // Los caracteres de control no caben en XML, salvo el tabulador y los saltos de línea.
  let limpio = '';
  for (const c of texto) {
    const codigo = c.codePointAt(0) ?? 0;
    if (codigo >= 0x20 || codigo === 0x09 || codigo === 0x0a || codigo === 0x0d) limpio += c;
  }
  return limpio
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}
