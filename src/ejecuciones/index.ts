/**
 * API pública del módulo `ejecuciones`: correr planes de ejecución a través del
 * puerto `MotorDeNavegador` y devolver sus resultados.
 *
 * Los demás módulos solo importan desde este archivo (regla 4) y aquí nunca se
 * exportan implementaciones de infraestructura, como los motores (regla 5).
 */
export {
  EjecutarPlan,
  PLAZO_POR_DEFECTO,
  ValoresFaltantes,
  type DependenciasDeEjecucion,
  type OpcionesDeEjecucion,
} from './aplicacion/ejecutar-plan.ts';
export type * from './aplicacion/puertos/motor-de-navegador.ts';
export type * from './aplicacion/puertos/almacen-de-evidencias.ts';
export type * from './aplicacion/puertos/fuente-de-valores.ts';
export type * from './aplicacion/puertos/generador-de-codigos.ts';
export type * from './aplicacion/puertos/observador-de-avance.ts';
export type * from './dominio/resultado.ts';
export { OCULTO } from './dominio/redactor.ts';
