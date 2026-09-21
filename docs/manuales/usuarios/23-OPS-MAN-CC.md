# Manual de operación base — Call Center 130 (OPS-MAN-009 tropicalizado)

**Tipo:** Usuario  
**Módulo:** Call Center  
**Audiencia:** AGENTE_CC, SUPERVISOR_CC, JEFE_CC  
**Versión:** 1.0  
**Estado:** Vigente  
**Última actualización:** 2026-09-21  

---

## 1. Objeto

Reglas operativas de atención telefónica/buzones 130 en SIAC: apertura, sondeo, desarrollo, cierre, registro y prohibiciones. Complementa [08-CALLCENTER.md](08-CALLCENTER.md) y [21-CC-REQUISITOS-SERVICIO.md](21-CC-REQUISITOS-SERVICIO.md).

---

## 2. Estados (planta + SIAC)

| Concepto | Dónde se ve | Regla |
|----------|-------------|-------|
| Disponible / en llamada / pausa | Softphone planta DMS | Estado correcto; SIAC no sustituye WFM |
| Llamada abierta SIAC | Agente activo / `ccLlamadasDia` | Cerrar al terminar |
| Gestión tipificada | Escritorio SIAC | Toda interacción relevante genera gestión |
| ACW / post-llamada | Planta + tipificación SIAC | Completar registro antes de siguiente llamada |

---

## 3. Estructura de llamada

1. **Apertura:** saludo institucional + nombre.  
2. **Sondeo:** parafraseo; **verificar identidad** antes de dar datos.  
3. **Desarrollo:** lenguaje claro; no prometer plazos de inspección no autorizados.  
4. **Cierre:** resumen + estado SIAC + despedida.

**Registro mínimo (SAR):** Situación · Acción · Resolución (en la gestión SIAC).

---

## 4. Prohibiciones

1. Ironía / levantar la voz.  
2. Colgar primero ante ciudadano molesto (salvo protocolo supervisor).  
3. Dar datos sin verificación.  
4. Prometer fuera de empoderamiento (ver Manual 22).  
5. Admitir responsabilidad legal.  
6. Revelar estructura interna / métricas.  
7. Transferencia en frío (sin contexto).  
8. Cerrar sin tipificación cuando corresponde.  
9. Extraer datos a papel/celular personal.  
10. Usar equipo para fines personales en turno.

---

## 5. Situaciones especiales

| Caso | Acción |
|------|--------|
| Ciudadano iracundo | Escuchar → validar emoción → límite de respeto → escalar supervisor |
| Amenaza legal | No debatir; registrar incidente; escalar JEFE_CC |
| Sospecha fraude / fuga datos | Incidente SEG/NOR + JEFE_CC |
| Falla sistema | Incidente TEC + TI |

---

## 6. Control de versiones

Cambios se anuncian en huddle. Versión en encabezado de este MD. Firmas de toma de conocimiento: proceso RH/JEFE_CC (fuera de SIAC o anexo físico).
