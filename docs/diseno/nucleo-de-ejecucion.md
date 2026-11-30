# Núcleo de ejecución

- **Fecha:** sábado 28 de noviembre de 2026
- **Rama:** `feat/nucleo-ejecucion`
- **Entrega:** PR «Núcleo de ejecución» (DSL-10, RNF-01)
- **Estado:** Borrador, para revisión.

La forma del núcleo ya está decidida en el [diseño de la semana 4](semana-04.md) (§3): el caso de uso `EjecutarPlan`, sus puertos, los valores calculados, el `Redactor` y el motor simulado con su suite de contrato. Esta nota cubre solo lo que esa sección dejó abierto: el corte con el PR siguiente, la forma exacta de los puertos y del resultado, y los casos borde.

## 1. Qué entra y qué pasa a «Primera historia verde»

El criterio es el del plan de cierre: **este PR es todo lo que se prueba sin el mundo real**, con el motor simulado y dobles en memoria. Lo que necesita disco, criptografía, variables de entorno o un navegador va en el PR siguiente.

| Entra en este PR | Pasa a «Primera historia verde» |
|---|---|
| `EjecutarPlan` y los puertos de §3.2 (solo las interfaces) | El adaptador TOTP con `node:crypto` y los vectores del RFC 6238 |
| `ResolvedorDeValores`: ventana del TOTP, fecha, `${PREFIJO}` y número único | `AlmacenDeEvidencias` en disco y `BovedaDeSecretos` con variables de entorno |
| `Redactor` y sus decoradores, con la prueba de fuga | El armado en `arranque/`, `custodio ejecutar` y `--plazo` |
| Motor simulado y suite de contrato v1 | Playwright contra la misma suite |
| Los cambios de la especificación de la semana 4, §4 (todavía pendientes), más `no_ejecutada` en §11.5 (§4 de esta nota) | |
| La cobertura de 85 % en `ejecuciones/dominio` (RNF-03), que hoy solo se mide en `lenguaje` | |

## 2. Puertos

`Reloj` y `GeneradorDeIds` pasan a `compartido/` (hoy está vacío). Los demás se declaran en `ejecuciones/aplicacion/puertos/`.

| Puerto | Forma |
|---|---|
| `Reloj` | `ahora(): number` (ms) y `esperar(ms): Promise<void>`. Con `esperar` en el puerto, las pruebas del TOTP y de los plazos corren sin esperas reales. |
| `GeneradorDeIds` | `generar(): string` |
| `MotorDeNavegador` | `abrirSesion({ plazo }) → SesionDeNavegador` |
| `SesionDeNavegador` | Un método por acción del plan, con el `objetivo` y el `ambito` ya **sin variables**: `navegar`, `completar(obj, ámbito, valor)`, `seleccionar`, `marcar`, `desmarcar`, `presionar`, `esperar`, `ver`, `noVer`, `capturar → string`; más `capturarPantalla() → Evidencia` y `cerrar()`. Un fallo es una excepción con un mensaje para personas. |
| `FuenteDeValores` | `resolver(nombre) → Promise<{ valor, secreto } \| null>` |
| `GeneradorDeCodigos` | `codigo(semilla, instante) → string` |
| `AlmacenDeEvidencias` | `guardar(nombre, evidencia) → Promise<referencia>` |
| `ObservadorDeAvance` | `pasoTerminado(…)` y `escenarioTerminado(…)` |

**El valor de `completar`** llega al motor como `{ tipo: 'texto', texto }` o `{ tipo: 'fecha', anio, mes, dia }`. El TOTP, el número único y la fecha con formato llegan como texto. Solo la fecha sin formato llega como fecha, porque solo el motor sabe si el campo es nativo (especificación §6.3).

**Una evidencia** es `{ tipo: 'imagen' | 'texto', bytes }`. El motor simulado no tiene píxeles, así que su «captura» es un volcado en texto de la página.

## 3. Decisiones del caso de uso

- **Una ejecución recibe varios planes.** Los códigos TOTP usados se guardan por ejecución (semana 4, §3.3), y `custodio ejecutar` corre todas las historias seleccionadas en una sola ejecución.
- **Qué variables se revisan antes de abrir el navegador.** Los `${…}` del plan menos `PREFIJO` y los nombres que guarda algún `capturar` del mismo plan. Si la `FuenteDeValores` no tiene alguno, se lanza `ValoresFaltantes` con **todos** los nombres que faltan, no solo el primero. Los valores se resuelven una vez y el resto de la ejecución sustituye sin E/S.
- **`${PREFIJO}`** es `cus` + 4 caracteres del id + `-` (por ejemplo `cus7f3a-`). **El número único** son los primeros 8 caracteres hexadecimales de otro id, pasados a decimal. Hay un número por escenario: dos `un número único` en el mismo escenario dan el mismo valor.
- **El dominio no importa el puerto `GeneradorDeCodigos`** (la regla 1 no deja que el dominio importe la capa de aplicación). `ResolvedorDeValores` recibe la función `(semilla, instante) => string`, y `EjecutarPlan` le pasa la del puerto.
- **La limpieza sigue después de un fallo**: a diferencia del escenario, un paso de limpieza que falla no deja `omitido` a los siguientes. Los pasos de limpieza suelen borrar cosas independientes, y como son idempotentes, intentar todos deja menos datos sueltos en el ambiente. Cada fallo guarda su evidencia, y con uno solo la limpieza queda `limpieza_fallida`.

## 4. El resultado

| Nivel | Campos |
|---|---|
| Paso | `estado` (`aprobado`, `fallido` u `omitido`), `duracion` en ms, `mensaje`, `origen` y `evidencia` (referencia o `null`). |
| Escenario | `nombre`, `estado` (`aprobada`, `fallida` o `incompleto`), `limpieza` (`limpia`, `limpieza_fallida`, `limpieza_pendiente` o `no_ejecutada`), sus pasos y los de la limpieza. |
| Ejecución | Un bloque por historia, con su id y sus escenarios. |

**`no_ejecutada`** es un valor nuevo de la limpieza: no corrió porque el escenario no llegó a abrir una sesión, sea porque está `incompleto` o porque el motor no pudo abrirla. No se informa como `limpia`, porque no se comprobó nada. Tampoco es `null`: un valor con nombre se lee solo en los informes JSON, JUnit y HTML, y en la especificación (§11.5) queda en la misma tabla que los demás.

**`ejecuciones/dominio` no importa `lenguaje`** (regla 7), así que el `origen` del resultado es una copia del tipo pequeño del plan (archivo, línea, columna y `via`), como pide el ADR-002 para los tipos de valor.

## 5. Redacción

Los decoradores redactan el texto que sale por cada puerto: los mensajes del `ObservadorDeAvance`, el nombre de cada evidencia, los bytes de una evidencia de tipo `texto` y todo el resultado. **Una evidencia de tipo `imagen` no se puede redactar.** RNF-07 pide redacción «en registros y evidencias», así que esto es un desvío y se dice como tal: las capturas de Playwright muestran los campos de contraseña enmascarados, el código TOTP ya venció cuando alguien ve la captura, y lo demás que aparece en pantalla es lo que ve cualquier usuario de la aplicación. Las trazas de Playwright sí traen el texto escrito: se deciden en el PR siguiente (semana 4, §3.4).

## 6. Motor simulado y suite de contrato

- **La suite de contrato describe sus páginas en un formato neutral**: un árbol de elementos (rol, nombre, texto, nivel de encabezado, tipo de campo, visible) con reglas al presionar (ir a otra URL, mostrar u ocultar elementos). El simulado lo usa directamente; en «Primera historia verde», un ayudante de prueba lo convierte en HTML para Playwright. Así las páginas se escriben una sola vez.
- **Las esperas** se prueban con elementos que aparecen después de un retraso. El simulado reintenta hasta el `plazo` con el `Reloj` que recibe, así que sus pruebas no esperan de verdad.
- **Lo que cubre la v1** es §8 de la especificación: contiene frente a `exactamente`, mayúsculas y espacios, tildes, varias coincidencias por acción, los tres ámbitos anidados, `navegar` por menú y `capturar` de un campo y de un texto.

## 7. Descartado

- **Un `Resultado<T, E>` en vez de la excepción `ValoresFaltantes`.** Es el único error esperado del caso de uso, y la CLI lo captura en un solo lugar. Se revisa si aparece un segundo.
- **Una sesión con primitivas** (`esperarVisible`, `estaVisible`, `urlActual`, como el ejemplo orientativo del documento técnico, §8.1). Dejaría las reglas de §8 en un solo lugar, pero cada adaptador perdería sus esperas propias y el núcleo tendría que consultar la página una y otra vez. Se mantiene un método por acción (semana 4, §3.2), y la suite de contrato es la que asegura que todos los adaptadores cumplen §8.
- **Que el motor simulado lea HTML.** Sería un navegador a medias, que es justo el riesgo que nombra la semana 4 (§5).
- **Redactar los bytes de las imágenes.** Reemplazar bytes dentro de un PNG lo corrompe, y el secreto no está ahí como texto.
- **Detener la limpieza en su primer fallo**, como el escenario. Dejaría sin borrar lo que los pasos siguientes sí podían borrar.
