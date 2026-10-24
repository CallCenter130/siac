# GAS — SIAC + puente ATUS

`clasp` usa `"rootDir": "gas"` (ver `.clasp.json` local; la plantilla vacía es `.clasp.json.example`).  
`appsscript.json` queda en esta carpeta; el código vive en subcarpetas.  
Ese manifiesto debe conservar `webapp.executeAs` = `USER_DEPLOYING` y `webapp.access` = `ANYONE_ANONYMOUS`. Sin ese bloque, `clasp push` borra la configuración del Web App que está en vivo.

La captura automática de llamada en pausa o calificando está en `siac/EVIDENCIA-LLAMADA-ESTADO.md` (`enviarCapturaPantallaAutomatica` en `siac/CapturasChat.js`).

```text
gas/
  appsscript.json          ← scopes del proyecto SIAC (scriptId solo en .clasp.json local)
  siac/                    ← núcleo SIAC (Drive, listas, citas, turnos BQ)
  atus/                    ← puente Sheet ATUS → Firestore espejo (mismo deploy SIAC)
  README.md
```

**Importante:** esto **no** es el proyecto Apps Script “ATUS Sistema”.  
El Web App ATUS (dominio) está en el repo hermano [`../atus/`](../../atus/).  
`gas/atus/` solo contiene el **job SIAC** que lee el Sheet ATUS y escribe `atusEspejo` en Firestore `siac`.

## Carpetas

| Carpeta | Deploy | Contenido |
|---------|--------|-----------|
| [`siac/`](siac/) | `clasp push` → proyecto **SIAC** | Config, Drive, Firestore client, listas, geografía SV, seed CC, citas, export turnos, menú |
| [`atus/`](atus/) | mismo `clasp push` | `SyncEspejoAtus.js` + `SyncTelIndexAtus.js` (F2.2c) |

## Push

Desde la raíz `TomaTurno/`:

```bash
clasp.cmd push --force
```

En el editor GAS verás las carpetas `siac` y `atus`.

**Último push registrado:** 2026-08-07 · 12 archivos · cuenta `callcenter@mtps.gob.sv` · ver [doc 34](../docs/34-go-live-piloto-2026-08-07.md).  
Si aparece `invalid_grant` / `invalid_rapt`: `clasp.cmd login` y reintentar.

## Archivos SIAC (`siac/`)

| Archivo | Rol |
|---------|-----|
| `Config.js` | `getProp`, `syncConfigFromSheet`, `saveConfigProperty`, `logAction` |
| `SetupDrive.js` | Crea carpetas + Spreadsheets + semillas (F0.0) |
| `Firestore.js` | Cliente REST Firestore DB `siac` |
| `ListasSync.js` | `publicarListasMaestras` Sheet → FS (F0.4) |
| `SeedListasCallCenter.js` | Seed PERSONERIA / LUGARDENUNCIA / SECTOR / CLASIFICACION |
| `GeografiaData.js` | 14+44+262 filas SV (coords aprox.) |
| `GeografiaSync.js` | Hoja `GEOGRAFIA` + listas + `geografia/*` |
| `LogAgenteHist.js` | Estructura hoja `Log_Agente` (histórico llamadas agentes CC) |
| `CitasLookup.js` | Lookup citas DTIC — doc 24 |
| `ExportTurnosBq.js` | Turnos del día → CSV `07_EXPORT_BQ` |
| `FinDeDia.js` | F05.12 — archiva turnos → `SIAC_HIST_TURNOS` + CSV; purga FS opcional |
| `HistoricoPersistente.js` | F1.4 — gestiones + casos cerrados → HIST; orquesta fin de día completo |
| `ServiciosSync.js` | F1.2 — hoja SERVICIOS → `servicios/*` |
| `Menu.js` | Menú **SIAC** en Spreadsheet |
| `CapturasChat.js` | JPEG o PNG de pantalla → Drive + tarjeta en Google Chat (`doPost`) |

## Archivos puente ATUS (`atus/`)

| Archivo | Rol |
|---------|-----|
| `SyncEspejoAtus.js` | Sheet `dba_DATOS_USUARIO` → `atusEspejo/{KEY_ATUS}` + trigger 03:00 |

Requisitos: `FIREBASE_SA_JSON` (igual que listas), Sheet ATUS compartido con el ejecutor.  
Detalle: [`atus/README.md`](atus/README.md).

## Bootstrap / listas / BQ

1. `clasp.cmd push --force`
2. Autorizar → `bootstrapSiacDriveInfrastructure` → `reportSiacDriveIds`
3. Listas: [docs/26-publicar-listas-f04.md](../docs/26-publicar-listas-f04.md)
4. BI: [infra/bigquery/README.md](../infra/bigquery/README.md)
5. Espejo kiosko: menú **Sincronizar espejo ATUS → Firestore** → `VITE_ATUS_ESPEJO_ENABLED=S`
