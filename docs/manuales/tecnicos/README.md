# Manuales Técnicos

**Audiencia:** TI de sedes, instaladores, desarrollo, ROOT técnico.  
**No es** el “cómo atiendo un turno” (eso va en `../usuarios/`).

En la app: pestaña **Técnico** de Manuales.

## Índice

| # | Archivo | Tema | Estado |
|---|---------|------|--------|
| 01 | [Hardware kiosco](01-HARDWARE.md) | Impresora térmica ESC/POS + lector DUI | Vigente (specs) |
| 02 | [Listas maestras](02-LISTAS-MAESTRAS.md) | Sheet `LISTAS_MAESTRAS` ↔ Firestore, publicar | Borrador |
| 03 | [Informes BI](03-INFORMES-BI.md) | BigQuery, Looker Studio, jsPDF técnico | Borrador |
| 04 | [Instalación y despliegue](04-INSTALACION-DESPLIEGUE.md) | Entorno local, Hosting, Firestore CLI/Actions, GAS/clasp, go-live | **Vigente** |
| 05 | [Dispositivos y sedes](05-DISPOSITIVOS-SEDES.md) | Alta kiosco/TV/impresora/lector, URLs, colaState | Borrador |
| 06 | [Seguridad y RBAC](06-SEGURIDAD-RBAC.md) | Capas de control, helpers de rules, PII, verificación | **Vigente** |
| 07 | [Integraciones](07-INTEGRACIONES.md) | CallCenter nativo (prod), DMS Bridge, ATUS, CRM legacy, citas, YouTube, QZ | **Vigente** |
| 08 | [Drive e infra SIAC](08-DRIVE-INFRA-SIAC.md) | Contenedor Drive, CONFIG, Hosting, Firestore `siac`, GAS/GCP | Borrador |
| 09 | [Log agente CC](09-LOG-AGENTE-CC.md) | Histórico de sesión / productividad agente 130 | Borrador |
| 10 | [Catálogo de conocimiento](10-CATALOGO-CONOCIMIENTO.md) | F8 Firestore/rules/proyección; Sheet solo import | En construcción (F8.3) |

## Criterio de un Manual Técnico

Incluye: requisitos, arquitectura de instalación, configuración, troubleshooting TI, checklists, specs.  
Excluye: guías paso a paso de “llenar el formulario del ciudadano” (van a Usuario).

Plantilla: [`_PLANTILLA.md`](_PLANTILLA.md).
