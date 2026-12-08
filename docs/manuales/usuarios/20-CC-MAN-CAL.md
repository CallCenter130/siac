# Manual de calidad — Call Center 130 (CC-MAN-CAL)

**Tipo:** Usuario  
**Módulo:** Call Center / Supervisión  
**Audiencia:** SUPERVISOR_CC, JEFE_CC, ADMIN, ROOT; referencia para AGENTE_CC  
**Versión:** 1.0  
**Estado:** Vigente  
**Última actualización:** 2026-09-21  
**Marcos:** ISO 9001:2015 (calidad) · ISO 37001:2016 (controles no financieros, selectivo)

---

## 1. ¿Para qué sirve?

Define el **sistema de gestión de calidad operativo** del canal telefónico 130 en SIAC: qué se mide, quién monitorea, cómo se hace coaching y qué queda fuera del software (planta DMS, RRHH, Oficial de Cumplimiento).

Procedimientos de referencia (paquete documental CC):

| Código | Tema | Apoyo en SIAC |
|--------|------|----------------|
| CC-PCD-KPI-001 | KPIs (TMO, NS, gestiones) | Supervisión → **KPI semanal** + umbrales en Mantenimiento → Operativo |
| CC-PCD-MON-001 | Evaluación de llamada QA (ponderada 100%) | Supervisión → **QA / Monitoreo** |
| CC-PCD-RET-001 | Retroalimentación / coaching | Supervisión → **Coaching** |
| Cumplimiento institucional | Verificación requisitos/procedimiento | Supervisión → **Cumplimiento** |
| Acciones correctivas piso | Seguimiento lean (NC/AC formal = F4) | Supervisión → **Cumplimiento** |

---

## 2. Quién puede usarlo

| Rol | Qué puede hacer |
|-----|-----------------|
| SUPERVISOR_CC / JEFE_CC | KPI, monitoreo, coaching, tablero |
| ADMIN / ROOT | Todo lo anterior + umbrales en Operativo |
| AGENTE_CC | Opera captura; no edita evaluaciones (solo es evaluado) |

---

## 3. Cómo ingresar

1. Iniciar sesión en SIAC (`https://siac-mtps.web.app`)
2. Menú **Supervisión** → área **Call Center**
3. Pestañas: Tablero · … · **KPI semanal** · **QA / Monitoreo** · **Coaching** · **Cumplimiento** · Piso · PIP
4. Umbrales: **Mantenimiento** → Operativo → bloque «Umbrales KPI Call Center»

### Esquema QA (ponderación oficial)

| Criterio | Peso |
|----------|-----:|
| Saludo y protocolo | 10% |
| Identificación de la necesidad | 15% |
| Escucha activa | 15% |
| Exactitud de la información | 25% |
| Comunicación | 10% |
| Resolución/orientación | 15% |
| Registro | 5% |
| Cierre | 5% |

Escala: 90–100 Excelente · 80–89 Adecuado · 70–79 Requiere mejora · &lt;70 Intervención. Aprobado ≥80 sin error crítico.

---

## 4. Flujo semanal recomendado

1. **Diario:** Tablero abierto en LAN + Bridge v1.5.0: capturas de planta cada 15 min + cortes 06/09/13/15/18 (solo sesiones de jefatura/supervisión).
2. **Semanal:** KPI semanal (lunes–hoy) → Export CSV si hace falta evidencia.
3. **Muestreo:** QA / Monitoreo (8 criterios ponderados) con ref. de llamada planta; errores críticos + banderas rojas.
4. **Coaching:** Brecha → comportamiento esperado → compromiso → fecha seguimiento; ligar IDs QA.
5. **Cumplimiento / AC:** cuando el caso no es solo conversacional.
6. **Planta HTTP:** mientras no exista proxy TLS, usar «Abrir planta (pestañas)» — ver `plantaUrlCertificada`.

---

## 5. Confidencialidad

- Datos de ciudadano y gestiones solo en SIAC autenticado (dominio MTPS).
- Grabaciones de audio **no** se almacenan en SIAC; viven en planta si el proveedor las ofrece.
- Banderas rojas de integridad **no** sustituyen el canal ético formal (roadmap F4).

---

## 6. Límites (qué no pide a SIAC)

- Detectar conflicto de interés familiar/proveedor sin bases RRHH.
- Embeber planta HTTP dentro de SIAC HTTPS sin certificado/proxy.
- Sustituir investigaciones del Oficial de Cumplimiento.

---

## 7. Errores frecuentes

| Síntoma | Qué hacer |
|---------|-----------|
| KPI sin snapshot | Abrir Tablero en LAN + Bridge; capturar manual o esperar slot |
| Monitoreo / coaching permission denied | Desplegar rules Firestore; rol SUPERVISOR_CC+ |
| Iframe planta bloqueado | Abrir en pestaña; actualizar URL certificada cuando haya HTTPS |

---

## 8. Documentos relacionados

- [Requisitos del servicio CC](21-CC-REQUISITOS-SERVICIO.md)
- [Call Center operación](08-CALLCENTER.md)
- [Supervisión](13-SUPERVISION.md)
- Análisis: `docs/36-iso-cc-37001-9001-brecha-siac.md`
