# 18 — Infraestructura SIAC (Drive, Firebase, Firestore, GAS, GCP)

**Producto:** Sistema Integral de Atención al Ciudadano (**SIAC**)  
**Fecha:** 2026-07-24  
**Hosting:** [https://siac-mtps.web.app](https://siac-mtps.web.app)  
**Drive contenedor:** [Carpeta SIAC](https://drive.google.com/drive/folders/id-en-gas) (`id-en-gas`)

---

## 1. Inventario oficial de plataforma

| Componente | Valor | Uso |
|------------|-------|-----|
| Nombre sistema | **SIAC** | Identidad / títulos / docs |
| Firebase Hosting | `siac-mtps.web.app` | SPA React |
| Firestore DB | Nombre: **`siac`** · Edición Enterprise · `us-central1` · Modo nativo | Datos críticos / runtime |
| Apps Script | Deployment / Script ID: `id-en-gas` | Bridge Sheets, sync, logs, callables HTTP |
| Drive raíz | Folder ID `id-en-gas` | Contenedor documental y libros Sheet |

> En cliente Firebase usar **named database** `siac` (no `(default)`), región `us-central1`.

---

## 2. Estructura recomendada en Google Drive (contenedor)

Crear **dentro** de la carpeta Drive dada:

```text
SIAC/   (id-en-gas)
├── 01_CONFIG/
│   └── SIAC_CONFIG.xlsx              ← TBL_CONFIGURACION (híbrido Properties)
├── 02_LISTAS/
│   └── SIAC_LISTAS_MAESTRAS.xlsx     ← LISTAS_MAESTRAS (doc 15)
├── 03_HISTORICOS/
│   ├── SIAC_HIST_TURNOS.xlsx         ← archivo diario/mensual de turnos
│   ├── SIAC_HIST_GESTIONES.xlsx      ← gestiones CRM cerradas
│   └── SIAC_HIST_CASOS.xlsx          ← casos cerrados (reutilizable)
├── 04_LOGS/
│   └── SIAC_LOGS.xlsx                ← TBL_LOG_HISTORICO + auditoría
├── 05_EVIDENCIAS/
│   ├── NC_AC/                        ← evidencias no conformes
│   ├── CANAL_ETICO/                  ← acceso restringido
│   └── MANUALES_CAPTURAS/            ← imágenes de manuales (URLs)
├── 06_IDENTIDAD/
│   └── assets/                       ← logos/iconos (links de visibilidad)
├── 07_EXPORT_BQ/                     ← CSV/staging hacia BigQuery (opcional)
└── 08_BACKUP/
    └── snapshots/                    ← copias periódicas de config/listas
```

**Regla:** IDs de cada Spreadsheet / subcarpeta se guardan en `TBL_CONFIGURACION` y se sincronizan a **Script Properties** (cero hardcode de IDs en código fuente).

---

## 3. Híbrido Script Properties + Google Sheet (patrón SIGEP)

### 3.1 Por qué

| Capa | Ventaja |
|------|---------|
| **Script Properties** | Lectura rápida en GAS, no expone IDs/secrets en el cliente, cuotas bajas |
| **Sheet `TBL_CONFIGURACION`** | Mantenimiento por ROOT sin tocar código (como SIGEP) |
| **Sync** | Sheet = fuente editable → Properties = memoria runtime |

### 3.2 Hoja `TBL_CONFIGURACION` (en `SIAC_CONFIG`)

| Columna A | Columna B | Columna C |
|-----------|-----------|-----------|
| CLAVE | VALOR | DESCRIPCION |

Claves mínimas sugeridas:

| Clave | Ejemplo / nota |
|-------|----------------|
| `SYSTEM_NAME` | `SIAC` |
| `ALLOWED_DOMAIN` | `mtps.gob.sv` |
| `APP_VERSION` | `0.1.0` |
| `SYSTEM_STATUS` | `OPERATIVO` \| `MANTENIMIENTO` |
| `ID_FOLDER_ROOT` | `id-en-gas` |
| `ID_FILE_CONFIGURACION` | ID del propio SIAC_CONFIG |
| `TBL_CONFIGURACION` | `TBL_CONFIGURACION` |
| `ID_FILE_LISTAS` | ID SIAC_LISTAS_MAESTRAS |
| `ID_FILE_LOG` | ID SIAC_LOGS |
| `ID_FILE_HIST_TURNOS` | ID histórico turnos |
| `ID_FILE_HIST_GESTIONES` | ID histórico gestiones |
| `ID_FOLDER_EVIDENCIAS` | subcarpeta Drive |
| `ID_FOLDER_IDENTIDAD` | subcarpeta assets |
| `FIREBASE_PROJECT_ID` | project id Firebase SIAC |
| `FIRESTORE_DB_ID` | `siac` |
| `HOSTING_URL` | `https://siac-mtps.web.app` |
| `GAS_DEPLOYMENT_ID` | `id-en-gas` |
| `MAINTENANCE_MESSAGE` | texto bloqueo |
| `TIME_CACHE_TTL` | segundos |

**Secrets** (tokens, si aplica): solo en Script Properties / Secret Manager — **no** en Sheet visible a editores amplios; o Sheet con hoja restringida `SECRETOS` + ACL Drive estricta.

### 3.3 Funciones GAS (espejo SIGEP)

```text
getProp(key)                    → PropertiesService.getScriptProperties()
syncConfigFromSheet()           → lee TBL_CONFIGURACION → setProperties (ROOT/ADMIN)
saveConfigProperty(key,value)   → Properties + fila Sheet + DB_LAST_UPDATE
getConfigForAdmin()             → panel mantenimiento configuración
logAction(tipo, funcion, det)   → append SIAC_LOGS!TBL_LOG_HISTORICO
```

Bootstrap: la **única** propiedad que puede sembrarse a mano una vez es `ID_FILE_CONFIGURACION`; el resto sale del sync.

### 3.4 Relación con React / Firestore

```text
ROOT edita Sheet CONFIG o LISTAS
        │
        ▼
GAS syncConfigFromSheet / publicarListas
        │
        ├─► Script Properties (GAS runtime)
        └─► Firestore DB `siac` (app React runtime)
```

La SPA en `siac-mtps.web.app` **no** lee Script Properties (solo servidor GAS). React lee Firestore `siac` + cache.

---

## 4. Históricos y Logs → Google Sheets (reutilizables)

### 4.1 Política

| Tipo | Dónde | Motivo |
|------|-------|--------|
| Estado vivo (turnos del día, colaState, casos abiertos) | Firestore `siac` | Velocidad / listeners |
| **Históricos** (turnos/gestiones cerrados) | Sheets en `03_HISTORICOS/` | Reutilizable, export, Looker, auditoría humana |
| **Logs / auditoría** | `04_LOGS/SIAC_LOGS` | Append-only, barato, consultable |

### 4.2 Hojas sugeridas `SIAC_LOGS`

| Hoja | Contenido |
|------|-----------|
| `TBL_LOG_HISTORICO` | timestamp, email, tipo (INFO/WARN/ERROR/AUDIT), funcion, detalle, sedeId |
| `TBL_AUDIT_ADMIN` | cambios config, listas, identidad, RBAC |
| `TBL_AUDIT_DATOS` | altas/bajas sensibles (opcional) |

Patrón append como SIGEP `Logger.js` → `ID_FILE_LOG` + `TBL_LOG_HISTORICO`.

### 4.3 Históricos de negocio

Fin de día / job:

1. Firestore hot → filas a `SIAC_HIST_*`  
2. Purga o archiva docs FS del día  
3. Log `INFO` en `TBL_LOG_HISTORICO`  
4. (Fase BI) export → BigQuery desde Sheet/Drive

---

## 5. Apps Script + Google Cloud (GCP) — ¿vincular?

### 5.1 Respuesta corta

**Sí, conviene vincular** el proyecto GAS al **mismo Google Cloud project** del Firebase SIAC (o al GCP asociado al Firebase). No es opcional si se usará Firestore Admin, Secret Manager, BigQuery o APIs avanzadas desde GAS/Functions.

### 5.2 Qué habilitar / vincular

| Servicio | ¿Vincular / activar? | Para qué |
|----------|----------------------|----------|
| **Firebase** (Hosting + Auth + Firestore `siac`) | Sí — proyecto único SIAC | Front + DB crítica |
| **Cloud Firestore API** | Sí | Acceso desde Admin SDK / conectores |
| **Google Drive API** | Sí (scopes GAS) | Carpetas evidencias, IDs |
| **Google Sheets API** | Sí (nativo GAS) | Config, listas, hist, logs |
| **Gmail API** | Sí si buzones CRM | CallCenter |
| **BigQuery API** | Sí en fase informes | Looker / analytics |
| **Secret Manager** | Recomendado (Blaze/Enterprise) | Tokens; alternativa Properties |
| **Cloud Functions** | Solo si se sale de Spark puro | Callables OTP, exports |
| **IAM / Service Account** | Sí para jobs server-to-server | Export BQ, sync FS |

### 5.3 Apps Script — configuración

1. Editor GAS → **Configuración del proyecto** → vincular **proyecto de GCP** del Firebase SIAC.  
2. Activar APIs necesarias en GCP Console.  
3. OAuth scopes mínimos en `appsscript.json` (Drive, Spreadsheets, Gmail si aplica, external_request).  
4. Deployment ya existente: ID `id-en-gas` — documentar URL `/exec` en `TBL_CONFIGURACION` como `GAS_WEBAPP_URL` tras el deploy.

### 5.4 Firestore Enterprise

Edición **Enterprise** en `us-central1` implica mayor capacidad; igual aplicar diseño `colaState` + históricos en Sheet para no abusar de lecturas y para reutilizar datos en reportes.

Cliente JS:

```ts
// Pseudocódigo
initializeFirestore(app, 'siac'); // named database
```

---

## 6. Mapa de responsabilidades por plataforma

| Dato | Drive/Sheet | Script Properties | Firestore `siac` | Hosting |
|------|-------------|-------------------|------------------|---------|
| IDs carpetas/libros | Sheet CONFIG | Copia sync | — | — |
| Listas maestras | Sheet LISTAS | — | Espejo publicado | — |
| Identidad (URLs/tokens) | assets Drive | — | `identity/current` | opcional `identity.json` |
| Turnos vivos / colaState | — | — | Sí | — |
| Históricos turnos/gestiones | Sheet HIST | — | No (tras archivar) | — |
| Logs | Sheet LOGS | — | No | — |
| Secrets | restringido | Sí | No en cliente | — |
| SPA | — | — | — | `siac-mtps.web.app` |

---

## 7. Checklist de puesta en marcha (infra)

1. En Drive raíz: crear subcarpetas `01_CONFIG` … `08_BACKUP`.  
2. Crear `SIAC_CONFIG` + hoja `TBL_CONFIGURACION`; anotar su ID.  
3. En GAS: setear a mano solo `ID_FILE_CONFIGURACION` → ejecutar `syncConfigFromSheet`.  
4. Crear `SIAC_LISTAS_MAESTRAS`, `SIAC_LOGS`, hojas HIST; guardar IDs en CONFIG; re-sync.  
5. Confirmar Firebase: Hosting `siac-mtps.web.app`, Firestore DB `siac`.  
6. Vincular GAS ↔ GCP del proyecto Firebase; activar APIs.  
7. Anotar `GAS_DEPLOYMENT_ID` / URL exec en CONFIG.  
8. Rules Firestore + Auth dominio.  
9. Actualizar docs/manuales técnicos con IDs (sin secretos).

---

## 8. Impacto en el plan de desarrollo

| Antes (genérico) | Ahora (SIAC) |
|------------------|--------------|
| Hosting genérico | `siac-mtps.web.app` |
| Firestore default | Named DB **`siac`** Enterprise |
| Config solo FS | **Híbrido Sheet CONFIG ↔ Script Properties** (SIGEP) |
| Históricos FS | **Sheets** `03_HISTORICOS` + logs `04_LOGS` |
| Drive genérico | Folder raíz fijo + subestructura |
| GAS | Script/Deploy ID asignado + clasp |
| **GitHub** | https://github.com/CallCenter130/siac.git — CI/CD → Hosting + Firestore |

**F0.1 ampliado:** scaffold React, Drive vía GAS bootstrap, deploy front vía push a `main` (doc 21).

---

## 9. Seguridad

- No commitear IDs de secretos ni service accounts.  
- IDs de Drive/Sheet sí pueden vivir en CONFIG (mantenibles).  
- ACL Drive: evidencias éticas y SECRETOS con permisos mínimos.  
- `SYSTEM_STATUS=MANTENIMIENTO` vía CONFIG → Properties → app respeta flag.  
- Dominio `ALLOWED_DOMAIN=mtps.gob.sv`.

## Respaldos en Google Sheets: capacidad y rotación (2026-12-16)

Google Sheets admite como máximo **10 000 000 de celdas por archivo** (suma de filas × columnas de todas las hojas, incluidas las vacías). El módulo `gas/siac/RespaldoSheetsCapacidad.js` mide cada archivo de respaldo después de cada corrida y publica el estado en Firestore `ccRespaldoSheetsEstado/{dominio}`.

| Dominio | Archivo | Rotación |
|---|---|---|
| GESTIONES_CC | DB_DatosCCSIAC (`ID_FILE_GESTIONES_CC_DRIVE`) | **No rota**: archivo único (mismo id y hoja). Solo se mide y alerta |
| TURNOS | SIAC_HIST_TURNOS (`ID_FILE_HIST_TURNOS`) | Sí: `SIAC_HIST_TURNOS_<año>_parteN` |
| HIST_GESTIONES | `ID_FILE_HIST_GESTIONES` | Sí |
| HIST_CASOS | `ID_FILE_HIST_CASOS` | Sí |
| KPI_META | SIAC_HIST_KPI_META (se crea si no existe) | Sí |
| PRODUCTIVIDAD | `ID_FILE_PRODUCTIVIDAD_DRIVE` | Sí |

- **Umbral:** 85 % por defecto (configurable 50–90 %). Orden de lectura: Firestore `ccRespaldoSheetsConfig/umbrales` (lo ajusta ADMIN/ROOT/JEFE_CC desde la sección «Respaldos en Google Sheets · capacidad»), luego la Script Property `RESPALDO_SHEETS_UMBRAL_PCT`, luego 85 %.
- **Rotación:** cuando el archivo activo alcanza el umbral, la siguiente escritura crea la parte siguiente en `08_BACKUP` (`ID_FOLDER_BACKUP`; se crea la carpeta si falta), copia los encabezados y recorta filas/columnas vacías. Los archivos anteriores se conservan; no se borra nada. El registro de partes vive en `RESPALDO_SHEETS_REGISTRO_<DOMINIO>`. Las lecturas del histórico de turnos y el control de duplicados de productividad recorren todas las partes.
- **Validación del umbral:** la holgura entre lo usado por el archivo activo y el umbral debe cubrir la mayor corrida esperada (Gestiones CC semanal: 15 000 filas × 43 columnas = 645 000 celdas). Si no alcanza, el panel bloquea el guardado. Cada cambio queda auditado con quién y cuándo en `ccRespaldoSheetsConfig/umbrales/historial`.
- **Vista gráfica:** barra horizontal por archivo con marca del umbral; verde, ámbar (a 10 puntos o menos del umbral) y rojo (≥ umbral), más el historial de % por corrida (últimas 60). Está en Mantenimiento → Configuración y en Supervisión → Call Center → Respaldos Sheets (esta última para JEFE_CC, que no entra a Mantenimiento).
- **Meta KPI diaria:** el cierre nocturno copia a SIAC_HIST_KPI_META una fila por colaborador por día cerrado (también los días cerrados por el respaldo al consultar). Solo agrega filas; los días ya copiados se controlan con el índice `KPI_META_SHEETS_DIAS_COPIADOS`.
- **Gestiones CC:** la deduplicación lee solo la columna gestionId y el mantenimiento de encabezados no relee la hoja completa si el esquema no cambió. Si llega al umbral, la alerta indica archivar años cerrados con la función manual.

**Capacidad proyectada de DB_DatosCCSIAC:** años restantes ≈ (10 000 000 × umbral/100 − celdas usadas) ÷ (filas por año × 43). Ejemplo: con umbral 85 %, 2 000 000 celdas usadas y 60 000 gestiones al año: (8 500 000 − 2 000 000) ÷ (60 000 × 43) ≈ 2,5 años.

**Funciones de ejecución única o manual (Apps Script):**

| Función | Archivo | Uso |
|---|---|---|
| `revisarCapacidadRespaldosSheets` | `gas/siac/RespaldoSheetsCapacidad.js` | Manual: mide todos los dominios y actualiza el panel |
| `archivarGestionesCcAniosCerradosManual` | `gas/siac/GestionesCcDriveAuto.js` | Manual: mueve años cerrados de DB_DatosCCSIAC a SIAC_GESTIONES_CC_ARCHIVO en 08_BACKUP |
| `exportarKpiMetaCerradaSheets` | `gas/siac/KpiMetaDiariaCc.js` | Primera copia de la meta KPI a Sheets; luego la llama el cierre nocturno |
| `instalarTriggerCierreKpiMetaDiariaCc` | `gas/siac/KpiMetaDiariaCc.js` | Una vez: disparador diario 00:15 SV |

No se envían correos por capacidad.
