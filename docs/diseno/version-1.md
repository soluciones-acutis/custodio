# Versión 1.0.0

- **Fecha:** miércoles 2 de diciembre de 2026
- **Rama:** `feat/version-1`, sobre `feat/informes-y-ci`
- **Entrega:** PR «v1.0.0» del viernes 4 de diciembre (RNF-04, RNF-09)
- **Estado:** Implementado. Falta correr las 20 corridas contra el ambiente de pruebas y publicar el release al fusionar.

Con «Historias, informes y CI», Custodio valida, compila y ejecuta historias, escribe informes y corre en GitHub Actions. Esta rama cierra la práctica. Agrega lo que falta para medir la estabilidad, documenta el proyecto para sus tres públicos (autores de historias, quien lo mantenga y los evaluadores de Duoc) y publica la versión.

## 1. Los criterios de terminado

El plan de cierre (§6) tiene diez criterios. Esta rama completa los que dependen de nosotros:

| Criterio | Dónde queda |
|---|---|
| `validar`, `compilar` y `ejecutar` de punta a punta, con `--json` | Hecho en los PR anteriores. |
| Los casos inválidos con su línea y su columna | Hecho: 21 casos (especificación §13). |
| Playwright y el simulado aprueban la misma suite de contrato | Hecho: 26 de 26. |
| 5 historias reales verdes, con 20 de 20 corridas | **§2**: `--repeticiones`. Correrlo necesita el ambiente de pruebas de Acutis. |
| El workflow ejecuta y publica los informes | Hecho en «Informes y CI». Se prueba en GitHub con el ambiente. |
| Ningún secreto en informes, evidencias ni registros | Hecho: el `Redactor` y su prueba de fuga. |
| Manual del DSL, guía de arquitectura con C4 y README | **§4.** |
| Release v1.0.0 con su CHANGELOG | **§5.** |
| Cada pieza fuera del alcance tiene su issue `trabajo-futuro` | **§6.** |
| El informe final de práctica para Duoc | Fuera del repositorio: se escribe aparte. |

## 2. Estabilidad: `--repeticiones` (RNF-04)

«20 de 20 corridas sin fallos intermitentes» tiene que ser algo que se pueda pedir y leer, no veinte ejecuciones a mano. **`custodio ejecutar --repeticiones <n>`** ejecuta la misma selección `n` veces seguidas, entre 1 y 100.

- **Cada corrida es una ejecución completa:** su propio id, sus propios `${PREFIJO}` y su limpieza. El navegador se abre una vez y cada escenario ya tiene su contexto nuevo, así que las corridas no comparten estado.
- **La salida:** con `n > 1` no se muestra cada paso, sino una línea por corrida («Corrida 3 de 20: 7 aprobados, 0 fallidos, 5 incompletos»). Al final viene una tabla con cuántas veces aprobó cada escenario. Un escenario es **intermitente** si aprobó en unas corridas y falló en otras: eso es lo que RNF-04 prohíbe.
- **El código de salida** es 0 solo si todas las corridas aprobaron.
- **Los informes** son de la primera corrida que no aprobó o, si todas aprobaron, de la última. Es la que vale la pena mirar. `resumen.md` agrega la tabla de estabilidad, así que el resumen del job en Actions muestra el 20 de 20.
- **`--json`** escribe `{ "corridas": [...] }` con los `n` resultados.

La tabla de estabilidad la calcula `informes` (`estabilidad(resultados)`), que es puro, como el resto del módulo. La CLI y el resumen en Markdown la muestran cada uno a su manera.

**En GitHub Actions**, `regresion.yml` recibe la entrada `repeticiones` al lanzarlo a mano. La corrida programada sigue siendo una sola: veinte corridas cada mañana serían carga innecesaria para el ambiente de pruebas.

Descartado:

- **Un bucle en el workflow.** Cada corrida pisaría los informes de la anterior, y nadie sumaría el resultado.
- **Una matriz de 20 jobs en paralelo.** Mide otra cosa: la carga sobre la Suite y las cuentas TOTP compartidas (especificación §15), no la estabilidad de una historia.
- **Reintentar los pasos que fallan.** Esconde justo las intermitencias que RNF-04 pide detectar.

## 3. Una demo que corre sin credenciales

Las historias de la Suite necesitan el ambiente de Acutis. Un evaluador o alguien nuevo en el proyecto tiene que poder ver Custodio funcionando en cinco minutos. **`ejemplos/demo/`** trae una historia, un vocabulario, un ambiente y su sitio:

- **`sitio/`**: dos páginas HTML estáticas, entrar y el panel. El formulario de entrar es un `<form>` que lleva al panel, sin JavaScript ni servidor.
- **`sitio.json`**: las mismas páginas en el formato del motor simulado.

**`npm run demo`** ejecuta la historia con Playwright, contra las páginas HTML abiertas como `file://`. **`npm run demo -- --motor simulado`** la ejecuta sin navegador. Los dos escriben los informes en `ejemplos/demo/informes/`. Los valores de la demo (el sitio, el usuario y una clave de mentira) los pone el script `src/arranque/demo.ts`, que llama a `custodio ejecutar` con ellos. Un evaluador no tiene que definir variables de entorno, y la clave sigue saliendo como `••••` en la salida, igual que un secreto real.

Una prueba de la CLI ejecuta la demo con el motor simulado en cada PR, así que no se puede romper sin que se note. Como `ejecutar` valida antes de ejecutar, la misma prueba revisa que la historia de la demo siga siendo válida.

Descartado:

- **Un servidor local para la demo.** `file://` basta para dos páginas y un formulario, y no deja procesos abiertos.
- **Generar el HTML desde `sitio.json`.** El generador de la suite de contrato es código de prueba. Dos archivos HTML escritos a mano se leen mejor en una demo.

## 4. La documentación (RNF-09)

| Documento | Para quién | Qué tiene |
|---|---|---|
| `docs/manual-del-lenguaje.md` | Quien escribe historias | Una guía para aprender, no una referencia: la primera historia paso a paso, las frases base con ejemplos, variables y secretos, vocabularios, limpieza, cómo leer un diagnóstico y los errores más comunes. Remite a la especificación para el detalle. |
| `docs/arquitectura.md` | Quien mantenga Custodio | La guía C4: contexto, contenedores y componentes, el recorrido de una historia de punta a punta, los puertos y sus adaptadores, y cómo agregar un motor o un formato de informe. Remite a los ADR para el porqué. |
| `README.md` | Quien llega al repositorio, y los evaluadores de Duoc | Qué es, la demo en cinco minutos, cómo usarlo, y para los evaluadores: qué se entregó, cómo comprobarlo, el mapa de requisitos y los desvíos del plan. |
| `CONTRIBUTING.md` | Quien contribuya | Se actualiza: ramas por funcionalidad (`feat/…`) y nota de diseño antes del código, como se trabajó desde el plan de cierre. |
| `CHANGELOG.md` | Todos | La versión 1.0.0 en el formato de *Keep a Changelog*. |

**Los diagramas C4 van en Mermaid**, dentro del Markdown: GitHub los dibuja y viven en el mismo diff que el código. Se usan diagramas de flujo de Mermaid con la notación C4 (persona, sistema, contenedor, componente) en las etiquetas, no la sintaxis `C4Context`, que en Mermaid sigue siendo experimental y GitHub dibuja mal.

**El contexto y los contenedores describen la v1.0.0**: la CLI y GitHub Actions. El servicio web del documento técnico aparece solo como trabajo futuro, para que el diagrama diga lo que existe.

Descartado:

- **Structurizr o PlantUML.** Necesitan otra herramienta para dibujar, y el diagrama quedaría como imagen, fuera del diff.
- **Un sitio de documentación** (Docusaurus, VitePress). Otro build que mantener para cuatro documentos que GitHub ya muestra bien.
- **Juntar el manual y la especificación.** La especificación es el contrato y tiene que ser exacta. El manual tiene que enseñar. Cada uno se lee mejor sin el otro.

## 5. La versión y el release

- **`package.json` pasa a `1.0.0`** y **`custodio --version`** la muestra, leída de `package.json`.
- **El lenguaje sigue en `0.1.0`.** Su versión es independiente de la del programa (especificación §14). Pasar a `1.0.0` promete no romper historias, y eso tiene que esperar a que lo usen otros productos de Acutis.
- **El CHANGELOG** agrupa la versión por lo que puede hacer quien la usa (el lenguaje, la CLI, la ejecución, los informes y CI) y enlaza cada PR.
- **El release** se publica cuando la rama esté en `main`: la etiqueta `v1.0.0` sobre el commit fusionado, con el CHANGELOG como notas. Antes de eso, la etiqueta apuntaría a un commit que el *squash* deja fuera de `main`.

Descartado: **publicar en npm.** El nombre `custodio` ya está ocupado en npm, y Node no quita los tipos dentro de `node_modules` (ADR-003), así que haría falta un build. Custodio se usa desde su repositorio o con el workflow reutilizable.

## 6. Los issues de trabajo futuro

Cada pieza que el plan de cierre (§3) dejó fuera tiene su issue con la etiqueta `trabajo-futuro`, para que el informe final la muestre como desvío aprobado:

| Issue | Requisitos | Qué queda escrito |
|---|---|---|
| [#31](https://github.com/soluciones-acutis/custodio/issues/31) Formateador `custodio formatear` | DSL-13 | Las reglas de formato de la especificación §4 y que el AST ya guarda lo necesario. |
| [#32](https://github.com/soluciones-acutis/custodio/issues/32) Servicio web, PostgreSQL y cola | SRV-01 a SRV-06, SRV-10, SRV-11, SRV-14 | Los puertos que ADR-002 dejó previstos (`ColaDeEjecuciones`, `RepositorioDeHistorias`) y que los casos de uso ya están listos para una segunda entrada. |
| [#33](https://github.com/soluciones-acutis/custodio/issues/33) Imagen Docker en GHCR | — | Lo que cubre hoy el workflow reutilizable y lo que agregaría una imagen. |
| [#34](https://github.com/soluciones-acutis/custodio/issues/34) Segundo motor real | RNF-02 | Que la suite de contrato es la definición de terminado de un motor nuevo. |
| [#35](https://github.com/soluciones-acutis/custodio/issues/35) AST parcial para editores | DSL-18 | Ya estaba fuera; queda registrado con lo que decidió el diseño de la semana 3 (§4.5). |

Los issues existentes de `trabajo-futuro` (#26 y #27) y el #15 (datos de prueba) se mantienen como están.
