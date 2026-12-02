/**
 * `custodio ejecutar` (diseño de «Ejecutar con Playwright», §3), de punta a
 * punta con el motor simulado y los archivos en memoria.
 */
import { describe, expect, it } from 'vitest';
import { aprobo, resumen } from '../../src/arranque/cli/avance.ts';
import { ejecutar, type ServiciosDeEjecucion } from '../../src/arranque/cli/ejecutar.ts';
import { SALIDA, type Consola } from '../../src/arranque/cli/proyecto.ts';
import type { ResultadoDeEjecucion, ResultadoDeEscenario } from '../../src/ejecuciones/index.ts';
import { MotorSimulado } from '../../src/ejecuciones/infraestructura/motores/simulado/motor-simulado.ts';
import type { SitioSimulado } from '../../src/ejecuciones/infraestructura/motores/simulado/pagina.ts';
import {
  AlmacenEnMemoria,
  CodigosDePrueba,
  IdsDePrueba,
  RelojDePrueba,
} from '../ejecuciones/dobles.ts';
import { enMemoria, historia, VOCABULARIO } from './memoria.ts';

const AMBIENTE =
  '---\nambiente: a\ndsl: 0.1.0\nproducto: x\ndesechable: sí\n---\n\n## Variables\n- SITIO\n\n## Secretos\n- CLAVE_*\n';

const SITIO: SitioSimulado = {
  paginas: {
    'https://suite.test/admin': [
      { rol: 'textbox', nombre: 'Contraseña', tipo: 'clave' },
      { rol: 'button', texto: 'Entrar', alPresionar: { ir: 'https://suite.test/panel' } },
    ],
    'https://suite.test/panel': [{ rol: 'paragraph', texto: 'Tus módulos' }],
  },
};

const ENTRAR =
  '- CUANDO navego a `https://${SITIO}/admin`\n' +
  '- Y completo el campo "Contraseña" con "${CLAVE_secretaria}"\n' +
  '- Y presiono el botón "Entrar"\n';

const proyecto = (pasos: string, conAmbiente = true): Record<string, string> => ({
  'vocabularios/v.vocabulario.md': VOCABULARIO,
  ...(conAmbiente ? { 'ambientes/a.ambiente.md': AMBIENTE } : {}),
  'historias/a.historia.md': historia('HU-X-001', pasos),
  'sitio.json': JSON.stringify(SITIO),
});

const ENTORNO = { SITIO: 'suite.test', CLAVE_secretaria: 's3cr3t-clave' };

async function correr(
  argumentos: readonly string[],
  archivos: Record<string, string>,
  entorno: Record<string, string> = ENTORNO,
) {
  let salida = '';
  let errores = '';
  const consola: Consola = {
    escribir: (t) => (salida += t),
    error: (t) => (errores += `${t}\n`),
    colores: false,
  };
  const reloj = new RelojDePrueba();
  const evidencias = new AlmacenEnMemoria();
  const servicios: ServiciosDeEjecucion = {
    entorno,
    reloj,
    ids: new IdsDePrueba(),
    codigos: new CodigosDePrueba(),
    motor: (eleccion) => {
      if (eleccion.tipo !== 'simulado') throw new Error('estas pruebas no abren Playwright');
      return { motor: new MotorSimulado(eleccion.sitio, reloj), cerrar: () => Promise.resolve() };
    },
    evidencias: () => evidencias,
    disco: {
      escribir: (ruta, texto) => escritos.set(ruta, texto),
      // El almacén en memoria devuelve `memoria:<nombre>` como referencia.
      leerBytes: (ruta) => evidencias.guardadas.get(ruta.replace(/^memoria:/, ''))?.bytes ?? null,
    },
  };
  const escritos = new Map<string, string>();
  const codigo = await ejecutar(argumentos, enMemoria(archivos), consola, servicios);
  return { codigo, salida, errores, evidencias, escritos };
}

const SIMULADO = ['historias', '--motor', 'simulado', '--sitio', 'sitio.json'];

describe('custodio ejecutar --informes', () => {
  it('escribe los cuatro informes, también cuando un paso falla, sin el secreto', async () => {
    const r = await correr(
      [...SIMULADO, '--plazo', '1', '--informes', 'informes/'],
      proyecto(
        '- CUANDO navego a `https://${SITIO}/admin`\n' +
          '- Y completo el campo "Contraseña" con "${CLAVE_secretaria}"\n' +
          '- ENTONCES veo el texto "Bienvenida"',
      ),
    );
    expect(r.codigo).toBe(SALIDA.conErrores);
    expect([...r.escritos.keys()].sort()).toEqual([
      'informes/informe.html',
      'informes/junit.xml',
      'informes/resultado.json',
      'informes/resumen.md',
    ]);
    const html = r.escritos.get('informes/informe.html') ?? '';
    expect(html).toContain('<strong>Como</strong> a, <strong>quiero</strong> b');
    // Falla en la página de entrada, con la contraseña escrita: la captura del simulado
    // es texto, va incrustada y el valor del campo sale redactado.
    expect(html).toContain('textbox «Contraseña» = ••••');
    expect(r.escritos.get('informes/junit.xml')).toContain('<failure type="fallida"');
    for (const texto of r.escritos.values()) expect(texto).not.toContain('s3cr3t-clave');
  });

  it('sin --informes no escribe nada', async () => {
    const r = await correr(SIMULADO, proyecto(`${ENTRAR}- ENTONCES veo el texto "Tus módulos"`));
    expect(r.escritos.size).toBe(0);
  });
});

describe('custodio ejecutar --repeticiones (RNF-04)', () => {
  const VERDE = proyecto(`${ENTRAR}- ENTONCES veo el texto "Tus módulos"`);

  it('una línea por corrida, la tabla de estabilidad y sale con 0 si todas aprobaron', async () => {
    const r = await correr([...SIMULADO, '--repeticiones', '3', '--informes', 'informes'], VERDE);
    expect(r.codigo).toBe(SALIDA.sinErrores);
    expect(r.salida).toContain('Corrida 1 de 3: 1 aprobados, 0 fallidos, 0 incompletos');
    expect(r.salida).toContain('Corrida 3 de 3');
    expect(r.salida).toContain('Estabilidad: 3 de 3 corridas aprobadas.');
    expect(r.salida).toContain('HU-X-001 · e: aprobó 3, falló 0, incompleto 0');
    // Sin el avance de cada paso: con veinte corridas no se leería.
    expect(r.salida).not.toContain('navegar');
    expect(r.escritos.get('informes/resumen.md')).toContain(
      '### Estabilidad: 3 de 3 corridas aprobadas',
    );
  });

  it('si una corrida falla sale con 1, y los informes son de esa corrida', async () => {
    const r = await correr(
      [...SIMULADO, '--plazo', '1', '--repeticiones', '2', '--informes', 'informes'],
      proyecto(`${ENTRAR}- ENTONCES veo el texto "Bienvenida"`),
    );
    expect(r.codigo).toBe(SALIDA.conErrores);
    expect(r.salida).toContain('Estabilidad: 0 de 2 corridas aprobadas.');
    expect(r.escritos.get('informes/junit.xml')).toContain('<failure type="fallida"');
  });

  it('con --json escribe todas las corridas', async () => {
    const r = await correr([...SIMULADO, '--repeticiones', '2', '--json'], VERDE);
    const { corridas } = JSON.parse(r.salida) as { corridas: ResultadoDeEjecucion[] };
    expect(corridas).toHaveLength(2);
    // Cada corrida es una ejecución completa, con su propio id.
    expect(corridas[0]?.id).not.toBe(corridas[1]?.id);
  });

  it('sin --repeticiones, la salida de siempre', async () => {
    const r = await correr(SIMULADO, VERDE);
    expect(r.salida).not.toContain('Corrida');
    expect(r.salida).not.toContain('Estabilidad');
  });

  it.each(['0', '101', '2.5', 'veinte'])('--repeticiones %s es uso inválido', async (n) => {
    const r = await correr([...SIMULADO, '--repeticiones', n], VERDE);
    expect(r.codigo).toBe(SALIDA.usoInvalido);
    expect(r.errores).toContain('--repeticiones es un número entero de 1 a 100');
  });
});

describe('los valores en mayúsculas, como los guarda GitHub', () => {
  it('si no está el nombre exacto, lo busca en mayúsculas, también un secreto', async () => {
    const r = await correr(SIMULADO, proyecto(`${ENTRAR}- ENTONCES veo el texto "Tus módulos"`), {
      SITIO: 'suite.test',
      CLAVE_SECRETARIA: 's3cr3t-clave',
    });
    expect(r.codigo).toBe(SALIDA.sinErrores);
    expect(r.salida).not.toContain('s3cr3t-clave');
  });
});

describe('custodio ejecutar', () => {
  it('ejecuta, muestra cada paso con su línea y sale con 0 si todo aprobó', async () => {
    const r = await correr(SIMULADO, proyecto(`${ENTRAR}- ENTONCES veo el texto "Tus módulos"`));
    expect(r.errores).toBe('');
    expect(r.codigo).toBe(SALIDA.sinErrores);
    expect(r.salida).toContain('HU-X-001 · e');
    expect(r.salida).toContain('✓ historias/a.historia.md:20  navegar');
    expect(r.salida).toContain('→ aprobada · limpieza: limpia');
    expect(r.salida).toContain('1 escenarios: 1 aprobados, 0 fallidos, 0 incompletos.');
    expect(r.salida).not.toContain('s3cr3t-clave');
  });

  it('con --json escribe solo el resultado', async () => {
    const r = await correr(
      [...SIMULADO, '--json'],
      proyecto(`${ENTRAR}- ENTONCES veo el texto "Tus módulos"`),
    );
    const resultado = JSON.parse(r.salida) as ResultadoDeEjecucion;
    expect(resultado.historias[0]?.escenarios[0]?.estado).toBe('aprobada');
  });

  it('un paso que falla: su mensaje, su captura y sale con 1', async () => {
    const r = await correr(
      [...SIMULADO, '--plazo', '2'],
      proyecto(`${ENTRAR}- ENTONCES veo el texto "Bienvenida"`),
    );
    expect(r.codigo).toBe(SALIDA.conErrores);
    expect(r.salida).toContain('✗ historias/a.historia.md:23  ver  (2000 ms)');
    expect(r.salida).toContain('No encontré el texto «Bienvenida». Esperé 2 s.');
    expect(r.salida).toMatch(/Captura: memoria:/);
    expect(r.salida).not.toContain('s3cr3t-clave');
    const [captura] = [...r.evidencias.guardadas.values()];
    expect(new TextDecoder().decode(captura?.bytes)).not.toContain('s3cr3t-clave');
  });

  it('sin ambiente no ejecuta: no sabría qué redactar', async () => {
    const r = await correr(SIMULADO, proyecto(ENTRAR, false));
    expect(r.codigo).toBe(SALIDA.usoInvalido);
    expect(r.errores).toContain('custodio ejecutar necesita un ambiente');
  });

  it('con valores faltantes dice todos y sale con 2 antes de abrir el navegador', async () => {
    const r = await correr(SIMULADO, proyecto(ENTRAR), {});
    expect(r.codigo).toBe(SALIDA.usoInvalido);
    expect(r.errores).toContain('Faltan los valores de ${CLAVE_secretaria}, ${SITIO}');
    expect(r.salida).toBe('');
  });

  it('con errores de validación no ejecuta nada', async () => {
    const r = await correr(SIMULADO, proyecto('- CUANDO hago algo raro'));
    expect(r.codigo).toBe(SALIDA.conErrores);
    expect(r.salida).toBe('');
  });

  it('una selección vacía no ejecuta nada y sale con 0', async () => {
    const r = await correr([...SIMULADO, '--id', 'HU-X-999'], proyecto(ENTRAR));
    expect(r.codigo).toBe(SALIDA.sinErrores);
    expect(r.errores).toContain('Ninguna historia cumple la selección');
  });

  it.each([
    [['--plazo', 'cero'], /--plazo es un número de segundos/],
    [['--motor', 'selenium'], /--motor es playwright o simulado/],
    [['--motor', 'simulado'], /necesita --sitio/],
    [['--motor', 'simulado', '--sitio', 'no-existe.json'], /no existe/],
  ])('el uso inválido %j sale con 2', async (opciones, mensaje) => {
    const r = await correr(['historias', ...opciones], proyecto(ENTRAR));
    expect(r.codigo).toBe(SALIDA.usoInvalido);
    expect(r.errores).toMatch(mensaje);
  });

  it('un sitio que no es JSON o no tiene páginas es uso inválido', async () => {
    const archivos = { ...proyecto(ENTRAR), 'sitio.json': '{', 'otro.json': '{}' };
    expect((await correr(SIMULADO, archivos)).errores).toContain('no es JSON válido');
    const otro = ['historias', '--motor', 'simulado', '--sitio', 'otro.json'];
    expect((await correr(otro, archivos)).errores).toContain('no tiene `paginas`');
  });

  it('--help muestra el uso', async () => {
    const r = await correr(['--help'], {});
    expect(r.codigo).toBe(SALIDA.sinErrores);
    expect(r.salida).toContain('Uso: custodio ejecutar');
  });
});

describe('el código de salida y el resumen', () => {
  const escenario = (
    estado: ResultadoDeEscenario['estado'],
    limpieza: ResultadoDeEscenario['limpieza'] = 'limpia',
  ): ResultadoDeEscenario => ({
    nombre: 'e',
    linea: 20,
    estado,
    limpieza,
    motivo: null,
    mensaje: null,
    pasos: [],
    pasosDeLimpieza: [],
  });
  const resultado = (
    criticidad: 'alta' | 'media',
    ...escenarios: ResultadoDeEscenario[]
  ): ResultadoDeEjecucion => ({
    id: 'x',
    historias: [{ id: 'HU-X-001', titulo: 't', archivo: 'a', criticidad, escenarios }],
  });

  it('un incompleto falla solo en una historia de criticidad alta (§11.5)', () => {
    expect(aprobo(resultado('media', escenario('incompleto')))).toBe(true);
    expect(aprobo(resultado('alta', escenario('incompleto')))).toBe(false);
    expect(aprobo(resultado('media', escenario('fallida')))).toBe(false);
  });

  it('la limpieza no cambia el código, pero el resumen la advierte (DSL-10)', () => {
    const r = resultado(
      'alta',
      escenario('aprobada', 'limpieza_fallida'),
      escenario('aprobada', 'limpieza_pendiente'),
    );
    expect(aprobo(r)).toBe(true);
    expect(resumen(r)).toContain('Advertencia: la limpieza falló en HU-X-001 · e.');
    expect(resumen(r)).toContain('1 escenarios quedaron con la limpieza pendiente (CUS-W005).');
  });
});
