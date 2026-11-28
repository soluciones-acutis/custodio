/**
 * API pública del módulo `compartido`: solo tipos base que usan los demás
 * módulos. No depende de ningún otro módulo ni de librerías externas
 * (ADR-002). Las implementaciones reales se arman en `arranque/` y las de
 * prueba viven en `test/`.
 */

/** La hora, de forma testeable: plazos, esperas y códigos TOTP. */
export interface Reloj {
  /** Milisegundos desde el 1 de enero de 1970, UTC. */
  ahora(): number;
  /** Espera los milisegundos indicados. Un reloj de prueba solo avanza su hora. */
  esperar(ms: number): Promise<void>;
}

/** Identificadores únicos, de forma testeable. */
export interface GeneradorDeIds {
  generar(): string;
}
