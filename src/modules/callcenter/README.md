# Módulo — callcenter

Gestiones remotas canal 130 (voz, correo, redes).

**Hecho**
- **F2.1:** RBAC `AGENTE_CC` / `SUPERVISOR_CC` → módulo `CALLCENTER` + bridge iframe opcional (`VITE_CALLCENTER_CRM_URL`).
- **F2.2:** Gestiones Firestore (`origen: CALLCENTER`), caso `CC_*`, HIST ampliado.
- **F2.2b:** Escritorio nativo 3 columnas (llamada · captura por tipo · historial), identidad documento/`TEL-`/anónimo, **sin OTP**. Doc [`32`](../../../docs/32-callcenter-escritorio-nativo.md). Identidad al finalizar (no Sheet ATUS) — ver [`07-INTEGRACIONES`](../../../docs/manuales/tecnicos/07-INTEGRACIONES.md) §3.2c.
- **F2.2c:** Lookup teléfono ATUS (`atusTelIndex`) + distrito obligatorio.
- **F2.2d:** Limpieza tipos · canal ANI · subcanal buzones · trámites `LIST_TRAM` · conmutador+extensión · centros select.
- **F2.3a:** ANI desde planta DMS vía extensión `MTPS-Chrome-Bridge` v1.2 → `useDmsBridge`. Doc [`33`](../../../docs/33-dms-bridge-telefonia.md).
- **F2.3b (bridge):** pestaña **Buzones** embebe Web App GAS (`EmailService.gs`); «Atender» → `postMessage` → captura SIAC con canal MEDIOS DIGITALES.

**Pendiente:** Gmail API nativa sin iframe · F2.3c correo CR · F2.4 SLA · F2.5 PDF.

**Env:** `VITE_CALLCENTER_CRM_URL` = URL `…/exec` del CRM (requerida para bandeja Gmail en SIAC).

Doc: `docs/06-rbac-acceso-modulos.md` · prototipo didáctico carpeta `CallCenter/`.
