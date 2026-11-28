/**
 * El puerto `MotorDeNavegador` (ADR-002, diseño del núcleo de ejecución §2).
 * Habla el idioma del plan, no el de una herramienta: un método por acción,
 * con los localizadores del AST.
 *
 * El núcleo entrega cada objetivo y cada ámbito **sin variables**. Todo
 * adaptador cumple las reglas de la especificación §8 (coincidencia de texto,
 * varias coincidencias, ámbitos) y espera cada objetivo hasta el plazo de la
 * sesión (§11.1). La suite de contrato de `test/contrato/` lo comprueba.
 *
 * Un paso que falla lanza una excepción con un mensaje para personas.
 */
import type { Ambito, Localizador, ObjetivoMenu, ObjetivoUrl } from '../../../lenguaje/index.ts';

export interface OpcionesDeSesion {
  /** Cuánto espera cada acción a su objetivo, en milisegundos. */
  readonly plazo: number;
}

/**
 * El valor de `completar`. La fecha sin formato llega como fecha, porque solo
 * el motor sabe si el campo es nativo (especificación §6.3); todo lo demás
 * llega como texto.
 */
export type ValorParaCampo =
  | { readonly tipo: 'texto'; readonly texto: string }
  | { readonly tipo: 'fecha'; readonly anio: number; readonly mes: number; readonly dia: number };

/** Una captura de pantalla, o un volcado en texto en un motor sin píxeles. */
export interface Evidencia {
  readonly tipo: 'imagen' | 'texto';
  readonly bytes: Uint8Array;
}

export interface SesionDeNavegador {
  navegar(destino: ObjetivoUrl | ObjetivoMenu): Promise<void>;
  completar(objetivo: Localizador, ambito: Ambito | null, valor: ValorParaCampo): Promise<void>;
  seleccionar(objetivo: Localizador, ambito: Ambito | null, opcion: string): Promise<void>;
  marcar(objetivo: Localizador, ambito: Ambito | null): Promise<void>;
  desmarcar(objetivo: Localizador, ambito: Ambito | null): Promise<void>;
  presionar(objetivo: Localizador, ambito: Ambito | null): Promise<void>;
  /** Con una URL: hasta que la dirección actual la contenga. */
  esperar(objetivo: Localizador | ObjetivoUrl, ambito: Ambito | null): Promise<void>;
  ver(objetivo: Localizador | ObjetivoUrl, ambito: Ambito | null): Promise<void>;
  noVer(objetivo: Localizador | ObjetivoUrl, ambito: Ambito | null): Promise<void>;
  /** El valor escrito si el objetivo es un campo; si no, el texto visible (§7). */
  capturar(objetivo: Localizador, ambito: Ambito | null): Promise<string>;
  capturarPantalla(): Promise<Evidencia>;
  cerrar(): Promise<void>;
}

export interface MotorDeNavegador {
  abrirSesion(opciones: OpcionesDeSesion): Promise<SesionDeNavegador>;
}
