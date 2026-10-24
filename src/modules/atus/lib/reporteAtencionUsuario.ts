/**
 * Reporte de Atención al Usuario (Ventanilla / ATUS) para Supervisión.
 * Funciones puras: rango en hora de El Salvador, agregación, CSV.
 * No guarda ni muestra nombres, documentos, teléfonos ni correos de visitantes.
 */

import { esColaRegistro } from '../../presencial/lib/colaRegistro'
import type { MetricasColaDia } from '@/types/turnos'

const ZONA = 'America/El_Salvador'
const OFFSET_SV_HORAS = 6

export const REPORTE_MAX_DIAS = 31
export const REPORTE_MAX_FICHAS = 600

export type GestionReporte = {
  keyAtus: string
  tramiteCod: string
  tramiteNombre: string
  oficinaNombre?: string
  proviene?: string
  tipoAudienciaNombre?: string
  tipoCorrespondenciaNombre?: string
  valorExtra?: string
  agenteEmail: string
  sedeId?: string
  registradoEn: string
  origen?: string
}

export type FichaReporte = {
  tipoDoc?: string
  sexo?: string
  caracteristica?: string
  paisId?: string
  creadoEn?: string
  origen?: string
}

export type FilaConteo = { clave: string; etiqueta: string; n: number }

export type ReporteAtencionUsuario = {
  totalGestiones: number
  visitantesUnicos: number
  visitantesNuevos: number
  visitantesRecurrentes: number
  sinFicha: number
  fichasTruncadas: boolean
  porDia: FilaConteo[]
  porTramite: FilaConteo[]
  porDireccion: FilaConteo[]
  porInstitucion: FilaConteo[]
  porAudiencia: FilaConteo[]
  porCorrespondencia: FilaConteo[]
  porTipoDoc: FilaConteo[]
  porSexo: FilaConteo[]
  porCaracteristica: FilaConteo[]
  porPais: FilaConteo[]
  porAgente: FilaConteo[]
}

export type RangoReporte = { desde: string; hasta: string }

const RE_FECHA = /^\d{4}-\d{2}-\d{2}$/

export function fechasDelRango(desde: string, hasta: string): string[] {
  if (!RE_FECHA.test(desde) || !RE_FECHA.test(hasta)) {
    throw new Error('Fechas inválidas (use YYYY-MM-DD)')
  }
  if (desde > hasta) throw new Error('La fecha «desde» no puede ser posterior a «hasta»')
  const out: string[] = []
  const cur = new Date(`${desde}T12:00:00Z`)
  const fin = new Date(`${hasta}T12:00:00Z`)
  while (cur <= fin) {
    out.push(cur.toISOString().slice(0, 10))
    cur.setUTCDate(cur.getUTCDate() + 1)
  }
  return out
}

export function fechaSvDe(instante: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: ZONA,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(instante)
}

/** Fecha inválida o fuera de orden se corrige; nunca pasa de hoy ni de `maxDias`. */
export function normalizarRangoReporte(
  desde: string,
  hasta: string,
  hoy: string,
  maxDias: number = REPORTE_MAX_DIAS
): RangoReporte {
  let a = RE_FECHA.test(desde) ? desde : hoy
  let b = RE_FECHA.test(hasta) ? hasta : hoy
  if (a > hoy) a = hoy
  if (b > hoy) b = hoy
  if (a > b) [a, b] = [b, a]
  const fechas = fechasDelRango(a, b)
  if (fechas.length > maxDias) a = fechas[fechas.length - maxDias]
  return { desde: a, hasta: b }
}

/**
 * Límites ISO UTC `[desde, hasta)` de un rango de días de El Salvador (UTC-6, sin horario de verano).
 * `registradoEn` se guarda con `toISOString()`, así que el orden de texto es el orden cronológico.
 */
export function limitesRangoSvUtc(rango: RangoReporte): { desdeIso: string; hastaIso: string } {
  const inicio = Date.parse(`${rango.desde}T00:00:00.000Z`) + OFFSET_SV_HORAS * 3_600_000
  const fin = Date.parse(`${rango.hasta}T00:00:00.000Z`) + (24 + OFFSET_SV_HORAS) * 3_600_000
  return { desdeIso: new Date(inicio).toISOString(), hastaIso: new Date(fin).toISOString() }
}

export function esGestionAtus(g: Pick<GestionReporte, 'origen'>): boolean {
  return String(g.origen || '').toUpperCase() !== 'CALLCENTER'
}

export function tipoDocDeKey(keyAtus: string): string {
  const i = keyAtus.indexOf('-')
  return i > 0 ? keyAtus.slice(0, i).toUpperCase() : ''
}

const ETIQUETA_TIPO_DOC: Record<string, string> = {
  DUI: 'DUI',
  RES: 'Carné de residente',
  DCA: 'Documento centroamericano',
  PAS: 'Pasaporte',
}

const ETIQUETA_SEXO: Record<string, string> = { H: 'Hombre', M: 'Mujer' }

const ETIQUETA_CARACTERISTICA: Record<string, string> = {
  NINGUNA: 'Ninguna',
  DISC: 'Discapacidad',
  MEMB: 'Embarazo',
  MLACT: 'Madre lactante',
  AMAY: 'Adulto mayor',
  ECRON: 'Enfermedad crónica',
  SINDI: 'Sindicalista',
  ADOLE: 'Adolescente',
  LGBTQI: 'LGBTQI+',
}

const SIN_DATO = 'Sin dato'

function limpiar(v: string | undefined | null): string {
  return String(v || '').trim()
}

function contar(
  items: Iterable<{ clave: string; etiqueta: string }>
): FilaConteo[] {
  const mapa = new Map<string, FilaConteo>()
  for (const it of items) {
    const prev = mapa.get(it.clave)
    if (prev) prev.n += 1
    else mapa.set(it.clave, { clave: it.clave, etiqueta: it.etiqueta, n: 1 })
  }
  return Array.from(mapa.values()).sort(
    (a, b) => b.n - a.n || a.etiqueta.localeCompare(b.etiqueta, 'es')
  )
}

function conCatalogo(clave: string, catalogo: Record<string, string>) {
  const k = limpiar(clave).toUpperCase().replace(/-+$/, '')
  if (!k) return { clave: '', etiqueta: SIN_DATO }
  return { clave: k, etiqueta: catalogo[k] || k }
}

export function agregarReporteAtencionUsuario(
  gestionesCrudas: GestionReporte[],
  fichas: Map<string, FichaReporte>,
  rango: RangoReporte,
  opciones: { fichasTruncadas?: boolean } = {}
): ReporteAtencionUsuario {
  const gestiones = gestionesCrudas.filter(esGestionAtus)
  const { desdeIso, hastaIso } = limitesRangoSvUtc(rango)

  const porKey = new Map<string, number>()
  for (const g of gestiones) {
    const k = limpiar(g.keyAtus).toUpperCase()
    if (k) porKey.set(k, (porKey.get(k) || 0) + 1)
  }

  const dias = fechasDelRango(rango.desde, rango.hasta)
  const porDiaMapa = new Map<string, number>(dias.map((d) => [d, 0]))
  for (const g of gestiones) {
    const dia = fechaSvDe(new Date(g.registradoEn))
    if (porDiaMapa.has(dia)) porDiaMapa.set(dia, (porDiaMapa.get(dia) || 0) + 1)
  }

  let nuevos = 0
  let sinFicha = 0
  for (const k of porKey.keys()) {
    const ficha = fichas.get(k)
    if (!ficha) {
      sinFicha += 1
      continue
    }
    // Una ficha importada del padrón legado no es un alta de este rango aunque `creadoEn` sea reciente.
    if (limpiar(ficha.origen).toUpperCase() === 'ATUS_LEGACY') continue
    const creado = limpiar(ficha.creadoEn)
    if (creado && creado >= desdeIso && creado < hastaIso) nuevos += 1
  }

  const porVisitante = <T>(
    extraer: (ficha: FichaReporte | undefined, key: string) => T
  ): T[] => Array.from(porKey.keys()).map((k) => extraer(fichas.get(k), k))

  const total = porKey.size

  return {
    totalGestiones: gestiones.length,
    visitantesUnicos: total,
    visitantesNuevos: nuevos,
    visitantesRecurrentes: Math.max(0, total - nuevos - sinFicha),
    sinFicha,
    fichasTruncadas: Boolean(opciones.fichasTruncadas),
    porDia: Array.from(porDiaMapa.entries()).map(([clave, n]) => ({ clave, etiqueta: clave, n })),
    porTramite: contar(
      gestiones.map((g) => {
        const clave = limpiar(g.tramiteCod).toUpperCase() || 'SIN-TRAMITE'
        return { clave, etiqueta: limpiar(g.tramiteNombre) || clave }
      })
    ),
    porDireccion: contar(
      gestiones.map((g) => {
        const etiqueta = limpiar(g.oficinaNombre) || SIN_DATO
        return { clave: etiqueta.toUpperCase(), etiqueta }
      })
    ),
    porInstitucion: contar(
      gestiones.map((g) => {
        const etiqueta = limpiar(g.proviene) || SIN_DATO
        return { clave: etiqueta.toUpperCase(), etiqueta }
      })
    ),
    porAudiencia: contar(
      gestiones
        .filter((g) => limpiar(g.valorExtra).toUpperCase() === 'AUDIENCIA')
        .map((g) => {
          const etiqueta = limpiar(g.tipoAudienciaNombre) || SIN_DATO
          return { clave: etiqueta.toUpperCase(), etiqueta }
        })
    ),
    porCorrespondencia: contar(
      gestiones
        .filter((g) => limpiar(g.valorExtra).toUpperCase() === 'CORRESPONDENCIA')
        .map((g) => {
          const etiqueta = limpiar(g.tipoCorrespondenciaNombre) || SIN_DATO
          return { clave: etiqueta.toUpperCase(), etiqueta }
        })
    ),
    porTipoDoc: contar(
      porVisitante((ficha, key) =>
        conCatalogo(ficha?.tipoDoc || tipoDocDeKey(key), ETIQUETA_TIPO_DOC)
      )
    ),
    porSexo: contar(porVisitante((ficha) => conCatalogo(ficha?.sexo || '', ETIQUETA_SEXO))),
    porCaracteristica: contar(
      porVisitante((ficha) => conCatalogo(ficha?.caracteristica || '', ETIQUETA_CARACTERISTICA))
    ),
    porPais: contar(
      porVisitante((ficha) => {
        const k = limpiar(ficha?.paisId).toUpperCase()
        return k ? { clave: k, etiqueta: k } : { clave: '', etiqueta: SIN_DATO }
      })
    ),
    porAgente: contar(
      gestiones.map((g) => {
        const etiqueta = limpiar(g.agenteEmail).toLowerCase() || SIN_DATO
        return { clave: etiqueta, etiqueta }
      })
    ),
  }
}

export type ResumenColaRu = {
  colaId: string
  emitidos: number
  iniciados: number
  finalizados: number
  reencolados: number
  noPresentados: number
  awtMs: number | null
  astMs: number | null
}

/** Suma `metricsDaily.porCola` solo de las colas de Registro de Usuario. */
export function resumirColasRu(
  dias: { porCola: Record<string, MetricasColaDia> }[],
  nombresCola: { colaId: string; nombre?: string; codigo?: string }[] = []
): ResumenColaRu[] {
  const conocidas = new Map(nombresCola.map((c) => [c.colaId, c]))
  const acum = new Map<string, ResumenColaRu & { esperaSuma: number; esperaN: number; atencionSuma: number; atencionN: number }>()
  for (const dia of dias) {
    for (const [colaId, m] of Object.entries(dia.porCola || {})) {
      const info = conocidas.get(colaId)
      if (!esColaRegistro({ colaId, nombre: info?.nombre || '', codigo: info?.codigo || '' })) continue
      const a =
        acum.get(colaId) ||
        {
          colaId,
          emitidos: 0,
          iniciados: 0,
          finalizados: 0,
          reencolados: 0,
          noPresentados: 0,
          awtMs: null,
          astMs: null,
          esperaSuma: 0,
          esperaN: 0,
          atencionSuma: 0,
          atencionN: 0,
        }
      a.emitidos += m.emitidos || 0
      a.iniciados += m.iniciados || 0
      a.finalizados += m.finalizados || 0
      a.reencolados += m.reencolados || 0
      a.noPresentados += m.noPresentados || 0
      a.esperaSuma += m.esperaMsSuma || 0
      a.esperaN += m.esperaMsN || 0
      a.atencionSuma += m.atencionMsSuma || 0
      a.atencionN += m.atencionMsN || 0
      acum.set(colaId, a)
    }
  }
  return Array.from(acum.values())
    .map((a) => ({
      colaId: a.colaId,
      emitidos: a.emitidos,
      iniciados: a.iniciados,
      finalizados: a.finalizados,
      reencolados: a.reencolados,
      noPresentados: a.noPresentados,
      awtMs: a.esperaN > 0 ? Math.round(a.esperaSuma / a.esperaN) : null,
      astMs: a.atencionN > 0 ? Math.round(a.atencionSuma / a.atencionN) : null,
    }))
    .sort((x, y) => x.colaId.localeCompare(y.colaId, 'es'))
}

/** Neutraliza fórmulas de hoja de cálculo y escapa comillas, comas y saltos. */
export function celdaCsv(valor: string | number): string {
  let s = String(valor)
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`
  return s
}

export function csvReporteAtencionUsuario(
  reporte: ReporteAtencionUsuario,
  rango: RangoReporte,
  sedeEtiqueta: string,
  colasRu: ResumenColaRu[] = []
): string {
  const filas: (string | number)[][] = [['seccion', 'clave', 'valor']]
  const add = (seccion: string, clave: string | number, valor: string | number) =>
    filas.push([seccion, clave, valor])

  add('REPORTE', 'sede', sedeEtiqueta)
  add('REPORTE', 'desde', rango.desde)
  add('REPORTE', 'hasta', rango.hasta)
  add('GESTION', 'total', reporte.totalGestiones)
  add('POBLACION', 'visitantes_unicos', reporte.visitantesUnicos)
  add('POBLACION', 'nuevos_en_rango', reporte.visitantesNuevos)
  add('POBLACION', 'recurrentes', reporte.visitantesRecurrentes)
  add('POBLACION', 'sin_ficha', reporte.sinFicha)

  const secciones: [string, FilaConteo[]][] = [
    ['DIA', reporte.porDia],
    ['TRAMITE', reporte.porTramite],
    ['DIRECCION', reporte.porDireccion],
    ['INSTITUCION', reporte.porInstitucion],
    ['AUDIENCIA', reporte.porAudiencia],
    ['CORRESPONDENCIA', reporte.porCorrespondencia],
    ['DOCUMENTO', reporte.porTipoDoc],
    ['SEXO', reporte.porSexo],
    ['CARACTERISTICA', reporte.porCaracteristica],
    ['PAIS', reporte.porPais],
    ['AGENTE', reporte.porAgente],
  ]
  for (const [nombre, rows] of secciones) {
    for (const r of rows) add(nombre, r.etiqueta, r.n)
  }
  for (const c of colasRu) {
    add('COLA_RU', `${c.colaId}:emitidos`, c.emitidos)
    add('COLA_RU', `${c.colaId}:finalizados`, c.finalizados)
    add('COLA_RU', `${c.colaId}:reencolados`, c.reencolados)
    add('COLA_RU', `${c.colaId}:no_presentados`, c.noPresentados)
    add('COLA_RU', `${c.colaId}:awt_seg`, c.awtMs == null ? '' : Math.round(c.awtMs / 1000))
    add('COLA_RU', `${c.colaId}:ast_seg`, c.astMs == null ? '' : Math.round(c.astMs / 1000))
  }
  return filas.map((f) => f.map(celdaCsv).join(',')).join('\n')
}
