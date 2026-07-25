# TRACKING — Fase 0 SIAC (integridad)

**Dueño del tracking:** sesión Composer / lead técnico  
**Ejecución volumen:** Other Models / humano Drive  
**Actualizar** este archivo al cerrar cada ítem.

| ID | Tarea | Responsable | Estado | Evidencia |
|----|-------|-------------|--------|-----------|
| F0.0a | Subcarpetas Drive `01_CONFIG`…`08_BACKUP` | Verificado en UI Drive | **Hecho** | Captura 2026-07-24 · folder root OK |
| F0.0b | Libro `SIAC_CONFIG` + `TBL_CONFIGURACION` | GAS bootstrap | Pendiente ejecutar | |
| F0.0c | Libro `SIAC_LISTAS_MAESTRAS` + `LISTAS_MAESTRAS` | GAS bootstrap | Pendiente ejecutar | |
| F0.0d | Libro `SIAC_LOGS` + hojas log | GAS bootstrap | Pendiente ejecutar | |
| F0.0e | Libros HIST (turnos/gestiones/casos) | GAS bootstrap | Pendiente ejecutar | |
| F0.1c | Pasarela GitHub → Firebase | Workflows + remote | **Hecho (live)** | Deploy verde · https://siac-mtps.web.app muestra scaffold F0.1 (2026-07-24) |
| F0.1d | Project ID + `.firebaserc` | `mtpssv` | **Hecho** | |
| F0.1e | Secret `FIREBASE_SERVICE_ACCOUNT_SIAC` | GitHub Actions | **Hecho** | SA + rol Firebase Admin · 403 rules resuelto |
| F0.1b | GAS Properties↔CONFIG + logAction | Stub listo | **Hecho (stub)** | `gas/Config.js` — falta pegar en proyecto GAS + sync con IDs reales |
| F0.2 | Modelo Firestore + rules mínimas | Composer (corto) | Pendiente | |
| F0.3–F0.4 | Sync listas Sheet→FS | Other + revisión Composer | Pendiente | |

## IDs oficiales (rellenar)

```
FIREBASE_PROJECT_ID=mtpssv
HOSTING_URL=https://siac-mtps.web.app
FIRESTORE_DB_ID=siac
GAS_DEPLOYMENT_ID=16xTfHICAw0EcK5zzZanFsg4IIuHG3lXTI6TK2rIoZfaqXBfESM05W4Ou
ID_FILE_CONFIGURACION=
ID_FILE_LISTAS=
ID_FILE_LOG=
ID_FILE_HIST_TURNOS=
ID_FILE_HIST_GESTIONES=
ID_FOLDER_ROOT=1lvkUsYNnkHPKCOiwvwWopJODzQM3yONT
```

## Plantillas locales

Ver `infra/drive-templates/` — importar a Google Sheets (Archivo → Importar).

## Criterio integridad

- No hardcode de IDs en React; solo en CONFIG→Properties.  
- Prototipos: abrir solo si hace falta (doc 20 §2.5).  
- Commits/entregables pequeños por F0.x.
