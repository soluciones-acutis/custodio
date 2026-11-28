/**
 * Lo que comparten todos los motores: las reglas de la especificación §8 que
 * no dependen de la herramienta, y cómo se nombra un objetivo en un mensaje.
 * Así un fallo dice lo mismo con cualquier motor.
 */
import type { Ambito, Localizador } from '../../../lenguaje/index.ts';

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
export function describir(objetivo: Localizador, ambito: Ambito | null = null): string {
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
