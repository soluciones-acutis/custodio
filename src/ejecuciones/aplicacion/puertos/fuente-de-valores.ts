/**
 * De dónde salen los valores de las variables y los secretos. `EjecutarPlan`
 * no sabe qué es un ambiente: `arranque/` arma esta fuente con la declaración
 * del ambiente, las variables de entorno y la `BovedaDeSecretos` (diseño de la
 * semana 4, §3.2).
 */
export interface ValorDeAmbiente {
  readonly valor: string;
  readonly secreto: boolean;
}

export interface FuenteDeValores {
  /** `null` si no tiene un valor para ese nombre. */
  resolver(nombre: string): Promise<ValorDeAmbiente | null>;
}
