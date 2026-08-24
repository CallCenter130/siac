# 35 — Catálogo de conocimiento del Call Center (punto 18)

**Fecha:** 2026-08-18  
**Producto:** SIAC (`TomaTurno`)  
**Estado:** F8.1–F8.7 en código (`/conocimiento` workflow + completitud); F8.8+ pendiente  
**Origen:** *Plan para el desarrollo de la capacitación del personal del Call Center* (2026-08-17) §18–§26  
**Roadmap:** fase **F8** en `src/modules/mantenimiento/roadmap.ts`

---

## 1. Qué pide el plan de capacitación

El programa de Coatepeque no termina en tres sábados. El §25 exige cinco productos; el quinto es digital:

> La información validada podrá posteriormente incorporarse al sistema de Call Center para que el agente pueda realizar consultas durante la atención.

El §18 es el contrato de datos que cada Dirección General debe entregar **antes** de las jornadas 2 y 3:

| # | Documento | Contenido |
|---|-----------|-----------|
| 1 | Catálogo de servicios | Listado completo dirigido al ciudadano |
| 2 | Fichas técnicas | Una ficha por servicio (§9 A–G) |
| 3 | Base legal | Instrumento → artículo → disposición → relación con el servicio |
| 4 | Preguntas frecuentes | Las que habitualmente recibe la Dirección |
| 5 | Casos de escalamiento | Qué se remite a personal especializado |
| 6 | Sistemas | Plataformas por servicio; qué puede / no puede el Call Center |
| 7 | Contactos institucionales | Áreas, unidades y responsables para escalamiento |

La ficha técnica (§9) añade: identificación, requisitos (incl. subsanables), proceso (quién recibe/revisa/procesa/autoriza/emite), tiempos (**estimado ≠ plazo legal ≠ atención al ciudadano**), documentos emitidos, casos especiales (qué no puede el 130, qué no se da por teléfono).

El §19 pide una **matriz maestra** (completitud por Dirección). El §26 pide ciclo permanente: si cambia un requisito, se actualiza la base y se comunica a los agentes.

---

## 2. Dictamen: qué sí y qué no

### Sí — en SIAC, como módulo de conocimiento

| Pedido | Por qué sí |
|--------|------------|
| Una ficha institucional por servicio | Es la fuente de verdad que el 130 no tiene hoy |
| Dueña = Dirección General | Evita que operaciones invente nombres |
| Usuarios por Dirección / depto / jefatura / oficina | Ya hay org + ficha personal; se extiende alcance |
| Sedes que brindan el servicio + contactos | Oferta local + enlace; el agente deriva bien |
| 130 y correos ven la ficha completa | Es el uso crítico en llamada y buzón |
| Kiosco solo el nombre | El ciudadano no lee ley ni enlaces |
| Central = casa del servicio (default) | Org responsable y enlace de la ficha |
| Regional = encargado elige oferta + enlace **por Dirección** | Sostenible (no un contacto por trámite × 13 sedes) |
| Cola directo / integral / mixto | Staffing de la fila; lo decide Dirección (Central) o encargado (regional) |
| Matriz de completitud (§19) | Dashboard de calidad de fichas |
| FAQ dual, restricciones, sistemas can/cannot | Evita promesas que el perfil no permite |
| Marca público / interno | El portal o redes, si algún día se encienden, no filtran al funcionario |
| Sheets **como plantilla de carga** de las DG | Ellas ya trabajan en Excel; importar ≠ base de datos |
| Drive para PDFs legales | Ya hay contenedor SIAC |
| GAS para notificar, importar, PDF de ficha | Satélite, igual que buzones y FinDeDia |
| Frontend en GitHub (`CallCenter130/siac`) | Ya es el SPA; no un segundo repo |

### No — y por qué

| Pedido del texto / prompt original | Por qué no |
|------------------------------------|------------|
| Backend **exclusivo** Google Apps Script | SIAC ya opera con React + Firestore rules. GAS exclusivo = 6 min, JSONP, locks, misma deuda del CRM |
| Base de datos = **tablas Excel / Sheets** | 28 hojas concurrentes + auditoría de diffs agotan cuota y no aíslan por Dirección. Sheets = import/export y archivo |
| Compilar el frontend “dentro de GAS” | Hosting `siac-mtps.web.app` + CI ya existen (docs 10, 19, 21) |
| Sistema **aparte** (otra URL, otros usuarios) | El agente saldría del escritorio en la llamada. El §65 del prompt maestro quería crecer a STT/ATUS/tickets: eso **es** SIAC |
| Inflar `servicios/{id}` STT con ley/FAQ | El kiosco leería documentos enormes; se rompe colaState. **Misma identidad, proyección distinta** |
| Crear colas en 14 sedes al publicar la ficha | Usted lo condicionó a personal. Default Central ≠ kiosco encendido |
| Que `ADMIN_SEDE` edite la ficha nacional | El encargado regional activa oferta local; el contenido es de la DG |
| Sustituir `CC_TIPOS_SERVICIO` por el catálogo | ASESORIA / CONMUTADOR es **tipo de contacto**, no un trámite de una DG |
| Google Chat, IA, portal ciudadano en el MVP | §44/§65 del prompt maestro; no bloquean al 130 |
| Evaluación / exámenes de la capacitación Coatepeque | Es el programa presencial (§21), no el módulo de fichas. ISO F5.1 es otro registro |

---

## 3. Modelo acordado (identidad única, activaciones)

```text
Dirección General dueña
        │
        ▼
 Ficha institucional (servicioId)          ← docs 1–6 del §18
   · requisitos, ley, proceso, tiempos
   · FAQ, restricciones, sistemas
   · unidad + enlace en SEDE CENTRAL
        │
        ├── Call Center / correos  → ficha COMPLETA (publicado/vigente)
        ├── Toma de turno          → solo NOMBRE si hay cola + personal
        └── Web / redes (futuro)   → solo campos marcados PÚBLICO
        │
        ▼
 Activación por sede
   Central : depto/jefatura/oficina + enlace de ficha
             + subset kiosco (hay ventanilla)
             + modo cola: directo | integral | mixto
   Regional: encargado elige servicios por Dirección
             + un enlace de escalamiento por Dirección
             + kiosco/cola solo con personal
             + mismo modo de cola
```

**No mezclar:**

1. Identidad del servicio (ficha) con cola física, tipo de llamada o calculadora.  
2. “Se brinda en esta sede” con “sale en el kiosco”.  
3. Personal **directo** vs agente **integral** (modo de la cola) con “varios trámites en una fila”.

**Sí unificar:** el mismo `servicioId` en kiosco, ventanilla, gestión 130 y bitácora. `LIST_TRAM` deja de ser un inventario paralelo (hoy F1.2 solo lo puentea con `tramiteCod`).

**Quién crea qué**

| Dato | Dueño | Dónde se da de alta |
|------|-------|---------------------|
| Sede | Organización | Mantenimiento → Organización / Sedes |
| Dirección General | Organización | LIST_DIREC + `+ Unidad` en la sede |
| Departamento, jefatura, oficina, servicio | Organización | `+ Unidad` o botones del árbol; se pueden saltar niveles |
| Ficha §18 | Catálogo (DG) | `/conocimiento`: elige sede, Dirección y un servicio ya creado; la jerarquía se muestra |

---

## 4. Puntos de mejora en SIAC (tomar en cuenta ya)

Estos ítems existen o se rozan en código; F8 debe respetarlos o completarlos. No son el catálogo, pero sin ellos la ficha no se usa bien.

| ID | Mejora | Estado hoy | Acción en F8 / F05 |
|----|--------|------------|--------------------|
| M1 | Cruzar `colas.modoAtencion` con alcance del agente | **Hecho F05.15** (2026-08-18) | Integral de sede no llama colas `VENTANILLA` |
| M2 | Rol dueña de Dirección ≠ `ADMIN_SEDE` | ADMIN_SEDE escribe catálogo nacional | Roles `EDITOR_DG` / `REVISOR_DG` (alcance `unidadIds`) |
| M3 | Tipo org **Oficina** | DIRECCION / DEPARTAMENTO / JEFATURA / OFICINA | Alta en Organización; la ficha solo la muestra |
| M4 | Oferta de sede sin cola | Solo `sedeServicios` (implica cola) | **Hecho F8.6** `ofertaSede` distinta de kiosco |
| M5 | Enlace regional por Dirección | Contactos en `orgUnidades` (unidad, no sede×DG) | **Hecho F8.6** `enlaceSedeDir/{sedeId}_{direccionId}` |
| M6 | `LIST_TRAM` paralelo | F1.2 puente `tramiteCod` | Ficha padre; LIST_TRAM se genera o se deja de editar a mano |
| M7 | Tipo de contacto 130 | `CC_TIPOS_SERVICIO` hardcode | Se queda; prefiltra el catálogo, no lo reemplaza |
| M8 | Calculadora vs ficha | `/normativa` tasas en código | Vincular fichas (aguinaldo, vacaciones) al módulo; no fusionar |
| M9 | Taxonomía Inspección §11 | Captura INSPECCION ya existe | En ficha DGIT: Consulta / Queja / Denuncia / Solicitud / Seguimiento |
| M10 | Tiempos §9.E | No modelados | Campos separados: atención, estimado, plazo legal, administrativo, condiciones |
| M11 | Alertas de vigencia | Módulo ALERTAS operativo | Reusar para “ficha próxima a revisión”, no un segundo campana |
| M12 | Completitud §19 | Supervisión = operación del día | **Hecho F8.7** pestaña Completitud en `/conocimiento` |
| M13 | Cuota / caché | Docs 12, 31; buzones Gmail con cooldown | Agente lee `kbPublicado/{id}` (proyección), no 12 subcolecciones por tecla |
| M14 | Auditoría de contenido | `auditLog` admin, sin diff de ficha | Versión + quién aprobó (obligatorio §26 / trazabilidad) |
| M15 | Buzones / correo | Ficha igual que voz | `CORREO_CC` consulta el mismo catálogo publicado |
| M16 | Campus Central | Doc 23 §9 zona edificio/nivel | Kiosco de zona = servicios de esa Dirección con cola |

---

## 5. Prompt de desarrollo (para cuando se autorice código)

Usar este texto con el agente. **No** el prompt maestro GAS+Sheets.

```text
Contexto: SIAC (repo TomaTurno, Hosting siac-mtps.web.app, Firestore siac).
NO crear un sistema aparte. NO usar Google Sheets como base de datos runtime.
NO backend exclusivo Apps Script. NO inflar servicios/{id} STT con ley/FAQ.

Objetivo: módulo CONOCIMIENTO (F8, docs/35) — fuente de verdad de servicios MTPS
para Call Center y correos, con activación opcional en toma de turno.

Identidad: un servicioId. Call Center/correos = ficha completa publicada.
Kiosco = solo nombre si sedeServicios + personal. Web futura = campos PÚBLICO.

Dueña: Dirección General (EDITOR_DG/REVISOR_DG por unidadIds). Encargado de sede:
oferta local + enlace por Dirección + modo de cola. Default: casa en SS-CENTRAL
(unidad + enlace). Publicar ficha NO crea colas en 14 sedes.

Ficha (§9 y §18): identificación, requisitos (obligatorio/opcional/subsanable),
base legal (instrumento-artículo-disposición + Drive), proceso en pasos,
tiempos (estimado ≠ plazo legal ≠ atención), documentos requeridos y emitidos,
canales, sistemas (qué PUEDE / NO PUEDE el CC), FAQ interna vs ciudadana,
casos especiales, restricciones telefónicas, escalamiento, contactos.
PENDIENTE DE VALIDACIÓN INSTITUCIONAL si falta dato. No inventar normativa.

Estados: BORRADOR → EN REVISIÓN → OBSERVADO → APROBADO → PUBLICADO/VIGENTE → OBSOLETO.
Agente solo ve VIGENTE. Versionar cambios relevantes. Completitud tipo matriz §19
antes de publicar.

Datos: Firestore (ficha + subcolecciones o docs hijos). Proyección kbPublicado
para el agente (1 lectura). Rules por Dirección. Drive = PDFs. Sheet = plantilla
de importación de las DG (validar, no volcar a ciegas). GAS = notify + import + PDF ficha.

Integrar: orgUnidades, sedes, sedeServicios, alcance agente, modoAtencion (F05.15),
escritorio Call Center, CORREO_CC, alertas de revisión, calculadora vía vínculo.
CC_TIPOS_SERVICIO sigue siendo tipo de contacto.

Manuales: docs/35 + usuarios/16 + tecnicos/10. Actualizar roadmap F8 al cerrar tareas.
UI: marca MTPS, kiosco tonto, agente en una pantalla (búsqueda → ficha en segundos).
```

---

## 6. Plan de implementación F8

| ID | Entregable | Depende | Estado |
|----|------------|---------|--------|
| F8.0 | Este documento + manuales + roles en papel | — | Hecho |
| F8.1 | Diccionario Firestore (ficha, hijos, ofertaSede, enlaceSedeDir, kbPublicado) | F8.0 | Hecho 2026-08-18 |
| F8.2 | Roles EDITOR_DG / REVISOR_DG + rules por `unidadIds` | F8.1, doc 06 | Hecho 2026-08-18 |
| F8.3 | CRUD ficha (identificación + dueña + Central org/enlace) | F8.2 | Hecho 2026-08-18 |
| F8.4 | Requisitos, ley, proceso, tiempos, documentos + alta de área desde ficha | F8.3 | Hecho 2026-08-18 |
| F8.5 | FAQ, sistemas can/cannot, escalamiento (restricciones → F8.10) | F8.4 | Hecho 2026-08-18 |
| F8.6 | Oferta regional + enlace por Dirección; kiosco sigue en sedeServicios | F8.3, M4, M5 | Hecho 2026-08-18: `ofertaSede` desde Org (alta) y pestaña **Oferta / enlace** (encargado). `enlaceSedeDir` un contacto por Dirección × sede. Kiosco = Colas + Disposición |
| F8.7 | Workflow + versiones + completitud §19 | F8.5 | Hecho 2026-08-18: BORRADOR → EN REVISIÓN → OBSERVADO/APROBADO → VIGENTE (`kbPublicado` + `kbVersiones`). Matriz en pestaña Completitud |
| F8.8 | Consulta en escritorio 130 y buzones (solo vigente) | F8.7 |
| F8.9 | Import Sheet de las 4 DG + Drive legal + notify GAS | F8.7 |
| F8.10 | Marca público/interno (sin portal) | F8.5 |
| F8.11 | Puente `servicioId` ↔ STT ↔ LIST_TRAM | F8.3, F1.2 |
| F8.12 | Manuales con capturas UAT + ficha piloto (p. ej. aguinaldo) | F8.8 |

**En paralelo, no F8:** F05.15 (cumplir modo directo/integral/mixto en Ventanilla).

**Fuera de F8:** portal web, Chat, IA, evaluaciones Coatepeque, jornada 4 sistemas.

Criterio de salida F8: un agente, en la llamada, busca un servicio publicado por una DG y ve requisitos, ley, proceso, tiempo, documento, sistema, contacto/escalamiento **oficiales**; el kiosco de esa sede, si hay cola, muestra el **mismo nombre**.

---

## 7. Documentación del módulo (regla SIAC)

| Tipo | Ruta |
|------|------|
| Análisis / plan | este archivo (`docs/35`) |
| Manual usuario | [`manuales/usuarios/16-CATALOGO-CONOCIMIENTO.md`](manuales/usuarios/16-CATALOGO-CONOCIMIENTO.md) |
| Manual técnico | [`manuales/tecnicos/10-CATALOGO-CONOCIMIENTO.md`](manuales/tecnicos/10-CATALOGO-CONOCIMIENTO.md) |
| RBAC | [`06-rbac-acceso-modulos.md`](06-rbac-acceso-modulos.md) §2 (módulo reservado) |
| Roadmap UI | `src/modules/mantenimiento/roadmap.ts` fase F8 |
| Roadmap doc | [`07-roadmap-fases.md`](07-roadmap-fases.md) |

Al implementar, actualizar estos archivos **en el mismo cambio** que el código (regla R5, doc 14).

---

## 8. Relacionado

- Capacitación: PDF 2026-08-17 §9, §14, §18–§26  
- Arquitectura SIAC: [19](19-decision-desarrollo-desde-cero.md), [10](10-viabilidad-react-firebase-cero-costo.md), [23](23-modelo-sedes-colas-servicios.md)  
- Call Center nativo: [32](32-callcenter-escritorio-nativo.md) · manual usuario 08  
- Normativa (calculadora): manual usuario 15  
- F1.2 puente operativo: `tramiteCod` / `ServiciosSync.js` (no es la ficha §18)
