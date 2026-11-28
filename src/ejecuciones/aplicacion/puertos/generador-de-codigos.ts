/**
 * El código TOTP de una semilla en un instante. El HMAC necesita `node:crypto`,
 * que la regla 2 no deja importar desde `aplicacion`, así que va detrás de
 * este puerto, con su adaptador en `infraestructura` (diseño de la semana 4, §3.2).
 */
export interface GeneradorDeCodigos {
  /** `instante` en milisegundos. Devuelve seis dígitos. */
  codigo(semilla: string, instante: number): string;
}
