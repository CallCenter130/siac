import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import {
  buscarEnNormativa,
  etiquetaFuente,
  filtrarPorFuente,
  foldQuery,
  indiceDesdeNodos,
  type CodigoNodo,
  type FuenteFiltro,
} from '../lib/parseCodigoTrabajo'
import { useNormativaSearch } from '../lib/useNormativaSearch'
import { FiltroVinetas } from './FiltroVinetas'

function snippet(body: string, query: string, max = 140): string {
  const texto = body ?? ''
  const q = foldQuery(query).trim()
  const hay = foldQuery(texto)
  if (!q) return texto.slice(0, max)
  const i = hay.indexOf(q)
  if (i < 0) return texto.slice(0, max) + (texto.length > max ? '…' : '')
  const start = Math.max(0, i - 24)
  const end = Math.min(texto.length, i + q.length + 80)
  return `${start > 0 ? '…' : ''}${texto.slice(start, end)}${end < texto.length ? '…' : ''}`
}

function resaltar(texto: string, query: string): ReactNode {
  const q = query.trim()
  if (!q) return texto
  const esc = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const re = new RegExp(`(${esc})`, 'gi')
  const parts = texto.split(re)
  if (parts.length === 1) return texto
  return parts.map((p, i) =>
    i % 2 === 1 ? (
      <mark key={i} className="rounded-sm bg-amber-200 px-0.5 text-inherit">
        {p}
      </mark>
    ) : (
      p
    )
  )
}

function nivelPad(level: number): string {
  if (level <= 1) return 'pl-2'
  if (level === 2) return 'pl-4'
  if (level === 3) return 'pl-6'
  return 'pl-8'
}

const tx = {
  kicker: 'text-[11.5px] font-semibold uppercase tracking-wider text-black',
  title: 'font-display text-[19.5px] font-bold text-black',
  disc: 'mt-0.5 text-[13.5px] text-black',
  body: 'text-[15.5px] leading-relaxed text-black',
  small: 'text-[13.5px] text-black',
  tiny: 'text-[12.5px] text-black',
  input: 'w-full border border-mtps-line bg-white px-3 py-2 text-[15.5px] text-black',
}

export type NormativaLectorProps = {
  cargar: (filtro: FuenteFiltro) => Promise<CodigoNodo[]>
  kicker: string
  titulo: string
  disclaimer: string
  buscarId: string
  buscarLabel: string
  placeholder: string
  ejemplos: string
  filtros?: { id: FuenteFiltro; label: string }[]
  indiceCorto?: { id: FuenteFiltro; label: string }[]
}

export function NormativaLector({
  cargar,
  kicker,
  titulo,
  disclaimer,
  buscarId,
  buscarLabel,
  placeholder,
  ejemplos,
  filtros,
  indiceCorto,
}: NormativaLectorProps) {
  const lectorRef = useRef<HTMLDivElement>(null)
  const { fuente: fuenteUrl, setFuente: setFuenteUrl } = useNormativaSearch()
  const [query, setQuery] = useState('')
  const [activo, setActivo] = useState<string | null>(null)
  const [fuenteLocal, setFuenteLocal] = useState<FuenteFiltro>(fuenteUrl ?? 'todos')
  const fuente = fuenteUrl ?? fuenteLocal
  const [nodos, setNodos] = useState<CodigoNodo[]>([])
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const mostrarFiltroFuentes = Boolean(filtros?.length)
  const stubs = indiceCorto ?? filtros?.filter((f) => f.id !== 'todos') ?? []

  const ultimaFuenteCargada = useRef<FuenteFiltro | null>(null)
  const asegurar = useCallback(
    async (filtro: FuenteFiltro) => {
      setCargando(true)
      setError(null)
      try {
        const data = await cargar(filtro)
        setNodos(data)
        ultimaFuenteCargada.current = filtro
        return data
      } catch (e) {
        setError(e instanceof Error ? e.message : 'No se pudo cargar la norma.')
        return []
      } finally {
        setCargando(false)
      }
    },
    [cargar],
  )

  useEffect(() => {
    if (!fuenteUrl) return
    setFuenteLocal(fuenteUrl)
    if (ultimaFuenteCargada.current === fuenteUrl) return
    setActivo(null)
    void asegurar(fuenteUrl)
  }, [fuenteUrl, asegurar])

  const visibles = useMemo(
    () => (mostrarFiltroFuentes ? filtrarPorFuente(nodos, fuente) : nodos),
    [nodos, mostrarFiltroFuentes, fuente],
  )
  const indice = useMemo(() => indiceDesdeNodos(visibles), [visibles])
  const resultados = useMemo(() => buscarEnNormativa(visibles, query), [visibles, query])
  const buscando = query.trim().length > 0
  const fuentesEnVista = useMemo(() => {
    const s = new Set<string>()
    for (const n of visibles) {
      if (n.fuente) s.add(n.fuente)
    }
    return s.size
  }, [visibles])
  const mostrarBadge = mostrarFiltroFuentes && (fuente === 'todos' || fuentesEnVista > 1)
  const hayTexto = nodos.length > 0
  const listaPintada = buscando
    ? visibles.filter((n) => resultados.some((r) => r.id === n.id) || n.id === activo)
    : visibles
  const indiceActivo = resultados.findIndex((r) => r.id === activo)

  function irA(id: string) {
    setActivo(id)
    requestAnimationFrame(() => {
      const root = lectorRef.current
      const el = root?.querySelector<HTMLElement>(`#${CSS.escape(id)}`)
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    })
  }

  function moverResultado(delta: -1 | 1) {
    if (!resultados.length) return
    const actual = indiceActivo >= 0 ? indiceActivo : 0
    const siguiente = Math.min(resultados.length - 1, Math.max(0, actual + delta))
    const hallazgo = resultados[siguiente]
    if (hallazgo) irA(hallazgo.id)
  }

  async function ejecutarBusqueda() {
    if (!query.trim()) return
    const data = await asegurar(fuente)
    const hallados = buscarEnNormativa(
      mostrarFiltroFuentes ? filtrarPorFuente(data, fuente) : data,
      query,
    )
    if (hallados[0]) irA(hallados[0].id)
  }

  async function onBuscarTecla(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key !== 'Enter') return
    e.preventDefault()
    await ejecutarBusqueda()
  }

  function onQuery(value: string) {
    setQuery(value)
    setActivo(null)
  }

  function elegirFuente(id: FuenteFiltro) {
    setFuenteLocal(id)
    setActivo(null)
    setFuenteUrl(id)
    if (id !== 'todos') void asegurar(id)
  }

  async function elegirIndice(id: string, filtro?: FuenteFiltro) {
    let data = nodos
    if (filtro && filtro !== 'todos') {
      setFuenteLocal(filtro)
      setFuenteUrl(filtro)
      data = await asegurar(filtro)
    } else if (data.length === 0) {
      data = await asegurar(fuente)
    }
    const dest =
      data.find((n) => n.id === id)?.id ??
      data.find((n) => n.kind === 'heading')?.id ??
      data[0]?.id
    if (dest) irA(dest)
  }

  const filtrando = hayTexto && query.trim().length > 0

  return (
    <div className="flex flex-col gap-3 text-black lg:flex-row lg:items-start">
      <div
        ref={lectorRef}
        className="min-h-[28rem] min-w-0 flex-1 overflow-y-auto border border-mtps-line bg-mtps-paper lg:max-h-[calc(100vh-14rem)]"
      >
        <header className="sticky top-0 z-10 border-b border-mtps-line bg-mtps-paper/95 px-4 py-3 backdrop-blur-sm">
          <p className={tx.kicker}>{kicker}</p>
          <h2 className={tx.title}>{titulo}</h2>
          <p className={tx.disc}>{disclaimer}</p>
        </header>

        <div className="space-y-4 px-4 py-4 sm:px-6">
          {cargando ? (
            <p className={tx.body}>Cargando norma…</p>
          ) : error ? (
            <p className={tx.body}>{error}</p>
          ) : !hayTexto ? (
            <p className={tx.body}>
              La pantalla queda vacía hasta que pulse Buscar o un título del índice a la derecha.
              Así el archivo de la norma no se descarga al abrir el tab.
            </p>
          ) : filtrando && listaPintada.length === 0 ? (
            <p className={tx.body}>Sin coincidencias. Pruebe otra frase o el número de artículo.</p>
          ) : (
            listaPintada.map((n, i) => {
              const esActivo = activo === n.id
              return (
                <div key={`${n.id}-${i}`} className="relative">
                  <NormaBloque
                    nodo={n}
                    query={buscando ? query : ''}
                    activo={esActivo}
                    mostrarFuente={mostrarBadge}
                  />
                  {buscando && esActivo && indiceActivo >= 0 ? (
                    <div
                      className="absolute right-2 top-2 z-20 flex items-center gap-1 rounded-full border border-mtps-navy/30 bg-white/95 p-1 shadow-lg backdrop-blur-sm"
                      role="group"
                      aria-label="Navegar coincidencias"
                    >
                      <span className="px-2 text-[12.5px] font-semibold text-mtps-navy">
                        {indiceActivo + 1} de {resultados.length}
                      </span>
                      <button
                        type="button"
                        onClick={() => moverResultado(-1)}
                        disabled={indiceActivo === 0}
                        className="grid h-8 w-8 place-items-center rounded-full text-lg font-bold text-mtps-navy hover:bg-mtps-mist disabled:cursor-not-allowed disabled:opacity-30"
                        aria-label="Coincidencia anterior"
                        title="Coincidencia anterior"
                      >
                        ←
                      </button>
                      <button
                        type="button"
                        onClick={() => moverResultado(1)}
                        disabled={indiceActivo === resultados.length - 1}
                        className="grid h-8 w-8 place-items-center rounded-full bg-mtps-navy text-lg font-bold text-white hover:bg-mtps-navy/90 disabled:cursor-not-allowed disabled:opacity-30"
                        aria-label="Siguiente coincidencia"
                        title="Siguiente coincidencia"
                      >
                        →
                      </button>
                    </div>
                  ) : null}
                </div>
              )
            })
          )}
        </div>
      </div>

      <aside className="flex w-full shrink-0 flex-col border border-mtps-line bg-white lg:sticky lg:top-[10.5rem] lg:max-h-[calc(100vh-12.5rem)] lg:w-80">
        <div className="border-b border-mtps-line p-3">
          <label className="siac-field-label text-[15.5px] text-black" htmlFor={buscarId}>
            {buscarLabel}
          </label>
          {mostrarFiltroFuentes && filtros ? (
            <FiltroVinetas
              opciones={filtros}
              valor={fuente}
              onChange={elegirFuente}
              ariaLabel="Filtrar instrumento"
            />
          ) : null}
          <div className="flex gap-1">
            <input name="normativalector-query"
              id={buscarId}
              type="search"
              value={query}
              onChange={(e) => onQuery(e.target.value)}
              onKeyDown={(e) => void onBuscarTecla(e)}
              placeholder={placeholder}
              className={tx.input}
              autoComplete="off"
            />
            <button
              type="button"
              onClick={() => void ejecutarBusqueda()}
              className="shrink-0 border border-mtps-line bg-white px-3 py-2 text-[15.5px] font-semibold text-black hover:bg-mtps-mist"
            >
              Buscar
            </button>
          </div>
          {cargando ? (
            <p className="mt-1.5 text-[12.5px] text-black">Descargando…</p>
          ) : buscando ? (
            <p className="mt-1.5 text-[12.5px] text-black">
              {resultados.length === 0
                ? 'Sin coincidencias.'
                : `${resultados.length} resultado${resultados.length === 1 ? '' : 's'}`}
            </p>
          ) : (
            <p className="mt-1.5 text-[12.5px] text-black">{ejemplos}</p>
          )}
        </div>

        <nav
          className="min-h-0 flex-1 overflow-y-auto py-2"
          aria-label={filtrando ? 'Resultados de búsqueda' : 'Índice'}
        >
          {filtrando ? (
            resultados.length === 0 ? (
              <p className="px-3 py-2 text-[13.5px] text-black">
                Pruebe con el número de artículo o un término más corto.
              </p>
            ) : (
              <ul>
                {resultados.slice(0, 80).map((h, i) => (
                  <li key={`${h.id}-r-${i}`}>
                    <button
                      type="button"
                      onClick={() => irA(h.id)}
                      className={`block w-full px-3 py-2 text-left text-[13.5px] text-black hover:bg-mtps-mist ${
                        activo === h.id ? 'bg-mtps-mist font-semibold' : ''
                      }`}
                    >
                      <span className="font-semibold">
                        {mostrarBadge && h.fuente ? `${etiquetaFuente(h.fuente)} · ` : null}
                        {h.num ? `Art. ${h.num}` : h.titulo}
                      </span>
                      <span className="mt-0.5 block font-normal leading-snug text-black">
                        {snippet(h.body ?? '', query)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )
          ) : hayTexto ? (
            <ul>
              {indice.map((item, i) => (
                <li key={`${item.id}-i-${i}`}>
                  <button
                    type="button"
                    onClick={() => void elegirIndice(item.id, item.fuente)}
                    className={`block w-full py-1.5 pr-3 text-left text-black hover:bg-mtps-mist ${nivelPad(item.level)} ${
                      activo === item.id ? 'bg-mtps-mist font-semibold' : ''
                    } ${item.level === 1 ? 'text-[13.5px] font-semibold uppercase tracking-wide' : 'text-[12.5px] leading-snug'}`}
                  >
                    {mostrarBadge && item.fuente && item.level === 1 ? (
                      <span className="mr-1 text-[11.5px] font-bold">{etiquetaFuente(item.fuente)}</span>
                    ) : null}
                    {item.label}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <ul>
              {stubs.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => void elegirIndice(`${item.id}-portada`, item.id)}
                    className="block w-full px-3 py-1.5 text-left text-[13.5px] font-semibold leading-snug text-black hover:bg-mtps-mist"
                  >
                    {item.label}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </nav>
      </aside>
    </div>
  )
}

export function NormaBloque({
  nodo,
  query,
  activo,
  mostrarFuente,
}: {
  nodo: CodigoNodo
  query: string
  activo: boolean
  mostrarFuente: boolean
}) {
  const ring = activo ? 'ring-2 ring-mtps-navy/40' : ''
  const cuerpo = nodo.kind === 'article' || nodo.kind === 'prose' ? (nodo.body ?? '') : ''

  if (nodo.kind === 'heading') {
    const Tag = (nodo.level === 1 ? 'h3' : nodo.level === 2 ? 'h4' : 'h5') as 'h3' | 'h4' | 'h5'
    return (
      <Tag
        id={nodo.id}
        className={`scroll-mt-4 font-display font-bold uppercase tracking-wide text-black ${
          nodo.level === 1 ? 'text-[17.5px]' : 'text-[15.5px]'
        } ${ring}`}
      >
        {mostrarFuente && nodo.fuente && nodo.level === 1 ? (
          <span className="mr-2 text-[11.5px] font-semibold tracking-wider">{etiquetaFuente(nodo.fuente)}</span>
        ) : null}
        {nodo.label}
      </Tag>
    )
  }

  if (nodo.kind === 'article') {
    const paras = cuerpo.split('\n').filter(Boolean)
    return (
      <article
        id={nodo.id}
        className={`scroll-mt-4 border border-mtps-line/80 bg-white px-3 py-3 ${ring}`}
      >
        <h6 className="text-[15.5px] font-bold text-black">
          {mostrarFuente && nodo.fuente ? (
            <span className="mr-2 text-[11.5px] font-semibold uppercase tracking-wide">
              {etiquetaFuente(nodo.fuente)}
            </span>
          ) : null}
          Art. {nodo.num}
        </h6>
        <div className="mt-1 space-y-2 text-[15.5px] leading-relaxed text-black">
          {paras.map((p, i) => (
            <p key={i} className={p.startsWith('- ') ? 'pl-4' : undefined}>
              {resaltar(p.replace(/^-\s*/, ''), query)}
            </p>
          ))}
        </div>
      </article>
    )
  }

  if (nodo.kind !== 'prose') return null
  const paras = cuerpo.split('\n').filter(Boolean)
  return (
    <div id={nodo.id} className={`scroll-mt-4 space-y-2 text-[13.5px] leading-relaxed text-black ${ring}`}>
      {paras.map((p, i) => (
        <p key={i} className={p.startsWith('- ') ? 'pl-4' : undefined}>
          {resaltar(p.replace(/^-\s*/, ''), query)}
        </p>
      ))}
    </div>
  )
}
