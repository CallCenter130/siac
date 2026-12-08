import { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { collection, getDocs } from 'firebase/firestore'
import { getSiacFirestore, profileHasRoot, useAuth } from '@/core'
import {
  MANUALES_ROUTE,
  MANUALS_BY_ID,
  MANUAL_SECTION_IDS,
  MANUAL_SECTION_LABELS,
  MANUAL_SECTION_SHORT,
  canSeeManual,
  defaultManualId,
  esManualPublico,
  filterManualsCatalog,
  isManualSectionId,
  manualsForRoles,
  sectionOfId,
  type ManualArticle,
  type ManualSectionId,
} from '../lib/manualesCatalog'
import { renderManualHtml } from '../lib/manualesMarkdown'
import { descargarManualPdf } from '../lib/pdfManuales'
import { descargarManualWord } from '../lib/wordManuales'

const ID_MANUAL_SUPERVISION = 'manuales/usuarios/13-SUPERVISION.md'
const ID_MANUAL_SUP_DETALLE = 'manuales/usuarios/26-SUPERVISION-OPERACION-CC-DETALLE.md'
const ID_MANUAL_SUPERVISOR_CC = 'manuales/usuarios/27-MANUAL-SUPERVISOR-CC.md'

type ManualesPanelProps = {
  /** Sincroniza `?seccion=` y `?doc=` (ruta `/manuales`). En el tab de Mantenimiento va apagado. */
  syncUrl?: boolean
}

function ArticleButton({
  article,
  active,
  onSelect,
}: {
  article: ManualArticle
  active: boolean
  onSelect: () => void
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={`block w-full rounded px-2.5 py-1.5 text-left text-[13px] leading-snug ${
        active
          ? 'bg-mtps-navy/10 font-semibold text-mtps-navy'
          : 'text-mtps-ink hover:bg-mtps-mist'
      }`}
    >
      {article.title}
    </button>
  )
}

type AccesoTecnico = 'no' | 'cargando' | 'si' | 'denegado'

function articuloDesdeFirestore(data: { ruta?: string; titulo?: string; cuerpo?: string }): ManualArticle | null {
  const ruta = (data.ruta || '').replace(/\\/g, '/').trim()
  if (!ruta || ruta.includes('..') || esManualPublico(ruta)) return null
  const archivo = ruta.split('/').pop() ?? ruta
  return {
    id: ruta,
    title: (data.titulo || archivo).trim(),
    section: sectionOfId(ruta),
    source: data.cuerpo || '',
    isPlantilla: archivo.startsWith('_PLANTILLA'),
    isIndex: archivo.toLowerCase() === 'readme.md',
  }
}

export function ManualesPanel({ syncUrl = false }: ManualesPanelProps) {
  const auth = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = useState('')
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [localSection, setLocalSection] = useState<ManualSectionId>('usuario')
  const [localDocId, setLocalDocId] = useState<string | null>(null)
  const [tecnicos, setTecnicos] = useState<ManualArticle[]>([])
  const [accesoTecnico, setAccesoTecnico] = useState<AccesoTecnico>('no')
  const [pdfGenerandoId, setPdfGenerandoId] = useState<string | null>(null)
  const [wordGenerandoId, setWordGenerandoId] = useState<string | null>(null)

  const roles = auth.profile?.roles
  const esRoot = profileHasRoot(roles)
  const haySesion = Boolean(auth.user)

  useEffect(() => {
    if (!auth.profileReady || !haySesion || !esRoot) {
      setTecnicos([])
      setAccesoTecnico('no')
      return
    }
    let vivo = true
    setAccesoTecnico('cargando')
    getDocs(collection(getSiacFirestore(), 'manualesTecnicos'))
      .then((snap) => {
        if (!vivo) return
        const arts = snap.docs
          .map((item) => articuloDesdeFirestore(item.data() as { ruta?: string; titulo?: string; cuerpo?: string }))
          .filter((item): item is ManualArticle => Boolean(item))
        setTecnicos(arts)
        setAccesoTecnico('si')
      })
      .catch(() => {
        if (!vivo) return
        setTecnicos([])
        setAccesoTecnico('denegado')
      })
    return () => {
      vivo = false
    }
  }, [auth.profileReady, haySesion, esRoot])

  const visible = useMemo(() => {
    const base = manualsForRoles(roles)
    if (!esRoot) return base
    const ids = new Set(base.map((a) => a.id))
    return [...base, ...tecnicos.filter((a) => !ids.has(a.id))]
  }, [roles, esRoot, tecnicos])

  const seccionParam = params.get('seccion')
  const urlSection: ManualSectionId | null = isManualSectionId(seccionParam) ? seccionParam : null
  const urlDoc = params.get('doc')

  const sections = useMemo(
    () => MANUAL_SECTION_IDS.filter((id) => visible.some((a) => a.section === id)),
    [visible],
  )

  const requestedId = syncUrl ? urlDoc : localDocId
  const pedidoFuera = Boolean(requestedId && !esManualPublico(requestedId))
  const tecnicoPedido = requestedId ? tecnicos.find((a) => a.id === requestedId) : undefined
  const requested = requestedId ? (MANUALS_BY_ID[requestedId] ?? tecnicoPedido) : undefined
  const requestedOk = Boolean(
    requested && (canSeeManual(roles, requested) || (esRoot && tecnicoPedido)),
  )
  const restringido =
    pedidoFuera &&
    auth.profileReady &&
    (!haySesion || !esRoot || accesoTecnico === 'denegado')
  const cargandoTecnico =
    pedidoFuera &&
    !restringido &&
    (!auth.profileReady || (haySesion && esRoot && accesoTecnico === 'cargando' && !tecnicoPedido))

  const section: ManualSectionId | null =
    requestedOk && requested && sections.includes(requested.section)
      ? requested.section
      : syncUrl
        ? urlSection && sections.includes(urlSection)
          ? urlSection
          : (sections[0] ?? null)
        : sections.includes(localSection)
          ? localSection
          : (sections[0] ?? null)

  const sectionArticles = useMemo(
    () => (section ? visible.filter((a) => a.section === section) : []),
    [visible, section],
  )

  const docId =
    requestedOk && requested && section && requested.section === section
      ? requested.id
      : defaultManualId(sectionArticles, section ?? undefined)

  const article = docId ? visible.find((a) => a.id === docId) : undefined
  const html = useMemo(
    () => (article ? renderManualHtml(article.source, article.id) : ''),
    [article],
  )

  const manualesSupPdf = useMemo(
    () =>
      [ID_MANUAL_SUPERVISOR_CC, ID_MANUAL_SUPERVISION, ID_MANUAL_SUP_DETALLE]
        .map((id) => visible.find((a) => a.id === id))
        .filter((a): a is ManualArticle => Boolean(a)),
    [visible],
  )

  async function manejarDescargaPdf(target: ManualArticle) {
    if (pdfGenerandoId || wordGenerandoId) return
    setPdfGenerandoId(target.id)
    try {
      await descargarManualPdf({
        docId: target.id,
        title: target.title,
        source: target.source,
        emisor: auth.profile
          ? {
              agenteNombre:
                [auth.profile.nombres, auth.profile.apellidos].filter(Boolean).join(' ') ||
                auth.profile.email ||
                'Usuario SIAC',
              sedeNombre:
                auth.profile.sedeFichaId ||
                auth.profile.sedeIds?.[0] ||
                'Nivel Central / Call Center',
              direccionNombre: 'SIAC · Ministerio de Trabajo',
            }
          : undefined,
      })
    } finally {
      setPdfGenerandoId(null)
    }
  }

  async function manejarDescargaWord(target: ManualArticle) {
    if (pdfGenerandoId || wordGenerandoId) return
    setWordGenerandoId(target.id)
    try {
      await descargarManualWord({
        docId: target.id,
        title: target.title,
        source: target.source,
        emisor: auth.profile
          ? {
              agenteNombre:
                [auth.profile.nombres, auth.profile.apellidos].filter(Boolean).join(' ') ||
                auth.profile.email ||
                'Usuario SIAC',
              sedeNombre:
                auth.profile.sedeFichaId ||
                auth.profile.sedeIds?.[0] ||
                'Nivel Central / Call Center',
              direccionNombre: 'SIAC · Ministerio de Trabajo',
            }
          : undefined,
      })
    } finally {
      setWordGenerandoId(null)
    }
  }

  const filtered = useMemo(
    () => filterManualsCatalog(query, sectionArticles),
    [query, sectionArticles],
  )

  useEffect(() => {
    if (!syncUrl || !section || restringido || cargandoTecnico) return
    if (urlSection === section && (!docId || urlDoc === docId)) return
    const next = new URLSearchParams()
    next.set('seccion', section)
    if (docId) next.set('doc', docId)
    setParams(next, { replace: true })
  }, [syncUrl, section, docId, urlSection, urlDoc, setParams, restringido, cargandoTecnico])

  useEffect(() => {
    if (syncUrl || !section || restringido || cargandoTecnico) return
    if (localSection !== section) setLocalSection(section)
    if (docId && localDocId !== docId) setLocalDocId(docId)
  }, [syncUrl, section, docId, localSection, localDocId, restringido, cargandoTecnico])

  useEffect(() => {
    const hash = location.hash.replace(/^#/, '')
    if (hash) {
      const id = decodeURIComponent(hash)
      const frame = window.requestAnimationFrame(() => {
        document.getElementById(id)?.scrollIntoView({ block: 'start' })
      })
      return () => window.cancelAnimationFrame(frame)
    }
    return undefined
  }, [docId, html, location.hash])

  function selectArticle(next: ManualArticle) {
    setQuery('')
    setMobileNavOpen(false)
    if (syncUrl) {
      navigate({
        pathname: MANUALES_ROUTE,
        search: `?seccion=${next.section}&doc=${encodeURIComponent(next.id)}`,
      })
      return
    }
    setLocalSection(next.section)
    setLocalDocId(next.id)
  }

  function selectSection(next: ManualSectionId) {
    const first = defaultManualId(visible.filter((a) => a.section === next), next)
    const target = first ? visible.find((a) => a.id === first) : undefined
    if (target) selectArticle(target)
  }

  function handleArticleClick(event: React.MouseEvent<HTMLElement>) {
    const anchor = (event.target as HTMLElement).closest('a')
    if (!anchor) return
    const href = anchor.getAttribute('href')
    if (!href) return
    if (/^(https?:|mailto:|tel:)/i.test(href)) return

    if (href.startsWith('#')) {
      event.preventDefault()
      document.getElementById(decodeURIComponent(href.slice(1)))?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      })
      return
    }

    let url: URL
    try {
      url = new URL(href, window.location.origin)
    } catch {
      return
    }
    if (url.pathname !== MANUALES_ROUTE && !href.startsWith('?doc=') && !href.startsWith('?seccion=')) {
      return
    }
    event.preventDefault()
    const docParam = url.searchParams.get('doc')
    const target = docParam ? visible.find((a) => a.id === docParam) : undefined
    if (target) {
      selectArticle(target)
      if (url.hash) {
        window.requestAnimationFrame(() => {
          document.getElementById(decodeURIComponent(url.hash.slice(1)))?.scrollIntoView({
            block: 'start',
          })
        })
      }
      return
    }
    if (docParam && !esManualPublico(docParam)) {
      setQuery('')
      setMobileNavOpen(false)
      if (syncUrl) {
        navigate({
          pathname: MANUALES_ROUTE,
          search: `?doc=${encodeURIComponent(docParam)}`,
        })
        return
      }
      setLocalDocId(docParam)
    }
  }

  if (sections.length === 0) {
    return (
      <div className="rounded border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
        No hay manuales disponibles.
      </div>
    )
  }

  return (
    <div className="flex flex-col border border-mtps-line bg-white lg:flex-row lg:items-start">
      <aside className="shrink-0 border-b border-mtps-line lg:w-72 lg:border-b-0 lg:border-r xl:w-80">
        <div className="space-y-3 px-3 pt-3 pb-2">
          {sections.length > 1 ? (
            <div className="flex flex-wrap gap-1">
              {sections.map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => selectSection(id)}
                  className={`px-2.5 py-1.5 text-sm ${
                    section === id
                      ? 'border-b-2 border-mtps-navy font-bold text-mtps-navy'
                      : 'text-slate-600 hover:text-mtps-navy'
                  }`}
                >
                  {MANUAL_SECTION_SHORT[id]}
                </button>
              ))}
            </div>
          ) : null}
          <label className="siac-field-label" htmlFor="manuales-buscar">
            Buscar
          </label>
          <input name="manualespanel-query"
            id="manuales-buscar"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Título o texto…"
            className="w-full border border-mtps-line bg-white px-3 py-2 text-sm outline-none focus:border-mtps-navy"
          />
          <button
            type="button"
            className="text-xs font-semibold text-mtps-navy underline lg:hidden"
            onClick={() => setMobileNavOpen((open) => !open)}
          >
            {mobileNavOpen ? 'Ocultar índice' : 'Mostrar índice'}
          </button>
        </div>
        <nav
          className={`space-y-1 px-2 pb-4 ${mobileNavOpen ? 'block' : 'hidden lg:block'}`}
          aria-label="Índice de manuales"
        >
          {filtered.map((item) => (
            <ArticleButton
              key={item.id}
              article={item}
              active={item.id === docId}
              onSelect={() => selectArticle(item)}
            />
          ))}
          {filtered.length === 0 ? (
            <p className="px-2.5 text-xs text-slate-500">Ningún documento coincide con «{query}».</p>
          ) : null}
          <p className="px-2.5 pt-2 text-[10px] text-slate-400">
            {sectionArticles.length} documentos
          </p>
        </nav>
      </aside>

      <div className="min-w-0 flex-1 px-4 py-4 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-mtps-navy/70">
            {section ? MANUAL_SECTION_LABELS[section] : 'Manuales'}
          </p>
          {article && !restringido && !cargandoTecnico ? (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={pdfGenerandoId !== null || wordGenerandoId !== null}
                onClick={() => void manejarDescargaWord(article)}
                className="inline-flex items-center gap-1.5 rounded border border-mtps-navy bg-white px-3 py-1.5 text-xs font-semibold text-mtps-navy transition hover:bg-mtps-mist disabled:opacity-60"
              >
                {wordGenerandoId === article.id ? 'Generando Word…' : 'Descargar Word (.docx)'}
              </button>
              <button
                type="button"
                disabled={pdfGenerandoId !== null || wordGenerandoId !== null}
                onClick={() => void manejarDescargaPdf(article)}
                className="inline-flex items-center gap-1.5 rounded border border-mtps-navy bg-mtps-navy px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-mtps-navy-mid disabled:opacity-60"
              >
                {pdfGenerandoId === article.id ? 'Generando PDF…' : 'Descargar PDF'}
              </button>
            </div>
          ) : null}
        </div>

        {manualesSupPdf.length > 0 ? (
          <div className="mt-3 rounded border border-mtps-line bg-mtps-mist/40 px-3 py-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-mtps-navy">
                Manuales de Supervisión disponibles en lectura, PDF y Word editable (.docx):
              </span>
              <div className="flex flex-wrap gap-2">
                {manualesSupPdf.map((supDoc) => {
                  const corto =
                    supDoc.id === ID_MANUAL_SUPERVISION
                      ? 'Supervisión General'
                      : '7 Módulos CC (QA · Coaching · Cumplimiento · PIP · Piso · Incidentes · Eval.)'
                  return (
                    <div key={supDoc.id} className="inline-flex items-center overflow-hidden rounded border border-mtps-line bg-white text-xs">
                      <button
                        type="button"
                        onClick={() => selectArticle(supDoc)}
                        className={`px-2.5 py-1 font-medium hover:bg-mtps-mist ${
                          docId === supDoc.id ? 'bg-mtps-navy/10 font-semibold text-mtps-navy' : 'text-mtps-ink'
                        }`}
                      >
                        {corto}
                      </button>
                      <button
                        type="button"
                        disabled={pdfGenerandoId !== null || wordGenerandoId !== null}
                        onClick={() => void manejarDescargaPdf(supDoc)}
                        className="border-l border-mtps-line bg-mtps-mist/60 px-2 py-1 font-semibold text-mtps-navy hover:bg-mtps-navy hover:text-white disabled:opacity-60"
                        title={`Descargar PDF: ${supDoc.title}`}
                      >
                        {pdfGenerandoId === supDoc.id ? '…' : 'PDF'}
                      </button>
                      <button
                        type="button"
                        disabled={pdfGenerandoId !== null || wordGenerandoId !== null}
                        onClick={() => void manejarDescargaWord(supDoc)}
                        className="border-l border-mtps-line bg-white px-2 py-1 font-semibold text-sky-900 hover:bg-sky-800 hover:text-white disabled:opacity-60"
                        title={`Descargar Word editable (.docx): ${supDoc.title}`}
                      >
                        {wordGenerandoId === supDoc.id ? '…' : 'Word (.docx)'}
                      </button>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        ) : null}

        {restringido ? (
          <div className="mt-4 rounded border border-mtps-line bg-mtps-mist/40 p-4 text-sm text-slate-700">
            Documento restringido
          </div>
        ) : cargandoTecnico ? (
          <div className="mt-4 rounded border border-mtps-line bg-mtps-mist/40 p-4 text-sm text-slate-700">
            Cargando documento…
          </div>
        ) : !article ? (
          <div className="mt-4 rounded border border-mtps-line bg-mtps-mist/40 p-4 text-sm text-slate-700">
            Documento no disponible.
          </div>
        ) : (
          <article className="mt-3">
            <p className="mb-3 break-all font-mono text-[11px] text-slate-400">docs/{article.id}</p>
            <div
              className="docs-prose"
              onClick={handleArticleClick}
              dangerouslySetInnerHTML={{ __html: html }}
            />
          </article>
        )}
      </div>
    </div>
  )
}
