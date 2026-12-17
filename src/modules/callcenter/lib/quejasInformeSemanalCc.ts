/**
 * Informe Semanal CC → sección final «5. Quejas».
 * Se arma con las mismas filas de captura que ya lee el informe (una consulta por día a `gestiones`),
 * sin lecturas adicionales.
 *
 * - Queja = gestión cuyo tipo de servicio contiene «QUEJA» (p. ej. «BUZON DE QUEJAS»), igual que el
 *   KPI «Quejas» de la sección 2.
 * - Dirección = «Dirección denunciada» del buzón de quejas (`seccionServicio.quejas.direccion`).
 * - Motivos = motivos de la gestión; una queja con varios motivos cuenta en cada uno.
 * - Los textos (resumen del usuario y comentario del colaborador) van COMPLETOS: los verán los
 *   involucrados y no se recortan; solo se ocultan teléfonos, correos y documentos.
 * - Revisión de calidad: si se pasan las revisiones (`ccQuejasRevision`), cada queja muestra su estado.
 */
import type { ConteoEtiquetaPct, FilaCapturaSemanalCc } from './informeSemanalCc'
import {
  datosEfectivosQueja,
  contarRevisionQuejas,
  datosFaltantesQueja,
  estadoEfectivoRevisionQueja,
  modificadaTrasRevisionQueja,
  type ConteoRevisionQuejas,
  type EstadoRevisionQueja,
  type ResultadoMonitoreoQueja,
  type RevisionQueja,
} from './quejasRevisionCc'

/** Revisión de una queja tal como se muestra en pantalla, PDF y Excel. */
export type RevisionQuejaDetalle = {
  estado: EstadoRevisionQueja
  comentario: string
  resultado: ResultadoMonitoreoQueja | ''
  observacionMonitoreo: string
  revisadoPorNombre: string
  revisadoPorEmail: string
  /** ISO UTC; '' si aún no hay decisión. */
  revisadoEn: string
  /** La gestión se editó después de la última decisión. */
  modificadaTrasRevision: boolean
  /** Quién pasó la queja a Monitoreo (no puede registrar el resultado). */
  enviadoMonitoreoPorEmail: string
  enviadoMonitoreoPorNombre: string
}

export type DetalleQuejaSemanalCc = {
  gestionId: string
  fechaSv: string
  /** HH:MM hora SV ('' si no hay). */
  hora: string
  ticket: string
  direccion: string
  sede: string
  motivos: string[]
  canal: string
  tipoServicio: string
  colaborador: string
  /** Correo del colaborador (para resolver su nombre según registro). */
  colaboradorEmail?: string
  /** Resumen / comentario del usuario, completo y sin datos personales. */
  resumen: string
  /** Comentario (respuesta) del colaborador, completo y sin datos personales. */
  comentarioColaborador: string
  /** Datos obligatorios que faltan (dirección, sede, motivo). */
  datosFaltantes: string[]
  /** Estado de revisión; '' si las revisiones no estaban disponibles al armar el informe. */
  estadoRevision: EstadoRevisionQueja | ''
  revision: RevisionQuejaDetalle | null
  /** Trazabilidad del asistente de calidad (Gem); undefined = gestión anterior a la mejora. */
  usoGemCalidad?: boolean
  usoGemCalidadAt?: string
  usoGemCalidadVeces?: number
  editoTrasGem?: boolean
}

export type ResumenQuejasSemanalCc = {
  total: number
  porDireccion: ConteoEtiquetaPct[]
  porMotivo: ConteoEtiquetaPct[]
  detalle: DetalleQuejaSemanalCc[]
  /** false si no se pudo leer `ccQuejasRevision` (el informe no muestra estados). */
  revisionDisponible: boolean
  revisionConteo: ConteoRevisionQuejas
  /** Quejas con dirección, sede o motivo faltante. */
  incompletas: number
  /** Quejas editadas después de su última revisión. */
  modificadasTrasRevision: number
  /** Solo en el informe: quejas no incluidas (pendientes de revisión y en monitoreo). */
  excluidas?: ExcluidasInformeQuejas
  /** Solo en el informe: total de quejas registradas en el período, incluidas las no incluidas. */
  totalRegistradas?: number
}

const fold = (s: string) =>
  String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .trim()

/**
 * Comentario del agente tal como lo guarda el formulario de captura: campo `respuestaColaborador`
 * de `gestiones`. Se admiten nombres anteriores o anidados por si alguna queja antigua los usa.
 */
export function comentarioAgenteDeFila(f: FilaCapturaSemanalCc): string {
  const candidatos = [
    f.respuestaColaborador,
    f.comentarioAgente,
    f.respuestaAgente,
    f.respuestaColaboradorAnidada,
  ]
  for (const c of candidatos) {
    const t = String(c || '').trim()
    if (t) return t
  }
  return ''
}

export function esQuejaSemanalCc(tipoServicio: string): boolean {
  return fold(tipoServicio).includes('QUEJA')
}

const RE_CORREO = /[\w.+-]+@[\w-]+(\.[\w-]+)+/g
const RE_NIT = /\b\d{4}-\d{6}-\d{3}-\d\b/g
const RE_DUI = /\b\d{8}-\d\b/g
const RE_DUI_SIN_GUION = /(?<!\d)\d{9}(?!\d)/g
/**
 * Teléfonos de El Salvador: 8 dígitos que empiezan con 2 (fijo) o 6/7 (celular), con o sin +503 y con
 * espacio, guion o punto en medio. Las extensiones internas del 130 (4 dígitos, p. ej. 3823) NO se tocan:
 * no son datos personales y el supervisor las necesita para entender la llamada.
 */
const RE_TELEFONO =
  /(?<!\d)(?:(?:\+|00)?\(?503\)?[\s.-]?)?(?:[267]\d{3}[\s.-]?\d{4}|[267]\d[\s.-]\d{2}[\s.-]\d{2}[\s.-]\d{2}|(?!20\d{2}[\s.-]\d{2}[\s.-]\d{2})[267]\d{3}[\s.-]\d{2}[\s.-]\d{2})(?!\d)/g

/** Oculta correos, teléfonos y documentos (DUI/NIT) que el usuario haya escrito en su comentario. */
export function ocultarDatosPersonalesQueja(texto: string): string {
  return String(texto || '')
    .replace(RE_CORREO, '[correo]')
    .replace(RE_NIT, '[documento]')
    .replace(RE_DUI, '[documento]')
    .replace(RE_DUI_SIN_GUION, '[documento]')
    .replace(RE_TELEFONO, '[teléfono]')
    // «[teléfono], [teléfono] y [teléfono]» → un solo marcador (no dejar rastros del número de cada uno).
    .replace(/\[teléfono\](?:\s*(?:,|;|\/|\by\b|\be\b|\bo\b)\s*\[teléfono\])+/gi, '[teléfono]')
    .replace(/\s+/g, ' ')
    .trim()
}

function horaSvDeIso(iso?: string): string {
  const ms = Date.parse(String(iso || ''))
  if (!Number.isFinite(ms)) return ''
  const d = new Date(ms - 6 * 3600_000)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`
}

function contar(mapa: Map<string, { label: string; count: number }>, label: string) {
  const key = fold(label) || 'SIN DATO'
  const prev = mapa.get(key)
  if (prev) prev.count++
  else mapa.set(key, { label: label.trim() || 'Sin dato', count: 1 })
}

function aLista(mapa: Map<string, { label: string; count: number }>, base: number): ConteoEtiquetaPct[] {
  return Array.from(mapa.entries())
    .map(([key, v]) => ({ key, label: v.label, count: v.count, pct: base ? Math.round((v.count / base) * 1000) / 10 : 0 }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'es'))
}

export function resumirQuejasInformeSemanalCc(
  filas: FilaCapturaSemanalCc[],
  /** Revisiones por gestionId. `undefined` = no se pudieron leer (no se muestran estados). */
  revisiones?: Record<string, RevisionQueja> | null
): ResumenQuejasSemanalCc {
  const quejas = filas.filter((f) => esQuejaSemanalCc(f.tipoServicio))
  const dir = new Map<string, { label: string; count: number }>()
  const mot = new Map<string, { label: string; count: number }>()
  const detalle: DetalleQuejaSemanalCc[] = []
  const revisionDisponible = !!revisiones

  for (const f of quejas) {
    const rev = revisiones?.[f.gestionId || ''] ?? null
    // Datos efectivos: lo corregido por el revisor (guardado en la revisión) o lo capturado.
    const efectivos = datosEfectivosQueja(
      {
        direccion: (f.quejaDireccion || '').trim(),
        sede: (f.quejaSede || '').trim(),
        motivos: Array.from(new Set((f.motivos || []).map((m) => m.trim()).filter(Boolean))),
      },
      rev
    )
    const direccion = efectivos.direccion.trim()
    const sede = efectivos.sede.trim()
    const motivos = Array.from(new Set(efectivos.motivos.map((m) => m.trim()).filter(Boolean)))
    const revEstado = revisionDisponible ? estadoEfectivoRevisionQueja(rev) : ''
    contar(dir, direccion || 'Sin dirección')
    if (motivos.length === 0) contar(mot, 'Sin motivo')
    else for (const m of motivos) contar(mot, m)
    detalle.push({
      gestionId: f.gestionId || '',
      fechaSv: f.fechaSv,
      hora: horaSvDeIso(f.registradoEn),
      ticket: (f.casoId || '').trim() || f.gestionId || '',
      direccion: direccion || 'Sin dirección',
      sede,
      motivos,
      canal: (f.canal || '').trim(),
      tipoServicio: (f.tipoServicio || '').trim(),
      colaborador: (f.agenteNombre || '').trim() || (f.agenteEmail || '').split('@')[0] || '',
      colaboradorEmail: (f.agenteEmail || '').trim().toLowerCase(),
      resumen: ocultarDatosPersonalesQueja(f.comentarioUsuario || ''),
      comentarioColaborador: ocultarDatosPersonalesQueja(comentarioAgenteDeFila(f)),
      ...(typeof f.usoGemCalidad === 'boolean'
        ? {
            usoGemCalidad: f.usoGemCalidad,
            usoGemCalidadAt: f.usoGemCalidadAt,
            usoGemCalidadVeces: f.usoGemCalidadVeces,
            editoTrasGem: f.editoTrasGem === true,
          }
        : {}),
      datosFaltantes: datosFaltantesQueja({ direccion, sede, motivos }),
      estadoRevision: revEstado,
      revision:
        revisionDisponible && rev
          ? {
              estado: rev.estado,
              comentario: rev.comentario,
              resultado: rev.resultado,
              observacionMonitoreo: rev.observacionMonitoreo,
              revisadoPorNombre: rev.revisadoPorNombre,
              revisadoPorEmail: rev.revisadoPorEmail,
              revisadoEn: rev.revisadoEn,
              modificadaTrasRevision: modificadaTrasRevisionQueja(rev, f.actualizadoEn),
              enviadoMonitoreoPorEmail: rev.enviadoMonitoreoPorEmail,
              enviadoMonitoreoPorNombre: rev.enviadoMonitoreoPorNombre,
            }
          : null,
    })
  }
  detalle.sort((a, b) => a.fechaSv.localeCompare(b.fechaSv) || a.hora.localeCompare(b.hora))
  return {
    total: quejas.length,
    porDireccion: aLista(dir, quejas.length),
    porMotivo: aLista(mot, quejas.length),
    detalle,
    revisionDisponible,
    revisionConteo: contarRevisionQuejas(detalle.map((d) => d.estadoRevision)),
    incompletas: detalle.filter((d) => d.datosFaltantes.length > 0).length,
    modificadasTrasRevision: detalle.filter((d) => d.revision?.modificadaTrasRevision).length,
  }
}

/** Queja ya revisada = aprobada por el supervisor o monitoreada (con resultado). */
export function esQuejaRevisadaCc(estado: EstadoRevisionQueja | ''): boolean {
  return estado === 'APROBADA' || estado === 'MONITOREADA'
}

export type ExcluidasInformeQuejas = {
  pendientes: number
  enMonitoreo: number
  total: number
}

/**
 * Informe (pantalla, PDF y Excel): solo las quejas ya revisadas. Los conteos por dirección y por motivo
 * se recalculan solo con las incluidas, para que cuadren con el detalle. La pestaña de revisión usa el
 * resumen completo, sin este filtro.
 * Si las revisiones no se pudieron leer no se puede saber cuáles están revisadas: se devuelve todo y
 * `revisionDisponible` queda en false (la nota avisa).
 */
export function quejasRevisadasParaInformeCc(
  r: ResumenQuejasSemanalCc
): ResumenQuejasSemanalCc & { excluidas: ExcluidasInformeQuejas; totalRegistradas: number } {
  const vacias: ExcluidasInformeQuejas = { pendientes: 0, enMonitoreo: 0, total: 0 }
  if (!r.revisionDisponible) return { ...r, excluidas: vacias, totalRegistradas: r.total }
  const incluidas = r.detalle.filter((d) => esQuejaRevisadaCc(d.estadoRevision))
  const fuera = r.detalle.filter((d) => !esQuejaRevisadaCc(d.estadoRevision))
  const pendientes = fuera.filter((d) => d.estadoRevision !== 'EN_MONITOREO').length
  const enMonitoreo = fuera.filter((d) => d.estadoRevision === 'EN_MONITOREO').length
  const dir = new Map<string, { label: string; count: number }>()
  const mot = new Map<string, { label: string; count: number }>()
  for (const d of incluidas) {
    contar(dir, d.direccion || 'Sin dirección')
    if (d.motivos.length === 0) contar(mot, 'Sin motivo')
    else for (const m of d.motivos) contar(mot, m)
  }
  return {
    ...r,
    total: incluidas.length,
    porDireccion: aLista(dir, incluidas.length),
    porMotivo: aLista(mot, incluidas.length),
    detalle: incluidas,
    revisionConteo: contarRevisionQuejas(incluidas.map((d) => d.estadoRevision)),
    incompletas: incluidas.filter((d) => d.datosFaltantes.length > 0).length,
    modificadasTrasRevision: incluidas.filter((d) => d.revision?.modificadaTrasRevision).length,
    excluidas: { pendientes, enMonitoreo, total: fuera.length },
    totalRegistradas: r.total,
  }
}

/** Nota para el informe: «N quejas pendientes de revisión no incluidas». */
export function notaExcluidasQuejasCc(ex: ExcluidasInformeQuejas): string {
  if (ex.total === 0) return ''
  const partes: string[] = []
  if (ex.pendientes > 0) partes.push(`${ex.pendientes} pendiente${ex.pendientes === 1 ? '' : 's'} de revisión`)
  if (ex.enMonitoreo > 0) partes.push(`${ex.enMonitoreo} en monitoreo`)
  return `${ex.total} queja${ex.total === 1 ? '' : 's'} no incluida${ex.total === 1 ? '' : 's'} (${partes.join(' y ')}). El informe solo incluye las quejas aprobadas o monitoreadas; los conteos por dirección y por motivo se calculan solo con las incluidas.`
}
