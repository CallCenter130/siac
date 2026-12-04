import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { CATALOGO_NORMATIVA } from '../lib/catalogoNormativa'
import { loadCorpusNormativa } from '../lib/corpusNormativa'
import {
  FILTROS_BUSCADOR,
  buscarEnNormativa,
  etiquetaFuente,
  filtrarPorFuente,
  recorteCoincidencia,
  type CodigoNodo,
  type FuenteFiltro,
} from '../lib/parseCodigoTrabajo'
import { useNormativaSearch } from '../lib/useNormativaSearch'
import { FiltroVinetas } from './FiltroVinetas'
import { ModalHallazgoNormativa } from './ModalHallazgoNormativa'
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

export function BuscadorNormativaPanel({ syncUrl = false }: { syncUrl?: boolean }) {
  const { fuente: fuenteUrl, setFuente: setFuenteUrl } = useNormativaSearch()
  const [query, setQuery] = useState('')
  const [fuenteLocal, setFuenteLocal] = useState<FuenteFiltro>(fuenteUrl ?? 'todos')
  const fuente = (syncUrl ? fuenteUrl : null) ?? fuenteLocal
  const [activo, setActivo] = useState<string | null>(null)
  const [nodos, setNodos] = useState<CodigoNodo[]>([])
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const ultimaFuenteCargada = useRef<FuenteFiltro | null>(null)

  const asegurar = useCallback(async (filtro: FuenteFiltro) => {
    setCargando(true)
    setError(null)
    try {
      const data = await loadCorpusNormativa(filtro)
      setNodos(data)
      ultimaFuenteCargada.current = filtro
      return data
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo cargar la norma.')
      return [] as CodigoNodo[]
    } finally {
      setCargando(false)
    }
  }, [])

  function aplicarFuente(id: FuenteFiltro) {
    setFuenteLocal(id)
    setActivo(null)
    if (syncUrl) setFuenteUrl(id)
  }

  useEffect(() => {
    if (!syncUrl || !fuenteUrl) return
    setFuenteLocal(fuenteUrl)
    if (ultimaFuenteCargada.current === fuenteUrl) return
    setActivo(null)
    void asegurar(fuenteUrl)
  }, [syncUrl, fuenteUrl, asegurar])

  const visibles = useMemo(() => filtrarPorFuente(nodos, fuente), [nodos, fuente])
  const resultados = useMemo(() => buscarEnNormativa(visibles, query), [visibles, query])
  const hayTexto = nodos.length > 0
  const filtrando = hayTexto && query.trim().length > 0
  const seleccionado = resultados.find((r) => r.id === activo) ?? null
  const indiceSeleccionado = resultados.findIndex((r) => r.id === activo)
  const mostrados = resultados.slice(0, 120)

  async function ejecutarBusqueda() {
    if (!query.trim()) return
    await asegurar(fuente)
    setActivo(null)
  }

  function moverSeleccion(delta: -1 | 1) {
    if (indiceSeleccionado < 0) return
    const siguiente = Math.min(
      resultados.length - 1,
      Math.max(0, indiceSeleccionado + delta),
    )
    setActivo(resultados[siguiente]?.id ?? null)
  }

  function onBuscarTecla(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key !== 'Enter') return
    e.preventDefault()
    void ejecutarBusqueda()
  }

  async function abrirCatalogo(id: FuenteFiltro) {
    aplicarFuente(id)
    setQuery('')
    const data = await asegurar(id)
    setActivo(data.find((n) => n.kind === 'heading')?.id ?? data[0]?.id ?? null)
  }

  return (
    <div className="flex flex-col gap-3 text-black">
      {/* Bajo el menú de pestañas, encima del área blanca */}
      <div className="border border-mtps-line bg-white px-3 py-2.5 sm:px-4">
        <label className="siac-field-label text-[15.5px] text-black" htmlFor="buscador-normativa">
          Buscar en normativas
        </label>
        <div className="mt-1 flex flex-col gap-2 sm:flex-row sm:items-stretch">
          <input name="buscadornormativapanel-query"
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
            className="shrink-0 border border-mtps-line bg-white px-4 py-2 text-[15.5px] font-semibold text-black hover:bg-mtps-mist sm:min-w-[6.5rem]"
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

      <div className="flex flex-col gap-3 lg:flex-row lg:items-start">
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
                <ul className="space-y-2">
                  {mostrados.map((h, i) => (
                    <li key={`${h.id}-${i}`}>
                      <button
                        type="button"
                        onClick={() => setActivo(h.id)}
                        className={`block w-full border px-3 py-2.5 text-left text-[15.5px] text-black hover:border-black/40 ${
                          activo === h.id
                            ? 'border-black bg-mtps-mist/80'
                            : 'border-mtps-line bg-white'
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
                  mostrarFuente={fuente === 'todos' || fuente === 'isss2019'}
                />
              ))
            )}
          </div>
        </div>

        <aside className="flex w-full shrink-0 flex-col border border-mtps-line bg-white lg:sticky lg:top-[10.5rem] lg:max-h-[calc(100vh-12.5rem)] lg:w-80">
          <div className="border-b border-mtps-line p-3">
            <p className="siac-field-label text-[15.5px] text-black">Filtrar instrumento</p>
            <FiltroVinetas
              opciones={FILTROS_BUSCADOR}
              valor={fuente}
              onChange={(id) => {
              aplicarFuente(id)
              }}
              ariaLabel="Filtrar instrumento"
            />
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

      {filtrando && seleccionado && indiceSeleccionado >= 0 ? (
        <ModalHallazgoNormativa
          hallazgo={seleccionado}
          query={query}
          indice={indiceSeleccionado}
          total={resultados.length}
          onAnterior={() => moverSeleccion(-1)}
          onSiguiente={() => moverSeleccion(1)}
          onCerrar={() => setActivo(null)}
        />
      ) : null}
    </div>
  )
}
