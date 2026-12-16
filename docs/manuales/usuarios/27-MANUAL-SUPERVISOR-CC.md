# Manual del Supervisor de Call Center 130

**Código referencia:** SUP-MAN-027  
**Tipo:** Usuario  
**Módulo:** Supervisión → Call Center (`/supervision`)  
**Audiencia:** SUPERVISOR_CC (en especial quien recién inicia), JEFE_CC  
**Versión:** 1.13  
**Estado:** Vigente  
**Última actualización:** 2026-12-14  

> **Cómo usar este manual.** Está escrito para una persona que nunca ha supervisado un call center. Cada tarea dice **qué es**, **por qué importa**, **dónde está** (ruta exacta en SIAC), **qué hacer paso a paso**, **qué revisar** y **qué hacer si algo sale mal**. Si tiene prisa, vaya directo a la [checklist diaria imprimible](#22-checklist-diaria-imprimible).
>
> En cada pestaña de Supervisión hay un recuadro azul **«¿Qué hago aquí?»** con el resumen de la tarea y un enlace a la sección de este manual.

---

## 1. Antes de empezar: qué es ser supervisor del 130

El supervisor **no atiende la cola de forma permanente**. Su trabajo es que el equipo atienda bien y a tiempo. Para eso tiene cinco responsabilidades:

| # | Responsabilidad | En SIAC se ve en… |
|---|-----------------|-------------------|
| 1 | **Disponibilidad del equipo:** que haya gente en línea cuando entran las llamadas (pausas controladas). | Agente activo, campanita, Reporte de pausas, KPI semanal |
| 2 | **Calidad:** escuchar llamadas, evaluarlas y dar retroalimentación. | QA / Monitoreo, Coaching |
| 3 | **Desarrollo y disciplina:** acompañar a quien no mejora (cumplimiento y PIP). | Cumplimiento, PIP |
| 4 | **Continuidad del turno:** abrir, vigilar y cerrar el turno; registrar fallas. | Piso, Incidentes |
| 5 | **Informar:** dejar evidencia y entregar el informe semanal a la jefatura. | Informe Semanal, Gestión de supervisión |

**Regla de oro:** *lo que no está registrado en SIAC, no ocurrió.* La jefatura y la Dirección Administrativa revisan la supervisión con los registros del sistema (memorando DA-RM-254-INT-2026). Por eso cada acción suya (autorizar una pausa, evaluar una llamada, dar coaching, abrir el turno) debe quedar guardada en SIAC.

**Su trabajo se mide** en la pestaña **Gestión de supervisión** (ver [sección 20](#20-gestion-de-supervision-como-se-mide-su-trabajo)).

---

## 2. Cómo entrar a Supervisión

1. Use **Google Chrome** en un equipo conectado a la **red del Ministerio** (necesario para la planta telefónica).
2. Abra SIAC e inicie sesión con su cuenta institucional.
3. En el menú superior pulse **Supervisión**.
4. Si su perfil también ve Toma Turno, pulse el botón **Call Center**.
5. Verá la fila de pestañas: *Pendientes* (se abre primero), *Agente activo, Reporte de pausas, Admin. de pausas, Productividad, Informe Semanal, Informe estadístico DA, Solicitudes de inspección, KPI semanal, QA / Monitoreo, Coaching, Cumplimiento, PIP, Piso, Incidentes, Gestión de supervisión, Tablero* (la jefatura ve además *Eficiencia supervisores* y *Eval. supervisor*).
6. Arriba a la derecha está el botón **Manual del supervisor**, que abre este documento.

**Deje SIAC abierto en Supervisión toda la jornada.** Mientras su sesión esté abierta, SIAC toma los datos de la planta cada 15 minutos (ver [sección 19](#19-extension-bridge-1-5-0-y-capturas-de-planta)).

**Si algo sale mal:** si no ve la pestaña Supervisión o Call Center, su usuario no tiene el rol `SUPERVISOR_CC`; pida a la jefatura que lo revise en Mantenimiento → Usuarios.

---

## 3. Rutina diaria con horario

Horario de referencia del 130. Ajuste las horas a su turno, pero **no se salte ningún paso**. La pestaña **Pendientes** ([sección 24](#24-pendientes-del-supervisor-alertas-con-hora-limite)) le muestra en vivo qué falta de esta tabla y pone en rojo lo que ya pasó de hora.

| Hora | Qué hacer | Dónde (pestaña → botón) |
|------|-----------|-------------------------|
| 06:45 – 07:00 | Llegar, encender equipo, abrir SIAC en **Supervisión → Call Center**. Verificar extensión Bridge. | [Sección 19](#19-extension-bridge-1-5-0-y-capturas-de-planta) |
| 07:00 | **Apertura de turno:** asistencia + checklist de 6 puntos. | Piso → «Guardar apertura / huddle» |
| 07:00 – 07:10 | **Huddle** (reunión breve, máx. 10 min) con un solo foco del día. | Piso (mismo formulario) |
| Todo el día | **Responder solicitudes de pausa en menos de 5 minutos.** | Campanita o Agente activo → «Autorizar» / «Rechazar» |
| Cada 15–30 min | Mirar Agente activo: excesos en rojo, llamadas fantasma. | Agente activo → «Finalizar» / «Cerrar» |
| 06:00, 09:00, 13:00, 15:00, 18:00 | **Cortes fijos de planta.** Mirar el resultado y la franja perdida. | KPI semanal → «Planta · último corte del día vs umbrales» |
| 08:30 – 11:45 | **3 monitoreos QA en la mañana** (antes de las 12:00), a 3 colaboradores distintos. | QA / Monitoreo → «Guardar evaluación» |
| 11:45 – 12:00 | Revise en Gestión de supervisión → «Calidad por colaborador» quién falta en la mañana. | Gestión de supervisión |
| Mismo día del QA | **Retroalimentación** a quien no aprobó. | Coaching → «Guardar coaching» |
| Si el servicio sale de verde | **Flash intradía** (y, si es una falla concreta, incidente). | Piso → «Registrar flash»; Incidentes → «Registrar incidente / comentario» |
| 13:00 – 14:00 | Revisar avance de gestiones y pausas de la mañana. | Productividad; Reporte de pausas |
| 13:30 – 17:30 | **3 monitoreos QA en la tarde** (después de las 12:00), a los 3 colaboradores que no se monitorearon en la mañana. | QA / Monitoreo → «Guardar evaluación» |
| 17:30 – 18:00 | Confirmar que **cada colaborador activo recibió su monitoreo del día**; coaching pendiente. | Gestión de supervisión → «Calidad por colaborador» |
| 18:00 | Verificar que se tomó el corte de las 18:00. | KPI semanal → «Planta · último corte del día vs umbrales» |
| Antes de salir | **Cierre de turno** con handover; cerrar incidentes resueltos. | Piso → «Guardar cierre»; Incidentes |
| Antes de salir | Revisar su propio avance. | Gestión de supervisión |

**Ejemplo de un día bien supervisado:** apertura 07:02; 14 pausas respondidas con promedio 1:40; 3 evaluaciones QA en la mañana y 3 en la tarde (los 6 colaboradores, uno cada uno); 1 coaching por un QA de 72; 1 flash a las 10:15 porque se perdieron 4 llamadas en la franja 10:00; cierre 18:55 con handover.

---

## 4. Rutina semanal (corte jueves a miércoles)

La semana operativa del 130 va **de jueves a miércoles**. El informe se entrega el **jueves**.

| Día | Tarea | Dónde |
|-----|-------|-------|
| Jueves en la mañana | Generar y revisar el **Informe Semanal** de la semana cerrada. | Informe Semanal → «Jue–Mié cerrada» → «Descargar PDF» |
| Jueves | Revisar el KPI de la semana cerrada y quiénes quedaron bajo KPI. | KPI semanal → «Jue–Mié cerrada» |
| Jueves | Revisar su índice de la semana cerrada y exportarlo. | Gestión de supervisión → «Jue–Mié cerrada» → «Exportar PDF» |
| Cada día | Ver en **Calidad por colaborador** quién está pendiente de monitoreo hoy y la cuadrícula colaborador × día. | Gestión de supervisión → «Calidad por colaborador» |
| Miércoles | Confirmar que cada día hábil se cumplieron los 3 monitoreos de la mañana y los 3 de la tarde, que cada colaborador activo recibió su monitoreo diario y que no hay retroalimentación pendiente. Registrar en Incidentes los comentarios para el informe. | Gestión de supervisión; Incidentes |

---

## 5. Rutina mensual

1. **Primer día hábil del mes:** en Gestión de supervisión pulse **«Mes actual»** el último día del mes anterior (o elija las fechas) y exporte el PDF del mes como evidencia.
2. Revise los **PIP** que vencen en el mes y pida a la jefatura su cierre.
3. Revise el **Reporte de pausas** del mes con «Mes actual» → filtro «Solo con exceso de tiempo» y converse con los reincidentes (coaching).
4. Apoye a la jefatura con los datos del **Informe estadístico DA** (cuadros mensuales).

---

## 6. Agente activo: ver al equipo en vivo

**Qué es:** la pantalla en vivo del equipo: quién está en pausa, en correo o buzón, quién está en llamada y las solicitudes de pausa pendientes.  
**Por qué importa:** si hay pocas personas en línea, las llamadas se pierden aunque la ocupación sea baja.  
**Dónde:** Supervisión → Call Center → pestaña **Agente activo**.

**Paso a paso**

1. Arriba aparece el bloque **«Solicitudes de pausa pendientes de autorización (N)»** cuando alguien pidió un descanso. Respóndalo de inmediato (ver [sección 7](#7-autorizar-o-rechazar-pausas-bolsa-de-descanso-de-30-minutos)).
2. En **«Agentes activos · Call Center»** revise cada fila: *Agente, Estado, Tipo / Detalle, Inicio, Tiempo / Límite*.
3. Si en «Tiempo / Límite» aparece **(+mm:ss)** en rojo, la pausa se excedió:
   1. Vaya con la persona o llámela.
   2. Si ya regresó y olvidó cerrar, o no puede hacerlo, pulse **«Finalizar»** en su fila. Queda registrado que **usted** la cerró (eso cuenta como pausa gestionada en su índice).
4. En **«En llamada ahora»** verá las llamadas abiertas en SIAC. Si una lleva demasiado tiempo y la persona ya no está en llamada (fantasma porque la planta no envió FIN), pulse **«Cerrar»** o **«Cerrar todas las activas»**.
5. En **«Equipo · gestiones del día»** compare cuántas gestiones lleva cada uno.

**Qué revisar:** nadie con exceso sin atender; no más de 2 personas en pausa a la vez en horas pico; ninguna llamada fantasma.

**Si algo sale mal:** si la lista no se actualiza, recargue con **Ctrl+F5**. Si una persona aparece «En Correo» pero está en llamada, pídale que cierre el estado en su escritorio.

---

## 7. Autorizar o rechazar pausas (bolsa de descanso de 30 minutos)

**Qué es:** cada colaborador tiene una **bolsa de 30 minutos diarios de descanso**, que puede usar en fracciones (por ejemplo 5 + 5 + 10 + 10). Al pedir el descanso escribe **«¿Cuántos minutos durará el descanso?»** (de 1 hasta lo que le queda). **Cada descanso necesita su autorización**, aunque sea de 5 minutos.  
**Por qué importa:** usted decide cuándo puede salir alguien sin dejar la cola sin gente. Su **tiempo de respuesta** se mide (meta: 5 minutos o menos).  
**Dónde:** la **campanita** (arriba, en cualquier pantalla) o Supervisión → Call Center → **Agente activo** → bloque «Solicitudes de pausa pendientes de autorización». También en **Admin. de pausas**.

**Paso a paso**

1. Llega la solicitud. Verá algo como **«Solicita 5 min (restan 25:00 de 30)»**.
2. Mire cuántas personas hay en línea y si hay llamadas en espera (Agente activo / Tablero).
3. Decida:
   - **Autorizar:** pulse **«Autorizar»**. El reloj de la pausa empieza en ese momento.
   - **Rechazar:** pulse **«Rechazar»**, escriba el motivo (por ejemplo «cola alta, intente en 10 min») y acepte. **No se descuentan minutos.**
4. Mientras está en pausa, vigile el tiempo en Agente activo. Si se excede, actúe como en la [sección 6](#6-agente-activo-ver-al-equipo-en-vivo).

**Reglas que debe conocer**

- El contador y el exceso se miden contra **los minutos que pidió**; de la bolsa se descuenta **lo que realmente usó** (si pide 5 y usa 3, le quedan 27).
- Una solicitud **pendiente** no gasta minutos; las **rechazadas** y **canceladas** tampoco.
- Nadie puede pedir otro descanso mientras tenga uno pendiente o en curso.
- Cuando se acaban los 30 minutos, SIAC le muestra «Ya usaste tus 30 minutos de descanso de hoy».
- Usted (supervisor) y la jefatura inician sus propias pausas sin pedir autorización.
- **Alimentación y descanso obligatorios no se suspenden** por picos (Código de Trabajo); lo que se ajusta es **cuándo**.

**Si algo sale mal:** «La solicitud ya fue resuelta o cancelada por el colaborador» significa que otro supervisor respondió o la persona canceló: no haga nada. Si alguien no regresa, use **Admin. de pausas → «Forzar cierre»** y escriba el motivo.

---

## 8. La campanita de alertas

**Qué es:** el ícono de campana en la barra superior de SIAC. Muestra las solicitudes de pausa pendientes y otras alertas.  
**Dónde:** arriba a la derecha, en cualquier pantalla.

1. Cuando hay una solicitud, la campanita muestra un número. Púlsela.
2. En la lista **«Alertas»** cada solicitud trae **«Autorizar»** y **«Rechazar»**. Úselos igual que en la sección 7.
3. **«Ver en Supervisión»** lo lleva a la pantalla completa. **«Marcar leídas»** limpia las alertas informativas (no resuelve pausas).

**Consejo:** aunque esté en otra pantalla (por ejemplo evaluando un QA), la campanita le avisa. No deje solicitudes esperando: si la persona cancela por cansancio de esperar, eso aparece en el panel de la jefatura como *solicitud cancelada esperando*.

---

## 9. Reporte de pausas

**Qué es:** el historial de pausas y estados (Correo/Buzón) con duración, límite y exceso.  
**Dónde:** Supervisión → Call Center → **Reporte de pausas**.

1. Elija **Desde** y **Hasta** o un acceso rápido: **Hoy**, **Últimos 7 días**, **Mes actual**.
2. Si quiere, elija un **Colaborador** y una **Pausa / Estado**.
3. En **Filtro adicional** elija **Solo con exceso de tiempo** para ver los excesos.
4. Revise el resumen por colaborador (Reg., Pausas, Correo/Buzón, Exced., Tiempo total).
5. Para entregar a la jefatura: **«Exportar Excel»** o **«Exportar PDF»**.

**Qué revisar:** quién se excede con frecuencia (más de 2 veces en la semana = coaching), descansos de 30 min completos tomados de una sola vez en hora pico.

---

## 10. KPI semanal

**Qué es:** la meta diaria de gestiones por colaborador y la demanda real que trae la planta telefónica.  
**Dónde:** Supervisión → Call Center → **KPI semanal**.

**Cómo se calcula la meta (KPI exigido por colaborador):**  
`KPI = el mayor entre (llamadas entrantes ÷ días hábiles ÷ colaboradores evaluados) y el piso`.  
Valores por defecto: **colaboradores evaluados = 6**, **piso = 35** gestiones al día. Ejemplo: 1,359 llamadas ÷ 5 días ÷ 6 = **45.3** → como es mayor que 35, la meta es 45.3.

**Paso a paso**

1. Pulse **«Jue–Mié en curso»** (o **«Jue–Mié cerrada»** para la semana pasada) y luego **«Consultar»** si cambió fechas.
2. Lea la tarjeta **«KPI exigido por colaborador»**.
3. Si hoy trabajan más o menos de 6 personas, cambie **«Colaboradores evaluados»** (o el **«Piso»**) y pulse **«Recalcular»**. Ese cambio **solo vale para su sesión**; para volver pulse **«Restablecer valores guardados»**. Los valores permanentes los cambia la jefatura en Mantenimiento → Operativo → «Umbrales KPI Call Center».
3a. **Aplicar a los colaboradores (solo jefatura: ROOT, ADMIN, JEFE_CC):** junto a «Recalcular» está **«Aplicar recálculo»**. Abre una confirmación con los valores anteriores y nuevos y el ciclo Jue–Mié. Al confirmar, el divisor y el piso quedan guardados para **todos los colaboradores** (su KPI exigido, el KPI semanal y el Informe Semanal). Queda un historial con quién lo aplicó, cuándo y los valores anteriores y nuevos («Ver historial de aplicaciones»). Si los valores ya estaban aplicados, no se guarda nada nuevo.
3b. **Ciclo semanal y avance automático:** el KPI usa el ciclo **jueves a miércoles**. El ciclo elegido al aplicar (o cualquier rango consultado) vale desde la aplicación hasta antes del **siguiente jueves**; desde ese jueves el KPI de los colaboradores, y los periodos por defecto de KPI semanal e Informe Semanal, avanzan solos al **último ciclo cerrado**. El divisor y el piso aplicados siguen vigentes hasta la próxima aplicación: solo el ciclo avanza. El ciclo guardado en el historial queda como dato de auditoría.
3c. **Aplicar a mano cuando haga falta:** «Recalcular» y «Aplicar recálculo» están disponibles cualquier día. La jefatura puede elegir cualquier ciclo Jue–Mié o rango, recalcular y aplicar; la aplicación manual surte efecto de inmediato (nuevo divisor y piso, y el ciclo elegido hasta el siguiente jueves) y luego continúa el avance automático.
4. Tabla **«Demanda real por día · planta vs SIAC»**: compare *Entrantes planta* con *Llamadas SIAC*. La columna **Faltantes** son llamadas contestadas en planta que no quedaron registradas en SIAC: converse con el equipo sobre el registro.
5. Tabla **«Demanda perdida por franja · disponibilidad»**: cada franja de 15 min con llamadas no contestadas. Si dice **«Sin agentes disponibles»**, en ese momento faltó gente en línea (pausas o desconexión). **Esa es la señal para reaccionar** (flash, regresar a alguien de pausa, no autorizar más descansos en esa hora).
6. Tabla **«Planta · último corte del día vs umbrales»**: TMO, NS %, Acc %, Ocup %. Si dice **«Muestra baja»**, el corte tiene menos de 20 llamadas y no se marca alerta (es normal a las 06:00).
7. Tabla **«Agentes · gestiones y llamadas en el rango»**: compare **Prom/día** con **Meta ajustada**. La meta ajustada solo baja por **Capacitación, Misión Oficial o Clínica** autorizadas (proporcional a una jornada de 8 horas). Descanso, Alimentación y Baño **no** la bajan.
8. Si necesita los datos: **«Export CSV»**.

**Si algo sale mal:** si dice «Aún no hay capturas de 15 min en el rango», nadie de jefatura/supervisión tuvo SIAC abierto con la extensión 1.5.0 en la red del Ministerio. Ver [sección 19](#19-extension-bridge-1-5-0-y-capturas-de-planta).

---

## 11. QA / Monitoreo: evaluar una llamada

**Qué es:** la evaluación de calidad de una llamada o correo con **8 criterios ponderados** (saludo 10, necesidad 15, escucha 15, exactitud 25, comunicación 10, resolución 15, registro 5, cierre 5).  
**Por qué importa:** es la principal evidencia de que usted supervisa la calidad. **Meta diaria por supervisor:** **3 monitoreos en la mañana y 3 en la tarde cada día hábil**. Además, **cada colaborador debe recibir al menos 1 monitoreo cada día hábil**. Con 6 colaboradores, 6 monitoreos al día = uno para cada uno, así que las dos reglas se cumplen juntas.

**Antes de evaluar:** arriba del formulario verá el aviso *«Importante: el monitoreo debe realizarse escuchando la llamada completa, desde que inicia hasta que finaliza…»*. Escuche la llamada completa en la planta DMS (Supervisor V3).  
**Dónde:** Supervisión → Call Center → **QA / Monitoreo**.

Si la evaluación es de un correo, léalo completo, de principio a fin. Anote la hora, el teléfono y lo que pasó.

**Paso a paso**

1. En **«Nueva evaluación»** verifique que **Evaluador** sea usted.
2. Elija **«Fecha del evento / gestión»** y **«Agente evaluado»**.
3. Elija el **Canal de contacto** y escriba la **Referencia de gestión** (Nº de teléfono o correo).
4. Complete **Tipo de interacción**, **Resultado** y **Medio**.
5. Califique **los 8 criterios del 1 al 5** (ninguno puede quedar en 0; arrancan en 0 para evitar sesgo). 1 = no cumple, 3 = cumple con detalle menor, 5 = ejemplar.
6. Si hubo un error grave (información incorrecta, trato inadecuado, datos personales…), márquelo en errores críticos o **Alertas de integridad / datos**.
7. Escriba **Hecho observado** (qué pasó, objetivo), **Evidencia** (minuto, frase), **Impacto** y **Observación / recomendación**.
8. Marque **«Confirmo que escuché la llamada completa, de inicio a fin»**. Sin esta casilla no se puede guardar.
9. Pulse **«Guardar evaluación»**. SIAC calcula el puntaje:
   - 90 o más: *Excelente* · 80–89: *Cumplimiento adecuado* (aprobado desde **80**) · 70–79: *Requiere mejora* · menos de 70: *Incumplimiento / intervención*.
   - Recomendación: 86+ seguimiento normal; 75–85 retroalimentación; 60–74 coaching; menos de 60 intervención formal.

**Un solo monitoreo por colaborador por día:** si al elegir el colaborador aparece en rojo *«Este colaborador ya fue monitoreado hoy (folio X, por Y a las HH:MM). Elija otro colaborador para completar la cobertura del día.»*, ese colaborador ya tiene su monitoreo (suyo o de otro supervisor). Elija a otro. SIAC también lo bloquea al guardar.

**Cómo rotar con 6 colaboradores:** en la mañana monitoree a 3 colaboradores distintos y en la tarde a los otros 3. Así cumple 3 + 3 y cada colaborador recibe su monitoreo del día. Al día siguiente puede cambiar el orden (por ejemplo, empezar por quienes quedaron para la tarde).

**Qué revisar:** que el colaborador evaluado aparezca con ✓ en **Gestión de supervisión → Calidad por colaborador → Cobertura por colaborador y día hábil**.

**Ejemplo:** llamada de 6 min sobre cálculo de vacaciones; el agente dio el dato correcto pero no confirmó el nombre ni ofreció otro servicio. Saludo 3, necesidad 4, escucha 4, exactitud 5, comunicación 4, resolución 4, registro 5, cierre 2 → aprobado; retroalimentación informal sobre el cierre.

**Ver un registro guardado:** en la tabla **Registros**, al final de la pestaña, haga clic en la fila o en el folio. Se abre la evaluación completa en solo lectura: puntaje y clasificación, colaborador evaluado, quién evaluó, fechas, origen, criterios con su nivel, incumplimiento crítico, errores críticos, alertas de integridad, hecho observado, evidencia, impacto, observación, la gestión vinculada (con su formulario original) y el **Historial de cambios**. Lo pueden abrir supervisores, jefatura, ADMIN y ROOT.

**Corregir un registro (solo jefatura, ADMIN y ROOT):** dentro del registro abierto pulse **«Editar»**. Puede cambiar los criterios, el incumplimiento crítico, los errores críticos, las alertas de integridad y los textos; el puntaje, la clasificación y la aprobación se recalculan solos. Escriba el **motivo** (de 10 a 500 caracteres) y pulse **«Guardar edición»**. Queda guardado quién editó, cuándo, el motivo y los valores antes y después, y ese historial no se puede modificar ni borrar. No se pueden cambiar el colaborador evaluado, el evaluador, la fecha, la gestión vinculada ni la fecha de guardado, y nadie edita la evaluación de su propia gestión. Si la evaluación está vinculada a una queja que ya tiene resultado de Monitoreo, el puntaje guardado en la queja queda como estaba al registrarlo. El resumen de calidad y los hallazgos repetidos usan siempre la versión corregida.

**Si algo sale mal:** «Evalúe todos los criterios (1–5)» = falta algún criterio. Si no aparece el agente, no tiene rol `AGENTE_CC`/`CORREO_CC` activo: avise a la jefatura.

---

## 12. Coaching: cómo dar retroalimentación

**Qué es:** el registro de la conversación de mejora con el colaborador. **Formal** = sesión programada; **informal** = comentario inmediato.  
**Por qué importa:** evaluar sin retroalimentar no mejora nada. En Gestión de supervisión, cada QA no aprobado (o con coaching requerido) queda **«Retroalimentación pendiente»** hasta que exista un coaching del colaborador.  
**Dónde:** Supervisión → Call Center → **Coaching**.

**Cómo conversar (modelo de 5 pasos, 10–15 min, en privado):**

1. **Abrir con lo positivo:** una fortaleza concreta de la llamada.
2. **Hecho objetivo:** «En la llamada de las 10:20, al cerrar no confirmó el nombre del usuario».
3. **Brecha e impacto:** qué se esperaba y qué efecto tiene en el ciudadano.
4. **Acuerdo:** pregunte cómo lo haría diferente; acuerden una acción concreta.
5. **Compromiso y seguimiento:** que el colaborador lo diga con sus palabras; fije fecha para revisar.

**Paso a paso en SIAC**

1. En **«Nueva sesión»** elija **Fecha sesión**, **Agente** y **Tipo** (Formal / Informal).
2. Elija el **Origen** (Monitoreo QA, KPI, Queja ciudadano, Observación piso, Escucha planta).
3. En **Periodo QA desde / hasta** verá los QA del agente: **marque el QA que origina la sesión** (así queda vinculado).
4. Elija **Criterios QA en foco** y **Motivo**.
5. Escriba **Hecho objetivo**, **Brecha**, **Comportamiento esperado**, **Causa**, **Fortalezas** y **Mejoras**.
6. Escriba la **Acción de mejora** y el **Compromiso del agente** (con las palabras del colaborador) y la **Fecha seguimiento**.
7. Pulse **«Guardar coaching»**.

**Meta:** 3 sesiones por semana (editable por la jefatura) y **ninguna retroalimentación pendiente**.

**Si algo sale mal:** «Sin QA en el periodo» → amplíe las fechas o registre primero el QA.

---

## 13. Cumplimiento

**Qué es:** verificación de cumplimiento institucional y acción correctiva cuando el coaching no fue suficiente o hay un incumplimiento de norma.  
**Dónde:** Supervisión → Call Center → **Cumplimiento**.

1. Elija **Agente**, **Tipo de servicio**, **Dirección** y **Área**.
2. Marque cada punto **Cumple / No cumple / N/A**.
3. Indique **Tipo de incumplimiento**, **Gravedad** (Baja / Media / Alta), **Evidencia**, **Acción requerida** y **Fecha límite**.
4. Pulse **«Guardar cumplimiento»**. Si hace falta una acción de piso, use **«Abrir acción»**.

Para el detalle de cada campo vea el [Manual detallado de operación CC](26-SUPERVISION-OPERACION-CC-DETALLE.md).

---

## 14. PIP: plan de mejora de 30 días

**Qué es:** un plan formal de 30 días cuando, después de **coachings documentados**, el colaborador no mejora. Flujo: QA → Coaching → Cumplimiento → PIP.  
**Dónde:** Supervisión → Call Center → **PIP**.

1. Elija el **Agente**. SIAC muestra sus coaching, QA y cumplimientos del mes: **márquelos** como respaldo (si no hay coaching, primero regístrelo).
2. Escriba el diagnóstico y agregue objetivos medibles con **«+ Objetivo»** (texto, línea base, meta, fuente; puede asociarlo a un criterio QA).
3. Pulse **«Abrir PIP 30 días»**.
4. Durante los 30 días: evalúe con QA y dé coaching de seguimiento cada semana.
5. Al vencer, **pida a la jefatura que lo cierre** (Cumplió / Parcial / No cumplió). El supervisor abre; solo JEFE_CC / ADMIN cierran.

**En su índice:** un PIP «activo» con fecha fin vencida cuenta como **vencido**. Avise a la jefatura antes de la fecha fin.

---

## 15. Piso: apertura, flash y cierre de turno

**Qué es:** la disciplina del turno en tres momentos.  
**Dónde:** Supervisión → Call Center → **Piso**. Primero elija el **Turno** (Matutino, Vespertino o Nocturno).

**A. Apertura + huddle (al iniciar el turno)**

1. Escriba **Programados, Presentes, Ausentes, Retardos**.
2. Califique los 6 puntos como **Funcional** o **No funciona**: cierre del turno anterior, cobertura, telefonía/planta DMS, SIAC + Bridge, grabación de planta, agentes logueados.
3. Huddle (máx. 10 min): **Foco del día** (una sola conducta observable), **Resultado ayer**, **Reconocimiento**, **Comunicados**.
4. Pulse **«Guardar apertura / huddle»**.

**B. Flash intradía (cuando el servicio sale de verde)**

1. Elija el **Estado**: verde, amarillo, naranja, rojo o cierre.
2. Escriba **Señal / causa breve**, **Acciones tomadas** y **Próxima actualización**.
3. Pulse **«Registrar flash»**.
4. Si hay una falla concreta (planta, SIAC, electricidad, personal), regístrela también en **Incidentes**.

> Un flash o un incidente registrado poco después de una franja con llamadas perdidas cuenta como **reacción ante alerta** en su índice.

**C. Cierre de turno (antes de salir)**

1. Indique las **escuchas en vivo** realizadas (mínimo recomendado 3).
2. Califique los 6 puntos de cierre (casos pendientes, sin llamadas abiertas en SIAC, métricas del turno, coachings e incidentes del día, handover, clean desk).
3. Escriba el resumen y el **Handover al siguiente turno**.
4. Pulse **«Guardar cierre»**. Con apertura y cierre el checklist queda **completo** (vale 1 día completo en su índice; solo apertura vale medio).

---

## 16. Incidentes

**Qué es:** la bitácora de fallas y los comentarios que alimentan automáticamente el Informe Semanal del jueves.  
**Dónde:** Supervisión → Call Center → **Incidentes**.

1. Elija una plantilla (por ejemplo «Incidente técnico / falla»).
2. Complete **Fecha incidencia / reporte**, **Servicios afectados**, **Prioridad / Severidad** (P1 crítico … P4 bajo), **KPI afectado**, **Turno**, **Alcance / Agente involucrado**.
3. Escriba **Descripción**, **Acción inmediata / Seguimiento**, **Afectación** e **Impacto en métricas**; indique si **¿Requiere escalamiento?**.
4. Si debe ir en el informe, marque **«Incluir en la sección Comentarios del Informe»**.
5. Pulse **«Registrar incidente / comentario»**.
6. Cuando se resuelva, cambie el estado hasta **cerrado** escribiendo la causa raíz y la solución. **Meta: cerrar en 72 horas o menos.**

**Ejemplos:** caída de la planta 10:05–10:40 (TEL, P2); dos agentes sin diadema (OPS, P3); corte eléctrico (ELE, P1).

---

## 17. Informe Semanal

**Qué es:** el informe oficial del ciclo jueves a miércoles: planta telefónica, gestiones SIAC, pausas e incidentes.  
**Dónde:** Supervisión → Call Center → **Informe Semanal**.

1. Pulse **«Jue–Mié cerrada»**.
2. Revise **1. Información según Planta Telefónica**. Si no cargó, pulse **«Actualizar»**; si sigue sin datos, use **«Completar / ajustar datos»**, escriba los valores y pulse **«Guardar valores»**.
3. Revise las gestiones por zona y por colaborador, **3. Estadístico de Pausas y Estados de Calificación** y los comentarios de Incidentes y Piso.
4. Pulse **«Descargar PDF»** (o **«Descargar Excel»**) y envíelo a la jefatura el jueves.
5. Al final del informe aparece la sección **5. Quejas** (también al final del PDF y en una hoja «Quejas» del Excel): el **total de quejas** de la semana, una tabla **por dirección denunciada** (cantidad y %), una tabla **por motivo** (cantidad y %) y el **detalle** de cada queja (fecha y hora, ticket, dirección, motivos, canal/servicio, colaborador, **resumen del usuario y comentario del colaborador completos, sin recortes**, y el **estado de revisión** de calidad; ver sección 26). Una queja con varios motivos cuenta en cada motivo. La dirección es el campo «Dirección denunciada» del Buzón de quejas; si está vacío sale «Sin dirección» (queja capturada antes de que fuera obligatoria). En los comentarios se ocultan teléfonos, correos y documentos; las extensiones internas de 4 dígitos no se ocultan.

**Nota:** SIAC todavía no registra quién descarga el informe; por eso en Gestión de supervisión aparece como «No disponible». Envíe el PDF por correo para que quede constancia.

---

## 18. Otras pestañas de consulta

- **Productividad:** gestiones por colaborador en el día o rango. Revísela a media mañana y a media tarde.
- **Informe estadístico DA:** cuadros mensuales para la Dirección Administrativa; lo prepara la jefatura ([manual 24](24-INFORME-ESTADISTICO-DA-CC.md)).
- **Solicitudes de inspección:** detalle de solicitudes derivadas desde el 130 ([manual 25](25-SOLICITUDES-INSPECCION-CC.md)).
- **Consulta de gestiones:** pantalla vacía hasta que escribe un dato en el **único cuadro de búsqueda** y pulsa «Consultar». El tipo se detecta solo y debajo del cuadro aparece «Buscando por: …»:
  - Empieza con «@» → **colaborador**: `@nombre` busca las gestiones que registró ese colaborador (correo `«nombre» seguido del dominio institucional`; si escribe el correo completo tras la «@», se usa tal cual). Si lo que sigue a la «@» es un documento o ticket (`@00000000-0`, `@PAS-…`, `@CC_…`), se busca ese documento o ticket.
  - Contiene «@» con texto antes → **correo**.
  - Ticket `CC_…` → **ticket**.
  - DUI (`########-#` o 9 dígitos) o documento con tipo `PAS-…`/`RES-…`/`DCA-…` → **documento**. 9 dígitos se toma como DUI: el teléfono local tiene 8 dígitos y con 503 tiene 11.
  - Solo números (se ignoran espacios, guiones, «+» y paréntesis) → **teléfono**. La búsqueda encuentra el número guardado con 8 dígitos (antiguo) y con 503 (nuevo), y los internacionales con su código de país. Muestra las 50 gestiones más recientes. Al hacer clic en una fila se abre el detalle con la misma estructura del formulario de captura: arriba el ticket, la fecha y hora, el servicio, el canal, el colaborador, el usuario, el documento, el id de la llamada de la planta y, si la gestión lo tiene, «Tiempo de captura» (mm:ss); debajo, solo las secciones que ese servicio usa y solo los campos con dato (no se muestran campos vacíos):
  - **Asesoría / solicitud de trámite:** trámites y motivos de la consulta (varios, como etiquetas). Si el trámite es Solicitud de Inspección, muestra el tipo de solicitud y los motivos que justifican, sin empresa.
  - **Solicitud de inspección:** trámite, tipo de solicitud y motivos, datos del denunciante (o la nota de denuncia anónima) y empresa denunciada.
  - **Conmutador:** tipo de llamada y, en transferencias, la extensión destino. Los comentarios solo existen si el tipo de llamada es OTRO; en los demás casos el formulario guarda un texto automático («Conmutador · …») que no se muestra como comentario.
  - **Buzón de quejas, centros de recreación y alcaldía municipal:** sus propios datos (sede, área y funcionario; centro; alcaldía, puesto, régimen, años y meses).
  - Además: persona que contactó, seguimiento (estado, oficina, traslados, cita), mensaje del remitente en correos y los comentarios, con sus saltos de línea.

  No muestra totales ni busca por nombre. Consulte solo cuando lo necesite: cada búsqueda gasta cuota; abrir el detalle no gasta más.
- **Admin. de pausas:** pausas en vivo con «Forzar cierre», catálogo de tipos de pausa y bitácora. **No cambie el catálogo** sin instrucción de la jefatura.
  - **Cómo se deciden los excesos (la jefatura lo configura en el Catálogo; ADMIN/ROOT también en Mantenimiento → Pausas):** cada tipo tiene un *modo*. **Por pausa:** cada pausa se compara con su *Tiempo* (p. ej. Baño: 7 min por pausa). **Bolsa diaria:** el *Tiempo* es la bolsa del día (Descanso: 30 min) repartida en fracciones; una fracción excede si dura más que lo que el colaborador pidió o que lo que quedaba de la bolsa. **Cantidad por día:** vacía = sin límite de veces (el baño es un asunto natural y no se limita); si tiene valor, «Al superar la cantidad» decide entre *No permitir* (no deja iniciar) o *Permitir y marcar exceso* (la pausa cuenta como excedida y aparece en rojo en «En vivo»).
  - Los cambios aplican a las pausas que se inicien después de guardar; el historial no se recalcula.
- **Tablero:** la planta en vivo dentro de SIAC (requiere red del Ministerio).

---

## 19. Extensión Bridge 1.5.0 y capturas de planta

**Qué es:** la extensión de Chrome **«MTPS Call Center 130 — Bridge DMS»** lee por dentro la página de desempeño de la planta (sin abrir ventanas) y le pasa los datos a SIAC.  
**Por qué importa:** sin esas capturas no hay demanda real, ni llamadas perdidas por franja, ni alertas de planta en su índice.

**Cómo funciona:** mientras una sesión de **jefatura o supervisión** tenga SIAC abierto en **Supervisión**, en un equipo de la red del Ministerio con la extensión 1.5.0, SIAC captura la planta **cada 15 minutos entre 06:00 y 19:00**, además de los cortes **06, 09, 13, 15 y 18**. Si hay varias sesiones abiertas, solo una captura cada franja. Los colaboradores no consultan la planta.

**Instalar o actualizar (una sola vez por equipo)**

1. Abra `/extensiones/` en SIAC y descargue **MTPS-Chrome-Bridge.zip**.
2. Descomprímalo en la **misma carpeta** donde estaba la versión anterior (o en una carpeta fija si es la primera vez).
3. En Chrome abra `chrome://extensions`, active **Modo de desarrollador** y pulse **«Volver a cargar»** en la extensión (la primera vez: **«Cargar descomprimida»** y elija la carpeta).
4. Verifique que diga versión **1.5.0**.
5. Recargue SIAC con **Ctrl+F5** y deje abierta **Supervisión**.

**Si algo sale mal:** si en KPI semanal o Tablero no hay capturas recientes: (1) confirme que está en la red del Ministerio; (2) revise la versión en `chrome://extensions`; (3) recargue con Ctrl+F5; (4) si persiste, registre un incidente tipo SIAC / Bridge.

---

## 20. Gestión de supervisión: cómo se mide su trabajo

**Qué es:** la pestaña que muestra lo que **usted** hizo en SIAC y lo resume en un **Índice de supervisión de 0 a 100** con semáforo. Es la evidencia de que la supervisión se ejerce.  
**Dónde:** Supervisión → Call Center → **Gestión de supervisión**. El supervisor ve solo su información; la jefatura ve a todos.

**Paso a paso**

1. Elija el período: **«Jue–Mié en curso»** (por defecto), **«Jue–Mié cerrada»**, **«Mes actual»** o fechas y **«Consultar»**.
2. Lea su fila en **«Índice de supervisión por supervisor»** y pulse sobre ella para ver el **Detalle**.
3. En cada tarjeta verá los números, el puntaje y cómo se calcula. «Sin datos» significa que en el período no hubo registros de ese tipo (no le resta).
4. Baje a **«Calidad por colaborador»**: QA del período con puntaje, observaciones y si ya se dio la retroalimentación; el recuadro **«Colaboradores pendientes de monitoreo hoy»** y la cuadrícula **colaborador × día hábil** (✓ = monitoreado, Pendiente, «—» = no estuvo activo); abajo, colaboradores sin evaluación en el período.
5. Para entregar evidencia: **«Exportar PDF»** o **«Exportar CSV»**.

**Componentes y pesos**

| Componente | Peso | Cómo se calcula |
|------------|------|-----------------|
| Atención de pausas | 25 | % de solicitudes que usted respondió (autorizó o rechazó) en 5 min o menos. |
| Monitoreo de calidad (QA) | 30 | **50 % cumplimiento mañana / tarde + 50 % cobertura diaria por colaborador.** Ver el detalle debajo de la tabla. |
| Coaching y retroalimentación | 15 | 60 % sesiones contra la meta (3 por semana) + 40 % de QA no aprobados que ya tienen coaching. |
| Control de piso | 15 | Días con checklist (completo = 1, solo apertura = 0.5) ÷ días con actividad suya en SIAC. |
| Planes de mejora (PIP) | 5 | PIP activos que no han vencido sin cierre. |
| Incidentes | 5 | Incidentes que registró cerrados en 72 h o menos. |
| Reacción ante alertas de planta | 5 | Franjas de 15 min con 3 o más llamadas no contestadas (en sus días de actividad) en las que registró un flash o un incidente en los 30 min siguientes. |

**Fórmula:** `Índice = suma(peso × puntaje) ÷ suma(pesos de los componentes con datos)`.  
**Semáforo:** verde desde 85, amarillo desde 70, rojo por debajo. La jefatura puede cambiar metas y umbrales en **Mantenimiento → Operativo → «Metas de gestión de supervisión»**. Las metas semanales se prorratean según los días hábiles del período.

**Lo que SIAC no puede medir todavía (aparece como «No disponible»):** quién genera el Informe Semanal, el tiempo con Supervisión abierta (se muestra como indicio el número de capturas de planta de su sesión) y las escuchas en vivo en la planta.

**Detalle del componente QA**

- **Cumplimiento mañana / tarde:** por cada día hábil del período, mañana = min(monitoreos antes de las 12:00, 3) ÷ 3 y tarde = min(monitoreos desde las 12:00, 3) ÷ 3. Se promedian todas las mitades ya terminadas. Hoy, la mañana cuenta desde las 12:00 y la tarde desde el fin de jornada (18:00), para no castigar una mitad que todavía no termina. La hora en que se hizo cada monitoreo es la hora en que se guardó en SIAC.
- **Cobertura diaria por colaborador:** por cada día hábil, colaboradores activos del día que recibieron al menos 1 monitoreo suyo ÷ colaboradores activos del día. «Activo» = registró gestiones o llamadas en SIAC ese día; quien faltó no cuenta. Si un día no hay registro de actividad, se usa el número de colaboradores configurado (6).
- Si hay varios supervisores, la cobertura **del equipo** cuenta los monitoreos de cualquier supervisor; la de **cada supervisor** cuenta solo los suyos.
- **Meta diaria** = el mayor entre 3 + 3 y colaboradores activos × 1 (se muestra en la cuadrícula por día).
- En el detalle del supervisor hay una cuadrícula por día: mañana x/3 y tarde x/3 con semáforo (verde cumplido, amarillo parcial, rojo no cumplido, azul «en curso»).

**Cómo subir su índice (en orden de impacto):** responda las pausas en menos de 5 min; haga sus 3 monitoreos de la mañana y 3 de la tarde cada día hábil cubriendo a todos los colaboradores; dé coaching a todo QA no aprobado; guarde apertura **y** cierre cada día; reaccione con un flash cuando se pierdan llamadas.

---

## 21. Problemas frecuentes

| Síntoma | Causa probable | Qué hacer |
|---------|----------------|-----------|
| No veo la pestaña Supervisión | Falta el rol `SUPERVISOR_CC` | Pedir a la jefatura revisar Mantenimiento → Usuarios |
| No llegan solicitudes de pausa | Página sin recargar | Ctrl+F5; revisar la campanita |
| «Firestore rechazó la lectura» | Sesión vencida o reglas desactualizadas | Cerrar sesión y volver a entrar; avisar a la jefatura |
| KPI sin capturas de 15 min | Extensión vieja o fuera de la red | [Sección 19](#19-extension-bridge-1-5-0-y-capturas-de-planta) |
| Mi índice salió «Sin datos» | No hay registros suyos en el período | Revise el período; registre sus acciones en SIAC |
| Al elegir un colaborador: «Este colaborador ya fue monitoreado hoy…» | Ya tiene su monitoreo del día (usted u otro supervisor) | Elija otro colaborador pendiente |
| No puedo guardar: «Marque “Confirmo que escuché…”» | Falta la casilla de confirmación | Escuche la llamada completa y marque la casilla |
| Un QA aparece «Retroalimentación pendiente» | No hay coaching del colaborador desde ese QA | Registrar el coaching vinculando el QA |
| Aviso «se leyeron N registros (tope)» | Período muy largo | Consultar por semanas |

---

## 22. Checklist diaria imprimible

Imprima esta hoja y márquela cada día. Al final de la semana, compárela con **Gestión de supervisión**.

**Fecha: ____/____/______ · Turno: __________ · Supervisor: ______________________**

**Inicio de turno**
- [ ] SIAC abierto en **Supervisión → Call Center** (Chrome, red del Ministerio)
- [ ] Extensión Bridge **1.5.0** verificada
- [ ] Pestaña **Pendientes** abierta y sin tareas en rojo
- [ ] **Piso → Apertura + huddle** guardado (asistencia + 6 puntos)
- [ ] Huddle con **un solo foco**: ______________________________

**Durante la jornada**
- [ ] Solicitudes de pausa respondidas en **≤ 5 min** (campanita / Agente activo)
- [ ] Excesos de pausa atendidos («Finalizar» o «Forzar cierre» con motivo)
- [ ] Corte 06:00 revisado  - [ ] 09:00  - [ ] 13:00  - [ ] 15:00  - [ ] 18:00
- [ ] Franjas con llamadas perdidas revisadas en **KPI semanal**
- [ ] Flash registrado si el servicio salió de verde (hora: ______)
- [ ] **Mañana (antes de 12:00): 3 monitoreos QA** — 1 ☐ 2 ☐ 3 ☐ (colaboradores: __________________)
- [ ] **Tarde (después de 12:00): 3 monitoreos QA** — 1 ☐ 2 ☐ 3 ☐ (colaboradores: __________________)
- [ ] Escuché cada llamada **completa, de inicio a fin** y marqué la casilla de confirmación
- [ ] **Cada colaborador activo recibió su monitoreo del día** (revisado en Gestión de supervisión)
- [ ] Coaching a cada QA no aprobado (folios: __________________)
- [ ] Incidentes registrados: ______

**Cierre**
- [ ] Sin llamadas fantasma (Agente activo → «En llamada ahora»)
- [ ] Incidentes resueltos cerrados
- [ ] **Piso → Cierre de turno** guardado con handover
- [ ] Revisé mi avance en **Gestión de supervisión**

**Solo jueves:** - [ ] Informe Semanal «Jue–Mié cerrada» descargado y enviado  - [ ] PDF de Gestión de supervisión exportado

Firma supervisor: ____________________  Visto bueno jefatura: ____________________

---

## 23. Glosario

- **ACC / Accesibilidad:** % de llamadas atendidas sobre las entrantes.
- **Bolsa de descanso:** 30 minutos diarios de descanso en fracciones, cada una autorizada.
- **Coaching:** conversación de mejora documentada.
- **Corte:** foto de la planta a una hora fija (06, 09, 13, 15, 18).
- **Flash:** reporte rápido del estado del servicio durante el turno.
- **Franja:** intervalo de 15 minutos de la planta.
- **Handover:** entrega de pendientes al siguiente turno.
- **Huddle:** reunión breve de inicio de turno.
- **KPI:** meta de gestiones por colaborador por día.
- **Muestra baja:** corte con menos de 20 llamadas; no se evalúa.
- **NS / Nivel de servicio:** % de llamadas contestadas dentro del tiempo objetivo.
- **PIP:** plan de mejora de 30 días.
- **QA:** evaluación de calidad de una interacción.
- **TMO:** tiempo medio de operación (duración promedio de la llamada).

---

## 24. Pendientes del supervisor: alertas con hora límite

**Qué es:** la pestaña **Pendientes** (la primera de Supervisión → Call Center). Convierte la rutina diaria de la [sección 3](#3-rutina-diaria-con-horario) en una lista del día, con hora límite y estado: **Vencida** (rojo, ya pasó la hora), **Próxima** (ámbar, faltan 30 min o menos), **Pendiente** (aún no llega la hora) y **Hecha** (verde).  
**Por qué importa:** lo que no está registrado en SIAC no ocurrió. Esta lista le dice qué falta registrar antes de que la jefatura lo revise.  
**Quién la ve:** solo SUPERVISOR_CC, JEFE_CC, ADMIN y ROOT. El colaborador no la ve. Las tareas propias (apertura, huddle, QA, coaching, cierre y las de los jueves) salen solo para SUPERVISOR_CC y JEFE_CC; ADMIN y ROOT ven las del equipo.  
**Dónde más aparece:** un número rojo (hay vencidas) o ámbar (solo próximas) en la pestaña **Pendientes** y una franja de aviso arriba de las demás pestañas de Call Center.

**Tareas que controla y cómo sabe que están hechas**

| Tarea | Hora límite | Se da por hecha cuando… |
|-------|-------------|--------------------------|
| Apertura de turno | 07:00 | Hay un checklist de apertura (o completo) guardado hoy en Piso |
| Huddle | 07:10 | Hay un huddle guardado hoy en Piso |
| Monitoreos QA de la mañana | Hora de corte de la meta (12:00) | Usted guardó 3 evaluaciones QA antes de ese corte |
| Monitoreos QA de la tarde | Fin de jornada (18:00) | Usted guardó 3 evaluaciones QA después del corte |
| Cada colaborador con su monitoreo del día | 17:30 (fin de jornada − 30 min) | Todos los colaboradores activos del equipo tienen un QA de hoy (de cualquier supervisor) |
| Retroalimentación a quien no aprobó | 18:00 | Cada QA de hoy no aprobado tiene su coaching |
| Cierre de turno con handover | 18:00 | Hay un checklist de cierre (o completo) guardado hoy |
| Cortes fijos de planta (06, 09, 13, 15, 18) | La hora del corte + 15 min | El corte está guardado (lo hace SIAC solo con su sesión abierta y el Bridge) |
| Responder solicitudes de pausa | Máx. 5 min desde que se solicita | No quedan solicitudes pendientes; en rojo si alguna espera más de 5 min |
| Reaccionar a franjas con llamadas perdidas | Máx. 30 min desde la franja | Hay un flash o incidente dentro de esa ventana |
| Gestiones con más de 7 min de captura | 17:30 | Usted pulsa **«Ya las revisé»** (SIAC no puede saber si las revisó) |
| Cerrar incidentes resueltos | 18:00; rojo si lleva más de 72 h abierto | No hay incidentes abiertos |
| Correcciones de calidad pedidas a los colaboradores | Sin hora; roja si alguna pasó su plazo | No queda ninguna corrección pedida sin hacer (el colaborador la corrigió, o usted la registró o la canceló) |
| Informe Semanal y KPI de la semana cerrada (solo jueves) | 12:00 | Usted pulsa **«Marcar como hecha»** (SIAC no registra la entrega) |

Las horas de QA, el fin de jornada, los plazos de pausa, incidente y reacción son las **metas** que la jefatura puede cambiar en Mantenimiento → Operativo → metas de supervisión. Las demás horas salen de la tabla de la [sección 3](#3-rutina-diaria-con-horario). Dos horas son supuestos del sistema: los 15 min de tolerancia de los cortes y las 12:00 del informe semanal.

**Seguimiento de calidad: gestiones de más de 7 minutos**

1. Abajo de la lista, el cuadro **«Seguimiento de calidad»** agrupa por colaborador las gestiones del día cuya captura pasó de **7 minutos** (el mismo objetivo con el que el formulario avisa al colaborador). Muestra la cantidad, la más larga, el promedio y el detalle (hora, ticket y duración).
2. Pulse **«Abrir en Consulta»**: SIAC lo lleva a **Consulta de gestiones** con las últimas 50 gestiones de ese colaborador. Busque el ticket y revise el motivo, los comentarios y el «Tiempo de captura».
3. Converse con la persona si corresponde (puede ser una llamada compleja o una transferencia larga) y pulse **«Ya las revisé»**. Si después aparecen más gestiones largas, la tarea vuelve a quedar pendiente.
4. Las gestiones anteriores a la función de tiempo no tienen dato y no aparecen.

### Eficiencia de los supervisores (solo ROOT, ADMIN y JEFE_CC)

**Dónde:** Supervisión → Call Center → **Eficiencia supervisores**. Cada supervisor ve solo su propia pestaña **Pendientes**; esta vista es de la jefatura (no existe un rol de coordinador: el nivel por encima de supervisor es JEFE_CC, y también ADMIN y ROOT).

1. Elija **Desde** y **Hasta** (por defecto, los últimos 7 días; máximo 14 días hábiles) y pulse **«Consultar»**. SIAC solo lee al abrir la pestaña y al consultar.
2. La tabla trae una fila por supervisor con rol SUPERVISOR_CC: **días en turno**, tareas **a tiempo**, **tarde**, **no cumplidas**, **pendientes**, **eficiencia**, **cumplimiento** y **atraso promedio**. **«Ver detalle»** muestra cada tarea con su hora límite, la hora en que quedó registrada y el resultado.
3. Debajo aparecen las tareas de equipo (gestiones largas, informe y KPI del jueves) que nadie registró.

**Cómo se calcula** (para cada supervisor y cada día hábil en que tuvo actividad registrada: checklist, huddle, QA, coaching, flash o marca):

- **A tiempo:** la tarea quedó registrada en SIAC antes de su hora límite. La hora sale del propio registro: checklist y huddle (creación; el cierre, su actualización), la evaluación QA número 3 de la mañana o de la tarde, el coaching que responde a cada QA no aprobado (a tiempo si es del mismo día) o la marca que el supervisor pulsó.
- **Tarde:** quedó registrada después de la hora límite. **No cumplida:** pasó la hora límite y no hay registro. **Pendiente:** aún no llega la hora (no entra en los porcentajes).
- **Eficiencia** = a tiempo ÷ (a tiempo + tarde + no cumplidas) × 100. **Cumplimiento** = (a tiempo + tarde) ÷ el mismo total × 100. **Atraso promedio** = minutos promedio de las tareas tardías.
- Semáforo de la eficiencia: verde desde 85 %, amarillo desde 70 %, rojo debajo (las mismas metas de Mantenimiento → Operativo).
- No entran, porque no se pueden atribuir a una persona: los cortes de planta, las solicitudes de pausa y la cobertura de QA del equipo (mire esas en **Gestión de supervisión**).
- Un día sin ninguna actividad del supervisor no cuenta (puede estar de vacaciones o permiso); por eso conviene revisar la columna «Días en turno».


**Cada cuánto se actualiza (Pendientes):** al abrir la pestaña, cada 10 minutos y al volver a la ventana si pasaron más de 2. El botón **«Actualizar ahora»** vuelve a leer. Las solicitudes de pausa se actualizan en el momento. Cada lectura es acotada al día de hoy para cuidar la cuota de Firebase.

**Si algo sale mal:** si aparece un aviso amarillo «falta un índice de Firestore», pida a TI desplegar los índices. Si un corte de planta sale rojo, revise la extensión Bridge ([sección 19](#19-extension-bridge-1-5-0-y-capturas-de-planta)). Las marcas «Ya las revisé» y «Marcar como hecha» se guardan en SIAC con su correo y la hora (la jefatura las usa en la vista de eficiencia); si sale «No se pudo guardar la marca», vuelva a pulsarla.

---

**Alertas para la jefatura.** La jefatura (JEFE_CC, ADMIN, ROOT) ve además, arriba de esta pestaña, el bloque **«Supervisores que requieren atención»**: supervisores con tareas propias vencidas hoy y supervisores en rojo o amarillo en el último ciclo jueves–miércoles cerrado. Los jueves tiene la tarea **«Revisión semanal de supervisores»**, vence el jueves a las 15:00; después se pone roja pero sigue visible y se arrastra a los días siguientes hasta que la marque como verificada. Cómo usarla: [Manual del Jefe (28)](28-MANUAL-JEFE-EVALUACION-SUPERVISORES-CC.md).

**Alertas quitadas por la jefatura.** Si una alerta vencida ya no se puede corregir (por ejemplo, el Piso de un día anterior), la jefatura (JEFE_CC, ADMIN, ROOT) puede quitarla con un motivo. Esa alerta deja de aparecer en su lista de «Pendientes», en la franja y en los contadores. En «Eficiencia supervisores» la tarea **sigue contando** como estaba (no cumplida o tarde) y muestra «Alerta quitada por <jefe> el <fecha hora>: <motivo>». El supervisor no puede quitar sus propias alertas. Detalle: [Manual del Jefe (28)](28-MANUAL-JEFE-EVALUACION-SUPERVISORES-CC.md), sección 9a.

## 25. Historial de cambios

| Versión | Fecha | Cambio |
|---------|-------|--------|
| 1.14 | 2026-12-16 | Pestaña «Respaldos Sheets»: capacidad de los respaldos en Google Sheets, umbrales y vista gráfica. |
| 1.13 | 2026-12-14 | Registros de QA / Monitoreo: al hacer clic en una fila o en el folio se abre la evaluación completa en solo lectura (supervisores, jefatura, ADMIN y ROOT), con criterios, puntaje, errores críticos, observaciones, evaluador, gestión vinculada e historial de cambios. La jefatura, ADMIN y ROOT pueden pulsar «Editar» (criterios, errores críticos, alertas y observaciones; el puntaje se recalcula) con motivo obligatorio; cada edición queda en un historial que no se puede modificar. |
| 1.12 | 2026-12-14 | Correcciones sobre gestiones que no son quejas: desde la evaluación de calidad la supervisión pide o registra la corrección (qué se corrigió, quién y cuándo, con historial); si la debe hacer el colaborador le aparece en sus Pendientes; se ve en «Calidad (resumen)» y en Pendientes del supervisor. |
| 1.11 | 2026-12-14 | Nueva pestaña **Llamadas sin formulario** (solo lectura) para supervisores y jefatura: llamadas contestadas sin formulario por colaborador y por fecha, ciclo jueves a miércoles o rango (sección 28). |
| 1.10 | 2026-12-14 | Calidad para todas las gestiones: evaluación QA vinculada a una gestión (una por gestión, sin límite diario), formulario original en solo lectura, resultado de Monitoreo de quejas desde su evaluación QA, hallazgos repetidos para coaching (3 en el ciclo, 5 en el mes) y pestaña «Calidad (resumen)» para la jefatura. |
| 1.9 | 2026-12-14 | Nombres de colaboradores y supervisores según registro («NOMBRES APELLIDOS») en Admin. de pausas y su auditoría, en la etiqueta «Autorizada por / Rechazada por», en Agente activo y en las demás pantallas de Supervisión que mostraban el usuario o el correo. |
| 1.8 | 2026-12-10 | Quejas: texto completo y comentario del colaborador en el informe; revisión de calidad del supervisor (aprobar o pasar a Monitoreo) con historial inmutable; motivo, sede, dirección y comentarios obligatorios al capturar; enmascarado de teléfonos que respeta las extensiones. |
| 1.7 | 2026-12-10 | Admin. de pausas: modo por pausa / bolsa diaria, cantidad opcional y exceso por cantidad (configurable). |
| 1.6 | 2026-12-10 | El ciclo aplicado vale hasta el siguiente jueves; después el KPI avanza solo al último ciclo Jue–Mié cerrado. El divisor y el piso aplicados siguen vigentes. Se puede aplicar a mano cualquier día. |
| 1.5 | 2026-12-10 | KPI semanal: botón «Aplicar recálculo» (jefatura) que guarda divisor y piso para todos los colaboradores con historial; el cálculo automático usa siempre el ciclo Jue–Mié (ya no el mes). |
| 1.4 | 2026-12-09 | Alertas quitadas por la jefatura: dejan de verse en «Pendientes», pero siguen contando en eficiencia. |
| 1.3 | 2026-12-08 | Alertas de jefatura «Supervisores que requieren atención», revisión semanal del jueves y evaluación documentada por la jefatura (manual 28). |
| 1.2 | 2026-12-08 | Nueva pestaña **Eficiencia supervisores** (jefatura): tareas a tiempo, tarde y no cumplidas por supervisor, eficiencia % y atraso; las marcas manuales se guardan en SIAC con quién y cuándo. Nueva pestaña **Pendientes** con tareas del día, hora límite, resaltado de lo vencido, número en la pestaña, franja de aviso y seguimiento de gestiones de más de 7 minutos de captura. |
| 1.1 | 2026-12-08 | Meta QA diaria: 3 monitoreos en la mañana + 3 en la tarde por supervisor y 1 monitoreo por colaborador cada día hábil; bloqueo de monitoreo duplicado por colaborador y día; aviso y confirmación de escucha completa. |
| 1.0 | 2026-12-08 | Primera versión: rutinas diaria, semanal y mensual; todas las pestañas de Supervisión CC; bolsa de descanso 30 min; KPI con planta cada 15 min; extensión 1.5.0; Gestión de supervisión e índice; checklist imprimible. |

## 26. Quejas: revisión de calidad

**Qué es:** cada queja del Buzón de quejas debe tener el visto bueno del supervisor o pasar a Monitoreo para evaluarse. **Dónde:** Supervisión → Call Center → **Quejas (revisión)**.

**Estados:** *Pendiente de revisión* (sin decisión), *Aprobada por supervisor*, *En monitoreo* y *Monitoreada* (con resultado: Procede, No procede o Requiere seguimiento, más la observación).

**Paso a paso:**
1. Elija el ciclo jueves a miércoles y filtre por «Pendiente de revisión».
2. Pulse **Ver y revisar** y lea el resumen del usuario y el comentario del colaborador.
3. **Aprobar (OK)**, o **Pasar a Monitoreo** con el motivo (mínimo 10 caracteres).
4. Si la queja tiene datos incompletos (falta dirección, sede o motivo), para aprobarla debe escribir por qué.
5. **Resultado de Monitoreo:** lo registra un supervisor distinto de quien pasó la queja a Monitoreo, o la jefatura. Pulse «Registrar resultado» → **«Evaluar en QA (formulario vinculado)»**: se abre el formulario QA cargado con la queja. Al guardar la evaluación, su puntaje, clasificación y observación pasan a la queja; si no aprobó o hubo error crítico, SIAC sugiere «Requiere seguimiento». Usted elige el resultado final y guarda. Ver [sección 27](#27-calidad-evaluaciones-vinculadas-hallazgos-repetidos-y-resumen).
6. Solo la jefatura (ROOT, ADMIN, JEFE_CC) puede reabrir una revisión (con comentario). La evaluación vinculada se conserva y sigue visible.
7. **«Ver formulario original (solo lectura)»** muestra todo lo que registró el colaborador, sin poder modificarlo.

**Reglas:** no puede revisar una queja que usted mismo capturó. Cada decisión se guarda en un historial que no se edita ni se borra (quién, cuándo, acción y comentario). Si la queja se modifica después de revisada, el informe la marca «Modificada tras la revisión». El Informe Semanal (pantalla, PDF y Excel) muestra el estado de cada queja.

**Captura de quejas (colaboradores):** ahora son obligatorios sede denunciada, dirección denunciada, motivo (hasta 3), comentario del usuario (mínimo 20 caracteres) y comentario del agente (mínimo 10). La lista de motivos se administra en Mantenimiento → Listas (categoría MOTIVO_QUEJA; botón «Cargar listas quejas»).



## 27. Calidad: evaluaciones vinculadas, hallazgos repetidos y resumen

**Qué es:** el control de calidad para **cualquier gestión**, no solo para quejas. Por cada gestión se puede hacer una evaluación de calidad, que queda registrada y vinculada a esa gestión.

**Evaluar una gestión concreta (evaluación vinculada):**
1. Abra la gestión desde **Consulta de gestiones** (botón **«Evaluar calidad de esta gestión»**), desde **Pendientes → gestiones largas** (botón **«Evaluar calidad»**) o desde **Quejas (revisión)** (al registrar el resultado de Monitoreo).
2. Arriba verá el **formulario original en solo lectura**: todo lo que registró el colaborador.
3. Debajo está el mismo formulario QA de la [sección 11](#11-qa-monitoreo-evaluar-una-llamada), ya cargado con el ticket, el colaborador, la fecha y el canal. Califique y guarde.
4. **Una evaluación por gestión.** Si la gestión ya fue evaluada, se muestra esa evaluación en lugar del formulario. Nadie evalúa una gestión que él mismo registró.

**Límite diario y metas:** la evaluación vinculada **no** usa el límite de un monitoreo por colaborador por día, así se pueden evaluar varias gestiones del mismo colaborador el mismo día. Para las metas diarias (3 + 3 por supervisor y 1 por colaborador) SIAC cuenta como máximo **un QA por colaborador y día** (prefiere el del muestreo), igual que antes.

**Hallazgos repetidos (suman para el coaching):** un hallazgo es un criterio calificado con 1 o 2, un error crítico o una alerta de integridad. Si un colaborador tiene el **mismo hallazgo en 3 evaluaciones del ciclo jueves–miércoles** o en **5 del mes calendario**, aparece en **Coaching → «Hallazgos repetidos»** y en **Pendientes** («Hallazgos de calidad repetidos: coaching»). Pulse **«Preparar coaching»**: el formulario se llena con el colaborador, las evaluaciones y el criterio en foco. Se da por atendido cuando hay un coaching con fecha igual o posterior a la última evaluación. Los umbrales se cambian en **Mantenimiento → Operativo → metas de supervisión** (0 = desactivado).

**Calidad (resumen) — solo jefatura:** elija el ciclo jueves–miércoles. Verá, por supervisor, cuántas evaluaciones hizo (muestreo y vinculadas), su puntaje promedio, aprobadas, críticas y las quejas que aprobó, envió a Monitoreo o resolvió; y, por colaborador, evaluaciones recibidas, puntaje promedio, no aprobadas y hallazgos repetidos. Pulse un nombre para filtrar y **«Ver evaluación y gestión»** para abrir la evaluación con su gestión en solo lectura. Además muestra, por supervisor, las correcciones que pidió o registró y, por colaborador, las correcciones pendientes, vencidas y corregidas, con una lista de todas las del ciclo y las que siguen sin hacer (botón **«Historial»**).

**Correcciones sobre gestiones que no son quejas:** cuando la evaluación de calidad de una gestión encuentra errores (no aprobada, error crítico, criterio con 1 o 2 o alerta de integridad), la supervisión o la jefatura puede pedir o registrar la corrección. Las quejas no usan esto: se corrigen en **Quejas (revisión)**.
1. Abra la evaluación de la gestión (Consulta de gestiones → **«Evaluar calidad de esta gestión»**). Debajo del resumen de la evaluación aparece el cuadro **«Corrección de la gestión»**.
2. **Pedir corrección al colaborador:** marque qué se corrige (datos del usuario, motivo o tipo de servicio, empresa, observaciones, canal u otro; hasta 6), escriba qué debe corregir (10 a 1000 caracteres) y el plazo en días (por defecto **3 días**, de 1 a 15). A la persona le aparece el aviso rojo **«N correcciones pedidas por calidad»** en su pantalla del escritorio (columna derecha, junto a «Llamadas sin formulario»). Ella escribe qué corrigió (mínimo 10 caracteres) y pulsa **«Ya la corregí»**: queda con su nombre, fecha y hora.
3. **Registrar corrección hecha por supervisión:** si usted mismo corrigió el dato, marque qué se corrigió y escriba cómo quedó. Sirve también para cerrar una solicitud que el colaborador no atendió.
4. **Cancelar la solicitud** (con motivo de 10 o más caracteres) si ya no aplica. Después se puede **volver a pedir**.
5. **Reabrir (no quedó bien)** una corrección ya hecha, con el motivo y un nuevo plazo: vuelve a quedar pendiente del colaborador.
6. Hay **una corrección por gestión**; todo cambio (pedir, registrar, cancelar, reabrir, corregir) queda en el **Historial**, que no se edita ni se borra: quién, cuándo y qué se corrigió. Nadie pide ni registra la corrección de su propia gestión.
7. La gestión original **no se modifica**: la corrección es un registro auditado de lo que se corrigió. Una corrección vencida (pasó su plazo) se marca en rojo en «Calidad (resumen)» y en **Pendientes** («Correcciones de calidad pendientes de los colaboradores»).

## 28. Llamadas sin formulario (solo lectura)

**Qué es:** lista de las llamadas contestadas que no tienen su formulario de captura, con el total por colaborador. Usa el mismo emparejamiento llamada–formulario que el aviso «N llamadas sin formulario» del colaborador, así que los totales coinciden.

**Dónde:** Supervisión → Call Center → **Llamadas sin formulario**. La ven los supervisores CC y la jefatura (SUPERVISOR_CC, JEFE_CC, ADMIN, ROOT).

**Solo lectura:** desde esta pestaña no se registra, no se edita y no se vincula nada. Si falta un formulario, el colaborador lo registra en su panel con **Ver y registrar** → **Registrar en formulario**.

**Paso a paso:**
1. Elija el **Período**:
   - **Hoy**.
   - **Ciclo Jue–Mié en curso**: del jueves de esta semana a hoy.
   - **Ciclo Jue–Mié anterior**: el último ciclo jueves a miércoles cerrado.
   - **Rango de fechas**: «Desde» y «Hasta» (máximo 31 días).
2. Pulse **Consultar**. No se carga nada hasta entonces (cada consulta gasta cuota de lectura).
3. **Por colaborador**: contestadas, con formulario y sin formulario de cada colaborador, con su nombre registrado. Haga clic en una fila, o use la lista **Colaborador**, para ver solo a esa persona.
4. **Detalle de llamadas sin formulario**: inicio (hora de El Salvador), colaborador, teléfono, duración, extensión e id de llamada, de la más reciente a la más antigua.

**Estados:** «Sin formulario» y «En captura (< 7 min)». La segunda marca llamadas que terminaron hace menos de 7 minutos: el colaborador todavía puede estar llenando el formulario dentro del tiempo del reloj de captura. Cuentan en el total; vuelva a consultar pasados unos minutos.

**Qué revisar:** colaboradores con varias llamadas sin formulario en el ciclo; hable con ellos y confirme si la llamada no requería formulario.

## 29. Respaldos Sheets: capacidad

Muestra, por dominio, cada archivo de respaldo en Google Sheets (activo y partes cerradas) con enlace a Drive, filas, columnas, celdas usadas y porcentaje del límite de 10 000 000 de celdas. La barra es verde, ámbar cuando está cerca del umbral o roja cuando lo alcanza. El umbral por defecto es 85 %. ADMIN, ROOT y JEFE_CC pueden ajustarlo por dominio entre 50 % y 90 %; el sistema no guarda un umbral si la holgura no cubre la mayor corrida esperada, y registra quién lo cambió y cuándo. Gestiones Call Center es un archivo único: si llega al umbral se avisa para archivar años cerrados manualmente. Para medir en el momento, ejecute `revisarCapacidadRespaldosSheets` en Apps Script (archivo `gas/siac/RespaldoSheetsCapacidad.js`) y pulse «Actualizar vista».
