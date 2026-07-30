# Manual — Supervisión

**Módulo:** Supervisión (`/supervision`)
**Audiencia:** SUPERVISOR SIAC, ADMINISTRADOR, SEDE ADMINISTRADOR, ROOT
**Versión:** 1.0
**Estado:** Vigente
**Última actualización:** 2026-07-29

---

## 1. Objetivo

Ver en vivo cómo va el día en la sede —por cola y por agente— y asignar a cada
agente la ventanilla en la que está sentado.

## 2. Roles que acceden

| Rol | Puede |
|-----|-------|
| SUPERVISOR SIAC | Ver métricas de su sede y asignar/liberar ventanillas |
| ADMINISTRADOR / SEDE ADMINISTRADOR / ROOT | Lo mismo, en cualquier sede que administre |
| AGENTE SIAC / AUDITOR / COMUNICACIONES | Sin acceso |

## 3. Acceso

1. Iniciar sesión y elegir **Supervisión** en el menú.
2. Seleccionar la sede en el encabezado. La selección se recuerda por usuario.
3. Dos pestañas: **Dashboard** y **Agentes activos**.

## 4. Pestaña Dashboard

### 4.1 Por cola

| Columna | Qué significa |
|---------|---------------|
| Emitidos | Tickets generados hoy por todos los canales (kiosco, ATUS, agente) |
| Atendidos | Turnos que un agente inició |
| Finalizados | Atenciones cerradas |
| Reencolados | Turnos enviados a otra cola |
| No presentados | Llamados sin respuesta |
| En espera | Fila viva en este momento |

Un clic en **Reencolados** despliega el detalle: hacia qué cola se enviaron y cuántos.

### 4.2 Por agente

Las mismas columnas, atribuidas a quien ejecutó la acción. Sirve para comparar
carga entre ventanillas y para que cada agente vea su propio total en Ventanilla.

Los contadores se reinician solos al cambiar de día, sin recargar el navegador.

## 5. Pestaña Agentes activos

Lista a quienes tienen Ventanilla abierta: correo, estado (en línea / inactivo),
colas que atiende, puesto y última señal.

Para asignar la ventanilla:

1. Seleccionar el agente en la tabla.
2. En el panel derecho elegir **Dirección** y **Cola** (opcional).
3. Escribir el **Puesto / ventanilla** —es texto libre, por ejemplo `Ventanilla 3`
   o `Módulo B2`— porque es la etiqueta que el ciudadano escucha en la TV.
4. **Guardar asignación**. El agente la recibe al instante y ya no puede cambiarla.
5. **Liberar** devuelve al agente la elección temporal de su propio puesto.

> Si dos agentes aparecen con la misma ventanilla, es porque ninguno tiene
> asignación remota y ambos escribieron lo mismo. Asignarlas desde acá lo resuelve.

**Capturas (URLs):**

- [ ] Dashboard por cola con reencolados desplegados — `https://…`
- [ ] Agentes activos y panel de asignación — `https://…`

## 6. Errores frecuentes

| Síntoma | Causa probable | Qué hacer |
|---------|----------------|-----------|
| «Missing or insufficient permissions» | Reglas desactualizadas o perfil sin rol SUPERVISOR | Avisar a TI: despliegue manual de reglas y revisar el perfil |
| Tabla de agentes vacía | Nadie tiene Ventanilla abierta en esa sede | Verificar la sede seleccionada |
| Agente aparece «inactivo» | No hay señal reciente de su navegador | Pedirle que recargue Ventanilla |
| Emitidos no cuadra con Atendidos | Hay turnos en espera o no presentados | Comparar con la columna En espera |

## 7. Dependencias

- Métricas: se escriben en la misma operación del turno, no hay proceso nocturno.
- Permisos: [`docs/06-rbac-acceso-modulos.md`](../../06-rbac-acceso-modulos.md) §4.
- Operación: [manual 05 — Ventanilla](05-STT-VENTANILLA.md).

## 8. Informe asociado

- Histórico y comparativos entre sedes: BigQuery / Looker (`infra/bigquery/README.md`).

## 9. Historial de cambios

| Fecha | Versión | Cambio | Autor |
|-------|---------|--------|-------|
| 2026-07-29 | 1.0 | Alta del manual con dashboard, agentes activos y asignación de ventanilla | Equipo |
