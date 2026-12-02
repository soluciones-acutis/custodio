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
