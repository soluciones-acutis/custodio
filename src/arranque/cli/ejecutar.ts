/**
 * `custodio ejecutar`: valida, compila y ejecuta las historias seleccionadas
 * (diseño de «Ejecutar con Playwright», §3).
 *
 * Recibe los servicios como parámetro, igual que la E/S de los otros comandos:
 * `custodio.ts` arma los reales, y las pruebas, el motor simulado.
 */
import type { GeneradorDeIds, Reloj } from '../../compartido/index.ts';
import {
  EjecutarPlan,
  PLAZO_POR_DEFECTO,
  ValoresFaltantes,
  type AlmacenDeEvidencias,
  type GeneradorDeCodigos,
  type MotorDeNavegador,
  type ObservadorDeAvance,
} from '../../ejecuciones/index.ts';
import type { SitioSimulado } from '../../ejecuciones/infraestructura/motores/simulado/pagina.ts';
import { SecretosEnVariablesDeEntorno } from '../../ambientes/infraestructura/variables-de-entorno.ts';
import {
  aprobo,
  avanceEnConsola,
  estabilidadEnConsola,
  lineaDeCorrida,
  resumen,
} from './avance.ts';
import { prepararPlanes, SELECCION } from './compilar.ts';
import {
  AYUDA_DEL_PROYECTO,
  correrAsincrono,
  OPCIONES_DEL_PROYECTO,
  SALIDA,
  UsoInvalido,
  type Consola,
  type SistemaDeArchivos,
} from './proyecto.ts';
import { fuenteDeValores } from './valores.ts';
import {
  informeHtml,
  informeJson,
  informeJunit,
  informeMarkdown,
  estabilidad,
  estabilidadMarkdown,
  type Estabilidad,
  type Captura,
  type EntradaDelInforme,
} from '../../informes/index.ts';
import type { ResultadoDeEjecucion } from '../../ejecuciones/index.ts';

/** Un tope para que un error de tipeo no deje el ambiente de pruebas ocupado por horas. */
export const MAXIMO_DE_REPETICIONES = 100;

export const USO_DE_EJECUTAR = `Uso: custodio ejecutar [rutas...] [selección] [--plazo <segundos>] [--evidencias <carpeta>]
                        [--motor playwright|simulado] [--sitio <archivo.json>] [--con-ventana] [--json]
                        [--informes <carpeta>] [--repeticiones <n>]

Valida las historias, las compila y las ejecuta. Si hay errores, no ejecuta nada.
${AYUDA_DEL_PROYECTO}

Necesita un ambiente: los valores de sus variables y secretos salen de las variables
de entorno con el mismo nombre (PARROQUIA, CLAVE_secretaria…).

Selección: igual que en custodio compilar (--id, --etiqueta, --producto, --criticidad).

  --plazo <segundos>         Cuánto espera cada paso a su objetivo. Por defecto, ${String(PLAZO_POR_DEFECTO / 1000)}.
  --evidencias <carpeta>     Dónde guardar las capturas de los fallos. Por defecto, evidencias.
  --motor <motor>            playwright (por defecto) o simulado.
  --sitio <archivo.json>     Las páginas del motor simulado, en su formato neutral.
  --con-ventana              Muestra el navegador mientras ejecuta.
  --json                     El resultado completo en JSON, sin el avance.
  --informes <carpeta>       Escribe ahí resultado.json, junit.xml, informe.html y resumen.md.
  --repeticiones <n>         Ejecuta la selección n veces seguidas (de 1 a ${String(MAXIMO_DE_REPETICIONES)}) y muestra
                             cuántas veces aprobó cada escenario. Los informes son de la primera
                             corrida que no aprobó o, si todas aprobaron, de la última.

Sale con 0 si todo aprobó (en todas las corridas), 1 si algún escenario falló o una historia crítica quedó
incompleta, 2 si el uso es inválido o faltan valores, y 3 si falla algo interno.`;

export type EleccionDeMotor =
  | { readonly tipo: 'playwright'; readonly conVentana: boolean }
  | { readonly tipo: 'simulado'; readonly sitio: SitioSimulado };

export interface MotorAbierto {
  readonly motor: MotorDeNavegador;
  cerrar(): Promise<void>;
}

/** Lo que `ejecutar` necesita del mundo; `custodio.ts` arma lo real. */
export interface ServiciosDeEjecucion {
  readonly entorno: Readonly<Record<string, string | undefined>>;
  readonly reloj: Reloj;
  readonly ids: GeneradorDeIds;
  readonly codigos: GeneradorDeCodigos;
  motor(eleccion: EleccionDeMotor): MotorAbierto;
  evidencias(carpeta: string): AlmacenDeEvidencias;
  /** Para los informes: escribir un texto y leer una captura (`null` si no existe). */
  readonly disco: {
    escribir(ruta: string, texto: string): void;
    leerBytes(ruta: string): Uint8Array | null;
  };
}

const OPCIONES = {
  ...OPCIONES_DEL_PROYECTO,
  ...SELECCION,
  plazo: { type: 'string' },
  evidencias: { type: 'string', default: 'evidencias' },
  motor: { type: 'string', default: 'playwright' },
  sitio: { type: 'string' },
  'con-ventana': { type: 'boolean', default: false },
  json: { type: 'boolean', default: false },
  informes: { type: 'string' },
  repeticiones: { type: 'string' },
} as const;

const SILENCIO: ObservadorDeAvance = {
  pasoTerminado: () => undefined,
  escenarioTerminado: () => undefined,
};

export function ejecutar(
  argumentos: readonly string[],
  sistema: SistemaDeArchivos,
  consola: Consola,
  servicios: ServiciosDeEjecucion,
): Promise<number> {
  return correrAsincrono(
    argumentos,
    OPCIONES,
    USO_DE_EJECUTAR,
    consola,
    async ({ values, positionals }) => {
      const plazo = leerPlazo(values.plazo);
      const repeticiones = leerRepeticiones(values.repeticiones);
      const eleccion = elegirMotor(values.motor, values.sitio, values['con-ventana'], sistema);
      const preparados = prepararPlanes(positionals, values, sistema, consola);
      if (typeof preparados === 'number') return preparados;
      if (!preparados.ambiente) {
        throw new UsoInvalido(
          'custodio ejecutar necesita un ambiente, para saber qué valores son secretos: ' +
            'agrega uno en ./ambientes o indícalo con --ambiente.',
        );
      }
      if (preparados.planes.length === 0) {
        consola.error('Ninguna historia cumple la selección: no hay nada que ejecutar.');
        return SALIDA.sinErrores;
      }

      const valores = fuenteDeValores(
        preparados.ambiente,
        servicios.entorno,
        new SecretosEnVariablesDeEntorno(servicios.entorno),
      );
      const abierto = servicios.motor(eleccion);
      const varias = repeticiones > 1;
      const caso = new EjecutarPlan({
        motor: abierto.motor,
        valores,
        evidencias: servicios.evidencias(values.evidencias),
        codigos: servicios.codigos,
        observador: values.json || varias ? SILENCIO : avanceEnConsola(consola),
        reloj: servicios.reloj,
        ids: servicios.ids,
      });
      try {
        const corridas: ResultadoDeEjecucion[] = [];
        for (let numero = 1; numero <= repeticiones; numero++) {
          const inicio = servicios.reloj.ahora();
          const resultado = await caso.ejecutar(preparados.planes, { plazo });
          corridas.push(resultado);
          if (varias && !values.json) {
            const fin = servicios.reloj.ahora();
            consola.escribir(lineaDeCorrida(numero, repeticiones, resultado, fin - inicio));
          }
        }
        // La que vale la pena mirar: la primera que no aprobó o, si todas aprobaron, la última.
        const elegida = corridas.find((r) => !aprobo(r)) ?? corridas.at(-1);
        if (!elegida) throw new Error('No hubo ninguna corrida.');
        const datos = varias ? estabilidad(corridas) : null;
        if (values.informes !== undefined) {
          escribirInformes(
            values.informes,
            {
              resultado: elegida,
              narrativas: preparados.narrativas,
              capturas: leerCapturas(elegida, servicios.disco),
              fecha: new Date(servicios.reloj.ahora()).toISOString(),
            },
            datos,
            servicios.disco,
          );
        }
        if (values.json) {
          const salida = varias ? { corridas } : elegida;
          consola.escribir(`${JSON.stringify(salida, null, 2)}\n`);
        } else {
          consola.escribir(datos ? estabilidadEnConsola(datos) : resumen(elegida));
        }
        return corridas.every(aprobo) ? SALIDA.sinErrores : SALIDA.conErrores;
      } catch (error) {
        if (error instanceof ValoresFaltantes) {
          consola.error(error.message);
          return SALIDA.usoInvalido;
        }
        throw error;
      } finally {
        await abierto.cerrar();
      }
    },
  );
}

function leerPlazo(texto: string | undefined): number {
  if (texto === undefined) return PLAZO_POR_DEFECTO;
  const segundos = Number(texto);
  if (!Number.isFinite(segundos) || segundos <= 0) {
    throw new UsoInvalido(`--plazo es un número de segundos mayor que 0, no «${texto}».`);
  }
  return segundos * 1000;
}

function leerRepeticiones(texto: string | undefined): number {
  if (texto === undefined) return 1;
  const n = Number(texto);
  if (!Number.isInteger(n) || n < 1 || n > MAXIMO_DE_REPETICIONES) {
    throw new UsoInvalido(
      `--repeticiones es un número entero de 1 a ${String(MAXIMO_DE_REPETICIONES)}, no «${texto}».`,
    );
  }
  return n;
}

function elegirMotor(
  motor: string,
  sitio: string | undefined,
  conVentana: boolean,
  sistema: SistemaDeArchivos,
): EleccionDeMotor {
  if (motor === 'playwright') return { tipo: 'playwright', conVentana };
  if (motor !== 'simulado') {
    throw new UsoInvalido(`--motor es playwright o simulado, no «${motor}».`);
  }
  if (sitio === undefined)
    throw new UsoInvalido('El motor simulado necesita --sitio <archivo.json>.');
  if (sistema.tipo(sitio) !== 'archivo') throw new UsoInvalido(`El sitio «${sitio}» no existe.`);
  let leido: unknown;
  try {
    leido = JSON.parse(sistema.leer(sitio));
  } catch (error) {
    throw new UsoInvalido(`El sitio «${sitio}» no es JSON válido.`, { cause: error });
  }
  if (typeof leido !== 'object' || leido === null || !('paginas' in leido)) {
    throw new UsoInvalido(`El sitio «${sitio}» no tiene \`paginas\`.`);
  }
  return { tipo: 'simulado', sitio: leido as SitioSimulado };
}

/** Los cuatro informes, en la carpeta indicada (diseño de «Informes y CI», §2). */
function escribirInformes(
  carpeta: string,
  entrada: EntradaDelInforme,
  datos: Estabilidad | null,
  disco: ServiciosDeEjecucion['disco'],
): void {
  const ruta = (nombre: string): string => `${carpeta.replace(/[\\/]+$/, '')}/${nombre}`;
  disco.escribir(ruta('resultado.json'), informeJson(entrada));
  disco.escribir(ruta('junit.xml'), informeJunit(entrada));
  disco.escribir(ruta('informe.html'), informeHtml(entrada));
  const resumenMd = informeMarkdown(entrada);
  disco.escribir(
    ruta('resumen.md'),
    datos ? `${resumenMd}\n${estabilidadMarkdown(datos)}` : resumenMd,
  );
}

/** Las capturas de los pasos que fallaron, leídas del disco para incrustarlas en el HTML. */
function leerCapturas(
  resultado: ResultadoDeEjecucion,
  disco: ServiciosDeEjecucion['disco'],
): Map<string, Captura> {
  const capturas = new Map<string, Captura>();
  const pasos = resultado.historias.flatMap((h) =>
    h.escenarios.flatMap((e) => [...e.pasos, ...e.pasosDeLimpieza]),
  );
  for (const { evidencia } of pasos) {
    if (evidencia === null || capturas.has(evidencia)) continue;
    const bytes = disco.leerBytes(evidencia);
    if (!bytes) continue;
    const tipo = evidencia.endsWith('.png') ? 'imagen' : 'texto';
    capturas.set(evidencia, { tipo, base64: Buffer.from(bytes).toString('base64') });
  }
  return capturas;
}
