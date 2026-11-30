/**
 * El motor simulado: una página en memoria que cumple las reglas de la
 * especificación §8 (diseño de la semana 4, §3.5). Sirve para probar el núcleo
 * sin navegador y es el primer adaptador de la suite de contrato.
 *
 * Solo implementa lo que la suite de contrato prueba: no es un navegador.
 */
import type { Reloj } from '../../../../compartido/index.ts';
import type { Ambito, Localizador, ObjetivoMenu, ObjetivoUrl } from '../../../../lenguaje/index.ts';
import type {
  Evidencia,
  MotorDeNavegador,
  OpcionesDeSesion,
  SesionDeNavegador,
  ValorParaCampo,
} from '../../../aplicacion/puertos/motor-de-navegador.ts';
import type { ElementoSimulado, SitioSimulado } from './pagina.ts';

/** Cada cuánto se vuelve a mirar la página mientras se espera un objetivo. */
const INTERVALO = 100;

const CAMPOS = new Set(['textbox', 'combobox']);
const PRESIONABLES_DE_MENU = new Set(['link', 'button', 'menuitem', 'tab']);

export class MotorSimulado implements MotorDeNavegador {
  readonly #sitio: SitioSimulado;
  readonly #reloj: Reloj;

  constructor(sitio: SitioSimulado, reloj: Reloj) {
    this.#sitio = sitio;
    this.#reloj = reloj;
  }

  abrirSesion(opciones: OpcionesDeSesion): Promise<SesionDeNavegador> {
    return Promise.resolve(new SesionSimulada(this.#sitio, this.#reloj, opciones.plazo));
  }
}

/** Un elemento de la página cargada, con su estado. */
interface Nodo {
  readonly def: ElementoSimulado;
  readonly padre: Nodo | null;
  readonly hijos: Nodo[];
  oculto: boolean;
  valor: string;
  marcado: boolean;
}

class SesionSimulada implements SesionDeNavegador {
  readonly #sitio: SitioSimulado;
  readonly #reloj: Reloj;
  readonly #plazo: number;
  #url = 'about:blank';
  #raiz: Nodo = nodo({ rol: 'generic' }, null);
  #cargadaEn = 0;

  constructor(sitio: SitioSimulado, reloj: Reloj, plazo: number) {
    this.#sitio = sitio;
    this.#reloj = reloj;
    this.#plazo = plazo;
  }

  async navegar(destino: ObjetivoUrl | ObjetivoMenu): Promise<void> {
    if (destino.por === 'url') {
      this.#cargar(destino.url);
      return;
    }
    for (const parte of destino.ruta) {
      const destinoDelMenu = { por: 'texto', texto: parte } as const;
      const encontrado = await this.#unico(
        destinoDelMenu,
        null,
        (n) => PRESIONABLES_DE_MENU.has(n.def.rol) && coincide(nombreDe(n), parte, false),
      );
      this.#presionarNodo(encontrado);
    }
  }

  async completar(
    objetivo: Localizador,
    ambito: Ambito | null,
    valor: ValorParaCampo,
  ): Promise<void> {
    const campo = await this.#unico(objetivo, ambito);
    if (!CAMPOS.has(campo.def.rol)) throw new Error(`${describir(objetivo)} no es un campo.`);
    campo.valor =
      valor.tipo === 'texto'
        ? valor.texto
        : campo.def.tipo === 'fecha'
          ? `${String(valor.anio).padStart(4, '0')}-${dos(valor.mes)}-${dos(valor.dia)}`
          : `${dos(valor.dia)}-${dos(valor.mes)}-${String(valor.anio).padStart(4, '0')}`;
  }

  async seleccionar(objetivo: Localizador, ambito: Ambito | null, opcion: string): Promise<void> {
    const campo = await this.#unico(objetivo, ambito);
    const opciones = (campo.def.opciones ?? []).filter((o) => coincide(o, opcion, false));
    if (opciones.length !== 1) {
      throw new Error(
        opciones.length === 0
          ? `${describir(objetivo)} no tiene la opción «${opcion}».`
          : `${describir(objetivo)} tiene ${String(opciones.length)} opciones con «${opcion}»: escribe la opción completa.`,
      );
    }
    campo.valor = opciones[0] ?? '';
  }

  async marcar(objetivo: Localizador, ambito: Ambito | null): Promise<void> {
    const casilla = await this.#unico(objetivo, ambito);
    if (casilla.def.rol === 'radio') {
      for (const hermano of casilla.padre?.hijos ?? []) {
        if (hermano.def.rol === 'radio') hermano.marcado = false;
      }
    }
    casilla.marcado = true;
  }

  async desmarcar(objetivo: Localizador, ambito: Ambito | null): Promise<void> {
    (await this.#unico(objetivo, ambito)).marcado = false;
  }

  async presionar(objetivo: Localizador, ambito: Ambito | null): Promise<void> {
    this.#presionarNodo(await this.#unico(objetivo, ambito));
  }

  async esperar(objetivo: Localizador | ObjetivoUrl, ambito: Ambito | null): Promise<void> {
    await this.ver(objetivo, ambito);
  }

  async ver(objetivo: Localizador | ObjetivoUrl, ambito: Ambito | null): Promise<void> {
    if (objetivo.por === 'url') {
      await this.#hasta(
        () => this.#url.includes(objetivo.url),
        () => `La dirección es ${this.#url} y no contiene «${objetivo.url}».`,
      );
      return;
    }
    await this.#hasta(
      () => this.#buscar(objetivo, ambito).length > 0,
      () => `No encontré ${describir(objetivo, ambito)}.`,
    );
  }

  async noVer(objetivo: Localizador | ObjetivoUrl, ambito: Ambito | null): Promise<void> {
    if (objetivo.por === 'url') {
      await this.#hasta(
        () => !this.#url.includes(objetivo.url),
        () => `La dirección sigue conteniendo «${objetivo.url}».`,
      );
      return;
    }
    await this.#hasta(
      () => this.#buscar(objetivo, ambito).length === 0,
      () => `Sigo viendo ${describir(objetivo, ambito)}.`,
    );
  }

  async capturar(objetivo: Localizador, ambito: Ambito | null): Promise<string> {
    const encontrado = await this.#unico(objetivo, ambito);
    return CAMPOS.has(encontrado.def.rol) ? encontrado.valor : textoCompleto(encontrado);
  }

  capturarPantalla(): Promise<Evidencia> {
    const lineas = [`Dirección: ${this.#url}`];
    const volcar = (n: Nodo, sangria: string): void => {
      if (!this.#visible(n)) return;
      const nombre = nombreDe(n);
      const valor = CAMPOS.has(n.def.rol) ? ` = ${n.valor}` : '';
      const marcado = n.marcado ? ' [marcado]' : '';
      lineas.push(`${sangria}${n.def.rol}${nombre ? ` «${nombre}»` : ''}${valor}${marcado}`);
      for (const hijo of n.hijos) volcar(hijo, `${sangria}  `);
    };
    for (const hijo of this.#raiz.hijos) volcar(hijo, '');
    return Promise.resolve({ tipo: 'texto', bytes: new TextEncoder().encode(lineas.join('\n')) });
  }

  cerrar(): Promise<void> {
    return Promise.resolve();
  }

  // ── La página ─────────────────────────────────────────────────────────────

  #cargar(url: string): void {
    const pagina = this.#sitio.paginas[url];
    if (!pagina) throw new Error(`No pude abrir ${url}: la página no responde.`);
    this.#url = url;
    this.#raiz = nodo({ rol: 'generic', hijos: pagina }, null);
    this.#cargadaEn = this.#reloj.ahora();
  }

  #presionarNodo(n: Nodo): void {
    const regla = n.def.alPresionar;
    if (!regla) return;
    for (const id of regla.mostrar ?? []) for (const m of this.#porId(id)) m.oculto = false;
    for (const id of regla.ocultar ?? []) for (const m of this.#porId(id)) m.oculto = true;
    if (regla.ir) this.#cargar(regla.ir);
  }

  #porId(id: string): Nodo[] {
    return descendientes(this.#raiz).filter((n) => n.def.id === id);
  }

  #visible(n: Nodo): boolean {
    for (let actual: Nodo | null = n; actual; actual = actual.padre) {
      if (actual.oculto) return false;
      const tras = actual.def.apareceTras;
      if (tras !== undefined && this.#reloj.ahora() - this.#cargadaEn < tras) return false;
    }
    return true;
  }

  // ── Encontrar elementos (§8) ──────────────────────────────────────────────

  /** Los elementos visibles que calzan con el objetivo, dentro del ámbito. */
  #buscar(
    objetivo: Localizador,
    ambito: Ambito | null,
    calza: (n: Nodo) => boolean = (n) => calzaCon(n, objetivo),
  ): Nodo[] {
    const contenedores = ambito ? this.#contenedores(ambito) : [this.#raiz];
    const vistos = new Set<Nodo>();
    for (const c of contenedores) {
      for (const n of descendientes(c)) if (this.#visible(n) && calza(n)) vistos.add(n);
    }
    return [...vistos];
  }

  /** Dónde buscar, de afuera hacia adentro (§8.4): `ambito.ambito` contiene a `ambito`. */
  #contenedores(ambito: Ambito): Nodo[] {
    const afuera = ambito.ambito ? this.#contenedores(ambito.ambito) : [this.#raiz];
    const dentro = afuera.flatMap((c) => descendientes(c)).filter((n) => this.#visible(n));
    switch (ambito.por) {
      case 'fila':
        return dentro.filter(
          (n) =>
            (n.def.rol === 'row' || n.def.rol === 'listitem') &&
            coincide(textoCompleto(n), ambito.texto, false),
        );
      case 'dialogo':
        return dentro.filter(
          (n) =>
            n.def.rol === 'dialog' &&
            (ambito.texto === null || coincide(nombreDe(n), ambito.texto, false)),
        );
      case 'seccion':
        return dentro.flatMap((n) => {
          if (
            ['region', 'group', 'form'].includes(n.def.rol) &&
            coincide(n.def.nombre ?? '', ambito.texto, false)
          ) {
            return [n];
          }
          if (n.def.rol !== 'heading' || !coincide(nombreDe(n), ambito.texto, false)) return [];
          return seccionDe(n);
        });
    }
  }

  /** El único elemento que calza, esperando hasta el plazo (§8.2). */
  async #unico(
    objetivo: Localizador,
    ambito: Ambito | null,
    calza?: (n: Nodo) => boolean,
  ): Promise<Nodo> {
    let encontrados: Nodo[] = [];
    await this.#hasta(
      () => (encontrados = this.#buscar(objetivo, ambito, calza)).length > 0,
      () => `No encontré ${describir(objetivo, ambito)}.`,
    );
    if (encontrados.length > 1) {
      throw new Error(
        `Encontré ${String(encontrados.length)} coincidencias para ${describir(objetivo, ambito)}: ` +
          'usa un ámbito o «exactamente» para elegir una.',
      );
    }
    const [unico] = encontrados;
    if (!unico) throw new Error(`No encontré ${describir(objetivo, ambito)}.`);
    return unico;
  }

  /** Reintenta hasta que la condición se cumpla o venza el plazo (§11.1). */
  async #hasta(condicion: () => boolean, mensaje: () => string): Promise<void> {
    const inicio = this.#reloj.ahora();
    while (!condicion()) {
      const transcurrido = this.#reloj.ahora() - inicio;
      if (transcurrido >= this.#plazo) {
        throw new Error(`${mensaje()} Esperé ${segundos(this.#plazo)}.`);
      }
      await this.#reloj.esperar(Math.min(INTERVALO, this.#plazo - transcurrido));
    }
  }
}

// ── Ayudas ──────────────────────────────────────────────────────────────────

function nodo(def: ElementoSimulado, padre: Nodo | null): Nodo {
  const n: Nodo = {
    def,
    padre,
    hijos: [],
    oculto: def.oculto ?? false,
    valor: def.valor ?? '',
    marcado: def.marcado ?? false,
  };
  for (const hijo of def.hijos ?? []) n.hijos.push(nodo(hijo, n));
  return n;
}

function descendientes(n: Nodo): Nodo[] {
  return [n, ...n.hijos.flatMap(descendientes)];
}

function textoCompleto(n: Nodo): string {
  return [n.def.texto ?? '', ...n.hijos.map(textoCompleto)].filter(Boolean).join(' ');
}

/** El nombre accesible: el declarado, o el texto que muestra. */
function nombreDe(n: Nodo): string {
  return n.def.nombre ?? textoCompleto(n);
}

/** Un encabezado y lo que le sigue hasta el próximo de su nivel o superior (§8.3). */
function seccionDe(encabezado: Nodo): Nodo[] {
  const hermanos = encabezado.padre?.hijos ?? [encabezado];
  const nivel = encabezado.def.nivel ?? 1;
  const seccion = [encabezado];
  for (const n of hermanos.slice(hermanos.indexOf(encabezado) + 1)) {
    if (n.def.rol === 'heading' && (n.def.nivel ?? 1) <= nivel) break;
    seccion.push(n);
  }
  return seccion;
}

/**
 * La coincidencia de texto (§8.1): por defecto contiene, sin distinguir
 * mayúsculas ni contar los espacios repetidos; las tildes cuentan. Con
 * `exacto`, el texto completo, con mayúsculas.
 */
export function coincide(texto: string, buscado: string, exacto: boolean): boolean {
  const limpiar = (t: string): string => t.normalize('NFC').replace(/\s+/g, ' ').trim();
  if (exacto) return limpiar(texto) === limpiar(buscado);
  return limpiar(texto).toLocaleLowerCase('es').includes(limpiar(buscado).toLocaleLowerCase('es'));
}

const ROLES: Readonly<Record<string, readonly string[]>> = {
  boton: ['button'],
  enlace: ['link'],
  campo: ['textbox', 'combobox'],
  casilla: ['checkbox'],
  opcion: ['radio'],
  titulo: ['heading'],
};

function calzaCon(n: Nodo, objetivo: Localizador): boolean {
  const exacto = 'exacto' in objetivo && (objetivo.exacto ?? false);
  switch (objetivo.por) {
    case 'texto':
      return n.def.texto !== undefined && coincide(n.def.texto, objetivo.texto, exacto);
    case 'dialogo':
      return (
        n.def.rol === 'dialog' &&
        (objetivo.texto === null || coincide(nombreDe(n), objetivo.texto, exacto))
      );
    case 'rol':
      return n.def.rol === objetivo.rol && coincide(nombreDe(n), objetivo.texto, exacto);
    case 'idDePrueba':
      return n.def.idDePrueba === objetivo.id;
    case 'css':
      return n.def.selector === objetivo.selector;
    default:
      return (
        (ROLES[objetivo.por] ?? []).includes(n.def.rol) &&
        coincide(nombreDe(n), objetivo.texto, exacto)
      );
  }
}

const NOMBRES: Readonly<Record<string, string>> = {
  boton: 'el botón',
  enlace: 'el enlace',
  campo: 'el campo',
  casilla: 'la casilla',
  opcion: 'la opción',
  titulo: 'el título',
  texto: 'el texto',
};

/** El objetivo en palabras, como en la historia: «el botón "Guardar" en la fila de "x"». */
function describir(objetivo: Localizador, ambito: Ambito | null = null): string {
  let texto: string;
  switch (objetivo.por) {
    case 'dialogo':
      texto = objetivo.texto === null ? 'el aviso de confirmación' : `el aviso «${objetivo.texto}»`;
      break;
    case 'rol':
      texto = `el elemento con rol «${objetivo.rol}» y nombre «${objetivo.texto}»`;
      break;
    case 'idDePrueba':
      texto = `el elemento con id de prueba «${objetivo.id}»`;
      break;
    case 'css':
      texto = `el elemento con selector «${objetivo.selector}»`;
      break;
    default:
      texto = `${NOMBRES[objetivo.por] ?? 'el elemento'} «${objetivo.texto}»`;
  }
  for (let a = ambito; a; a = a.ambito) {
    if (a.por === 'fila') texto += ` en la fila de «${a.texto}»`;
    else if (a.por === 'seccion') texto += ` en «${a.texto}»`;
    else texto += a.texto === null ? ' en el aviso de confirmación' : ` en el aviso «${a.texto}»`;
  }
  return texto;
}

function dos(n: number): string {
  return String(n).padStart(2, '0');
}

function segundos(ms: number): string {
  return `${String(ms / 1000)} s`;
}
