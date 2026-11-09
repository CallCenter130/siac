/**
 * Informe / dashboard Solicitudes de Inspección CC.
 * Universo: solo tipoServicio con INSPECCION (p. ej. SOLICITUD DE INSPECCION).
 */
import { distribuirSinDatoHm } from './informeEstadisticoDaCc'
import {
  esMotivoDenunciaAnonimaCc,
  esMotivoInspeccionEspecialCc,
} from './inspeccionCc'

export const HEADERS_SOLICITUD_INSPECCION = [
  'COR',
  'FECHA_GESTION',
  'TICKET',
  'TIPO CONTACTO',
  'VULNERABLE',
  'NOMBRE COMPLETO',
  'SEXO',
  'TELEFONO_USUARIO',
  'CORREO ELECTRONICO O USUARIO',
  'EMPRESA DENUNCIADA',
  'DIRECCION EMPRESA',
  'DISTRITO EMPRESA',
  'MUNICIPIO EMPRESA',
  'DEPARTAMENTO EMPRESA',
  'SECTOR ECONOMICO',
  'CLASIFICACION EMPRESA',
  'SERVICIOS',
  'TIPO SERVICIO',
  'ANONIMO',
  'SNIT',
  'gestionId',
] as const

export type HeaderSolicitudInspeccion = (typeof HEADERS_SOLICITUD_INSPECCION)[number]

export type FilaSolicitudInspeccion = Record<HeaderSolicitudInspeccion, string | number>

export type AgregadoHm = { hombres: number; mujeres: number; total: number }

export type DashboardSolicitudInspeccion = {
  totales: AgregadoHm
  anonimo: { proporciono: AgregadoHm; anonimo: AgregadoHm }
  porDepartamento: Array<{ departamento: string } & AgregadoHm>
  porMunicipio: Array<{ municipio: string; departamento: string } & AgregadoHm>
  porDistrito: Array<{ distrito: string; municipio: string } & AgregadoHm>
  topEmpresas: Array<{ empresa: string; solicitudes: number }>
  especiales: number
  anonimas: number
  totalFilas: number
}

export type InformeSolicitudInspeccion = {
  desde: string
  hasta: string
  filas: FilaSolicitudInspeccion[]
  dashboard: DashboardSolicitudInspeccion
}

function fold(s: string): string {
  return String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/\s+/g, ' ')
    .trim()
}

/** Solo gestiones cuyo tipo de servicio es inspección. */
export function esTipoServicioInspeccion(tipo: string): boolean {
  return fold(tipo).includes('INSPECCION')
}

export function etiquetaSexoInspeccion(raw: unknown): 'HOMBRE' | 'MUJER' | '' {
  const f = fold(String(raw || ''))
  if (!f) return ''
  if (f === 'H' || f.startsWith('HOMB') || f === 'MASCULINO') return 'HOMBRE'
  if (f === 'M' || f.startsWith('MUJ') || f === 'FEMENINO') return 'MUJER'
  return ''
}

export function etiquetaAnonimoInspeccion(opts: {
  anonimo?: boolean
  denunciaAnonima?: boolean
  motivos?: string[]
  nombre?: string
}): 'ANONIMO' | 'PROPORCIONO DATOS' {
  if (opts.anonimo || opts.denunciaAnonima) return 'ANONIMO'
  if ((opts.motivos || []).some(esMotivoDenunciaAnonimaCc)) return 'ANONIMO'
  if (fold(opts.nombre || '').includes('ANONIM')) return 'ANONIMO'
  return 'PROPORCIONO DATOS'
}

export function esEspecialInspeccion(motivos: string[]): boolean {
  return motivos.some(esMotivoInspeccionEspecialCc)
}

export function formatoFechaGestionDa(fechaSv: string): string {
  const m = String(fechaSv || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!m) return String(fechaSv || '')
  const meses = [
    '',
    'ene',
    'feb',
    'mar',
    'abr',
    'may',
    'jun',
    'jul',
    'ago',
    'sep',
    'oct',
    'nov',
    'dic',
  ]
  const mes = meses[Number(m[2])] || m[2]
  return `${m[1]}-${mes}-${m[3]}`
}

export function armarSnit(parts: {
  nombre: string
  telefono: string
  sexo: string
  comentario: string
  motivos: string
  empresa: string
  ticket: string
}): string {
  return [
    `NOMBRE USUARIO: ${parts.nombre || '—'}`,
    `CONTACTO USUARIO: ${parts.telefono || '—'}`,
    `SEXO: ${parts.sexo || '—'}`,
    `DESCRIPCION DENUNCIA: ${parts.comentario || '—'}`,
    `MOTIVOS DE CONTACTO: ${parts.motivos || '—'}`,
    `LUGAR DE TRABAJO DENUNCIADO: ${parts.empresa || '—'}`,
    `TICKET ASIGNADO: ${parts.ticket || '—'}`,
  ].join(' || ')
}

/** Convierte acumulado con “sin sexo” → reparte H/M. */
function cerrarAgg(raw: { h: number; m: number; s: number }): AgregadoHm {
  const d = distribuirSinDatoHm({ hombres: raw.h, mujeres: raw.m, sinDato: raw.s })
  return { hombres: d.hombres, mujeres: d.mujeres, total: d.hombres + d.mujeres }
}

function bumpHm(raw: { h: number; m: number; s: number }, sexo: string): void {
  if (sexo === 'HOMBRE') raw.h++
  else if (sexo === 'MUJER') raw.m++
  else raw.s++
}

export function construirDashboardSolicitudInspeccion(
  filas: FilaSolicitudInspeccion[]
): DashboardSolicitudInspeccion {
  const tot = { h: 0, m: 0, s: 0 }
  const prop = { h: 0, m: 0, s: 0 }
  const anon = { h: 0, m: 0, s: 0 }
  const byDep = new Map<string, { h: number; m: number; s: number }>()
  const byMun = new Map<string, { h: number; m: number; s: number; departamento: string }>()
  const byDis = new Map<string, { h: number; m: number; s: number; municipio: string }>()
  const byEmp = new Map<string, number>()
  let especiales = 0
  let anonimas = 0

  for (const f of filas) {
    const sexo = String(f.SEXO || '')
    bumpHm(tot, sexo)
    const esAnon = String(f.ANONIMO) === 'ANONIMO'
    if (esAnon) {
      anonimas++
      bumpHm(anon, sexo)
    } else bumpHm(prop, sexo)

    const servicios = String(f.SERVICIOS || '')
    if (
      esEspecialInspeccion(
        servicios
          .split(/[|;]/)
          .map((x) => x.trim())
          .filter(Boolean)
      ) || fold(servicios).includes('INSPECCION ESPECIAL')
    ) {
      especiales++
    }

    const dep = String(f['DEPARTAMENTO EMPRESA'] || '').trim() || 'SIN DEPARTAMENTO'
    const mun = String(f['MUNICIPIO EMPRESA'] || '').trim() || 'SIN MUNICIPIO'
    const dis = String(f['DISTRITO EMPRESA'] || '').trim() || 'SIN DISTRITO'
    if (!byDep.has(dep)) byDep.set(dep, { h: 0, m: 0, s: 0 })
    bumpHm(byDep.get(dep)!, sexo)
    const mk = `${dep}|${mun}`
    if (!byMun.has(mk)) byMun.set(mk, { h: 0, m: 0, s: 0, departamento: dep })
    bumpHm(byMun.get(mk)!, sexo)
    const dk = `${mun}|${dis}`
    if (!byDis.has(dk)) byDis.set(dk, { h: 0, m: 0, s: 0, municipio: mun })
    bumpHm(byDis.get(dk)!, sexo)

    const emp = String(f['EMPRESA DENUNCIADA'] || '').trim() || 'SIN EMPRESA'
    byEmp.set(emp, (byEmp.get(emp) || 0) + 1)
  }

  const toAgg = (r: { h: number; m: number; s: number }): AgregadoHm => cerrarAgg(r)

  return {
    totales: toAgg(tot),
    anonimo: { proporciono: toAgg(prop), anonimo: toAgg(anon) },
    porDepartamento: Array.from(byDep.entries())
      .map(([departamento, r]) => ({ departamento, ...toAgg(r) }))
      .sort((a, b) => b.total - a.total || a.departamento.localeCompare(b.departamento)),
    porMunicipio: Array.from(byMun.entries())
      .map(([k, r]) => ({
        municipio: k.split('|')[1] || '',
        departamento: r.departamento,
        ...toAgg(r),
      }))
      .sort((a, b) => b.total - a.total),
    porDistrito: Array.from(byDis.entries())
      .map(([k, r]) => ({
        distrito: k.split('|')[1] || '',
        municipio: r.municipio,
        ...toAgg(r),
      }))
      .sort((a, b) => b.total - a.total),
    topEmpresas: Array.from(byEmp.entries())
      .map(([empresa, solicitudes]) => ({ empresa, solicitudes }))
      .sort((a, b) => b.solicitudes - a.solicitudes || a.empresa.localeCompare(b.empresa))
      .slice(0, 40),
    especiales,
    anonimas,
    totalFilas: filas.length,
  }
}

/** Numera COR 1..N y asegura SEXO etiquetado; reasigna sexo vacío vía reparto global no aplica fila a fila aquí. */
export function numerarFilasSolicitudInspeccion(
  filas: Omit<FilaSolicitudInspeccion, 'COR'>[]
): FilaSolicitudInspeccion[] {
  // Reparto sin sexo: primero acumular índices sin sexo y asignar H/M equitativo
  const sinSexoIdx: number[] = []
  const out: FilaSolicitudInspeccion[] = filas.map((f, i) => {
    const sexo = etiquetaSexoInspeccion(f.SEXO)
    if (!sexo) sinSexoIdx.push(i)
    return { ...f, COR: i + 1, SEXO: sexo } as FilaSolicitudInspeccion
  })
  const n = sinSexoIdx.length
  const aH = Math.floor(n / 2)
  sinSexoIdx.forEach((idx, j) => {
    out[idx].SEXO = j < aH ? 'HOMBRE' : 'MUJER'
  })
  return out
}

export function filaAArraySheet(f: FilaSolicitudInspeccion): (string | number)[] {
  return HEADERS_SOLICITUD_INSPECCION.map((h) => f[h] ?? '')
}
