# 06 — RBAC y acceso restringido por módulo

**Objetivo:** cada usuario accede solo a los módulos y sedes que le corresponden.
**Estado:** implementado en React + Firestore rules (ya no en Apps Script).
**Última actualización:** 2026-08-18

> **Este documento es el contrato que implementan `src/core/auth/roles.ts` y `firestore.rules`.**
> Antes de modificar reglas o permisos hay que actualizar acá y luego alinear el código,
> nunca al revés. Toda regla nueva necesita su prueba en `tests/firestore.rules.test.mjs`.

---

## 1. Roles vigentes

Códigos en Firestore (`users/{uid}.roles`) y etiqueta que ve el usuario:

| Código | Etiqueta UI | Alcance típico |
|--------|-------------|----------------|
| `ROOT` | ROOT | Global: todos los módulos, bypass modo mantenimiento, borrados |
| `ADMIN` | ADMINISTRADOR | Global operativo; no administra perfiles ROOT |
| `ADMIN_SEDE` | SEDE ADMINISTRADOR | Config, usuarios y operación de su sede |
| `SUPERVISOR` | SUPERVISOR SIAC | Operación y supervisión de su sede; asigna ventanillas |
| `VENTANILLA` | AGENTE SIAC | Atiende su(s) cola(s); registro ATUS de sala |
| `AUDITOR` | AUDITOR | Solo lectura + hallazgos |
| `ADMIN_COMUNICACION` | COMUNICACIONES | Identidad institucional / medios |
| `AGENTE_CC` | AGENTE CC | CallCenter canal 130 — voz (F2.1+) |
| `SUPERVISOR_CC` | SUPERVISOR CC | Supervisión CallCenter (F2.1+) |
| `JEFE_CC` | JEFE CC | Jefatura Call Center — aprueba mensajes a colaboradores |
| `CORREO_CC` | CORREO CC | CallCenter — pestaña Buzones Gmail (`asesorialaboral@`) |
| `NORMATIVA` | NORMATIVA | Solo Calculadora Laboral (`/normativa`, `/calculadora`) |
| `EDITOR_DG` | EDITOR DIRECCIÓN | Fichas de su Dirección (`unidadIds`); módulo CONOCIMIENTO |
| `REVISOR_DG` | REVISOR DIRECCIÓN | Lectura de fichas de su Dirección; publicar es F8.7 |
| `COLABORADOR` | CONTACTO | Reservado (alta asistida, fase futura) |
| `ETICA` | ETICA | Reservado (canal ético, fase futura) |

Los roles aún reservados (`COLABORADOR`, `ETICA` en `SIAC_ROLES_RESERVED`) no abren módulos del shell.

---

## 2. Módulos implementados

`SiacModuleId` en `src/core/auth/roles.ts`:

| ID módulo | Ruta | Descripción |
|-----------|------|-------------|
| `MANTENIMIENTO` | `/mantenimiento` | Sedes, org, colas, servicios, usuarios, dispositivos, listas, identidad, **pestaña Manuales** |
| `VENTANILLA` | `/ventanilla` | Llamar / iniciar / finalizar / reencolar + formulario ATUS-SIAC embebido |
| `ATUS` | *(sin menú)* | Padrón ciudadano y bitácora. Se opera dentro de Ventanilla |
| `SUPERVISION` | `/supervision` | Métricas del día, agentes en línea, asignación de ventanillas |
| `CALLCENTER` | `/callcenter` | Canal 130 — bridge CRM GAS (F2.1); gestiones nativas F2.2 |
| `NORMATIVA` | `/normativa` | Calculadora laboral (asesoría) — AFP/ISSS/ISR, extras, vacaciones, aguinaldo, Quincena 25 |
| `CONOCIMIENTO` | `/conocimiento` | Fichas institucionales DG (F8). Identidad CRUD; consulta 130 en F8.8 |
| `STT_PUBLIC` | `/kiosco` `/tv` `/consulta` | Público sin sesión (dispositivo o ciudadano) |

Módulos aún no construidos (Satisfacción, NC/AC, Canal Ético, Capacitación ISO, Riesgos, Reportes, Documental) quedan fuera de esta matriz hasta que existan. `ADMIN_SEDE` **no** entra a CONOCIMIENTO: la oferta local y el enlace por Dirección están en Mantenimiento → Organización → **Oferta / enlace** (F8.6).

---

## 3. Matriz módulo × rol (acceso a pantalla)

| Módulo | ROOT | ADMIN | ADMIN_SEDE | SUPERVISOR | VENTANILLA | AUDITOR | ADMIN_COMUNICACION | AGENTE_CC | SUPERVISOR_CC | JEFE_CC | CORREO_CC | NORMATIVA |
|--------|:----:|:-----:|:----------:|:----------:|:----------:|:-------:|:------------------:|:---------:|:-------------:|:-------:|:---------:|:---------:|
| Mantenimiento | ✓ | ✓ | ✓ sede | — | — | R | R | — | — | — | — | — |
| Ventanilla | ✓ | ✓ | ✓ | ✓ | ✓ | — | — | — | — | — | — | — |
| ATUS (en Ventanilla) | ✓ | ✓ | ✓ | ✓ | ✓ | — | — | — | — | — | — | — |
| Supervisión | ✓ | ✓ | ✓ | ✓ | — | — | — | — | — | — | — | — |
| CallCenter | ✓ | ✓ | — | — | — | — | — | ✓ | ✓ | ✓ | ✓ | — |
| Alertas | ✓ | ✓ | ✓ | ✓ | — | — | — | — | propone | aprueba | — | — |
| Normativa | ✓ | ✓ | ✓ | ✓ | ✓ | — | — | ✓ | ✓ | ✓ | ✓ | ✓ |
| Público (kiosco/TV/consulta) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |

`R` = solo lectura. Escritura de catálogo la controla `isWriteAdmin` (`ROOT`, `ADMIN`, `ADMIN_SEDE`).
Publicación de identidad: `ROOT` y `ADMIN_COMUNICACION`.

Pestaña **Buzones** (Gmail): solo `CORREO_CC`, `SUPERVISOR_CC`, `JEFE_CC`, `ROOT`, `ADMIN` (`canAccessBuzonesCc`). Cuenta buzón: `asesorialaboral@mtps.gob.sv` (también `buzon.sugerencias@` vía etiquetas). Bridge: `VITE_CALLCENTER_CRM_URL`.

**Mensajes Call Center (acuse de lectura):** broadcast a `AGENTE_CC` / `SUPERVISOR_CC` / `CORREO_CC` vía `alertasSiac` (`requireAck`, `rolesAudience`). `ROOT`/`ADMIN`/`JEFE_CC` publican o aprueban; `SUPERVISOR_CC` solo crea `pendiente_aprobacion`. Acuse = `alertaEventos` con `accion: confirmar_lectura`.

### 3.1 Módulo CONOCIMIENTO (F8)

Pantalla `/conocimiento`: `ROOT`, `ADMIN`, `EDITOR_DG`, `REVISOR_DG`, `AUDITOR` (lectura).

Escritura de `kbFichas`: `ROOT` / `ADMIN` (nacional). `EDITOR_DG` crea/edita **BORRADOR** y **OBSERVADO** de su Dirección y envía a `EN_REVISION`. `REVISOR_DG` observa, aprueba y publica (`VIGENTE` → `kbPublicado`). `ADMIN_SEDE` no escribe la ficha. El agente 130 lee `kbPublicado` (F8.8), no borradores.

### 3.2 Biblioteca de manuales (`/manuales`)

No es un `SiacModuleId`. Cualquier personal autenticado abre **Manuales** (menú, Inicio y pestaña Mantenimiento → Manuales).

| Quién | Qué ve |
|-------|--------|
| `ROOT` | Tres pestañas: **Documentación** (`docs/*.md`, TRACKING, índices), **Usuario** y **Técnico** |
| Cualquier otro rol | Solo **Manual de usuario**, filtrado por `canAccessModule` / rol extra. Sin técnicos ni docs de análisis. |

La tabla de SOP de usuario vive en `src/modules/mantenimiento/lib/manualesCatalog.ts`. La UI no menciona ROOT ni el recorte de catálogo.

---

## 4. Matriz colección × operación (Firestore rules)

Contrato que valida `tests/firestore.rules.test.mjs`. `staff` = `isStaff()`
(dominio `@mtps.gob.sv` + ficha `users/{uid}` activa con rol de módulo, **incluye** `AGENTE_CC` / `SUPERVISOR_CC` / `JEFE_CC` / `CORREO_CC` / `NORMATIVA` / `EDITOR_DG` / `REVISOR_DG`).
`operador` = `canOperar()` (`ROOT`, `ADMIN`, `ADMIN_SEDE`, `SUPERVISOR`, `VENTANILLA` activos).
`operadorCC` = `canOperarCC()` (admin + `AGENTE_CC` / `SUPERVISOR_CC` / `JEFE_CC` / `CORREO_CC`) — gestiones con `origen: CALLCENTER`.

| Colección | Leer | Crear | Actualizar | Borrar |
|-----------|------|-------|------------|--------|
| `sedes` `orgUnidades` `servicios` `colas` `listasMaestras` | público | admin | admin | admin |
| `config/*` | público (kiosco/TV/login) | ROOT | ROOT | ROOT |
| `users` | propio · admin · SUPERVISOR | ROOT · invitado válido | ROOT · propio (sin roles/sedes) | ROOT |
| `turnos` | staff | anónimo válido (kiosco) o staff | operador | — |
| `turnosPublicos` | público (`get`, no `list`) | anónimo válido o staff | operador + forma pública | — |
| `colaState` | público | operador o emisión válida | operador o emisión válida | admin |
| `metricsDaily` | staff | operador | operador | admin |
| `agentPresence` | `get` propio · `list` admin/SUPERVISOR | propio uid | propio uid | admin · propio |
| `agentAssignments` | `get` propio · `list` admin/SUPERVISOR | admin · SUPERVISOR | admin · SUPERVISOR | admin · SUPERVISOR |
| `ciudadanos` | staff | operador · operadorCC | operador · operadorCC | ROOT |
| `ciudadanos/{k}/versiones` | staff | operador · operadorCC | — | — |
| `ciudadanosLegacy` | staff | — | — | — |
| `gestiones` | staff | operador (ATUS) · operadorCC (`origen:CALLCENTER`, email propio) | operador (ATUS) · operadorCC (CC) | ROOT |
| `atusEspejo` | público (`get`, no `list`) | operador · operadorCC | operador · operadorCC | ROOT |
| `auditLog` | ROOT · AUDITOR | staff (actor propio) | — | — |
| `kbFichas` | ROOT/ADMIN/AUDITOR · EDITOR/REVISOR de su Dirección | ROOT/ADMIN · EDITOR_DG (borrador de su DG) | EDITOR (borrador/observado + enviar revisión) · REVISOR (transiciones) · ROOT/ADMIN | ROOT |
| `kbPublicado` | staff | ROOT/ADMIN · REVISOR_DG (su Dirección) | idem | ROOT · ADMIN · REVISOR (su Dirección) |
| `kbVersiones` `kbAprobaciones` | ROOT/ADMIN/AUDITOR · EDITOR/REVISOR | REVISOR/ADMIN (publicar) · EDITOR/REVISOR (bitácora) | ROOT | ROOT |
| `ofertaSede` `enlaceSedeDir` | staff | ROOT/ADMIN · ADMIN_SEDE (su `sedeId`) | idem | idem |
| resto | — | — | — | — |

Reglas transversales:

1. **PII fuera de lo público.** `turnosPublicos` usa whitelist estricta de campos; nombre
   y documento del ciudadano nunca se copian ahí. `atusEspejo` expone solo 6 campos.
2. **`list` denegado** en `turnos`, `turnosPublicos` y `atusEspejo` para anónimos: el
   kiosco y la TV consultan por documento o vía `colaState`.
3. **Emisión anónima acotada.** El kiosco crea turno y avanza `colaState` con forma y
   versión validadas; no puede llamar, atender ni finalizar.
4. **`metricsDaily` no bloquea la operación.** El incremento de emitidos del kiosco va
   best-effort fuera de la transacción porque exige personal autenticado.

---

## 5. Restricción por sede

1. Todo registro operativo lleva `sedeId` (y `colaId` cuando aplique).
2. `ADMIN_SEDE`, `SUPERVISOR`, `VENTANILLA` filtran por `users/{uid}.sedeIds` en la UI
   (`filtrarSedesPorAlcance` en `roles.ts`). **Sin al menos una sede asignada el
   selector queda vacío a propósito** — no es un fallo de catálogo.
3. Al crear/editar esos roles, Mantenimiento → Usuarios exige ≥ 1 sede.
4. `ROOT` y `ADMIN` ven nacional.
5. Dispositivos kiosco/TV quedan fijados a sede/cola por `deviceCode`.
6. `EDITOR_DG` / `REVISOR_DG` recortan el catálogo F8 por `users.unidadIds` (Dirección dueña). Usuarios exige ≥ 1 Dirección al asignar esos roles.

> Pendiente conocido: el filtro por sede es de UI. Las rules aún no validan
> `sedeId ∈ users.sedeIds` en `turnos`/`colaState`. Está en la reserva técnica.

---

## 6. Guardas de aplicación

```text
Ruta protegida (RequireAuth + módulo):
  1. Firebase Auth con dominio @mtps.gob.sv
  2. users/{uid} existe y activo != false
  3. canAccessModule(roles, moduloId)
  4. sede del recurso ∈ sedeIds (salvo ROOT/ADMIN)
```

**Nunca** confiar solo en ocultar botones: toda operación repite la validación en rules.
Modo mantenimiento (`config/system`) bloquea operadores; `ROOT` conserva bypass.

---

## 7. Criterios de aceptación RBAC

1. Usuario sin módulo no entra aunque conozca la URL.
2. `AUDITOR` y `ADMIN_COMUNICACION` no pueden llamar, finalizar ni reencolar turnos.
3. Un agente no puede escribir la presencia ni la asignación de otro agente.
4. Solo `SUPERVISOR`/admin asignan ventanilla remota.
5. Ningún perfil puede publicar PII en `turnosPublicos` ni listar colecciones cerradas.
6. Cambio de módulos/roles de un usuario queda en `auditLog`.
7. Cada criterio anterior tiene prueba en `tests/firestore.rules.test.mjs`.

---

## 8. Historial

| Fecha | Cambio |
|-------|--------|
| 2026-07-24 | Alta (matriz sugerida sobre Apps Script) |
| 2026-07-29 | Reescrito a la implementación real: roles y módulos vigentes, matriz colección × operación, módulo `SUPERVISION`, criterios verificables |
| 2026-07-31 | F2.1: módulo `CALLCENTER`, roles CC activos en staff; bridge CRM vía `VITE_CALLCENTER_CRM_URL` |
| 2026-08-12 | Módulo `NORMATIVA` (`/normativa`): calculadora laboral; acceso CC + ventanilla + supervisión + admin |
| 2026-08-12 | Rol dedicado `NORMATIVA`: solo Calculadora Laboral (sin Call Center / Ventanilla / etc.) |
| 2026-08-12 | Alta lote + correo acceso SIAC; ficha personal primer ingreso (omitida si solo rol NORMATIVA) |
| 2026-08-12 | Rol `CORREO_CC`: pestaña Buzones Gmail (`asesorialaboral@`); AGENTE_CC ya no ve buzones por defecto |
| 2026-08-18 | F8 Catálogo de conocimiento: módulo CONOCIMIENTO, roles EDITOR_DG / REVISOR_DG, rules `kbFichas` por Dirección |
| 2026-08-18 | Biblioteca in-app: ROOT ve Documentación + Usuario + Técnico; el resto solo Usuario por módulo |
| 2026-08-24 | Matriz: `ciudadanos` / `atusEspejo` escritura también `operadorCC` (captura 130); prueba CC alineada |
| 2026-09-18 | Rol `JEFE_CC`: aprueba mensajes Call Center con acuse de lectura; `SUPERVISOR_CC` propone |
| 2026-09-18 | Mensajes CC: destinatarios Todos o UIDs; pestaña Mensajes en Call Center; `SUPERVISOR_CC` lee directorio users |
