# Documentación — Sistema Integral de Atención al Ciudadano (SIAC)

**Proyecto de desarrollo:** `TomaTurno` → producto **SIAC**  
**Hosting:** https://siac-mtps.web.app  
**Firestore:** base `siac` (Enterprise, `us-central1`)  
**Drive:** [contenedor SIAC](https://drive.google.com/drive/folders/1lvkUsYNnkHPKCOiwvwWopJODzQM3yONT)  
**GAS:** `16xTfHICAw0EcK5zzZanFsg4IIuHG3lXTI6TK2rIoZfaqXBfESM05W4Ou`  
**Fecha base:** 2026-07-24 · Central + 13 sedes · Marcos ISO 9001 / 37001 (selectivo)

Esta carpeta concentra análisis, arquitectura e infraestructura. Manuales de operación: [`manuales/`](manuales/README.md) (`tecnicos/` + `usuarios/`).

**Enlaces rápidos (TV, kiosco, normativa, calculadora):** empiece por [`00-enlaces-sistema.md`](00-enlaces-sistema.md).


---

## Índice de documentos

| # | Documento | Contenido |
|---|-----------|-----------|
| 00 | [**Enlaces del sistema SIAC**](00-enlaces-sistema.md) | **Referencia rápida:** `/tv`, `/kiosco`, `/normativa`, `/calculadora`, dispositivos `?d=` |
| 01 | [Análisis de requerimientos ISO](01-analisis-requerimientos-iso.md) | Fundamentos ISO 9001/37001 aplicados a atención multicanal |
| 02 | [Inventario de prototipos](02-inventario-prototipos.md) | STT, ATUS, CallCenter, Formularios (UIMEL) — qué hay y qué se reutiliza |
| 03 | [Matriz de módulos A–E](03-matriz-modulos-a-e.md) | Cubierto / parcial / necesario / diferido por módulo |
| 04 | [Módulo de Mantenimiento](04-modulo-mantenimiento.md) | Imperativo: multi-sede, colas, dispositivos, catálogos |
| 05 | [Arquitectura serverless Google](05-arquitectura-serverless-google.md) | Stack cero costo, modelo de datos, despliegue 14 sedes |
| 06 | [RBAC y acceso por módulo](06-rbac-acceso-modulos.md) | Roles, matriz módulo×rol, implementación |
| 07 | [Roadmap de fases](07-roadmap-fases.md) | Orden de implementación recomendado |
| 08 | [Módulo Identidad Institucional](08-modulo-identidad-institucional.md) | PDF pendiente + CMS de marca (logos, colores, tipografía, iconos) |
| 09 | [Patrón Academy medios/YouTube](09-patron-academy-medios-youtube.md) | Imágenes por URL externa · videos por `videoId` |
| 10 | [Viabilidad React + Firebase](10-viabilidad-react-firebase-cero-costo.md) | Hosting · Firestore · Sheets · BigQuery · cero costo |
| 11 | [Player YouTube recubrimiento TV](11-player-youtube-recubrimiento-tv.md) | Rieles + crop chrome YT + info institucional |
| 12 | [Lecturas Firestore mínimo/cero](12-firestore-lecturas-minimo-cero.md) | `colaState` · cache identidad · estimación 14 sedes |
| 13 | [Plan de trabajo](13-plan-de-trabajo.md) | Fases F0–F5 · F0.6 hardware · piloto · DoD |
| 14 | [Restricciones y prioridades](14-restricciones-exigencias-prioridades.md) | Anti-hardcode · Sheets · PDF/Looker · térmica · DUI |
| 15 | [Listas maestras + aclaración hardware](15-listas-maestras-y-aclaracion-hardware.md) | Specs≠modelos · Sheet edición · FS runtime · columnas |
| 16 | [Patrones destilados (sin academy/website)](16-patrones-destilados-sin-academy-website.md) | CMS + player YT autocontenido — carpetas agdysa opcionales |
| 17 | [Reserva técnica futura](17-reserva-tecnica-futura-patrones.md) | DUI · OTP · rules · Lite/Full · PWA · huecos a diseñar |
| 18 | [Infraestructura SIAC](18-infraestructura-siac.md) | Drive · Hosting · Firestore `siac` · GAS Properties+Sheet · GCP |
| 19 | [Desarrollo desde cero](19-decision-desarrollo-desde-cero.md) | Prototipos = didácticos · SIAC = código nuevo |
| 20 | [Uso cuota Cursor Pro](20-uso-cuota-cursor-siac.md) | 77% Cursor Models → reservar · Other Models para volumen |
| 21 | [GitHub → Firebase](21-github-pasarela-firebase.md) | Repo `CallCenter130/siac` pasarela Hosting + Firestore `siac` |
| 22 | [Sesiones GitHub (GCM)](22-github-sesiones-gcm.md) | Login / logout cuentas Git Credential Manager |
| 23 | [Modelo sedes/colas/servicios](23-modelo-sedes-colas-servicios.md) | Códigos 14 sedes · cola↔servicio · correlativo · métricas · pausas |
| 24 | [Integración citas DTIC](24-integracion-citas-dtic.md) | Contrato extracto · Sheet diario · flag espontáneo→cita |
| 25 | [Estructura modular src](25-estructura-modulos-src.md) | `modules/*` presencial, citas, callcenter… |
| 26 | [Publicar listas F0.4](26-publicar-listas-f04.md) | Sheet → `listasMaestras` + `listasMeta.version` |
| 27 | [CMS Identidad + UI Copy](27-cms-copy-identidad.md) | Guía de uso `useIdentity`/`useUiCopy`/`t()` para módulos nuevos |
| 28 | [Flujo DUI / ATUS / registro](28-flujo-dui-registro-atus.md) | Kiosco DUI · consulta ATUS · mismo turno a ventanilla vía reencolar |
| 29 | [**Standby Citas + carga + ATUS + BQ**](29-standby-citas-carga-atus-bigquery.md) | Análisis citas reales may–jun 2026 · 25k/150k · cuotas FS · checklist entrada ATUS profunda |
| 30 | [**Auditoría estado sistema**](30-auditoria-estado-sistema.md) | Código vs docs · duplicidad agentes · ATUS/citas/cola REG/OrgTree · plan P0–P3 |
| 31 | [**Control de costos**](31-control-costos.md) | Blaze · guardas código/CI · presupuesto USD 25 · App Check |
| 32 | [**CallCenter escritorio nativo**](32-callcenter-escritorio-nativo.md) | 3 columnas · lookup TELEFONO_USUARIO · modal multi-hit · distrito · F2.2c |
| 33 | [**DMS Bridge / planta telefónica**](33-dms-bridge-telefonia.md) | CMS CallCenterV2 · extensión Chrome · ANI → SIAC postMessage |
| 34 | [**Go-live piloto 2026-08-07**](34-go-live-piloto-2026-08-07.md) | Hosting + Firestore `siac` + clasp · CallCenter nativo en prod · checklist UAT |
| 35 | [**Catálogo de conocimiento CC**](35-catalogo-conocimiento-callcenter.md) | F8.1–F8.7 en código · workflow vigente · F8.8+ consulta 130 |
| 36 | [**ISO 37001/9001 CC vs SIAC**](36-iso-cc-37001-9001-brecha-siac.md) | Brecha + Fase A (KPI, monitoreo, coaching, manuales) |
| — | [**BigQuery ATUS↔SIAC**](../infra/bigquery/README.md) | Export `KEY_ATUS` · schema `mtps_atencion` · ops carga |
| — | [Seed Firestore F0.2](../infra/firestore-seed/README.md) | 14 sedes + meta · `npm run seed:f02` |
| — | [**CHECKLIST vinculación**](CHECKLIST-VINCULACION-SIAC.md) | Paso a paso: secrets, firebaserc, GAS bootstrap, push |
| — | [**Manuales**](manuales/README.md) | `tecnicos/` + `usuarios/` — todos los manuales del sistema |
| — | [TRACKING F0](TRACKING-F0.md) | Estado Fase 0 |

---

## Fuentes de prototipos analizadas

| Carpeta | Producto | Rol en el sistema unificado |
|---------|----------|------------------------------|
| `STT` | SGAU / Toma de turnos | Atención presencial |
| `atus` | Bitácora de visitas | Identidad ciudadana + gestiones |
| `CallCenter` | CRM 130 | Canales remotos (voz, correo, captura redes) |
| `mtpsform` | UIMEL Dynamic Forms | Encuestas / satisfacción |
| `sigep` | Gestión de proyectos | Solo patrones de roles/mantenimiento (fuera de dominio) |
| `agdysa/academy` | *(otro cliente — opcional)* | **Ya destilado** en docs `09`, `11`, `16` — **se puede quitar del workspace** |
| `agdysa/website` | *(otro cliente — opcional)* | **Ya destilado** en docs `14`, `15`, `16` — **se puede quitar del workspace** |

Documento de plan previo relacionado: `STT/PLAN_MANTENIMIENTO_SGAU.md`.  
Solicitud de diseño (pendiente): `2026-07-24 MTPS - Requerimientos de Identidad Institucional.pdf`.  
**Referencia autocontenida sin agdysa:** [16-patrones-destilados-sin-academy-website.md](16-patrones-destilados-sin-academy-website.md) · [17-reserva-tecnica-futura-patrones.md](17-reserva-tecnica-futura-patrones.md).

Con docs `01`–`17`, **academy/website pueden salir del workspace** sin pérdida de patrones útiles.

---

## Principios de diseño acordados

1. **Mantenimiento primero** — sin multi-sede/RBAC no hay despliegue nacional.
2. **Identidad como módulo** — el manual visual está pendiente; el sistema debe administrar logos/colores/tipografía/iconos vía URLs y tokens, no hardcode definitivo.
3. **Medios externos** — imágenes en contenedor externo (link de visibilidad); videos en YouTube (`videoId`).
4. **Desarrollo desde cero** — SIAC es código nuevo; STT/ATUS/CallCenter/etc. son **didácticos** (flujos y lecciones), no el codebase de producción ([doc 19](19-decision-desarrollo-desde-cero.md)).
5. **Caso único** — un ID de caso une turno, gestión remota, bitácora, encuesta y NC/AC.
6. **Stack SIAC** — React + Hosting `siac-mtps.web.app` + Firestore DB `siac` + Sheets (config/listas/históricos/logs) + GAS (`Script Properties` ↔ Sheet, patrón SIGEP) + Drive contenedor + BigQuery (análisis).
7. **Anti-hardcode** — copy, placeholders, listas e identidad vía Mantenimiento / Sheets; IDs en CONFIG→Properties.
8. **Medios** — imágenes URL externa; videos YouTube; player con rieles/crop en TV.
9. **Hardware kiosco** — ticket ESC/POS 80 mm + lector DUI (PDF417 HID).
10. **Informes** — jsPDF por módulo y/o Looker Studio ← BigQuery.
11. **Manual por módulo** — con URLs de capturas, no binarios en repo.
12. **Acceso restringido por módulo** — rol + sede.
13. **ISO 9001 núcleo; ISO 37001 selectivo** — canal ético MVP; debida diligencia/regalos diferidos.
