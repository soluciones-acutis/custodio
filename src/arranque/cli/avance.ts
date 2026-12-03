/**
 * La salida legible de `custodio ejecutar`: cada paso a medida que termina, y
 * un resumen al final (diseño de «Ejecutar con Playwright», §3). Todo lo que
 * llega aquí ya pasó por el `Redactor`.
 */
import type {
  EventoDeEscenario,
  EventoDePaso,
  ObservadorDeAvance,
  ResultadoDeEjecucion,
  ResultadoDePaso,
} from '../../ejecuciones/index.ts';
import { corridaAprobada, esIntermitente, type Estabilidad } from '../../informes/index.ts';
import type { Consola } from './proyecto.ts';

const MARCAS = { aprobado: '✓', fallido: '✗', omitido: '–' } as const;

/** Imprime el avance en la consola: un encabezado por escenario y una línea por paso. */
export function avanceEnConsola(consola: Consola): ObservadorDeAvance {
  let actual: string | null = null;
  let enLimpieza = false;
  const encabezado = (historia: string, escenario: string): void => {
    const clave = `${historia}\u0000${escenario}`;
    if (clave === actual) return;
    actual = clave;
    enLimpieza = false;
    consola.escribir(`\n${historia} · ${escenario}\n`);
  };
  return {
    pasoTerminado: (evento: EventoDePaso) => {
      encabezado(evento.historia, evento.escenario);
      if (evento.limpieza && !enLimpieza) {
        enLimpieza = true;
        consola.escribir('  Limpieza\n');
      }
      consola.escribir(lineaDePaso(evento.paso, evento.limpieza ? '    ' : '  '));
    },
    escenarioTerminado: ({ historia, escenario }: EventoDeEscenario) => {
      encabezado(historia, escenario.nombre);
      if (escenario.mensaje) consola.escribir(`  ${escenario.mensaje}\n`);
      if (escenario.motivo && escenario.estado === 'incompleto') {
        consola.escribir(`  No se ejecutó: la frase «${escenario.motivo}» no tiene pasos.\n`);
      }
      consola.escribir(`  → ${escenario.estado} · limpieza: ${escenario.limpieza}\n`);
      actual = null;
    },
  };
}

function lineaDePaso(paso: ResultadoDePaso, sangria: string): string {
  const { archivo, linea, via } = paso.origen;
  const frase = via[0] ? `, dentro de «${via[0].frase}»` : '';
  const tiempo = paso.estado === 'omitido' ? 'omitido' : `${String(paso.duracion)} ms`;
  let texto = `${sangria}${MARCAS[paso.estado]} ${archivo}:${String(linea)}${frase}  ${paso.accion}  (${tiempo})\n`;
  if (paso.mensaje) texto += `${sangria}    ${paso.mensaje}\n`;
  if (paso.evidencia) texto += `${sangria}    Captura: ${paso.evidencia}\n`;
  return texto;
}

/** El resumen: cuántos escenarios terminaron en cada estado y las limpiezas que no quedaron limpias. */
export function resumen(resultado: ResultadoDeEjecucion): string {
  const escenarios = resultado.historias.flatMap((h) =>
    h.escenarios.map((e) => ({ historia: h.id, ...e })),
  );
  const contar = (estado: string): number => escenarios.filter((e) => e.estado === estado).length;
  const partes = [
    `${String(contar('aprobada'))} aprobados`,
    `${String(contar('fallida'))} fallidos`,
    `${String(contar('incompleto'))} incompletos`,
  ];
  let texto = `\n${String(escenarios.length)} escenarios: ${partes.join(', ')}.\n`;
  const sucias = escenarios.filter((e) => e.limpieza === 'limpieza_fallida');
  if (sucias.length > 0) {
    texto += `Advertencia: la limpieza falló en ${sucias.map((e) => `${e.historia} · ${e.nombre}`).join('; ')}.\n`;
  }
  const pendientes = escenarios.filter((e) => e.limpieza === 'limpieza_pendiente').length;
  if (pendientes > 0) {
    texto += `${String(pendientes)} escenarios quedaron con la limpieza pendiente (CUS-W005).\n`;
  }
  return texto;
}

/**
 * Falla si algún escenario falló o si una historia de criticidad alta tiene un
 * escenario incompleto (§11.5). La limpieza no cambia el código (DSL-10).
 */
export function aprobo(resultado: ResultadoDeEjecucion): boolean {
  return corridaAprobada(resultado);
}

/** Una línea por corrida, cuando se repite la ejecución (`--repeticiones`). */
export function lineaDeCorrida(
  numero: number,
  total: number,
  resultado: ResultadoDeEjecucion,
  milisegundos: number,
): string {
  const escenarios = resultado.historias.flatMap((h) => h.escenarios);
  const contar = (estado: string): number => escenarios.filter((e) => e.estado === estado).length;
  const segundos = (milisegundos / 1000).toFixed(1);
  return `Corrida ${String(numero)} de ${String(total)}: ${String(contar('aprobada'))} aprobados, ${String(contar('fallida'))} fallidos, ${String(contar('incompleto'))} incompletos (${segundos} s)${aprobo(resultado) ? '' : ' ✗'}\n`;
}

/** La tabla de estabilidad en la consola (RNF-04). */
export function estabilidadEnConsola(datos: Estabilidad): string {
  let texto = `\nEstabilidad: ${String(datos.aprobadas)} de ${String(datos.corridas)} corridas aprobadas.\n`;
  for (const e of datos.escenarios) {
    const marca = esIntermitente(e) ? '  ⚠ intermitente' : '';
    texto += `  ${e.historia} · ${e.escenario}: aprobó ${String(e.aprobadas)}, falló ${String(e.fallidas)}, incompleto ${String(e.incompletas)}${marca}\n`;
  }
  return texto;
}
