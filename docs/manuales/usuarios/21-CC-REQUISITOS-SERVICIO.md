# Requisitos del servicio — Call Center 130 (ISO 9001 §8.2)

**Tipo:** Usuario  
**Módulo:** Call Center  
**Audiencia:** AGENTE_CC, SUPERVISOR_CC, JEFE_CC, ADMIN  
**Versión:** 1.0  
**Estado:** Vigente  
**Última actualización:** 2026-09-21  

---

## 1. Propósito

Declarar los **requisitos del servicio** que el ciudadano puede esperar al contactar el **130** / buzones institucionales, y cómo SIAC evidencia el cumplimiento (captura, tipificación, cierre).

No sustituye el Manual de Calidad ([20-CC-MAN-CAL.md](20-CC-MAN-CAL.md)); lo complementa como criterio de aceptación del servicio (ISO 9001 8.2).

---

## 2. Canales cubiertos

| Canal | Entrada | Evidencia SIAC |
|-------|---------|----------------|
| Telefónico 130 | ANI Bridge + captura | `gestiones`, `ccLlamadasDia` |
| Correo / buzones | Gmail institucional | Buzones CC + gestiones |
| Derivación presencial | Cita / turno | Estados cierre + módulo citas |

---

## 3. Requisitos de servicio (criterios)

### 3.1 Asesoría laboral

- Identificar al ciudadano (documento / datos mínimos).
- Tipificar el trámite o consulta según catálogo.
- Entregar información alineada a normativa publicada en SIAC o derivar.
- Cerrar con estado coherente (CERRADA / ABIERTA / EN_PROCESO / DERIVADA_PRESENCIAL).

### 3.2 Solicitud de inspección

- Registrar datos de empresa / denuncia según formulario.
- No prometir plazos de visita no autorizados.
- Dejar el caso rastreable (gestión + estado).

### 3.3 Buzón / correo

- Abrir día de buzón según protocolo.
- Contestar o derivar con evidencia en SIAC.
- No omitir acuse al ciudadano cuando el estado de cierre lo exige.

### 3.4 Confidencialidad

- No compartir PII por canales no institucionales.
- No grabar ni pegar datos sensibles en chats personales.
- Escalamiento de integridad: banderas en Monitoreo + canal ético (F4).

---

## 4. Criterios de aceptación (checklist supervisor)

| # | Criterio | Evidencia |
|---|----------|-----------|
| 1 | Toda interacción genera gestión o registro de llamada | Productividad / Agente activo |
| 2 | Tipificación coherente con el motivo | Gestión + Monitoreo ítem tipificación |
| 3 | Cierre con estado permitido | Selector estados Operativo |
| 4 | Muestreo de calidad en el periodo | `ccMonitoreoCalidad` |
| 5 | Coaching si hay desviación | `ccCoaching` |

---

## 5. Cómo ingresar (agente)

1. Escritorio Call Center  
2. Atender llamada / correo según SOP [08-CALLCENTER.md](08-CALLCENTER.md)  
3. Completar captura y cerrar  

---

## 6. Relacionados

- [Manual de calidad CC](20-CC-MAN-CAL.md)  
- [Call Center](08-CALLCENTER.md)  
- `docs/36-iso-cc-37001-9001-brecha-siac.md`
