/**
 * El resultado de una ejecución (diseño del núcleo de ejecución, §4).
 *
 * El dominio no importa `lenguaje` (regla 7), así que el origen de cada paso
 * es una copia del tipo pequeño del plan: tiene la misma forma, y un
 * `OrigenDeInstruccion` del plan se asigna tal cual.
 */

export type EstadoDePaso = 'aprobado' | 'fallido' | 'omitido';

/** Qué pasó con el escenario (especificación §11.5). */
export type EstadoDeEscenario = 'aprobada' | 'fallida' | 'incompleto';

/**
 * Qué pasó con la limpieza, aparte del escenario (DSL-10). `no_ejecutada`:
 * el escenario no llegó a abrir una sesión, así que no corrió nada.
 */
export type EstadoDeLimpieza =
  'limpia' | 'limpieza_fallida' | 'limpieza_pendiente' | 'no_ejecutada';

export interface OrigenDePaso {
  readonly archivo: string;
  readonly linea: number;
  readonly columna: number;
  readonly via: readonly {
    readonly vocabulario: string;
    readonly frase: string;
    readonly archivo: string;
    readonly linea: number;
    readonly columna: number;
  }[];
}

export interface ResultadoDePaso {
  readonly accion: string;
  readonly estado: EstadoDePaso;
  /** En milisegundos; 0 si se omitió. */
  readonly duracion: number;
  /** Por qué falló, para personas; `null` si no falló. */
  readonly mensaje: string | null;
  readonly origen: OrigenDePaso;
  /** La referencia a la captura del fallo, o `null`. */
  readonly evidencia: string | null;
}

export interface ResultadoDeEscenario {
  readonly nombre: string;
  readonly linea: number;
  readonly estado: EstadoDeEscenario;
  readonly limpieza: EstadoDeLimpieza;
  /** La frase sin pasos de un escenario `incompleto` o con `limpieza_pendiente`. */
  readonly motivo: string | null;
  /** Un fallo que no es de un paso, como no poder abrir la sesión. */
  readonly mensaje: string | null;
  readonly pasos: readonly ResultadoDePaso[];
  readonly pasosDeLimpieza: readonly ResultadoDePaso[];
}

export interface ResultadoDeHistoria {
  readonly id: string;
  readonly titulo: string;
  readonly archivo: string;
  readonly criticidad: 'alta' | 'media' | 'baja';
  readonly escenarios: readonly ResultadoDeEscenario[];
}

export interface ResultadoDeEjecucion {
  readonly id: string;
  readonly historias: readonly ResultadoDeHistoria[];
}

/** El estado del escenario según sus pasos. */
export function estadoSegunPasos(pasos: readonly ResultadoDePaso[]): EstadoDeEscenario {
  return pasos.some((p) => p.estado === 'fallido') ? 'fallida' : 'aprobada';
}

/** El estado de la limpieza según sus pasos: con un solo fallo, `limpieza_fallida`. */
export function limpiezaSegunPasos(pasos: readonly ResultadoDePaso[]): EstadoDeLimpieza {
  return pasos.some((p) => p.estado === 'fallido') ? 'limpieza_fallida' : 'limpia';
}
