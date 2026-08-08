# 32 — CallCenter escritorio nativo (canal 130)

**Estado:** implementado en código (local) · requiere deploy rules/indexes + Hosting  
**Estado:** En producción Hosting (2026-08-07) — ver [doc 34](34-go-live-piloto-2026-08-07.md)  
**Relacionado:** doc 02 · doc 06 · doc 25 · F2.1–F2.2b · F2.3a hecho · F2.3b–F2.4 pendientes  
**Prototipo didáctico:** carpeta `CallCenter/` (GAS) — no es el runtime de producción  
**Fecha:** 2026-07-31

---

## 1. Objetivo

Reemplazar el formulario mínimo + dependencia del iframe CRM por un **escritorio agente de 3 columnas** nativo en SIAC, con captura rica por tipo de servicio, identidad flexible (documento / `TEL-` / anónimo) y **sin OTP**.

Auth y roles: Firebase Auth + `users.roles` → `AGENTE_CC` | `SUPERVISOR_CC` | `ROOT` | `ADMIN`.

---

## 2. Layout (espejo CRM `Index.html`)

| Columna | Contenido SIAC | Notas |
|---------|----------------|-------|
| Izquierda | `PanelLlamadaCc` — ANI, extensión, Call ID, timer, simular ANI | DMS real → F2.3 |
| Centro | `FormularioCapturaCc` + `SeccionServicioCcForm` | 10 tipos CRM |
| Derecha | `PanelHistorialCc` + `PanelAlertasCc` (stub) | SLA → F2.4 |

Pestañas secundarias: **Mis gestiones** · **CRM legacy** (iframe opcional `VITE_CALLCENTER_CRM_URL`).

---

## 3. Identidad ciudadana

| Modo | KEY | Alta |
|------|-----|------|
| Documento | `DUI-` / `RES-` / `DCA-` / `PAS-` + número | Buscar padrón/espejo; registrar si falta |
| Teléfono (flujo principal) | Busca `TELEFONO_USUARIO`/`TEL_USUARIO` vía `atusTelIndex/{tel}` + padrón | 0 → alta; 1 → rellena KEY documental; N → modal |
| Anónimo | Toggle **Sí/No** | Bloquea solo nombres/apellidos; KEY `TEL-` solo si no hay documento |
| Distrito de donde llama | Obligatorio en captura | `datosExtra.distrito` / `lugarContacto` |

`TEL-` **no** es el lookup ATUS: es alta SIAC sin documento. Espejo kiosco sigue sin teléfono.

---

## 4. Modelo de gestión

Colección `gestiones`, `origen: 'CALLCENTER'`. Campos nuevos respecto a F2.2 base:

- `datosExtra` — `seccionServicio`, `anonimo`, `tipoContacto`, `distrito` / `lugarContacto`, `origenCaptura`
- `datosEmpresa` — inspección / quejas (JSON)

## 3b. Índice telefónico ATUS (F2.2c)

| Pieza | Rol |
|-------|-----|
| GAS `SyncTelIndexAtus.js` | Sheet → `atusTelIndex/{telNorm}` con `candidatos[]` |
| API `buscarPorTelefonoCc` | Multi-hit; `hidratarCandidatoCc` usa KEY documental |
| BQ `dim_ciudadano_atus` | `telefono_1` / `telefono_2` para BI (no runtime) |

Caso omnicanal: `casos/CC_*`, `canalApertura: 'CALLCENTER'`.

---

## 5. Paneles por tipo de servicio

| Tipo | Panel |
|------|--------|
| ASESORIA, SOLICITUD DE TRAMITE | Trámites (hasta 5) |
| SOLICITUD DE INSPECCION | Empresa + materias |
| CONMUTADOR | Tipo de llamada |
| CENTROS DE RECREACION | Centro + flag info (correo F2.3) |
| ALCALDIA MUNICIPAL | Alcaldía / puesto / régimen |
| BUZON DE QUEJAS | Sede / área / funcionario |
| CALCULO PRESENCIAL, DEFENSA DEL VOTO, ENCUESTAS | Detalle genérico |

---

## 6. Rules / índices

- `canOperarCC()` escribe `ciudadanos`, `versiones`, `atusEspejo`, actualiza `casos`.
- `atusTelIndex/{tel}`: get staff; list denegado; write ROOT/ADMIN (GAS SA bypass).
- Índice compuesto: `gestiones` (`origen`, `keyAtus`, `registradoEn` DESC).

---

## 7. Fuera de este slice (roadmap)

| Ítem | Destino |
|------|---------|
| Gmail buzones + reply | F2.3b |
| DMS ANI real (extensión) | **F2.3a hecho** — doc 33 · Bridge v1.2 |
| Colección `alertas` + SLA | F2.4 |
| jsPDF ficha / productividad CC | F2.5 |
| Listas maestras CC (geografía, trámites Sheets) | enriquecer paneles |

---

## 8. Rutas de código

| Pieza | Ruta |
|-------|------|
| Página | `src/modules/callcenter/pages/CallCenterPage.tsx` |
| Escritorio | `src/modules/callcenter/components/EscritorioAgenteCc.tsx` |
| API gestiones | `src/modules/callcenter/api/gestionesCc.ts` |
| API ciudadanos CC | `src/modules/callcenter/api/ciudadanosCc.ts` (`buscarPorTelefonoCc`, `hidratarCandidatoCc`) |
| Modal multi-hit | `src/modules/callcenter/components/ModalCandidatosTelCc.tsx` |
| Identidad TEL- | `src/modules/callcenter/lib/identidadCc.ts` |
| Sync índice tel | `gas/atus/SyncTelIndexAtus.js` |

Manual usuario: `docs/manuales/usuarios/08-CALLCENTER.md`  
Manual técnico (integraciones): `docs/manuales/tecnicos/07-INTEGRACIONES.md`
