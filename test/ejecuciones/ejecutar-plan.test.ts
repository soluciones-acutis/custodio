/**
 * El caso de uso `EjecutarPlan` (diseño de la semana 4, §3.1, y del núcleo de
 * ejecución, §3 y §4), con el motor simulado y los dobles en memoria.
 */
import { describe, expect, it } from 'vitest';
import {
  EjecutarPlan,
  OCULTO,
  ValoresFaltantes,
  type MotorDeNavegador,
  type ResultadoDeEscenario,
  type SesionDeNavegador,
} from '../../src/ejecuciones/index.ts';
import { MotorSimulado } from '../../src/ejecuciones/infraestructura/motores/simulado/motor-simulado.ts';
import type { SitioSimulado } from '../../src/ejecuciones/infraestructura/motores/simulado/pagina.ts';
import type {
  Ambito,
  EscenarioDelPlan,
  EstadoDeCompilacion,
  Instruccion,
  Plan,
  Valor,
} from '../../src/lenguaje/index.ts';
import {
  AlmacenEnMemoria,
  CodigosDePrueba,
  fuenteDe,
  IdsDePrueba,
  ObservadorDePrueba,
  RelojDePrueba,
} from './dobles.ts';

// ── Un sitio y planes de prueba ─────────────────────────────────────────────

const ADMIN = 'https://suite.test/admin';
const PANEL = 'https://suite.test/panel';

const SITIO: SitioSimulado = {
  paginas: {
    [ADMIN]: [
      { rol: 'textbox', nombre: 'Correo' },
      { rol: 'textbox', nombre: 'Contraseña', tipo: 'clave' },
      { rol: 'textbox', nombre: 'Código' },
      { rol: 'button', texto: 'Entrar', alPresionar: { ir: PANEL } },
    ],
    [PANEL]: [
      { rol: 'heading', texto: 'Panel', nivel: 1 },
      { rol: 'textbox', nombre: 'Nombre' },
      { rol: 'textbox', nombre: 'Copia' },
      { rol: 'textbox', nombre: 'Fecha' },
      { rol: 'textbox', nombre: 'Número' },
      { rol: 'textbox', nombre: 'Folio' },
      { rol: 'button', texto: 'Eliminar lo creado' },
    ],
  },
};

let linea = 10;
const ins = (
  accion: Instruccion['accion'],
  objetivo: Instruccion['objetivo'],
  valor: Valor | null = null,
  ambito: Ambito | null = null,
): Instruccion => ({
  accion,
  fase: 'y',
  objetivo,
  ambito,
  valor,
  origen: { archivo: 'historias/HU-PRUEBA-001.historia.md', linea: linea++, columna: 3, via: [] },
});
const texto = (t: string): Valor => ({ tipo: 'texto', texto: t });
const campo = (t: string) => ({ por: 'campo', texto: t }) as const;
const boton = (t: string) => ({ por: 'boton', texto: t }) as const;

const ENTRAR: Instruccion[] = [
  { ...ins('navegar', { por: 'url', url: 'https://${DOMINIO}/admin' }), fase: null },
  ins('completar', campo('Correo'), texto('${USUARIO}')),
  ins('completar', campo('Contraseña'), texto('${CLAVE}')),
  ins('completar', campo('Código'), { tipo: 'totp', secreto: '${TOTP}' }),
  ins('presionar', boton('Entrar')),
  ins('ver', { por: 'titulo', texto: 'Panel' }),
];
const LIMPIAR = [{ ...ins('presionar', boton('Eliminar lo creado')), fase: null }];

const VALORES = {
  DOMINIO: 'suite.test',
  USUARIO: 'secretaria@ejemplo.test',
  CLAVE: 's3cr3t-clave',
  TOTP: 'JBSWY3DPEHPK3PXP',
};
const SECRETOS = ['CLAVE', 'TOTP'];

const escenario = (
  nombre: string,
  instrucciones: Instruccion[],
  limpieza: Instruccion[] = LIMPIAR,
  estado: EstadoDeCompilacion = 'ejecutable',
): EscenarioDelPlan => ({
  nombre,
  estado,
  motivo: estado === 'ejecutable' ? null : 'elimino todo lo creado con prefijo "{prefijo}"',
  instrucciones: estado === 'incompleto' ? [] : instrucciones,
  limpieza: estado === 'ejecutable' ? limpieza : [],
  linea: 20,
});

const planCon = (...escenarios: EscenarioDelPlan[]): Plan => ({
  plan: '0.1.0',
  historia: {
    id: 'HU-PRUEBA-001',
    titulo: 'Una historia de prueba',
    producto: 'suite-parroquial',
    criticidad: 'alta',
    etiquetas: [],
    archivo: 'historias/HU-PRUEBA-001.historia.md',
  },
  ambiente: 'suite-pruebas',
  escenarios,
});

/** El motor simulado, anotando cada llamada a la sesión. */
class MotorEspia implements MotorDeNavegador {
  readonly llamadas: [string, ...unknown[]][] = [];
  sesiones = 0;
  readonly #motor: MotorDeNavegador;

  constructor(motor: MotorDeNavegador) {
    this.#motor = motor;
  }

  async abrirSesion(opciones: { plazo: number }): Promise<SesionDeNavegador> {
    this.sesiones += 1;
    const sesion = await this.#motor.abrirSesion(opciones);
    return new Proxy(sesion, {
      get: (destino, metodo: keyof SesionDeNavegador) => {
        const original: unknown = Reflect.get(destino, metodo);
        // `await` pregunta por `then`: lo que no es un método pasa tal cual.
        if (typeof original !== 'function') return original;
        return (...args: unknown[]) => {
          this.llamadas.push([metodo, ...args]);
          return Reflect.apply(original, destino, args) as unknown;
        };
      },
    });
  }

  valoresEscritos(): unknown[] {
    return this.llamadas.filter(([m]) => m === 'completar').map((l) => l[3]);
  }
}

function preparar(
  opciones: {
    valores?: Record<string, string>;
    motor?: (m: MotorDeNavegador) => MotorDeNavegador;
  } = {},
) {
  const reloj = new RelojDePrueba();
  const espia = new MotorEspia(new MotorSimulado(SITIO, reloj));
  const motor = opciones.motor ? opciones.motor(espia) : espia;
  const valores = fuenteDe(opciones.valores ?? VALORES, SECRETOS);
  const evidencias = new AlmacenEnMemoria();
  const observador = new ObservadorDePrueba();
  const codigos = new CodigosDePrueba();
  const caso = new EjecutarPlan({
    motor,
    valores,
    evidencias,
    codigos,
    observador,
    reloj,
    ids: new IdsDePrueba(),
  });
  return { caso, espia, valores, evidencias, observador, codigos, reloj };
}

const unico = async (
  caso: EjecutarPlan,
  ...escenarios: EscenarioDelPlan[]
): Promise<ResultadoDeEscenario[]> => {
  const resultado = await caso.ejecutar([planCon(...escenarios)], { plazo: 1_000 });
  return [...(resultado.historias[0]?.escenarios ?? [])];
};

// ── Pruebas ─────────────────────────────────────────────────────────────────

describe('EjecutarPlan', () => {
  it('un escenario que pasa: aprobada, con la limpieza limpia y el avance de cada paso', async () => {
    const { caso, observador } = preparar();
    const [resultado] = await unico(caso, escenario('entra al panel', ENTRAR));
    expect(resultado).toMatchObject({ estado: 'aprobada', limpieza: 'limpia', mensaje: null });
    expect(resultado?.pasos.map((p) => p.estado)).toEqual(Array(6).fill('aprobado'));
    expect(resultado?.pasos[1]?.origen.linea).toBe(ENTRAR[1]?.origen.linea);
    expect(observador.pasos.map((e) => e.limpieza)).toEqual([
      ...Array<boolean>(6).fill(false),
      true,
    ]);
    expect(observador.escenarios).toHaveLength(1);
  });

  it('revisa todas las variables antes de abrir el navegador y dice todas las que faltan', async () => {
    const { caso, espia, valores } = preparar({ valores: { DOMINIO: 'suite.test' } });
    const plan = planCon(
      escenario('con capturas', [
        ...ENTRAR,
        ins('completar', campo('Nombre'), texto('${PREFIJO}Carlo')),
        ins('capturar', campo('Nombre'), { tipo: 'captura', como: 'nombre' }),
        ins('completar', campo('Copia'), texto('${nombre}')),
      ]),
    );
    const error = await caso.ejecutar([plan]).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ValoresFaltantes);
    expect((error as ValoresFaltantes).nombres).toEqual(['CLAVE', 'TOTP', 'USUARIO']);
    expect((error as ValoresFaltantes).message).toMatch(/\$\{CLAVE\}, \$\{TOTP\}, \$\{USUARIO\}/);
    expect(espia.sesiones).toBe(0);
    expect(valores.pedidos).not.toContain('PREFIJO');
    expect(valores.pedidos).not.toContain('nombre');
  });

  it('en el primer fallo guarda una captura, omite los pasos que siguen y corre la limpieza', async () => {
    const { caso, evidencias } = preparar();
    const [resultado] = await unico(
      caso,
      escenario('falla', [
        ...ENTRAR,
        ins('ver', { por: 'texto', texto: 'Bienvenida' }),
        ins('presionar', boton('Entrar')),
      ]),
    );
    expect(resultado).toMatchObject({ estado: 'fallida', limpieza: 'limpia' });
    const fallido = resultado?.pasos[6];
    expect(fallido).toMatchObject({ estado: 'fallido' });
    expect(fallido?.mensaje).toMatch(/No encontré el texto «Bienvenida»/);
    expect(fallido?.duracion).toBe(1_000);
    expect(fallido?.evidencia).toMatch(/^memoria:/);
    expect(evidencias.guardadas.size).toBe(1);
    expect(resultado?.pasos[7]?.estado).toBe('omitido');
    expect(resultado?.pasosDeLimpieza.map((p) => p.estado)).toEqual(['aprobado']);
  });

  it('si fallan los antecedentes, todos los pasos quedan omitidos y la limpieza igual corre', async () => {
    const { caso } = preparar({ valores: { ...VALORES, DOMINIO: 'otro.test' } });
    const [resultado] = await unico(caso, escenario('sin página', ENTRAR));
    expect(resultado?.pasos.map((p) => p.estado)).toEqual([
      'fallido',
      ...Array<string>(5).fill('omitido'),
    ]);
    expect(resultado?.pasos[0]?.mensaje).toMatch(/No pude abrir https:\/\/otro.test\/admin/);
    expect(resultado).toMatchObject({ estado: 'fallida', limpieza: 'limpieza_fallida' });
    expect(resultado?.pasosDeLimpieza).toHaveLength(1);
  });

  it('la limpieza sigue después de un fallo, y con uno solo queda limpieza_fallida', async () => {
    const { caso } = preparar();
    const limpieza = [{ ...ins('presionar', boton('No existe')), fase: null }, ...LIMPIAR];
    const [resultado] = await unico(caso, escenario('limpia a medias', ENTRAR, limpieza));
    expect(resultado).toMatchObject({ estado: 'aprobada', limpieza: 'limpieza_fallida' });
    expect(resultado?.pasosDeLimpieza.map((p) => p.estado)).toEqual(['fallido', 'aprobado']);
    expect(resultado?.pasosDeLimpieza[0]?.evidencia).not.toBeNull();
  });

  it('un escenario incompleto no abre el navegador, y su limpieza queda no_ejecutada', async () => {
    const { caso, espia } = preparar();
    const [resultado] = await unico(caso, escenario('sin pasos', ENTRAR, [], 'incompleto'));
    expect(resultado).toMatchObject({
      estado: 'incompleto',
      limpieza: 'no_ejecutada',
      motivo: expect.stringContaining('elimino todo') as unknown,
      pasos: [],
    });
    expect(espia.sesiones).toBe(0);
  });

  it('con limpieza_pendiente se ejecuta el escenario y no la limpieza', async () => {
    const { caso } = preparar();
    const [resultado] = await unico(
      caso,
      escenario('sin limpieza', ENTRAR, [], 'limpieza_pendiente'),
    );
    expect(resultado).toMatchObject({ estado: 'aprobada', limpieza: 'limpieza_pendiente' });
    expect(resultado?.pasosDeLimpieza).toEqual([]);
  });

  it('si el motor no puede abrir la sesión, el escenario falla y la limpieza queda no_ejecutada', async () => {
    const { caso } = preparar({
      motor: () => ({ abrirSesion: () => Promise.reject(new Error('Chromium no está instalado')) }),
    });
    const [resultado] = await unico(caso, escenario('sin navegador', ENTRAR));
    expect(resultado).toMatchObject({
      estado: 'fallida',
      limpieza: 'no_ejecutada',
      mensaje: 'No se pudo abrir el navegador: Chromium no está instalado',
    });
    expect(resultado?.pasos.every((p) => p.estado === 'omitido')).toBe(true);
  });

  it('cierra la sesión aunque el escenario falle', async () => {
    const { caso, espia } = preparar();
    await unico(caso, escenario('falla', [ins('ver', { por: 'texto', texto: 'Nada' })]));
    expect(espia.llamadas.at(-1)?.[0]).toBe('cerrar');
  });

  it('${PREFIJO} es único por escenario y las capturas se usan después', async () => {
    const { caso, espia } = preparar();
    const pasos = [
      ...ENTRAR,
      ins('completar', campo('Nombre'), texto('${PREFIJO}Carlo')),
      ins('capturar', campo('Nombre'), { tipo: 'captura', como: 'nombre' }),
      ins('completar', campo('Copia'), texto('copia de ${nombre}')),
    ];
    const resultados = await unico(caso, escenario('uno', pasos), escenario('dos', pasos));
    expect(resultados.map((r) => r.estado)).toEqual(['aprobada', 'aprobada']);
    const escritos = espia.valoresEscritos().filter((v) => JSON.stringify(v).includes('Carlo'));
    expect(escritos).toEqual([
      { tipo: 'texto', texto: 'cusa002-Carlo' },
      { tipo: 'texto', texto: 'copia de cusa002-Carlo' },
      { tipo: 'texto', texto: 'cusa003-Carlo' },
      { tipo: 'texto', texto: 'copia de cusa003-Carlo' },
    ]);
  });

  it('la fecha con y sin formato, y un número único por escenario', async () => {
    const { caso, espia } = preparar();
    const pasos = [
      ...ENTRAR,
      ins('completar', campo('Fecha'), { tipo: 'fecha', fecha: 'hoy', formato: 'DD/MM/AAAA' }),
      ins('completar', campo('Fecha'), { tipo: 'fecha', fecha: 'hoy', formato: null }),
      ins('completar', campo('Número'), { tipo: 'unico', unico: 'numero' }),
      ins('completar', campo('Folio'), { tipo: 'unico', unico: 'numero' }),
    ];
    await unico(caso, escenario('uno', pasos), escenario('dos', pasos));
    const escritos = espia.valoresEscritos().filter((_, i) => i % 7 >= 3);
    expect(escritos[0]).toEqual({ tipo: 'texto', texto: '27/11/2026' });
    expect(escritos[1]).toEqual({ tipo: 'fecha', anio: 2026, mes: 11, dia: 27 });
    expect(escritos[2]).toEqual(escritos[3]);
    expect(escritos[2]).not.toEqual(escritos[6]);
  });

  it('una ejecución corre varios planes y no repite un código TOTP entre escenarios', async () => {
    const { caso, espia } = preparar();
    const resultado = await caso.ejecutar(
      [planCon(escenario('uno', ENTRAR)), planCon(escenario('dos', ENTRAR))],
      { plazo: 1_000 },
    );
    expect(resultado.historias).toHaveLength(2);
    const codigos = espia
      .valoresEscritos()
      .filter((v) => /^\d{6}$/.test((v as { texto?: string }).texto ?? ''));
    expect(codigos).toHaveLength(2);
    expect(codigos[0]).not.toEqual(codigos[1]);
  });
});

describe('ningún secreto sale de una ejecución (RNF-01)', () => {
  it('ni en el resultado, ni en el avance, ni en las evidencias, aunque el motor falle con el secreto en su mensaje', async () => {
    // Un motor que, como uno real, repite en su error lo que intentó escribir.
    const indiscreto = (motor: MotorDeNavegador): MotorDeNavegador => ({
      abrirSesion: async (opciones) => {
        const sesion = await motor.abrirSesion(opciones);
        return new Proxy(sesion, {
          get: (destino, metodo: keyof SesionDeNavegador) =>
            metodo === 'completar'
              ? async (...args: Parameters<SesionDeNavegador['completar']>) => {
                  await destino.completar(...args);
                  const [objetivo, , valor] = args;
                  if (
                    'texto' in objetivo &&
                    objetivo.texto === 'Código' &&
                    valor.tipo === 'texto'
                  ) {
                    throw new Error(`El campo rechazó «${valor.texto}» (clave: ${VALORES.CLAVE})`);
                  }
                }
              : (Reflect.get(destino, metodo) as unknown),
        });
      },
    });
    const { caso, espia, evidencias, observador } = preparar({ motor: indiscreto });
    const resultado = await caso.ejecutar([planCon(escenario('con secretos', ENTRAR))]);

    const codigo = espia
      .valoresEscritos()
      .map((v) => JSON.stringify(v))
      .find((v) => /\d{6}/.test(v))
      ?.match(/\d{6}/)?.[0];
    expect(codigo).toBeDefined();
    const salidas = [
      JSON.stringify(resultado),
      JSON.stringify(observador.pasos),
      JSON.stringify(observador.escenarios),
      ...[...evidencias.guardadas].flatMap(([nombre, e]) => [
        nombre,
        new TextDecoder().decode(e.bytes),
      ]),
    ];
    const todo = salidas.join('\n');
    expect(resultado.historias[0]?.escenarios[0]?.estado).toBe('fallida');
    // Falla el paso del código y, sin el panel, también la limpieza: dos capturas.
    expect(evidencias.guardadas.size).toBe(2);
    for (const secreto of [VALORES.CLAVE, VALORES.TOTP, codigo ?? '']) {
      expect(todo).not.toContain(secreto);
    }
    // Lo redactado sí aparece, así que la prueba mira donde estaban los secretos.
    expect(todo).toContain(`Contraseña» = ${OCULTO}`);
    expect(todo).toContain(`El campo rechazó «${OCULTO}» (clave: ${OCULTO})`);
  });
});
