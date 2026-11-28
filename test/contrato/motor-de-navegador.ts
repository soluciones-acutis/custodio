/**
 * La suite de contrato del puerto `MotorDeNavegador` (RNF-02, diseño de la
 * semana 4, §3.5): las mismas pruebas para cada adaptador. Cubre las reglas de
 * la especificación §8, que son del lenguaje y no de cada motor.
 *
 * Cada adaptador la corre con una fábrica que recibe las páginas en el formato
 * neutral. Hoy, el motor simulado; en «Primera historia verde», Playwright.
 */
import { describe, expect, it } from 'vitest';
import type { Ambito, Localizador } from '../../src/lenguaje/index.ts';
import type { MotorDeNavegador, SesionDeNavegador } from '../../src/ejecuciones/index.ts';
import type {
  ElementoSimulado,
  SitioSimulado,
} from '../../src/ejecuciones/infraestructura/motores/simulado/pagina.ts';

export type FabricaDeMotores = (sitio: SitioSimulado) => MotorDeNavegador;

const INICIO = 'https://prueba.test/';
/** Corto, para que las pruebas que esperan un fallo no tarden con un motor real. */
const PLAZO = 1_000;

const boton = (texto: string, extra: Partial<ElementoSimulado> = {}): ElementoSimulado => ({
  rol: 'button',
  texto,
  ...extra,
});
const campo = (nombre: string, extra: Partial<ElementoSimulado> = {}): ElementoSimulado => ({
  rol: 'textbox',
  nombre,
  ...extra,
});
const titulo = (texto: string, nivel: number): ElementoSimulado => ({
  rol: 'heading',
  texto,
  nivel,
});
const parrafo = (texto: string): ElementoSimulado => ({ rol: 'paragraph', texto });
const fila = (...hijos: ElementoSimulado[]): ElementoSimulado => ({ rol: 'row', hijos });

type PorTexto = 'boton' | 'enlace' | 'campo' | 'casilla' | 'opcion' | 'titulo' | 'texto';
const por = (tipo: PorTexto, texto: string, exacto?: boolean): Localizador =>
  exacto === undefined ? { por: tipo, texto } : { por: tipo, texto, exacto };
const enFila = (texto: string, ambito: Ambito | null = null): Ambito => ({
  por: 'fila',
  texto,
  ambito,
});
const enSeccion = (texto: string, ambito: Ambito | null = null): Ambito => ({
  por: 'seccion',
  texto,
  ambito,
});

export function probarContratoDeMotor(nombre: string, fabrica: FabricaDeMotores): void {
  /** Abre una sesión en una página con esos elementos. */
  const abrir = async (
    elementos: readonly ElementoSimulado[],
    otras: SitioSimulado['paginas'] = {},
  ): Promise<SesionDeNavegador> => {
    const motor = fabrica({ paginas: { [INICIO]: elementos, ...otras } });
    const sesion = await motor.abrirSesion({ plazo: PLAZO });
    await sesion.navegar({ por: 'url', url: INICIO });
    return sesion;
  };

  describe(`contrato de MotorDeNavegador: ${nombre}`, () => {
    describe('coincidencia de texto (§8.1)', () => {
      it('por defecto contiene, sin distinguir mayúsculas ni espacios repetidos', async () => {
        const sesion = await abrir([parrafo('Recibimos   tu INSCRIPCIÓN, gracias')]);
        await sesion.ver(por('texto', 'recibimos tu inscripción'), null);
      });

      it('las tildes cuentan', async () => {
        const sesion = await abrir([boton('Sí')]);
        await expect(sesion.presionar(por('boton', 'Si'), null)).rejects.toThrow(/No encontré/);
      });

      it('con exactamente, el texto completo y con mayúsculas', async () => {
        const sesion = await abrir([boton('Guardar cambios'), boton('Guardar')]);
        await sesion.presionar(por('boton', 'Guardar', true), null);
        await expect(sesion.presionar(por('boton', 'guardar', true), null)).rejects.toThrow(
          /No encontré/,
        );
      });

      it('los elementos ocultos no cuentan', async () => {
        const sesion = await abrir([boton('Borrar', { oculto: true })]);
        await sesion.noVer(por('boton', 'Borrar'), null);
      });
    });

    describe('varias coincidencias (§8.2)', () => {
      it('presionar falla, dice cuántas encontró y sugiere un ámbito', async () => {
        const sesion = await abrir([boton('Revocar'), boton('Revocar')]);
        await expect(sesion.presionar(por('boton', 'Revocar'), null)).rejects.toThrow(
          /Encontré 2 coincidencias.*ámbito/,
        );
      });

      it('ver y esperar pasan si al menos una es visible', async () => {
        const sesion = await abrir([parrafo('Activa'), parrafo('Activa')]);
        await sesion.ver(por('texto', 'Activa'), null);
        await sesion.esperar(por('texto', 'Activa'), null);
      });

      it('no ver pasa si ninguna es visible y falla si alguna lo es', async () => {
        const sesion = await abrir([parrafo('Activa')]);
        await sesion.noVer(por('texto', 'Revocada'), null);
        await expect(sesion.noVer(por('texto', 'Activa'), null)).rejects.toThrow(/Sigo viendo/);
      });
    });

    describe('ámbitos (§8.3 y §8.4)', () => {
      const tabla: ElementoSimulado = {
        rol: 'table',
        hijos: [
          fila(parrafo('ana@ejemplo.test'), boton('Revocar')),
          fila(parrafo('luis@ejemplo.test'), boton('Revocar')),
        ],
      };

      it('en la fila de: la fila que contiene el texto', async () => {
        const sesion = await abrir([tabla]);
        await sesion.presionar(por('boton', 'Revocar'), enFila('luis@ejemplo.test'));
      });

      it('una fila que no existe dice cuál buscó', async () => {
        const sesion = await abrir([tabla]);
        await expect(
          sesion.presionar(por('boton', 'Revocar'), enFila('nadie@ejemplo.test')),
        ).rejects.toThrow(/en la fila de «nadie@ejemplo.test»/);
      });

      it('una sección va desde su encabezado hasta el próximo del mismo nivel', async () => {
        const sesion = await abrir([
          titulo('Invitaciones', 2),
          titulo('Sin aceptar', 3),
          boton('Reenviar'),
          titulo('Equipo', 2),
          boton('Quitar'),
        ]);
        await sesion.presionar(por('boton', 'Reenviar'), enSeccion('Invitaciones'));
        await expect(
          sesion.presionar(por('boton', 'Quitar'), enSeccion('Invitaciones')),
        ).rejects.toThrow(/No encontré/);
      });

      it('una región con nombre también es una sección', async () => {
        const sesion = await abrir([
          { rol: 'region', nombre: 'Datos del niño', hijos: [campo('Nombre')] },
          campo('Nombre del apoderado'),
        ]);
        await sesion.completar(por('campo', 'Nombre'), enSeccion('Datos del niño'), {
          tipo: 'texto',
          texto: 'Carlo',
        });
      });

      it('el aviso de confirmación: el diálogo abierto, sin título', async () => {
        const sesion = await abrir([
          boton('Aprobar'),
          { rol: 'dialog', nombre: '¿Aprobar?', hijos: [boton('Aprobar')] },
        ]);
        await sesion.presionar(por('boton', 'Aprobar'), {
          por: 'dialogo',
          texto: null,
          ambito: null,
        });
      });

      it('se anida y se lee de adentro hacia afuera', async () => {
        const sesion = await abrir([
          titulo('Sin aceptar', 2),
          {
            rol: 'list',
            hijos: [{ rol: 'listitem', hijos: [parrafo('x@ejemplo.test'), boton('Revocar')] }],
          },
          titulo('Aceptadas', 2),
          {
            rol: 'list',
            hijos: [{ rol: 'listitem', hijos: [parrafo('x@ejemplo.test'), boton('Revocar')] }],
          },
        ]);
        await sesion.presionar(
          por('boton', 'Revocar'),
          enFila('x@ejemplo.test', enSeccion('Aceptadas')),
        );
      });
    });

    describe('acciones', () => {
      it('completar y capturar el valor escrito de un campo', async () => {
        const sesion = await abrir([campo('Correo')]);
        await sesion.completar(por('campo', 'Correo'), null, { tipo: 'texto', texto: 'a@b.test' });
        expect(await sesion.capturar(por('campo', 'Correo'), null)).toBe('a@b.test');
      });

      it('capturar el texto visible de cualquier otro elemento', async () => {
        const sesion = await abrir([
          { rol: 'paragraph', texto: 'Código:', hijos: [parrafo('A-17')] },
        ]);
        expect(await sesion.capturar(por('texto', 'Código:'), null)).toBe('Código: A-17');
      });

      it('la fecha sin formato: AAAA-MM-DD en un campo nativo y DD-MM-AAAA en uno de texto', async () => {
        const sesion = await abrir([campo('Nacimiento', { tipo: 'fecha' }), campo('Bautizo')]);
        const fecha = { tipo: 'fecha', anio: 2026, mes: 3, dia: 7 } as const;
        await sesion.completar(por('campo', 'Nacimiento'), null, fecha);
        await sesion.completar(por('campo', 'Bautizo'), null, fecha);
        expect(await sesion.capturar(por('campo', 'Nacimiento'), null)).toBe('2026-03-07');
        expect(await sesion.capturar(por('campo', 'Bautizo'), null)).toBe('07-03-2026');
      });

      it('seleccionar una opción de una lista', async () => {
        const sesion = await abrir([
          { rol: 'combobox', nombre: 'Rol', opciones: ['Catequista', 'Secretaría'] },
        ]);
        await sesion.seleccionar(por('campo', 'Rol'), null, 'Catequista');
        expect(await sesion.capturar(por('campo', 'Rol'), null)).toBe('Catequista');
        await expect(sesion.seleccionar(por('campo', 'Rol'), null, 'Párroco')).rejects.toThrow(
          /no tiene la opción «Párroco»/,
        );
      });

      it('marcar y desmarcar casillas y opciones', async () => {
        const sesion = await abrir([
          { rol: 'checkbox', nombre: 'Acepto los términos' },
          { rol: 'radio', nombre: 'Mañana' },
        ]);
        await sesion.marcar(por('casilla', 'Acepto'), null);
        await sesion.desmarcar(por('casilla', 'Acepto'), null);
        await sesion.marcar(por('opcion', 'Mañana'), null);
      });

      it('presionar puede llevar a otra página', async () => {
        const sesion = await abrir(
          [{ rol: 'link', texto: 'Catequesis', alPresionar: { ir: `${INICIO}catequesis` } }],
          {
            [`${INICIO}catequesis`]: [titulo('Inscripción', 1)],
          },
        );
        await sesion.presionar(por('enlace', 'Catequesis'), null);
        await sesion.ver({ por: 'url', url: '/catequesis' }, null);
        await sesion.noVer({ por: 'url', url: '/admin' }, null);
        await sesion.ver(por('titulo', 'Inscripción'), null);
      });

      it('presionar puede mostrar un aviso', async () => {
        const sesion = await abrir([
          boton('Eliminar', { alPresionar: { mostrar: ['aviso'] } }),
          {
            rol: 'dialog',
            id: 'aviso',
            nombre: '¿Eliminar?',
            oculto: true,
            hijos: [boton('Confirmar')],
          },
        ]);
        await sesion.noVer({ por: 'dialogo', texto: '¿Eliminar?' }, null);
        await sesion.presionar(por('boton', 'Eliminar'), null);
        await sesion.presionar(por('boton', 'Confirmar'), {
          por: 'dialogo',
          texto: '¿Eliminar?',
          ambito: null,
        });
      });

      it('navegar por un menú presiona cada elemento de la ruta', async () => {
        const sesion = await abrir(
          [{ rol: 'link', texto: 'Mi parroquia', alPresionar: { ir: `${INICIO}parroquia` } }],
          {
            [`${INICIO}parroquia`]: [
              { rol: 'link', texto: 'El equipo', alPresionar: { ir: `${INICIO}equipo` } },
            ],
            [`${INICIO}equipo`]: [titulo('El equipo', 1)],
          },
        );
        await sesion.navegar({ por: 'menu', ruta: ['Mi parroquia', 'El equipo'] });
        await sesion.ver({ por: 'url', url: '/equipo' }, null);
      });

      it('los escapes: id de prueba y selector', async () => {
        const sesion = await abrir([
          boton('Guardar', { idDePrueba: 'guardar-1' }),
          boton('Guardar', { selector: '#guardar-2' }),
        ]);
        await sesion.presionar({ por: 'idDePrueba', id: 'guardar-1' }, null);
        await sesion.presionar({ por: 'css', selector: '#guardar-2' }, null);
      });

      it('un elemento con otro rol, por su rol y nombre', async () => {
        const sesion = await abrir([{ rol: 'tab', texto: 'Inscripciones' }]);
        await sesion.presionar({ por: 'rol', rol: 'tab', texto: 'Inscripciones' }, null);
      });

      it('capturar la pantalla devuelve una evidencia', async () => {
        const sesion = await abrir([titulo('Panel', 1)]);
        const evidencia = await sesion.capturarPantalla();
        expect(evidencia.bytes.length).toBeGreaterThan(0);
        await sesion.cerrar();
      });
    });

    describe('esperas (§11.1)', () => {
      it('espera a un elemento que aparece antes del plazo', async () => {
        const sesion = await abrir([
          parrafo('Listo'),
          { ...parrafo('Guardado'), apareceTras: PLAZO / 2 },
        ]);
        await sesion.esperar(por('texto', 'Guardado'), null);
        await sesion.presionar(por('texto', 'Guardado'), null);
      });

      it('falla si el elemento no aparece dentro del plazo', async () => {
        const sesion = await abrir([{ ...parrafo('Guardado'), apareceTras: PLAZO * 5 }]);
        await expect(sesion.ver(por('texto', 'Guardado'), null)).rejects.toThrow(
          /No encontré el texto «Guardado».*Esperé 1 s/,
        );
      });
    });
  });
}
