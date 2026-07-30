# Manual — Mantenimiento general

**Módulo:** Mantenimiento general  
**Audiencia:** ROOT, ADMIN_SEDE  
**Versión:** 0.1  
**Estado:** Borrador  
**Última actualización:** 2026-07-24  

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

1. Ingresar a la aplicación SGAU (Firebase Hosting).  
2. Autenticarse con cuenta del dominio institucional.  
3. Verificar que el usuario tenga el módulo habilitado en Mantenimiento.

## 4. Flujos paso a paso

_(Pendiente de captura en UAT del módulo.)_

**Capturas (URLs):**

- [ ] Pantalla principal — `https://…`  
- [ ] Flujo completo — `https://…`  

## 5. Campos y listas que administra

| Campo / lista | Origen | Editable |
|---------------|--------|----------|
| _(completar)_ | Listas maestras / FS / Identidad | Sí/No |

## 6. Errores frecuentes

| Síntoma | Causa probable | Qué hacer |
|---------|----------------|-----------|
| Acceso denegado | Sin módulo o sede | Solicitar a ROOT |
| Al guardar agente: «requieren al menos una sede» | Rol AGENTE/SUPERVISOR/SEDE ADMIN sin sede marcada | Marcar ≥ 1 sede en el formulario y guardar |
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
