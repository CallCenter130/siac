/**
 * Lee gestiones CALLCENTER del mes y las aplana al esquema DB_DatosCCSIAC
 * para el informe estadístico DA.
 *
 * Sexo: la captura no siempre lo deja en la gestión; se resuelve desde
 * `ciudadanos/{keyAtus}` (igual que el export GAS a DB_DatosCCSIAC).
 */
import { collection, doc, getDoc, getDocs, query, where } from 'firebase/firestore'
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

type DocCrudo = {
  keyAtus: string
  fila: FilaDatosCcDa
}

function mapDocAFila(data: Record<string, unknown>): DocCrudo | null {
  const origen = String(data.origen || '')
  if (origen && origen !== 'CALLCENTER') return null

  const extra = asRecord(data.datosExtra)
  const sec = asRecord(extra.seccionServicio || data.seccionServicio)
  const empresa = asRecord(data.datosEmpresa)
  const du = asRecord(sec.datosUsuario || extra.datosUsuario)
  const keyAtus = String(data.keyAtus || '')
    .trim()
    .toUpperCase()

  const sexo =
    etiquetaSexoDoc(data.sexo) ||
    etiquetaSexoDoc(extra.sexo) ||
    etiquetaSexoDoc(sec.sexo) ||
    etiquetaSexoDoc(du.sexo)

  return {
    keyAtus,
    fila: {
      canal: String(data.canal || ''),
      tipoServicio: String(data.tipoServicio || data.tramiteCod || ''),
      motivos: motivosTexto(data),
      sexo,
      sectorEmpresa: String(empresa.sector || ''),
      clasificacionEmpresa: String(empresa.clasificacion || ''),
      tipoLlamada: String(sec.tipoLlamada || ''),
    },
  }
}

async function mapaSexoCiudadanos(keys: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>()
  const unicas = Array.from(new Set(keys.map((k) => k.trim().toUpperCase()).filter(Boolean)))
  const CHUNK = 40
  for (let i = 0; i < unicas.length; i += CHUNK) {
    const slice = unicas.slice(i, i + CHUNK)
    await Promise.all(
      slice.map(async (key) => {
        try {
          const snap = await getDoc(doc(db(), 'ciudadanos', key))
          if (!snap.exists()) return
          const sx = etiquetaSexoDoc((snap.data() as Record<string, unknown>).sexo)
          if (sx) out.set(key, sx)
        } catch {
          /* sin ficha */
        }
      })
    )
  }
  return out
}

/** Trae filas del mes (una query por día `fechaSv`) con sexo resuelto. */
export async function fetchFilasDatosCcMes(anio: number, mes: number): Promise<FilaDatosCcDa[]> {
  const { desde, hasta } = rangoMesCalendario(anio, mes)
  const fechas = fechasEntre(desde, hasta)
  const crudos: DocCrudo[] = []

  for (const fecha of fechas) {
    const q = query(collection(db(), 'gestiones'), where('fechaSv', '==', fecha))
    const snap = await getDocs(q)
    for (const d of snap.docs) {
      const mapped = mapDocAFila(d.data() as Record<string, unknown>)
      if (mapped) crudos.push(mapped)
    }
  }

  const faltanSexo = crudos.filter((c) => !c.fila.sexo && c.keyAtus).map((c) => c.keyAtus)
  const sexoMap = faltanSexo.length ? await mapaSexoCiudadanos(faltanSexo) : new Map<string, string>()

  return crudos.map((c) => ({
    ...c.fila,
    sexo: c.fila.sexo || sexoMap.get(c.keyAtus) || '',
  }))
}

type EfiGasResp = {
  ok?: boolean
  success?: boolean
  anio?: number
  mes?: number
  mesNombre?: string
  completadas?: number
  total?: number
  eficiencia?: number
  message?: string
  desde?: string
  hasta?: string
  diasMes?: number
  diasConDatos?: number
  primerDia?: string
  ultimoDia?: string
  eficienciaAnio?: {
    ok?: boolean
    message?: string
    filas?: Array<{
      mes: number
      mesNombre: string
      completadas: number
      total: number
      eficiencia: number
    }>
    total?: { completadas: number; total: number; eficiencia: number }
  }
}

async function fetchEficienciaCc(
  anio: number,
  mes: number
): Promise<{
  eficienciaMes?: InformeEstadisticoDa['eficienciaMes']
  eficiencia?: InformeEstadisticoDa['eficiencia']
}> {
  try {
    const { siacApiPost, siacGasUrl, siacGasToken } = await import('@/core/siacGasClient')
    if (!siacGasUrl()) return {}
    const token = siacGasToken()
    const r = await siacApiPost<EfiGasResp>(
      {
        action: 'eficienciaCcMes',
        anio,
        mes,
        ...(token ? { token } : {}),
      },
      90_000
    )
    if (!r) return {}
    // Errores de auth llegan como message sin ok
    if (
      r.ok === false ||
      (r.success === false && r.ok !== true) ||
      String(r.message || '').toLowerCase().includes('no autorizado')
    ) {
      return {
        eficienciaMes: {
          ok: false,
          mes,
          mesNombre: '',
          completadas: 0,
          total: 0,
          eficiencia: 0,
          message: String(r.message || 'No autorizado'),
        },
      }
    }
    const eficienciaMes: InformeEstadisticoDa['eficienciaMes'] = {
      ok: true,
      mes: Number(r.mes) || mes,
      mesNombre: String(r.mesNombre || ''),
      completadas: Number(r.completadas) || 0,
      total: Number(r.total) || 0,
      eficiencia: Number(r.eficiencia) || 0,
      message: r.message ? String(r.message) : undefined,
      ...(r.desde ? { desde: String(r.desde) } : {}),
      ...(r.hasta ? { hasta: String(r.hasta) } : {}),
      ...(r.primerDia ? { primerDia: String(r.primerDia) } : {}),
      ...(r.ultimoDia ? { ultimoDia: String(r.ultimoDia) } : {}),
      ...(r.diasMes != null ? { diasMes: Number(r.diasMes) } : {}),
      ...(r.diasConDatos != null ? { diasConDatos: Number(r.diasConDatos) } : {}),
    }
    const anioData = r.eficienciaAnio
    const eficiencia: InformeEstadisticoDa['eficiencia'] | undefined = anioData
      ? {
          ok: anioData.ok !== false,
          message: anioData.message,
          filas: Array.isArray(anioData.filas) ? anioData.filas : [],
          total: anioData.total || { completadas: 0, total: 0, eficiencia: 0 },
          mes: eficienciaMes,
        }
      : undefined
    return { eficienciaMes, eficiencia }
  } catch (e) {
    return {
      eficienciaMes: {
        ok: false,
        mes,
        mesNombre: '',
        completadas: 0,
        total: 0,
        eficiencia: 0,
        message: e instanceof Error ? e.message : 'Error eficiencia',
      },
    }
  }
}

export async function generarInformeEstadisticoDaMes(
  anio: number,
  mes: number,
  oficina = 'San Salvador'
): Promise<InformeEstadisticoDa> {
  if (mes < 1 || mes > 12) throw new Error('Mes inválido')
  if (anio < 2020 || anio > 2100) throw new Error('Año inválido')
  const [filas, efi] = await Promise.all([
    fetchFilasDatosCcMes(anio, mes),
    fetchEficienciaCc(anio, mes),
  ])
  const inf = agregarInformeEstadisticoDa(filas, { anio, mes, oficina })
  if (efi.eficienciaMes) inf.eficienciaMes = efi.eficienciaMes
  if (efi.eficiencia) inf.eficiencia = efi.eficiencia
  return inf
}
