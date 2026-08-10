# Manual Técnico — Integraciones

**Tipo:** Técnico  
**Código:** INTEGRACIONES  
**Audiencia:** TI / desarrollo / instaladores  
**Versión:** 1.3  
**Estado:** Vigente (CallCenter nativo + índice tel + DMS + buzones bridge)  
**Última actualización:** 2026-08-07  

---

## 1. Objetivo técnico

Documentar cómo se conectan sistemas externos y prototipos al runtime SIAC (Firebase + React), sin hardcodear secretos en el cliente.

## 2. Alcance y fuera de alcance

- **Incluye:** CallCenter nativo, bridge CRM legacy, ATUS/espejo, flags de citas, YouTube TV, requisitos de deploy.  
- **Excluye:** Flujos de pantalla para agentes (`../usuarios/08-CALLCENTER.md`, etc.).  
- **No portar a producción:** OTP del CRM GAS, Sheets como DB operativa del 130.

## 3. CallCenter nativo (F2.1–F2.2+)

### 3.1 Componentes

| Pieza | Ubicación |
|-------|-----------|
| Módulo React | `src/modules/callcenter/` |
| Diseño | `docs/32-callcenter-escritorio-nativo.md` |
| Go-live | `docs/34-go-live-piloto-2026-08-07.md` |
| Roles | `AGENTE_CC`, `SUPERVISOR_CC` (+ ROOT/ADMIN) en `roles.ts` / `users` |
| Rules | `canOperarCC()` → gestiones CC, ciudadanos, espejo, casos |

### 3.2 Variables de entorno

| Variable | Uso |
|----------|-----|
| `VITE_CALLCENTER_CRM_URL` | **Requerida para Buzones Gmail** y pestaña CRM legacy. URL `…/exec` Web App GAS. Vacío = escritorio voz/manual sin bandeja. |

No se usa OTP. El enrolamiento es Mantenimiento → Usuarios.

### 3.2b Buzones Gmail (F2.3b bridge)

| Pieza | Rol |
|-------|-----|
| `CallCenter/EmailService.gs` | Listar / abrir / responder 2 buzones (labels) en `asesorialaboral@mtps.gob.sv` |
| `PanelBuzonesCc` | Iframe del Web App en SIAC |
| `JS.html` → `postMessage` | Tipo `MTPS_CC_ATTEND_EMAIL` al padre al «Atender en formulario» |
| `EscritorioAgenteCc` | Escucha el mensaje → prefill captura nativa (canal MEDIOS DIGITALES + buzón) |

**Límite:** no hay REST CORS desde React hacia Gmail; listado/reply permanecen en GAS hasta API nativa. Redeploy clasp del CRM tras el patch de `postMessage`.

### 3.2c Identidad al finalizar (captura CC)

No hay botón «Registrar / actualizar» ciudadano en el escritorio. Al **Finalizar**:

| Caso | Qué se crea / usa |
|------|-------------------|
| Inspección + DUI real (no anónima) | Alta/actualización documental en padrón SIAC Firestore (`ciudadanos`). **No** escribe Sheet ATUS. |
| Resto (voz, buzones, anónimo) | KEY telefónica `TEL-########` / `TEL-INT-…` o ficha anónima solo en SIAC. |

UI del agente: textos sin jerga técnica (sin «KEY», «Sheet ATUS», «NumLookup»). Detalle de implementación: `FormularioCapturaCc.tsx` → `asegurarIdentidadParaGestion`.

### 3.2d Textos UI (agente vs técnico)

- **Pantalla agente:** lenguaje operativo (teléfono, planta, buzones, finalizar). Sin `VITE_*`, F2.x, OTP, GAS, Firestore, KEY ATUS, NumLookup.
- **Docs técnicos:** este archivo + `src/modules/callcenter/README.md` + `docs/32-…` / `docs/33-…`.
- Subtítulo Call Center (ejemplo): «Atienda llamadas y correos…» — no «Escritorio nativo / Sin OTP / F2.3».

### 3.2e Estados al cerrar captura + cita presencial

| Estado | Default | Efecto |
|--------|---------|--------|
| `CERRADA` | **Sí** | Cierre inmediato; `cierreMotivo=CERRADO_AGENTE`. |
| `ABIERTA` | No | Resuelve oficina (LIST_TRAM → LIST_DIREC → `orgUnidades.correoOficina`; fallback CR/alcaldía en `configOperativo`). Checkbox «Notificar oficina» → GAS `notifyGestion&kind=oficina`. |
| `DERIVADA_PRESENCIAL` | No | Cita soft: fecha/hora/sede/email; `prioridad=URGENTE`; token + espejo `citaSeguimiento/{token}`; correo ciudadano con link `/seguimiento?g=&k=`; trigger no-show → `CERRADA` + `NO_PRESENTADO`. |
| `EN_PROCESO` | No | Etiqueta manual del agente. |

Correo saliente: **solo GAS SIAC** (`gas/siac/NotificacionesCc.js` + `WebApi.js` action `notifyGestion`). React llama JSONP a `VITE_SIAC_GAS_URL` (best-effort).  
Property opcional: `SIAC_PUBLIC_ORIGIN` (default `https://siac-mtps.web.app`).  
Menú: **Instalar trigger citas CC (no-show, cada hora)**.

Código cliente: `resolverOficinaCc.ts`, `citaPresencialCc.ts`, `notificarCc.ts`.

### 3.3 Firestore

| Colección | Notas |
|-----------|-------|
| `gestiones` | `origen == 'CALLCENTER'`; `datosExtra` / `datosEmpresa` (incl. `distrito`); campos cita/oficina top-level |
| `citaSeguimiento` | Espejo público get-only (fecha, sede, estado cita; sin PII) |
| `casos` | Prefijo id `CC_*` |
| `ciudadanos` | Incluye altas `TEL-` solo sin documento; documentales por KEY ATUS |
| `atusTelIndex` | F2.2c · `{telNorm}` → `candidatos[]` desde Sheet TEL_/TELEFONO_USUARIO |
| `atusEspejo` | Solo altas documentales; **sin** teléfono |

Índice historial: `origen` + `keyAtus` + `registradoEn` DESC.  
Índice no-show: `origen` + `estado` + `citaProgramadaAt` ASC.  
**Lookup runtime:** `get(atusTelIndex/{tel})` + query `ciudadanos.telefono` — **no** BigQuery en vivo.

### 3.3b Sync índice tel (GAS)

1. `clasp.cmd push --force`  
2. Menú SIAC → **Sincronizar índice tel ATUS → Firestore** (`sincronizarTelIndexAtus`)  
3. Opcional: trigger 03:00 (`instalarTriggerTelIndexAtus`)

BI: recrear EXTERNAL + materializar `dim_ciudadano_atus` con `telefono_1`/`telefono_2` ([infra/bigquery](../../infra/bigquery/README.md)).

### 3.4 Deploy checklist

1. Hosting (push `main` o workflow) → sitio `siac-mtps`.  
2. Firestore **rules + indexes** (CLI o workflow manual `production-firestore`).  
3. GAS: `clasp.cmd push --force` desde `TomaTurno/` (incl. `NotificacionesCc.js`, `HistoricoPersistente.js`). Redeploy Web App si cambió `doGet`.  
4. Menú SIAC → **Instalar trigger citas CC** (no-show).  
5. Asignar rol CC a usuario de prueba.  
6. Env: `VITE_SIAC_GAS_URL` (correos CC + NumLookup); opcional `VITE_CALLCENTER_CRM_URL` (buzones).  
7. Por PC agente: cargar extensión `MTPS-Chrome-Bridge` v1.2+.

Último corte registrado: [doc 34](../../34-go-live-piloto-2026-08-07.md).

### 3.5 Verificación UAT CallCenter

| Prueba | Esperado |
|--------|----------|
| Login AGENTE_CC | Ve menú Call Center |
| Login VENTANILLA | No ve Call Center |
| Alta DUI + finalizar ASESORIA | Doc en `gestiones` + caso `CC_*` |
| Alta TEL- | Doc `ciudadanos/TEL-…` sin espejo (solo si no hay KEY documental) |
| Varios hits mismo tel | Modal de candidatos KEY ATUS |
| Distrito obligatorio | Bloquea finalizar sin distrito |
| Historial derecha | Lista gestiones de esa KEY |
| Simular ANI | Teléfono en captura → auto-busca índice |

### 3.6 Telefonía DMS (planta / “CMS” CallCenterV2)

| Pieza | Detalle |
|-------|---------|
| Servidor | `http://172.16.0.1/CallCenterV2/agente.php` (LAN) |
| Extensión | `mtps/MTPS-Chrome-Bridge` **v1.2.0+** (hosts SIAC) |
| Receptor SIAC | `useDmsBridge` → `PanelLlamadaCc` (en Hosting desde 2026-08-07) |
| Diseño | `docs/33-dms-bridge-telefonia.md` |
| Guía agente | `CallCenter/INSTALAR_BRIDGE_DMS.md` |

**UAT bridge**

| Prueba | Esperado |
|--------|----------|
| Extensión + `/callcenter` | Badge Bridge detectado / listo |
| + `agente.php` | Badge DMS conectado |
| Llamada real | ANI + callId en panel; captura recibe teléfono |
| Colgar | Fin de llamada en panel |

Webhook GAS en el popup de la extensión es opcional si solo usa SIAC.

## 4. CRM GAS (prototipo / respaldo)

- Carpeta workspace: `CallCenter/` (didáctico, doc 19).  
- Bridge: pestaña **CRM legacy** si hay URL.  
- GAS debe permitir iframe (`XFrameOptionsMode.ALLOWALL`) si se embebe.  
- Gmail: **F2.3b bridge** (iframe + postMessage). API nativa React: pendiente. DMS ANI: **F2.3a** (hecho).

## 5. ATUS / espejo

- Lookup kiosco: `atusEspejo` (get público, list denegado).  
- Padrón staff: `ciudadanos`.  
- Sync Sheet→espejo: `gas/atus/` (incremental). Export invertido: roadmap ATUS profundo.  
- Ver docs 28, 29, 32 §3.

## 6. Citas DTIC

- Flag `CITAS_LOOKUP_ENABLED=N` hasta extracto diario.  
- Contrato: doc 24. GAS: `gas/siac/CitasLookup.js`.

## 7. YouTube / TV

- Lista local de `videoId` en Identidad → Medios (`tvYoutubeIds`).  
- Player: `TvBrandedPlayer` + locución. Doc 11 / F05.5.

## 8. Impresión térmica / QZ Tray

- Ticket CMS: F0.8. Hardware ESC/POS: F06 + manual `01-HARDWARE.md`.

## 9. Parámetros

| Parámetro | Dónde | Ejemplo |
|-----------|-------|---------|
| CRM legacy URL | `.env` / secrets CI | `https://script.google.com/…/exec` |
| Roles CC | Firestore `users/{uid}.roles` | `["AGENTE_CC"]` |

## 10. Historial

| Fecha | Versión | Cambio | Autor |
|-------|---------|--------|-------|
| 2026-07-24 | 0.1 | Alta borrador | Equipo |
| 2026-07-31 | 1.0 | CallCenter escritorio nativo + checklist deploy | SIAC |
| 2026-08-07 | 1.1 | Prod Hosting/Firestore/GAS · F2.3a · doc 34 | SIAC |
| 2026-08-07 | 1.2 | Índice tel ATUS F2.2c | SIAC |
| 2026-08-07 | 1.3 | F2.2d captura · F2.3b buzones bridge | SIAC |
| 2026-08-07 | 1.2 | atusTelIndex · multi-hit · distrito · BQ telefonos | SIAC |
