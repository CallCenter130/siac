# Plantillas Drive / Sheets — F0.0

**Preferido (integridad):** no importar a mano. Usar GAS:

→ Ejecutar `bootstrapSiacDriveInfrastructure()` en `gas/siac/SetupDrive.js`  
→ Guía: [`../../gas/README.md`](../../gas/README.md)

Los CSV de esta carpeta quedan como **referencia / respaldo** si se necesita reimportar una hoja.

Drive raíz: https://drive.google.com/drive/folders/1lvkUsYNnkHPKCOiwvwWopJODzQM3yONT

| CSV | Libro | Hoja |
|-----|-------|------|
| `TBL_CONFIGURACION.csv` | SIAC_CONFIG | TBL_CONFIGURACION |
| `LISTAS_MAESTRAS.csv` | SIAC_LISTAS_MAESTRAS | LISTAS_MAESTRAS |
| `TBL_LOG_HISTORICO.csv` | SIAC_LOGS | TBL_LOG_HISTORICO |
| `SIAC_CITAS_DIA.csv` | SIAC_CITAS_DIA | CITAS_HOY (temporal diario DTIC → doc 24) |
| `ATUS_DIM_CIUDADANO.csv` | *(staging BQ)* | Export ATUS `KEY_ATUS` → `07_EXPORT_BQ` / BigQuery `dim_ciudadano_atus` (doc 29 · `infra/bigquery/`) |
