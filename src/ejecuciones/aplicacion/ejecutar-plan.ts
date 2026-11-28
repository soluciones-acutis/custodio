/**
 * El caso de uso `EjecutarPlan` (diseño de la semana 4, §3.1, y del núcleo de
 * ejecución, §3): corre los planes con el motor que recibe y devuelve el
 * resultado de cada escenario y de su limpieza.
 *
 * Antes de abrir el navegador revisa que la `FuenteDeValores` tenga cada
 * variable del plan. Después, por cada escenario: genera su `${PREFIJO}`,
 * abre una sesión, ejecuta antecedentes y pasos, y en un `finally` ejecuta la
 * limpieza y cierra la sesión (DSL-10).
 */
import type { GeneradorDeIds, Reloj } from '../../compartido/index.ts';
import type { EscenarioDelPlan, Instruccion, Localizador, Plan } from '../../lenguaje/index.ts';
import { Redactor } from '../dominio/redactor.ts';
import {
  estadoSegunPasos,
  limpiezaSegunPasos,
  type ResultadoDeEjecucion,
  type ResultadoDeEscenario,
  type ResultadoDePaso,
} from '../dominio/resultado.ts';
import {
  formatearFecha,
  numeroDesde,
  prefijoDesde,
  ResolvedorDeValores,
} from '../dominio/valores.ts';
import { PREFIJO, sustituir, variablesDe } from '../dominio/variables.ts';
import { almacenRedactado, observadorRedactado } from './redaccion.ts';
import type {
  MotorDeNavegador,
  SesionDeNavegador,
  ValorParaCampo,
} from './puertos/motor-de-navegador.ts';
import type { AlmacenDeEvidencias } from './puertos/almacen-de-evidencias.ts';
import type { FuenteDeValores } from './puertos/fuente-de-valores.ts';
import type { GeneradorDeCodigos } from './puertos/generador-de-codigos.ts';
import type { ObservadorDeAvance } from './puertos/observador-de-avance.ts';

/** El plazo por defecto de cada acción (§11.1). */
export const PLAZO_POR_DEFECTO = 10_000;

export interface DependenciasDeEjecucion {
  readonly motor: MotorDeNavegador;
  readonly valores: FuenteDeValores;
  readonly evidencias: AlmacenDeEvidencias;
  readonly codigos: GeneradorDeCodigos;
  readonly observador: ObservadorDeAvance;
  readonly reloj: Reloj;
  readonly ids: GeneradorDeIds;
}

export interface OpcionesDeEjecucion {
  /** Cuánto espera cada acción a su objetivo, en milisegundos. */
  readonly plazo?: number;
}

/** Faltan valores para variables del plan: se informa antes de abrir el navegador. */
export class ValoresFaltantes extends Error {
  readonly nombres: readonly string[];

  constructor(nombres: readonly string[]) {
    super(
      `Faltan los valores de ${nombres.map((n) => `\${${n}}`).join(', ')}: ` +
        'defínelos como variables de entorno antes de ejecutar.',
    );
    this.name = 'ValoresFaltantes';
    this.nombres = nombres;
  }
}

/** Lo que vive mientras dura una ejecución. */
interface Ejecucion {
  readonly id: string;
  readonly valores: ReadonlyMap<string, string>;
  readonly redactor: Redactor;
  readonly resolvedor: ResolvedorDeValores;
  readonly evidencias: AlmacenDeEvidencias;
  readonly observador: ObservadorDeAvance;
  readonly plazo: number;
}

/** Lo que vive mientras dura un escenario. */
interface Contexto {
  readonly ejecucion: Ejecucion;
  readonly historia: string;
  readonly escenario: string;
  readonly prefijo: string;
  readonly capturas: Map<string, string>;
  numero: string | null;
  evidencias: number;
}

export class EjecutarPlan {
  readonly #d: DependenciasDeEjecucion;

  constructor(dependencias: DependenciasDeEjecucion) {
    this.#d = dependencias;
  }

  async ejecutar(
    planes: readonly Plan[],
    opciones: OpcionesDeEjecucion = {},
  ): Promise<ResultadoDeEjecucion> {
    const redactor = new Redactor();
    const valores = await this.#resolverValores(planes, redactor);
    const ejecucion: Ejecucion = {
      id: this.#d.ids.generar(),
      valores,
      redactor,
      resolvedor: new ResolvedorDeValores(this.#d.reloj, (s, i) => this.#d.codigos.codigo(s, i)),
      evidencias: almacenRedactado(this.#d.evidencias, redactor),
      observador: observadorRedactado(this.#d.observador, redactor),
      plazo: opciones.plazo ?? PLAZO_POR_DEFECTO,
    };
    const historias = [];
    for (const plan of planes) {
      const escenarios = [];
      for (const escenario of plan.escenarios) {
        const resultado = await this.#escenario(ejecucion, plan, escenario);
        ejecucion.observador.escenarioTerminado({
          historia: plan.historia.id,
          escenario: resultado,
        });
        escenarios.push(resultado);
      }
      historias.push({
        id: plan.historia.id,
        titulo: plan.historia.titulo,
        archivo: plan.historia.archivo,
        criticidad: plan.historia.criticidad,
        escenarios,
      });
    }
    return redactor.redactarTodo({ id: ejecucion.id, historias });
  }

  /**
   * Los valores de todas las variables del plan, menos `PREFIJO` y las
   * capturas. Si falta alguno, corta con todos los nombres que faltan.
   */
  async #resolverValores(
    planes: readonly Plan[],
    redactor: Redactor,
  ): Promise<ReadonlyMap<string, string>> {
    const nombres = new Set<string>();
    for (const plan of planes) {
      const instrucciones = plan.escenarios.flatMap((e) => [...e.instrucciones, ...e.limpieza]);
      const capturas = new Set(
        instrucciones.flatMap((i) => (i.valor?.tipo === 'captura' ? [i.valor.como] : [])),
      );
      for (const nombre of instrucciones.flatMap((i) => textosDe(i).flatMap(variablesDe))) {
        if (nombre !== PREFIJO && !capturas.has(nombre)) nombres.add(nombre);
      }
    }
    const valores = new Map<string, string>();
    const faltan: string[] = [];
    for (const nombre of nombres) {
      const resuelto = await this.#d.valores.resolver(nombre);
      if (!resuelto) {
        faltan.push(nombre);
        continue;
      }
      valores.set(nombre, resuelto.valor);
      if (resuelto.secreto) redactor.agregar(resuelto.valor);
    }
    if (faltan.length > 0) throw new ValoresFaltantes(faltan.sort());
    return valores;
  }

  async #escenario(
    ejecucion: Ejecucion,
    plan: Plan,
    escenario: EscenarioDelPlan,
  ): Promise<ResultadoDeEscenario> {
    const base = { nombre: escenario.nombre, linea: escenario.linea, motivo: escenario.motivo };
    if (escenario.estado === 'incompleto') {
      return {
        ...base,
        estado: 'incompleto',
        limpieza: 'no_ejecutada',
        mensaje: null,
        pasos: [],
        pasosDeLimpieza: [],
      };
    }
    const contexto: Contexto = {
      ejecucion,
      historia: plan.historia.id,
      escenario: escenario.nombre,
      prefijo: prefijoDesde(this.#d.ids.generar()),
      capturas: new Map(),
      numero: null,
      evidencias: 0,
    };

    let sesion: SesionDeNavegador;
    try {
      sesion = await this.#d.motor.abrirSesion({ plazo: ejecucion.plazo });
    } catch (error) {
      const pasos = escenario.instrucciones.map((i) => omitido(i));
      return {
        ...base,
        estado: 'fallida',
        limpieza: 'no_ejecutada',
        mensaje: `No se pudo abrir el navegador: ${mensajeDe(error)}`,
        pasos,
        pasosDeLimpieza: [],
      };
    }

    const pasos: ResultadoDePaso[] = [];
    const pasosDeLimpieza: ResultadoDePaso[] = [];
    try {
      // En el primer fallo, los pasos que siguen quedan omitidos (§3.1).
      for (const instruccion of escenario.instrucciones) {
        const fallo = pasos.some((p) => p.estado === 'fallido');
        const paso = fallo ? omitido(instruccion) : await this.#paso(sesion, instruccion, contexto);
        pasos.push(paso);
        this.#avisar(contexto, paso, false);
      }
    } finally {
      // La limpieza corre siempre y sigue después de un fallo (§3 del diseño).
      if (escenario.estado === 'ejecutable') {
        for (const instruccion of escenario.limpieza) {
          const paso = await this.#paso(sesion, instruccion, contexto);
          pasosDeLimpieza.push(paso);
          this.#avisar(contexto, paso, true);
        }
      }
      try {
        await sesion.cerrar();
      } catch {
        // Cerrar no cambia el resultado: los pasos ya terminaron.
      }
    }
    return {
      ...base,
      estado: estadoSegunPasos(pasos),
      limpieza:
        escenario.estado === 'limpieza_pendiente'
          ? 'limpieza_pendiente'
          : limpiezaSegunPasos(pasosDeLimpieza),
      mensaje: null,
      pasos,
      pasosDeLimpieza,
    };
  }

  #avisar(contexto: Contexto, paso: ResultadoDePaso, limpieza: boolean): void {
    contexto.ejecucion.observador.pasoTerminado({
      historia: contexto.historia,
      escenario: contexto.escenario,
      limpieza,
      paso,
    });
  }

  async #paso(
    sesion: SesionDeNavegador,
    instruccion: Instruccion,
    contexto: Contexto,
  ): Promise<ResultadoDePaso> {
    const inicio = this.#d.reloj.ahora();
    const base = { accion: instruccion.accion, origen: instruccion.origen };
    try {
      await this.#instruccion(sesion, instruccion, contexto);
      return {
        ...base,
        estado: 'aprobado',
        duracion: this.#d.reloj.ahora() - inicio,
        mensaje: null,
        evidencia: null,
      };
    } catch (error) {
      const duracion = this.#d.reloj.ahora() - inicio;
      return {
        ...base,
        estado: 'fallido',
        duracion,
        mensaje: mensajeDe(error),
        evidencia: await this.#evidencia(sesion, contexto),
      };
    }
  }

  /** La captura del fallo. Si no se puede tomar, el paso igual queda fallido. */
  async #evidencia(sesion: SesionDeNavegador, contexto: Contexto): Promise<string | null> {
    try {
      const evidencia = await sesion.capturarPantalla();
      contexto.evidencias += 1;
      const extension = evidencia.tipo === 'imagen' ? 'png' : 'txt';
      const nombre = `${contexto.ejecucion.id}/${contexto.historia}-${contexto.prefijo}${String(contexto.evidencias)}.${extension}`;
      return await contexto.ejecucion.evidencias.guardar(nombre, evidencia);
    } catch {
      return null;
    }
  }

  async #instruccion(
    sesion: SesionDeNavegador,
    instruccion: Instruccion,
    contexto: Contexto,
  ): Promise<void> {
    const texto = (t: string): string => sustituir(t, (n) => valorDe(n, contexto));
    const objetivo = resolverTextos(instruccion.objetivo, texto);
    const ambito = instruccion.ambito && resolverTextos(instruccion.ambito, texto);
    switch (instruccion.accion) {
      case 'navegar':
        if (objetivo.por !== 'url' && objetivo.por !== 'menu') throw objetivoInvalido(instruccion);
        return sesion.navegar(objetivo);
      case 'completar':
        return sesion.completar(
          localizador(objetivo, instruccion),
          ambito,
          await this.#valorParaCampo(instruccion, texto, contexto),
        );
      case 'seleccionar':
        if (instruccion.valor?.tipo !== 'texto') throw objetivoInvalido(instruccion);
        return sesion.seleccionar(
          localizador(objetivo, instruccion),
          ambito,
          texto(instruccion.valor.texto),
        );
      case 'marcar':
      case 'desmarcar':
      case 'presionar':
        return sesion[instruccion.accion](localizador(objetivo, instruccion), ambito);
      case 'esperar':
      case 'ver':
      case 'noVer':
        if (objetivo.por === 'menu') throw objetivoInvalido(instruccion);
        return sesion[instruccion.accion](objetivo, ambito);
      case 'capturar': {
        if (instruccion.valor?.tipo !== 'captura') throw objetivoInvalido(instruccion);
        const valor = await sesion.capturar(localizador(objetivo, instruccion), ambito);
        contexto.capturas.set(instruccion.valor.como, valor);
        return;
      }
    }
  }

  async #valorParaCampo(
    instruccion: Instruccion,
    texto: (t: string) => string,
    contexto: Contexto,
  ): Promise<ValorParaCampo> {
    const valor = instruccion.valor;
    switch (valor?.tipo) {
      case 'texto':
        return { tipo: 'texto', texto: texto(valor.texto) };
      case 'totp': {
        const codigo = await contexto.ejecucion.resolvedor.totp(texto(valor.secreto));
        // El código también es secreto mientras dura su ventana (§3.4).
        contexto.ejecucion.redactor.agregar(codigo);
        return { tipo: 'texto', texto: codigo };
      }
      case 'fecha': {
        const fecha = contexto.ejecucion.resolvedor.fecha();
        return valor.formato === null
          ? { tipo: 'fecha', ...fecha }
          : { tipo: 'texto', texto: formatearFecha(fecha, valor.formato) };
      }
      case 'unico':
        contexto.numero ??= numeroDesde(this.#d.ids.generar());
        return { tipo: 'texto', texto: contexto.numero };
      default:
        throw new Error(`El paso «${instruccion.accion}» no trae un valor para escribir.`);
    }
  }
}

function valorDe(nombre: string, contexto: Contexto): string | undefined {
  if (nombre === PREFIJO) return contexto.prefijo;
  return contexto.capturas.get(nombre) ?? contexto.ejecucion.valores.get(nombre);
}

/** Cada texto de una instrucción que puede tener variables. */
function textosDe(instruccion: Instruccion): string[] {
  const textos: string[] = [];
  const recorrer = (valor: unknown, clave: string): void => {
    if (typeof valor === 'string' && clave !== 'por' && clave !== 'tipo') textos.push(valor);
    else if (Array.isArray(valor)) for (const v of valor) recorrer(v, clave);
    else if (valor !== null && typeof valor === 'object') {
      for (const [k, v] of Object.entries(valor)) recorrer(v, k);
    }
  };
  recorrer(instruccion.objetivo, '');
  recorrer(instruccion.ambito, '');
  if (instruccion.valor?.tipo === 'texto') textos.push(instruccion.valor.texto);
  if (instruccion.valor?.tipo === 'totp') textos.push(instruccion.valor.secreto);
  return textos;
}

/** Una copia del objetivo o del ámbito con cada texto ya sin variables. */
function resolverTextos<T>(valor: T, texto: (t: string) => string): T {
  const recorrer = (v: unknown, clave: string): unknown => {
    if (typeof v === 'string') return clave === 'por' || clave === 'rol' ? v : texto(v);
    if (Array.isArray(v)) return v.map((x) => recorrer(x, clave));
    if (v !== null && typeof v === 'object') {
      return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, recorrer(x, k)]));
    }
    return v;
  };
  return recorrer(valor, '') as T;
}

function localizador(objetivo: Instruccion['objetivo'], instruccion: Instruccion): Localizador {
  if (objetivo.por === 'url' || objetivo.por === 'menu') throw objetivoInvalido(instruccion);
  return objetivo;
}

function objetivoInvalido(instruccion: Instruccion): Error {
  return new Error(
    `El plan tiene un «${instruccion.accion}» que no se puede ejecutar: compílalo de nuevo.`,
  );
}

function omitido(instruccion: Instruccion): ResultadoDePaso {
  return {
    accion: instruccion.accion,
    estado: 'omitido',
    duracion: 0,
    mensaje: null,
    origen: instruccion.origen,
    evidencia: null,
  };
}

function mensajeDe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
