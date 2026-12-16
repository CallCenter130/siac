/** Capacidad de respaldos en Google Sheets (secundario). Lógica pura compartida con pruebas. */
export const RESPALDO_SHEETS_LIMITE_CELDAS = 10_000_000
export const RESPALDO_SHEETS_UMBRAL_DEFAULT = 85
export const RESPALDO_SHEETS_UMBRAL_MIN = 50
export const RESPALDO_SHEETS_UMBRAL_MAX = 90
export const RESPALDO_SHEETS_COL_ESTADO = 'ccRespaldoSheetsEstado'
export const RESPALDO_SHEETS_COL_CONFIG = 'ccRespaldoSheetsConfig'
export const RESPALDO_SHEETS_DOC_UMBRALES = 'umbrales'

export const RESPALDO_SHEETS_DOMINIOS = [
  'GESTIONES_CC',
  'TURNOS',
  'HIST_GESTIONES',
  'HIST_CASOS',
  'KPI_META',
  'PRODUCTIVIDAD',
] as const
export type RespaldoSheetsDominio = (typeof RESPALDO_SHEETS_DOMINIOS)[number]

export const RESPALDO_SHEETS_NOMBRES: Record<RespaldoSheetsDominio, string> = {
  GESTIONES_CC: 'Gestiones Call Center (DB_DatosCCSIAC, archivo único)',
  TURNOS: 'Fin de día / turnos (SIAC_HIST_TURNOS)',
  HIST_GESTIONES: 'Histórico persistente de gestiones',
  HIST_CASOS: 'Histórico persistente de casos',
  KPI_META: 'Meta KPI diaria (SIAC_HIST_KPI_META)',
  PRODUCTIVIDAD: 'Productividad',
}

/** Mayor corrida esperada (celdas = filas × columnas), igual que en Apps Script. */
export const RESPALDO_SHEETS_MAYOR_CORRIDA: Record<RespaldoSheetsDominio, { filas: number; columnas: number }> = {
  GESTIONES_CC: { filas: 15000, columnas: 43 },
  PRODUCTIVIDAD: { filas: 12000, columnas: 13 },
  TURNOS: { filas: 3000, columnas: 41 },
  HIST_GESTIONES: { filas: 5000, columnas: 27 },
  HIST_CASOS: { filas: 2000, columnas: 16 },
  KPI_META: { filas: 200, columnas: 16 },
}

export type RespaldoSheetsArchivo = {
  id: string
  nombre: string
  url: string
  parte: number
  activo: boolean
  filas: number
  columnas: number
  celdasUsadas: number
  pctUsado: number
}

export type RespaldoSheetsEstado = {
  dominio: RespaldoSheetsDominio
  nombre?: string
  rota?: boolean
  parte?: number
  umbralPct?: number
  mayorCorridaCeldas?: number
  archivos: RespaldoSheetsArchivo[]
  alertas: string[]
  ultimaCorrida?: string
  historialPct: { en: string; pct: number; parte: number }[]
}

export function umbralRespaldoValido(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v >= RESPALDO_SHEETS_UMBRAL_MIN && v <= RESPALDO_SHEETS_UMBRAL_MAX
}

export function mayorCorridaCeldas(d: RespaldoSheetsDominio): number {
  const m = RESPALDO_SHEETS_MAYOR_CORRIDA[d]
  return m.filas * m.columnas
}

/**
 * Holgura: el espacio que queda entre lo usado por el archivo activo y el umbral debe cubrir la mayor
 * corrida esperada. En dominios que rotan, si ya está sobre el umbral la próxima escritura abre archivo nuevo.
 */
export function evaluarUmbralRespaldo(input: {
  dominio: RespaldoSheetsDominio
  umbral: number
  celdasActivo: number
  rota: boolean
  mayorCorrida?: number
}): { ok: boolean; holgura: number; requerida: number; motivo?: string } {
  const requerida = input.mayorCorrida ?? mayorCorridaCeldas(input.dominio)
  if (!umbralRespaldoValido(input.umbral)) {
    return { ok: false, holgura: 0, requerida, motivo: `El umbral debe estar entre ${RESPALDO_SHEETS_UMBRAL_MIN} % y ${RESPALDO_SHEETS_UMBRAL_MAX} %.` }
  }
  const tope = (RESPALDO_SHEETS_LIMITE_CELDAS * input.umbral) / 100
  const holgura = tope - input.celdasActivo
  if (input.rota && input.celdasActivo >= tope) return { ok: true, holgura, requerida }
  if (holgura < requerida) {
    return {
      ok: false,
      holgura,
      requerida,
      motivo: `Con ${input.umbral} % la holgura es ${Math.max(0, Math.round(holgura)).toLocaleString('es-SV')} celdas y la mayor corrida esperada necesita ${requerida.toLocaleString('es-SV')}. Suba el umbral.`,
    }
  }
  return { ok: true, holgura, requerida }
}

export type NivelCapacidad = 'verde' | 'ambar' | 'rojo'
/** Verde: lejos; ámbar: a 10 puntos o menos del umbral; rojo: alcanzó o superó el umbral. */
export function nivelCapacidad(pct: number, umbral: number): NivelCapacidad {
  if (pct >= umbral) return 'rojo'
  if (pct >= umbral - 10) return 'ambar'
  return 'verde'
}
