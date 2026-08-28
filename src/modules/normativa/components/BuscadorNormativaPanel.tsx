import { useCallback, useMemo, useState, type KeyboardEvent, type ReactNode } from 'react'
import { CATALOGO_NORMATIVA, tituloFuente } from '../lib/catalogoNormativa'
import { loadCorpusNormativa } from '../lib/corpusNormativa'
import {
  FILTROS_BUSCADOR,
  buscarEnNormativa,
  etiquetaFuente,
  filtrarPorFuente,
  recorteCoincidencia,
  type CodigoNodo,
  type FuenteFiltro,
  type HallazgoNormativa,
} from '../lib/parseCodigoTrabajo'
import { FiltroVinetas } from './FiltroVinetas'
import { NormaBloque } from './NormativaLector'

function resaltar(texto: string, query: string): ReactNode {
  const q = query.trim()
  if (!q) return texto
  const esc = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')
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
    ),
  )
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

export function BuscadorNormativaPanel() {
  const [query, setQuery] = useState('')
  const [fuente, setFuente] = useState<FuenteFiltro>('todos')
  const [activo, setActivo] = useState<string | null>(null)
  const [nodos, setNodos] = useState<CodigoNodo[]>([])
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const asegurar = useCallback(async (filtro: FuenteFiltro) => {
    setCargando(true)
    setError(null)
    try {
      const data = await loadCorpusNormativa(filtro)
      setNodos(data)
      return data
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo cargar la norma.')
      return [] as CodigoNodo[]
    } finally {
      setCargando(false)
    }
  }, [])

  const visibles = useMemo(() => filtrarPorFuente(nodos, fuente), [nodos, fuente])
  const resultados = useMemo(() => buscarEnNormativa(visibles, query), [visibles, query])
  const hayTexto = nodos.length > 0
  const filtrando = hayTexto && query.trim().length > 0
  const seleccionado = resultados.find((r) => r.id === activo) ?? null
  const mostrados = resultados.slice(0, 120)

  async function ejecutarBusqueda() {
    if (!query.trim()) return
    const data = await asegurar(fuente)
    const hallados = buscarEnNormativa(filtrarPorFuente(data, fuente), query)
    if (hallados[0]) setActivo(hallados[0].id)
  }

  function onBuscarTecla(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key !== 'Enter') return
    e.preventDefault()
    void ejecutarBusqueda()
  }

  async function abrirCatalogo(id: FuenteFiltro) {
    setFuente(id)
    setQuery('')
    const data = await asegurar(id)
    setActivo(data.find((n) => n.kind === 'heading')?.id ?? data[0]?.id ?? null)
  }

  return (
    <div className="flex flex-col gap-3 text-black lg:flex-row lg:items-start">
      <div className="min-h-[28rem] min-w-0 flex-1 overflow-y-auto border border-mtps-line bg-mtps-paper lg:max-h-[calc(100vh-14rem)]">
        <header className="sticky top-0 z-10 border-b border-mtps-line bg-mtps-paper/95 px-4 py-3 backdrop-blur-sm">
          <p className={tx.kicker}>Todas las normas vigentes</p>
          <h2 className={tx.title}>Buscador</h2>
          <p className={tx.disc}>
            Palabra u oración en {CATALOGO_NORMATIVA.map((c) => c.label).join(', ')}. El archivo se
            descarga solo al pulsar Buscar o un título del índice.
          </p>
        </header>

        <div className="space-y-3 px-4 py-4 sm:px-6">
          {cargando ? (
            <p className={tx.body}>Cargando norma…</p>
          ) : error ? (
            <p className={tx.body}>{error}</p>
          ) : !hayTexto ? (
            <p className={tx.body}>
              La pantalla queda vacía hasta que pulse Buscar o un título del índice a la derecha.
            </p>
          ) : filtrando && resultados.length === 0 ? (
            <p className={tx.body}>
              Sin coincidencias. Pruebe otra frase, el número de artículo o cambie el filtro.
            </p>
          ) : filtrando ? (
            <>
              {seleccionado ? <HallazgoCompleto hallazgo={seleccionado} query={query} /> : null}
              <ul className="space-y-2">
                {mostrados.map((h, i) => (
                  <li key={`${h.id}-${i}`}>
                    <button
                      type="button"
                      onClick={() => setActivo(h.id)}
                      className={`block w-full border px-3 py-2.5 text-left text-[15.5px] text-black hover:border-black/40 ${
                        activo === h.id ? 'border-black bg-mtps-mist/80' : 'border-mtps-line bg-white'
                      }`}
                    >
                      <p className="text-[12.5px] font-semibold uppercase tracking-wide text-black">
                        {etiquetaFuente(h.fuente)}
                        {h.num ? ` · Art. ${h.num}` : null}
                      </p>
                      <p className="mt-0.5 font-semibold text-black">{h.titulo}</p>
                      <p className="mt-1 text-[13.5px] leading-relaxed text-black">
                        {resaltar(recorteCoincidencia(h.body ?? '', query), query)}
                      </p>
                    </button>
                  </li>
                ))}
              </ul>
              {resultados.length > mostrados.length ? (
                <p className={tx.tiny}>
                  Mostrando {mostrados.length} de {resultados.length}. Afine la frase o el filtro.
                </p>
              ) : null}
            </>
          ) : (
            visibles.map((n, i) => (
              <NormaBloque
                key={`${n.id}-${i}`}
                nodo={n}
                query=""
                activo={activo === n.id}
                mostrarFuente={fuente === 'todos'}
              />
            ))
          )}
        </div>
      </div>

      <aside className="flex w-full shrink-0 flex-col border border-mtps-line bg-white lg:sticky lg:top-[10.5rem] lg:max-h-[calc(100vh-12.5rem)] lg:w-80">
        <div className="border-b border-mtps-line p-3">
          <label className="siac-field-label text-[15.5px] text-black" htmlFor="buscador-normativa">
            Buscar en normativas
          </label>
          <FiltroVinetas
            opciones={FILTROS_BUSCADOR}
            valor={fuente}
            onChange={(id) => {
              setFuente(id)
              setActivo(null)
            }}
            ariaLabel="Filtrar instrumento"
          />
          <div className="flex gap-1">
            <input
              id="buscador-normativa"
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                setActivo(null)
              }}
              onKeyDown={onBuscarTecla}
              placeholder="Palabra u oración…"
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
          ) : filtrando ? (
            <p className="mt-1.5 text-[12.5px] text-black">
              {resultados.length === 0
                ? 'Sin coincidencias.'
                : `${resultados.length} resultado${resultados.length === 1 ? '' : 's'}`}
            </p>
          ) : (
            <p className="mt-1.5 text-[12.5px] text-black">Ej. vacaciones, EPP, «periodo de prueba»</p>
          )}
        </div>
        <nav className="min-h-0 flex-1 overflow-y-auto py-2" aria-label="Índice de normas">
          <ul>
            {CATALOGO_NORMATIVA.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => void abrirCatalogo(item.id)}
                  className={`block w-full px-3 py-1.5 text-left text-black hover:bg-mtps-mist ${
                    fuente === item.id && hayTexto ? 'bg-mtps-mist' : ''
                  }`}
                >
                  <span className="block text-[11.5px] font-bold tracking-wide">{item.label}</span>
                  <span className="block text-[13.5px] font-semibold leading-snug">{item.titulo}</span>
                </button>
              </li>
            ))}
          </ul>
        </nav>
      </aside>
    </div>
  )
}

function HallazgoCompleto({ hallazgo, query }: { hallazgo: HallazgoNormativa; query: string }) {
  const paras = (hallazgo.body ?? '').split('\n').filter(Boolean)
  return (
    <article className="border border-black/30 bg-white px-4 py-3 text-black">
      <p className="text-[12.5px] font-semibold uppercase tracking-wide text-black">
        {etiquetaFuente(hallazgo.fuente)}
        {tituloFuente(hallazgo.fuente) ? ` · ${tituloFuente(hallazgo.fuente)}` : null}
      </p>
      <h3 className="mt-1 font-display text-[17.5px] font-bold text-black">{hallazgo.titulo}</h3>
      <div className="mt-2 space-y-2 text-[15.5px] leading-relaxed text-black">
        {paras.map((p, i) => (
          <p key={i} className={p.startsWith('- ') ? 'pl-4' : undefined}>
            {resaltar(p.replace(/^-\s*/, ''), query)}
          </p>
        ))}
      </div>
    </article>
  )
}
