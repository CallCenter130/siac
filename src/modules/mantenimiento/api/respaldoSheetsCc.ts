import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore'
import { getSiacFirestore } from '@/core/firebase'
import {
  RESPALDO_SHEETS_COL_CONFIG,
  RESPALDO_SHEETS_COL_ESTADO,
  RESPALDO_SHEETS_DOC_UMBRALES,
  RESPALDO_SHEETS_DOMINIOS,
  RESPALDO_SHEETS_UMBRAL_DEFAULT,
  type RespaldoSheetsDominio,
  type RespaldoSheetsEstado,
  evaluarUmbralRespaldo,
  umbralRespaldoValido,
} from '../lib/respaldoSheetsCc'

export type UmbralesRespaldo = Partial<Record<RespaldoSheetsDominio, number>>

export type CambioUmbralesRespaldo = {
  id: string
  umbrales: UmbralesRespaldo
  anteriores: UmbralesRespaldo
  actualizadoPor: string
  actualizadoEn: string
}

function num(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : 0
}

function tsIso(v: unknown): string {
  if (v && typeof v === 'object' && 'toDate' in v && typeof (v as { toDate: unknown }).toDate === 'function') {
    return (v as { toDate: () => Date }).toDate().toISOString()
  }
  return typeof v === 'string' ? v : ''
}

export async function leerEstadosRespaldoSheets(): Promise<RespaldoSheetsEstado[]> {
  const db = getSiacFirestore()
  const out: RespaldoSheetsEstado[] = []
  for (const d of RESPALDO_SHEETS_DOMINIOS) {
    const snap = await getDoc(doc(db, RESPALDO_SHEETS_COL_ESTADO, d))
    if (!snap.exists()) continue
    const x = snap.data() as Record<string, unknown>
    const archivos = Array.isArray(x.archivos) ? (x.archivos as Record<string, unknown>[]) : []
    out.push({
      dominio: d,
      nombre: typeof x.nombre === 'string' ? x.nombre : undefined,
      rota: x.rota === true,
      parte: num(x.parte),
      umbralPct: umbralRespaldoValido(x.umbralPct) ? x.umbralPct : RESPALDO_SHEETS_UMBRAL_DEFAULT,
      mayorCorridaCeldas: num(x.mayorCorridaCeldas) || undefined,
      archivos: archivos.map((a) => ({
        id: String(a.id || ''),
        nombre: String(a.nombre || ''),
        url: String(a.url || (a.id ? `https://docs.google.com/spreadsheets/d/${String(a.id)}/edit` : '')),
        parte: num(a.parte),
        activo: a.activo === true,
        filas: num(a.filas),
        columnas: num(a.columnas),
        celdasUsadas: num(a.celdasUsadas),
        pctUsado: num(a.pctUsado),
      })),
      alertas: Array.isArray(x.alertas) ? x.alertas.map(String) : [],
      ultimaCorrida: typeof x.ultimaCorrida === 'string' ? x.ultimaCorrida : '',
      historialPct: Array.isArray(x.historialPct)
        ? (x.historialPct as Record<string, unknown>[]).map((h) => ({ en: String(h.en || ''), pct: num(h.pct), parte: num(h.parte) }))
        : [],
    })
  }
  return out
}

export async function leerUmbralesRespaldoSheets(): Promise<UmbralesRespaldo> {
  const snap = await getDoc(doc(getSiacFirestore(), RESPALDO_SHEETS_COL_CONFIG, RESPALDO_SHEETS_DOC_UMBRALES))
  const u = snap.exists() ? (snap.data().umbrales as Record<string, unknown> | undefined) : undefined
  const out: UmbralesRespaldo = {}
  for (const d of RESPALDO_SHEETS_DOMINIOS) {
    if (u && umbralRespaldoValido(u[d])) out[d] = u[d]
  }
  return out
}

export async function leerHistorialUmbralesRespaldoSheets(): Promise<CambioUmbralesRespaldo[]> {
  const q = query(
    collection(getSiacFirestore(), RESPALDO_SHEETS_COL_CONFIG, RESPALDO_SHEETS_DOC_UMBRALES, 'historial'),
    orderBy('actualizadoEn', 'desc'),
    limit(20),
  )
  const snap = await getDocs(q)
  return snap.docs.map((s) => {
    const x = s.data()
    return {
      id: s.id,
      umbrales: (x.umbrales || {}) as UmbralesRespaldo,
      anteriores: (x.anteriores || {}) as UmbralesRespaldo,
      actualizadoPor: String(x.actualizadoPor || ''),
      actualizadoEn: tsIso(x.actualizadoEn),
    }
  })
}

/**
 * Guarda el umbral de un dominio (50–90 %) si la holgura restante cubre la mayor corrida esperada.
 * Escribe el doc de configuración y la entrada inmutable de auditoría en el mismo lote.
 */
export async function guardarUmbralRespaldoSheets(input: {
  dominio: RespaldoSheetsDominio
  umbral: number
  estado: RespaldoSheetsEstado | undefined
  actorEmail: string
  actorUid: string
}): Promise<void> {
  const activo = input.estado?.archivos.find((a) => a.activo)
  const ev = evaluarUmbralRespaldo({
    dominio: input.dominio,
    umbral: input.umbral,
    celdasActivo: activo?.celdasUsadas ?? 0,
    rota: input.estado?.rota ?? input.dominio !== 'GESTIONES_CC',
    mayorCorrida: input.estado?.mayorCorridaCeldas,
  })
  if (!ev.ok) throw new Error(ev.motivo || 'Umbral no permitido.')
  const db = getSiacFirestore()
  const anteriores = await leerUmbralesRespaldoSheets()
  const umbrales: UmbralesRespaldo = { ...anteriores, [input.dominio]: input.umbral }
  const base = {
    umbrales,
    actualizadoPor: input.actorEmail,
    actualizadoPorUid: input.actorUid,
    actualizadoEn: serverTimestamp(),
  }
  const batch = writeBatch(db)
  batch.set(doc(db, RESPALDO_SHEETS_COL_CONFIG, RESPALDO_SHEETS_DOC_UMBRALES), base)
  const histRef = doc(collection(db, RESPALDO_SHEETS_COL_CONFIG, RESPALDO_SHEETS_DOC_UMBRALES, 'historial'))
  batch.set(histRef, { ...base, anteriores })
  await batch.commit()
}
