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
import { aprobo, avanceEnConsola, resumen } from './avance.ts';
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

export const USO_DE_EJECUTAR = `Uso: custodio ejecutar [rutas...] [selección] [--plazo <segundos>] [--evidencias <carpeta>]
                        [--motor playwright|simulado] [--sitio <archivo.json>] [--con-ventana] [--json]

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

Sale con 0 si todo aprobó, 1 si algún escenario falló o una historia crítica quedó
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
      const caso = new EjecutarPlan({
        motor: abierto.motor,
        valores,
        evidencias: servicios.evidencias(values.evidencias),
        codigos: servicios.codigos,
        observador: values.json ? SILENCIO : avanceEnConsola(consola),
        reloj: servicios.reloj,
        ids: servicios.ids,
      });
      try {
        const resultado = await caso.ejecutar(preparados.planes, { plazo });
        consola.escribir(
          values.json ? `${JSON.stringify(resultado, null, 2)}\n` : resumen(resultado),
        );
        return aprobo(resultado) ? SALIDA.sinErrores : SALIDA.conErrores;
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
