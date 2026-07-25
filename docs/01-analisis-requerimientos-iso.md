# 01 — Análisis de requerimientos ISO

**Marcos:** ISO 9001:2015 (calidad / satisfacción) · ISO 37001:2016 (antisoborno / controles no financieros)  
**Enfoque:** Sistema de atención al usuario multicanal basado en procesos.

---

## 1. Contexto

El desarrollo de un sistema de atención al usuario que integre canales **presencial, telefónico, correo electrónico y redes sociales** se fundamenta en un enfoque basado en procesos (ISO 9001:2015) para aumentar la satisfacción del cliente/ciudadano.

---

## 2. Gestión de la Atención Presencial (Toma de Turnos y Captura de Datos)

El flujo presencial debe alinearse con la **planificación y control operacional**.

### 2.1 Identificación y trazabilidad

- Ingresar información si el usuario no existe = información documentada necesaria para la operación.
- La organización debe identificar las salidas (servicio de atención) y asegurar su conformidad.
- **Implicación técnica:** maestra ciudadana (ATUS), `KEY_ATUS`, registro asistido desde colaborador/kiosco.

### 2.2 Determinación y revisión de requisitos

- Antes de asignar un turno, validar que el servicio solicitado exista.
- Concuerda con la revisión de requisitos: confirmar capacidad de cumplir antes de comprometerse.
- **Implicación técnica:** catálogo de servicios/trámites activo por sede/aplicación; rechazo si el servicio no está habilitado.

### 2.3 Infraestructura

- Toma-turno y captura de datos forman parte de la infraestructura para la conformidad del servicio.
- **Implicación técnica:** kiosco, ventanilla, TV, colaborador, dispositivos registrados por sede/cola.

---

## 3. Atención por Canales Remotos (Llamadas, Correos y Redes)

### 3.1 Comunicación con el cliente

- ISO 9001: tratamiento de consultas y obtención de retroalimentación, incluyendo quejas.
- **Implicación técnica:** CRM de agente, buzones Gmail, tipificación, captura de medios digitales.

### 3.2 Seguimiento y medición (tracking)

- Seguimiento y medición de procesos para informar resultados.
- Determinar qué se mide y con qué métodos (resultados válidos).
- **Implicación técnica:** estados de caso/gestión, SLA/alertas, KPIs, histórico persistente, dashboards.

### 3.3 Controles no financieros (ISO 37001)

- El seguimiento de interacciones actúa como control no financiero frente a riesgos (conflictos de interés, solicitudes indebidas).
- **Implicación técnica:** auditoría de gestiones, segregación de funciones, canal ético separado.

---

## 4. Seguimiento y Escalamiento

### 4.1 Escalamiento como acción correctiva

- Si una solicitud (redes/correo) no se resuelve en primer nivel → protocolo de **no conformidad y acción correctiva**.
- Reaccionar, controlar y hacer frente a las consecuencias.
- **Implicación técnica:** estados NC, escalamiento formal, evidencia, cierre con verificación de eficacia.

### 4.2 Roles y responsabilidades

- Alta dirección debe asegurar que responsabilidades/autoridades estén asignadas y comunicadas.
- **Implicación técnica:** RBAC por módulo y sede; matriz de roles publicada en Mantenimiento.

### 4.3 Evaluación del desempeño

- Datos de seguimiento para análisis: satisfacción y eficacia del SGC.
- **Implicación técnica:** encuestas post-atención, reportes por sede/canal, Looker Studio.

---

## 5. Consideraciones de apoyo

| Tema ISO | Requisito | Implicación técnica |
|----------|-----------|---------------------|
| Competencia del personal | Educación, formación o experiencia | Registro de capacitaciones (calidad, antisoborno, uso del sistema) |
| Información documentada | Evidencia de que los procesos se realizan según lo planificado | Logs, histórico de casos, Drive con metadatos, retención |
| Toma de conciencia | Contribución a la eficacia e implicaciones de no cumplir | Onboarding, avisos en UI, política visible por rol |

---

## 6. Canales del sistema unificado

| Canal | Origen del requerimiento | Prototipo base |
|-------|--------------------------|----------------|
| Presencial | Control operacional / infraestructura | STT + ATUS |
| Telefónico | Comunicación / tracking | CallCenter + DMS |
| Correo electrónico | Consultas / quejas / feedback | CallCenter + Gmail |
| Redes sociales / medios digitales | Comunicación / controles | CallCenter (captura; inbox nativo diferido) |
| Encuesta / satisfacción | Medición / mejora | UIMEL (mtpsform) |

---

## 7. Criterios de conformidad del diseño

1. Toda interacción genera **evidencia documentada** (quién, cuándo, canal, sede, resultado).
2. No se compromete un servicio inexistente o no habilitado en la sede.
3. Todo caso tiene **trazabilidad** de extremo a extremo (ciudadano → caso → resolución → encuesta/NC).
4. El escalamiento no es solo “pasar el correo”: entra al ciclo **NC → AC → verificación**.
5. El personal solo opera módulos para los que tiene competencia y autorización.
