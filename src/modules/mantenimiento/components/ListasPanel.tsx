import { useEffect, useMemo, useState } from 'react'
import { useConfirm } from '@/modules/shared-ui'
import type { ListaMaestraDoc, ListasMeta, OrgUnidad, Sede } from '@/types/siac'
import { deleteListaMaestra, fetchOrgUnidades, upsertListaMaestra, cargarListasCallCenterInspeccion, cargarGeografiaSv, cargarListasPaisesIso, cargarListasMotivosCc, cargarListasQuejasCc, cargarListasTramCc } from '../api/catalog'
import { direccionesUnicas } from '@/modules/conocimiento/lib/orgKb'
import { tituloNombreUnidad } from '../lib/ids'
import { CC_LISTAS_CATEGORIAS } from '../lib/seedListasCallCenter'
import { CC_LISTAS_QUEJAS_CATEGORIAS } from '../lib/seedListasQuejasCc'
import { CC_CAT_MOTIVO } from '@/modules/callcenter/lib/motivosCc'
import {
  CC_CAT_TRAMITE,
  indicesMotivosParaguas,
  metaOperativoTram,
  parseOperativoDescripcion,
  sanitizarServicioIdsKbParaguas,
  serializeOperativoDescripcion,
  tramitePadreDeMotivo,
  type Operativo130Meta,
} from '@/modules/callcenter/lib/catalogoOperativo130'
import { CatalogoOperativo130Panel } from './CatalogoOperativo130Panel'
import { MatrizOperativaCcPanel } from './MatrizOperativaCcPanel'
import { MotivosParaguasPanel } from './MotivosParaguasPanel'
import { moverListTramAMotivoCc } from '../api/moverListTramAMotivoCc'
import { SelectorFichasKb130 } from './SelectorFichasKb130'
import { fetchKbPublicado, type KbPublicado } from '@/modules/conocimiento/api/kbPublicado'
import {
  CC_CAT_DIRECCION_DENUNCIADA,
  CC_CAT_MOTIVO_QUEJA,
  CC_CAT_SEDE,
} from '@/modules/callcenter/lib/catalogosCc'
import { CC_CAT_PAIS } from '../lib/seedPaisesIso'
import { GEO_LISTAS_CATEGORIAS, parseGeoValorExtra } from '../lib/seedGeografiaSv'
import {
  compararListaPorNombre,
  ordenarListasMaestras,
} from '../lib/catalogoUnificado'

type SortColLista =
  | 'tipo'
  | 'codigo'
  | 'lista'
  | 'paraguas'
  | 'categoria'
  | 'extra'
  | 'sede'
  | 'estado'

function foldBusqueda(s: string): string {
  return String(s || '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .trim()
}

function tipoItemLista(codCategoria: string): 'tramite' | 'motivo' | 'otro' {
  if (codCategoria === CC_CAT_TRAMITE) return 'tramite'
  if (codCategoria === CC_CAT_MOTIVO) return 'motivo'
  return 'otro'
}

function etiquetaTipoItem(tipo: 'tramite' | 'motivo' | 'otro'): string {
  if (tipo === 'tramite') return 'Trámite'
  if (tipo === 'motivo') return 'Motivo'
  return 'Lista'
}

type ListasPanelProps = {
  meta: ListasMeta | null
  listas: ListaMaestraDoc[]
  sedes: Sede[]
  loading: boolean
  error: string | null
  canWrite: boolean
  currentEmail?: string
  onReload: () => void
}

export function ListasPanel({
  meta,
  listas,
  sedes,
  loading,
  error,
  canWrite,
  currentEmail,
  onReload,
}: ListasPanelProps) {
  const [busy, setBusy] = useState(false)
  const confirm = useConfirm()
  const [msg, setMsg] = useState<string | null>(null)
  const [filtroCategoria, setFiltroCategoria] = useState('')
  const [filtroEstado, setFiltroEstado] = useState<'todos' | 'activos' | 'inactivos'>('todos')
  const [filtroTipo, setFiltroTipo] = useState<'todos' | 'tramite' | 'motivo' | 'otro'>('todos')
  /** '' = todos · es_paraguas · hijo · sin · padre:COD */
  const [filtroParaguas, setFiltroParaguas] = useState('')
  const [filtroTexto, setFiltroTexto] = useState('')
  const [sortCol, setSortCol] = useState<SortColLista>('lista')
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc')
  const [vistaListas, setVistaListas] = useState<'catalogo' | 'matriz'>('catalogo')
  const [editingKey, setEditingKey] = useState<string | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [codCategoria, setCodCategoria] = useState('')
  const [categoria, setCategoria] = useState('')
  const [codLista, setCodLista] = useState('')
  const [lista, setLista] = useState('')
  const [descripcion, setDescripcion] = useState('')
  const [valorExtra, setValorExtra] = useState('')
  const [direccionVinculada, setDireccionVinculada] = useState('')
  const [unidadId, setUnidadId] = useState('')
  const [orden, setOrden] = useState('0')
  const [sedeId, setSedeId] = useState('')
  /** Unidades para relacionar por nombre (regla UX: nunca pedir el código FK). */
  const [unidades, setUnidades] = useState<OrgUnidad[]>([])
  const [opParaguas, setOpParaguas] = useState(false)
  const [opCubreKb, setOpCubreKb] = useState(false)
  const [opPatrones, setOpPatrones] = useState('')
  const [opServicioIdsKb, setOpServicioIdsKb] = useState('')
  const [opTramitePadre, setOpTramitePadre] = useState('')
  const [opServicioIdKb, setOpServicioIdKb] = useState('')
  const [kbPublicado, setKbPublicado] = useState<KbPublicado[]>([])

  const opServicioIdsKbArr = useMemo(
    () =>
      opServicioIdsKb
        .split(/[,\s]+/)
        .map((s) => s.trim())
        .filter(Boolean),
    [opServicioIdsKb]
  )

  const fichasSeleccionadasParaguas = useMemo(
    () =>
      opServicioIdsKbArr.map((id) => {
        const row = kbPublicado.find((p) => p.servicioId === id)
        return { servicioId: id, nombre: row?.nombre || id }
      }),
    [opServicioIdsKbArr, kbPublicado]
  )

  const motivosExcluidosParaguas = useMemo(() => {
    const cod = codLista.trim().toUpperCase()
    if (codCategoria !== CC_CAT_TRAMITE || !opParaguas || !cod) {
      return { servicioIds: new Set<string>(), nombres: new Set<string>() }
    }
    return indicesMotivosParaguas(listas, cod)
  }, [listas, codCategoria, opParaguas, codLista])

  const nombresKbPublicado = useMemo(() => {
    const m = new Map<string, string>()
    for (const p of kbPublicado) m.set(p.servicioId, p.nombre)
    return m
  }, [kbPublicado])

  useEffect(() => {
    if (!showForm) return
    if (codCategoria !== CC_CAT_TRAMITE && codCategoria !== CC_CAT_MOTIVO) return
    let cancelado = false
    void fetchKbPublicado()
      .then((rows) => {
        if (!cancelado) setKbPublicado(rows)
      })
      .catch(() => {
        if (!cancelado) setKbPublicado([])
      })
    return () => {
      cancelado = true
    }
  }, [showForm, codCategoria])

  useEffect(() => {
    if (!showForm) return
    // `fetchOrgUnidades` va por caché compartida del catálogo: no agrega lecturas.
    let cancelado = false
    void fetchOrgUnidades()
      .then((rows) => {
        if (!cancelado) setUnidades(rows)
      })
      .catch(() => undefined)
    return () => {
      cancelado = true
    }
  }, [showForm])

  /** Direcciones publicadas en LIST_DIREC: fuente de «dirección vinculada». */
  const opcionesDireccion = useMemo(
    () =>
      listas
        .filter((l) => l.codCategoria === 'LIST_DIREC' && l.activo !== false)
        .sort(compararListaPorNombre),
    [listas]
  )

  const direccionesOrg = useMemo(() => direccionesUnicas(unidades), [unidades])

  const sorted = useMemo(() => ordenarListasMaestras(listas), [listas])

  const nombreTramitePorCod = useMemo(() => {
    const m = new Map<string, string>()
    for (const l of listas) {
      if (l.codCategoria !== CC_CAT_TRAMITE) continue
      m.set(String(l.codLista || '').toUpperCase(), l.lista)
    }
    return m
  }, [listas])

  const opcionesFiltroParaguas = useMemo(() => {
    return listas
      .filter(
        (l) =>
          l.codCategoria === CC_CAT_TRAMITE &&
          l.activo !== false &&
          metaOperativoTram(l).paraguasMotivos === true
      )
        .slice()
      .sort(compararListaPorNombre)
  }, [listas])

  const hayFiltrosColumna =
    Boolean(filtroCategoria) ||
    filtroEstado !== 'todos' ||
    filtroTipo !== 'todos' ||
    Boolean(filtroParaguas) ||
    Boolean(filtroTexto.trim())

  function limpiarFiltrosCatalogo() {
    setFiltroCategoria('')
    setFiltroEstado('todos')
    setFiltroTipo('todos')
    setFiltroParaguas('')
    setFiltroTexto('')
  }

  const filtradas = useMemo(() => {
    const q = foldBusqueda(filtroTexto)
    const padreFiltro = filtroParaguas.startsWith('padre:')
      ? filtroParaguas.slice('padre:'.length).toUpperCase()
      : ''

    const rows = sorted.filter((r) => {
      if (filtroCategoria && r.codCategoria !== filtroCategoria) return false
      if (filtroEstado === 'activos' && r.activo === false) return false
      if (filtroEstado === 'inactivos' && r.activo !== false) return false

      const tipo = tipoItemLista(r.codCategoria)
      if (filtroTipo !== 'todos' && tipo !== filtroTipo) return false

      const esParaguas =
        r.codCategoria === CC_CAT_TRAMITE && metaOperativoTram(r).paraguasMotivos === true
      const padre = r.codCategoria === CC_CAT_MOTIVO ? tramitePadreDeMotivo(r) : ''

      if (filtroParaguas === 'es_paraguas' && !esParaguas) return false
      if (filtroParaguas === 'hijo' && !padre) return false
      if (filtroParaguas === 'sin') {
        if (esParaguas || padre) return false
      }
      if (padreFiltro) {
        if (esParaguas && String(r.codLista || '').toUpperCase() === padreFiltro) {
          /* el propio paraguas */
        } else if (padre === padreFiltro) {
          /* hijo del paraguas */
        } else {
          return false
        }
      }

      if (!q) return true
      const padreNom = padre ? nombreTramitePorCod.get(padre) || '' : ''
      const haystack = foldBusqueda(
        [
          r.codCategoria,
          r.categoria,
          r.codLista,
          r.lista,
          r.descripcion,
          r.valorExtra,
          r.direccionVinculada,
          r.unidadId,
          r.sedeId,
          padre,
          padreNom,
          esParaguas ? 'paraguas' : '',
          etiquetaTipoItem(tipo),
        ]
          .filter(Boolean)
          .join(' ')
      )
      return haystack.includes(q)
    })

    const dir = sortDir === 'asc' ? 1 : -1
    const cmpStr = (a: string, b: string) =>
      a.localeCompare(b, 'es', { sensitivity: 'base', numeric: true }) * dir

    rows.sort((a, b) => {
      const tipoA = tipoItemLista(a.codCategoria)
      const tipoB = tipoItemLista(b.codCategoria)
      const padreA =
        a.codCategoria === CC_CAT_MOTIVO ? tramitePadreDeMotivo(a) : ''
      const padreB =
        b.codCategoria === CC_CAT_MOTIVO ? tramitePadreDeMotivo(b) : ''
      const paraguasLabelA =
        a.codCategoria === CC_CAT_TRAMITE && metaOperativoTram(a).paraguasMotivos
          ? `Paraguas · ${a.codLista}`
          : padreA
            ? `${padreA} ${nombreTramitePorCod.get(padreA) || ''}`
            : ''
      const paraguasLabelB =
        b.codCategoria === CC_CAT_TRAMITE && metaOperativoTram(b).paraguasMotivos
          ? `Paraguas · ${b.codLista}`
          : padreB
            ? `${padreB} ${nombreTramitePorCod.get(padreB) || ''}`
            : ''

      switch (sortCol) {
        case 'tipo': {
          const rank = { tramite: 0, motivo: 1, otro: 2 }
          const d = (rank[tipoA] - rank[tipoB]) * dir
          return d || cmpStr(a.lista, b.lista)
        }
        case 'codigo':
          return cmpStr(a.codLista, b.codLista) || cmpStr(a.codCategoria, b.codCategoria)
        case 'lista':
          return cmpStr(a.lista, b.lista)
        case 'paraguas':
          return cmpStr(paraguasLabelA, paraguasLabelB) || cmpStr(a.lista, b.lista)
        case 'categoria':
          return (
            cmpStr(a.categoria || a.codCategoria, b.categoria || b.codCategoria) ||
            cmpStr(a.codLista, b.codLista)
          )
        case 'extra':
          return cmpStr(String(a.valorExtra || ''), String(b.valorExtra || ''))
        case 'sede':
          return cmpStr(String(a.sedeId || ''), String(b.sedeId || ''))
        case 'estado': {
          const aa = a.activo === false ? 1 : 0
          const bb = b.activo === false ? 1 : 0
          return (aa - bb) * dir || cmpStr(a.lista, b.lista)
        }
        default:
          return cmpStr(a.lista, b.lista)
      }
    })
    return rows
  }, [
    sorted,
    filtroCategoria,
    filtroEstado,
    filtroTipo,
    filtroParaguas,
    filtroTexto,
    nombreTramitePorCod,
    sortCol,
    sortDir,
  ])

  function toggleSort(col: SortColLista) {
    if (sortCol === col) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortCol(col)
      setSortDir('asc')
    }
  }

  function thSort(col: SortColLista, label: string) {
    const activa = sortCol === col
    return (
      <th className="px-3 py-2 font-medium">
        <button
          type="button"
          className={`inline-flex items-center gap-1 uppercase tracking-wide hover:text-mtps-navy ${
            activa ? 'text-mtps-navy' : 'text-slate-500'
          }`}
          onClick={() => toggleSort(col)}
          title={`Ordenar por ${label}`}
        >
          {label}
          <span className="font-mono text-[10px]" aria-hidden>
            {activa ? (sortDir === 'asc' ? '▲' : '▼') : '◇'}
          </span>
        </button>
      </th>
    )
  }

  const categoriasExistentes = useMemo(() => {
    const map = new Map<string, string>()
    for (const l of listas) {
      if (!map.has(l.codCategoria)) map.set(l.codCategoria, l.categoria || l.codCategoria)
    }
    // Alfabético A→Z por nombre visible de categoría, luego código.
    return Array.from(map.entries()).sort(
      (a, b) =>
        a[1].localeCompare(b[1], 'es', { sensitivity: 'base' }) ||
        a[0].localeCompare(b[0], 'es', { sensitivity: 'base' })
    )
  }, [listas])

  const opcionesTram = useMemo(
    () =>
      listas
        .filter((l) => l.codCategoria === CC_CAT_TRAMITE && l.activo !== false)
        .sort(compararListaPorNombre),
    [listas]
  )

  function resetOperativo() {
    setOpParaguas(false)
    setOpCubreKb(false)
    setOpPatrones('')
    setOpServicioIdsKb('')
    setOpTramitePadre('')
    setOpServicioIdKb('')
  }

  function cargarOperativoDesdeRow(r: ListaMaestraDoc) {
    resetOperativo()
    const { meta, notaHumana } = parseOperativoDescripcion(r.descripcion)
    if (r.codCategoria === CC_CAT_TRAMITE) {
      const m = { ...metaOperativoTram(r), ...meta }
      setOpParaguas(m.paraguasMotivos === true)
      setOpCubreKb(m.cubreKb === true)
      setOpPatrones((m.patronesKb || []).join('\n'))
      setOpServicioIdsKb((m.servicioIdsKb || []).join(', '))
    }
    if (r.codCategoria === CC_CAT_MOTIVO) {
      setOpTramitePadre(tramitePadreDeMotivo(r) || meta.tramitePadre || '')
      setOpServicioIdKb(meta.servicioIdKb || '')
    }
    setDescripcion(notaHumana)
  }

  function descripcionOperativoFinal(catCode: string): string | undefined {
    if (catCode !== CC_CAT_TRAMITE && catCode !== CC_CAT_MOTIVO) {
      return descripcion.trim() || undefined
    }
    const meta: Operativo130Meta = {}
    if (catCode === CC_CAT_TRAMITE) {
      if (opParaguas) meta.paraguasMotivos = true
      if (opCubreKb) meta.cubreKb = true
      const patrones = opPatrones
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean)
      if (patrones.length) meta.patronesKb = patrones
      const ids = sanitizarServicioIdsKbParaguas(
        listas,
        codLista.trim().toUpperCase(),
        opServicioIdsKb
          .split(/[,\s]+/)
          .map((s) => s.trim())
          .filter(Boolean),
        nombresKbPublicado
      )
      if (ids.length) meta.servicioIdsKb = ids
    } else {
      if (opTramitePadre.trim()) meta.tramitePadre = opTramitePadre.trim().toUpperCase()
      if (opServicioIdKb.trim()) meta.servicioIdKb = opServicioIdKb.trim()
    }
    const serialized = serializeOperativoDescripcion(meta, descripcion.trim())
    return serialized || undefined
  }

  function nextCodMotivo(): string {
    let max = 0
    for (const l of listas) {
      if (l.codCategoria !== CC_CAT_MOTIVO) continue
      const m = l.codLista.match(/^MOT_(\d+)$/i)
      if (m) max = Math.max(max, parseInt(m[1], 10))
    }
    return `MOT_${String(max + 1).padStart(3, '0')}`
  }

  function startNuevoTramiteParaguas() {
    resetForm()
    setShowForm(true)
    setCodCategoria(CC_CAT_TRAMITE)
    setCategoria('LISTA TRAMITE')
    setValorExtra('VISITA')
    setOpParaguas(true)
    setOpCubreKb(true)
    setMsg(null)
  }

  function startNuevoMotivoDesdeFicha(input: {
    tramiteCod: string
    servicioId: string
    nombre: string
  }) {
    resetForm()
    setShowForm(true)
    setCodCategoria(CC_CAT_MOTIVO)
    setCategoria('MOTIVO CONSULTA')
    setCodLista(nextCodMotivo())
    setLista(input.nombre)
    setOpTramitePadre(input.tramiteCod.toUpperCase())
    setValorExtra(input.tramiteCod.toUpperCase())
    setOpServicioIdKb(input.servicioId)
    setMsg(null)
    requestAnimationFrame(() =>
      document.getElementById('lista-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    )
  }

  async function vincularMotivoAlParaguas(motivo: ListaMaestraDoc, tramiteCod: string) {
    const padre = tramiteCod.trim().toUpperCase()
    await run(async () => {
      const { meta, notaHumana } = parseOperativoDescripcion(motivo.descripcion)
      const nextMeta = { ...meta, tramitePadre: padre }
      if (!nextMeta.servicioIdKb?.trim()) {
        const fn = String(motivo.lista || '')
          .normalize('NFD')
          .replace(/\p{M}/gu, '')
          .toLowerCase()
          .trim()
        const hit = kbPublicado.find(
          (p) =>
            p.nombre
              .normalize('NFD')
              .replace(/\p{M}/gu, '')
              .toLowerCase()
              .trim() === fn
        )
        if (hit) nextMeta.servicioIdKb = hit.servicioId
      }
      await upsertListaMaestra(
        {
          ...motivo,
          valorExtra: padre,
          descripcion: serializeOperativoDescripcion(nextMeta, notaHumana),
        },
        currentEmail
      )
      setMsg(`Motivo ${motivo.codLista} vinculado a ${padre}`)
    })
  }

  async function desvincularMotivoDelParaguas(motivo: ListaMaestraDoc, tramiteCod: string) {
    const padre = tramiteCod.trim().toUpperCase()
    await run(async () => {
      const { meta, notaHumana } = parseOperativoDescripcion(motivo.descripcion)
      const nextMeta = { ...meta }
      delete nextMeta.tramitePadre
      const extraParts = String(motivo.valorExtra || '')
        .split(/[,\s]+/)
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean)
        .filter((c) => c !== padre)
      await upsertListaMaestra(
        {
          ...motivo,
          valorExtra: extraParts.join(', ') || undefined,
          descripcion: serializeOperativoDescripcion(nextMeta, notaHumana) || undefined,
        },
        currentEmail
      )
      setMsg(`Motivo ${motivo.codLista} desvinculado de ${padre}`)
    })
  }

  async function moverTramiteAMotivo(
    origen: ListaMaestraDoc,
    padreCod: string,
    servicioIdKb?: string
  ) {
    setBusy(true)
    setMsg(null)
    try {
      const r = await moverListTramAMotivoCc({
        origen,
        padreCod,
        listas,
        servicioIdKb,
        actorEmail: currentEmail,
      })
      setMsg(
        `LIST_TRAM ${origen.codLista} → LIST_MOTIV ${r.motivoCod} bajo ${r.padreCod} (trámite origen desactivado)`
      )
      onReload()
    } catch (err: unknown) {
      const text = err instanceof Error ? err.message : 'Error al mover a motivo'
      setMsg(text)
      throw err instanceof Error ? err : new Error(text)
    } finally {
      setBusy(false)
    }
  }

  function startNuevoMotivo(tramiteCod: string) {
    resetForm()
    setShowForm(true)
    setCodCategoria(CC_CAT_MOTIVO)
    setCategoria('MOTIVO CONSULTA')
    setCodLista(nextCodMotivo())
    setOpTramitePadre(tramiteCod.toUpperCase())
    setValorExtra(tramiteCod.toUpperCase())
    setMsg(null)
  }

  async function renombrarTramiteParaguas(row: ListaMaestraDoc, titulo: string) {
    await run(async () => {
      await upsertListaMaestra(
        {
          ...row,
          lista: titulo.trim(),
        },
        currentEmail
      )
      setMsg(`Título actualizado: ${titulo.trim()}`)
    })
  }

  function rowKey(r: ListaMaestraDoc) {
    return `${r.codCategoria}_${r.codLista}`
  }

  function resetForm() {
    setEditingKey(null)
    setCodCategoria('')
    setCategoria('')
    setCodLista('')
    setLista('')
    setDescripcion('')
    setValorExtra('')
    setDireccionVinculada('')
    setUnidadId('')
    setOrden('0')
    setSedeId('')
    resetOperativo()
    setShowForm(false)
  }

  function startCreate() {
    setEditingKey(null)
    setCodCategoria('')
    setCategoria('')
    setCodLista('')
    setLista('')
    setDescripcion('')
    setValorExtra('')
    setDireccionVinculada('')
    setUnidadId('')
    setOrden('0')
    setSedeId('')
    resetOperativo()
    setShowForm(true)
    setMsg(null)
    requestAnimationFrame(() =>
      document.getElementById('lista-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    )
  }

  function startEdit(r: ListaMaestraDoc) {
    setEditingKey(rowKey(r))
    setCodCategoria(r.codCategoria)
    setCategoria(r.categoria)
    setCodLista(r.codLista)
    setLista(r.lista)
    cargarOperativoDesdeRow(r)
    setValorExtra(r.valorExtra || '')
    setDireccionVinculada(r.direccionVinculada || '')
    setUnidadId(r.unidadId || '')
    setOrden(String(r.orden ?? 0))
    setSedeId(r.sedeId || '')
    setShowForm(true)
    setMsg(null)
    requestAnimationFrame(() =>
      document.getElementById('lista-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    )
  }

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setMsg(null)
    try {
      await action()
      onReload()
    } catch (err: unknown) {
      setMsg(err instanceof Error ? err.message : 'Error al guardar')
    } finally {
      setBusy(false)
    }
  }

  async function save() {
    const catCode = codCategoria.trim().toUpperCase()
    const listCode = codLista.trim().toUpperCase()
    if (!catCode || !listCode || !lista.trim()) {
      setMsg('Completa categoría, código y nombre de lista')
      return
    }
    await run(async () => {
      const existing = listas.find((x) => rowKey(x) === `${catCode}_${listCode}`)
      const valorExtraFinal =
        catCode === CC_CAT_MOTIVO && opTramitePadre.trim() && !valorExtra.trim()
          ? opTramitePadre.trim().toUpperCase()
          : valorExtra.trim() || undefined
      await upsertListaMaestra(
        {
          codCategoria: catCode,
          categoria: categoria.trim() || catCode,
          codLista: listCode,
          lista: lista.trim(),
          descripcion: descripcionOperativoFinal(catCode),
          valorExtra: valorExtraFinal,
          direccionVinculada: direccionVinculada.trim() || undefined,
          unidadId: unidadId.trim() || undefined,
          orden: Number(orden) || 0,
          activo: existing ? existing.activo !== false : true,
          sedeId: sedeId || undefined,
        },
        currentEmail
      )
      resetForm()
      setMsg('Lista guardada')
    })
  }

  async function toggleActivo(r: ListaMaestraDoc) {
    await run(async () => {
      await upsertListaMaestra({ ...r, activo: !r.activo }, currentEmail)
    })
  }

  async function remove(r: ListaMaestraDoc) {
    const ok = await confirm(`¿Eliminar «${r.lista}» (${r.codCategoria}/${r.codLista})?\nSe borrará de Firestore.`, {
      title: 'Eliminar registro',
      confirmLabel: 'Eliminar',
      danger: true,
    })
    if (!ok) return
    await run(async () => {
      await deleteListaMaestra(r.codCategoria, r.codLista, currentEmail)
      if (editingKey === rowKey(r)) resetForm()
    })
  }

  const faltanListasCc = useMemo(() => {
    const presentes = new Set(listas.map((l) => l.codCategoria))
    return CC_LISTAS_CATEGORIAS.some((c) => !presentes.has(c))
  }, [listas])

  const faltanGeografia = useMemo(() => {
    const presentes = new Set(listas.map((l) => l.codCategoria))
    return GEO_LISTAS_CATEGORIAS.some((c) => !presentes.has(c))
  }, [listas])

  const faltanPaises = useMemo(() => {
    return !listas.some((l) => l.codCategoria === CC_CAT_PAIS)
  }, [listas])

  const faltanMotivos = useMemo(() => {
    return !listas.some((l) => l.codCategoria === CC_CAT_MOTIVO)
  }, [listas])

  const faltanQuejas = useMemo(() => {
    const presentes = new Set(listas.map((l) => l.codCategoria))
    return CC_LISTAS_QUEJAS_CATEGORIAS.some((c) => !presentes.has(c))
  }, [listas])

  const faltanTramites = useMemo(() => {
    return !listas.some((l) => l.codCategoria === 'LIST_TRAM')
  }, [listas])

  const faltanCentrosRecre = useMemo(() => {
    return !listas.some((l) => l.codCategoria === 'CENTRORECRE')
  }, [listas])

  async function cargarListasCc() {
    const ok = await confirm(
      '¿Cargar / actualizar las listas de inspección Call Center?\n\n' +
        'Categorías: PERSONERIA, LUGARDENUNCIA, SECTORECONOMICO, CLASIFICACIONEMP, CENTRORECRE.\n' +
        'No borra otras listas. No requiere Google Cloud ni npm seed.',
      { title: 'Listas Call Center' }
    )
    if (!ok) return
    await run(async () => {
      const { escritas } = await cargarListasCallCenterInspeccion(currentEmail)
      setMsg(`Listas Call Center listas (${escritas} ítems). Ya aparecen en filtros y en la captura CC.`)
    })
  }

  async function cargarMotivos() {
    const ok = await confirm(
      '¿Cargar / actualizar LIST_MOTIV?\n\n' +
        'Motivos de consulta del Form 130 (no son servicios STT).\n' +
        'Se vinculan a Dirección para recortar la lista según el trámite,\n' +
        'salvo denuncia, inspección u orientación laboral (muestran todos).\n' +
        'No borra otras listas.',
      { title: 'Motivos de consulta' }
    )
    if (!ok) return
    await run(async () => {
      const { escritas } = await cargarListasMotivosCc(currentEmail)
      setMsg(`Motivos de consulta listos (${escritas} ítems en LIST_MOTIV).`)
    })
  }

  async function cargarTramites() {
    const ok = await confirm(
      '¿Cargar / actualizar LIST_TRAM (trámites puente del Call Center)?\n\n' +
        'Incluye REN_VOL ("Renuncia Voluntaria"), RNCAM, ORG_SOCIALES y demás trámites.\n' +
        'Merge: no borra otras listas. No requiere Google Cloud ni npm seed.',
      { title: 'Trámites LIST_TRAM' }
    )
    if (!ok) return
    await run(async () => {
      const { escritas } = await cargarListasTramCc(currentEmail)
      setMsg(`Trámites LIST_TRAM listos (${escritas} ítems).`)
    })
  }

  async function cargarQuejas() {
    const ok = await confirm(
      '¿Cargar / actualizar listas del buzón de quejas?\n\n' +
        `Categorías: ${CC_CAT_SEDE} (14 sedes MTPS), ${CC_CAT_DIRECCION_DENUNCIADA} (direcciones) y ${CC_CAT_MOTIVO_QUEJA} (motivos de queja).\n` +
        'No borra otras listas.',
      { title: 'Buzón de quejas' }
    )
    if (!ok) return
    await run(async () => {
      const { escritas } = await cargarListasQuejasCc(currentEmail)
      setMsg(`Listas de quejas listas (${escritas} ítems en SEDE + DIRECCION_DENUNCIADA + MOTIVO_QUEJA).`)
    })
  }

  async function cargarPaises() {
    const ok = await confirm(
      '¿Cargar / actualizar LIST_PAIS?\n\n' +
        'codLista = ISO (country_code NumLookup), lista = nombre en español.\n' +
        'Sirve para mostrar el país en la captura CC. No borra otras listas.',
      { title: 'Países ISO' }
    )
    if (!ok) return
    await run(async () => {
      const { escritas } = await cargarListasPaisesIso(currentEmail)
      setMsg(`Países ISO listos (${escritas} ítems en LIST_PAIS).`)
    })
  }

  async function cargarGeo() {
    const ok = await confirm(
      '¿Cargar / actualizar geografía SV?\n\n' +
        'Categorías: DEPARTAMENTO (14), MUNICIPIO (44), DISTRITO (262).\n' +
        'Incluye latitud/longitud (aprox.) en Extra y en colección geografia.\n' +
        'Puede tardar ~30–60 s. No borra otras listas.',
      { title: 'Geografía SV' }
    )
    if (!ok) return
    await run(async () => {
      const { listas: nListas, geografia: nGeo } = await cargarGeografiaSv(currentEmail)
      setMsg(
        `Geografía cargada: ${nListas} ítems en Listas (DEPARTAMENTO/MUNICIPIO/DISTRITO) + ${nGeo} docs geografia. Filtre por categoría para verlos.`
      )
      setFiltroCategoria('DISTRITO')
    })
  }

  if (loading && listas.length === 0) {
    return <p className="text-sm text-slate-500">Cargando listas…</p>
  }
  if (error) {
    return (
      <div className="rounded border border-red-200 bg-red-50 p-4 text-sm text-red-800">
        <p>{error}</p>
        <button type="button" className="mt-2 underline" onClick={onReload}>
          Reintentar
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="siac-section-title">Listas maestras</h2>
          <p className="text-sm font-medium text-slate-600">
            {filtradas.length}
            {filtradas.length !== listas.length ? ` de ${listas.length}` : ''} ítems · v
            {meta?.version ?? '—'}
            {meta?.publishedAt ? ` · ${meta.publishedAt}` : ''}
          </p>
        </div>
      </div>

      <nav className="flex flex-wrap gap-1 border-b border-mtps-line pb-2">
        {(
          [
            ['catalogo', 'Catálogo general'],
            ['matriz', 'Matriz Call Center 130'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            className={`rounded px-3 py-1.5 text-xs font-semibold ${
              vistaListas === id
                ? 'bg-mtps-navy text-white'
                : 'bg-white text-mtps-navy ring-1 ring-mtps-line hover:bg-mtps-mist/40'
            }`}
            onClick={() => setVistaListas(id)}
          >
            {label}
          </button>
        ))}
      </nav>

      {vistaListas === 'matriz' ? (
        <MatrizOperativaCcPanel
          listas={listas}
          canWrite={canWrite}
          busy={busy}
          actorEmail={currentEmail}
          onReloadListas={onReload}
          onToggleActivo={(r) => void toggleActivo(r)}
          onVincularMotivo={(m, c) => void vincularMotivoAlParaguas(m, c)}
          onDesvincularMotivo={(m, c) => void desvincularMotivoDelParaguas(m, c)}
          onMoverTramiteAMotivo={(origen, padreCod, servicioIdKb) =>
            moverTramiteAMotivo(origen, padreCod, servicioIdKb)
          }
          onEditLista={(r) => {
            setVistaListas('catalogo')
            startEdit(r)
          }}
        />
      ) : null}

      {vistaListas === 'catalogo' ? (
        <>
      <div className="flex flex-wrap items-end gap-2">
          <label className="min-w-[14rem] flex-1 text-sm sm:max-w-md">
            <span className="siac-field-label">Buscar ítem</span>
            <input id="listaspanel-filtrotexto" name="listaspanel-filtrotexto"
              type="search"
              className="mt-0.5 block w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-sm"
              placeholder="Nombre, código, categoría, extra…"
              value={filtroTexto}
              onChange={(e) => setFiltroTexto(e.target.value)}
              autoComplete="off"
            />
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Categoría</span>
            <select id="listaspanel-filtrocategoria" name="listaspanel-filtrocategoria"
              className="mt-0.5 block min-w-[10rem] rounded border border-slate-300 bg-white px-2 py-1.5 text-sm"
              value={filtroCategoria}
              onChange={(e) => setFiltroCategoria(e.target.value)}
            >
              <option value="">Todas</option>
              {categoriasExistentes.map(([cod, nombre]) => (
                <option key={cod} value={cod}>
                  {nombre} ({cod})
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Tipo</span>
            <select id="listaspanel-filtrotipo" name="listaspanel-filtrotipo"
              className="mt-0.5 block min-w-[8rem] rounded border border-slate-300 bg-white px-2 py-1.5 text-sm"
              value={filtroTipo}
              onChange={(e) =>
                setFiltroTipo(e.target.value as 'todos' | 'tramite' | 'motivo' | 'otro')
              }
            >
              <option value="todos">Todos</option>
              <option value="tramite">Trámite</option>
              <option value="motivo">Motivo</option>
              <option value="otro">Otras listas</option>
            </select>
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Estado</span>
            <select id="listaspanel-filtroestado" name="listaspanel-filtroestado"
              className="mt-0.5 block min-w-[8rem] rounded border border-slate-300 bg-white px-2 py-1.5 text-sm"
              value={filtroEstado}
              onChange={(e) =>
                setFiltroEstado(e.target.value as 'todos' | 'activos' | 'inactivos')
              }
            >
              <option value="todos">Todos</option>
              <option value="activos">Activos</option>
              <option value="inactivos">Inactivos</option>
            </select>
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Vínculo paraguas</span>
            <select id="listaspanel-filtroparaguas" name="listaspanel-filtroparaguas"
              className="mt-0.5 block min-w-[14rem] max-w-[18rem] rounded border border-slate-300 bg-white px-2 py-1.5 text-sm"
              value={filtroParaguas}
              onChange={(e) => setFiltroParaguas(e.target.value)}
            >
              <option value="">Todos</option>
              <option value="es_paraguas">Es trámite paraguas</option>
              <option value="hijo">Motivo vinculado (cualquier padre)</option>
              <option value="sin">Sin vínculo paraguas</option>
              {opcionesFiltroParaguas.length ? (
                <optgroup label="Por trámite paraguas">
                  {opcionesFiltroParaguas.map((t) => (
                    <option key={t.codLista} value={`padre:${t.codLista}`}>
                      {t.codLista} — {t.lista}
                    </option>
                  ))}
                </optgroup>
              ) : null}
            </select>
          </label>
          {hayFiltrosColumna ? (
            <button
              type="button"
              onClick={limpiarFiltrosCatalogo}
              className="pb-1.5 text-sm font-semibold text-slate-600 hover:underline"
            >
              Limpiar filtros
            </button>
          ) : null}
          <button
            type="button"
            onClick={onReload}
            className="pb-1.5 text-sm font-semibold text-mtps-navy hover:underline"
          >
          Actualizar
        </button>
          {canWrite ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void cargarListasCc()}
              className={`rounded px-3 py-1.5 text-sm font-semibold disabled:opacity-50 ${
                faltanListasCc
                  ? 'bg-mtps-navy text-white hover:bg-mtps-navy-mid'
                  : 'border border-mtps-line bg-white text-mtps-navy hover:bg-mtps-mist/40'
              }`}
              title="Escribe en Firestore con su sesión. No usa Google Cloud CLI."
            >
              {faltanListasCc ? 'Cargar listas Call Center' : 'Actualizar listas Call Center'}
            </button>
          ) : null}
          {canWrite ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void cargarGeo()}
              className={`rounded px-3 py-1.5 text-sm font-semibold disabled:opacity-50 ${
                faltanGeografia
                  ? 'bg-mtps-navy text-white hover:bg-mtps-navy-mid'
                  : 'border border-mtps-line bg-white text-mtps-navy hover:bg-mtps-mist/40'
              }`}
              title="DEPARTAMENTO, MUNICIPIO, DISTRITO + lat/lng"
            >
              {faltanGeografia ? 'Cargar geografía SV' : 'Actualizar geografía SV'}
            </button>
          ) : null}
          {canWrite ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void cargarPaises()}
              className={`rounded px-3 py-1.5 text-sm font-semibold disabled:opacity-50 ${
                faltanPaises
                  ? 'bg-mtps-navy text-white hover:bg-mtps-navy-mid'
                  : 'border border-mtps-line bg-white text-mtps-navy hover:bg-mtps-mist/40'
              }`}
              title="LIST_PAIS: ISO country_code → nombre en español (NumLookup)"
            >
              {faltanPaises ? 'Cargar países ISO' : 'Actualizar países ISO'}
            </button>
          ) : null}
          {canWrite ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void cargarMotivos()}
              className={`rounded px-3 py-1.5 text-sm font-semibold disabled:opacity-50 ${
                faltanMotivos
                  ? 'bg-mtps-navy text-white hover:bg-mtps-navy-mid'
                  : 'border border-mtps-line bg-white text-mtps-navy hover:bg-mtps-mist/40'
              }`}
              title="LIST_MOTIV: motivos de consulta 130 (no son servicios STT)"
            >
              {faltanMotivos ? 'Cargar motivos 130' : 'Actualizar motivos 130'}
            </button>
          ) : null}
          {canWrite ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void cargarTramites()}
              className={`rounded px-3 py-1.5 text-sm font-semibold disabled:opacity-50 ${
                faltanTramites
                  ? 'bg-mtps-navy text-white hover:bg-mtps-navy-mid'
                  : 'border border-mtps-line bg-white text-mtps-navy hover:bg-mtps-mist/40'
              }`}
              title="LIST_TRAM: trámites puente del Call Center (REN_VOL, RNCAM, ORG_SOCIALES, etc.)"
            >
              {faltanTramites ? 'Cargar trámites LIST_TRAM' : 'Actualizar trámites LIST_TRAM'}
            </button>
          ) : null}
          {canWrite ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void cargarQuejas()}
              className={`rounded px-3 py-1.5 text-sm font-semibold disabled:opacity-50 ${
                faltanQuejas
                  ? 'bg-mtps-navy text-white hover:bg-mtps-navy-mid'
                  : 'border border-mtps-line bg-white text-mtps-navy hover:bg-mtps-mist/40'
              }`}
              title="SEDE + DIRECCION_DENUNCIADA: buzón de quejas Call Center"
            >
              {faltanQuejas ? 'Cargar listas quejas' : 'Actualizar listas quejas'}
            </button>
          ) : null}
      </div>

      {faltanListasCc && canWrite ? (
        <p className="rounded border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
          Faltan categorías de inspección CC en Firestore. Use el botón{' '}
          <strong>Cargar listas Call Center</strong> (sesión Mant.) — no hace falta{' '}
          <code>npm run seed</code> ni Google Cloud.
        </p>
      ) : null}

      {faltanGeografia && canWrite ? (
        <p className="rounded border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
          Faltan <strong>DEPARTAMENTO</strong>, <strong>MUNICIPIO</strong> o{' '}
          <strong>DISTRITO</strong>. Use <strong>Cargar geografía SV</strong> — incluye
          geoposición (lat/lng) en la columna Extra.
        </p>
      ) : null}

      {faltanPaises && canWrite ? (
        <p className="rounded border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
          Falta <strong>LIST_PAIS</strong> (códigos ISO → nombre en español). Use{' '}
          <strong>Cargar países ISO</strong> para homologar NumLookup <code>country_code</code>.
        </p>
      ) : null}

      {faltanMotivos && canWrite ? (
        <p className="rounded border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
          Falta <strong>LIST_MOTIV</strong> (motivos de consulta 130). Use{' '}
          <strong>Cargar motivos 130</strong>. Hasta entonces la captura usa la semilla local.
        </p>
      ) : null}

      {faltanCentrosRecre && canWrite ? (
        <p className="rounded border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
          Falta <strong>CENTRORECRE</strong> (centros de recreación del tipo servicio 130). Use{' '}
          <strong>Cargar listas Call Center</strong> o filtre por categoría{' '}
          <code className="font-mono">CENTRORECRE</code> para agregar/editar centros.
        </p>
      ) : null}

      {faltanTramites && canWrite ? (
        <p className="rounded border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
          Falta <strong>LIST_TRAM</strong> (trámites puente del Call Center: REN_VOL, RNCAM,
          ORG_SOCIALES, etc.). Use <strong>Cargar trámites LIST_TRAM</strong>. Sin esto, el
          selector del Call Center solo muestra fichas del catálogo de Conocimiento.
        </p>
      ) : null}

      {faltanQuejas && canWrite ? (
        <p className="rounded border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
          Faltan <strong>SEDE</strong> o <strong>DIRECCION_DENUNCIADA</strong> para el buzón de
          quejas. Use <strong>Cargar listas quejas</strong>. Hasta entonces la captura usa la
          semilla local (14 sedes + direcciones LIST_DIREC).
        </p>
      ) : null}

      {msg ? (
        <p className="rounded border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700">{msg}</p>
      ) : null}

      <CatalogoOperativo130Panel
        listas={listas}
        canWrite={canWrite}
        onEditTramite={startEdit}
        onEditMotivo={startEdit}
        onNuevoMotivo={startNuevoMotivo}
        onNuevoTramiteParaguas={startNuevoTramiteParaguas}
        onRenombrarTramite={canWrite ? renombrarTramiteParaguas : undefined}
      />

      {canWrite && showForm ? (
        <form
          id="lista-form"
          className="siac-form-panel text-sm"
          onSubmit={(e) => {
            e.preventDefault()
            void save()
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-bold text-mtps-navy">
              {editingKey ? 'Editar ítem de lista' : 'Nuevo ítem de lista'}
            </p>
            {editingKey ? (
              <button type="button" className="text-xs text-slate-600 underline" onClick={resetForm}>
                Cancelar edición
              </button>
            ) : null}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="text-sm">
              <span className="siac-field-label">Cód. categoría</span>
              <input id="listaspanel-codcategoria" name="listaspanel-codcategoria"
                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 font-mono uppercase"
                list="lista-categorias"
                placeholder="TIPOS_DOC"
                value={codCategoria}
                onChange={(e) => {
                  const v = e.target.value.toUpperCase()
                  setCodCategoria(v)
                  const known = categoriasExistentes.find(([c]) => c === v)
                  if (known) setCategoria(known[1])
                }}
                disabled={busy || !!editingKey}
                required
              />
              <datalist id="lista-categorias">
                {categoriasExistentes.map(([c, n]) => (
                  <option key={c} value={c}>
                    {n}
                  </option>
                ))}
              </datalist>
            </label>
            <label className="text-sm">
              <span className="siac-field-label">Nombre categoría</span>
              <input id="listaspanel-categoria" name="listaspanel-categoria"
                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                placeholder="Tipos de documento"
                value={categoria}
                onChange={(e) => setCategoria(e.target.value)}
                disabled={busy}
              />
            </label>
            <label className="text-sm">
              <span className="siac-field-label">Cód. lista</span>
              <input id="listaspanel-codlista" name="listaspanel-codlista"
                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 font-mono uppercase"
                placeholder={codCategoria === CC_CAT_TRAMITE ? 'REN_VOL' : 'MOT_001'}
                value={codLista}
                onChange={(e) => setCodLista(e.target.value.toUpperCase())}
                disabled={busy || !!editingKey}
                required
              />
            </label>
            <label className="text-sm">
              <span className="siac-field-label">
                {codCategoria === CC_CAT_TRAMITE
                  ? 'Nombre trámite (visible al agente 130)'
                  : codCategoria === CC_CAT_MOTIVO
                    ? 'Nombre motivo de consulta (visible al agente 130)'
                    : 'Nombre lista'}
              </span>
              <input id="listaspanel-lista" name="listaspanel-lista"
                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                placeholder={
                  codCategoria === CC_CAT_TRAMITE
                    ? 'Renuncia Voluntaria'
                    : codCategoria === CC_CAT_MOTIVO
                      ? 'Renuncia voluntaria — D.L. 592 (sector privado)'
                      : 'Nombre visible'
                }
                value={lista}
                onChange={(e) => setLista(e.target.value)}
                disabled={busy}
                required
              />
            </label>
            <label className="text-sm sm:col-span-2">
              <span className="siac-field-label">Notas (texto libre)</span>
              <input id="listaspanel-descripcion" name="listaspanel-descripcion"
                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                placeholder="Opcional — visible solo en mantenimiento"
                value={descripcion}
                onChange={(e) => setDescripcion(e.target.value)}
                disabled={busy}
              />
            </label>
            <label className="text-sm">
              <span className="siac-field-label">Valor extra</span>
              <input id="listaspanel-valorextra" name="listaspanel-valorextra"
                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                placeholder="VISITA | AUDIENCIA | CORRESPONDENCIA"
                value={valorExtra}
                onChange={(e) => setValorExtra(e.target.value)}
                disabled={busy}
              />
            </label>
            <label className="text-sm">
              <span className="siac-field-label">Dirección que atiende el trámite</span>
              <select id="listaspanel-direccionvinculada" name="listaspanel-direccionvinculada"
                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                value={direccionVinculada}
                onChange={(e) => setDireccionVinculada(e.target.value)}
                disabled={busy}
              >
                <option value="">El agente la elige al registrar</option>
                {opcionesDireccion.map((d) => (
                  <option key={d.codLista} value={d.codLista}>
                    {d.lista}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              <span className="siac-field-label">Unidad organizativa (solo LIST_DIREC)</span>
              <select id="listaspanel-unidadid" name="listaspanel-unidadid"
                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                value={unidadId}
                onChange={(e) => setUnidadId(e.target.value)}
                disabled={busy}
              >
                <option value="">Sin vincular</option>
                {direccionesOrg.map((u) => (
                  <option key={u.unidadId} value={u.unidadId}>
                    {u.nombre}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              <span className="siac-field-label">Orden</span>
              <input id="listaspanel-orden" name="listaspanel-orden"
                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                type="number"
                value={orden}
                onChange={(e) => setOrden(e.target.value)}
                disabled={busy}
              />
            </label>
            <label className="text-sm sm:col-span-2 lg:col-span-2">
              <span className="siac-field-label">Sede (opcional)</span>
              <select id="listaspanel-sedeid" name="listaspanel-sedeid"
                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                value={sedeId}
                onChange={(e) => setSedeId(e.target.value)}
                disabled={busy}
              >
                <option value="">Nacional (todas)</option>
                {sedes.map((s) => (
                  <option key={s.sedeId} value={s.sedeId}>
                    {s.nombre}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {codCategoria === CC_CAT_TRAMITE ? (
            <div className="mt-3 space-y-3 rounded border border-mtps-line/60 bg-mtps-mist/20 p-3">
              <div>
                <p className="text-xs font-semibold text-mtps-navy">Paso 1 · Trámite paraguas (LIST_TRAM)</p>
                <p className="mt-1 text-[11px] leading-snug text-slate-600">
                  Nombre arriba = título en el selector 130. Paso 1 asocia fichas KB al paraguas
                  (normativa/modal CC). Paso 2 crea o vincula LIST_MOTIV — lo que ve el agente como
                  motivo de consulta.
                </p>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input id="listaspanel-opparaguas" name="listaspanel-opparaguas"
                  type="checkbox"
                  checked={opParaguas}
                  onChange={(e) => setOpParaguas(e.target.checked)}
                  disabled={busy}
                />
                Trámite paraguas — al elegirlo, el agente ve solo motivos vinculados a este código
              </label>

              {opParaguas ? (
                <>
                  <label className="block text-sm">
                    <span className="siac-field-label">
                      Fichas Conocimiento vinculadas (selector — no escribir servicioId)
                    </span>
                    <div className="mt-1">
                      <SelectorFichasKb130
                        multiple
                        tramiteCod={codLista.trim().toUpperCase()}
                        value={opServicioIdsKbArr}
                        disabled={busy}
                        excluirServicioIds={motivosExcluidosParaguas.servicioIds}
                        excluirNombres={motivosExcluidosParaguas.nombres}
                        onChange={(ids) => setOpServicioIdsKb(ids.join(', '))}
                      />
                    </div>
                  </label>

                  {codLista.trim() ? (
                    <MotivosParaguasPanel
                      listas={listas}
                      tramiteCod={codLista.trim().toUpperCase()}
                      tramiteNombre={lista}
                      direccionVinculada={direccionVinculada}
                      disabled={busy}
                      onEditMotivo={startEdit}
                      onNuevoMotivo={startNuevoMotivo}
                      onVincularMotivo={(m, c) => void vincularMotivoAlParaguas(m, c)}
                      onDesvincularMotivo={(m, c) => void desvincularMotivoDelParaguas(m, c)}
                      onCrearMotivoDesdeFicha={startNuevoMotivoDesdeFicha}
                      onVerListMotiv={() => setFiltroCategoria(CC_CAT_MOTIVO)}
                      onVerCentrosRecre={() => setFiltroCategoria('CENTRORECRE')}
                      fichasSeleccionadas={fichasSeleccionadasParaguas}
                    />
                  ) : null}

                  <details className="rounded border border-slate-200 bg-white/70 px-2 py-1.5 text-[11px] text-slate-600">
                    <summary className="cursor-pointer font-medium text-slate-700">
                      Opcional · ocultar duplicados en selector de trámites (no cuenta hijos)
                    </summary>
                    <div className="mt-2 space-y-2">
                      <label className="flex items-center gap-2 text-sm">
                        <input id="listaspanel-opcubrekb" name="listaspanel-opcubrekb"
                          type="checkbox"
                          checked={opCubreKb}
                          onChange={(e) => setOpCubreKb(e.target.checked)}
                          disabled={busy}
                        />
                        Ocultar fichas KB duplicadas en el selector de trámites (Campo Trámite)
                      </label>
                      <p className="text-[10px] leading-snug text-slate-500">
                        No vincula motivos: los hijos del paraguas son solo LIST_MOTIV (paso 2) o
                        fichas con «Motivo de consulta 130» en Conocimiento. El regex evita que la
                        misma ficha aparezca también como trámite suelto.
                      </p>
                      <label className="block text-sm">
                        <span className="siac-field-label">
                          Patrones regex (solo si no usa servicioId arriba)
                        </span>
                        <textarea id="listaspanel-oppatrones" name="listaspanel-oppatrones"
                          className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1.5 font-mono text-xs"
                          rows={2}
                          placeholder="denuncia anonima|solicitud de inspeccion especial"
                          value={opPatrones}
                          onChange={(e) => setOpPatrones(e.target.value)}
                          disabled={busy}
                        />
                      </label>
                    </div>
                  </details>
                </>
              ) : null}
            </div>
          ) : null}

          {codCategoria === CC_CAT_MOTIVO ? (
            <div className="mt-3 space-y-2 rounded border border-mtps-line/60 bg-mtps-mist/20 p-3">
              <div>
                <p className="text-xs font-semibold text-mtps-navy">Paso 2 · Motivo bajo trámite paraguas</p>
                <p className="mt-1 text-[11px] leading-snug text-slate-600">
                  Cada motivo es una opción en el formulario 130 cuando el agente ya eligió el trámite
                  padre. La normativa (paso 3) va en la ficha de Conocimiento vinculada, no aquí.
                </p>
              </div>
              <label className="block text-sm">
                <span className="siac-field-label">Trámite padre (paraguas LIST_TRAM)</span>
                <select id="listaspanel-optramitepadre" name="listaspanel-optramitepadre"
                  className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                  value={opTramitePadre}
                  onChange={(e) => {
                    setOpTramitePadre(e.target.value)
                    if (!valorExtra.trim()) setValorExtra(e.target.value)
                  }}
                  disabled={busy}
                >
                  <option value="">— Sin trámite padre (lista amplia por Dirección) —</option>
                  {opcionesTram.map((t) => (
                    <option key={t.codLista} value={t.codLista}>
                      {t.codLista} — {t.lista}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-sm">
                <span className="siac-field-label">
                  Ficha Conocimiento (selector) — indicaciones y normativa en modal CC
                </span>
                <div className="mt-1">
                  <SelectorFichasKb130
                    tramiteCod={opTramitePadre.trim().toUpperCase()}
                    value={opServicioIdKb}
                    disabled={busy}
                    onChange={(id) => {
                      setOpServicioIdKb(id)
                      if (id && !lista.trim()) {
                        const hit = kbPublicado.find((p) => p.servicioId === id)
                        if (hit?.nombre) setLista(hit.nombre)
                      }
                    }}
                  />
                </div>
                <p className="mt-1 text-[10px] text-slate-500">
                  Paso 3: en esa ficha, Base legal con corpus + artículo (Conocimiento).
                </p>
              </label>
            </div>
          ) : null}

          <button
            type="submit"
            className="mt-3 rounded bg-mtps-navy px-3 py-1.5 font-semibold text-white hover:bg-mtps-navy-mid disabled:opacity-50"
            disabled={busy}
          >
            {editingKey ? 'Guardar cambios' : 'Guardar ítem'}
          </button>
        </form>
      ) : null}

      <div className="overflow-x-auto rounded border border-slate-200 bg-white">
        <table className="min-w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs">
            <tr>
              {thSort('tipo', 'Tipo')}
              {thSort('codigo', 'Código')}
              {thSort('lista', 'Nombre')}
              {thSort('paraguas', 'Vínculo paraguas')}
              {thSort('categoria', 'Categoría')}
              {thSort('estado', 'Estado')}
              {canWrite ? (
                <th className="px-3 py-2 font-medium uppercase tracking-wide text-slate-500">
                  Acciones
                </th>
              ) : null}
            </tr>
          </thead>
          <tbody>
            {filtradas.map((row) => {
              const tipo = tipoItemLista(row.codCategoria)
              const activo = row.activo !== false
              const esParaguas =
                tipo === 'tramite' && metaOperativoTram(row).paraguasMotivos === true
              const padreCod = tipo === 'motivo' ? tramitePadreDeMotivo(row) : ''
              const padreNom = padreCod ? nombreTramitePorCod.get(padreCod) || '' : ''
              const geo = parseGeoValorExtra(row.codCategoria, row.valorExtra)

              return (
                <tr
                  key={rowKey(row)}
                  className={`border-t border-slate-100 ${
                    activo ? 'bg-white' : 'bg-slate-50/80 text-slate-500'
                  }`}
                >
                  <td className="px-3 py-2 align-top">
                    <span
                      className={`inline-flex rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                        tipo === 'tramite'
                          ? 'bg-sky-100 text-sky-900'
                          : tipo === 'motivo'
                            ? 'bg-amber-100 text-amber-950'
                            : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {etiquetaTipoItem(tipo)}
                    </span>
                    {esParaguas ? (
                      <span className="ml-1 inline-flex rounded bg-mtps-navy/10 px-1.5 py-0.5 text-[10px] font-semibold text-mtps-navy">
                        Paraguas
                      </span>
                    ) : null}
                </td>
                  <td className="px-3 py-2 align-top font-mono text-xs">{row.codLista}</td>
                  <td className="px-3 py-2 align-top">
                    <div className={`font-medium ${activo ? 'text-mtps-ink' : 'text-slate-500'}`}>
                      {row.codCategoria === 'LIST_DIREC'
                        ? tituloNombreUnidad(row.lista)
                        : row.lista}
                    </div>
                    {geo ? (
                      <div className="mt-0.5 font-mono text-[10px] text-slate-500">
                        {geo.lat}, {geo.lng}
                      </div>
                    ) : row.direccionVinculada ? (
                      <div className="mt-0.5 text-[10px] text-slate-500">
                        Dir. {row.direccionVinculada}
                      </div>
                  ) : null}
                </td>
                  <td className="px-3 py-2 align-top text-xs">
                    {esParaguas ? (
                      <div>
                        <div className="font-semibold text-mtps-navy">Es trámite paraguas</div>
                        <div className="font-mono text-[10px] text-slate-500">{row.codLista}</div>
                      </div>
                    ) : padreCod ? (
                      <div>
                        <div className="font-medium text-slate-800">
                          {padreNom || 'Trámite padre'}
                        </div>
                        <div className="font-mono text-[10px] text-mtps-navy">{padreCod}</div>
                      </div>
                    ) : tipo === 'motivo' ? (
                      <span className="text-slate-400">Sin paraguas</span>
                    ) : tipo === 'tramite' ? (
                      <span className="text-slate-400">Trámite simple</span>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                </td>
                  <td className="px-3 py-2 align-top">
                    <div className="text-xs font-medium text-slate-700">
                      {row.categoria || row.codCategoria}
                    </div>
                    <div className="font-mono text-[10px] text-slate-400">{row.codCategoria}</div>
                  </td>
                  <td className="px-3 py-2 align-top">
                    <span
                      className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        activo
                          ? 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200'
                          : 'bg-slate-100 text-slate-500 ring-1 ring-slate-200'
                      }`}
                    >
                      {activo ? 'Activo' : 'Inactivo'}
                    </span>
                </td>
                {canWrite ? (
                    <td className="space-x-2 whitespace-nowrap px-3 py-2 align-top">
                    <button
                      type="button"
                      className="text-xs text-mtps-navy hover:underline disabled:opacity-50"
                      disabled={busy}
                      onClick={() => startEdit(row)}
                    >
                      Editar
                    </button>
                    <button
                      type="button"
                      className="text-xs text-slate-600 hover:underline disabled:opacity-50"
                      disabled={busy}
                      onClick={() => void toggleActivo(row)}
                    >
                        {activo ? 'Desactivar' : 'Activar'}
                    </button>
                    <button
                      type="button"
                      className="text-xs text-red-700 hover:underline disabled:opacity-50"
                      disabled={busy}
                      onClick={() => void remove(row)}
                    >
                      Eliminar
                    </button>
                  </td>
                ) : null}
              </tr>
              )
            })}
            {filtradas.length === 0 ? (
              <tr>
                <td colSpan={canWrite ? 7 : 6} className="px-3 py-3 text-slate-500">
                  {listas.length === 0
                    ? 'Sin listas. Crea el primer ítem arriba.'
                    : filtroTexto.trim()
                      ? `Ningún ítem coincide con «${filtroTexto.trim()}».`
                      : 'Ningún ítem coincide con los filtros.'}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <div className="space-y-1 text-xs text-slate-500">
        <p>
          <strong>Cómo actualizar listas (operación diaria):</strong> Sheet{' '}
          <code>SIAC_LISTAS_MAESTRAS</code> → menú GAS <strong>SIAC → Cargar listas Call Center
          (inspección) → Firestore</strong> (escribe Sheet + publica), o{' '}
          <strong>Publicar listas → Firestore</strong> si ya editó filas a mano. También este panel
          (botón + Lista / Cargar listas Call Center).
        </p>
        <p>
          Geografía (departamento / municipio / distrito + lat/lng): botón{' '}
          <strong>Cargar geografía SV</strong> en este panel, o menú Sheet{' '}
          <strong>SIAC → Cargar geografía SV (distritos) → Firestore</strong>. Categorías{' '}
          <code>DEPARTAMENTO</code>, <code>MUNICIPIO</code>, <code>DISTRITO</code>.
        </p>
        <p>
          Motivos de consulta Call Center: botón <strong>Cargar motivos 130</strong> (
          <code>LIST_MOTIV</code>). No son servicios STT; se recortan por Dirección del trámite
          salvo denuncia, inspección u orientación laboral.
        </p>
        <p>
          <code>npm run seed:atus-listas</code> es solo para TI/CI (Service Account o Actions). No es
          el flujo del agente ni del administrador de catálogo.
        </p>
        <p>
          Catálogo STT: hoja <code>SERVICIOS</code> + menú <strong>Publicar servicios</strong> (F1.2
          · puente <code>tramiteCod</code> ↔ <code>LIST_TRAM</code>).
        </p>
      </div>

        </>
      ) : null}

      {canWrite && vistaListas === 'catalogo' ? (
        <button type="button" className="siac-fab" title="Nuevo ítem de lista" onClick={startCreate}>
          + Lista
        </button>
      ) : null}
    </div>
  )
}
