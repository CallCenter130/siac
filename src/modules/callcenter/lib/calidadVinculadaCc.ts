/**
 * Evaluaciones de calidad VINCULADAS a una gestión (lógica pura, sin Firebase ni React).
 *
 * «Por esa gestión se hace una gestión de calidad»: cualquier gestión del Call Center (o una queja
 * en Monitoreo) puede abrir el formulario QA existente (CC-PCD-MON-001 V2) ya cargado con la
 * referencia de la gestión. La evaluación queda en `ccMonitoreoCalidad/G_{gestionId}`:
 * - un id determinístico por gestión (una sola evaluación por gestión, sin candado aparte);
 * - NO usa el candado diario `ccQaDiaColaborador` (ese sigue siendo del muestreo diario, uno por
 *   colaborador por día), así se pueden evaluar varias gestiones del mismo colaborador el mismo día;
 * - para no inflar las metas diarias (3 + 3 por supervisor y 1 por colaborador), las métricas
 *   cuentan como máximo UNA evaluación por colaborador por día (`qaParaMetricasDiariasCc`),
 *   que es exactamente lo que garantizaba el candado antes.
 */

export type OrigenEvaluacionQa = 'MUESTREO' | 'GESTION' | 'QUEJA'

export const LABEL_ORIGEN_EVALUACION_QA: Record<OrigenEvaluacionQa, string> = {
  MUESTREO: 'Muestreo diario',
  GESTION: 'Gestión vinculada',
  QUEJA: 'Queja en Monitoreo',
}

export type VinculoGestionQa = {
  origen: 'GESTION' | 'QUEJA'
  gestionId: string
  ticket: string
  agenteEmail: string
  /** Nombre guardado en la gestión (la pantalla lo resuelve con el directorio de nombres). */
  agenteNombre: string
  /** Día SV de la gestión (YYYY-MM-DD). */
  fechaSv: string
  canal: string
  canalContacto: 'telefono' | 'correo'
  telefono: string
  correoContacto: string
  tipoServicio: string
}

export const PREFIJO_QA_GESTION = 'G_'

const RE_ID_GESTION = /^[A-Za-z0-9_-]{1,120}$/

/** Id de la evaluación vinculada: `G_{gestionId}` (las reglas exigen ese formato). */
export function idQaGestionCc(gestionId: string): string {
  const g = String(gestionId || '').trim()
  if (!RE_ID_GESTION.test(g)) throw new Error('Id de gestión no válido para vincular la evaluación.')
  return PREFIJO_QA_GESTION + g
}

export function origenEvaluacionQa(d: { origenEvaluacion?: unknown; gestionId?: unknown }): OrigenEvaluacionQa {
  if (d.origenEvaluacion === 'QUEJA' || d.origenEvaluacion === 'GESTION') return d.origenEvaluacion
  return typeof d.gestionId === 'string' && d.gestionId ? 'GESTION' : 'MUESTREO'
}

export function esEvaluacionVinculada(d: { origenEvaluacion?: unknown; gestionId?: unknown }): boolean {
  return origenEvaluacionQa(d) !== 'MUESTREO'
}

/** Arma el vínculo desde una fila de Consulta de gestiones (mismo mapeo del detalle de solo lectura). */
export function vinculoDesdeFilaConsultaCc(
  fila: {
    id: string
    ticket: string
    dia: string
    canal: string
    telefono: string
    colaborador: string
    colaboradorEmail?: string
    tipoServicio: string
  },
  origen: 'GESTION' | 'QUEJA' = 'GESTION'
): VinculoGestionQa {
  const correo = /correo|mail|buz[oó]n/i.test(fila.canal)
  return {
    origen,
    gestionId: fila.id,
    ticket: fila.ticket,
    agenteEmail: String(fila.colaboradorEmail || '').trim().toLowerCase(),
    agenteNombre: fila.colaborador || '',
    fechaSv: fila.dia,
    canal: fila.canal,
    canalContacto: correo ? 'correo' : 'telefono',
    telefono: correo ? '' : fila.telefono || '',
    correoContacto: '',
    tipoServicio: fila.tipoServicio || '',
  }
}

const low = (s: unknown) => String(s ?? '').trim().toLowerCase()

/**
 * Para las metas diarias (QA mañana/tarde, cobertura por colaborador, eficiencia del supervisor):
 * deja como máximo UNA evaluación por colaborador y día. Prefiere la del muestreo diario; si el
 * colaborador solo tuvo evaluaciones vinculadas ese día, cuenta la primera (por `creadoEn`).
 */
export function qaParaMetricasDiariasCc<
  T extends { fecha: string; agenteEmail: string; creadoEn?: string; origenEvaluacion?: unknown; gestionId?: unknown },
>(rows: T[]): T[] {
  const elegido = new Map<string, T>()
  for (const r of rows) {
    const k = `${r.fecha}|${low(r.agenteEmail)}`
    const prev = elegido.get(k)
    if (!prev) {
      elegido.set(k, r)
      continue
    }
    const rMu = !esEvaluacionVinculada(r)
    const pMu = !esEvaluacionVinculada(prev)
    if (rMu && !pMu) elegido.set(k, r)
    else if (rMu === pMu && String(r.creadoEn || '') < String(prev.creadoEn || '')) elegido.set(k, r)
  }
  const keep = new Set(elegido.values())
  return rows.filter((r) => keep.has(r))
}

/**
 * Resultado sugerido para la queja a partir de la evaluación: no aprobada o con error crítico →
 * «Requiere seguimiento». El revisor siempre puede cambiarlo. '' = sin sugerencia.
 */
export function resultadoQuejaSugeridoDesdeQa(q: { aprobado?: boolean; incumplimientoCritico?: boolean }): 'SEGUIMIENTO' | '' {
  return q.aprobado === false || q.incumplimientoCritico === true ? 'SEGUIMIENTO' : ''
}

/** Observación de Monitoreo de una queja a partir de su evaluación QA (máx. 1000 caracteres). */
export function observacionMonitoreoDesdeQa(q: {
  folio: string
  score: number
  clasificacion: string
  comentario?: string
  hechoObservado?: string
}): string {
  const texto = String(q.comentario || '').trim() || String(q.hechoObservado || '').trim()
  return `QA ${q.folio}: ${q.score}/100 · ${q.clasificacion}.${texto ? ` ${texto}` : ''}`.slice(0, 1000)
}
