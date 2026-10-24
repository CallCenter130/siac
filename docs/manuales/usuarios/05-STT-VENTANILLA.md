# Manual — Ventanilla

**Módulo:** Ventanilla (`/ventanilla`)
**Audiencia:** AGENTE SIAC (`VENTANILLA`), SUPERVISOR SIAC, ADMINISTRADOR, SEDE ADMINISTRADOR
**Versión:** 1.2  
**Estado:** Vigente  
**Última actualización:** 2026-10-24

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
| ADMINISTRADOR / SEDE ADMINISTRADOR | Lo mismo, sin restricción de cola |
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
| Selector de sede vacío / solo «Selecciona una sede» | El perfil AGENTE SIAC no tiene `sedeIds` | Pedir a un administrador: Mantenimiento → Usuarios → editar el agente → marcar al menos una sede → Guardar. Luego cerrar sesión y volver a entrar |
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

## 9. Checklist de regresión (V1–V41)

Lista de lo que ya funciona. Cada cambio de Ventanilla o del formulario ATUS-SIAC
se prueba contra estos puntos antes de pedir el paso a producción. El detalle
técnico está en el análisis rector de Ventanilla + ATUS.

### Contexto del puesto

- [ ] **V1** Al recargar, la sede se conserva. Un administrador de sede solo ve las suyas. Sin sedes asignadas, aparece el aviso de alcance.
- [ ] **V2** La dirección se conserva, incluida «Toda la sede». Un agente integral ve esa opción; uno de dirección, solo la suya.
- [ ] **V3** La cola se conserva, incluida la opción de varias colas. En mixto, «Llamar siguiente» llama entre ellas y el PDF de cierre diario queda deshabilitado.
- [ ] **V4** El puesto escrito se recuerda y es el que se ve en la TV al llamar.
- [ ] **V5** Una asignación hecha desde Supervisión bloquea los selectores. Al liberarla se desbloquean. Un administrador nacional no queda bloqueado.
- [ ] **V6** Con la pausa del supervisor, aparece el banner y no deja llamar.
- [ ] **V7** Fuera del perímetro de la sede, la geo-cerca bloquea con su mensaje.
- [ ] **V8** Una cola sin TV de anuncio muestra el aviso.
- [ ] **V9** Una sede sin colas muestra el aviso y la página no se rompe.
- [ ] **V10** En mantenimiento, el agente queda bloqueado y un administrador nacional entra.

### Fila y turno

- [ ] **V11** La lista de espera se actualiza sola.
- [ ] **V12** Con la cola «Registro de Usuario» se ven hasta 40 turnos de la sede. Con otra cola, 12.
- [ ] **V13** En Supervisión → Agentes activos el agente aparece en línea.
- [ ] **V14** Al finalizar, «Atendidos por mí» sube en uno. Al cambiar de día vuelve a cero sin recargar.
- [ ] **V15** Al recargar con un turno llamado propio, se recupera. Nunca se toma el turno de otro agente.
- [ ] **V16** «Llamar siguiente» toma al primero (prioritario primero). La TV muestra el código y el puesto.
- [ ] **V17** «Rellamar» vuelve a anunciar y sube el contador de llamados.
- [ ] **V18** «Iniciar atención» arranca el temporizador.
- [ ] **V19** «Finalizar atención» deja el turno atendido, lo saca de la fila y sube la métrica.
- [ ] **V20** «No presentado» deja el turno en ese estado y Supervisión lo cuenta.
- [ ] **V21** Reencolar un turno de registro conserva el código, lo deja al final de la cola destino y exige motivo.
- [ ] **V22** Con tres turnos marcados y «Grupo», los tres se mueven.
- [ ] **V23** La tarjeta muestra código, nombre (solo en la pantalla del agente), estado y tiempos. El nombre no sale en la TV.
- [ ] **V24** El documento de la tarjeta se ve como `DUI-#########` (o la clave del documento).
- [ ] **V25** «Emitidos hoy» cuadra con Supervisión → Dashboard.

### Documentos

- [ ] **V26** El PDF del ticket trae el código y el QR.
- [ ] **V27** El historial de lectura del turno muestra los cambios de estado, con actor y hora.
- [ ] **V28** Con una sola cola, el PDF de cierre diario se descarga. En mixto el botón queda deshabilitado y con su aviso.

### Formulario ATUS-SIAC

- [ ] **V29** Con un turno de registro en mano aparece el formulario. En una cola de servicio, sin ese turno, no aparece.
- [ ] **V30** Quien no tiene el módulo ATUS ve el aviso ámbar, no el formulario.
- [ ] **V31** Con un DUI válido se ve la clave `DUI-#########`. Si el número es inválido, no hay vista previa.
- [ ] **V32** Una ficha del padrón muestra el aviso verde. Una del espejo muestra el aviso celeste y pide completar el sexo.
- [ ] **V33** Un turno con documento precarga la búsqueda y los nombres.
- [ ] **V34** Guardar una ficha nueva crea el padrón. Al editar se conserva la versión anterior.
- [ ] **V35** «Limpiar» vacía los campos y no toca el turno.
- [ ] **V36** En Atención, elegir un servicio reencola el turno en mano. Sin turno, busca el registro del día o crea uno.
- [ ] **V37** Tras emitir se ven el código grande y el QR. «Agregar bitácora» abre la pestaña Visitante.
- [ ] **V38** El ticket colectivo con tres documentos crea un grupo. Un documento repetido se rechaza.
- [ ] **V39** Correspondencia sin remitente da error. Audiencia sin tipo da error. Si queda bien, aparece «Gestión registrada».
- [ ] **V40** El historial del visitante lista turnos, gestiones y casos, del más reciente al más antiguo.
- [ ] **V41** Tras asignar el servicio, el mensaje corresponde a esa acción. Tras guardar una gestión, la tarjeta del turno sigue en pantalla.

## 10. Historial de cambios

| Fecha | Versión | Cambio | Autor |
|-------|---------|--------|-------|
| 2026-07-24 | 0.1 | Alta borrador estructura | Equipo |
| 2026-08-18 | 1.1 | F05.15: integral de sede no llama colas de personal directo | Equipo |
| 2026-10-24 | 1.2 | Checklist manual V1–V41 de regresión de Ventanilla | Equipo |
