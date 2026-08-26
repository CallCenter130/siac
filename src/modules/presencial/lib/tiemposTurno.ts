/**
 * Cálculo de tiempos de estadía (AWT/AST) — solo cliente o al cerrar turno.
 * No escribe ticks a Firestore.
 */

export type TimestampsTurno = {
  tomadoAt?: string
  llamadoAt?: string
  inicioAtencionAt?: string
  finAtencionAt?: string
}

export type TiemposCierre = {
  /** Desde primer llamado hasta inicio de atención (o fin si no se presentó / cerró sin iniciar). */
  esperaTrasLlamadoMs: number | null
  /** Desde inicio de atención hasta cierre. Solo si hubo atención. */
  atencionMs: number | null
}

function parseTs(iso: string | undefined): number {
  if (!iso) return NaN
  const n = Date.parse(iso)
  return Number.isFinite(n) ? n : NaN
}

/** Duración viva en pantalla (ahora = Date.now() o tick). */
export function tiemposEnVivo(
  stamps: Pick<TimestampsTurno, 'llamadoAt' | 'inicioAtencionAt'>,
  ahoraMs: number,
  atendiendo: boolean
): { esperaTrasLlamadoMs: number | null; atencionMs: number | null } {
  const llamadoMs = parseTs(stamps.llamadoAt)
  const inicioMs = parseTs(stamps.inicioAtencionAt)
  const yaInicio = !Number.isNaN(inicioMs) && atendiendo

  const esperaTrasLlamadoMs = !Number.isNaN(llamadoMs)
    ? Math.max(0, (yaInicio ? inicioMs : ahoraMs) - llamadoMs)
    : null

  const atencionMs = yaInicio ? Math.max(0, ahoraMs - inicioMs) : null

  return { esperaTrasLlamadoMs, atencionMs }
}

/** Resumen al cerrar (finalizar / no presentado). Una sola vez por turno. */
export function tiemposAlCerrar(stamps: TimestampsTurno, finIso?: string): TiemposCierre {
  const finMs = parseTs(finIso || stamps.finAtencionAt) || Date.now()
  const llamadoMs = parseTs(stamps.llamadoAt)
  const inicioMs = parseTs(stamps.inicioAtencionAt)

  let esperaTrasLlamadoMs: number | null = null
  if (!Number.isNaN(llamadoMs)) {
    const finEspera = !Number.isNaN(inicioMs) ? inicioMs : finMs
    esperaTrasLlamadoMs = Math.max(0, finEspera - llamadoMs)
  }

  let atencionMs: number | null = null
  if (!Number.isNaN(inicioMs)) {
    atencionMs = Math.max(0, finMs - inicioMs)
  }

  return { esperaTrasLlamadoMs, atencionMs }
}

export function promedioMs(suma: number | undefined, n: number | undefined): number | null {
  if (!n || n <= 0 || !Number.isFinite(suma)) return null
  return Math.round((suma || 0) / n)
}

export function formatDuracionMs(ms: number | null | undefined): string {
  if (ms == null || !Number.isFinite(ms) || ms < 0) return '—'
  const total = Math.floor(ms / 1000)
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}
