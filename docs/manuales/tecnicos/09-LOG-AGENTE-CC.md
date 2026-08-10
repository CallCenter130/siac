# Histórico agentes Call Center — Sheet `Log_Agente`

**Spreadsheet:** [SIAC Log Agente CC](https://docs.google.com/spreadsheets/d/1Yn7jRMP8rn1FyPiIwT9HIZ_bLuxpeCaMNHIvmjklQUM/edit)  
**Hoja de datos:** `Log_Agente`  
**Config GAS:** `ID_FILE_HIST_LOG_AGENTE` · `TBL_LOG_AGENTE_HOJA`  
**Código:** `gas/siac/LogAgenteHist.js`

## Rol

Cold store (archivo) del **diario de llamadas del agente** (entrantes/salientes, con o sin gestión).  
El día vivo vive en Firestore (`ccLlamadasDia`, fase UI); al archivar se hace append aquí.

## Columnas

| Columna | Descripción |
|--------|-------------|
| `fechaArchivo` | Fecha SV del lote archivado (YYYY-MM-DD) |
| `log_id` | Id documento FS / correlación |
| `fecha` | Día operativo SV de la llamada |
| `agente_email` | Agente |
| `extension` | Extensión DMS |
| `telefono` | ANI normalizado |
| `call_id` | Código llamada planta |
| `direccion` | `ENTRANTE` \| `SALIENTE` \| `DESCONOCIDO` |
| `started_at` | ISO inicio (evento INICIO bridge) |
| `ended_at` | ISO fin (evento FIN) |
| `duracion_seg` | Entero segundos |
| `estado_llamada` | `CONTESTADA` \| `NO_CONTESTADA` \| `ABANDONADA` \| `DESCARTADA` \| `DESCONOCIDO` (aprox. sin CDR) |
| `registrada` | `S` / `N` (hay `gestion_id`) |
| `gestion_id` | Gestión CC si hubo captura |
| `key_atus` | Ciudadano si identificado |
| `canal` | Canal captura si aplica |
| `tipo_servicio` | Tipo servicio si aplica |
| `origen_evento` | `EXTENSION_DMS` \| `SIMULADO` \| `MANUAL` |
| `notas` | Texto libre |
| `archivado_en` | Timestamp append |

## Preparar estructura

1. Compartir el Sheet como **Editor** con `callcenter@mtps.gob.sv` (cuenta GAS).
2. En cualquier Sheet SIAC con menú: **SIAC → Preparar estructura Log_Agente (histórico CC)**.
3. `syncConfigFromSheet` si hace falta refrescar Properties.
