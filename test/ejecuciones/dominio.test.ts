/**
 * El dominio del núcleo de ejecución: los valores calculados (diseño de la
 * semana 4, §3.3), la redacción de secretos (§3.4) y las variables.
 */
import { describe, expect, it } from 'vitest';
import { OCULTO, Redactor } from '../../src/ejecuciones/dominio/redactor.ts';
import {
  formatearFecha,
  numeroDesde,
  prefijoDesde,
  ResolvedorDeValores,
  VENTANA_TOTP,
} from '../../src/ejecuciones/dominio/valores.ts';
import { sustituir, variablesDe } from '../../src/ejecuciones/dominio/variables.ts';
import { CodigosDePrueba, RelojDePrueba } from './dobles.ts';

/** Un reloj en el segundo `segundo` de una ventana TOTP. */
const relojEn = (segundo: number): RelojDePrueba =>
  new RelojDePrueba(
    Math.floor(Date.UTC(2026, 10, 27) / VENTANA_TOTP) * VENTANA_TOTP + segundo * 1000,
  );

describe('TOTP (§11.4)', () => {
  const codigos = new CodigosDePrueba();
  const calcular = (s: string, i: number): string => codigos.codigo(s, i);

  it('con tiempo de sobra, usa el código de la ventana actual sin esperar', async () => {
    const reloj = relojEn(10);
    const antes = reloj.ahora();
    const codigo = await new ResolvedorDeValores(reloj, calcular).totp('SEMILLA');
    expect(codigo).toBe(codigos.codigo('SEMILLA', antes));
    expect(reloj.ahora()).toBe(antes);
  });

  it('con menos de 5 segundos por delante, espera a la ventana siguiente', async () => {
    const reloj = relojEn(26);
    const antes = reloj.ahora();
    const codigo = await new ResolvedorDeValores(reloj, calcular).totp('SEMILLA');
    expect(reloj.ahora() - antes).toBe(4_000);
    expect(codigo).toBe(codigos.codigo('SEMILLA', antes + 4_000));
  });

  it('en el borde exacto de los 5 segundos, todavía sirve', async () => {
    const reloj = relojEn(25);
    const antes = reloj.ahora();
    await new ResolvedorDeValores(reloj, calcular).totp('SEMILLA');
    expect(reloj.ahora()).toBe(antes);
  });

  it('un código ya usado con la misma semilla espera a la ventana siguiente, aunque sea en otro escenario', async () => {
    const reloj = relojEn(3);
    const resolvedor = new ResolvedorDeValores(reloj, calcular);
    const primero = await resolvedor.totp('SEMILLA');
    const segundo = await resolvedor.totp('SEMILLA');
    expect(segundo).not.toBe(primero);
    expect(reloj.ahora() % VENTANA_TOTP).toBe(0);
  });

  it('con otra semilla, el mismo instante no espera', async () => {
    const reloj = relojEn(3);
    const resolvedor = new ResolvedorDeValores(reloj, calcular);
    await resolvedor.totp('SEMILLA');
    const antes = reloj.ahora();
    await resolvedor.totp('OTRA-SEMILLA');
    expect(reloj.ahora()).toBe(antes);
  });

  it('si la ventana siguiente repite el código, falla en vez de esperar sin fin', async () => {
    const resolvedor = new ResolvedorDeValores(relojEn(3), () => '123456');
    await resolvedor.totp('SEMILLA');
    await expect(resolvedor.totp('SEMILLA')).rejects.toThrow(/también ya se usó/);
  });
});

describe('fecha, prefijo y número único', () => {
  it('la fecha del día, y en un formato con AAAA, MM y DD (§6.3)', () => {
    const reloj = new RelojDePrueba(new Date(2026, 2, 7, 12).getTime());
    const fecha = new ResolvedorDeValores(reloj, () => '').fecha();
    expect(fecha).toEqual({ anio: 2026, mes: 3, dia: 7 });
    expect(formatearFecha(fecha, 'DD/MM/AAAA')).toBe('07/03/2026');
    expect(formatearFecha(fecha, 'AAAA-MM-DD')).toBe('2026-03-07');
  });

  it('${PREFIJO}: cus, cuatro letras o dígitos del id y un guion (§9.3)', () => {
    expect(prefijoDesde('7F3A9c1e-0000-4000-8000-000000000000')).toBe('cus7f3a-');
    expect(() => prefijoDesde('a-b')).toThrow(/no alcanza/);
  });

  it('el número único: los primeros 8 dígitos hexadecimales del id, en decimal (§9.4)', () => {
    expect(numeroDesde('0000ff00-0000-4000-8000-000000000000')).toBe('65280');
    expect(() => numeroDesde('xyz')).toThrow(/no alcanza/);
  });
});

describe('Redactor (RNF-01)', () => {
  it('reemplaza cada secreto, primero los más largos', () => {
    const redactor = new Redactor();
    redactor.agregar('clave');
    redactor.agregar('clave-larga');
    redactor.agregar('');
    expect(redactor.redactar('usé clave-larga y clave')).toBe(`usé ${OCULTO} y ${OCULTO}`);
  });

  it('redacta cada texto de un valor JSON, a cualquier profundidad', () => {
    const redactor = new Redactor();
    redactor.agregar('s3cr3t');
    const bytes = new Uint8Array([1, 2]);
    expect(
      redactor.redactarTodo({ a: ['x s3cr3t'], b: { c: 's3cr3t', n: 3, nulo: null }, bytes }),
    ).toEqual({ a: [`x ${OCULTO}`], b: { c: OCULTO, n: 3, nulo: null }, bytes });
  });
});

describe('variables (§9)', () => {
  it('lista los nombres sin repetir y sustituye cada uno', () => {
    expect(variablesDe('${A}-${B}-${A}')).toEqual(['A', 'B']);
    expect(sustituir('${A}x', () => '1')).toBe('1x');
  });

  it('nunca deja un ${…} sin resolver', () => {
    expect(() => sustituir('${FALTA}', () => undefined)).toThrow(
      'La variable ${FALTA} no tiene valor.',
    );
  });
});
