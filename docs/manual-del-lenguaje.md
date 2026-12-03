# Manual del lenguaje de Custodio

Este manual es para quien **escribe historias**: alguien que conoce el producto y sabe qué tiene que funcionar, aunque no programe. Enseña el lenguaje con ejemplos, de lo más simple a lo más completo.

La referencia exacta, con todas las reglas, es la [especificación del DSL](dsl/especificacion.md). Si este manual y la especificación dicen cosas distintas, vale la especificación. El manual corresponde a la versión `0.1.0` del lenguaje y a Custodio 1.0.0.

## 1. La idea

Una historia de Custodio es **un archivo Markdown que se lee como documentación y se ejecuta como prueba**. En GitHub se ve como un documento normal: quién quiere qué y para qué, y cómo se comprueba. Custodio lo lee, abre un navegador y hace lo que dice cada paso, como lo haría una persona.

```markdown
## Escenario: la secretaria entra con el segundo factor y ve sus módulos
- DADO que inicio sesión como "secretaria"
- ENTONCES veo el título "Tus módulos"
- Y veo el enlace "Agenda parroquial"
```

Tres ideas guían todo el lenguaje:

- **Los elementos se encuentran como los encuentra una persona:** por lo que dicen en pantalla («el botón "Entrar"», «el campo "Correo"»), nunca por cómo está hecha la página por dentro.
- **Nada espera un tiempo fijo.** Cada paso espera a que su elemento aparezca, hasta 10 segundos. No existe «espero 3 segundos».
- **Ninguna palabra nombra una herramienta.** La misma historia sirve con Playwright o con otro motor.

## 2. Antes de empezar

Un proyecto de historias tiene tres carpetas:

| Carpeta | Qué va | Archivo |
|---|---|---|
| `historias/` | Las historias: lo que se prueba. | `HU-SUITE-001.historia.md` |
| `vocabularios/` | Las frases del negocio que usan las historias (§8). | `acutis-suite.vocabulario.md` |
| `ambientes/` | Los nombres de las variables y los secretos del ambiente (§7). | `suite-pruebas.ambiente.md` |

Para probar sin tocar nada de lo real está la demo de [`ejemplos/demo/`](../ejemplos/demo/), que tiene las tres carpetas y un sitio de juguete. Este manual usa su historia como ejemplo.

```bash
npm ci
npm run demo -- --motor simulado
```

Mientras escribes, **valida seguido**. Es instantáneo y no abre ningún navegador:

```bash
npm run validar -- historias/
```

## 3. La primera historia

Esta es la historia completa de la demo, [`HU-DEMO-001`](../ejemplos/demo/historias/HU-DEMO-001.historia.md):

```markdown
---
dsl: 0.1.0
id: HU-DEMO-001
producto: demo
titulo: El equipo parroquial entra al panel con su contraseña y el código de su app de autenticación
actor: Equipo parroquial
criticidad: alta
etiquetas: [demo, acceso, segundo-factor]
vocabularios: [demo]
---

## Historia
**Como** integrante del equipo de la parroquia

**Quiero** entrar al panel con mi contraseña y el código de mi app de autenticación

**Para** atender las solicitudes de la comunidad

## Escenario: la secretaria entra con el segundo factor y ve sus módulos
- DADO que inicio sesión como "secretaria"
- ENTONCES veo el título "Tus módulos"
- Y veo el enlace "Agenda parroquial"

## Escenario: el párroco abre la agenda parroquial
- DADO que inicio sesión como "parroco"
- CUANDO presiono el enlace "Agenda parroquial"
- ENTONCES veo el título "Agenda parroquial"
- Y veo que la dirección contiene "agenda"
```

Tiene tres partes.

### El encabezado

Va entre dos líneas `---`. Todos los campos son obligatorios, salvo `etiquetas` y `vocabularios`.

| Campo | Qué es |
|---|---|
| `dsl` | La versión del lenguaje: `0.1.0`. |
| `id` | `HU-<PRODUCTO>-<NNN>`. **No cambia nunca**, aunque cambie el título o el archivo: es como la historia se reconoce en los informes y al elegir qué ejecutar. |
| `producto` | El producto al que pertenece. |
| `titulo` | Qué hace la historia, en una oración. |
| `actor` | Quién la realiza. |
| `criticidad` | `alta`, `media` o `baja`. Una historia `alta` que no se puede ejecutar cuenta como falla (§10). |
| `etiquetas` | Para elegir grupos de historias al ejecutar: `[acceso, panel]`. En minúsculas, con guiones. |
| `vocabularios` | Los vocabularios cuyas frases usa la historia. |

### La narrativa

`## Historia` y tres párrafos: **Como** (quién), **Quiero** (qué), **Para** (por qué). Los tres son obligatorios y van en ese orden. Deja una línea en blanco entre ellos para que GitHub los muestre como párrafos separados.

La narrativa no se ejecuta, pero aparece en el informe HTML: es lo primero que lee quien no escribió la historia.

### Los escenarios

Cada `## Escenario: <nombre>` es un caso que se prueba por separado, en un navegador limpio. El nombre es único dentro de la historia y aparece en los informes, así que conviene que diga qué se comprueba.

## 4. Fases y pasos

Cada paso es un elemento de lista que empieza con su **fase**, en mayúsculas:

| Fase | Para qué | Ejemplo |
|---|---|---|
| `DADO` | Preparar: dejar la aplicación en el punto de partida. | `- DADO que inicio sesión como "secretaria"` |
| `CUANDO` | La acción que se prueba. | `- CUANDO presiono el botón "Guardar"` |
| `ENTONCES` | Lo que se espera ver. | `- ENTONCES veo el texto "Guardado"` |
| `Y` | Sigue la fase del paso anterior. | `- Y veo el enlace "Volver"` |

- Un escenario empieza con `DADO` o `CUANDO`, nunca con `ENTONCES` ni `Y`.
- Después de la fase se puede escribir `que`: `DADO que inicio sesión…` es lo mismo que `DADO inicio sesión…`.
- Las fases se pueden alternar: `CUANDO … ENTONCES … CUANDO … ENTONCES`.
- Un escenario sin ningún `veo` no comprueba nada, y el validador lo advierte (`CUS-W002`).

## 5. Las frases base

Son las acciones que Custodio entiende sin vocabulario:

| Frase | Hace |
|---|---|
| ``navego a `https://…` `` | Abre esa dirección. La dirección va entre acentos graves. |
| `navego a "Mi parroquia > El equipo"` | Recorre un menú: presiona cada parte, en orden. |
| `completo el campo "Correo" con "ana@ejemplo.test"` | Escribe en un campo. |
| `selecciono "Catequista" en el campo "Rol"` | Elige una opción de una lista. |
| `marco la casilla "Acepto"` · `desmarco la casilla "Acepto"` | Marca o desmarca. |
| `presiono el botón "Guardar"` | Presiona cualquier elemento: un botón, un enlace, una pestaña. |
| `espero el texto "Listo"` | Espera a que algo aparezca, sin comprobar nada más. |
| `veo el título "Tus módulos"` · `no veo el texto "Error"` | Comprueba que algo está o que no está. |
| `veo que la dirección contiene "agenda"` | Comprueba la dirección de la página. |
| `capturo el valor del campo "Link" como "link"` | Guarda un valor para usarlo después como `${link}`. |

### Los elementos

| Se escribe | Encuentra |
|---|---|
| `el botón "…"` | Un botón, por su texto. |
| `el enlace "…"` | Un enlace, por su texto. |
| `el campo "…"` | Un campo de formulario, por su etiqueta. |
| `la casilla "…"` | Una casilla de verificación, por su etiqueta. |
| `la opción "…"` | Una opción de radio, por su etiqueta. |
| `el título "…"` | Un encabezado. |
| `el texto "…"` · `el mensaje "…"` | Cualquier cosa que muestre ese texto. |
| `el elemento con rol "tab" y nombre "Pagos"` | Cualquier otro elemento accesible. |

**Cómo se compara el texto.** Basta con que el elemento **contenga** el texto, sin importar mayúsculas ni espacios de más: `el botón "guardar"` encuentra «Guardar cambios». **Las tildes sí cuentan**: «Si» y «Sí» son distintos. Con `exactamente` el texto tiene que ser igual, letra por letra:

```markdown
- ENTONCES veo exactamente el texto "Activa"
```

**Si hay dos iguales.** Para ver, basta con uno. Para presionar, completar o capturar, Custodio no elige: el paso falla y dice cuántos encontró. No existe «el primero», porque una prueba que presiona el botón equivocado y pasa es peor que una que falla. Se resuelve con `exactamente` o con un **ámbito**:

| Ámbito | Busca dentro de |
|---|---|
| `en la fila de "…"` | La fila de una tabla, o el elemento de una lista, que contiene ese texto. |
| `en "…"` | La sección que empieza en ese encabezado. |
| `en el aviso "…"` · `en el aviso de confirmación` | Un cuadro de diálogo. |

```markdown
- CUANDO presiono el botón "Revocar" en la fila de "ana@ejemplo.test"
- Y presiono el botón "Aprobar" en el aviso de confirmación
- ENTONCES veo el texto "Catequista" en la fila de "ana@ejemplo.test" en "Equipo"
```

Los ámbitos se pueden anidar y se leen de adentro hacia afuera: la fila de Ana **dentro de** la sección «Equipo».

**El último recurso.** `el elemento con id de prueba "…"` y ``el elemento con selector `…` `` buscan por cómo está hecha la página. Funcionan, pero el validador los advierte (`CUS-W001`): si una persona no puede nombrar el elemento, a la página probablemente le falta accesibilidad.

### `no veo` necesita un ancla

`no veo` pasa en cuanto el elemento no está, aunque la página todavía no haya respondido. Después de presionar algo, comprueba primero lo que **sí** tiene que aparecer:

```markdown
- CUANDO presiono el botón "Entrar"
- ENTONCES veo el texto "Correo o contraseña incorrectos"
- Y no veo el texto "Verificación en dos pasos"
```

Sin el `veo` del medio, el `no veo` podría pasar antes de que la página cambie. El validador lo advierte (`CUS-W003`).

## 6. Valores

Lo que va después de `con` en `completo el campo "…" con …`:

| Se escribe | Escribe |
|---|---|
| `"texto"` | Ese texto. Dentro, `\"` es una comilla. |
| `"${PARROQUIA}"` | El valor de una variable (§7). Se puede mezclar: `"${PREFIJO}ana@ejemplo.test"`. |
| `la fecha de hoy` | La fecha del día, en el formato que pide el campo. |
| `la fecha de hoy en formato "DD/MM/AAAA"` | La fecha del día en ese formato. |
| `un número único` | Un número que no se repite entre ejecuciones, para lo que la aplicación exige único. |
| `el código generado con el secreto "${TOTP_secretaria}"` | El código de seis dígitos de una app de autenticación (§7). |

## 7. Variables y secretos

Una historia no debería tener escrito el dominio de la Suite ni la contraseña de nadie. Lo que cambia según dónde se ejecuta va en **variables**, `${NOMBRE}`:

```markdown
- navego a `https://${PARROQUIA}.${DOMINIO_PRUEBAS}/admin`
- completo el campo "Contraseña" con "${CLAVE_secretaria}"
```

Las variables se declaran en el **archivo de ambiente**, que tiene **solo nombres, nunca valores**:

```markdown
---
ambiente: suite-pruebas
dsl: 0.1.0
producto: suite-parroquial
desechable: sí
---

## Variables
- DOMINIO_PRUEBAS
- PARROQUIA
- USUARIO_*

## Secretos
- CLAVE_*
- TOTP_*
```

- Un nombre que termina en `*` vale para todos los que empiezan así: `USUARIO_*` declara `USUARIO_secretaria` y `USUARIO_parroco`.
- **Los valores** salen de las variables de entorno al ejecutar, con el mismo nombre o con el nombre en mayúsculas, que es como los guarda GitHub (`CLAVE_SECRETARIA`).
- **Un secreto nunca aparece** en la salida, en las capturas ni en los informes: se reemplaza por `••••`. Por lo mismo, un secreto solo se puede **escribir en un campo** o usar para **generar un código**. Un `veo el texto "${CLAVE_secretaria}"` es un error (`CUS-E013`).
- **El segundo factor.** `TOTP_secretaria` es la semilla en base32, la que muestra la app de autenticación al configurarla. Custodio calcula el código en el momento. Si al código le quedan menos de 5 segundos, o ya se usó en esta ejecución, espera al siguiente: hasta 30 segundos.
- **Las capturas.** `capturo el valor del campo "Link" como "linkInvitacion"` guarda un valor que después se usa como `${linkInvitacion}`, en el mismo escenario. Van en `camelCase` y no se declaran.
- **`${PREFIJO}`** es un texto único por escenario, como `cus7f3a-`. Todo dato que crea una prueba lo lleva: `"${PREFIJO}ana@ejemplo.test"`. Así no choca con otra ejecución, y la limpieza sabe qué borrar (§9).

## 8. Frases de negocio

Iniciar sesión son siete pasos que se repiten en casi todas las historias. Escritos cada vez, cansan y se desactualizan. Una **frase de negocio** les da un nombre:

```markdown
- DADO que inicio sesión como "secretaria"
```

y su definición vive en un **vocabulario**, [`demo.vocabulario.md`](../ejemplos/demo/vocabularios/demo.vocabulario.md):

```markdown
---
vocabulario: demo
dsl: 0.1.0
producto: demo
---

## Frase: inicio sesión como "{rol}"
- navego a `${SITIO}/entrar.html`
- completo el campo "Correo" con "${USUARIO_{rol}}"
- completo el campo "Contraseña" con "${CLAVE_{rol}}"
- presiono el botón "Entrar"
- veo el texto "Verificación en dos pasos"
- completo el campo "Código de seis dígitos" con el código generado con el secreto "${TOTP_{rol}}"
- presiono el botón "Verificar"
```

- La historia importa el vocabulario en su encabezado: `vocabularios: [demo]`.
- `"{rol}"` es un **parámetro**. En la historia se escribe el valor entre comillas: `inicio sesión como "secretaria"`.
- Un parámetro puede armar el nombre de una variable: `${CLAVE_{rol}}` con `"secretaria"` es `${CLAVE_secretaria}`.
- Los pasos de una frase **no llevan fase**, y pueden usar otras frases.
- Las palabras se comparan sin mayúsculas, pero con tildes: «Inicio sesión» calza, «inició sesión» no.
- Cuando un paso falla dentro de una frase, el informe dice las dos cosas: la línea de la historia y la frase de la que salió.

**Si la frase captura algo**, lo declara con `> produce:`, para que la historia sepa qué variable queda disponible:

```markdown
## Frase: existe una invitación para "{correo}" y guardo su link como "{guardarLinkComo}"
> produce: {guardarLinkComo}
- …
- capturo el valor del campo "Link de la invitación" como "{guardarLinkComo}"
```

**Si todavía no se sabe cómo se hace**, la frase se puede declarar sin pasos. La historia se valida igual, y el escenario queda `incompleto` hasta que la frase tenga pasos:

```markdown
## Frase: inicio sesión en Orar como "{rol}" en la parroquia "{parroquia}"
> implementación: pendiente — falta confirmar cómo entra un fiel a Orar.
```

`nativa` en vez de `pendiente` quiere decir que la hará un puerto de datos de prueba (una API), porque por pantalla sería imposible o frágil, como borrar todo lo que creó una prueba.

## 9. Antecedentes y limpieza

Dos secciones opcionales, con pasos **sin fase**:

```markdown
## Antecedentes
- navego a `https://${PARROQUIA}.${DOMINIO_PRUEBAS}/admin`

## Escenario: …

## Limpieza
- elimino todo lo creado con prefijo "${PREFIJO}"
```

- **`## Antecedentes`** corre antes de cada escenario.
- **`## Limpieza`** corre al terminar cada escenario, **haya pasado o fallado**, como un `finally`. Si un paso de limpieza falla, sigue con los demás, y el fallo se informa aparte (`limpieza_fallida`): no cambia si el escenario pasó.
- La limpieza tiene que poder correr dos veces sin fallar: borrar lo que no existe no es un error.
- **Limpieza sin pasos.** Si la frase de limpieza todavía es `pendiente` o `nativa`, el escenario se ejecuta solo en un ambiente `desechable: sí`, y la limpieza queda `limpieza_pendiente`. En un ambiente que no es desechable el escenario no se ejecuta, para no dejar datos sueltos donde importan.

## 10. Validar y leer un diagnóstico

```bash
npm run validar -- historias/
```

Cada problema dice dónde está y apunta a la causa:

```text
historias/HU-DEMO-002.historia.md:21:12  error  CUS-E006
  Frase desconocida: «veo el titulo "Tus módulos"».
    21 │ - ENTONCES veo el titulo "Tus módulos"
       │            ^
```

Faltaba la tilde de «título»: las tildes cuentan. El validador informa **todos** los problemas de una vez, no solo el primero.

- Un **error** (`CUS-E…`) impide ejecutar la historia.
- Una **advertencia** (`CUS-W…`) no lo impide, pero dice algo que vale la pena revisar.

Los más comunes al empezar:

| Código | Qué pasa | Cómo se arregla |
|---|---|---|
| `CUS-E004` | Falta la narrativa o una de sus partes. | `## Historia` con **Como**, **Quiero** y **Para**, en ese orden. |
| `CUS-E005` | Un escenario mal formado: empieza con `Y` o `ENTONCES`, no tiene pasos, o hay un paso con fase en los antecedentes o la limpieza. | Revisa las fases (§4). |
| `CUS-E006` | La frase no existe: ni es una frase base ni está en un vocabulario importado. | Revisa la ortografía, las tildes y los `vocabularios:` del encabezado. El mensaje sugiere la frase más parecida cuando la encuentra. |
| `CUS-E007` | La acción no acepta ese elemento, como `completo el botón`. | Mira la tabla de §5. |
| `CUS-E011` | Una variable que el ambiente no declara, o una captura usada antes de hacerse. | Agrégala al ambiente, o revisa el orden de los pasos. |
| `CUS-E013` | Un secreto fuera de un campo o de un código. | Un secreto solo se escribe; nunca se busca en pantalla. |
| `CUS-W003` | Un `no veo` justo después de una acción. | Pon antes un `veo` de lo que sí tiene que aparecer (§5). |
| `CUS-W004` | La historia usa una frase sin pasos. | Nada, si es a propósito: el escenario quedará `incompleto`. |

La lista completa, con un ejemplo de cada error, está en la [especificación, §13](dsl/especificacion.md#13-diagnósticos).

## 11. Ejecutar y leer el resultado

```bash
npm run ejecutar -- historias/ --etiqueta acceso --informes informes
```

- **Elegir qué ejecutar:** `--id HU-SUITE-001`, `--etiqueta acceso`, `--producto suite-parroquial`, `--criticidad alta`. Se pueden combinar.
- **Ver el navegador:** `--con-ventana`.
- **Esperar más:** `--plazo 20` da 20 segundos a cada paso, para un ambiente lento.
- **Medir la estabilidad:** `--repeticiones 20` ejecuta todo veinte veces y dice cuántas aprobó cada escenario.

Cada escenario termina con **dos resultados**: lo que pasó con el escenario y lo que pasó con su limpieza.

| Escenario | Quiere decir |
|---|---|
| `aprobada` | Todos los pasos pasaron. |
| `fallida` | Un paso falló. Los siguientes quedan omitidos, y hay una captura de la pantalla. |
| `incompleto` | Usa una frase sin pasos: no se ejecutó. En una historia de criticidad `alta`, cuenta como falla. |

| Limpieza | Quiere decir |
|---|---|
| `limpia` | La limpieza corrió entera, o no había nada que limpiar. |
| `limpieza_fallida` | Algún paso de la limpieza falló: puede haber datos sueltos. |
| `limpieza_pendiente` | La frase de limpieza todavía no tiene pasos. |
| `no_ejecutada` | El escenario no llegó a abrir el navegador. |

Con `--informes`, Custodio deja en esa carpeta un `informe.html` para leer en el navegador: la narrativa de cada historia, cada paso con su línea y, en cada fallo, el mensaje y la captura. Ese archivo se puede adjuntar a un correo tal cual.

## 12. Buenas costumbres

- **Un escenario, una cosa.** Si el nombre lleva «y», probablemente son dos escenarios.
- **Escribe lo que ve una persona**, no cómo está hecha la página. Si no puedes nombrar un elemento por su texto, avisa al equipo: es un problema de accesibilidad, no del lenguaje.
- **Cada dato que creas lleva `${PREFIJO}`**, y cada historia que crea datos tiene `## Limpieza`.
- **Comprueba lo que importa.** `ENTONCES veo el texto "Guardado"` dice más que llegar al final sin errores.
- **Repite en una frase de negocio**, no copiando pasos entre historias.
- **Valida antes de subir.** El CI valida todas las historias de cada PR, pero es más rápido enterarse en tu computador.
