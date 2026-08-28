# Manual — Roles, funciones y usuarios

**Tipo:** Usuario  
**Módulo:** Mantenimiento → Usuarios (`/mantenimiento`, pestaña Usuarios)  
**Audiencia:** ADMINISTRADOR, SEDE ADMINISTRADOR (quienes dan de alta personal)  
**Versión:** 1.1  
**Estado:** Vigente  
**Última actualización:** 2026-08-28  

---

## 1. ¿Para qué sirve?

Define **quién puede entrar a cada pantalla** y **qué puede hacer** (operar turnos, configurar catálogo, solo lectura).  
No se inventan roles en caliente: cada código es un contrato. Este manual es la lectura operativa; el detalle técnico está en los documentos enlazados al final.

## 2. Cómo encontrarlo en la biblioteca

1. Inicie sesión en SIAC con cuenta `@mtps.gob.sv`.  
2. Abra **Manuales** en el menú (o Mantenimiento → pestaña **Manuales**).  
3. En **Manual de usuario**, elija **Roles, funciones y usuarios** (este documento, `17-ROLES-Y-USUARIOS.md`).  

En el panel: **Mantenimiento → Usuarios → Roles** muestra la misma matriz (alcance, módulos, usuarios con ese rol).

## 3. Quién puede usarlo

| Rol | Qué puede hacer |
|-----|-----------------|
| ADMINISTRADOR | Alta/edición de personal (salvo la cuenta de máximo privilegio). Ve el catálogo de roles. Puede registrar una *propuesta* de rol (no otorga acceso). No elimina perfiles. |
| SEDE ADMINISTRADOR | Catálogo y operación de su sede. Ve roles. |
| SUPERVISOR SIAC / AGENTE SIAC | No administran usuarios. El rol se les **asigna**; no lo editan. |
| AUDITOR | Lectura de Mantenimiento; no opera turnos ni da de alta personal. |

## 4. Cómo ingresar a Usuarios

1. Menú **Mantenimiento**.  
2. Pestaña **Usuarios**.  
3. Subpestaña **Usuarios** (altas) o **Roles** (consulta de alcances).

Correo institucional, roles y sedes. El UID de Google se vincula al primer inicio de sesión.

## 5. Roles vigentes (código → función)

El código es el que se guarda en el perfil. La etiqueta es lo que ve en pantalla.

| Código | Etiqueta | Alcance | Función principal | Módulos |
|--------|----------|---------|-------------------|---------|
| `ADMIN` | ADMINISTRADOR | Nacional | Administración operativa nacional | Mantenimiento, Ventanilla, ATUS, Supervisión, Call Center, Normativa, Conocimiento, Alertas |
| `ADMIN_SEDE` | SEDE ADMINISTRADOR | Su(s) sede(s) | Catálogo, usuarios y operación de su sede | Mantenimiento, Ventanilla, ATUS, Supervisión, Normativa, Alertas |
| `SUPERVISOR` | SUPERVISOR SIAC | Su(s) sede(s) | Métricas y **asignar ventanillas**. Opera turnos | Ventanilla, ATUS, Supervisión, Normativa, Alertas |
| `VENTANILLA` | AGENTE SIAC | Sede + cola/dirección | Llamar, atender, finalizar, reencolar. ATUS en cola RU | Ventanilla, ATUS, Normativa |
| `AUDITOR` | AUDITOR | Nacional | Solo lectura + hallazgos | Mantenimiento (lectura), Conocimiento (lectura) |
| `ADMIN_COMUNICACION` | COMUNICACIONES | Nacional | Identidad institucional (marca, textos) | Mantenimiento (lectura / identidad) |
| `AGENTE_CC` | AGENTE CC | Nacional | Canal 130 (voz) | Call Center, Normativa |
| `SUPERVISOR_CC` | SUPERVISOR CC | Nacional | Supervisión 130 y buzones | Call Center, Normativa, Alertas |
| `CORREO_CC` | CORREO CC | Nacional | Buzones Gmail (`asesorialaboral@`) | Call Center, Normativa |
| `NORMATIVA` | NORMATIVA | Nacional | Solo calculadora laboral | Normativa |
| `EDITOR_DG` | EDITOR DIRECCIÓN | Su Dirección | Borradores de fichas de conocimiento | Conocimiento |
| `REVISOR_DG` | REVISOR DIRECCIÓN | Su Dirección | Revisar y publicar fichas | Conocimiento |
| `COLABORADOR` | CONTACTO | — | **Reservado** (fase futura). No abre menú | — |
| `ETICA` | ETICA | — | **Reservado** (canal ético). No abre menú | — |

Kiosco, TV y consulta ciudadana no piden rol: son pantallas públicas de dispositivo.

## 6. Alcance (más fino que el rol)

El rol abre el **módulo**. El recorte territorial va en el perfil:

| Campo | Cuándo se exige | Efecto |
|-------|-----------------|--------|
| Sedes (`sedeIds`) | AGENTE SIAC, SUPERVISOR SIAC, SEDE ADMINISTRADOR | Sin sede, Ventanilla/Supervisión quedan sin selector |
| Dirección (`unidadIds`) | EDITOR / REVISOR DIRECCIÓN, o agente «por dirección» | Recorta fichas F8 o colas de esa Dirección |
| Colas (`colaIds`) | Agente «por cola» | Solo opera esas colas |

ADMINISTRADOR y SEDE ADMINISTRADOR (este último con sedes asignadas) cubren la operación nacional o local. ADMINISTRADOR ve **nacional** (no hace falta marcar sede).

Un agente puede ser **integral de sede**, **por dirección** o **por cola** sin cambiar de rol: sigue siendo `VENTANILLA`.

## 7. Paso a paso — asignar un rol (alta)

1. Mantenimiento → **Usuarios** → **+ Usuario**.  
2. Correo `@mtps.gob.sv`.  
3. Marcar uno o más roles de la lista (no escriba códigos a mano).  
4. Si el rol exige sede: marcar al menos una.  
5. Si es EDITOR/REVISOR: marcar al menos una Dirección.  
6. Guardar. La persona entra al primer login con Google.

Para **ver** qué abre un rol sin editar a nadie: Usuarios → **Roles** → clic en la fila.

## 8. Qué no hacer

- No inventar un código de rol «para probar». El menú y las reglas no lo reconocerán.  
- No dejar AGENTE/SUPERVISOR/SEDE ADMIN sin sede.  
- Una *propuesta* de rol (botón en la pestaña Roles) **no otorga acceso**. Queda registrada para que TI la implemente.

## 9. Problemas frecuentes

| Problema | Qué intentar |
|----------|----------------|
| «Tu perfil no tiene módulos» | Pedir a un administrador que asigne un rol vigente en Usuarios |
| Selector de sede vacío | Falta sede en el perfil; editar usuario y volver a entrar |
| Entra a Ventanilla pero no a ATUS | El formulario ATUS va en cola **Registro de Usuario**; hace falta rol AGENTE (o superior) y módulo ATUS |
| Ve Call Center pero no Ventanilla | Es AGENTE CC, no AGENTE SIAC; son canales distintos |
| Acceso denegado al guardar | El perfil no tiene permiso de escritura, o intenta editar una cuenta que no le corresponde |

## 10. Dónde pedir ayuda / documentos relacionados

- En la app: **Mantenimiento → Usuarios → Roles** (misma matriz).  
- Uso del panel de altas: [01 — Mantenimiento](01-MANTENIMIENTO.md).  
- Ventanilla: [05 — Ventanilla](05-STT-VENTANILLA.md).  
- ATUS: [07 — ATUS](07-ATUS.md).  
- Supervisión: [13 — Supervisión](13-SUPERVISION.md).  

## 11. Historial

| Fecha | Versión | Cambio | Autor |
|-------|---------|--------|-------|
| 2026-08-28 | 1.0 | Alta: catálogo operativo de roles | SIAC |
| 2026-08-28 | 1.1 | Sin mención del rol de máximo privilegio en el manual de usuario | SIAC |
