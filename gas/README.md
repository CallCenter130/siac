# GAS SIAC — Bootstrap Drive + Firestore sync

## Archivos

| Archivo | Rol |
|---------|-----|
| `Config.js` | `getProp`, `syncConfigFromSheet`, `saveConfigProperty`, `logAction` |
| `SetupDrive.js` | **Crea** carpetas + Spreadsheets + semillas (F0.0) |
| `Firestore.js` | Cliente REST Firestore DB `siac` (SA o OAuth) |
| `ListasSync.js` | **`publicarListasMaestras`** Sheet → FS (F0.4) |
| `CitasLookup.js` | Lookup citas DTIC en Sheet diario — doc 24 |
| `Menu.js` | Menú **SIAC** en Spreadsheet |
| `appsscript.json` | Scopes Drive, Sheets, Datastore, UrlFetch |

## Cómo ejecutar bootstrap (una vez)

1. Desde la **raíz** `TomaTurno/` (`.clasp.json` → `"rootDir": "gas"`):
   ```bash
   clasp.cmd push --force
   ```
2. Editor GAS: autorizar permisos.
3. **`bootstrapSiacDriveInfrastructure`** → `"success": true`.
4. **`reportSiacDriveIds`** → IDs en log / `docs/TRACKING-F0.md`.

## Publicar listas (F0.4)

Ver **[docs/26-publicar-listas-f04.md](../docs/26-publicar-listas-f04.md)**.

Resumen: propiedad script `FIREBASE_SA_JSON` = JSON de la SA → ejecutar **`publicarListasMaestras`**.

## Qué crea el bootstrap

Bajo Drive `1lvkUsYNnkHPKCOiwvwWopJODzQM3yONT`:

- Carpetas `01_CONFIG` … `08_BACKUP`
- `SIAC_CONFIG`, `SIAC_LISTAS_MAESTRAS`, `SIAC_LOGS`, HIST_*

Idempotente: re-ejecutar no duplica por nombre.
