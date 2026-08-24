# Manual — Ventanilla

**Módulo:** Ventanilla (`/ventanilla`)
**Audiencia:** AGENTE SIAC (`VENTANILLA`), SUPERVISOR SIAC, ADMINISTRADOR, SEDE ADMINISTRADOR, ROOT
**Versión:** 1.1  
**Estado:** Vigente  
**Última actualización:** 2026-08-18

---

## 1. Objetivo

Atender la fila del día: llamar al siguiente, iniciar y finalizar la atención,
reencolar a otra cola y marcar a quien no se presentó. Cuando la cola es de
Atención al Usuario, la misma pantalla muestra el formulario ATUS-SIAC para
registrar al visitante ([manual 07](07-ATUS.md)).

## 2. Roles que acceden

| Rol | Puede |
|-----|-------|
| AGENTE SIAC | Operar su cola: llamar, atender, finalizar, reencolar, no presentado |
| SUPERVISOR SIAC | Lo mismo, y además asignar ventanillas desde [Supervisión](13-SUPERVISION.md) |
| ADMINISTRADOR / SEDE ADMINISTRADOR / ROOT | Lo mismo, sin restricción de cola |
| AUDITOR / COMUNICACIONES | Sin acceso a esta pantalla |

## 3. Acceso

1. Abrir https://siac-mtps.web.app e iniciar sesión con la cuenta `@mtps.gob.sv`.
2. Elegir **Ventanilla** en el menú superior.
3. Seleccionar **Sede**, **Dirección** y **Cola** en la barra del encabezado.

   - **Personal directo:** cola de ventanilla asignada (Inspección u otra especializada).  
   - **Integral de sede:** opción *Todas las direcciones* — solo colas en modo *Solo integral* o *Mixto*. No llama filas de personal directo.  
   - **Por dirección:** mixto de esa Dirección (incluye sus colas directas).

4. Pulsar sobre **Puesto** y escribir la ventanilla en la que está sentado
   (por ejemplo `Ventanilla 3`). Esa etiqueta es la que escucha y ve el ciudadano en la TV.

> Si el Supervisor ya le asignó ventanilla, el campo aparece bloqueado y con la
> marca *(supervisor)*. Para cambiarlo hay que pedirlo en Supervisión.

## 4. Flujo diario

1. **Llamar siguiente.** Toma el primer turno de la fila (los prioritarios primero),
   lo anuncia en la TV con su ventanilla y lo deja en estado *Llamado*.
2. **Rellamar.** Repite el anuncio si el ciudadano no aparece. No pierde el turno.
3. **Iniciar atención.** Marca que la persona llegó al puesto. El turno pasa a *Atendiendo*.
4. **Finalizar atención.** Cierra el caso y suma uno a *Atendidos por mí hoy*.
5. **Reencolar.** Envía el turno a otra cola conservando el mismo número de ticket.
   Sirve cuando el ciudadano fue mal derivado o cuando ATUS termina el registro.
6. **No se presentó.** Solo disponible con el turno en estado *Llamado*.

Los botones se habilitan según el estado del turno: no se puede finalizar algo que
no se inició, ni marcar ausente a quien ya está siendo atendido.

**Capturas (URLs):**

- [ ] Encabezado con sede/dirección/cola y puesto — `https://…`
- [ ] Turno en atención y botones — `https://…`
- [ ] Diálogo de reencolar — `https://…`

## 5. Qué muestra la pantalla

| Bloque | Contenido |
|--------|-----------|
| Encabezado | Sede, Dirección, Cola y Puesto editable |
| Emitidos hoy en la cola | Total emitido por todos los canales (kiosco, ATUS, agentes) |
| Atendidos por mí hoy | Turnos que **usted** finalizó hoy, no los de la ventanilla vecina |
| Turno en atención | Código, ciudadano si está identificado y botones de acción |
| En espera | Fila viva de la cola seleccionada |
| Formulario de atención | ATUS-SIAC cuando la cola es de registro / atención al usuario |

Los contadores se vacían solos al cambiar el día, sin recargar el navegador.

## 6. Errores frecuentes

| Síntoma | Causa probable | Qué hacer |
|---------|----------------|-----------|
| Selector de sede vacío / solo «Selecciona una sede» | El perfil AGENTE SIAC no tiene `sedeIds` | Pedir a ROOT/ADMIN: Mantenimiento → Usuarios → editar el agente → marcar al menos una sede → Guardar. Luego cerrar sesión y volver a entrar |
| No ve una cola que sí existe | Es de personal directo y su alcance es integral de sede | Pedir modo Mixto en Mantenimiento → Organización → Colas, o asignación a esa cola |
| «Elegir ventanilla» en rojo | No escribió su puesto | Pulsar Puesto y escribirlo |
| No puede cambiar sede/cola | Tiene un turno en la mano | Finalizar, reencolar o marcar no presentado |
| Firestore rechazó la operación | Reglas desactualizadas o perfil sin rol | Avisar a TI: hay que correr el despliegue manual de reglas |
| El puesto se ve bloqueado | Asignación remota del Supervisor | Solicitar el cambio en Supervisión |
| La TV no anuncia | Volumen o pestaña sin interacción | Ver [manual 04](04-STT-TV.md) |

## 7. Dependencias

- Colas y puestos se crean en Mantenimiento ([manual 01](01-MANTENIMIENTO.md)).
- Permisos y roles: [`docs/06-rbac-acceso-modulos.md`](../../06-rbac-acceso-modulos.md).
- Registro del visitante: [manual 07 — ATUS](07-ATUS.md).

## 8. Informe asociado

- Métricas del día por cola y por agente: [Supervisión](13-SUPERVISION.md).
- Histórico analítico: BigQuery (`infra/bigquery/README.md`).

## 9. Historial de cambios

| Fecha | Versión | Cambio | Autor |
|-------|---------|--------|-------|
| 2026-07-24 | 0.1 | Alta borrador estructura | Equipo |
| 2026-08-18 | 1.1 | F05.15: integral de sede no llama colas de personal directo | Equipo |
