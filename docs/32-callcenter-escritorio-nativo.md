# 32 — CallCenter escritorio nativo (canal 130)

**Estado:** implementado en código (local) · requiere deploy rules/indexes + Hosting  
**Estado:** En producción Hosting (2026-08-07) — ver [doc 34](34-go-live-piloto-2026-08-07.md)  
**Relacionado:** doc 02 · doc 06 · doc 25 · F2.1–F2.2d · F2.3a/b · F2.4 pendientes  
**Prototipo didáctico:** carpeta `CallCenter/` (GAS) — no es el runtime de producción  
**Fecha:** 2026-07-31 · act. 2026-08-07

---

## 1. Objetivo

Reemplazar el formulario mínimo + dependencia del iframe CRM por un **escritorio agente de 3 columnas** nativo en SIAC, con captura rica por tipo de servicio, identidad flexible (documento / `TEL-` / anónimo) y **sin OTP**.

Auth y roles: Firebase Auth + `users.roles` → `AGENTE_CC` | `SUPERVISOR_CC` | `ROOT` | `ADMIN`.

---

## 2. Layout (espejo CRM `Index.html`)

| Columna | Contenido SIAC | Notas |
|---------|----------------|-------|
| Izquierda | `PanelLlamadaCc` — ANI, extensión, Call ID, timer, simular ANI | DMS real → F2.3 |
| Centro | `FormularioCapturaCc` + `SeccionServicioCcForm` | 7 tipos operativos |
| Derecha | `PanelHistorialCc` + `PanelAlertasCc` (stub) | SLA → F2.4 |

Pestañas superiores: **Escritorio** · **Mis gestiones** · **Mensajes**. (La pestaña «Sistema anterior» / CRM legacy se retiró; `VITE_CALLCENTER_CRM_URL` sigue solo como respaldo de consulta de teléfono.)  
En Escritorio, columna izquierda: tabs **Llamada | Buzones** (espejo CRM `Index.html`).

### Anónimo (dos niveles, como CRM)

| Control | Dónde | Efecto |
|---------|--------|--------|
| Checkbox **Anónimo** | Datos generales (junto a sexo) | Oculta nombre/documento; KEY `TEL-` anónima |
| **Denuncia anónima** | Inspección → pestaña Denunciante | No exige datos del denunciante; no actualiza captura |
| Denuncia con datos | Misma pestaña | Nombre + DUI + teléfono obligatorios; pueden aplicarse a la captura |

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
| ASESORIA, SOLICITUD DE TRAMITE | Trámites searchable `LIST_TRAM` (máx. 5) |
| SOLICITUD DE INSPECCION | Tabs **Empresa \| Denunciante**: personería NATURAL/JURÍDICA → ID DUI/NIT; lugar CASA MATRIZ/SUCURSAL; distrito denuncia; denunciante + **distrito residencia** + denuncia anónima |
| CONMUTADOR | Tipo de llamada + **extensión** si transferencia |
| CENTROS DE RECREACION | Select centros + flag info (envío correo = F2.3c) |
| ALCALDIA MUNICIPAL | Alcaldía / puesto / régimen |
| BUZON DE QUEJAS | Sede / área / funcionario |

**Retirados del catálogo CC:** `CALCULO PRESENCIAL`, `DEFENSA DEL VOTO`, `ENCUESTAS`. Campo UI «Servicios / resumen» eliminado (resumen = trámites).

---

## 6. Rules / índices

- `canOperarCC()` escribe `ciudadanos`, `versiones`, `atusEspejo`, actualiza `casos`.
- `atusTelIndex/{tel}`: get staff; list denegado; write ROOT/ADMIN (GAS SA bypass).
- Índice compuesto: `gestiones` (`origen`, `keyAtus`, `registradoEn` DESC).

---

## 7. Fuera de este slice (roadmap)

| Ítem | Destino |
|------|---------|
| Gmail bandeja embebida + postMessage → captura SIAC | **F2.3b** (iframe CRM; reply sigue en GAS) |
| Gmail API nativa React (sin iframe) | F2.3b+ / backend |
| Correo automático centros recreación | F2.3c |
| DMS ANI real (extensión) | **F2.3a hecho** — doc 33 · Bridge v1.2 |
| Colección `alertas` + SLA | F2.4 |
| jsPDF ficha / productividad CC | F2.5 |
| Listas maestras CC (inspección) | Seed `PERSONERIA` / `LUGARDENUNCIA` / `SECTORECONOMICO` / `CLASIFICACIONEMP` · panel Listas · fallback en `catalogosCc` |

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
| Buzones Gmail | `PanelBuzonesCc` + iframe CRM · postMessage `MTPS_CC_ATTEND_EMAIL` |
| Trámites | `SelectTramitesCc` ← `LIST_TRAM` |

Manual usuario: `docs/manuales/usuarios/08-CALLCENTER.md`  
Manual técnico (integraciones): `docs/manuales/tecnicos/07-INTEGRACIONES.md`
