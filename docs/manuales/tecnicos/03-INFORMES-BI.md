# Manual Técnico — Informes BI (BigQuery / Looker / jsPDF)

**Tipo:** Técnico  
**Audiencia:** TI / analítica / desarrollo  
**Versión:** 0.2  
**Estado:** Pipeline ATUS↔SIAC por `KEY_ATUS` documentado  
**Última actualización:** 2026-09-18  
**Uso operativo (generar PDF / abrir tablero):** [`../usuarios/12-INFORMES-USUARIO.md`](../usuarios/12-INFORMES-USUARIO.md)  
**Export CSV Call Center + buzones (Looker Studio):** [`../usuarios/18-DATOS-DATASTUDIO.md`](../usuarios/18-DATOS-DATASTUDIO.md)  
**Informe mensual CC → Sheet `DB_InformeCCSIAC` + Looker (Siac ≥ v37):** [`../usuarios/19-INFORME-MENSUAL-LOOKER.md`](../usuarios/19-INFORME-MENSUAL-LOOKER.md)

---

## 1. Objetivo técnico

Configurar pipeline de hechos → BigQuery → Looker Studio y plantillas jsPDF por módulo.

## 2. Alcance

- Datasets, tablas, exports lote, permisos Looker, plantillas PDF.  
- **No** incluye “cómo pulsa el botón el supervisor” (manual de usuario).

## 3. Pipeline ATUS Sheet → BigQuery (activo en repo)

**Guía completa:** [`../../infra/bigquery/README.md`](../../infra/bigquery/README.md)

| Tabla BQ | Fuente | Export |
|----------|--------|--------|
| `mtps_atencion.dim_ciudadano_atus` | ATUS `dba_DATOS_USUARIO` | `atus/ExportBq.js` → CSV en `07_EXPORT_BQ` |
| `mtps_atencion.fact_turnos_siac` | Firestore `turnos` | `gas/siac/ExportTurnosBq.js` → CSV |
| `mtps_atencion.v_turnos_con_atus` | Vista JOIN | `key_atus` / `ciudadano_key_atus` |

**Seguridad:** ATUS Web App permanece dominio-only; el export lo ejecuta GAS autenticado.

**DDL:** [`../../infra/bigquery/schema.sql`](../../infra/bigquery/schema.sql)

## 4–11. _(Resto pendiente — jsPDF plantillas por módulo, Looker páginas)_

## Historial

| Fecha | Versión | Cambio | Autor |
|-------|---------|--------|-------|
| 2026-07-24 | 0.1 | Alta / reclasificado como técnico | Equipo |
| 2026-07-28 | 0.2 | Pipeline KEY_ATUS ATUS↔SIAC↔BQ | Equipo |
| 2026-09-18 | 0.2 | Enlace mensual CC: Siac ≥ v37 + doc 19 actualizado | Equipo |
