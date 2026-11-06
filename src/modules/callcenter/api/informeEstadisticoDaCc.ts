/**
 * Lee gestiones CALLCENTER del mes y las aplana al esquema DB_DatosCCSIAC
 * para el informe estadístico DA.
 */
import { collection, getDocs, query, where } from 'firebase/firestore'
import { getSiacFirestore } from '@/core'
import { fechasEntre } from '@/modules/supervision/api/productividad'
import {
  agregarInformeEstadisticoDa,
  rangoMesCalendario,
  type FilaDatosCcDa,
  type InformeEstadisticoDa,
} from '../lib/informeEstadisticoDaCc'

function db() {
  return getSiacFirestore()
}

function asRecord(v: unknown): Record<string, unknown> {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {}
}

function etiquetaSexoDoc(raw: unknown): string {
  const s = String(raw || '')
    .trim()
    .toUpperCase()
  if (s === 'H' || s === 'HOMBRE' || s === 'MASCULINO') return 'HOMBRE'
  if (s === 'M' || s === 'MUJER' || s === 'FEMENINO') return 'MUJER'
  return ''
}

function motivosTexto(data: Record<string, unknown>): string {
  const extra = asRecord(data.datosExtra)
  const sec = asRecord(extra.seccionServicio || data.seccionServicio)
  const tipo = String(data.tipoServicio || data.tramiteCod || '')
    .trim()
    .toUpperCase()
  const tipoLlamada = String(sec.tipoLlamada || '').trim()
  if (tipo === 'CONMUTADOR' && tipoLlamada) return tipoLlamada

  const arr: string[] = []
  const pushArr = (v: unknown) => {
    if (Array.isArray(v)) {
      for (const x of v) {
        const t = String(x || '').trim()
        if (t) arr.push(t)
      }
    } else if (v) {
      const t = String(v).trim()
      if (t) arr.push(t)
    }
  }
  pushArr(sec.motivos)
  pushArr(extra.motivos)
  pushArr(sec.motivosJustifican)
  return arr.join(' | ')
}

function mapDocAFila(data: Record<string, unknown>): FilaDatosCcDa | null {
  const origen = String(data.origen || '')
  if (origen && origen !== 'CALLCENTER') return null

  const extra = asRecord(data.datosExtra)
  const sec = asRecord(extra.seccionServicio || data.seccionServicio)
  const empresa = asRecord(data.datosEmpresa)
  const du = asRecord(sec.datosUsuario || extra.datosUsuario)

  const sexo =
    etiquetaSexoDoc(data.sexo) ||
    etiquetaSexoDoc(extra.sexo) ||
    etiquetaSexoDoc(sec.sexo) ||
    etiquetaSexoDoc(du.sexo)

  return {
    canal: String(data.canal || ''),
    tipoServicio: String(data.tipoServicio || data.tramiteCod || ''),
    motivos: motivosTexto(data),
    sexo,
    sectorEmpresa: String(empresa.sector || ''),
    clasificacionEmpresa: String(empresa.clasificacion || ''),
    tipoLlamada: String(sec.tipoLlamada || ''),
  }
}

/** Trae filas del mes (una query por día `fechaSv`). */
export async function fetchFilasDatosCcMes(anio: number, mes: number): Promise<FilaDatosCcDa[]> {
  const { desde, hasta } = rangoMesCalendario(anio, mes)
  const fechas = fechasEntre(desde, hasta)
  const out: FilaDatosCcDa[] = []

  for (const fecha of fechas) {
    const q = query(collection(db(), 'gestiones'), where('fechaSv', '==', fecha))
    const snap = await getDocs(q)
    for (const d of snap.docs) {
      const fila = mapDocAFila(d.data() as Record<string, unknown>)
      if (fila) out.push(fila)
    }
  }
  return out
}

async function fetchEficienciaMesCc(
  anio: number,
  mes: number
): Promise<InformeEstadisticoDa['eficienciaMes']> {
  try {
    const { siacApiPost, siacGasConfigured } = await import('@/core/siacGasClient')
    if (!siacGasConfigured()) return undefined
    const r = await siacApiPost<{
      ok?: boolean
      anio?: number
      mes?: number
      mesNombre?: string
      completadas?: number
      total?: number
      eficiencia?: number
      message?: string
      success?: boolean
    }>({ action: 'eficienciaCcMes', anio, mes }, 45_000)
    if (!r || r.ok === false) {
      return {
        ok: false,
        mes,
        mesNombre: '',
        completadas: 0,
        total: 0,
        eficiencia: 0,
        message: String(r?.message || 'Sin eficiencia'),
      }
    }
    return {
      ok: true,
      mes: Number(r.mes) || mes,
      mesNombre: String(r.mesNombre || ''),
      completadas: Number(r.completadas) || 0,
      total: Number(r.total) || 0,
      eficiencia: Number(r.eficiencia) || 0,
      message: r.message ? String(r.message) : undefined,
    }
  } catch {
    return undefined
  }
}

export async function generarInformeEstadisticoDaMes(
  anio: number,
  mes: number,
  oficina = 'San Salvador'
): Promise<InformeEstadisticoDa> {
  if (mes < 1 || mes > 12) throw new Error('Mes inválido')
  if (anio < 2020 || anio > 2100) throw new Error('Año inválido')
  const [filas, eficienciaMes] = await Promise.all([
    fetchFilasDatosCcMes(anio, mes),
    fetchEficienciaMesCc(anio, mes),
  ])
  const inf = agregarInformeEstadisticoDa(filas, { anio, mes, oficina })
  if (eficienciaMes) inf.eficienciaMes = eficienciaMes
  return inf
}
