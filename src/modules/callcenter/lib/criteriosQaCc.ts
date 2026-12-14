/**
 * Criterios, errores críticos y alertas del QA CC (CC-PCD-MON-001 V2). Lógica pura (sin Firebase):
 * la usan el formulario, la detección de hallazgos repetidos y las pruebas.
 */

/** Criterios oficiales ponderados (total 100%). Nivel 0=sin evaluar, 1–5 conductual. */
export const ITEMS_MONITOREO_CC = [
  {
    id: 'saludo',
    label: 'Saludo y protocolo',
    peso: 10,
    rubrica3: 'Cumple identificación institucional con omisión menor sin impacto.',
    rubrica1: 'Omite o realiza incorrectamente la identificación institucional.',
    rubrica5: 'Identificación correcta, tono profesional y protocolo completo.',
  },
  {
    id: 'necesidad',
    label: 'Identificación / comprensión de la necesidad',
    peso: 15,
    rubrica3: 'Comprende el motivo con preguntas suficientes.',
    rubrica1: 'No identifica el motivo o confunde el servicio.',
    rubrica5: 'Diagnóstico preciso con preguntas pertinentes y confirmación.',
  },
  {
    id: 'escucha',
    label: 'Escucha activa',
    peso: 15,
    rubrica3: 'Atiende sin interrupciones graves; confirma lo esencial.',
    rubrica1: 'Interrumpe o no escucha; pierde información clave.',
    rubrica5: 'Escucha plena, parafrasea y valida comprensión.',
  },
  {
    id: 'exactitud',
    label: 'Exactitud de la información',
    peso: 25,
    rubrica3: 'Información correcta en lo principal; detalle menor imperfecto.',
    rubrica1: 'Información incorrecta o no vigente con riesgo al usuario.',
    rubrica5: 'Exactitud total, fuentes institucionales y tiempos/canales correctos.',
  },
  {
    id: 'comunicacion',
    label: 'Comunicación',
    peso: 10,
    rubrica3: 'Lenguaje claro y cortés.',
    rubrica1: 'Lenguaje inadecuado o confuso que impide la atención.',
    rubrica5: 'Claridad, empatía e institucionalidad sobresalientes.',
  },
  {
    id: 'resolucion',
    label: 'Resolución / orientación',
    peso: 15,
    rubrica3: 'Orienta o resuelve de forma adecuada.',
    rubrica1: 'Orientación incorrecta o sin derivación cuando correspondía.',
    rubrica5: 'Resolución/orientación completa con próximos pasos claros.',
  },
  {
    id: 'registro',
    label: 'Registro de la gestión (SIAC)',
    peso: 5,
    rubrica3: 'Registro completo y tipificación correcta.',
    rubrica1: 'Sin registro o tipificación incorrecta.',
    rubrica5: 'Registro ejemplar, notas claras y clasificación exacta.',
  },
  {
    id: 'cierre',
    label: 'Cierre',
    peso: 5,
    rubrica3: 'Confirma y despide según protocolo.',
    rubrica1: 'Cierre ausente o brusco sin confirmación.',
    rubrica5: 'Confirmación, resumen y despedida impecables.',
  },
] as const

export type ItemMonitoreoId = (typeof ITEMS_MONITOREO_CC)[number]['id']

export const ERRORES_CRITICOS_QA = [
  'info_incorrecta',
  'info_incompleta',
  'violacion_protocolo',
  'registro_incorrecto',
  'escalamiento_incorrecto',
  'trato_inadecuado',
  'proteccion_datos',
  'otro',
] as const

export type ErrorCriticoQa = (typeof ERRORES_CRITICOS_QA)[number]

export const BANDERAS_ROJAS_CC = [
  'posible_soborno',
  'conflicto_interes',
  'trato_indebido',
  'fuga_informacion',
  'proteccion_datos',
  'otro',
] as const

export type BanderaRojaCc = (typeof BANDERAS_ROJAS_CC)[number]

export const UMBRAL_QA_APROBADO = 80

export const LABEL_ERROR_CRITICO_QA: Record<ErrorCriticoQa, string> = {
  info_incorrecta: 'Información incorrecta',
  info_incompleta: 'Información incompleta',
  violacion_protocolo: 'Violación de protocolo',
  registro_incorrecto: 'Registro incorrecto',
  escalamiento_incorrecto: 'Escalamiento incorrecto',
  trato_inadecuado: 'Trato inadecuado',
  proteccion_datos: 'Tratamiento indebido de datos',
  otro: 'Otro',
}

export const LABEL_BANDERA_ROJA_CC: Record<BanderaRojaCc, string> = {
  posible_soborno: 'Posible soborno',
  conflicto_interes: 'Conflicto de interés',
  trato_indebido: 'Trato indebido',
  fuga_informacion: 'Fuga de información',
  proteccion_datos: 'Riesgo protección de datos',
  otro: 'Otro',
}
