# Manual del Jefe de Call Center: evaluación de supervisores con alertas

**Código referencia:** JEF-MAN-028  
**Tipo:** Usuario  
**Módulo:** Supervisión → Call Center (`/supervision`)  
**Audiencia:** JEFE_CC, ADMIN, ROOT  
**Versión:** 1.0  
**Estado:** Vigente  
**Última actualización:** 2026-12-08  

> **Para qué sirve.** Le dice al Jefe de Call Center **cuándo** y **cómo** atender las alertas de los supervisores, **cómo leer** la eficiencia y **cómo documentar** la evaluación. Complementa el [Manual del Supervisor (27)](27-MANUAL-SUPERVISOR-CC.md), sección 24.
>
> Las alertas **solo aparecen dentro de SIAC**. No se envían correos.

---

## 1. Quién ve qué

| Rol | Pendientes (sus tareas) | «Supervisores que requieren atención» | «Eficiencia supervisores» | Documentar evaluación |
|-----|-------------------------|----------------------------------------|---------------------------|-----------------------|
| SUPERVISOR_CC | Sí, solo las suyas | No | No | No |
| JEFE_CC | Sí (incluye sus tareas de supervisor y la revisión semanal) | **Sí** | **Sí** | **Sí** |
| ADMIN / ROOT | Sí (solo tareas del equipo) | **Sí** | **Sí** | **Sí** |
| Colaborador (AGENTE_CC, CORREO_CC) | No | No | No | No |

No existe un rol de «coordinador». El nivel por encima del supervisor es **JEFE_CC**; ADMIN y ROOT tienen el mismo acceso.

---

## 2. Dónde están las alertas

1. **Pestaña Pendientes** (la primera de Supervisión → Call Center). Arriba de su lista aparece el bloque **«Supervisores que requieren atención»**, con un número rojo.
2. **Franja de aviso** arriba de las demás pestañas de Call Center: «Jefatura: N supervisor(es) requiere(n) atención».
3. El número de la pestaña **Pendientes** suma sus propias tareas por atender y los supervisores que requieren atención.

El bloque tiene dos partes:

- **Hoy, en vivo · tareas propias vencidas.** Supervisores cuya apertura (07:00), huddle (07:10), QA de la mañana (12:00), QA de la tarde, retroalimentación o cierre (18:00) ya pasó de hora sin registro. Si el supervisor no tiene **ningún** registro suyo hoy, aparece la etiqueta **«sin registro hoy»** y solo se avisa desde las 12:00 (puede ser ausencia, permiso o turno de tarde).
- **Último ciclo cerrado (jueves a miércoles).** Supervisores con eficiencia **roja** (menos de 70 %) o **amarilla** (menos de 85 %). Los umbrales son las metas `indiceAmarilloMin` e `indiceVerdeMin` de Mantenimiento → Operativo.

Cada fila tiene **«Ver eficiencia»**: abre **Eficiencia supervisores** filtrada a ese supervisor y a ese periodo.

---

## 3. Cuándo intervenir

| Momento | Qué hacer | Cuánto tiempo |
|---------|-----------|---------------|
| **Durante el día** (en vivo) | Mire el bloque «Hoy, en vivo». Si un supervisor tiene tareas vencidas, pregúntele qué pasó **antes de las 15:00** y ayúdelo a registrar o cerrar lo pendiente. | 5 min |
| **Jueves** (revisión semanal) | Revise el **último ciclo cerrado** y documente la evaluación de cada supervisor. Su pestaña Pendientes le muestra la tarea **«Revisión semanal de supervisores (jueves …)»**. **Vence el jueves a las 15:00.** Pasada esa hora se pone **roja (vencida)**, pero **no desaparece**: sigue visible, en rojo y con «Vencida desde el jueves … a las 15:00», y se arrastra a los días y semanas siguientes hasta que usted la marque como **verificada**. | 30–45 min |
| **Primer día hábil del mes** | Compare los ciclos del mes (tendencia). Prepare la evaluación trimestral en **Eval. supervisor**. | 30 min |

La revisión semanal es el jueves porque ese día se genera el **Informe Semanal** del ciclo jueves–miércoles cerrado (manual 27, sección 4).

---

## 4. Cómo leer eficiencia, cumplimiento y atraso

Para cada supervisor y cada día hábil **en el que tuvo actividad registrada**, SIAC compara cuándo quedó registrada cada tarea contra su hora límite:

- **A tiempo:** registrada antes de la hora límite.
- **Tarde:** registrada después.
- **No cumplida:** pasó la hora y no hay registro.
- **Pendiente:** aún no llega la hora (no entra en los porcentajes).

**Eficiencia** = a tiempo ÷ (a tiempo + tarde + no cumplidas) × 100.  
**Cumplimiento** = (a tiempo + tarde) ÷ el mismo total × 100.  
**Atraso promedio** = minutos promedio de las tareas tardías.

Ejemplo: un supervisor tuvo 20 tareas evaluables en el ciclo: 14 a tiempo, 4 tarde y 2 no cumplidas. Eficiencia = 14 ÷ 20 = **70 %**. Cumplimiento = 18 ÷ 20 = **90 %**. Cumple casi todo, pero tarde: la conversación es sobre **organización del tiempo**, no sobre falta de trabajo.

**«Ver detalle»** muestra cada tarea con su hora límite, la hora en que se registró y el resultado.

La casilla **«Incluir días sin registro del supervisor»** evalúa también los días sin ningún registro suyo (salen como no cumplidas). Úsela solo si sabe que el supervisor estaba trabajando esos días.

La evaluación que documenta queda guardada para el **último ciclo cerrado** (el jueves en que inicia ese ciclo), sea cual sea el rango que esté mirando en pantalla.

---

## 5. Revisión semanal: paso a paso (jueves)

1. Abra **Supervisión → Call Center → Pendientes**. Lea **«Supervisores que requieren atención»**.
2. En **Último ciclo cerrado**, pulse **«Ver eficiencia»** del primer supervisor (empiece por los rojos).
3. Lea **Eficiencia**, **Cumplimiento** y **Atraso prom.** y abra **«Ver detalle»**.
4. **Cruce con la evidencia real** antes de concluir:
   - **Gestión de supervisión:** índice, QA, coaching, piso, incidentes.
   - **QA / Monitoreo:** ¿los QA son completos o rápidos y superficiales?
   - **Coaching:** ¿hubo retroalimentación a quien no aprobó?
   - **Piso:** apertura, huddle y cierre.
5. Pregunte al supervisor por el contexto (ausencias, fallas de planta o del Bridge, carga del turno).
6. Pulse **«Documentar evaluación»** y elija la **Acción**, escriba el **Comentario** (hechos y contexto) y el **Compromiso acordado**. Marque **«Se lo comuniqué al supervisor»** cuando lo haya hecho. **«Guardar evaluación»**.
7. Repita con los demás supervisores, incluidos los verdes (reconocimiento).
8. Vuelva a **Pendientes** y pulse **«Marcar como verificada»** en **«Revisión semanal de supervisores (jueves …)»**. Queda guardado su correo y la hora. Si hay revisiones de semanas anteriores sin verificar, cada una aparece por separado con su jueves.

---

## 6. Qué hacer según el semáforo

| Semáforo | Eficiencia | Acción sugerida | Cómo documentarlo |
|----------|-----------|-----------------|-------------------|
| **Verde** | 85 % o más | **Reconocimiento.** Destaque lo que hace bien y úselo como ejemplo en el huddle. | Acción: *Reconocimiento* |
| **Amarillo** | 70 % a 84 % | **Retroalimentación.** Revise con él las tareas tardías o no cumplidas; acuerden un ajuste concreto. | Acción: *Retroalimentación* + compromiso |
| **Rojo** | menos de 70 % | **Plan de mejora.** Si se repite en 2 ciclos seguidos, o hay incumplimientos graves, **escalamiento** (Dirección Administrativa / RR. HH. según el procedimiento interno). | Acción: *Plan de mejora* o *Escalamiento* + compromiso con fecha |

Un solo ciclo en rojo no basta para escalar: revise el contexto y la tendencia.

---

## 7. Tendencia mensual

1. El primer día hábil del mes abra **Eficiencia supervisores** y consulte los ciclos del mes anterior (máximo 14 días hábiles por consulta; haga dos consultas si hace falta).
2. Compare la eficiencia de cada supervisor ciclo a ciclo: ¿mejora, se mantiene o baja?
3. Lleve los resultados a la **evaluación trimestral** (pestaña **Eval. supervisor**), que es la evaluación formal.

---

## 8. Lo que conviene considerar (justicia y riesgos)

1. **Ausencias del supervisor** (vacaciones, incapacidad, permisos). Un día sin registros **no cuenta** por defecto, pero si el supervisor hizo trabajo sin registrarlo, no aparece. Confirme con la programación de turnos antes de concluir.
2. **Turnos distintos.** Las horas límite (07:00, 07:10, 12:00, 17:30, 18:00) suponen un turno diurno. Un supervisor de tarde quedaría «vencido» en la apertura. Verifique el turno.
3. **Caídas de planta, del Bridge o de SIAC.** Si no se pudo registrar, no es ineficiencia del supervisor. Revise Incidentes y anótelo en el comentario.
4. **Carga desigual por turno o cola.** Un supervisor con más colaboradores o más llamadas tiene menos tiempo para QA. Compare con el volumen (KPI semanal).
5. **Tareas de equipo no atribuibles.** Cortes de planta, solicitudes de pausa y cobertura del equipo no se cargan a un supervisor. No las use para evaluar a una persona.
6. **Marcas manuales autodeclaradas** («Ya las revisé», informe y KPI del jueves). El supervisor declara que lo hizo. **Verifíquelas** con QA, coaching y el informe reales.
7. **Calibración entre supervisores.** Si varios supervisores evalúan, compare sus criterios para que las diferencias no vengan del evaluador.
8. **Confidencialidad.** La evaluación la ven solo la jefatura y administración. Compártala con el supervisor en privado.
9. **Evitar QA superficiales.** Si el indicador premia «hacer 3 QA a tiempo», puede incentivar evaluaciones rápidas. Revise la calidad del QA (evidencia, hechos observados) y no solo la cantidad.
10. **Revisar las horas límite.** Cada trimestre confirme con los supervisores que las horas siguen siendo realistas.
11. **Pocos datos.** Con pocos días en turno el porcentaje es poco confiable. Mire la columna «Días en turno».

---

## 9. Problemas frecuentes

| Situación | Qué hacer |
|-----------|-----------|
| Un supervisor aparece «sin registro hoy» y sí estaba trabajando | Pídale que guarde la apertura en Piso. Revise si su turno empieza más tarde. |
| Falta un índice o hay un aviso amarillo | Pida a TI desplegar índices o reglas (manual técnico de despliegue). |
| No aparece la pestaña «Eficiencia supervisores» | Su usuario no tiene rol JEFE_CC, ADMIN o ROOT. |
| «No se pudo guardar la evaluación» | Revise su conexión y que su rol sea JEFE_CC, ADMIN o ROOT; vuelva a intentarlo. |

---

## 9a. Quitar una alerta que ya no se puede corregir

Algunas alertas vencidas ya no se pueden resolver después: por ejemplo, la apertura de **Piso** de un día anterior, porque Piso no tiene campo para elegir la fecha de trabajo (se llena en tiempo real). La alerta es correcta y el resultado queda en el reporte, pero la jefatura puede **quitarla de la vista** para que no siga apareciendo en rojo.

**Qué puede quitar** (solo ROOT, ADMIN y JEFE_CC; el supervisor **no** puede quitar sus propias alertas):

| Dónde | Botón |
|-------|-------|
| Lista «Pendientes» de hoy, en una tarea **vencida** (incluidas las revisiones semanales del jefe) | «Quitar alerta» en la fila de la tarea |
| «Supervisores que requieren atención» → «Hoy, en vivo» | «Quitar alerta» junto a cada tarea vencida del supervisor |
| «Supervisores que requieren atención» → «Último ciclo cerrado (jue–mié)» | «Quitar alerta» junto al supervisor (quita la alerta del ciclo completo) |
| «Eficiencia supervisores» → «Ver detalle» | «Quitar alerta» en una tarea **tarde** o **no cumplida** de cualquier día del rango (aquí puede quitar el piso de un día pasado) |

**Cómo:** pulse «Quitar alerta», elija un **motivo obligatorio** (No se registró en la fecha y ya no se puede corregir · Ausencia, permiso, incapacidad o vacaciones del supervisor · Falla de planta, Bridge o SIAC · Turno u horario distinto al supuesto · Otro) y escriba un comentario (obligatorio si el motivo es «Otro»). Pulse «Quitar alerta» para guardar.

**Qué pasa:**
- La alerta desaparece de «Pendientes», de la franja superior y de los contadores, para todos (también para el supervisor).
- En «Eficiencia supervisores» la tarea **conserva su resultado** (no cumplida o tarde): **no** pasa a cumplida y los porcentajes no cambian. En el detalle aparece «Alerta quitada por <jefe> el <fecha hora>: <motivo>» y la columna «Alertas quitadas» cuenta cuántas hay por supervisor.
- «Descargar CSV» en «Eficiencia supervisores» incluye una fila por tarea y día con las columnas de la alerta quitada (quién, cuándo, motivo y comentario), para el reporte.
- Queda guardado quién la quitó, cuándo, la tarea, el supervisor, la fecha y el motivo (colección `ccAlertasQuitadasSup`). Nadie puede borrar ese registro salvo ROOT.

**Reactivar:** en «Pendientes», la jefatura puede abrir «Ver alertas quitadas por la jefatura» y pulsar «Reactivar» para que la alerta vuelva a mostrarse. Queda el rastro.

---

## 10. Supuestos abiertos (confirmar con la jefatura)

1. La revisión semanal aparece el jueves y **vence el jueves a las 15:00**. Después de esa hora se pone roja, pero sigue visible («Vencida desde el jueves … a las 15:00») y se arrastra a los días y semanas siguientes hasta que el jefe la marque como verificada. Se muestran como máximo 8 semanas hacia atrás, y nunca antes del jueves 10/12/2026 (cuando se publicó la función).
2. El aviso «sin registro hoy» se muestra desde las **12:00**.
3. El periodo cerrado es el **último ciclo jueves–miércoles**.
4. Los umbrales 70 % / 85 % son los de Mantenimiento → Operativo.
5. La evaluación documentada **no es visible para el supervisor** en SIAC; la jefatura se la comunica.
6. Las horas límite son las del turno diurno.

---

## 11. Historial de cambios

| Versión | Fecha | Cambio |
|---------|-------|--------|
| 1.2 | 2026-12-09 | «Quitar alerta» (solo jefatura) con motivo obligatorio; la tarea conserva su resultado en eficiencia y queda la marca «Alerta quitada por …»; CSV de eficiencia con las alertas quitadas. |
| 1.1 | 2026-12-08 | La revisión semanal del jefe vence el jueves a las 15:00 y se pone roja, pero no desaparece: sigue visible y se arrastra a los días y semanas siguientes hasta que la verifica. |
| 1.0 | 2026-12-08 | Primera versión: alertas de jefatura, revisión semanal del jueves, lectura de eficiencia, acciones por semáforo y consideraciones de justicia. |
