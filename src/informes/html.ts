/**
 * El informe HTML, para personas no técnicas (SRV-07): la narrativa de cada
 * historia, cada escenario con su estado y su limpieza, cada paso y la captura
 * de cada fallo (diseño de «Informes y CI», §2).
 *
 * Un solo archivo, sin JavaScript y con las capturas incrustadas, para que
 * funcione al descargarlo de Actions o adjuntarlo a un correo.
 */
import type {
  ResultadoDeEscenario,
  ResultadoDeHistoria,
  ResultadoDePaso,
} from '../ejecuciones/index.ts';
import { cuentaComoFalla, ubicacion, type Captura, type EntradaDelInforme } from './entrada.ts';

const ESTADOS = {
  aprobada: 'Aprobado',
  fallida: 'Falló',
  incompleto: 'Incompleto',
} as const;

/** Cómo se cuentan en el resumen: en singular y en plural. */
const EN_RESUMEN = {
  aprobada: ['aprobado', 'aprobados'],
  fallida: ['fallido', 'fallidos'],
  incompleto: ['incompleto', 'incompletos'],
} as const;

const LIMPIEZAS = {
  limpia: 'Limpieza hecha',
  limpieza_fallida: 'La limpieza falló',
  limpieza_pendiente: 'Limpieza pendiente',
  no_ejecutada: 'Sin limpieza: no se ejecutó',
} as const;

const PASOS = { aprobado: '✓', fallido: '✗', omitido: '–' } as const;

const ESTILO = `
:root { --fondo: #fafaf9; --texto: #1c1917; --suave: #57534e; --borde: #e7e5e4; --tarjeta: #ffffff;
  --bien: #15803d; --mal: #b91c1c; --pausa: #a16207; color-scheme: light dark; }
@media (prefers-color-scheme: dark) { :root { --fondo: #1c1917; --texto: #f5f5f4; --suave: #a8a29e;
  --borde: #44403c; --tarjeta: #292524; --bien: #4ade80; --mal: #f87171; --pausa: #facc15; } }
* { box-sizing: border-box; }
body { margin: 0; padding: 24px 16px; background: var(--fondo); color: var(--texto);
  font: 16px/1.5 system-ui, sans-serif; }
main { max-width: 960px; margin: 0 auto; }
h1 { margin: 0 0 4px; font-size: 1.6rem; }
h2 { margin: 0; font-size: 1.25rem; }
h3 { margin: 0; font-size: 1.05rem; }
.suave { color: var(--suave); }
.resumen { display: flex; flex-wrap: wrap; gap: 8px; margin: 16px 0 32px; }
.historia { background: var(--tarjeta); border: 1px solid var(--borde); border-radius: 12px;
  padding: 20px; margin-bottom: 24px; }
.narrativa { margin: 8px 0 16px; }
.escenario { border-top: 1px solid var(--borde); padding-top: 16px; margin-top: 16px; }
.cabeza { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.marca { display: inline-block; padding: 2px 10px; border-radius: 999px; font-size: .85rem;
  border: 1px solid currentColor; }
.aprobada, .aprobado { color: var(--bien); }
.fallida, .fallido, .limpieza_fallida { color: var(--mal); }
.incompleto, .limpieza_pendiente, .no_ejecutada, .omitido { color: var(--pausa); }
.limpia { color: var(--suave); }
ol { padding-left: 0; list-style: none; margin: 12px 0 0; }
li { padding: 4px 0; }
code { font-size: .85rem; overflow-wrap: anywhere; }
.mensaje { margin: 4px 0 0 24px; color: var(--mal); }
img { display: block; max-width: 100%; margin: 8px 0 0 24px; border: 1px solid var(--borde); border-radius: 8px; }
pre { margin: 8px 0 0 24px; padding: 12px; overflow-x: auto; background: var(--fondo);
  border: 1px solid var(--borde); border-radius: 8px; font-size: .8rem; }
`;

export function informeHtml(entrada: EntradaDelInforme): string {
  const historias = entrada.resultado.historias;
  const escenarios = historias.flatMap((h) => h.escenarios);
  const contar = (estado: ResultadoDeEscenario['estado']): number =>
    escenarios.filter((e) => e.estado === estado).length;
  const resumen = (['aprobada', 'fallida', 'incompleto'] as const)
    .map(
      (estado) =>
        `<span class="marca ${estado}">${String(contar(estado))} ${contar(estado) === 1 ? EN_RESUMEN[estado][0] : EN_RESUMEN[estado][1]}</span>`,
    )
    .join('');
  return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Informe de Custodio</title>
<style>${ESTILO}</style>
</head>
<body>
<main>
<h1>Informe de Custodio</h1>
<p class="suave">${html(fechaLegible(entrada.fecha))} · ${String(historias.length)} historias · ${String(escenarios.length)} escenarios</p>
<div class="resumen">${resumen}</div>
${historias.map((h) => historia(h, entrada)).join('\n')}
</main>
</body>
</html>
`;
}

function historia(h: ResultadoDeHistoria, entrada: EntradaDelInforme): string {
  const narrativa = entrada.narrativas[h.id];
  const texto = narrativa
    ? `<p class="narrativa"><strong>Como</strong> ${html(narrativa.como)}, <strong>quiero</strong> ${html(narrativa.quiero)}, <strong>para</strong> ${html(narrativa.para)}.</p>`
    : '';
  return `<section class="historia">
<p class="suave">${html(h.id)} · criticidad ${h.criticidad} · <code>${html(h.archivo)}</code></p>
<h2>${html(h.titulo)}</h2>
${texto}
${h.escenarios.map((e) => escenario(h, e, entrada)).join('\n')}
</section>`;
}

function escenario(
  h: ResultadoDeHistoria,
  e: ResultadoDeEscenario,
  entrada: EntradaDelInforme,
): string {
  const critico = e.estado === 'incompleto' && cuentaComoFalla(e, h.criticidad);
  const notas = [
    e.mensaje ? `<p class="mensaje">${html(e.mensaje)}</p>` : '',
    e.estado === 'incompleto'
      ? `<p class="suave">No se ejecutó: la frase «${html(e.motivo ?? '?')}» todavía no tiene pasos.${critico ? ' Cuenta como falla porque la historia es crítica.' : ''}</p>`
      : '',
  ].join('');
  const limpieza =
    e.pasosDeLimpieza.length > 0
      ? `<p class="suave">Limpieza</p><ol>${e.pasosDeLimpieza.map((p) => paso(p, entrada)).join('')}</ol>`
      : '';
  return `<div class="escenario">
<div class="cabeza"><h3>${html(e.nombre)}</h3><span class="marca ${e.estado}">${ESTADOS[e.estado]}</span><span class="marca ${e.limpieza}">${LIMPIEZAS[e.limpieza]}</span></div>
${notas}
${e.pasos.length > 0 ? `<ol>${e.pasos.map((p) => paso(p, entrada)).join('')}</ol>` : ''}
${limpieza}
</div>`;
}

function paso(p: ResultadoDePaso, entrada: EntradaDelInforme): string {
  const tiempo = p.estado === 'omitido' ? 'omitido' : `${String(p.duracion)} ms`;
  const mensaje = p.mensaje ? `<p class="mensaje">${html(p.mensaje)}</p>` : '';
  const captura = p.evidencia ? capturaHtml(entrada.capturas.get(p.evidencia), p.evidencia) : '';
  return `<li><span class="${p.estado}">${PASOS[p.estado]}</span> ${html(p.accion)} · <code>${html(ubicacion(p))}</code> <span class="suave">(${tiempo})</span>${mensaje}${captura}</li>`;
}

function capturaHtml(captura: Captura | undefined, referencia: string): string {
  if (!captura) return `<p class="suave">Captura: <code>${html(referencia)}</code></p>`;
  if (captura.tipo === 'imagen') {
    return `<img alt="Captura de la pantalla al fallar" src="data:image/png;base64,${captura.base64}">`;
  }
  const bytes = Uint8Array.from(atob(captura.base64), (c) => c.charCodeAt(0));
  return `<pre>${html(new TextDecoder().decode(bytes))}</pre>`;
}

function fechaLegible(iso: string): string {
  const fecha = new Date(iso);
  return Number.isNaN(fecha.getTime())
    ? iso
    : fecha.toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
}

function html(texto: string): string {
  return texto
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}
