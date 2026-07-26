# TRACKING — Fase 0 SIAC (integridad)

**Dueño del tracking:** sesión Composer / lead técnico  
**Ejecución volumen:** Other Models / humano Drive  
**Actualizar** este archivo al cerrar cada ítem.

| ID | Tarea | Responsable | Estado | Evidencia |
|----|-------|-------------|--------|-----------|
| F0.0a | Subcarpetas Drive `01_CONFIG`…`08_BACKUP` | Verificado en UI Drive | **Hecho** | Captura 2026-07-24 · folder root OK |
| F0.0b | Libro `SIAC_CONFIG` + `TBL_CONFIGURACION` | GAS bootstrap | **Hecho** | `1ryfVvyvoW72aoo_Ai8vGz_zbdEYHaj6LnXnZWCi_bHw` · syncCount 29 |
| F0.0c | Libro `SIAC_LISTAS_MAESTRAS` + `LISTAS_MAESTRAS` | GAS bootstrap | **Hecho** | `1fLKjO_rwXAZ9Q-G7T_LvL1z897l2cXZ1Tqp3sFnWpLg` |
| F0.0d | Libro `SIAC_LOGS` + hojas log | GAS bootstrap | **Hecho** | `1V9s6TPD4GlfQI6n28sMYGJBMYynCrhh0eu5wpAutqQI` |
| F0.0e | Libros HIST (turnos/gestiones/casos) | GAS bootstrap | **Hecho** | turnos/gestiones/casos IDs abajo |
| F0.1c | Pasarela GitHub → Firebase | Workflows + remote | **Hecho (live)** | Deploy verde · https://siac-mtps.web.app muestra scaffold F0.1 (2026-07-24) |
| F0.1d | Project ID + `.firebaserc` | `mtpssv` | **Hecho** | |
| F0.1e | Secret `FIREBASE_SERVICE_ACCOUNT_SIAC` | GitHub Actions | **Hecho** | SA + rol Firebase Admin · 403 rules resuelto |
| F0.1b | GAS Properties↔CONFIG + logAction | Stub listo | **Hecho (stub)** | `gas/Config.js` — falta pegar en proyecto GAS + sync con IDs reales |
| F0.2 | Modelo Firestore + rules mínimas | Composer | **Hecho** | rules + indexes · seed 14 sedes en DB `siac` (2026-07-25) · Action Seed F0.2 |
| F0.3–F0.4 | Sync listas Sheet→FS | GAS `publicarListasMaestras` | **Hecho** | version=1 · 15 docs `listasMaestras` (2026-07-25 20:00) |
| F0.5 | UI Mantenimiento | `src/modules/mantenimiento` | **Parcial (F0.5d)** | Auth global + tabs Usuarios/Dispositivos · gate TV/Kiosco off (`DEVICE_GATE_ENABLED=false`) hasta preprod · Listas Sheet+GAS |
| F0.x | Citas DTIC (prep código) | Contrato + Sheet | **Listo (flag N)** | doc 24 · `gas/CitasLookup.js` · CSV · CONFIG filas CITAS_* |
| F0.x | **Enviar a DTIC §3 doc 24** | Humano / lead | **Diferido → semana del 2026-07-28** | No bloquear F0.4 · recordatorio abajo |

## Recordatorios (no olvidar)

| Cuándo | Qué | Dónde |
|--------|-----|-------|
| **Próxima semana (≥ 2026-07-28)** | Enviar a DTIC el **§3** de [24-integracion-citas-dtic.md](24-integracion-citas-dtic.md) (columnas extracto diario + SLA + texto corto §3.4). Dejar flag `CITAS_LOOKUP_ENABLED=N` hasta que exista carga real. | Pendiente explícito 2026-07-25 |
| **Preproducción** | Activar gate TV/Kiosco: `DEVICE_GATE_ENABLED=true` en `src/core/deviceGate.ts` (+ clave CONFIG futura `DEVICE_GATE_ENABLED=S`) | Ahora off en F0.5d |
| Al crear `SIAC_CITAS_DIA` | Pegar ID en CONFIG `ID_FILE_CITAS_DIA` + `syncConfigFromSheet` | — |

**Claves CONFIG exactas** (deben coincidir con GAS; no truncar):

- `CITAS_LOOKUP_ENABLED` = `N`
- `ID_FILE_CITAS_DIA` = *(vacío hasta exista el libro)*
- `CITAS_FUERA_VENTANA_POLITICA` = `ESPONTANEO`

Tras editar Sheet → ejecutar **`syncConfigFromSheet`** en el editor GAS.

## IDs oficiales (rellenar)

```
FIREBASE_PROJECT_ID=mtpssv
HOSTING_URL=https://siac-mtps.web.app
FIRESTORE_DB_ID=siac
GAS_DEPLOYMENT_ID=16xTfHICAw0EcK5zzZanFsg4IIuHG3lXTI6TK2rIoZfaqXBfESM05W4Ou
ID_FOLDER_ROOT=1lvkUsYNnkHPKCOiwvwWopJODzQM3yONT
ID_FILE_CONFIGURACION=1ryfVvyvoW72aoo_Ai8vGz_zbdEYHaj6LnXnZWCi_bHw
ID_FILE_LISTAS=1fLKjO_rwXAZ9Q-G7T_LvL1z897l2cXZ1Tqp3sFnWpLg
ID_FILE_LOG=1V9s6TPD4GlfQI6n28sMYGJBMYynCrhh0eu5wpAutqQI
ID_FILE_HIST_TURNOS=1q9y6d4Lsu85z7uTUmlBkiz_WOklFbQo9bRCXw9x5Zcs
ID_FILE_HIST_GESTIONES=1Iel8IiE9YRNdTXejBlNsq1JmRfJA4S1a2Yhz-mbnT-k
ID_FILE_HIST_CASOS=1gDso-M6yEut2SiCtMFhhOcWpB2UAAE3aVGOPrbMBwa4
ID_FOLDER_CONFIG=1_bpQjzrRfV2bIcMIGzXeTSkOUj2VHk5s
ID_FOLDER_LISTAS=10soN14L4Zzv5zp3I5kb697fOFcJHZR6p
ID_FOLDER_HISTORICOS=1J72SN4imEG61srNqFf7VFjyY4VtBt6tU
ID_FOLDER_LOGS=1WTLG91L_23fupfW3m4jzW1SLV8D7EQ9G
ID_FOLDER_EVIDENCIAS=1BAe7p2F8sNnOUrCbQL-0Pu98unRQRPP-
ID_FOLDER_IDENTIDAD=1FFzcevef1FSFqfLQq8CvLZ_t9kG3QXEn
ID_FOLDER_EXPORT_BQ=1VDhPgFDYM0SFWt-__28IFREhosbP1LYy
ID_FOLDER_BACKUP=1BJCjdCGeS0w7Vw4GHv2KjO-X86dghVmr
```

**URLs útiles**

- CONFIG: https://docs.google.com/spreadsheets/d/1ryfVvyvoW72aoo_Ai8vGz_zbdEYHaj6LnXnZWCi_bHw/edit
- LISTAS: https://docs.google.com/spreadsheets/d/1fLKjO_rwXAZ9Q-G7T_LvL1z897l2cXZ1Tqp3sFnWpLg/edit
- LOGS: https://docs.google.com/spreadsheets/d/1V9s6TPD4GlfQI6n28sMYGJBMYynCrhh0eu5wpAutqQI/edit


## Plantillas locales

Ver `infra/drive-templates/` — importar a Google Sheets (Archivo → Importar).

## Criterio integridad

- No hardcode de IDs en React; solo en CONFIG→Properties.  
- Prototipos: abrir solo si hace falta (doc 20 §2.5).  
- Commits/entregables pequeños por F0.x.
