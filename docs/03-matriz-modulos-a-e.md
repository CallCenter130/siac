# 03 — Matriz de módulos A–E

Evaluación de qué está cubierto por prototipos existentes y qué debe agregarse al sistema en `TomaTurno`.

**Leyenda de decisión**

| Etiqueta | Significado |
|----------|-------------|
| YA CONSIDERADO | Existe en prototipos; unificar/adaptar |
| PARCIAL | Existe base; falta cerrar el ciclo ISO |
| NECESARIO AGREGAR | Debe entrar en el diseño del sistema |
| IMPORTANTE AGREGAR | Alto valor ISO/operativo; planificar pronto |
| DIFERIR | Fuera del camino crítico de atención (fase posterior) |

---

## A. Módulo de Atención y Satisfacción Ciudadana (Operación ISO 9001)

| Submódulo | Decisión | Justificación | Prototipo base |
|-----------|----------|---------------|----------------|
| Gestión de Consultas y Trámites | **YA CONSIDERADO** — unificar | Canalización ya existe; falta ID de caso único y catálogo unificado | STT + ATUS + CallCenter |
| Monitoreo de Satisfacción | **IMPORTANTE AGREGAR** | Motor existe; no está cableado al cierre de atención | UIMEL + enlace post-caso |
| Gestión de Salidas No Conformes | **NECESARIO AGREGAR** | Escalamiento actual ≠ control de NC con contención y cierre | Nuevo (ligado a caso) |

**Prioridad A:** Alta — núcleo operativo diario.

---

## B. Módulo de Integridad y Ética (Operación ISO 37001)

| Submódulo | Decisión | Justificación | Prototipo base |
|-----------|----------|---------------|----------------|
| Canal de Denuncias (inquietudes) | **NECESARIO AGREGAR** (MVP) | Quejas laborales ≠ canal confidencial antisoborno | Nuevo buzón segregado |
| Debida Diligencia | **DIFERIR** | Pertenece a RRHH/Compras; no bloquea atención | — |
| Registro de Regalos y Hospitalidad | **DIFERIR** | Control documental 37001; no crítico para abrir canales | — |

**Prioridad B:** Media — Canal Ético mínimo sí; resto fase 2+.

---

## C. Módulo de Riesgos y Planificación (Contexto y Riesgos)

| Submódulo | Decisión | Justificación | Prototipo base |
|-----------|----------|---------------|----------------|
| Matriz de Riesgos Integrada | **IMPORTANTE AGREGAR** (liviana) | Riesgos operativos (SLA, abandono) + integridad en atención | Hoja en Mantenimiento |
| Gestión de Partes Interesadas | **PARCIAL** | Ciudadano existe; falta catálogo sedes/direcciones/reguladores | Listas CallCenter + Sedes |

**Prioridad C:** Media-baja en MVP; matriz operativa sí aporta.

---

## D. Módulo de Talento Humano y Soporte (Apoyo)

| Submódulo | Decisión | Justificación | Prototipo base |
|-----------|----------|---------------|----------------|
| Competencia y Capacitación | **IMPORTANTE AGREGAR** | Registro de formación calidad/antisoborno/uso sistema | Nuevo + referencia UIMEL training |
| Gestión Documental | **PARCIAL — reforzar** | Logs en Sheets; falta Drive controlado con metadatos/retención | Drive + Sheet índice |

**Prioridad D:** Media — evidencia para certificación.

---

## E. Módulo de Auditoría y Mejora (Evaluación y Mejora)

| Submódulo | Decisión | Justificación | Prototipo base |
|-----------|----------|---------------|----------------|
| Auditorías Internas | **AGREGAR** (fase 2) | Plan, checklist, hallazgos | Formulario + hoja |
| Acciones Correctivas | **NECESARIO AGREGAR** | Ligado a salidas no conformes / escalamiento | Nuevo (mismo flujo que A3) |

**Prioridad E:** Alta para NC/AC; auditorías formales en fase 2.

---

## M. Módulo de Mantenimiento (transversal — IMPERATIVO)

| Submódulo | Decisión | Justificación |
|-----------|----------|---------------|
| Sedes / colas / dispositivos / usuarios / catálogos / RBAC | **NECESARIO AGREGAR — PRIMERO** | Sin esto no hay despliegue nacional (Central + 13) |

Detalle completo: [04-modulo-mantenimiento.md](04-modulo-mantenimiento.md).

---

## Resumen ejecutivo de decisiones

| Código | Nombre | Acción |
|--------|--------|--------|
| A1 | Consultas/Trámites | Unificar + caso único |
| A2 | Satisfacción | Integrar post-atención |
| A3 | No conformes | Agregar |
| B1 | Canal ético | Agregar MVP |
| B2 | Debida diligencia | Diferir |
| B3 | Regalos/hospitalidad | Diferir |
| C1 | Matriz riesgos | Agregar liviano |
| C2 | Partes interesadas | Catalogar en Mantenimiento |
| D1 | Capacitación | Agregar registro |
| D2 | Gestión documental | Reforzar |
| E1 | Auditorías | Fase 2 |
| E2 | Acciones correctivas | Agregar con A3 |
| **M** | **Mantenimiento** | **Construir primero** |
| **K** | **Catálogo de conocimiento CC** | **F8** — fichas DG; no sistema aparte |

---

## Cobertura vs. requerimientos del análisis inicial

| Requerimiento ISO del brief | Cobertura |
|-----------------------------|-----------|
| Identificación y trazabilidad ciudadana | Cubierto (ATUS/STT) |
| Revisión de requisitos antes de turno | Parcial (catálogo STT) |
| Infraestructura toma-turno | Cubierto (STT) |
| Comunicación consultas/quejas | Parcial (CallCenter) |
| Tracking / medición | Parcial |
| Escalamiento como NC/AC | Débil → agregar |
| Roles y autoridades | Parcial → unificar RBAC |
| Controles no financieros 37001 | No → canal ético |
| Competencia / conciencia | No → registro capacitación |
| Información documentada seguimiento | Parcial → reforzar |
| Multi-sede nacional | No → Mantenimiento |
