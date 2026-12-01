/**
 * Los adaptadores de infraestructura del núcleo de ejecución: el TOTP con los
 * vectores del RFC 6238, las evidencias en disco y los secretos desde las
 * variables de entorno.
 */
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { SecretosEnVariablesDeEntorno } from '../../src/ambientes/infraestructura/variables-de-entorno.ts';
import { EvidenciasEnDisco } from '../../src/ejecuciones/infraestructura/evidencias-en-disco.ts';
import { base32, GeneradorTotp } from '../../src/ejecuciones/infraestructura/totp.ts';

describe('TOTP (RFC 6238)', () => {
  // La semilla del RFC, «12345678901234567890» en ASCII, escrita en base32.
  const SEMILLA = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';

  // Los vectores de SHA-1 del apéndice B, con los últimos 6 de sus 8 dígitos.
  it.each([
    [59, '287082'],
    [1111111109, '081804'],
    [1111111111, '050471'],
    [1234567890, '005924'],
    [2000000000, '279037'],
    [20000000000, '353130'],
  ])('en el segundo %i da %s', (segundo, codigo) => {
    expect(new GeneradorTotp().codigo(SEMILLA, segundo * 1000)).toBe(codigo);
  });

  it('acepta la semilla en minúsculas, con espacios y relleno', () => {
    expect(base32('gezd gnbv gy3t qojq====')).toEqual(Buffer.from('1234567890'));
  });

  it('rechaza una semilla que no está en base32, sin mostrarla', () => {
    expect(() => base32('no-es-base32!')).toThrow('La semilla TOTP no está en base32.');
  });
});

describe('EvidenciasEnDisco', () => {
  let carpeta = '';
  afterEach(() => {
    rmSync(carpeta, { recursive: true, force: true });
  });

  it('guarda cada evidencia en <carpeta>/<ejecución>/ y devuelve su ruta', async () => {
    carpeta = mkdtempSync(join(tmpdir(), 'custodio-'));
    const bytes = new Uint8Array([137, 80, 78, 71]);
    const ruta = await new EvidenciasEnDisco(carpeta).guardar('ejecucion-1/HU-X-001-1.png', {
      tipo: 'imagen',
      bytes,
    });
    expect(ruta.endsWith('ejecucion-1/HU-X-001-1.png')).toBe(true);
    expect(new Uint8Array(readFileSync(ruta))).toEqual(bytes);
  });

  it('no escribe fuera de su carpeta', async () => {
    carpeta = mkdtempSync(join(tmpdir(), 'custodio-'));
    await expect(
      new EvidenciasEnDisco(carpeta).guardar('../afuera.txt', {
        tipo: 'texto',
        bytes: new Uint8Array(),
      }),
    ).rejects.toThrow(/queda fuera/);
  });
});

describe('SecretosEnVariablesDeEntorno', () => {
  it('lee la variable con el mismo nombre; vacía o ausente es null', async () => {
    const boveda = new SecretosEnVariablesDeEntorno({ CLAVE_secretaria: 'x', VACIA: '' });
    expect(await boveda.resolver('CLAVE_secretaria')).toBe('x');
    expect(await boveda.resolver('VACIA')).toBeNull();
    expect(await boveda.resolver('CLAVE_parroco')).toBeNull();
  });
});
