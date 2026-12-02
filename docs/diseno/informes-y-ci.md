# Informes y CI

- **Fecha:** miércoles 2 de diciembre de 2026
- **Rama:** `feat/informes-y-ci`, sobre `feat/ejecutar-con-playwright`
- **Entrega:** PR «Historias, informes y CI» (SRV-12, SRV-13)
- **Estado:** Implementado; falta correr las historias reales contra el ambiente de pruebas.

`custodio ejecutar` ya corre historias y devuelve un resultado redactado. Esta rama lo convierte en documentos para tres públicos (ADR-002, «Qué es `informes`») y lo deja corriendo solo en GitHub Actions.

## 1. El módulo `informes`

**Es plano y puro**, como `lenguaje`: funciones `entrada → texto`, sin E/S, sin librerías y sin puertos. Llega su primer código, así que llega también su regla (ADR-002 lo dejó anotado): **`informes-sin-es`** en `dependency-cruiser`, con su caso en `test/arquitectura/reglas.test.ts`. Solo puede importar `compartido` y la API pública de `ejecuciones`.

**La entrada** es el resultado de la ejecución más lo que el resultado no trae:

| Dato | De dónde sale | Por qué no viene en el resultado |
|---|---|---|
| La narrativa (Como / Quiero / Para) | `arranque/` la copia del AST que ya leyó para compilar. | No hace falta para ejecutar, así que no entra en el plan: el plan es el contrato con los motores y no cambia por un informe. |
| Las capturas | `arranque/` lee los archivos de `evidencias/`. | El resultado guarda la referencia; leerla es E/S. |
| La fecha | `arranque/`, del `Reloj`. | — |

`informes` declara su propio tipo de narrativa, de tres campos, en vez de importar `lenguaje` (ADR-002: preferimos duplicar un tipo chico a acoplar módulos).

## 2. Los formatos

| Formato | Para quién | Decisiones |
|---|---|---|
| `resultado.json` | Otras herramientas | El `ResultadoDeEjecucion` tal cual, con su versión. |
| `junit.xml` | CI | Un `testsuite` por historia y un `testcase` por escenario. `fallida` es `<failure>` con el paso, la línea y el mensaje. `incompleto` es `<skipped>`, salvo en una historia de criticidad alta, donde es `<failure>` (§11.5). La limpieza va en `<properties>` y en `<system-out>`: no cambia el resultado del caso (DSL-10). |
| `informe.html` | Personas no técnicas | **Un solo archivo**, con las capturas incrustadas como `data:` y el CSS dentro, para que funcione al descargarlo de Actions o adjuntarlo a un correo. Muestra la narrativa, cada escenario con su estado y su limpieza, cada paso con su línea y la frase de la que salió, y la captura de cada fallo. Sin JavaScript y sin librería de plantillas: plantillas de texto con escape. |
| `resumen.md` | La página de la ejecución en Actions | Una tabla por historia para el resumen del job (`$GITHUB_STEP_SUMMARY`). Es lo que se ve sin descargar nada. |

**`custodio ejecutar --informes <carpeta>`** escribe los cuatro, también cuando algo falla. El código de salida no cambia.

## 3. GitHub Actions

Dos workflows:

- **`custodio.yml`, reutilizable** (`workflow_call`): lo puede llamar cualquier repositorio de Acutis con sus historias. Recibe las rutas, la selección y la versión de Custodio. Instala Chromium con caché, ejecuta, publica los informes y las evidencias como artefacto y escribe `resumen.md` en el resumen del job. Sale en rojo si `custodio ejecutar` sale en rojo.
- **`regresion.yml`**: llama al anterior con las historias de este repositorio, de lunes a viernes a las 7:00 de Chile (`schedule`) y a mano (`workflow_dispatch`). Corre solo si el repositorio tiene configurada la variable `DOMINIO_PRUEBAS`, para no fallar todos los días mientras no exista el ambiente.

**Los nombres de los secretos.** GitHub guarda los secretos en mayúsculas (`CLAVE_SECRETARIA`), y el ambiente declara `CLAVE_secretaria`. La semana 4 proponía mapear cada uno a mano en el workflow, pero un workflow reutilizable no sabe qué nombres usa cada repositorio. Se decide:

1. El workflow pasa al entorno **todos** los secretos y las variables del repositorio (`secrets: inherit`), salvo `GITHUB_TOKEN`. Siguen enmascarados en los registros, porque Actions los conoce como secretos.
2. La `FuenteDeValores` busca primero el nombre exacto y, si no está, **el mismo nombre en mayúsculas**. La especificación §9.1 lo dice.

Descartado: un archivo de mapeo por repositorio. Sería otra cosa que mantener, y la regla de las mayúsculas cubre todos los casos sin ambigüedad: dos nombres que difieren solo en mayúsculas ya son el mismo en Windows y en GitHub.

**Solo acciones oficiales** (`actions/checkout`, `setup-node`, `cache`, `upload-artifact`). Se descartan las acciones de terceros que muestran JUnit en el PR: el resumen del job muestra lo mismo sin darle a otra acción acceso a un job que tiene los secretos del ambiente.

## 4. Las historias reales

Con el ambiente de pruebas se pueden ejecutar **7 de las 12 historias**: HU-SUITE-001 y 002 completas, y 003, 004, 005, 010 y 011 con la limpieza pendiente (el endpoint de datos de prueba, issue #15, no llegó). El plan pide 5 en verde. Las otras 5 quedan `incompleto` hasta conocer las pantallas de sus frases `pendiente`.

Correrlas necesita el ambiente con cuentas TOTP sembradas y las credenciales en los secretos del repositorio. Este PR deja todo listo para eso; el verde contra la Suite se registra en el PR cuando se corra.
