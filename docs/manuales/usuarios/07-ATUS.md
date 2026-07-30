# Manual — ATUS-SIAC (registro del visitante)

**Módulo:** ATUS, embebido en Ventanilla
**Audiencia:** AGENTE SIAC, SUPERVISOR SIAC, ADMINISTRADOR, SEDE ADMINISTRADOR, ROOT
**Versión:** 1.0
**Estado:** Vigente
**Última actualización:** 2026-07-29

---

## 1. Objetivo

Identificar al visitante por su documento, registrarlo si no existe, asignarle el
turno de la cola que corresponde y dejar la bitácora de la visita.

> ATUS ya no es una opción aparte del menú: vive dentro de **Ventanilla**. Cuando el
> agente está en una cola de registro / atención al usuario, el formulario aparece
> en el panel central.

## 2. Roles que acceden

| Rol | Puede |
|-----|-------|
| AGENTE SIAC | Buscar, registrar visitante, asignar turno, guardar bitácora |
| SUPERVISOR SIAC / ADMINISTRADOR / SEDE ADMINISTRADOR / ROOT | Lo mismo |
| AUDITOR | Solo consulta del padrón, sin escribir |

## 3. Acceso

1. Entrar a **Ventanilla** y elegir la cola de atención al usuario.
2. El formulario ATUS-SIAC se abre solo en el panel «Formulario de atención».
3. La sede se hereda de la selección de Ventanilla: no se pide dos veces.

Cuando se llama a un turno que trae documento, el formulario lo consulta solo y
avisa si la persona ya existe o si hay que registrarla.

## 4. Flujo diario

### 4.1 Datos del visitante

1. Elegir **Tipo de documento** y escribir el **número**. Pulsar **Buscar** (o Enter).
2. Resultado posible:
   - **Existe en el padrón:** se completan los campos y ya puede pasar a Atención.
   - **Existe en el espejo ATUS:** verificar los datos y pulsar **Guardar datos del visitante**.
   - **No existe:** completar nombres, apellidos y sexo, y pulsar **Guardar datos del visitante**.
3. Teléfono y correo son opcionales.

Hasta que la ficha esté guardada, la botonera de servicios permanece bloqueada y
el aviso indica exactamente qué falta.

### 4.2 Pestaña Atención — asignar el turno

Un clic en el servicio **emite el turno de inmediato**, igual que el kiosco:

- Si el visitante llegó con ticket de la cola de registro, se **reencola**
  conservando el mismo número.
- Si llegó directo al escritorio, se **crea un turno nuevo**.

La pantalla muestra el código en grande para dictárselo al ciudadano, junto con
edificio, nivel y zona. **Siguiente visitante** limpia el formulario.

### 4.3 Pestaña Visitante — bitácora

Opcional y posterior al turno. Registra trámite, oficina, procedencia, contactos y
comentario. Según el trámite se despliegan campos adicionales:

| Trámite | Campos que aparecen |
|---------|---------------------|
| Audiencias | Tipo de audiencia (primera / segunda) |
| Correspondencia | Fecha y referencia del documento, remitente, destinatario, asunto, tipo |
| Visita personal, visita a colaborador, proveedores, CFL | Comentario obligatorio |

Si el trámite ya tiene dirección vinculada, la oficina se completa sola; si no, el
agente la elige de la lista.

**Capturas (URLs):**

- [ ] Búsqueda por documento — `https://…`
- [ ] Botonera de servicios — `https://…`
- [ ] Comprobante con el código del turno — `https://…`
- [ ] Pestaña Visitante con campos de correspondencia — `https://…`

## 5. Campos y listas que administra

| Campo / lista | Origen | Editable |
|---------------|--------|----------|
| Tipo de documento | Fijo en el sistema (DUI, pasaporte, carné) | No |
| Sexo | Lista `SEXO` (H / M) | Mantenimiento → Listas |
| Trámite | Lista `LIST_TRAM` | Mantenimiento → Listas |
| Oficina / dirección | Lista `LIST_DIREC` | Mantenimiento → Listas |
| Tipo de audiencia | Lista `LIST_AUDI` | Mantenimiento → Listas |
| Tipo de correspondencia | Lista `TIPO_CORR` | Mantenimiento → Listas |
| Característica del usuario | Lista `CARACTERISTICA` (dato sensible) | Mantenimiento → Listas |

## 6. Errores frecuentes

| Síntoma | Causa probable | Qué hacer |
|---------|----------------|-----------|
| La botonera no se activa | Falta guardar la ficha del visitante | Completar documento, nombres, apellidos y sexo, y guardar |
| «Número de documento inválido» | El formato no corresponde al tipo elegido | Verificar tipo de documento y dígitos |
| «Firestore rechazó la escritura» | Reglas desactualizadas | Avisar a TI: despliegue manual de reglas |
| «Hay un campo vacío en el turno» | Sesión desactualizada | Recargar Ventanilla y repetir |
| No aparecen las listas | Falta publicar listas maestras | Mantenimiento → Listas → publicar |

## 7. Privacidad

La característica del usuario (discapacidad, afiliación, orientación) es dato
sensible: solo la ve personal autenticado. Ni el kiosco, ni la TV, ni la consulta
móvil del ciudadano reciben nombre ni documento.

## 8. Dependencias

- Padrón y espejo ATUS: [`docs/28-flujo-dui-registro-atus.md`](../../28-flujo-dui-registro-atus.md).
- Listas maestras: [manual técnico 02](../tecnicos/02-LISTAS-MAESTRAS.md).
- Operación del turno: [manual 05 — Ventanilla](05-STT-VENTANILLA.md).

## 9. Historial de cambios

| Fecha | Versión | Cambio | Autor |
|-------|---------|--------|-------|
| 2026-07-24 | 0.1 | Alta borrador estructura | Equipo |
| 2026-07-29 | 1.0 | Contenido real: ATUS embebido en Ventanilla, servicio emite turno, bitácora opcional, listas y privacidad | Equipo |
