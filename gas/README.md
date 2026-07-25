# GAS SIAC — Bootstrap Drive

## Archivos

| Archivo | Rol |
|---------|-----|
| `Config.js` | `getProp`, `syncConfigFromSheet`, `saveConfigProperty`, `logAction` |
| `SetupDrive.js` | **Crea** carpetas + Spreadsheets + semillas (F0.0) |
| `CitasLookup.js` | Lookup citas DTIC en Sheet diario (`buscarCitaPorDui`) — doc 24 |
| `appsscript.json` | Scopes Drive **completo** + Sheets |

## Cómo ejecutar (una vez)

1. Desde la **raíz** `TomaTurno/` (donde está `.clasp.json` con `"rootDir": "gas"`):
   ```bash
   clasp.cmd push
   ```
   Eso sube **solo** el contenido de `gas/` (Config.js, SetupDrive.js, appsscript.json), no el front React.
2. En el editor GAS: autorizar permisos (Drive + Sheets).
3. Ejecutar función: **`bootstrapSiacDriveInfrastructure`** (no solo `report…`).
   - En el log debe salir `"success": true` y un objeto `created` con IDs de archivos.
   - Si falla, el log muestra `"success": false` y `error`.
4. Luego **`reportSiacDriveIds`**: debe listar Properties llenos + `onDrive` con los Sheets.
5. Copiar IDs a `docs/TRACKING-F0.md`.

> **No** hace falta `cd gas`. Clasp lee `.clasp.json` en la raíz y usa `rootDir: "gas"`.  
> Si `rootDir` estuviera vacío, intentaría subir `.js` de toda la app (peligroso).

La función es **idempotente**: re-ejecutar no duplica carpetas/archivos con el mismo nombre.

## Qué crea

Bajo Drive `1lvkUsYNnkHPKCOiwvwWopJODzQM3yONT`:

- Carpetas `01_CONFIG` … `08_BACKUP` (+ subcarpetas evidencias/identidad/backup)
- `SIAC_CONFIG` → `TBL_CONFIGURACION` sembrada
- `SIAC_LISTAS_MAESTRAS` → `LISTAS_MAESTRAS` con filas piloto
- `SIAC_LOGS` → `TBL_LOG_HISTORICO` + `TBL_AUDIT_ADMIN`
- `SIAC_HIST_TURNOS` / `GESTIONES` / `CASOS`

Y deja todos los IDs en Script Properties vía `syncConfigFromSheet()`.
