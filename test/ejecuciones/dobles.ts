/**
 * Dobles de prueba de los puertos del núcleo de ejecución: en memoria y
 * deterministas (ADR-002: cada puerto tiene su adaptador de prueba).
 */
import type { GeneradorDeIds, Reloj } from '../../src/compartido/index.ts';
import type {
  AlmacenDeEvidencias,
  EventoDeEscenario,
  EventoDePaso,
  Evidencia,
  FuenteDeValores,
  GeneradorDeCodigos,
  ObservadorDeAvance,
} from '../../src/ejecuciones/index.ts';

/** Un reloj que solo avanza cuando alguien espera. */
export class RelojDePrueba implements Reloj {
  ms: number;

  constructor(inicio = Date.UTC(2026, 10, 27, 15, 0, 0)) {
    this.ms = inicio;
  }

  ahora(): number {
    return this.ms;
  }

  esperar(ms: number): Promise<void> {
    this.ms += ms;
    return Promise.resolve();
  }
}

/** Ids predecibles, con los primeros cuatro caracteres distintos en cada uno. */
export class IdsDePrueba implements GeneradorDeIds {
  #n = 0;

  generar(): string {
    this.#n += 1;
    return `${(0xa000 + this.#n).toString(16)}0000-prueba`;
  }
}

/** Una fuente de valores con los nombres dados; los de `secretos` son secretos. */
export function fuenteDe(
  valores: Readonly<Record<string, string>>,
  secretos: readonly string[] = [],
): FuenteDeValores & { readonly pedidos: string[] } {
  const pedidos: string[] = [];
  return {
    pedidos,
    resolver: (nombre) => {
      pedidos.push(nombre);
      const valor = valores[nombre];
      return Promise.resolve(
        valor === undefined ? null : { valor, secreto: secretos.includes(nombre) },
      );
    },
  };
}

/** Un código distinto en cada ventana de 30 s, que no depende de la semilla. */
export class CodigosDePrueba implements GeneradorDeCodigos {
  codigo(semilla: string, instante: number): string {
    const ventana = Math.floor(instante / 30_000);
    return String((ventana * 7919 + semilla.length) % 1_000_000).padStart(6, '0');
  }
}

export class AlmacenEnMemoria implements AlmacenDeEvidencias {
  readonly guardadas = new Map<string, Evidencia>();

  guardar(nombre: string, evidencia: Evidencia): Promise<string> {
    this.guardadas.set(nombre, evidencia);
    return Promise.resolve(`memoria:${nombre}`);
  }
}

export class ObservadorDePrueba implements ObservadorDeAvance {
  readonly pasos: EventoDePaso[] = [];
  readonly escenarios: EventoDeEscenario[] = [];

  pasoTerminado(evento: EventoDePaso): void {
    this.pasos.push(evento);
  }

  escenarioTerminado(evento: EventoDeEscenario): void {
    this.escenarios.push(evento);
  }
}
