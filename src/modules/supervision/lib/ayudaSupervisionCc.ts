/**
 * Ayuda contextual «¿Qué hago aquí?» para cada pestaña de Supervisión → Call Center.
 * Cada entrada apunta a un título del Manual del Supervisor (27-MANUAL-SUPERVISOR-CC.md).
 * El test `ayudaSupervisionCc.test.mjs` verifica que todos los títulos existan en el manual.
 */

export const ID_MANUAL_SUPERVISOR_CC = 'manuales/usuarios/27-MANUAL-SUPERVISOR-CC.md'

export type AyudaPestanaSup = {
  /** Una frase: para qué sirve la pestaña. */
  queEs: string
  /** Pasos mínimos, en orden. */
  pasos: string[]
  /** Título exacto (sin «## ») de la sección del manual. */
  seccionManual: string
}

/** Mismo slug que usa el visor de Manuales para los id de los títulos. */
export function slugTituloManual(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
}

export const AYUDA_PESTANAS_SUP_CC: Record<string, AyudaPestanaSup> = {
  pendientes: {
    queEs: 'Lista del día con las tareas del supervisor y su hora límite: lo vencido sale en rojo, lo próximo en ámbar y lo hecho en verde.',
    pasos: [
      'Empiece por lo rojo (vencido) y lo ámbar (próximo): pulse «Ir a resolver» para abrir la pestaña donde se hace.',
      'Casi todo se marca solo al guardar en SIAC (apertura, huddle, QA, coaching, cierre, cortes de planta, incidentes). Lo que SIAC no registra se marca a mano (queda guardado con su correo y la hora): «Ya las revisé» y, los jueves, «Marcar como hecha».',
      'En «Seguimiento de calidad» vea por colaborador las gestiones que pasaron de 7 min de captura y pulse «Abrir en Consulta» para revisarlas.',
      'Se actualiza cada 10 min; use «Actualizar ahora» si acaba de guardar algo.',
      'Solo jefatura: en una tarea vencida aparece «Quitar alerta». Elija un motivo (obligatorio) y guarde. La alerta desaparece de la lista, la franja y los contadores, pero en «Eficiencia supervisores» la tarea sigue como estaba y muestra «Alerta quitada por … el …: motivo». El supervisor no puede quitar sus alertas.',
      'Solo jefatura: arriba aparece «Supervisores que requieren atención». Los jueves aparece además «Revisión semanal de supervisores»: vence el jueves a las 15:00; después se pone roja pero no desaparece: sigue visible («Vencida desde el jueves …») y se arrastra a los días y semanas siguientes hasta que la marque como verificada.',
    ],
    seccionManual: '24. Pendientes del supervisor: alertas con hora límite',
  },
  agentes: {
    queEs: 'Ve en vivo quién está en pausa, en correo o buzón, quién está en llamada y responde las solicitudes de pausa.',
    pasos: [
      'Revise el bloque «Solicitudes de pausa pendientes de autorización»: responda cada una con Autorizar o Rechazar en menos de 5 minutos.',
      'En «Agentes activos · Call Center» vigile la columna «Tiempo / Límite»: si aparece en rojo con (+mm:ss), la pausa se excedió.',
      'Si alguien se excedió, hable con la persona y pulse «Finalizar» para cerrar la pausa (queda su correo como quien la cerró).',
      'En «En llamada ahora» cierre las llamadas fantasma (sin FIN de la planta) con «Cerrar».',
    ],
    seccionManual: '6. Agente activo: ver al equipo en vivo',
  },
  pausas: {
    queEs: 'Reporte histórico de pausas y estados de calificación, con excesos, para revisar y exportar.',
    pasos: [
      'Elija «Desde» y «Hasta» (o un acceso rápido: Hoy, Últimos 7 días, Mes actual).',
      'Use «Filtro adicional → Solo con exceso de tiempo» para ver quién se pasó.',
      'Exporte con «Exportar Excel» o «Exportar PDF» si la jefatura lo pide.',
    ],
    seccionManual: '9. Reporte de pausas',
  },
  'respaldos-sheets': {
    queEs: 'Capacidad de los respaldos en Google Sheets (límite 10 000 000 de celdas por archivo), por dominio y archivo.',
    pasos: [
      'Revise la barra de cada archivo: verde, ámbar (cerca del umbral) o rojo (alcanzó el umbral).',
      'ADMIN, ROOT y JEFE_CC pueden ajustar el umbral de cada dominio entre 50 % y 90 %; se bloquea si no queda holgura para la mayor corrida esperada.',
      'Para medir ahora, ejecute revisarCapacidadRespaldosSheets en Apps Script (gas/siac/RespaldoSheetsCapacidad.js) y pulse «Actualizar vista».',
    ],
    seccionManual: '29. Respaldos Sheets: capacidad',
  },
  'admin-pausas': {
    queEs: 'Administrador de pausas: en vivo, catálogo de tipos de pausa y bitácora de auditoría.',
    pasos: [
      'En vivo: autorice, rechace o use «Forzar cierre» (pide motivo) cuando una pausa se excede y la persona no regresa.',
      'No cambie el catálogo sin instrucción de la jefatura: afecta a todo el equipo.',
    ],
    seccionManual: '7. Autorizar o rechazar pausas (bolsa de descanso de 30 minutos)',
  },
  productividad: {
    queEs: 'Gestiones registradas por colaborador en el día o rango.',
    pasos: ['Revise quién lleva pocas gestiones a media mañana y a media tarde, y converse con esa persona.'],
    seccionManual: '18. Otras pestañas de consulta',
  },
  'informe-semanal': {
    queEs: 'Informe oficial del ciclo jueves a miércoles (planta, gestiones, pausas e incidentes).',
    pasos: [
      'Cada jueves pulse «Jue–Mié cerrada».',
      'Revise las 5 secciones; si la planta no cargó, use «Completar / ajustar datos».',
      'Al final, «5. Quejas»: total de la semana, por dirección denunciada, por motivo (una queja con varios motivos cuenta en cada uno) y el detalle de cada queja. Sale también en el PDF y en la hoja «Quejas» del Excel.',
      'Descargue con «Descargar PDF» o «Descargar Excel» y envíelo a la jefatura.',
    ],
    seccionManual: '17. Informe Semanal',
  },
  'informe-da': {
    queEs: 'Informe estadístico mensual para la Dirección Administrativa (cuadros 1–5).',
    pasos: ['Lo prepara la jefatura a fin de mes; el supervisor solo verifica que los datos del mes estén completos.'],
    seccionManual: '18. Otras pestañas de consulta',
  },
  'solicitud-inspeccion': {
    queEs: 'Detalle y tablero de solicitudes de inspección derivadas desde el 130.',
    pasos: ['Revise semanalmente que cada solicitud tenga los datos completos de la empresa y del trabajador.'],
    seccionManual: '18. Otras pestañas de consulta',
  },
  'consulta-gestiones': {
    queEs: 'Busca las gestiones de un usuario por teléfono, correo o documento/ticket. Empieza vacía y no consulta hasta que usted pulsa «Consultar».',
    pasos: [
      'Hay un solo cuadro de búsqueda: escriba el dato y el tipo se detecta solo. Debajo aparece «Buscando por: …». Reglas: empieza con «@» → colaborador (ej. @nombre busca las gestiones que registró «nombre» seguido del dominio institucional); si tras la «@» viene un documento o ticket (@00000000-0, @CC_…) se busca ese documento o ticket; contiene «@» → correo; ticket CC_…; DUI (########-# o 9 dígitos) o PAS-/RES-/DCA- → documento; solo números → teléfono. 9 dígitos se toma como DUI (el teléfono local tiene 8 y con 503 tiene 11).',
      'Teléfono: encuentra los números guardados con 8 dígitos (antiguos) y con 503 (nuevos), y los internacionales con su código de país.',
      'Escriba el dato completo y pulse «Consultar» (o Enter). Se muestran las 50 gestiones más recientes.',
      'Haga clic en una fila para ver el detalle. Arriba aparecen ticket, fecha y hora, servicio, canal, colaborador, usuario, documento, id de la llamada y «Tiempo de captura» (si la gestión lo tiene). Debajo solo salen las secciones que ese servicio usa: asesoría e inspección muestran trámites y motivos (varios, en etiquetas); inspección agrega denunciante y empresa denunciada; conmutador muestra tipo de llamada y extensión; quejas, centros de recreación y alcaldía muestran sus propios datos.',
      'Los comentarios conservan los saltos de línea. En conmutador distinto de OTRO el formulario no pide comentarios, así que no se muestran cajas vacías ni el texto automático «Conmutador · …».',
      'Consulte solo cuando lo necesite: cada búsqueda gasta cuota de lectura.',
      'Para evaluar la calidad de esa gestión pulse «Evaluar calidad de esta gestión»: se abre el formulario QA ya cargado y la evaluación queda vinculada a la gestión (una por gestión).',
      'Si la evaluación de una gestión que no es queja encontró errores, en el cuadro «Corrección de la gestión» puede pedir la corrección al colaborador (plazo de 3 días por defecto), registrar una que usted hizo, cancelarla o reabrirla; todo queda en un historial.',
    ],
    seccionManual: '18. Otras pestañas de consulta',
  },
  'llamadas-sin-formulario': {
    queEs: 'Solo lectura: llamadas contestadas que no tienen su formulario, con el total por colaborador.',
    pasos: [
      'Elija el período: «Hoy», «Ciclo Jue–Mié en curso» (del jueves a hoy), «Ciclo Jue–Mié anterior» (último ciclo cerrado) o «Rango de fechas» (máximo 31 días). Pulse «Consultar».',
      'En «Por colaborador» vea cuántas contestadas, con formulario y sin formulario tiene cada uno. Haga clic en una fila para ver solo ese colaborador; también puede usar la lista «Colaborador».',
      'En el detalle vea inicio, colaborador (nombre registrado), teléfono, duración, extensión e id de llamada.',
      '«En captura (< 7 min)» marca llamadas que terminaron hace menos de 7 minutos: el colaborador todavía puede estar llenando el formulario. Vuelva a consultar después.',
      'Desde aquí no se registra ni se corrige nada: el colaborador registra la llamada con «Ver y registrar» → «Registrar en formulario» en su panel.',
      'No se carga nada hasta que pulsa «Consultar»; cada consulta gasta cuota de lectura.',
    ],
    seccionManual: '28. Llamadas sin formulario (solo lectura)',
  },
  kpi: {
    queEs: 'Meta diaria por colaborador (KPI), demanda real de la planta y llamadas perdidas por franja.',
    pasos: [
      'Pulse «Jue–Mié en curso» y lea la tarjeta «KPI exigido por colaborador».',
      'Si el equipo de hoy no es de 6, cambie «Colaboradores evaluados» y pulse «Recalcular» (solo vale para su sesión).',
      'Solo jefatura: «Aplicar recálculo» guarda el divisor, el piso y el ciclo Jue–Mié para todos los colaboradores, con confirmación e historial.',
      'El ciclo elegido al aplicar vale hasta el siguiente jueves; después el KPI avanza solo al último ciclo Jue–Mié cerrado. El divisor y el piso aplicados siguen vigentes hasta la próxima aplicación. Puede aplicar a mano cualquier día.',
      'Revise «Demanda perdida por franja»: las franjas en rojo con «Sin agentes disponibles» indican que faltó gente en línea.',
      'En la tabla de agentes compare «Prom/día» contra «Meta ajustada».',
    ],
    seccionManual: '10. KPI semanal',
  },
  monitoreo: {
    queEs: 'Evaluación de calidad de una llamada o correo (QA), con 8 criterios ponderados.',
    pasos: [
      'Elija «Agente evaluado» y «Fecha del evento / gestión».',
      'Escriba la referencia (teléfono o correo) de la gestión evaluada.',
      'Califique los 8 criterios del 1 al 5 (ninguno puede quedar en 0).',
      'Escriba «Hecho observado», «Evidencia» y «Observación / recomendación» y pulse «Guardar evaluación».',
      'Escuche la llamada completa, de inicio a fin, y marque «Confirmo que escuché la llamada completa, de inicio a fin».',
      'Meta: 3 monitoreos en la mañana y 3 en la tarde cada día hábil, y al menos 1 por colaborador al día. Si dice «ya fue monitoreado hoy», elija otro colaborador.',
      'Si no aprobó (menos de 80) o hubo error crítico, haga el coaching ese mismo día o el siguiente.',
      'Para ver una evaluación guardada, haga clic en su fila o folio en «Registros»: se abre completa, en solo lectura, con su historial de cambios.',
      'Jefatura, ADMIN y ROOT pueden pulsar «Editar» en el registro abierto para corregir criterios, errores críticos y observaciones, con motivo obligatorio; queda historial inmutable.',
      'Para evaluar una gestión concreta (aunque el colaborador ya tenga su monitoreo del día) use «Evaluar calidad de esta gestión» en Consulta de gestiones, en Pendientes (gestiones largas) o en Quejas (revisión). Esa evaluación queda vinculada a la gestión y no usa el límite diario.',
    ],
    seccionManual: '11. QA / Monitoreo: evaluar una llamada',
  },
  'quejas-revision': {
    queEs: 'Control de calidad de las quejas del Buzón: usted da su visto bueno a cada queja o la pasa a Monitoreo.',
    pasos: [
      'Elija el ciclo (jueves a miércoles) y filtre por «Pendiente de revisión».',
      'Pulse «Ver y revisar»: lea el resumen del usuario y el comentario del colaborador completos.',
      'Pulse «Aprobar (OK)» si está bien, o «Pasar a Monitoreo» con el motivo (mínimo 10 caracteres) para que se evalúe.',
      'Si la queja tiene datos incompletos (dirección, sede o motivo) debe justificar por qué la aprueba.',
      'Pulse «Ver formulario original (solo lectura)» para ver todo lo que registró el colaborador.',
      'Resultado de Monitoreo (supervisor distinto de quien la envió, o jefatura): «Registrar resultado» → «Evaluar en QA»: se abre el formulario QA vinculado a la queja. Al guardarlo, el puntaje y la observación pasan a la queja y SIAC sugiere «Requiere seguimiento» si no aprobó o hubo error crítico; usted elige el resultado final.',
      'Solo jefatura reabre una revisión (con comentario); la evaluación vinculada se conserva.',
      'Cada decisión queda en un historial que no se puede editar (quién, cuándo y con qué comentario). No puede revisar una queja que usted mismo capturó.',
    ],
    seccionManual: '26. Quejas: revisión de calidad',
  },
  'calidad-resumen': {
    queEs: 'Solo jefatura: evaluaciones de calidad por supervisor y por colaborador en el ciclo jueves–miércoles, con quejas aprobadas o enviadas a Monitoreo y hallazgos repetidos.',
    pasos: [
      'Elija el ciclo (jueves a miércoles) y pulse «Actualizar».',
      '«Por supervisor»: evaluaciones hechas (muestreo y vinculadas), puntaje promedio, aprobadas, críticas y quejas aprobadas, enviadas a Monitoreo y con resultado.',
      '«Por colaborador»: evaluaciones recibidas, puntaje promedio, no aprobadas y hallazgos repetidos (con o sin coaching).',
      'Pulse un nombre para filtrar la lista de evaluaciones; «Ver evaluación y gestión» abre la evaluación y el formulario original en solo lectura.',
      '«Correcciones de gestiones»: las pedidas en el ciclo y todas las que siguen sin hacer, con quién las pidió y las corrigió, el plazo (rojo si venció) y su «Historial».',
    ],
    seccionManual: '27. Calidad: evaluaciones vinculadas, hallazgos repetidos y resumen',
  },
  coaching: {
    queEs: 'Registro de la retroalimentación al colaborador (formal o informal), vinculada a sus QA.',
    pasos: [
      'Elija el agente; el sistema carga sus QA del periodo: marque el QA que origina la sesión.',
      'Llene Hecho objetivo, Brecha, Comportamiento esperado, Fortalezas y Mejoras.',
      'Escriba la «Acción de mejora» y el «Compromiso del agente» con sus palabras, y una «Fecha seguimiento».',
      'Pulse «Guardar coaching».',
      'Arriba, «Hallazgos repetidos» lista a quien acumuló el mismo hallazgo (criterio fallado, error crítico o alerta) 3 veces en el ciclo jueves–miércoles o 5 en el mes: pulse «Preparar coaching» y el formulario se llena con esas evaluaciones.',
    ],
    seccionManual: '12. Coaching: cómo dar retroalimentación',
  },
  cumplimiento: {
    queEs: 'Verificación de cumplimiento institucional y acciones correctivas de piso.',
    pasos: [
      'Úselo cuando un coaching no fue suficiente o hay un incumplimiento de norma.',
      'Marque cada punto Cumple / No cumple / N/A, la evidencia y la fecha límite; pulse «Guardar cumplimiento».',
    ],
    seccionManual: '13. Cumplimiento',
  },
  pip: {
    queEs: 'Plan de mejora de 30 días cuando, tras coachings documentados, el colaborador no mejora.',
    pasos: [
      'Elija el agente y marque los coaching y QA que lo justifican.',
      'Agregue objetivos medibles con «+ Objetivo» y pulse «Abrir PIP 30 días».',
      'Al vencer, pida a la jefatura que lo cierre (Cumplió / Parcial / No cumplió).',
    ],
    seccionManual: '14. PIP: plan de mejora de 30 días',
  },
  piso: {
    queEs: 'Disciplina del turno: apertura + huddle, flash intradía y cierre con entrega.',
    pasos: [
      'Al iniciar: elija el Turno, complete asistencia y checklist y pulse «Guardar apertura / huddle».',
      'Si el servicio sale de verde: registre un flash con «Registrar flash».',
      'Al terminar: complete el cierre y el handover y pulse «Guardar cierre».',
    ],
    seccionManual: '15. Piso: apertura, flash y cierre de turno',
  },
  incidentes: {
    queEs: 'Bitácora de fallas (planta, SIAC, energía, personal) y comentarios para el Informe Semanal.',
    pasos: [
      'Elija una plantilla, describa qué pasó, la acción inmediata y la afectación.',
      'Pulse «Registrar incidente / comentario».',
      'Cuando se resuelva, cambie el estado hasta «cerrado» (antes de 72 horas).',
    ],
    seccionManual: '16. Incidentes',
  },
  'eficiencia-sup': {
    queEs: 'Solo jefatura: cuántas tareas de cada supervisor quedaron a tiempo, tarde o sin cumplir, con su eficiencia y atraso promedio, y dónde documentar la evaluación.',
    pasos: [
      'Elija el rango (por defecto los últimos 7 días, máximo 14 días hábiles), el supervisor si quiere y pulse «Consultar».',
      'Revise la eficiencia (verde desde 85 %, amarillo desde 70 %) y las columnas «Tarde» y «No cumplidas».',
      'Use «Ver detalle» para ver cada tarea: hora límite, hora en que se registró y resultado. Ahí mismo puede «Documentar evaluación» (acción, comentario, compromiso).',
      'Antes de concluir, revise el contexto: ausencias, turnos, fallas de planta. Vea el Manual del Jefe (28).',
    ],
    seccionManual: '24. Pendientes del supervisor: alertas con hora límite',
  },
  'eva-sup': {
    queEs: 'Evaluación trimestral del supervisor (la llena la jefatura).',
    pasos: ['Úsela junto con «Gestión de supervisión» como evidencia objetiva del trimestre.'],
    seccionManual: '20. Gestión de supervisión: cómo se mide su trabajo',
  },
  tablero: {
    queEs: 'Tablero híbrido con la planta en vivo (requiere red del Ministerio y extensión Bridge 1.5.0).',
    pasos: [
      'Déjelo abierto o deje abierta cualquier pestaña de Supervisión: su sesión captura la planta cada 15 min.',
      'Si no ve datos, revise la extensión en chrome://extensions y recargue SIAC con Ctrl+F5.',
    ],
    seccionManual: '19. Extensión Bridge 1.5.0 y capturas de planta',
  },
  'gestion-sup': {
    queEs: 'Mide su propio trabajo como supervisor con lo que ya registra en SIAC y da evidencia a la jefatura.',
    pasos: [
      'Elija el período (por defecto la semana Jue–Mié en curso).',
      'Revise su «Índice de supervisión» y qué componentes están en rojo o «Sin datos».',
      'Abra «Calidad por colaborador»: complete la retroalimentación pendiente y evalúe a quien aparece «sin evaluación».',
    ],
    seccionManual: '20. Gestión de supervisión: cómo se mide su trabajo',
  },
}
