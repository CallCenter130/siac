# 04 — Módulo de Mantenimiento (IMPERATIVO)

**Estado:** Debe construirse como **Fase 0** del desarrollo en `TomaTurno`.  
**Base de análisis previa:** `STT/PLAN_MANTENIMIENTO_SGAU.md` (análisis sin implementación).  
**Motivo:** Hoy STT opera como una sola sede y una sola cola global. El despliegue nacional exige Central + 13 sedes regionales.

---

## 1. Problema actual

- Un spreadsheet de cola activa con hoja `TURNOS` sin filtro por sede/cola.
- Kiosco, ventanilla, TV y colaborador leen/escriben **sin partición**.
- `tbl_AsignacionColas` existe pero está vacía y no se usa.
- Textos “SEDE CENTRAL” / `OFI_CENTRAL` hardcodeados.
- No existe `?page=mantenimiento` ni APIs `api_admin_*` con RBAC.

Sin Mantenimiento: **no hay despliegue nacional viable**.

---

## 2. Requisitos del módulo

| # | Requisito | Interpretación técnica |
|---|-----------|------------------------|
| R1 | Ambiente de Mantenimiento | UI admin + APIs con control de acceso |
| R2 | Asignación de usuarios | Alta/baja/edición ligados a sede, cola y módulos |
| R3 | Identificar sede | Catálogo `tbl_Sedes` (Central + 13) |
| R4 | Geolocalización (si posible) | Coordenadas + radio; sugerencia, override manual |
| R5 | Creación de colas | CRUD `tbl_Colas` por sede |
| R6 | TV según ubicación | Dispositivo TV ↔ `ID_COLA` (`?page=tv&cola=…`) |
| R7 | Sede central multi-área | Varias colas bajo misma sede (dirección/zona) |
| R8 | Sedes regionales | Una o pocas colas; usuarios ↔ cola |
| R9 | Catálogos maestros | Servicios, canales, tipos NC, listas |
| R10 | Modo mantenimiento sistema | Flag global (patrón CallCenter `SYSTEM_STATUS`) |
| R11 | Auditoría admin | Quién cambió sedes/colas/permisos |

---

## 3. Arquitectura recomendada (Fase 1)

### Opción A — Multi-tenant lógico (recomendada)

Mantener spreadsheet(s) actuales y particionar por columnas `ID_SEDE` / `ID_COLA`.

| Pros | Contras |
|------|---------|
| Menor cambio operativo | `TURNOS` crece; scans más lentos |
| Un solo fin de día con filtros | Contención de `LockService` |
| Reutiliza deployment | Disciplina de filtrado en **todas** las APIs |

### Opción B — Spreadsheet de cola por sede (escala)

Mapa `ID_SEDE → spreadsheetId`. Usar solo si el volumen lo exige.

### Opción C — Backend externo de pago

**Descartada** por política cero costo / serverless Google.

---

## 4. Modelo de tablas (mínimo)

### `tbl_Sedes`

| Campo | Descripción |
|-------|-------------|
| ID_SEDE | Código único (ej. `CENTRAL`, `SAN_MIGUEL`, …) |
| NOMBRE | Nombre oficial |
| TIPO | CENTRAL / REGIONAL |
| LAT, LNG, RADIO_M | Geo opcional |
| ACTIVO | S/N |
| DIRECCION | Texto |

### `tbl_Colas`

| Campo | Descripción |
|-------|-------------|
| ID_COLA | Único |
| ID_SEDE | FK sede |
| NOMBRE | Ej. “Planta Baja – Trámites” |
| TIPO | ATENCION / TV / KIOSCO |
| PREFIJO_TURNO | Prefijo correlativo |
| ACTIVO | S/N |
| ZONA_AREA | Dirección/área (Central multi-cola) |

### `tbl_Usuarios_Sistema`

| Campo | Descripción |
|-------|-------------|
| EMAIL | Cuenta Google dominio |
| NOMBRE | |
| ROL | Ver doc RBAC |
| ID_SEDE | Sede primaria |
| COLAS_ASIGNADAS | Lista IDs |
| MODULOS | Lista módulos habilitados |
| ACTIVO | S/N |

### `tbl_Dispositivos`

| Campo | Descripción |
|-------|-------------|
| ID_DEVICE | Token/UUID |
| TIPO | KIOSCO / TV / VENTANILLA |
| ID_SEDE / ID_COLA | Vínculo |
| LABEL | Etiqueta humana |
| ULTIMO_PING | Auditoría |

### `tbl_AsignacionColas`

Relación explícita usuario ↔ cola ↔ ventanilla (activar la hoja ya prevista en STT).

### Extensiones a `TURNOS`

Agregar: `ID_SEDE`, `ID_COLA`, `ID_CASO` (cuando exista caso único), `ID_DEVICE`.

---

## 5. Pantallas / rutas sugeridas

| Ruta | Contenido |
|------|-----------|
| `?page=mantenimiento` | Shell admin (solo ROOT / ADMIN_SEDE) |
| Tabs | Sedes · Colas · Usuarios · Dispositivos · Catálogos · Sistema · Auditoría |

Patrón de menú por módulo: reutilizar enfoque de `CallCenter/ColaboradorService.gs`.

---

## 6. Geolocalización — política

- Útil como **ayuda** para sugerir sede/cola al abrir kiosco/TV.
- **Riesgosa** como única fuente de verdad en intranet gubernamental.
- Siempre permitir override manual y vínculo explícito por `ID_DEVICE` / querystring.

---

## 7. Despliegue nacional (14 puntos)

| Tipo | Cantidad | Notas |
|------|----------|-------|
| Sede Central | 1 | Múltiples colas/TV/kioscos por dirección o piso |
| Sedes regionales | 13 | Típicamente 1–2 colas por sede |
| CallCenter | Centralizado | Agentes con sede/área asignada en gestiones |
| ATUS | Centralizado | Maestra nacional de ciudadanos |
| Catálogo servicios | Central + filtro por sede/app | Unificar URMCC / Listas / CRM |

---

## 8. Criterios de aceptación (Fase 0)

1. ROOT puede crear 14 sedes y al menos una cola por sede.
2. Un agente de sede A **no ve** turnos de sede B.
3. TV de cola X solo muestra turnos de cola X.
4. Usuario sin módulo Mantenimiento recibe acceso denegado.
5. Cambios admin quedan en log de auditoría.
6. Flag de mantenimiento del sistema bloquea operadores (ROOT bypass).
7. Fin de día limpia/archiva **por sede/cola**, no “todo el país” a ciegas.

---

## 9. Orden de implementación interno del módulo

1. Tablas + migrar columnas `ID_SEDE` / `ID_COLA` en turnos.
2. APIs admin con guardas RBAC.
3. UI Mantenimiento (CRUD sedes/colas/usuarios).
4. Filtrar todas las APIs operativas de STT por sede/cola.
5. Dispositivos + URLs parametrizadas.
6. Catálogos y modo sistema.
7. Auditoría admin + geo opcional.
