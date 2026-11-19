/**
 * Lee gestiones CALLCENTER de inspección en un rango fechaSv y arma
 * informe + dashboard. Sync opcional a Google Sheet vía GAS.
 */
import { collection, doc, getDoc, getDocs, query, where } from 'firebase/firestore'
import { getSiacFirestore } from '@/core'
import { fechasEntre } from '@/modules/supervision/api/productividad'
import { fechaSvHoy } from './llamadasDiaCc'
import {
  armarSnit,
  construirDashboardSolicitudInspeccion,
  esTipoServicioInspeccion,
  etiquetaAnonimoInspeccion,
  etiquetaSexoInspeccion,
  formatoFechaGestionDa,
  HEADERS_SOLICITUD_INSPECCION,
  numerarFilasSolicitudInspeccion,
  type FilaSolicitudInspeccion,
  type HeaderSolicitudInspeccion,
  type InformeSolicitudInspeccion,
} from '../lib/informeSolicitudInspeccionCc'
import {
  esMotivoDenunciaAnonimaCc,
  esMotivoInspeccionEspecialCc,
} from '../lib/inspeccionCc'

function db() {
  return getSiacFirestore()
}

function asRecord(v: unknown): Record<string, unknown> {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {}
}

function motivosLista(data: Record<string, unknown>): string[] {
  const extra = asRecord(data.datosExtra)
  const sec = asRecord(extra.seccionServicio || data.seccionServicio)
  const out: string[] = []
  const push = (v: unknown) => {
    if (Array.isArray(v)) {
      for (const x of v) {
        const t = String(x || '').trim()
        if (t) out.push(t)
      }
    } else if (v) {
      const t = String(v).trim()
      if (t) out.push(t)
    }
  }
  push(sec.motivos)
  push(extra.motivos)
  push(sec.motivosJustifican)
  push(extra.motivosJustifican)
  return out
}

const ETIQUETA_VULNERABLE: Record<string, string> = {
  DISC: 'Discapacidad',
  MEMB: 'Embarazo',
  MLACT: 'Lactancia',
  AMAY: 'Adulto mayor',
  ECRON: 'Enfermedad crónica',
  SINDI: 'Sindicalizado',
  ADOLE: 'Adolescente',
  LGBTQI: 'LGBTQI+',
  ANONIMO: 'Anónimo',
  NINGUNA: '',
}

type Crudo = {
  keyAtus: string
  gestionId: string
  data: Record<string, unknown>
  sexo: string
  vulnerable: string
}

function mapGestionCruda(
  gestionId: string,
  data: Record<string, unknown>
): Crudo | null {
  const origen = String(data.origen || '')
  if (origen && origen !== 'CALLCENTER') return null
  const tipo = String(data.tipoServicio || data.tramiteCod || '')
  if (!esTipoServicioInspeccion(tipo)) return null

  const extra = asRecord(data.datosExtra)
  const sec = asRecord(extra.seccionServicio || data.seccionServicio)
  const du = asRecord(sec.datosUsuario || extra.datosUsuario)
  const keyAtus = String(data.keyAtus || '')
    .trim()
    .toUpperCase()
  const sexo =
    etiquetaSexoInspeccion(data.sexo) ||
    etiquetaSexoInspeccion(extra.sexo) ||
    etiquetaSexoInspeccion(sec.sexo) ||
    etiquetaSexoInspeccion(du.sexo)

  return { keyAtus, gestionId, data, sexo, vulnerable: '' }
}

async function enriquecerCiudadanos(crudos: Crudo[]): Promise<void> {
  const keys = Array.from(
    new Set(crudos.filter((c) => c.keyAtus && (!c.sexo || true)).map((c) => c.keyAtus))
  )
  const CHUNK = 40
  const map = new Map<string, { sexo: string; vulnerable: string; nombre: string; telefono: string; correo: string }>()
  for (let i = 0; i < keys.length; i += CHUNK) {
    const slice = keys.slice(i, i + CHUNK)
    await Promise.all(
      slice.map(async (key) => {
        try {
          const snap = await getDoc(doc(db(), 'ciudadanos', key))
          if (!snap.exists()) return
          const d = snap.data() as Record<string, unknown>
          const car = String(d.caracteristica || '').trim().toUpperCase()
          map.set(key, {
            sexo: etiquetaSexoInspeccion(d.sexo),
            vulnerable: ETIQUETA_VULNERABLE[car] || (car && car !== 'NINGUNA' && car !== 'ANONIMO' ? car : ''),
            nombre: String(d.nombreCompleto || `${d.nombres || ''} ${d.apellidos || ''}`).trim(),
            telefono: String(d.telefono || '').trim(),
            correo: String(d.correo || '').trim(),
          })
        } catch {
          /* sin ficha */
        }
      })
    )
  }
  for (const c of crudos) {
    const civ = map.get(c.keyAtus)
    if (!civ) continue
    if (!c.sexo && civ.sexo) c.sexo = civ.sexo
    c.vulnerable = civ.vulnerable
    ;(c as Crudo & { civ?: typeof civ }).civ = civ
  }
}

function aFilaParcial(c: Crudo): Omit<FilaSolicitudInspeccion, 'COR'> {
  const data = c.data
  const extra = asRecord(data.datosExtra)
  const sec = asRecord(extra.seccionServicio || data.seccionServicio)
  const empresa = asRecord(data.datosEmpresa)
  const civ = (c as Crudo & { civ?: { nombre: string; telefono: string; correo: string } }).civ

  const motivos = motivosLista(data)
  const nombre =
    String(extra.contactoNombre || '').trim() ||
    [extra.contactoNombres, extra.contactoApellidos].filter(Boolean).join(' ').trim() ||
    civ?.nombre ||
    ''
  const telefono =
    String(data.telefonoLlamada || extra.telefonoContacto || '').trim() || civ?.telefono || ''
  const correo = String(extra.correoUsuario || '').trim() || civ?.correo || ''
  const ticket = String(data.casoId || c.gestionId || '').trim()
  const empresaNom = String(empresa.nombre || empresa.comercial || '').trim()
  const sexo = c.sexo
  const anonimoLabel = etiquetaAnonimoInspeccion({
    anonimo: extra.anonimo === true,
    denunciaAnonima: extra.denunciaAnonima === true || sec.denunciaAnonima === true,
    motivos,
    nombre,
  })
  const fechaSv = String(data.fechaSv || '').slice(0, 10)
  const servicios =
    String(data.servicios || '').trim() ||
    [...motivos, ...motivos.filter(esMotivoInspeccionEspecialCc)].join(' | ')

  // Marca especial en SERVICIOS si hace falta para el dashboard
  const especiales = motivos.filter(esMotivoInspeccionEspecialCc)
  const anonMot = motivos.filter(esMotivoDenunciaAnonimaCc)
  const serviciosFinal =
    servicios ||
    [...especiales, ...anonMot, ...motivos].filter(Boolean).join(' | ')

  return {
    FECHA_GESTION: formatoFechaGestionDa(fechaSv),
    TICKET: ticket,
    'TIPO CONTACTO': String(extra.tipoContacto || '').trim().toUpperCase(),
    VULNERABLE: c.vulnerable,
    'NOMBRE COMPLETO': anonimoLabel === 'ANONIMO' ? 'ANÓNIMO' : nombre.toUpperCase(),
    SEXO: sexo,
    TELEFONO_USUARIO: telefono,
    'CORREO ELECTRONICO O USUARIO': correo,
    'EMPRESA DENUNCIADA': empresaNom.toUpperCase(),
    'DIRECCION EMPRESA': String(empresa.direccionDenuncia || empresa.direccion || '').trim(),
    'DISTRITO EMPRESA': String(empresa.distritoDenuncia || '').trim().toUpperCase(),
    'MUNICIPIO EMPRESA': String(empresa.municipioDenuncia || '').trim().toUpperCase(),
    'DEPARTAMENTO EMPRESA': String(empresa.departamentoDenuncia || '').trim().toUpperCase(),
    'SECTOR ECONOMICO': String(empresa.sector || '').trim().toUpperCase(),
    'CLASIFICACION EMPRESA': String(empresa.clasificacion || '').trim().toUpperCase(),
    SERVICIOS: serviciosFinal,
    'TIPO SERVICIO': String(data.tipoServicio || data.tramiteCod || '').trim().toUpperCase(),
    ANONIMO: anonimoLabel,
    SNIT: armarSnit({
      nombre: anonimoLabel === 'ANONIMO' ? 'ANÓNIMO' : nombre,
      telefono,
      sexo: sexo || '—',
      comentario: String(data.comentarioUsuario || '').trim(),
      motivos: motivos.join(' - '),
      empresa: empresaNom,
      ticket,
    }),
    gestionId: c.gestionId,
  }
}

function filaDesdeSheetRaw(obj: Record<string, unknown>): Omit<FilaSolicitudInspeccion, 'COR'> {
  const out = {} as Record<HeaderSolicitudInspeccion, string | number>
  for (const h of HEADERS_SOLICITUD_INSPECCION) {
    if (h === 'COR') continue
    const v = obj[h] ?? obj[h === 'gestionId' ? 'GESTION_ID' : h]
    out[h] = v == null || v === '' ? '' : typeof v === 'number' ? v : String(v)
  }
  if (!out.gestionId) {
    const alt = obj.GESTION_ID ?? obj.gestion_id
    if (alt != null && alt !== '') out.gestionId = String(alt)
  }
  return out
}

/** Vista previa desde Google Sheet (0 lecturas Firestore de gestiones). */
export async function generarInformeSolicitudInspeccionDesdeSheet(
  desde: string,
  hasta: string
): Promise<InformeSolicitudInspeccion> {
  const d0 = String(desde || fechaSvHoy()).slice(0, 10)
  const d1 = String(hasta || d0).slice(0, 10)
  if (d1 < d0) throw new Error('El hasta no puede ser anterior al desde')
  const { siacApiPost, siacGasUrl, siacGasToken } = await import('@/core/siacGasClient')
  if (!siacGasUrl()) throw new Error('Sin VITE_SIAC_GAS_URL (lectura Sheet)')
  const token = siacGasToken()
  const r = await siacApiPost<{
    ok?: boolean
    message?: string
    filas?: Record<string, unknown>[]
    total?: number
  }>(
    {
      action: 'readSolicitudInspeccion',
      desde: d0,
      hasta: d1,
      ...(token ? { token } : {}),
    },
    120_000
  )
  if (!r || r.ok === false) {
    throw new Error(String(r?.message || 'No se pudo leer SolicitudInspeccion desde Sheet'))
  }
  const parciales = (r.filas || []).map(filaDesdeSheetRaw)
  const filas = numerarFilasSolicitudInspeccion(parciales)
  return {
    desde: d0,
    hasta: d1,
    filas,
    dashboard: construirDashboardSolicitudInspeccion(filas),
  }
}

/** Backfill admin: lee gestiones en Firestore (1 query/día) + ciudadanos. */
export async function generarInformeSolicitudInspeccion(
  desde: string,
  hasta: string
): Promise<InformeSolicitudInspeccion> {
  const d0 = String(desde || fechaSvHoy()).slice(0, 10)
  const d1 = String(hasta || d0).slice(0, 10)
  if (d1 < d0) throw new Error('El hasta no puede ser anterior al desde')
  const fechas = fechasEntre(d0, d1)
  const crudos: Crudo[] = []
  for (const fecha of fechas) {
    const q = query(collection(db(), 'gestiones'), where('fechaSv', '==', fecha))
    const snap = await getDocs(q)
    for (const d of snap.docs) {
      const mapped = mapGestionCruda(d.id, d.data() as Record<string, unknown>)
      if (mapped) crudos.push(mapped)
    }
  }
  await enriquecerCiudadanos(crudos)
  const parciales = crudos.map(aFilaParcial)
  const filas = numerarFilasSolicitudInspeccion(parciales)
  return {
    desde: d0,
    hasta: d1,
    filas,
    dashboard: construirDashboardSolicitudInspeccion(filas),
  }
}

export async function syncSolicitudInspeccionSheet(
  informe: InformeSolicitudInspeccion
): Promise<{ ok: boolean; message?: string; filas?: number }> {
  const { siacApiPost, siacGasUrl, siacGasToken } = await import('@/core/siacGasClient')
  if (!siacGasUrl()) return { ok: false, message: 'Sin VITE_SIAC_GAS_URL' }
  const token = siacGasToken()
  const r = await siacApiPost<{ ok?: boolean; message?: string; filas?: number }>(
    {
      action: 'syncSolicitudInspeccion',
      desde: informe.desde,
      hasta: informe.hasta,
      filas: informe.filas,
      ...(token ? { token } : {}),
    },
    120_000
  )
  if (!r || r.ok === false) {
    return { ok: false, message: String(r?.message || 'No se pudo sincronizar el Sheet') }
  }
  return { ok: true, message: r.message, filas: r.filas }
}
