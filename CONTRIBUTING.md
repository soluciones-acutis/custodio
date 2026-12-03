# Cómo contribuir a Custodio

Esta guía resume cómo se trabaja en el
repositorio: ramas, commits, Pull Requests, revisiones automáticas y las reglas
que hay que respetar por ser un repositorio público.

## Antes de empezar

- **Node.js 24** (ver `.nvmrc`) y **npm**.
- Instalar las dependencias exactas del `package-lock.json`:

```bash
npm ci
```

- Leer los ADR en [`docs/adr/`](docs/adr/), sobre todo el
  [ADR-002](docs/adr/ADR-002-arquitectura.md), que define cómo se organiza el código.

## Flujo de trabajo

1. **Un issue por requisito.** Cada requisito del documento técnico (`DSL-xx`,
   `SRV-xx`, `RNF-xx`) es un issue. Las ideas que no son del trabajo en curso van a
   un issue con la plantilla *Idea para el futuro* (etiqueta `futuro`), no al PR en
   curso. Lo que quedó fuera del alcance de la práctica tiene la etiqueta
   `trabajo-futuro`.
2. **Una rama por funcionalidad**, con el formato `feat/<funcionalidad>`, por ejemplo
   `feat/informes-y-ci`. La rama empieza con una **nota de diseño** en
   `docs/diseno/<funcionalidad>.md`: qué se decide y qué se descarta, sin preguntas abiertas.
   Después va el código. Si el trabajo es grande, son preferibles varios PR pequeños a uno
   enorme. Una rama puede apilarse sobre otra cuyo PR sigue en revisión: su PR apunta a esa
   rama, y cuando la anterior se fusiona, se mueve sobre `main`.
3. **Commits convencionales en español**:

   ```
   feat(lenguaje): recuperar errores tras paso inválido
   fix(ejecuciones): cerrar la sesión del motor aunque falle la limpieza
   docs: adr-003 sobre el analizador
   ```

   Tipos habituales: `feat`, `fix`, `docs`, `test`, `refactor`, `chore`, `ci`.
   El ámbito entre paréntesis es el módulo de `src/` afectado.
4. **Pull Request contra `main`** usando la plantilla
   ([`.github/pull_request_template.md`](.github/pull_request_template.md)), con
   evidencia (capturas, salida de consola o un video de 3 minutos o menos) y
   `Closes #n` para cada issue que cierra.
5. **Revisión y fusión.** `main` está protegida: solo entra código por PR
   aprobado por el supervisor y con el CI en verde. La fusión es por *squash*.

## Revisiones automáticas (CI)

Cada PR corre cinco revisiones en GitHub Actions
([`.github/workflows/ci.yml`](.github/workflows/ci.yml)). Antes de subir
cambios, córrelas en local:

```bash
npm run verificar
```

| Script                 | Qué revisa                                                                |
| ---------------------- | ------------------------------------------------------------------------- |
| `npm run typecheck`    | Tipos con TypeScript en modo `strict`.                                    |
| `npm run lint`         | ESLint con reglas que usan tipos, y formato con Prettier.                 |
| `npm test`             | Pruebas con Vitest.                                                       |
| `npm run arquitectura` | Reglas de dependencia de la arquitectura con `dependency-cruiser`.        |
| `npm run validar`      | Las historias de `historias/` cumplen la especificación del DSL.          |

`npm run formatear` corrige automáticamente lo que ESLint y Prettier pueden arreglar.

## Arquitectura

Custodio usa **arquitectura hexagonal organizada por propósito**. Al abrir
`src/` debe "gritar" el dominio (`lenguaje`, `historias`, `ejecuciones`…), no
detalles técnicos. Las seis reglas de la sección 8 del documento técnico, más
una regla propia del ADR-002, se verifican en CI y una violación rompe el build:

1. `*/dominio` no importa infraestructura ni librerías de E/S (Fastify, `pg`, Playwright, `node:fs`…).
2. `*/aplicacion` depende solo de su dominio y de los puertos que ella misma declara.
3. `*/infraestructura` implementa puertos; ningún módulo importa la infraestructura de otro.
4. Un módulo usa a otro solo por su API pública: `src/<modulo>/index.ts`.
5. Solo `src/arranque/` conoce implementaciones concretas y las inyecta.
6. `src/lenguaje/` son funciones puras, sin E/S.
7. **Dominios aislados:** el dominio de un módulo no importa nada de otro módulo
   (ni su `index.ts`); solo su propio dominio y `src/compartido/index.ts`. Los
   módulos colaboran en la capa de aplicación.

Si `npm run arquitectura` falla, el mensaje dice qué regla se rompió (`r1-…` a
`r7-…`) y entre qué archivos. La explicación de cada regla está en
[`.dependency-cruiser.cjs`](.dependency-cruiser.cjs) y en el
[ADR-002](docs/adr/ADR-002-arquitectura.md), que también explica qué hacer
cuando dos dominios necesitan lo mismo y qué puede ir en `compartido/`.

**Librerías en el núcleo.** El dominio, la aplicación, `lenguaje` y `compartido`
no pueden importar paquetes externos. Si se necesita una librería pura, sin E/S
(por ejemplo un lector de YAML), se agrega a `LIBRERIAS_PURAS` en
`.dependency-cruiser.cjs` en un PR que explique por qué.

**Cambiar una regla** es una decisión de arquitectura: se propone en un ADR y el PR agrega su caso en
[`test/arquitectura/reglas.test.ts`](test/arquitectura/reglas.test.ts).

## Idioma

El lenguaje, los mensajes, la documentación y los nombres del dominio van en
**español**.

## Licencia

[licencia Apache 2.0](LICENSE) del proyecto, © Soluciones Tecnológicas Acutis SpA.