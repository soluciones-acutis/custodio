/**
 * API pública del módulo `ambientes`: los valores de las variables y los
 * secretos de cada ambiente. La declaración (qué nombres existen) es de
 * `lenguaje` (ADR-002).
 *
 * Los demás módulos solo importan desde este archivo (regla 4) y aquí nunca se
 * exportan implementaciones de infraestructura (regla 5).
 */
export type { BovedaDeSecretos } from './aplicacion/puertos/boveda-de-secretos.ts';
