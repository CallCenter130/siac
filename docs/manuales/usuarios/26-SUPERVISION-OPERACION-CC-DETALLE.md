# Manual Detallado — QA/Monitoreo, Coaching, Cumplimiento, PIP, Piso, Incidentes y Eval. Supervisor

**Módulo:** Supervisión → Call Center (`/supervision`)  
**Audiencia:** Supervisor de Call Center (`SUPERVISOR_CC`), Jefatura de Call Center (`JEFE_CC`) y Administración (`ADMIN`)  
**Versión:** 1.0  
**Estado:** Vigente  
**Última actualización:** 2026-12-02  

---

## Guía previa: Nombres comprensibles en español para cada opción

Antes de operar cualquiera de los 7 submódulos, utilice esta tabla como referencia rápida para entender cada abreviatura o código interno mostrado en los formularios:

| Opción / código en pantalla | Nombre comprensible en español | Qué significa en la práctica |
|---|---|---|
| **QA / Monitoreo (`MQ-YYYY-NNNNN`)** | **Evaluación de Calidad de Interacciones** | Auditoría ponderada de una llamada o correo con calificación de 0 a 100 |
| **Coaching (`COA-YYYY-NNNNN`)** | **Sesión de Retroalimentación al Agente** | Conversación documentada (formal o inmediata) con causa raíz y compromiso |
| **Cumplimiento** | **Verificación Normativa y Acción Correctiva** | Comprobación neutral (`Cumple / No cumple / No aplica`) ligada a un coaching previo |
| **PIP (`RH-PIP-008` / `PIP-YYYY-NNNNN`)** | **Plan de Mejora de Desempeño (30 días)** | Seguimiento formal por desempeño bajo con hasta 3 metas medibles a 30 días |
| **Piso (`Apertura` / `Huddle` / `Flash` / `Cierre`)** | **Control Operativo de Piso por Turno** | Chequeo de inicio de turno, reunión breve (Huddle), semáforo intradía y entrega (Handover) |
| **Handover** | **Entrega de novedades al siguiente turno** | Resumen de casos pendientes, alertas y continuidad para el supervisor entrante |
| **Clean desk / PII** | **Escritorio limpio y resguardo de datos personales** | Verificación de que no queden anotaciones físicas con DUI, teléfonos o datos sensibles |
| **Incidentes (`INC-YYYY-NNNNN`)** | **Bitácora de Incidentes y Comentarios Semanales** | Registro estructurado de fallas o novedades que alimenta el Informe Semanal |
| **`c1` .. `c5`** | **Categorías del incidente** | Clasificación: `c1` Operación/Telefonía, `c2` SIAC, `c3` Red/Energía, `c4` Protocolo, `c5` Normativa |
| **`kpi1` .. `kpi6`** | **Indicadores de desempeño afectados** | `kpi1` Nivel de servicio, `kpi2` Abandono, `kpi3` TMO, `kpi4` Ocupación, `kpi5` Calidad QA, `kpi6` Adherencia |
| **`t1` .. `t4`** | **Turnos operativos y corte semanal** | `t1` Mañana, `t2` Tarde, `t3` Noche/Mixto, `t4` Semanal / Todos los turnos (para Informe) |
| **`P1` .. `P4`** | **Niveles de prioridad y severidad** | `P1` Crítico, `P2` Alto, `P3` Medio, `P4` Bajo |
| **Eval. supervisor (`YYYY-Qn`)** | **Evaluación Trimestral del Supervisor** | Calificación del desempeño del supervisor por trimestre calendario (`Q1` a `Q4`) |

![Ciclo de mejora del agente: de Calidad (QA) al Plan de Mejora (PIP)](img:coaching-pip)

> **Regla de oro del flujo de personas:** Los 4 módulos de desarrollo siguen siempre la secuencia **1. QA / Monitoreo → 2. Coaching → 3. Cumplimiento → 4. Plan de Mejora (PIP)**. No se deben abrir planes PIP ni verificaciones de cumplimiento sin respaldo previo en la secuencia.

---

## 1. Evaluación de Calidad de Interacciones (`QA / Monitoreo`)

**Código normativo:** `CC-PCD-MON-001 V2` · **Folio generado:** `MQ-YYYY-NNNNN`  
**Propósito:** Evaluar objetivamente una llamada telefónica, correo electrónico, buzón o queja ciudadana para garantizar precisión normativa y buen trato.

![Evaluación de Calidad (QA / Monitoreo) y Cumplimiento Normativo](img:qa-cumplimiento)

### 1.1 Principio de cero sesgo y pesos de los 8 criterios

Al abrir un nuevo monitoreo, **todos los criterios inician en `0 — Sin evaluar`**. El sistema exige seleccionar manualmente una calificación entre `1` y `5` en los 8 rubros para evitar evaluaciones automáticas complacientes:

| # | Criterio en pantalla | Peso | Qué evalúa el supervisor |
|---|---|---|---|
| 1 | **Saludo y protocolo** | **10 %** | Bienvenida institucional, identificación del canal 130 y disposición cordial |
| 2 | **Identificación / comprensión de la necesidad** | **15 %** | Preguntas filtro para entender el trámite, régimen laboral o motivo real |
| 3 | **Escucha activa** | **15 %** | No interrumpir, confirmar comprensión y retomar datos clave sin repetir innecesariamente |
| 4 | **Exactitud de la información** | **25 %** | Base legal, requisitos, plazos, sedes o montos correctos conforme normativa vigente |
| 5 | **Comunicación** | **10 %** | Tono respetuoso, lenguaje claro sin tecnicismos confusos, ritmo y empatía |
| 6 | **Resolución / orientación** | **15 %** | Respuesta completa o canalización correcta (inspección, asesoría, cálculo, sede) |
| 7 | **Registro de la gestión (SIAC)** | **5 %** | Tipificación exacta, departamento/municipio, canal, notas y datos obligatorios |
| 8 | **Cierre** | **5 %** | Confirmación de entendimiento, resumen de pasos siguientes y despedida institucional |
| — | **Total ponderado** | **100 %** | Suma exacta requerida para emitir nota |

### 1.2 Escala conductual del 1 al 5 y reglas de calificación

| Nivel | Equivalente % | Significado |
|---|---|---|
| **1** | **20 %** | **Incumplimiento crítico:** omisión grave, trato inadecuado o información errónea |
| **2** | **40 %** | **Insuficiente:** desempeño por debajo de lo esperado con fallas relevantes |
| **3** | **60 %** | **Esperado:** cumple con el estándar institucional básico |
| **4** | **80 %** | **Superior:** ejecución sólida, clara y oportuna por encima del estándar |
| **5** | **100 %** | **Sobresaliente:** ejecución ejemplar sin observaciones |

**Resultado calculado automáticamente:**

- **Aprobación:** requiere **nota ≥ 80 puntos** Y **0 errores críticos**.
- **Regla de veto:** marcar **cualquier** error crítico cambia automáticamente el estado final a **`INCUMPLIMIENTO CRÍTICO` (No aprobado)** aunque el puntaje aritmético supere 80.
- **Bandas de clasificación:** `90–100` *Excelente* · `80–89` *Cumplimiento adecuado* · `70–79` *Requiere mejora* · `< 70` *Incumplimiento / intervención*.
- **Recomendación sugerida:** `≥ 86` *Seguimiento normal* · `75–85` *Retroalimentación recomendada* · `60–74` *Coaching recomendado* · `< 60` *Intervención formal de calidad*.

### 1.3 Paso a paso para registrar una evaluación QA

1. **Encabezado del caso:** el sistema sugiere la **Fecha de evaluación**, carga al **Evaluador** conectado y permite escoger al **Agente** evaluado.
2. **Canal y medio de monitoreo:**
   - Seleccione **Canal:** `Teléfono` (exige escribir el **Nº de teléfono** de referencia) o `Correo electrónico` (exige **Correo**, **Fecha del correo** y **Asunto del correo**).
   - Seleccione **Medio:** `Escucha en tiempo real`, `Escucha de grabación`, `Verificación de buzones` o `Queja a agente`. Si elige **Queja a agente**, se habilita y es obligatorio indicar el **Origen de la queja**.
   - Elija el **Tipo de interacción** (9 opciones del catálogo) y el **Resultado de la interacción** (8 opciones).
3. **Calificación de los 8 criterios:** asigne `1` a `5` en cada fila. La barra superior recalcula el puntaje en vivo.
4. **Errores críticos (regla de veto):** marque solo si ocurrió alguna falta grave comprobada entre las 8 causales (`Información incorrecta`, `Información incompleta`, `Violación de protocolo`, `Registro incorrecto`, `Escalamiento incorrecto`, `Trato inadecuado`, `Tratamiento indebido de datos` u `Otro`).
5. **Alertas de integridad y protección de datos (`Red flags`):** marque si detecta indicios de `Posible soborno`, `Conflicto de interés`, `Trato indebido`, `Fuga de información`, `Riesgo de protección de datos` u `Otro`.
6. **Evidencia narrativa (objetiva):** documente los 4 campos descriptivos sin juicios personales:
   - **Hecho observado:** qué ocurrió exactamente (cita literal o acción).
   - **Evidencia:** minuto de grabación, folio SIAC o captura/correo de respaldo.
   - **Impacto:** consecuencia real o potencial para la persona usuaria o la institución.
   - **Observación / recomendación:** indicación accionable para el agente.
7. Pulse **Guardar monitoreo** (habilitado cuando hay agente seleccionado, medio elegido, referencia de canal completa y los 8 criterios calificados del 1 al 5).

---

## 2. Coaching y Retroalimentación al Agente (`Coaching`)

**Folio generado:** `COA-YYYY-NNNNN`  
**Propósito:** Traducir las brechas detectadas en QA, KPI o observación de piso en un acuerdo concreto y verificable con el agente.

### 2.1 Tipos, orígenes y vinculación sin errores de folio

- **Tipo de sesión:**
  - **Formal (sesión programada):** reunión planificada con revisión completa de casos y firma/compromiso de mejora.
  - **Informal (feedback inmediato):** corrección breve en el turno tras escuchar o revisar una gestión puntual.
- **Origen del coaching:** `Monitoreo QA`, `KPI`, `Queja ciudadano`, `Observación piso` o `Escucha planta`.
- **Vinculación interactiva de evaluaciones QA:** cuando elige al **Agente** y define **Periodo QA desde / hasta**, la pantalla carga automáticamente el listado de **`Evaluaciones QA del agente`** (con fecha, folio `MQ-...` y nota).
  - Si el origen es **Monitoreo QA**, es **obligatorio** marcar al menos una evaluación QA de esa lista (no es necesario digitar códigos manualmente).

### 2.2 Campos de análisis y compromiso

1. **Criterios QA en foco:** seleccione cuál(es) de los 8 criterios de calidad se trabajarán en la sesión.
2. **Motivo (selección múltiple):** marque entre las 10 causas disponibles (`QA`, `KPI`, `Incumplimiento`, `Error de información`, `Error de procedimiento`, `Comunicación`, `Registro`, `Queja ciudadana`, `Reincidencia`, `Otro`).
3. **Estructura de conversación efectiva:**
   - **Hecho objetivo:** dato observable o cita del caso evaluado.
   - **Brecha:** diferencia entre lo que hizo el agente y el estándar esperado.
   - **Comportamiento esperado:** conducta exacta que debe aplicar desde hoy.
4. **Causa raíz y área de desarrollo:** seleccione una de las 9 **Causas** (ej. desconocimiento normativo, descuido en registro, manejo de estrés) y una de las 9 **Áreas de desarrollo**.
5. **Balance y plan de acción:** complete **Fortalezas**, **Mejoras**, **Acción de mejora**, **Compromiso del agente** y la **Fecha de seguimiento**.
6. **Resultado de seguimiento:** al vencer la fecha de revisión, actualice el estado del registro a `Mejoró`, `Mejora parcial`, `No mejoró`, `Requiere nueva intervención` o manténgalo en `Pendiente`.

---

## 3. Cumplimiento Normativo y Acciones Correctivas de Piso (`Cumplimiento`)

**Propósito:** Verificar en una muestra posterior si el agente corrigió la brecha trabajada en Coaching y gestionar acciones correctivas rápidas de piso.

### 3.1 Verificación de Cumplimiento Normativo (bloque superior)

1. **Responsable:** el sistema coloca automáticamente al supervisor autenticado.
2. **Agente y contexto institucional:** elija **Agente**, **Tipo de servicio**, **Dirección** institucional y **Área**.
3. **Coaching de referencia obligatorio:** seleccione en la lista del mes al menos un registro de **Coaching previo** del agente. *Sin coaching de referencia el sistema bloquea el guardado para asegurar debido proceso.*
4. **QA relacionados (opcional):** adjunte monitoreos QA adicionales de respaldo si existen.
5. **Revisión neutral de los 8 criterios QA:** cada criterio inicia vacío (sin preselección) y se evalúa como **`Cumple`**, **`No cumple`** o **`N/A` (No aplica)**. El sistema calcula automáticamente el **`% de cumplimiento aplicables`**.
6. **Tipificación y seguimiento:** seleccione el **Tipo de incumplimiento** (12 opciones), la **Gravedad** (`Baja`, `Media`, `Alta`), describa la **Evidencia**, la **Acción requerida** y defina la **Fecha límite**.

### 3.2 Acción Correctiva de Piso (bloque inferior)

Permite registrar y dar seguimiento inmediato a desvíos operativos en sala sin esperar un ciclo completo documental:

1. Complete **Agente**, **Problema** observado, **Causa**, **Fecha compromiso** y **Acción** acordada.
2. Presione **Abrir acción**.
3. En la tabla inferior de seguimiento puede actualizar el estado con un clic: **`En seguimiento`**, **`Cumplida`**, **`No cumplida`** o **`Cerrada`**.

---

## 4. Plan de Mejora de Desempeño (`PIP — 30 días`)

**Código normativo:** `RH-PIP-008` · **Folio generado:** `PIP-YYYY-NNNNN`  
**Propósito:** Brindar una última oportunidad estructurada de **30 días** para corregir **desempeño sostenidamente bajo**.

> **Cuándo NO usar PIP:** El PIP aplica exclusivamente a brechas de desempeño/productividad/calidad repetitivas. Nunca debe sustituir reportes disciplinarios ni alertas éticas o de integridad (corresponden a Errores Críticos / Canal Ético / RRHH).

### 4.1 Segregación obligatoria de funciones

| Acción | Supervisor de Call Center (`SUPERVISOR_CC`) | Jefatura CC (`JEFE_CC`) / Administración (`ADMIN`) |
|---|---|---|
| Abrir un nuevo PIP de 30 días | **Sí** | **Sí** |
| Consultar objetivos y avances | **Sí** | **Sí** |
| **Cerrar el PIP** (`Cumplió`, `Parcial`, `No cumplió`) | **No (bloqueado)** | **Sí (exclusivo)** |

### 4.2 Paso a paso para abrir un PIP válido

1. Seleccione el **Agente** y las fechas del ciclo de 30 días.
2. **Coaching previos (obligatorio):** marque al menos 1 coaching realizado en el mes en curso que demuestre acompañamiento previo sin mejora suficiente.
3. **QA y Cumplimientos previos:** vincule las evaluaciones QA y verificaciones de cumplimiento que documentan la reincidencia.
4. **Criterios QA en foco (máximo 3):** marque entre 1 y 3 criterios críticos a recuperar. Al marcarlos, el sistema genera automáticamente hasta **3 objetivos medibles** editables con:
   - **Texto del objetivo**
   - **Línea base** (punto de partida actual)
   - **Meta día 30** (estándar exigible al finalizar el plan)
   - **Fuente de verificación** (ej. Monitoreo QA / Productividad SIAC)
5. Redacte el **Diagnóstico** integral y revise el bloque **Apoyo de la empresa** (valor sugerido por defecto: *Reciclaje semana 1 · Mentoría en vivo · Revisión semanal viernes*).
6. Guarde el plan. Al llegar el día 30, la **Jefatura CC** evalúa la evidencia y cierra el folio como **`Cumplió`**, **`Parcial`** o **`No cumplió`**.

---

## 5. Control Operativo de Piso (`Piso`)

**Códigos normativos:** `SUP-CHK-001` (Checklist), `SUP-HUD-005` (Huddle) y `OPS-INT-007` (Semáforo Flash)  
**Propósito:** Estandarizar la disciplina operativa del turno en cuatro momentos claros: apertura, reunión breve, control intradía y cierre con entrega.

![Control Operativo de Piso: Apertura, Reunión Breve, Semáforo Intradía y Cierre](img:piso-jornada)

Primero elija arriba el **Turno** correspondiente: **`Matutino`**, **`Vespertino`** o **`Nocturno`**.

### 5.1 Bloque 1 — Apertura del turno y Reunión Breve (`Apertura + huddle`)

1. **Asistencia y cobertura automática:** digite **Programados**, **Presentes**, **Ausentes** y **Retardos**. El sistema calcula al instante el porcentaje de cobertura con indicador visual:
   - **Verde:** `≥ 90 %` de asistencia programada.
   - **Ámbar:** `75 % – 89 %` (atención en cola y redistribución de pausas).
   - **Rojo:** `< 75 %` (requiere escalamiento inmediato por déficit operativo).
2. **Lista de verificación de apertura (6 puntos):** cada punto debe calificarse estrictamente como **`Funcional`** o **`No funciona`** (sin opciones ambiguas):
   - Revisión del cierre y entrega del turno anterior.
   - Control de asistencia puntual en puestos.
   - Telefonía DMS operativa en todas las estaciones.
   - SIAC y extensión *MTPS Chrome Bridge* funcionando.
   - Grabación de planta telefónica activa.
   - Agentes debidamente autenticados y listos en cola.
3. **Reunión Breve (`Huddle`, máx. 10 minutos):**
   - **Foco del día:** defina **1 sola conducta observable** para el equipo (al completar este campo, el sistema guarda automáticamente el registro oficial de Huddle).
   - **Resultado de ayer**, **Reconocimiento** público a un colaborador destacado y **Comunicados** breves del día.
4. Pulse **Guardar apertura / huddle**.

### 5.2 Bloque 2 — Pulso Intradía (`Flash intradía — semáforo`)

Sirve para tomar el pulso rápido del volumen de llamadas y colas durante el turno:

| Color del semáforo | Nombre comprensible | Cuándo seleccionarlo |
|---|---|---|
| **Verde** | **Operación estable** | Flujo normal, nivel de servicio en meta y sin acumulaciones |
| **Amarillo** | **Alerta preventiva** | Aumento moderado de espera o pausas; requiere ajuste de piso |
| **Naranja** | **Riesgo operativo** | Degradación notoria de nivel de servicio o falta temporal de personal |
| **Rojo** | **Estado crítico** | Caída grave de servicio, cola desbordada o falla mayor |
| **Cierre** | **Corte informativo de turno** | Registro de cierre de pulso al término de la jornada |

Complete la **Señal / causa breve** (obligatorio), indique la **Próxima actualización** y detalle las **Acciones tomadas**, luego presione **Registrar flash**.

> **Importante:** El semáforo *Flash* mide el pulso del servicio. Si ocurre una falla técnica concreta (caída de telefonía, corte eléctrico, fallo de SIAC o incidencia de personal), regístrela también en la pestaña **Incidentes**.

### 5.3 Bloque 3 — Cierre de turno y Entrega (`Cierre de turno`)

1. Indique cuántas **Escuchas en vivo** completó durante el turno (mínimo recomendado: **3** por turno).
2. Califique los **6 puntos de verificación de cierre** (`Funcional` / `No funciona`), incluyendo:
   - Casos pendientes documentados.
   - **Sin llamadas abiertas en SIAC** (cierre limpio de escritorios).
   - Revisión de métricas finales del turno.
   - Coachings e incidentes del día debidamente cargados.
   - Entrega (`Handover`) preparada para el supervisor siguiente.
   - **Escritorio limpio (`Clean desk`)**: cero papeles con datos personales ciudadanos (`PII`) sobre estaciones.
3. Redacte el **Resumen** y la nota de **Entrega al siguiente turno (`Handover`)**, y presione **Guardar cierre**.

---

## 6. Bitácora de Incidentes y Comentarios del Informe Semanal (`Incidentes`)

**Códigos normativos:** `SUP-LOG-004` / `SUP-LOG-005` · **Folio generado:** `INC-YYYY-NNNNN`  
**Propósito:** Registrar incidencias operativas/técnicas y redactar los **Comentarios del Informe Semanal**, los cuales se integran automáticamente a la pestaña **Informe Semanal** según la ventana **jueves a miércoles**.

![Bitácora de Incidentes y Comentarios del Informe Semanal](img:incidentes-flujo)

### 6.1 Plantillas rápidas de captura

Arriba del formulario dispone de dos atajos para agilizar el trabajo:
- **`Plantilla: Comentario semanal (t4)`:** preconfigura turno semanal (`t4`), marca automáticamente la casilla para aparecer en el Informe Semanal y orienta la redacción como resumen ejecutivo semanal.
- **`Plantilla: Incidente técnico / falla`:** preconfigura parámetros base para documentar una interrupción de telefonía, SIAC o energía.

### 6.2 Detalle de campos en español claro

1. **Fecha incidencia / reporte:** al seleccionarla, el sistema calcula automáticamente la **`Semana operativa #`** del ciclo jueves a miércoles.
2. **Rol usuario:** `Supervisor`, `Gerente`, `Jefe CC` o `Coordinador`.
3. **Categoría (`c1` a `c5`):**
   - `c1` — Operación y Telefonía / Planta
   - `c2` — Sistema SIAC y Captura Web
   - `c3` — Infraestructura, Red y Energía
   - `c4` — Calidad, Protocolo y Atención Ciudadana
   - `c5` — Normativa, Seguridad de Datos y Cumplimiento
4. **Servicios afectados (selección múltiple de 15 códigos):** `TEL` Telefonía, `SIAC` Sistema SIAC, `CON` Conmutador, `COR` Correos/Buzones, `GRB` Grabaciones, `ELE` Energía eléctrica, `SEG` Seguridad informática, `PII` Datos personales, `OPS` Operación de piso, `INF` Informes, `TEC` Soporte técnico, `USU` Atención usuario, `NOR` Normativa, `FM` Fuerza mayor, `PER` Personal/Asistencia.
5. **Prioridad / Severidad:** `P1 Crítico`, `P2 Alto`, `P3 Medio`, `P4 Bajo`.
6. **KPI afectado:** `kpi1` Nivel de servicio, `kpi2` Abandono, `kpi3` Tiempo medio operativo (TMO), `kpi4` Ocupación, `kpi5` Calidad QA, `kpi6` Adherencia/Asistencia.
7. **Turno:** `t1 Mañana`, `t2 Tarde`, `t3 Noche/Mixto` o `t4 Semanal / Todos los turnos`.
8. **Usuarios afectados:** rangos estimados (`0-5`, `6-20`, `21-50`, `51-100`, `>100` o `Desconocido`).
9. **Alcance:** seleccione **`Agente(s) / Todos`** (permite marcar `TODOS LOS AGENTES` o casillas individuales) o **`Institucional / Sistema CC`** (cuando afecta toda la operación).
10. **Narrativa e impacto:** complete **Descripción**, **Acción inmediata**, **Afectación** (7 opciones) e **Impacto en métricas**.
11. **Escalamiento y publicación al Informe Semanal:**
    - Marque **¿Requiere escalamiento?** e indique **Escalado a** si intervino Soporte TI, Planta Telefónica o Jefatura.
    - Deje activa la casilla **«Incluir en la sección Comentarios del Informe del Informe Semanal»** cuando el registro deba mostrarse en el reporte ejecutivo **Jueves → Miércoles**.

### 6.3 Ciclo de vida del incidente y consulta

En la lista inferior puede filtrar con un clic por **`Hoy`** o **`Semana Jue–Mié actual`** y avanzar el estado oficial de cada folio:  
`Registrado` → `Clasificado` → `Contenido` → `Escalado` → `En investigación` → `Resuelto` → `Validado` → `Cerrado`.

---

## 7. Evaluación Trimestral del Supervisor (`Eval. supervisor`)

**Código normativo:** `SUP-EVA-002`  
**Audiencia exclusiva:** Jefatura de Call Center (`JEFE_CC`), Administración (`ADMIN`) y Superusuario (`ROOT`). *(Esta pestaña no es visible para `SUPERVISOR_CC`.)*

![Evaluación Trimestral del Supervisor por Jefatura CC / Administración](img:eval-supervisor)

### 7.1 Periodo y dimensiones ponderadas

1. El sistema sugiere automáticamente el trimestre calendario actual en formato `YYYY-Qn` (por ejemplo, `2026-Q4`).
2. Seleccione o ingrese el **Email del supervisor evaluado**.
3. Califique del **1 al 5** cada una de las **5 dimensiones ponderadas**:

| Dimensión | Peso | Qué valora la Jefatura |
|---|---|---|
| **Resultados operativos** | **30 %** | Cumplimiento semanal de KPI, productividad del equipo, control de pausas y nivel de servicio |
| **Calidad y desarrollo** | **20 %** | Ritmo de monitoreos QA, calidad de sesiones de Coaching y avance real de agentes con brecha |
| **Cumplimiento normativo y documentación** | **20 %** | Uso oportuno de checklist de Piso, verificaciones de Cumplimiento, resguardo PII y planes PIP |
| **Liderazgo y personas** | **15 %** | Clima laboral en piso, reuniones breves (Huddle), reconocimientos y manejo de conflictos |
| **Administración y escalamiento** | **15 %** | Puntualidad en entregas de turno, registro claro en Incidentes, Informe Semanal y escalamientos |

### 7.2 Cálculo automático y compromisos trimestrales

El sistema calcula la nota final sobre **5.00** y asigna la clasificación oficial:

| Nota calculada | Clasificación | Significado |
|---|---|---|
| **4.50 – 5.00** | **Excede** | Supera consistentemente las metas operativas y de liderazgo |
| **3.50 – 4.49** | **Cumple** | Desempeño sólido alineado a los estándares del área |
| **2.50 – 3.49** | **Cumple con reservas** | Requiere seguimiento cercano en dimensiones críticas |
| **< 2.50** | **No cumple** | Desviación severa; exige plan de corrección gerencial |

Antes de guardar, registre **Fortalezas**, **Oportunidades de mejora** y hasta **3 Compromisos** medibles para el siguiente trimestre. Todo el histórico queda disponible abajo para consulta y trazabilidad.

---

## 8. Problemas frecuentes y verificación rápida

| Duda o bloqueo | Motivo habitual | Solución |
|---|---|---|
| El botón **Guardar monitoreo** aparece deshabilitado | Falta completar alguno de los 8 criterios (están en `0`), falta el **Medio**, o falta teléfono/datos de correo | Verifique los 8 criterios del 1 al 5 y los datos obligatorios del canal elegido |
| No puedo guardar un registro en **Cumplimiento** o **PIP** | Falta vincular un **Coaching de referencia** del agente | Registre primero la sesión en **Coaching** y luego regrese a seleccionarla de la lista |
| En **PIP** no aparece el botón para cerrar el plan | El usuario tiene rol `SUPERVISOR_CC` | Solicite el cierre final a `JEFE_CC` o `ADMIN` conforme segregación de funciones |
| Un registro de **Piso** (`Huddle`) no aparece en **Comentarios del Informe** | Solo se muestran observaciones con contenido útil en la ventana Jueves–Miércoles | Verifique la fecha del turno y si corresponde al período seleccionado en **Informe Semanal** |
| No veo la pestaña **Eval. supervisor** | Restricción de perfil | Es exclusiva para Jefatura de Call Center (`JEFE_CC`), `ADMIN` o `ROOT` |

---

## 9. Historial de cambios

| Fecha | Versión | Cambio | Responsable |
|---|---|---|---|
| 2026-12-02 | 1.0 | Publicación del manual detallado de los 7 submódulos especializados de Supervisión CC con nombres claros en español y diagramas de apoyo | Equipo SIAC |
