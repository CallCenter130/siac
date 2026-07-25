# Manual Técnico — Listas maestras (Sheet ↔ Firestore)

**Tipo:** Técnico  
**Audiencia:** ROOT técnico, editores de catálogo con apoyo TI  
**Versión:** 0.1  
**Estado:** Borrador  
**Última actualización:** 2026-07-24  
**Doc arquitectura:** `docs/15-listas-maestras-y-aclaracion-hardware.md`  
**Uso funcional del panel:** ver también [`../usuarios/01-MANTENIMIENTO.md`](../usuarios/01-MANTENIMIENTO.md)

---

## 1. Objetivo técnico

Administrar el archivo único `MTPS_SGAU_ListasMaestras`, hoja `LISTAS_MAESTRAS`, y el espejo a Firestore (`listasMaestras/*` + `listasMeta.version`).

## 2. Estructura de columnas

Ver doc 15. Campos: `codCategoria`, `categoria`, `codLista`, `lista`, `descripcion`, `valorExtra`, `orden`, `activo`, `sedeId`, auditoría.

## 3. Dónde se guarda

| Capa | Lugar |
|------|-------|
| Edición | Google Sheet |
| Runtime app | Firestore espejo |
| Sync | Menú/botón **Publicar listas** |

## 4–11. _(Completar con plantilla técnica: sync, validaciones, troubleshooting)_

## Historial

| Fecha | Versión | Cambio | Autor |
|-------|---------|--------|-------|
| 2026-07-24 | 0.1 | Alta / reclasificado como técnico | Equipo |
