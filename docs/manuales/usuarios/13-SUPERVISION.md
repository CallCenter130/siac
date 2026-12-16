# Manual del Supervisor — Módulo Supervisión (Toma Turno y Call Center 130)

**Módulo:** Supervisión (`/supervision`)  
**Audiencia:** Supervisor presencial (`SUPERVISOR`), Administrador de sede (`ADMIN_SEDE`), Supervisor de Call Center (`SUPERVISOR_CC`), Jefatura de Call Center (`JEFE_CC`) y Administración (`ADMIN`)  
**Versión:** 2.0  
**Estado:** Vigente  
**Última actualización:** 2026-12-02  

---

## 1. ¿Para qué sirve el módulo Supervisión?

El módulo **Supervisión** concentra en una sola pantalla el control operativo, estadístico y de calidad de las dos áreas de atención ciudadana del Ministerio:

1. **Toma Turno (Atención presencial por sede):** seguimiento en tiempo real de colas y ventanillas, asignación remota de puestos, control de atenciones abiertas, estadísticas históricas de turnos y registro de Atención al Usuario (ATUS).
2. **Call Center 130 (Atención telefónica y correo electrónico):** monitoreo en vivo de agentes y pausas, productividad diaria, informes semanales (ciclo jueves a miércoles), informe estadístico mensual, solicitudes de inspección, metas semanales híbridas, tablero de planta y los **7 módulos especializados de supervisión** (Calidad/QA, Coaching, Cumplimiento, Plan de Mejora PIP, Control de Piso, Incidentes y Evaluación de Supervisores).

![Arquitectura general del módulo Supervisión: Toma Turno y Call Center 130](img:supervision-mapa)

> **Guía complementaria:** Para operar paso a paso los 7 módulos especializados de gestión de Call Center (`QA / Monitoreo`, `Coaching`, `Cumplimiento`, `PIP`, `Piso`, `Incidentes` y `Eval. supervisor`), consulte el [**Manual Detallado de Operación y Calidad CC**](26-SUPERVISION-OPERACION-CC-DETALLE.md).
>
> **Supervisor que recién inicia:** siga el [**Manual del Supervisor de Call Center 130**](27-MANUAL-SUPERVISOR-CC.md): rutina diaria con horario, cada pestaña paso a paso, la nueva pestaña **Gestión de supervisión** (índice del supervisor y calidad por colaborador) y una checklist imprimible. En cada pestaña de Supervisión → Call Center hay un recuadro **«¿Qué hago aquí?»** y, arriba, el botón **Manual del supervisor**.

---

## 2. Traducción a español claro (términos frecuentes en pantalla)

| Término en pantalla | Nombre comprensible en español | Significado práctico |
|---|---|---|
| **Dashboard** | **Panel en vivo de la sede** | Tablero con contadores del día, alertas de fila y cronómetros activos |
| **AWT promedio** | **Tiempo promedio de espera tras el llamado** | Segundos promedio entre que el agente llama el turno y comienza la atención |
| **AST promedio** | **Tiempo promedio de atención presencial** | Minutos/segundos promedio desde que inicia hasta que finaliza la atención en ventanilla |
| **Reencolados** | **Turnos transferidos a otra cola** | Ciudadanos enviados a una cola distinta sin finalizar el trámite |
| **ATUS** | **Atención al Usuario (estadística de visitantes)** | Resumen agregado de visitantes y gestiones registradas en sala (sin mostrar datos personales) |
| **Tablero (`cmstat`)** | **Tablero Híbrido y capturas de planta** | Centro de mando que combina métricas de la planta telefónica y gestiones del equipo SIAC |
| **TMO / NS % / Acc % / Ocup %** | **Tiempo medio operativo / Nivel de servicio / Accesibilidad / Ocupación** | Cuatro indicadores clave de la planta telefónica comparados contra sus umbrales |
| **Ciclo Jue–Mié** | **Semana operativa de jueves a miércoles** | Período oficial del Informe Semanal (se cierra el miércoles para emitirse el jueves) |
| **KPI semanal** | **Meta diaria de gestiones por colaborador** | Promedio diario exigido por agente calculado automáticamente con lógica híbrida mensual |
| **QA / Monitoreo** | **Evaluación de Calidad de interacciones** | Auditoría ponderada sobre 8 criterios (0 a 100 puntos) de llamadas o correos |
| **Coaching** | **Sesión de retroalimentación y acompañamiento** | Conversación estructurada (formal o informal) para corregir brechas y pactar compromisos |
| **Cumplimiento** | **Verificación normativa y acción correctiva de piso** | Revisión objetiva de cumplimiento vinculada a un coaching previo + plan correctivo |
| **PIP** | **Plan de Mejora de Desempeño (30 días)** | Seguimiento formal por desempeño durante 30 días con hasta 3 metas medibles |
| **Piso (`Huddle` / `Flash`)** | **Control diario del turno en sala** | Lista de apertura, reunión breve de inicio, semáforo intradía y entrega de turno |
| **Incidentes** | **Bitácora de fallas y comentarios semanales** | Registro de fallas técnicas/operativas y comentarios que alimentan el Informe Semanal |
| **Eval. supervisor** | **Evaluación trimestral del supervisor** | Calificación ponderada que aplica la Jefatura o Administración cada trimestre |

---

## 3. Roles y acceso

En la parte superior de `/supervision`, el sistema muestra las áreas habilitadas según el perfil asignado en **Mantenimiento → Usuarios**:

| Rol | Área Toma Turno | Área Call Center 130 | Evaluación de Supervisores (`Eval. supervisor`) |
|---|---|---|---|
| **Supervisor presencial (`SUPERVISOR`)** | Sí (su sede asignada) | No | No |
| **Administrador de sede (`ADMIN_SEDE`)** | Sí (sede que administra) | No | No |
| **Supervisor Call Center (`SUPERVISOR_CC`)** | No | Sí (todas las pestañas operativas, sin cerrar PIP) | No (pestaña oculta) |
| **Jefatura Call Center (`JEFE_CC`)** | No | Sí (acceso completo, incluido cierre de PIP) | Sí |
| **Administrador general (`ADMIN`)** | Sí (selector multi-sede) | Sí (acceso completo) | Sí |

Si un usuario tiene permiso en ambas áreas, verá el conmutador superior **`Toma Turno`** / **`Call Center`** para alternar entre ellas sin salir del módulo.

---

## 4. Área 1 — Toma Turno (Atención presencial por sede)

Antes de revisar cualquier pestaña, verifique el **selector de sede** en el encabezado (si administra más de una). La elección queda recordada para su usuario. Toma Turno cuenta con **4 pestañas**:

### 4.1 Panel en vivo (`Dashboard`)

Muestra la operación del día en curso; los contadores cambian automáticamente al cambiar de fecha sin recargar el navegador.

1. **Alertas automáticas de demanda:** cuando alguna cola supera el umbral de espera (5 o más ciudadanos esperando o tiempo de espera `AWT` superior al umbral configurado), aparece un aviso prioritario arriba del panel para redistribuir ventanillas.
2. **Siete tarjetas resumen del día:**
   - **Emitidos:** total de turnos generados hoy en kiosco, agente o recepción.
   - **Atendidos / finalizados:** atenciones cerradas exitosamente.
   - **Iniciados:** turnos actualmente en curso o ya comenzados.
   - **Reencolados:** al hacer clic se despliega el detalle de hacia qué cola se transfirió cada turno.
   - **No presentados:** turnos llamados que no acudieron a ventanilla.
   - **AWT promedio:** tiempo promedio de espera tras el llamado.
   - **AST promedio:** tiempo promedio de atención en ventanilla.
3. **Tabla `En vivo — llamados / atención`:** lista cada turno activo con cronómetro actualizado segundo a segundo para detectar atenciones detenidas.
4. **Botón `PDF productividad`:** descarga directa del resumen del día en formato PDF institucional.
5. **Desglose `Por cola` y `Por agente`:** permite comparar carga de trabajo entre colas y ventanillas durante la jornada.

### 4.2 Agentes activos (Control de ventanillas)

Muestra en vivo a todo el personal que tiene abierta la pantalla de **Ventanilla**: estado (`En línea`, `Pausado` o `Ausente`), colas asignadas, puesto actual y cronómetros de espera o atención.

**Para asignar o fijar la ventanilla a un agente:**

1. Haga clic sobre el agente en la tabla.
2. En el panel lateral seleccione **Dirección** y, si aplica, **Cola**.
3. Escriba el nombre exacto de **Puesto / ventanilla** (ejemplo: `Ventanilla 3` o `Módulo B2`), ya que ese texto se anuncia en la pantalla de TV.
4. Presione **Guardar asignación**. El agente recibe el puesto al instante y queda bloqueado para evitar duplicados con otro puesto.
5. Si necesita devolverle libertad para elegir ventanilla, presione **Liberar**.

**Controles remotos de intervención en turno:**

- **Terminar atención:** cierra remotamente un turno que quedó abierto por olvido o falla de conexión del agente.
- **Pausar atención:** impide temporalmente que el agente llame al siguiente ciudadano.
- **Iniciar atención:** reactiva la disponibilidad del agente pausado.

### 4.3 Productividad (Histórico de turnos)

Consulta atenciones cerradas entre fechas para auditoría, control de carga o respaldo documental:

1. Defina el rango **Desde** / **Hasta** y filtre opcionalmente por **Cola**, **Agente**, **Tipo documento** y **Documento de identidad**.
2. Para rangos cortos dentro de la ventana operativa reciente la consulta se resuelve desde la base operativa en vivo; para rangos históricos amplios el sistema cambia automáticamente a la colección histórica (`SIAC_HIST_TURNOS`).
3. Active **Agrupar por fecha** o **Agrupar por documento** según el análisis requerido.
4. Exporte los resultados en **Excel**, **Word** o **PDF**.

### 4.4 Atención al Usuario (`Atención al Usuario`)

Presenta métricas agregadas de visitantes atendidos en sala/ATUS **sin exponer listados nominales de datos personales**:

- Indicadores globales: **Gestiones**, **Visitantes únicos**, **Nuevos**, **Recurrentes** y métricas de **Cola Registro de Usuario**.
- **Once tablas estadísticas:** por día, tipo de servicio, dirección, institución de origen, tipo de público, correspondencia, tipo de documento, sexo, característica, país y agente.
- Botón **Export CSV** para análisis externo en hoja de cálculo.

---

## 5. Área 2 — Call Center 130 (Operación y Calidad)

El área **Call Center** agrupa **15 pestañas**: 8 de control operativo/informes y 7 módulos especializados de supervisión de calidad y piso.

### 5.1 Pestañas de control operativo, informes y tablero

| Pestaña | Para qué sirve | Acciones clave del supervisor |
|---|---|---|
| **Agente activo** | Monitorea en vivo quién está `En llamada`, `En Correo`, `En Buzón` o `En pausa` (con límite de tiempo y alerta roja cuando se excede) | Finalizar pausas excedidas (`Finalizar`), configurar umbral `Auto-cierre (min)` + `Guardar umbral` para llamadas fantasma, usar `Cerrar todas las activas` / `Cerrar todas las fantasmas` y revisar el ranking `Equipo · gestiones del día` |
| **Reporte de pausas** | Audita pausas y estados improductivos hasta 31 días | Usar accesos rápidos (`Hoy`, `Últimos 7 días`, `Mes actual`), filtrar por colaborador/tipo/bloqueantes/excedidas y exportar **Excel** o **PDF** |
| **Productividad** | Consolida gestiones SIAC y estados de llamadas hasta 31 días | Ver totales (`Gestiones`, `Llamadas cerradas`, `Contestadas`, `No cont. / perdidas`), inspeccionar badges de capturas `cmstat` (cuando se consulta 1 día) y revisar tabla por colaborador |
| **Informe Semanal** | Genera el informe oficial de **jueves a miércoles** (para emitir el jueves) | Elegir `Jue–Mié cerrada` / `Jue–Mié en curso` / `Jue–Mié anterior`; ajustar datos de Planta Telefónica (`tbl_transacciones` / snapshots); revisar mapa departamental interactivo (Leaflet + coroplético SVG), gráficos paralelos (*Tipo asesoría* / *Motivos* y *Sexo* / *Canal*), matriz *Colaborador × Día*, promedio más alto/bajo, pausa y sección **Comentarios del Informe** (alimentada desde *Incidentes* y *Piso*); exportar **Excel** y **PDF completo con gráficos** |
| **Informe estadístico DA** | Prepara el reporte mensual de **63 indicadores institucionales** y eficiencia mensual de planta | Elegir año y mes (12 meses), revisar vista previa Hombre/Mujer/Total, alternar `Ver todos (63)` y pulsar **Descargar Excel** (cuadros 1–5) |
| **Solicitudes de inspección** | Consolida denuncias/solicitudes de inspección del rango | Consultar totales (`Total`, `H/M`, `Anónimas`, `Especiales`), tabla `Por departamento`, `Top empresas`, vista previa (hasta 50 filas), **Descargar Excel** y **Sincronizar Sheet** |
| **KPI semanal** | Evalúa cumplimiento diario frente al **KPI exigido por colaborador** | Consultar por defecto del 1.º del mes a hoy con lógica híbrida `AUTO_HIBRIDO_MES` (hasta que cierre el primer corte Jue–Mié del mes con ≥ 5 días calendario dentro del mes se pondera el último corte Jue–Mié cerrado, que puede incluir días del mes nuevo; desde el jueves siguiente se pondera en tiempo real desde el 1.º del mes actual), activar/desactivar `Solo días hábiles L–V` y `Excluir filas inactivas / prueba (≤2 gestiones)`, revisar cortes semanales Jue–Mié y tabla `Planta · último snapshot del día vs umbrales` (solo visible cuando hay datos), y **Export CSV** |
| **Tablero** | Centro de mando híbrido Planta Telefónica + SIAC | Ver métricas de planta telefónica y estado en vivo de agentes, ranking de equipo por banda de color, historial de capturas (`06`, `09`, `13`, `15`, `18`) y captura manual mediante la extensión *MTPS Chrome Bridge* |

> **Meta diaria registrada (historial de cierre):** al terminar cada día (después de las 23:59, hora de El Salvador) se guarda la **meta diaria que debía alcanzar cada colaborador ese día**, con los valores de fin de día y los datos usados para calcularla. Un cierre automático de Apps Script la guarda hacia las 00:15; si no corrió, se guarda la primera vez que supervisión o jefatura consulta **KPI semanal** o **Informe semanal** (queda marcado como «Cierre de respaldo al consultar» y, si fue después del día siguiente, «cerrado tarde»). La tabla **Meta diaria registrada por día** muestra, para cada día pasado, la meta guardada; si un día no tiene registro aparece «Sin registro · calculada con valores vigentes». Hoy se muestra en vivo. **El historial no cambia nunca:** un recálculo posterior, un cambio de configuración o una corrección de datos solo afecta la vista vigente y los días siguientes. La meta del período suma las metas diarias registradas. El registro también sale en **Export CSV**.

> **Nota sobre KPI Semanal y cortes Jueves–Miércoles:** Si desea consultar una semana específica del mes desde la pestaña **KPI semanal**, haga clic en **Ver ciclo** dentro del bloque *Cortes semanales en el rango (ciclo Jueves a Miércoles)* para recalcular al instante esa semana operativa.

### 5.1b Ranking en vivo para pantalla de pared (`/ranking-cc`)

Vista compacta del **Ranking · vivo** (gestiones de hoy por colaborador) pensada para incrustar en una pantalla de pared: `https://siac-mtps.web.app/ranking-cc`.

- **No es pública.** Pide inicio de sesión (correo y contraseña, o Google). Puede verla el agente CC, supervisión, jefatura, ADMIN y ROOT; otros roles ven «Acceso denegado».
- Se actualiza sola en vivo y cambia de día a las 00:00 de El Salvador. No hace falta recargar.
- Para la pantalla de pared use una cuenta institucional dedicada con rol de supervisión CC e inicie sesión **con correo y contraseña** (la ventana emergente de Google puede fallar dentro de un marco). La sesión queda guardada en ese navegador.
- Solo esta ruta permite ser incrustada; el resto de SIAC sigue bloqueado para marcos de otros orígenes. Esa autorización vive en `firebase.json`.

### 5.2 Resumen de los 7 Módulos Especializados de Supervisión CC

| Pestaña en SIAC | Nombre claro en español | Propósito principal | Detalle completo |
|---|---|---|---|
| **QA / Monitoreo** | Evaluación de Calidad de Interacciones | Auditar llamadas/correos sobre 8 criterios (100%) con regla de veto por errores críticos | [Manual 26 §1](26-SUPERVISION-OPERACION-CC-DETALLE.md#1-evaluacion-de-calidad-de-interacciones-qa-monitoreo) |
| **Coaching** | Sesiones de Coaching y Retroalimentación | Convertir hallazgos de QA/KPI en acuerdos medibles ligados al folio QA | [Manual 26 §2](26-SUPERVISION-OPERACION-CC-DETALLE.md#2-coaching-y-retroalimentacion-al-agente-coaching) |
| **Cumplimiento** | Cumplimiento Normativo y Acción Correctiva | Verificar criterios tras un coaching y abrir acciones correctivas de piso | [Manual 26 §3](26-SUPERVISION-OPERACION-CC-DETALLE.md#3-cumplimiento-normativo-y-acciones-correctivas-de-piso-cumplimiento) |
| **PIP** | Plan de Mejora de Desempeño (30 días) | Plan formal de 30 días (máx. 3 metas); lo abre Supervisor CC y lo cierra Jefatura/Admin | [Manual 26 §4](26-SUPERVISION-OPERACION-CC-DETALLE.md#4-plan-de-mejora-de-desempeno-pip-30-dias) |
| **Piso** | Control Operativo de Piso (por turno) | Apertura y asistencia, Reunión Breve (Huddle), Semáforo Flash y Cierre/Handover | [Manual 26 §5](26-SUPERVISION-OPERACION-CC-DETALLE.md#5-control-operativo-de-piso-piso) |
| **Incidentes** | Bitácora de Incidentes y Comentarios Semanales | Registrar fallas/comentarios por categoría y alimentarlos al Informe Semanal Jue–Mié | [Manual 26 §6](26-SUPERVISION-OPERACION-CC-DETALLE.md#6-bitacora-de-incidentes-y-comentarios-del-informe-semanal-incidentes) |
| **Eval. supervisor** | Evaluación Trimestral del Supervisor | Calificación trimestral (5 dimensiones ponderadas) exclusiva para Jefatura/Admin | [Manual 26 §7](26-SUPERVISION-OPERACION-CC-DETALLE.md#7-evaluacion-trimestral-del-supervisor-eval-supervisor) |

---

## 6. Rutina recomendada del supervisor durante la jornada

1. **Al iniciar turno:** verificar **Agentes activos** (asignar puestos en Toma Turno o validar cobertura y apertura + Reunión Breve en **Piso** para Call Center).
2. **Durante el turno:** revisar alertas de espera / pausas excedidas en **Agente activo**, actualizar el semáforo intradía en **Piso** ante variaciones de demanda y registrar cualquier falla concreta en **Incidentes**.
3. **Evaluación continua:** ejecutar auditorías en **QA / Monitoreo**, impartir seguimiento en **Coaching**, confirmar cambios en **Cumplimiento** y escalar a **PIP** solo cuando la brecha de desempeño persista.
4. **Cierre diario y semanal:** completar cierre y entrega de turno (`Handover`) en **Piso**; cada jueves generar el **Informe Semanal** del ciclo jueves–miércoles recién cerrado.

---

## 7. Solución rápida de problemas frecuentes

| Síntoma en pantalla | Causa probable | Qué hacer |
|---|---|---|
| No aparece una de las áreas (`Toma Turno` o `Call Center`) | El usuario solo posee rol de una de las dos áreas | Verificar los roles asignados en **Mantenimiento → Usuarios** |
| En Toma Turno la tabla de agentes aparece vacía | Ningún agente ha abierto **Ventanilla** en la sede elegida | Confirmar el selector de sede en el encabezado |
| Dos agentes tienen el mismo nombre de ventanilla | Ninguno tiene asignación remota aplicada | Asignar el puesto oficial desde **Agentes activos → Guardar asignación** |
| En Informe Semanal no hay comentarios en la sección final | No hay registros marcados para informe en el rango Jueves–Miércoles | Ir a **Incidentes**, crear/editar con plantilla de comentario semanal y marcar *Incluir en Comentarios del Informe* |
| Un snapshot de Planta no aparece en KPI semanal | No hubo captura válida en ese día | El sistema oculta automáticamente filas vacías; realizar captura en **Tablero** con *MTPS Chrome Bridge* |
| No aparece el botón para cerrar un PIP o la pestaña `Eval. supervisor` | Restricción de segregación de funciones | El cierre de **PIP** y la **Evaluación de supervisores** corresponden exclusivamente a `JEFE_CC`, `ADMIN` o `ROOT` |

---

## 8. Manuales relacionados

- [**Manual Detallado — QA/Monitoreo, Coaching, Cumplimiento, PIP, Piso, Incidentes y Eval. Supervisor**](26-SUPERVISION-OPERACION-CC-DETALLE.md)
- [**Manual 05 — Ventanilla (Toma Turno)**](05-STT-VENTANILLA.md)
- [**Manual 08 — Call Center 130 (Operación de Agente)**](08-CALLCENTER.md)
- [**Manual 20 — Manual de Calidad CC**](20-CC-MAN-CAL.md)
- [**Manual 22 — Kit Supervisor de Piso CC**](22-SUP-PISO-CC.md)
- [**Manual 24 — Informe Estadístico DA CC**](24-INFORME-ESTADISTICO-DA-CC.md)
- [**Manual 25 — Solicitudes de Inspección CC**](25-SOLICITUDES-INSPECCION-CC.md)

---

## 9. Historial de cambios

| Fecha | Versión | Cambio | Responsable |
|---|---|---|---|
| 2026-07-29 | 1.0 | Alta inicial del manual de Supervisión presencial | Equipo SIAC |
| 2026-12-02 | 2.0 | Cobertura integral de Toma Turno (4 pestañas) y Call Center 130 (15 pestañas), glosario en español claro, ciclo Jue–Mié, diagramas visuales y enlace al manual detallado de los 7 submódulos | Equipo SIAC |
| 2026-12-15 | 2.1 | Ranking en vivo para pantalla de pared (`/ranking-cc`), con sesión y rol | Equipo SIAC |
| 2026-12-16 | 2.2 | KPI semanal e Informe semanal: meta diaria registrada al cierre de cada día (historial inmutable) | Equipo SIAC |
