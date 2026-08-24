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
| F0.1b | GAS Properties↔CONFIG + logAction | Stub listo | **Hecho (stub)** | `gas/siac/Config.js` — falta pegar en proyecto GAS + sync con IDs reales |
| F0.2 | Modelo Firestore + rules mínimas | Composer | **Hecho** | rules + indexes · seed 14 sedes en DB `siac` (2026-07-25) · Action Seed F0.2 |
| F0.3–F0.4 | Sync listas Sheet→FS | GAS `publicarListasMaestras` | **Hecho** | version=1 · 15 docs `listasMaestras` (2026-07-25 20:00) |
| F0.5 | UI Mantenimiento | `src/modules/mantenimiento` | **Hecho (F0.5f)** | Org CRUD Dir/Depto/Jefatura + contactos · Sedes/Colas/Disposición/Usuarios/Dispositivos/Listas con patrón form+FAB unificado · gate TV/Kiosco off |
| F0.6 | Identidad como CMS | `identity/current` + `IdentidadPanel` | **Hecho** | Logos/colores/tipografía/iconos/medios/protección editables · borrador→publicar→historial · theming en vivo vía CSS vars · cada logo con márgenes (px), **placa de fondo** (mostrar/ocultar + color) e **invertir colores** (filtro), respetado por `MtpsLogo` (header) y la vista previa del Ticket (2026-07-27) |
| F0.7 | UI Copy / placeholders | `uiCopy/*` + `CopyPanel` | **Hecho (alcance inicial)** | 8 claves migradas (login/home/footer) · `t(clave, fallback)` reutilizable · nombre/acrónimo del sistema NO se duplican aquí, viven en `identity.nombreOficial`/`acronimo` · falta ampliar a más módulos conforme se creen |
| F0.9 | Hooks `useCmsDoc`/`useList` | `src/core/cms/*` | **Hecho** | `useIdentity()` + `useUiCopy()` con caché memoria+localStorage TTL 5 min · ver doc 27 |
| F0.11 | RBAC módulos + modo mantenimiento (`SYSTEM_STATUS`) + auditoría | `src/core/audit.ts` + `src/core/systemStatus.ts` | **Hecho** | `auditLog` (append-only, ROOT/AUDITOR) enganchado en todas las escrituras admin (sedes/listas/org/colas/servicios/usuarios/dispositivos/identidad/uiCopy) · tab **Auditoría** con filtros · `config/systemStatus` con toggle en CONFIG (solo ROOT) · `MaintenanceBanner` (informativo, personal) + `MaintenanceGate` (bloqueo Kiosco/TV, bypass ROOT en Ventanilla) · roles AUDITOR/ADMIN_COMUNICACION habilitados para entrar a Mantenimiento (2026-07-27) |
| F0.10 | Seed JSON mínimo + botón "Resembrar" solo ROOT | `src/core/seed/seedMinimo.ts` + CONFIG | **Hecho** | Botón en tab CONFIG (solo ROOT): reaplica catálogo de 14 sedes (merge, no destructivo) y crea `listasMeta/config` · `identity/current` · `config/systemStatus` **solo si no existen** (no pisa identidad/listas ya publicadas) · sin requerir Admin SDK/credenciales (2026-07-27) |
| F0.12 | `identity.json` estático en Hosting (0 lecturas FS identidad) | `public/identity.json` + `identity.ts` + Action Sync | **Hecho** | Runtime prod prefiere `/identity.json` (soft-refresh 5 min); dev sigue en Firestore · export al Deploy Hosting · workflow `sync-identity-json` tras publicar · descarga JSON en Identidad (2026-07-31) |
| F0.8 | Mantenimiento plantilla Ticket (campos, pie, QR) | `ticket/current` + tab **Ticket** | **Hecho** | Layout editable (ancho 58/80mm + caracteres, margen lateral, densidad), campos con alineación/tamaño/negrita individuales, pie con su propio formato, QR con plantilla `{codigo}` y layout columnas/columnas+logo (con checkbox propio de invertir colores del logo)/apilado + nombre del ministerio bajo el link · vista previa fiel (monoespaciada, `text-align` real) · sin impresión ESC/POS real (eso es hardware, Fase 0.6/F06) (2026-07-27) |
| F05.1 | `turnos` + transacción correlativo por cola | `src/modules/presencial/api/turnos.ts` | **Hecho** | Motor cliente con `runTransaction` (sin Cloud Functions — Spark, doc 10): `crearTurno` (correlativo por cola con reinicio diario), `llamarSiguiente` (prioritarios primero), `rellamarTurno`, `iniciarAtencion`, `finalizarAtencion`, `reencolarTurno`, `marcarNoPresentado`, `cancelarTurno` · tipos en `src/types/turnos.ts` · 3 índices compuestos nuevos (2026-07-27) |
| F05.2 | `colaState/{sede}_{cola}` en cada transición | idem + `hooks/useColaState.ts` | **Hecho** | Agregado escrito en la **misma** transacción que el turno · `useColaState()` usa `onSnapshot` (1 lectura al conectar + 1 por cambio real, 0 en reposo — doc 12 §2 S2) · rules: emisión kiosco **sin sesión** pero con forma validada campo por campo (solo puede encolar y subir el correlativo en 1); llamar/atender/reencolar exige `isStaff()` · `firebase deploy --dry-run` compila OK (2026-07-27) |
| F05.3 | Kiosco (toma de turno) | `presencial/pages/KioscoPage.tsx` | **Hecho** | Paso **DUI** tras sede (PDF417 + digitación, antirrebote) · ATUS lookup/alta (cliente listo; Web App Anyone + URL prod pendientes — doc 30) · no registrado → cola «Registro de Usuario» **sin** `colaDestinoId` (agente elige al reencolar) · reencolar mismo código · docs 28/30 (2026-07-28) |
| F05.4 | Ventanilla (atención) | `presencial/pages/VentanillaPage.tsx` | **Hecho** | Sede → **Dirección** → cola o **mixto** (todas las colas de la dirección) · `llamarSiguiente` bloqueado mientras hay turno en mano (se libera al finalizar/reencolar/no presentado) · **Reencolar con cola destino** (mismo código, doc 28) · puesto automático · 3 columnas · **pendiente**: pausas tipificadas, formulario (2026-07-27) |
| F05.5 | TV de sala + player con marca | `TvPage` + `TvBrandedPlayer` | **Hecho** | Zona · locución FIFO · ducking · playlist · **rieles de marca** (logo/acrónimo/sede + `tvMensajeRail`) · fade al cambiar video/playlist (2026-07-31) |
| — | Ruta inexistente = pantalla en blanco | `src/app/pages/NotFoundPage.tsx` | **Hecho** | `/kiosko` (grafía natural) quedaba en blanco con solo un aviso en consola · ahora es alias de `/kiosco` y cualquier otra ruta cae en una página con la marca y los enlaces válidos (2026-07-27) |
| — | Despliegue de reglas + índices de turnos | `firebase deploy --only firestore` | **Hecho** | `mtpssv` · reglas liberadas e índices creados en la base `siac` (2026-07-27) |
| F05.6 | ATUS nativo en SIAC | `src/modules/atus` + `presencial/pages/VentanillaPage.tsx` | **Hecho** | Formulario ATUS-SIAC embebido en el panel de atención de Ventanilla (ya no es opción de menú) · búsqueda por documento contra `ciudadanos` con respaldo en `atusEspejo` · alta de visitante con PII solo para personal y snapshot inmutable en `ciudadanosLegacy` · **el clic en el servicio emite el turno** (reencola si venía con ticket, crea si llegó directo) y muestra el código como el kiosco · pestaña Visitante = bitácora opcional en `gestiones`, con campos condicionales de audiencia y correspondencia · listas `LIST_TRAM`/`LIST_DIREC`/`LIST_AUDI`/`TIPO_CORR` sembradas por Action (2026-07-29) |
| F05.7 | Fila virtual en móvil | `presencial/pages/ConsultaTurnoPage.tsx` | **Hecho** | `/consulta?t={turno}` pública sin sesión, alcanzada por QR del ticket · dos `onSnapshot` (`turnosPublicos` + `colaState`) que se cierran al llegar a estado terminal: reactivo, sin sondeo · sigue al turno si lo reencolan · `turnosPublicos` con whitelist de campos, sin nombre ni documento; `list` denegado (2026-07-29) |
| F05.8 | Supervisión (tablero + agentes) | `src/modules/supervision` | **Hecho** | `/supervision` para SUPERVISOR/admin: métricas del día por cola y por agente (emitidos, atendidos, finalizados, reencolados, no presentados) desde `metricsDaily`, escritas en la misma transacción del turno · detalle de reencolados por destino · presencia de agentes vía `agentPresence` (heartbeat) y asignación remota de ventanilla vía `agentAssignments`, con **puesto como texto libre** porque es la etiqueta que oye el ciudadano · contadores se reinician al cruzar medianoche sin recargar (2026-07-29) |
| F05.9 | Locución TV: cola de anuncios y balance de audio | `presencial/hooks/useLocucion.ts` + `IdentidadPanel` | **Hecho** | Anuncios en cola FIFO: dos agentes llamando seguido ya no se pisan (indicador `+n` de pendientes) · corregido el corte de voz de Chrome (retardo tras `cancel()`, idioma real de la voz, precarga) · ducking del video con umbrales calibrables desde Identidad → Medios · el `videoId` publicado llega a las TV en vivo por `onSnapshot`, sin recargar (2026-07-29) |
| — | Documentación alineada al código | `docs/06`, `docs/25`, `docs/manuales/*` | **Hecho** | Doc 06 reescrito a la implementación real (roles, módulos, matriz colección × operación, criterios verificables) · manuales vigentes de Ventanilla, ATUS, Supervisión, fila virtual, Seguridad/RBAC e Instalación/Despliegue · suite de reglas ampliada a 22 pruebas (2026-07-29) |
| F0.x | Citas DTIC (prep código) | Contrato + Sheet | **Listo (flag N)** | doc 24 · `gas/siac/CitasLookup.js` · CSV · CONFIG filas CITAS_* |
| F0.x | **Enviar a DTIC §3 doc 24** | Humano / lead | **Diferido → semana del 2026-07-28** | No bloquear F0.4 · recordatorio abajo |

## Recordatorios (no olvidar)

| Cuándo | Qué | Dónde |
|--------|-----|-------|
| **Próxima semana (≥ 2026-07-28)** | Enviar a DTIC el **§3** de [24-integracion-citas-dtic.md](24-integracion-citas-dtic.md) (columnas extracto diario + SLA + texto corto §3.4). Dejar flag `CITAS_LOOKUP_ENABLED=N` hasta que exista carga real. | Pendiente explícito 2026-07-25 |
| F05.10 | Device binding `?d=` + DEVICE_GATE | `useDeviceGate` + Dispositivos | **Hecho** | Bind con `?d=` aunque gate off · código en localStorage · `?unbind=1` · Copiar link · gate ON exige device (2026-07-31) |
| F05.11 | Prueba cuota Firestore (piloto) | Firebase Usage + infra/billing §7 | **Hecho (guía)** | Checklist en Mantenimiento → CONFIG; medir Usage en consola (2026-07-31) |
| F05.12 | Fin de día → HIST Sheet/Drive | `gas/siac/FinDeDia.js` | **Hecho (prod)** | Menú SIAC · trigger 23:20 · CSV + SIAC_HIST_TURNOS · purga opcional · **clasp push 2026-08-07** (12 archivos) |
| F0.13 | Biblioteca de manuales en app | `/manuales` + tab Mantenimiento | **Hecho** | Glob `docs/**/*.md` · ROOT: Documentación+Usuario+Técnico · resto: solo Usuario por módulo (2026-08-18) |
| F05.13 | Manuales STT + capturas | `manuales/usuarios` | **Diferido** | Al final del ciclo (posible cambio de pantallas) |
| F05.14 | Alcance agente cola/unidad/integral | Usuarios + Ventanilla + `auth/alcance.ts` | **Hecho** | Modo en Usuarios · filtro dirs/colas · mixto sede integral (2026-07-31) |
| F05.15 | Modo cola × alcance agente | `alcance.ts` + Ventanilla + OrgColasPanel | **Hecho** | Integral no llama personal directo · etiquetas humanas (2026-08-18) |
| F06.4–6 | DUI kiosco (código) | `duiPdf417` + Kiosco | **Hecho (código)** | PDF417 + normalización + digitación; UAT físico = F06.9; térmica = F06.1–3 |
| F1.1 | Entidad `casos` | `modules/casos` + turnos/gestiones | **Hecho** | `casos/{STT_turnoId}` al emitir · vínculo gestiones · rules (2026-07-31) |
| F1.2 | Catálogo servicios unificado | `tramiteCod` + GAS `ServiciosSync` | **Hecho** | Sheet SERVICIOS → FS · puente LIST_TRAM · Mant/ATUS (2026-07-31) |
| F1.3 | Timeline ciudadano / bridge ATUS | `casos/timeline` + pestaña Historial | **Hecho** | KEY_ATUS une turnos/gestiones/casos (2026-07-31) |
| F1.4 | Histórico persistente | `HistoricoPersistente.js` + FinDeDia | **Hecho (prod)** | HIST gestiones/casos + orquestación; cerrarCaso al finalizar · **clasp push 2026-08-07** |
| F1.5 | jsPDF STT | `pdfInformes.ts` | **Hecho** | Ticket / cierre diario (Ventanilla) · productividad (Supervisión) (2026-07-31) |
| F2.1 | Port/bridge CRM + RBAC | `callcenter/` + roles | **Hecho** | `/callcenter` · AGENTE_CC/SUPERVISOR_CC staff · iframe `VITE_CALLCENTER_CRM_URL` (2026-07-31) |
| F2.2 | Gestiones Firestore + archivo | `gestionesCc.ts` + HIST | **Hecho** | `origen:CALLCENTER` · caso omnicanal · form/lista · HIST ampliado (2026-07-31) |
| F2.2b | Escritorio nativo 3 columnas | `EscritorioAgenteCc` + captura por tipo | **Hecho (prod)** | Sin OTP · TEL-/anónimo · doc 32 · **Hosting 2026-08-07** · manuales 08 v1.1 |
| F2.2c | Lookup tel ATUS + distrito | `atusTelIndex` + modal + distrito | **Hecho (código)** | Sheet TEL_/TELEFONO_USUARIO → índice FS · multi-hit · BQ dim telefonos · requiere clasp + sync índice (2026-08-07) |
| F2.2d | Captura Colson (canal/trámites/conmutador) | `catalogosCc` + `SelectTramitesCc` | **Hecho (código)** | ANI→ENTRANTE · subcanal buzones · LIST_TRAM · extensión · sin tipos muertos (2026-08-07) |
| F2.3a | Bridge DMS → SIAC (ANI) | `useDmsBridge` + Bridge v1.2 | **Hecho (prod)** · **UAT planta en hold** | Código/Hosting OK · UAT ANI real diferido: IP LAN `172.16.0.1` requiere estar en planta (hold 2026-08-07) |
| F2.3b | Buzones Gmail en SIAC | `PanelBuzonesCc` + postMessage | **Hecho (bridge)** | Iframe CRM + `MTPS_CC_ATTEND_EMAIL` → captura; requiere `VITE_CALLCENTER_CRM_URL`; reply sigue en GAS |
| F2.7 | Go-live piloto CC + rules + GAS | doc 34 · commit `0cdaafb` | **Hecho** | Hosting `siac-mtps` · Firestore `siac` · clasp 12 files · cuentas CallCenter130 / callcenter@ (2026-08-07) |
| F8.0 | Plan catálogo conocimiento (punto 18 capacitación CC) | docs/35 + F8 roadmap | **Hecho (plan)** | Manuales 16/10 (2026-08-18) |
| F8.1 | Diccionario Firestore | `src/types/conocimiento.ts` | **Hecho** | kbFichas / kbPublicado / ofertaSede / enlaceSedeDir (2026-08-18) |
| F8.2 | Roles EDITOR_DG / REVISOR_DG + rules | `roles.ts` + firestore.rules | **Hecho** | ADMIN_SEDE no escribe ficha; prueba `testKbFichasAlcanceDireccion` |
| F8.3 | CRUD identidad ficha | `/conocimiento` | **Hecho** | Dueña + casa Central + enlace; no publica al 130 |
| F8.6 | Oferta regional + enlace por Dirección | Org → Oferta / enlace | **Hecho** | `ofertaSede` + `enlaceSedeDir`; ADMIN_SEDE solo su `sedeIds`; kiosco = Disposición (2026-08-18) |
| F8.7 | Workflow + completitud §19 | `/conocimiento` | **Hecho** | BORRADOR→VIGENTE · kbPublicado · kbVersiones · pestaña Completitud (2026-08-18) |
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
