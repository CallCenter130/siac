# 07 — Roadmap de fases

Orden recomendado de implementación en `TomaTurno`, alineado a ISO 9001/37001, prototipos existentes y despliegue nacional.

**Estado operativo (detalle fino):** tab Roadmap en Mantenimiento (`src/modules/mantenimiento/roadmap.ts`) + [`TRACKING-F0.md`](TRACKING-F0.md).  
**Último go-live piloto:** [34-go-live-piloto-2026-08-07.md](34-go-live-piloto-2026-08-07.md) — CallCenter nativo + DMS receptor + Firestore/GAS en prod.

---

## Principio rector

> **Mantenimiento + RBAC primero.** Sin multi-sede y sin restricción por módulo no se abre el país.

---

## Fase 0 — Mantenimiento + Identidad (IMPERATIVA)

**Entregables**

- Sedes, colas, usuarios, dispositivos (Firestore)
- UI Mantenimiento (React)
- RBAC por módulo + guardas
- `ID_SEDE` / `ID_COLA` en turnos y gestiones
- Modo mantenimiento del sistema
- Auditoría de cambios admin
- **Módulo Identidad:** nombre/acrónimo, URLs logos/iconos, tokens color/tipografía, `videoId` TV, versionado (manual visual PDF aún pendiente)

**Criterio de salida:** 14 sedes configurables; aislamiento de colas verificado; identidad publicable por URL sin redeploy de binarios.

**Docs:** [04-modulo-mantenimiento.md](04-modulo-mantenimiento.md) · [06-rbac-acceso-modulos.md](06-rbac-acceso-modulos.md) · [08-modulo-identidad-institucional.md](08-modulo-identidad-institucional.md) · [10-viabilidad-react-firebase-cero-costo.md](10-viabilidad-react-firebase-cero-costo.md)

---

## Fase 1 — Unificación operativa + Caso único

**Entregables**

- Entidad `CASO` que une STT ↔ ATUS ↔ CallCenter
- Catálogo de servicios unificado (fin de duplicidad URMCC/Listas/CRM)
- Flujos presencial y remoto escriben al mismo expediente ciudadano
- Persistencia de histórico de turnos (dejar de “borrar sin archivo”)

**Criterio de salida:** un ciudadano tiene timeline único por caso/canal.

**Docs:** [02-inventario-prototipos.md](02-inventario-prototipos.md) · [05-arquitectura-serverless-google.md](05-arquitectura-serverless-google.md)

---

## Fase 2 — Medición y dashboards

**Entregables**

- KPIs: espera, abandono, resolución 1er contacto, volumen por sede/canal
- Looker Studio nacional y por sede
- Alertas SLA consolidadas (extender `SeguimientoService`)

**Criterio de salida:** gerencia ve tablero sin exportar Excel manual.

---

## Fase 3 — Satisfacción ciudadana

**Entregables**

- Instrumento UIMEL “satisfacción post-atención”
- Disparo al cerrar caso (QR en ticket, SMS/email con link)
- Resultados ligados a `ID_CASO` / sede / canal

**Criterio de salida:** % respuesta y score por sede visibles.

**Módulo ISO:** A2

---

## Fase 4 — No conformidades y acciones correctivas

**Entregables**

- Estados NC, causa, contención, responsable, plazo
- Escalamiento formal desde CallCenter/STT hacia NC
- Verificación de eficacia (cierre AC)
- Evidencias en Drive indexadas

**Criterio de salida:** caso no resuelto en N1 genera NC rastreable.

**Módulos ISO:** A3 · E2

---

## Fase 5 — Canal ético (ISO 37001 MVP)

**Entregables**

- Buzón confidencial (anonimato opcional)
- Rol `ETICA` segregado
- Bitácora de recepción/tratamiento (metadatos mínimos)

**Criterio de salida:** denuncia ética no aparece en bandeja de agentes 130 ordinarios.

**Módulo ISO:** B1  
**Diferido explícito:** B2 Debida diligencia · B3 Regalos/hospitalidad

---

## Fase 6 — Competencia y documental

**Entregables**

- Registro de capacitaciones (calidad, antisoborno, uso del sistema)
- Vigencia / vencido por usuario
- Índice documental en Drive (procedimientos, instructivos, evidencias)

**Criterio de salida:** usuario operativo con formación vencida puede alertarse en login.

**Módulos ISO:** D1 · D2

---

## Fase 7 — Riesgos y auditorías internas

**Entregables**

- Matriz de riesgos operativa + integridad (liviana)
- Plan de auditorías internas, checklist, hallazgos → enlace a NC/AC

**Criterio de salida:** ciclo planificar–verificar–mejorar documentado.

**Módulos ISO:** C1 · E1

---

## Fase 8 — Catálogo de conocimiento del Call Center (SIAC)

**No es** F6 (registro ISO de capacitaciones). Es la base digital del §18–§25 del *Plan de capacitación del Call Center* (2026-08-17).

**Entregables**

- Ficha institucional por Dirección dueña (requisitos, ley, proceso, tiempos, FAQ, sistemas, contactos)
- Consulta en escritorio 130 y correos (solo vigente)
- Kiosco: mismo `servicioId`, solo el nombre, si hay cola/personal
- Oferta regional + enlace por Dirección; modo de cola directo/integral/mixto (F05.15)
- Import desde plantilla Sheet de las DG; runtime en Firestore

**Criterio de salida:** el agente identifica servicio → requisitos → ley → proceso → tiempo → documento → sistema → escalamiento **oficiales** en la llamada.

**Docs:** [35-catalogo-conocimiento-callcenter.md](35-catalogo-conocimiento-callcenter.md) · manuales usuario 16 y técnico 10  
**Roadmap UI:** fase `F8` en `src/modules/mantenimiento/roadmap.ts`  
**Código (2026-08-18):** F8.1–F8.7 — fichas, oferta regional, workflow BORRADOR→VIGENTE y matriz §19. F8.8+ pendiente (consulta 130).

**Fuera:** sistema GAS+Excel aparte; portal/IA/Chat; evaluaciones de Coatepeque.

---

## Vista rápida

```text
F0 Mantenimiento + RBAC + Identidad (URLs + YouTube)
F1 Caso único + unificación (React/Firestore)
F2 KPIs / Looker (+ BigQuery lote)
F3 Satisfacción (UIMEL)
F4 NC / AC
F5 Canal ético
F6 Capacitación ISO + documental
F7 Riesgos + auditorías
F8 Catálogo de conocimiento CC (ficha DG → 130/kiosco)
```

---

## Dependencias críticas

| Dependencia | Impacto si falta |
|-------------|------------------|
| Dominio Google / cuentas sede | No hay auth institucional |
| DMS + bridge | CallCenter sin ANI real — **F2.3a en prod** (extensión por PC + `agente.php`; doc 33/34) |
| Sheet ATUS maestro | Identidad fragmentada |
| Permisos Drive controlados | Evidencias NC/ética inseguras |
| Decisión de correlativos por cola | Choques multi-sede |

---

## Qué no hacer en paralelo (anti-patrones)

1. Abrir 14 sedes sin Mantenimiento.
2. Reescribir CallCenter/STT desde cero en lugar de unificar.
3. Implementar WhatsApp API antes de caso único y RBAC.
4. Mezclar canal ético con buzón de quejas laborales.
5. Confiar en ocultar menús sin guardas en servidor.
