/**
 * Timeline ciudadano (F1.3): une turnos STT + gestiones ATUS-SIAC + casos por KEY_ATUS.
 * `fetchHistorialCiudadano` suma las gestiones del ATUS legado (Web App) con su origen.
 */
import {
  collection,
  getDocs,
  limit,
  orderBy,
  query,
  where,
} from 'firebase/firestore'
import { getSiacFirestore } from '@/core'
import { mapTurno } from '@/modules/presencial/api/turnos'
import { fetchGestionesByKey } from '@/modules/atus/api/gestiones'
import { fetchGestionesAtusLegado } from '@/modules/atus/api/historialAtus'
import { historialSiacCache } from '@/modules/atus/lib/cacheHistorialSiac'
import {
  unirHistorial,
  type HistorialUnificado,
  type OrigenHistorial,
} from '@/modules/atus/lib/historialUnificado'
import { mapCaso } from './casos'

export type TimelineEventoTipo = 'TURNO' | 'GESTION' | 'CASO'

export type TimelineEvento = {
  id: string
  tipo: TimelineEventoTipo
  /** ATUS = sistema legado; SIAC = registrado en SIAC (Ventanilla, Call Center, turnos, casos). */
  origen: OrigenHistorial
  ts: string
  titulo: string
  detalle?: string
  casoId?: string
  turnoId?: string
  gestionId?: string
  canal?: string
  estado?: string
  legacyRowId?: string
  fechaTexto?: string
}

function db() {
  return getSiacFirestore()
}

async function fetchTurnosByKeyAtus(keyAtus: string, max: number) {
  const id = keyAtus.trim().toUpperCase()
  if (!id) return []
  const q = query(
    collection(db(), 'turnos'),
    where('ciudadanoKeyAtus', '==', id),
    orderBy('tomadoAt', 'desc'),
    limit(max)
  )
  const snap = await getDocs(q)
  return snap.docs.map((d) => mapTurno(d.id, d.data() as Record<string, unknown>))
}

async function fetchCasosByKeyAtus(keyAtus: string, max: number) {
  const id = keyAtus.trim().toUpperCase()
  if (!id) return []
  const q = query(
    collection(db(), 'casos'),
    where('keyAtus', '==', id),
    orderBy('abiertoAt', 'desc'),
    limit(max)
  )
  const snap = await getDocs(q)
  return snap.docs.map((d) => mapCaso(d.id, d.data() as Record<string, unknown>))
}

/** Historial unificado más reciente primero. */
export async function fetchTimelineCiudadano(
  keyAtus: string,
  max = 40
): Promise<TimelineEvento[]> {
  const id = keyAtus.trim().toUpperCase()
  if (!id) return []

  const perSource = Math.max(8, Math.ceil(max / 2))
  const [gestiones, turnos, casos] = await Promise.all([
    fetchGestionesByKey(id, perSource).catch(() => []),
    fetchTurnosByKeyAtus(id, perSource).catch(() => []),
    fetchCasosByKeyAtus(id, perSource).catch(() => []),
  ])

  const eventos: TimelineEvento[] = []

  for (const g of gestiones) {
    const esCc = g.origen === 'CALLCENTER'
    eventos.push({
      id: `G-${g.gestionId}`,
      tipo: 'GESTION',
      // Importada del legado (legacyRowId) = ATUS; lo demás nació en SIAC.
      origen: g.legacyRowId ? 'ATUS' : 'SIAC',
      legacyRowId: g.legacyRowId,
      ts: g.registradoEn,
      titulo: g.tramiteNombre || g.tramiteCod,
      detalle: esCc
        ? [g.canal, g.comentarioUsuario].filter(Boolean).join(' · ') || undefined
        : [g.proviene, g.oficinaNombre, g.comentario].filter(Boolean).join(' · ') || undefined,
      casoId: g.casoId,
      gestionId: g.gestionId,
      turnoId: g.turnoId,
      canal: esCc ? 'CALLCENTER' : g.legacyRowId ? 'ATUS' : 'VENTANILLA',
      estado: esCc ? g.estado || g.tramiteCod : g.tramiteCod,
    })
  }

  for (const t of turnos) {
    eventos.push({
      id: `T-${t.turnoId}`,
      tipo: 'TURNO',
      origen: 'SIAC',
      ts: t.tomadoAt || t.finAtencionAt || t.llamadoAt || '',
      titulo: `Turno ${t.codigo}`,
      detalle: [t.estado, t.sedeId, t.puestoEtiqueta].filter(Boolean).join(' · ') || undefined,
      casoId: t.casoId,
      turnoId: t.turnoId,
      canal: 'STT',
      estado: t.estado,
    })
  }

  for (const c of casos) {
    eventos.push({
      id: `C-${c.casoId}`,
      tipo: 'CASO',
      origen: 'SIAC',
      ts: c.abiertoAt,
      titulo: `Caso ${c.casoId}`,
      detalle: [c.canalApertura, c.estado, c.sedeId].filter(Boolean).join(' · ') || undefined,
      casoId: c.casoId,
      canal: c.canalApertura,
      estado: c.estado,
    })
  }

  return eventos
    .filter((e) => e.ts)
    .sort((a, b) => b.ts.localeCompare(a.ts))
    .slice(0, max)
}

/**
 * Historial de la pestaña Historial: SIAC (Firestore, con caché corta) + ATUS legado
 * (Web App, con caché). Si ATUS falla, devuelve lo de SIAC y un aviso; nunca oculta SIAC.
 * Si Firestore falla, lanza (igual que antes) para que la UI muestre el error.
 */
export async function fetchHistorialCiudadano(
  keyAtus: string,
  opts: { forzar?: boolean; max?: number } = {}
): Promise<HistorialUnificado> {
  const id = keyAtus.trim().toUpperCase()
  const max = opts.max ?? 60
  if (!id) return { eventos: [], atus: { estado: 'omitido', total: 0, truncado: false } }

  const cacheSiac = opts.forzar ? undefined : historialSiacCache.get(id)
  const [siac, atus] = await Promise.all([
    cacheSiac
      ? Promise.resolve(cacheSiac)
      : fetchTimelineCiudadano(id, 40).then((rows) => {
          historialSiacCache.set(id, rows)
          return rows
        }),
    fetchGestionesAtusLegado(id, { forzar: opts.forzar }),
  ])

  return {
    eventos: unirHistorial(siac, atus.gestiones, max) as TimelineEvento[],
    atus: { estado: atus.estado, aviso: atus.aviso, total: atus.total, truncado: atus.truncado },
  }
}
