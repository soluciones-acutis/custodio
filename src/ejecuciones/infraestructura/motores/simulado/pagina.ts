/**
 * El formato neutral de las páginas de prueba (diseño del núcleo de ejecución,
 * §6): un árbol de elementos accesibles con reglas simples al presionar.
 *
 * El motor simulado lo usa directamente. La suite de contrato describe sus
 * páginas con él, y para Playwright un ayudante de prueba lo convierte en HTML,
 * así las páginas se escriben una sola vez. A propósito no tiene CSS ni
 * JavaScript de la página (diseño de la semana 4, §5).
 */

export type RolSimulado =
  | 'button'
  | 'link'
  | 'menuitem'
  | 'tab'
  | 'textbox'
  | 'combobox'
  | 'checkbox'
  | 'radio'
  | 'heading'
  | 'paragraph'
  | 'table'
  | 'row'
  | 'list'
  | 'listitem'
  | 'region'
  | 'group'
  | 'form'
  | 'dialog'
  | 'generic';

/** Lo que pasa al presionar un elemento. */
export interface ReglaAlPresionar {
  /** Abre otra página del sitio. */
  readonly ir?: string;
  /** Muestra u oculta los elementos con esos `id`. */
  readonly mostrar?: readonly string[];
  readonly ocultar?: readonly string[];
}

export interface ElementoSimulado {
  readonly rol: RolSimulado;
  /**
   * El nombre accesible cuando no sale del texto: la etiqueta de un campo, el
   * título de un diálogo o el nombre de una región.
   */
  readonly nombre?: string;
  /** El texto que muestra el propio elemento, sin contar sus hijos. */
  readonly texto?: string;
  /** Para las reglas `mostrar` y `ocultar`. */
  readonly id?: string;
  /** El nivel de un encabezado, de 1 a 6. */
  readonly nivel?: number;
  /** El tipo de un campo de texto: `fecha` es un `<input type="date">`. */
  readonly tipo?: 'texto' | 'fecha' | 'clave';
  readonly valor?: string;
  /** Las opciones de un `combobox`. */
  readonly opciones?: readonly string[];
  readonly marcado?: boolean;
  readonly oculto?: boolean;
  /** Milisegundos desde que se carga la página hasta que aparece. */
  readonly apareceTras?: number;
  readonly idDePrueba?: string;
  /** El único selector CSS que encuentra al elemento en el motor simulado. */
  readonly selector?: string;
  readonly alPresionar?: ReglaAlPresionar;
  readonly hijos?: readonly ElementoSimulado[];
}

/** Las páginas del sitio, por su URL completa. */
export interface SitioSimulado {
  readonly paginas: Readonly<Record<string, readonly ElementoSimulado[]>>;
}
