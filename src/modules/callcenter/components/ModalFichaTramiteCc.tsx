import { useEffect, useId, useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { vinculoDeTramite, type VinculoTramite } from '../lib/vinculoTramiteNormativa'
import { useKbFichasCc } from '../hooks/useTramitesCatalogoCc'
import { useListasMaestras } from '@/modules/mantenimiento/hooks/useCatalog'
import { loadCorpusNormativa } from '@/modules/normativa/lib/corpusNormativa'
import {
  articulosDesdeNodos,
  buscarEnNormativa,
  etiquetaFuente,
  filtrarPorFuente,
  recorteCoincidencia,
  type CodigoNodo,
  type HallazgoNormativa,
} from '@/modules/normativa/lib/parseCodigoTrabajo'
import { ModalHallazgoNormativa } from '@/modules/normativa/components/ModalHallazgoNormativa'

type Modo = 'tramite' | 'normativa'

type Props = {
  modo: Modo
  codigo: string
  nombre: string
  onCerrar: () => void
}

function Overlay({
  title,
  children,
  onCerrar,
}: {
  title: string
  children: ReactNode
  onCerrar: () => void
}) {
  const titleId = useId()
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={onCerrar}
    >
      <div
        className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-lg border border-mtps-line bg-white shadow-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-mtps-line px-4 py-3">
          <h2 id={titleId} className="text-sm font-semibold text-mtps-navy">
            {title}
          </h2>
          <button
            type="button"
            className="rounded border border-mtps-line px-2 py-1 text-xs font-medium text-slate-700 hover:bg-mtps-mist/40"
            onClick={onCerrar}
          >
            Cerrar
          </button>
        </div>
        <div className="overflow-y-auto px-4 py-3 text-sm text-slate-800">{children}</div>
      </div>
    </div>
  )
}

function FuenteVinculo({ v }: { v: VinculoTramite }) {
  if (v.fuenteKb) {
    const ids = v.fichasKbIds || []
    return (
      <div className="mb-4 rounded border border-emerald-200 bg-emerald-50 px-3 py-2 text-[13px] text-emerald-950">
        <p className="font-medium">Fuente: Catálogo de Conocimiento (ficha publicada VIGENTE)</p>
        {ids.length ? (
          <p className="mt-1 font-mono text-xs">
            Ficha{ids.length > 1 ? 's' : ''}: {ids.join(' · ')}
            {' · '}
            <Link to="/conocimiento" className="font-sans font-medium underline hover:text-emerald-800">
              Abrir Conocimiento
            </Link>
          </p>
        ) : null}
      </div>
    )
  }
  if (v.servicios.length) {
    return (
      <div className="mb-4 rounded border border-slate-200 bg-slate-50 px-3 py-2 text-[13px] text-slate-700">
        <p>
          Fuente: catálogo misional julio 2025 (respaldo). Para usar Conocimiento, publique la ficha
          como VIGENTE con operativo 130 y metadatos #OP130# en listas.
        </p>
      </div>
    )
  }
  return null
}

const PALABRAS_BUSQUEDA_OMITIR = new Set([
  'para',
  'como',
  'sobre',
  'desde',
  'hasta',
  'entre',
  'solicitud',
  'tramite',
  'motivo',
  'consulta',
])

/** Consultas ordenadas: etiqueta seleccionada, singular simple y nombres de fichas vinculadas. */
function consultasTextoNormativa(v: VinculoTramite): string[] {
  const out: string[] = []
  const seen = new Set<string>()

  function add(raw: string) {
    const q = String(raw || '')
      .replace(/\([^)]*\)/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
    const key = q.toLocaleLowerCase('es')
    if (q.length < 3 || seen.has(key)) return
    seen.add(key)
    out.push(q)
  }

  function addVariantes(raw: string) {
    add(raw)
    const palabras = String(raw || '').trim().split(/\s+/)
    const singular = palabras
      .map((p) => (/[^s]s$/i.test(p) ? p.slice(0, -1) : p))
      .join(' ')
    add(singular)
    if (palabras.length > 1) {
      for (const palabra of palabras) {
        const limpia = palabra.replace(/[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/g, '')
        if (
          limpia.length >= 5 &&
          !PALABRAS_BUSQUEDA_OMITIR.has(limpia.toLocaleLowerCase('es'))
        ) {
          add(limpia)
        }
      }
    }
  }

  addVariantes(v.nombre)
  for (const servicio of v.servicios.slice(0, 6)) addVariantes(servicio.nombre)
  return out.slice(0, 16)
}

function CuerpoTramite({ v }: { v: VinculoTramite }) {
  if (v.sinFichaMotivo) {
    return (
      <>
        <FuenteVinculo v={v} />
        <p className="text-slate-700">
          {v.sinFichaMotivo} No se muestran indicaciones inventadas.
        </p>
      </>
    )
  }
  return (
    <div className="space-y-5">
      <FuenteVinculo v={v} />
      {v.servicios.map((s) => (
        <section key={`${s.dir}-${s.num}`} className="space-y-2 border-b border-mtps-line/70 pb-4 last:border-0">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-mtps-navy/80">
            {s.dir} · servicio {s.num}
          </p>
          <h3 className="font-semibold text-mtps-navy">{s.nombre}</h3>
          {s.descripcion ? <p className="whitespace-pre-wrap leading-relaxed">{s.descripcion}</p> : null}
          {s.usuario ? (
            <p>
              <span className="font-medium">Dirigido a:</span> {s.usuario}
            </p>
          ) : null}
          {s.modalidad ? (
            <p>
              <span className="font-medium">Modalidad:</span> {s.modalidad}
            </p>
          ) : null}
          {s.tiempoRespuesta ? (
            <p>
              <span className="font-medium">Plazo / tiempo:</span> {s.tiempoRespuesta}
            </p>
          ) : null}
          {s.requisitos.length ? (
            <div>
              <p className="font-medium">Requisitos / indicaciones</p>
              <ul className="mt-1 list-disc space-y-1 pl-5">
                {s.requisitos.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            </div>
          ) : null}
          {s.procesoTexto ? (
            <div>
              <p className="font-medium">Proceso</p>
              <p className="mt-1 whitespace-pre-wrap leading-relaxed">{s.procesoTexto}</p>
            </div>
          ) : null}
          {s.telefono || s.correo ? (
            <p className="text-xs text-slate-600">
              {s.telefono ? `Tel. ${s.telefono}` : ''}
              {s.telefono && s.correo ? ' · ' : ''}
              {s.correo || ''}
            </p>
          ) : null}
        </section>
      ))}
    </div>
  )
}

function BotonHallazgo({
  hallazgo,
  consulta,
  onClick,
}: {
  hallazgo: HallazgoNormativa
  consulta: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="block w-full border border-mtps-line/80 bg-white px-3 py-2 text-left hover:border-mtps-navy/50 hover:bg-mtps-mist/30"
    >
      <p className="text-xs font-semibold uppercase text-mtps-navy">
        {etiquetaFuente(hallazgo.fuente)}
        {hallazgo.num ? ` · Art. ${hallazgo.num}` : ''}
      </p>
      <p className="mt-1 font-medium">{hallazgo.titulo}</p>
      <p className="mt-1 whitespace-pre-wrap leading-relaxed">
        {recorteCoincidencia(hallazgo.body, consulta)}
      </p>
      <span className="mt-2 inline-block text-xs font-semibold text-mtps-navy">
        Leer texto completo →
      </span>
    </button>
  )
}

function CuerpoNormativa({ v }: { v: VinculoTramite }) {
  const [estado, setEstado] = useState<'carga' | 'ok' | 'error'>('carga')
  const [nodos, setNodos] = useState<CodigoNodo[]>([])
  const [error, setError] = useState('')
  const [lecturaId, setLecturaId] = useState<string | null>(null)

  useEffect(() => {
    let vivo = true
    setEstado('carga')
    loadCorpusNormativa('todos')
      .then((n) => {
        if (!vivo) return
        setNodos(n)
        setEstado('ok')
      })
      .catch((e: unknown) => {
        if (!vivo) return
        setError(e instanceof Error ? e.message : String(e))
        setEstado('error')
      })
    return () => {
      vivo = false
    }
  }, [v.codigo])

  const resueltos = useMemo(() => {
    if (!nodos.length) return [] as Array<{ cita: (typeof v.citas)[0]; nodo: CodigoNodo }>
    const arts = articulosDesdeNodos(nodos)
    const out: Array<{ cita: (typeof v.citas)[0]; nodo: CodigoNodo }> = []
    const seen = new Set<string>()
    for (const cita of v.citasEnCorpus) {
      if (!cita.fuente || !cita.articulo) continue
      const hit = arts.find(
        (a) => a.fuente === cita.fuente && a.num.toLowerCase() === cita.articulo.toLowerCase()
      )
      if (hit && !seen.has(hit.id)) {
        seen.add(hit.id)
        out.push({ cita, nodo: hit })
      }
    }
    return out
  }, [nodos, v.citasEnCorpus])

  const busquedaInstrumento = useMemo(() => {
    if (!nodos.length) return [] as HallazgoNormativa[]
    const q = v.servicios[0]?.nombre || v.nombre
    const hallados: HallazgoNormativa[] = []
    const seen = new Set<string>()
    for (const cita of v.citasEnCorpus) {
      if (!cita.fuente || cita.articulo) continue
      const extra = buscarEnNormativa(filtrarPorFuente(nodos, cita.fuente), q).slice(0, 4)
      for (const h of extra) {
        if (seen.has(h.id)) continue
        seen.add(h.id)
        hallados.push(h)
      }
    }
    return hallados
  }, [nodos, v.citasEnCorpus, v.servicios, v.nombre])

  const busquedaTexto = useMemo(() => {
    if (!nodos.length) {
      return {
        consultas: [] as string[],
        total: 0,
        hallazgos: [] as Array<{ hallazgo: HallazgoNormativa; consulta: string }>,
      }
    }
    const consultas = consultasTextoNormativa(v)
    const vistos = new Set([
      ...resueltos.map((r) => r.nodo.id),
      ...busquedaInstrumento.map((h) => h.id),
    ])
    const hallazgos: Array<{ hallazgo: HallazgoNormativa; consulta: string }> = []
    let total = 0
    for (const consulta of consultas) {
      for (const hallazgo of buscarEnNormativa(nodos, consulta)) {
        if (vistos.has(hallazgo.id)) continue
        vistos.add(hallazgo.id)
        total += 1
        if (hallazgos.length < 20) hallazgos.push({ hallazgo, consulta })
      }
    }
    return { consultas, total, hallazgos }
  }, [nodos, v, resueltos, busquedaInstrumento])

  const lecturas = useMemo(() => {
    const out: Array<{ hallazgo: HallazgoNormativa; consulta: string }> = []
    const seen = new Set<string>()
    function add(hallazgo: HallazgoNormativa, consulta: string) {
      if (seen.has(hallazgo.id)) return
      seen.add(hallazgo.id)
      out.push({ hallazgo, consulta })
    }
    for (const { nodo } of resueltos) {
      add(
        {
          id: nodo.id,
          fuente: nodo.fuente,
          num: nodo.kind === 'article' ? nodo.num : undefined,
          titulo: nodo.kind === 'article' ? `Art. ${nodo.num}` : 'Normativa vinculada',
          body: nodo.kind === 'article' || nodo.kind === 'prose' ? nodo.body ?? '' : nodo.label,
        },
        '',
      )
    }
    for (const hallazgo of busquedaInstrumento) add(hallazgo, v.nombre)
    for (const item of busquedaTexto.hallazgos) add(item.hallazgo, item.consulta)
    return out
  }, [resueltos, busquedaInstrumento, busquedaTexto.hallazgos, v.nombre])
  const indiceLectura = lecturas.findIndex((item) => item.hallazgo.id === lecturaId)
  const lectura = indiceLectura >= 0 ? lecturas[indiceLectura] : null

  function moverLectura(delta: -1 | 1) {
    if (indiceLectura < 0) return
    const siguiente = Math.min(lecturas.length - 1, Math.max(0, indiceLectura + delta))
    setLecturaId(lecturas[siguiente]?.hallazgo.id ?? null)
  }

  return (
    <div className="space-y-4">
      <FuenteVinculo v={v} />
      {v.sinFichaMotivo && !v.citas.length ? (
        <p className="rounded border border-amber-200 bg-amber-50 px-3 py-2 text-amber-950">
          {v.sinFichaMotivo} Se buscará el texto de la opción seleccionada en toda la normativa.
        </p>
      ) : null}
      {v.citasFuera.length ? (
        <div className="rounded border border-amber-200 bg-amber-50 px-3 py-2 text-amber-950">
          <p className="font-medium">Citas del catálogo que no se pueden abrir aquí</p>
          <ul className="mt-1 list-disc pl-5 text-[13px]">
            {v.citasFuera.map((c, i) => (
              <li key={`${c.instrumento}-${c.articulo}-${i}`}>
                {c.instrumento}
                {c.articulo ? ` · art. ${c.articulo}` : ''}
                {c.motivo ? ` — ${c.motivo}` : ''}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {!v.citas.length && v.servicios.length ? (
        <p>
          El catálogo describe este trámite, pero no cita un artículo ni un instrumento que SIAC
          tenga cargado. A continuación se muestran coincidencias textuales del corpus, separadas de
          la base legal vinculada.
        </p>
      ) : null}

      {estado === 'carga' ? <p className="text-slate-500">Cargando normativa…</p> : null}
      {estado === 'error' ? <p className="text-red-700">{error}</p> : null}

      {estado === 'ok' && resueltos.length ? (
        <div className="space-y-3">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-mtps-navy/80">
            Artículos en el corpus
          </p>
          {resueltos.map(({ nodo }) => {
            const item = lecturas.find((l) => l.hallazgo.id === nodo.id)
            return item ? (
              <BotonHallazgo
                key={nodo.id}
                hallazgo={item.hallazgo}
                consulta={item.consulta}
                onClick={() => setLecturaId(nodo.id)}
              />
            ) : null
          })}
        </div>
      ) : null}

      {estado === 'ok' && busquedaInstrumento.length ? (
        <div className="space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-mtps-navy/80">
            Coincidencias del instrumento (sin artículo en el catálogo)
          </p>
          {busquedaInstrumento.map((h) => (
            <BotonHallazgo
              key={h.id}
              hallazgo={h}
              consulta={v.nombre}
              onClick={() => setLecturaId(h.id)}
            />
          ))}
        </div>
      ) : null}

      {estado === 'ok' && busquedaTexto.hallazgos.length ? (
        <div className="space-y-2">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-mtps-navy/80">
              Resultados encontrados por texto
            </p>
            <p className="text-xs text-slate-600">
              {busquedaTexto.total} coincidencia{busquedaTexto.total === 1 ? '' : 's'} para{' '}
              «{v.nombre}». Se muestran las primeras {busquedaTexto.hallazgos.length}.
            </p>
          </div>
          {busquedaTexto.hallazgos.map(({ hallazgo: h, consulta }) => (
            <BotonHallazgo
              key={h.id}
              hallazgo={h}
              consulta={consulta}
              onClick={() => setLecturaId(h.id)}
            />
          ))}
        </div>
      ) : null}

      {estado === 'ok' &&
      !resueltos.length &&
      !busquedaInstrumento.length &&
      !busquedaTexto.hallazgos.length ? (
        <p>No se encontraron coincidencias normativas para «{v.nombre}».</p>
      ) : null}

      {estado === 'ok' &&
      v.citasEnCorpus.length > 0 &&
      !resueltos.length &&
      !busquedaInstrumento.length &&
      !busquedaTexto.hallazgos.length ? (
        <p>
          El catálogo cita normativa del corpus, pero no coincidió el número de artículo en el
          texto cargado.
        </p>
      ) : null}

      {lectura ? (
        <ModalHallazgoNormativa
          hallazgo={lectura.hallazgo}
          query={lectura.consulta}
          indice={indiceLectura}
          total={lecturas.length}
          onAnterior={() => moverLectura(-1)}
          onSiguiente={() => moverLectura(1)}
          onCerrar={() => setLecturaId(null)}
        />
      ) : null}
    </div>
  )
}

export function ModalFichaTramiteCc({ modo, codigo, nombre, onCerrar }: Props) {
  const fichasKb = useKbFichasCc()
  const { data: listas } = useListasMaestras(true)
  const v = useMemo(
    () => vinculoDeTramite(codigo, nombre, { fichasKb, listas }),
    [codigo, nombre, fichasKb, listas]
  )
  const titulo =
    modo === 'tramite'
      ? `Trámite · ${nombre || codigo}`
      : `Normativa · ${nombre || codigo}`
  return (
    <Overlay title={titulo} onCerrar={onCerrar}>
      {modo === 'tramite' ? <CuerpoTramite v={v} /> : <CuerpoNormativa v={v} />}
    </Overlay>
  )
}
