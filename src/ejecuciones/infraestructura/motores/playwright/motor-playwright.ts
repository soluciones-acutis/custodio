/**
 * El motor Playwright: el adaptador real de `MotorDeNavegador` (diseño de
 * «Ejecutar con Playwright», §1 y §2). Aprueba la misma suite de contrato que
 * el motor simulado (RNF-02).
 *
 * Un navegador Chromium por motor y un contexto nuevo por sesión, así cada
 * escenario empieza sin cookies. Sin trazas: registran lo que se escribe en
 * cada campo, contraseñas incluidas.
 */
import { chromium, type Browser, type BrowserContext, type Locator, type Page } from 'playwright';
import type { Ambito, Localizador, ObjetivoMenu, ObjetivoUrl } from '../../../../lenguaje/index.ts';
import type {
  Evidencia,
  MotorDeNavegador,
  OpcionesDeSesion,
  SesionDeNavegador,
  ValorParaCampo,
} from '../../../aplicacion/puertos/motor-de-navegador.ts';
import { coincide, describir } from '../comun.ts';

export interface OpcionesDelMotorPlaywright {
  /** Con ventana, para mirar lo que hace; por defecto, sin ventana. */
  readonly conVentana?: boolean;
  /** Un navegador ya abierto, que el motor no cierra. Lo usan las pruebas. */
  readonly navegador?: Browser;
  /** Prepara cada contexto antes de abrir la página; las pruebas sirven ahí sus páginas. */
  readonly prepararContexto?: (contexto: BrowserContext) => Promise<void>;
}

export class MotorPlaywright implements MotorDeNavegador {
  readonly #opciones: OpcionesDelMotorPlaywright;
  #navegador: Promise<Browser> | null = null;

  constructor(opciones: OpcionesDelMotorPlaywright = {}) {
    this.#opciones = opciones;
  }

  async abrirSesion(opciones: OpcionesDeSesion): Promise<SesionDeNavegador> {
    this.#navegador ??= this.#opciones.navegador
      ? Promise.resolve(this.#opciones.navegador)
      : chromium.launch({ headless: !(this.#opciones.conVentana ?? false) });
    const contexto = await (await this.#navegador).newContext({ locale: 'es-CL' });
    await this.#opciones.prepararContexto?.(contexto);
    const pagina = await contexto.newPage();
    return new SesionPlaywright(contexto, pagina, opciones.plazo);
  }

  /** Cierra el navegador, si lo abrió el motor. */
  async cerrar(): Promise<void> {
    if (this.#navegador && !this.#opciones.navegador) await (await this.#navegador).close();
    this.#navegador = null;
  }
}

/** Dónde se busca: la página entera o los contenedores de un ámbito. */
type Raiz = Page | Locator;

/** Los elementos en los que se puede escribir, para que «el campo» no sea una casilla. */
const ESCRIBIBLE =
  'input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]):not([type=hidden]),' +
  ' textarea, select, [contenteditable=""], [contenteditable=true], [role=textbox], [role=combobox]';

const INTERVALO = 100;

/**
 * Lo poco del DOM que usan las funciones que corren en la página. El proyecto
 * no carga los tipos del DOM (no es código de navegador), así que se declaran
 * aquí.
 */
interface ElementoDelDom {
  readonly tagName: string;
  readonly nextElementSibling: ElementoDelDom | null;
  getAttribute(nombre: string): string | null;
  setAttribute(nombre: string, valor: string): void;
}

/**
 * Marca un encabezado y lo que le sigue hasta el próximo de su nivel o
 * superior (§8.3), con un atributo propio. Corre en la página.
 */
function marcarSeccion(encabezados: ElementoDelDom[], marca: string): void {
  const nivel = (e: ElementoDelDom): number | null => {
    const h = /^H([1-6])$/.exec(e.tagName);
    if (h) return Number(h[1]);
    return e.getAttribute('role') === 'heading' ? Number(e.getAttribute('aria-level') ?? 2) : null;
  };
  const marcar = (e: ElementoDelDom): void => {
    const antes = e.getAttribute('data-custodio-seccion');
    e.setAttribute('data-custodio-seccion', antes ? `${antes} ${marca}` : marca);
  };
  for (const encabezado of encabezados) {
    const propio = nivel(encabezado) ?? 6;
    marcar(encabezado);
    for (let n = encabezado.nextElementSibling; n; n = n.nextElementSibling) {
      const otro = nivel(n);
      if (otro !== null && otro <= propio) break;
      marcar(n);
    }
  }
}

/** Si el elemento guarda un valor escrito. Corre en la página. */
function esCampo(e: ElementoDelDom): boolean {
  return ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.tagName);
}

class SesionPlaywright implements SesionDeNavegador {
  readonly #contexto: BrowserContext;
  readonly #pagina: Page;
  readonly #plazo: number;
  #marcas = 0;

  constructor(contexto: BrowserContext, pagina: Page, plazo: number) {
    this.#contexto = contexto;
    this.#pagina = pagina;
    this.#plazo = plazo;
  }

  async navegar(destino: ObjetivoUrl | ObjetivoMenu): Promise<void> {
    if (destino.por === 'url') {
      try {
        await this.#pagina.goto(destino.url, { timeout: this.#plazo });
      } catch (error) {
        throw new Error(`No pude abrir ${destino.url}: ${primeraLinea(error)}`, { cause: error });
      }
      return;
    }
    for (const parte of destino.ruta) {
      const { elemento, resto } = await this.#unico(
        () =>
          Promise.resolve(
            MENU.map((rol) => this.#pagina.getByRole(rol, { name: parte })).reduce((a, b) =>
              a.or(b),
            ),
          ),
        `el elemento de menú «${parte}»`,
      );
      await this.#actuar(() => elemento.click({ timeout: resto }), `presionar «${parte}»`);
    }
  }

  async completar(
    objetivo: Localizador,
    ambito: Ambito | null,
    valor: ValorParaCampo,
  ): Promise<void> {
    const { elemento, resto } = await this.#unicoDe(objetivo, ambito);
    let texto: string;
    if (valor.tipo === 'texto') texto = valor.texto;
    else {
      const nativo = (await elemento.getAttribute('type')) === 'date';
      const [a, m, d] = [String(valor.anio).padStart(4, '0'), dos(valor.mes), dos(valor.dia)];
      texto = nativo ? `${a}-${m}-${d}` : `${d}-${m}-${a}`;
    }
    await this.#actuar(
      () => elemento.fill(texto, { timeout: resto }),
      `escribir en ${describir(objetivo, ambito)}`,
    );
  }

  async seleccionar(objetivo: Localizador, ambito: Ambito | null, opcion: string): Promise<void> {
    const { elemento, resto } = await this.#unicoDe(objetivo, ambito);
    const opciones = (await elemento.locator('option').allInnerTexts()).map((o) => o.trim());
    const elegidas = opciones.filter((o) => coincide(o, opcion, false));
    if (elegidas.length !== 1) {
      throw new Error(
        elegidas.length === 0
          ? `${describir(objetivo, ambito)} no tiene la opción «${opcion}».`
          : `${describir(objetivo, ambito)} tiene ${String(elegidas.length)} opciones con «${opcion}»: escribe la opción completa.`,
      );
    }
    const label = elegidas[0] ?? opcion;
    await this.#actuar(
      () => elemento.selectOption({ label }, { timeout: resto }),
      `elegir «${opcion}» en ${describir(objetivo, ambito)}`,
    );
  }

  async marcar(objetivo: Localizador, ambito: Ambito | null): Promise<void> {
    const { elemento, resto } = await this.#unicoDe(objetivo, ambito);
    await this.#actuar(
      () => elemento.check({ timeout: resto }),
      `marcar ${describir(objetivo, ambito)}`,
    );
  }

  async desmarcar(objetivo: Localizador, ambito: Ambito | null): Promise<void> {
    const { elemento, resto } = await this.#unicoDe(objetivo, ambito);
    await this.#actuar(
      () => elemento.uncheck({ timeout: resto }),
      `desmarcar ${describir(objetivo, ambito)}`,
    );
  }

  async presionar(objetivo: Localizador, ambito: Ambito | null): Promise<void> {
    const { elemento, resto } = await this.#unicoDe(objetivo, ambito);
    await this.#actuar(
      () => elemento.click({ timeout: resto }),
      `presionar ${describir(objetivo, ambito)}`,
    );
  }

  async esperar(objetivo: Localizador | ObjetivoUrl, ambito: Ambito | null): Promise<void> {
    await this.ver(objetivo, ambito);
  }

  async ver(objetivo: Localizador | ObjetivoUrl, ambito: Ambito | null): Promise<void> {
    if (objetivo.por === 'url') {
      await this.#hasta(
        () => Promise.resolve(this.#pagina.url().includes(objetivo.url)),
        () => `La dirección es ${this.#pagina.url()} y no contiene «${objetivo.url}».`,
      );
      return;
    }
    await this.#hasta(
      async () => (await (await this.#visibles(objetivo, ambito)).count()) > 0,
      () => `No encontré ${describir(objetivo, ambito)}.`,
    );
  }

  async noVer(objetivo: Localizador | ObjetivoUrl, ambito: Ambito | null): Promise<void> {
    if (objetivo.por === 'url') {
      await this.#hasta(
        () => Promise.resolve(!this.#pagina.url().includes(objetivo.url)),
        () => `La dirección sigue conteniendo «${objetivo.url}».`,
      );
      return;
    }
    await this.#hasta(
      async () => (await (await this.#visibles(objetivo, ambito)).count()) === 0,
      () => `Sigo viendo ${describir(objetivo, ambito)}.`,
    );
  }

  async capturar(objetivo: Localizador, ambito: Ambito | null): Promise<string> {
    const { elemento } = await this.#unicoDe(objetivo, ambito);
    if (await elemento.evaluate(esCampo as (e: unknown) => boolean)) return elemento.inputValue();
    return (await elemento.innerText()).replace(/\s+/g, ' ').trim();
  }

  async capturarPantalla(): Promise<Evidencia> {
    const bytes = await this.#pagina.screenshot({ fullPage: true });
    return { tipo: 'imagen', bytes: new Uint8Array(bytes) };
  }

  async cerrar(): Promise<void> {
    await this.#contexto.close();
  }

  // ── Encontrar elementos (§8) ──────────────────────────────────────────────

  /** El único elemento visible que calza, esperando hasta el plazo (§8.2). */
  async #unicoDe(objetivo: Localizador, ambito: Ambito | null) {
    return this.#unico(() => this.#localizar(objetivo, ambito), describir(objetivo, ambito));
  }

  async #unico(
    localizar: () => Promise<Locator>,
    descripcion: string,
  ): Promise<{ elemento: Locator; resto: number }> {
    const limite = Date.now() + this.#plazo;
    for (;;) {
      const visibles = (await localizar()).filter({ visible: true });
      const cuantos = await visibles.count();
      if (cuantos > 1) {
        throw new Error(
          `Encontré ${String(cuantos)} coincidencias para ${descripcion}: ` +
            'usa un ámbito o «exactamente» para elegir una.',
        );
      }
      if (cuantos === 1) return { elemento: visibles, resto: Math.max(limite - Date.now(), 1_000) };
      if (Date.now() >= limite) {
        throw new Error(`No encontré ${descripcion}. Esperé ${segundos(this.#plazo)}.`);
      }
      await this.#pagina.waitForTimeout(INTERVALO);
    }
  }

  async #visibles(objetivo: Localizador, ambito: Ambito | null): Promise<Locator> {
    return (await this.#localizar(objetivo, ambito)).filter({ visible: true });
  }

  /** Reintenta hasta que la condición se cumpla o venza el plazo (§11.1). */
  async #hasta(condicion: () => Promise<boolean>, mensaje: () => string): Promise<void> {
    const limite = Date.now() + this.#plazo;
    while (!(await condicion())) {
      if (Date.now() >= limite) throw new Error(`${mensaje()} Esperé ${segundos(this.#plazo)}.`);
      await this.#pagina.waitForTimeout(INTERVALO);
    }
  }

  async #localizar(objetivo: Localizador, ambito: Ambito | null): Promise<Locator> {
    const raiz = ambito ? await this.#ambito(ambito) : this.#pagina;
    return enRaiz(raiz, this.#pagina, (r) => this.#objetivo(r, objetivo));
  }

  #objetivo(r: Raiz, objetivo: Localizador): Locator {
    switch (objetivo.por) {
      case 'boton':
      case 'enlace':
      case 'casilla':
      case 'opcion':
      case 'titulo':
        return r.getByRole(ROLES[objetivo.por], {
          name: objetivo.texto,
          exact: objetivo.exacto ?? false,
        });
      case 'campo':
        return r
          .getByLabel(objetivo.texto, { exact: objetivo.exacto ?? false })
          .and(this.#pagina.locator(ESCRIBIBLE));
      case 'texto':
        return r.getByText(objetivo.texto, { exact: objetivo.exacto ?? false });
      case 'dialogo':
        return objetivo.texto === null
          ? r.getByRole('dialog')
          : r.getByRole('dialog', { name: objetivo.texto, exact: objetivo.exacto ?? false });
      case 'rol':
        return r.getByRole(objetivo.rol as Rol, {
          name: objetivo.texto,
          exact: objetivo.exacto ?? false,
        });
      case 'idDePrueba':
        return r.getByTestId(objetivo.id);
      case 'css':
        return r.locator(objetivo.selector);
    }
  }

  /** Los contenedores de un ámbito, de afuera hacia adentro (§8.4). */
  async #ambito(ambito: Ambito): Promise<Locator> {
    const afuera = ambito.ambito ? await this.#ambito(ambito.ambito) : this.#pagina;
    const dentro = (f: (r: Raiz) => Locator): Locator =>
      enRaiz(afuera, this.#pagina, f).filter({ visible: true });
    switch (ambito.por) {
      case 'fila':
        return dentro((r) =>
          r.getByRole('row').or(r.getByRole('listitem')).filter({ hasText: ambito.texto }),
        );
      case 'dialogo':
        return dentro((r) =>
          ambito.texto === null
            ? r.getByRole('dialog')
            : r.getByRole('dialog', { name: ambito.texto }),
        );
      case 'seccion': {
        const marca = `s${String(++this.#marcas)}`;
        await dentro((r) => r.getByRole('heading', { name: ambito.texto })).evaluateAll(
          marcarSeccion as (e: unknown[], m: string) => void,
          marca,
        );
        const regiones = dentro((r) =>
          r
            .getByRole('region', { name: ambito.texto })
            .or(r.getByRole('group', { name: ambito.texto }))
            .or(r.getByRole('form', { name: ambito.texto })),
        );
        return regiones.or(this.#pagina.locator(`[data-custodio-seccion~="${marca}"]`));
      }
    }
  }

  /** Corre una acción de Playwright y deja un mensaje para personas si falla. */
  async #actuar(accion: () => Promise<unknown>, que: string): Promise<void> {
    try {
      await accion();
    } catch (error) {
      throw new Error(`No pude ${que}: ${primeraLinea(error)}`, { cause: error });
    }
  }
}

type Rol = Parameters<Page['getByRole']>[0];

/** Lo que se presiona al navegar por un menú (§6). */
const MENU: readonly Rol[] = ['link', 'button', 'menuitem', 'tab'];

const ROLES = {
  boton: 'button',
  enlace: 'link',
  casilla: 'checkbox',
  opcion: 'radio',
  titulo: 'heading',
} as const satisfies Record<string, Rol>;

/**
 * Busca dentro de una raíz. Dentro de un ámbito cuenta también el contenedor
 * mismo: en una sección, el botón puede ser uno de los elementos marcados.
 */
function enRaiz(raiz: Raiz, pagina: Page, buscar: (r: Raiz) => Locator): Locator {
  if (raiz === pagina) return buscar(pagina);
  const contenedores = raiz as Locator;
  return buscar(contenedores).or(contenedores.and(buscar(pagina)));
}

function primeraLinea(error: unknown): string {
  const mensaje = error instanceof Error ? error.message : String(error);
  return (mensaje.split('\n')[0] ?? mensaje).replace(/^\w+\.\w+: /, '');
}

function dos(n: number): string {
  return String(n).padStart(2, '0');
}

function segundos(ms: number): string {
  return `${String(ms / 1000)} s`;
}
