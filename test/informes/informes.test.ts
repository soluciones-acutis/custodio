/**
 * Los informes (diseño de «Informes y CI», §2): JSON, JUnit, HTML y el
 * resumen en Markdown, a partir del mismo resultado.
 */
import { describe, expect, it } from 'vitest';
import type { ResultadoDeEscenario, ResultadoDePaso } from '../../src/ejecuciones/index.ts';
import {
  informeHtml,
  informeJson,
  informeJunit,
  informeMarkdown,
  estabilidad,
  estabilidadMarkdown,
  VERSION_INFORME,
  type EntradaDelInforme,
} from '../../src/informes/index.ts';

const paso = (
  estado: ResultadoDePaso['estado'],
  linea: number,
  extra: Partial<ResultadoDePaso> = {},
): ResultadoDePaso => ({
  accion: 'ver',
  estado,
  duracion: estado === 'omitido' ? 0 : 250,
  mensaje: null,
  origen: { archivo: 'historias/a.historia.md', linea, columna: 3, via: [] },
  evidencia: null,
  ...extra,
});

const escenario = (
  nombre: string,
  estado: ResultadoDeEscenario['estado'],
  pasos: ResultadoDePaso[] = [],
  extra: Partial<ResultadoDeEscenario> = {},
): ResultadoDeEscenario => ({
  nombre,
  linea: 20,
  estado,
  limpieza: estado === 'incompleto' ? 'no_ejecutada' : 'limpia',
  motivo: estado === 'incompleto' ? 'acepto el tratamiento de datos personales' : null,
  mensaje: null,
  pasos,
  pasosDeLimpieza: [],
  ...extra,
});

const FALLO = paso('fallido', 23, {
  mensaje: 'No encontré el texto «Tus módulos & <panel>». Esperé 10 s.',
  evidencia: 'evidencias/x/HU-X-001-1.png',
  origen: {
    archivo: 'historias/a.historia.md',
    linea: 23,
    columna: 3,
    via: [
      {
        vocabulario: 'v',
        frase: 'inicio sesión como "{rol}"',
        archivo: 'vocabularios/v.vocabulario.md',
        linea: 25,
        columna: 3,
      },
    ],
  },
});

const ENTRADA: EntradaDelInforme = {
  fecha: '2026-12-02T12:00:00.000Z',
  narrativas: {
    'HU-X-001': { como: 'secretaria', quiero: 'entrar al panel', para: 'trabajar <segura>' },
  },
  capturas: new Map([['evidencias/x/HU-X-001-1.png', { tipo: 'imagen', base64: 'iVBORw0KGgo=' }]]),
  resultado: {
    id: 'x',
    historias: [
      {
        id: 'HU-X-001',
        titulo: 'Entrar | con código',
        archivo: 'historias/a.historia.md',
        criticidad: 'alta',
        escenarios: [
          escenario('entra', 'aprobada', [paso('aprobado', 21), paso('aprobado', 22)]),
          escenario('falla', 'fallida', [paso('aprobado', 21), FALLO, paso('omitido', 24)], {
            limpieza: 'limpieza_fallida',
          }),
          escenario('sin pasos', 'incompleto'),
        ],
      },
      {
        id: 'HU-X-002',
        titulo: 'Otra',
        archivo: 'historias/b.historia.md',
        criticidad: 'media',
        escenarios: [escenario('pendiente', 'incompleto')],
      },
    ],
  },
};

describe('informe JSON', () => {
  it('es el resultado tal cual, con la versión del formato y la fecha', () => {
    const json = JSON.parse(informeJson(ENTRADA)) as Record<string, unknown>;
    expect(json).toEqual({
      informe: VERSION_INFORME,
      fecha: ENTRADA.fecha,
      resultado: ENTRADA.resultado,
    });
  });
});

describe('informe JUnit', () => {
  const xml = informeJunit(ENTRADA);

  it('cuenta los escenarios: el incompleto de una historia crítica es una falla (§11.5)', () => {
    expect(xml).toContain(
      '<testsuites name="custodio" tests="4" failures="2" skipped="1" time="1.000"',
    );
    expect(xml).toContain('failures="2" skipped="0"');
    expect(xml).toContain('<failure type="incompleto"');
    expect(xml).toContain(
      '<skipped message="Incompleto: la frase «acepto el tratamiento de datos personales» no tiene pasos."/>',
    );
  });

  it('una falla dice el paso, la frase de la que salió y el mensaje, escapados', () => {
    expect(xml).toContain(
      'message="No encontré el texto «Tus módulos &amp; &lt;panel&gt;». Esperé 10 s."',
    );
    expect(xml).toContain(
      'historias/a.historia.md:23, dentro de «inicio sesión como &quot;{rol}&quot;»',
    );
  });

  it('la limpieza va en las propiedades, sin cambiar el resultado del caso (DSL-10)', () => {
    expect(xml).toContain('<property name="limpieza" value="limpieza_fallida"/>');
  });

  it('quita los caracteres de control que XML no admite', () => {
    const conControl: EntradaDelInforme = {
      ...ENTRADA,
      resultado: {
        id: 'x',
        historias: [
          {
            id: 'HU-X-003',
            titulo: `con\u0007campana\ty tab`,
            archivo: 'c',
            criticidad: 'baja',
            escenarios: [],
          },
        ],
      },
    };
    expect(informeJunit(conControl)).toContain('name="HU-X-003 · concampana\ty tab"');
  });
});

describe('informe HTML', () => {
  const html = informeHtml(ENTRADA);

  it('es un solo archivo sin JavaScript', () => {
    expect(html).toMatch(/^<!doctype html>/);
    expect(html).not.toContain('<script');
  });

  it('muestra la narrativa, los estados y cada paso con su línea', () => {
    expect(html).toContain(
      '<strong>Como</strong> secretaria, <strong>quiero</strong> entrar al panel, <strong>para</strong> trabajar &lt;segura&gt;.',
    );
    expect(html).toContain('<span class="marca fallida">Falló</span>');
    expect(html).toContain('<span class="marca limpieza_fallida">La limpieza falló</span>');
    expect(html).toContain(
      'historias/a.historia.md:23, dentro de «inicio sesión como &quot;{rol}&quot;»',
    );
    expect(html).toContain('Cuenta como falla porque la historia es crítica.');
  });

  it('incrusta la captura del fallo y escapa los mensajes', () => {
    expect(html).toContain('src="data:image/png;base64,iVBORw0KGgo="');
    expect(html).toContain('«Tus módulos &amp; &lt;panel&gt;»');
  });

  it('una captura de texto va en un bloque, y una que no se pudo leer, por su ruta', () => {
    const volcado = Buffer.from('textbox «Correo» = ñandú').toString('base64');
    const conTexto = {
      ...ENTRADA,
      capturas: new Map([
        ['evidencias/x/HU-X-001-1.png', { tipo: 'texto' as const, base64: volcado }],
      ]),
    };
    expect(informeHtml(conTexto)).toContain('<pre>textbox «Correo» = ñandú</pre>');
    expect(informeHtml({ ...ENTRADA, capturas: new Map() })).toContain(
      'Captura: <code>evidencias/x/HU-X-001-1.png</code>',
    );
  });
});

describe('resumen en Markdown', () => {
  const md = informeMarkdown(ENTRADA);

  it('dice cuántos aprobaron y tiene una fila por escenario, sin romper la tabla', () => {
    expect(md).toContain('## Custodio: 1 de 4 escenarios aprobados');
    expect(md).toContain('| ✅ | HU-X-001 · Entrar \\| con código | entra | limpia |');
    expect(md).toContain('| ⏸️ | HU-X-002 · Otra | pendiente | no_ejecutada |');
  });

  it('lista las fallas con su paso, y el incompleto crítico, pero no el que no es crítico', () => {
    expect(md).toContain('- **HU-X-001 · falla**: `historias/a.historia.md:23');
    expect(md).toContain('- **HU-X-001 · sin pasos**: incompleto');
    expect(md).not.toContain('- **HU-X-002');
  });
});

describe('el resumen del informe HTML', () => {
  it('cuenta en singular y en plural', () => {
    const html = informeHtml(ENTRADA);
    expect(html).toContain('<span class="marca aprobada">1 aprobado</span>');
    expect(html).toContain('<span class="marca fallida">1 fallido</span>');
    expect(html).toContain('<span class="marca incompleto">2 incompletos</span>');
  });
});

describe('la estabilidad de varias corridas (RNF-04)', () => {
  const corrida = (estado: ResultadoDeEscenario['estado']) => ({
    id: 'x',
    historias: [
      {
        id: 'HU-X-001',
        titulo: 'Entrar',
        archivo: 'a',
        criticidad: 'media' as const,
        escenarios: [escenario('entra', 'aprobada'), escenario('a veces', estado)],
      },
    ],
  });

  it('cuenta cada escenario y las corridas que aprobaron', () => {
    const datos = estabilidad([corrida('aprobada'), corrida('fallida'), corrida('incompleto')]);
    expect(datos.corridas).toBe(3);
    // El incompleto no es falla en una historia de criticidad media (§11.5).
    expect(datos.aprobadas).toBe(2);
    expect(datos.escenarios).toEqual([
      {
        historia: 'HU-X-001',
        titulo: 'Entrar',
        escenario: 'entra',
        aprobadas: 3,
        fallidas: 0,
        incompletas: 0,
      },
      {
        historia: 'HU-X-001',
        titulo: 'Entrar',
        escenario: 'a veces',
        aprobadas: 1,
        fallidas: 1,
        incompletas: 1,
      },
    ]);
  });

  it('marca los intermitentes: aprobaron en unas corridas y fallaron en otras', () => {
    const md = estabilidadMarkdown(estabilidad([corrida('aprobada'), corrida('fallida')]));
    expect(md).toContain('### Estabilidad: 1 de 2 corridas aprobadas');
    expect(md).toContain('⚠️ 1 escenario intermitente');
    expect(md).toContain('| ⚠️ | HU-X-001 · Entrar | a veces | 1 | 1 | 0 |');
    expect(md).toContain('|  | HU-X-001 · Entrar | entra | 2 | 0 | 0 |');
  });

  it('veinte de veinte, sin intermitentes', () => {
    const md = estabilidadMarkdown(
      estabilidad(Array.from({ length: 20 }, () => corrida('aprobada'))),
    );
    expect(md).toContain('### Estabilidad: 20 de 20 corridas aprobadas');
    expect(md).toContain('Ningún escenario intermitente.');
  });
});
