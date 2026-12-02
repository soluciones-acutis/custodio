# Custodio

**Pruebas end-to-end con lenguaje propio para historias de usuario.**

Custodio permite escribir las historias de usuario críticas de los productos de
[Soluciones Tecnológicas Acutis](https://solucionesacutis.cl) en un lenguaje de
dominio específico (DSL) en español, legible por personas y ejecutable por
máquinas, independiente de la herramienta que controla el navegador.

> «Él te encomendó a sus ángeles para que te cuiden en todos tus caminos» (Sal 91,11)

```markdown
## Escenario: la secretaria entra con el segundo factor y ve sus módulos
- DADO que inicio sesión como "secretaria"
- ENTONCES veo el título "Tus módulos"
- Y veo el enlace "Agenda parroquial"
```

## Estado

**Versión 1.0.0**, del 4 de diciembre de 2026: una CLI que valida, compila y ejecuta historias,
corre en GitHub Actions y deja informes. Los cambios están en el [CHANGELOG](CHANGELOG.md).

## En cinco minutos

Requiere Node.js 24 (ver `.nvmrc`). La demo de [`ejemplos/demo/`](ejemplos/demo/) no necesita
credenciales ni acceso a la Suite: trae su propio sitio de juguete.

```bash
npm ci
npm run demo -- --motor simulado
```

Ejecuta una historia con dos escenarios, entrada con segundo factor incluida, sobre páginas en
memoria. Para verla en un navegador de verdad, descarga Chromium dentro del proyecto (unos
750 MB, en `.navegadores/`) y ejecútala con Playwright:

```bash
npm run instalar-navegador
npm run demo -- --con-ventana
```

Las dos dejan el informe en `ejemplos/demo/informes/informe.html`. Para ver cómo se informa un
fallo, cambia `"Tus módulos"` por `"Tus cursos"` en
[`HU-DEMO-001.historia.md`](ejemplos/demo/historias/HU-DEMO-001.historia.md) y vuelve a
ejecutar: el informe muestra el paso, la línea, el mensaje y la captura de la pantalla.

## Principios

- **Documentar antes que probar:** cada historia tiene su narrativa
  (Como / Quiero / Para) y sus escenarios DADO / CUANDO / ENTONCES.
- **Ubicar los elementos como una persona:** por lo que dicen en pantalla, nunca por cómo está
  hecha la página por dentro.
- **Independencia de la herramienta:** las historias se compilan a un plan
  neutral; Playwright y el motor simulado son adaptadores intercambiables.
- **Ningún secreto sale:** contraseñas y códigos TOTP aparecen como `••••` en la salida, las
  capturas y los informes.
- **Arquitectura hexagonal organizada por propósito** (*screaming architecture*).

## Documentación

| Documento | Para quién |
|---|---|
| [Manual del lenguaje](docs/manual-del-lenguaje.md) | Quien escribe historias: el lenguaje con ejemplos, de lo simple a lo completo. |
| [Especificación del DSL](docs/dsl/especificacion.md) | La referencia exacta del lenguaje, con su [gramática](docs/dsl/gramatica.ebnf) y los JSON Schema. |
| [Guía de arquitectura](docs/arquitectura.md) | Quien mantenga Custodio: diagramas C4, el recorrido de una historia y cómo extenderlo. |
| [Decisiones de arquitectura](docs/adr/) | El porqué del stack, la arquitectura y el analizador. |
| [Notas de diseño](docs/diseno/) | Lo que se decidió en cada iteración y lo que se descartó. |
| [Cómo contribuir](CONTRIBUTING.md) | Ramas, commits, Pull Requests y revisiones. |

## Usar Custodio

Las historias viven en `historias/`, sus frases de negocio en `vocabularios/` y las variables y
secretos que declara su ambiente de pruebas en `ambientes/`.

### Validar

```bash
npm run validar -- historias/
```

Revisa cada historia y cada vocabulario contra la especificación, la sintaxis y la semántica
(con el ambiente de `ambientes/`), e informa los errores con su archivo, línea, columna y una
sugerencia. Con `--json` la salida es para máquinas
(`docs/dsl/diagnosticos.schema.json`). Dentro del repositorio también sirve
`npx --no-install custodio validar historias/`: el `--no-install` evita que `npx` descargue
un paquete ajeno de npm que se llama igual.

### Compilar

```bash
npx --no-install custodio compilar historias/ --id HU-SUITE-001
```

Escribe en JSON el plan de ejecución de cada historia (`docs/dsl/plan.schema.json`): las frases
expandidas y las variables sin resolver. `--id`, `--etiqueta`, `--producto` y `--criticidad`
eligen qué historias compilar.

### Ejecutar

Los valores de las variables y los secretos del ambiente salen de las variables de entorno
con el mismo nombre, o con el mismo nombre en mayúsculas. Por ejemplo, para HU-SUITE-001:

```bash
PARROQUIA=… DOMINIO_PRUEBAS=… USUARIO_secretaria=… CLAVE_secretaria=… TOTP_secretaria=… \
  npm run ejecutar -- historias/HU-SUITE-001.historia.md
```

Muestra cada paso a medida que termina y un resumen al final. La semilla TOTP va en base32,
como la muestran las apps de autenticación. Cada fallo deja una captura en `evidencias/`.

| Opción | Qué hace |
|---|---|
| `--id`, `--etiqueta`, `--producto`, `--criticidad` | Eligen qué historias ejecutar, igual que en `compilar`. |
| `--plazo <segundos>` | Cuánto espera cada paso a su elemento. 10 por defecto. |
| `--con-ventana` | Muestra el navegador. |
| `--json` | El resultado completo en JSON, sin el avance. |
| `--informes <carpeta>` | Escribe `resultado.json`, `junit.xml`, `informe.html` (un solo archivo, con la narrativa y las capturas) y `resumen.md`. |
| `--repeticiones <n>` | Ejecuta todo `n` veces seguidas y dice cuántas aprobó cada escenario, para encontrar pruebas intermitentes. |
| `--motor simulado --sitio <archivo.json>` | Ejecuta contra páginas en memoria, sin navegador. |

Sale con 0 si todo aprobó, con 1 si algún escenario falló o una historia crítica quedó
incompleta, con 2 si el uso es inválido o faltan valores, y con 3 si falla algo interno.

### En GitHub Actions

[`.github/workflows/custodio.yml`](.github/workflows/custodio.yml) es un workflow reutilizable:
cualquier repositorio con historias lo llama así, y sus variables y secretos pasan como valores
del ambiente.

```yaml
jobs:
  historias:
    uses: soluciones-acutis/custodio/.github/workflows/custodio.yml@v1.0.0
    secrets: inherit
```

Publica los informes y las capturas como artefacto y el resumen en la página de la ejecución.
En este repositorio, [`regresion.yml`](.github/workflows/regresion.yml) lo corre de lunes a
viernes y a mano, en cuanto se configura la variable `DOMINIO_PRUEBAS` con los secretos del
ambiente de pruebas. Al lanzarlo a mano se puede pedir `repeticiones: 20`.

## Desarrollo

```bash
npm ci
npm run verificar
```

`verificar` corre las mismas revisiones que el CI (`.github/workflows/ci.yml`)
en cada PR:

| Script | Qué revisa |
|---|---|
| `npm run typecheck` | Tipos con TypeScript en modo `strict` (`tsc --noEmit`). |
| `npm run lint` | ESLint (`typescript-eslint` con reglas que usan tipos) y formato con Prettier. |
| `npm test` | Pruebas con Vitest, con cobertura de al menos 85 % de líneas en `src/lenguaje/` y en los dominios. |
| `npm run arquitectura` | Reglas de dependencia de la arquitectura (ADR-002) con `dependency-cruiser`. |
| `npm run validar -- historias/` | Las historias del repositorio cumplen la especificación del DSL. |

`npm run formatear` corrige lo que ESLint y Prettier pueden arreglar solos. Las pruebas del
motor Playwright necesitan Chromium (`npm run instalar-navegador`).

## Para evaluadores Duoc UC

Este repositorio es el proyecto de práctica profesional de **Vicente Saud Lagos**
(Ingeniería en Informática, Duoc UC sede Puente Alto), supervisado por
Matías Peralta (Soluciones Tecnológicas Acutis SpA), del 5 de octubre al 4 de diciembre de 2026.

### Cómo comprobarlo

1. `npm ci && npm run verificar`: tipos, lint, unas 600 pruebas, las reglas de arquitectura y
   la validación de las historias. Es lo mismo que corre el CI en cada PR.
2. `npm run demo -- --motor simulado`, y después con Playwright (sección «En cinco minutos»).
3. `npm run validar -- historias/`: las 12 historias reales de la Suite, con las advertencias
   de las frases que todavía no tienen pasos.
4. Los [Pull Requests](https://github.com/soluciones-acutis/custodio/pulls?q=is%3Apr): cada
   uno tiene su nota de diseño, su evidencia y la revisión del supervisor.

### Qué se entregó

Los criterios de terminado del plan de cierre (11 de noviembre):

| Criterio | Estado |
|---|---|
| `custodio validar`, `compilar` y `ejecutar` de punta a punta, con salida legible y `--json`. | ✅ |
| Los casos inválidos informan su error en su línea y su columna. | ✅ 21 casos, uno o más por código de error. |
| Playwright y el motor simulado aprueban la misma suite de contrato. | ✅ 26 de 26. |
| Al menos 5 historias reales verdes contra el ambiente de pruebas, con 20 de 20 corridas. | ⏳ Listo para correr (`--repeticiones 20`); espera el ambiente de pruebas con cuentas TOTP. 7 de las 12 historias se pueden ejecutar. La demo aprueba 20 de 20 con Playwright. |
| El workflow de GitHub Actions ejecuta las historias y publica los informes. | ✅ Se activa con la variable `DOMINIO_PRUEBAS`. |
| Ningún secreto aparece en informes, evidencias ni registros (RNF-01). | ✅ Con una prueba de fuga. |
| Manual del DSL, guía de arquitectura con C4 y README para evaluadores. | ✅ |
| Release v1.0.0 con su CHANGELOG. | ✅ [CHANGELOG](CHANGELOG.md) y [release](https://github.com/soluciones-acutis/custodio/releases/tag/v1.0.0). |
| Cada pieza fuera del alcance tiene su issue `trabajo-futuro`. | ✅ |

### Dónde está cada requisito

| Requisito | Dónde |
|---|---|
| DSL-01 a DSL-04: formato, identidad, narrativa, escenarios | [Especificación §2 a §5](docs/dsl/especificacion.md), [`src/lenguaje/analizar.ts`](src/lenguaje/analizar.ts) |
| DSL-05, DSL-06: frases base y localización semántica | Especificación §6 a §8, [`src/lenguaje/frases-base.ts`](src/lenguaje/frases-base.ts), [suite de contrato](test/contrato/motor-de-navegador.ts) |
| DSL-07, DSL-08: vocabularios y variables | Especificación §9 y §10, [`src/lenguaje/semantica.ts`](src/lenguaje/semantica.ts) |
| DSL-09: segundo factor (TOTP) | Especificación §11.4, [`src/ejecuciones/infraestructura/totp.ts`](src/ejecuciones/infraestructura/totp.ts) |
| DSL-10: limpieza | Especificación §11.3, [`src/ejecuciones/aplicacion/ejecutar-plan.ts`](src/ejecuciones/aplicacion/ejecutar-plan.ts) |
| DSL-11, DSL-12: gramática y diagnósticos | [`gramatica.ebnf`](docs/dsl/gramatica.ebnf), especificación §13, [casos inválidos](test/lenguaje/casos/invalidos/) |
| DSL-14, DSL-15: plan neutral y selección | [`plan.schema.json`](docs/dsl/plan.schema.json), [`src/lenguaje/compilar.ts`](src/lenguaje/compilar.ts) |
| SRV-07: informes | [`src/informes/`](src/informes/) |
| SRV-12: CLI | [`src/arranque/cli/`](src/arranque/cli/) |
| SRV-13: GitHub Actions | [`.github/workflows/`](.github/workflows/) |
| RNF-01: secretos | [`src/ejecuciones/dominio/redactor.ts`](src/ejecuciones/dominio/redactor.ts) |
| RNF-02: independencia de motor | [Guía de arquitectura §6](docs/arquitectura.md#6-cómo-extender-custodio), [`test/contrato/`](test/contrato/) |
| RNF-04: estabilidad | `--repeticiones` ([diseño](docs/diseno/version-1.md#2-estabilidad---repeticiones-rnf-04)) |
| RNF-09: documentación | Esta sección y la tabla de «Documentación» |

### Desvíos del plan

- **El alcance se concentró en la CLI** (plan de cierre, §3). El servicio web, PostgreSQL, la
  cola, la imagen Docker, el formateador y el segundo motor real quedaron como
  [issues `trabajo-futuro`](https://github.com/soluciones-acutis/custodio/issues?q=label%3Atrabajo-futuro).
  La arquitectura los deja previstos: serían adaptadores nuevos sobre los mismos casos de uso.
- **Las historias reales en verde** esperan el ambiente de pruebas con cuentas TOTP sembradas,
  que entrega Acutis. Todo lo de Custodio para correrlas está listo y probado con la demo.
- **5 de las 12 historias quedan `incompleto`** hasta conocer las pantallas de sus frases
  `pendiente`, y la limpieza de otras 5 queda `limpieza_pendiente` hasta que exista el endpoint
  de datos de prueba (issue #15).

### Cómo se trabajó

Una reunión semanal los martes. Cada funcionalidad empezó con una nota de diseño en
[`docs/diseno/`](docs/diseno/), con sus decisiones y lo descartado, y se entregó en un Pull
Request pequeño con CI en verde, revisado por el supervisor y fusionado con *squash*.

## Licencia

[Apache License 2.0](LICENSE) © 2026 Soluciones Tecnológicas Acutis SpA.
