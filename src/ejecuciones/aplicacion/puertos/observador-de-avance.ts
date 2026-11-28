/** Recibe el avance a medida que pasa, para que la CLI lo imprima. */
import type { ResultadoDeEscenario, ResultadoDePaso } from '../../dominio/resultado.ts';

export interface EventoDePaso {
  readonly historia: string;
  readonly escenario: string;
  /** `true` si el paso es de la limpieza. */
  readonly limpieza: boolean;
  readonly paso: ResultadoDePaso;
}

export interface EventoDeEscenario {
  readonly historia: string;
  readonly escenario: ResultadoDeEscenario;
}

export interface ObservadorDeAvance {
  pasoTerminado(evento: EventoDePaso): void;
  escenarioTerminado(evento: EventoDeEscenario): void;
}
