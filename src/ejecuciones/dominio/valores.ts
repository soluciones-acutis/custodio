/**
 * Los valores que no son texto (especificación §12, diseño de la semana 4,
 * §3.3): el código TOTP, la fecha del día, `${PREFIJO}` y el número único.
 * Sin E/S: la hora sale del `Reloj` y el HMAC, de la función que recibe.
 */
import type { Reloj } from '../../compartido/index.ts';

/** La ventana de un código TOTP (RFC 6238). */
export const VENTANA_TOTP = 30_000;
/** Con menos de esto por delante, el código puede vencer antes de enviarse (§11.4). */
export const MARGEN_TOTP = 5_000;

/** El cálculo del código: el puerto `GeneradorDeCodigos`, visto desde el dominio. */
export type CalcularCodigo = (semilla: string, instante: number) => string;

export interface Fecha {
  readonly anio: number;
  readonly mes: number;
  readonly dia: number;
}

export class ResolvedorDeValores {
  readonly #reloj: Reloj;
  readonly #calcular: CalcularCodigo;
  /** Los códigos usados por semilla, en toda la ejecución (no por escenario). */
  readonly #usados = new Map<string, Set<string>>();

  constructor(reloj: Reloj, calcular: CalcularCodigo) {
    this.#reloj = reloj;
    this.#calcular = calcular;
  }

  /**
   * Un código que no vence antes de enviarse y que no se usó con la misma
   * semilla. Si no sirve, espera a la ventana siguiente: a lo más una vez.
   */
  async totp(semilla: string): Promise<string> {
    const usados = this.#usados.get(semilla) ?? new Set<string>();
    this.#usados.set(semilla, usados);
    for (let intento = 0; ; intento++) {
      const ahora = this.#reloj.ahora();
      const resto = VENTANA_TOTP - (ahora % VENTANA_TOTP);
      const codigo = this.#calcular(semilla, ahora);
      if (intento > 0 || (resto >= MARGEN_TOTP && !usados.has(codigo))) {
        if (usados.has(codigo)) {
          throw new Error('El código TOTP de la ventana siguiente también ya se usó.');
        }
        usados.add(codigo);
        return codigo;
      }
      await this.#reloj.esperar(resto);
    }
  }

  /** La fecha del día, en la zona horaria del proceso. */
  fecha(): Fecha {
    const hoy = new Date(this.#reloj.ahora());
    return { anio: hoy.getFullYear(), mes: hoy.getMonth() + 1, dia: hoy.getDate() };
  }
}

/** La fecha en un formato escrito con `AAAA`, `MM` y `DD` (§6.3). */
export function formatearFecha(fecha: Fecha, formato: string): string {
  const dos = (n: number): string => String(n).padStart(2, '0');
  return formato
    .replaceAll('AAAA', String(fecha.anio).padStart(4, '0'))
    .replaceAll('MM', dos(fecha.mes))
    .replaceAll('DD', dos(fecha.dia));
}

/** `${PREFIJO}` desde un id: `cus` + cuatro letras o dígitos + `-` (§9.3). */
export function prefijoDesde(id: string): string {
  const letras = id.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (letras.length < 4) throw new Error(`El id «${id}» no alcanza para un prefijo.`);
  return `cus${letras.slice(0, 4)}-`;
}

/** Un número único desde un id: sus primeros 8 dígitos hexadecimales, en decimal (§9.4). */
export function numeroDesde(id: string): string {
  const hex = id.replace(/[^0-9a-fA-F]/g, '').slice(0, 8);
  if (hex.length < 8) throw new Error(`El id «${id}» no alcanza para un número único.`);
  return String(Number.parseInt(hex, 16));
}
