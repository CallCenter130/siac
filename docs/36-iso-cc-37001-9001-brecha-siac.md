# 36 — ISO 37001 / 9001 · Call Center 130 vs SIAC (brecha y Fase A)

**Fecha:** 2026-09-21  
**Marcos:** ISO 9001:2015 · ISO 37001:2016 (selectivo)  
**Producto:** SIAC (`TomaTurno`) · canal 130  
**Artefacto Cursor:** canvas `informe-iso-cc-37001-siac.canvas.tsx`

---

## 1. Veredicto

El paquete documental CC (matriz conflicto de interés, CC-PCD-KPI/MON/RET, criterios de manual) es coherente como SGC. SIAC cubre operación y evidencia parcial; **no** sustituye Oficial de Cumplimiento, RRHH ni grabaciones de planta.

---

## 2. Fase A implementada en SIAC (2026-09)

| ID | Entregable | Dónde |
|----|------------|--------|
| A1 | Umbrales KPI + panel semanal + CSV | `configOperativo.kpiUmbralesCc` · Supervisión → **KPI semanal** |
| A2 | Checklist monitoreo + banderas rojas | Colección `ccMonitoreoCalidad` · Supervisión → **Monitoreo** |
| A3 | Registro coaching | Colección `ccCoaching` · Supervisión → **Coaching** |
| A4 | Manual calidad + requisitos servicio | Manuales `20-CC-MAN-CAL` · `21-CC-REQUISITOS-SERVICIO` |
| A5 | Proxy TLS planta | **Infra DTIC** — campo `plantaUrlCertificada` listo; embed pendiente HTTPS |
| A6 | Kit piso + incidentes + coaching formal/informal | Piso / Incidentes · manuals 22/23 |
| A7 | Go-live: PIP + flash + eval. supervisor | `ccPip` · `ccFlashTurno` · `ccEvalSupervisor` · pestañas PIP / Eval. supervisor |

### Roles

Lectura/escritura A1–A3 UI: `ROOT | ADMIN | JEFE_CC | SUPERVISOR_CC` (`canAccessTableroCc`).

### Colecciones nuevas

- `ccMonitoreoCalidad` — create-only (evaluador = auth email)
- `ccCoaching` — create-only (coach = auth email)
- `ccChecklistTurno` / `ccHuddle` / `ccIncidentes` / `ccFlashTurno` — piso
- `ccPip` — create SUPERVISOR_CC+; update cierre JEFE_CC/ADMIN/ROOT
- `ccEvalSupervisor` — create JEFE_CC/ADMIN/ROOT

Rules + indexes en repo; desplegar con workflow Firestore.

---

## 3. Mapa de brecha (resumen)

| Tema | Estado |
|------|--------|
| Trazabilidad gestiones / ranking / productividad | En SIAC |
| Snapshots TMO/NS planta (agregado) | Parcial (slots Bridge) |
| FCR / encuesta satisfacción | Documental → F3 |
| Grabación / escucha | Fuera (planta) |
| Canal ético formal | F4 |
| Declaración conflicto / regalos | Documental / B3 |
| Capacitaciones / índice doc / auditoría | F5 |

---

## 4. Condiciones planta (embed)

Mientras `plantaUrlCertificada` sea HTTP:

- Tablero abre planta en pestaña (manual)
- Ranking, productividad, snapshots Bridge y ANI siguen activos

Checklist TLS: DNS + certificado + reverse proxy + actualizar campo + CSP (`callcenter.mtps.gob.sv` ya en `frame-src`).

---

## 5. Manuales

- [usuarios/20-CC-MAN-CAL.md](manuales/usuarios/20-CC-MAN-CAL.md)
- [usuarios/21-CC-REQUISITOS-SERVICIO.md](manuales/usuarios/21-CC-REQUISITOS-SERVICIO.md)
- [usuarios/22-SUP-PISO-CC.md](manuales/usuarios/22-SUP-PISO-CC.md)
- [usuarios/23-OPS-MAN-CC.md](manuales/usuarios/23-OPS-MAN-CC.md)

---

## 6. No es dictamen de auditoría externa

Este documento orienta implementación SIAC; la certificación ISO la decide el organismo certificador con evidencia organizacional completa.
