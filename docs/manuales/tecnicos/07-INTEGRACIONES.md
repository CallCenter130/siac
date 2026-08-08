# Manual Técnico — Integraciones

**Tipo:** Técnico  
**Código:** INTEGRACIONES  
**Audiencia:** TI / desarrollo / instaladores  
**Versión:** 1.2  
**Estado:** Vigente (CallCenter nativo + índice tel ATUS + Bridge DMS) · Gmail F2.3b pendiente  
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
| `VITE_CALLCENTER_CRM_URL` | Opcional. URL `…/exec` Web App GAS para iframe **legacy**. Vacío = solo escritorio nativo. |

No se usa OTP. El enrolamiento es Mantenimiento → Usuarios.

### 3.3 Firestore

| Colección | Notas |
|-----------|-------|
| `gestiones` | `origen == 'CALLCENTER'`; `datosExtra` / `datosEmpresa` (incl. `distrito`) |
| `casos` | Prefijo id `CC_*` |
| `ciudadanos` | Incluye altas `TEL-` solo sin documento; documentales por KEY ATUS |
| `atusTelIndex` | F2.2c · `{telNorm}` → `candidatos[]` desde Sheet TEL_/TELEFONO_USUARIO |
| `atusEspejo` | Solo altas documentales; **sin** teléfono |

Índice historial: `origen` + `keyAtus` + `registradoEn` DESC.  
**Lookup runtime:** `get(atusTelIndex/{tel})` + query `ciudadanos.telefono` — **no** BigQuery en vivo.

### 3.3b Sync índice tel (GAS)

1. `clasp.cmd push --force`  
2. Menú SIAC → **Sincronizar índice tel ATUS → Firestore** (`sincronizarTelIndexAtus`)  
3. Opcional: trigger 03:00 (`instalarTriggerTelIndexAtus`)

BI: recrear EXTERNAL + materializar `dim_ciudadano_atus` con `telefono_1`/`telefono_2` ([infra/bigquery](../../infra/bigquery/README.md)).

### 3.4 Deploy checklist

1. Hosting (push `main` o workflow) → sitio `siac-mtps`.  
2. Firestore **rules + indexes** (CLI o workflow manual `production-firestore`).  
3. GAS: `clasp.cmd push --force` desde `TomaTurno/` (incl. `HistoricoPersistente.js`).  
4. Asignar rol CC a usuario de prueba.  
5. (Opcional) Secret/env `VITE_CALLCENTER_CRM_URL`.  
6. Por PC agente: cargar extensión `MTPS-Chrome-Bridge` v1.2+.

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
- Gmail nativo SIAC: **F2.3b** (pendiente). DMS ANI: **F2.3a** (hecho).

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
| 2026-08-07 | 1.2 | atusTelIndex · multi-hit · distrito · BQ telefonos | SIAC |
