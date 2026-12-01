/**
 * Convierte las páginas del formato neutral en HTML, para correr la suite de
 * contrato contra un navegador real (diseño de «Ejecutar con Playwright», §2).
 * Un `<script>` chico hace lo de `alPresionar` y `apareceTras`.
 */
import type {
  ElementoSimulado,
  SitioSimulado,
} from '../../src/ejecuciones/infraestructura/motores/simulado/pagina.ts';

const SCRIPT = `
for (const e of document.querySelectorAll('[data-aparece]')) {
  setTimeout(() => { e.hidden = false; }, Number(e.dataset.aparece));
}
document.addEventListener('click', (evento) => {
  const e = evento.target.closest('[data-al-presionar]');
  if (!e) return;
  evento.preventDefault();
  const regla = JSON.parse(e.dataset.alPresionar);
  for (const id of regla.mostrar || []) document.getElementById(id).hidden = false;
  for (const id of regla.ocultar || []) document.getElementById(id).hidden = true;
  if (regla.ir) location.href = regla.ir;
});`;

export function paginaHtml(elementos: readonly ElementoSimulado[]): string {
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Prueba</title></head><body>${elementos.map((e) => html(e)).join('')}<script>${SCRIPT}</script></body></html>`;
}

export function paginasHtml(sitio: SitioSimulado): ReadonlyMap<string, string> {
  return new Map(
    Object.entries(sitio.paginas).map(([url, elementos]) => [url, paginaHtml(elementos)]),
  );
}

const escapar = (t: string): string =>
  t
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

/** Los atributos que van en el elemento mismo. */
function atributos(e: ElementoSimulado): string {
  const id = e.id ?? (e.selector?.startsWith('#') ? e.selector.slice(1) : undefined);
  if (e.selector && !e.selector.startsWith('#')) {
    throw new Error(`El ayudante solo convierte selectores #id, no «${e.selector}».`);
  }
  return [
    id ? ` id="${escapar(id)}"` : '',
    e.idDePrueba ? ` data-testid="${escapar(e.idDePrueba)}"` : '',
    e.alPresionar ? ` data-al-presionar="${escapar(JSON.stringify(e.alPresionar))}"` : '',
  ].join('');
}

/** Lo que oculta: va en el elemento de afuera (en un campo, su etiqueta). */
function visibilidad(e: ElementoSimulado): string {
  if (e.apareceTras !== undefined) return ` hidden data-aparece="${String(e.apareceTras)}"`;
  return e.oculto ? ' hidden' : '';
}

function html(e: ElementoSimulado, fila = false): string {
  const a = atributos(e);
  const v = visibilidad(e);
  const texto = escapar(e.texto ?? '');
  const hijos = (e.hijos ?? []).map((h) => html(h, e.rol === 'row')).join('');
  const nombre = escapar(e.nombre ?? '');
  const etiqueta = e.nombre ? ` aria-label="${nombre}"` : '';
  let resultado: string;
  switch (e.rol) {
    case 'button':
      resultado = `<button type="button"${a}${v}>${texto}${hijos}</button>`;
      break;
    case 'link':
      resultado = `<a href="#"${a}${v}>${texto}${hijos}</a>`;
      break;
    case 'menuitem':
    case 'tab':
      resultado = `<div role="${e.rol}" tabindex="0"${a}${v}>${texto}${hijos}</div>`;
      break;
    case 'textbox': {
      const tipo = e.tipo === 'fecha' ? 'date' : e.tipo === 'clave' ? 'password' : 'text';
      resultado = `<label${v}>${nombre} <input type="${tipo}" value="${escapar(e.valor ?? '')}"${a}></label>`;
      break;
    }
    case 'combobox': {
      const opciones = (e.opciones ?? []).map((o) => `<option>${escapar(o)}</option>`).join('');
      resultado = `<label${v}>${nombre} <select${a}><option value=""></option>${opciones}</select></label>`;
      break;
    }
    case 'checkbox':
    case 'radio':
      resultado = `<label${v}><input type="${e.rol}" name="grupo"${e.marcado ? ' checked' : ''}${a}> ${nombre}</label>`;
      break;
    case 'heading': {
      const n = String(e.nivel ?? 1);
      resultado = `<h${n}${a}${v}>${texto}${hijos}</h${n}>`;
      break;
    }
    case 'table':
      resultado = `<table${a}${v}><tbody>${hijos}</tbody></table>`;
      break;
    case 'row':
      resultado = `<tr${a}${v}>${texto ? `<td>${texto}</td>` : ''}${hijos}</tr>`;
      break;
    case 'list':
      resultado = `<ul${a}${v}>${texto}${hijos}</ul>`;
      break;
    case 'listitem':
      resultado = `<li${a}${v}>${texto}${hijos}</li>`;
      break;
    case 'region':
      resultado = `<section${etiqueta}${a}${v}>${texto}${hijos}</section>`;
      break;
    case 'form':
      resultado = `<form${etiqueta}${a}${v}>${texto}${hijos}</form>`;
      break;
    case 'group':
    case 'dialog':
      resultado = `<div role="${e.rol}"${etiqueta}${a}${v}>${texto}${hijos}</div>`;
      break;
    case 'paragraph':
    case 'generic':
      resultado = `<div${a}${v}>${texto}${hijos}</div>`;
      break;
  }
  return fila ? `<td>${resultado}</td>` : resultado;
}
