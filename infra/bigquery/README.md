# BigQuery — ATUS Sheet ↔ SIAC (`mtpssv.atus_siac`)

**Proyecto GCP:** `mtpssv` · **Dataset:** `atus_siac`  
**EXTERNAL:** `ext_atus_ciudadano` — **OK**  
**MATERIALIZADA:** `dim_ciudadano_atus` — **OK** (~14 K filas; F2.2c añade `telefono_1`/`telefono_2` tras recrear EXTERNAL)  
**Sheet:** [dba_DATOS_USUARIO](https://docs.google.com/spreadsheets/d/1INJafuqtJoE0YvEP_2jUTUMyeThIEFoAlANAl9PZTa0/edit)  
**Runtime Call Center:** Firestore `atusTelIndex/{tel}` (GAS `SyncTelIndexAtus.js`) — **no** BQ en vivo  
**Siguiente:** Scheduled Query diario con [`dim_ciudadano_atus.sql`](dim_ciudadano_atus.sql)  
**Cruce futuro:** `KEY_ATUS` = `ciudadano_key_atus` en turnos SIAC  
**Identificación kiosko:** Firestore `atusEspejo` (GAS `gas/atus/SyncEspejoAtus.js`) — BQ no alimenta el kiosko

---

## Datos confirmados

| Ítem | Valor |
|------|--------|
| Spreadsheet ID | `1INJafuqtJoE0YvEP_2jUTUMyeThIEFoAlANAl9PZTa0` |
| Pestaña | `dba_DATOS_USUARIO` |
| Teléfono 1 | `TEL_USUARIO` → `telefono_1` (dim) + índice FS |
| Teléfono 2 | `TELEFONO_USUARIO` → `telefono_2` (dim) + índice FS |
| Email | `EMAIL_USUARIO` → `email_1` |
| Cuenta que opera | `callcenter@mtps.gob.sv` |

Si el EXTERNAL sigue en **12 columnas**, recrear el bloque EXTERNAL de [`schema.sql`](schema.sql) y re-correr la materialización para que aparezcan los teléfonos.

---

## Permisos (importante)

Compartir el Sheet con:

1. **`callcenter@mtps.gob.sv`** — como indicaste (Lector o Editor).
2. **La cuenta de servicio del Scheduled Query** del proyecto `mtpssv`  
   (BigQuery → Scheduled queries → el job corre como una SA; esa SA también necesita **Lector** en el Sheet).

Si solo compartís con callcenter@ y el job corre como otra SA, fallará el EXTERNAL TABLE.

Cómo ver la SA: Consola GCP `mtpssv` → IAM → buscar `bigquery` / Data Transfer / la identidad del scheduled query.

---

## Pasos de implementación (hoy)

### A. Una vez — EXTERNAL + primera materialización

**Hecho** en `mtpssv.atus_siac` (ext + dim). No recrear salvo que cambie el Sheet.

### B. Disparador — Scheduled Query (pendiente)

1. BigQuery → **Scheduled queries** → Create.
2. Pegar **solo** el bloque de más abajo (CREATE OR REPLACE TABLE dim…).
3. Schedule: diario (ej. 02:00 America/El_Salvador).
4. Proyecto: `mtpssv`.
5. Compartir el Sheet con la **SA** del job (además de `callcenter@mtps.gob.sv`).

Así el padrón en BQ se refresca solo; el Sheet ATUS sigue siendo la fuente de verdad operativa.

---

## ¿Qué significa “turnos SIAC: Sheet histórico o solo Firestore”?

Hoy los **turnos del kiosco** se guardan en **Firestore** (`turnos/{id}`), no en un Google Sheet.

Para cruzar en BigQuery con ATUS (`KEY_ATUS`) necesitamos esos turnos **también** visibles para BQ. Opciones:

| Opción | Qué es | Cuándo |
|--------|--------|--------|
| **A — Sheet histórico** | Cada noche (o al cerrar día) se copian los turnos a un Google Sheet (ej. `SIAC_HIST_TURNOS`) y BQ lo lee con otra EXTERNAL TABLE — **mismo patrón que ATUS** | Preferido si queréis todo en Sheets |
| **B — Export puntual** | GAS escribe CSV/hoja solo para BI | Temporal |
| **C — Más adelante** | Conector / pipeline Firestore → BQ | Más infra |

**Ahora no bloquea** el vínculo ATUS→BQ: primero materializamos `dim_ciudadano_atus`.  
Cuando el kiosco ya genere turnos con `ciudadanoKeyAtus`, armamos `fact_turnos_siac` + `qry_turnos_con_atus`.

---

## Piezas repo

| Archivo | Uso |
|---------|-----|
| [`schema.sql`](schema.sql) | EXTERNAL + `dim_ciudadano_atus` listos para `mtpssv` |
| [`dim_geografia_sv.sql`](dim_geografia_sv.sql) | EXTERNAL + dim geografía (lat/lng Looker) desde hoja `GEOGRAFIA` |
| [`atus/ExportBq.js`](../../../atus/ExportBq.js) | **Opcional** (hoja limpia / CSV). Con EXTERNAL sobre `dba_DATOS_USUARIO` **no es obligatorio** |
| [`gas/siac/ExportTurnosBq.js`](../../gas/siac/ExportTurnosBq.js) | Fase turnos SIAC |

---

## Checklist

- [x] Sheet compartido con `callcenter@mtps.gob.sv`
- [x] `ext_atus_ciudadano` + `dim_ciudadano_atus` en `atus_siac`
- [ ] SA del Scheduled Query con Lector en el Sheet
- [ ] Scheduled Query diario (SQL de este README / `dim_ciudadano_atus.sql`)
- [ ] (Después) fact_turnos + qry_turnos_con_atus
