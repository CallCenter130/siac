/**
 * Matriz operativa Call Center 130 — mapeo listas ↔ campos CC ↔ padre/hijo.
 */
import type { ListaMaestraDoc } from '../../../types/siac'
import type { KbFicha } from '../../../types/conocimiento'
import { compararListaPorCategoriaYNombre, normalizarTramiteCod } from './catalogoUnificado'
import {
  catSegunEstado,
  etiquetaEstadoKb,
} from '../../callcenter/lib/tramitesCatalogoCc'
import {
  CC_CAT_TRAMITE,
  construirPadreKbIndice,
  resolverPadreKbFicha,
  tramiteEsParaguasMotivos,
  tramitePadreDeMotivo,
  tramitesListTram,
  type PadreKbIndice,
} from '../../callcenter/lib/catalogoOperativo130'
import {
  CC_CAT_MOTIVO,
  filtrarMotivosPorTramite,
  seleccionEsAmpliaMotivo,
} from '../../callcenter/lib/motivosCc'

/** Campo del formulario Call Center donde se consume la lista. */
export type CcCampoUso =
  | 'tramites_asesoria'
  | 'motivos_consulta'
  | 'personeria'
  | 'lugar_denuncia'
  | 'sector_economico'
  | 'clasificacion_emp'
  | 'centro_recreacion'
  | 'sede_quejas'
  | 'direccion_denunciada'
  | 'distrito'
  | 'municipio'
  | 'departamento'
  | 'pais'
  | 'direccion_oficina'
  | 'sin_cc'

export const ETIQUETA_CAMPO_CC: Record<CcCampoUso, string> = {
  tramites_asesoria: 'Trámites (asesoría / inspección)',
  motivos_consulta: 'Motivos de consulta',
  personeria: 'Inspección · Personería',
  lugar_denuncia: 'Inspección · Lugar denunciado',
  sector_economico: 'Inspección · Sector económico',
  clasificacion_emp: 'Inspección · Clasificación empresa',
  centro_recreacion: 'Centros de recreación',
  sede_quejas: 'Buzón · Sede',
  direccion_denunciada: 'Buzón · Dirección denunciada',
  distrito: 'Geografía · Distrito',
  municipio: 'Geografía · Municipio',
  departamento: 'Geografía · Departamento',
  pais: 'País (llamada internacional)',
  direccion_oficina: 'Resolución oficina (LIST_DIREC)',
  sin_cc: '—',
}

const MAP_CATEGORIA_CAMPO: Record<string, CcCampoUso[]> = {
  LIST_TRAM: ['tramites_asesoria'],
  LIST_MOTIV: ['motivos_consulta'],
  PERSONERIA: ['personeria'],
  LUGARDENUNCIA: ['lugar_denuncia'],
  SECTORECONOMICO: ['sector_economico'],
  CLASIFICACIONEMP: ['clasificacion_emp'],
  CENTRORECRE: ['centro_recreacion'],
  SEDE: ['sede_quejas'],
  DIRECCION_DENUNCIADA: ['direccion_denunciada'],
  DISTRITO: ['distrito'],
  MUNICIPIO: ['municipio'],
  DEPARTAMENTO: ['departamento'],
  LIST_PAIS: ['pais'],
  LIST_DIREC: ['direccion_oficina'],
}

export type MatrizRolCc = 'tramite' | 'motivo' | 'catalogo_cc' | 'geografia' | 'conocimiento'

export type MatrizFilaCc = {
  id: string
  origen: 'lista' | 'kb'
  listaDoc?: ListaMaestraDoc
  kbFicha?: KbFicha
  kbEstado?: string
  /** Proyectada en kbPublicado (visible al agente 130). */
  kbPublicadoCc?: boolean
  tramiteCodKb?: string
  normativaCount?: number
  codCategoria: string
  categoriaLabel: string
  codLista: string
  nombre: string
  activo: boolean
  activoEditable: boolean
  camposCc: CcCampoUso[]
  rolCc: MatrizRolCc
  /** LIST_TRAM con modo paraguas (#OP130#). */
  esParaguas: boolean
  padreCod?: string
  padreNombre?: string
  hijosCount: number
  /** Aparece en el selector «Trámites» del CC. */
  visibleCampoTramite: boolean
  /** Aparece en el selector «Motivos de la consulta» del CC. */
  visibleCampoMotivo: boolean
  vinculoExplicito?: boolean
  vinculoPorDireccion?: boolean
  notaTramite?: string
  notaMotivo?: string
}

/** Catálogo Conocimiento para filas KB en la matriz. */
export type KbCatalogoMatriz = {
  fichas: KbFicha[]
  publicadosCc: Set<string>
}

export function kbCatalogoVacio(): KbCatalogoMatriz {
  return { fichas: [], publicadosCc: new Set() }
}

type KbPublicadoMin = {
  servicioId: string
  nombre: string
  direccionId?: string
  version?: number
  ficha?: Record<string, unknown>
}

function kbFichaDesdePublicadoMin(p: KbPublicadoMin): KbFicha {
  const snap = p.ficha && typeof p.ficha === 'object' ? p.ficha : {}
  return {
    servicioId: p.servicioId,
    codigo: '',
    nombre: p.nombre,
    nombreCorto: '',
    descripcion: '',
    descripcionCiudadano: '',
    direccionId: p.direccionId || String(snap.direccionId || ''),
    unidadResponsableId: '',
    sedeCasaId: 'SS-CENTRAL',
    enlaceCentralNombre: '',
    enlaceCentralTelefono: '',
    enlaceCentralCelular: '',
    enlaceCentralCorreo: '',
    enlaceCentralExtension: '',
    publicoObjetivo: '',
    canales: ['TELEFONO'],
    tipoContactoCc: '',
    taxonomiaInspeccion: '',
    estado: 'VIGENTE',
    visibilidadDefault: 'INTERNO',
    servicioSttId: p.servicioId,
    tramiteCod: String(snap.tramiteCod || ''),
    calculadoraKey: '',
    keywords: [],
    version: p.version || 1,
    pendienteValidacion: false,
    notasInternas: '',
    createdAt: '',
    createdBy: '',
    updatedAt: '',
    updatedBy: '',
    requisitos: [],
    legal: [],
    tiempoRespuesta: '',
    plazoLegal: '',
    documentos: [],
    procesoTexto: '',
    sistemas: [],
    faq: [],
    escalamiento: [],
  }
}

export function kbCatalogoDesdePublicados(publicados: KbPublicadoMin[]): KbCatalogoMatriz {
  return {
    fichas: publicados.map(kbFichaDesdePublicadoMin),
    publicadosCc: new Set(publicados.map((p) => p.servicioId)),
  }
}

export function camposCcDeCategoria(codCategoria: string): CcCampoUso[] {
  const cat = codCategoria.trim().toUpperCase()
  return MAP_CATEGORIA_CAMPO[cat]?.length ? MAP_CATEGORIA_CAMPO[cat]! : ['sin_cc']
}

function tramitePorCod(listas: ListaMaestraDoc[], cod: string): ListaMaestraDoc | undefined {
  const c = normalizarTramiteCod(cod)
  return tramitesListTram(listas).find((t) => normalizarTramiteCod(t.codLista) === c)
}

function nombreTramite(listas: ListaMaestraDoc[], cod: string): string {
  return tramitePorCod(listas, cod)?.lista || cod
}

function contarHijos(indice: PadreKbIndice): Map<string, number> {
  const m = new Map<string, number>()
  for (const t of indice.tramitesListTram) {
    const cod = normalizarTramiteCod(t.codLista)
    m.set(`${CC_CAT_TRAMITE}_${t.codLista}`, indice.motivosPorTramite.get(cod)?.length ?? 0)
  }
  return m
}

function motivosVisiblesCc(
  listas: ListaMaestraDoc[],
  tramiteCod: string,
  tramiteNombre: string
): ListaMaestraDoc[] {
  return filtrarMotivosPorTramite(
    listas.filter((l) => l.codCategoria === CC_CAT_MOTIVO),
    tramitesListTram(listas),
    {
      tipoServicio: 'ASESORIA',
      tramites: tramiteNombre ? [tramiteNombre] : [],
      tramitesCod: tramiteCod ? [tramiteCod] : [],
    }
  )
}

function visibilidadCamposCc(
  listas: ListaMaestraDoc[],
  opts: {
    cat: string
    activo: boolean
    codLista: string
    row?: ListaMaestraDoc
    kbFicha?: KbFicha
    publicadoCc?: boolean
    tramitePadreFiltro: string
    /** Evita re-resolver padre KB (buildMatrizCc130 lo precalcula). */
    padreKbPrecomputado?: string | undefined
  }
): {
  tramite: boolean
  motivo: boolean
  notaTramite?: string
  notaMotivo?: string
  vinculoExplicito: boolean
  vinculoPorDireccion: boolean
} {
  const tramF = normalizarTramiteCod(opts.tramitePadreFiltro)
  const vinculoExplicito = false
  const vinculoPorDireccion = false

  if (opts.kbFicha) {
    const ficha = opts.kbFicha
    const padreCod =
      opts.padreKbPrecomputado !== undefined
        ? opts.padreKbPrecomputado
        : resolverPadreKbFicha(listas, ficha)
    const cubierto = Boolean(padreCod)
    const estado = ficha.estado

    if (estado === 'OBSOLETO') {
      return {
        tramite: false,
        motivo: false,
        notaTramite: 'Obsoleto',
        notaMotivo: 'Obsoleto',
        vinculoExplicito,
        vinculoPorDireccion,
      }
    }
    const notaSync = !opts.publicadoCc ? 'kbPublicado pendiente' : undefined
    if (!opts.activo) {
      return { tramite: false, motivo: false, notaTramite: 'No vigente', notaMotivo: 'No vigente', vinculoExplicito, vinculoPorDireccion }
    }
    if (tramF) {
      if (cubierto) {
        const motivo = padreCod === tramF
        return {
          tramite: false,
          motivo,
          notaTramite: notaSync || 'KB cubierto por LIST_TRAM',
          notaMotivo: motivo
            ? `Motivo bajo ${tramF}`
            : notaSync || `Motivo bajo ${padreCod || 'paraguas'}`,
          vinculoExplicito: motivo,
          vinculoPorDireccion: false,
        }
      }
      return {
        tramite: false,
        motivo: false,
        notaTramite: notaSync || 'No aplica con este trámite',
        notaMotivo: notaSync || 'No aplica con este trámite',
        vinculoExplicito,
        vinculoPorDireccion,
      }
    }
    if (cubierto) {
      return {
        tramite: false,
        motivo: true,
        notaTramite: notaSync || 'Oculto (paraguas LIST_TRAM)',
        notaMotivo: notaSync || (padreCod ? `Operativo como motivo · ${padreCod}` : 'Operativo como motivo'),
        vinculoExplicito: Boolean(padreCod),
        vinculoPorDireccion: false,
      }
    }
    return {
      tramite: true,
      motivo: false,
      notaTramite: notaSync || 'Selector trámites CC',
      notaMotivo: '—',
      vinculoExplicito,
      vinculoPorDireccion,
    }
  }

  const cat = opts.cat
  const row = opts.row!

  if (!opts.activo) {
    return { tramite: false, motivo: false, notaTramite: 'Inactivo', notaMotivo: 'Inactivo', vinculoExplicito, vinculoPorDireccion }
  }

  if (cat === CC_CAT_TRAMITE) {
    const cod = normalizarTramiteCod(opts.codLista)
    if (tramF) {
      const hit = cod === tramF
      return {
        tramite: hit,
        motivo: false,
        notaTramite: hit ? 'Trámite seleccionado' : '—',
        notaMotivo: '—',
        vinculoExplicito,
        vinculoPorDireccion,
      }
    }
    return {
      tramite: true,
      motivo: false,
      notaTramite: 'Selector trámites CC',
      notaMotivo: '—',
      vinculoExplicito,
      vinculoPorDireccion,
    }
  }

  if (cat === CC_CAT_MOTIVO) {
    const padreCod = tramitePadreDeMotivo(row)
    let vincExp = false
    let vincDir = false
    if (tramF) {
      vincExp = padreCod === tramF
      const tram = tramitePorCod(listas, tramF)
      const dirTram = normalizarTramiteCod(tram?.direccionVinculada)
      const dirMot = normalizarTramiteCod(row.direccionVinculada)
      vincDir = Boolean(dirTram && dirMot && dirTram === dirMot && !vincExp)
      const visibles = motivosVisiblesCc(listas, tramF, tram?.lista || '')
      const hit = visibles.some(
        (m) => normalizarTramiteCod(m.codLista) === normalizarTramiteCod(row.codLista)
      )
      let notaMotivo = 'No visible con este trámite'
      if (hit && vincExp) notaMotivo = 'Vinculado paraguas'
      else if (hit && vincDir) notaMotivo = 'Por dirección'
      else if (hit) notaMotivo = 'Lista amplia'
      return {
        tramite: false,
        motivo: hit,
        notaTramite: '—',
        notaMotivo,
        vinculoExplicito: vincExp,
        vinculoPorDireccion: vincDir,
      }
    }
    return {
      tramite: false,
      motivo: true,
      notaTramite: '—',
      notaMotivo: padreCod ? `Padre ${padreCod}` : 'Sin trámite en CC → todos',
      vinculoExplicito: Boolean(padreCod),
      vinculoPorDireccion: false,
    }
  }

  return { tramite: false, motivo: false, notaTramite: '—', notaMotivo: '—', vinculoExplicito, vinculoPorDireccion }
}

function filaDesdeLista(
  listas: ListaMaestraDoc[],
  row: ListaMaestraDoc,
  tramitePadreFiltro: string,
  conteoHijos: Map<string, number>
): MatrizFilaCc {
  const cat = row.codCategoria.trim().toUpperCase()
  const campos = camposCcDeCategoria(cat)
  let rol: MatrizRolCc = 'catalogo_cc'
  if (cat === CC_CAT_TRAMITE) rol = 'tramite'
  else if (cat === CC_CAT_MOTIVO) rol = 'motivo'
  else if (['DISTRITO', 'MUNICIPIO', 'DEPARTAMENTO'].includes(cat)) rol = 'geografia'

  const activo = row.activo !== false
  const esParaguas =
    cat === CC_CAT_TRAMITE && tramiteEsParaguasMotivos(listas, row.codLista)
  const vis = visibilidadCamposCc(listas, {
    cat,
    activo,
    codLista: row.codLista,
    row,
    tramitePadreFiltro,
  })
  const padreCod = cat === CC_CAT_MOTIVO ? tramitePadreDeMotivo(row) || undefined : undefined

  return {
    id: `lista_${cat}_${row.codLista}`,
    origen: 'lista',
    listaDoc: row,
    codCategoria: cat,
    categoriaLabel: row.categoria || cat,
    codLista: row.codLista,
    nombre: row.lista,
    activo,
    activoEditable: true,
    camposCc: campos,
    rolCc: rol,
    esParaguas,
    padreCod,
    padreNombre: padreCod ? nombreTramite(listas, padreCod) : undefined,
    hijosCount: conteoHijos.get(`${cat}_${row.codLista}`) || 0,
    visibleCampoTramite: vis.tramite,
    visibleCampoMotivo: vis.motivo,
    vinculoExplicito: vis.vinculoExplicito,
    vinculoPorDireccion: vis.vinculoPorDireccion,
    notaTramite: vis.notaTramite,
    notaMotivo: vis.notaMotivo,
  }
}

function filaDesdeKbFicha(
  listas: ListaMaestraDoc[],
  ficha: KbFicha,
  tramitePadreFiltro: string,
  publicadosCc: Set<string>,
  padreCod: string | undefined
): MatrizFilaCc {
  const publicadoCc = publicadosCc.has(ficha.servicioId)
  const operativa = ficha.estado !== 'OBSOLETO'
  const cat = catSegunEstado(operativa ? 'VIGENTE' : ficha.estado)
  const vis = visibilidadCamposCc(listas, {
    cat,
    activo: operativa,
    codLista: ficha.servicioId,
    kbFicha: ficha,
    publicadoCc,
    tramitePadreFiltro,
    padreKbPrecomputado: padreCod,
  })
  const tramiteCodKb = String(ficha.tramiteCod || ficha.operativo130?.tramitePadreCod || '').trim()

  return {
    id: `kb_${ficha.servicioId}`,
    origen: 'kb',
    kbFicha: ficha,
    kbEstado: operativa ? 'VIGENTE' : ficha.estado,
    kbPublicadoCc: publicadoCc,
    tramiteCodKb: tramiteCodKb || undefined,
    normativaCount: ficha.legal?.length || 0,
    codCategoria: cat,
    categoriaLabel: `Conocimiento (${etiquetaEstadoKb(ficha.estado)})`,
    codLista: ficha.servicioId,
    nombre: ficha.nombre,
    activo: ficha.estado !== 'OBSOLETO',
    activoEditable: false,
    camposCc: vis.tramite ? ['tramites_asesoria'] : ['motivos_consulta'],
    rolCc: 'conocimiento',
    esParaguas: Boolean(ficha.operativo130?.esTramiteParaguas),
    padreCod,
    padreNombre: padreCod ? nombreTramite(listas, padreCod) : undefined,
    hijosCount: 0,
    visibleCampoTramite: vis.tramite,
    visibleCampoMotivo: vis.motivo,
    vinculoExplicito: vis.vinculoExplicito,
    vinculoPorDireccion: vis.vinculoPorDireccion,
    notaTramite: vis.notaTramite,
    notaMotivo: vis.notaMotivo,
  }
}

export type FiltrosMatrizCc = {
  q?: string
  categoria?: string
  campoCc?: CcCampoUso | ''
  tramitePadre?: string
  origen?: 'todos' | 'lista' | 'kb'
  soloActivos?: boolean
  /** Al menos una X en Trámite o Motivo. */
  soloConMarca?: boolean
  /** LIST_TRAM + LIST_MOTIV + KB (vista por defecto). */
  vistaTramiteMotivo?: boolean
  soloParaguas?: boolean
  soloCc?: boolean
}

function fold(s: string): string {
  return String(s || '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
}

export function buildMatrizCc130(
  listas: ListaMaestraDoc[],
  kbCatalog: KbCatalogoMatriz,
  filtros: FiltrosMatrizCc = {}
): MatrizFilaCc[] {
  const tramPadre = normalizarTramiteCod(filtros.tramitePadre || '')
  const padreKbIndice = construirPadreKbIndice(listas)
  const padrePorFicha = new Map<string, string | undefined>()
  for (const f of kbCatalog.fichas) {
    padrePorFicha.set(f.servicioId, resolverPadreKbFicha(listas, f, padreKbIndice))
  }
  const hijosMap = contarHijos(padreKbIndice)

  let out: MatrizFilaCc[] = [
    ...listas.map((row) => filaDesdeLista(listas, row, tramPadre, hijosMap)),
    ...kbCatalog.fichas.map((f) =>
      filaDesdeKbFicha(
        listas,
        f,
        tramPadre,
        kbCatalog.publicadosCc,
        padrePorFicha.get(f.servicioId)
      )
    ),
  ]

  const needle = fold(filtros.q || '')
  if (needle) {
    out = out.filter((f) => {
      const hay = `${f.nombre} ${f.codLista} ${f.codCategoria} ${f.padreCod || ''} ${f.padreNombre || ''}`
      return fold(hay).includes(needle)
    })
  }

  if (filtros.categoria) {
    const cat = filtros.categoria.trim().toUpperCase()
    out = out.filter((f) => f.codCategoria === cat)
  }

  if (filtros.campoCc) {
    const cc = filtros.campoCc
    out = out.filter((f) => f.camposCc.includes(cc))
  }

  if (filtros.origen === 'lista') out = out.filter((f) => f.origen === 'lista')
  if (filtros.origen === 'kb') out = out.filter((f) => f.origen === 'kb')

  if (filtros.soloActivos) out = out.filter((f) => f.activo)

  if (filtros.soloCc) {
    out = out.filter((f) => f.camposCc[0] !== 'sin_cc' || f.origen === 'kb')
  }

  if (filtros.vistaTramiteMotivo !== false) {
    out = out.filter(
      (f) =>
        f.codCategoria === CC_CAT_TRAMITE ||
        f.codCategoria === CC_CAT_MOTIVO ||
        f.origen === 'kb' ||
        f.codCategoria.startsWith('KB_')
    )
  }

  if (filtros.soloParaguas) {
    const codigosParaguas = new Set(
      tramitesListTram(listas)
        .filter((t) => tramiteEsParaguasMotivos(listas, t.codLista))
        .map((t) => normalizarTramiteCod(t.codLista))
    )
    out = out.filter((f) => {
      if (f.esParaguas) return true
      if (f.padreCod && codigosParaguas.has(normalizarTramiteCod(f.padreCod))) return true
      return false
    })
  }

  if (filtros.soloConMarca) {
    out = out.filter((f) => f.visibleCampoTramite || f.visibleCampoMotivo)
  }

  return out.sort((a, b) => {
    if (a.esParaguas !== b.esParaguas) return a.esParaguas ? -1 : 1
    if (a.codCategoria === CC_CAT_TRAMITE && b.codCategoria !== CC_CAT_TRAMITE) return -1
    if (b.codCategoria === CC_CAT_TRAMITE && a.codCategoria !== CC_CAT_TRAMITE) return 1
    if (a.origen !== b.origen) return a.origen === 'lista' ? -1 : 1
    if (a.listaDoc && b.listaDoc) return compararListaPorCategoriaYNombre(a.listaDoc, b.listaDoc)
    return a.nombre.localeCompare(b.nombre, 'es')
  })
}

export function tramitesParaguasEnListas(listas: ListaMaestraDoc[]): ListaMaestraDoc[] {
  return tramitesListTram(listas).filter(
    (t) => t.activo !== false && tramiteEsParaguasMotivos(listas, t.codLista)
  )
}

export function tramitesParaSelectorMatriz(listas: ListaMaestraDoc[]): ListaMaestraDoc[] {
  return tramitesListTram(listas).filter((t) => t.activo !== false)
}

function celdaMarca(visible: boolean): string {
  return visible ? '✕' : '·'
}

export { celdaMarca as marcaVisibleCc }

export function categoriasEnMatriz(
  listas: ListaMaestraDoc[],
  kbFichas?: KbFicha[]
): Array<[string, string]> {
  const map = new Map<string, string>()
  for (const est of ['VIGENTE', 'BORRADOR', 'EN_REVISION', 'OBSERVADO', 'APROBADO'] as const) {
    const cat = catSegunEstado(est)
    map.set(cat, `Conocimiento (${etiquetaEstadoKb(est)})`)
  }
  for (const f of kbFichas || []) {
    const cat = catSegunEstado(f.estado)
    if (!map.has(cat)) map.set(cat, `Conocimiento (${etiquetaEstadoKb(f.estado)})`)
  }
  for (const l of listas) {
    if (!map.has(l.codCategoria)) map.set(l.codCategoria, l.categoria || l.codCategoria)
  }
  return Array.from(map.entries()).sort((a, b) =>
    a[1].localeCompare(b[1], 'es', { sensitivity: 'base' })
  )
}

export function esListaAmpliaTramite(
  listas: ListaMaestraDoc[],
  tramiteCod: string,
  tramiteNombre: string
): boolean {
  return seleccionEsAmpliaMotivo({
    tipoServicio: 'ASESORIA',
    tramites: [tramiteNombre],
    tramitesCod: [tramiteCod],
    listasTram: tramitesListTram(listas),
  })
}
