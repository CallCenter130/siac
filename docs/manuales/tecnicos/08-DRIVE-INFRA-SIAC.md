# Manual Técnico — Contenedor Drive e infraestructura SIAC

**Tipo:** Técnico  
**Audiencia:** TI / ROOT  
**Versión:** 0.1  
**Estado:** Borrador  
**Doc maestro:** `docs/18-infraestructura-siac.md`

## 1. Objetivo

Organizar el [Drive SIAC](https://drive.google.com/drive/folders/1lvkUsYNnkHPKCOiwvwWopJODzQM3yONT) y los libros Sheet; sincronizar `TBL_CONFIGURACION` ↔ Script Properties.

**Creación automatizada:** ejecutar en GAS `bootstrapSiacDriveInfrastructure()` (`gas/siac/SetupDrive.js`). Ver `gas/README.md`.

## 2. Subcarpetas a crear

`01_CONFIG`, `02_LISTAS`, `03_HISTORICOS`, `04_LOGS`, `05_EVIDENCIAS`, `06_IDENTIDAD`, `07_EXPORT_BQ`, `08_BACKUP`.

## 3. Plataforma

| Pieza | Valor |
|-------|-------|
| Hosting | https://siac-mtps.web.app |
| Firestore | DB `siac` · us-central1 · Enterprise |
| GAS | `16xTfHICAw0EcK5zzZanFsg4IIuHG3lXTI6TK2rIoZfaqXBfESM05W4Ou` |

## 4. Históricos y logs

Solo en Sheets (`03_HISTORICOS`, `04_LOGS`) — datos reutilizables. Runtime vivo en Firestore.

## 5. GCP

Vincular el proyecto GAS al GCP del Firebase SIAC; activar APIs Drive, Sheets, Firestore, BigQuery (fase BI), Gmail si CRM.

## Historial

| Fecha | Versión | Cambio |
|-------|---------|--------|
| 2026-07-24 | 0.1 | Alta |
