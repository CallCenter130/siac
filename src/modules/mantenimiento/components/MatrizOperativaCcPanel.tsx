import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ListaMaestraDoc } from '@/types/siac'
import { hasAnyRole, useAuth, veTodasLasSedes } from '@/core'
import {
  fetchKbCatalogoMatriz,
  fichasPendientesPublicacionCc,
  kbCatalogoVacio,
  sincronizarKbCatalogoConCc,
  type KbCatalogoMatriz,
} from '@/modules/conocimiento/api/kbCatalogoMatriz'
import { CC_CAT_MOTIVO } from '@/modules/callcenter/lib/motivosCc'
import { CC_CAT_TRAMITE, paraguasConPatronesInflados, tramitePadreDeMotivo } from '@/modules/callcenter/lib/catalogoOperativo130'
import { normalizarTramiteCod } from '../lib/catalogoUnificado'
import {
  buildMatrizCc130,
  categoriasEnMatriz,
  esListaAmpliaTramite,
  tramitesParaSelectorMatriz,
  tramitesParaguasEnListas,
} from '../lib/matrizCc130'
import {
  aplicarHomologacionListTram,
  restaurarPatronesParaguasCc,
} from '../api/homologacionListTramCc'
import {
  detectarDuplicadosListTramCc,
  type HomologacionDuplicado,
} from '../lib/homologacionListTramCc'
import { listTramPuedeMoverseAMotivo } from '../lib/moverListTramAMotivoCc'
import { EstadoLabel } from './EstadoLabel'
import { ModalMoverTramiteAMotivoCc } from './ModalMoverTramiteAMotivoCc'

type Props = {
  listas: ListaMaestraDoc[]
  canWrite: boolean
  busy: boolean
  onToggleActivo: (row: ListaMaestraDoc) => void | Promise<void>
  onVincularMotivo: (motivo: ListaMaestraDoc, tramiteCod: string) => void | Promise<void>
  onDesvincularMotivo: (motivo: ListaMaestraDoc, tramiteCod: string) => void | Promise<void>
  onEditLista: (row: ListaMaestraDoc) => void
  onMoverTramiteAMotivo: (
    origen: ListaMaestraDoc,
    padreCod: string,
    servicioIdKb?: string
  ) => void | Promise<void>
  onReloadListas?: () => void
  actorEmail?: string
}

type FiltroParentesco = {
  /** Código del trámite paraguas en foco. */
  padreCod: string
  /** hijos = mostrar padre + motivos hijos; padre = mostrar solo la fila del padre. */
  modo: 'hijos' | 'padre'
}



function CeldaMarca({ visible, nota }: { visible: boolean; nota?: string }) {

  return (

    <td className="px-2 py-1.5 text-center">

      <span

        className={`inline-flex h-6 w-6 items-center justify-center rounded text-sm font-bold ${

          visible ? 'bg-emerald-100 text-emerald-800' : 'text-slate-300'

        }`}

        title={nota || (visible ? 'Visible en este campo' : 'No visible')}

      >

        {visible ? '✕' : '·'}

      </span>

      {nota ? <div className="mt-0.5 text-[9px] leading-tight text-slate-500">{nota}</div> : null}

    </td>

  )

}



export function MatrizOperativaCcPanel({

  listas,

  canWrite,

  busy,

  onToggleActivo,

  onVincularMotivo,

  onDesvincularMotivo,

  onEditLista,
  onMoverTramiteAMotivo,
  onReloadListas,
  actorEmail,
}: Props) {
  const { profile } = useAuth()
  const roles = profile?.roles
  const unidadIds = profile?.unidadIds || []
  const [kbCatalog, setKbCatalog] = useState<KbCatalogoMatriz>(kbCatalogoVacio())
  const [kbLoading, setKbLoading] = useState(true)
  const [kbError, setKbError] = useState('')
  const [kbSyncMsg, setKbSyncMsg] = useState('')
  const [kbSyncBusy, setKbSyncBusy] = useState(false)
  const [homologMsg, setHomologMsg] = useState('')
  const [homologBusy, setHomologBusy] = useState(false)
  const [homologSel, setHomologSel] = useState<Set<string>>(new Set())
  const [homologExpandido, setHomologExpandido] = useState(false)
  const [patronesMsg, setPatronesMsg] = useState('')
  const [patronesBusy, setPatronesBusy] = useState(false)
  const [filtroParentesco, setFiltroParentesco] = useState<FiltroParentesco | null>(null)
  const [moverOrigen, setMoverOrigen] = useState<ListaMaestraDoc | null>(null)
  const [moverServicioIdKb, setMoverServicioIdKb] = useState<string | undefined>()
  const [moverBusy, setMoverBusy] = useState(false)
  const [moverMsg, setMoverMsg] = useState('')

  const nacional = veTodasLasSedes(roles) || hasAnyRole(roles, ['AUDITOR'])

  const reloadKb = useCallback(async () => {
    setKbLoading(true)
    setKbError('')
    try {
      const cat = await fetchKbCatalogoMatriz({ nacional, direccionIds: unidadIds })
      setKbCatalog(cat)
      return cat
    } catch (e: unknown) {
      setKbCatalog(kbCatalogoVacio())
      setKbError(e instanceof Error ? e.message : 'No se pudo cargar Conocimiento')
      return kbCatalogoVacio()
    } finally {
      setKbLoading(false)
    }
  }, [nacional, unidadIds.join('|')])

  useEffect(() => {
    void reloadKb()
  }, [reloadKb])

  const [q, setQ] = useState('')

  const [categoria, setCategoria] = useState('')

  const [tramitePadre, setTramitePadre] = useState('')

  const [origen, setOrigen] = useState<'todos' | 'lista' | 'kb'>('todos')

  const [soloActivos, setSoloActivos] = useState(false)

  const [soloConMarca, setSoloConMarca] = useState(false)

  const [soloParaguas, setSoloParaguas] = useState(false)

  const [verTodasListas, setVerTodasListas] = useState(false)

  const publicarPendientes = useCallback(async () => {
    if (!canWrite || kbSyncBusy) return
    setKbSyncBusy(true)
    setKbSyncMsg('')
    try {
      const r = await sincronizarKbCatalogoConCc({
        actorEmail: profile?.email,
        nacional,
        direccionIds: unidadIds,
      })
      const extra = r.errores.length ? ` · ${r.errores.slice(0, 2).join(' · ')}` : ''
      setKbSyncMsg(
        `Conocimiento sincronizado: ${r.publicadas} publicadas, ${r.omitidas} ya vigentes.${extra}`
      )
      await reloadKb()
    } catch (e: unknown) {
      setKbSyncMsg(e instanceof Error ? e.message : 'No se pudo publicar Conocimiento al CC')
    } finally {
      setKbSyncBusy(false)
    }
  }, [canWrite, kbSyncBusy, profile?.email, nacional, unidadIds, reloadKb])

  const tramites = useMemo(() => tramitesParaSelectorMatriz(listas), [listas])

  const paraguas = useMemo(() => tramitesParaguasEnListas(listas), [listas])

  const duplicadosHomolog = useMemo(() => {
    if (!homologExpandido || kbLoading) return []
    return detectarDuplicadosListTramCc(listas, kbCatalog.fichas)
  }, [homologExpandido, kbLoading, listas, kbCatalog.fichas])

  useEffect(() => {
    const next = new Set(duplicadosHomolog.map((d) => d.lista.codLista))
    setHomologSel((prev) => {
      if (prev.size === next.size) {
        let same = true
        for (const c of next) {
          if (!prev.has(c)) {
            same = false
            break
          }
        }
        if (same) return prev
      }
      return next
    })
  }, [duplicadosHomolog])

  const homologarSeleccionados = useCallback(async () => {
    if (!canWrite || homologBusy || homologSel.size === 0) return
    setHomologBusy(true)
    setHomologMsg('')
    try {
      const filas = duplicadosHomolog
        .filter((d) => homologSel.has(d.lista.codLista))
        .map((d) => d.lista)
      const r = await aplicarHomologacionListTram(filas, actorEmail)
      setHomologMsg(
        `Homologación aplicada: ${r.desactivados} LIST_TRAM desactivado(s) (${r.codigos.join(', ')}). Conocimiento permanece como fuente de verdad.`
      )
      onReloadListas?.()
    } catch (e: unknown) {
      setHomologMsg(e instanceof Error ? e.message : 'No se pudo homologar LIST_TRAM')
    } finally {
      setHomologBusy(false)
    }
  }, [canWrite, homologBusy, homologSel, duplicadosHomolog, actorEmail, onReloadListas])

  function toggleHomologCod(cod: string) {
    setHomologSel((prev) => {
      const next = new Set(prev)
      if (next.has(cod)) next.delete(cod)
      else next.add(cod)
      return next
    })
  }

  const paraguasPatronesInflados = useMemo(
    () => paraguasConPatronesInflados(listas),
    [listas]
  )

  const restaurarPatronesParaguas = useCallback(async () => {
    if (!canWrite || patronesBusy || !paraguasPatronesInflados.length) return
    setPatronesBusy(true)
    setPatronesMsg('')
    try {
      const r = await restaurarPatronesParaguasCc(listas, paraguasPatronesInflados, actorEmail)
      setPatronesMsg(
        `Patrones oficiales restaurados en: ${r.restaurados.join(', ')}. Recargue la matriz para ver hijos corregidos.`
      )
      onReloadListas?.()
    } catch (e: unknown) {
      setPatronesMsg(e instanceof Error ? e.message : 'No se pudieron restaurar patrones')
    } finally {
      setPatronesBusy(false)
    }
  }, [canWrite, patronesBusy, paraguasPatronesInflados, listas, actorEmail, onReloadListas])

  const categorias = useMemo(
    () => categoriasEnMatriz(listas, kbCatalog.fichas),
    [listas, kbCatalog.fichas]
  )



  const tramSel = useMemo(() => {

    const c = normalizarTramiteCod(tramitePadre)

    return tramites.find((t) => normalizarTramiteCod(t.codLista) === c)

  }, [tramites, tramitePadre])



  const catalogoMatriz = kbLoading ? kbCatalogoVacio() : kbCatalog

  const filas = useMemo(() => {
    let out = buildMatrizCc130(listas, catalogoMatriz, {
      q,
      categoria,
      tramitePadre,
      origen,
      soloActivos,
      soloConMarca,
      soloParaguas,
      vistaTramiteMotivo: !verTodasListas,
    })
    if (filtroParentesco) {
      const p = normalizarTramiteCod(filtroParentesco.padreCod)
      if (filtroParentesco.modo === 'padre') {
        out = out.filter(
          (f) =>
            f.codCategoria === CC_CAT_TRAMITE &&
            normalizarTramiteCod(f.codLista) === p
        )
      } else {
        out = out.filter(
          (f) =>
            (f.codCategoria === CC_CAT_TRAMITE &&
              normalizarTramiteCod(f.codLista) === p) ||
            (normalizarTramiteCod(f.padreCod || '') === p &&
              (f.codCategoria === CC_CAT_MOTIVO || f.origen === 'kb'))
        )
      }
    }
    return out
  }, [
    listas,
    catalogoMatriz,
    kbLoading,
    q,
    categoria,
    tramitePadre,
    origen,
    soloActivos,
    soloConMarca,
    soloParaguas,
    verTodasListas,
    filtroParentesco,
  ])

  function abrirMover(row: ListaMaestraDoc, servicioIdKb?: string) {
    setMoverMsg('')
    setMoverServicioIdKb(servicioIdKb)
    setMoverOrigen(row)
  }

  async function confirmarMover(padreCod: string) {
    if (!moverOrigen) return
    setMoverBusy(true)
    setMoverMsg('')
    try {
      await onMoverTramiteAMotivo(moverOrigen, padreCod, moverServicioIdKb)
      setMoverMsg(
        `Movido ${moverOrigen.codLista} → LIST_MOTIV bajo ${padreCod}. Trámite origen desactivado.`
      )
      setMoverOrigen(null)
      setMoverServicioIdKb(undefined)
    } finally {
      setMoverBusy(false)
    }
  }



  const resumen = useMemo(() => {

    const activos = filas.filter((f) => f.activo).length

    const enTramite = filas.filter((f) => f.visibleCampoTramite).length

    const enMotivo = filas.filter((f) => f.visibleCampoMotivo).length

    const conPadre = filas.filter((f) => f.padreCod).length

    return {

      total: filas.length,

      activos,

      enTramite,

      enMotivo,

      conPadre,

      paraguas: paraguas.length,

      kbTotal: kbCatalog.fichas.length,

      kbPublicados: kbCatalog.publicadosCc.size,

      kbVigentes: kbCatalog.fichas.filter((f) => f.estado === 'VIGENTE').length,

    }

  }, [filas, kbCatalog, paraguas.length])



  const listaAmplia = tramSel

    ? esListaAmpliaTramite(listas, tramSel.codLista, tramSel.lista)

    : false



  const colCount =

    8 + (tramitePadre ? 1 : 0) + (canWrite ? 1 : 0)



  return (

    <section className="space-y-4 rounded-lg border border-mtps-line bg-white p-4 text-sm">

      <div>

        <h3 className="font-bold text-mtps-navy">Matriz operativa Call Center 130</h3>

        <p className="mt-1 max-w-4xl text-xs leading-snug text-slate-600">

          Trámites, motivos, paraguas y fichas <strong>Conocimiento</strong>. Las columnas{' '}

          <strong>Campo Trámite</strong> y <strong>Campo Motivo</strong> muestran con{' '}

          <strong>✕</strong> si el ítem aparece en el selector correspondiente del formulario CC

          (ninguna marca = no visible en ese campo). Los trámites <em>paraguas</em> agrupan motivos

          propios y fichas KB cubiertas.

        </p>

      </div>



      <div className="flex flex-wrap gap-2 text-[11px] text-slate-600">

        <span className="rounded bg-slate-100 px-2 py-0.5">{resumen.total} filas</span>

        <span className="rounded bg-emerald-50 px-2 py-0.5 text-emerald-900">

          {resumen.activos} activos

        </span>

        <span className="rounded bg-teal-50 px-2 py-0.5 text-teal-900">

          {resumen.enTramite} en campo Trámite

        </span>

        <span className="rounded bg-blue-50 px-2 py-0.5 text-blue-900">

          {resumen.enMotivo} en campo Motivo

        </span>

        <span className="rounded bg-amber-50 px-2 py-0.5 font-medium text-amber-950">

          {resumen.paraguas} paraguas

        </span>

        <span className="rounded bg-purple-50 px-2 py-0.5 text-purple-900">
          {resumen.kbTotal} fichas Conocimiento
          {kbLoading ? ' (cargando…)' : ''}
        </span>
        <span className="rounded bg-violet-50 px-2 py-0.5 text-violet-900">
          {resumen.kbVigentes} VIGENTE · {resumen.kbPublicados} en CC (kbPublicado)
        </span>
      </div>

      {kbError ? (
        <p className="rounded border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950">
          {kbError}. Solo se muestran listas maestras hasta que Conocimiento cargue correctamente.
        </p>
      ) : null}

      {kbSyncBusy ? (
        <p className="rounded border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-950">
          Publicando fichas de Conocimiento a VIGENTE / kbPublicado (catálogo activo CC 130)…
        </p>
      ) : null}

      {kbSyncMsg ? (
        <p className="rounded border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-950">
          {kbSyncMsg}
        </p>
      ) : null}

      {!kbSyncBusy && canWrite && fichasPendientesPublicacionCc(kbCatalog).length > 0 ? (
        <p className="rounded border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950">
          {fichasPendientesPublicacionCc(kbCatalog).length} ficha(s) sin proyección kbPublicado.{' '}
          <button
            type="button"
            className="font-medium underline"
            onClick={() => void publicarPendientes()}
          >
            Sincronizar ahora
          </button>
        </p>
      ) : null}

      {paraguasPatronesInflados.length ? (
        <p className="rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-950">
          Patrones regex demasiado amplios en{' '}
          <strong>{paraguasPatronesInflados.join(', ')}</strong> — pueden contar decenas de fichas
          KB como hijos por error (p. ej. ORG_SOCIALES con ~80 en lugar de ~18).{' '}
          {canWrite ? (
            <button
              type="button"
              className="font-medium underline"
              disabled={patronesBusy}
              onClick={() => void restaurarPatronesParaguas()}
            >
              {patronesBusy ? 'Restaurando…' : 'Restaurar patrones oficiales'}
            </button>
          ) : null}
          {patronesMsg ? <span className="mt-1 block text-emerald-800">{patronesMsg}</span> : null}
        </p>
      ) : null}

      {paraguas.length ? (

        <div className="flex flex-wrap gap-1.5 text-[10px]">

          <span className="text-slate-500">Paraguas activos:</span>

          {paraguas.map((p) => (

            <button

              key={p.codLista}

              type="button"

              className={`rounded border px-1.5 py-0.5 font-mono ${

                normalizarTramiteCod(tramitePadre) === normalizarTramiteCod(p.codLista)

                  ? 'border-amber-400 bg-amber-100 text-amber-950'

                  : 'border-amber-200 bg-amber-50 text-amber-900 hover:bg-amber-100'

              }`}

              onClick={() =>

                setTramitePadre((prev) =>

                  normalizarTramiteCod(prev) === normalizarTramiteCod(p.codLista)

                    ? ''

                    : p.codLista

                )

              }

              title={p.lista}

            >

              {p.codLista}

            </button>

          ))}

        </div>

      ) : null}



      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">

        <label className="text-xs sm:col-span-2">

          <span className="siac-field-label">Buscar</span>

          <input id="matrizoperativaccpanel-q" name="matrizoperativaccpanel-q"

            className="mt-0.5 w-full rounded border border-slate-300 px-2 py-1.5 text-sm"

            value={q}

            onChange={(e) => setQ(e.target.value)}

            placeholder="Nombre, código, categoría, padre…"

          />

        </label>

        <label className="text-xs">

          <span className="siac-field-label">Trámite padre (simular CC)</span>

          <select id="matrizoperativaccpanel-tramitepadre" name="matrizoperativaccpanel-tramitepadre"

            className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-sm"

            value={tramitePadre}

            onChange={(e) => setTramitePadre(e.target.value)}

          >

            <option value="">— Sin filtro (vista general) —</option>

            {tramites.map((t) => (

              <option key={t.codLista} value={t.codLista}>

                {t.codLista} · {t.lista}

              </option>

            ))}

          </select>

        </label>

        <label className="text-xs">

          <span className="siac-field-label">Categoría</span>

          <select id="matrizoperativaccpanel-categoria" name="matrizoperativaccpanel-categoria"

            className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-sm"

            value={categoria}

            onChange={(e) => setCategoria(e.target.value)}

          >

            <option value="">Todas</option>

            {categorias.map(([cod, nombre]) => (

              <option key={cod} value={cod}>

                {nombre}

              </option>

            ))}

          </select>

        </label>

        <label className="text-xs">

          <span className="siac-field-label">Origen</span>

          <select id="matrizoperativaccpanel-origen" name="matrizoperativaccpanel-origen"

            className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-sm"

            value={origen}

            onChange={(e) => setOrigen(e.target.value as 'todos' | 'lista' | 'kb')}

          >

            <option value="todos">Listas + Conocimiento</option>

            <option value="lista">Solo listas maestras</option>

            <option value="kb">Solo Conocimiento</option>

          </select>

        </label>

      </div>



      <div className="flex flex-wrap gap-4 text-xs">

        <label className="flex items-center gap-1.5">

          <input id="matrizoperativaccpanel-soloparaguas" name="matrizoperativaccpanel-soloparaguas"

            type="checkbox"

            checked={soloParaguas}

            onChange={(e) => setSoloParaguas(e.target.checked)}

          />

          Solo paraguas y sus motivos

        </label>

        <label className="flex items-center gap-1.5">

          <input id="matrizoperativaccpanel-soloconmarca" name="matrizoperativaccpanel-soloconmarca"

            type="checkbox"

            checked={soloConMarca}

            onChange={(e) => setSoloConMarca(e.target.checked)}

          />

          Solo con ✕ en Trámite o Motivo

        </label>

        <label className="flex items-center gap-1.5">

          <input id="matrizoperativaccpanel-soloactivos" name="matrizoperativaccpanel-soloactivos"

            type="checkbox"

            checked={soloActivos}

            onChange={(e) => setSoloActivos(e.target.checked)}

          />

          Solo activos

        </label>

        <label className="flex items-center gap-1.5">

          <input id="matrizoperativaccpanel-vertodaslistas" name="matrizoperativaccpanel-vertodaslistas"

            type="checkbox"

            checked={verTodasListas}

            onChange={(e) => setVerTodasListas(e.target.checked)}

          />

          Incluir geografía, inspección, buzón…

        </label>

      </div>



      {tramSel ? (

        <p className="rounded border border-blue-100 bg-blue-50/80 px-3 py-2 text-xs text-blue-950">

          Simulación con trámite <strong>{tramSel.lista}</strong> ({tramSel.codLista}

          {tramSel.direccionVinculada ? ` → ${tramSel.direccionVinculada}` : ''}).{' '}

          {listaAmplia

            ? 'Lista amplia de motivos: casi todos los LIST_MOTIV activos son visibles.'

            : 'Motivos recortados por vínculo paraguas o por la misma Dirección (LIST_DIREC).'}

        </p>

      ) : null}

      {filtroParentesco ? (
        <div className="flex flex-wrap items-center gap-2 rounded border border-amber-200 bg-amber-50/80 px-3 py-2 text-xs text-amber-950">
          <span>
            Filtro parentesco:{' '}
            <strong>
              {filtroParentesco.modo === 'hijos'
                ? `hijos de ${filtroParentesco.padreCod}`
                : `padre ${filtroParentesco.padreCod}`}
            </strong>
          </span>
          <button
            type="button"
            className="rounded border border-amber-300 bg-white px-2 py-0.5 text-[11px] font-medium text-amber-900 hover:bg-amber-100"
            onClick={() => setFiltroParentesco(null)}
          >
            Limpiar filtro parentesco
          </button>
        </div>
      ) : null}

      {moverMsg ? (
        <p className="rounded border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-950">
          {moverMsg}
        </p>
      ) : null}



      <div className="overflow-x-auto rounded border border-slate-200">

        <table className="min-w-full text-left text-xs">

          <thead className="bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500">

            <tr>

              <th className="px-2 py-2 font-medium">Activo</th>

              <th className="px-2 py-2 font-medium">Origen</th>

              <th className="px-2 py-2 font-medium">Categoría</th>

              <th className="px-2 py-2 font-medium">Código</th>

              <th className="px-2 py-2 font-medium">Nombre</th>

              <th className="px-2 py-2 text-center font-medium">Campo Trámite</th>

              <th className="px-2 py-2 text-center font-medium">Campo Motivo</th>

              <th className="px-2 py-2 font-medium">Padre</th>

              <th className="px-2 py-2 font-medium">Hijos</th>

              {tramitePadre ? (

                <th className="px-2 py-2 font-medium">Vínculo</th>

              ) : null}

              {canWrite ? <th className="px-2 py-2 font-medium">Acciones</th> : null}

            </tr>

          </thead>

          <tbody>

            {filas.map((f) => {

              const doc = f.listaDoc

              const tramF = normalizarTramiteCod(tramitePadre)

              const esMot = f.codCategoria === CC_CAT_MOTIVO && doc

              const vinculado = Boolean(tramF && esMot && doc && tramitePadreDeMotivo(doc) === tramF)

              const puedeVincular = Boolean(canWrite && !busy && esMot && tramF && doc)



              return (

                <tr

                  key={f.id}

                  className={`border-t border-slate-100 hover:bg-slate-50/80 ${

                    f.esParaguas ? 'bg-amber-50/40' : ''

                  }`}

                >

                  <td className="px-2 py-1.5">

                    {f.activoEditable && doc ? (

                      <button

                        type="button"

                        disabled={busy || moverBusy || Boolean(moverOrigen) || !canWrite}

                        className="rounded border border-slate-300 px-1.5 py-0.5 text-[10px] disabled:opacity-50"

                        onClick={() => void onToggleActivo(doc)}

                      >

                        {f.activo ? 'ON' : 'OFF'}

                      </button>

                    ) : (

                      <EstadoLabel activo={f.activo} />

                    )}

                  </td>

                  <td className="px-2 py-1.5">

                    <span

                      className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${

                        f.origen === 'kb'

                          ? 'bg-purple-100 text-purple-900'

                          : 'bg-slate-100 text-slate-700'

                      }`}

                    >

                      {f.origen === 'kb' ? 'KB' : 'Lista'}

                    </span>

                  </td>

                  <td className="px-2 py-1.5">

                    <div className="flex flex-wrap items-center gap-1">

                      <span className="font-medium">{f.categoriaLabel}</span>

                      {f.esParaguas ? (

                        <span className="rounded bg-amber-200 px-1 py-0.5 text-[9px] font-bold uppercase text-amber-950">

                          Paraguas

                        </span>

                      ) : null}

                    </div>

                    <div className="font-mono text-[10px] text-slate-400">{f.codCategoria}</div>

                  </td>

                  <td className="px-2 py-1.5 font-mono text-[10px]">
                    {f.codLista}
                    {f.tramiteCodKb ? (
                      <div className="text-slate-500">tramite: {f.tramiteCodKb}</div>
                    ) : null}
                    {f.normativaCount ? (
                      <div className="text-slate-500">{f.normativaCount} normativa(s)</div>
                    ) : null}
                  </td>
                  <td className="max-w-[14rem] px-2 py-1.5 font-medium">
                    {f.nombre}
                    {f.kbEstado && f.kbEstado !== 'VIGENTE' ? (
                      <span className="ml-1 rounded bg-slate-200 px-1 py-0.5 text-[9px] uppercase">
                        {f.kbEstado}
                      </span>
                    ) : null}
                    {f.kbPublicadoCc ? (
                      <span className="ml-1 rounded bg-emerald-100 px-1 py-0.5 text-[9px] text-emerald-900">
                        CC
                      </span>
                    ) : f.kbEstado === 'VIGENTE' ? (
                      <span className="ml-1 rounded bg-amber-100 px-1 py-0.5 text-[9px] text-amber-900">
                        sync CC
                      </span>
                    ) : null}
                  </td>

                  <CeldaMarca visible={f.visibleCampoTramite} nota={f.notaTramite} />

                  <CeldaMarca visible={f.visibleCampoMotivo} nota={f.notaMotivo} />

                  <td className="px-2 py-1.5 text-[10px]">
                    {f.padreCod ? (
                      <button
                        type="button"
                        className="text-left text-mtps-navy underline decoration-dotted hover:decoration-solid"
                        title={`Ver trámite padre ${f.padreCod}`}
                        onClick={() =>
                          setFiltroParentesco({
                            padreCod: normalizarTramiteCod(f.padreCod || ''),
                            modo: 'padre',
                          })
                        }
                      >
                        <span className="font-mono">{f.padreCod}</span>
                        {f.padreNombre ? (
                          <div className="text-slate-500 no-underline">{f.padreNombre}</div>
                        ) : null}
                        <div className="text-[9px] text-slate-500">hijo de {f.padreCod}</div>
                      </button>
                    ) : (
                      '—'
                    )}
                  </td>

                  <td className="px-2 py-1.5 text-center">
                    {f.codCategoria === CC_CAT_TRAMITE && f.hijosCount > 0 ? (
                      <button
                        type="button"
                        className="font-semibold text-mtps-navy underline decoration-dotted hover:decoration-solid"
                        title={`Ver ${f.hijosCount} hijo(s) de ${f.codLista}`}
                        onClick={() =>
                          setFiltroParentesco({
                            padreCod: normalizarTramiteCod(f.codLista),
                            modo: 'hijos',
                          })
                        }
                      >
                        {f.hijosCount} hijo{f.hijosCount === 1 ? '' : 's'}
                      </button>
                    ) : (
                      '—'
                    )}
                  </td>

                  {tramitePadre ? (

                    <td className="px-2 py-1.5">

                      {puedeVincular ? (

                        <label className="flex items-center gap-1">

                          <input id={`matrizoperativaccpanel-vinculado-${f.id}`} name={`matrizoperativaccpanel-vinculado-${f.id}`}

                            type="checkbox"

                            checked={vinculado}

                            disabled={busy}

                            onChange={(e) => {

                              if (!doc) return

                              if (e.target.checked) void onVincularMotivo(doc, tramF)

                              else void onDesvincularMotivo(doc, tramF)

                            }}

                          />

                          <span className="text-[10px]">{vinculado ? 'Sí' : 'No'}</span>

                        </label>

                      ) : f.vinculoExplicito ? (

                        <span className="text-emerald-700">Paraguas</span>

                      ) : f.vinculoPorDireccion ? (

                        <span className="text-blue-700">Dirección</span>

                      ) : (

                        '—'

                      )}

                    </td>

                  ) : null}

                  {canWrite ? (

                    <td className="whitespace-nowrap px-2 py-1.5">

                      {doc ? (
                        <span className="inline-flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            className="text-[11px] text-mtps-navy underline disabled:opacity-50"
                            disabled={busy}
                            onClick={() => onEditLista(doc)}
                          >
                            Editar
                          </button>
                          {listTramPuedeMoverseAMotivo(doc, listas) ? (
                            <button
                              type="button"
                              className="text-[11px] font-medium text-orange-800 underline disabled:opacity-50"
                              disabled={busy || moverBusy}
                              onClick={() => abrirMover(doc)}
                            >
                              Mover a Motivo
                            </button>
                          ) : null}
                        </span>
                      ) : f.kbFicha ? (
                        <a
                          href={`/conocimiento?servicio=${encodeURIComponent(f.kbFicha.servicioId)}`}
                          className="text-[11px] text-mtps-navy underline"
                        >
                          Conocimiento
                        </a>
                      ) : null}

                    </td>

                  ) : null}

                </tr>

              )

            })}

            {!filas.length ? (

              <tr>

                <td colSpan={colCount} className="px-3 py-4 text-center text-slate-500">

                  Ningún ítem coincide con los filtros.

                </td>

              </tr>

            ) : null}

          </tbody>

        </table>

      </div>



      <p className="text-[10px] leading-snug text-slate-500">

        <strong>Leyenda:</strong> ✕ = visible en el selector del campo; · = no visible. Conocimiento
        lista todas las fichas de <code>kbFichas</code>; la marca <strong>CC</strong> indica proyección
        en <code>kbPublicado</code> (visible al agente 130). Solo fichas VIGENTE + kbPublicado reciben ✕.
        Paraguas: REN_VOL, RNCAM, ORG_SOCIALES, SOL_INSPE (y otros con{' '}
        <code>#OP130# paraguasMotivos</code>).

      </p>

      <details
        className="rounded-lg border border-orange-200 bg-orange-50/40 p-3"
        onToggle={(e) => setHomologExpandido((e.currentTarget as HTMLDetailsElement).open)}
      >
        <summary className="cursor-pointer text-xs font-bold text-orange-950">
          Homologar LIST_TRAM duplicados (opcional — no bloquea la carga de la matriz)
        </summary>
        <div className="mt-2 space-y-2">
          <p className="max-w-4xl text-[11px] leading-snug text-orange-900/90">
            Busca <strong>puentes LIST_TRAM</strong> que repiten una ficha Conocimiento. La acción
            desactiva solo el LIST_TRAM seleccionado; <strong>Conocimiento no se modifica</strong>.
            No aplica a paraguas (REN_VOL, RNCAM, ORG_SOCIALES, SOL_INSPE).
          </p>

          {kbLoading ? (
            <p className="text-[11px] text-orange-800">
              Abra este panel tras cargar Conocimiento para buscar duplicados.
            </p>
          ) : null}

          {!kbLoading && homologExpandido && canWrite && duplicadosHomolog.length > 0 ? (
            <div className="flex flex-wrap justify-end">
              <button
                type="button"
                className="rounded bg-orange-700 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                disabled={homologBusy || busy || homologSel.size === 0}
                onClick={() => void homologarSeleccionados()}
              >
                {homologBusy
                  ? 'Homologando…'
                  : `Desactivar LIST_TRAM seleccionados (${homologSel.size})`}
              </button>
            </div>
          ) : null}

          {homologMsg ? (
            <p className="rounded border border-emerald-200 bg-emerald-50 px-2 py-1.5 text-[11px] text-emerald-950">
              {homologMsg}
            </p>
          ) : null}

          {!kbLoading && homologExpandido && duplicadosHomolog.length === 0 ? (
            <p className="text-[11px] text-orange-800">
              Ningún LIST_TRAM activo duplica Conocimiento. Catálogo homologado.
            </p>
          ) : null}

          {!kbLoading && homologExpandido && duplicadosHomolog.length > 0 ? (
            <div className="overflow-x-auto rounded border border-orange-200 bg-white">
              <table className="min-w-full text-left text-[11px]">
                <thead className="bg-orange-100/80 text-[10px] uppercase text-orange-900">
                  <tr>
                    {canWrite ? <th className="px-2 py-1.5">Sel.</th> : null}
                    <th className="px-2 py-1.5">Desactivar (LIST_TRAM)</th>
                    <th className="px-2 py-1.5">Conservar (Conocimiento)</th>
                    <th className="px-2 py-1.5">Detalle</th>
                    {canWrite ? <th className="px-2 py-1.5">Reclasificar</th> : null}
                  </tr>
                </thead>
                <tbody>
                  {duplicadosHomolog.map((d: HomologacionDuplicado) => (
                    <tr key={d.lista.codLista} className="border-t border-orange-100">
                      {canWrite ? (
                        <td className="px-2 py-1.5">
                          <input id={`matrizoperativaccpanel-codlista-${d.lista.codLista}`} name={`matrizoperativaccpanel-codlista-${d.lista.codLista}`}
                            type="checkbox"
                            checked={homologSel.has(d.lista.codLista)}
                            disabled={homologBusy || busy}
                            onChange={() => toggleHomologCod(d.lista.codLista)}
                          />
                        </td>
                      ) : null}
                      <td className="px-2 py-1.5">
                        <span className="font-mono font-semibold text-orange-900">
                          {d.lista.codLista}
                        </span>
                        <div className="font-medium text-slate-800">{d.lista.lista}</div>
                        <div className="mt-0.5 text-[10px] text-orange-800">{d.accionDesactivar}</div>
                      </td>
                      <td className="px-2 py-1.5">
                        {d.kbNombre ? (
                          <>
                            <span className="font-medium text-emerald-900">{d.kbNombre}</span>
                            {d.kbServicioId ? (
                              <div className="font-mono text-[10px] text-slate-500">
                                {d.kbServicioId}
                              </div>
                            ) : null}
                          </>
                        ) : (
                          <span className="text-slate-500">—</span>
                        )}
                        <div className="mt-0.5 text-[10px] text-emerald-800">{d.accionConservar}</div>
                      </td>
                      <td className="max-w-xs px-2 py-1.5 text-slate-600">{d.razon}</td>
                      {canWrite ? (
                        <td className="px-2 py-1.5">
                          {d.tipo === 'hijo_paraguas_obsoleto' &&
                          listTramPuedeMoverseAMotivo(d.lista, listas) ? (
                            <button
                              type="button"
                              className="text-[11px] font-semibold text-orange-900 underline disabled:opacity-50"
                              disabled={busy || moverBusy}
                              onClick={() => abrirMover(d.lista, d.kbServicioId)}
                            >
                              Mover a Motivo
                            </button>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                      ) : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </div>
      </details>

      {moverOrigen ? (
        <ModalMoverTramiteAMotivoCc
          origen={moverOrigen}
          paraguas={paraguas}
          servicioIdKb={moverServicioIdKb}
          busy={moverBusy || busy}
          onCancel={() => {
            if (moverBusy) return
            setMoverOrigen(null)
            setMoverServicioIdKb(undefined)
          }}
          onConfirm={confirmarMover}
        />
      ) : null}

    </section>

  )

}


