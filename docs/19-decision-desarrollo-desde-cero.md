# 19 — Decisión: desarrollo desde cero (prototipos = didácticos)

**Fecha:** 2026-07-24  
**Producto:** SIAC  

---

## Decisión

| Pregunta | Respuesta |
|----------|-----------|
| ¿El desarrollo de SIAC se hace **desde 0**? | **Sí.** Código nuevo en `TomaTurno` → producto SIAC. |
| ¿STT, ATUS, CallCenter, mtpsform, SIGEP son parte del entregable? | **No.** Son **prototipos / material didáctico y de referencia**. |
| ¿Se “continúa” el deploy Apps Script de los prototipos como sistema oficial? | **No.** SIAC nace en React + Firebase (`siac-mtps.web.app`) + Firestore `siac` + GAS nuevo/híbrido. |
| ¿Para qué sirven entonces los prototipos? | Aprender flujos, UX, reglas de negocio, integraciones (DMS, ATUS, Gmail), errores a no repetir. |

---

## Qué se toma de los prototipos (solo conocimiento)

| Prototipo | Se toma (didáctico) | No se toma |
|-----------|---------------------|------------|
| **STT** | Flujo kiosco→cola→ventanilla→TV; estados de turno; necesidad de sede/cola | Código HTML/GAS, cola global, hardcodes, `window.print` como solución final |
| **ATUS** | Modelo ciudadano `KEY_ATUS`, tipos de gestión, validación DUI | App Script monolítica como base |
| **CallCenter** | Canales, tipologías, OTP/roles, SLA, idea de menú por módulo | CRM GAS como núcleo del producto |
| **mtpsform / UIMEL** | Idea de encuesta post-atención / PWA forms | Mezclar PML de campo como producto SIAC |
| **SIGEP** | Patrón CONFIG Sheet ↔ Script Properties, logs en Sheet | Dominio de proyectos |

**Regla:** reutilizar **ideas y contratos de negocio**, no pegar el código del prototipo como cimiento. Si un fragmento se copia (p. ej. regex DUI), se reescribe limpio en el repo SIAC con licencia/propiedad MTPS.

Durante el desarrollo, el agente **puede abrir** carpetas de prototipo cuando sea necesario para un detalle concreto; no como base del producto ni como exploración rutinaria (doc 20 §2.5).

---

## Implicaciones para el plan

1. **F0** = scaffold SIAC vacío + infra Drive/GAS/Firebase — no “migrar carpeta STT”.  
2. Pantallas (kiosco, TV, ventanilla) se **diseñan e implementan de nuevo** en React, guiadas por lo aprendido.  
3. Datos maestros (ciudadanos, catálogos) pueden **importarse** desde Sheets/prototipos como carga inicial, no como dependencia runtime del viejo script.  
4. Integraciones (DMS, buzones) se **reconectan** desde SIAC con bridges nuevos documentados.  
5. Manuales y docs describen SIAC; los prototipos quedan como anexo histórico/didáctico (`docs/02-inventario-prototipos.md`).

---

## Frase para el equipo

> **SIAC se construye desde cero.** Los prototipos MTPS (STT, ATUS, CallCenter, etc.) son material didáctico y de análisis; no son el código base del sistema en producción.
