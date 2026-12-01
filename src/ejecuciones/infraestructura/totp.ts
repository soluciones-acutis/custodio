/**
 * El adaptador de `GeneradorDeCodigos`: TOTP según el RFC 6238, con HMAC-SHA1,
 * ventanas de 30 segundos y 6 dígitos (DSL-09).
 *
 * La semilla va en base32, como la muestran las apps de autenticación
 * (diseño de «Ejecutar con Playwright», §1).
 */
import { createHmac } from 'node:crypto';
import type { GeneradorDeCodigos } from '../aplicacion/puertos/generador-de-codigos.ts';

const ALFABETO = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const PASO = 30;
const DIGITOS = 6;

export class GeneradorTotp implements GeneradorDeCodigos {
  codigo(semilla: string, instante: number): string {
    const contador = Math.floor(instante / 1000 / PASO);
    const mensaje = Buffer.alloc(8);
    mensaje.writeBigUInt64BE(BigInt(contador));
    const hmac = createHmac('sha1', base32(semilla)).update(mensaje).digest();
    const desplazamiento = (hmac.at(-1) ?? 0) & 0x0f;
    const binario = hmac.readUInt32BE(desplazamiento) & 0x7fffffff;
    return String(binario % 10 ** DIGITOS).padStart(DIGITOS, '0');
  }
}

/** Decodifica base32 (RFC 4648), sin distinguir mayúsculas e ignorando espacios y `=`. */
export function base32(texto: string): Buffer {
  const limpio = texto.toUpperCase().replace(/[\s=-]/g, '');
  let bits = 0;
  let acumulado = 0;
  const bytes: number[] = [];
  for (const letra of limpio) {
    const valor = ALFABETO.indexOf(letra);
    if (valor === -1) throw new Error('La semilla TOTP no está en base32.');
    acumulado = (acumulado << 5) | valor;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((acumulado >> bits) & 0xff);
    }
  }
  return Buffer.from(bytes);
}
