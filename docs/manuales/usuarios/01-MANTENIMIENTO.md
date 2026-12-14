# Manual — Mantenimiento general

**Módulo:** Mantenimiento general  
**Audiencia:** ADMINISTRADOR, SEDE ADMINISTRADOR  
**Versión:** 0.4  
**Estado:** Borrador  
**Última actualización:** 2026-12-10  

> Completar siguiendo [`_PLANTILLA.md`](_PLANTILLA.md).  
> Capturas: pegar solo URLs del contenedor externo.

---

## 1. Objetivo

Sedes, colas, usuarios, dispositivos, modo sistema.

## 2. Roles que acceden

| Rol | Puede |
|-----|-------|
| Ver audiencia arriba | Operar según RBAC del módulo |

## 3. Acceso

1. Ingresar a la aplicación SIAC (Firebase Hosting).  
2. Autenticarse con cuenta del dominio institucional.  
3. Verificar que el usuario tenga el módulo habilitado en Mantenimiento.
4. **Manuales** — pestaña al final de Mantenimiento, o menú **Manuales**.

## 4. Flujos paso a paso

**Usuarios y roles** — pestaña **Usuarios** (altas) y subpestaña **Roles** (consulta). Lectura completa: [17 — Roles, funciones y usuarios](17-ROLES-Y-USUARIOS.md). Biblioteca: **Manuales** → Manual de usuario → ese artículo.

Organización (Mantenimiento):

1. **Árbol** — matriz nacional por defecto (**Todas**). Solo se listan direcciones que ya tienen servicios. El combo de sede muestra únicamente sedes con oferta. Para crear cola o disposición hay que elegir una sede. La cola nueva nace en modo **Mixto** y pide zona (edificio/nivel) si la sede ya usa zonas, para que la TV de piso la anuncie.  
2. **Catálogo** — igual: solo direcciones con servicios; unidades nuevas nacen en Sede Central.  
3. **Oferta / enlace** — el encargado marca qué servicios se brindan en **su** sede y carga un contacto por Dirección. No abre kiosco.  
4. **Colas** / **Disposición** — listados (con **Todas** se ve el inventario nacional y una columna Sede). El combo solo incluye sedes que ya tienen colas o disposición, según la pestaña.

_(Capturas UAT pendientes.)_

**Capturas (URLs):**

- [ ] Pantalla principal — `https://…`  
- [ ] Flujo completo — `https://…`  

### Pausas (ROOT / ADMIN)

Pestaña **Pausas**: tiempo, cantidad y modo de cada tipo de pausa (Call Center, Ventanilla, Toma Turno).

1. Elija el área y abra **Catálogo**.
2. Por tipo: **Modo** (*Por pausa* o *Bolsa diaria*), **Tiempo (min)** (vacío = sin límite), **Cantidad por día** (vacío = sin límite de veces) y **Al superar la cantidad** (*No permitir* o *Permitir y marcar exceso*).
3. Escriba el motivo (mín. 5 caracteres) y guarde. Queda en la bitácora (Auditoría).
4. Valores de fábrica: Baño 7 min sin cantidad; Alimentación 1 al día de 40 min; Descanso bolsa de 30 min.

Aplica a las pausas iniciadas después de guardar. JEFE_CC edita Call Center desde Supervisión → Admin. de pausas.

## 5. Campos y listas que administra

| Campo / lista | Origen | Editable |
|---------------|--------|----------|
| Sedes | Firestore `sedes` | Sí (admin) |
| Colas — modo de atención | `colas.modoAtencion` | Personal directo / Solo integral / Mixto (F05.15) |
| Usuarios — alcance | `unidadIds` / `colaIds` | Por cola, por dirección, o integral de sede |
| Usuarios — catálogo F8 | `EDITOR_DG` / `REVISOR_DG` + `unidadIds` | Dirección dueña de las fichas |

El kiosco no muestra el modo: solo el nombre del servicio. El modo limita quién llama la fila en Ventanilla.

## 6. Errores frecuentes

| Síntoma | Causa probable | Qué hacer |
|---------|----------------|-----------|
| Acceso denegado | Sin módulo o sede | Solicitar a un administrador |
| Al guardar agente: «requieren al menos una sede» | Rol AGENTE/SUPERVISOR/SEDE ADMIN sin sede marcada | Marcar ≥ 1 sede en el formulario y guardar |
| Al guardar EDITOR/REVISOR: falta Dirección | Rol de catálogo sin `unidadIds` | Marcar ≥ 1 Dirección dueña |
| El agente ve selector de sede vacío en Ventanilla | Perfil sin `sedeIds` | Editar el usuario, asignar sede(s), pedir que cierre sesión y vuelva a entrar |

## 7. Dependencias

- Ver plan de trabajo `docs/13-plan-de-trabajo.md`.  
- Listas: `docs/15-listas-maestras-y-aclaracion-hardware.md`.  

## 8. Informe asociado

- jsPDF: _(definir al implementar)_  
- Looker: _(definir al implementar)_  

## 9. Historial de cambios

| Fecha | Versión | Cambio | Autor |
|-------|---------|--------|-------|
| 2026-07-24 | 0.1 | Alta borrador estructura | Equipo |
| 2026-08-18 | 0.2 | Modo de cola (directo / integral / mixto) F05.15 | Equipo |
| 2026-08-18 | 0.3 | Alta EDITOR/REVISOR de Dirección (catálogo F8) | Equipo |
| 2026-12-10 | 0.4 | Pestaña Pausas: modo, tiempo, cantidad y exceso por cantidad | Equipo |
