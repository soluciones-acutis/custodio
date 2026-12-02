---
vocabulario: demo
dsl: 0.1.0
producto: demo
---

# Vocabulario `demo`

Las frases de negocio del sitio de demostración de `ejemplos/demo/sitio/`.

## Frase: inicio sesión como "{rol}"
- navego a `${SITIO}/entrar.html`
- completo el campo "Correo" con "${USUARIO_{rol}}"
- completo el campo "Contraseña" con "${CLAVE_{rol}}"
- presiono el botón "Entrar"
- veo el texto "Verificación en dos pasos"
- completo el campo "Código de seis dígitos" con el código generado con el secreto "${TOTP_{rol}}"
- presiono el botón "Verificar"
