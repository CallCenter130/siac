# Módulo — callcenter

Gestiones remotas canal 130 (voz, correo, redes).

**Hecho**
- **F2.1:** RBAC `AGENTE_CC` / `SUPERVISOR_CC` / `CORREO_CC` → módulo `CALLCENTER`.
- **F2.2:** Gestiones Firestore (`origen: CALLCENTER`), caso `CC_*`, HIST ampliado.
- **F2.2b:** Escritorio nativo 3 columnas (llamada · captura · historial). Doc [`32`](../../../docs/32-callcenter-escritorio-nativo.md).
- **F2.2c:** Lookup teléfono ATUS (`atusTelIndex`) + distrito.
- **F2.2d:** Canal ANI · subcanal · LIST_TRAM · conmutador+extensión.
- **F2.3a:** Bridge DMS → `useDmsBridge`. Doc [`33`](../../../docs/33-dms-bridge-telefonia.md).
- **F2.3b:** Buzones **dentro de SIAC** (`gas/siac/BuzonesSiac.js` + `PanelBuzonesCc`). Gmail `asesorialaboral@`. Sin dependencia de carpeta CallCenter.
- **Supervisión → Call Center:** áreas **Tablero** | **Agente activo** | **Productividad** (`SUPERVISOR_CC` / `JEFE_CC` / `ADMIN` / `ROOT`). Toma Turno conserva Dashboard / Agentes / Productividad por sede.

**Pendiente:** reply Gmail desde SIAC · F2.3c correo CR · F2.4 SLA · F2.5 PDF.

**Env:** `VITE_SIAC_GAS_URL` (buzones + notify + NumLookup). Autenticación: ID token de Firebase de la sesión (sin token compartido). `VITE_CALLCENTER_CRM_URL` queda solo como respaldo JSONP de teléfono internacional (`identidadCc`); la pestaña «Sistema anterior» se retiró.

Doc: `docs/06-rbac` · `docs/manuales/tecnicos/07-INTEGRACIONES.md`. Plantilla de referencia (no runtime): carpeta `CallCenter/` fuera del deploy SIAC.
