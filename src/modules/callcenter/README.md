# Módulo — callcenter

Gestiones remotas canal 130 (voz, correo, redes).

**Hecho**
- **F2.1:** RBAC `AGENTE_CC` / `SUPERVISOR_CC` → módulo `CALLCENTER` + bridge iframe opcional (`VITE_CALLCENTER_CRM_URL`).
- **F2.2:** Gestiones Firestore (`origen: CALLCENTER`), caso `CC_*`, HIST ampliado.
- **F2.2b:** Escritorio nativo 3 columnas (llamada · captura por tipo · historial), identidad documento/`TEL-`/anónimo, **sin OTP**. Doc [`32`](../../../docs/32-callcenter-escritorio-nativo.md).
- **F2.3a:** ANI desde planta DMS vía extensión `MTPS-Chrome-Bridge` v1.2 → `useDmsBridge`. Doc [`33`](../../../docs/33-dms-bridge-telefonia.md).

**Pendiente:** F2.3b Gmail · F2.4 SLA · F2.5 PDF.

Doc: `docs/06-rbac-acceso-modulos.md` · inventario CallCenter (didáctico, carpeta `CallCenter/`).
