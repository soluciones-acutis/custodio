# Ejecutar con Playwright

- **Fecha:** domingo 29 de noviembre de 2026
- **Rama:** `feat/ejecutar-con-playwright`, sobre `feat/nucleo-ejecucion`
- **Entrega:** PR «Primera historia verde» (DSL-09, RNF-02)
- **Estado:** Implementado; falta correr HU-SUITE-001 contra el ambiente de pruebas.

El [núcleo de ejecución](nucleo-de-ejecucion.md) dejó el caso de uso y sus puertos probados con el motor simulado. Esta rama conecta ese núcleo con el mundo real: Playwright, el TOTP, las evidencias en disco, los valores desde las variables de entorno y `custodio ejecutar`. La meta es HU-SUITE-001 en verde contra el ambiente de pruebas.

## 1. Adaptadores

| Puerto | Adaptador | Decisión |
|---|---|---|
| `MotorDeNavegador` | `ejecuciones/infraestructura/motores/playwright/` | Chromium sin ventana. Un navegador por ejecución y un contexto nuevo por sesión, así cada escenario empieza sin cookies (aislado, §8.1 del documento técnico). |
| `GeneradorDeCodigos` | `ejecuciones/infraestructura/totp.ts` | RFC 6238 con `node:crypto`: HMAC-SHA1, 30 segundos, 6 dígitos. **La semilla va en base32**, que es lo que muestran las apps de autenticación y lo que guarda la Suite. Se prueba con los vectores del RFC. |
| `AlmacenDeEvidencias` | `ejecuciones/infraestructura/evidencias-en-disco.ts` | Escribe en `evidencias/<ejecución>/` y devuelve la ruta relativa. `evidencias/` va al `.gitignore`. |
| `BovedaDeSecretos` | `ambientes/infraestructura/variables-de-entorno.ts` | Lee la variable de entorno con el mismo nombre. |

**Las trazas de Playwright quedan desactivadas** (semana 4, §3.4). Registran lo que se escribe en cada campo, contraseñas incluidas, y redactarlas significa abrir un archivo comprimido con un formato que no es nuestro. Para depurar basta con la captura del fallo y el mensaje.

## 2. Cómo el adaptador cumple la especificación §8

| Regla | Con Playwright |
|---|---|
| Contiene, sin mayúsculas ni espacios repetidos; con `exactamente`, completo | Es lo que hace Playwright con `name` y con `getByText`, con y sin `exact`. Las tildes cuentan en los dos. |
| `campo` | `getByLabel`, restringido a elementos que se pueden escribir: así «la casilla» y «el campo» no se confunden. |
| Varias coincidencias | El adaptador cuenta los elementos **visibles** que calzan, y con más de uno falla con el mismo mensaje que el simulado. No usa «el primero». |
| `fila` y región con nombre | `getByRole('row' \| 'listitem').filter({ hasText })` y `getByRole('region' \| 'group' \| 'form', { name })`. |
| Sección por encabezado | Playwright no tiene un localizador para «el encabezado y lo que sigue hasta el próximo de su nivel». El adaptador marca esos elementos con un atributo propio mediante un script en la página y busca dentro de ellos. Se vuelve a marcar en cada intento, porque la página puede cambiar. |
| Esperas (§11.1) | El adaptador repite la búsqueda hasta el plazo, igual que el simulado, y después actúa con el tiempo que queda. Así la espera y el error de «varias coincidencias» son iguales en los dos motores. |

**La suite de contrato corre contra Playwright** con las mismas páginas: un ayudante de prueba convierte el formato neutral en HTML, con un `<script>` chico para `alPresionar` y `apareceTras`, y el contexto lo sirve con `route`, sin servidor.

## 3. `custodio ejecutar`

```
custodio ejecutar [rutas...] [selección] [--plazo <segundos>] [--motor playwright|simulado] [--sitio <archivo>] [--evidencias <carpeta>] [--json]
```

- **Valida y compila igual que `compilar`**, con la misma selección (DSL-15). Si hay errores, no ejecuta nada.
- **Exige un ambiente.** Sin él no se sabe qué nombres son secretos, y un secreto sin redactar es justo lo que RNF-01 prohíbe. `arranque/` arma la `FuenteDeValores`: un nombre declarado en `## Secretos` pasa por la `BovedaDeSecretos` y queda marcado como secreto; uno declarado en `## Variables` sale de la variable de entorno. Un nombre que no está declarado no se resuelve.
- **`--motor simulado --sitio <archivo.json>`** corre las historias contra un sitio en el formato neutral. Es lo que pide el guion de la demo («ejecutarla con Playwright y con el motor simulado»), y cuesta solo leer el JSON.
- **La salida legible** muestra cada paso con su archivo y línea a medida que termina, el mensaje y la captura de cada fallo, y un resumen al final. Con `--json`, el resultado completo en la salida estándar y nada más.

**Código de salida:** 1 si algún escenario está `fallida` o si una historia de criticidad `alta` tiene un escenario `incompleto` (§11.5); 0 en otro caso. Una `limpieza_fallida` sale en el resumen como advertencia, pero no cambia el código: la limpieza no oculta el resultado del escenario, y tampoco lo empeora (DSL-10). Con valores faltantes, sale con 2 (uso inválido), antes de abrir el navegador.

## 4. Los navegadores, dentro del proyecto

Chromium se descarga en **`.navegadores/`**, en la raíz del proyecto (en el `.gitignore`), con `npm run instalar-navegador`. Así todo lo que necesita Custodio queda en su carpeta y no en la común del usuario.

Playwright lee la carpeta de `PLAYWRIGHT_BROWSERS_PATH` al instalar **y al cargarse**, así que `src/arranque/navegadores.ts` la define antes de cualquier importación de Playwright (en `custodio.ts` y en el script de instalación), y `vitest.config.ts`, para las pruebas. Si alguien ya la tiene definida, se respeta la suya.

Descartado: `PLAYWRIGHT_BROWSERS_PATH=0`, que guarda el navegador dentro de `node_modules`: se borra con cada `npm ci` y hay que descargarlo de nuevo. Ocupa unos 750 MB descomprimido.

## 5. CI

El job «Pruebas» corre `npm run instalar-navegador -- --with-deps` antes de `npm test`, porque la suite de contrato corre contra Playwright en cada PR. `.navegadores/` queda en la caché de Actions, con la versión de Playwright en la clave. Ejecutar historias reales en CI llega en el PR «Historias, informes y CI».

## 6. Descartado

- **Dejar que Playwright espere solo** (`click` con su espera automática). Sus mensajes y su modo estricto no dicen cuántas coincidencias encontró ni sugieren un ámbito, y el contrato pide el mismo comportamiento en los dos motores.
- **Calcular los nombres accesibles con un script propio.** Sería reimplementar una especificación de la W3C; Playwright ya la cumple.
- **Correr `custodio ejecutar` sin ambiente, tratando todo como variable.** Dejaría los secretos sin redactar.
- **Un servidor HTTP local para la suite de contrato.** `route` sirve las páginas desde la memoria, sin puertos ni procesos aparte.

## 7. Lo que necesita de Acutis

HU-SUITE-001 en verde necesita el ambiente de pruebas con cuentas TOTP sembradas (plan de cierre, §5). Se corre con:

```
PARROQUIA=… DOMINIO_PRUEBAS=… USUARIO_secretaria=… CLAVE_secretaria=… TOTP_secretaria=… \
  npm run ejecutar -- historias/HU-SUITE-001.historia.md
```

Si el ambiente no está a tiempo, la alternativa sigue siendo la del documento técnico: una Suite local en Docker y el desvío documentado.
