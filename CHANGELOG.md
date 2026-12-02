# Cambios

Todos los cambios importantes de Custodio. El formato sigue [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y las versiones, [Semantic Versioning](https://semver.org/lang/es/).

La versión de Custodio y la del lenguaje son independientes: Custodio 1.0.0 entiende historias escritas con el lenguaje `0.1.0` (especificación §14).

## [1.0.0] - 2026-12-04

La primera versión: una CLI que valida, compila y ejecuta las historias de usuario de la Suite Digital Acutis, corre en GitHub Actions y deja informes para quien escribe las historias, para CI y para personas no técnicas.

### El lenguaje

- Historias en Markdown legibles en GitHub (`.historia.md`), con un id estable, la narrativa Como / Quiero / Para y escenarios con fases DADO / CUANDO / ENTONCES / Y (DSL-01 a DSL-04). [#16]
- Frases base independientes de la herramienta: navegar, completar, seleccionar, marcar, presionar, esperar, ver, no ver y capturar (DSL-05). [#16]
- Los elementos se encuentran por rol, etiqueta o texto visible, con ámbitos de fila, sección y diálogo. Dos coincidencias nunca eligen «la primera» (DSL-06). [#16]
- Vocabularios de frases de negocio con parámetros, capturas y frases `pendiente` o `nativa` todavía sin pasos (DSL-07). [#16]
- Variables, secretos y capturas, declarados en un archivo de ambiente que tiene solo nombres (DSL-08). [#16]
- Segundo factor con códigos TOTP generados al ejecutar (DSL-09). [#16]
- Limpieza con semántica `finally` y `${PREFIJO}` único por escenario (DSL-10). [#16]
- Gramática formal en EBNF y JSON Schema del AST y del plan (DSL-11, DSL-14). [#16], [#25]

### Validar y compilar

- `custodio validar`: analizador escrito a mano que informa **todos** los problemas con su código, archivo, línea, columna y una sugerencia; salida legible y `--json` (DSL-11, DSL-12, SRV-12). [#19]
- Validación semántica: frases expandidas, ciclos, variables del ambiente, secretos fuera de lugar y escenarios incompletos. 21 casos inválidos cubren cada código de error (DSL-05 a DSL-08, DSL-12). [#25]
- `custodio compilar`: el plan de ejecución neutral, en JSON versionado, y la selección por `--id`, `--etiqueta`, `--producto` y `--criticidad` (DSL-14, DSL-15). [#25]

### Ejecutar

- El caso de uso `EjecutarPlan`, con sus puertos, la limpieza `finally`, la evidencia del primer fallo y la redacción de secretos en todo lo que sale (DSL-10, RNF-01). [#28]
- El motor simulado y la suite de contrato de los motores. [#28]
- El adaptador Playwright, que aprueba la misma suite de contrato que el simulado (DSL-06, RNF-02). [#29]
- TOTP según el RFC 6238, con la semilla en base32 (DSL-09). [#29]
- `custodio ejecutar`, con el avance de cada paso, un resumen, `--json`, `--plazo`, `--con-ventana` y el motor simulado (SRV-12). [#29]
- Chromium se instala dentro del proyecto, en `.navegadores/`, con `npm run instalar-navegador`. [#29]
- `--repeticiones <n>`: ejecuta la selección varias veces seguidas y muestra cuántas veces aprobó cada escenario, para medir la estabilidad (RNF-04).

### Informes y CI

- Informes JSON, JUnit, HTML autocontenido y un resumen en Markdown, con `--informes` (SRV-07). [#30]
- Workflow reutilizable de GitHub Actions y una regresión programada de lunes a viernes (SRV-13). [#30]
- Los valores del ambiente se buscan también en mayúsculas, como guarda GitHub sus secretos. [#30]

### Documentación

- [Manual del lenguaje](docs/manual-del-lenguaje.md) para quien escribe historias (RNF-09).
- [Guía de arquitectura](docs/arquitectura.md) con diagramas C4 (RNF-09).
- README con una demo que corre sin credenciales (`npm run demo`) y una sección para los evaluadores de Duoc UC.
- ADR-001 (stack), ADR-002 (arquitectura hexagonal organizada por propósito) y ADR-003 (analizador). [#1], [#19]
- `custodio --version`.

### Fuera de esta versión

Quedaron fuera del alcance en el plan de cierre, cada una con su issue `trabajo-futuro`: el formateador `custodio formatear` (DSL-13, #31), el servicio web con PostgreSQL y cola (SRV-01 a SRV-06, SRV-10, SRV-11, SRV-14, #32), la imagen Docker (#33), un segundo motor real (RNF-02, #34) y el AST parcial para editores (DSL-18, #35).

[1.0.0]: https://github.com/soluciones-acutis/custodio/releases/tag/v1.0.0
[#1]: https://github.com/soluciones-acutis/custodio/pull/1
[#16]: https://github.com/soluciones-acutis/custodio/pull/16
[#19]: https://github.com/soluciones-acutis/custodio/pull/19
[#25]: https://github.com/soluciones-acutis/custodio/pull/25
[#28]: https://github.com/soluciones-acutis/custodio/pull/28
[#29]: https://github.com/soluciones-acutis/custodio/pull/29
[#30]: https://github.com/soluciones-acutis/custodio/pull/30
