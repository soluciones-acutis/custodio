/**
 * El puerto `BovedaDeSecretos` (ADR-002): resolver un secreto a su valor, solo
 * al ejecutar. El adaptador con variables de entorno llega con «Primera
 * historia verde».
 */
export interface BovedaDeSecretos {
  /** `null` si la bóveda no tiene ese secreto. */
  resolver(nombre: string): Promise<string | null>;
}
