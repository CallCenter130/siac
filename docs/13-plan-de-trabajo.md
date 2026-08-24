# 13 — Plan de trabajo (SIAC / TomaTurno)

**Producto:** Sistema Integral de Atención al Ciudadano (**SIAC**)  
**Fecha:** 2026-07-24 (rev. infraestructura Drive/Firebase/GAS)  
**Hosting:** https://siac-mtps.web.app · Firestore DB `siac` · [Drive SIAC](https://drive.google.com/drive/folders/1lvkUsYNnkHPKCOiwvwWopJODzQM3yONT)  
**GAS:** `16xTfHICAw0EcK5zzZanFsg4IIuHG3lXTI6TK2rIoZfaqXBfESM05W4Ou` · Config híbrida Properties↔Sheet (SIGEP)  
**Principio:** Infra + Mantenimiento + listas + RBAC **antes** de lógica ciudadana.  
**Alcance de código:** **desarrollo desde cero** (prototipos = didácticos; ver [doc 19](19-decision-desarrollo-desde-cero.md)).

Documentación: `docs/01` … `docs/18`.


---

## Restricciones vigentes (bloqueantes de diseño)

| ID | Restricción | Doc |
|----|-------------|-----|
| R1 | No hardcode de información cambiable (patrón website CMS) | 14 §1 |
| R2 | Toda lista en Google Sheets con shape Firestore | 14 §2 §6 |
| R3 | Placeholders/copy con mantenimiento | 14 §3 |
| R4 | Imágenes URL externa · videos YouTube | 08, 09, 14 §4 |
| R5 | Manual por módulo + URLs de capturas | 14 §5 |
| R6 | Informes jsPDF y/o Looker←BigQuery por módulo | 14 §7 |
| R7 | Ticket impresora térmica ESC/POS | 14 §8 §10 |
| R8 | Lector DUI en toma turno | 14 §9 §10 |
| R9 | `colaState` + cache (lecturas mínimas) | 12 |
| R10 | Player YT con rieles/crop | 11 |

---

## Resumen de fases (actualizado)

| Fase | Nombre | Duración* |
|------|--------|-----------|
| **F0** | Cimientos CMS: Auth, RBAC, Identidad, **UI Copy**, **Listas Sheet↔FS**, sync | 4 sem |
| **F0.5** | Turnos + colaState + TV branded + kiosco/ventanilla (**sin** hardcode sede/textos) | 3–4 sem |
| **F0.6** | **Hardware:** ticket ESC/POS + lector DUI HID + manual HARDWARE | 2 sem |
| **F1** | Caso único + ATUS + histórico + **jsPDF STT** | 2–3 sem |
| **F2** | CallCenter + SLA + informes módulo | 3–4 sem |
| **F3** | Satisfacción + **BigQuery + Looker** | 2–3 sem |
| **F4** | NC/AC + canal ético + actas PDF | 2–3 sem |
| **F5** | Capacitación + documental + riesgos/auditoría | 2 sem |
| **M** | Manuales por módulo (continuo desde F0) | continuo |
| **P** | Piloto Central → 14 sedes | continuo |

\*Sujeto a compra de hardware y Manual Visual.

---

## FASE 0 — Cimientos CMS y anti-hardcode (IMPERATIVA)

### Objetivo
Nada de negocio en strings de código; operadores editan Sheets + panel Mantenimiento.

| ID | Tarea | Entregable |
|----|-------|------------|
| F0.0 | Estructura Drive SIAC (`01_CONFIG`…`08_BACKUP`) + libros CONFIG/LISTAS/LOGS/HIST | Carpetas + IDs en CONFIG |
| F0.1 | Scaffold Vite+React+TS; Firebase Hosting `siac-mtps.web.app`; Auth; Firestore named DB **`siac`** | Preview deploy |
| F0.1b | GAS: `getProp` / `syncConfigFromSheet` / `saveConfigProperty` / `logAction` (patrón SIGEP) + vincular GCP | Bridge operativo |
| F0.2 | Modelo FS `siac`: sedes, colas, users, devices, identity, uiCopy, listas, meta | Rules + types |
| F0.3 | Spreadsheet `SIAC_LISTAS_MAESTRAS` · hoja `LISTAS_MAESTRAS` (doc 15) | Libro + schema |
| F0.4 | Sync Sheet→FS `listasMaestras/*` + `listasMeta.version` (“Publicar listas”) | Pipeline |
| F0.5 | UI Mantenimiento: sedes/colas/usuarios/dispositivos + panel CONFIG | Admin |
| F0.6 | Mantenimiento **Identidad** (URLs + videoId + tokens) | CMS marca |
| F0.7 | Mantenimiento **UI Copy / Placeholders** por módulo | Grilla + `t(clave)` |
| F0.8 | Mantenimiento **plantilla Ticket** (campos, pie, QR) | Layout ESC/POS + preview |
| F0.9 | Hook `useCmsDoc` / `useList` + cache + version | Runtime |
| F0.10 | Seed JSON mínimo + “Resembrar” solo ROOT | Paridad CMS |
| F0.11 | RBAC módulos + modo mantenimiento (`SYSTEM_STATUS`) + auditoría Sheet LOGS | Guards |
| F0.12 | `identity.json` estático opcional al publicar | 0 lecturas FS identidad |
| F0.13 | Manuales usuario `01`/`02` + técnico instalación/listas | Manuales |

**Salida:** ROOT edita un placeholder y una lista en Sheet; la UI refleja sin redeploy.

---

## FASE 0.5 — Motor presencial

| ID | Tarea | Entregable |
|----|-------|------------|
| F05.1 | `turnos` + transacciones correlativo por cola | API |
| F05.2 | `colaState/{sede}_{cola}` en cada transición | Doc 12 |
| F05.3 | Kiosco con copy desde `uiCopy` + listas FS | UI |
| F05.4 | Ventanilla / colaborador | UI |
| F05.5 | `BrandedYouTubePlayer` + TV layout | Doc 11 |
| F05.6 | Device binding URL | Devices |
| F05.7 | Prueba cuota lecturas | Informe |
| F05.8 | Fin de día → archivo Sheet/Drive | Job |
| F05.9 | Manuales `STT_KIOSCO`, `STT_TV`, `STT_VENTANILLA` (URLs capturas) | Docs |

**Salida:** flujo presencial end-to-end; idle TV ≈ 0 lecturas; cero “SEDE CENTRAL” hardcode.

---

## FASE 0.6 — Hardware kiosco (térmica + DUI)

| ID | Tarea | Entregable |
|----|-------|------------|
| F06.1 | Spec compra + POC impresora ESC/POS 80 mm | Doc 14 §10 |
| F06.2 | Integración QZ Tray / bridge + plantilla ticket FS | Impresión real |
| F06.3 | Fallback pantalla + email/SMS si falla térmica | Contingencia |
| F06.4 | POC lector DUI PDF417 HID → input kiosco | Autollenado |
| F06.5 | Parse/normalización DUI + debounce anti doble-ticket | UX |
| F06.6 | Digitación manual siempre disponible | Accesibilidad |
| F06.7 | Registro dispositivos LECTOR_DUI / IMPRESORA en Mant. | Admin |
| F06.8 | Manual `HARDWARE.md` + imágenes URL instalación | Docs |
| F06.9 | UAT con DUI físicos SV antes de compra masiva | Acta |

**Salida:** kiosco piloto imprime ticket térmico y lee DUI por scanner.

---

## FASE 1 — Caso único + informes STT

| ID | Tarea |
|----|-------|
| F1.1 | Entidad `casos` |
| F1.2 | Catálogo servicios unificado (Sheet) |
| F1.3 | Timeline ciudadano / bridge ATUS |
| F1.4 | Histórico persistente |
| F1.5 | **jsPDF:** reimpresión ticket, cierre diario cola, productividad ventanilla |
| F1.6 | Manual ATUS (si aplica) |

---

## FASE 2 — CallCenter

| ID | Tarea |
|----|-------|
| F2.1 | Port/bridge CRM + RBAC |
| F2.2 | Gestiones FS + archivo |
| F2.3 | Gmail/DMS bridges |
| F2.4 | SLA |
| F2.5 | jsPDF productividad agente / ficha gestión |
| F2.6 | Manual CALLCENTER + capturas URL |

---

## FASE 3 — Satisfacción + BigQuery + Looker

| ID | Tarea |
|----|-------|
| F3.1 | UIMEL post-atención |
| F3.2 | Disparo QR/email al cierre |
| F3.3 | Dataset BQ `mtps_atencion` + tablas hecho/dimensión |
| F3.4 | Export lote diario FS/Sheets → BQ |
| F3.5 | Looker Studio: STT, CallCenter, Satisfacción (páginas por módulo) |
| F3.6 | `LIST_REPORTES` mantenimiento |

---

## FASE 4 — NC/AC + ética

| ID | Tarea |
|----|-------|
| F4.1 | NC/AC + evidencia Drive URL |
| F4.2 | Canal ético segregado |
| F4.3 | jsPDF actas NC/AC |
| F4.4 | Looker aging NC |
| F4.5 | Manuales NC_AC + CANAL_ETICO |

---

## FASE 5 — Soporte ISO

| ID | Tarea |
|----|-------|
| F5.1 | Registro capacitaciones |
| F5.2 | Índice documental |
| F5.3 | Auditoría interna liviana + PDF |

---

## FASE 8 — Catálogo de conocimiento (punto 18 capacitación CC)

**Doc:** [35-catalogo-conocimiento-callcenter.md](35-catalogo-conocimiento-callcenter.md).  
**No** es F5.1 (registro ISO de cursos). Runtime Firestore; Sheet = import; GAS = satélite.

| ID | Tarea |
|----|-------|
| F8.0 | Plan + manuales (hecho 2026-08-18) |
| F8.1 | Diccionario Firestore (hecho 2026-08-18) |
| F8.2 | Roles EDITOR_DG / REVISOR_DG + rules (hecho 2026-08-18) |
| F8.3 | CRUD identidad ficha `/conocimiento` (hecho 2026-08-18) |
| F8.4–F8.5 | Requisitos/ley/proceso + FAQ/sistemas (hecho 2026-08-18) |
| F8.6 | Oferta sede + enlace por Dirección (hecho 2026-08-18) |
| F8.7 | Workflow y completitud (hecho 2026-08-18) |
| F8.8 / F2.8 | Consulta en escritorio 130 |
| F8.9 | Import Sheet DG |
| F8.10–F8.12 | Público/interno, puente STT, UAT |

**Paralelo:** F05.15 cumplir `modoAtencion` en Ventanilla — **hecho 2026-08-18**.

---

## Hilo continuo — Manuales (M)

Desde el día 1 de cada módulo:

1. Crear/actualizar en `manuales/usuarios/` **y/o** `manuales/tecnicos/` según el tipo  
2. Subir capturas al contenedor externo  
3. Pegar URLs en el manual (no binarios en git)  
4. Revisar con usuario funcional (usuarios) o TI (técnicos)  
5. Cambiar estado a Vigente en el README de la subcarpeta  

---

## Piloto / rollout

| Hito | Acción |
|------|--------|
| P0 | Compra 1 impresora + 1 lector para lab |
| P1 | Piloto Central: 1 cola, 1 TV, 1 kiosco con hardware |
| P2 | Ajuste crop player + identidad Comunicación |
| P3 | 2–3 sedes regionales |
| P4 | Rollout 14 con checklist dispositivo (impresora+lector+TV+kiosco) |

---

## Semanas 1–10 (sugerido)

| Sem | Foco |
|-----|------|
| 1 | **F0.0** Drive+Sheets CONFIG/LOGS/LISTAS; F0.1 scaffold → `siac`; F0.1b GAS Properties↔Sheet + GCP |
| 2 | F0.2–F0.5 modelo FS, listas sync, panel Mantenimiento |
| 3 | F0.6–F0.11 identidad, copy, ticket, RBAC, logs Sheet |
| 4 | F05 kiosco/ventanilla/TV + colaState |
| 5 | F05 estabilizar + prueba cuota; **pedido hardware lab** |
| 6 | F06 térmica ESC/POS |
| 7 | F06 lector DUI + UAT documentos reales |
| 8 | F1 caso único + jsPDF STT + archivo histórico Sheet |
| 9 | Piloto Central con hardware |
| 10 | Inicio F2 o expansión sedes |

---

## Definition of Done — MVP nacional (ampliado)

1. Ningún texto de negocio hardcodeado en UI (copy/listas/identidad desde Mant./Sheets).  
2. Listas isomorfas Sheet ↔ Firestore; sync operable por ROOT.  
3. 14 sedes; colas aisladas; RBAC por módulo.  
4. TV idle ≈ 0 lecturas; player con rieles/crop.  
5. Ticket en **impresora térmica** ESC/POS 80 mm.  
6. Kiosco con **lector DUI** (HID) + digitación manual.  
7. Al menos 1 jsPDF STT + 1 tablero Looker (aunque sea piloto BQ).  
8. Manuales de módulos desplegados con URLs de imágenes.  
9. Medios solo URL / YouTube.  

---

## Próximo paso inmediato

1. **F0.0** — Crear subcarpetas y Sheets en [Drive SIAC](https://drive.google.com/drive/folders/1lvkUsYNnkHPKCOiwvwWopJODzQM3yONT) (**preferible manual / Other Models**).  
2. **F0.1 / F0.1b** — Scaffold React → `siac-mtps.web.app` + GAS Properties↔CONFIG (**Other Models**; Composer solo revisión corta).  
3. Hardware lab en paralelo.  
4. Cuota Cursor: seguir [doc 20](20-uso-cuota-cursor-siac.md) — no re-analizar; ejecutar F0.x acotado.

Detalle infra: [18-infraestructura-siac.md](18-infraestructura-siac.md).
