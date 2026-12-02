# Guía de arquitectura

Esta guía es para quien va a **mantener o extender Custodio**. Explica cómo está armado, con el modelo [C4](https://c4model.com/), de lo general a lo particular: el contexto, los contenedores y los componentes. Después recorre una historia de punta a punta y explica cómo se agrega lo más probable: un motor, un formato de informe o una frase base.

Describe la **versión 1.0.0**. El **porqué** de cada decisión está en los ADR ([ADR-001](adr/ADR-001-stack.md), el stack; [ADR-002](adr/ADR-002-arquitectura.md), la arquitectura; [ADR-003](adr/ADR-003-analizador.md), el analizador) y en las notas de diseño de [`docs/diseno/`](diseno/). Esta guía dice **cómo es**.

## 1. Contexto

```mermaid
flowchart TB
    autor["<b>Autor de historias</b><br/><i>[Persona]</i><br/>Escribe las historias de un producto en Markdown."]
    lector["<b>Equipo de Acutis</b><br/><i>[Persona]</i><br/>Lee los informes y decide qué arreglar."]
    custodio["<b>Custodio</b><br/><i>[Sistema]</i><br/>Valida las historias, las ejecuta en un navegador<br/>e informa qué funciona."]
    suite["<b>Suite Digital Acutis</b><br/><i>[Sistema externo]</i><br/>La aplicación que se prueba,<br/>en su ambiente de pruebas."]
    github["<b>GitHub</b><br/><i>[Sistema externo]</i><br/>Guarda las historias, corre Actions<br/>y guarda los secretos del ambiente."]

    autor -- "escribe y valida historias" --> custodio
    custodio -- "usa como una persona,<br/>con un navegador" --> suite
    github -- "ejecuta en cada horario<br/>o a mano" --> custodio
    custodio -- "informes y capturas" --> lector

    classDef persona fill:#08427b,color:#fff,stroke:#052e56
    classDef sistema fill:#1168bd,color:#fff,stroke:#0b4884
    classDef externo fill:#999,color:#fff,stroke:#6b6b6b
    class autor,lector persona
    class custodio sistema
    class suite,github externo
```

Custodio no conoce la Suite por dentro. **La usa como una persona**: abre su página, escribe en sus campos y lee lo que muestra. Por eso puede probar cualquier producto web de Acutis, y por eso las historias se escriben con lo que se ve en pantalla.

## 2. Contenedores

```mermaid
flowchart TB
    autor["<b>Autor de historias</b><br/><i>[Persona]</i>"]

    subgraph custodio ["Custodio"]
        archivos[("<b>Historias, vocabularios y ambientes</b><br/><i>[Archivos Markdown]</i><br/>historias/, vocabularios/, ambientes/")]
        cli["<b>CLI custodio</b><br/><i>[Node.js 24, TypeScript]</i><br/>validar, compilar y ejecutar."]
        chromium["<b>Chromium</b><br/><i>[Navegador, con Playwright]</i><br/>Un contexto limpio por escenario."]
        salida[("<b>Informes y evidencias</b><br/><i>[Archivos]</i><br/>JSON, JUnit, HTML, Markdown y capturas.")]
        workflow["<b>Workflow reutilizable</b><br/><i>[GitHub Actions]</i><br/>custodio.yml, y regresion.yml que lo llama."]
    end

    suite["<b>Suite Digital Acutis</b><br/><i>[Sistema externo]</i>"]
    futuro["<b>Servicio web, PostgreSQL y cola</b><br/><i>[Trabajo futuro]</i><br/>SRV-01 a SRV-06"]

    autor -- "escribe" --> archivos
    autor -- "npm run validar / ejecutar" --> cli
    workflow -- "instala y corre" --> cli
    cli -- "lee" --> archivos
    cli -- "controla" --> chromium
    chromium -- "HTTPS" --> suite
    cli -- "escribe" --> salida
    workflow -- "publica como artefacto<br/>y resumen del job" --> salida
    futuro -. "usaría los mismos<br/>casos de uso" .-> cli

    classDef persona fill:#08427b,color:#fff,stroke:#052e56
    classDef contenedor fill:#438dd5,color:#fff,stroke:#2e6295
    classDef externo fill:#999,color:#fff,stroke:#6b6b6b
    classDef futuro fill:#fff,color:#666,stroke:#999,stroke-dasharray:5 5
    class autor persona
    class archivos,cli,chromium,salida,workflow contenedor
    class suite externo
    class futuro futuro
```

| Contenedor | Qué hace | Dónde está |
|---|---|---|
| **CLI `custodio`** | El único programa. Node 24 lo ejecuta sin compilar, quitando los tipos (ADR-003). | [`src/arranque/cli/custodio.ts`](../src/arranque/cli/custodio.ts) |
| **Historias, vocabularios y ambientes** | La entrada: Markdown versionado con el código. El ambiente tiene solo nombres; los valores llegan por variables de entorno. | [`historias/`](../historias/), [`vocabularios/`](../vocabularios/), [`ambientes/`](../ambientes/) |
| **Chromium** | Lo controla Playwright. Se instala dentro del proyecto, en `.navegadores/`. | [`src/arranque/navegadores.ts`](../src/arranque/navegadores.ts) |
| **Informes y evidencias** | La salida. Ningún archivo contiene un secreto (RNF-01). | `--informes` y `--evidencias` |
| **Workflow reutilizable** | Cualquier repositorio con historias lo llama. Pasa los secretos del repositorio como valores del ambiente. | [`.github/workflows/custodio.yml`](../.github/workflows/custodio.yml) |

**El servicio web quedó fuera de la v1.0.0** (plan de cierre, §3). La arquitectura lo dejó previsto: una API HTTP sería otro adaptador de entrada en `arranque/`, que llamaría a los mismos casos de uso que la CLI.

## 3. Componentes de la CLI

El código está organizado **por propósito** (*screaming architecture*): al abrir `src/` se ve de qué trata Custodio, no qué herramientas usa.

```mermaid
flowchart TB
    subgraph arranque ["arranque/ · raíz de composición"]
        cli["<b>cli/</b><br/>Lee los argumentos, arma los adaptadores<br/>y elige el comando."]
    end

    subgraph lenguaje ["lenguaje/ · funciones puras"]
        analizar["<b>analizar</b><br/>Texto → AST y diagnósticos"]
        semantica["<b>semántica</b><br/>Frases, variables y secretos"]
        compilar["<b>compilar</b><br/>AST → plan neutral"]
    end

    subgraph ejecuciones ["ejecuciones/ · hexágono"]
        caso["<b>EjecutarPlan</b><br/><i>[aplicación]</i><br/>Corre cada escenario, su limpieza,<br/>las evidencias y la redacción."]
        dominio["<b>Resultado, Redactor, variables</b><br/><i>[dominio]</i>"]
        puertos["<b>Puertos</b><br/>MotorDeNavegador, AlmacenDeEvidencias,<br/>FuenteDeValores, GeneradorDeCodigos,<br/>ObservadorDeAvance"]
        adaptadores["<b>Adaptadores</b><br/><i>[infraestructura]</i><br/>MotorPlaywright, MotorSimulado,<br/>EvidenciasEnDisco, GeneradorTotp"]
    end

    subgraph ambientes ["ambientes/"]
        boveda["<b>BovedaDeSecretos</b><br/>y su adaptador de<br/>variables de entorno"]
    end

    subgraph informes ["informes/ · funciones puras"]
        formatos["<b>JSON, JUnit, HTML,<br/>Markdown y estabilidad</b>"]
    end

    compartido["<b>compartido/</b><br/>Reloj, GeneradorDeIds"]

    cli --> analizar --> semantica --> compilar
    cli -- "planes" --> caso
    caso --> dominio
    caso --> puertos
    adaptadores -. "implementan" .-> puertos
    cli -- "inyecta" --> adaptadores
    cli -- "inyecta" --> boveda
    cli -- "resultado" --> formatos
    caso --> compartido

    classDef componente fill:#85bbf0,color:#000,stroke:#5d82a8
    class cli,analizar,semantica,compilar,caso,dominio,puertos,adaptadores,boveda,formatos,compartido componente
```

| Módulo | Qué es | Forma | La regla que más lo define |
|---|---|---|---|
| [`lenguaje/`](../src/lenguaje/) | El DSL: analizador, validador semántico, catálogo de diagnósticos y compilador al plan. | Plano | Funciones puras, sin E/S (regla 6). Por eso el mismo validador serviría para un editor o un servicio web. |
| [`ejecuciones/`](../src/ejecuciones/) | El centro del hexágono: correr planes y devolver resultados. | `dominio/`, `aplicacion/`, `infraestructura/` | La aplicación declara sus puertos y no conoce Playwright (reglas 1 y 2). |
| [`ambientes/`](../src/ambientes/) | De dónde salen los valores de las variables y los secretos. | `aplicacion/`, `infraestructura/` | La **declaración** del ambiente (qué nombres existen) es de `lenguaje`; los **valores**, de aquí. |
| [`informes/`](../src/informes/) | El resultado convertido en documentos para tres públicos. | Plano | Puro: `entrada → texto`. Solo importa `compartido` y la API de `ejecuciones` (`informes-sin-es`). |
| [`compartido/`](../src/compartido/) | Tipos base que usan varios módulos. | Plano | Sin reglas de negocio ni dependencias. |
| [`arranque/`](../src/arranque/) | La CLI y el armado de dependencias. | Una carpeta por entrada | El único lugar que conoce implementaciones concretas (regla 5). |
| [`historias/`](../src/historias/) | El registro de historias con versiones del servicio web. | — | Vacío en la v1.0.0: es trabajo futuro (SRV-02). |

**El plan es el contrato** entre `lenguaje` y `ejecuciones`: JSON neutral con su [Schema](dsl/plan.schema.json). `lenguaje` no sabe que existen los motores, y un motor no sabe cómo se escribe una frase.

### Las reglas se comprueban en cada PR

Las reglas del ADR-002 son configuración de [`dependency-cruiser`](../.dependency-cruiser.cjs), no buena voluntad: `npm run arquitectura` falla si un dominio importa Playwright, si un módulo entra en las carpetas internas de otro o si `informes` lee el disco. [`test/arquitectura/reglas.test.ts`](../test/arquitectura/reglas.test.ts) comprueba que cada regla se active con una violación de ejemplo, para que no se pueda desactivar sin que se note.

## 4. Una historia de punta a punta

Qué pasa con `custodio ejecutar historias/HU-SUITE-001.historia.md`:

```mermaid
sequenceDiagram
    autonumber
    participant CLI as arranque/cli
    participant L as lenguaje
    participant E as EjecutarPlan
    participant V as FuenteDeValores
    participant M as MotorDeNavegador
    participant A as AlmacenDeEvidencias
    participant I as informes

    CLI->>L: analizar + validar (historias, vocabularios, ambiente)
    L-->>CLI: AST y diagnósticos
    Note over CLI: Con un error, no ejecuta nada (sale con 1)
    CLI->>L: compilar(AST, selección)
    L-->>CLI: un plan por historia
    CLI->>E: ejecutar(planes, plazo)
    E->>V: resolver cada ${VARIABLE}
    Note over E,V: Si falta alguna, avisa todas<br/>antes de abrir el navegador (sale con 2)
    loop cada escenario ejecutable
        E->>M: abrirSesion()
        loop cada instrucción
            E->>M: navegar / completar / presionar / ver…
        end
        opt el primer paso que falla
            E->>M: capturarPantalla()
            E->>A: guardar(captura redactada)
            Note over E: los pasos siguientes quedan omitidos
        end
        E->>M: la limpieza, pase lo que pase
        E->>M: cerrar()
    end
    E-->>CLI: resultado, con los secretos como ••••
    CLI->>I: informeJson, informeJunit, informeHtml, informeMarkdown
    Note over CLI: Sale con 0 si todo aprobó, y con 1 si algo<br/>falló o una historia crítica quedó incompleta
```

Tres cosas que no se ven en el diagrama y conviene saber:

- **La redacción está en el borde.** `EjecutarPlan` envuelve el observador, el almacén de evidencias y el resultado con el `Redactor`, que conoce cada secreto y cada código TOTP generado. Ningún adaptador ni informe necesita acordarse de redactar.
- **Cada escenario es independiente**: su propia sesión del navegador y su propio `${PREFIJO}`.
- **El resultado tiene dos campos**, el escenario y la limpieza, porque una limpieza que falla no cambia si la historia funciona (DSL-10).

## 5. Puertos y adaptadores

| Puerto | Lo declara | Adaptadores en la v1.0.0 | Para las pruebas |
|---|---|---|---|
| `MotorDeNavegador` | `ejecuciones/aplicacion/puertos/` | `MotorPlaywright` | `MotorSimulado`, sobre páginas en un formato neutral |
| `AlmacenDeEvidencias` | `ejecuciones/aplicacion/puertos/` | `EvidenciasEnDisco` | En memoria |
| `FuenteDeValores` | `ejecuciones/aplicacion/puertos/` | Armada en `arranque/cli/valores.ts` con la declaración del ambiente y la `BovedaDeSecretos` | Un mapa |
| `GeneradorDeCodigos` | `ejecuciones/aplicacion/puertos/` | `GeneradorTotp` (RFC 6238) | Códigos fijos |
| `ObservadorDeAvance` | `ejecuciones/aplicacion/puertos/` | La salida de la consola, en `arranque/cli/avance.ts` | Uno que guarda los eventos |
| `BovedaDeSecretos` | `ambientes/aplicacion/puertos/` | `SecretosEnVariablesDeEntorno` | Un mapa |
| `Reloj`, `GeneradorDeIds` | `compartido/` | El reloj del sistema y `randomUUID`, en `arranque/` | Un reloj que avanza solo cuando se le pide |

Los puertos hablan el idioma del núcleo (`navegar`, `completar`, `Localizador`), nunca el de una librería: ninguna firma menciona un tipo de Playwright.

## 6. Cómo extender Custodio

### Un motor nuevo

1. Crea `src/ejecuciones/infraestructura/motores/<motor>/` con una clase que implemente `MotorDeNavegador`.
2. Usa [`motores/comun.ts`](../src/ejecuciones/infraestructura/motores/comun.ts) para comparar textos y nombrar objetivos: así un fallo dice lo mismo en todos los motores.
3. Haz que apruebe **la suite de contrato**, [`test/contrato/motor-de-navegador.ts`](../test/contrato/motor-de-navegador.ts), como lo hacen [`motor-playwright.test.ts`](../test/contrato/motor-playwright.test.ts) y [`motor-simulado.test.ts`](../test/contrato/motor-simulado.test.ts). La suite es la definición de terminado de un motor: las reglas de cómo se encuentran los elementos (especificación §8) son del lenguaje, no de cada motor.
4. Agrégalo a `--motor` en [`arranque/cli/ejecutar.ts`](../src/arranque/cli/ejecutar.ts) y arma la instancia en [`custodio.ts`](../src/arranque/cli/custodio.ts). Ninguna otra parte del código cambia.

### Un formato de informe nuevo

1. Una función pura en `src/informes/<formato>.ts`, que reciba `EntradaDelInforme` y devuelva texto.
2. Expórtala en [`informes/index.ts`](../src/informes/index.ts) y escríbela en `escribirInformes` de `ejecutar.ts`.
3. Si necesita algo que el resultado no trae, lo agrega `arranque/` a la entrada, como la narrativa o las capturas. `informes` no lee archivos.

### Una frase base nueva

Cambia el lenguaje, así que empieza por la [especificación](dsl/especificacion.md) y la [gramática](dsl/gramatica.ebnf). Después: el reconocimiento en [`lenguaje/frases-base.ts`](../src/lenguaje/frases-base.ts), la acción en el AST, el plan y sus Schemas, el método en `SesionDeNavegador`, cada motor y sus casos en la suite de contrato. Es el cambio más caro a propósito: cada frase base es una promesa para todas las historias.

### Un comando nuevo

Una función en `src/arranque/cli/<comando>.ts` que reciba los argumentos, el sistema de archivos y la consola como parámetros, como [`validar.ts`](../src/arranque/cli/validar.ts). Así sus pruebas corren en memoria, sin disco.

## 7. Cómo se prueba

| Nivel | Qué prueba | Dónde |
|---|---|---|
| Lenguaje | El analizador, la semántica, el compilador, los 21 casos inválidos y que los ejemplos coincidan con los Schemas. | [`test/lenguaje/`](../test/lenguaje/) |
| Ejecución | `EjecutarPlan` con dobles de cada puerto: la limpieza, la evidencia, las esperas y que ningún secreto se filtre. | [`test/ejecuciones/`](../test/ejecuciones/) |
| Contrato | Los dos motores contra la misma suite: 26 pruebas. | [`test/contrato/`](../test/contrato/) |
| Informes | Cada formato, con el escape de HTML y XML. | [`test/informes/`](../test/informes/) |
| CLI | Cada comando de punta a punta, en memoria, y la demo. | [`test/cli/`](../test/cli/) |
| Arquitectura | Que cada regla de `dependency-cruiser` se active. | [`test/arquitectura/`](../test/arquitectura/) |

`npm run verificar` corre todo, igual que el CI de cada PR: tipos, lint y formato, pruebas con cobertura, arquitectura y la validación de las historias.
