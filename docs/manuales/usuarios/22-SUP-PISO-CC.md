# Kit del supervisor CC 130 · piso (tropicalizado MTPS / El Salvador)

**Código referencia:** SUP-CHK-001 · SUP-HUD-005 · OPS-INT-007 · SUP-IND-006  
**Tipo:** Usuario  
**Módulo:** Supervisión Call Center  
**Audiencia:** SUPERVISOR_CC, JEFE_CC  
**Versión:** 1.0  
**Estado:** Vigente  
**Última actualización:** 2026-09-21  

---

## 1. Qué se tropicalizó

| Kit genérico | SIAC / MTPS 130 |
|--------------|-----------------|
| Dashboard tiempo real | Tablero + Agente activo + snapshots cmstat (Bridge) |
| Listen / Whisper / Barge | **Planta DMS / Supervisor V3** (abrir pestaña; no en SIAC) |
| WFM / gestor pausas | Planta + programación interna; SIAC no es WFM |
| QA | Supervisión → Monitoreo |
| Coaching bitácora | Supervisión → Coaching (formal/informal) |
| Checklist turno / huddle / flash | Supervisión → **Piso** |
| Incidentes | Supervisión → **Incidentes** |
| PIP agente | Supervisión → **PIP** (RH-PIP-008) |
| Eval. supervisor | Supervisión → **Eval. supervisor** (SUP-EVA-002; JEFE_CC) |
| NOM-035 (México) | **No aplica.** SV: Código de Trabajo + prevención de riesgos laborales / ISSS; fatiga y acoso → escalar JEFE_CC / RH |
| Descuentos / retención comercial | **No aplica.** Empoderamiento = tipificación, estados cierre, derivación inspección/oficina |

---

## 2. Cómo usar SIAC (rutina)

1. **Pre-apertura:** Abrir Tablero (LAN + Bridge). Completar checklist apertura en **Piso**.
2. **Huddle:** Un solo foco observable → guardar en Piso (huddle).
3. **Intradía:** Tablero + Agente activo cada 15–30 min. Escuchas en planta (mín. 3). Registrar coaching e incidentes en SIAC. Si semáforo ≠ verde → **Flash** en Piso.
4. **Cierre:** Checklist cierre + handover en Piso.
5. **PIP (cuando aplique):** Tras coachings documentados sin mejora → pestaña **PIP**. Cierre: JEFE_CC.

**Regla de oro:** el supervisor no atiende cola de forma permanente; si lo hace en crisis, documentar incidente.

---

## 3. Semáforo intradía (OPS-INT-007) — uso con planta + SIAC

| Estado | Señales típicas (planta / Tablero) | Acción |
|--------|-------------------------------------|--------|
| Verde | Cola baja, NS/snapshots OK | Rutina normal |
| Amarillo | Cola crece / espera alta | Congelar pausas no comida; corregir estados en planta |
| Naranja | SLA degradado | Refuerzo; flash a JEFE_CC; callback si protocolo existe |
| Rojo | Crisis | Escalar JEFE_CC; supervisor puede atender solo casos simples |

**Comida / descanso obligatorio:** no se suspende en picos (Código de Trabajo SV).

---

## 4. Matriz de empoderamiento (130)

| Situación | Decide SUPERVISOR_CC | Escala |
|-----------|----------------------|--------|
| Recontacto / seguimiento SIAC | Sí | — |
| Tipificación / estado cierre | Sí (según Operativo) | Casos sensibles → JEFE_CC |
| Derivación inspección / oficina | Según formulario | Legal / área → JEFE_CC |
| Amenaza legal del ciudadano | Documentar + calma | JEFE_CC / Legal |
| Falla SIAC / Bridge / planta | Ticket + incidente | TI / JEFE_CC si >15 min |
| Amonestación escrita / PIP | Solo documenta coaching | RH + JEFE_CC |
| Liberar agente temprano | No | JEFE_CC / programación |

---

## 5. Inventario documental (SUP-IND-006)

| Código | En SIAC / Manuales |
|--------|--------------------|
| SUP-CHK-001 | Pestaña Piso |
| SUP-LOG-003 | Coaching |
| SUP-LOG-004 | Incidentes |
| SUP-HUD-005 | Piso (huddle) |
| OPS-INT-007 | Este manual §3 + Flash en Piso |
| OPS-MAN-009 | Manual 23-OPS-MAN-CC |
| RH-PIP-008 | Pestaña **PIP** (supervisor abre; JEFE_CC cierra) |
| SUP-EVA-002 | Pestaña **Eval. supervisor** (JEFE_CC / ADMIN) |

---

## 6. Directorio de emergencia (completar localmente)

| Rol | Contacto |
|-----|----------|
| JEFE_CC | |
| TI / DTIC | |
| Planta telefónica | 172.16.0.1 (LAN) |
| RH | |
| Guardia / seguridad sede | |
