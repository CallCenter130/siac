# 33 — Telefonía DMS / CMS planta + Bridge Chrome → SIAC

**Estado:** receptor SIAC implementado · extensión Chrome v1.2 (hosts SIAC)  
**Estado:** Receptor SIAC en producción (2026-08-07) · **UAT planta en hold** (sin acceso LAN) · ver [doc 34](34-go-live-piloto-2026-08-07.md)  
**Relacionado:** doc 32 · F2.3a · `MTPS-Chrome-Bridge/` · `CallCenter/PASOS_TELEFONIA_DMS.md`  
**Fecha:** 2026-07-31

---

## 1. Qué es el “CMS” de planta telefónica

No es el CMS de identidad SIAC. Es el **softphone / agente web DMS** de la planta CallCenterV2 en LAN:

| Recurso | URL (red MTPS) |
|---------|----------------|
| Login | IP LAN de planta, ver configuración local (`…/CallCenterV2/index.php`) |
| Panel agente | IP LAN de planta, ver configuración local (`…/CallCenterV2/agente.php`) |
| (alt) | Segundo host LAN, ver configuración local (también permitido en la extensión) |

Al atender una llamada, el DOM de `agente.php` muestra:

- **Numero** (ANI) — `.row-data-client` / `.col-label-field` = `numero`
- **Codigo** (callId)
- **Tipo de numero**
- Extensión — `#valExtension` (default `3801`)

SIAC **no modifica** el servidor DMS. Solo **lee** el DOM vía bridge.

---

## 2. Carpeta canónica del plugin

```
d:\2026\Clientes\mtps\MTPS-Chrome-Bridge\   ← USAR ESTA
```

Duplicados de referencia (no instalar dos veces): `MTPS-Chrome-Bridge - copia`, `CRM-ATUS/MTPS-Chrome-Bridge`.

| Archivo | Rol |
|---------|-----|
| `content-dms.js` | MutationObserver + poll 1,5 s en `agente.php` → `CALL_EVENT` (ANI). La v1.4.1 leía además el estado del agente (`AGENT_STATE`); **desde v1.5.0 ya no**: las pausas se registran en SIAC y la evidencia de llamada en pausa usa la pausa vigente de SIAC. |
| `background.js` | Webhook opcional + `INJECT_CALL`. Desde v1.4.0: `FETCH_DESEMPENO` → `parseDesempenoHtml` (9 métricas + «Datos desde») → `INJECT_DESEMPENO`. Desde v1.4.1: `AGENT_STATE` solo a pestañas SIAC (`INJECT_AGENT_STATE`), sin webhook. |
| `content-crm.js` | Marca `data-mtps-bridge=1`, reenvía la llamada con `window.postMessage`. `MTPS_REQUEST_DESEMPENO` → `FETCH_DESEMPENO`. `MTPS_DESEMPENO_RESULT` y el estado de pausa salen por `postMessage` (el de desempeño también a `window.top`). |
| `popup.*` | Enable + URL webhook (histórico GAS) |

---

## ¿Necesito un plugin nuevo para SIAC React?

**No.** El mismo `MTPS-Chrome-Bridge` sirve.

| Canal | Destino | ¿Obligatorio para SIAC? |
|-------|---------|-------------------------|
| **Pestañas** (`INJECT_CALL` → `postMessage`) | SIAC Hosting / localhost | **Sí** — es el camino nativo |
| **Webhook HTTP** a URL `/exec` GAS | CRM Apps Script legado | **No** — opcional; desmarcar en el popup |

El webhook que ves en el popup es solo compatibilidad con el CRM viejo. SIAC (React) **no** llama a GAS para el ANI: la extensión inyecta el evento en la pestaña abierta de `siac-mtps.web.app` (o `localhost:5173`).

**Acción:** en el popup, deje desmarcado «También enviar webhook al CRM GAS» y recargue la extensión (v1.2.1+).


```text
                    ┌─────────────────┐
                    │  agente.php DMS │
                    └────────┬────────┘
           ┌─────────────────┼─────────────────┐
           ▼                 ▼                 ▼
   A) Extensión Chrome   B) Snippet en      C) Webhook HTTP
      MTPS-Bridge           agente.php         POST → /exec GAS
      (recomendado)         postMessage        (Script Properties
                             al parent iframe   LAST_CALL_{ext})
```

| Canal | Pros | Contras |
|-------|------|---------|
| **A Extensión** | Sin tocar servidor DMS; dos pestañas (DMS + SIAC) | Hay que instalar en cada PC; hosts en `manifest` |
| **B Iframe + snippet** | Un solo layout | Requiere editar `agente.php`; CORS; SIAC no embebe DMS hoy |
| **C Webhook** | Robusto si la planta puede POST a internet | En CRM era GAS `doPost`; en SIAC haría falta endpoint (CF) — **diferido** |

**Decisión SIAC (F2.3 slice A):** canal **A** (extensión → `postMessage` en Hosting). Simulación manual se mantiene. Webhook nativo SIAC = slice posterior.

---

## 4. Contrato de mensajes (no romper)

### 4.1 Inicio de llamada

```json
{
  "tipo": "MTPS_CALL",
  "evento": "INICIO",
  "telefono": "70123456",
  "callId": "00001234",
  "extension": "3801",
  "tipoNumero": "Móvil",
  "origen": "EXTENSION_DMS"
}
```

Teléfono: solo dígitos, **últimos 8** si viene con prefijo país.

### 4.2 Fin de llamada

```json
{
  "evento": "FIN",
  "extension": "3801",
  "origen": "EXTENSION_DMS"
}
```

(También aceptados: `HANGUP`, `FIN_LLAMADA`.)

### 4.3 Estado del bridge

```json
{
  "tipo": "MTPS_BRIDGE_STATUS",
  "extension": true,
  "dmsTab": true,
  "enabled": true
}
```

Aliases aceptados en receptor (compat CRM): `CALL_DATA`, campos `numero` / `ani`, `codigo` como callId.

Campos opcionales desde el bridge **1.4.1** (un SIAC viejo los ignora; la 1.4.0 no los trae): `estadoAgente`, `tipoPausa`, `estadoDesde`, `estadoDesdeMs`. La 1.4.1 conserva el contrato de snapshots de la 1.4.0 (`MTPS_REQUEST_DESEMPENO` / `MTPS_DESEMPENO_RESULT`).

### 4.4 Estado del agente (sin llamada)

```json
{
  "tipo": "MTPS_AGENT_STATE",
  "evento": "ESTADO",
  "estadoAgente": "Pausa activa",
  "tipoPausa": "Alimenticia",
  "estadoDesdeMs": 1729530000000,
  "extension": "3801",
  "origen": "EXTENSION_DMS"
}
```

Sirve para que SIAC conozca la pausa antes de que suene el teléfono. No se publica en el webhook del CRM. La copia que distribuye este repo es `export/MTPS-Chrome-Bridge/` (y el zip homónimo). Hay que sustituir la carpeta canónica de la PC y recargar; el detalle de selectores y la prueba en `agente.php` están en `gas/siac/EVIDENCIA-LLAMADA-ESTADO.md`.

`MTPS_BRIDGE_STATUS` incluye `version`. El escritorio la compara con `VERSION_BRIDGE_REQUERIDA` (`src/modules/callcenter/lib/versionBridgeCc.ts`). Si no hay extensión, o es menor, muestra el aviso de actualización en `/callcenter`.

---

## 5. Flujo operativo del agente

```text
1. Chrome con extensión MTPS Bridge v1.2+   ← SIAC lo DETECTA o avisa «Falta incorporar»
2. Pestaña A: login DMS → agente.php       ← OBLIGATORIA para ANI automático
3. Pestaña B: https://siac-mtps.web.app/callcenter
4. Checklist verde «ANI automático listo»
5. Entra llamada → ANI en panel + captura
6. Cuelga → evento FIN
```

**¿Hace falta la página CMS?** **Sí**, para captura automática. El plugin lee el DOM de `agente.php`; sin esa pestaña abierta (mismo Chrome) no hay ANI. Digitación/simulación son solo contingencia.

SIAC muestra avisos explícitos:
- Sin plugin → instrucciones de instalación
- Plugin OK pero sin CMS → enlace «Abrir agente.php» + explicación de dos pestañas

---

## 6. Implementación en SIAC

| Pieza | Ruta |
|-------|------|
| Hook receptor | `src/modules/callcenter/hooks/useDmsBridge.ts` |
| Panel | `PanelLlamadaCc` — badge Bridge / origen ANI |
| Escritorio | aplica ANI a captura automáticamente |
| Extensión hosts | `siac-mtps.web.app`, `*.web.app`, `localhost:5173` |

**No portar:** OTP, polling GAS `getUltimaLlamada`, iframe DMS obligatorio.

**Normalización:** misma que `identidadCc` (`TEL-` + 8 dígitos).

---

## 7. Cambios en la extensión (v1.2.0)

- `host_permissions` + `content_scripts` matches: Hosting SIAC y localhost.
- `background.js` query de tabs CRM incluye esos hosts.
- Webhook por defecto: puede quedar el `/exec` GAS legacy (opcional); SIAC **no lo necesita** si ambas pestañas están abiertas (`useWebhook` se puede desmarcar).

Agentes deben **recargar** la extensión en `chrome://extensions` tras actualizar la carpeta.

---

## 8. Seguridad / costos

- ANI viaja solo en el navegador del agente (postMessage) o a webhook configurado.
- No escribir ANI en colecciones públicas ni en `atusEspejo`.
- Sin Cloud Functions en este slice → **$0** Firestore extra por el bridge.

---

## 9. Checklist UAT

| Prueba | Esperado |
|--------|----------|
| Extensión cargada + SIAC abierto | Badge «Bridge detectado» |
| DMS abierto (agente.php) | Badge «DMS conectado» |
| Llamada real / prueba DOM | ANI + callId en panel; KEY `TEL-…` |
| Colgar | Fin llamada / limpia enCurso |
| Sin extensión | Simular ANI / digitación siguen OK |

Manual usuario: `manuales/usuarios/08-CALLCENTER.md`  
Manual técnico: `manuales/tecnicos/07-INTEGRACIONES.md`


## v1.5.0 — tablero de desempeño cada 15 min (solo jefatura)

- SIAC pide `MTPS_REQUEST_DESEMPENO` solo en sesiones ROOT / ADMIN / JEFE_CC / SUPERVISOR_CC (Supervisión y Tablero híbrido): cada 15 min de 06:00 a 19:00 (`ccDesempenoCapturas/{fecha}_{HHMM}`) y en los cortes 06/09/13/15/18 (`ccDesempenoSnapshots`, con la misma lectura). El último acumulado del día queda en `ccDesempenoDia/{fecha}`.
- Escritor único: antes de consultar la planta, la sesión reserva el bucket con una transacción (`estado: 'reservado'`, vence a los 3 min). Las demás sesiones abiertas no consultan.
- `MTPS_AGENT_STATE` y los campos de pausa en `MTPS_CALL` se ignoran en SIAC.
