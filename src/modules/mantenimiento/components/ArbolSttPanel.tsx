import { useEffect, useMemo, useState } from 'react'
import { MatrizJerarquia } from '@/modules/conocimiento/components/MatrizJerarquia'
import {
  buildFilasMatriz,
  unidadIdsAlcanceServicios,
  type FilaMatriz,
} from '@/modules/conocimiento/lib/orgKb'
import { fetchOfertasSede, servicioAsignadoASede } from '@/modules/conocimiento/api/ofertaSede'
import type { KbOfertaSede } from '@/types/conocimiento'
import { sedeServicioDocId } from '../api/catalog'
import type { Cola, OrgUnidad, Sede, SedeServicio, Servicio, SiacDevice } from '@/types/siac'
import { AltaKioscoFromArbol } from './AltaKioscoFromArbol'
import { AltaServicioFromArbol } from './AltaServicioFromArbol'

type Panel = { tipo: 'servicio' | 'cola' | 'disposicion'; key: string }

type Props = {
  unidades: OrgUnidad[]
  servicios: Servicio[]
  sedeId: string
  sedeNombre: string
  colas: Cola[]
  disposicion: SedeServicio[]
  sedes: Sede[]
  devices?: SiacDevice[]
  canWrite: boolean
  busy: boolean
  currentEmail?: string
  onBusy: (v: boolean) => void
  onMsg: (m: string | null) => void
  onReload: () => void
}

export function ArbolSttPanel({
  unidades,
  servicios,
  sedeId,
  sedeNombre,
  colas,
  disposicion,
  sedes,
  devices = [],
  canWrite,
  busy,
  currentEmail,
  onBusy,
  onMsg,
  onReload,
}: Props) {
  const [panel, setPanel] = useState<Panel | null>(null)
  const [ultimaColaId, setUltimaColaId] = useState('')
  const [ofertas, setOfertas] = useState<KbOfertaSede[]>([])

  useEffect(() => {
    let cancel = false
    void fetchOfertasSede()
      .then((rows) => {
        if (!cancel) setOfertas(rows)
      })
      .catch(() => {
        if (!cancel) setOfertas([])
      })
    return () => {
      cancel = true
    }
  }, [servicios])

  useEffect(() => {
    if (!sedeId && panel && panel.tipo !== 'servicio') setPanel(null)
  }, [sedeId, panel])

  const dispBySrv = useMemo(() => {
    const m = new Map<string, SedeServicio[]>()
    for (const d of disposicion) {
      const list = m.get(d.servicioId) || []
      list.push(d)
      m.set(d.servicioId, list)
    }
    return m
  }, [disposicion])

  const colaById = useMemo(() => {
    const m = new Map<string, Cola>()
    for (const c of colas) m.set(c.colaId, c)
    return m
  }, [colas])

  const filas = useMemo(() => {
    const include = (s: Servicio) => servicioAsignadoASede(s.servicioId, sedeId, ofertas)
    return buildFilasMatriz({
      unidades,
      servicios,
      visibleUnidadIds: unidadIdsAlcanceServicios(unidades, servicios, include),
      includeServicio: include,
      incluirSlotAlta: canWrite,
    })
  }, [unidades, servicios, sedeId, ofertas, canWrite])

  const expandFila = panel ? filas.find((f) => f.key === panel.key) : undefined
  const puedeOperarSede = Boolean(sedeId)
  const hayColas = colas.some((c) => c.activo !== false)

  function extra(fila: FilaMatriz) {
    const srv = fila.servicio
    const disps = srv ? dispBySrv.get(srv.servicioId) || [] : []
    const btn = 'text-xs font-semibold text-mtps-navy underline disabled:opacity-50'

    const servicioCell = srv ? (
      <span className="font-medium text-mtps-ink">{srv.nombre}</span>
    ) : canWrite ? (
      <button
        type="button"
        className={btn}
        disabled={busy}
        onClick={() => {
          onMsg(null)
          setPanel({ tipo: 'servicio', key: fila.key })
        }}
      >
        Crear servicio
      </button>
    ) : (
      <span className="text-slate-300">—</span>
    )

    const colaCell = !srv ? (
      <span className="text-slate-300">—</span>
    ) : disps.length ? (
      <div className="space-y-1">
        {disps.map((d) => {
          const cola = colaById.get(d.colaId)
          return (
            <div key={`${d.sedeId}_${d.colaId}`}>
              <code className="font-mono text-xs">{d.colaId}</code>
              {cola ? <div className="text-[11px] text-slate-500">{cola.nombre}</div> : null}
              {!sedeId ? (
                <div className="text-[11px] text-slate-500">
                  {sedes.find((s) => s.sedeId === d.sedeId)?.nombre || d.sedeId}
                </div>
              ) : null}
            </div>
          )
        })}
      </div>
    ) : canWrite && puedeOperarSede ? (
      <button
        type="button"
        className={btn}
        disabled={busy}
        onClick={() => {
          onMsg(null)
          setPanel({ tipo: 'cola', key: fila.key })
        }}
      >
        Crear cola
      </button>
    ) : canWrite && !puedeOperarSede ? (
      <span className="text-[11px] text-slate-400">Elegí una sede</span>
    ) : (
      <span className="text-slate-300">—</span>
    )

    const dispCell = !srv ? (
      <span className="text-slate-300">—</span>
    ) : disps.length ? (
      <div className="space-y-1">
        {disps.map((d) => (
          <code key={`${d.sedeId}_${d.servicioId}`} className="block font-mono text-xs">
            {sedeServicioDocId(d.sedeId, d.servicioId)}
          </code>
        ))}
      </div>
    ) : !puedeOperarSede ? (
      <span className="text-[11px] text-slate-400">Elegí una sede</span>
    ) : !hayColas ? (
      <span className="text-[11px] text-slate-400">Primero creá una cola</span>
    ) : canWrite ? (
      <button
        type="button"
        className={btn}
        disabled={busy}
        onClick={() => {
          onMsg(null)
          setPanel({ tipo: 'disposicion', key: fila.key })
        }}
      >
        Crear disposición
      </button>
    ) : (
      <span className="text-slate-300">—</span>
    )

    return [servicioCell, colaCell, dispCell]
  }

  function expandContent() {
    if (!panel || !expandFila) return null
    if (panel.tipo === 'servicio') {
      return (
        <AltaServicioFromArbol
          unidadPadreId={expandFila.unidadPadreId}
          unidades={unidades}
          servicios={servicios}
          sedeId={sedeId}
          busy={busy}
          currentEmail={currentEmail}
          onBusy={onBusy}
          onDone={() => {
            setPanel(null)
            onMsg('Servicio creado. Siguiente: crear cola.')
            onReload()
          }}
          onCancel={() => setPanel(null)}
          onError={onMsg}
        />
      )
    }
    if (!expandFila.servicio) return null
    return (
      <AltaKioscoFromArbol
        modo={panel.tipo === 'cola' ? 'cola' : 'disposicion'}
        sedeId={sedeId}
        sedeTipo={sedes.find((s) => s.sedeId === sedeId)?.tipo}
        servicio={expandFila.servicio}
        servicios={servicios}
        colas={colas}
        disposicion={disposicion}
        unidades={unidades}
        oferta={ofertas.find(
          (o) => o.sedeId === sedeId && o.servicioId === expandFila.servicio?.servicioId
        )}
        devices={devices}
        colaPrefillId={ultimaColaId}
        canWrite={canWrite}
        busy={busy}
        currentEmail={currentEmail}
        onBusy={onBusy}
        onDone={(colaId) => {
          if (panel.tipo === 'cola' && colaId) setUltimaColaId(colaId)
          setPanel(null)
          onMsg(
            panel.tipo === 'cola'
              ? 'Cola creada. Siguiente: crear disposición.'
              : `Disposición guardada. El kiosco ya puede listar «${expandFila.servicio?.nombre}».`
          )
          onReload()
        }}
        onCancel={() => setPanel(null)}
        onError={onMsg}
      />
    )
  }

  return (
    <section className="space-y-3">
      <div>
        <h2 className="siac-section-title">Matriz · {sedeNombre}</h2>
        <p className="text-sm text-slate-600">
          Solo se muestran direcciones que ya tienen servicios. Orden: crear servicio → crear
          cola → crear disposición (cola y disposición requieren una sede en el filtro).
        </p>
      </div>
      <MatrizJerarquia
        filas={filas}
        emptyText={
          sedeId
            ? `No hay direcciones con servicios en ${sedeNombre}.`
            : 'No hay direcciones con servicios. Créalos en Catálogo o con «Crear servicio» sobre una unidad que ya tenga datos.'
        }
        extraHeaders={['Servicio', 'Cola', 'Disposición']}
        renderExtra={extra}
        expandKey={panel?.key}
        expandContent={expandContent()}
      />
    </section>
  )
}
